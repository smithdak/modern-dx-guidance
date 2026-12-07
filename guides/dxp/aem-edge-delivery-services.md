---
name: aem-edge-delivery-services
description: Develop high-performance AEM Edge Delivery Services blocks using decorate lifecycles, eager/lazy/delayed orchestration, RUM, and Universal Editor.
category: dxp
guide-type: platform
platforms:
  - aem-eds
  - aem-universal-editor
standards:
  - core-web-vitals
  - web-components
  - semantic-html
previewFeature: false
last-verified: "2026-12"
---

# AEM Edge Delivery Services (EDS)

Adobe Experience Manager (AEM) Edge Delivery Services (EDS) flips traditional enterprise CMS delivery on its head: instead of rendering heavy server-side Sling/HTL templates or shipping monolithic client-side React SPAs, EDS delivers semantic HTML from the CDN edge and progressively enhances blocks using zero-build, vanilla ES modules. Disciplined EDS implementations consistently achieve 99–100 Lighthouse scores and sub-second LCP—provided engineering teams respect the **`decorate` lifecycle** and **Eager / Lazy / Delayed (E-L-D)** execution phases.

## When to Use

- Building marketing sites, editorial hubs, or composable commerce storefronts (paired with {{ GUIDE_REF('adobe-commerce-dropins-mesh') }}) on AEM Edge Delivery Services.
- Authoring via Document-Based Authoring (Google Docs / Microsoft Word / `da.live`) or WYSIWYG **AEM Universal Editor** backed by AEMaaCS.
- Migrating slow legacy AEM 6.5 / AEMaaCS Sling+ClientLib sites onto Edge Delivery Services for Core Web Vitals recovery.
- Implementing Real User Monitoring (`sampleRUM`) and strict phased script execution to protect LCP and INP.

## Recommended Architecture & Implementation

### 1. Strict Three-Phase Orchestration (`loadEager`, `loadLazy`, `loadDelayed`)

In `scripts/scripts.js`, enforce the E-L-D waterfall discipline:
1. **`loadEager(doc)`**: Decorate the main DOM, load `styles/styles.css`, decorate and render only the **first visible section** (`lcpCandidates`), and await `waitForFirstImage(main)` so the LCP element paints immediately.
2. **`loadLazy(doc)`**: Load the header, footer, remaining below-the-fold sections/blocks, `styles/lazy-styles.css`, and initialize `sampleRUM('lazy')`.
3. **`loadDelayed()`**: Schedule via `window.setTimeout(..., 3000)` to load `scripts/delayed.js` for non-critical Martech/consent-gated embeds so third-party scripts never compete with LCP or INP.

```javascript
// scripts/scripts.js
import {
  loadHeader,
  loadFooter,
  decorateButtons,
  decorateIcons,
  decorateSections,
  decorateBlocks,
  decorateTemplateAndTheme,
  waitForFirstImage,
  loadSection,
  loadSections,
  loadCSS,
  sampleRUM,
} from "./aem.js";

export function decorateMain(main) {
  decorateButtons(main);
  decorateIcons(main);
  decorateSections(main);
  decorateBlocks(main);
}

async function loadEager(doc) {
  document.documentElement.lang = "en";
  decorateTemplateAndTheme();
  const main = doc.querySelector("main");
  if (main) {
    decorateMain(main);
    document.body.classList.add("appear");
    await loadSection(main.querySelector(".section"), waitForFirstImage);
  }
  sampleRUM.enhance();
}

async function loadLazy(doc) {
  const main = doc.querySelector("main");
  await loadSections(main);

  const { hash } = window.location;
  const element = hash ? doc.getElementById(hash.substring(1)) : false;
  if (hash && element) element.scrollIntoView();

  loadHeader(doc.querySelector("header"));
  loadFooter(doc.querySelector("footer"));
  loadCSS(`${window.hlx.codeBasePath}/styles/lazy-styles.css`);
  sampleRUM("lazy");
}

function loadDelayed() {
  window.setTimeout(() => import("./delayed.js"), 3000);
}

export async function loadPage() {
  await loadEager(document);
  await loadLazy(document);
  loadDelayed();
}

loadPage();
```

### 2. Block `decorate(block)` Contract & Universal Editor Instrumentation

Every block lives at `blocks/<block-name>/<block-name>.js` and `<block-name>.css` and exports a single `default async function decorate(block)`. Parse semantic table rows authored in docs/Universal Editor, preserve `data-aue-*` Universal Editor instrumentation attributes when moving or wrapping elements (`moveInstrumentation`), and avoid external bundler bloat.

```javascript
// blocks/promo-cards/promo-cards.js
import { createOptimizedPicture } from "../../scripts/aem.js";
import { moveInstrumentation } from "../../scripts/scripts.js";

export default function decorate(block) {
  const ul = document.createElement("ul");
  ul.className = "promo-cards-grid";

  [...block.children].forEach((row) => {
    const li = document.createElement("li");
    moveInstrumentation(row, li);

    while (row.firstElementChild) {
      li.append(row.firstElementChild);
    }

    [...li.children].forEach((div) => {
      if (div.children.length === 1 && div.querySelector("picture")) {
        div.className = "promo-cards-media";
      } else {
        div.className = "promo-cards-body";
      }
    });

    ul.append(li);
  });

  ul.querySelectorAll("picture > img").forEach((img) => {
    const optimizedPic = createOptimizedPicture(img.src, img.alt, false, [{ width: "750" }]);
    moveInstrumentation(img, optimizedPic.querySelector("img"));
    img.closest("picture").replaceWith(optimizedPic);
  });

  block.replaceChildren(ul);
}
```

### 3. Universal Editor Model Definition (`component-models.json`)

When using AEM Universal Editor instead of plain document authoring, define block schemas in `component-models.json` and `component-definition.json` so authors get structured property panels while keeping edge HTML clean and semantic.

## Anti-Patterns & Deprecated Approaches

- **Dropping a React/Angular SPA bundler (`webpack`, `vite` monolith) into EDS `scripts/`:** Bundling large framework runtimes for static editorial blocks destroys EDS's zero-build sub-second LCP advantage; reserve framework islands strictly for complex interactive commerce flows via `@dropins/*` (see {{ GUIDE_REF('adobe-commerce-dropins-mesh') }}).
- **Loading analytics, chat widgets, or CMP heavy bundles inside `loadEager`:** Any non-critical third-party script before `waitForFirstImage` delays `document.body.classList.add('appear')` and hurts LCP/TBT.
- **Rebuilding DOM nodes from `.textContent` and discarding original elements in Universal Editor blocks:** Deleting original elements strips `data-aue-resource` / `data-aue-prop` attributes, breaking inline editing; always transfer attributes with `moveInstrumentation(from, to)`.
- **Importing traditional AEM ClientLibs or Sling/HTL component patterns:** EDS uses native ESM imports, per-block CSS loaded on demand by `loadCSS`, and edge content bus (`helix-query.yaml` / `fstab.yaml` or Universal Editor).

## Enterprise & Multi-Team Delivery Considerations

- **Edge Content Sync & Bulk Metadata:** Manage redirects (`redirects.xlsx`/sheet), `placeholders.xlsx` localization strings, and `metadata` sheets cleanly per site/locale path (`/us/en/`, `/de/de/`).
- **AEM Sidekick & Preview/Publish Workflow:** Separate `*.aem.page` (preview) from `*.aem.live` (production CDN) and route custom domain edge workers (Cloudflare/Fastly/Akamai) cleanly with surrogate-key cache invalidation.
- **Core Web Vitals & RUM Alerts:** Monitor EDS built-in `sampleRUM` checkpoints (`top`, `lazy`, `cwv`) alongside {{ GUIDE_REF('analytics') }} telemetry to catch LCP or CLS regressions immediately per block PR.
- **Consent Gating in `delayed.js`:** Ensure marketing pixels loaded in `delayed.js` respect {{ GUIDE_REF('cmp-tcf-gpp-implementation') }} and {{ GUIDE_REF('google-consent-mode-v2') }} rather than firing unconditionally after the 3-second timer.

## Verification Checklist

- [ ] `loadEager` loads only critical CSS and the first section before calling `waitForFirstImage`; secondary blocks run in `loadLazy`.
- [ ] All non-essential Martech/analytics initializations run in `scripts/delayed.js` (or after consent + idle) with zero render-blocking `<script>` tags in `<head>`.
- [ ] Universal Editor blocks preserve `data-aue-*` attributes via `moveInstrumentation` and define valid `component-models.json` entries.
- [ ] Images inside blocks use `createOptimizedPicture` with explicit width breakpoints and `loading="eager"` restricted strictly to the LCP candidate.
- [ ] Lighthouse mobile Performance score `>= 95` with `LCP <= 2.5s`, `CLS <= 0.05`, and `INP <= 200ms` verified on preview URLs (`*.aem.page`).
