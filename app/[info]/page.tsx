import Link from "next/link";
import { notFound } from "next/navigation";
import { q } from "@/lib/db";
import { getSettings } from "@/lib/core";
import { EnquiryForm } from "@/components/service";

const TITLES: Record<string, string> = { "how-it-works": "How GrihaGo works", faq: "Frequently asked questions", contact: "Contact us", partner: "Become a Service Partner" };
type P = { params: Promise<{ info: string }>; searchParams: Promise<{ type?: string }> };
export async function generateMetadata({ params }: P) { const { info } = await params; return { title: TITLES[info] }; }

export default async function Info({ params, searchParams }: P) {
  const [{ info }, sp] = await Promise.all([params, searchParams]);
  if (!TITLES[info]) notFound();
  const { contact } = await getSettings();
  const faqs = info === "faq" ? await q("select * from faqs where service_id is null order by sort") : [];
  const wa = contact.whatsapp.replace(/\D/g, "");
  return (
    <div className="wrap max-w-3xl pt-10">
      <h1>{TITLES[info]}</h1>
      {info === "how-it-works" && <ol className="mt-6 space-y-3">{["Choose services and add them to your cart.", "Pick your area in Tirupati, a date and a time slot.", "Verify your mobile number and confirm. Pay online or after service.", "We assign a technician. Follow the status on your booking page.", "If an inspection is needed, you receive an itemised quotation and approve or reject it.", "Work is completed, payment is recorded and you can rate the service."].map((t, i) => <li key={t} className="card flex gap-4"><span className="font-display text-xl text-gold">{i + 1}</span>{t}</li>)}</ol>}
      {info === "faq" && faqs.map((f) => <details key={f.id} className="card mt-2 !py-2"><summary className="faq">{f.question}</summary><p className="mt-2 text-mute">{f.answer}</p></details>)}
      {info === "contact" && <><p className="my-4 flex flex-wrap gap-3">{contact.phone && <a className="btn" href={`tel:${contact.phone}`}>Call Us</a>}{wa && <a className="btn-ghost" href={`https://wa.me/${wa}`}>WhatsApp Us</a>}</p><EnquiryForm type={sp.type === "support" || sp.type === "area" ? sp.type : "contact"} /></>}
      {info === "partner" && <><p className="my-4 text-mute">Skilled electrician, plumber, AC technician or cleaner in Tirupati? Tell us your trade and experience.</p><EnquiryForm type="partner" label="Apply" /></>}
      <p className="mt-8"><Link className="btn" href="/services">Book a Service</Link></p>
    </div>
  );
}
