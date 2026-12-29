# Known limitations and next steps

## Before launch
- Real Razorpay, MSG91, email, WhatsApp and S3 have not been exercised.
- Prices, PIN codes, FAQs and policy text are drafts to confirm.
- No service photographs: cards show an icon matched to the service name (`components/art.tsx`) until you upload one. The home image is cropped from your poster.
- Invoices are not GST tax invoices.
- The Telugu line (home page and footer) needs a check by a native speaker.
- "What needs fixing?" shortcuts and home-type text are in `app/page.tsx`. A shortcut hides itself if its service is not bookable.

## Not built yet
- One image per service, not a gallery.
- No bundled package pricing.
- Home page: heading, intro, banner, image and SEO title are editable. Other section text is in the code.
- Per-service SEO text comes from the service name and short description.
- Technician page is a private link, not a login, and cannot change job status.
- No admin two-factor sign-in or password reset email. Another owner can set a new password.

## Behaviour to know
- Capacity counts jobs per slot and trade. Job duration and technician areas are not used for scheduling.
- An unpaid online booking stops holding its slot after the hold time but stays listed. A very late payment can overfill a slot.
- Refunds are requested automatically and need an owner to press Process.
- Rate limits are per server instance.

## Suggested next
1. Real photography. 2. Live provider tests on a staging site. 3. Technician login with status updates.
4. Automatic expiry of unpaid bookings. 5. Accessibility and page speed audit. 6. Second city support in the area picker and copy.
