import Link from "next/link";
import { notFound } from "next/navigation";
import { cards } from "@/lib/catalog";
import { q } from "@/lib/db";
import { getSettings } from "@/lib/core";
import { UiIcon } from "@/components/art";
import { Configure, EnquiryForm, Picture, RecentlyViewed, ServiceCard } from "@/components/service";
import { AVAIL_LABEL, priceLabel, TYPE_LABEL } from "@/lib/format";

type P = { params: Promise<{ category: string; slug: string }> };
const find = async (p: P["params"]) => {
  const { category, slug } = await p;
  const all = await cards();
  return { all, s: all.find((x) => x.slug === slug && x.category_slug === category) };
};
export async function generateMetadata({ params }: P) {
  const { s } = await find(params);
  return s ? { title: `${s.name} in Tirupati`, description: s.short, alternates: { canonical: `/services/${s.category_slug}/${s.slug}` } } : {};
}
const List = ({ title, text }: { title: string; text: string }) => text.trim() ? <div className="card"><h3>{title}</h3><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-mute">{text.split("\n").filter(Boolean).map((l) => <li key={l}>{l}</li>)}</ul></div> : null;

export default async function Service({ params }: P) {
  const { s, all } = await find(params);
  if (!s) notFound();
  const [{ rules, contact }, options, addons, faqs, reviews, together] = await Promise.all([
    getSettings(),
    q("select * from service_options where service_id=$1 order by grp, sort", [s.id]),
    q("select * from addons where service_id=$1 and active order by id", [s.id]),
    q("select * from faqs where service_id=$1 or service_id is null order by service_id nulls last, sort limit 5", [s.id]),
    q("select f.rating, f.comment from feedback f join booking_items i on i.booking_id=f.booking_id where i.service_id=$1 and f.comment<>'' and f.rating>=1 order by f.id desc limit 5", [s.id]),
    q("select o.service_id, count(*) n from booking_items i join booking_items o on o.booking_id=i.booking_id and o.service_id<>i.service_id where i.service_id=$1 group by 1 order by n desc limit 3", [s.id]),
  ]);
  const frequent = together.map((t) => all.find((x) => x.id === t.service_id)!).filter((x) => x && x.status === "available");
  const related = all.filter((x) => x.category_slug === s.category_slug && x.id !== s.id && x.status === s.status).slice(0, 3);
  const wa = contact.whatsapp.replace(/\D/g, "");
  const promises = [
    ["rupee", s.price_type === "inspection" ? "The visit fee is adjusted against repair work you approve." : "The price is shown before you book."],
    ["shield", "No extra work starts without your approval."],
    ["calendar", "Cancel free until the technician is on the way."],
    ...(rules.payAfterService ? [["check", "You can pay after the service."]] : []),
  ] as ["rupee" | "shield" | "calendar" | "check", string][];
  const ld = { "@context": "https://schema.org", "@type": "Service", name: s.name, description: s.short, areaServed: "Tirupati", provider: { "@type": "LocalBusiness", name: "GrihaGo" }, offers: { "@type": "Offer", price: s.price / 100, priceCurrency: "INR" } };
  return (
    <div className="wrap pb-10 pt-4 md:pt-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <p className="text-sm text-mute"><Link href="/services">Services</Link> / <Link href={`/services/${s.category_slug}`}>{s.category}</Link></p>
      <div className="mt-3 grid gap-5 lg:grid-cols-[1.4fr_1fr] lg:grid-rows-[auto_1fr] lg:gap-x-8">
        <div className="space-y-3 md:space-y-4">
          <h1>{s.name}</h1>
          <p className="flex flex-wrap gap-2"><span className="chip">{TYPE_LABEL[s.price_type]}</span>{s.duration_min && <span className="chip">About {s.duration_min} minutes</span>}<span className="chip">{AVAIL_LABEL[s.status]}</span></p>
          <Picture image={s.image} trade={s.trade} name={s.name} className="h-32 md:h-72" iconSize={72} />
          <p className="text-mute">{s.description}</p>
        </div>
        <div className="order-2 space-y-4 lg:order-none lg:col-start-1">
          <div className="grid gap-4 md:grid-cols-2"><List title="What's included" text={s.included} /><List title="What's not included" text={s.excluded} /></div>
          <List title="Conditions" text={s.conditions} />
        </div>
        <aside id="enquire" className="scroll-mt-20 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          {s.status === "available" ? <Configure s={s} options={options as any} addons={addons as any} />
            : <><p className="mb-3 font-semibold text-plum">{priceLabel(s.price_type, s.price)} <span className="font-normal text-mute">(indicative) · {AVAIL_LABEL[s.status]}</span></p><EnquiryForm type="quote" message={`I am interested in: ${s.name}`} label="Request a Quote" /></>}
          {s.status === "available" && <ul className="mt-4 space-y-2 text-sm">{promises.map(([icon, t]) => <li key={t} className="flex gap-3"><span className="shrink-0 text-gold-deep"><UiIcon name={icon} size={20} /></span>{t}</li>)}</ul>}
          {wa && <a className="btn-ghost mt-4 w-full" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hi GrihaGo, I have a question about: ${s.name}`)}`}>Ask on WhatsApp</a>}
        </aside>
      </div>
      {reviews.length > 0 && <section className="mt-12"><h2>Customer reviews</h2>{reviews.map((r, i) => <div key={i} className="card mt-3"><p className="text-gold">{"★".repeat(r.rating)}</p><p>{r.comment}</p></div>)}</section>}
      <section className="mt-12"><h2>Questions</h2>{faqs.map((f) => <details key={f.id} className="card mt-2 !py-2"><summary className="faq">{f.question}</summary><p className="mt-2 text-mute">{f.answer}</p></details>)}</section>
      {[["Frequently booked together", frequent], ["Related services", related]].map(([title, list]: any) => list.length > 0 && <section key={title} className="mt-12"><h2>{title}</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">{list.map((x: any) => <ServiceCard key={x.id} s={x} />)}</div></section>)}
      <div className="-mx-4"><RecentlyViewed all={all} current={s.id} /></div>
    </div>
  );
}
