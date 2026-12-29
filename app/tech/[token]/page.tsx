// Basic technician view: assigned jobs and draft quotations. A technician can never send a price to a customer.
import { notFound, redirect } from "next/navigation";
import { one, q } from "@/lib/db";
import { createQuoteDraft } from "@/lib/booking";
import { AppError, rateLimit } from "@/lib/core";
import { STATUS_LABEL } from "@/lib/format";

export const metadata = { title: "Technician jobs", robots: { index: false } };

async function submit(token: string, bookingId: number, trade: string, f: FormData) {
  "use server";
  let result = "sent";
  try {
    await rateLimit("tech", 30, 600);
    const t = await one("select * from technicians where token=$1 and active", [token]);
    const ok = t && (await one("select 1 from appointments a join bookings b on b.id=a.booking_id where a.booking_id=$1 and a.trade=$2 and a.technician_id=$3 and b.status in ('arrived','inspection_done','in_progress')", [bookingId, trade, t.id]));
    if (!ok) throw new AppError("closed");
    const lines = [0, 1, 2].map((i) => ({ kind: String(f.get(`kind${i}`)), description: String(f.get(`desc${i}`) || "").slice(0, 200), qty: Number(f.get(`qty${i}`) || 1), unit: Math.round(Number(f.get(`unit${i}`) || 0) * 100) }));
    await createQuoteDraft(bookingId, trade, lines, "", `technician: ${t!.name}`);
  } catch (e) { if (!(e instanceof AppError)) throw e; result = "error"; }
  redirect(`/tech/${token}?quote=${result}`);
}

export default async function Tech({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ quote?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const t = await one("select * from technicians where token=$1 and active", [token]);
  if (!t) notFound();
  const jobs = await q("select b.id, b.code, b.status, b.name, b.phone, b.address, a.date, a.slot, a.trade from appointments a join bookings b on b.id=a.booking_id where a.technician_id=$1 and b.status not in ('cancelled','refunded','closed','payment_completed','completed') order by a.date, a.slot", [t.id]);
  const items = await q("select * from booking_items where booking_id = any($1)", [jobs.map((j) => j.id)]);
  return (
    <div className="wrap max-w-xl space-y-4 pt-8"><h1>{t.name}: jobs</h1>
      {sp.quote && <p role="status" className="card">{sp.quote === "sent" ? "Submitted to the office for approval." : "Could not submit. The job may not be open for quotes, or lines are empty."}</p>}
      {!jobs.length && <p className="card">No open jobs.</p>}
      {jobs.map((j) => <div key={`${j.id}-${j.trade}`} className="card text-sm"><h3>{j.code} · {j.date} · {j.slot}</h3><p>{STATUS_LABEL[j.status]}</p><p>{j.name} · <a className="underline" href={`tel:${j.phone}`}>{j.phone}</a></p><p>{[j.address.house, j.address.community, j.address.street, j.address.area, j.address.landmark].filter(Boolean).join(", ")}</p>
        {items.filter((i) => i.booking_id === j.id && i.trade === j.trade).map((i) => <p key={i.id} className="text-mute">{i.name} × {i.qty} {i.issue}</p>)}
        {["arrived", "inspection_done", "in_progress"].includes(j.status) && <form action={submit.bind(null, token, j.id, j.trade)} className="mt-3 space-y-2"><p className="font-medium">Propose a quotation</p>{[0, 1, 2].map((i) => <div key={i} className="grid grid-cols-2 gap-2"><select name={`kind${i}`} aria-label="Type"><option value="labour">Labour</option><option value="material">Material</option></select><input name={`desc${i}`} placeholder="Description" /><input name={`qty${i}`} type="number" min="1" placeholder="Qty" /><input name={`unit${i}`} type="number" min="0" placeholder="₹ each" /></div>)}<button className="btn">Submit to office</button></form>}
      </div>)}
    </div>
  );
}
