# Architecture

```
Browser ─ pages (server rendered) ─┐
        ─ /api/* (JSON) ───────────┤  Next.js server ── lib/ (pricing, booking, payments) ── PostgreSQL
Admin   ─ server actions ──────────┘        │
Razorpay ─ webhook ─────────────────────────┘── Razorpay, MSG91, Resend, WhatsApp, S3 (when configured)
```

| Path | Contents |
|---|---|
| `app/` | Pages. `app/api/[...path]` is the public API, `app/admin` the dashboard, `app/tech/[token]` the technician page |
| `components/` | Cart, checkout, account and service UI |
| `lib/pricing.ts` | The only place prices are calculated. The browser sends ids and quantities, never amounts |
| `lib/booking.ts` | Slots, booking creation, status history, cancellation, quotations |
| `lib/payments.ts` | Orders, signature checks, idempotent "paid" handling, refunds |
| `lib/admin.ts` | Roles, admin form definitions, allowed status changes |
| `db/migrations/` | Schema |

## Key rules

- Money is stored as integer paise.
- A booking keeps a snapshot of its prices, so later price edits do not change it.
- Booking creation takes a database lock and an idempotency key: no duplicate orders or overbooked slots.
- Payments are confirmed only by a verified signature (checkout or webhook). Repeats change nothing.
- One visit per trade. A visit fee is waived when other work in that trade is booked.
- Extra work raises the amount only through a quotation the customer approves. Technicians can only draft.
- Customer sign-in is phone OTP (no separate sign-up). Sessions are signed, HTTP-only cookies.
- Roles: **owner** (everything), **operations** (bookings, catalogue, technicians, customers), **finance** (dashboard, finance).

## Sitemap

- `/` home
- `/services`, `/services/[category]`, `/services/[category]/[service]`
- `/cart`, `/checkout`, `/booking/[code]`, `/booking/[code]/invoice`, `/account`
- `/how-it-works`, `/faq`, `/contact`, `/partner`, `/policies/[page]`
- `/admin`: bookings, enquiries, customers, finance, settings, audit, and `/admin/m/[resource]` for services,
  categories, options, add-ons, area prices, areas, technicians, payouts, expenses, coupons, FAQs, testimonials, policies, users
- `/tech/[private-link]`

## User flow

Browse → add to cart → checkout (verify phone, address, slot per visit) → pay now or after service
→ operations assigns technician → visit → technician drafts quotation → office sends it → customer approves or rejects
→ work completed → balance paid → feedback → payout and reconciliation.

## Database

- **Catalogue:** `categories`, `services`, `service_options`, `addons`, `area_prices`, `faqs`, `areas`
- **Customers:** `customers`, `addresses`, `carts`, `otps`
- **Bookings:** `bookings` 1—n `booking_items`, `appointments` (→ `technicians`), `booking_events`, `quotes`, `feedback`
- **Money:** `payments`, `refunds`, `webhook_events`, `payouts`, `expenses`, `coupons`
- **Site and admin:** `settings`, `pages`, `testimonials`, `enquiries`, `admins`, `audit_logs`

Full column definitions are in `db/migrations/001_init.sql`.
