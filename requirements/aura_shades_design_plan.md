# Aura Shades — Website Design Scheme & Plan

## 1. Product & Audience Foundation
- **Brand:** Aura Shades (Direct-to-Consumer Fashion Sunglasses, India)
- **Price Band:** ₹400 – ₹800
- **Target Audience:** Individuals aged 18–50 across India, with a focus on Uttar Pradesh, Bihar, and semi-urban / rural markets, spanning varied levels of digital familiarity.
- **Core Goals:** Minimalist, clutter-free, mobile-first, fast-loading, and effortless to shop with transparent pricing, prominent **Buy Now** and **Cash on Delivery (COD)** flows, **English default with Hindi toggle**, and direct **WhatsApp support**.
- **Scope:** Customer E-Commerce Storefront + Admin Management Portal.

---

## 2. Visual Design Scheme

### 2.1 Color System (Minimalist, High-Contrast Light Mode)
Designed for crisp legibility outdoors on budget smartphones and zero visual clutter so product photography stands out. All foreground/background pairs meet WCAG AA (4.5:1+) contrast.

| Role | Hex | Usage |
| :--- | :--- | :--- |
| **Background / Canvas** | `#FFF8F5` | Warm off-white page ground that reduces harsh glare |
| **Card / Surface** | `#FFFFFF` | Clean product cards, checkout blocks, and admin panels |
| **Subtle Container** | `#F6ECE6` | Filter pills, trust strips, and image placeholders |
| **Border / Divider** | `#D0C4BE` | Hairline 1px card & input borders |
| **Primary Ink** | `#1F1B17` | Headings, product titles, prices, and body copy |
| **Secondary Ink** | `#4D4540` | Captions, policy notes, and metadata |
| **Primary CTA** | `#1E1B19` (text `#FFFFFF`) | Main **Buy Now** and **Proceed to Checkout** buttons |
| **Prepaid / Offer Accent** | `#9B4500` on `#FFEDE5` | UPI / Online payment discount badges and offer callouts |
| **COD Trust Accent** | `#A53C19` on `#FFDBD1` | Cash on Delivery badges and COD checkout option |
| **WhatsApp Support** | `#006D30` (text `#FFFFFF`) | WhatsApp help button & order confirmation status |
| **Error / Validation** | `#BA1A1A` | Form validation and out-of-stock alerts |

### 2.2 Typography System
Structured for instant scanning on small screens, clear numeric pricing, and seamless English + Hindi (Devanagari) switching:

- **Headlines:** `Red Hat Display` (Geometric Sans) — clean, modern, and confident without decorative excess.
- **Body & UI Controls:** `Radio Canada Big` (Neo-Grotesque Sans) — open apertures for high readability at `14px–16px` for users of all digital comfort levels.
- **Prices, OTPs & Metrics:** `Source Code Pro` (with `tabular-nums`) — crisp alignment for `₹499` pricing, order IDs, and admin revenue figures.
- **Hindi Companion:** `Noto Sans Devanagari` — paired at matching weight and line-height (`1.5`) so toggling from English to Hindi never breaks card layouts.

### 2.3 Layout, Spacing & Performance Rules
- **Mobile-First Grid:** 390px base viewport with single-column checkout/PDP and a clean 2-column product grid on mobile (expanding to 4 columns on desktop `1280px+`).
- **Touch-Friendly Controls:** Minimum `44px × 44px` tap targets on all buttons, variant swatches, quantity steppers, and language toggles.
- **4px / 8px Spacing Scale:** Generous breathing room (`16px` screen padding, `12px–16px` card gaps) to avoid cramped, cluttered screens.
- **Fast Loading:** Optimized WebP/compressed images served from Microsoft Azure, skeleton loaders, and minimal CSS transitions (no heavy animations) for smooth browsing on 3G/4G networks.

### 2.4 Bilingual Experience (English Default + Hindi Toggle)
- Persistent **`EN | हिं`** pill in the top header—one tap switches the entire interface, product titles/descriptions, checkout labels, and trust policies between English and Hindi.
- Short, plain-language copy in both languages (avoiding technical jargon).

---

## 3. Customer E-Commerce Storefront Plan

### 3.1 Homepage & Product Catalogue (Priority 1)
1. **Minimal Top Bar:** Aura Shades wordmark, Search icon/bar, **`EN | हिं`** language toggle, Wishlist, Cart badge, and direct **WhatsApp Help** icon.
2. **Trust Strip:** Compact 3-item bar right below the header: *Cash on Delivery Available* • *Extra Discount on UPI* • *Easy 7-Day Replacement*.
3. **Hero Promotional Banner:** Single focused banner highlighting a best-selling frame + price (e.g., *"Starting ₹499"*) and one **Shop Now** button.
4. **Simple Category & Filter Bar:** Horizontal scrollable pills (e.g., *All*, *Aviator*, *Wayfarer*, *Round*, *Under ₹599*) plus a simple Sort dropdown.
5. **Product Grid (2-col Mobile / 4-col Desktop):** Each card shows only what is needed to decide:
   - Clear square product photo
   - Product name & frame style
   - Bold `₹` price (with strikethrough MRP if on offer)
   - Subtle **COD Available** / **UPI Offer** tag
   - Quick **Buy Now** or **Add** button

### 3.2 Product Detail Page (PDP) (Priority 2)
1. **Media Gallery:** Swipeable real product photos and short video preview.
2. **Core Purchase Block:** Title, star rating + review count, clear `₹` price, and **UPI Prepaid Discount** callout.
3. **Variant Selection:** Simple color/lens swatches with clear labels.
4. **Dual Primary Actions:** Prominent **Buy Now** and **Order with COD** buttons (plus a sticky bottom bar on mobile so the action is always within thumb reach).
5. **Trust & Policy Box:** Delivery estimate by pincode, **7-Day Replacement Policy**, and **1-Tap WhatsApp Support** ("Have a question? Chat on WhatsApp").
6. **Customer Reviews:** Verified buyer ratings and real customer photos.

### 3.3 Quick COD & UPI Checkout (Priority 3)
1. **Minimum-Field Form:** Only essential inputs—**Full Name**, **10-Digit Mobile Number**, **Pincode** (auto-fills City/State), and **House/Street Address**.
2. **Clear Payment Choice:**
   - **UPI / Cards (Razorpay):** Highlighted with the small prepaid discount (e.g., *"Save ₹30 on UPI"*).
   - **Cash on Delivery (COD):** Clearly explained with **OTP / WhatsApp Order Verification** to keep COD orders reliable.
3. **Order Confirmation & Tracking:** Clean summary with Order ID, **Shiprocket** live tracking link, and automatic **WhatsApp / SMS** confirmation.

### 3.4 Cart, Wishlist & Customer Account
- **Cart & Wishlist:** Clean slide-over or dedicated page with quantity `+ / -` buttons, item removal, and live subtotal + UPI savings preview.
- **Customer Account:** Simple mobile number + **SMS OTP** login (no complex passwords), saved delivery addresses, and an **Order History & Track Order** view.

---

## 4. Admin Management Portal Plan
A clean, low-clutter desktop & tablet-friendly operational dashboard for the store owner:

1. **Business Dashboard & Reports:**
   - Top KPI cards: Total Orders, Revenue (`₹`), COD vs. UPI Order Split, and Pending Shipments.
   - Simple date-range filter and downloadable/viewable sales summaries.
2. **Sales & Revenue Monitoring:**
   - Searchable, filterable Orders Table showing Order ID, Customer, Payment Mode (UPI/COD + Verification Status), **Razorpay** settlement status, and **Shiprocket** courier/tracking status.
3. **Product Listing & Image Management:**
   - Clean catalog list with quick Stock On/Off toggles and price updates.
   - Simple Add/Edit Product form: English & Hindi title/description, ₹ price, frame variants, and direct image upload to **Microsoft Azure** storage.

---

## 5. Third-Party Integration Touchpoints
| Service | Role in the Design |
| :--- | :--- |
| **Razorpay** | Seamless UPI & Card checkout modal with prepaid discount support |
| **Shiprocket** | Pincode delivery check on PDP, courier assignment in Admin, live tracking for customers |
| **WhatsApp Business API** | 1-tap customer support button, COD order confirmation, and shipping alerts |
| **SMS Gateway** | Fast OTP login and COD order verification |
| **Microsoft Azure** | Fast-loading, optimized product image delivery |

---

## 6. Recommended Build Order
1. **Design System & Token Setup** (`DESIGN.md` + reusable mobile-first components)
2. **Homepage & Product Catalogue** (Mobile + Desktop)
3. **Product Detail Page (PDP)** (with Buy Now, COD, Reviews & WhatsApp)
4. **Quick COD & UPI Checkout + Order Confirmation**
5. **Admin Dashboard, Orders & Product Management**
