import { apiErrorResponse, requireActor } from "@/lib/server-auth";
import { supabaseRequest } from "@/lib/supabase-server";

export async function GET() {
  try {
    const actor = await requireActor(["owner", "manager", "stock", "cashier"]);
    const branchId = actor.branchId ?? (await supabaseRequest<Array<{ id: string }>>("branches", { query: { select: "id", shop_id: `eq.${actor.shopId}`, limit: 1 } }))[0]?.id;
    if (!branchId) throw new Error("ไม่พบสาขา");

    const movements = await supabaseRequest<any[]>("stock_movements", {
      query: {
        select: "id,product_id,products(name),type,quantity,balance_after,note,created_at",
        branch_id: `eq.${branchId}`,
        order: "created_at.desc",
        limit: 50
      }
    });

    return Response.json({ movements });
  } catch (error) {
    return apiErrorResponse(error, "โหลดประวัติสต๊อกไม่สำเร็จ");
  }
}
