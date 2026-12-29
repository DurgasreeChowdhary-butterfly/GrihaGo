# Test report (27 December 2026)

Run with `tests/run.sh` against a production build, PostgreSQL 16 and Chromium.
**Result: 35 checks, 35 passed** on the final run.

Payments used a local stand-in for Razorpay's order and refund API and a stubbed checkout window; signatures and
webhooks were computed and verified for real. OTP codes were read from the server log. **No real payment, SMS,
email or WhatsApp message was sent.**

| Required scenario | Result |
|---|---|
| 1 Browse services | Pass |
| 2–4 Electrical, AC and plumbing in one cart | Pass |
| 5 Edit and remove cart items (including changing options) | Pass |
| 6 Valid and invalid coupon | Pass |
| 7 Serviceable address; wrong PIN refused | Pass |
| 8 Slot for each visit | Pass |
| 9 Complete checkout | Pass |
| 10 Payment success | Pass (stand-in) |
| 11 Payment failure | Pass (stand-in) |
| 12 Duplicate booking, payment and webhook prevention | Pass |
| 13 Confirmation | Pass |
| 14 Admin sees booking | Pass |
| 15 Assign technician | Pass |
| 16 Technician quotation, hidden from customer until office sends | Pass |
| 17 Customer approves and rejects | Pass |
| 18 Final amount and balance payment | Pass |
| 19 Customer status through completion, feedback | Pass |
| 20 CSV reports | Pass |

Also passed: admin sign-in and roles, service add/edit/disable, cancellation and refund, access control between
customers, foreign-origin requests, photo upload and privacy, settings and image upload, empty states, 404s, and no
horizontal overflow at 390, 820 and 1440 px.

Fixed during testing: missing pages returned status 200; paise showed one decimal; "Change options" removed the cart
line before the new choice was saved.

One earlier run logged a React hydration warning (error 418) on two service pages. It did not recur in later full
runs or in 240 repeated page loads; watch for it on staging.

Not tested: real providers, S3, a hosted deployment, Safari and Firefox, real phones, load, and a formal security or
accessibility audit.
