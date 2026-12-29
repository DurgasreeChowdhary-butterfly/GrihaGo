import { notFound } from "next/navigation";
import { one } from "@/lib/db";

type P = { params: Promise<{ slug: string }> };
const find = async (p: P["params"]) => one("select * from pages where slug=$1", [(await p).slug]);
export async function generateMetadata({ params }: P) { return { title: (await find(params))?.title }; }
export default async function Policy({ params }: P) {
  const page = await find(params);
  if (!page) notFound();
  return <article className="wrap max-w-2xl pt-10"><h1>{page.title}</h1><div className="mt-6 whitespace-pre-line text-mute">{page.body}</div></article>;
}
