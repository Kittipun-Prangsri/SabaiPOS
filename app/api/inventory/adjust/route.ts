import { apiErrorResponse, requireActor } from "@/lib/server-auth";
import { supabaseRequest } from "@/lib/supabase-server";

export async function POST(request: Request) {
  try {
    const actor = await requireActor(["owner", "manager", "stock"]);
    const payload = await request.json() as { productId?: string; quantity?: number; reason?: string };
    if (!payload.productId || !Number.isInteger(payload.quantity) || Number(payload.quantity) < 0 || !payload.reason?.trim()) return Response.json({ error: "ข้อมูลปรับสต๊อกไม่ถูกต้อง" }, { status: 400 });
    const branchId = actor.branchId ?? (await supabaseRequest<Array<{ id: string }>>("branches", { query: { select: "id", shop_id: `eq.${actor.shopId}`, limit: 1 } }))[0]?.id;
    if (!branchId) throw new Error("ไม่พบสาขา");
    const [current] = await supabaseRequest<Array<{ quantity: number }>>("inventory", { query: { select: "quantity", branch_id: `eq.${branchId}`, product_id: `eq.${payload.productId}`, limit: 1 } });
    if (!current) return Response.json({ error: "ไม่พบสินค้าในสต๊อก" }, { status: 404 });
    const next = Number(payload.quantity);
    const updated = await supabaseRequest<Array<{ quantity: number }>>("inventory", { method: "PATCH", query: { branch_id: `eq.${branchId}`, product_id: `eq.${payload.productId}`, quantity: `eq.${current.quantity}` }, body: JSON.stringify({ quantity: next }) });
    if (!updated.length) return Response.json({ error: "สต๊อกมีการเปลี่ยนแปลง กรุณาลองใหม่" }, { status: 409 });
    if (next !== current.quantity) await supabaseRequest("stock_movements", { method: "POST", body: JSON.stringify({ branch_id: branchId, product_id: payload.productId, type: "adjustment", quantity: next - current.quantity, balance_after: next, note: payload.reason.trim(), created_by: null }) });
    return Response.json({ quantity: next });
  } catch (error) {
    return apiErrorResponse(error, "ปรับสต๊อกไม่สำเร็จ");
  }
}
