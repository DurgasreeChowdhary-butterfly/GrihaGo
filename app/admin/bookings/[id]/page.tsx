import Link from "next/link";
import { notFound } from "next/navigation";
import { NEXT, requireAdmin } from "@/lib/admin";
import { one, q } from "@/lib/db";
import { canCancel, getBooking } from "@/lib/booking";
import { inr, STATUS_LABEL } from "@/lib/format";
import { approveAndSend, assign, cancel, changeStatus, draftQuote, finalAmount, notes, recordPayment, refund } from "../../actions";
import { Shell } from "../../ui";

export default async function Booking({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const me = await requireAdmin("bookings");
  const { id } = await params;
  const row = await one("select code from bookings where id=$1", [Number(id) || 0]);
  if (!row) notFound();
  const b = (await getBooking(row.code))!;
  const techs = await q("select * from technicians where active order by name");
  const trades = [...new Set(b.items.map((i: any) => i.trade))] as string[];
  const next = NEXT[b.status] || [];
  return (
    <Shell admin={me} title={b.code} sp={await searchParams}>
      <p><span className="chip" data-testid="status">{STATUS_LABEL[b.status]}</span></p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card text-sm"><h3>Customer</h3><p>{b.name} · <a className="underline" href={`tel:${b.phone}`}>{b.phone}</a> {b.email}</p><p>{[b.address.type, b.address.house, b.address.community, b.address.street, b.address.landmark, b.address.area, b.address.pincode].filter(Boolean).join(", ")}</p>{b.address.map && <a className="underline" href={`https://maps.google.com/?q=${b.address.map}`}>Map</a>}<p className="mt-2 text-mute">{b.instructions}</p><Link className="underline" href={`/booking/${b.code}/invoice`}>Invoice</Link></div>
        <div className="card text-sm"><h3>Services</h3>{b.items.map((i: any) => <div key={i.id} className="border-t border-line py-1">{i.name} × {i.qty} — {inr(i.line_total)}<span className="block text-mute">{[i.config, i.instructions, i.issue].filter(Boolean).join(" · ")}</span>{i.images.map((n: string, k: number) => <a key={n} className="mr-2 underline" href={`/api/files/${n}`} target="_blank">Photo {k + 1}</a>)}</div>)}
          <p className="mt-2 font-semibold">Amount {inr(b.final_amount)} · Paid {inr(b.paid)} · Due {inr(b.due)}</p></div>
      </div>

      <div className="card space-y-2"><h3>Visits and technicians</h3>{b.visits.map((v: any) => (
        <form key={v.id} action={assign.bind(null, b.id, v.id)} className="flex flex-wrap items-center gap-2 text-sm"><span className="min-w-56">{v.trade} · {v.date} · {v.slot}</span>
          <select aria-label={`Technician for ${v.trade}`} name="technician" className="!w-64" defaultValue={v.technician_id || ""}><option value="">Choose technician</option>{techs.map((t) => <option key={t.id} value={t.id}>{t.name}{t.skills.includes(v.trade) ? "" : " (other skill)"}{t.available ? "" : " (unavailable)"}</option>)}</select>
          <button className="btn-ghost">Assign</button></form>))}
        {!techs.length && <p className="text-sm">Add technicians first under <Link className="underline" href="/admin/m/technicians">Technicians</Link>.</p>}
      </div>

      {next.length > 0 && <form action={changeStatus.bind(null, b.id)} className="card flex flex-wrap gap-2"><select aria-label="New status" name="status" className="!w-64">{next.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select><input name="note" placeholder="Note shown to customer (optional)" className="!w-72" /><button className="btn">Update status</button></form>}

      <div className="card space-y-3"><h3>Quotations</h3>
        {b.quotes.map((x: any) => <div key={x.id} className="border-t border-line pt-2 text-sm">#{x.id} · <b>{x.status}</b> · {inr(x.total)}{x.visit_credit ? ` less visit ${inr(x.visit_credit)}` : ""} · by {x.created_by}<ul className="text-mute">{x.lines.map((l: any, i: number) => <li key={i}>{l.kind}: {l.description} — {l.qty} × {inr(l.unit)}</li>)}</ul>{x.status === "draft" && <form action={approveAndSend.bind(null, b.id, x.id)}><button className="btn mt-1">Approve and send to customer</button></form>}</div>)}
        {!["cancelled", "refunded", "closed", "payment_pending"].includes(b.status) && <form action={draftQuote.bind(null, b.id)} className="space-y-2 border-t border-line pt-3"><p className="text-sm font-medium">New quotation</p>
          <select aria-label="Trade" name="trade" className="!w-48">{trades.map((t) => <option key={t}>{t}</option>)}</select>
          {[0, 1, 2, 3, 4].map((i) => <div key={i} className="grid grid-cols-[1fr_2fr_0.6fr_1fr] gap-2"><select aria-label="Line type" name={`kind${i}`}><option value="labour">Labour</option><option value="material">Material</option><option value="other">Other</option></select><input aria-label={`Description ${i + 1}`} name={`desc${i}`} placeholder="Description" /><input aria-label={`Qty ${i + 1}`} name={`qty${i}`} type="number" min="1" placeholder="Qty" /><input aria-label={`Unit price ${i + 1}`} name={`unit${i}`} type="number" min="0" step="0.01" placeholder="₹ each" /></div>)}
          <input name="note" placeholder="Note to customer" /><button className="btn-ghost">Save draft</button></form>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <form action={recordPayment.bind(null, b.id)} className="card space-y-2"><h3>Record cash / direct payment</h3><input aria-label="Payment amount" name="amount" type="number" step="0.01" defaultValue={b.due / 100 || ""} /><select aria-label="Payment method" name="method"><option>cash</option><option>upi to business</option><option>bank transfer</option></select><button className="btn-ghost">Record payment</button></form>
        <form action={finalAmount.bind(null, b.id)} className="card space-y-2"><h3>Final job value</h3><p className="text-xs text-mute">Can be reduced, or restored up to the approved amount. Extra work needs a quotation.</p><input aria-label="Final amount" name="amount" type="number" step="0.01" defaultValue={b.final_amount / 100} /><input name="reason" placeholder="Reason" /><button className="btn-ghost">Update amount</button></form>
      </div>

      {b.payments.length + b.refunds.length > 0 && <div className="card text-sm"><h3>Money</h3>{b.payments.map((p: any) => <p key={p.id}>{p.provider} {inr(p.amount)} — {p.status} {p.method}</p>)}{b.refunds.map((r: any) => <div key={r.id} className="flex flex-wrap items-center gap-2">Refund {inr(r.amount)} — {r.status}{r.status === "requested" && me.role === "owner" && <><form action={refund.bind(null, r.id, true, `/admin/bookings/${b.id}`)}><button className="underline">Process</button></form><form action={refund.bind(null, r.id, false, `/admin/bookings/${b.id}`)}><button className="underline">Reject</button></form></>}</div>)}</div>}

      <form action={notes.bind(null, b.id)} className="card space-y-2"><h3>Internal notes</h3><textarea aria-label="Internal notes" name="notes" defaultValue={b.internal_notes} /><button className="btn-ghost">Save notes</button></form>
      {canCancel(b.status) && <form action={cancel.bind(null, b.id)} className="card flex flex-wrap gap-2"><input name="reason" placeholder="Cancellation reason" className="!w-72" /><button className="btn-ghost !text-red-700">Cancel booking</button></form>}
      <div className="card text-sm"><h3>History</h3>{b.events.map((e: any) => <p key={e.id}>{new Date(e.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} — {STATUS_LABEL[e.status]} ({e.actor}) {e.note}</p>)}{b.feedback && <p className="mt-2">Feedback: {b.feedback.rating}★ {b.feedback.comment}</p>}</div>
    </Shell>
  );
}
