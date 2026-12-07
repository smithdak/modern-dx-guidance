# Enterprise Analytics, Event Schemas, and Telemetry Architecture

Modern digital experience and commerce platforms generate behavioral and transactional telemetry across edge middleware, browser runtimes, BFF APIs, and order-management webhooks. Treating analytics as an unversioned tag-manager afterthought causes schema drift, double-counted revenue, consent leaks, and degraded Interaction to Next Paint (INP) and Largest Contentful Paint (LCP). This discipline guide establishes engineering-owned event contracts, deterministic deduplication, server-side collection parity, and performance budgets across multi-team delivery engagements.

## When to Use

- Designing an event taxonomy and shared TypeScript telemetry contract for a new headless DXP or composable commerce storefront.
- Reconciling discrepancies between client-side analytics sessions and backend order-management purchase records.
- Establishing Core Web Vitals (INP, LCP, CLS) performance budgets and script-loading rules for third-party measurement SDKs.
- Coordinating telemetry ownership across storefront, backend, data-engineering, and privacy teams—see `non-coding-marops-boundary` (via `npx -y modern-dx-guidance@latest retrieve "non-coding-marops-boundary"`) and `agency-delivery` (via `npx -y modern-dx-guidance@latest retrieve "agency-delivery"`).

## Recommended Architecture & Implementation

### 1. Contract-First Typed Event Envelope

Define a single versioned TypeScript event contract shared by browser trackers, edge collectors, and backend webhooks. Every event carries a deterministic `eventId`, schema version, W3C `traceparent` correlation identifier when available, and normalized consent state.

```typescript
// packages/telemetry-contract/src/events.ts
export type ConsentState = {
  analyticsStorage: 'granted' | 'denied';
  adStorage: 'granted' | 'denied';
  adUserData: 'granted' | 'denied';
  adPersonalization: 'granted' | 'denied';
  gpc: boolean;
};

export interface CommerceItem {
  item_id: string;
  item_name: string;
  item_brand?: string;
  item_category?: string;
  price: number;
  quantity: number;
  currency: string;
  item_variant?: string;
}

export type AnalyticsEvent =
  | {
      event: 'view_item';
      event_id: string;
      schema_version: '1.2.0';
      occurred_at: string;
      traceparent?: string;
      payload: {
        currency: string;
        value: number;
        items: CommerceItem[];
      };
    }
  | {
      event: 'purchase';
      event_id: string;
      schema_version: '1.2.0';
      occurred_at: string;
      traceparent?: string;
      payload: {
        transaction_id: string;
        currency: string;
        value: number;
        tax?: number;
        shipping?: number;
        coupon?: string;
        items: CommerceItem[];
      };
    };
```

### 2. Client-to-Server Parity and Deterministic Deduplication

Authoritative revenue and lifecycle events (`purchase`, `refund`, `subscription_activated`) must be emitted by the backend order or checkout service because browser redirects, ad blockers, and closed tabs routinely drop client-side confirmations. To preserve session attribution without double-counting:

1. Generate a deterministic `event_id` (for example, `purchase:${orderId}`) and `transaction_id` at checkout creation.
2. Propagate first-party session identifiers (`client_id`, `session_id`, or CDP `anonymousId`) from the storefront checkout request to the backend order context.
3. Dispatch the client confirmation only when consent permits and tag the backend webhook with the identical `transaction_id` / `event_id` so downstream analytics platforms and warehouses deduplicate reliably.
4. For deep platform implementations, apply `ga4-datalayer-measurement-protocol` (via `npx -y modern-dx-guidance@latest retrieve "ga4-datalayer-measurement-protocol"`), `server-side-gtm-architecture` (via `npx -y modern-dx-guidance@latest retrieve "server-side-gtm-architecture"`), and `rudderstack-snowplow-otel-events` (via `npx -y modern-dx-guidance@latest retrieve "rudderstack-snowplow-otel-events"`).

```typescript
// packages/telemetry-client/src/dispatcher.ts
import type { AnalyticsEvent, ConsentState } from '@org/telemetry-contract';

export function buildDeduplicatedEventId(
  eventName: AnalyticsEvent['event'],
  entityKey: string,
  attempt = 1,
): string {
  // Deterministic key enables idempotent deduplication across browser, sGTM, and warehouse
  return `${eventName}:${entityKey}:v${attempt}`;
}

export function shouldDispatchClientAnalytics(consent: ConsentState): boolean {
  return consent.analyticsStorage === 'granted' && !consent.gpc;
}
```

### 3. Core Web Vitals Budget for Telemetry Scripts

Heavy synchronous tag containers and unthrottled DOM listeners directly regress INP and LCP. Enforce strict runtime budgets:

- **Zero render-blocking scripts**: Load analytics wrappers asynchronously or via a first-party edge proxy (`metrics.<domain>`), never synchronously in `<head>` (except tiny inline Consent Mode v2 default initialization—see `google-consent-mode-v2` (via `npx -y modern-dx-guidance@latest retrieve "google-consent-mode-v2"`)).
- **Main-thread yield & batching**: Flush non-critical interaction events on microtask/idle boundaries or via `navigator.sendBeacon` / `fetch(..., { keepalive: true })` during page unload.
- **Server-side fan-out**: Offload vendor pixel and webhook fan-out from the browser to `server-side-gtm-architecture` (via `npx -y modern-dx-guidance@latest retrieve "server-side-gtm-architecture"`) or a CDP event router so the browser sends a single first-party payload.

## Anti-Patterns & Deprecated Approaches

- **Direct DOM scraping in tag managers**: Relying on brittle CSS selectors (`.btn-primary`, `#cart-total`) inside GTM Custom HTML variables breaks silently during UI refactors and shifts schema ownership out of version control.
- **Dual un-deduplicated purchase events**: Firing `purchase` in the browser and again from an order webhook without matching `transaction_id` / `event_id` inflates revenue metrics.
- **Unbounded third-party client tags**: Injecting multiple vendor JS SDKs directly into the browser degrades INP and bypasses server-side PII filtering.
- **Universal Analytics (`UA-`) or `analytics.js` (`ga('create', ...)`)**: Legacy Universal Analytics properties stopped processing hits; never emit `UA-` identifiers or `ga()` calls.
- **Bypassing consent gates on telemetry endpoints**: Dispatching raw behavioral or PII-bearing events before verifying CMP state violates `privacy` (via `npx -y modern-dx-guidance@latest retrieve "privacy"`) and `gpc-ccpa-gdpr-technical-enforcement` (via `npx -y modern-dx-guidance@latest retrieve "gpc-ccpa-gdpr-technical-enforcement"`).

## Enterprise & Multi-Team Delivery Considerations

- **Multi-brand & multi-locale governance**: Scope event payloads with `site_id`, `locale`, and `currency` dimensions following `multi-brand-multi-locale-governance` (via `npx -y modern-dx-guidance@latest retrieve "multi-brand-multi-locale-governance"`), and route to environment-isolated streams (`dev`, `stage`, `prod`) so QA traffic never pollutes production datasets.
- **PII minimization at the edge**: Never place raw email addresses, phone numbers, street addresses, or auth tokens into client `dataLayer` objects or URL query strings. Hash or strip PII on the server/edge tier before downstream forwarding.
- **CI schema validation**: Run JSON Schema or TypeScript contract checks in pull requests whenever storefront or backend teams modify event payloads.
- **Observability & dead-lettering**: Emit structured metrics (ingestion error rate, schema validation rejects, Measurement Protocol debug failures) and route failed server-side telemetry deliveries to a dead-letter queue for replay.

## Verification Checklist

- [ ] Every analytics event emitted by storefront or backend services conforms to a versioned TypeScript/JSON Schema contract in source control.
- [ ] `purchase` and conversion events carry deterministic `transaction_id` and `event_id` values shared between client and server paths.
- [ ] Consent Mode v2 and GPC/CMP checks run prior to non-exempt client or server telemetry dispatch.
- [ ] No raw PII (email, phone, full name) appears in `dataLayer` pushes, beacon URLs, or analytics query parameters.
- [ ] Lighthouse / RUM telemetry confirms Martech scripts do not block LCP or introduce long tasks (>50 ms) degrading INP.
