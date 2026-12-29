import { requireAdmin } from "@/lib/admin";
import { q } from "@/lib/db";
import { enquiryStatus } from "../actions";
import { Shell, Table } from "../ui";

export default async function Enquiries({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const me = await requireAdmin("customers");
  const rows = await q("select * from enquiries order by (status='new') desc, id desc limit 300");
  return (
    <Shell admin={me} title="Enquiries, leads and support" sp={await searchParams}>
      <Table head={["Date", "Type", "Name", "Phone", "Message", "Status"]} rows={rows.map((e) => [new Date(e.created_at).toLocaleDateString("en-IN"), e.type, e.name, e.phone, e.message,
        <form key="f" action={enquiryStatus.bind(null, e.id)} className="flex gap-2"><select aria-label="Status" name="status" defaultValue={e.status} className="!w-32">{["new", "contacted", "closed"].map((s) => <option key={s}>{s}</option>)}</select><button className="underline">Set</button></form>])} />
    </Shell>
  );
}
