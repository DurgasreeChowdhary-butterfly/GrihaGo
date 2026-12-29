import { notFound } from "next/navigation";
import { cards, categories } from "@/lib/catalog";
import { Catalogue } from "@/components/service";

type P = { params: Promise<{ category: string }> };
export async function generateMetadata({ params }: P) {
  const { category } = await params;
  const c = (await categories()).find((x) => x.slug === category);
  return c ? { title: `${c.name} in Tirupati`, description: c.description, alternates: { canonical: `/services/${c.slug}` } } : {};
}
export default async function Category({ params }: P) {
  const { category } = await params;
  const [all, cats] = await Promise.all([cards(), categories()]);
  const c = cats.find((x) => x.slug === category);
  if (!c) notFound();
  return <div className="wrap pt-6 md:pt-10"><h1>{c.name}</h1><p className="mb-4 mt-1 text-mute">{c.description}</p><Catalogue services={all} categories={cats as any} initialQuery="" initialCategory={c.slug} /></div>;
}
