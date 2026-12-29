import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { q } from "@/lib/db";
import { inr, STATUS_LABEL } from "@/lib/format";
import { Shell, Table } from "../ui";

export default async function Bookings({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const me = await requireAdmin("bookings");
  const sp = await searchParams;
  const rows = await q(`select b.*, a.name area, (select string_agg(date::text || ' ' || slot, '; ') from appointments where booking_id=b.id) visits from bookings b join areas a on a.id=b.area_id
    where ($1='' or b.status=$1) and ($2='' or b.code ilike '%'||$2||'%' or b.phone like '%'||$2||'%' or b.name ilike '%'||$2||'%') order by b.id desc limit 300`, [sp.status || "", sp.q || ""]);
  return (
    <Shell admin={me} title="Bookings">
      <form className="flex flex-wrap gap-2"><input className="!w-60" name="q" placeholder="Code, phone or name" defaultValue={sp.q} /><select className="!w-60" name="status" defaultValue={sp.status || ""}><option value="">All statuses</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><button className="btn-ghost">Filter</button></form>
      <Table head={["Booking", "Customer", "Area", "Visit", "Amount", "Status"]} rows={rows.map((b) => [<Link key="c" className="font-medium underline" href={`/admin/bookings/${b.id}`}>{b.code}</Link>, `${b.name} · ${b.phone}`, b.area, b.visits, inr(b.final_amount), STATUS_LABEL[b.status]])} />
    </Shell>
  );
}
