import Link from "next/link";
import { currentCustomer } from "@/lib/core";
import { q } from "@/lib/db";
import { Login, Profile, Reorder } from "@/components/account";
import { EnquiryForm } from "@/components/service";
import { inr, STATUS_LABEL } from "@/lib/format";

export const metadata = { title: "My account", robots: { index: false } };
export default async function Account() {
  const me = await currentCustomer();
  if (!me) return <div className="wrap pt-10"><h1>Sign in</h1><p className="mt-2 text-mute">Use your mobile number. New customers are set up automatically.</p><Login /></div>;
  const [bookings, items, payments, addresses] = await Promise.all([
    q("select * from bookings where customer_id=$1 order by id desc", [me.id]),
    q("select i.* from booking_items i join bookings b on b.id=i.booking_id where b.customer_id=$1", [me.id]),
    q("select p.*, b.code from payments p join bookings b on b.id=p.booking_id where b.customer_id=$1 and p.status<>'created' order by p.id desc", [me.id]),
    q("select * from addresses where customer_id=$1 order by id desc", [me.id]),
  ]);
  // Rebuild cart choices from the current catalogue for "Book again".
  const [options, addons] = await Promise.all([q("select * from service_options"), q("select * from addons where active")]);
  const reorder = (id: number) => items.filter((i) => i.booking_id === id).map((i) => ({ serviceId: i.service_id, qty: i.qty, addons: addons.filter((a) => a.service_id === i.service_id && i.addons.some((x: any) => x.name === a.name)).map((a) => a.id), options: options.filter((o) => o.service_id === i.service_id && i.config.split(", ").includes(`${o.grp}: ${o.label}`)).map((o) => o.id) }));
  return (
    <div className="wrap grid gap-6 pt-10 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-4"><h1>My bookings</h1>
        {!bookings.length && <div className="card"><p>No bookings yet.</p><Link className="btn mt-3" href="/services">Book a Service</Link></div>}
        {bookings.map((b) => <div key={b.id} className="card"><div className="flex justify-between gap-3"><h3><Link href={`/booking/${b.code}`}>{b.code}</Link></h3><span className="chip">{STATUS_LABEL[b.status]}</span></div>
          <p className="mt-1 text-sm text-mute">{items.filter((i) => i.booking_id === b.id).map((i) => i.name).join(", ")}</p>
          <p className="mt-1 font-semibold">{inr(b.final_amount)}</p>
          <div className="mt-3 flex flex-wrap gap-2"><Link className="btn" href={`/booking/${b.code}`}>View details</Link><Reorder items={reorder(b.id)} /><Link className="btn-ghost" href={`/booking/${b.code}/invoice`}>Invoice</Link></div></div>)}
        <h2 className="pt-4">Payment history</h2>
        {payments.length ? <div className="card overflow-x-auto"><table className="table"><tbody>{payments.map((p) => <tr key={p.id}><td>{p.code}</td><td>{inr(p.amount)}</td><td>{p.status}</td><td>{new Date(p.created_at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td></tr>)}</tbody></table></div> : <p className="text-mute">No payments yet.</p>}
      </div>
      <aside className="space-y-4">
        <Profile name={me.name} email={me.email} />
        <div className="card"><h2>Saved addresses</h2>{addresses.map((a) => <p key={a.id} className="mt-2 text-sm text-mute">{[a.data.type, a.data.house, a.data.community, a.data.street, a.data.pincode].filter(Boolean).join(", ")}</p>)}{!addresses.length && <p className="mt-2 text-sm text-mute">Saved after your first booking.</p>}</div>
        <div><h2 className="mb-2">Contact support</h2><EnquiryForm type="support" label="Send to support" /></div>
      </aside>
    </div>
  );
}
