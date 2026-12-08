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

<!-- impeccable:design-map -->
Name: Modern DX Guidance
Colors: primary: prussian-teal #0f5c6e; secondary: web-indigo #394b9e; neutral: mineral-paper #f4f6f8; primary: prussian-teal-dark #54bdd0; secondary: forest-pass #186a4a (+13 more in the sidecar)
Fonts: Schibsted Grotesk (headline, title, subtitle, body, label); JetBrains Mono (mono)
Spacing: xs 6px, sm 10px, md 14px, lg 20px, xl 24px
Radius: sm 6px, md 10px, lg 14px, pill 999px
North Star: "The Cartographic Atlas Plate"
Rules:
- The One-Accent Focus Rule. Reserve Prussian Teal strictly for interactive affordability, selected controls, coordinate chips, and active navigation indicators so high-density 273-guide tables stay calm and scannable.
- The Hairline-or-Shadow Rule. Flat cards and unified atlas rows use a 1px hairline border (`--hairline`) and zero shadow; only top-layer modals, drawers, popovers, and toasts add soft ambient elevation paired with a `0 0 0 1px` shadow-ring edge instead of CSS `border` + `box-...
- The Tabular Coordinate Rule. Apply `font-variant-numeric: tabular-nums` on every domain count, line number, compliance score, benchmark delta, and date milestone so dynamic updates never jitter horizontal alignment.
- The Motion Discipline Rule. UI affordances use short compositor-only ease-out curves (`130ms–220ms cubic-bezier(0.23, 1, 0.32, 1)`) with `active { transform: scale(0.97) }`, hover guards (`@media (hover: hover) and (pointer: fine)`), and `@media (prefers-reduced-motion: re...
Elevation:
- Overlay Ring Edge + Drop: 0 0 0 1px var(--hairline-strong), 0 12px 30px -6px rgba(18, 21, 24, 0.18), 0 3px 8px rgba(18, 21, 24, 0.08)
- Inspector Drawer Sheet: -1px 0 0 var(--hairline-strong), -18px 0 44px rgba(18, 21, 24, 0.22)
Don't:
- Don't combine CSS `border` and wide drop shadows on the same container (use `1px` border flatly on cards, or `0 0 0 1px` shadow-ring + drop shadow on top-layer popovers).
- Don't animate `#cmd-dialog` entrance/exit, use `transition: all`, use `ease-in` / `scale(0)`, or trap `Tab` inside diagnostic code textareas.
- Don't load external CDN fonts, analytics, or stylesheets into `docs/`.
Do:
- Do preserve keyboard focus in place during interactive filtering and toggle updates (patching badges, checkboxes, and disclosure hints without unmounting controls).
- (+2 more)
Map: docs/
Full: .impeccable/design-full.md (read a section when you need its detail)
