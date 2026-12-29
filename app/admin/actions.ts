"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { one, q, tx } from "@/lib/db";
import { AppError, audit, clearSession, hashPassword, loginAdmin, rateLimit, verifyPassword, getSettings } from "@/lib/core";
import { NEXT, RESOURCES, requireAdmin } from "@/lib/admin";
import { cancelBooking, createQuoteDraft, paidAmount, sendQuote, setStatus } from "@/lib/booking";
import { processRefund } from "@/lib/payments";
import { saveImage } from "@/lib/storage";
import { notify } from "@/lib/notify";
import { STATUS_LABEL } from "@/lib/format";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const paise = (v: string) => { const n = Math.round(Number(v) * 100); if (!Number.isFinite(n) || n < 0) throw new AppError("Enter a valid amount."); return n; };
/** Run an action and return to `back`, showing any error message there. */
async function guard(back: string, fn: () => Promise<unknown>) {
  let error = "";
  try { await fn(); } catch (e: any) {
    error = e instanceof AppError ? e.message : e.code === "23505" ? "That value already exists." : e.code === "23503" ? "This is used elsewhere. Disable it instead of deleting." : e.code?.startsWith("23") || e.code?.startsWith("22") ? "Please check the values entered." : "";
    if (!error) throw e;
  }
  revalidatePath("/", "layout");
  redirect(`${back}${back.includes("?") ? "&" : "?"}${error ? "error=" + encodeURIComponent(error) : "saved=1"}`);
}

export async function login(f: FormData) {
  let ok = false;
  try {
    await rateLimit("admin-login", 8, 900);
    const a = await one("select * from admins where email=$1 and active", [str(f, "email").toLowerCase()]);
    if (a && verifyPassword(str(f, "password"), a.password_hash)) { await loginAdmin(a.id); await audit(a.email, "login"); ok = true; }
  } catch (e) { if (!(e instanceof AppError)) throw e; }
  redirect(ok ? "/admin" : "/admin/login?error=1");
}
export async function logout() { await clearSession("adm"); redirect("/admin/login"); }

export async function save(resource: string, id: number, f: FormData) {
  const r = RESOURCES[resource];
  const me = await requireAdmin(r.section);
  await guard(`/admin/m/${resource}`, async () => {
    const data: Record<string, unknown> = {};
    for (const field of r.fields) {
      const v = str(f, field.name);
      if (field.type === "image") {
        const file = f.get(field.name);
        if (file instanceof File && file.size) data[field.name] = await saveImage(file, "public");
        continue;
      }
      if (field.type === "password") {
        if (v) { if (v.length < 10) throw new AppError("Password must be at least 10 characters."); data[field.name] = hashPassword(v); }
        else if (!id) throw new AppError("Set a password.");
        continue;
      }
      if (field.type === "bool") { data[field.name] = f.get(field.name) === "on"; continue; }
      if (!v && field.type !== "textarea") {
        if (!field.optional) throw new AppError(`${field.label} is required.`);
        data[field.name] = field.type === "text" || !field.type ? "" : null;
        continue;
      }
      data[field.name] = field.type === "money" ? paise(v) : field.type === "number" ? Math.round(Number(v)) : field.name === "email" ? v.toLowerCase() : v;
    }
    if (resource === "admins" && id === me.id && (data.active === false || data.role !== "owner")) throw new AppError("You cannot remove your own owner access.");
    const keys = Object.keys(data);
    if (id) await q(`update ${r.table} set ${keys.map((k, i) => `${k}=$${i + 2}`).join(",")} where id=$1`, [id, ...keys.map((k) => data[k])]);
    else await q(`insert into ${r.table} (${keys}) values (${keys.map((_, i) => `$${i + 1}`)})`, keys.map((k) => data[k]));
    const { password_hash, ...safe } = data;
    await audit(me.email, `${id ? "update" : "create"} ${resource}`, { id, ...safe });
  });
}

export async function destroy(resource: string, id: number) {
  const r = RESOURCES[resource];
  const me = await requireAdmin(r.section);
  await guard(`/admin/m/${resource}`, async () => {
    if (!r.canDelete) throw new AppError("These records are disabled, not deleted.");
    await q(`delete from ${r.table} where id=$1`, [id]);
    await audit(me.email, `delete ${resource}`, { id });
  });
}

export async function changeStatus(id: number, f: FormData) {
  const me = await requireAdmin("bookings");
  await guard(`/admin/bookings/${id}`, async () => {
    const status = str(f, "status");
    const b = await tx(async (t) => {
      const [b] = await t("select * from bookings where id=$1 for update", [id]);
      if (!NEXT[b.status]?.includes(status)) throw new AppError(`Cannot move from ${STATUS_LABEL[b.status]} to ${STATUS_LABEL[status]}.`);
      if (status === "payment_completed" && (await paidAmount(id, t)) < b.final_amount) throw new AppError("Record the payment first.");
      if (status === "on_the_way" && (await t("select 1 from appointments where booking_id=$1 and technician_id is null", [id])).length) throw new AppError("Assign a technician to every visit first.");
      await setStatus(t, id, status, me.email, str(f, "note"));
      return b;
    });
    await audit(me.email, "booking status", { id, status });
    await notify(b, `Booking ${b.code}: ${STATUS_LABEL[status]}.`);
  });
}

export async function assign(bookingId: number, visitId: number, f: FormData) {
  const me = await requireAdmin("bookings");
  await guard(`/admin/bookings/${bookingId}`, () => tx(async (t) => {
    const [tech] = await t("select * from technicians where id=$1 and active", [Number(str(f, "technician"))]);
    const [v] = await t("select * from appointments where id=$1 and booking_id=$2", [visitId, bookingId]);
    const [b] = await t("select * from bookings where id=$1 for update", [bookingId]);
    if (!tech || !v) throw new AppError("Choose a technician.");
    if (["cancelled", "refunded", "closed", "payment_pending"].includes(b.status)) throw new AppError("This booking cannot be assigned now.");
    const clash = await t("select b.code from appointments a join bookings b on b.id=a.booking_id where a.technician_id=$1 and a.date=$2 and a.slot=$3 and a.id<>$4 and b.status not in ('cancelled','refunded','completed','closed')", [tech.id, v.date, v.slot, v.id]);
    if (clash.length) throw new AppError(`${tech.name} already has ${clash[0].code} in this slot.`);
    await t("update appointments set technician_id=$2 where id=$1", [v.id, tech.id]);
    const open = await t("select 1 from appointments where booking_id=$1 and technician_id is null", [bookingId]);
    if (!open.length && ["confirmed", "assignment_pending"].includes(b.status)) await setStatus(t, bookingId, "assigned", me.email);
    await t("insert into audit_logs (actor,action,detail) values ($1,'assign technician',$2)", [me.email, JSON.stringify({ bookingId, visitId, technician: tech.id })]);
  }));
}

export async function notes(id: number, f: FormData) {
  await requireAdmin("bookings");
  await guard(`/admin/bookings/${id}`, () => q("update bookings set internal_notes=$2 where id=$1", [id, str(f, "notes")]));
}

export async function cancel(id: number, f: FormData) {
  const me = await requireAdmin("bookings");
  await guard(`/admin/bookings/${id}`, async () => {
    const b = await one("select code from bookings where id=$1", [id]);
    await cancelBooking(b!.code, me.email, str(f, "reason") || "Cancelled by GrihaGo");
    await audit(me.email, "cancel booking", { id });
  });
}

export async function draftQuote(id: number, f: FormData) {
  const me = await requireAdmin("bookings");
  await guard(`/admin/bookings/${id}`, async () => {
    const lines = [0, 1, 2, 3, 4].map((i) => ({ kind: str(f, `kind${i}`), description: str(f, `desc${i}`), qty: Number(str(f, `qty${i}`) || 1), unit: paise(str(f, `unit${i}`) || "0") }));
    await createQuoteDraft(id, str(f, "trade"), lines, str(f, "note"), me.email);
    await audit(me.email, "draft quote", { id });
  });
}
export async function approveAndSend(bookingId: number, quoteId: number) {
  const me = await requireAdmin("bookings");
  await guard(`/admin/bookings/${bookingId}`, async () => { await sendQuote(quoteId, me.email); await audit(me.email, "send quote", { bookingId, quoteId }); });
}

/** Lower the amount (waiver or smaller job). Increases must go through a quotation. */
export async function finalAmount(id: number, f: FormData) {
  const me = await requireAdmin("bookings");
  await guard(`/admin/bookings/${id}`, () => tx(async (t) => {
    const [b] = await t("select * from bookings where id=$1 for update", [id]);
    const [x] = await t("select coalesce(sum(total-visit_credit),0)::int extra from quotes where booking_id=$1 and status='approved'", [id]);
    const value = paise(str(f, "amount"));
    if (["cancelled", "refunded"].includes(b.status)) throw new AppError("This booking is cancelled.");
    if (value > b.total + x.extra) throw new AppError("The amount cannot exceed what the customer approved. Send a quotation.");
    if (!str(f, "reason")) throw new AppError("Give a reason.");
    await t("update bookings set final_amount=$2 where id=$1", [id, value]);
    await t("insert into audit_logs (actor,action,detail) values ($1,'final amount',$2)", [me.email, JSON.stringify({ id, value, reason: str(f, "reason") })]);
  }));
}

export async function recordPayment(id: number, f: FormData) {
  const me = await requireAdmin("bookings");
  await guard(`/admin/bookings/${id}`, () => tx(async (t) => {
    const [b] = await t("select * from bookings where id=$1 for update", [id]);
    const amount = paise(str(f, "amount"));
    const due = b.final_amount - (await paidAmount(id, t));
    if (["cancelled", "refunded"].includes(b.status) || amount <= 0 || amount > due) throw new AppError("Amount must be more than zero and no more than the balance due.");
    await t("insert into payments (booking_id,provider,amount,status,method,paid_at) values ($1,'offline',$2,'paid',$3,now())", [id, amount, str(f, "method")]);
    if (amount === due && b.status === "completed") await setStatus(t, id, "payment_completed", me.email);
    await t("insert into audit_logs (actor,action,detail) values ($1,'offline payment',$2)", [me.email, JSON.stringify({ id, amount })]);
  }));
}

export async function refund(refundId: number, approve: boolean, back: string) {
  const me = await requireAdmin("finance");
  await guard(back.startsWith("/admin") ? back : "/admin/finance", async () => {
    if (approve) await processRefund(refundId);
    else await q("update refunds set status='rejected' where id=$1 and status='requested'", [refundId]);
    await audit(me.email, approve ? "refund processed" : "refund rejected", { refundId });
  });
}

export async function enquiryStatus(id: number, f: FormData) {
  await requireAdmin("customers");
  await guard("/admin/enquiries", () => q("update enquiries set status=$2 where id=$1", [id, str(f, "status")]));
}

export async function saveSettings(f: FormData) {
  const me = await requireAdmin("settings");
  await guard("/admin/settings", async () => {
    const s = await getSettings();
    for (const k of Object.keys(s.content)) s.content[k] = str(f, `content.${k}`);
    if (!/^(\/brand\/[\w.-]+|\/api\/files\/public-[\w.]+)$/.test(s.content.heroImage)) s.content.heroImage = "/brand/hero.jpg";
    const hero = f.get("hero");
    if (hero instanceof File && hero.size) s.content.heroImage = `/api/files/${await saveImage(hero, "public")}`;
    for (const k of ["phone", "whatsapp", "email"] as const) s.contact[k] = str(f, `contact.${k}`);
    const num = (k: string, min: number, max: number) => { const n = Number(str(f, k)); if (!Number.isFinite(n) || n < min || n > max) throw new AppError(`Check the value for ${k}.`); return n; };
    const list = (k: string) => str(f, k).split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
    const slots = list("slots");
    if (!slots.length || slots.some((x) => !/^\d\d:\d\d - \d\d:\d\d$/.test(x))) throw new AppError("Slots must look like 09:00 - 11:00, one per line.");
    s.rules = { acceptingBookings: f.get("acceptingBookings") === "on", payAfterService: f.get("payAfterService") === "on", onlinePayment: f.get("onlinePayment") === "on", minVisit: paise(str(f, "minVisit")), gstPercent: num("gstPercent", 0, 40), slots, slotCapacity: num("slotCapacity", 1, 100), daysAhead: num("daysAhead", 1, 90), leadHours: num("leadHours", 0, 72), closedDates: list("closedDates"), opsPartnerPercent: num("opsPartnerPercent", 0, 100), holdMinutes: num("holdMinutes", 5, 1440) };
    for (const [k, v] of Object.entries(s)) await q("update settings set value=$2 where key=$1", [k, JSON.stringify(v)]);
    await audit(me.email, "settings", s.rules);
  });
}
