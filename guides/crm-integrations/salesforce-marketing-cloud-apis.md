---
name: salesforce-marketing-cloud-apis
description: Implement Salesforce Marketing Cloud Engagement integrations using OAuth2 /v2/token, REST Transactional Messaging, Journey Builder API Events, Data Extensions rowsets, and explicit SOAP boundaries.
category: crm-integrations
guide-type: platform
platforms:
  - salesforce-marketing-cloud
standards:
  - oauth2
  - rest-api
  - soap-boundaries
previewFeature: false
last-verified: "2026-12"
---

# Salesforce Marketing Cloud Engagement APIs

Salesforce Marketing Cloud (SFMC) Engagement integrations combine tenant-specific **OAuth2 `/v2/token` authentication** with REST APIs for **Transactional Messaging (`/messaging/v1/`)**, **Journey Builder API Events (`/interaction/v1/events`)**, and **Data Extensions (`/hub/v1/dataevents/key:{key}/rowset`)**, while strictly confining legacy **SOAP (`/Service.asmx`)** calls to metadata or subscriber operations that lack REST parity.

## When to Use

- Dispatching real-time transactional notifications (order confirmations, password resets, shipping updates) from commerce or DXP backends via SFMC Transactional Messaging API.
- Triggering Journey Builder entry events on verified user actions or commerce state transitions.
- Upserting customer or order rows into SFMC Data Extensions synchronously or asynchronously.
- Determining when an integration legitimately requires the legacy SOAP API versus modern REST endpoints.

## Recommended Architecture & Implementation

### 1. Tenant-Specific OAuth2 (`/v2/token`) & Token Caching

SFMC uses tenant-specific subdomain URLs (`https://{tssd}.auth.marketingcloudapis.com/v2/token` and `https://{tssd}.rest.marketingcloudapis.com`). Tokens last ~20 minutes (`expires_in: 1200`), are scoped to a specific Business Unit via `account_id` (MID), and must be cached and reused across requests.

```typescript
// lib/sfmc/auth-client.ts
interface SfmcTokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  rest_instance_url: string;
  soap_instance_url: string;
}

export class SfmcAuthClient {
  private cached: { token: string; restBase: string; expiresAtMs: number } | null = null;
  private inflight: Promise<{ token: string; restBase: string }> | null = null;

  constructor(
    private readonly config: {
      authSubdomainUrl: string; // e.g., https://mcxxxxxx.auth.marketingcloudapis.com
      clientId: string;
      clientSecret: string;
      accountId?: string; // Business Unit MID
    }
  ) {}

  async getSession(): Promise<{ token: string; restBase: string }> {
    if (this.cached && Date.now() < this.cached.expiresAtMs - 90_000) {
      return { token: this.cached.token, restBase: this.cached.restBase };
    }
    if (this.inflight) return this.inflight;

    this.inflight = (async () => {
      const response = await fetch(`${this.config.authSubdomainUrl}/v2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grant_type: 'client_credentials',
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          ...(this.config.accountId ? { account_id: this.config.accountId } : {}),
        }),
      });

      if (!response.ok) {
        throw new Error(`SFMC OAuth2 /v2/token failed: ${response.status}`);
      }

      const data = (await response.json()) as SfmcTokenResponse;
      const restBase = data.rest_instance_url.replace(/\/$/, '');
      this.cached = {
        token: data.access_token,
        restBase,
        expiresAtMs: Date.now() + data.expires_in * 1000,
      };
      return { token: this.cached.token, restBase: this.cached.restBase };
    })();

    try {
      return await this.inflight;
    } finally {
      this.inflight = null;
    }
  }
}
```

### 2. Transactional Messaging, Journey Builder Events & Data Extensions

Use the appropriate REST resource for each workload—keeping message templates authored inside SFMC Content Builder and referencing only immutable keys (`definitionKey`, `EventDefinitionKey`, `externalKey`) in application code:

```typescript
// lib/sfmc/rest-operations.ts
import { SfmcAuthClient } from './auth-client.js';

// 1. High-throughput Transactional Messaging API (Email/SMS triggered by definitionKey)
export async function sendSfmcTransactionalMessage(
  auth: SfmcAuthClient,
  params: {
    messageKey: string; // Deterministic idempotency key (e.g., orderId-confirmation)
    definitionKey: string;
    contactKey: string;
    recipientAddress: string;
    attributes: Record<string, string | number | boolean>;
  }
): Promise<void> {
  const { token, restBase } = await auth.getSession();
  const response = await fetch(
    `${restBase}/messaging/v1/email/messages/${encodeURIComponent(params.messageKey)}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        definitionKey: params.definitionKey,
        recipient: {
          contactKey: params.contactKey,
          to: params.recipientAddress,
          attributes: params.attributes,
        },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`SFMC transactional message failed: ${response.status}`);
  }
}

// 2. Journey Builder API Entry Event
export async function triggerSfmcJourneyEvent(
  auth: SfmcAuthClient,
  params: {
    contactKey: string;
    eventDefinitionKey: string;
    data: Record<string, unknown>;
  }
): Promise<{ eventInstanceId: string }> {
  const { token, restBase } = await auth.getSession();
  const response = await fetch(`${restBase}/interaction/v1/events`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ContactKey: params.contactKey,
      EventDefinitionKey: params.eventDefinitionKey,
      Data: params.data,
    }),
  });

  if (!response.ok) {
    throw new Error(`SFMC journey event failed: ${response.status}`);
  }
  return (await response.json()) as { eventInstanceId: string };
}

// 3. Data Extension Synchronous Rowset Upsert (for small real-time batches)
export async function upsertDataExtensionRowset(
  auth: SfmcAuthClient,
  externalKey: string,
  rows: Array<{ keys: Record<string, string>; values: Record<string, unknown> }>
): Promise<void> {
  const { token, restBase } = await auth.getSession();
  const response = await fetch(
    `${restBase}/hub/v1/dataevents/key:${encodeURIComponent(externalKey)}/rowset`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(rows),
    }
  );

  if (!response.ok) {
    throw new Error(`SFMC DE rowset upsert failed: ${response.status}`);
  }
}
```

For bulk imports (>50 rows or large nightly catalog/order syncs), prefer the asynchronous endpoint `POST /data/v1/async/dataextensions/key:{externalKey}/rows` instead of synchronous `/hub/v1/dataevents/.../rowset`.

### 3. Explicit SOAP API (`/Service.asmx`) Boundaries

Restrict legacy SOAP API usage strictly to administrative or master-subscriber operations that do not have complete REST coverage:
- **Use SOAP for**: Programmatic Data Extension schema provisioning (`DataExtension` object), master `Subscriber` status / All Subscribers `Unsubscribed` updates across Business Units, and legacy Automation Studio execution triggers.
- **Never use SOAP for**: Transactional message triggers (use `/messaging/v1/`), Journey entries (use `/interaction/v1/events`), or routine Data Extension row upserts (use `/hub/v1/dataevents/` or `/data/v1/async/`).

## Anti-Patterns & Deprecated Approaches

- **Using Legacy Fuel `v1/requestToken` (`auth.exacttargetapis.com`)**: Legacy ExactTarget v1 auth is deprecated; use tenant-specific OAuth2 `POST https://{tssd}.auth.marketingcloudapis.com/v2/token`.
- **Using Legacy Triggered Sends via SOAP or `/messaging/v1/messageDefinitionSends`**: Replaced by the modern Transactional Messaging REST API (`/messaging/v1/email/messages/{messageKey}`), which delivers sub-second queueing, deterministic `messageKey` idempotency, and Event Notification Service (ENS) webhooks.
- **Hardcoding `rest_instance_url` or Sharing One Access Token Across Business Units (MIDs)**: Always scope tokens by `account_id` (MID) per brand/region and respect the returned `rest_instance_url`.
- **Embedding HTML Markup Inside API Payloads to Build Messages in App Code**: Maintain presentation templates inside SFMC Content Builder and pass structured key-value `attributes` only.

## Enterprise & Multi-Team Delivery Considerations

- **Deterministic `messageKey` Idempotency**: Construct `messageKey` deterministically from domain identifiers (e.g., `${orderId}:confirmation:v1`) so queue retries never send duplicate transactional notifications.
- **Event Notification Service (ENS) Verification**: Subscribe to SFMC ENS callbacks for delivery/bounce/unsubscribe state synchronization and verify ENS webhook signatures before updating local suppression tables.
- **Multi-Brand Business Units**: Maintain separate Installed Packages (or distinct `account_id` MID scopes) per brand/region so credentials and subscriber scopes remain strictly isolated.

## Verification Checklist

- [ ] Authentication targets tenant-specific `/v2/token` with `client_credentials`, explicit `account_id` MID when multi-BU, and token caching.
- [ ] Transactional messages use `/messaging/v1/email/messages/{messageKey}` (or `/sms/`) with deterministic `messageKey` idempotency.
- [ ] Journey triggers use `/interaction/v1/events`, and Data Extension writes use `/hub/v1/dataevents/key:{key}/rowset` or `/data/v1/async/...` for bulk payloads.
- [ ] Legacy SOAP calls are strictly confined to documented metadata/subscriber parity gaps and never used on real-time transactional paths.
