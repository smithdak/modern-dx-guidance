# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

1. **Primary — Technical Practitioners (Operate + Read + fast Persuade entry):**
   - Staff/Principal DX and Frontend Architects, Solutions Architects, Agency Tech Leads, DevSecOps Engineers, and Accessibility/QA Engineers delivering modern digital and agentic experiences across small-to-large multi-team engagements.
   - Core stack focus: composable DXP (SitecoreAI Content SDK, Optimizely CMS SaaS/Graph, AEM EDS, Contentful, Sanity), composable commerce (Shopify Hydrogen/Functions, commercetools, Adobe Commerce, OrderCloud), privacy-first Martech (GA4, sGTM, Consent Mode v2, Segment, Adobe AEP `alloy.js`, Optimizely ODP), and frontier web/agentic engineering.
   - Jobs-to-be-done: land directly in a workstation on `1440px+` displays and mobile quick-reference screens, search and read across all 273 offline guides (59 DX guides + 214 vendored Google `modern-web-guidance` guides), run line-numbered deterministic code and WCAG 2.2 checks with click-to-jump finding inspection, and share deep-linkable URLs in Slack, PRs, and client architecture docs.
2. **Secondary — Consulting, Governance & Privacy Stakeholders:**
   - Agency Pre-Sales/Practice Leads, Digital Strategists, and Legal/DPO reviewers operating the **2027 GA4 -> Google Ads & sGTM IP Readiness Studio** (June 15, 2026; Aug 3, 2026; Jan 11, 2027; Feb 1, 2027 milestones, role checklists, and Markdown client brief export) and evaluating the **13 calibrated `0% -> 100%` agent benchmarks**.
3. **AI Coding-Agent Builders (AX):**
   - Engineers configuring offline agent skills across **10 coding-agent ecosystems**, `.mdgrc` delivery profiles (`standard`, `composable`, `enterprise`), `doctor`, SARIF CI gates, and `llms.txt`.

## Product Purpose

Modern DX Guidance is an offline-first engineering guidance corpus, deterministic legacy/security/site-quality scanner, WCAG 2.2 accessibility studio, 2027 privacy-readiness workbench, and multi-agent skill suite whose browser workbench lives in `docs/` (deployed as a zero-build static web app on GitHub Pages).

Success means a practitioner reaches guides or interactive studios in viewport 1 without wading through brochure chrome, searches all 273 guides and 72 automated rules instantaneously via keyboard (`Cmd/Ctrl+K`), inspects line-numbered findings with zero keyboard focus loss, exports client-ready readiness briefs, and reloads or shares exact workspace URLs reliably even on constrained mobile networks.

## Positioning

A zero-dependency, offline-first, open-source-neutral digital and agentic engineering suite that unites 59 authoritative DX/commerce/Martech/agentic guides, all 214 vendored Google `modern-web-guidance` guides (including `prompt-api` surfaced with a `Preview` tag so UI totals match `UPSTREAM.json`), 50 deterministic security/DX/site-quality checks, 22 Frontier WCAG 2.2 A/AA/AAA checks (Mode A pure-TS CSSOM+DOM+AccName 1.2 + sandboxed live preview), the 2027 GA4 -> Google Ads & sGTM IP Readiness Studio, and 13 calibrated agent benchmarks across 10 coding-agent ecosystems — while dogfooding modern web standards directly in its own web application.

## Operating Context

- Daily reference and diagnostic work on `1440px+` desktop monitors plus field checks on `1024px`, `390px`, and `320px` viewports.
- Keyboard-heavy navigation (`Cmd/Ctrl+K`, `Tab`/`Shift+Tab`, `Esc`, arrow keys) alongside touch and pointer workflows.
- Interactive code pasting, live finding triage, preset switching, sandboxed WCAG preview inspection, Markdown brief export, and CLI/agent skill copy-paste.
- Deep-link sharing into Slack threads, GitHub pull requests, SOWs, and client discovery reviews.

## Capabilities and Constraints

- **Zero-build static GitHub Pages (`docs/`):** Vanilla HTML, CSS, and browser ES modules; zero npm runtime dependencies (`"dependencies"` empty in `package.json`).
- **Offline and zero-CDN:** Self-hosted `.woff2` fonts in `docs/fonts/` (`Schibsted Grotesk`, `JetBrains Mono`); zero external CDN `<script>` or stylesheet `<link>` URLs.
- **Zero unsafe DOM sinks:** Never use `innerHTML`, `outerHTML`, or `document.write` in `docs/*.js`; build DOM via `createElement`, `textContent`, and `replaceChildren()`.
- **Iframe security:** The WCAG live preview iframe must never enable `allow-scripts` in its `sandbox` attribute.
- **Generated-file boundaries:** Never hand-edit `skills/` or generated `docs/` outputs (`docs/data.json`, `docs/legacy-rules.js`, `docs/security-siteimprove-rules.js`, `docs/wcag-*.js`); update `src/build/build-docs.ts` and rebuild with `npm run build:docs`.
- **Lean editorial budgets:** `docs/styles.css <= 1600` lines and `docs/app.js <= 1800` lines (cohesive ES modules under `docs/` permitted).
- **SEO, AI discovery & neutrality:** Preserve valid `<title>` (30-75 chars), `<meta name="description">` (100-185 chars), `<link rel="canonical">`, complete OG/Twitter metadata, valid JSON-LD `SoftwareApplication`, single `<h1>`, `docs/robots.txt`, `docs/sitemap.xml`, `docs/llms.txt`, and 100% open-source neutrality (zero company/employer/personal path leaks).
- **Confirmed Phase 1 scoping choices:**
  - Workstation-first above-the-fold entry: compact top bar + slim inline intro strip (`<= 140px`) so the active workspace starts in viewport 1 on desktop and mobile.
  - Index all 214 vendored `modern-web-guidance` `.md` files in a lazy-loaded web-guides catalog (`prompt-api.md` tagged `Preview`) so every counter matches `UPSTREAM.json` (`214`).

## Brand Commitments

- **Product name:** Modern DX Guidance.
- **Positioning line:** Delivering modern digital and agentic experiences across small-to-large multi-team engagements.
- **Voice & copy:** Authoritative, practitioner-grade, concise, zero generic SaaS hype, zero em-dash saturation.
- **Visual binding direction from user:** Editorial Precision + Calibrated Studio Surfaces — cool mineral drafting paper light mode (#F4F6F8) paired with crisp graphite/ink dark mode and restrained domain-coded accents (replacing the generic centered monochrome SaaS look).
- **Existing assets:** `assets/logo.{svg,png}`, `assets/social-preview.{svg,png}`, `docs/favicon.svg`, and self-hosted `docs/fonts/` (`Schibsted Grotesk`, `JetBrains Mono`).

## Evidence on Hand

- `guides/`: 59 authored Markdown guides across 11 categories.
- `vendor/modern-web-guidance/`: 214 vendored upstream web guidance Markdown files (`UPSTREAM.json` v1.0.3).
- `src/legacy-scan/`: 50 deterministic rules (27 DXP/Martech, 16 Snyk-style CWE/OWASP security, 7 site-quality/SEO).
- `src/wcag-scan/`: 22 Frontier WCAG 2.2 A/AA/AAA rules across POUR.
- `evals/`: 13 calibrated `0% -> 100%` agent benchmarks.
- `skills-src/` + `guides/modern-dx-guidance/`: 6 skill packs packaged across 10 coding-agent ecosystems.
- Real regulatory dates in `docs/ip-readiness.js` (June 15, 2026; Aug 3, 2026; Jan 11, 2027; Feb 1, 2027).
- **Absences not to fabricate:** No invented customer logos, testimonials, commercial pricing tiers, or synthetic benchmark claims.

## Product Principles

1. **Workstation over brochure:** Guides and live diagnostic studios lead viewport 1 across desktop and mobile.
2. **Practice the platform we teach:** Dogfood Google's `modern-web-guidance` native primitives (`<dialog>`, `[popover]`, `light-dark()`, `<meta name="color-scheme">`, CSS Anchor Positioning with `@supports` fallbacks) and Emil Kowalski tactile/instant interaction restraint (`0ms` on high-frequency keyboard actions, `< 300ms` compositor-only ease-out overlays).
3. **Never break keyboard flow:** Patch interactive DOM controls in place, transfer focus intentionally across workspace jumps, and keep modals natively inert.
4. **Every view is linkable:** Bidirectional URL state sync across workspace tabs, filters, drawers, and scanner presets.
5. **Fast offline first paint:** Lazy-load heavy studio engines and split boot payloads so guides render fast even on Fast 3G.

## Accessibility & Inclusion

- Zero WCAG 2.2 Level AA errors/warnings in `modern-dx wcag-scan docs/index.html --mode rendered --level aa`.
- Lighthouse accessibility score `>= 98-100` with zero unweighted SC 2.5.3 Label in Name or ARIA landmark/role failures.
- WCAG 2.4.11 Focus Not Obscured (`scroll-padding-top` and panel `scroll-margin-top`).
- Touch and pointer targets `>= 24x24px` (fine pointer) and `>= 44x44px` (`pointer: coarse`), including wrapped checkbox labels.
- Scoped `prefers-reduced-motion` (remove movement/translation, keep calm opacity/color state transitions) and zero-FOUC light/dark persistence synced to `<meta name="color-scheme">` and `<meta name="theme-color">`.
