import { notFound } from "next/navigation";
import { currentAdmin, currentCustomer, getSettings } from "@/lib/core";
import { getBooking } from "@/lib/booking";
import { Print } from "@/components/account";
import { inr, STATUS_LABEL } from "@/lib/format";

export const metadata = { title: "Invoice", robots: { index: false } };
export default async function Invoice({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [b, me, admin, { contact }] = await Promise.all([getBooking(code), currentCustomer(), currentAdmin(), getSettings()]);
  if (!b || (!admin && b.customer_id !== me?.id)) notFound();
  const approved = b.quotes.filter((x: any) => x.status === "approved");
  const settled = b.paid >= b.final_amount;
  return (
    <div className="wrap max-w-2xl pt-8">
      <div className="card">
        <img src="/brand/logo.png" alt="GrihaGo" className="w-44" />
        <h2 className="mt-4">{settled ? "Receipt" : "Booking summary"} · {b.code}</h2>
        <p className="text-sm text-mute">{new Date(b.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} · {STATUS_LABEL[b.status]}{contact.phone && ` · ${contact.phone}`}</p>
        <p className="mt-3 text-sm">{b.name}, {b.phone}<br />{[b.address.house, b.address.street, b.address.area, b.address.pincode].join(", ")}</p>
        <table className="table mt-4"><tbody>
          {b.items.map((i: any) => <tr key={i.id}><td>{i.name} × {i.qty}</td><td className="text-right">{inr(i.line_total)}</td></tr>)}
          {approved.flatMap((x: any) => x.lines.map((l: any, n: number) => <tr key={`${x.id}-${n}`}><td>{l.description} × {l.qty} ({l.kind})</td><td className="text-right">{inr(l.qty * l.unit)}</td></tr>))}
          {[["Minimum visit top-up", b.breakdown.minTopUp], ["Area charge", b.breakdown.surcharge], ["Discount", -b.breakdown.discount], ["Visit fee adjusted", -approved.reduce((a: number, x: any) => a + x.visit_credit, 0)], ["Tax", b.breakdown.tax]].filter(([, v]) => v).map(([l, v]: any) => <tr key={l}><td>{l}</td><td className="text-right">{inr(v)}</td></tr>)}
          <tr><td className="font-semibold">Total</td><td className="text-right font-semibold">{inr(b.final_amount)}</td></tr>
          <tr><td>Paid</td><td className="text-right">{inr(b.paid)}</td></tr><tr><td>Balance</td><td className="text-right">{inr(b.due)}</td></tr>
        </tbody></table>
        <p className="mt-4 text-xs text-mute">This is not a GST tax invoice. Ask your accountant about GST invoicing before launch.</p>
        <div className="mt-4"><Print /></div>
      </div>
    </div>
  );
}
