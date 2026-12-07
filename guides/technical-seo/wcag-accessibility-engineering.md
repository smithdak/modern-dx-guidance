---
name: wcag-accessibility-engineering
description: Engineer Siteimprove-style WCAG 2.2 Level A, AA, and AAA accessibility and digital quality across static source and rendered pages with POUR scoring, broken-link checks, and ARIA.
category: technical-seo
guide-type: discipline
platforms:
  - nextjs
  - react
  - html
  - css
standards:
  - wcag-2-2
  - wai-aria-1-2
  - accname-1-2
previewFeature: false
last-verified: "2026-12"
---

# Siteimprove-Style WCAG 2.2 Accessibility & Digital Quality Engineering

Accessible, high-quality digital experiences require engineering rigor across all four WCAG 2.2 principles—**Perceivable, Operable, Understandable, and Robust (POUR)**—measured consistently across both static source templates and live rendered DOM geometry. Framing accessibility as a deterministic Siteimprove-style conformance workflow (`0–100` accessibility score, Level A / AA / AAA targets, POUR issue breakdown, broken/placeholder link quality checks, and actionable code remediation) prevents keyboard traps, unreadable contrast, tiny touch targets, broken ARIA references, and mobile reflow failures before release.

## When to Use

- Auditing design systems, navigation shells, forms, modals, and data tables against WCAG 2.2 Level A, AA, and AAA with quantitative `0–100` conformance scoring.
- Combining static HTML/JSX/Vue/Svelte/Astro/CSS template checks with rendered CSSOM style resolution, sRGB alpha-composited contrast math, and bounding-box hit-target geometry.
- Catching Siteimprove-style accessibility and link-quality defects early—including dead placeholder links (`href="#"`, `href=""`, `href="javascript:void(0)"`), missing accessible names, `24x24` CSS px target violations (`2.5.8`), obscured focus (`2.4.11`), and mobile reflow overflow (`1.4.10`).
- Enforcing deterministic accessibility and digital quality gates (`modern-dx-guidance wcag-scan`) in CI/CD pipelines alongside {{ GUIDE_REF('site-quality-links-and-seo-qa') }}.

## Recommended Architecture & Implementation

### 1. Perceivable: Text Alternatives, Media, sRGB Contrast & Zoom/Reflow

- **Text Alternatives (`1.1.1` A):** Provide concise descriptive `alt` text on informative `<img>`, `<input type="image">`, and `[role="img"]` elements (never raw filenames like `hero_final_v2.png`); use `alt=""` for purely decorative images. Give informative inline `<svg>` elements a `<title>` or `aria-label` (or `aria-hidden="true"` when decorative).
- **Captions & Audio Control (`1.2.2`, `1.4.2` A):** Include `<track kind="captions" srclang="en" label="English">` on informational `<video>` elements, and never auto-play audio or unmuted video without user controls.
- **sRGB Contrast (`1.4.3` AA / `1.4.6` AAA / `1.4.11` AA):** Maintain at least `4.5:1` contrast for normal text and `3.0:1` for large text (`>= 24px` or `>= 18.66px` bold) at Level AA (`7.0:1` / `4.5:1` at Level AAA), plus `>= 3.0:1` contrast for interactive control borders and focus indicators against adjacent surfaces. Evaluate alpha-composited colors over resolved ancestor backgrounds rather than assuming opaque white.
- **Text Sizing, Zoom & Reflow (`1.4.4`, `1.4.10` AA):** Keep `<meta name="viewport" content="width=device-width, initial-scale=1">` free of `user-scalable=no` or `maximum-scale=1`, avoid sub-`10px` body copy or fixed-height `overflow: hidden` text clipping, and ensure `0px` horizontal overflow (`scrollWidth <= innerWidth`) at `390px` mobile viewports.

```css
/* Avoid: failing contrast, clipped text, and suppressed focus ring */
.btn-bad {
  color: #999999;
  background: #ffffff;
  font-size: 9px;
  height: 20px;
  overflow: hidden;
}
.btn-bad:focus {
  outline: none;
}

/* Prefer: >= 4.5:1 sRGB contrast, >= 24px hit target, and visible focus ring */
.btn-good {
  color: #18181b;
  background: #ffffff;
  border: 1px solid #52525b; /* >= 3.0:1 UI component contrast */
  font-size: 0.9375rem;
  min-height: 24px;
  min-width: 24px;
  padding: 8px 14px;
}
.btn-good:focus-visible {
  outline: 2px solid #0b5fff;
  outline-offset: 2px;
}
```

### 2. Operable: Keyboard Access, Focus Visibility, 24px Targets & Reduced Motion

- **Keyboard & Focus Order (`2.1.1`, `2.4.3` A):** Use native `<button type="button">` and `<a href="...">` elements rather than clickable `<div>`/`<span>` wrappers (`onClick` without `role`, `tabIndex="0"`, and `onKeyDown`). Avoid positive `tabindex="1"` values that scramble natural DOM tab order.
- **Bypass Blocks & Page Title (`2.4.1`, `2.4.2` A):** Include a skip link (`<a href="#main-content" class="skip-link">Skip to main content</a>`) targeting `<main id="main-content">`, and set a descriptive `<title>`.
- **Focus Visible & Not Obscured (`2.4.7`, `2.4.11` AA):** Never remove `outline` without providing a replacement `:focus-visible` indicator, and add `scroll-margin-top` to anchored headings/targets when sticky headers are present.
- **WCAG 2.2 Target Size Minimum (`2.5.8` AA):** Ensure interactive controls measure at least `24x24` CSS px. When wrapping a compact checkbox or radio inside an enclosing `<label>` (or pairing via `for`/`htmlFor`), size the interactive `<label>` hit area to `>= 24x24` CSS px; inline prose links inside `<p>`/`<li>` text remain exempt under SC 2.5.8.
- **Reduced Motion (`2.3.3` AAA):** Guard CSS `@keyframes`, transitions, and `scroll-behavior: smooth` with `@media (prefers-reduced-motion: reduce)`.

```tsx
// Avoid: non-semantic clickable div and undersized standalone icon button
export function BadAction({ onOpen }: { onOpen: () => void }) {
  return (
    <div onClick={onOpen} className="w-4 h-4">
      <svg viewBox="0 0 16 16"><path d="M2 2h12v12H2z" /></svg>
    </div>
  );
}

// Prefer: native button, >= 24x24 target, accessible name, and decorative SVG
export function GoodAction({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open filter panel"
      className="min-w-6 min-h-6 inline-flex items-center justify-center"
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
        <path d="M2 2h12v12H2z" />
      </svg>
    </button>
  );
}
```

### 3. Understandable: Language, Form Labels, Headings, Link Quality & Autocomplete

- **Page Language (`3.1.1` A):** Declare a valid BCP-47 language attribute on the root element (`<html lang="en">`).
- **Form Labels (`1.3.1`, `3.3.2`, `4.1.2` A):** Associate every visible `<input>`, `<select>`, and `<textarea>` with a programmatic `<label htmlFor="...">`, an enclosing `<label>`, `aria-label`, or `aria-labelledby`. Never rely on `placeholder` alone as a field label.
- **Heading Hierarchy (`1.3.1`, `2.4.6` A/AA):** Maintain a single `<h1>` and sequential heading levels (`<h1>` -> `<h2>` -> `<h3>`) without empty headings or skipped levels.
- **Link Quality, Broken Anchors & Accessible Names (`2.4.4`, `4.1.2` A):** Ensure every `<button>` and `<a href>` resolves a non-empty, meaningful AccName 1.2 string (avoid generic `"Click here"` or `"Read more"` unless supplemented with `aria-label` or `aria-describedby`). Eliminate broken or placeholder link targets (`href="#"`, `href=""`, `href="javascript:void(0)"` without `role="button"`) by converting in-page triggers to `<button type="button">` or linking to real routes and valid `#section-id` targets.
- **Identify Input Purpose (`1.3.5` AA):** Add standard `autoComplete` tokens (`email`, `tel`, `given-name`, `family-name`, `postal-code`) on personal-data inputs.

```tsx
// Avoid: dead placeholder link and placeholder-only input
<a href="#">Subscribe</a>
<input type="email" placeholder="Email address" />

// Prefer: semantic button/real link, explicit label, target size, and autocomplete token
<label htmlFor="newsletter-email" className="inline-flex flex-col gap-1">
  <span>Email address</span>
  <input
    id="newsletter-email"
    type="email"
    autoComplete="email"
    required
    className="min-h-10 px-3"
  />
</label>
```

### 4. Robust: Landmarks, Valid ARIA, IDREFs, Unique IDs & Data Tables

- **Landmarks (`1.3.1` A):** Wrap primary page content in a single `<main>` landmark, and distinguish multiple `<nav>` regions with unique `aria-label` attributes (`aria-label="Primary navigation"`, `aria-label="Footer navigation"`).
- **Valid ARIA Roles, States & IDREFs (`4.1.2` A):** Use valid WAI-ARIA 1.2 roles and supply required state attributes (`role="checkbox"` -> `aria-checked`, `role="slider"` -> `aria-valuenow`). Verify every `aria-labelledby`, `aria-describedby`, and `for`/`htmlFor` IDREF points to an existing DOM ID, and never place `aria-hidden="true"` on or around focusable controls. Exclude genuinely hidden subtrees (`display: none`, `visibility: hidden`, `[hidden]`, `[inert]`, or closed drawers) from interactive target-size and contrast failures until revealed.
- **Unique IDs & Data Tables (`4.1.1`, `1.3.1` A):** Prevent duplicate static `id` attributes across components (use React `useId()` for repeatable cards), and include semantic `<th>` headers (`scope="col"` / `scope="row"`) on data `<table>` elements (use `role="presentation"` only if a layout table is unavoidable).

### 5. Dual Static + Rendered Evaluation & `0–100` Conformance Scoring

Combine two complementary layers so regressions are caught both in source PRs and in live browser layout:

1. **Static + Offline CSSOM/DOM Evaluation (`--mode all --no-browser`):** Tokenizes HTML, JSX/TSX, Vue, Svelte, Astro, and linked CSS files (`var(--...)` custom properties, inline styles, media queries, AccName 1.2, IDREFs) deterministically without external browser binaries.
2. **Rendered Browser CDP Evaluation (`--mode rendered --browser`):** Evaluates served pages across **desktop (`1280x800`)** and **mobile (`390x844`)** viewports using real `getComputedStyle()` contrast, `getBoundingClientRect()` `24x24` px target sizes, `:focus-visible` indicator checks, `naturalWidth === 0` broken images, and `scrollWidth > innerWidth` horizontal overflow.
3. **Siteimprove-Style `0–100` Scoring & Actionable Remediation:** Weight errors, warnings, and notes into a transparent `0–100` score and letter grade grouped by **POUR** principle, surfacing selector paths, contrast ratios (for example `2.84:1 < 4.5:1`), and exact code fixes.

## Anti-Patterns & Deprecated Approaches

- **Disabling Pinch-Zoom in `<meta name="viewport">`:** Setting `user-scalable=no` or `maximum-scale=1` blocks low-vision users from zooming to 200%+ and fails WCAG `1.4.4`.
- **Relying on Third-Party Accessibility Overlays as a Compliance Fix:** Overlays cannot repair broken DOM semantics, missing `<label>` associations, contrast ratios, or keyboard focus traps in underlying templates.
- **Shipping Dead `href="#"` or `javascript:void(0)` Anchors as UI Triggers:** Fails Siteimprove-style link quality and WCAG `2.4.4`/`4.1.2` expectations; use `<button type="button">` for actions and valid destinations for links.
- **Adding `aria-hidden="true"` to Active Interactive Wrappers:** Hides focusable controls from assistive technology while leaving them in the keyboard tab order, creating severe focus confusion.
- **Using Clickable `<div>` Elements Without Role, `tabIndex`, and Key Handlers:** Completely locks out keyboard-only and switch-device users.

## Enterprise & Multi-Team Delivery Considerations

- **Unified Accessibility & Digital Quality Gate:** Run `modern-dx-guidance wcag-scan --level aa --viewport both --format sarif --fail-on-findings` in CI/CD pipelines alongside static link/metadata QA ({{ GUIDE_REF('site-quality-links-and-seo-qa') }}), Snyk-style security scans ({{ GUIDE_REF('frontend-security-and-csp') }}), and release-candidate gates ({{ GUIDE_REF('qa-release-management-and-cutover') }}).
- **Level AA Default with Level AAA Targets:** Enforce WCAG 2.2 Level AA (`--level aa`) as the baseline release blocker across all templates while tracking Level AAA goals (`7.0:1` enhanced contrast and `prefers-reduced-motion` guards) via `--level aaa`.
- **Manual Screen-Reader & Keyboard Sign-Off:** Pair automated static + rendered WCAG 2.2 scoring with keyboard-only smoke testing (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`) and NVDA/VoiceOver checks on checkout, navigation drawers, and search dialogs.

## Verification Checklist

- [ ] Informative `<img>`, `[role="img"]`, and non-hidden `<svg>` elements have descriptive accessible names; decorative assets use `alt=""` or `aria-hidden="true"`.
- [ ] Text meets `>= 4.5:1` (`>= 3.0:1` large) sRGB contrast at AA (`7.0:1` / `4.5:1` at AAA), UI borders/focus rings meet `>= 3.0:1`, pinch-zoom is enabled, and mobile viewports maintain `0px` horizontal overflow.
- [ ] All interactive controls are keyboard reachable in natural DOM order, preserve high-contrast `:focus-visible` outlines, and meet `>= 24x24` CSS px target size (or enclosing `<label>` size).
- [ ] Animations and smooth scrolling respect `@media (prefers-reduced-motion: reduce)`.
- [ ] Every form input has an explicit programmatic label and appropriate `autoComplete` token, headings follow sequential order from one `<h1>`, and links/buttons have descriptive accessible names without `href="#"`/`href=""`/`javascript:void(0)` placeholders.
- [ ] Landmarks, ARIA roles/states, IDREFs, unique DOM IDs, and data-table `<th>` headers validate cleanly across static source and rendered desktop/mobile audits (`wcag-scan`).
