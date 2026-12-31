# Collaboration Contract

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

## Agreed data and API contracts

No cross-boundary data fields, status values, or endpoint behaviors have been agreed in this document yet. Existing implementation details are not automatically a shared contract.
