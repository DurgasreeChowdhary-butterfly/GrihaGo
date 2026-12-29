"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, useCart } from "./cart";
import { ServiceIcon, TINT, UiIcon } from "./art";
import { AVAIL_LABEL, CartItem, inr, itemKey, priceLabel, TYPE_LABEL } from "@/lib/format";

export type Card = { id: number; slug: string; category_slug: string; category: string; trade: string; name: string; short: string; subcategory: string; price: number; price_type: string; status: string; duration_min: number | null; image: string | null; popular: boolean; has_options: boolean };

export function Picture({ image, trade, name, className = "h-40", iconSize = 48 }: { image: string | null; trade: string; name: string; className?: string; iconSize?: number }) {
  if (image) return <img src={`/api/files/${image}`} alt={name} loading="lazy" className={`w-full rounded-xl object-cover ${className}`} />;
  return <div className={`grid w-full place-items-center rounded-xl text-plum ${TINT[trade] || "bg-plum/5"} ${className}`}><ServiceIcon name={name} trade={trade} size={iconSize} /></div>;
}

// A compact row on phones, so several services fit on one screen; a full card from the sm breakpoint up.
export function ServiceCard({ s }: { s: Card }) {
  const { add, items } = useCart();
  const href = `/services/${s.category_slug}/${s.slug}`;
  const inCart = items.some((i) => i.serviceId === s.id);
  const prefix = s.price_type === "starting" ? "Starting from" : s.price_type === "inspection" ? "Visit fee" : "";
  return (
    <article className="card relative flex gap-3 !p-3 transition sm:flex-col sm:hover:border-gold" data-testid="service-card">
      <div className="w-[5.5rem] shrink-0 sm:w-full"><Picture image={s.image} trade={s.trade} name={s.name} className="h-[5.5rem] sm:h-32" iconSize={40} /></div>
      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:gap-2 sm:px-1">
        {/* The title link covers the card; buttons sit above it. */}
        <h3 className="leading-snug"><Link href={href} className="after:absolute after:inset-0 after:rounded-2xl">{s.name}</Link></h3>
        <p className="hidden text-sm text-mute sm:block">{s.short}</p>
        <p className="text-xs text-mute">{TYPE_LABEL[s.price_type]}{s.duration_min ? ` · about ${s.duration_min} min` : ""}{s.status !== "available" && ` · ${AVAIL_LABEL[s.status]}`}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="font-semibold text-plum">{prefix && <span className="block text-xs font-normal text-mute">{prefix}</span>}{inr(s.price)}</p>
          {s.status === "available" ? (
            s.has_options ? <Link className="btn relative z-10 !px-4" href={href}>Choose options</Link>
              : <button className="btn relative z-10 !px-4" aria-label={`${inCart ? "In cart: add one more" : "Add to cart"}, ${s.name}`} disabled={inCart && s.price_type === "inspection"} onClick={() => add({ serviceId: s.id, qty: 1, options: [], addons: [] })}>{inCart ? (s.price_type === "inspection" ? "Added ✓" : "Add one more") : "Add to Cart"}</button>
          ) : <Link className="btn-ghost relative z-10 !px-4" href={`${href}#enquire`}>{s.status === "enquiry" ? "Request a Quote" : "Ask about it"}</Link>}
        </div>
      </div>
    </article>
  );
}

export function ImageUpload({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [error, setError] = useState("");
  return (
    <div>
      <label><span>Photos of the problem (optional, up to 4)</span>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file || value.length >= 4) return;
          const fd = new FormData(); fd.set("file", file);
          const res = await fetch("/api/upload", { method: "POST", body: fd });
          const data = await res.json();
          if (res.ok) { onChange([...value, data.name]); setError(""); } else setError(data.error);
          e.target.value = "";
        }} /></label>
      {value.length > 0 && <p className="mt-1 text-xs text-mute">{value.length} photo(s) attached <button type="button" className="underline" onClick={() => onChange([])}>Remove</button></p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}

type Opt = { id: number; grp: string; label: string; price_delta: number };
export function Configure({ s, options, addons }: { s: Card & { max_qty: number; needs_issue: boolean }; options: Opt[]; addons: { id: number; name: string; price: number }[] }) {
  const { add, update, items, ready } = useCart();
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const groups = [...new Set(options.map((o) => o.grp))];
  const [picked, setPicked] = useState<Record<string, number>>(Object.fromEntries(groups.map((g) => [g, options.find((o) => o.grp === g)!.id])));
  const [extra, setExtra] = useState<number[]>([]);
  const [qty, setQty] = useState(1);
  const [issue, setIssue] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [added, setAdded] = useState(false);

  useEffect(() => {
    try {
      const seen: number[] = JSON.parse(localStorage.getItem("gg-recent") || "[]");
      localStorage.setItem("gg-recent", JSON.stringify([s.id, ...seen.filter((x) => x !== s.id)].slice(0, 4)));
    } catch {}
  }, [s.id]);

  // Opened from the cart with ?edit=: load that line and replace it on save.
  useEffect(() => {
    if (!ready) return;
    const key = new URLSearchParams(window.location.search).get("edit");
    const line = items.find((i) => i.serviceId === s.id && itemKey(i) === key);
    if (!key || !line) return;
    setEditing(key); setQty(line.qty); setExtra(line.addons); setIssue(line.issue || ""); setImages(line.images || []);
    setPicked(Object.fromEntries(groups.map((g) => [g, (options.find((o) => o.grp === g && line.options.includes(o.id)) || options.find((o) => o.grp === g))!.id])));
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => {
    if (!editing) return add(item());
    update(editing, { ...items.find((i) => itemKey(i) === editing), ...item() });
    setEditing(itemKey(item()));
  };

  const unit = s.price + options.filter((o) => Object.values(picked).includes(o.id)).reduce((a, o) => a + o.price_delta, 0) + addons.filter((a) => extra.includes(a.id)).reduce((t, a) => t + a.price, 0);
  const item = (): CartItem => ({ serviceId: s.id, qty, options: Object.values(picked), addons: extra, issue, images });

  return (
    <div className="card space-y-4">
      <p className="font-display text-2xl font-semibold text-plum" data-testid="price">{priceLabel(s.price_type, unit)}</p>
      {groups.map((g) => (
        <label key={g} className="block"><span>{g}</span>
          <select value={picked[g]} onChange={(e) => setPicked({ ...picked, [g]: Number(e.target.value) })}>
            {options.filter((o) => o.grp === g).map((o) => <option key={o.id} value={o.id}>{o.label}{o.price_delta ? ` (+${inr(o.price_delta)})` : ""}</option>)}
          </select></label>
      ))}
      {addons.length > 0 && <fieldset><legend className="mb-1 text-sm text-mute">Add-ons</legend>
        {addons.map((a) => <label key={a.id} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" checked={extra.includes(a.id)} onChange={(e) => setExtra(e.target.checked ? [...extra, a.id] : extra.filter((x) => x !== a.id))} />{a.name} <span className="ml-auto">+{inr(a.price)}</span></label>)}
      </fieldset>}
      {s.max_qty > 1 && <div className="flex items-end gap-2">
        <button type="button" aria-label="Fewer" className="btn-ghost !px-4 text-lg" disabled={qty <= 1} onClick={() => setQty(qty - 1)}>−</button>
        <label className="block flex-1"><span>Quantity</span><input className="text-center" type="number" inputMode="numeric" min={1} max={s.max_qty} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(s.max_qty, Number(e.target.value) || 1)))} /></label>
        <button type="button" aria-label="More" className="btn-ghost !px-4 text-lg" disabled={qty >= s.max_qty} onClick={() => setQty(qty + 1)}>+</button>
      </div>}
      {s.needs_issue && <>
        <label className="block"><span>Describe the issue (optional)</span><textarea rows={3} maxLength={1000} value={issue} onChange={(e) => setIssue(e.target.value)} /></label>
        <ImageUpload value={images} onChange={setImages} />
      </>}
      <div className="dock">
        {added && <p role="status" className="mb-2 flex items-center justify-between text-sm font-medium text-plum"><span>{editing ? "Updated." : "Added to your cart."}</span> <Link className="underline" href="/cart">View cart</Link></p>}
        <div className="flex items-center gap-2">
          <p className="mr-1 shrink-0 font-semibold leading-tight text-plum lg:hidden"><span className="block text-xs font-normal text-mute">{s.price_type === "starting" ? "From" : s.price_type === "inspection" ? "Visit fee" : "Total"}</span>{inr(unit * qty)}</p>
          <button className="btn-ghost flex-1 !px-3" onClick={() => { save(); setAdded(true); }}>{editing ? "Update cart" : "Add to Cart"}</button>
          <button className="btn flex-1 !px-3" onClick={() => { save(); router.push("/cart"); }}>{editing ? "Save and view cart" : "Book Now"}</button>
        </div>
      </div>
    </div>
  );
}

export function RecentlyViewed({ all, current }: { all: Card[]; current?: number }) {
  const [list, setList] = useState<Card[]>([]);
  useEffect(() => {
    try { const ids: number[] = JSON.parse(localStorage.getItem("gg-recent") || "[]"); setList(ids.filter((i) => i !== current).map((i) => all.find((s) => s.id === i)!).filter(Boolean).slice(0, 3)); } catch {}
  }, [all, current]);
  if (!list.length) return null;
  return <section className="wrap mt-12"><h2>Recently viewed</h2><div className="mt-3 flex flex-wrap gap-2">{list.map((s) => <Link key={s.id} className="btn-ghost" href={`/services/${s.category_slug}/${s.slug}`}>{s.name}</Link>)}</div></section>;
}

// Everyday words people type that are not in the service names.
const KEYWORDS: Record<string, string> = { electrical: "electrician current power", ac: "ac repair aircon air conditioner", plumbing: "plumber", appliance: "repair", cleaning: "cleaner", carpentry: "carpenter", painting: "painter", car: "vehicle" };

export function Catalogue({ services, categories, initialQuery, initialCategory, initialBookable = false }: { initialBookable?: boolean; services: Card[]; categories: { slug: string; name: string; trade: string }[]; initialQuery: string; initialCategory: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [cat, setCat] = useState(initialCategory);
  const [sub, setSub] = useState("");
  const [sort, setSort] = useState("popular");
  const [open, setOpen] = useState(initialBookable);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const inCat = services.filter((s) => !cat || s.category_slug === cat);
  const subs = cat ? [...new Set(inCat.map((s) => s.subcategory).filter(Boolean))] : [];
  const list = inCat.filter((s) => (!sub || s.subcategory === sub) && (!open || s.status === "available") && words.every((w) => `${s.name} ${s.category} ${s.subcategory} ${KEYWORDS[s.trade] || ""}`.toLowerCase().includes(w)))
    .sort((a, b) => sort === "low" ? a.price - b.price : sort === "high" ? b.price - a.price : Number(b.status === "available") - Number(a.status === "available") || Number(b.popular) - Number(a.popular));
  return (
    <>
      <div className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute"><UiIcon name="search" size={20} /></span>
        <input type="search" className="!pl-10" aria-label="Search services" placeholder="Try fan, tap or AC repair" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
      <div className="sticky top-16 z-20 -mx-4 mt-3 bg-ivory px-4 py-2 md:static md:mx-0 md:px-0">
        <div className="rail md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Categories">
          {initialCategory ? <Link className="pill" href="/services">All</Link> : <button className="pill" aria-pressed={!cat} onClick={() => { setCat(""); setSub(""); }}>All</button>}
          {categories.map((c) => initialCategory ? <Link key={c.slug} className="pill" aria-current={cat === c.slug ? "page" : undefined} href={`/services/${c.slug}`}>{c.name}</Link>
            : <button key={c.slug} className="pill" aria-pressed={cat === c.slug} onClick={() => { setCat(c.slug); setSub(""); }}>{c.name}</button>)}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 md:max-w-xl">
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="popular">Popular first</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
        {subs.length > 0 && <select aria-label="Subcategory" value={sub} onChange={(e) => setSub(e.target.value)}><option value="">All types</option>{subs.map((s) => <option key={s}>{s}</option>)}</select>}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-sm"><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />Bookable now only</label><p className="text-mute" aria-live="polite">{list.length} {list.length === 1 ? "service" : "services"}</p></div>
      {list.length ? <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{list.map((s) => <ServiceCard key={s.id} s={s} />)}</div>
        : <div className="card mt-6 text-center"><p>No services match. Try another word, or tell us what you need.</p><Link className="btn mt-3" href="/contact">Request a Quote</Link></div>}
    </>
  );
}

export function EnquiryForm({ type = "contact", message = "", label = "Send enquiry" }: { type?: string; message?: string; label?: string }) {
  const [state, setState] = useState<{ done?: boolean; error?: string }>({});
  if (state.done) return <p role="status" className="card">Thank you. We have received your message and will call you.</p>;
  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      try { await api("enquiry", { type, name: f.get("name"), phone: f.get("phone"), message: f.get("message") }); setState({ done: true }); }
      catch (err: any) { setState({ error: err.message }); }
    }}>
      <label className="block"><span>Your name</span><input name="name" required minLength={2} autoComplete="name" /></label>
      <label className="block"><span>Mobile number</span><input name="phone" required inputMode="numeric" pattern="[6-9][0-9]{9}" title="10-digit mobile number" autoComplete="tel-national" /></label>
      <label className="block"><span>Message</span><textarea name="message" rows={3} defaultValue={message} /></label>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button className="btn">{label}</button>
    </form>
  );
}
