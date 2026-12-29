import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { one, q } from "@/lib/db";
import { AppError, clearSession, currentAdmin, currentCustomer, loginCustomer, rateLimit } from "@/lib/core";
import { priceCart } from "@/lib/pricing";
import { availableSlots, canReschedule, cancelBooking, createBooking, decideQuote, getBooking } from "@/lib/booking";
import { sendOtp, verifyOtp } from "@/lib/otp";
import { createOrder, markFailed, markPaid, verifyCheckoutSignature, verifyWebhookSignature } from "@/lib/payments";
import { readImage, saveImage } from "@/lib/storage";

const phone = z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number.");
const text = (max: number) => z.string().trim().max(max);
const cartItem = z.object({ serviceId: z.number().int(), qty: z.number().int().min(1).max(50), options: z.array(z.number().int()).max(10), addons: z.array(z.number().int()).max(20), instructions: text(500).optional(), issue: text(1000).optional(), images: z.array(z.string().regex(/^private-[a-f0-9]{32}\.(jpg|png|webp)$/)).max(4).optional() });
const items = z.array(cartItem).max(30);
const bookingSchema = z.object({
  items, areaId: z.number().int(), coupon: text(30).optional(), name: text(80).min(2, "Enter your full name."), email: z.union([z.literal(""), z.string().email("Enter a valid email.")]).optional(),
  address: z.object({ house: text(80).min(1, "Enter the house or flat number."), community: text(120), street: text(120).min(2, "Enter the street."), pincode: z.string().regex(/^\d{6}$/, "Enter a 6-digit PIN code."), landmark: text(120), type: z.enum(["Home", "Apartment", "Villa", "Office"]), map: z.union([z.literal(""), z.string().regex(/^-?\d+\.\d+,-?\d+\.\d+$/)]).optional() }),
  visits: z.array(z.object({ trade: text(30), date: z.string(), slot: text(30) })).max(12), paymentMethod: z.enum(["online", "after_service"]), instructions: text(1000).optional(), idempotencyKey: z.string().min(16).max(80), acceptTerms: z.literal(true, { message: "Please accept the terms." }),
});

const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
const needCustomer = async () => { const c = await currentCustomer(); if (!c) throw new AppError("Please verify your phone number.", 401); return c; };
async function ownBooking(code: string) {
  const c = await needCustomer();
  const b = await getBooking(code);
  if (!b || b.customer_id !== c.id) throw new AppError("Booking not found.", 404);
  return b;
}

async function handle(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const [a, b, c] = (await ctx.params).path;
  const route = `${req.method} ${a}${b ? "/" + b : ""}`;
  try {
    if (route.startsWith("GET files/")) {
      const buf = await readImage(b);
      if (!buf) return json({ error: "Not found" }, 404);
      if (b.startsWith("private-") && !(await currentAdmin())) {
        const cust = await currentCustomer();
        const own = cust && (await one("select 1 from booking_items i join bookings k on k.id=i.booking_id where k.customer_id=$1 and i.images ? $2", [cust.id, b]));
        if (!own) return json({ error: "Not found" }, 404);
      }
      return new NextResponse(new Uint8Array(buf), { headers: { "content-type": `image/${b.endsWith("jpg") ? "jpeg" : b.split(".").pop()}`, "x-content-type-options": "nosniff", "cache-control": b.startsWith("public-") ? "public, max-age=31536000, immutable" : "private, no-store" } });
    }
    if (route === "GET slots") {
      const s = req.nextUrl.searchParams;
      return json({ slots: await availableSlots(s.get("date") || "", s.get("trade") || "") });
    }
    if (route === "GET me") {
      const me = await currentCustomer();
      if (!me) return json({ customer: null });
      const cart = await one("select items from carts where customer_id=$1", [me.id]);
      const addresses = await q("select data from addresses where customer_id=$1 order by id desc limit 5", [me.id]);
      return json({ customer: { name: me.name, phone: me.phone, email: me.email }, cart: cart?.items ?? [], addresses: addresses.map((x) => x.data) });
    }

    if (route === "POST payments/webhook") {
      const raw = await req.text();
      if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature") || "")) return json({ error: "Bad signature" }, 401);
      const event = JSON.parse(raw);
      const id = req.headers.get("x-razorpay-event-id") || `${event.event}:${event.payload?.payment?.entity?.id ?? event.payload?.refund?.entity?.id}`;
      if (await one("select 1 from webhook_events where id=$1", [id])) return json({ ok: true, duplicate: true });
      const p = event.payload?.payment?.entity;
      if (event.event === "payment.captured" && p) await markPaid(p.order_id, p.id, p.method, p.amount);
      if (event.event === "payment.failed" && p) await markFailed(p.order_id);
      if (event.event === "payment.authorized" && p) await q("update payments set status='pending' where order_id=$1 and status<>'paid'", [p.order_id]);
      if (event.event === "refund.processed") await q("update refunds set status='processed' where provider_ref=$1", [event.payload.refund.entity.id]);
      // Recorded after processing so a failed delivery is retried.
      await q("insert into webhook_events (id) values ($1) on conflict do nothing", [id]);
      return json({ ok: true });
    }

    // Every other write must come from this site.
    const origin = req.headers.get("origin");
    if (req.method !== "GET" && origin && new URL(origin).host !== req.headers.get("host")) throw new AppError("Request blocked.", 403);

    if (route === "POST upload") {
      await rateLimit("upload", 20, 600);
      const file = (await req.formData()).get("file");
      if (!(file instanceof File)) throw new AppError("No file received.");
      return json({ name: await saveImage(file, "private") });
    }
    const body = await req.json().catch(() => ({}));
    switch (route) {
      case "POST price": {
        await rateLimit("price", 240, 60);
        const d = z.object({ items, areaId: z.number().int().optional(), coupon: text(30).optional() }).parse(body);
        return json(await priceCart(d.items, d));
      }
      case "PUT cart": {
        const me = await needCustomer();
        await q("insert into carts (customer_id,items) values ($1,$2) on conflict (customer_id) do update set items=$2, updated_at=now()", [me.id, JSON.stringify(items.parse(body.items))]);
        return json({ ok: true });
      }
      case "POST otp/send": {
        await rateLimit("otp", 15, 600);
        await sendOtp(phone.parse(body.phone));
        return json({ ok: true });
      }
      case "POST otp/verify": {
        await rateLimit("otpv", 30, 600);
        const cust = await verifyOtp(phone.parse(body.phone), String(body.code || ""));
        await loginCustomer(cust.id);
        return json({ ok: true });
      }
      case "POST logout": await clearSession("cust"); return json({ ok: true });
      case "POST profile": {
        const me = await needCustomer();
        const d = z.object({ name: text(80).min(2), email: z.union([z.literal(""), z.string().email()]) }).parse(body);
        await q("update customers set name=$2, email=$3 where id=$1", [me.id, d.name, d.email]);
        return json({ ok: true });
      }
      case "POST bookings": {
        await rateLimit("book", 20, 600);
        const me = await needCustomer();
        const made = await createBooking(me, bookingSchema.parse(body));
        return json({ code: made.code, method: made.payment_method, duplicate: made.duplicate });
      }
      case "POST payments/order": return json(await createOrder((await ownBooking(String(body.code))).id));
      case "POST payments/verify": {
        const k = await ownBooking(String(body.code));
        if (!k.payments.some((p: any) => p.order_id === body.razorpay_order_id)) throw new AppError("Unknown payment order.", 404);
        if (!verifyCheckoutSignature(String(body.razorpay_order_id), String(body.razorpay_payment_id), String(body.razorpay_signature || ""))) throw new AppError("Payment could not be verified.");
        await markPaid(body.razorpay_order_id, body.razorpay_payment_id);
        return json({ ok: true });
      }
      case "POST payments/failed": {
        const k = await ownBooking(String(body.code));
        if (k.payments.some((p: any) => p.order_id === body.orderId)) await markFailed(body.orderId);
        return json({ ok: true });
      }
      case "POST booking/cancel": {
        const k = await ownBooking(String(body.code));
        await cancelBooking(k.code, "customer", text(300).parse(body.reason || "Cancelled by customer"));
        return json({ ok: true });
      }
      case "POST booking/reschedule": {
        const k = await ownBooking(String(body.code));
        const visit = k.visits.find((v: any) => v.id === body.visitId);
        if (!visit || !canReschedule(k.status)) throw new AppError("This visit can no longer be rescheduled.");
        if (!(await availableSlots(String(body.date), visit.trade, undefined, k.id)).includes(body.slot)) throw new AppError("That slot is not available.");
        await q("update appointments set date=$2, slot=$3, technician_id=null where id=$1", [visit.id, body.date, body.slot]);
        await q("insert into booking_events (booking_id,status,note,actor) values ($1,$2,$3,'customer')", [k.id, k.status, `Rescheduled to ${body.date} ${body.slot}`]);
        return json({ ok: true });
      }
      case "POST booking/quote": {
        const k = await ownBooking(String(body.code));
        await decideQuote(k.id, Number(body.quoteId), body.approve === true);
        return json({ ok: true });
      }
      case "POST booking/feedback": {
        const k = await ownBooking(String(body.code));
        if (!["completed", "payment_completed", "closed"].includes(k.status)) throw new AppError("Feedback opens after the work is completed.");
        const d = z.object({ rating: z.number().int().min(1).max(5), comment: text(1000) }).parse(body);
        await q("insert into feedback (booking_id,rating,comment) values ($1,$2,$3) on conflict (booking_id) do nothing", [k.id, d.rating, d.comment]);
        return json({ ok: true });
      }
      case "POST enquiry": {
        await rateLimit("enquiry", 8, 600);
        const d = z.object({ type: z.enum(["contact", "service", "quote", "area", "partner", "support", "booking"]), name: text(80).min(2, "Enter your name."), phone, message: text(3000) }).parse(body);
        await q("insert into enquiries (type,name,phone,message) values ($1,$2,$3,$4)", [d.type, d.name, d.phone, d.message]);
        return json({ ok: true });
      }
    }
    void c;
    return json({ error: "Not found" }, 404);
  } catch (e: any) {
    if (e instanceof z.ZodError) return json({ error: e.issues[0].message }, 400);
    if (e instanceof AppError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}
export { handle as GET, handle as POST, handle as PUT };
