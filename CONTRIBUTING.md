# Contributing to Modern DX Guidance

Thank you for helping maintain authoritative, current engineering guidance for modern DXP, composable commerce, and Martech systems.

## Requirements & Standards

1. **Node.js `>= 22.0.0` with Zero External Runtime Dependencies**:
   - All TypeScript under `src/` and `tests/` runs natively via Node.js type stripping (`erasableSyntaxOnly: true` — no `enum`, no parameter properties, no `namespace`).
   - Always use explicit relative `.ts` import specifiers (e.g., `import { readMdgrc } from "../core/mdgrc.ts";`).
2. **Current Official Documentation Only**:
   - Never recommend deprecated APIs or legacy integration patterns as current practice (e.g., legacy Sitecore JSS / Experience Editor chromes for greenfield SitecoreAI, Shopify `checkoutCreate`, Adobe `AppMeasurement.js` / `at.js`, Universal Analytics `UA-`, Consent Mode v1, HubSpot `hapikey`, or Google Content API for Shopping).
3. **Strict Engineering Scope (No Non-Coding MarOps)**:
   - Keep paid media buying, campaign calendars, email copywriting/newsletter creative workflows, and social media tooling out of guidance modules and skill triggers.
4. **Cross-Reference Macros**:
   - In `guides/<category>/<id>.md`, link to sibling guides using `{{ GUIDE_REF('target-id') }}`.
   - In `skills-src/*/SKILL.md` and `references/*.md`, do **not** use `{{ GUIDE_REF(...) }}` macros; keep standalone skill packs self-contained with relative `references/*.md` links.

## Authoring a Guide (`guides/<category>/<id>.md`)

Every guide requires:
- Valid YAML frontmatter (`name`, `description` 40–260 chars, `category`, `guide-type`, `last-verified`, optional `platforms`, `standards`, `previewFeature`).
- Single `# <Title>` heading, concise overview, `## When to Use`, `## Recommended Architecture & Implementation`, `## Anti-Patterns & Deprecated Approaches`, `## Enterprise & Multi-Team Delivery Considerations`, and `## Verification Checklist`.

## Running Checks Before Submitting

```sh
npm run preflight
```

All changes must pass `npm run build`, `npm run validate`, and `npm test` cleanly.
