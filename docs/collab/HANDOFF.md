# Collaboration Handoff

Use this document to propose missing cross-boundary agreements and record customer-side changes that Admin must account for.

## Customer -> Admin

No cross-boundary customer changes have been handed off yet.

## Proposals

Add missing fields, statuses, or behaviors as `[PROPOSED]` entries here. Do not implement a proposed contract until it is agreed and added to `CONTRACT.md`.

### [PROPOSED] Dynamic COD maximum for checkout

- The existing Admin setting is `codMaxOrderValue` in `AppSettings`, managed by the admin-only `/api/v1/admin/settings` endpoint. Checkout must not call that admin-only endpoint.
- Add a customer-safe `GET /api/v1/checkout/settings` response containing only `{ "codMaxOrderValue": number }`, with `Cache-Control: no-store`. Use the existing `AppSettings.codMaxOrderValue` value; retain the current configured default only while the value is unavailable.
- Checkout Step 2 uses this value for the COD helper/warning copy, disabled state, selection clearing when the payable amount exceeds the limit, and Review Order blocking. Equality with the limit remains eligible.
- Server quote/order validation reads the current setting for each request and returns the existing `COD_LIMIT_EXCEEDED` response when COD payable amount exceeds it. Admin saves therefore affect subsequent quote and order requests without process-level cached values.
- Edge cases for Admin: validate the saved value as a finite, non-negative amount; clients may be stale, so server validation remains authoritative.
