# Aura Shades Admin Panel — Functional Specification

**Verification basis:** current source under `src/app/admin/**`, its admin API
routes, shared admin components/helpers, and repository adapters. This
describes the implementation in the repository, not a proposed target design.

## Table of Contents

- [Global quick-reference matrix](#global-quick-reference-matrix)
- [Shared shell, authentication, and data boundaries](#shared-shell-authentication-and-data-boundaries)
- [Login — `/admin/login`](#login-adminlogin)
- [Dashboard — `/admin`](#dashboard-admin)
- [Products — `/admin/products`](#products-adminproducts)
- [Merchandising — `/admin/merchandising`](#merchandising-adminmerchandising)
- [Create product — `/admin/products/new`](#create-product-adminproductsnew)
- [Edit product — `/admin/products/[id]/edit`](#edit-product-adminproductsidedit)
- [Bulk import — `/admin/import`](#bulk-import-adminimport)
- [Inventory — `/admin/inventory`](#inventory-admininventory)
- [Orders — `/admin/orders`](#orders-adminorders)
- [Reviews — `/admin/reviews`](#reviews-adminreviews)
- [Settings — `/admin/settings`](#settings-adminsettings)
- [Shared cross-page rules and implementation gaps](#shared-cross-page-rules-and-implementation-gaps)

## Global Quick-Reference Matrix

| Page | Route | Data source | Auth guard | Key exports/actions |
|---|---|---|---|---|
| Login | `/admin/login` | Admin credentials from environment or development defaults; signed cookie | Login API verifies credentials | Sign in |
| Dashboard | `/admin` | `ordersRepo` + `catalogRepo`; currently local JSON | Client redirects on API 401; dashboard API calls `requireAdmin()` | Date-range KPIs, queues, top SKUs, recent-order links |
| Products | `/admin/products` | `catalogRepo` (`data/catalog.json`) | Client redirects on API 401; product APIs call `requireAdmin()` | Search/filter/sort, edit, duplicate, archive/restore, inline variant edits |
| Merchandising | `/admin/merchandising` | `catalogRepo` (`data/catalog.json`) and `couponRepo` (`data/coupons.json`) | Admin APIs call `requireAdmin()`; client redirects on API 401 | Manage categories, scheduled banners, bilingual promo coupons and automatic prepaid coupon |
| Create product | `/admin/products/new` | `catalogRepo`; images under `public/uploads/products` | Client checks `/api/v1/admin/auth/me`; save/upload APIs call `requireAdmin()` | Save draft, publish, variant/photo editing |
| Edit product | `/admin/products/[id]/edit` | `catalogRepo`; images under `public/uploads/products` | Protected product GET and mutations; page redirects on 401 | Edit, save/publish, archive/restore, variant/photo editing |
| Bulk import | `/admin/import` | Uploaded spreadsheet in request memory; products/images written to local files | Import APIs call `requireAdmin()`; page itself is not server-guarded | Parse, map, preview, upload/assign photos, import by SKU |
| Inventory | `/admin/inventory` | Inventory and movement arrays in `data/catalog.json` | Client redirects on API 401; inventory API calls `requireAdmin()` | Receive/adjust stock, view latest 100 movements |
| Orders | `/admin/orders` | `ordersRepo` (`data/orders.json`) + catalog thumbnails/stock | Client redirects on API 401; all operational APIs call `requireAdmin()` | Queue actions, COD check, shipment state, return inspection, notes, print, CSV |
| Reviews | `/admin/reviews` | Review records in `data/users.json`; product names/photos from catalog | Client redirects on API 401; moderation/list APIs call `requireAdmin()` | Filter, view, reject, restore, soft-delete |
| Settings | `/admin/settings` | `settingsRepo` (`data/settings.json`; defaults if absent) | Client redirects on API 401; settings API calls `requireAdmin()` | Edit and save six settings |

There are no `/admin/bulk-import` route, product variant sub-route pages, or
other admin page routes in `src/app/admin`; product variants are edited inline
or within the product editor.

## Shared shell, authentication, and data boundaries

### 1. Overview & Route

- **Route:** Shared by `/admin/*`; `/admin/login` intentionally omits the admin
  shell.
- **Purpose:** Common navigation, storefront shortcut, and logout control.
- **Auth & Access:** `src/middleware.ts` redirects only `/` to `/en`; it does
  not guard admin pages. The admin layout does not itself check a session.
  Protected API handlers call `requireAdmin()` and return JSON `401` when the
  signed session cookie is missing/invalid/expired. Most page clients redirect
  to `/admin/login` after a `401`.
- **Primary Files:** `src/app/admin/layout.tsx`,
  `src/middleware.ts`, `src/lib/admin-auth.ts`,
  `src/app/api/v1/admin/auth/{login,logout,me}/route.ts`.

### 2. Layout & Placement Map

- A sticky navy header contains the Aura Shades dark-background SVG logo and
  “Admin” at upper left.
- Upper right has **View Store →** and **Log Out**.
- A second navy row holds horizontally scrollable navigation: **Dashboard**,
  **Products**, **Bulk Import**, **Inventory**, **Orders**, **Reviews**, and
  **Settings**. The active item is amber.
- The page body uses a centered, responsive max-width content area. On narrow
  screens the navigation scrolls horizontally; individual pages provide their
  own mobile layouts.
- The login route instead renders a white login card on a light-slate page.

### 3. Exhaustive Functional Breakdown

| Element | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| Aura Shades Admin logo | Header left | Links to `/admin`; logo is `public/logo/aurashades-logo-dark-bg.svg` | Client navigation only |
| Dashboard / Products / Bulk Import / Inventory / Orders / Reviews / Settings | Header navigation | Routes to each page; active state uses pathname matching | Client navigation only |
| View Store → | Header top right | Opens `/en` in a new tab | Client navigation only |
| Log Out | Header top right | Sends logout request, then routes to login regardless of response outcome | `POST /api/v1/admin/auth/logout`; clears `aura_admin_session` |

**Authentication implementation:** The login handler compares email/password
against `ADMIN_EMAIL` and `ADMIN_PASSWORD` environment variables, with
development defaults in `src/lib/admin-auth.ts`. It issues an HMAC-SHA256
signed `admin.<expiry>` token valid for 12 hours. The cookie is HttpOnly,
SameSite=Lax, path `/`, and max-age 12 hours. No multi-role authorization or
per-staff identity exists; the configured admin email is also the review audit
actor. The cookie code does not explicitly set the `Secure` attribute.

The login page is not API-protected and currently displays a “Local Dev
Credentials” help panel. Replace development defaults and remove development
credential display before deployment.

### 4. States & Edge Cases

- Authentication failures are enforced at protected APIs; page rendering
  itself is not server-side access controlled.
- `/api/v1/admin/auth/me` returns `{ authenticated }` and is used by the
  create-product page. Login/logout/me are the expected unauthenticated auth
  endpoints; operational list/mutation routes enforce `requireAdmin()`.
- Logout does not surface request failure before navigating away.
- The application repositories currently use local JSON or local filesystem,
  not PostgreSQL or Azure. “Live” below means the UI is connected to the
  repository/API implementation, not a production database or external
  payment/shipping integration.

## Login — `/admin/login`

### 1. Overview & Route

- **Route:** `/admin/login`
- **Purpose:** Establish the single configured admin session.
- **Auth & Access:** Public login route. Credentials are checked server-side
  by the login API; successful login sets the signed HttpOnly cookie.
- **Primary Files:** `src/app/admin/login/page.tsx`,
  `src/app/admin/layout.tsx`,
  `src/app/api/v1/admin/auth/login/route.ts`,
  `src/lib/admin-auth.ts`.

### 2. Layout & Placement Map

- A centered white card contains the white-background Aura Shades SVG logo,
  **Admin Portal**, and **Single-admin portal**.
- A pale amber “Local Dev Credentials” help box appears below the branding.
- The form contains **Email**, **Password**, and a full-width **Sign In**
  button; a failed-login message appears above the form.
- No tabular or mobile-specific layout is present; the card is constrained to a
  narrow width and centered.

### 3. Exhaustive Functional Breakdown

| Element | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| Email | Login form | Email input; prefilled with configured-looking development email; browser `required` and email-format validation | Sent in JSON body to `POST /api/v1/admin/auth/login` |
| Password | Login form | Password input; required; placeholder indicates development usage | Sent in JSON body to login API |
| Sign In | Form bottom | Disabled and label changes to “Signing in…” while request is in progress | On success routes to `/admin`; on failure displays API message or “Invalid credentials.” |

The API responds `401 INVALID_CREDENTIALS` for a credential mismatch and `400
VALIDATION_FAILED` for an invalid JSON payload. It does not create staff users
or roles; comparison uses configured environment values/defaults.

### 4. States & Edge Cases

- In-progress state disables the submit button.
- Credential failure is shown inline; input values remain available to retry.
- The submit handler has `finally` for loading cleanup but no `catch` for
  network errors, so a network rejection is not converted into a friendly
  message.
- The page exposes development credential guidance in its UI; it is not a
  production-safe login experience without configuration changes.

## Dashboard — `/admin`

### 1. Overview & Route

- **Route:** `/admin`
- **Purpose:** Summarize order revenue/progression, operational queues, SKU
  sales, and recent orders.
- **Auth & Access:** Client fetch redirects on API `401`; API GET enforces
  `requireAdmin()`.
- **Primary Files:** `src/app/admin/page.tsx`,
  `src/app/api/v1/admin/dashboard/route.ts`,
  `src/lib/repos/orders.ts`, `src/lib/repos/catalog.ts`,
  `src/lib/admin/order-utils.ts`.

### 2. Layout & Placement Map

- Header: **Dashboard**, an updated-time label (IST), and the date selector at
  upper right.
- Four KPI cards: **GMV**, **Net revenue**, **Confirmed orders**, **RTO rate**.
- **Needs attention** links appear below, only for nonzero counts.
- Lower row: **Daily GMV** line chart on the left and **Top 5 SKUs** on the
  right.
- Bottom section: **Recent orders**, up to five, with order number, placed
  time, customer, payment method, status, total, and **View all**.
- Cards stack responsively; the chart may scroll horizontally on narrow
  screens; recent order rows become compact two-column/mobile rows.

### 3. Exhaustive Functional Breakdown

| Element | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| Today / 7 days / 30 days / Custom | Header date selector | Changes selected range and reloads the dashboard | `GET /api/v1/admin/dashboard?range=...` |
| FROM (IST) / TO (IST) | Visible for Custom | Date inputs; custom range must be valid, ordered, and at most 366 days; invalid ranges receive API error | Adds `from` and `to` query values |
| Retry | Error banner | Repeats the current query when dashboard request fails | Same dashboard GET |
| Needs attention links | Queue card | Orders to confirm, pack, refund, returns, low/out inventory, failed payments link into order/inventory queues | Client navigation with query filters |
| Daily GMV chart points | Chart | Each point tooltip exposes day and INR value; empty/zero series displays “No confirmed GMV in this period.” | Derived from API response |
| Top 5 SKUs | Right-side card | Ranks units sold in selected range; empty series has explanatory text | Derived from API response |
| Recent order / View all | Bottom section | Opens order drawer using `order` query parameter or navigates to all orders | Client navigation to `/admin/orders` |

**Range and metric definitions:** “Today” starts at midnight IST and ends at
request time. Seven- and 30-day ranges include today and the preceding 6/29
calendar days. Custom `from` is inclusive at IST midnight and `to` is exclusive
at midnight after the selected date. Comparison percentages use the immediately
preceding interval of the same length; a zero prior value yields no percentage.
Only `standard` orders are considered. GMV and daily GMV sum total amounts for
non-cancelled orders that have reached confirmed, packed, shipped, delivered,
or returned status. “Confirmed orders” counts the same progressed statuses and
splits the count into prepaid/COD. Top SKUs use those same qualifying orders.

### 4. States & Edge Cases

- Initial load uses skeleton cards; errors show a message and **Retry**.
- Zero-valued GMV and no SKU/order data have explicit empty messages.
- `netRevenue` and `rtoRate` are returned as `null`; UI says **Not tracked yet**.
- Attention counts are unbounded by selected date range and use all stored
  orders/inventory. The dashboard’s `returns` count includes returned orders
  awaiting inspection or pending restock; refund counts indicate pending
  review states, not an executed refund.
- `catalogRepo.listInventory()` initializes missing per-variant inventory
  records and writes catalog JSON when called; dashboard loading can therefore
  cause local-store initialization writes.
- Local JSON records, not a live database/analytics service, back every
  displayed metric.

## Products — `/admin/products`

### 1. Overview & Route

- **Route:** `/admin/products`
- **Purpose:** Find and maintain the product catalogue, inspect variants, and
  make fast variant price/stock changes.
- **Auth & Access:** Product GET and mutations enforce `requireAdmin()`; page
  redirects on GET `401`.
- **Primary Files:** `src/app/admin/products/page.tsx`,
  `src/components/admin/ProductEditor.tsx`,
  `src/lib/admin/product-validation.ts`,
  `src/lib/repos/catalog.ts`,
  `src/app/api/v1/admin/products/**/route.ts`.

### 2. Layout & Placement Map

- Header shows **Products**, filtered/total count, and top-right **Add
  product**.
- Success notice and error banner appear below the header.
- Search and filters sit above the table: search, brand, shape, status, stock;
  sort and **Clear filters** are in a second toolbar row.
- Desktop table columns: expand control, **Product**, **Brand**, **Variants**,
  **Price range**, **Stock**, **Status**, **Actions**.
- Expanding a product adds a nested variant table with SKU, colours/size,
  selling price, MRP, stock, and inline save.
- Row actions include **Edit** and a more-actions menu. Archive confirmation
  is a modal.
- Pagination is 25 products/page. The table uses horizontal scrolling rather
  than a distinct mobile-card layout.

### 3. Exhaustive Functional Breakdown

| Element | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| Add product | Header and empty state | Opens `/admin/products/new` | Client navigation |
| Search products | First filter row | Matches English/Hindi names, brand, and variant SKU; debounced 220 ms | URL `q` |
| Filter by brand | Filter row | Options are distinct brands from loaded products | URL `brand` |
| Filter by shape | Filter row | Uses frame-shape options (Aviator, Wayfarer, Round, Cat Eye, Square, Sport) | URL `shape` |
| Filter by status | Filter row | All, Active, Draft, Archived | URL `status` |
| Filter by stock | Filter row | All, In stock, Low stock (1–10), Out of stock; sums variant `availableStock` | URL `stock` |
| Sort products | Second toolbar row | Newest (default), Name A–Z, Price low/high, Stock low/high | URL `sort` |
| Clear filters / Clear all filters | Toolbar or no-results panel | Clears search and all query parameters; resets page | Replaces URL with pathname |
| Expand variants | Product row | Toggles nested table and seeds inline price/MRP/stock drafts | Client state |
| Price / MRP / Stock inputs | Expanded nested row | Price > 0; MRP >= price; stock is nonnegative integer | Client validation then `PATCH /api/v1/admin/products/{id}/variants/{variantId}` |
| Save | Expanded nested row | Disables while saving; displays inline error or transient **Saved** | Writes variant price/MRP/stock through `catalogRepo.updateVariantInline` |
| Edit | Row actions | Opens `/admin/products/{id}/edit` | Client navigation |
| More actions | Row actions | Opens menu containing **View in store**, **Duplicate**, and **Archive** or **Restore** | Client state |
| View in store | Row menu | Opens English storefront product in a new tab | Client navigation |
| Duplicate | Row menu | Creates a draft copy and opens its editor | `POST /api/v1/admin/products/{id}/duplicate` |
| Archive | Row menu + confirmation modal | Confirmation warns it hides the product while preserving order history | `POST /api/v1/admin/products/{id}/archive` |
| Restore | Row menu for archived item | Restores product as Draft, not Active | `POST /api/v1/admin/products/{id}/restore` |
| Previous / Next | Pagination | Disabled at first/last page; 25 items per page | URL `page` |
| Dismiss | Success notice | Hides notice locally | Client state |

Search/filter/sort/page are query-synced. Changing a filter clears `page`.
Product list GET is `GET /api/v1/admin/products`.

### 4. States & Edge Cases

- Loading, no-products, and no-filter-match states have separate messages;
  empty states offer **Add product** or clear filters.
- Load errors appear in a banner; there is no dedicated retry button in the
  shown page.
- Variant rows use local inline validation and surface API/network errors
  beside the row.
- Product stock shown in this table is the product variant’s `availableStock`,
  whereas Inventory uses `quantityOnHand - quantityReserved`. Inline saves
  update variant stock directly and do not create stock movement ledger rows or
  synchronize `inventory.quantityOnHand`. Thus cross-page stock values/history
  can diverge.
- `catalogRepo.listInventory()` lazily creates missing inventory records;
  variants added/edited through product workflows are not guaranteed to have
  matching ledger history until another inventory operation initializes them.

## Create product — `/admin/products/new`

### 1. Overview & Route

- **Route:** `/admin/products/new`
- **Purpose:** Create a product draft or publish a product and its variants.
- **Auth & Access:** Page calls `/api/v1/admin/auth/me` and redirects if it is
  unauthenticated; create, save, and upload APIs separately enforce admin
  authentication.
- **Primary Files:** `src/app/admin/products/new/page.tsx`,
  `src/components/admin/ProductEditor.tsx`,
  `src/lib/admin/product-validation.ts`,
  `src/app/api/v1/admin/products/route.ts`,
  `src/app/api/v1/admin/uploads/route.ts`,
  `src/lib/repos/catalog.ts`.

### 2. Layout & Placement Map

- A **Back to products** link and **Add product** title/status badge sit at the
  top.
- A feedback banner appears below the header; successful saves add **View in
  store** (when active), **Add another**, and **Back to products** shortcuts.
- **Basic details** has EN/HI tabs. English and Hindi name/description fields
  appear according to selected language; shared catalog attributes and two
  toggles follow.
- **Variants** is a repeatable sequence of cards; each has identity/actions,
  fields, and an image gallery.
- A fixed bottom save bar presents dirty state and **Discard**, **Save draft**,
  and **Publish**.
- Archive confirmation only appears after a product exists. Fields/cards
  stack responsively; gallery uses one to three columns.

### 3. Exhaustive Functional Breakdown

| Element / fields | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| Back to products | Header | If dirty, asks whether to leave without saving | Client navigation |
| English (EN) / हिन्दी (HI) tabs | Basic details | Switches visible name/description language fields without discarding either value | Client state |
| Product name (English) | Basic details, EN tab | Required for drafts and publish | Included in product JSON |
| Description (English) | EN tab | Optional | Included in product JSON |
| Product name (Hindi) / Description (Hindi) | HI tab | Optional; blank Hindi falls back to English in storefront display logic | Included in product JSON |
| Brand, Frame shape, Gender, Material, Lens style, Rim type | Shared basic details | Optional text/select fields; frame shape and gender use fixed option lists | Included in product JSON |
| Polarized lenses | Basic details | Boolean checkbox | Included in product JSON and category derivation |
| Featured on homepage | Basic details | Boolean checkbox | Included in product JSON |
| Add variant | Variants heading | Appends a new empty variant | Client state until save |
| Active / Inactive | Variant heading | Controls variant availability | Included in product JSON |
| Duplicate | Variant heading | Copies variant details but clears SKU, stock, and images | Client state |
| Remove | Variant heading | Removes variant; disabled if it is the only remaining variant | Client state |
| SKU (unique) | Variant fields | Uppercased; unique within current form and across other products; required on publish | Product validation |
| Frame colour, Lens colour, Size, Model number | Variant fields | Colour fields currently provide English values; size is selected from Small/Medium/Large/Free Size | Included in product variant |
| Selling price (₹), MRP (₹), Stock quantity | Variant fields | On publish require valid positive price/MRP and integer stock >=0; MRP must be >= selling price. Draft allows blanks but validates supplied values | Included in product variant; not inventory movement ledger |
| Upload photos | Variant gallery | Accepts multiple JPEG/PNG/WebP files; each upload is sent separately; first photo is cover | `POST /api/v1/admin/uploads` writes under `public/uploads/products` |
| Drag gallery photo / Move earlier / Move later / Set as cover | Gallery cards | Reorders within one variant; first photo becomes primary and cover | Client state saved with product |
| Alt text | Gallery card | Optional text field | Saved with image metadata |
| Remove photo | Gallery card | Removes image reference from the form; does not delete the already-uploaded local file | Client state |
| Discard | Fixed bottom bar | Appears when dirty; restores last saved snapshot | Client state |
| Save draft / Save changes | Fixed bottom bar | Disabled while saving; draft save uses form validation | `POST /api/v1/admin/products` for first save; `PATCH /api/v1/admin/products/{id}` for existing |
| Publish | Fixed bottom bar | Requires at least one active variant with unique SKU, price, stock and at least one photo | Same create/update APIs with active status |
| View in store | Existing active product header/feedback | Opens storefront product in a new tab | Client navigation |
| Archive / Restore | Existing product header | Archive asks confirmation; restore immediately sets archived product to Draft | `POST /api/v1/admin/products/{id}/archive` or `/restore` |
| Cancel / Archive product | Archive dialog | Cancel closes dialog; Archive hides the product while preserving order history | Archive API |

Product mutations use server-side `validateProductInput`. Product IDs/slugs
are generated on create; variant images are normalized with sequential
`sortOrder` and first-image `isPrimary`.

### 4. States & Edge Cases

- New-product page waits for auth check and displays **Loading editor...**.
- Editor displays field-specific errors, top-level error/success feedback, and
  preserves values after failed save.
- `beforeunload` warns on unsaved changes. In-app Back to products also asks
  for confirmation.
- Photo uploads are local disk writes. Removing an image from the editor
  removes only its product reference, not the stored file; interrupted or
  partially failed multi-file uploads can leave files not attached to a
  product.
- Product schema contains Hindi variant color fields, but editor inputs
  currently expose only English frame/lens colour.
- Storage is `data/catalog.json` plus local `public/uploads/products`, not
  Azure Blob Storage/PostgreSQL.

## Edit product — `/admin/products/[id]/edit`

### 1. Overview & Route

- **Route:** `/admin/products/[id]/edit`
- **Purpose:** Update an existing product using the same editor and validation
  rules as product creation.
- **Auth & Access:** `GET /api/v1/admin/products/{id}` and all mutations call
  `requireAdmin()`; the page redirects on `401`.
- **Primary Files:** `src/app/admin/products/[id]/edit/page.tsx`,
  `src/components/admin/ProductEditor.tsx`,
  `src/app/api/v1/admin/products/[id]/route.ts`,
  `src/lib/repos/catalog.ts`.

### 2. Layout & Placement Map

- Shows **Loading product...** while fetching. Missing records show
  **Product not found.** and **Back to products**.
- A loaded product uses the same editor sections and fixed bottom save bar as
  `/admin/products/new`.
- Existing active products also show **View in store**; existing products show
  **Archive** or **Restore** in the header.

### 3. Exhaustive Functional Breakdown

All editor controls are described in [Create product](#create-product-adminproductsnew).
Edit-mode differences:

| Element | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| Product load | Page initialization | `404` shows not-found state; `401` redirects; loading ends after request | `GET /api/v1/admin/products/{id}` |
| Save changes | Fixed bottom bar | Disabled unless dirty or while saving; preserves active status on active product | `PATCH /api/v1/admin/products/{id}` |
| Publish | Fixed bottom bar for non-active product | Validates full publish requirements; changes status to active | `PATCH /api/v1/admin/products/{id}` |
| Archive | Header and confirmation dialog | Hides product from store but retains record/history | `POST /api/v1/admin/products/{id}/archive` |
| Restore | Header for archived product | Restores as Draft | `POST /api/v1/admin/products/{id}/restore` |
| View in store | Header or success banner | Only shown for active product | New tab to `/en/products/{slug}` |

The detail API also implements `DELETE`, but archives rather than physically
deleting. List-page controls use the dedicated archive endpoint.

### 4. States & Edge Cases

- Loading and not-found states are explicit.
- The page’s fetch chain has no explicit network-error UI; a rejected request
  can end loading with no product, producing the not-found display.
- Save/archive failures appear in the editor feedback banner; unsaved values
  are kept after failed saves.
- Edit status and all product/variant values persist in the local catalog
  JSON repository.

## Bulk import — `/admin/import`

### 1. Overview & Route

- **Route:** `/admin/import`
- **Purpose:** Parse supplier spreadsheet rows, map source columns to product
  fields, preview validation, associate product images by SKU, and write
  accepted rows to the catalog.
- **Auth & Access:** APIs enforce `requireAdmin()`; page itself has no
  server-side auth guard.
- **Primary Files:** `src/app/admin/import/page.tsx`,
  `src/lib/admin/bulk-import.ts`,
  `src/app/api/v1/admin/import/parse/route.ts`,
  `src/app/api/v1/admin/import/images/route.ts`,
  `src/app/api/v1/admin/import/commit/route.ts`,
  `src/lib/repos/catalog.ts`.

### 2. Layout & Placement Map

- Header explains spreadsheet import and shows **Start over** after parsing.
- Three progress indicators: **Choose file**, **Match columns**, **Review &
  import**.
- Before parsing: a large file-picker surface and a “Before you upload” help
  panel.
- After parsing: file/sheet metadata, optional blank-leading-column warning,
  a field-mapping grid, then review counts/search and a horizontally scrollable
  row table.
- The table columns are **Row**, **Product**, **SKU**, **Shape / gender**,
  **MRP / price**, **Review**, and **Images**.
- Successful commit displays counts, optional row-error details, and links to
  products/storefront. Layout stacks on mobile; table scrolls horizontally.

### 3. Exhaustive Functional Breakdown

| Element | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| Choose a spreadsheet / Browse files | Initial upload surface | Accepts `.xlsx`, `.xls`, `.csv`; unsupported extension is rejected in UI | Multipart `POST /api/v1/admin/import/parse` |
| Start over | Header after parse | Clears parsed file, map, summary, search, errors and filter state | Client state only |
| Choose another file | Parsed-file banner | Replaces current preview with a newly parsed spreadsheet | Same parse API |
| Column mapping selects | Match spreadsheet columns | Maps each canonical field to a source column or Not mapped; required fields are Title, Code (SKU), and MRP | Client preview state; `mapping` passed at commit |
| Required fields matched | Mapping header | Status indicator; import disabled until required mapped and at least one row is ready | Client validation |
| Import summary tiles | Above row list | **Ready to import**, **Warnings / errors**, **Blank rows skipped**, **Total rows** each filter table to a class | Client state |
| Find title, SKU or issue | Row toolbar | Case-insensitive search over product name/SKU/errors/warnings | Client state |
| Upload images / ZIP | Images table heading | Accepts images or ZIP; multiple files | Multipart `POST /api/v1/admin/import/images` |
| Per-SKU image cell / drop | Image cell | Click to add or drop image(s) onto a SKU; images are assigned using filename-derived SKU or selected target SKU | Upload API; client association |
| Image thumbnails | Per-SKU cell | Clicking a thumbnail moves it to cover position | Client state |
| Remove image | Thumbnail | Removes image from import association, not from local upload folder | Client state |
| Import N ready products | Review header and footer | Disabled if required mapping missing, zero ready rows, or commit in progress; invalid/skipped rows are not committed | JSON `POST /api/v1/admin/import/commit` containing data rows, map, images by SKU |
| Import another file / View products / Preview storefront | Success panel | Resets flow or navigates | Client navigation/state |
| View row error(s) | Success panel details | Expands row numbers and validation messages | Response `details` |

Parse reads the first worksheet and scans up to the first six rows to detect
headers. Canonical fields include title, code, brand, model, frame/shape/size,
material, lens/rim, colors, gender, MRP, and discount price. Blank rows are
skipped; a blank/zero selling price defaults to MRP; over-MRP discounts are
capped. Missing title/code/MRP rows are rejected. Import commit creates
active products and matches existing products by SKU; SKU is uppercased. Image
association is capped at five images per SKU in the UI.

### 4. States & Edge Cases

- Parse, upload, and commit errors display in an alert; progress labels and
  disabled controls indicate work in progress.
- Preview distinguishes ready, warning, error, and blank/skipped rows.
- Success reports created, updated, skipped, error, and warning counts.
- The initial panel says “or drag it here,” but the spreadsheet picker
  container has no drop handler: spreadsheet drag-and-drop is not wired.
  Image drops onto SKU cells are wired.
- Image ZIP endpoint: ZIP max 25 MB, at most 100 entries, real JPEG/PNG/WebP
  signature required, each image max 5 MB; unsafe ZIP paths are rejected.
  Filenames are used to derive SKU, with optional `_1`–`_5` suffix removal.
- Imported products and uploaded images persist to local JSON/files. There is
  no database transaction or import rollback endpoint; errors are row-level.

## Inventory — `/admin/inventory`

### 1. Overview & Route

- **Route:** `/admin/inventory`
- **Purpose:** Inspect available/reserved stock, make stock adjustments, and
  review a movement ledger.
- **Auth & Access:** Client redirects on GET `401`; `GET` and `POST
  /api/v1/admin/inventory` call `requireAdmin()`.
- **Primary Files:** `src/app/admin/inventory/page.tsx`,
  `src/app/api/v1/admin/inventory/route.ts`,
  `src/lib/repos/catalog.ts`, `data/catalog.json`.

### 2. Layout & Placement Map

- Header: Operations label, **Inventory**, explanatory subtitle, and
  **Refresh** button.
- Four KPI cards: **Active SKUs**, **Units on hand**, **Reserved**, **Needs
  attention** with low/out breakdown.
- A two-tab panel: **Stock levels** and **Movement history**.
- Stock tab toolbar: search and **All**, **Low stock**, **Out of stock** chips.
- Stock table columns: **Product / SKU**, **On hand**, **Reserved**,
  **Available**, **Reorder at**, **Status**, **Stock actions**.
- Movement table columns: **When**, **Product / SKU**, **Movement**,
  **Change**, **Note**.
- **Receive** and **Adjust** open an overlay form. Tables scroll horizontally;
  KPI cards stack responsively.

### 3. Exhaustive Functional Breakdown

| Element | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| Refresh | Header | Reloads inventory; disabled while loading | `GET /api/v1/admin/inventory` |
| Stock levels / Movement history | Table tabs | Switches client-side visible table | Client state |
| Search product, variant or SKU | Stock toolbar | Case-insensitive substring match | Client state |
| All / Low stock / Out of stock | Stock toolbar | Filters rows; “low” is `isLowStock`; out means available quantity 0 | Client state |
| Receive | Stock row | Opens update form with +1 and purchase-receipt reason by default | No write until save |
| Adjust | Stock row | Opens update form with zero delta/manual adjustment | No write until save |
| Quantity change | Update form | Whole number; positive adds, negative removes; server blocks negative stock and reductions below reserved quantity | Sent as `deltaOnHand` |
| Reason | Update form | Purchase receipt, Opening stock, Manual adjustment, Damaged / written off | `movementType` in POST |
| Note | Update form | Optional, max 500 chars in UI/API | Persisted on stock movement when delta nonzero |
| Cancel | Update form | Closes without saving | Client state |
| Save stock change | Update form | Disabled during save; error remains in form; success notice then reload | `POST /api/v1/admin/inventory` |

Availability is `quantityOnHand - quantityReserved`. Low stock means positive
available quantity at or below per-variant reorder level; out means available
quantity <= 0. API requires a variant ID, whole-number delta, supported
movement type, and optional whole-number reorder level. `damage_writeoff`
cannot add stock; `purchase_receipt` cannot subtract it. The route supports
`reorderLevel`, but this page does not expose a reorder-level field.

### 4. States & Edge Cases

- Initial loading row, no matching filters, empty movement ledger, error alert,
  save-level error, and success notice are represented.
- Movement history is the latest 100 entries; no pagination is present.
- Dates use `Intl.DateTimeFormat("en-IN")` without an explicit
  `Asia/Kolkata` timezone, so displayed time follows runtime/browser locale
  timezone rather than a guaranteed IST value.
- Inventory and movement records are stored in `data/catalog.json`, not a
  separate database table. `GET` can initialize missing inventory rows and
  write the catalog file.
- **Active SKUs** is calculated from all inventory rows, including variants
  regardless of product/variant active status; the KPI label may overstate
  strictly active sellable SKUs.
- Product editor inline stock edits bypass this inventory movement route and
  ledger. The Inventory screen is the path that enforces reserved-stock
  guardrails and records movements.

## Orders — `/admin/orders`

### 1. Overview & Route

- **Route:** `/admin/orders`
- **Purpose:** Work operational order queues and inspect order/payment/shipment
  snapshots.
- **Auth & Access:** Client redirects on GET `401`; list, export, status,
  shipment, COD, return, notes, and bulk APIs enforce `requireAdmin()`.
- **Primary Files:** `src/app/admin/orders/page.tsx`,
  `src/components/admin/OrderDetailDrawer.tsx`,
  `src/lib/admin/order-utils.ts`,
  `src/lib/repos/orders.ts`, `src/lib/repos/order-stock.ts`,
  `src/lib/repos/catalog.ts`, and
  `src/app/api/v1/admin/orders/**/route.ts`.

### 2. Layout & Placement Map

- Header: **Orders Queue**, fulfillment guidance, explicit “Mock mode” warning,
  and export button.
- Optional bulk result panel shows per-order success/failure and reason.
- Nine horizontally scrolling tabs with counts: **Needs action**, **To
  confirm**, **To pack**, **Ready to ship**, **In transit**, **Delivered**,
  **RTO / Returns**, **Cancelled**, **All**.
- Queue summary shows visible order count and order value for non-cancelled
  orders, including every payment state.
- Single horizontal-scroll toolbar contains search, payment method/status,
  issue, From/To dates, and **Reset filters**.
- Desktop table columns: selection, **Order / age**, **Customer / city**,
  **Items**, **Payment**, **Total**, **Status**, **Issue**, **Next action**.
- Mobile uses cards and **Open order details**; the wide desktop table is
  hidden.
- Pagination is 25 orders/page. A fixed bottom selection bar offers bulk
  actions. Detail view is a right-side drawer; shipping, bulk shipping, and
  cancel are modal overlays.

### 3. Exhaustive Functional Breakdown

| Element | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| Export Filtered / Export Selected | Header | Exports current filtered queue or selected IDs | `GET /api/v1/admin/orders/export` |
| Queue tabs | Under header | Counts are calculated across all orders, independent of toolbar filters; Needs action sorts oldest first with order ID tie-break; other queues newest first | Client filter/helper `matchesOrderQueueTab` |
| Search orders | Filter toolbar | Matches order number, recipient, phone, city, state, pincode, or AWB | Client filter; `q` in URL |
| Filter by payment method | Toolbar | All, PREPAID, COD | URL `paymentMethod` |
| Filter by payment status | Toolbar | All, Paid, Pending, Failed | URL `paymentStatus` |
| Filter by issue | Toolbar | Any flag, refund review, COD failed, uncaptured prepaid, high value, address check, NDR, return/restock inspection | URL `issue`; helper derives flags |
| From / To | Toolbar | Inclusive IST calendar-day filtering on `placedAt`; no explicit invalid/reversed-date validation | URL `from`, `to` |
| Reset filters / Clear filters | Toolbar or empty state | Clears search, payment, issue, and date filters; resets page (keeps selected queue tab) | Replaces query state |
| Select row / Select all orders on this page | Table/cards | Toggles selected IDs; select-all affects current page only; filter changes clear selection | Client state |
| Order number / Open order details | Row/card | Opens drawer and adds `order` to URL; row order number can be copied | Client URL state |
| Copy order / phone | Order row or drawer | Copies value and displays success toast | Clipboard; no server write |
| View / Verify COD / Review payment / Update delivery / Review refund / Inspect return | Desktop Next action | Opens details for review-only actions; direct progression for eligible Confirm, Pack, or Ship states | Client then relevant API below |
| Previous / Next | Table footer | 25 per page; buttons disabled at boundaries | Client state and URL `page` |
| Batch Confirm / Batch Pack / Book shipments / Cancel | Fixed bulk bar | Selected order IDs sent with expected version snapshots; shipment requires AWB for packed orders, cancellation requires reason; per-order results returned | `POST /api/v1/admin/orders/bulk` |
| Print Slips / Print labels / Print invoices | Fixed bulk bar and detail drawer (packing slip) | Opens generated printable HTML in new window; popup-block failures toast; print values are HTML-escaped | Client-only; no provider-issued document |
| Export CSV | Fixed bulk bar | Downloads selected orders | Export GET with `ids` |
| Dismiss bulk results | Result panel | Hides results | Client state |
| Book shipment modal: Courier partner | Single shipment modal | Read-only **Shiprocket** | Included in status POST |
| AWB / Tracking number | Single shipment modal | Required; no tracking URL input is exposed in the form | `POST /api/v1/admin/orders/{id}/status` with AWB |
| Record notification requested (not sent in mock) | Single shipment modal | Boolean default checked; records preference only | `notifyCustomer` in local order record |
| Save booking details | Shipment modal | Saves shipment status as shipped/booked | Status POST; no Shiprocket request |
| Bulk AWB fields | Bulk shipment modal | Required only for selected packed orders; other selected orders are shown as ineligible | Bulk POST shipments map |
| Cancellation reason | Single/bulk cancel modal | Required selection: Customer request, Address issue / RTO risk, Out of stock, Abandoned / unverified payment | Status POST or bulk POST |
| Keep order / Confirm cancel | Cancel modal | Confirms or abandons cancellation; warns when paid prepaid orders will be flagged for refund review | Status/bulk POST |

**Detail drawer controls and fields:**

| Element | Drawer section | Behavior / validation | API or data effect |
|---|---|---|---|
| Close order details / Escape / backdrop | Drawer header/overlay | Closes drawer; `order` query is removed | Client URL state |
| Confirm order | Quick actions | Shown only for captured prepaid or COD verified; backend rechecks gate | `POST /api/v1/admin/orders/{id}/status` |
| Payment gate notice | Quick actions | Pending/failed/uncaptured prepaid cannot confirm | No write |
| Mark packed / Ship order | Quick actions | Progresses eligible statuses; ship opens shipment modal | Status POST |
| Shipment status buttons | Quick actions | Booked→in transit; in transit→out for delivery/NDR; out for delivery→delivered/NDR; NDR→re-attempt/RTO; RTO initiated→RTO received | `POST /api/v1/admin/orders/{id}/shipment-status` |
| NDR reason | Shown for in-transit/out-for-delivery shipments | Required before **Report NDR** can be used | Shipment-status POST with note |
| Packing slip | Quick actions | Prints selected order | Local browser print |
| Cancel / Resume pending restock | Quick actions | Cancellation opens required-reason modal; pending restock retries idempotently | Status POST |
| COD verification — Verified by | COD section | Phone call or Message | `POST /api/v1/admin/orders/{id}/cod-verification` |
| Internal verification note | COD section | Optional call/message outcome | Included in COD audit/history |
| Record verified / Record not verified | COD section | Saves result/channel/time; duplicate verification is allowed while pending | COD verification POST |
| Inspected — restock / Inspected — do not restock | Return section | Only for returned orders; confirms physical inspection; completed inspection cannot be repeated | `POST /api/v1/admin/orders/{id}/returns/inspection` |
| Customer/address, Copy, WhatsApp | Customer section | WhatsApp opens a `wa.me` link prefilled with a template; phone can be copied | External link or clipboard; no message API |
| Payment and fulfillment fields | Payment/shipping sections | Shows method/status, gateway reference, COD result, refund state, courier, AWB, tracking link, cancel reason, restock | Read from order snapshot/history |
| Line items | Line-item section | Photo from catalog variant thumbnail; name, SKU, quantity, unit price, line total | Read only |
| Price summary | Line-item footer | Subtotal ex-GST, discount, GST type/amount, shipping, total | Read only |
| Internal Staff Notes / Save note | Notes section | Textarea; save uses current expected version | `PATCH /api/v1/admin/orders/{id}/notes` |
| Status & Audit Timeline | Drawer bottom | Reverse chronological event history with action/status, note, timestamp and actor, plus order placement | Read only |

**Server guards/state transitions:** Prepaid confirmation requires
`paymentStatus === "paid"`; COD confirmation requires recorded verified
phone/message check. Allowed order transitions are pending_payment →
confirmed/cancelled, confirmed → packed/cancelled, packed → shipped/cancelled,
and delivered → returned. Shipment state has its own transition table and NDR
requires a non-empty note. Every order mutation includes `expectedUpdatedAt`;
stale data returns `409` and asks staff to refresh. Missing expected version
returns `428`.

Cancelling a captured prepaid order sets `refundReviewRequired` and
`refundStatus: pending`; pending prepaid cancellation marks payment failed.
Cancellation restock is queued and retried through idempotency keys per
order-item. Return stock is only restocked after the explicit inspection
decision. COD delivery marks payment paid.

### 4. States & Edge Cases

- Loading skeleton, sync error with **Retry sync**, empty queue, no-filter
  matches, success/error toast, and bulk per-order outcomes are implemented.
- **Needs action** includes operational progression states, outstanding
  refunds, pending restock, unresolved return inspection, shipment booking/NDR,
  and qualifying non-info anomalies. **To confirm** includes COD pending
  verification and only paid/captured prepaid.
- Only the first issue badge appears in desktop rows; `+N` indicates remaining
  issues and hover/focus title includes their full names. The mobile card
  layout does not show issue badges or the primary next-action button; opening
  the detail drawer is the available mobile action.
- The `order` URL parameter opens the drawer; filter state is synchronized to
  query params. Export's API accepts `risk`, while the page translates its
  `issue` query state to `risk` for export.
- **Refund processing is not implemented in admin.** The UI can flag and show
  refund task/status, but has no refund approve/process/complete action or
  refund endpoint. No actual payment gateway call is made.
- Single and bulk shipment workflows explicitly say local mock; no Shiprocket
  booking, tracking sync, label API, or customer notification occurs. The
  tracking URL may be stored by API callers but the single-booking form has no
  field to enter it.
- Printing is locally generated browser HTML; shipping label is not a
  Shiprocket-generated label and invoice output is not a tax-system export.
- The order repository and order history are local JSON; concurrency is
  guarded by `updatedAt` comparisons but there is no multi-user role/audit
  identity beyond the static actor `"admin"`.

## Reviews — `/admin/reviews`

### 1. Overview & Route

- **Route:** `/admin/reviews`
- **Purpose:** Review customer feedback, publish/reject it, and keep rejected
  or deleted content out of storefront review lists and rating aggregates.
- **Auth & Access:** Page redirects on list API `401`; list and moderation APIs
  call `requireAdmin()`. There is no admin endpoint to create or edit customer
  review text/title/rating.
- **Primary Files:** `src/app/admin/reviews/page.tsx`,
  `src/components/admin/ReviewDetailPanel.tsx`,
  `src/lib/admin/reviews.ts`, `src/lib/reviews.ts`,
  `src/lib/repos/users.ts`, `src/lib/repos/catalog.ts`,
  `src/app/api/v1/admin/reviews/**/route.ts`.

### 2. Layout & Placement Map

- Header: **Reviews**, helper note **Reviews publish immediately**, and
  transient success toast.
- Summary strip: **Published**, **Average rating · published only**, and
  **Rejected**.
- Tabs with counts: **All**, **Published**, **Rejected**.
- Responsive filter row: search, rating, language, verified purchase, photos,
  from/to date, sort, and conditional **Clear filters**.
- Review cards show stars, customer, verified badge if proven, product
  thumbnail/name, language, IST date, optional title/comment, photos, status,
  and actions.
- **View** opens a right-side detail panel; Reject and Delete use modal
  dialogs. Cards stack on mobile.

### 3. Exhaustive Functional Breakdown

| Element | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| All / Published / Rejected | Status tabs | Counts shown; arrow keys move focus and select adjacent tab | URL `tab`; list is filtered client-side |
| Search reviews | Filter toolbar | Searches customer, product name/slug, title, and comment | URL `q` |
| Filter by rating | Toolbar | Any rating or 1–5 stars | URL `rating` |
| Filter by language | Toolbar | Any, EN, HI | URL `language` |
| Filter by verified purchase | Toolbar | Any, verified, not verified; proof requires boolean plus non-empty order ID | URL `verified` |
| Filter by photos | Toolbar | Any, with photos, without photos | URL `photos` |
| From date / To date | Toolbar | Filters by IST calendar date | URL `from`, `to` |
| Sort reviews | Toolbar | Newest first (default) or Oldest first; review ID is deterministic tie-break | URL `sort` |
| Clear filters | Toolbar / no-results panel | Clears all filters, sort, and page; status tab remains | URL query replacement |
| View | Review card | Opens detail panel and persists selected review in URL | URL `review` |
| Reject | Published card | Opens reason dialog; reason required and trimmed; preserves typed value on API validation/network failure | `PATCH /api/v1/admin/reviews/{id}` with action/rejectionReason |
| Keep published / Reject review | Reject dialog | Cancel or submit; submit disabled while saving | PATCH API |
| Restore | Rejected card | Returns non-demo review to published; logs restore event | PATCH API with action `restore` |
| More actions / Delete review | Card overflow menu | Opens named confirmation; deleted status is soft-deleted, not hard-erased | `DELETE /api/v1/admin/reviews/{id}` |
| Keep review / Delete review | Delete confirmation | Confirms or cancels named customer/product deletion | DELETE API |
| Previous / Next | List footer | 20 reviews per page; buttons disabled at limits; out-of-range URL page corrected | URL `page` |
| Close review details / Escape / backdrop | Detail panel | Closes panel and removes `review` query; focus returns to trigger and panel traps focus | Client URL/accessibility behavior |
| View on store | Detail panel | Opens localized product page | New tab |
| View order {id} | Purchase-proof section | Shown only when verified boolean and order reference both exist | Opens `/admin/orders?tab=all&order=...` |
| Review photo link | Detail panel | Opens safe HTTP(S) or same-origin relative URL in new tab | Client navigation |

Cards show product thumbnail/name, stars, customer, title/comment, language,
date in IST, status, photos, and verification badge. Review text is rendered
as text, not raw HTML. The list API returns all local reviews and products;
product names are resolved to the human-readable localized name when possible.
The API summary averages only published rows.

### 4. States & Edge Cases

- Loading skeleton, retryable sync error, no reviews, no filter matches,
  field-level required reason, action errors, and success toast are implemented.
- `All` includes any stored status, including soft-deleted rows; there is no
  Deleted tab. The `all` count includes those records, while published and
  rejected counts are status-specific.
- Reject/restore/delete events store actor and timestamp in review history.
  The configured admin email is used as actor. Delete sets status `deleted`
  and retains review data/history. The two known demo seed IDs are normalized
  to rejected with a system reason and cannot be restored.
- Storefront review lists and product rating summaries exclude rejected and
  deleted records. Existing local review data is in `data/users.json`.
- Photo fields are optional URLs; no review-photo upload flow exists. External
  HTTP(S) and same-origin relative URLs can display; `javascript:` and
  protocol-relative URLs are rejected.
- These are local JSON operations; there is no PostgreSQL audit table/cache
  invalidation or staff-role model.

## Settings — `/admin/settings`

### 1. Overview & Route

- **Route:** `/admin/settings`
- **Purpose:** Edit operational checkout/return/refund settings.
- **Auth & Access:** Client redirects on API `401`; API GET/PATCH calls
  `requireAdmin()`.
- **Primary Files:** `src/app/admin/settings/page.tsx`,
  `src/app/api/v1/admin/settings/route.ts`,
  `src/lib/repos/settings.ts`,
  `src/lib/checkout/constants.ts`, `data/settings.json`.

### 2. Layout & Placement Map

- A centered form card is the page's only panel.
- Heading **Store Settings** and a note identify local JSON storage and planned
  PostgreSQL migration.
- Two-column desktop grid contains five numeric fields; an **Auto-approve
  refunds after 24 hours** checkbox and **Save Settings** button follow.
- The form collapses to one column on small screens. There are no tabs.

### 3. Exhaustive Functional Breakdown

| Element | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| COD Max Order Value (₹) | Settings grid | Numeric input; no client-side min/required constraint | Sent in settings PATCH |
| COD Handling Fee (₹) | Settings grid | Numeric input; no client-side min/required constraint | Sent in settings PATCH |
| Fallback Shipping Fee (₹) | Settings grid | Numeric input; no client-side min/required constraint | Sent in settings PATCH |
| Order Expiry Minutes | Settings grid | Numeric input | API clamps to at least 5 |
| Return Window (days) | Settings grid | Numeric input | API clamps to at least 1 |
| Auto-approve refunds after 24 hours | Below grid | Boolean checkbox | Persisted as `autoApproveRefunds` |
| Save Settings | Form bottom | Sends current form object; success banner on HTTP success | `PATCH /api/v1/admin/settings`; atomic local JSON write |

The API clamps COD max value and fees to >= 0, expiry to >= 5 minutes, and
return window to >= 1 day; it coerces the auto-approve value to boolean.
`GET /api/v1/admin/settings` returns repository values/defaults.

### 4. States & Edge Cases

- If `settings` is null, the page displays **Loading settings...**.
- Success displays **Settings saved!**; no explicit error, retry, or field
  validation message is rendered. GET non-OK responses are silently ignored
  and network rejection is swallowed.
- `settingsRepo.get()` falls back to `APP_SETTINGS` defaults plus
  `autoApproveRefunds: false` if the local file cannot be read/parsed; update
  writes `data/settings.json`.
- **Important partial wiring:** checkout quote/order code reads
  `APP_SETTINGS` constants, not `settingsRepo`. COD maximum, shipping fallback,
  and expiry changes saved here therefore do not currently update checkout
  behavior. `returnWindowDays` and `autoApproveRefunds` have no operational
  consumer in the inspected application code. COD handling fee is stored but
  likewise not read from `settingsRepo`. Treat this page as persisted settings
  UI, not active runtime configuration.
- The repository note says settings move to PostgreSQL in a future step; that
  migration is not present here.

## Merchandising — `/admin/merchandising`

### 1. Overview & Route

- **Route:** `/admin/merchandising`
- **Purpose:** Manage customer-visible categories and homepage banners, plus
  coupon definitions consumed by quote and checkout logic.
- **Auth & Access:** The page redirects to `/admin/login` after an API `401`.
  Category, banner, and coupon APIs enforce `requireAdmin()` server-side.
- **Primary Files:** `src/app/admin/merchandising/page.tsx`,
  `src/components/admin/MerchandisingManager.tsx`,
  `src/app/api/v1/admin/{categories,banners,coupons}/route.ts`,
  `src/app/api/v1/admin/{categories,banners,coupons}/[id]/route.ts`,
  `src/lib/admin/merchandising-validation.ts`,
  `src/lib/repos/catalog.ts`, `src/lib/repos/coupons.ts`,
  `src/lib/checkout/coupons.ts`, `src/lib/checkout/quote-service.ts`,
  `data/catalog.json`, and `data/coupons.json`.

### 2. Layout & Placement Map

- The page starts with the **Merchandising** title and a short description.
- A horizontal three-tab bar selects **Categories**, **Banners**, or
  **Coupons**.
- The main area is a two-column desktop layout: the left panel lists records
  and has a **New category/banner/coupon** action; the right panel shows the
  selected record's edit form or a prompt to select/create one.
- Category rows show English name, slug, Hindi name, active/archive state,
  and **Edit**.
- Banner rows show English title, sort order, enabled state, start schedule,
  and **Edit**.
- Coupon rows show code, manual/automatic kind, discount amount/type, enabled
  state, and **Edit**.
- On narrower viewports the grid collapses to one column; admin remains a
  desktop-oriented surface.

### 3. Exhaustive Functional Breakdown

| Element | Placement | Behavior / validation | API or data effect |
|---|---|---|---|
| Categories / Banners / Coupons tabs | Above the panels | Switches list and editor; does not change the route | Client state only |
| New category/banner/coupon | Top right of list panel | Opens a blank form for the selected tab | Client state only until save |
| Category slug | Category form | Lowercase kebab-case; immutable after creation because products store category slugs | `POST /api/v1/admin/categories` |
| Category English/Hindi names | Category form | English required; Hindi optional | Category record in `data/catalog.json`; active categories feed customer catalog |
| Category sort order | Category form | Whole number 1–999 | Controls customer category order |
| Active on storefront | Category form | Off archives without deleting references | Inactive category is omitted from customer category list |
| Banner English/Hindi title, subtitle, and CTA | Banner form | English title/subtitle/CTA required; Hindi fields optional | Banner record in catalog JSON |
| Banner store link | Banner form | Must be an internal path beginning with `/`; protocol-relative and newline links are rejected | Homepage CTA links to the locale-prefixed path |
| Banner image paths | Banner form | English local `/images/` or `/uploads/` path required; Hindi image optional | Homepage chooses Hindi image when available, otherwise English image; legacy records use the existing hero fallback |
| Banner colors | Banner form | Three six-digit hex values | Accent is the hero background; frame/lens colors render decorative swatches |
| Banner sort order and active toggle | Banner form | Sort is 1–999; inactive banner is hidden | `GET` customer catalog filters and orders banners |
| Banner starts/ends at | Banner form | Local date-time inputs; invalid dates or end at/before start are rejected | Stored as ISO timestamps; a banner is visible only during its active window |
| Coupon code | Coupon form | Uppercase A–Z, 0–9, `_`, `-`; duplicate code rejected | `POST /api/v1/admin/coupons` or `PATCH /api/v1/admin/coupons/:id` |
| Discount type/value/max | Coupon form | Flat or percentage; value positive; percentage at most 100; max cap only for percentage | Quote service computes integer-paise discount and caps at remaining item total |
| Minimum order | Coupon form | Nonnegative INR; evaluated against GST-inclusive item total | Quote validation |
| Total/per-customer limits | Coupon form | Blank means unlimited; otherwise positive whole numbers | JSON repository serializes concurrent claims; reserved and consumed uses count, released uses do not |
| Coupon English/Hindi descriptions | Coupon form | Both required | Stored in coupon JSON |
| Coupon start/expiry | Coupon form | ISO timestamps; expiry must be after start | Quote and claim reject inactive windows |
| Automatic prepaid toggle | Coupon form | Exactly one coupon with `isActive` and `isAutoPrepaid` may be enabled; its code is rejected as a typed promo | Automatic discount applies only to prepaid quote |
| Active toggle | Coupon form | Enable/disable without deleting historical redemption | Coupon repository |
| Save category/banner/coupon | Editor form | Disabled while saving; API errors show in an alert; successful save reloads all lists | POST for new records, PATCH for existing records |
| Retry | Error alert | Reloads all three lists after a fetch failure | GETs all admin resources |

### 4. States & Edge Cases

- Initial load displays **Loading merchandising data...**. Any API/load failure
  displays an alert with **Retry**. Successful save displays **Changes saved**.
- Empty lists show a tab-specific empty message. Forms are not shown until
  **New** or **Edit** is selected.
- API validation returns `400 VALIDATION_FAILED`; duplicate slugs/codes and
  active automatic coupon conflicts return `409`; missing records return `404`.
- Coupon claim limits are enforced again at checkout inside the serialized JSON
  repository, not trusted from the quote preview. A limit race returns `409
  COUPON_LIMIT_REACHED`.
- Coupon claims remain reserved across payment failure until order expiry or
  cancellation before pickup; pickup consumes them. Local JSON writes are
  atomic per file and claims are serialized in the current Node process only.
- Category/banner data is in local catalog JSON; coupon definitions and
  redemptions are in `data/coupons.json`. No production service is involved.
- Active categories now appear in the responsive home-page category links as
  well as product filters. The first active, in-window banner by sort order is
  the homepage hero.
- The SRS permits a promo coupon plus automatic prepaid coupon on one order,
  whereas PostgreSQL v3 has one unique `coupon_redemptions.order_id`. The local
  model stores both applications; this schema conflict must be resolved before
  the Step 5 database swap.

## Shared cross-page rules and implementation gaps

### Currency, time, and language

- Currency is INR with `en-IN` formatting. Dashboard uses whole rupees;
  products vary fraction digits based on amount; orders use two decimal
  places; import renders source prices with `en-IN` separators.
- Dashboard date ranges and visible times, Orders timestamps, and Reviews
  timestamps explicitly use `Asia/Kolkata` (IST). Inventory movement dates do
  not pin a timezone and may display machine-local time.
- Product create/edit exposes English and Hindi product name/description tabs.
  Empty Hindi values fall back to English. Review cards/detail show EN/HI
  locale and Devanagari-friendly font styling for Hindi. Import normalizes
  imported content to English; Orders display the saved locale but have no
  admin translation editor.

### CSV, rendering, and exports

- Orders CSV cells are quoted, embedded double quotes are escaped, and values
  beginning with `=`, `+`, `-`, `@`, tab, or carriage return are prefixed with
  an apostrophe to reduce spreadsheet formula injection.
- Order print documents escape text before inserting it into generated HTML.
- Review content is React-rendered as text; review images are URL-scheme
  checked. No arbitrary raw review HTML is inserted.
- The only inspected admin CSV export is Orders; no product/review export
  action is present.

### Stock and rating invariants

- Inventory availability is on-hand minus reserved; movement endpoint prevents
  negative stock and stock below reserved quantity.
- Cancelled order restock uses a per-order-item idempotency key; return
  restock follows inspection and uses the same once-only adjustment mechanism.
- Product-page inline stock editing writes variant stock directly without
  updating inventory ledger records; this can diverge from Inventory display
  and movement history. Use Inventory for audited stock adjustments.
- Published reviews alone contribute to storefront review lists and computed
  rating summaries. Admin counts/averages also distinguish published status;
  moderation uses local history records.

### Explicit mock, local-only, and incomplete functionality

- **Storage:** catalog, orders, reviews/users, and settings use local JSON
  files; uploads are local `public/uploads` files. No PostgreSQL/Azure-backed
  admin repository is configured in these code paths.
- **Payments:** Orders UI explicitly identifies mock mode; there is no live
  Razorpay capture/refund API integration in admin. Prepaid eligibility reads
  the locally stored payment status.
- **Shipping:** Shiprocket is a label/name in the local workflow; no live
  booking, tracking webhooks, label generation, or notification is invoked.
- **Refunds:** Cancellation can create a refund-review flag/status, but staff
  cannot process or complete a refund from the admin panel.
- **Audit/access:** Review and order history is stored in local JSON; order
  actor is the generic `"admin"` string. Authentication supports one configured
  admin and no role-based permissions.
- **Settings:** Stored values are partially disconnected from runtime checkout
  constants, as described above.
- **Uploads/import:** Product and import image uploads write local disk files;
  there is no Azure Blob backend, cleanup for detached images, or import
  rollback action.

## Primary API route index

All operational endpoints below are under `/api/v1/admin` and enforce
`requireAdmin()` unless identified as auth endpoints.

| Area | Method and endpoint | Purpose |
|---|---|---|
| Auth | `POST /auth/login` | Verify configured admin credentials and set session cookie |
| Auth | `POST /auth/logout` | Clear session cookie |
| Auth | `GET /auth/me` | Return authenticated boolean |
| Dashboard | `GET /dashboard` | Range KPIs, attention counts, GMV series, top SKUs, recent orders |
| Products | `GET /products`, `POST /products` | List/create products |
| Products | `GET /products/{id}`, `PATCH /products/{id}`, `DELETE /products/{id}` | Fetch/update/archive product |
| Products | `POST /products/{id}/archive`, `/restore`, `/duplicate` | Archive, restore as draft, duplicate as draft |
| Products | `PATCH /products/{id}/variants/{variantId}` | Inline variant price/MRP/stock update |
| Uploads | `POST /uploads` | Upload one JPEG/PNG/WebP product image |
| Import | `POST /import/parse` | Parse first spreadsheet worksheet and suggest columns |
| Import | `POST /import/images` | Upload image files or ZIP and derive SKU |
| Import | `POST /import/commit` | Normalize rows and upsert valid products by SKU |
| Inventory | `GET /inventory`, `POST /inventory` | Read stock/movements; adjust stock with movement type/note |
| Orders | `GET /orders` | List orders and variant thumbnails |
| Orders | `POST /orders/{id}/status` | Enforced order status transition, cancellation, or local booking |
| Orders | `POST /orders/{id}/shipment-status` | Enforced shipment transition, NDR, delivered, RTO |
| Orders | `POST /orders/{id}/cod-verification` | Record verified/failed phone or message confirmation |
| Orders | `POST /orders/{id}/returns/inspection` | Record inspection and optionally restock |
| Orders | `PATCH /orders/{id}/notes` | Save internal staff note |
| Orders | `POST /orders/bulk` | Per-order confirm/pack/ship/cancel outcomes |
| Orders | `GET /orders/export` | CSV for selected IDs or current filter criteria |
| Reviews | `GET /reviews` | List moderation records, counts, published average |
| Reviews | `PATCH /reviews/{id}` | Reject with reason or restore |
| Reviews | `DELETE /reviews/{id}` | Soft-delete and add moderation audit record |
| Settings | `GET /settings`, `PATCH /settings` | Read/locally persist store settings |
