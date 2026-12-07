---
name: marketo-engage-rest-integrations
description: Implement Adobe Marketo Engage REST integrations (/rest/v1/leads.json, submitForm.json) with OAuth token caching, 10-concurrency and 100-req/20s queuing, and HTTP 200 error inspection.
category: crm-integrations
guide-type: platform
platforms:
  - marketo
standards:
  - oauth2
  - rate-limiting
  - queue-pattern
previewFeature: false
last-verified: "2026-12"
---

# Adobe Marketo Engage REST Integrations

Adobe Marketo Engage enforces strict instance-wide REST API limits—a maximum of **10 concurrent connections**, **100 API calls per 20 seconds**, and a default **50,000 daily API call quota**—and routinely returns **HTTP `200 OK` with `success: false`** in the JSON body when rate limits or validation failures occur. Reliable agency architectures isolate Marketo behind a centralized server-side token cache and concurrency-bounded queue.

## When to Use

- Capturing leads from headless DXP forms via `/rest/v1/leads/submitForm.json` or upserting person records via `/rest/v1/leads.json`.
- Centralizing Marketo OAuth2 (`client_credentials`) token reuse across multiple microservices or serverless functions.
- Preventing `606` (rate limit) and `615` (concurrency limit) errors during traffic spikes or batch CRM synchronizations.

## Recommended Architecture & Implementation

### 1. Centralized OAuth Token Cache (`/identity/oauth/token`)

Never request a new OAuth token on every lead capture. Cache the `access_token` in shared memory/Redis keyed by Marketo Munchkin ID (`{munchkinId}.mktorest.com`) and refresh proactively when less than 120 seconds remain before `expires_in`. Deduplicate concurrent refresh calls with an in-flight promise lock so bursts do not trigger invalidations.

```typescript
// lib/marketo/token-provider.ts
interface MarketoTokenResponse {
  access_token: string;
  token_type: 'bearer';
  expires_in: number;
  scope: string;
}

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

export class MarketoTokenProvider {
  private cache: CachedToken | null = null;
  private inflightRefresh: Promise<string> | null = null;
  private readonly identityUrl: string;
  private readonly clientId: string;
  private readonly clientSecret: string;

  constructor(config: { munchkinId: string; clientId: string; clientSecret: string }) {
    this.identityUrl = `https://${config.munchkinId}.mktorest.com/identity/oauth/token`;
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
  }

  async getAccessToken(forceRefresh = false): Promise<string> {
    if (!forceRefresh && this.cache && Date.now() < this.cache.expiresAtMs - 120_000) {
      return this.cache.accessToken;
    }
    if (this.inflightRefresh) {
      return this.inflightRefresh;
    }

    this.inflightRefresh = (async () => {
      const url = new URL(this.identityUrl);
      url.searchParams.set('grant_type', 'client_credentials');
      url.searchParams.set('client_id', this.clientId);
      url.searchParams.set('client_secret', this.clientSecret);

      const response = await fetch(url.toString(), { method: 'GET' });
      if (!response.ok) {
        throw new Error(`Marketo OAuth token request failed: ${response.status}`);
      }
      const data = (await response.json()) as MarketoTokenResponse;
      this.cache = {
        accessToken: data.access_token,
        expiresAtMs: Date.now() + data.expires_in * 1000,
      };
      return this.cache.accessToken;
    })();

    try {
      return await this.inflightRefresh;
    } finally {
      this.inflightRefresh = null;
    }
  }
}
```

### 2. Concurrency (10) & Sliding-Window (100 / 20s) Rate Limiter + HTTP 200 Error Handling

Marketo returns HTTP `200 OK` even for critical API errors inside `response.errors[]`:
- `601` / `602`: Access token invalid or expired -> refresh token once and retry.
- `606`: Max rate limit exceeded (`100` calls / `20s`) -> back off and retry.
- `615`: Concurrent access limit exceeded (`10` concurrent) -> back off and retry.

```typescript
// lib/marketo/rest-client.ts
import { MarketoTokenProvider } from './token-provider.js';

interface MarketoApiError {
  code: string;
  message: string;
}

interface MarketoResponse<T> {
  requestId: string;
  success: boolean;
  result?: T[];
  errors?: MarketoApiError[];
}

export class MarketoRestClient {
  private activeRequests = 0;
  private readonly maxConcurrent = 8; // Leave headroom under Marketo's hard limit of 10
  private readonly windowTimestamps: number[] = [];
  private readonly maxPer20s = 85; // Leave headroom under Marketo's hard limit of 100
  private readonly baseUrl: string;
  private readonly tokenProvider: MarketoTokenProvider;

  constructor(munchkinId: string, tokenProvider: MarketoTokenProvider) {
    this.baseUrl = `https://${munchkinId}.mktorest.com`;
    this.tokenProvider = tokenProvider;
  }

  private async acquireSlot(): Promise<void> {
    while (true) {
      const now = Date.now();
      while (this.windowTimestamps.length > 0 && now - this.windowTimestamps[0] >= 20_000) {
        this.windowTimestamps.shift();
      }
      if (this.activeRequests < this.maxConcurrent && this.windowTimestamps.length < this.maxPer20s) {
        this.activeRequests++;
        this.windowTimestamps.push(now);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }

  async post<T>(path: string, body: Record<string, unknown>, attempt = 1): Promise<T[]> {
    await this.acquireSlot();
    try {
      const token = await this.tokenProvider.getAccessToken(attempt > 1 && attempt === 2);
      const response = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      const json = (await response.json()) as MarketoResponse<T>;
      if (json.success) {
        return json.result ?? [];
      }

      const codes = new Set((json.errors ?? []).map((e) => e.code));
      if ((codes.has('601') || codes.has('602')) && attempt <= 2) {
        await this.tokenProvider.getAccessToken(true);
        return this.post<T>(path, body, attempt + 1);
      }
      if ((codes.has('606') || codes.has('615')) && attempt <= 4) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** (attempt - 1)));
        return this.post<T>(path, body, attempt + 1);
      }

      throw new Error(`Marketo API error (${path}): ${JSON.stringify(json.errors ?? [])}`);
    } finally {
      this.activeRequests--;
    }
  }
}
```

### 3. Server-Side Form Capture (`submitForm.json`) vs. Lead Sync (`leads.json`)

- **Use `/rest/v1/leads/submitForm.json`** for DXP lead forms so Marketo records native *Filled Out Form* activity logs and triggers Smart Campaigns cleanly without loading legacy Marketo Forms 2.0 embed scripts in the browser. Pass `_mkto_trk` cookie value inside `visitorData.leadClientIpAddress` / `cookie` only when tracking consent is granted.
- **Use `/rest/v1/leads.json`** (`action: 'createOrUpdate'`, `lookupField: 'email'`) for backend CRM/commerce profile batch synchronization (up to 300 leads per call to conserve daily API quota).

```typescript
// lib/marketo/submit-form.ts
import { MarketoRestClient } from './rest-client.js';

export async function submitMarketoFormServerSide(
  client: MarketoRestClient,
  params: {
    formId: number;
    email: string;
    firstName: string;
    lastName: string;
    company?: string;
    munchkinCookie?: string; // Pass only when analytics/marketing consent is granted
    pageUrl: string;
  }
) {
  return client.post<{ id: number; status: string }>('/rest/v1/leads/submitForm.json', {
    formId: params.formId,
    input: [
      {
        leadFormFields: {
          email: params.email,
          firstName: params.firstName,
          lastName: params.lastName,
          ...(params.company ? { company: params.company } : {}),
        },
        visitorData: {
          pageURL: params.pageUrl,
          ...(params.munchkinCookie ? { cookie: params.munchkinCookie } : {}),
        },
      },
    ],
  });
}
```

## Anti-Patterns & Deprecated Approaches

- **Checking Only `response.ok` / HTTP Status Codes**: Marketo returns HTTP `200 OK` on `606` rate limit, `615` concurrency limit, and `602` expired token responses; always inspect `json.success` and `json.errors`.
- **Single-Record `/rest/v1/leads.json` Loops for Bulk Sync**: Consumes the 50,000 daily call quota rapidly; batch up to 300 records per `leads.json` request or use Bulk Import (`/bulk/v1/leads.json`) for large migrations.
- **Calling `/identity/oauth/token` Per Request**: Exhausts Marketo rate limits and introduces race conditions that invalidate active tokens across concurrent workers.
- **Using Legacy Marketo SOAP APIs or Unproxied `forms2.min.js` Browser Embeds**: Legacy SOAP is deprecated for new integrations, and client-side form embeds bypass server-side bot protection and consent gates.

## Enterprise & Multi-Team Delivery Considerations

- **Multi-Worker Coordination**: In serverless or multi-pod deployments, an in-memory semaphore only protects a single instance. Route all Marketo writes through a single centralized queue consumer (or Redis-backed distributed token bucket + semaphore) so aggregate fleet concurrency never exceeds 10.
- **Daily Quota Monitoring**: Alert at 70% and 85% of the instance's daily API call quota (exposed via `/rest/v1/stats/usage.json`) to prevent mission-critical form submissions from being blocked by non-urgent batch jobs.
- **Workspace & Partition Routing**: When serving multi-brand sites under one Marketo instance, explicitly set `partitionName` on `/rest/v1/leads.json` payloads.

## Verification Checklist

- [ ] OAuth tokens from `/identity/oauth/token` are cached and shared with proactive refresh and single-flight locking.
- [ ] All Marketo REST callers enforce `<= 10` concurrent requests and `<= 100` calls per 20 seconds across workers.
- [ ] Response handlers inspect `json.success` and `json.errors[].code` (`601`, `602`, `606`, `615`) even when HTTP status is `200`.
- [ ] Form submissions route through a BFF and `/rest/v1/leads/submitForm.json` with Munchkin cookie forwarding gated by user consent.
