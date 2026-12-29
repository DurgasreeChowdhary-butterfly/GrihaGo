export const dynamic = "force-dynamic";
export default function robots() {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/account", "/booking", "/checkout", "/cart", "/tech", "/api"] }, sitemap: `${process.env.APP_URL || "http://localhost:3000"}/sitemap.xml` };
}
