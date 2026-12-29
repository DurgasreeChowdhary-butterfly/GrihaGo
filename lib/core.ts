import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { one, q } from "./db";

export class AppError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export async function getSettings() {
  const rows = await q("select key, value from settings");
  const s: any = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return s as {
    content: Record<string, string>;
    contact: { phone: string; whatsapp: string; email: string };
    rules: { acceptingBookings: boolean; payAfterService: boolean; onlinePayment: boolean; minVisit: number; gstPercent: number; slots: string[]; slotCapacity: number; daysAhead: number; leadHours: number; closedDates: string[]; opsPartnerPercent: number; holdMinutes: number };
  };
}

const secret = () => {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ characters)");
  return s;
};
export const hmac = (data: string, key = secret()) => crypto.createHmac("sha256", key).update(data).digest("hex");
export const safeEqual = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function setSession(name: string, id: number, days: number) {
  const body = `${name}.${id}.${Date.now() + days * 86400000}`;
  (await cookies()).set(name, `${body}.${hmac(body)}`, { httpOnly: true, sameSite: "lax", secure: (process.env.APP_URL || "").startsWith("https"), path: "/", maxAge: days * 86400 });
}
async function readSession(name: string): Promise<number | null> {
  const v = (await cookies()).get(name)?.value;
  if (!v) return null;
  const [n, id, exp, sig] = v.split(".");
  if (n !== name || !sig || !safeEqual(sig, hmac(`${n}.${id}.${exp}`)) || Number(exp) < Date.now()) return null;
  return Number(id);
}
export const clearSession = async (name: "cust" | "adm") => { (await cookies()).delete(name); };
export const loginCustomer = (id: number) => setSession("cust", id, 30);
export const loginAdmin = (id: number) => setSession("adm", id, 1);

export async function currentCustomer() {
  const id = await readSession("cust");
  return id ? (await one("select * from customers where id=$1", [id])) ?? null : null;
}
export async function currentAdmin() {
  const id = await readSession("adm");
  return id ? (await one("select id,email,name,role from admins where id=$1 and active", [id])) ?? null : null;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return safeEqual(crypto.scryptSync(password, Buffer.from(salt, "hex"), 32).toString("hex"), hash);
}
export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString("hex")}:${crypto.scryptSync(password, salt, 32).toString("hex")}`;
}

// Per-instance limiter. Use a shared store if you run more than one server.
const hits = new Map<string, number[]>();
export async function rateLimit(bucket: string, max: number, windowSec: number) {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const key = `${bucket}:${ip}`, now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowSec * 1000);
  if (list.length >= max) throw new AppError("Too many attempts. Please wait a few minutes.", 429);
  list.push(now);
  hits.set(key, list);
}

export const audit = (actor: string, action: string, detail: unknown = {}) =>
  q("insert into audit_logs (actor,action,detail) values ($1,$2,$3)", [actor, action, JSON.stringify(detail)]);
