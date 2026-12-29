import { cards, categories } from "@/lib/catalog";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  const base = process.env.APP_URL || "http://localhost:3000";
  const [s, c] = await Promise.all([cards(), categories()]);
  return ["", "/services", "/how-it-works", "/faq", "/contact", "/partner", ...c.map((x) => `/services/${x.slug}`), ...s.map((x) => `/services/${x.category_slug}/${x.slug}`)].map((p) => ({ url: base + p }));
}
