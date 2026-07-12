import { apiErrorResponse, requireActor } from "@/lib/server-auth";
import { supabaseRequest } from "@/lib/supabase-server";

export async function POST(request: Request) {
  try {
    const payload = await request.json() as { saleId?: string; reason?: string; status?: "voided" | "refunded" };
    if (!payload.saleId || !payload.reason?.trim() || !["voided", "refunded"].includes(payload.status ?? "")) {
      return Response.json({ error: "กรุณาระบุบิล เหตุผล และประเภทรายการ" }, { status: 400 });
    }
    const actor = await requireActor(["owner", "manager"]);
    const result = await supabaseRequest<{ id: string; status: string; restored: boolean }>("rpc/reverse_pos_sale", {
      method: "POST",
      body: JSON.stringify({ p_sale_id: payload.saleId, p_cashier_email: actor.email, p_reason: payload.reason.trim(), p_status: payload.status }),
    });
    return Response.json({ reversal: result });
  } catch (error) {
    return apiErrorResponse(error, "ย้อนรายการไม่สำเร็จ");
  }
}
