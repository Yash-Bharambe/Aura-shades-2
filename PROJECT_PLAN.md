# Aura Shades — Architecture & Implementation Plan (`Astro + Node API`)

## 1. Selected Stack & Why It Is Best Overall
- **Frontend (`apps/web`) — Astro 5 (static output + small client islands):**
  - Ships minimal HTML/CSS and tiny TypeScript modules — ideal for fast loading on 3G/4G mobile networks across Uttar Pradesh, Bihar, and semi-urban India.
  - Deployable on Vercel, Netlify, Cloudflare Pages, or Azure Static Web Apps at near-zero cost.
  - Uses the exact warm-minimalism design tokens from `aura_shades_design_system.md` and reference HTML prototypes (`#FFF8F5` canvas, `#1E1B19` primary CTA, `#9B4500` UPI accent, `#A53C19` COD accent, `#006D30` WhatsApp).
- **Backend (`apps/api`) — Node.js 20+ + Express REST API:**
  - Keeps **all secrets, DB writes, OTP generation, Razorpay signature verification, and webhooks** safely server-side (never exposed in browser JS).
  - Uses a PostgreSQL repository layer for durable catalogue, customer, order, payment, and OTP state.
  - Deployable on Azure App Service alongside Azure Database for PostgreSQL Flexible Server.

## 2. System Architecture

```text
Customer / Staff Browser
   │
   ├──► Astro Static Storefront & Portals (apps/web)
   │      ├── /             Hero (photo + Shop Now only) + Complete Catalogue
   │      ├── /product      PDP (gallery, variants, pincode check, Buy Now, COD)
   │      ├── /checkout     Quick COD & UPI Checkout + OTP verify
   │      ├── /account      Mobile OTP Login, Orders, Wishlist
   │      └── /admin        Owner Admin Portal
   │
   └──► Node.js REST API (apps/api)
          ├── /v1/products   Public read; Admin create/update/stock/delete
          ├── /v1/orders     Server-priced order creation; Admin dispatch/KPIs
          ├── /v1/payments   Razorpay order create, verify, raw-body webhook
          ├── /v1/shipping   Shiprocket pincode check & shipment creation
          └── /v1/auth       Customer OTP login & Admin login
                │
                ├── Repository Layer (PostgreSQL via Prisma; JSON store removed after migration)
                └── External Adapters: Razorpay, Shiprocket, SMS, WhatsApp, Azure Blob
```

## 3. Database Roadmap — PostgreSQL on Azure

### Current State and Migration Constraint
- `apps/api/src/data/db.js` is a synchronous JSON-file repository backed by `store.json`. It currently stores products, orders, and OTPs; it is not safe for concurrent production writes or multiple API instances.
- Routes call this repository synchronously. PostgreSQL access is asynchronous, so the repository methods and their route call sites must become async. Keep the route response shapes stable where practical, but do not attempt a synchronous drop-in replacement.
- Product variants, images, customer details, addresses, payment data, and shipments are currently embedded in JSON objects. The API's current orders do not reliably persist a customer account relationship or a structured payment/shipment history.
- Do not use the JSON file as a production database. Preserve it as a migration input until reconciliation and cutover are complete.

### Target Architecture and Tooling
- **Managed database:** Azure Database for PostgreSQL Flexible Server. Use separate development, staging, and production instances (or isolated databases for non-production where appropriate).
- **Application data access:** Prisma ORM and checked-in Prisma migrations, behind `apps/api/src/data/db.js` or a small repository module. Keep SQL-specific details out of route handlers.
- **Local development:** Run the same supported PostgreSQL major version as Azure, using a local PostgreSQL installation or a developer-managed container. Use a separate local database and never point local development at production.
- **Connection configuration:** Read `DATABASE_URL` from environment configuration. Use TLS for remote connections; keep credentials out of source control and logs. Review Prisma connection-pool limits against the API instance count and Azure server connection limit before production.
- Keep core business data relational. Use `JSONB` only for optional provider payloads or genuinely variable metadata, not as a substitute for product, order, payment, or shipment tables.

### Initial Logical Schema (MVP)
Create the schema through versioned migrations. Use UUID primary keys for internal entities, unique constraints for public identifiers, UTC timestamps, and explicit foreign-key delete behavior.

| Table | Initial purpose and key data |
| :--- | :--- |
| `products` | Stable product ID and unique slug; English/Hindi names and descriptions; category/shape, frame/lens/fit details, UV rating; current price and MRP; active/featured/new flags; COD/UPI offer flags; product-level stock quantity; created/updated timestamps. Soft-disable products rather than deleting records referenced by orders. |
| `product_images` | Product FK, image URL/blob path, sort position, primary-image flag. Store Azure Blob references, not image binaries. |
| `product_variants` | Product FK, stable variant ID, bilingual label, color hex, optional image reference, active flag. Track stock per product initially; confirm whether each variant needs separate SKU/stock before modeling variant inventory. |
| `customers` | UUID, normalized unique mobile number, optional display name, timestamps. Guest orders remain supported; a customer link on an order can be nullable until account/OTP flows are finalized. |
| `customer_addresses` | Customer FK, recipient and address fields, pincode, city/state, optional label, timestamps. Do not rely on a mutable address row for historical orders. |
| `orders` | UUID plus unique human-facing order number; nullable customer FK; order/customer and delivery-address snapshots; payment method and order/payment statuses; subtotal, delivery, discount and total; currency; provider references as applicable; created/updated timestamps. |
| `order_items` | Order FK; nullable product FK; product name, variant, image, unit price, quantity, and line-total snapshots. Snapshots preserve what was purchased if catalogue data changes later. |
| `payments` | Order FK, provider, provider order/payment IDs, amount, status, timestamps, and minimal provider metadata. Add unique constraints for provider IDs where present; do not store card or UPI credentials. |
| `shipments` | Order FK, carrier/provider, AWB/tracking reference, status, timestamps, and minimal provider metadata. Allow a shipment history rather than overwriting all previous shipment attempts. |
| `otp_challenges` | Normalized mobile, OTP hash, expiry, attempt count, consumed timestamp, creation time. Never store plaintext OTPs; expire and delete old challenges according to the retention policy. |
| `inventory_movements` | Product FK, quantity delta, reason, optional order reference, timestamp. Pair stock changes with order operations in a transaction for auditability. |
| `webhook_events` (before enabling live webhooks) | Provider + unique provider event ID, received/processed timestamps and processing result. Enforce idempotent webhook handling so retries cannot apply payment changes twice. |

Use integer **paise** for all INR amounts (including price snapshots and totals), not floating-point values. Add database constraints for nonnegative prices/quantities, positive order-item quantity, valid totals/status values, unique product slugs, and unique order numbers. Add indexes for catalogue slug/category/active filters, order creation time/status, customer mobile, order-item foreign keys, provider IDs, and shipment AWB. Confirm status lifecycle and retention requirements with the business before locking constraints.

### Implementation and Cutover Phases
1. **Confirm data decisions:** confirm whether variants have independent SKUs/stock, whether checkout remains guest-first, the final order/payment/shipping status lifecycle, product deletion policy, and customer/OTP/order retention. Confirm authoritative catalogue and pricing before importing demo data.
2. **Add local database foundation:** pin the Prisma version; add Prisma schema and migration scripts; configure local `DATABASE_URL`; add a readiness check that verifies a database connection without leaking credentials. Keep existing API health behavior but distinguish liveness from database readiness.
3. **Create and review initial migrations:** create the tables, relations, indexes, constraints, and seed process above. Make catalogue seeding repeatable and non-destructive (upsert by stable product ID); do not reseed or reset a production database at application startup.
4. **Build the PostgreSQL repository:** implement the existing product/order/OTP operations against PostgreSQL, including stable API serialization for nested variants, galleries, order items, addresses, and payment/shipment data. Convert routes to `async` and handle database errors explicitly.
5. **Add transactional business operations:** create an order and its items together; recalculate prices from database catalogue rows; update stock with a conditional atomic decrement to prevent overselling; write inventory movement in the same transaction. Verify payment updates and webhook event recording are idempotent. Ensure failed transactions leave no partial order/stock/payment state.
6. **Test against PostgreSQL:** test migrations from an empty database, repository CRUD, uniqueness/FK/constraint failures, OTP expiry and one-time use, concurrent stock/order attempts, payment webhook retries, and order snapshots after product edits. Run API route tests against a disposable non-production database.
7. **Migrate existing JSON data once:** take a read-only copy of `store.json`; validate and report malformed/duplicate rows before importing; map products and nested data to normalized tables; map orders with snapshots; do not import OTP challenges. Run a dry run first, then import in a transaction/batches, and reconcile row counts, product stock, order totals, and IDs. Keep the JSON source untouched until signed-off reconciliation.
8. **Cut over with rollback:** deploy a staging build and rehearse import, smoke tests, restore, and rollback. For production, schedule a short write freeze, take a final source backup, import and reconcile, deploy the PostgreSQL-backed API, and monitor errors. Retain the original JSON backup for the agreed rollback window; do not dual-write indefinitely.

### Azure Provisioning and Operations
- Provision Azure Database for PostgreSQL Flexible Server in an approved India region close to the API workload, after checking service/zone availability, compliance, and expected latency. Choose compute/storage based on measured pilot usage, with capacity to scale; do not guess a production tier from the current demo catalogue.
- Prefer private networking: put the API and database on a private network path (for example, App Service VNet integration with PostgreSQL private networking and private DNS). If a temporary public endpoint is unavoidable, restrict firewall access to known source addresses and remove it when private connectivity is ready; never allow unrestricted public access.
- Require encrypted connections, verify certificates using the selected driver/ORM configuration, keep firewall/network rules minimal, and use distinct database credentials for migration and runtime access. The runtime role should have only required DML privileges; migration credentials should be used only by the controlled release migration step.
- Store database credentials in Azure Key Vault and grant the API's managed identity access. Do not put secrets in repo files, frontend `PUBLIC_*` variables, deployment logs, or build artifacts. Review whether Microsoft Entra authentication is supported end-to-end by the chosen Node/Prisma connection setup before adopting it instead of a managed secret.
- Configure automated backups and point-in-time recovery to meet the agreed recovery-point/recovery-time objectives; decide whether geo-redundant backup and high availability are justified for launch. Document restore steps and periodically test a restore to a non-production server.
- Separate schema migration from app startup: run reviewed, backward-compatible migrations as a release/deployment step; deploy app changes in an expand/contract sequence when a schema change spans releases. Have a tested backup/restore and rollback plan before production cutover.
- Monitor database availability, active connections, CPU, memory, storage, I/O, slow queries, failed connections, and backup status through Azure Monitor/alerts. Add application-level structured logs with request/order correlation IDs, but never log connection strings, OTPs, full payment payloads, or unnecessary customer PII.

### Database Completion Gate
Do not call the database production-ready until staging has passed migration-from-empty, import-and-reconciliation, concurrent inventory/order, idempotent webhook, backup-restore, TLS/network-isolation, and application smoke tests. Record the chosen region/tier, networking model, retention, recovery targets, and operational owner before production provisioning.

## 4. How We Proceed (Phased Rollout Plan)

### Phase 1 — Foundation & UI (Completed in this repo)
- Monorepo scaffolded (`apps/web` + `apps/api`).
- Design tokens & responsive mobile-first CSS system matching reference HTML files.
- Complete bilingual (`EN | हिं`) customer storefront, PDP, quick COD/UPI checkout, account/wishlist, and Admin portal.
- Hero strictly follows SRS FR-CAT-002 (product photography + `Shop Now` button only).
- No fabricated reviews displayed (SRS BR-008 / FR-REV-002).
- Clean Node API with server-side price recalculation, raw-body Razorpay webhook verification, role guards, and mock-safe integration adapters.

### Phase 2 — Database Foundation
- Complete the database roadmap above: local PostgreSQL, Prisma migrations, normalized MVP schema, async repository conversion, transactional order/stock operations, PostgreSQL-focused tests, and a rehearsed JSON import.
- Separately address admin credential hashing and OTP endpoint rate limiting before production; these are application security tasks, not database migration substitutes.

### Phase 3 — Live Third-Party Integrations
| Service | Where to Wire | Required Env Vars |
| :--- | :--- | :--- |
| **Razorpay** | `apps/api/src/services/razorpay.js` + `apps/api/src/routes/payments.js` | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| **Shiprocket** | `apps/api/src/services/shiprocket.js` | `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` |
| **SMS Gateway (DLT)** | `apps/api/src/services/messaging.js` (`sendSmsOtp`) | `SMS_PROVIDER_KEY` |
| **WhatsApp Business API** | `apps/api/src/services/messaging.js` (`sendWhatsAppOrderUpdate`) | `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` |
| **Microsoft Azure Blob** | `apps/api/src/services/azure-storage.js` | `AZURE_STORAGE_CONNECTION_STRING`, `AZURE_STORAGE_CONTAINER`, `AZURE_CDN_BASE_URL` |

### Phase 4 — Business Confirmation & QA (SRS §9 Open Items)
Before production launch, confirm with the business owner:
- **OI-001:** Final logo & brand identity assets.
- **OI-002 / OI-003:** Real product catalogue, Hindi/English names, final prices & photography.
- **OI-004 / OI-005 / OI-006:** Final UPI discount amount, delivery fee/threshold, and replacement policy wording.
- **OI-007 / OI-008:** COD eligibility & OTP enforcement rules; guest checkout account-linking rules.
- **OI-009:** Live customer support phone number, email, and WhatsApp Business number.
- **OI-010:** Customer review submission & moderation rules.
- **OI-011:** Final Admin account security & access policies.
- **OI-013 / OI-014:** Uptime/performance targets and privacy/retention policy.

### Phase 5 — Azure Deployment
- **Database:** Provision Azure Database for PostgreSQL Flexible Server using the approved region, private networking, TLS, Key Vault-backed secrets, backup/PITR, monitoring, and access roles described above.
- **Backend (`apps/api`):** Deploy to Azure App Service; configure runtime settings and Key Vault access; run database migrations as a controlled release step; configure health/readiness probes and alerts.
- **Frontend (`apps/web`):** Deploy the static Astro output to Azure Static Web Apps or another approved static host (build output: `apps/web/dist`, API base URL: `PUBLIC_API_URL=https://api.yourdomain.com/v1`).
- Register `https://api.yourdomain.com/v1/payments/razorpay/webhook` in the Razorpay Dashboard. Complete the database production-readiness gate before enabling live checkout.
