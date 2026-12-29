"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CartItem, itemKey } from "@/lib/format";
import { UiIcon } from "./art";

export async function api(path: string, body?: unknown, method = body ? "POST" : "GET") {
  const res = await fetch(`/api/${path}`, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

type Ctx = { items: CartItem[]; ready: boolean; add: (i: CartItem) => void; update: (key: string, i: CartItem) => void; remove: (key: string) => void; clear: () => void; sync: () => Promise<any> };
const CartContext = createContext<Ctx>(null!);
export const useCart = () => useContext(CartContext);

const read = (): CartItem[] => { try { return JSON.parse(localStorage.getItem("gg-cart") || "[]"); } catch { return []; } };
const merge = (a: CartItem[], b: CartItem[]) => [...a, ...b.filter((x) => !a.some((y) => itemKey(y) === itemKey(x)))];

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);
  const signedIn = useRef(false);

  const persist = useCallback((next: CartItem[]) => {
    try { localStorage.setItem("gg-cart", JSON.stringify(next)); } catch {}
    if (signedIn.current) api("cart", { items: next }, "PUT").catch(() => {});
    return next;
  }, []);

  // On load or sign-in, combine the saved account cart with this browser's cart.
  const sync = useCallback(async () => {
    const me = await api("me").catch(() => ({ customer: null }));
    const was = signedIn.current;
    signedIn.current = !!me.customer;
    if (me.customer) {
      const local = read();
      const next = local.length || was ? local : me.cart;
      setItems(persist(localStorage.getItem("gg-merged") === me.customer.phone ? next : merge(local, me.cart)));
      localStorage.setItem("gg-merged", me.customer.phone);
    }
    return me;
  }, [persist]);

  useEffect(() => {
    setItems(read()); setReady(true); void sync();
    const onStorage = () => setItems(read());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [sync]);

  const change = (fn: (prev: CartItem[]) => CartItem[]) => setItems((prev) => persist(fn(prev)));
  const value: Ctx = {
    items, ready, sync,
    add: (i) => change((p) => p.some((x) => itemKey(x) === itemKey(i)) ? p.map((x) => itemKey(x) === itemKey(i) ? { ...x, ...i, qty: x.qty + i.qty } : x) : [...p, i]),
    update: (key, i) => change((p) => {
      const rest = p.filter((x) => itemKey(x) !== key);
      const same = rest.find((x) => itemKey(x) === itemKey(i));
      if (same) return rest.map((x) => x === same ? { ...i, qty: x.qty + i.qty } : x);
      return p.map((x) => itemKey(x) === key ? i : x);
    }),
    remove: (key) => change((p) => p.filter((x) => itemKey(x) !== key)),
    clear: () => change(() => []),
  };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function CartIcon() {
  const { items } = useCart();
  const n = items.reduce((a, i) => a + i.qty, 0);
  return (
    <Link href="/cart" aria-label={`Cart, ${n} items`} className="relative grid h-11 w-11 place-items-center text-plum">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 4h2l2.4 11h10.2L20 7H6" /><circle cx="9" cy="20" r="1.4" /><circle cx="17" cy="20" r="1.4" /></svg>
      {n > 0 && <span data-testid="cart-count" className="absolute right-0 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-xs font-semibold text-plum">{n}</span>}
    </Link>
  );
}

/** Phone navigation. Pages with their own action bar (service, cart, checkout) and staff pages do not show it. */
export function BottomNav({ whatsapp }: { whatsapp: string }) {
  const { items } = useCart();
  const path = usePathname();
  if (["/cart", "/checkout"].includes(path) || /^\/(admin|tech)(\/|$)/.test(path) || path.startsWith("/services/") && path.split("/").length > 3) return null;
  const n = items.reduce((a, i) => a + i.qty, 0);
  const tabs = [["/", "Home", "home"], ["/services", "Services", "grid"], ["/account", "Bookings", "list"], [whatsapp ? `https://wa.me/${whatsapp}` : "/contact", whatsapp ? "WhatsApp" : "Help", "chat"]] as const;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 md:hidden">
      {n > 0 && <Link href="/cart" className="mx-3 mb-2 flex min-h-12 items-center justify-between rounded-2xl bg-plum px-4 text-sm font-medium text-white shadow-lg"><span>{n} {n === 1 ? "service" : "services"} in your cart</span><span className="text-gold">View cart →</span></Link>}
      <nav aria-label="Main" className="grid grid-cols-4 border-t border-line bg-white" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {tabs.map(([href, label, icon]) => { const on = href === "/" ? path === "/" : path.startsWith(href) || href === "/account" && path.startsWith("/booking"); return (
          <Link key={label} href={href} aria-current={on ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs ${on ? "font-semibold text-plum" : "text-mute"}`}><UiIcon name={icon} />{label}</Link>); })}
      </nav>
    </div>
  );
}
