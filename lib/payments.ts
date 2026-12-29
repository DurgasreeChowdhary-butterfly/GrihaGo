import { one, q, tx } from "./db";
import { AppError, hmac, safeEqual } from "./core";
import { paidAmount, setStatus } from "./booking";
import { notify } from "./notify";

export const paymentsConfigured = () => !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

// RAZORPAY_API_BASE is honoured only with test keys, so automated tests can use a local stand-in.
const apiBase = () => (process.env.RAZORPAY_KEY_ID?.startsWith("rzp_test_") && process.env.RAZORPAY_API_BASE) || "https://api.razorpay.com";

async function razorpay(path: string, body: unknown) {
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const res = await fetch(`${apiBase()}/v1/${path}`, { method: "POST", headers: { authorization: `Basic ${auth}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new AppError("The payment service did not respond. Please try again.", 502);
  return res.json();
}

export async function createOrder(bookingId: number) {
  if (!paymentsConfigured()) throw new AppError("Online payment is not set up yet.", 503);
  return tx(async (t) => {
    const [b] = await t("select * from bookings where id=$1 for update", [bookingId]);
    const due = b.final_amount - (await paidAmount(b.id, t));
    if (["cancelled", "refunded"].includes(b.status) || due <= 0) throw new AppError("Nothing is due on this booking.");
    // Reuse an open order for the same amount so double clicks do not create duplicates.
    let [p] = await t("select * from payments where booking_id=$1 and amount=$2 and status in ('created','pending','failed') and provider='razorpay' order by id desc limit 1", [b.id, due]);
    if (!p) {
      const order = await razorpay("orders", { amount: due, currency: "INR", receipt: `${b.code}-${Date.now()}` });
      [p] = await t("insert into payments (booking_id,provider,order_id,amount,status) values ($1,'razorpay',$2,$3,'created') returning *", [b.id, order.id, due]);
    }
    return { orderId: p.order_id as string, amount: due, keyId: process.env.RAZORPAY_KEY_ID!, code: b.code as string, name: b.name as string, phone: b.phone as string, email: b.email as string };
  });
}

/** Idempotent: a repeated callback or webhook for the same order changes nothing. */
export async function markPaid(orderId: string, paymentId: string, method = "", amount?: number) {
  const result = await tx(async (t) => {
    const [p] = await t("select * from payments where order_id=$1 for update", [orderId]);
    if (!p) throw new AppError("Unknown payment order.", 404);
    if (p.status === "paid") return null;
    if (amount != null && amount !== p.amount) throw new AppError("Payment amount does not match the order.");
    const [b] = await t("select * from bookings where id=$1 for update", [p.booking_id]);
    await t("update payments set status='paid', payment_id=$2, method=$3, paid_at=now() where id=$1", [p.id, paymentId, method]);
    const paid = await paidAmount(b.id, t);
    if (paid > b.final_amount) await t("insert into refunds (booking_id,payment_id,amount,status,reason) values ($1,$2,$3,'requested','Excess or late payment')", [b.id, p.id, Math.min(p.amount, paid - b.final_amount)]);
    if (b.status === "payment_pending") {
      await setStatus(t, b.id, "confirmed", "payment");
      await setStatus(t, b.id, "assignment_pending", "system");
    } else if (b.status === "completed" && paid >= b.final_amount) await setStatus(t, b.id, "payment_completed", "payment");
    return b;
  });
  if (result) await notify(result, `Payment received for booking ${result.code}.`);
}

export const markFailed = (orderId: string) => q("update payments set status='failed' where order_id=$1 and status<>'paid'", [orderId]);
export const verifyCheckoutSignature = (orderId: string, paymentId: string, signature: string) => paymentsConfigured() && safeEqual(signature, hmac(`${orderId}|${paymentId}`, process.env.RAZORPAY_KEY_SECRET!));
export const verifyWebhookSignature = (raw: string, signature: string) => !!process.env.RAZORPAY_WEBHOOK_SECRET && safeEqual(signature, hmac(raw, process.env.RAZORPAY_WEBHOOK_SECRET));

export async function processRefund(refundId: number) {
  // Claim first so two clicks cannot refund twice.
  const r = await one("update refunds set status='processing' where id=$1 and status='requested' returning *", [refundId]);
  if (!r) throw new AppError("This refund is already being handled.");
  const p = await one("select * from payments where id=$1", [r.payment_id]);
  if (p?.provider !== "razorpay") { await q("update refunds set status='processed' where id=$1", [r.id]); return; }
  try {
    const out = await razorpay(`payments/${p.payment_id}/refund`, { amount: r.amount, receipt: `refund-${r.id}` });
    await q("update refunds set provider_ref=$2, status=$3 where id=$1", [r.id, out.id, out.status === "processed" ? "processed" : "processing"]);
  } catch (e) {
    await q("update refunds set status='requested' where id=$1", [r.id]);
    throw e;
  }
}
