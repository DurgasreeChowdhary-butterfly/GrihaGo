"use client";
export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return <div className="wrap py-20 text-center"><h1>Something went wrong</h1><p className="mt-3 text-mute">{error.message.length < 150 ? error.message : "Please try again."}</p><button className="btn mt-6" onClick={reset}>Try again</button></div>;
}
