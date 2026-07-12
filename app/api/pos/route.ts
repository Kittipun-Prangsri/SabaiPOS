import { seedProducts, type PaymentMethod, type Product } from "@/lib/pos";
import { apiErrorResponse, requireActor } from "@/lib/server-auth";
import { supabaseRequest } from "@/lib/supabase-server";

type IdRow = { id: string };
type ProductRow = { id: string; name: string; price: number | string; icon: string; tone: string; categories: { name: string } | null; inventory: Array<{ quantity: number }> };
type SaleRow = { id: string; receipt_no: string; status: "completed" | "voided" | "refunded"; subtotal: number | string; discount: number | string; tax: number | string; total: number | string; created_at: string; payments: Array<{ method: string }>; sale_items: Array<{ product_id: string; product_name: string; unit_price: number | string; quantity: number }> };

const paymentToDb: Record<PaymentMethod, string> = { เงินสด: "cash", QR: "qr", บัตร: "card" };
const paymentFromDb: Record<string, PaymentMethod> = { cash: "เงินสด", qr: "QR", card: "บัตร" };

async function ensureSeedData() {
  const existing = await supabaseRequest<IdRow[]>("products", { query: { select: "id", limit: 1 } });
  if (existing.length) return;
  const [shop] = await supabaseRequest<IdRow[]>("shops", { method: "POST", body: JSON.stringify({ name: "ARI CAFE & SHOP" }) });
  const [branch] = await supabaseRequest<IdRow[]>("branches", { method: "POST", body: JSON.stringify({ shop_id: shop.id, code: "ARI", name: "สาขาอารีย์" }) });
  const names = [...new Set(seedProducts.map((product) => product.category))];
  const categories = await supabaseRequest<Array<IdRow & { name: string }>>("categories", { method: "POST", body: JSON.stringify(names.map((name, sort_order) => ({ shop_id: shop.id, name, sort_order }))) });
  const inserted = await supabaseRequest<Array<IdRow>>("products", { method: "POST", body: JSON.stringify(seedProducts.map((product) => ({
    shop_id: shop.id, category_id: categories.find((category) => category.name === product.category)?.id,
    sku: `SKU-${String(product.id).padStart(4, "0")}`, name: product.name, price: product.price,
    icon: product.icon, tone: product.tone,
  }))) });
  await supabaseRequest("inventory", { method: "POST", body: JSON.stringify(inserted.map((product, index) => ({ branch_id: branch.id, product_id: product.id, quantity: seedProducts[index].stock }))) });
}

async function loadProducts(shopId: string): Promise<Product[]> {
  const rows = await supabaseRequest<ProductRow[]>("products", { query: { select: "id,name,price,icon,tone,categories(name),inventory(quantity)", shop_id: `eq.${shopId}`, active: "eq.true", order: "created_at.asc" } });
  return rows.map((row) => ({ id: row.id, name: row.name, category: row.categories?.name ?? "อื่นๆ", price: Number(row.price), stock: row.inventory[0]?.quantity ?? 0, icon: row.icon, tone: row.tone }));
}

export async function GET() {
  try {
    await ensureSeedData();
    const actor = await requireActor();
    const [products, rows] = await Promise.all([
      loadProducts(actor.shopId),
      supabaseRequest<SaleRow[]>("sales", { query: { select: "id,receipt_no,status,subtotal,discount,tax,total,created_at,payments(method),sale_items(product_id,product_name,unit_price,quantity)", shop_id: `eq.${actor.shopId}`, order: "created_at.desc", limit: 50 } }),
    ]);
    const sales = rows.map((sale) => ({ id: sale.receipt_no, databaseId: sale.id, status: sale.status, cashier: "แคชเชียร์", payment: paymentFromDb[sale.payments[0]?.method] ?? "เงินสด", subtotal: Number(sale.subtotal), discount: Number(sale.discount), tax: Number(sale.tax), total: Number(sale.total), createdAt: sale.created_at, items: sale.sale_items.map((item) => ({ id: item.product_id, name: item.product_name, category: "", price: Number(item.unit_price), stock: 0, icon: "📦", tone: "product", qty: item.quantity })) }));
    return Response.json({ products, sales, backend: "supabase" });
  } catch (error) {
    return apiErrorResponse(error, "Supabase unavailable");
  }
}

export async function POST(request: Request) {
  try {
    const payload = await request.json() as { items?: Array<{ id: string; qty: number }>; payment?: PaymentMethod; customerId?: string | null; discount?: number; note?: string; idempotencyKey?: string };
    if (!payload.items?.length || !payload.payment || !paymentToDb[payload.payment]) return Response.json({ error: "ข้อมูลการขายไม่ถูกต้อง" }, { status: 400 });
    const actor = await requireActor(["owner", "manager", "cashier"]);
    const branchId = actor.branchId ?? (await supabaseRequest<IdRow[]>("branches", { query: { select: "id", shop_id: `eq.${actor.shopId}`, limit: 1 } }))[0]?.id;
    if (!branchId) return Response.json({ error: "ไม่พบสาขาสำหรับพนักงาน" }, { status: 409 });
    const sale = await supabaseRequest<{ id: string; receipt_no: string; total: number; created_at: string }>("rpc/complete_pos_sale", {
      method: "POST",
      body: JSON.stringify({ p_shop_id: actor.shopId, p_branch_id: branchId, p_items: payload.items.map((item) => ({ product_id: item.id, quantity: item.qty })), p_payment_method: paymentToDb[payload.payment], p_cashier_email: actor.email, p_customer_id: payload.customerId ?? null, p_discount: payload.discount ?? 0, p_note: payload.note ?? null, p_idempotency_key: payload.idempotencyKey ?? crypto.randomUUID() }),
    });
    return Response.json({ sale: { id: sale.receipt_no, databaseId: sale.id, total: sale.total, createdAt: sale.created_at, cashier: actor.displayName } }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, "บันทึกการขายไม่สำเร็จ");
  }
}
