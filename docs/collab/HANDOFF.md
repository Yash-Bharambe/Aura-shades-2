# Aura Shades Collaboration Handoff

## Admin -> Customer

- **Files touched:** `src/app/admin/merchandising/page.tsx`,
  `src/components/admin/MerchandisingManager.tsx`, `src/app/admin/layout.tsx`,
  the category/banner/coupon admin routes under
  `src/app/api/v1/admin/{categories,banners,coupons}/`, `src/lib/admin/merchandising-validation.ts`,
  `src/lib/types.ts`, `src/lib/repos/catalog.ts`,
  `src/lib/repos/coupons.ts`, `src/lib/repos/order-coupon-lifecycle.ts`,
  `src/lib/checkout/coupons.ts`, `src/lib/checkout/quote-service.ts`,
  `src/lib/repos/orders.ts`, checkout/order cancellation and payment routes,
  admin order status/bulk/pickup routes, the locale home page, and
  `data/coupons.json`.
- **Contract deltas:** Added scheduled Banner fields and local image path rules;
  JSON coupon definitions/redemptions and `reserved`/`consumed`/`released`
  states; dual manual-plus-auto-prepaid coupon applications per order;
  category/banner/coupon admin endpoints; validation/conflict codes; and the
  PostgreSQL v3 unique-order-redemption conflict note. See
  `docs/collab/CONTRACT.md`.
- **Mock/local-JSON caveats:** `data/catalog.json` is authoritative for
  categories/banners, `data/coupons.json` for coupons/redemptions, and the
  single-process serialized JSON claim queue is the local concurrency boundary.
  Pickup is still the mock Shiprocket control. No PostgreSQL or real provider
  work was added. Existing orders without `couponApplications` remain valid.

### Customer IDE verification questions

1. On `/en` and `/hi`, do active categories render in the home-page category
   links and route to the expected catalog filters at 360px width?
2. Do category edits, category archival, and sort order changes immediately
   affect the storefront without invalidating existing product category slugs?
3. Do active banners respect `startsAt`/`endsAt` boundaries, use local image
   paths safely, and resolve title/subtitle/CTA/image/link for both locales?
4. Does the quote/cart UI still display the manual promo and automatic prepaid
   discounts correctly when both apply, including the Hindi descriptions?
5. Does order creation fail cleanly with `COUPON_LIMIT_REACHED` if another
   checkout claims the last use after the quote preview?
6. Are coupon applications released on checkout expiry, customer/admin
   cancellation before pickup, stock-reservation failure, and late payment
   capture, while payment failure alone keeps the reservation?
7. Does mock pickup consume each applied coupon exactly once, including a
   repeated pickup request?
8. Before Step 5, how should PostgreSQL v3 represent both coupon applications
   when its `coupon_redemptions.order_id` is unique?

## Customer -> Admin

No customer-side changes have been handed off for this integration.

## Proposals

### [PROPOSED] Dynamic COD maximum for checkout

- The existing Admin setting is `codMaxOrderValue` in `AppSettings`, managed by the admin-only `/api/v1/admin/settings` endpoint. Checkout must not call that admin-only endpoint.
- Add a customer-safe `GET /api/v1/checkout/settings` response containing only `{ "codMaxOrderValue": number }`, with `Cache-Control: no-store`. Use the existing `AppSettings.codMaxOrderValue` value; retain the current configured default only while the value is unavailable.
- Checkout Step 2 uses this value for the COD helper/warning copy, disabled state, selection clearing when the payable amount exceeds the limit, and Review Order blocking. Equality with the limit remains eligible.
- Server quote/order validation reads the current setting for each request and returns the existing `COD_LIMIT_EXCEEDED` response when COD payable amount exceeds it. Admin saves therefore affect subsequent quote and order requests without process-level cached values.
- Edge cases for Admin: validate the saved value as a finite, non-negative amount; clients may be stale, so server validation remains authoritative.
