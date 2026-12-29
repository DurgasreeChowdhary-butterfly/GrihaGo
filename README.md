# GrihaGo

Home services booking for Tirupati: catalogue, multi-service cart, booking, Razorpay checkout,
customer accounts, quotation approval, admin dashboard and a basic technician page.

Stack: Next.js 15 (App Router), React 19, TypeScript, Tailwind 4, PostgreSQL (plain SQL, `pg`).

## Run it locally

Needs Node 22.9+ and PostgreSQL 14+ (tested on Node 22 and PostgreSQL 16).

```bash
npm install
cp .env.example .env        # set DATABASE_URL, SESSION_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm run db:migrate
npm run db:seed
npm run dev                 # http://localhost:3000, admin at /admin
```

With `OTP_PROVIDER=console` the sign-in code appears in the terminal.

## First things to change in /admin

1. **Settings:** phone, WhatsApp number (with 91) and email. The call and WhatsApp buttons stay hidden until set.
2. **Areas:** check every PIN code. The seeded ones are assumptions.
3. **Services:** confirm prices and availability. Seeded prices are proposals.
4. **Policies:** all are drafts. Have them reviewed.
5. **Technicians:** add them. Each gets a private job link to share with that person only.
6. **Settings:** slots, capacity, minimum visit, GST (0 until you are registered and have advice).

Launch state from the seed: Electrical, AC and Plumbing bookable; appliance, pest, carpentry and painting
enquiry only; cleaning and tank coming soon; car cleaning unavailable.

## Razorpay (test mode)

1. Create a Razorpay account and switch the dashboard to **Test Mode**.
2. Account and Settings, API Keys: generate a key. Put it in `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
3. Turn on automatic payment capture.
4. Add a webhook: `https://YOUR-DOMAIN/api/payments/webhook`, with a secret of your choice (put the same value in
   `RAZORPAY_WEBHOOK_SECRET`). Events: `payment.authorized`, `payment.captured`, `payment.failed`, `refund.processed`.
5. Restart, book a service, and pay with Razorpay's published test cards or UPI IDs. Test a failure and a refund too.
6. Going live: finish Razorpay KYC, then replace the keys and webhook secret with live ones.

Until keys are set, online payment is hidden and customers can choose pay after service.

## Integrations that still need your credentials

| Integration | Needed for | Variables | Notes |
|---|---|---|---|
| MSG91 (SMS OTP) | Customers booking online | `OTP_PROVIDER=msg91`, `MSG91_AUTH_KEY`, `MSG91_OTP_TEMPLATE_ID` | Needs DLT-approved template. Without it, checkout becomes an enquiry form |
| Razorpay | Online payment | `RAZORPAY_*` | See above |
| Resend | Email updates | `RESEND_API_KEY`, `EMAIL_FROM` | Verify your domain |
| MSG91 flow | SMS updates | `MSG91_UPDATE_TEMPLATE_ID` | Template variable `message` |
| WhatsApp Cloud API | WhatsApp updates | `WHATSAPP_*` | Approved template with one body variable |
| S3-compatible storage | Photos on hosts without a disk | `S3_*`, `AWS_*` | Private bucket |
| Google Analytics | Analytics | `NEXT_PUBLIC_GA_ID` | Set before build. Update the privacy policy |

None of these has been run against the real provider. Check each in test mode before relying on it.

## Deployment

A single always-on Node server with managed PostgreSQL is the simplest fit (for example Railway, Render or a VPS).

1. Create the database. Set all variables from `.env.example` (`APP_URL` = your https domain, `OTP_PROVIDER=msg91`).
2. Build: `npm ci && npm run build`
3. Before each release: `npm run db:migrate` (first time also `npm run db:seed`, then remove `ADMIN_PASSWORD`).
4. Start: `npm start` behind HTTPS.
5. Mount a persistent disk at `UPLOAD_DIR`, or configure S3.
6. The proxy must preserve the `Host` header and **overwrite** `X-Forwarded-For` (rate limits rely on it).
7. Turn on daily database backups and test a restore.
8. Submit `/sitemap.xml` in Google Search Console.

Serverless hosts (such as Vercel) need S3 and a pooled database connection, limit upload size below the
app's 5 MB, and do not share the in-memory rate limiter between instances.

## Tests

`tests/run.sh` drops and rebuilds the database you give it, so use a throwaway one.
The default run is the full suite at desktop width. `SUITE=mobile` books a visit on a phone-sized touch screen;
`SUITE=layout` checks page widths from 320 to 1440 px and button sizes.
It needs `psql`, Python 3 and Playwright (`pip install playwright && playwright install chromium`).

```bash
npm run build
TEST_DATABASE_URL=postgres://user:pass@localhost:5432/grihago_test tests/run.sh
```

See `docs/TEST_REPORT.md`, `docs/ARCHITECTURE.md` and `docs/LIMITATIONS.md`.

## Research and pricing

- Competitor research and product plan: https://claude.ai/artifact/JauHfoJjXXR3FdsCqd2J5R
- Pricing comparison sheet: delivered separately in the same chat. The catalogue as seeded is in `scripts/seed.mjs`.
