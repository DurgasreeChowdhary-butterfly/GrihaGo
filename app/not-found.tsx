import Link from "next/link";
export default function NotFound() {
  return <div className="wrap py-20 text-center"><h1>Page not found</h1><p className="mt-3 text-mute">The page may have moved. Our services are still here.</p><Link className="btn mt-6" href="/services">Explore Services</Link></div>;
}
