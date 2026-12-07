---
name: "Nyumba Direct"
description: "A clean, modern, trust-first mobile design system for a direct-to-landlord house rental platform in Uganda."
---

## Overview

Nyumba Direct connects tenants directly with verified landlords across Kampala, Wakiso, Mukono, and Entebbe—eliminating broker fees through transparent verification and WhatsApp-first communication. The visual language balances the warmth and reliability of modern fintech apps with the approachability of contemporary housing platforms: generous whitespace, crisp card boundaries, clear typographic hierarchy, and thumb-friendly touch targets.

## Colors

The palette is anchored by **Deep Forest Emerald** (`#0F5132`) for primary actions, trust signals, and active states, paired with **Warm Terracotta/Amber** (`#D97706`) for verification highlights and pending landlord states. Surfaces stay airy and legible using **Crisp Off-White** (`#F8FAFC`) for the app canvas and **Pure White** (`#FFFFFF`) for elevated cards, separated by subtle **Slate Borders** (`#E2E8F0`) and anchored by **Deep Slate** (`#0F172A`) typography.

```yaml
colors:
  deep-forest-emerald: "#0F5132"
  warm-amber: "#D97706"
  crisp-off-white: "#F8FAFC"
  pure-white: "#FFFFFF"
  slate-border: "#E2E8F0"
  deep-slate: "#0F172A"
  primary: "#0F5132"
  on-primary: "#FFFFFF"
  primary-container: "#E6F4EC"
  on-primary-container: "#0F5132"
  accent: "#D97706"
  on-accent: "#0F172A"
  accent-container: "#FEF3C7"
  on-accent-container: "#6E3900"
  surface: "#F8FAFC"
  on-surface: "#0F172A"
  surface-card: "#FFFFFF"
  on-surface-card: "#0F172A"
  on-surface-variant: "#475569"
  outline: "#94A3B8"
  outline-variant: "#E2E8F0"
  success: "#15803D"
  on-success: "#FFFFFF"
  success-container: "#DCFCE7"
  on-success-container: "#14532D"
  error: "#B91C1C"
  on-error: "#FFFFFF"
  error-container: "#FEF2F2"
  on-error-container: "#7F1D1D"
```

## Typography

Nyumba Direct pairs **Plus Jakarta Sans** for bold, confident headings and UI labels with **Instrument Sans** for crisp, highly legible body copy on mobile screens. **Red Hat Mono** supports tabular numerals for Ugandan phone numbers (`+256`), 6-digit WhatsApp OTP codes, National ID (NIN) numbers, and UGX pricing.

```yaml
typography:
  display-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.5px
  display-md-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.4px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  mono-lg:
    fontFamily: "Red Hat Mono"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0.5px
  mono-md:
    fontFamily: "Red Hat Mono"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 22px
    letterSpacing: 0.2px
```

## Layout & Spacing

Designed mobile-first for 390px viewports with a single-column fluid grid and 20px horizontal page margins. Interactive touch targets maintain a minimum height of 48px for comfortable thumb reach. A strict 4px/8px spacing rhythm separates internal card padding from vertical section gaps.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  2xl: 24px
  3xl: 32px
```

## Elevation & Depth

Hierarchy relies on crisp surface contrast—**Pure White** (`#FFFFFF`) cards resting on a **Crisp Off-White** (`#F8FAFC`) canvas—framed by `1px` **Slate Borders** (`#E2E8F0`). Shadows are kept minimal and diffused (`0 1px 3px rgba(15, 23, 42, 0.05)`) so cards feel grounded, clean, and fintech-grade without heavy drop-shadow clutter.

## Shapes

Generous, friendly corner radii soften the structured layout: `12px` for inputs, OTP boxes, and secondary buttons; `16px` for cards and dropzones; and full pill radii (`9999px`) for trust badges, segmented role switchers, and document type chips.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are immediate and reassuring. Button presses and chip selections respond within 120ms, while state transitions such as switching between Tenant Mode and Landlord Mode glide smoothly over 200ms with an ease-out curve.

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

- **Tone of voice:** Direct, reassuring, and plain-spoken. Focus on zero broker fees, verified landlords, and clear next steps.
- **Capitalisation:** Sentence case for headlines, helper text, and settings rows; Title Case for primary action buttons and status badges.
- **Numbers & formatting:** Always use `tabular-nums` for Ugandan phone numbers (`+256 770 123 456`), countdown timers (`0:54`), NIN identifiers, and UGX currency.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
