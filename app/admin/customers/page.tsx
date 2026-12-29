import Link from "next/link";
import { requireAdmin } from "@/lib/admin";
import { q } from "@/lib/db";
import { inr } from "@/lib/format";
import { Shell, Table } from "../ui";

export default async function Customers() {
  const me = await requireAdmin("customers");
  const rows = await q("select c.*, count(b.id)::int n, coalesce(sum(b.final_amount) filter (where b.status not in ('cancelled','refunded')),0)::int v from customers c left join bookings b on b.customer_id=c.id group by c.id order by c.id desc limit 500");
  const feedback = await q("select f.*, b.code, b.id bid, b.name from feedback f join bookings b on b.id=f.booking_id order by f.id desc limit 100");
  return (
    <Shell admin={me} title="Customers">
      <Table head={["Name", "Phone", "Email", "Bookings", "Value"]} rows={rows.map((c) => [c.name || "—", c.phone, c.email, c.n ? <Link key="b" className="underline" href={`/admin/bookings?q=${c.phone}`}>{c.n}</Link> : 0, inr(c.v)])} />
      <h2>Feedback</h2>
      <Table head={["Booking", "Customer", "Rating", "Comment"]} rows={feedback.map((f) => [<Link key="b" className="underline" href={`/admin/bookings/${f.bid}`}>{f.code}</Link>, f.name, `${f.rating}★`, f.comment])} />
    </Shell>
  );
}
