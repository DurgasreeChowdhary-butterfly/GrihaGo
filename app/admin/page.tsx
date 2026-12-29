import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { one, q } from "@/lib/db";
import { inr } from "@/lib/format";
import { channels } from "@/lib/notify";
import { paymentsConfigured } from "@/lib/payments";
import { Shell, Table } from "./ui";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const me = await requireAdmin("dashboard");
  const s = await one(`select (select count(*) from bookings)::int total, (select count(*) from enquiries where status='new')::int enquiries,
    (select count(*) from bookings where status not in ('payment_pending','completed','payment_completed','closed','cancelled','refunded'))::int confirmed,
    (select count(*) from bookings where status in ('completed','payment_completed','closed'))::int completed,
    (select count(*) from bookings where status in ('cancelled','refunded'))::int cancelled,
    (select coalesce(sum(amount),0) from payments where status='paid')::int - (select coalesce(sum(amount),0) from refunds where status in ('processing','processed'))::int revenue,
    (select coalesce(sum(greatest(b.final_amount - coalesce((select sum(amount) from payments p where p.booking_id=b.id and p.status='paid'),0),0)),0) from bookings b where status not in ('cancelled','refunded'))::int pending`);
  const top = await q("select i.name, sum(i.qty)::int n from booking_items i join bookings b on b.id=i.booking_id where b.status not in ('cancelled','refunded') group by 1 order by n desc limit 8");
  const byArea = await q("select a.name, count(b.id)::int n, coalesce(sum(b.final_amount) filter (where b.status not in ('cancelled','refunded')),0)::int v from areas a left join bookings b on b.area_id=a.id group by a.id order by n desc");
  const c = channels();
  const setup = [["Online payments", paymentsConfigured()], ["OTP by SMS", process.env.OTP_PROVIDER === "msg91"], ["Email updates", c.email], ["SMS updates", c.sms], ["WhatsApp updates", c.whatsapp]] as const;
  return (
    <Shell admin={me} title="Dashboard" sp={await searchParams}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Total bookings", s!.total], ["New enquiries", s!.enquiries], ["Active bookings", s!.confirmed], ["Completed", s!.completed], ["Cancelled", s!.cancelled], ["Revenue collected", inr(s!.revenue)], ["Pending payments", inr(s!.pending)]].map(([l, v]) => <div key={l as string} className="card"><p className="text-xs text-mute">{l}</p><p className="mt-1 text-2xl font-semibold text-plum">{v}</p></div>)}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Table head={["Top service", "Booked"]} rows={top.map((t) => [t.name, t.n])} />
        <Table head={["Area", "Bookings", "Value"]} rows={byArea.map((a) => [a.name, a.n, inr(a.v)])} />
      </div>
      <div className="card"><h3>Integrations</h3>{setup.map(([l, ok]) => <p key={l} className="text-sm">{l}: {ok ? "configured" : <b>not configured</b>}</p>)}<p className="mt-2"><Link className="underline" href="/admin/bookings">Go to bookings</Link></p></div>
    </Shell>
  );
}
