---
name: hubspot-crm-forms-webhooks
description: Integrate HubSpot using date-versioned CRM APIs (2026-03+), Service Keys vs Projects Private Apps, Forms Definition and Submissions v3 APIs, and X-HubSpot-Signature-v3 verification.
category: crm-integrations
guide-type: platform
platforms:
  - hubspot
standards:
  - oauth2
  - hmac-sha256
  - webhooks
previewFeature: false
last-verified: "2026-12"
---

# HubSpot CRM, Forms v3 & Webhook Integrations

Modern HubSpot integrations target **date-based API versioning (`2026-03`+)**, replace legacy UI-created private apps and `hapikey` authentication with **HubSpot Service Keys** or **Projects-based Private Apps**, distinguish strictly between **Forms Definition** and **Forms Submissions v3** endpoints, and validate inbound webhooks using **`X-HubSpot-Signature-v3`**.

## When to Use

- Reading or upserting CRM objects (`contacts`, `companies`, `deals`) via HubSpot's date-versioned REST APIs (`2026-03` and later).
- Fetching headless form schemas from the Forms Definition API and submitting lead payloads server-side to the Forms Submissions API.
- Choosing between HubSpot Service Keys and CLI-managed Developer Projects (`platformVersion: "2026.03"`+) for authentication.
- Verifying inbound HubSpot webhook deliveries with `X-HubSpot-Signature-v3`.

## Recommended Architecture & Implementation

### 1. Authentication: Service Keys vs. Projects Private Apps

Legacy UI-created private apps were sunset for new creation in late 2026, and legacy `v1`–`v3` CRM endpoints plus older project versions face 2027 end-of-support. Choose the right modern credential model:

- **HubSpot Service Keys**: Use for lightweight, single-account server-to-server REST API access (CRM read/write, batch sync). Service Keys provide granular scopes (`crm.objects.contacts.read`) and key rotation without a CLI project, **but cannot authenticate webhooks or UI extensions**.
- **Developer Projects Private Apps (`platformVersion: "2026.03"`+)**: Use whenever your integration requires **webhooks**, serverless/app functions, UI extensions, or multi-account OAuth distribution.

### 2. Date-Versioned CRM REST API (`2026-03`+)

HubSpot embeds the calendar release (`2026-03`, `2026-09`, etc.) directly in the URL path (replacing `/crm/v3/objects/...` and `/crm/v4/...`) with an 18-month support guarantee per release:

```typescript
// lib/hubspot/crm-client.ts
const HUBSPOT_API_VERSION = '2026-03';
const HUBSPOT_BASE = `https://api.hubapi.com/crm/objects/${HUBSPOT_API_VERSION}`;

export interface HubSpotContactInput {
  email: string;
  firstname?: string;
  lastname?: string;
  lifecyclestage?: string;
}

export async function searchContactByEmail(
  email: string,
  bearerToken: string
): Promise<{ id: string; properties: Record<string, string | null> } | null> {
  const response = await fetch(`${HUBSPOT_BASE}/contacts/search`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      filterGroups: [
        {
          filters: [{ propertyName: 'email', operator: 'EQ', value: email }],
        },
      ],
      properties: ['email', 'firstname', 'lastname'],
      limit: 1,
    }),
  });

  if (!response.ok) {
    throw new Error(`HubSpot search failed: ${response.status}`);
  }

  const data = (await response.json()) as {
    results: Array<{ id: string; properties: Record<string, string | null> }>;
  };
  return data.results[0] ?? null;
}

export async function createContact(
  input: HubSpotContactInput,
  bearerToken: string
): Promise<{ id: string }> {
  const response = await fetch(`${HUBSPOT_BASE}/contacts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ properties: input }),
  });

  if (!response.ok) {
    throw new Error(`HubSpot createContact failed: ${response.status}`);
  }
  return (await response.json()) as { id: string };
}
```

### 3. Forms Definition API vs. Forms Submissions API

Keep form schema retrieval and form submission strictly separated:

- **Forms Definition API** (`GET https://api.hubapi.com/marketing/v3/forms/{formId}`, authenticated with Bearer token): Fetches field definitions, labels, validation rules, and consent options at build time or ISR cache time in your DXP BFF.
- **Forms Submissions API** (`POST https://api.hsforms.com/submissions/v3/integration/submit/{portalId}/{formGuid}` or authenticated `POST https://api.hsforms.com/submissions/v3/integration/secure/submit/{portalId}/{formGuid}`): Submits user lead data server-side via your BFF so you can validate Turnstile/BotID tokens, verify consent, and attach `context.hutk` (only when analytics/marketing consent is granted) and `legalConsentOptions`.

```typescript
// lib/hubspot/forms-submit.ts
export interface HubSpotFormField {
  objectTypeId: string; // e.g., "0-1" for Contact
  name: string;
  value: string;
}

export async function submitHubSpotFormServerSide(params: {
  portalId: string;
  formGuid: string;
  bearerToken?: string; // Provide to use authenticated /secure/submit endpoint
  fields: HubSpotFormField[];
  pageUri: string;
  pageName: string;
  hutk?: string; // Pass ONLY when tracking consent is granted
  marketingOptIn: boolean;
  consentText: string;
}): Promise<void> {
  const endpointType = params.bearerToken ? 'secure/submit' : 'submit';
  const url = `https://api.hsforms.com/submissions/v3/integration/${endpointType}/${params.portalId}/${params.formGuid}`;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.bearerToken) {
    headers.Authorization = `Bearer ${params.bearerToken}`;
  }

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      submittedAt: Date.now(),
      fields: params.fields,
      context: {
        ...(params.hutk ? { hutk: params.hutk } : {}),
        pageUri: params.pageUri,
        pageName: params.pageName,
      },
      legalConsentOptions: {
        consent: {
          consentToProcess: true,
          text: params.consentText,
          communications: [
            {
              value: params.marketingOptIn,
              subscriptionTypeId: 999, // Replace with portal Subscription Type ID
              text: params.consentText,
            },
          ],
        },
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`HubSpot form submission failed: ${response.status}`);
  }
}
```

### 4. Webhook Verification (`X-HubSpot-Signature-v3`)

Verify `X-HubSpot-Signature-v3` and `X-HubSpot-Request-Timestamp` before processing any webhook payload:

```typescript
// lib/hubspot/verify-webhook.ts
import { createHmac, timingSafeEqual } from 'node:crypto';

const MAX_AGE_MS = 5 * 60 * 1000;

const HUBSPOT_URI_DECODE_MAP: Record<string, string> = {
  '%3A': ':',
  '%2F': '/',
  '%3F': '?',
  '%40': '@',
  '%21': '!',
  '%24': '$',
  '%27': "'",
  '%28': '(',
  '%29': ')',
  '%2A': '*',
  '%2C': ',',
  '%3B': ';',
};

function decodeHubSpotSignatureUri(rawUrl: string): string {
  // decodeURI() preserves reserved characters; decode HubSpot's documented list explicitly
  return rawUrl.replace(
    /%(?:3A|2F|3F|40|21|24|27|28|29|2A|2C|3B)/gi,
    (match) => HUBSPOT_URI_DECODE_MAP[match.toUpperCase()] ?? match
  );
}

export function verifyHubSpotSignatureV3(params: {
  method: string;
  fullUrl: string; // e.g., https://api.example.com/webhooks/hubspot?env=prod
  rawBody: string;
  signatureV3Header: string | null;
  timestampHeader: string | null;
  clientSecret: string;
  nowMs?: number;
}): boolean {
  const { signatureV3Header, timestampHeader } = params;
  if (!signatureV3Header || !timestampHeader) return false;

  const timestampMs = Number(timestampHeader);
  const now = params.nowMs ?? Date.now();
  if (!Number.isFinite(timestampMs) || Math.abs(now - timestampMs) > MAX_AGE_MS) {
    return false;
  }

  const decodedUri = decodeHubSpotSignatureUri(params.fullUrl);
  const sourceString = `${params.method.toUpperCase()}${decodedUri}${params.rawBody}${timestampHeader}`;

  const expectedBase64 = createHmac('sha256', params.clientSecret)
    .update(sourceString, 'utf8')
    .digest('base64');

  const sigBuf = Buffer.from(signatureV3Header, 'utf8');
  const expBuf = Buffer.from(expectedBase64, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;

  return timingSafeEqual(sigBuf, expBuf);
}
```

## Anti-Patterns & Deprecated Approaches

- **Using Legacy `hapikey=` Query Parameters or `/contacts/v1/` Endpoints**: `hapikey` is deprecated and insecure; migrate immediately to Bearer tokens via Service Keys or Projects Private Apps on `2026-03`+ paths.
- **Creating New Legacy In-Account Private Apps**: Replaced by HubSpot Projects Private Apps (`platformVersion: "2026.03"`+) and Service Keys.
- **Using `X-HubSpot-Signature` (v1/v2) Without Timestamp Checks**: Vulnerable to replay attacks; always enforce `X-HubSpot-Signature-v3` with the 5-minute `X-HubSpot-Request-Timestamp` window.
- **Embedding HubSpot Legacy Embed Scripts (`js.hsforms.net/forms/v2.js`) Directly in LCP Regions**: Injects heavy iframes/styles and bypasses DXP validation and consent gating; render native design-system forms from Forms Definition API metadata and post via BFF to `/submissions/v3/integration/secure/submit/...`.

## Enterprise & Multi-Team Delivery Considerations

- **Rate-Limit Handling**: Respect HubSpot burst limits (`100`–`190` calls per 10 seconds depending on tier) and `Retry-After` headers via the queue/backoff architecture in {{ GUIDE_REF('crm-integrations') }}.
- **Webhook Fast-Ack Pattern**: HubSpot expects webhook responses within 5 seconds and retries failures for up to 24 hours; verify `X-HubSpot-Signature-v3`, push the raw event batch to a queue, and return `200 OK` immediately.
- **Token Hygiene**: Never expose Service Keys, OAuth tokens, or `clientSecret` to client bundles; store per-portal secrets in server-side secret managers.

## Verification Checklist

- [ ] All CRM REST calls target date-based `2026-03`+ paths with `Authorization: Bearer <token>` and zero `hapikey=` query strings.
- [ ] Webhooks and UI extensions use a HubSpot Projects Private App (`platformVersion: "2026.03"`+), while simple single-account REST syncs use scoped Service Keys.
- [ ] Headless forms fetch schemas from `/marketing/v3/forms/` (cached) and submit server-side to `api.hsforms.com/submissions/v3/integration/(secure/)submit/...` with `hutk` gated by user consent.
- [ ] Inbound webhook routes verify `X-HubSpot-Signature-v3` and `X-HubSpot-Request-Timestamp` (`<= 300000 ms`) over raw body bytes using `crypto.timingSafeEqual`.
