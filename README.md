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

# 2. Copy environment templates, then set the required admin values
cp .env.example .env.local
cp apps/api/.env.example apps/api/.env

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

## Admin Authentication

Admin login is disabled until credentials are configured. Set `ADMIN_EMAIL`,
`ADMIN_PASSWORD`, and `ADMIN_SESSION_SECRET` in the Next.js app's `.env.local`.
For the standalone API, set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `AUTH_SECRET`
in `apps/api/.env`. Use unique, strong secrets and do not commit environment
files. Templates are provided in `.env.example` and `apps/api/.env.example`.

> When third-party keys (`RAZORPAY_*`, `SHIPROCKET_*`, `SMS_*`, `WHATSAPP_*`, `AZURE_*`) are blank, all integrations run safely in local mock mode.
