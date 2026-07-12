import { apiErrorResponse, requireActor } from "@/lib/server-auth";

export async function GET() {
  try {
    const actor = await requireActor();
    return Response.json({ user: { displayName: actor.displayName, email: actor.email, role: actor.role } });
  } catch (error) {
    return apiErrorResponse(error, "ตรวจสอบผู้ใช้ไม่สำเร็จ");
  }
}
