// The only place prices are calculated. The browser sends ids and quantities, never amounts.
import { q as dbq, Q } from "./db";
import { CartItem, itemKey } from "./format";
import { AppError, getSettings } from "./core";

export type Line = { key: string; serviceId: number; name: string; slug: string; categorySlug: string; trade: string; priceType: string; unit: number; qty: number; maxQty: number; config: string; addons: { name: string; price: number }[]; lineTotal: number; waived: boolean; duration: number; instructions: string; issue: string; images: string[] };
export type Breakdown = { lines: Line[]; problems: { key: string; message: string }[]; visits: { trade: string; duration: number; services: string[] }[]; itemsTotal: number; minTopUp: number; surcharge: number; subtotal: number; discount: number; coupon: string | null; couponError: string | null; tax: number; taxPercent: number; total: number };

export async function priceCart(items: CartItem[], opts: { areaId?: number; coupon?: string } = {}, q: Q = dbq): Promise<Breakdown> {
  if (items.length > 30) throw new AppError("A cart can hold up to 30 services.");
  const { rules } = await getSettings();
  const merged = new Map<string, CartItem>();
  for (const i of items) {
    const k = itemKey(i), prev = merged.get(k);
    merged.set(k, prev ? { ...prev, qty: prev.qty + i.qty } : { ...i });
  }
  const lines: Line[] = [], problems: Breakdown["problems"] = [];
  for (const [key, i] of merged) {
    const [s] = await q(`select s.*, c.trade, c.slug as category_slug, c.visible from services s join categories c on c.id=s.category_id where s.id=$1`, [i.serviceId]);
    if (!s || !s.active || !s.visible || s.status !== "available") { problems.push({ key, message: `${s?.name ?? "A service"} is not available for booking. Please remove it.` }); continue; }
    const options = await q("select * from service_options where service_id=$1 order by grp, sort", [s.id]);
    const chosen = options.filter((o) => i.options.includes(o.id));
    const groups = new Set(options.map((o) => o.grp));
    if (chosen.length !== i.options.length || new Set(chosen.map((o) => o.grp)).size !== chosen.length || chosen.length !== groups.size) {
      problems.push({ key, message: `Please choose the options again for ${s.name}.` }); continue;
    }
    const addons = (await q("select * from addons where service_id=$1 and active", [s.id])).filter((a) => i.addons.includes(a.id));
    if (addons.length !== i.addons.length) { problems.push({ key, message: `An add-on for ${s.name} is no longer offered. Please add the service again.` }); continue; }
    let base = s.price;
    if (opts.areaId) base = (await q("select price from area_prices where service_id=$1 and area_id=$2", [s.id, opts.areaId]))[0]?.price ?? base;
    const unit = base + chosen.reduce((a, o) => a + o.price_delta, 0) + addons.reduce((a, o) => a + o.price, 0);
    const qty = Math.max(1, Math.min(Math.floor(i.qty) || 1, s.max_qty));
    lines.push({ key, serviceId: s.id, name: s.name, slug: s.slug, categorySlug: s.category_slug, trade: s.trade, priceType: s.price_type, unit, qty, maxQty: s.max_qty, config: chosen.map((o) => `${o.grp}: ${o.label}`).join(", "), addons: addons.map((a) => ({ name: a.name, price: a.price })), lineTotal: unit * qty, waived: false, duration: (s.duration_min || 60) * qty, instructions: i.instructions || "", issue: i.issue || "", images: i.images || [] });
  }

  // One visit fee per trade, waived when other work in that trade is booked.
  const trades = [...new Set(lines.map((l) => l.trade))];
  let minTopUp = 0;
  for (const t of trades) {
    const inTrade = lines.filter((l) => l.trade === t);
    const work = inTrade.filter((l) => l.priceType !== "inspection");
    const visits = inTrade.filter((l) => l.priceType === "inspection").sort((a, b) => b.unit - a.unit);
    visits.forEach((v, n) => { if (work.length || n > 0) { v.waived = true; v.lineTotal = 0; } });
    const sum = work.reduce((a, l) => a + l.lineTotal, 0);
    if (work.length && sum < rules.minVisit) minTopUp += rules.minVisit - sum;
  }
  const itemsTotal = lines.reduce((a, l) => a + l.lineTotal, 0);
  const surcharge = opts.areaId && lines.length ? (await q("select surcharge from areas where id=$1", [opts.areaId]))[0]?.surcharge ?? 0 : 0;
  const subtotal = itemsTotal + minTopUp + surcharge;

  let discount = 0, coupon: string | null = null, couponError: string | null = null;
  const code = opts.coupon?.trim().toUpperCase();
  if (code) {
    const [c] = await q("select * from coupons where upper(code)=$1 and active", [code]);
    const used = c ? Number((await q("select count(*) from bookings where coupon_code=$1 and status not in ('cancelled','refunded','payment_pending')", [c.code]))[0].count) : 0;
    const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    if (!c || (c.expires_on && c.expires_on < today)) couponError = "This coupon is not valid.";
    else if (c.usage_limit != null && used >= c.usage_limit) couponError = "This coupon has been fully used.";
    else if (subtotal < c.min_order) couponError = `Add services worth ₹${(c.min_order - subtotal) / 100} more to use this coupon.`;
    else {
      discount = c.type === "percent" ? Math.round((subtotal * Math.min(c.value, 100)) / 100) : c.value * 100;
      if (c.max_discount != null) discount = Math.min(discount, c.max_discount);
      discount = Math.min(discount, subtotal);
      coupon = c.code;
    }
  }
  const tax = Math.round(((subtotal - discount) * rules.gstPercent) / 100);
  const visits = trades.map((t) => ({ trade: t, duration: lines.filter((l) => l.trade === t && !l.waived).reduce((a, l) => a + l.duration, 0) || 60, services: lines.filter((l) => l.trade === t).map((l) => l.name) }));
  return { lines, problems, visits, itemsTotal, minTopUp, surcharge, subtotal, discount, coupon, couponError, tax, taxPercent: rules.gstPercent, total: subtotal - discount + tax };
}
