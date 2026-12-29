"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, useCart } from "./cart";
import { ImageUpload } from "./service";
import { CartItem, inr, itemKey } from "@/lib/format";
import type { Breakdown } from "@/lib/pricing";

function usePrice(areaId?: number) {
  const { items, ready } = useCart();
  const [coupon, setCoupon] = useState("");
  const [data, setData] = useState<Breakdown | null>(null);
  const [error, setError] = useState("");
  const seq = useRef(0);
  useEffect(() => { try { setCoupon(localStorage.getItem("gg-coupon") || ""); } catch {} }, []);
  useEffect(() => {
    if (!ready) return;
    const n = ++seq.current;
    api("price", { items, areaId, coupon: coupon || undefined }).then((d) => { if (n === seq.current) { setData(d); setError(""); } }).catch((e) => setError(e.message));
  }, [items, areaId, coupon, ready]);
  const apply = useCallback((c: string) => { setCoupon(c); try { localStorage.setItem("gg-coupon", c); } catch {} }, []);
  return { data, error, coupon, apply };
}

export function Totals({ d }: { d: Breakdown }) {
  const Row = ({ l, v }: { l: string; v: string }) => <div className="flex justify-between gap-4 py-1"><span>{l}</span><span>{v}</span></div>;
  return (
    <div className="text-sm">
      <Row l="Services and add-ons" v={inr(d.itemsTotal)} />
      {d.minTopUp > 0 && <><Row l="Minimum visit top-up" v={inr(d.minTopUp)} /><p className="pb-1 text-xs text-mute">Small jobs are topped up to the minimum visit charge. Adding another job of the same type uses up this amount.</p></>}
      {d.surcharge > 0 && <Row l="Area charge" v={inr(d.surcharge)} />}
      <Row l="Subtotal" v={inr(d.subtotal)} />
      {d.discount > 0 && <Row l={`Discount (${d.coupon})`} v={`− ${inr(d.discount)}`} />}
      <Row l={`Taxes${d.taxPercent ? ` (GST ${d.taxPercent}%)` : ""}`} v={inr(d.tax)} />
      <div className="mt-2 flex justify-between border-t border-line pt-2 text-lg font-semibold text-plum"><span>Payable</span><span data-testid="total">{inr(d.total)}</span></div>
      {d.lines.some((l) => l.priceType !== "fixed") && <p className="mt-2 text-xs text-mute">Starting and visit prices are not the final repair cost. Any extra work is quoted for your approval.</p>}
    </div>
  );
}

export function CartView() {
  const { items, update, remove, ready } = useCart();
  const { data, error, coupon, apply } = usePrice();
  const [code, setCode] = useState("");
  if (!ready || (items.length && !data)) return <p className="mt-6">{error || "Loading your cart…"}</p>;
  if (!items.length) return <div className="card mt-6 text-center"><h2>Your cart is empty</h2><p className="mt-2 text-mute">Add services and they will appear here.</p><Link className="btn mt-4" href="/services">Explore Services</Link></div>;
  const d = data!;
  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-3">
        {d.problems.map((p) => <div key={p.key} role="alert" className="card border-red-300"><p>{p.message}</p><button className="btn-ghost mt-2" onClick={() => remove(p.key)}>Remove</button></div>)}
        {d.lines.map((l) => {
          const item = items.find((i) => itemKey(i) === l.key);
          if (!item) return null;
          const set = (patch: Partial<CartItem>) => update(l.key, { ...item, ...patch });
          return (
            <div key={l.key} className="card" data-testid="cart-line">
              <div className="flex justify-between gap-4">
                <div><h3><Link href={`/services/${l.categorySlug}/${l.slug}`}>{l.name}</Link></h3>
                  {l.config && <p className="text-sm text-mute">{l.config}</p>}
                  {l.addons.map((a) => <p key={a.name} className="text-sm text-mute">+ {a.name} ({inr(a.price)})</p>)}
                  <p className="text-sm text-mute">{inr(l.unit)} × {l.qty}</p></div>
                <p className="whitespace-nowrap text-right font-semibold">{l.waived ? <>{inr(0)}<span className="block text-xs font-normal text-mute">visit fee waived</span></> : inr(l.lineTotal)}</p>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                {l.maxQty > 1 && <span className="flex items-center gap-2">
                  <button aria-label={`Decrease ${l.name}`} className="btn-ghost !px-4 text-lg" disabled={l.qty <= 1} onClick={() => set({ qty: item.qty - 1 })}>−</button>{l.qty}
                  <button aria-label={`Increase ${l.name}`} className="btn-ghost !px-4 text-lg" disabled={l.qty >= l.maxQty} onClick={() => set({ qty: item.qty + 1 })}>+</button></span>}
                {(item.options.length > 0 || item.addons.length > 0) && <Link className="underline" href={`/services/${l.categorySlug}/${l.slug}?edit=${encodeURIComponent(l.key)}`}>Change options</Link>}
                <button className="ml-auto min-h-11 px-2 underline" onClick={() => remove(l.key)}>Remove</button>
              </div>
              <label className="mt-3 block"><span>Special instructions</span><input placeholder="For example, ladder needed" maxLength={500} value={item.instructions || ""} onChange={(e) => set({ instructions: e.target.value })} /></label>
            </div>
          );
        })}
        <Link className="btn-ghost" href="/services">Continue shopping</Link>
      </div>
      <aside className="card h-fit space-y-4 lg:sticky lg:top-20">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); apply(code.trim()); }}><input aria-label="Coupon code" placeholder="Coupon code" value={code} onChange={(e) => setCode(e.target.value)} /><button className="btn-ghost">Apply</button></form>
        {d.couponError && <p role="alert" className="text-sm text-red-700">{d.couponError}</p>}
        {coupon && <button className="text-sm underline" onClick={() => { apply(""); setCode(""); }}>Remove coupon {coupon.toUpperCase()}</button>}
        <Totals d={d} />
        {d.visits.length > 1 && <p className="rounded-xl bg-plum/5 p-3 text-sm">These services need {d.visits.length} visits by different specialists. You choose a time for each.</p>}
        {d.problems.length || !d.lines.length ? <button className="btn w-full" disabled>Proceed to Checkout</button> : <Link className="btn w-full" href="/checkout">Proceed to Checkout</Link>}
        <p className="text-center text-xs text-mute">Cancel free until the technician is on the way.</p>
      </aside>
      <div className="dock flex items-center gap-4 lg:hidden"><p className="font-semibold leading-tight text-plum"><span className="block text-xs font-normal text-mute">Payable</span>{inr(d.total)}</p>
        {d.problems.length || !d.lines.length ? <p className="flex-1 text-right text-sm text-red-700">Please fix the item above</p> : <Link className="btn flex-1" href="/checkout">Checkout</Link>}</div>
    </div>
  );
}

declare global { interface Window { Razorpay: any } }
export async function payNow(code: string) {
  const o = await api("payments/order", { code });
  if (!window.Razorpay) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.onload = ok; s.onerror = () => no(new Error("Could not load the payment window. Check your connection.")); document.body.appendChild(s); });
  await new Promise<void>((resolve, reject) => {
    const rz = new window.Razorpay({
      key: o.keyId, order_id: o.orderId, amount: o.amount, currency: "INR", name: "GrihaGo", description: `Booking ${o.code}`,
      prefill: { name: o.name, contact: o.phone, email: o.email }, theme: { color: "#35105c" },
      handler: (r: any) => api("payments/verify", { code, ...r }).then(() => resolve(), reject),
      modal: { ondismiss: () => reject(new Error("Payment was not completed.")) },
    });
    rz.on("payment.failed", () => { api("payments/failed", { code, orderId: o.orderId }).catch(() => {}); reject(new Error("Payment failed. You can try again.")); });
    rz.open();
  });
}

type Props = { areas: { id: number; name: string; city: string }[]; slots: { days: number; closed: string[] }; online: boolean; later: boolean; otpReady: boolean; accepting: boolean; today: string };

export function Checkout({ areas, slots, online, later, otpReady, accepting, today }: Props) {
  const router = useRouter();
  const { items, ready, clear, sync } = useCart();
  const [areaId, setArea] = useState(0);
  const { data: d, coupon } = usePrice(areaId || undefined);
  const [me, setMe] = useState<any>(null);
  const [f, setF] = useState<Record<string, string>>({ name: "", email: "", phone: "", code: "", house: "", community: "", street: "", pincode: "", landmark: "", type: "Home", map: "", instructions: "" });
  const [visits, setVisits] = useState<Record<string, { date: string; slot: string }>>({});
  const [open, setOpen] = useState<Record<string, string[]>>({});
  const [method, setMethod] = useState(later ? "after_service" : "online");
  const [terms, setTerms] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const key = useRef("");
  const set = (k: string) => (e: any) => setF((p) => ({ ...p, [k]: e.target.value }));

  const load = useCallback(async () => {
    const r = await sync();
    if (r.customer) {
      setMe(r);
      const a = r.addresses?.[0];
      setF((p) => ({ ...p, name: p.name || r.customer.name, email: p.email || r.customer.email, ...(a && !p.house ? { house: a.house, community: a.community, street: a.street, pincode: a.pincode, landmark: a.landmark, type: a.type } : {}) }));
      if (a?.areaId) setArea((x) => x || a.areaId);
    }
  }, [sync]);
  useEffect(() => { void load(); try { const a = Number(localStorage.getItem("gg-area")); if (a) setArea(a); } catch {} }, [load]);

  async function pickDate(trade: string, date: string) {
    setVisits((v) => ({ ...v, [trade]: { date, slot: "" } }));
    if (!date) return;
    // Kept per trade and date, so a slow reply for an earlier date cannot show the wrong times.
    try { const r = await api(`slots?trade=${trade}&date=${date}`); setError(""); setOpen((o) => ({ ...o, [`${trade}|${date}`]: r.slots })); }
    catch (e: any) { setError(e.message); }
  }
  const run = async (fn: () => Promise<void>) => { setBusy(true); setError(""); try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(false); } };

  const [done, setDone] = useState(false);
  if (done) return <p className="mt-6">Opening your booking…</p>;
  if (!ready || (items.length > 0 && !d)) return <p className="mt-6">Loading…</p>;
  if (!items.length) return <div className="card mt-6"><p>Your cart is empty.</p><Link className="btn mt-3" href="/services">Explore Services</Link></div>;
  if (!accepting || !otpReady || (!online && !later)) return <Fallback items={d?.lines.map((l) => `${l.name} x${l.qty}`).join(", ") || ""} />;

  const max = new Date(Date.parse(today) + slots.days * 86400000).toISOString().slice(0, 10);
  const days = Array.from({ length: Math.min(slots.days, 6) + 1 }, (_, i) => new Date(Date.parse(today) + i * 86400000).toISOString().slice(0, 10)).filter((x) => !slots.closed.includes(x));
  const steps = [
    { id: "step-contact", label: "Contact", todo: !me ? "verify your mobile number" : f.name.trim().length < 2 ? "enter your full name" : "" },
    { id: "step-address", label: "Address", todo: !areaId ? "choose your area" : !f.house.trim() ? "enter your house or flat number" : f.street.trim().length < 2 ? "enter your street" : !/^\d{6}$/.test(f.pincode) ? "enter your 6-digit PIN code" : "" },
    { id: "step-time", label: "Time", todo: d!.visits.every((v) => visits[v.trade]?.slot) ? "" : d!.visits.length > 1 ? "choose a time for every visit" : "choose a date and time" },
    { id: "step-confirm", label: "Confirm", todo: terms ? "" : "accept the terms" },
  ];
  const next = steps.find((x) => x.todo);
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ block: "start" });
  const submit = () => run(async () => {
    if (next) { goTo(next.id); throw new Error(`Please ${next.todo}.`); }
    key.current ||= crypto.randomUUID();
    const withPhotos = items.map((i, n) => n === 0 && photos.length ? { ...i, images: [...(i.images || []), ...photos].slice(0, 4) } : i);
    let res;
    try {
      res = await api("bookings", {
        items: withPhotos, areaId, coupon: coupon || undefined, name: f.name, email: f.email,
        address: { house: f.house, community: f.community, street: f.street, pincode: f.pincode, landmark: f.landmark, type: f.type, map: f.map },
        visits: d!.visits.map((v) => ({ trade: v.trade, ...(visits[v.trade] || { date: "", slot: "" }) })),
        paymentMethod: method, instructions: f.instructions, idempotencyKey: key.current, acceptTerms: terms,
      });
    } catch (e) { key.current = ""; throw e; }
    setDone(true); clear(); try { localStorage.removeItem("gg-coupon"); } catch {}
    if (res.method === "online") await payNow(res.code).catch(() => {});
    router.push(`/booking/${res.code}?new=1`);
  });

  return (
    <>
    <ol className="sticky top-16 z-20 -mx-4 mt-3 grid grid-cols-4 gap-1 bg-ivory px-4 py-2 text-xs lg:static lg:mx-0 lg:max-w-xl lg:px-0">
      {steps.map((x) => <li key={x.id}><button type="button" aria-current={next?.id === x.id ? "step" : undefined} onClick={() => goTo(x.id)} className={`min-h-11 w-full cursor-pointer border-t-4 pt-1 text-left ${!x.todo ? "border-plum text-plum" : next?.id === x.id ? "border-gold font-semibold text-ink" : "border-line text-mute"}`}>{x.label}{!x.todo && " ✓"}</button></li>)}
    </ol>
    <div className="mt-3 grid gap-4 *:min-w-0 lg:grid-cols-[1.6fr_1fr] lg:gap-6">
      <div className="space-y-4">
        <section id="step-contact" className="card scroll-mt-32 space-y-3"><h2>1. Your mobile number</h2>
          {me ? <p>Verified: +91 {me.customer.phone} ✓</p> : <>
            <p className="text-sm text-mute">No password or sign-up needed. We verify your number with a one-time code.</p>
            <div className="flex gap-2"><input aria-label="Mobile number" inputMode="numeric" maxLength={10} autoComplete="tel-national" placeholder="10-digit mobile" value={f.phone} onChange={set("phone")} /><button className="btn-ghost whitespace-nowrap" disabled={busy} onClick={() => run(async () => { await api("otp/send", { phone: f.phone }); setSent(true); })}>{sent ? "Send again" : "Send code"}</button></div>
            {sent && <div className="flex gap-2"><input aria-label="Verification code" inputMode="numeric" maxLength={6} autoComplete="one-time-code" placeholder="6-digit code" value={f.code} onChange={set("code")} /><button className="btn" disabled={busy} onClick={() => run(async () => { await api("otp/verify", { phone: f.phone, code: f.code }); await load(); })}>Verify</button></div>}
          </>}
          <div className="grid gap-3 sm:grid-cols-2"><label><span>Full name</span><input value={f.name} onChange={set("name")} autoComplete="name" /></label><label><span>Email (optional)</span><input type="email" value={f.email} onChange={set("email")} autoComplete="email" /></label></div>
        </section>

        <section id="step-address" className="card scroll-mt-32 space-y-3"><h2>2. Service address</h2>
          <label className="block"><span>Area</span><select value={areaId} onChange={(e) => setArea(Number(e.target.value))}><option value={0}>Choose your area</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          <p className="text-sm">Area not listed? <Link className="underline" href="/contact?type=area">Send an enquiry</Link>.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {[["house", "House / flat number"], ["community", "Apartment / community name (optional)"], ["street", "Street"], ["pincode", "PIN code"], ["landmark", "Landmark (optional)"]].map(([k, l]) => <label key={k}><span>{l}</span><input value={f[k]} onChange={set(k)} inputMode={k === "pincode" ? "numeric" : undefined} maxLength={k === "pincode" ? 6 : 120} /></label>)}
            <label><span>City</span><input value="Tirupati" readOnly /></label>
            <label><span>Address type</span><select value={f.type} onChange={set("type")}>{["Home", "Apartment", "Villa", "Office"].map((t) => <option key={t}>{t}</option>)}</select></label>
          </div>
          <button type="button" className="btn-ghost" onClick={() => navigator.geolocation?.getCurrentPosition((p) => setF((x) => ({ ...x, map: `${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}` })), () => setError("Location was not shared."))}>{f.map ? "Location attached ✓" : "Attach my map location (optional)"}</button>
        </section>

        <section id="step-time" className="card scroll-mt-32 space-y-4"><h2>3. Date and time</h2>
          {d!.visits.length > 1 && <p className="text-sm text-mute">Your services need {d!.visits.length} separate visits.</p>}
          {d!.visits.map((v) => (
            <fieldset key={v.trade} className="min-w-0 rounded-xl border border-line p-3" data-testid={`visit-${v.trade}`}>
              <legend className="px-1 text-sm font-medium">{v.services.join(", ")}</legend>
              <div className="rail !mx-0 mb-3 !px-0" role="group" aria-label="Next few days">{days.map((x) => { const t = new Date(x); const part = (o: Intl.DateTimeFormatOptions) => t.toLocaleDateString("en-IN", { ...o, timeZone: "UTC" }); return <button type="button" key={x} aria-pressed={visits[v.trade]?.date === x} onClick={() => pickDate(v.trade, x)} className="pill !min-w-16 !flex-col !justify-center !gap-0 !rounded-xl !px-3 !py-1.5"><span className="text-xs">{x === today ? "Today" : part({ weekday: "short" })}</span><span className="font-semibold">{part({ day: "numeric", month: "short" })}</span></button>; })}</div>
              <label className="block"><span>Preferred date</span><input type="date" min={today} max={max} value={visits[v.trade]?.date || ""} onChange={(e) => pickDate(v.trade, e.target.value)} /></label>
              {visits[v.trade]?.date && <div className="mt-3 grid grid-cols-2 gap-2" aria-live="polite">{(open[`${v.trade}|${visits[v.trade].date}`] || []).map((s) => <button type="button" key={s} aria-pressed={visits[v.trade].slot === s} className="pill !flex-col !justify-center !gap-0 !rounded-xl !px-2 !py-2" onClick={() => setVisits((x) => ({ ...x, [v.trade]: { ...x[v.trade], slot: s } }))}><span className="text-xs">{Number(s.slice(0, 2)) < 12 ? "Morning" : Number(s.slice(0, 2)) < 16 ? "Afternoon" : "Evening"} </span><span className="font-semibold">{s}</span></button>)}
                {!open[`${v.trade}|${visits[v.trade].date}`] && <p className="col-span-2 text-sm text-mute">Checking times…</p>}
                {open[`${v.trade}|${visits[v.trade].date}`]?.length === 0 && <p className="col-span-2 text-sm text-mute">No slots on this date. Try another day.</p>}</div>}
            </fieldset>
          ))}
          <label className="block"><span>Special instructions / issue description</span><textarea rows={3} value={f.instructions} onChange={set("instructions")} /></label>
          <ImageUpload value={photos} onChange={setPhotos} />
        </section>

        <section className="card space-y-2"><h2>4. Payment</h2>
          {online && <label className="flex min-h-11 items-center gap-3"><input type="radio" checked={method === "online"} onChange={() => setMethod("online")} />Pay now online (UPI, cards and more via Razorpay)</label>}
          {later && <label className="flex min-h-11 items-center gap-3"><input type="radio" checked={method === "after_service"} onChange={() => setMethod("after_service")} />Pay after service / inspection</label>}
          {!online && <p className="text-sm text-mute">Online payment is not available yet.</p>}
        </section>
      </div>

      <aside id="step-confirm" className="card h-fit scroll-mt-32 space-y-4 lg:sticky lg:top-20">
        <h2>Summary</h2>
        {d!.lines.map((l) => <div key={l.key} className="flex justify-between gap-3 text-sm"><span>{l.name} × {l.qty}{l.config && <span className="block text-mute">{l.config}</span>}</span><span>{inr(l.lineTotal)}</span></div>)}
        {(f.name || f.house) && <p className="border-t border-line pt-2 text-sm text-mute">{f.name}{me && ` · ${me.customer.phone}`}<br />{[f.house, f.community, f.street, areas.find((a) => a.id === areaId)?.name, f.pincode].filter(Boolean).join(", ")}</p>}
        {d!.visits.map((v) => visits[v.trade]?.slot && <p key={v.trade} className="text-sm"><span className="font-medium">{new Date(visits[v.trade].date).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })} · {visits[v.trade].slot}</span><span className="block text-mute">{v.services.join(", ")}</span></p>)}
        <Totals d={d!} />
        {d!.couponError && <p className="text-sm text-red-700">{d!.couponError}</p>}
        <label className="flex gap-3 text-sm"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} /><span className="!mb-0 !text-ink">I accept the <Link className="underline" target="_blank" href="/policies/terms">terms</Link> and <Link className="underline" target="_blank" href="/policies/cancellation-and-rescheduling">cancellation policy</Link>. Free until the technician is on the way.</span></label>
        {/* On phones this floats above the action bar, so an error in any step is seen. */}
        {error && <p role="alert" className="text-sm text-red-700 max-lg:fixed max-lg:inset-x-4 max-lg:bottom-24 max-lg:z-50 max-lg:rounded-xl max-lg:border max-lg:border-red-300 max-lg:bg-white max-lg:p-3 max-lg:shadow-lg">{error}</p>}
        <button className="btn hidden w-full lg:inline-flex" disabled={busy || !me || !areaId || !terms} onClick={submit}>{method === "online" ? "Pay Now" : "Confirm Booking"}</button>
        {next && <p className="text-xs text-mute">To finish, {next.todo}.</p>}
      </aside>
      <div className="dock flex items-center gap-4 lg:hidden"><p className="shrink-0 font-semibold leading-tight text-plum"><span className="block text-xs font-normal text-mute">Payable</span>{inr(d!.total)}</p>
        <button type="button" className="btn flex-1" disabled={busy} onClick={() => next ? goTo(next.id) : submit()}>{next ? `Next: ${next.label.toLowerCase()}` : method === "online" ? "Pay Now" : "Confirm Booking"}</button></div>
    </div>
    </>
  );
}

function Fallback({ items }: { items: string }) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  if (sent) return <p role="status" className="card mt-6">Thank you. We will call to confirm your booking.</p>;
  return (
    <form className="card mt-6 max-w-lg space-y-3" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); try { await api("enquiry", { type: "booking", name: f.get("name"), phone: f.get("phone"), message: `Booking request: ${items}. ${f.get("when")}` }); setSent(true); } catch (x: any) { setError(x.message); } }}>
      <h2>Request your booking</h2><p className="text-mute">Online checkout is not available right now. Send the request and we will call you.</p>
      <label className="block"><span>Name</span><input name="name" required /></label><label className="block"><span>Mobile number</span><input name="phone" required pattern="[6-9][0-9]{9}" /></label><label className="block"><span>Address and preferred time</span><textarea name="when" /></label>
      {error && <p role="alert" className="text-red-700">{error}</p>}<button className="btn">Send booking request</button>
    </form>
  );
}
