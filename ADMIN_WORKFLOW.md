# Admin Workflow

Assessment date: 2026-12-31

This document records the local order workflow reviewed against the Aura Shades
SRS. Steps 1–4 use JSON repositories and mock providers; PostgreSQL and real
payment/shipping providers remain Step 5 work. The admin is desktop-oriented,
while customer-facing tracking must remain mobile-friendly.

## Order journey

| Stage | Expected order/payment state | Stock and coupon | Admin queue and next action |
|---|---|---|---|
| Checkout created | `pending_payment` / `pending` | Stock is reserved; applied promo and automatic prepaid coupons are claimed | COD: **To confirm** / **Verify COD**. Unpaid online: **Needs action** / **Review payment** |
| COD OTP verified | `confirmed` / `pending` | Still reserved; coupon remains reserved | **To pack** / **Pack** |
| Online payment captured | `confirmed` / `paid` | Still reserved; coupon remains reserved | **To pack** / **Pack** |
| Packed | `packed`; payment unchanged | Still reserved | **Ready to ship** / **Book shipment** |
| AWB booked | Still `packed`; payment unchanged | Still reserved | **Ready to ship**. The order-row action currently still says **Book shipment**, although the details drawer offers pickup |
| Mock courier pickup | `shipped`, shipment `picked_up` | Reservation is committed: on-hand stock decreases once; coupon is consumed | **In transit** / **Update delivery** |
| In transit / out for delivery | `shipped` with matching shipment status | No further stock change | **In transit** / **Update delivery** |
| Delivered | `delivered`, shipment `delivered`; COD payment becomes `paid` | Stock remains committed | **Delivered** / **View** |
| RTO delivered | `returned`, shipment `rto_delivered` | Stock remains committed until inspection; eligible items restock at inspection | **RTO / Returns** / **Inspect return** |

The order queue also has **Cancelled** and **All** tabs. The **Needs action**
queue includes payment/confirmation, packing, shipment exceptions, outstanding
refund reviews, and incomplete return inspection/restock work.

## Customer tracking and reviews

Customers can view orders under their account. The reviewed UI displays the
order-level status timeline (`confirmed`, `packed`, `shipped`, `delivered`).
Shipment sub-statuses such as `picked_up`, `in_transit`, and
`out_for_delivery` are not shown in that customer timeline yet.

Product reviews can be submitted from the product review form. The server marks
a review as a verified purchase when the customer has a delivered order
containing a matching product variant. The review endpoint does not require
delivery to submit a review; delivery controls the verified-purchase badge.

## Edge scenarios

### Cancellation before pickup

Customer and admin cancellation release a reserved stock quantity and release
reserved coupons. Paid prepaid cancellations open a refund-review flag. When an
AWB was already booked, the reviewed handlers cancel the order but leave the
shipment status at `packed`; the local shipment should also be marked
`cancelled`.

### Payment failure and expiry

The mock payment UI exposes a success simulation, but no explicit
`payment.failed` path was found. An invalid callback signature is rejected and
does not mark payment failed. Expiry cancels unpaid orders, releases reserved
stock and coupons, and marks unpaid prepaid payment as `failed`. An unverified
COD order remains unpaid.

### Failed delivery, RTO, and inspection

An NDR can be recorded from `in_transit` or `out_for_delivery`, followed by
reattempt or RTO. RTO receipt changes the order to `returned`; the admin can
inspect and either restock or reject the items for restock. Restock is idempotent
and occurs only after an eligible inspection. The current RTO handler does not
mark a COD payment as `failed`. The order-row action continues to say
**Inspect return** after inspection is complete, though the details drawer shows
the recorded result.

### Refunds

Paid prepaid cancellation and late payment capture can create a pending refund
review flag. Admins can initiate full or partial refunds, approve or reject
pending requests, reconcile live gateway outcomes, retry eligible failed
refunds, and record manual COD payouts. Refund rows and audit events are stored
locally. A pending review flag still does not mean money was refunded; payment
status changes only after the refund flow records its outcome.

## Store settings workspace

`/admin/settings` is a five-tab admin workspace: **General & Support**,
**GST & Invoices**, **Shipping & COD**, **Orders & Refunds**, and
**System / Integrations**. Settings remain in `data/settings.json`; missing
fields in older files are filled from schema defaults. Authenticated
`GET`/`PUT` (and backward-compatible `PATCH`) reads and updates set server-side
`updatedAt` and `updatedBy` audit values. The UI displays the timestamp in IST.

The settings-backed behavior currently includes COD availability and limits,
checkout shipping fees/free-shipping threshold, delivery text, dispatch state,
order expiry and order-number prefix, auto-prepaid coupon use, inventory
low-stock alerts, product HSN/GST defaults, public contact/social links, the
storefront maintenance page, packing-slip business identity/address, and the
default partial-refund shipping amount policy.

The public settings projection excludes GSTIN, business address, audit metadata,
integration configuration, and secrets. Payment and shipping mode badges are
derived server-side and are read-only; no integration keys are stored in the
settings file. Azure translation remains best-effort on admin writes and needs
`AZURE_TRANSLATOR_KEY` and `AZURE_TRANSLATOR_REGION`; the endpoint is optional.

Settings that are saved but still need an implementing workflow/provider:

- GST-compliant invoice generation, immutable invoice numbering, and credit
  notes. The existing printable invoice remains a basic local order print view.
- Live Shiprocket booking. Pickup pincode, courier, and parcel dimensions are
  stored for that integration; current booking is still mocked.
- Automatic refund approval after 24 hours, which needs a background scheduler.
- Customer return-window enforcement and backorder reservations. Enabling the
  backorder flag does not permit overselling; stock reservation remains strict.

## SRS gaps (not implemented here)

- Explicit provider payment-failure event handling and reconciliation.
- SRS-compliant immutable GST invoice numbering/PDF, seller GSTIN and tax
  details, and refund credit notes. The existing printable invoice is a basic
  local print view, not the complete SRS invoice feature.
- Real Razorpay and Shiprocket integrations, notifications, and scheduled
  production workers (Step 5).
- Customer-visible shipment sub-status timeline.

## Verification notes

The latest local verification ran the complete Vitest suite (29 files, 80
tests), TypeScript typecheck, and production build successfully. The suite
covers focused order, refund, inventory, translation, and settings behaviors;
it is not a single integrated COD/prepaid order-journey test.

## References

- [Project guidance](./AGENTS.md)
- [Software Requirements Specification](./Requirements/Aura%20Shades%20Software%20Requirements%20Specification.docx)
- [Development plan](./Requirements/DEVELOPMENT_PLAN.md)
- [Schema v3](./Requirements/aura_shades_postgresql_consolidated_v3.sql)
- [Migration 005](./Requirements/005_aura_shades_srs_patches.sql)
- [Migration 006](./Requirements/006_variant_size_and_blob_path.sql)
