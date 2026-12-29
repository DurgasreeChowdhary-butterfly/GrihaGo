import Link from "next/link";
import { notFound } from "next/navigation";
import { q } from "@/lib/db";
import { Field, RESOURCES, requireAdmin } from "@/lib/admin";
import { inr } from "@/lib/format";
import { destroy, save } from "../../actions";
import { Shell, Table } from "../../ui";

export default async function Manage({ params, searchParams }: { params: Promise<{ resource: string }>; searchParams: Promise<{ edit?: string; saved?: string; error?: string; q?: string }> }) {
  const [{ resource }, sp] = await Promise.all([params, searchParams]);
  const r = RESOURCES[resource];
  if (!r) notFound();
  const me = await requireAdmin(r.section);
  const all = await q(`select * from ${r.table} order by ${r.order}`);
  const lookups: Record<string, { id: number; label: string }[]> = {};
  for (const f of r.fields) if (f.from) lookups[f.name] = await q(f.from);
  const text = (row: any, f: Field) => f.type === "money" ? (row[f.name] == null ? "—" : inr(row[f.name])) : f.type === "bool" ? (row[f.name] ? "Yes" : "No") : f.from ? lookups[f.name].find((o) => o.id === row[f.name])?.label ?? "—" : String(row[f.name] ?? "—");
  const find = (sp.q || "").toLowerCase();
  const rows = all.filter((row) => !find || r.fields.some((f) => text(row, f).toLowerCase().includes(find)));
  const editing = all.find((x) => x.id === Number(sp.edit));
  const list = r.fields.filter((f) => !f.hideInList);

  const input = (f: Field) => {
    const v = editing?.[f.name];
    if (f.type === "bool") return <input type="checkbox" name={f.name} defaultChecked={editing ? v : ["visible", "active", "available"].includes(f.name)} />;
    if (f.type === "textarea") return <textarea name={f.name} rows={3} defaultValue={v ?? ""} />;
    if (f.type === "select") return <select name={f.name} defaultValue={v ?? ""}>{(f.optional || f.from) && <option value="">—</option>}{f.from ? lookups[f.name].map((o) => <option key={o.id} value={o.id}>{o.label}</option>) : f.options!.map((o) => <option key={o}>{o}</option>)}</select>;
    if (f.type === "image") return <><input type="file" name={f.name} accept="image/jpeg,image/png,image/webp" />{v && <img src={`/api/files/${v}`} alt="" className="mt-1 h-20 rounded" />}</>;
    return <input name={f.name} type={f.type === "date" ? "date" : f.type === "password" ? "password" : f.type === "number" || f.type === "money" ? "number" : "text"} step={f.type === "money" ? "0.01" : undefined} defaultValue={f.type === "password" ? "" : f.type === "money" ? (v == null ? "" : v / 100) : v ?? (f.type === "number" && !f.optional ? (f.name === "max_qty" ? 10 : 0) : f.name === "city" ? "Tirupati" : "")} />;
  };

  return (
    <Shell admin={me} title={r.title} sp={sp}>
      <form key={editing?.id ?? "new"} action={save.bind(null, resource, editing?.id ?? 0)} className="card grid gap-3 md:grid-cols-3">
        <h3 className="md:col-span-3">{editing ? `Edit #${editing.id}` : "Add new"}</h3>
        {r.fields.map((f) => <label key={f.name} className={f.type === "textarea" ? "md:col-span-3" : ""}><span>{f.label}</span>{input(f)}</label>)}
        <div className="flex gap-2 md:col-span-3"><button className="btn">Save</button>{editing && <Link className="btn-ghost" href={`/admin/m/${resource}`}>Cancel</Link>}</div>
      </form>
      {resource === "technicians" && <Table head={["Technician", "Portal link (share privately)", "Jobs done", "Paid out"]} rows={await q(`select t.*, (select count(distinct a.booking_id) from appointments a join bookings b on b.id=a.booking_id where a.technician_id=t.id and b.status in ('completed','payment_completed','closed'))::int jobs, (select coalesce(sum(amount),0) from payouts p where p.technician_id=t.id)::int paid from technicians t order by name`).then((ts) => ts.map((t) => [t.name, <Link key="l" className="break-all underline" href={`/tech/${t.token}`}>/tech/{t.token}</Link>, t.jobs, inr(t.paid)]))} />}
      <form className="flex max-w-sm gap-2"><input name="q" placeholder="Filter list" defaultValue={sp.q} /><button className="btn-ghost">Filter</button></form>
      <Table head={["#", ...list.map((f) => f.label), ""]} rows={rows.map((row) => [row.id, ...list.map((f) => text(row, f)),
        <div key="a" className="flex gap-3"><Link className="underline" href={`/admin/m/${resource}?edit=${row.id}`}>Edit</Link>{r.canDelete && <form action={destroy.bind(null, resource, row.id)}><button className="text-red-700 underline">Delete</button></form>}</div>])} />
    </Shell>
  );
}
