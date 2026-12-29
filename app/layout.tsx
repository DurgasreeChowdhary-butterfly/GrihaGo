import "@fontsource-variable/inter";
import "@fontsource-variable/fraunces";
import "./globals.css";
import Link from "next/link";
import type { Metadata, Viewport } from "next";
import { CartIcon, CartProvider, BottomNav } from "@/components/cart";
import { UiIcon } from "@/components/art";
import { getSettings } from "@/lib/core";

export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: "#35105c", viewportFit: "cover" };
export async function generateMetadata(): Promise<Metadata> {
  const { content } = await getSettings();
  return { metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"), title: { default: content.metaTitle, template: "%s | GrihaGo" }, description: content.metaDescription, icons: { icon: "/brand/mark.png" }, openGraph: { title: content.metaTitle, description: content.metaDescription, images: ["/brand/logo.png"] } };
}

const NAV = [["/services", "Services"], ["/how-it-works", "How it works"], ["/faq", "FAQ"], ["/contact", "Contact"], ["/account", "My account"]];

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { contact, content } = await getSettings();
  const wa = contact.whatsapp.replace(/\D/g, "");
  return (
    <html lang="en-IN">
      <body>
        <CartProvider>
          {content.banner && <p className="bg-plum px-4 py-2 text-center text-sm text-white">{content.banner}</p>}
          <header className="sticky top-0 z-30 border-b border-line bg-ivory">
            <div className="wrap flex h-16 items-center gap-1 md:gap-5">
              <Link href="/" className="mr-auto"><img src="/brand/logo.png" alt="GrihaGo - Your Home, Our Care." width={150} className="h-auto w-[150px]" /></Link>
              <nav className="hidden gap-5 whitespace-nowrap text-sm md:flex lg:gap-6">{NAV.map(([h, l]) => <Link key={h} href={h}>{l}</Link>)}</nav>
              <Link href="/services?bookable=1" className="btn hidden lg:inline-flex">Book a Service</Link>
              {contact.phone && <a href={`tel:${contact.phone}`} aria-label="Phone GrihaGo" className="grid h-11 w-11 place-items-center text-plum md:hidden"><UiIcon name="phone" /></a>}
              <CartIcon />
              <details className="relative md:hidden">
                <summary aria-label="Menu" className="grid h-11 w-11 cursor-pointer list-none place-items-center text-plum [&::-webkit-details-marker]:hidden"><UiIcon name="menu" size={26} /></summary>
                <nav className="card absolute right-0 mt-2 w-56 !p-2 shadow-lg">{NAV.map(([h, l]) => <a key={h} className="flex min-h-11 items-center rounded-lg px-3 active:bg-sand" href={h}>{l}</a>)}</nav>
              </details>
            </div>
          </header>
          <main className="min-h-[60vh] pb-16">{children}</main>
          <footer className="border-t border-line bg-white pb-40 pt-10 text-sm md:pb-10">
            <div className="wrap grid grid-cols-2 gap-8 md:grid-cols-4 [&_a]:py-1.5">
              <div className="col-span-2 md:col-span-1"><img src="/brand/logo.png" alt="GrihaGo" width={160} className="w-40" loading="lazy" /><p className="mt-3 max-w-xs text-mute">Complete home services and maintenance in Tirupati, Andhra Pradesh.</p><p lang="te" className="mt-2 text-plum">మీ ఇల్లు, మా శ్రద్ధ.</p></div>
              <div className="space-y-2"><h3>Explore</h3><Link className="block" href="/services">All services</Link><Link className="block" href="/how-it-works">How it works</Link><Link className="block" href="/partner">Become a Service Partner</Link></div>
              <div className="space-y-2"><h3>Policies</h3>{[["cancellation-and-rescheduling", "Cancellation"], ["refunds", "Refunds"], ["privacy", "Privacy"], ["terms", "Terms"], ["warranty", "Warranty"]].map(([s, l]) => <Link key={s} className="block" href={`/policies/${s}`}>{l}</Link>)}</div>
              <div className="col-span-2 space-y-2 md:col-span-1"><h3>Contact</h3>{contact.phone && <a className="block" href={`tel:${contact.phone}`}>Call Us: {contact.phone}</a>}{wa && <a className="block" href={`https://wa.me/${wa}`}>WhatsApp Us</a>}{contact.email && <a className="block" href={`mailto:${contact.email}`}>{contact.email}</a>}<Link className="block" href="/contact">Send a message</Link></div>
            </div>
          </footer>
          {wa && <a href={`https://wa.me/${wa}`} aria-label="WhatsApp support" className="fixed bottom-6 right-4 z-40 hidden rounded-full bg-[#1b7a43] px-4 py-3 text-sm font-medium text-white shadow-lg md:block">WhatsApp</a>}
          <BottomNav whatsapp={wa} />
          {process.env.NEXT_PUBLIC_GA_ID && /^G-[A-Z0-9]+$/.test(process.env.NEXT_PUBLIC_GA_ID) && <>
            <script async src={`https://www.googletagmanager.com/gtag/js?id=${process.env.NEXT_PUBLIC_GA_ID}`} />
            <script dangerouslySetInnerHTML={{ __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${process.env.NEXT_PUBLIC_GA_ID}')` }} />
          </>}
        </CartProvider>
      </body>
    </html>
  );
}
