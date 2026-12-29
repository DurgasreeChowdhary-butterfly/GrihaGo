// Shared by server and client. All money is stored in paise.
export const inr = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 });

export const priceLabel = (type: string, paise: number) =>
  type === "fixed" ? inr(paise) : type === "starting" ? `Starting from ${inr(paise)}` : `Visit fee ${inr(paise)}`;

export const TYPE_LABEL: Record<string, string> = { fixed: "Fixed price", starting: "Starting price", inspection: "Inspection and quote" };
export const AVAIL_LABEL: Record<string, string> = { available: "Available", unavailable: "Temporarily unavailable", coming_soon: "Coming soon", enquiry: "Enquiry only" };

export const STATUS_LABEL: Record<string, string> = {
  placed: "Order placed", payment_pending: "Payment pending", confirmed: "Booking confirmed", assignment_pending: "Technician assignment pending",
  assigned: "Technician assigned", on_the_way: "Technician on the way", arrived: "Technician arrived", inspection_done: "Inspection completed",
  quote_sent: "Quotation sent", approval_pending: "Customer approval pending", in_progress: "Work in progress", completed: "Work completed",
  payment_completed: "Payment completed", closed: "Booking closed", cancelled: "Cancelled", refunded: "Cancelled / Refunded",
};

export type CartItem = { serviceId: number; qty: number; options: number[]; addons: number[]; instructions?: string; issue?: string; images?: string[] };
export const itemKey = (i: CartItem) => `${i.serviceId}|${[...i.options].sort().join(".")}|${[...i.addons].sort().join(".")}`;
