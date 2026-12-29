import { requireAdmin } from "@/lib/admin";
import { q } from "@/lib/db";
import { Shell, Table } from "../ui";

export default async function Audit() {
  const me = await requireAdmin("settings");
  const rows = await q("select * from audit_logs order by id desc limit 200");
  return <Shell admin={me} title="Audit log"><Table head={["When", "Who", "Action", "Detail"]} rows={rows.map((r) => [new Date(r.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }), r.actor, r.action, <code key="d" className="break-all text-xs">{JSON.stringify(r.detail)}</code>])} /></Shell>;
}
