import { redirect } from "next/navigation";
import { currentAdmin } from "./core";

export const ACCESS: Record<string, string[]> = {
  owner: ["dashboard", "bookings", "catalogue", "technicians", "finance", "marketing", "customers", "content", "settings"],
  operations: ["dashboard", "bookings", "catalogue", "technicians", "customers"],
  finance: ["dashboard", "finance"],
};
export async function requireAdmin(section: string) {
  const a = await currentAdmin();
  if (!a) redirect("/admin/login");
  if (!ACCESS[a.role]?.includes(section)) redirect("/admin?denied=1");
  return a;
}

export type Field = { name: string; label: string; type?: "text" | "textarea" | "number" | "money" | "bool" | "select" | "date" | "image" | "password"; options?: string[]; from?: string; optional?: boolean; hideInList?: boolean };
export type Resource = { title: string; table: string; section: string; order: string; fields: Field[]; canDelete?: boolean };
const F = (name: string, label: string, extra: Partial<Field> = {}): Field => ({ name, label, ...extra });

export const RESOURCES: Record<string, Resource> = {
  categories: { title: "Categories", table: "categories", section: "catalogue", order: "sort, name", canDelete: true, fields: [F("name", "Name"), F("slug", "URL slug"), F("trade", "Trade (visit group)", { type: "select", options: ["electrical", "ac", "plumbing", "appliance", "cleaning", "pest", "carpentry", "painting", "tank", "car"] }), F("description", "Description", { type: "textarea", optional: true, hideInList: true }), F("sort", "Order", { type: "number" }), F("visible", "Visible", { type: "bool" })] },
  services: { title: "Services", table: "services", section: "catalogue", order: "category_id, sort, name", canDelete: true, fields: [F("name", "Name"), F("category_id", "Category", { type: "select", from: "select id, name as label from categories order by sort" }), F("price_type", "Price type", { type: "select", options: ["fixed", "starting", "inspection"] }), F("price", "Price ₹", { type: "money" }), F("status", "Availability", { type: "select", options: ["available", "unavailable", "coming_soon", "enquiry"] }), F("slug", "URL slug", { hideInList: true }), F("subcategory", "Subcategory", { optional: true, hideInList: true }), F("short", "Short description", { type: "textarea", optional: true, hideInList: true }), F("description", "Description", { type: "textarea", optional: true, hideInList: true }), F("included", "Included (one per line)", { type: "textarea", optional: true, hideInList: true }), F("excluded", "Not included (one per line)", { type: "textarea", optional: true, hideInList: true }), F("conditions", "Conditions", { type: "textarea", optional: true, hideInList: true }), F("duration_min", "Duration (minutes)", { type: "number", optional: true, hideInList: true }), F("max_qty", "Maximum quantity", { type: "number", hideInList: true }), F("sort", "Order", { type: "number" }), F("popular", "Popular", { type: "bool", hideInList: true }), F("featured", "Featured", { type: "bool" }), F("needs_issue", "Ask for issue and photos", { type: "bool", hideInList: true }), F("active", "Enabled", { type: "bool" }), F("image", "Image", { type: "image", optional: true, hideInList: true })] },
  options: { title: "Service options", table: "service_options", section: "catalogue", order: "service_id, grp, sort", canDelete: true, fields: [F("service_id", "Service", { type: "select", from: "select id, name as label from services order by name" }), F("grp", "Group (e.g. AC type)"), F("label", "Choice"), F("price_delta", "Extra ₹", { type: "money" }), F("sort", "Order", { type: "number" })] },
  addons: { title: "Add-ons", table: "addons", section: "catalogue", order: "service_id, id", canDelete: true, fields: [F("service_id", "Service", { type: "select", from: "select id, name as label from services order by name" }), F("name", "Name"), F("price", "Price ₹", { type: "money" }), F("active", "Active", { type: "bool" })] },
  "area-prices": { title: "Area prices", table: "area_prices", section: "catalogue", order: "service_id", canDelete: true, fields: [F("service_id", "Service", { type: "select", from: "select id, name as label from services order by name" }), F("area_id", "Area", { type: "select", from: "select id, name as label from areas order by id" }), F("price", "Price ₹", { type: "money" })] },
  areas: { title: "Service areas", table: "areas", section: "marketing", order: "id", fields: [F("city", "City"), F("name", "Area"), F("pincodes", "PIN codes (comma separated)"), F("surcharge", "Area charge ₹", { type: "money" }), F("active", "Active", { type: "bool" })] },
  technicians: { title: "Technicians", table: "technicians", section: "technicians", order: "name", fields: [F("name", "Name"), F("phone", "Phone"), F("skills", "Skills (e.g. electrical, ac)"), F("area_ids", "Area numbers (e.g. 1,3)", { optional: true }), F("available", "Available", { type: "bool" }), F("active", "Active", { type: "bool" })] },
  payouts: { title: "Technician payouts", table: "payouts", section: "finance", order: "id desc", canDelete: true, fields: [F("technician_id", "Technician", { type: "select", from: "select id, name as label from technicians order by name" }), F("booking_id", "Booking", { type: "select", optional: true, from: "select id, code as label from bookings order by id desc" }), F("amount", "Amount ₹", { type: "money" }), F("paid_on", "Paid on", { type: "date" }), F("note", "Note", { optional: true })] },
  expenses: { title: "Operating expenses", table: "expenses", section: "finance", order: "id desc", canDelete: true, fields: [F("spent_on", "Date", { type: "date" }), F("description", "Description"), F("amount", "Amount ₹", { type: "money" })] },
  coupons: { title: "Coupons", table: "coupons", section: "marketing", order: "id desc", fields: [F("code", "Code"), F("type", "Type", { type: "select", options: ["percent", "flat"] }), F("value", "Value (% or ₹)", { type: "number" }), F("min_order", "Minimum order ₹", { type: "money" }), F("max_discount", "Maximum discount ₹", { type: "money", optional: true }), F("expires_on", "Expires", { type: "date", optional: true }), F("usage_limit", "Usage limit", { type: "number", optional: true }), F("active", "Active", { type: "bool" })] },
  faqs: { title: "FAQs", table: "faqs", section: "content", order: "service_id nulls first, sort", canDelete: true, fields: [F("question", "Question"), F("answer", "Answer", { type: "textarea" }), F("service_id", "Service (blank = general)", { type: "select", optional: true, from: "select id, name as label from services order by name" }), F("sort", "Order", { type: "number" })] },
  testimonials: { title: "Testimonials (genuine only)", table: "testimonials", section: "content", order: "id desc", canDelete: true, fields: [F("name", "Customer"), F("quote", "Quote", { type: "textarea" }), F("published", "Published (with consent)", { type: "bool" })] },
  pages: { title: "Policies", table: "pages", section: "content", order: "id", fields: [F("title", "Title"), F("slug", "Slug"), F("body", "Text", { type: "textarea", hideInList: true })] },
  admins: { title: "Admin users", table: "admins", section: "settings", order: "id", fields: [F("email", "Email"), F("name", "Name"), F("role", "Role", { type: "select", options: ["owner", "operations", "finance"] }), F("password_hash", "New password (10+ characters)", { type: "password", optional: true, hideInList: true }), F("active", "Active", { type: "bool" })] },
};

// Which statuses the team may move to from each status.
export const NEXT: Record<string, string[]> = {
  payment_pending: ["confirmed"], confirmed: ["assignment_pending"], assignment_pending: ["on_the_way"], assigned: ["on_the_way"], on_the_way: ["arrived"],
  arrived: ["inspection_done", "in_progress"], inspection_done: ["in_progress", "completed"], quote_sent: ["inspection_done"], approval_pending: ["inspection_done"],
  in_progress: ["completed"], completed: ["payment_completed", "closed"], payment_completed: ["closed"],
};

