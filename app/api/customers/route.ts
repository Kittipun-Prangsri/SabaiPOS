import { supabaseRequest } from "@/lib/supabase-server";
import { apiErrorResponse, requireActor } from "@/lib/server-auth";

type Customer = { id: string; name: string; phone: string | null; email: string | null; points: number };

export async function GET(request: Request) {
  try {
    const actor = await requireActor(["owner", "manager", "cashier"]);
    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    const rows = await supabaseRequest<Customer[]>("customers", { query: { select: "id,name,phone,email,points", shop_id: `eq.${actor.shopId}`, order: "name.asc", ...(query ? { or: `(name.ilike.*${query}*,phone.ilike.*${query}*)` } : {}), limit: 20 } });
    return Response.json({ customers: rows });
  } catch (error) {
    return apiErrorResponse(error, "โหลดลูกค้าไม่สำเร็จ");
  }
}

export async function POST(request: Request) {
  try {
    const actor = await requireActor(["owner", "manager", "cashier"]);
    const payload = await request.json() as { name?: string; phone?: string; email?: string };
    const name = payload.name?.trim();
    if (!name) return Response.json({ error: "กรุณาระบุชื่อลูกค้า" }, { status: 400 });
    const [customer] = await supabaseRequest<Customer[]>("customers", { method: "POST", body: JSON.stringify({ shop_id: actor.shopId, name, phone: payload.phone?.trim() || null, email: payload.email?.trim() || null }) });
    return Response.json({ customer }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, "เพิ่มลูกค้าไม่สำเร็จ");
  }
}
