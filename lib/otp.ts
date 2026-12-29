import crypto from "node:crypto";
import { one, q } from "./db";
import { AppError, hmac, safeEqual } from "./core";

export const otpConfigured = () => (process.env.OTP_PROVIDER === "msg91" && !!process.env.MSG91_AUTH_KEY && !!process.env.MSG91_OTP_TEMPLATE_ID) || process.env.OTP_PROVIDER === "console";

export async function sendOtp(phone: string) {
  if (!otpConfigured()) throw new AppError("Phone verification is not set up yet. Please send us an enquiry.", 503);
  const prev = await one("select *, sent_at > now() - interval '30 seconds' as recent, sent_at > now() - interval '1 hour' as within_hour from otps where phone=$1", [phone]);
  if (prev?.recent) throw new AppError("Please wait 30 seconds before asking for another code.", 429);
  if (prev?.within_hour && prev.sends >= 5) throw new AppError("Too many codes requested. Try again later.", 429);
  const code = String(crypto.randomInt(100000, 1000000));
  await q(`insert into otps (phone,code_hash,expires_at) values ($1,$2,now() + interval '10 minutes')
    on conflict (phone) do update set code_hash=$2, expires_at=now() + interval '10 minutes', attempts=0, sends=case when otps.sent_at > now() - interval '1 hour' then otps.sends+1 else 1 end, sent_at=now()`, [phone, hmac(`${phone}:${code}`)]);
  if (process.env.OTP_PROVIDER === "console") {
    console.log(`[OTP test mode] ${phone}: ${code}`); // server log only; never returned to the browser
  } else {
    const url = `https://control.msg91.com/api/v5/otp?template_id=${process.env.MSG91_OTP_TEMPLATE_ID}&mobile=91${phone}&otp=${code}`;
    const res = await fetch(url, { method: "POST", headers: { authkey: process.env.MSG91_AUTH_KEY! }, signal: AbortSignal.timeout(8000) });
    if (!res.ok || (await res.json()).type === "error") throw new AppError("Could not send the code. Please try again.", 502);
  }
}

export async function verifyOtp(phone: string, code: string) {
  const row = await one("update otps set attempts=attempts+1 where phone=$1 and expires_at>now() returning *", [phone]);
  if (!row || row.attempts > 5 || !safeEqual(row.code_hash, hmac(`${phone}:${code}`))) throw new AppError("That code is incorrect or has expired.");
  await q("update otps set expires_at=now() where phone=$1", [phone]);
  const c = await one("insert into customers (phone) values ($1) on conflict (phone) do update set phone=excluded.phone returning *", [phone]);
  return c!;
}
