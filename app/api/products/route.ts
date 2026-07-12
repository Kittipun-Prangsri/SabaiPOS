import { apiErrorResponse, requireActor } from "@/lib/server-auth";
import { supabaseRequest } from "@/lib/supabase-server";

export async function POST(request: Request) {
  try {
    const actor = await requireActor(["owner", "manager"]);
    const payload = await request.json() as { name?: string; category?: string; sku?: string; price?: number; stock?: number; icon?: string };
    if (!payload.name?.trim() || !payload.category?.trim() || !payload.sku?.trim() || !Number.isFinite(payload.price) || Number(payload.price) < 0 || !Number.isInteger(payload.stock) || Number(payload.stock) < 0) {
      return Response.json({ error: "ข้อมูลสินค้าไม่ถูกต้อง" }, { status: 400 });
    }
    const stock = Number(payload.stock);
    let [category] = await supabaseRequest<Array<{ id: string }>>("categories", { query: { select: "id", shop_id: `eq.${actor.shopId}`, name: `eq.${payload.category.trim()}`, limit: 1 } });
    if (!category) [category] = await supabaseRequest<Array<{ id: string }>>("categories", { method: "POST", body: JSON.stringify({ shop_id: actor.shopId, name: payload.category.trim() }) });
    const [product] = await supabaseRequest<Array<{ id: string }>>("products", { method: "POST", body: JSON.stringify({ shop_id: actor.shopId, category_id: category.id, sku: payload.sku.trim(), name: payload.name.trim(), price: payload.price, icon: payload.icon?.trim() || "📦" }) });
    const branchId = actor.branchId ?? (await supabaseRequest<Array<{ id: string }>>("branches", { query: { select: "id", shop_id: `eq.${actor.shopId}`, limit: 1 } }))[0]?.id;
    if (!branchId) throw new Error("ไม่พบสาขา");
    await supabaseRequest("inventory", { method: "POST", body: JSON.stringify({ branch_id: branchId, product_id: product.id, quantity: stock }) });
    if (stock > 0) await supabaseRequest("stock_movements", { method: "POST", body: JSON.stringify({ branch_id: branchId, product_id: product.id, type: "opening", quantity: stock, balance_after: stock, note: "เปิดสินค้าใหม่", created_by: null }) });
    return Response.json({ product }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, "เพิ่มสินค้าไม่สำเร็จ");
  }
}
