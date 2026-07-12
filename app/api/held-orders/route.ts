import { apiErrorResponse, requireActor } from "@/lib/server-auth";
import { supabaseRequest } from "@/lib/supabase-server";
import type { CartItem } from "@/lib/pos";

type HeldRow = { id: string; label: string; customer_id: string | null; items: CartItem[]; discount: number | string; note: string | null; created_at: string };

export async function GET() {
  try {
    const actor = await requireActor(["owner", "manager", "cashier"]);
    const rows = await supabaseRequest<HeldRow[]>("held_orders", { query: { select: "id,label,customer_id,items,discount,note,created_at", shop_id: `eq.${actor.shopId}`, order: "created_at.desc" } });
    return Response.json({ orders: rows.map((row) => ({ id: row.id, label: row.label, items: row.items, discount: Number(row.discount), note: row.note ?? "", customerId: row.customer_id, customerName: row.label, createdAt: row.created_at })) });
  } catch (error) {
    return apiErrorResponse(error, "โหลดบิลพักไม่สำเร็จ");
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireActor(["owner", "manager", "cashier"]);
    const payload = await request.json() as { label?: string; items?: CartItem[]; discount?: number; note?: string; customerId?: string | null };
    if (!payload.label?.trim() || !payload.items?.length) return Response.json({ error: "ไม่มีรายการสำหรับพักบิล" }, { status: 400 });
    const branchId = actor.branchId ?? (await supabaseRequest<Array<{ id: string }>>("branches", { query: { select: "id", shop_id: `eq.${actor.shopId}`, limit: 1 } }))[0]?.id;
    if (!branchId) return Response.json({ error: "ไม่พบสาขา" }, { status: 409 });
    const [order] = await supabaseRequest<HeldRow[]>("held_orders", { method: "POST", body: JSON.stringify({ shop_id: actor.shopId, branch_id: branchId, label: payload.label.trim(), items: payload.items, discount: payload.discount ?? 0, note: payload.note || null, customer_id: payload.customerId ?? null, held_by: actor.id }) });
    return Response.json({ order: { id: order.id, label: order.label, items: order.items, discount: Number(order.discount), note: order.note ?? "", customerId: order.customer_id, customerName: order.label, createdAt: order.created_at } }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, "พักบิลไม่สำเร็จ");
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireActor(["owner", "manager", "cashier"]);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return Response.json({ error: "ไม่พบรหัสบิลพัก" }, { status: 400 });
    await supabaseRequest("held_orders", { method: "DELETE", query: { id: `eq.${id}`, shop_id: `eq.${actor.shopId}` } });
    return Response.json({ deleted: true });
  } catch (error) {
    return apiErrorResponse(error, "ลบบิลพักไม่สำเร็จ");
  }
}
