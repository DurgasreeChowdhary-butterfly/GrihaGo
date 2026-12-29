import Link from "next/link";
import { logout } from "./actions";
import { ACCESS } from "@/lib/admin";

const LINKS: [string, string, string][] = [
  ["/admin", "Dashboard", "dashboard"], ["/admin/bookings", "Bookings", "bookings"], ["/admin/enquiries", "Enquiries", "customers"], ["/admin/customers", "Customers", "customers"],
  ["/admin/m/services", "Services", "catalogue"], ["/admin/m/categories", "Categories", "catalogue"], ["/admin/m/options", "Options", "catalogue"], ["/admin/m/addons", "Add-ons", "catalogue"], ["/admin/m/area-prices", "Area prices", "catalogue"],
  ["/admin/m/technicians", "Technicians", "technicians"], ["/admin/finance", "Payments", "finance"], ["/admin/m/payouts", "Payouts", "finance"], ["/admin/m/expenses", "Expenses", "finance"],
  ["/admin/m/coupons", "Coupons", "marketing"], ["/admin/m/areas", "Areas", "marketing"], ["/admin/m/faqs", "FAQs", "content"], ["/admin/m/pages", "Policies", "content"], ["/admin/m/testimonials", "Testimonials", "content"],
  ["/admin/settings", "Settings", "settings"], ["/admin/m/admins", "Users", "settings"], ["/admin/audit", "Audit log", "settings"],
];

export function Shell({ admin, title, sp, children }: { admin: { name: string; role: string }; title: string; sp?: { saved?: string; error?: string; denied?: string }; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl px-4 pt-4">
      <nav className="flex flex-wrap items-center gap-2 text-sm">
        {LINKS.filter((l) => ACCESS[admin.role].includes(l[2])).map(([h, l]) => <Link key={h} href={h} className="chip bg-white">{l}</Link>)}
        <form action={logout} className="ml-auto"><button className="underline">Sign out ({admin.role})</button></form>
      </nav>
      <h1 className="mt-4 !text-3xl">{title}</h1>
      {sp?.saved && <p role="status" className="mt-2 rounded-xl bg-green-50 p-3 text-green-900">Saved.</p>}
      {sp?.error && <p role="alert" className="mt-2 rounded-xl bg-red-50 p-3 text-red-800">{sp.error}</p>}
      {sp?.denied && <p role="alert" className="mt-2 rounded-xl bg-red-50 p-3 text-red-800">Your role cannot open that section.</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </div>
  );
}

export const Table = ({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) => (
  <div className="card overflow-x-auto !p-2"><table className="table"><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}{!rows.length && <tr><td colSpan={head.length}>Nothing here yet.</td></tr>}</tbody></table></div>
);
