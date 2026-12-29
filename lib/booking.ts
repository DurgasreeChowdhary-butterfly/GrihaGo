import crypto from "node:crypto";
import { q as dbq, one, tx, Q } from "./db";
import { AppError, getSettings } from "./core";
import { priceCart } from "./pricing";
import { CartItem, STATUS_LABEL } from "./format";
import { notify } from "./notify";

const IST = 330 * 60000;
export const istToday = () => new Date(Date.now() + IST).toISOString().slice(0, 10);

export async function availableSlots(date: string, trade: string, q: Q = dbq, excludeBooking = 0) {
  const { rules } = await getSettings();
  const last = new Date(Date.now() + IST + rules.daysAhead * 86400000).toISOString().slice(0, 10);
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || date < istToday() || date > last || rules.closedDates.includes(date)) return [];
  const techs = await q("select skills from technicians where active and available");
  // With no technicians entered yet, the configured capacity applies.
  const skilled = techs.filter((t) => t.skills.split(",").map((s: string) => s.trim()).includes(trade)).length;
  const capacity = techs.length ? Math.min(rules.slotCapacity, skilled) : rules.slotCapacity;
  const used = await q(
    `select a.slot, count(*)::int n from appointments a join bookings b on b.id=a.booking_id
     where a.date=$1 and a.trade=$2 and a.booking_id<>$3 and b.status not in ('cancelled','refunded')
       and not (b.status='payment_pending' and b.created_at < now() - make_interval(mins => $4)) group by a.slot`,
    [date, trade, excludeBooking, rules.holdMinutes]);
  return rules.slots.filter((slot) => {
    const start = Date.parse(`${date}T${slot.slice(0, 5)}:00+05:30`);
    return start - Date.now() >= rules.leadHours * 3600000 && (used.find((u) => u.slot === slot)?.n ?? 0) < capacity;
  });
}

export async function setStatus(q: Q, bookingId: number, status: string, actor: string, note = "") {
  await q("update bookings set status=$2 where id=$1", [bookingId, status]);
  await q("insert into booking_events (booking_id,status,note,actor) values ($1,$2,$3,$4)", [bookingId, status, note, actor]);
}

export async function paidAmount(bookingId: number, q: Q = dbq) {
  const [r] = await q(`select coalesce((select sum(amount) from payments where booking_id=$1 and status='paid'),0)::int
    - coalesce((select sum(amount) from refunds where booking_id=$1 and status in ('processing','processed')),0)::int as paid`, [bookingId]);
  return r.paid as number;
}

export type NewBooking = { items: CartItem[]; areaId: number; coupon?: string; name: string; email?: string; address: Record<string, string>; visits: { trade: string; date: string; slot: string }[]; paymentMethod: "online" | "after_service"; instructions?: string; idempotencyKey: string };

export async function createBooking(customer: { id: number; phone: string }, input: NewBooking) {
  const { rules } = await getSettings();
  if (!rules.acceptingBookings) throw new AppError("Online booking is paused. Please send us an enquiry.");
  if (input.paymentMethod === "after_service" && !rules.payAfterService) throw new AppError("Pay after service is not available.");
  if (input.paymentMethod === "online" && !(rules.onlinePayment && process.env.RAZORPAY_KEY_ID)) throw new AppError("Online payment is not set up yet.");

  const booking = await tx(async (q) => {
    // Serialise booking creation so capacity and coupon limits cannot be overrun.
    await q("select pg_advisory_xact_lock(4207)");
    const [dup] = await q("select * from bookings where idempotency_key=$1", [input.idempotencyKey]);
    if (dup) {
      if (dup.customer_id !== customer.id) throw new AppError("Invalid request.");
      return { ...dup, duplicate: true };
    }
    const [area] = await q("select * from areas where id=$1 and active", [input.areaId]);
    if (!area) throw new AppError("We do not serve that area yet.");
    const pins = area.pincodes.split(",").map((p: string) => p.trim()).filter(Boolean);
    if (pins.length && !pins.includes(input.address.pincode)) throw new AppError(`PIN code ${input.address.pincode} is not in ${area.name}. Check the area or send us an enquiry.`);
    const price = await priceCart(input.items, { areaId: area.id, coupon: input.coupon }, q);
    if (price.problems.length) throw new AppError(price.problems[0].message);
    if (!price.lines.length) throw new AppError("Your cart is empty.");
    if (price.couponError) throw new AppError(price.couponError);
    for (const v of price.visits) {
      const chosen = input.visits.find((x) => x.trade === v.trade);
      if (!chosen || !(await availableSlots(chosen.date, v.trade, q)).includes(chosen.slot)) throw new AppError("That time slot is no longer available. Please choose another.");
    }
    if (input.paymentMethod === "online" && price.total <= 0) throw new AppError("Nothing to pay online. Choose pay after service.");
    const status = input.paymentMethod === "online" ? "payment_pending" : "assignment_pending";
    const [b] = await q(
      `insert into bookings (customer_id,name,phone,email,address,area_id,status,payment_method,breakdown,total,final_amount,coupon_code,instructions,access_token,idempotency_key)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11,$12,$13,$14) returning *`,
      [customer.id, input.name, customer.phone, input.email || "", JSON.stringify({ ...input.address, area: area.name, city: area.city }), area.id, status, input.paymentMethod, JSON.stringify(price), price.total, price.coupon, input.instructions || "", crypto.randomBytes(18).toString("hex"), input.idempotencyKey]);
    for (const l of price.lines)
      await q("insert into booking_items (booking_id,service_id,name,trade,price_type,unit_price,qty,line_total,config,addons,instructions,issue,images) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",
        [b.id, l.serviceId, l.name, l.trade, l.priceType, l.unit, l.qty, l.lineTotal, l.config, JSON.stringify(l.addons), l.instructions, l.issue, JSON.stringify(l.images)]);
    for (const v of price.visits) {
      const c = input.visits.find((x) => x.trade === v.trade)!;
      await q("insert into appointments (booking_id,trade,date,slot,duration_min) values ($1,$2,$3,$4,$5)", [b.id, v.trade, c.date, c.slot, v.duration]);
    }
    await q("insert into booking_events (booking_id,status,actor) values ($1,'placed','customer')", [b.id]);
    await setStatus(q, b.id, status, "system");
    await q("update customers set name=$2, email=case when $3='' then email else $3 end where id=$1", [customer.id, input.name, input.email || ""]);
    const addr = JSON.stringify({ ...input.address, areaId: area.id });
    await q("insert into addresses (customer_id,data) select $1,$2::jsonb where not exists (select 1 from addresses where customer_id=$1 and data=$2::jsonb)", [customer.id, addr]);
    await q("delete from carts where customer_id=$1", [customer.id]);
    return { ...b, duplicate: false };
  });
  if (!booking.duplicate && booking.status !== "payment_pending") await notify(booking, `Booking ${booking.code} is confirmed.`);
  return booking;
}

export async function getBooking(code: string) {
  const b = await one("select * from bookings where code=$1", [code]);
  if (!b) return null;
  const [items, visits, events, quotes, payments, refunds, feedback] = await Promise.all([
    dbq("select * from booking_items where booking_id=$1 order by id", [b.id]),
    dbq("select a.*, t.name as technician, t.phone as technician_phone from appointments a left join technicians t on t.id=a.technician_id where booking_id=$1 order by id", [b.id]),
    dbq("select * from booking_events where booking_id=$1 order by id", [b.id]),
    dbq("select * from quotes where booking_id=$1 order by id", [b.id]),
    dbq("select * from payments where booking_id=$1 order by id", [b.id]),
    dbq("select * from refunds where booking_id=$1 order by id", [b.id]),
    one("select * from feedback where booking_id=$1", [b.id]),
  ]);
  const paid = await paidAmount(b.id);
  return { ...b, items, visits, events, quotes, payments, refunds, feedback, paid, due: ["cancelled", "refunded"].includes(b.status) ? 0 : Math.max(0, b.final_amount - paid) };
}

const BEFORE_DISPATCH = ["payment_pending", "confirmed", "assignment_pending", "assigned"];
export const canReschedule = (status: string) => BEFORE_DISPATCH.includes(status);
export const canCancel = (status: string) => [...BEFORE_DISPATCH, "on_the_way", "arrived", "inspection_done", "quote_sent", "approval_pending"].includes(status);

export async function cancelBooking(code: string, actor: string, reason: string) {
  await tx(async (q) => {
    const [b] = await q("select * from bookings where code=$1 for update", [code]);
    if (!b || !canCancel(b.status)) throw new AppError("This booking can no longer be cancelled online. Please contact support.");
    let fee = 0;
    if (!BEFORE_DISPATCH.includes(b.status)) {
      const [v] = await q("select coalesce(sum(s.price),0)::int fee from booking_items i join services s on s.id=i.service_id where i.booking_id=$1 and i.price_type='inspection' and i.line_total>0", [b.id]);
      fee = v.fee;
    }
    await q("update bookings set final_amount=$2 where id=$1", [b.id, fee]);
    await setStatus(q, b.id, "cancelled", actor, reason);
    let refundable = (await paidAmount(b.id, q)) - fee;
    for (const p of await q("select * from payments where booking_id=$1 and status='paid' order by id", [b.id])) {
      const amount = Math.min(refundable, p.amount);
      if (amount <= 0) break;
      await q("insert into refunds (booking_id,payment_id,amount,status,reason) values ($1,$2,$3,'requested',$4)", [b.id, p.id, amount, reason]);
      refundable -= amount;
    }
  });
}

export async function decideQuote(bookingId: number, quoteId: number, approve: boolean) {
  await tx(async (q) => {
    const [b] = await q("select * from bookings where id=$1 for update", [bookingId]);
    const [quote] = await q("select * from quotes where id=$1 and booking_id=$2 and status='sent' for update", [quoteId, bookingId]);
    if (!b || !quote || ["cancelled", "refunded", "closed"].includes(b.status)) throw new AppError("This quotation is no longer open.");
    await q("update quotes set status=$2, decided_at=now() where id=$1", [quote.id, approve ? "approved" : "rejected"]);
    if (approve) await q("update bookings set final_amount=final_amount+$2 where id=$1", [b.id, quote.total - quote.visit_credit]);
    await setStatus(q, b.id, approve ? "in_progress" : "inspection_done", "customer", approve ? "Quotation approved" : "Quotation rejected");
  });
}

export async function sendQuote(quoteId: number, actor: string) {
  const b = await tx(async (q) => {
    const [quote] = await q("update quotes set status='sent' where id=$1 and status='draft' returning *", [quoteId]);
    if (!quote) throw new AppError("Quotation already sent.");
    const [b] = await q("select * from bookings where id=$1 for update", [quote.booking_id]);
    await setStatus(q, b.id, "quote_sent", actor);
    await setStatus(q, b.id, "approval_pending", "system");
    return b;
  });
  await notify(b, `A quotation for booking ${b.code} is ready for your approval.`);
}

/** Visit fees not yet credited on an earlier approved quote for this trade. */
export async function createQuoteDraft(bookingId: number, trade: string, lines: { kind: string; description: string; qty: number; unit: number }[], note: string, actor: string) {
  const clean = lines.filter((l) => l.description.trim() && l.qty > 0 && l.unit >= 0).map((l) => ({ ...l, qty: Math.floor(l.qty), unit: Math.round(l.unit) }));
  if (!clean.length) throw new AppError("Add at least one quotation line.");
  const total = clean.reduce((a, l) => a + l.qty * l.unit, 0);
  const [fee] = await dbq(`select coalesce(sum(line_total),0)::int fee from booking_items where booking_id=$1 and trade=$2 and price_type='inspection'`, [bookingId, trade]);
  const [used] = await dbq(`select coalesce(sum(visit_credit),0)::int used from quotes where booking_id=$1 and trade=$2 and status='approved'`, [bookingId, trade]);
  const credit = Math.max(0, Math.min(total, fee.fee - used.used));
  await dbq("insert into quotes (booking_id,trade,status,lines,total,visit_credit,note,created_by) values ($1,$2,'draft',$3,$4,$5,$6,$7)", [bookingId, trade, JSON.stringify(clean), total, credit, note, actor]);
}

export const statusText = (s: string) => STATUS_LABEL[s] ?? s;
