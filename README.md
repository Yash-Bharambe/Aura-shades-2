# Aura Shades — D2C Sunglasses Platform

Minimal, modular, mobile-first **Astro + Node API** monorepo built from the project BRD, SRS, Design System, and reference HTML files.

See [PROJECT_PLAN.md](./PROJECT_PLAN.md) for the full architecture, integration roadmap, and pre-launch checklist.

## Project Structure
- `apps/web/` — Astro 5 static storefront (Homepage + Complete Catalogue, PDP, Quick COD/UPI Checkout, Account/Wishlist, Admin Portal).
- `apps/api/` — Minimal Node.js + Express REST API (products, server-priced orders, Razorpay signature/webhook handler, Shiprocket, OTP/WhatsApp adapters, Admin auth).
- `requirements/` — Original project documents and HTML reference prototypes.

## Prerequisites
- **Node.js >= 20 LTS** (install from https://nodejs.org if not already installed)

## Quick Start

```bash
# 1. Install workspace dependencies
npm install

# 2. Copy environment templates
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env

# 3. Run the Node API (http://localhost:4000)
npm run dev:api

# 4. In a second terminal, run the Astro web app (http://localhost:4321)
npm run dev:web
```

## Production Build
```bash
npm run build:web   # Outputs static site to apps/web/dist
npm run start:api   # Starts Node API on PORT (default 4000)
```

## Default Demo Credentials (change in `.env`)
- **Owner (Admin):** `owner@aurashades.in` / `change-me-admin`

> When third-party keys (`RAZORPAY_*`, `SHIPROCKET_*`, `SMS_*`, `WHATSAPP_*`, `AZURE_*`) are blank, all integrations run safely in local mock mode.
