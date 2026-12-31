# Aura Shades Shared Contract

This contract covers Step 4 local behavior. JSON files and mock providers remain
authoritative until Step 5. Changes to shared files must preserve the customer
storefront's mobile behavior.

## Ownership

- Customer storefront routes/pages, cart/checkout/account UI, and customer-facing API routes are owned by the storefront collaborator.
- `src/lib/repos/**`, `src/lib/admin-auth.ts`, `src/middleware.ts`, shared types/schemas, `data/**`, and `public/uploads/**` are shared. Propose changes first and ask before editing unless the change is already agreed here.
- `src/app/admin/**`, `src/components/admin/**`, and `src/app/api/v1/admin/**` are owned by the Admin-panel collaborator. Do not edit these paths from the storefront workstream.

## Cross-boundary changes

Before changing catalog visibility, pricing or stock, checkout/payment states, order creation, review submission, or settings:

1. Read this file and `HANDOFF.md`.
2. Use only fields, statuses, and behaviors documented in this contract. If a needed agreement is missing, add a `[PROPOSED]` note to `HANDOFF.md` and wait for agreement rather than inventing a shape.
3. Implement the customer side against the agreed contract, using fixtures or mocks if the corresponding Admin endpoint is not merged.
4. Append a handoff entry under `## Customer -> Admin` describing files touched, assumptions, and edge cases the Admin side must guard.

## Categories

```ts
interface Category {
  categoryId: string;
  slug: string;
  nameEn: string;
  nameHi: string | null;
  sortOrder: number;
  isActive: boolean;
}
```

- `slug` is lowercase kebab-case and immutable after creation because products
  currently reference categories by slug in JSON.
- Deactivation is an archive operation; do not hard-delete referenced categories.
- Customer catalog responses include active categories ordered by `sortOrder`.

## Banners

```ts
interface Banner {
  bannerId: string;
  titleEn: string;
  titleHi: string | null;
  subtitleEn: string;
  subtitleHi: string | null;
  ctaLabelEn: string;
  ctaLabelHi: string | null;
  linkUrl: string;
  imageUrl?: string | null;
  imageUrlHi?: string | null;
  accentHex: string;
  frameHex: string;
  lensHex: string;
  sortOrder: number;
  isActive: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
}
```

- Dates are ISO-8601 timestamps. A banner is visible only when active and
  `startsAt` is null or not later than now, and `endsAt` is null or later than
  now. `startsAt` must precede `endsAt` when both are set.
- Customer banner reads are sorted by `sortOrder`; Hindi fields fall back to
  English in the existing locale presentation.
- Banner images remain local paths (`/images/...` or `/uploads/...`) in Step 4.
  Admin writes require `imageUrl`; `imageUrlHi` is optional, and legacy banner
  records without an image resolve to `/images/hero-banner.jpg`.

## Coupons and redemptions

```ts
type CouponDiscountType = "percentage" | "flat";
type CouponRedemptionStatus = "reserved" | "consumed" | "released";
type CouponApplicationKind = "promo" | "auto_prepaid";

interface Coupon {
  couponId: string;
  code: string;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  minOrderValue: number;
  isAutoPrepaid: boolean;
  isActive: boolean;
  descriptionEn: string;
  descriptionHi: string;
  startsAt: string | null;
  expiresAt: string | null;
  usageLimitTotal: number | null;
  usageLimitPerCustomer: number | null;
  updatedAt: string;
}

interface CouponRedemption {
  redemptionId: string;
  couponId: string;
  orderId: string;
  customerId: string;
  status: CouponRedemptionStatus;
  claimedAt: string;
  releasedAt: string | null;
}

interface CouponApplicationSnapshot {
  couponId: string;
  code: string;
  kind: CouponApplicationKind;
  discountAmount: string;
}
```

- Codes are normalized to uppercase and match `^[A-Z0-9_-]+$`. Exactly one
  active automatic prepaid coupon is allowed. Its code is not accepted as a
  manually entered promo.
- Manual promo and automatic prepaid coupons are independently validated;
  minimum order uses GST-inclusive item total, percentage caps use
  `maxDiscountAmount`, and each discount is capped by the remaining item total.
- Usage limits count reserved and consumed redemptions. A serialized JSON
  repository operation claims all coupon applications for an order atomically.
- Applications are released when the pending order expires or when an order is
  cancelled before pickup. A failed payment alone does not release a claim.
  Pickup consumes claims. Repeating a transition is idempotent.
- Guest per-customer limits use the normalized checkout mobile number as a
  local guest identity; authenticated orders use the customer ID.
- Orders store a snapshot for each applied coupon, while retaining the existing
  `couponCodeSnapshot` field for legacy/manual promo compatibility.

## Endpoints

All `/api/v1/admin/*` routes require `requireAdmin()`.

| Method and route | Contract |
| --- | --- |
| `GET /api/v1/admin/categories` | `{ categories: Category[] }` |
| `POST /api/v1/admin/categories` | `{ category: Omit<Category, "categoryId"> }` -> `201 { category }` |
| `PATCH /api/v1/admin/categories/:id` | `{ nameEn?, nameHi?, sortOrder?, isActive? }` -> `{ category }`; slug cannot change |
| `GET /api/v1/admin/banners` | `{ banners: Banner[] }`, including inactive/scheduled entries for admin |
| `POST /api/v1/admin/banners` | `{ banner: Omit<Banner, "bannerId"> }` -> `201 { banner }` |
| `PATCH /api/v1/admin/banners/:id` | `{ banner: Partial<Banner> }` -> `{ banner }` |
| `GET /api/v1/admin/coupons` | `{ coupons: Coupon[] }` |
| `POST /api/v1/admin/coupons` | `{ coupon: Omit<Coupon, "couponId" | "updatedAt"> }` -> `201 { coupon }` |
| `PATCH /api/v1/admin/coupons/:id` | `{ coupon: Partial<Coupon> }` -> `{ coupon }` |
| `POST /api/v1/checkout/quote` | Existing request shape; validates JSON-backed coupon definitions and returns the existing quote plus promo/prepaid coupon details |
| `POST /api/v1/checkout/orders` | Existing request shape; claims validated coupon applications before stock reservation and writes order snapshots |

Expected errors:

| Status | Code | Meaning |
| --- | --- | --- |
| `400` | `VALIDATION_FAILED` | Invalid field, date range, code, or request body |
| `401` | `UNAUTHENTICATED` | Admin/customer authentication required |
| `404` | `NOT_FOUND` | Requested record does not exist |
| `409` | `DUPLICATE_SLUG` / `DUPLICATE_CODE` | Unique category slug or coupon code conflict |
| `409` | `COUPON_LIMIT_REACHED` | Total or per-customer claim limit reached during checkout |
| `409` | `AUTO_PREPAID_EXISTS` | Another active automatic prepaid coupon already exists |
| `409` | `COUPON_INACTIVE` | Coupon is not active in its validity window at claim time |
| `503` | `COUPON_RELEASE_PENDING` | Order transition was saved but local redemption release needs retry |
| `503` | `COUPON_CONSUME_PENDING` | Pickup was saved but local redemption consumption needs retry |

## PostgreSQL v3 compatibility note

The SRS allows one manual promo plus an automatic prepaid discount. The local
JSON contract therefore supports multiple coupon applications per order.
PostgreSQL v3 currently makes `coupon_redemptions.order_id` unique and the
orders row has a single coupon reference. This conflicts with simultaneous
manual and automatic coupon tracking. Do not edit SQL in this task; record a
Step 5 schema decision before swapping the JSON repository.
