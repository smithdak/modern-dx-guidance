---
name: agentic-discovery-and-llms-txt
description: Configure edge-generated llms.txt manifests, agentic discovery endpoints, AI crawler governance in robots.txt, Markdown content negotiation, and Schema.org structured data parity.
category: technical-seo
guide-type: pattern
platforms:
  - nextjs
  - cloudflare
  - vercel
standards:
  - llms-txt
  - robots-txt
  - schema-org
previewFeature: false
last-verified: "2026-12"
---

# Agentic Discovery, `llms.txt`, and AI Crawler Governance

AI assistants, retrieval-augmented search engines, and coding agents increasingly discover documentation, product catalogs, and merchant policies directly from web origins. Serving multi-megabyte hydrated HTML full of navigation chrome wastes agent context tokens, while misconfigured `robots.txt` rules or divergent agent-only endpoints risk accidental model-training exposure, PII leaks, or search-engine cloaking penalties. This pattern covers edge-generated `/llms.txt` manifests, differentiated AI crawler governance, safe Markdown content negotiation, and strict Schema.org JSON-LD parity.

## When to Use

- Publishing a dynamic `/llms.txt` (and optional `/llms-full.txt`) index backed by headless CMS or commerce catalog cache tags.
- Separating model-training crawler restrictions from live user-initiated retrieval/citation agents in edge `robots.txt`.
- Implementing `Accept: text/markdown` content negotiation on documentation, editorial, and product routes without breaking CDN caching or creating cloaking drift.
- Protecting checkout, cart, account, and draft-preview routes from AI crawler indexing or Markdown negotiation leakage.

## Recommended Architecture & Implementation

### 1. Edge-Generated `/llms.txt` Backed by CMS/Catalog Cache Tags

Follow the `llms.txt` specification strictly—single `# H1` site/brand title, one-sentence `> blockquote` summary, and categorized `## H2` Markdown link lists pointing to clean canonical or `.md` documentation/catalog endpoints. Back the route handler with deterministic CDN caching and webhook tag revalidation instead of regenerating static files on every deploy.

```typescript
// app/llms.txt/route.ts
import { NextResponse } from "next/server";

export interface LlmsEntry {
  section: string;
  title: string;
  url: string;
  summary: string;
}

export function renderLlmsTxt(params: {
  siteName: string;
  siteSummary: string;
  entries: readonly LlmsEntry[];
}): string {
  const sections = new Map<string, LlmsEntry[]>();
  for (const entry of params.entries) {
    const list = sections.get(entry.section) ?? [];
    list.push(entry);
    sections.set(entry.section, list);
  }

  const lines: string[] = [
    `# ${params.siteName}`,
    "",
    `> ${params.siteSummary}`,
    "",
  ];

  for (const [section, items] of sections.entries()) {
    lines.push(`## ${section}`);
    for (const item of items) {
      lines.push(`- [${item.title}](${item.url}): ${item.summary}`);
    }
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

export async function GET() {
  // Fetch published, public-only entries tagged for CMS/catalog webhook revalidation
  const entries = await fetchPublicLlmsEntries({
    next: { tags: ["llms-txt", "cms:published"] },
  });

  const body = renderLlmsTxt({
    siteName: "Example Composable Commerce",
    siteSummary: "Official product specifications, developer documentation, shipping policies, and return terms.",
    entries,
  });

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      "X-Robots-Tag": "noindex", // Keep /llms.txt for agents without competing in HTML SERPs
    },
  });
}

declare function fetchPublicLlmsEntries(opts: {
  next: { tags: string[] };
}): Promise<LlmsEntry[]>;
```

### 2. Differentiated AI Crawler Governance in `robots.txt` & Protected Routes

Treat `llms.txt` strictly as a discovery map—never as a permission boundary. Enforce crawl permissions in `robots.txt` (see {{ GUIDE_REF('sitemaps-robots-hreflang-canonicals') }}) and HTTP edge auth/headers, distinguishing bulk model-training user-agents from live citation/retrieval agents when required by legal/IP policy while always blocking PII, cart, checkout, and preview paths.

```typescript
// lib/seo/ai-robots-policy.ts
export interface AiRobotsPolicyOptions {
  host: string;
  isProduction: boolean;
  allowModelTraining: boolean;
}

const TRAINING_BOTS = ["GPTBot", "Google-Extended", "CCBot", "anthropic-ai", "Bytespider"] as const;
const LIVE_RETRIEVAL_BOTS = ["OAI-SearchBot", "PerplexityBot", "ChatGPT-User", "Claude-SearchBot"] as const;
const PRIVATE_DISALLOWS = [
  "Disallow: /api/",
  "Disallow: /checkout",
  "Disallow: /cart",
  "Disallow: /account",
  "Disallow: /orders",
  "Disallow: /preview",
] as const;

export function buildAiAwareRobotsTxt(opts: AiRobotsPolicyOptions): string {
  if (!opts.isProduction) {
    return ["User-agent: *", "Disallow: /"].join("\n") + "\n";
  }

  const lines: string[] = [
    "User-agent: *",
    "Allow: /",
    ...PRIVATE_DISALLOWS,
    "Disallow: /*?*sort=",
    "Disallow: /*?*filter=",
    "",
  ];

  if (!opts.allowModelTraining) {
    for (const bot of TRAINING_BOTS) {
      lines.push(`User-agent: ${bot}`, "Disallow: /", "");
    }
  }

  for (const bot of LIVE_RETRIEVAL_BOTS) {
    lines.push(`User-agent: ${bot}`, "Allow: /", ...PRIVATE_DISALLOWS, "");
  }

  lines.push(`Sitemap: https://${opts.host}/sitemap.xml`);
  return `${lines.join("\n")}\n`;
}
```

### 3. Markdown Content Negotiation with Strict Schema.org SSR Parity

If serving clean Markdown to agents via `Accept: text/markdown`, derive both the SSR HTML (including Schema.org JSON-LD from {{ GUIDE_REF('structured-data-json-ld') }}) and the negotiated Markdown from the **exact same canonical domain record**. Always emit `Vary: Accept` so CDN caches never serve Markdown to browser visitors or HTML to Markdown clients, and hard-block Markdown negotiation on authenticated, cart, or checkout routes.

```typescript
// lib/seo/markdown-negotiation.ts
export interface CanonicalProductFactSheet {
  canonicalUrl: string;
  sku: string;
  name: string;
  brand: string;
  price: number;
  currency: string;
  availability: "InStock" | "OutOfStock" | "PreOrder";
  summaryMarkdown: string;
}

const SENSITIVE_PATH_PREFIXES = ["/api", "/checkout", "/cart", "/account", "/orders", "/preview"];

export function shouldServeMarkdown(pathname: string, acceptHeader: string | null): boolean {
  if (SENSITIVE_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return false;
  }
  if (!acceptHeader) return false;
  return acceptHeader
    .split(",")
    .map((part) => part.trim().split(";")[0]?.toLowerCase())
    .includes("text/markdown");
}

export function renderProductFactSheetMarkdown(product: CanonicalProductFactSheet): string {
  // Exact parity with SSR HTML and Schema.org Product/Offer JSON-LD—zero cloaking
  return [
    `# ${product.name}`,
    "",
    `- Canonical: ${product.canonicalUrl}`,
    `- Brand: ${product.brand}`,
    `- SKU: ${product.sku}`,
    `- Price: ${product.price.toFixed(2)} ${product.currency}`,
    `- Availability: ${product.availability}`,
    "",
    product.summaryMarkdown.trim(),
    "",
  ].join("\n");
}
```

For transactional agent workflows (cart actions, authenticated order lookup, or inventory reservations), route agents through authenticated APIs or {{ GUIDE_REF('mcp-and-agentic-tool-boundaries') }} rather than scraping or HTML/Markdown negotiation, and coordinate global crawl health with {{ GUIDE_REF('technical-seo') }}.

## Anti-Patterns & Deprecated Approaches

- **Using `llms.txt` as an Access-Control Mechanism:** Listing or omitting URLs in `/llms.txt` does not block crawlers or protect private endpoints; enforce `robots.txt`, WAF rules, and server auth checks.
- **Serving Divergent Prices or Claims to AI Agents vs. Human Browsers:** Returning promotional copy, hidden keywords, or different pricing in Markdown responses than in SSR HTML and JSON-LD triggers search-engine cloaking penalties and merchant feed disapprovals.
- **Negotiating `text/markdown` Without `Vary: Accept`:** Omitting `Vary: Accept` poisons shared CDN cache keys, causing human shoppers to receive raw Markdown text or crawlers to receive cached HTML.
- **Exposing Unpublished CMS Drafts or Customer PII in `/llms.txt` or `.md` Endpoints:** Failing to filter out draft/private entries or sensitive path prefixes leaks pre-launch products and user account data.

## Enterprise & Multi-Team Delivery Considerations

- **Multi-Brand & Multi-Locale Scoping:** Generate `/llms.txt` per tenant hostname and primary language so `www.brand-a.com/llms.txt` never leaks URLs from `www.brand-b.com`.
- **Token & Size Discipline:** Keep `/llms.txt` concise (`< 50 KB`) as a curated index of canonical resources rather than dumping 100,000 SKUs inline; link paginated or category-scoped `.md` feeds when catalogs are large.
- **WAF & Bot-Management Coordination:** Align `robots.txt` bot allowances with CDN/WAF bot-management rules so permitted live retrieval agents (`OAI-SearchBot`, `PerplexityBot`) are not accidentally blocked by aggressive challenge pages while abusive scrapers remain rate-limited.
- **Automated Parity Tests in CI:** Run Playwright/HTTP integration checks asserting that negotiated `text/markdown` responses match SSR `<script type="application/ld+json">` price, SKU, availability, and canonical URL values.

## Verification Checklist

- [ ] `GET /llms.txt` returns `200 OK` with `Content-Type: text/markdown; charset=utf-8`, valid `llms.txt` structure (`#`, `>`, `##`), and CDN cache tags invalidated on CMS/catalog publish.
- [ ] Production `/robots.txt` explicitly governs training vs. live retrieval bots and disallows `/api/`, `/cart`, `/checkout`, `/account`, and `/preview`; non-production environments disallow all crawlers.
- [ ] Routes supporting `Accept: text/markdown` emit `Vary: Accept`, never negotiate on `/checkout`, `/cart`, `/account`, or `/preview`, and enforce `Cache-Control: private, no-store` on authenticated requests.
- [ ] Negotiated Markdown price, SKU, availability, and canonical URL match SSR HTML and Schema.org JSON-LD 100% in CI parity checks.
