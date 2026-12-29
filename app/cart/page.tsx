import { CartView } from "@/components/checkout";
export const metadata = { title: "Your cart", robots: { index: false } };
export default function Cart() { return <div className="wrap pb-16 pt-6 md:pt-10"><h1>Your cart</h1><CartView /></div>; }
