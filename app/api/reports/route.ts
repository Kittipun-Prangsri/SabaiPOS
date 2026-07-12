import { supabaseRequest } from "@/lib/supabase-server";
import { apiErrorResponse, requireActor } from "@/lib/server-auth";

type Sale = { id: string; total: number | string; status: string; created_at: string; sale_items: Array<{ product_name: string; quantity: number; line_total: number | string }> };

export async function GET(request: Request) {
  try {
    const actor = await requireActor(["owner", "manager"]);
    const date = new URL(request.url).searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
    const from = `${date}T00:00:00.000Z`;
    const to = `${date}T23:59:59.999Z`;
    const sales = await supabaseRequest<Sale[]>("sales", { query: { select: "id,total,status,created_at,sale_items(product_name,quantity,line_total)", shop_id: `eq.${actor.shopId}`, and: `(created_at.gte.${from},created_at.lte.${to})`, order: "created_at.asc" } });
    const completed = sales.filter((sale) => sale.status === "completed");
    const products = new Map<string, { quantity: number; revenue: number }>();
    for (const sale of completed) for (const item of sale.sale_items) {
      const current = products.get(item.product_name) ?? { quantity: 0, revenue: 0 };
      current.quantity += item.quantity; current.revenue += Number(item.line_total); products.set(item.product_name, current);
    }
    const revenue = completed.reduce((sum, sale) => sum + Number(sale.total), 0);
    return Response.json({ date, revenue, bills: completed.length, average: completed.length ? revenue / completed.length : 0, reversed: sales.length - completed.length, topProducts: [...products.entries()].map(([name, value]) => ({ name, ...value })).sort((a, b) => b.revenue - a.revenue).slice(0, 10) });
  } catch (error) {
    return apiErrorResponse(error, "สร้างรายงานไม่สำเร็จ");
  }
}
