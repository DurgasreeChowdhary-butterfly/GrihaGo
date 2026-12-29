import { q } from "@/lib/db";
import { currentAdmin, audit } from "@/lib/core";
import { ACCESS } from "@/lib/admin";

const REPORTS: Record<string, string> = {
  bookings: "select b.code, b.created_at, b.status, b.name, b.phone, a.name area, b.total/100.0 quoted, b.final_amount/100.0 final from bookings b join areas a on a.id=b.area_id order by b.id",
  payments: "select b.code, p.provider, p.amount/100.0 amount, p.status, p.method, p.order_id, p.payment_id, p.created_at from payments p join bookings b on b.id=p.booking_id order by p.id",
  payouts: "select t.name technician, b.code, p.amount/100.0 amount, p.paid_on, p.note from payouts p join technicians t on t.id=p.technician_id left join bookings b on b.id=p.booking_id order by p.id",
  services: "select i.name, count(*) jobs, sum(i.line_total)/100.0 value from booking_items i join bookings b on b.id=i.booking_id where b.status in ('completed','payment_completed','closed') group by 1 order by 3 desc",
};
// Quote every cell and neutralise spreadsheet formulas typed by customers.
const cell = (v: unknown) => { let s = v instanceof Date ? v.toISOString() : String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };

export async function GET(_: Request, ctx: { params: Promise<{ report: string }> }) {
  const me = await currentAdmin();
  if (!me || !ACCESS[me.role].includes("finance")) return new Response("Not allowed", { status: 403 });
  const { report } = await ctx.params;
  if (!REPORTS[report]) return new Response("Not found", { status: 404 });
  const rows = await q(REPORTS[report]);
  const csv = rows.length ? [Object.keys(rows[0]).map(cell).join(","), ...rows.map((r) => Object.values(r).map(cell).join(","))].join("\r\n") : "No data";
  await audit(me.email, "export", { report });
  return new Response("\uFEFF" + csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="grihago-${report}.csv"` } });
}
