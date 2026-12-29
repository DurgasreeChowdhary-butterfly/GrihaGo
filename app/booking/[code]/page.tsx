import Link from "next/link";
import { currentCustomer } from "@/lib/core";
import { canCancel, canReschedule, getBooking, istToday } from "@/lib/booking";
import { paymentsConfigured } from "@/lib/payments";
import { Cancel, Feedback, Login, PayButton, QuoteDecision, Reschedule } from "@/components/account";
import { inr, STATUS_LABEL } from "@/lib/format";

export const metadata = { title: "Your booking", robots: { index: false } };
export default async function Booking({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ new?: string }> }) {
  const [{ code }, sp, me] = await Promise.all([params, searchParams, currentCustomer()]);
  if (!me) return <div className="wrap pt-10"><h1>Sign in to view your booking</h1><Login /></div>;
  const b = await getBooking(code);
  if (!b || b.customer_id !== me.id) return <div className="wrap pt-10"><h1>Booking not found</h1><Link className="btn mt-4" href="/account">My bookings</Link></div>;
  const when = (d: string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  return (
    <div className="wrap max-w-3xl space-y-4 pt-10">
      {sp.new && <div role="status" className="card border-gold"><h2>{b.status === "payment_pending" ? "Booking saved, payment pending" : "Booking confirmed"}</h2><p className="mt-1 text-mute">{b.status === "payment_pending" ? "Complete the payment below to confirm your slot." : "Our team will assign a technician and may call you for details."}</p>{b.status !== "payment_pending" && <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm"><li>The technician's name and number appear on this page once assigned.</li><li>Any extra work is sent here as a quotation for you to approve.</li><li>You can cancel free until the technician is on the way.</li></ol>}</div>}
      <h1>{b.code}</h1>
      <p><span className="chip" data-testid="status">{STATUS_LABEL[b.status]}</span></p>

      {b.quotes.filter((x: any) => x.status !== "draft").map((x: any) => (
        <div key={x.id} className="card border-gold" data-testid="quote"><h2>Quotation</h2>
          <table className="table mt-2"><tbody>{x.lines.map((l: any, i: number) => <tr key={i}><td>{l.description}<span className="block text-xs text-mute">{l.kind}</span></td><td>{l.qty} × {inr(l.unit)}</td><td className="text-right">{inr(l.qty * l.unit)}</td></tr>)}</tbody></table>
          {x.visit_credit > 0 && <p className="mt-2 text-sm">Visit fee adjusted: − {inr(x.visit_credit)}</p>}
          <p className="mt-1 font-semibold">Additional amount: {inr(x.total - x.visit_credit)}</p>
          {x.note && <p className="text-sm text-mute">{x.note}</p>}
          {x.status === "sent" && !["cancelled", "refunded", "closed"].includes(b.status) ? <><p className="mt-2 text-sm">Work on these items starts only if you approve.</p><QuoteDecision code={b.code} quoteId={x.id} /></> : <p className="mt-2 text-sm font-medium capitalize">{x.status}</p>}
        </div>))}

      <div className="card"><h2>Visits</h2>{b.visits.map((v: any) => <div key={v.id} className="mt-3 border-t border-line pt-3"><p className="font-medium">{v.date} · {v.slot}</p><p className="text-sm text-mute">{b.items.filter((i: any) => i.trade === v.trade).map((i: any) => i.name).join(", ")}</p><p className="text-sm">{v.technician ? `Technician: ${v.technician} (${v.technician_phone})` : "Technician not yet assigned"}</p>{canReschedule(b.status) && <Reschedule code={b.code} visitId={v.id} trade={v.trade} today={istToday()} />}</div>)}</div>

      <div className="card"><h2>Services and amount</h2>
        {b.items.map((i: any) => <div key={i.id} className="mt-2 flex justify-between gap-3 text-sm"><span>{i.name} × {i.qty}{i.config && <span className="block text-mute">{i.config}</span>}{i.issue && <span className="block text-mute">Issue: {i.issue}</span>}</span><span>{inr(i.line_total)}</span></div>)}
        <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
          {b.breakdown.minTopUp > 0 && <p>Minimum visit top-up: {inr(b.breakdown.minTopUp)}</p>}{b.breakdown.surcharge > 0 && <p>Area charge: {inr(b.breakdown.surcharge)}</p>}{b.breakdown.discount > 0 && <p>Discount: − {inr(b.breakdown.discount)}</p>}{b.breakdown.tax > 0 && <p>Tax: {inr(b.breakdown.tax)}</p>}
          <p className="font-semibold">Amount: <span data-testid="amount">{inr(b.final_amount)}</span></p><p>Paid: {inr(b.paid)} · Due: <span data-testid="due">{inr(b.due)}</span></p>
          {b.refunds.map((r: any) => <p key={r.id}>Refund {inr(r.amount)}: {r.status}</p>)}
        </div>
        {b.due > 0 && paymentsConfigured() && <div className="mt-3"><PayButton code={b.code} due={b.due} /></div>}
        {b.due > 0 && !paymentsConfigured() && <p className="mt-2 text-sm text-mute">Pay the technician or our team after the service.</p>}
      </div>
      <p className="text-sm text-mute">{[b.address.house, b.address.community, b.address.street, b.address.area, b.address.city, b.address.pincode].filter(Boolean).join(", ")}</p>
      <div className="card"><h2>Progress</h2><ol className="mt-2 space-y-2 text-sm">{b.events.map((e: any) => <li key={e.id} className="flex justify-between gap-3"><span>{STATUS_LABEL[e.status]}{e.note && <span className="block text-mute">{e.note}</span>}</span><span className="text-mute">{when(e.created_at)}</span></li>)}</ol></div>
      {["completed", "payment_completed", "closed"].includes(b.status) && (b.feedback ? <p className="card">Thank you for your {b.feedback.rating}-star feedback.</p> : <Feedback code={b.code} />)}
      <div className="flex flex-wrap gap-2"><Link className="btn-ghost" href={`/booking/${b.code}/invoice`}>Download invoice</Link><Link className="btn-ghost" href="/contact?type=support">Contact support</Link>{canCancel(b.status) && <Cancel code={b.code} />}</div>
    </div>
  );
}
