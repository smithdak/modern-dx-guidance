---
name: Modern DX Guidance
description: Coordinate-indexed cartographic workstation design system for Modern DX Guidance across composable DXP, commerce, privacy telemetry, and agentic engineering.
colors:
  prussian-teal: "#0f5c6e"
  prussian-teal-dark: "#54bdd0"
  web-indigo: "#394b9e"
  forest-pass: "#186a4a"
  burnt-ochre: "#9e550e"
  vermilion-danger: "#b32624"
  mineral-paper: "#f4f6f8"
  drafting-chrome: "#e9edf1"
  plate-white: "#ffffff"
  plate-hover: "#e3e8ee"
  slate-ink: "#14191f"
  slate-secondary: "#3f4752"
  slate-muted: "#4e5764"
  basalt-canvas: "#121518"
  basalt-chrome: "#181c21"
  basalt-surface: "#1d2228"
  code-obsidian: "#14181d"
  code-ink: "#edeae2"
typography:
  headline:
    fontFamily: "Schibsted Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Schibsted Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  subtitle:
    fontFamily: "Schibsted Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Schibsted Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  label:
    fontFamily: "Schibsted Grotesk, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.02em"
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "20px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.prussian-teal}"
    textColor: "{colors.plate-white}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
    height: "32px"
  button-secondary:
    backgroundColor: "{colors.plate-white}"
    textColor: "{colors.slate-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
    height: "32px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.slate-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
    height: "32px"
  coord-chip:
    backgroundColor: "rgba(15, 92, 110, 0.1)"
    textColor: "{colors.prussian-teal}"
    typography: "{typography.mono}"
    rounded: "4px"
    padding: "2px 7px"
  atlas-plate:
    backgroundColor: "{colors.plate-white}"
    textColor: "{colors.slate-ink}"
    rounded: "{rounded.md}"
  input-search:
    backgroundColor: "{colors.plate-white}"
    textColor: "{colors.slate-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0 36px"
    height: "38px"
  nav-tab:
    backgroundColor: "transparent"
    textColor: "{colors.slate-muted}"
    typography: "{typography.label}"
    padding: "0 12px"
    height: "44px"
---

# Design System: Modern DX Guidance

## Overview

**Creative North Star: "The Cartographic Atlas Plate"**

Modern DX Guidance treats technical guidance, coding-agent onboarding, calibrated benchmarks, and regulatory readiness like a precision engineering survey plate rather than a marketing site. Workstations open directly onto a calm, title-first catalog with quiet coordinate indices (`DX-01`, `WEB-007`, `EV-01`) inside a wide desktop frame so engineers spend zero scrolls wading through introductory banners.

Light mode pairs cool mineral drafting paper with crisp white plate surfaces and drafting-slate chrome, while dark mode shifts to deep basalt graphite paired with luminous Prussian-teal selection and hairline framing. Both themes share an invariant obsidian code bench (`#14181d`) for terminals, reference patterns, and before/after benchmark comparisons so syntax contrast never degrades across theme toggles.

**Key Characteristics:**
- Unboxed editorial intro and `228px` sticky corpus/domain rail on desktop (segmented `DX` / `Web` / `All` switcher + quiet domain tabs) collapsing into scroll-fade-masked horizontal strips on mobile.
- Title-first unified atlas rows with quiet trailing coordinates (`DX-##`, `WEB-###`, `EV-##`) and 1px hairline containment; drop shadows are reserved strictly for top-layer overlays (`<dialog>`, `[popover]`).
- Native `<details>` progressive disclosures using `::details-content`, `interpolate-size: allow-keywords`, and `transition-behavior: allow-discrete` for advanced Install options, `.mdgrc` policy, CLI/CI gates, IP Readiness checklists/blueprints, and Drawer reference patterns.
- Zero external CDNs, self-hosted Latin and Latin-ext `.woff2` font faces, and adaptive `light-dark()` color tokens synchronized with `<meta name="color-scheme">` and `<meta name="theme-color">`.

## Colors

The palette balances restrained mineral neutrals against a single Prussian-teal operational accent (`#0f5c6e` light / `#54bdd0` dark) and semantically distinct contour-band statuses for audit severity and vendored web guidance.

### Primary
- **Prussian Teal** (`prussian-teal` / `prussian-teal-dark`): Primary tab active underlines (via CSS Anchor Positioning), active filter states, primary action buttons, `:focus-visible` outlines, and `DX-##` / `R-##` / `W-##` coordinate badges.

### Secondary
- **Web Guidance Indigo** (`web-indigo`): Marks all 214 vendored Google `modern-web-guidance` rows, badges, and inspector headers so practitioners distinguish Google web standards from DX corpus guides at a glance.
- **Contour-Band Semantic Triplet**: **Forest Pass** (`forest-pass`) for verified clean audits and Featured badges, **Burnt Ochre** (`burnt-ochre`) for medium warnings and Preview platform APIs (`WEB-007`), and **Vermilion Danger** (`vermilion-danger`) for high-severity findings and failing gauges.

### Neutral
- **Mineral Paper & Basalt Graphite Grounds** (`mineral-paper`, `drafting-chrome`, `plate-white`, `plate-hover`, `basalt-canvas`, `basalt-chrome`, `basalt-surface`): Two-step light and dark surface stacks yielding crisp figure-ground separation without decorative gradients or beige warmth.
- **Slate Inks** (`slate-ink`, `slate-secondary`, `slate-muted`): Three-tier text hierarchy holding WCAG 2.2 AA contrast (`>= 4.5:1` body, `>= 3.0:1` large display and UI borders via stronger `--control-border`).
- **Obsidian Code Bench** (`code-obsidian`, `code-ink`): Shared dark surface across code editors, gutter bars, terminal command blocks, and tooltips in both color schemes.

### Named Rules
**The One-Accent Focus Rule.** Reserve Prussian Teal strictly for interactive affordability, selected controls, coordinate chips, and active navigation indicators so high-density 273-guide tables stay calm and scannable.
**The Hairline-or-Shadow Rule.** Flat cards and unified atlas rows use a 1px hairline border (`--hairline`) and zero shadow; only top-layer modals, drawers, popovers, and toasts add soft ambient elevation paired with a `0 0 0 1px` shadow-ring edge instead of CSS `border` + `box-shadow`.

## Typography

**Display Font:** Schibsted Grotesk (with system sans-serif fallback)
**Body Font:** Schibsted Grotesk (with system sans-serif fallback)
**Label/Mono Font:** JetBrains Mono (with system monospace fallback)

**Character:** Schibsted Grotesk delivers disciplined grotesque legibility at tight engineering table scales, while JetBrains Mono anchors coordinates, line numbers, score readouts, and CLI commands with matching `font-size-adjust: from-font` optical balance.

### Hierarchy
- **Headline** (`700`, `1.375rem` / `22px`, `1.25` line-height, `-0.02em`): Studio view headings (`Frontier WCAG 2.2 Accessibility Studio`, `13 calibrated benchmarks`).
- **Title** (`700`, `1.25rem` / `20px` desktop, `1.1875rem` / `19px` mobile, `1.2` line-height): Single page `<h1>` inside the slim workstation intro strip and inspector drawer title (`1.125rem`).
- **Subtitle** (`600`, `0.9375rem` / `15px`, `1.3` line-height): Interactive guide and benchmark titles inside unified plate rows.
- **Body** (`400`, `0.9375rem` / `15px`, `1.55` line-height): Prose blocks constrained to crisp readable measure (`max-width: 56ch` on row descriptions, `58ch` on panel subtitles and drawer copy).
- **Label & Mono** (`500`/`600`, `0.75rem–0.8125rem`, `tabular-nums`): Navigation tabs, filter pills, coordinate chips, line numbers, score readouts, and keyboard hint caps.

### Named Rules
**The Tabular Coordinate Rule.** Apply `font-variant-numeric: tabular-nums` on every domain count, line number, compliance score, benchmark delta, and date milestone so dynamic updates never jitter horizontal alignment.

## Layout

Workstation containers expand up to `1400px` (`--atlas-max`) with `24px` inline padding on desktop (`14px` below `760px`), organized around four primary views behind a single `56px` sticky `<header>` (`--header-h`): `Guides`, `Install`, `IP Readiness`, and `Benchmarks`.

- **Guides Atlas:** Asymmetric 2-column grid (`228px` unboxed sticky left Corpus/Domain rail + `minmax(0, 1fr)` title-first searchable catalog) capped at `12` initial visible rows on desktop (`8` below `760px`) with instant full expansion (`#guides-show-all-btn`) so the catalog stays prominently above the first fold.
- **Install & Progressive Disclosure:** Single-column `880px` onboarding flow: pick an agent chip, toggle `CLI` vs `Native plugin`, copy one command — with bundle/runner customization, `.mdgrc` team policy, and offline CLI/CI gates tucked cleanly inside collapsed `<details>` accordions.
- **2027 IP Readiness Studio:** Sticky `336px` control sidebar paired with an executive verdict bar, two deadline cards, and three native `<details>` accordions (in-place checklist open by default; architecture exposure factors and implementation blueprints collapsed until needed).
- **Responsive Breakpoints:** Rail collapses above the workspace at `<= 1024px` using single-row horizontally scrollable scroll-driven fade-masked strips; navigation tabs wrap onto a clean full-width row at `<= 880px`; intro copy and install bar stack cleanly at `<= 760px`; tab and action padding tightens further at `<= 480px`/`<= 420px`.

## Elevation & Depth

Surfaces communicate hierarchy through tonal stepping (ground paper vs elevated plate/surface) and `1px` hairlines rather than drop shadows. Only native `<dialog>` and `[popover]` top-layer elements cast elevation shadows.

### Shadow Vocabulary
- **Overlay Ring Edge + Drop** (`0 0 0 1px var(--hairline-strong), 0 12px 30px -6px rgba(18, 21, 24, 0.18), 0 3px 8px rgba(18, 21, 24, 0.08)`): Command palette modal, `[popover]` type selector, and swipeable toast stack.
- **Inspector Drawer Sheet** (`-1px 0 0 var(--hairline-strong), -18px 0 44px rgba(18, 21, 24, 0.22)`): Slide-over right reading drawer (`620px` desktop) transitioning at `240ms cubic-bezier(0.32, 0.72, 0, 1)` with `@starting-style` and `allow-discrete`.

### Named Rules
**The Motion Discipline Rule.** UI affordances use short compositor-only ease-out curves (`130ms–220ms cubic-bezier(0.23, 1, 0.32, 1)`) with `active { transform: scale(0.97) }`, hover guards (`@media (hover: hover) and (pointer: fine)`), and `@media (prefers-reduced-motion: reduce)` fallbacks; high-frequency keyboard surfaces (`#cmd-dialog`, line jumps) stay instant (`0ms`).

## Shapes

All interactive controls, segmented switches, inputs, badges, and plate containers draw from a tight continuous corner ladder: small interactive controls and buttons (`6px` radius), unified atlas plates and studio panes (`10px` radius), floating modals and mobile bottom sheets (`14px` radius), and filter pills (`999px` pill radius). Decorative eyebrow banners, floating glow blurs, and one-sided accent bars on rounded containers are excluded across the surface.

## Components

### Buttons
Tactile, minimum `24px` (`44px` coarse-pointer) interactive triggers with subtle active compression (`scale(0.97)`).
- **Shape:** Small subtle rounding (`6px` radius) across rectangular actions; compact icon buttons sit at `36x36px` (`34x34px` below `420px`).
- **Primary:** Prussian Teal fill (`#0f5c6e`) with crisp white ink (`#ffffff`), `6px 12px` padding (`32px` min-height), `brightness(1.08)` fine-pointer hover.
- **Secondary / Ghost:** Surface fill (`#ffffff`) with high-contrast control stroke (`--control-border`) for secondary actions; transparent ghost fill shifting to `--bg-hover` on fine pointers.

### Chips
Compact monospaced identifiers and filter pills.
- **Style:** Coordinate chips (`DX-01`, `W-12`, `EV-01`) use `4px` radius with soft Prussian-teal wash (soft indigo wash for `WEB-###` entries); filter pills use `999px` radius with `--control-border`, flipping to solid Prussian Teal when active.

### Cards / Containers
Flat hairline-delimited plates rather than stacked floating boxes.
- **Unified Atlas Plate:** Single `10px`-radius surface container holding edge-to-edge guide or benchmark rows separated purely by `1px` internal bottom hairlines (`--hairline`), eliminating inter-card margin noise and ensuring 0 empty vertical gaps.

### Inputs / Fields
High-contrast search inputs with `3.0:1+` border contrast (`--control-border`), inline magnifier icons, clear actions on active queries, and clean `:focus-visible` Prussian-teal outlines (`2px solid`, `2px` offset).

### Navigation
Single `56px` sticky `<header>` carrying a semantic `<nav>` `tablist` (`Guides`, `Install`, `IP Readiness`, `Benchmarks`) with anchored `2px` `border-block-end` indicator (`position-anchor: --active-tab` progressive enhancement with clean border fallback), keyboard arrow-key roving focus (`Home`/`End`/`ArrowLeft`/`ArrowRight`), unified `Search` command trigger (`aria-keyshortcuts="Control+K Meta+K"`), theme switcher (`<meta name="color-scheme">` + `<meta name="theme-color">`), and repository link.

### Native `<details>` Progressive Disclosure
Accordions in `Install`, `IP Readiness`, and the Inspector Drawer use native `<details>` + `<summary>` (never placing heading tags inside `<summary>`), a left-aligned CSS mask chevron (`::before`) rotating cleanly from `-90deg` to `0deg`, and `::details-content` transitions powered by `interpolate-size: allow-keywords` and `transition-behavior: allow-discrete`.

## Do's and Don'ts

### Do:
- **Do** preserve keyboard focus in place during interactive filtering and toggle updates (patching badges, checkboxes, and disclosure hints without unmounting controls).
- **Do** keep navigation, guide, and benchmark drawer state deep-linkable via URL hashes (`#guides?corpus=web&q=popover`) and always reset omitted params when returning to `#guides`.
- **Do** build all dynamic DOM via `createElement` / `replaceChildren` (zero `innerHTML`/`outerHTML`/`document.write`).

### Don't:
- **Don't** combine CSS `border` and wide drop shadows on the same container (use `1px` border flatly on cards, or `0 0 0 1px` shadow-ring + drop shadow on top-layer popovers).
- **Don't** animate `#cmd-dialog` entrance/exit, use `transition: all`, use `ease-in` / `scale(0)`, or trap `Tab` inside diagnostic code textareas.
- **Don't** load external CDN fonts, analytics, or stylesheets into `docs/`.
