---
name: "Aura Shades Design System"
description: "Minimalist, mobile-first, bilingual (English & Hindi) D2C eyewear design system built for clarity, fast loading, and effortless COD/UPI shopping."
---

## Overview

Aura Shades is an India-based Direct-to-Consumer fashion sunglasses store serving customers aged 18–50 across Uttar Pradesh, Bihar, and semi-urban and rural markets. The visual direction is **Warm Minimalism**: generous off-white breathing room, crisp ink typography, and high-contrast, clutter-free surfaces that let real sunglasses photography and transparent ₹400–₹800 pricing speak for themselves. Every interaction is designed for varying levels of digital familiarity—large tap targets, plain-spoken English with an instant Hindi toggle, and unmistakable **Buy Now** and **Cash on Delivery** paths.

### Do's and Don'ts
- **Do** keep every card scannable with only essential data: product photo, frame name, ₹ price, COD/UPI badge, and one primary action.
- **Do** maintain at least `44px × 44px` touch targets on all buttons, swatches, and language toggles.
- **Don't** use backdrop blurs, glassmorphism, decorative gradients, or heavy animations that slow down 3G/4G mobile browsing.
- **Don't** crowd screens with secondary promotional popups or multi-row navigation chrome.

## Colors

The palette pairs a warm, glare-free alabaster canvas (`#FFF8F5`) and crisp white product cards (`#FFFFFF`) with deep espresso ink (`#1F1B17`) for outdoor smartphone legibility. A warm burnt-amber accent (`#9B4500`) highlights UPI prepaid offers, while dedicated COD (`#A53C19`) and WhatsApp (`#006D30`) roles make trust signals immediately recognizable.

```yaml
colors:
  whatsapp: "#006D30"
  on-whatsapp: "#FFFFFF"
  whatsapp-container: "#95F8A7"
  on-whatsapp-container: "#00210A"
  cod: "#A53C19"
  on-cod: "#FFFFFF"
  cod-container: "#FFDBD1"
  on-cod-container: "#3A0A00"
  light:
    primary: "#1E1B19"
    on-primary: "#FFFFFF"
    primary-container: "#EAE1DA"
    on-primary-container: "#1F1B17"
    secondary: "#9B4500"
    on-secondary: "#FFFFFF"
    secondary-container: "#FFEDE5"
    on-secondary-container: "#682C00"
    tertiary: "#00504A"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#B2FFF5"
    on-tertiary-container: "#00201D"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD5"
    on-error-container: "#930009"
    background: "#FFF8F5"
    on-background: "#1F1B17"
    surface: "#FFF8F5"
    surface-dim: "#E2D8D2"
    surface-bright: "#FFF8F5"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#FCF2EB"
    surface-container: "#F6ECE6"
    surface-container-high: "#F0E6E0"
    surface-container-highest: "#EAE1DA"
    on-surface: "#1F1B17"
    surface-variant: "#ECE0D9"
    on-surface-variant: "#4D4540"
    outline: "#7E7570"
    outline-variant: "#D0C4BE"
    inverse-surface: "#342F2B"
    inverse-on-surface: "#F9EFE8"
    inverse-primary: "#CCC5C2"
  dark:
    primary: "#CCC5C2"
    on-primary: "#33302D"
    primary-container: "#1C1917"
    on-primary-container: "#EAE1DA"
    secondary: "#FFB68E"
    on-secondary: "#532200"
    secondary-container: "#AB4C00"
    on-secondary-container: "#FFE2D5"
    tertiary: "#80D5CB"
    on-tertiary: "#003733"
    tertiary-container: "#00504A"
    on-tertiary-container: "#B2FFF5"
    error: "#FFB4AB"
    on-error: "#690004"
    error-container: "#930009"
    on-error-container: "#FFDAD5"
    background: "#17130F"
    on-background: "#EAE1DA"
    surface: "#17130F"
    surface-dim: "#17130F"
    surface-bright: "#3E3834"
    surface-container-lowest: "#110D0A"
    surface-container-low: "#1F1B17"
    surface-container: "#231F1B"
    surface-container-high: "#2E2925"
    surface-container-highest: "#393430"
    on-surface: "#EAE1DA"
    surface-variant: "#4D4540"
    on-surface-variant: "#D0C4BE"
    outline: "#998F89"
    outline-variant: "#4D4540"
    inverse-surface: "#EAE1DA"
    inverse-on-surface: "#342F2B"
    inverse-primary: "#625D5B"
```

## Typography

**Red Hat Display** anchors headlines with clean geometric poise, paired with **Radio Canada Big** for body copy and controls—its wide apertures remain effortless to read on compact mobile screens. **Source Code Pro** formats `₹` prices, order IDs, and OTPs with crisp tabular alignment. Bilingual Hindi copy pairs seamlessly with `Noto Sans Devanagari` as the system fallback.

```yaml
typography:
  display-lg:
    fontFamily: "Red Hat Display"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 46px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Red Hat Display"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Red Hat Display"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Red Hat Display"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Red Hat Display"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Radio Canada Big"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Radio Canada Big"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Radio Canada Big"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Radio Canada Big"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Radio Canada Big"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Radio Canada Big"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
```

## Layout & Spacing

Mobile-first **Fluid Grid** at `390px` with `16px` page margins and `12px` product grid gutters (2-column product cards on mobile), expanding to a `1280px` max-width 4-column grid on desktop. All spacing follows a strict `4px / 8px` rhythm.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy relies on **tonal surface stepping** (`surface` → `surface-container-lowest` `#FFFFFF` cards) and **low-contrast hairline borders** (`outline-variant` `#D0C4BE`) rather than drop shadows or blur effects. Sticky headers and bottom action bars sit cleanly on `surface-container-lowest` with a crisp `1px` hairline divider.

## Shapes

Soft, approachable geometry: rounded-rectangle product cards (`12px`), compact badges (`4px`–`8px`), and pill-shaped filter chips and primary CTA buttons (`9999px`) that feel tactile and easy to tap on mobile.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is minimal and fast-loading—only quick opacity and color feedback on button taps and swatch selection. No looping animations or layout-shifting transitions.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone:** Warm, clear, and trustworthy—written in plain English with an instant Hindi toggle (`EN | हिं`). Never use hype or buzzwords.
- **Capitalisation:** Sentence case for headings and body; short action-led labels on buttons (*Buy Now*, *Order with COD*, *Chat on WhatsApp*).
- **Numbers & Currency:** Always prefix Indian Rupees with `₹` and render with `tabular-nums` (e.g., `₹499`, `Save ₹50 on UPI`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
