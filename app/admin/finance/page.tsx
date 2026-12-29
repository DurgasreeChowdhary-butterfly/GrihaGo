import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { one, q } from "@/lib/db";
import { getSettings } from "@/lib/core";
import { inr } from "@/lib/format";
import { refund } from "../actions";
import { Shell, Table } from "../ui";

export default async function Finance({ searchParams }: { searchParams: Promise<{ status?: string; saved?: string; error?: string }> }) {
  const me = await requireAdmin("finance");
  const sp = await searchParams;
  const { rules } = await getSettings();
  const m = await one(`select (select coalesce(sum(amount),0) from payments where status='paid')::int - (select coalesce(sum(amount),0) from refunds where status in ('processing','processed'))::int revenue,
    (select coalesce(sum(amount),0) from payouts)::int payouts, (select coalesce(sum(amount),0) from expenses)::int expenses,
    (select coalesce(sum((breakdown->>'tax')::int),0) from bookings where status in ('completed','payment_completed','closed'))::int tax`);
  const commission = m!.revenue - m!.tax - m!.payouts;
  const partner = Math.round((Math.max(0, commission) * rules.opsPartnerPercent) / 100);
  const payments = await q("select p.*, b.code, b.id bid from payments p join bookings b on b.id=p.booking_id where ($1='' or p.status=$1) order by p.id desc limit 200", [sp.status || ""]);
  const refunds = await q("select r.*, b.code, b.id bid from refunds r join bookings b on b.id=r.booking_id order by r.id desc limit 100");
  const byService = await q("select i.name, sum(i.line_total)::int v, count(*)::int n from booking_items i join bookings b on b.id=i.booking_id where b.status in ('completed','payment_completed','closed') group by 1 order by v desc");
  return (
    <Shell admin={me} title="Payments and finance" sp={sp}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[["Collected (net of refunds)", m!.revenue], ["Technician payouts", m!.payouts], ["GrihaGo commission", commission], [`Operations partner (${rules.opsPartnerPercent}%)`, partner], ["Operating expenses", m!.expenses], ["Tax on completed jobs", m!.tax], ["Net business income", commission - partner - m!.expenses]].map(([l, v]) => <div key={l as string} className="card"><p className="text-xs text-mute">{l}</p><p className="mt-1 text-xl font-semibold text-plum">{inr(v as number)}</p></div>)}</div>
      <p className="text-xs text-mute">Commission = collected − tax − payouts. This is a management view, not statutory accounts.</p>
      <p className="flex flex-wrap gap-2">{["bookings", "payments", "payouts", "services"].map((r) => <a key={r} className="btn-ghost" href={`/admin/export/${r}`}>Download {r} CSV</a>)}</p>
      <h2>Refunds</h2>
      <Table head={["Booking", "Amount", "Status", "Reason", ""]} rows={refunds.map((r) => [<Link key="b" className="underline" href={`/admin/bookings/${r.bid}`}>{r.code}</Link>, inr(r.amount), r.status, r.reason, r.status === "requested" ? <span key="a" className="flex gap-3"><form action={refund.bind(null, r.id, true, "/admin/finance")}><button className="underline">Process</button></form><form action={refund.bind(null, r.id, false, "/admin/finance")}><button className="underline">Reject</button></form></span> : ""])} />
      <h2>Transactions</h2>
      <p className="flex gap-2 text-sm">{["", "paid", "pending", "failed", "created"].map((s) => <Link key={s} className="chip" href={`/admin/finance?status=${s}`}>{s || "all"}</Link>)}</p>
      <Table head={["Booking", "Provider", "Amount", "Status", "Method", "Reference"]} rows={payments.map((p) => [<Link key="b" className="underline" href={`/admin/bookings/${p.bid}`}>{p.code}</Link>, p.provider, inr(p.amount), p.status, p.method, p.payment_id || p.order_id])} />
      <h2>Completed job value by service</h2>
      <Table head={["Service", "Jobs", "Value"]} rows={byService.map((s) => [s.name, s.n, inr(s.v)])} />
    </Shell>
  );
}
