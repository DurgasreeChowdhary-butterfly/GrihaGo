import Link from "next/link";
import { getSettings } from "@/lib/core";
import { areas, cards, categories } from "@/lib/catalog";
import { q } from "@/lib/db";
import { ServiceCard } from "@/components/service";
import { Icon, TINT, TirupatiHomes, UiIcon } from "@/components/art";
import { AreaPicker } from "@/components/area";
import { AVAIL_LABEL, inr } from "@/lib/format";

// Everyday problems, each linked to the service that handles it. One disappears if its service is not bookable.
const PROBLEMS = [
  ["Fan not working", "fan-repair"], ["AC not cooling", "ac-cooling-issue-diagnosis"], ["Leaking tap", "tap-and-mixer-repair"], ["Power keeps tripping", "mcb-and-fuse-repair"],
  ["Blocked drain", "drain-blockage-removal"], ["AC dripping water", "ac-water-leakage-inspection"], ["Water motor trouble", "water-motor-installation-and-repair"], ["Flush not working", "toilet-flush-repair"],
];
const HOMES = [
  ["Apartments", "Add your flat number and community at checkout so the technician finds the right door."],
  ["Family homes", "Fans, wiring, taps, drains and the water motor, handled in one booking."],
  ["Villas", "Several jobs at once? Each specialist gets a separate visit at a time you choose."],
];
const STEPS = [["Choose", "Add one or many services to your cart."], ["Schedule", "Pick your area, date and time."], ["We visit", "A technician is assigned and you can follow the status."], ["Approve and pay", "Extra work is quoted first. You decide."]];
const PRICES = [["Fixed price", "The labour price for a clearly defined job."], ["Starting price", "The minimum for a standard job. Extra scope is quoted first."], ["Inspection and quote", "Pay a visit fee, get an itemised quote. The fee is adjusted against work you approve."]];

export default async function Home() {
  const [{ content, contact, rules }, cats, all, zones, faqs, praise, most] = await Promise.all([
    getSettings(), categories(), cards(), areas(),
    q("select * from faqs where service_id is null order by sort limit 6"),
    q("select * from testimonials where published limit 6"),
    q("select service_id, sum(qty) n from booking_items i join bookings b on b.id=i.booking_id where b.status not in ('cancelled','refunded','payment_pending') group by 1 order by n desc limit 6"),
  ]);
  const open = all.filter((s) => s.status === "available");
  const booked = most.map((m) => open.find((s) => s.id === m.service_id)!).filter(Boolean);
  const popular = booked.length >= 3 ? booked : open.filter((s) => s.popular).slice(0, 6);
  const featured = open.filter((s) => s.featured && !popular.includes(s));
  const problems = PROBLEMS.map(([label, slug]) => ({ label, s: open.find((x) => x.slug === slug)! })).filter((p) => p.s);
  const wa = contact.whatsapp.replace(/\D/g, "");
  const grouped = cats.map((c) => {
    const list = all.filter((s) => s.category_slug === c.slug), live = list.filter((s) => s.status === "available");
    return { ...c, from: live.length ? Math.min(...live.map((s) => s.price)) : null, state: list.some((s) => s.status === "enquiry") ? "Request a quote" : list.some((s) => s.status === "coming_soon") ? AVAIL_LABEL.coming_soon : AVAIL_LABEL.unavailable } as { id: number; slug: string; name: string; description: string; trade: string; from: number | null; state: string };
  });
  const bookable = grouped.filter((c) => c.from !== null), others = grouped.filter((c) => c.from === null);
  const ld = { "@context": "https://schema.org", "@type": "HomeAndConstructionBusiness", name: "GrihaGo", slogan: "Your Home, Our Care.", description: content.metaDescription, areaServed: { "@type": "City", name: "Tirupati, Andhra Pradesh" }, ...(contact.phone && { telephone: contact.phone }) };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <section className="relative overflow-hidden bg-plum-deep">
        <img src={content.heroImage} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover object-[70%_50%]" />
        <div className="absolute inset-0 bg-gradient-to-b from-plum-deep/80 via-plum-deep/55 to-plum-deep/80 md:bg-gradient-to-r md:from-plum-deep/95 md:via-plum-deep/75 md:to-plum-deep/10" />
        <div className="wrap relative py-7 md:py-16">
          <div className="max-w-xl">
            <p lang="te" className="text-base font-medium text-gold">మీ ఇల్లు, మా శ్రద్ధ</p>
            <h1 className="mt-1 !text-white">{content.heroTitle}</h1>
            <p className="mt-2 text-white/85 md:mt-4 md:text-lg">{content.heroText}</p>
            <div className="mt-5 rounded-2xl bg-white p-3 shadow-xl md:p-4">
              <form action="/services" className="flex gap-2"><input name="q" type="search" aria-label="Search services" placeholder="Try fan, tap or AC repair" /><button className="btn !px-4">Search</button></form>
              <AreaPicker areas={zones as any} />
            </div>
            <Link className="btn mt-4 w-full !bg-gold !text-base !text-plum sm:w-auto" href="/services?bookable=1">Book a Service</Link>
          </div>
        </div>
      </section>

      <section className="wrap pt-8 md:pt-14">
        <h2>Book online</h2>
        <div className="mt-4 grid grid-cols-3 gap-2 md:gap-4">
          {bookable.map((c) => <Link key={c.id} href={`/services/${c.slug}`} className={`rounded-2xl border border-transparent p-3 text-plum transition hover:border-gold md:p-6 ${TINT[c.trade] || "bg-plum/5"}`}><Icon trade={c.trade} size={36} /><h3 className="mt-3 text-base md:text-xl">{c.name}</h3><p className="hidden text-sm text-mute md:mt-1 md:block">{c.description}</p><p className="mt-1 text-xs text-ink md:mt-3 md:text-sm">From {inr(c.from!)}</p></Link>)}
        </div>
        {others.length > 0 && <>
          <h3 className="mt-6">More home services</h3>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5 md:gap-3">
            {others.map((c) => <Link key={c.id} href={`/services/${c.slug}`} className="rounded-2xl border border-line bg-white p-3 text-plum transition hover:border-gold"><Icon trade={c.trade} size={26} /><p className="mt-2 text-sm font-medium leading-tight">{c.name}</p><p className="mt-1 text-xs text-mute">{c.state}</p></Link>)}
          </div></>}
      </section>

      {problems.length > 0 && <section className="wrap mt-10 md:mt-16"><h2>What needs fixing?</h2>
        <div className="mt-4 flex flex-wrap gap-2">{problems.map(({ label, s }) => <Link key={s.id} className="pill" href={`/services/${s.category_slug}/${s.slug}`}>{label}</Link>)}<Link className="pill !border-plum font-medium !text-plum" href="/contact">Something else</Link></div>
      </section>}

      {popular.length > 0 && <section className="wrap mt-10 md:mt-16"><div className="flex items-baseline justify-between gap-4"><h2>{booked.length >= 3 ? "Most-booked services" : "Popular services"}</h2><Link className="shrink-0 py-2 text-sm font-medium text-plum underline underline-offset-4" href="/services">See all</Link></div><div className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{popular.map((s) => <ServiceCard key={s.id} s={s} />)}</div></section>}
      {featured.length > 0 && <section className="wrap mt-10 md:mt-16"><h2>Featured services</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{featured.map((s) => <ServiceCard key={s.id} s={s} />)}</div></section>}

      <section className="mt-12 bg-sand md:mt-20">
        <div className="mx-auto max-w-6xl md:grid md:px-4 md:grid-cols-2 md:items-center md:gap-10 md:py-14">
        <TirupatiHomes className="h-44 w-full md:h-auto md:rounded-3xl" />
        <div className="px-4 py-8 md:p-0">
          <h2>Made for Tirupati homes</h2>
          <div className="mt-5 grid gap-5">{HOMES.map(([t, d]) => <div key={t} className="border-l-2 border-gold pl-4"><h3>{t}</h3><p className="mt-1 text-mute">{d}</p></div>)}</div>
          {zones.length > 0 && <div className="mt-8"><h3 className="flex items-center gap-2"><UiIcon name="pin" />Areas we serve</h3><p className="mt-2 text-mute">{zones.map((z) => z.name).join(" · ")}</p></div>}
        </div>
        </div>
      </section>

      <section className="wrap mt-10 md:mt-16"><h2>How GrihaGo works</h2>
        <ol className="mt-5 grid gap-5 md:grid-cols-4">{STEPS.map(([t, d], i) => <li key={t} className="flex gap-4 md:block"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-plum font-display text-lg text-white">{i + 1}</span><div><h3 className="md:mt-3">{t}</h3><p className="mt-1 text-sm text-mute">{d}</p></div></li>)}</ol>
      </section>

      <section className="wrap mt-10 grid gap-8 md:mt-16 md:grid-cols-2">
        <div><h2>Know the price first</h2><dl className="mt-4 divide-y divide-line">{PRICES.map(([t, d]) => <div key={t} className="py-3"><dt className="font-medium text-plum">{t}</dt><dd className="text-sm text-mute">{d}</dd></div>)}</dl></div>
        <div><h2>What you can count on</h2><ul className="mt-4 space-y-4">{([["shield", "No additional work without your approval."], ["list", "A booking page that shows where your job stands."], ["calendar", "Free cancellation until the technician is on the way."], ...(rules.payAfterService ? [["rupee", "Pay after the service if you prefer."]] : [])] as ["shield" | "list" | "calendar" | "rupee", string][]).map(([icon, t]) => <li key={t} className="flex gap-3"><span className="shrink-0 text-gold-deep"><UiIcon name={icon} /></span>{t}</li>)}</ul></div>
      </section>

      {praise.length > 0 && <section className="wrap mt-10 md:mt-16"><h2>What customers say</h2><div className="mt-5 grid gap-4 md:grid-cols-3">{praise.map((t) => <figure key={t.id} className="card"><blockquote>{t.quote}</blockquote><figcaption className="mt-3 text-sm text-mute">{t.name}</figcaption></figure>)}</div></section>}

      <section className="wrap mt-10 md:mt-16"><h2>Frequently asked questions</h2><div className="mt-4 divide-y divide-line border-y border-line">{faqs.map((f) => <details key={f.id} className="py-2"><summary className="faq">{f.question}</summary><p className="pb-3 text-mute">{f.answer}</p></details>)}</div></section>

      <section className="wrap mt-10 md:mt-16"><div className="rounded-3xl bg-plum p-6 text-white md:p-12"><h2 className="!text-white">Need help choosing?</h2><p className="mt-2 text-white/80">Tell us the problem and we will suggest the right visit.</p><div className="mt-5 flex flex-wrap gap-3">{wa && <a className="btn !bg-gold !text-plum" href={`https://wa.me/${wa}`}>WhatsApp Us</a>}{contact.phone && <a className="btn !bg-white !text-plum" href={`tel:${contact.phone}`}>Call us</a>}<Link className="btn !bg-white !text-plum" href="/contact">Contact us</Link></div></div></section>
    </>
  );
}
