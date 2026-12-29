import { Checkout } from "@/components/checkout";
import { getSettings } from "@/lib/core";
import { areas } from "@/lib/catalog";
import { istToday } from "@/lib/booking";
import { paymentsConfigured } from "@/lib/payments";
import { otpConfigured } from "@/lib/otp";

export const metadata = { title: "Checkout", robots: { index: false } };
export default async function Page() {
  const [{ rules }, zones] = await Promise.all([getSettings(), areas()]);
  return <div className="wrap pb-16 pt-6 md:pt-10"><h1>Checkout</h1>
    <Checkout areas={zones as any} slots={{ days: rules.daysAhead, closed: rules.closedDates }} online={rules.onlinePayment && paymentsConfigured()} later={rules.payAfterService} otpReady={otpConfigured()} accepting={rules.acceptingBookings} today={istToday()} />
  </div>;
}
