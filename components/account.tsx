"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, useCart } from "./cart";
import { payNow } from "./checkout";
import { CartItem, inr } from "@/lib/format";

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<unknown>) => { setBusy(true); setError(""); try { await fn(); router.refresh(); } catch (e: any) { setError(e.message); router.refresh(); } finally { setBusy(false); } };
  return { busy, error, run };
}
const Err = ({ e }: { e: string }) => e ? <p role="alert" className="text-sm text-red-700">{e}</p> : null;

export function Login() {
  const { sync } = useCart();
  const { busy, error, run } = useAction();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <div className="card mt-6 max-w-md space-y-3">
      <label className="block"><span>Mobile number</span><input inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      {sent && <label className="block"><span>6-digit code</span><input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} /></label>}
      <Err e={error} />
      <button className="btn" disabled={busy} onClick={() => run(async () => { if (!sent) { await api("otp/send", { phone }); setSent(true); } else { await api("otp/verify", { phone, code }); await sync(); } })}>{sent ? "Verify and sign in" : "Send code"}</button>
    </div>
  );
}

export function Profile({ name, email }: { name: string; email: string }) {
  const { busy, error, run } = useAction();
  const [n, setN] = useState(name);
  const [e, setE] = useState(email);
  const [ok, setOk] = useState(false);
  return (
    <div className="card space-y-3"><h2>Profile</h2>
      <label className="block"><span>Name</span><input value={n} onChange={(x) => setN(x.target.value)} /></label>
      <label className="block"><span>Email</span><input value={e} onChange={(x) => setE(x.target.value)} /></label>
      <Err e={error} />{ok && <p role="status" className="text-sm">Saved.</p>}
      <div className="flex gap-2"><button className="btn" disabled={busy} onClick={() => run(async () => { await api("profile", { name: n, email: e }); setOk(true); })}>Save</button>
        <button className="btn-ghost" onClick={async () => { await api("logout", {}); localStorage.removeItem("gg-cart"); localStorage.removeItem("gg-merged"); location.href = "/"; }}>Sign out</button></div>
    </div>
  );
}

export function Reorder({ items }: { items: CartItem[] }) {
  const { add } = useCart();
  const router = useRouter();
  return <button className="btn-ghost" onClick={() => { items.forEach(add); router.push("/cart"); }}>Book again</button>;
}

export function PayButton({ code, due }: { code: string; due: number }) {
  const { busy, error, run } = useAction();
  return <div><button className="btn" disabled={busy} onClick={() => run(() => payNow(code))}>Pay Now {inr(due)}</button><Err e={error} /></div>;
}

export function QuoteDecision({ code, quoteId }: { code: string; quoteId: number }) {
  const { busy, error, run } = useAction();
  return <div className="mt-3 flex flex-wrap gap-2"><button className="btn" disabled={busy} onClick={() => run(() => api("booking/quote", { code, quoteId, approve: true }))}>Approve quotation</button><button className="btn-ghost" disabled={busy} onClick={() => run(() => api("booking/quote", { code, quoteId, approve: false }))}>Reject</button><Err e={error} /></div>;
}

export function Cancel({ code }: { code: string }) {
  const { busy, error, run } = useAction();
  const [ask, setAsk] = useState(false);
  return <div>{ask ? <span className="flex flex-wrap items-center gap-2 text-sm">Cancel this booking?<button className="btn" disabled={busy} onClick={() => run(() => api("booking/cancel", { code }))}>Yes, cancel</button><button className="btn-ghost" onClick={() => setAsk(false)}>Keep it</button></span> : <button className="btn-ghost" onClick={() => setAsk(true)}>Cancel booking</button>}<Err e={error} /></div>;
}

export function Reschedule({ code, visitId, trade, today }: { code: string; visitId: number; trade: string; today: string }) {
  const { busy, error, run } = useAction();
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<string[] | null>(null);
  return (
    <details className="mt-2 text-sm"><summary className="cursor-pointer underline">Reschedule</summary>
      <input type="date" aria-label="New date" min={today} value={date} onChange={async (e) => { setDate(e.target.value); setSlots((await api(`slots?trade=${trade}&date=${e.target.value}`)).slots); }} />
      <div className="mt-2 flex flex-wrap gap-2">{slots?.map((s) => <button key={s} className="btn-ghost" disabled={busy} onClick={() => run(() => api("booking/reschedule", { code, visitId, date, slot: s }))}>{s}</button>)}{slots?.length === 0 && "No slots that day."}</div>
      <Err e={error} />
    </details>
  );
}

export function Feedback({ code }: { code: string }) {
  const { busy, error, run } = useAction();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  return (
    <div className="card space-y-3"><h2>Rate the service</h2>
      <label className="block"><span>Rating</span><select value={rating} onChange={(e) => setRating(Number(e.target.value))}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}</select></label>
      <label className="block"><span>Comment</span><textarea value={comment} onChange={(e) => setComment(e.target.value)} /></label>
      <Err e={error} /><button className="btn" disabled={busy} onClick={() => run(() => api("booking/feedback", { code, rating, comment }))}>Submit feedback</button>
    </div>
  );
}

export const Print = () => <button className="btn print:hidden" onClick={() => window.print()}>Print or save as PDF</button>;
