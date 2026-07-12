import { getChatGPTUser } from "@/app/chatgpt-auth";
import { supabaseRequest } from "@/lib/supabase-server";

export type StaffRole = "owner" | "manager" | "cashier" | "stock";
export type Actor = { id: string; email: string; displayName: string; role: StaffRole; shopId: string; branchId: string | null };

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function requireActor(allowed?: StaffRole[]): Promise<Actor> {
  const user = await getChatGPTUser();
  const isDevelopment = process.env.NODE_ENV !== "production";
  if (!user && !isDevelopment) throw new ApiError(401, "กรุณาเข้าสู่ระบบ");
  const email = user?.email ?? "local@flowpos.dev";
  const rows = await supabaseRequest<Array<{ id: string; email: string; display_name: string; role: StaffRole; shop_id: string; branch_id: string | null }>>("staff_members", {
    query: { select: "id,email,display_name,role,shop_id,branch_id", email: `eq.${email}`, active: "eq.true", limit: 1 },
  });
  const staff = rows[0];
  if (!staff) throw new ApiError(403, "บัญชีนี้ยังไม่ได้รับสิทธิ์ใช้งานร้าน");
  if (allowed && !allowed.includes(staff.role)) throw new ApiError(403, "คุณไม่มีสิทธิ์ทำรายการนี้");
  return { id: staff.id, email: staff.email, displayName: user?.displayName ?? staff.display_name, role: staff.role, shopId: staff.shop_id, branchId: staff.branch_id };
}

export function apiErrorResponse(error: unknown, fallback: string) {
  const status = error instanceof ApiError ? error.status : 500;
  return Response.json({ error: error instanceof Error ? error.message : fallback }, { status });
}
