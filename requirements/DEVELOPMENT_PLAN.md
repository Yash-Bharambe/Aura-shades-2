# Aura Shades — Simplified 5-Step MVP Plan

> **Goal:** Get a working, mobile-first, bilingual (EN/HI) Aura Shades e-commerce website running end-to-end quickly with a small team. Real PostgreSQL, Azure, Razorpay, Shiprocket, WhatsApp, SMS/Email OTP, and heavy compliance/infra are saved for **Step 5**.
>
> **Architecture Strategy:** One clean Next.js (App Router + TypeScript + Tailwind CSS) project. Steps 1–4 use clean adapter interfaces (`src/lib/adapters/`, `src/lib/repos/`) backed by local mock data / `data/` JSON files and `localStorage`, matching the SRS data shapes and status enums so **Step 5** can swap in PostgreSQL + real providers without rewriting the UI.

---

## Step 1: Project Setup & Bilingual Mobile-First Storefront (EN/HI) *(Current Step)*
- **What we build:** Next.js App Router scaffold, TypeScript, Tailwind CSS, `en` (default) / `hi` routing + dictionary files, Hindi→English fallback, clean `catalogRepo` + seed catalog (8 sunglasses products, multiple frame/lens variants, categories, banners, ratings), Homepage, Catalog page (search + filters + sort in URL), Product Detail page (variant switcher, GST-inclusive price & MRP % off, stock status, mock rating summary), WhatsApp click-to-chat button, and `localStorage` cart context with live header badge & Add to Cart.
- **Done when:** Site runs locally at `http://localhost:3000/en` and `/hi`, switching language keeps the same page & cart, search/filters work, variant selection updates price/MRP/stock, Add to Cart persists across refresh, and layout looks crisp at 360px mobile width.

## Step 2: LocalStorage Cart, GST Calculator & Checkout (COD + Mock Online)
- **What we build:** Full `/[locale]/cart` page (quantity +/-, remove, promo coupon + automatic prepaid discount), integer-paise GST back-calculation library matching the SRS worked example (`₹1,863.10`), 3-step checkout (**Address → Payment → Confirm**), mock Razorpay online payment modal (UPI/Card), mock COD OTP verification (code shown in dev UI), mock shipping quote, and persisted orders (`data/orders.json`) with exact SRS status enums.
- **Done when:** Customer can add items, apply a coupon, see exact GST breakdown (CGST/SGST or IGST), place both a COD order and a mock online order, and view the order confirmation page after refreshing.

## Step 3: Customer Auth (Mock OTP), Account & Order Tracking
- **What we build:** Signup/login with email or mobile + password using mock OTP adapter (prints/toasts 6-digit code), cookie session, auto-merge of `localStorage` cart on login, Account pages (My Orders with timeline & cancel-before-pickup, Address Book, Wishlist, Product Reviews with verified-purchase badge).
- **Done when:** Visitor can sign up with mock OTP, log in, see merged cart, place an order, view order timeline, save an address, toggle wishlist, and post a review.

## Step 4: Simple English Admin Panel, Local Uploads & Bulk Product Import
- **What we build:** Clean `/admin` portal (single `admin` role, English only): Dashboard KPIs (orders, revenue, prepaid vs COD, low stock), Catalog CRUD (products, variants, categories, banners, coupons) with local image upload (`public/uploads/`), Orders queue (Pack → Ship with mock AWB → Deliver / Cancel / RTO), Inventory adjustments, Review moderation, Settings toggles (`cod_max_order_value`, `cod_handling_fee`, `fallback_shipping_fee`), and CSV export.
- **Bulk Product Import (Excel `.xlsx` / `.csv`):**
  - Upload supplier files matching `Sample Sunglasses Excel (1).csv` columns: `Title`, `Code`, `Brand Title`, `Model No`, `Frame`, `Shape`, `Size`, `Material`, `LensStyle`, `Color`, `LensColor`, `RimType`, `Gender`, `MRP`, `Discount Price`.
  - **Preview & column-mapping step** before saving so admin can catch shifted headers (e.g., blank leading column in the sample file), skip blank rows, and review validation warnings.
  - **Data rules:** If `Discount Price` is blank or `0`, default selling price to `MRP`; normalize casing and common typos (e.g., `Wayferer → Wayfarer`); treat missing optional attributes (`Gender`, `Material`, `RimType`) as empty/`null` instead of failing; upsert/deduplicate by `Code` (SKU).
- **Done when:** Admin can log in, create/edit a product with an image, bulk-import a supplier Excel/CSV with preview/mapping, see imported products immediately on `/en` and `/hi`, advance a customer order from `confirmed → packed → shipped → delivered`, and export orders CSV.

## Step 5: Real PostgreSQL, Real Providers, Azure & Launch Hardening
- **What we build:** Connect real PostgreSQL with `aura_shades_postgresql_consolidated_v3.sql` + `005_aura_shades_srs_patches.sql` (exact 36 tables + 1 view), swap mock adapters for real **Razorpay**, **Shiprocket**, **WhatsApp Business**, **SMS DLT / Azure Communication Services**, **Azure Blob Storage**, and **`pg-boss`** worker (expiry, reconciliation, invoices, notifications, exports), deploy to Azure Central India (Front Door + WAF + Container Apps + PostgreSQL HA + Key Vault + App Insights), run concurrency/load tests (100 parallel checkouts, k6), and add bilingual legal policy copy.
- **Done when:** Real sandbox end-to-end tests pass, all 7 mandatory SRS §8.5 concurrency/idempotency tests pass, and production go-live checklist is signed off.
