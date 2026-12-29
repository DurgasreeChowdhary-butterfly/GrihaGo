import { cards, categories } from "@/lib/catalog";
import { Catalogue, RecentlyViewed } from "@/components/service";

export const metadata = { title: "All services", alternates: { canonical: "/services" } };
export default async function Services({ searchParams }: { searchParams: Promise<{ q?: string; bookable?: string }> }) {
  const [{ q = "", bookable }, all, cats] = await Promise.all([searchParams, cards(), categories()]);
  return (
    <>
      <div className="wrap pt-6 md:pt-10"><h1>Services in Tirupati</h1><p className="mb-4 mt-1 text-mute">Add as many services as you need to one cart.</p>
        <Catalogue services={all} categories={cats as any} initialQuery={q} initialCategory="" initialBookable={bookable === "1"} /></div>
      <RecentlyViewed all={all} />
    </>
  );
}
