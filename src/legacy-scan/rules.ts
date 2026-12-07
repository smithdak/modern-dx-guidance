export type RuleSeverity = "error" | "warning" | "note";

export interface LegacyFinding {
  file: string;
  line: number;
  ruleId: string;
  severity?: RuleSeverity;
  snippet: string;
  message: string;
  keepWhen: string;
  dropWhen: string;
}

export interface LegacyRuleDefinition {
  ruleId: string;
  guideId: string;
  severity: RuleSeverity;
  message: string;
  keepWhen: string;
  dropWhen: string;
}

export interface ScanContext {
  workspaceHasSitecoreContentSdk: boolean;
}

export const LEGACY_RULES: readonly LegacyRuleDefinition[] = [
  {
    ruleId: "sitecore-legacy-jss",
    guideId: "sitecore-xm-cloud-content-sdk",
    severity: "error",
    message:
      "Detected legacy Sitecore JSS / Experience Editor pattern; migrate to @sitecore-content-sdk/nextjs and SitecoreAI Page builder.",
    keepWhen:
      "Active SitecoreAI project using legacy @sitecore-jss/*, scjssconfig.json, or ExperienceEditor/withSitecoreContext patterns.",
    dropWhen:
      "Legacy on-prem Sitecore XP 9/10 monoliths not migrating to SitecoreAI, or explicit migration adapter comments.",
  },
  {
    ruleId: "google-content-api-shopping",
    guideId: "first-party-attribution-google-merchant-api",
    severity: "error",
    message:
      "Detected deprecated Google Content API for Shopping reference; migrate to Google Merchant API v1 (merchantapi.googleapis.com).",
    keepWhen:
      "Active product/inventory feed calls targeting deprecated Google Content API for Shopping.",
    dropWhen:
      "Documentation strings or already-migrated merchantapi.googleapis.com endpoints.",
  },
  {
    ruleId: "adobe-legacy-analytics",
    guideId: "adobe-aep-alloy-xdm",
    severity: "error",
    message:
      "Detected legacy Adobe AppMeasurement / VisitorAPI / at.js pattern; migrate to Adobe Experience Platform Web SDK (@adobe/alloy).",
    keepWhen:
      "Client-side Adobe Analytics or Target tracking using legacy AppMeasurement, Visitor.getInstance, or at.js/mboxCreate.",
    dropWhen:
      "Server-side ECID migration shims (idMigrationEnabled: true) or vendor fallback documentation.",
  },
  {
    ruleId: "universal-analytics-ua",
    guideId: "ga4-datalayer-measurement-protocol",
    severity: "error",
    message:
      "Detected sunsetted Universal Analytics (UA-*) or analytics.js ga('create') call; migrate to GA4 Data Layer and Measurement Protocol v2.",
    keepWhen:
      "Active Universal Analytics UA-* measurement IDs or ga('create', ...) calls.",
    dropWhen:
      "Historical archive/test fixtures or non-GA identifiers matching UA- prefixes in CSS or comments.",
  },
  {
    ruleId: "gtag-missing-consent-v2",
    guideId: "google-consent-mode-v2",
    severity: "error",
    message:
      "Detected gtag consent/config call missing Consent Mode v2 signals (ad_user_data and ad_personalization).",
    keepWhen:
      "gtag('consent', ...) omits ad_user_data/ad_personalization, or gtag('config', ...) runs without a Consent Mode v2 default call.",
    dropWhen:
      "gtag('consent', 'default', ...) is initialized earlier in <head>, a CMP wrapper (OneTrust/Cookiebot/Usercentrics), or layout.tsx/_document.tsx.",
  },
  {
    ruleId: "shopify-deprecated-checkout-api",
    guideId: "shopify-hydrogen-storefront-functions",
    severity: "error",
    message:
      "Detected deprecated Shopify Storefront Checkout API mutation (checkoutCreate / checkoutLineItemsAdd); migrate to Cart API (cartCreate) and Shopify Functions.",
    keepWhen:
      "Storefront API client code calling deprecated Checkout GraphQL mutations.",
    dropWhen:
      "Shopify Admin API integrations or Cart API (cartCreate) migrations.",
  },
  {
    ruleId: "hubspot-legacy-hapikey",
    guideId: "hubspot-crm-forms-webhooks",
    severity: "error",
    message:
      "Detected deprecated HubSpot hapikey query parameter or contacts v1 endpoint; migrate to Private App / OAuth bearer tokens and CRM v3 / date-versioned APIs.",
    keepWhen:
      "Active CRM or form requests using deprecated hapikey query auth or v1 endpoints.",
    dropWhen:
      "Sanitized log redaction rules or migration test fixtures.",
  },
  {
    ruleId: "segment-legacy-v1-snippet",
    guideId: "segment-protocols-unify-edge",
    severity: "warning",
    message:
      "Detected legacy unproxied Segment v1 analytics.js snippet; migrate to @segment/analytics-next with first-party edge proxy and CMP gating.",
    keepWhen:
      "Legacy unproxied Segment v1 snippet without consent gating.",
    dropWhen:
      "First-party edge proxy (/seg/assets) or @segment/analytics-next wrapper with CMP middleware.",
  },
  {
    ruleId: "sitecore-engage-with-xmcloud-cloudsdk",
    guideId: "sitecore-cdp-cloud-sdk",
    severity: "warning",
    message:
      "Detected @sitecore/engage used alongside @sitecore-content-sdk/*; migrate to @sitecore-cloudsdk/core and @sitecore-cloudsdk/events for SitecoreAI.",
    keepWhen:
      "Greenfield SitecoreAI Content SDK app using standalone @sitecore/engage instead of @sitecore-cloudsdk/*.",
    dropWhen:
      "Non-SitecoreAI or legacy XP/non-Sitecore storefront using @sitecore/engage intentionally.",
  },
  {
    ruleId: "sync-ab-antiflicker-snippet",
    guideId: "edge-zero-flicker-experimentation",
    severity: "warning",
    message:
      "Detected synchronous render-blocking anti-flicker snippet (async-hide / opacity:0 timeout); migrate to edge middleware zero-flicker bucketing.",
    keepWhen:
      "Client-side style-hiding anti-flicker snippet blocking LCP.",
    dropWhen:
      "Server/edge middleware bucketing or progressive enhancement fade.",
  },
  {
    ruleId: "sitecore-legacy-xp-mvc",
    guideId: "sitecore-xm-cloud-content-sdk",
    severity: "warning",
    message:
      "Detected legacy Sitecore XP MVC / Glass Mapper pattern (@Html.Sitecore / Sitecore.Context.Item / Glass.Mapper.Sc); plan headless migration to SitecoreAI Content SDK.",
    keepWhen:
      "Razor views or C# controllers tightly coupled to Sitecore.Context.Item or Glass.Mapper.Sc in projects modernizing to SitecoreAI.",
    dropWhen:
      "Maintained on-prem XP monoliths with explicit @legacy-xp-adapter boundary comments.",
  },
  {
    ruleId: "optimizely-cms11-legacy-api",
    guideId: "optimizely-cms-saas-graph",
    severity: "warning",
    message:
      "Detected legacy Optimizely CMS 11 / EPiServer API (EPiServer.Core / IContentLoader / ContentAreaFor / @episerver/*); migrate to Optimizely CMS 12+ or CMS SaaS with Optimizely Graph.",
    keepWhen:
      "Legacy EPiServer namespace or @episerver/* packages targeted for headless CMS SaaS and Graph migration.",
    dropWhen:
      "Intentional CMS 12 migration shims marked with @cms12-migration-shim.",
  },
  {
    ruleId: "aem-legacy-clientlibs-sightly",
    guideId: "aem-edge-delivery-services",
    severity: "warning",
    message:
      "Detected legacy AEM Sightly / clientlibs pattern (cq:includeClientLib / data-sly-use / /etc.clientlibs/ / granite.jquery); migrate to AEM Edge Delivery Services block architecture.",
    keepWhen:
      "HTL/Sightly templates or clientlib bundles targeted for AEM Edge Delivery Services modernization.",
    dropWhen:
      "Explicitly retained AEM AMS/on-prem components annotated with aem-ams-legacy.",
  },
  {
    ruleId: "contentful-legacy-preview-token-client",
    guideId: "contentful-sanity-headless-patterns",
    severity: "error",
    message:
      "Detected client-exposed Contentful Preview API token (NEXT_PUBLIC_CONTENTFUL_PREVIEW_TOKEN / VITE_CONTENTFUL_PREVIEW_TOKEN / hardcoded preview.contentful.com accessToken); isolate preview tokens behind server-only draftMode routes.",
    keepWhen:
      "Preview API tokens bundled into client JavaScript via NEXT_PUBLIC_/VITE_ prefixes or hardcoded preview.contentful.com credentials.",
    dropWhen:
      "Server-only Route Handlers or Server Components gated by draftMode.",
  },
  {
    ruleId: "dxp-insecure-preview-bypass",
    guideId: "dxp-preview-and-revalidation",
    severity: "error",
    message:
      "Detected res.setPreviewData() or draftMode().enable() without constant-time secret/HMAC verification; validate preview secrets with timingSafeEqual before enabling draft mode.",
    keepWhen:
      "Preview route enabling Next.js preview/draft mode without constant-time secret or HMAC verification.",
    dropWhen:
      "Preview route validating secrets via timingSafeEqual, verifyPreviewSecret, or signed x-preview-secret verification.",
  },
  {
    ruleId: "dxp-unverified-revalidation-webhook",
    guideId: "dxp-preview-and-revalidation",
    severity: "error",
    message:
      "Detected revalidateTag/revalidatePath inside an HTTP route handler without HMAC signature verification; verify CMS/commerce webhook signatures before purging cache.",
    keepWhen:
      "HTTP revalidation endpoint invoking revalidateTag or revalidatePath without createHmac, timingSafeEqual, or verifySignature.",
    dropWhen:
      "Route handler verifying webhook signatures via createHmac/timingSafeEqual/verifySignature, or non-HTTP server actions.",
  },
  {
    ruleId: "shopify-legacy-ajax-cart",
    guideId: "shopify-hydrogen-storefront-functions",
    severity: "warning",
    message:
      "Detected legacy Shopify AJAX Cart (/cart/add.js, /cart/update.js) or @shopify/buy-button-js; migrate to Hydrogen / Storefront Cart GraphQL API.",
    keepWhen:
      "Headless storefront calling legacy /cart/add.js, /cart/update.js, or @shopify/buy-button-js.",
    dropWhen:
      "Legacy Online Store Liquid templates (theme.liquid) not migrating to headless Hydrogen.",
  },
  {
    ruleId: "commercetools-legacy-v1-sdk",
    guideId: "commercetools-composable-checkout",
    severity: "error",
    message:
      "Detected deprecated commercetools v1 SDK (@commercetools/sdk-client / api-request-builder / sdk-middleware-auth); migrate to @commercetools/ts-client and @commercetools/platform-sdk.",
    keepWhen:
      "Direct usage of deprecated @commercetools/sdk-client, api-request-builder, or sdk-middleware-auth packages.",
    dropWhen:
      "Files documenting or wrapping an active @commercetools/ts-client migration.",
  },
  {
    ruleId: "adobe-commerce-legacy-rest-checkout",
    guideId: "adobe-commerce-dropins-mesh",
    severity: "warning",
    message:
      "Detected legacy Adobe Commerce / Magento REST checkout path (/V1/guest-carts, /V1/carts/mine, Magento_Checkout/js/); migrate to Adobe Commerce Storefront Drop-ins and API Mesh.",
    keepWhen:
      "Storefront client code calling legacy /V1/guest-carts or /V1/carts/mine REST endpoints directly.",
    dropWhen:
      "Intentional Magento Luma theme compatibility code annotated with luma-legacy.",
  },
  {
    ruleId: "ordercloud-legacy-sdk-or-secret",
    guideId: "ordercloud-configured-commerce",
    severity: "error",
    message:
      "Detected legacy OrderCloudSDK.Config or client-side Auth.Anonymous with non-empty clientSecret; migrate to ordercloud-javascript-sdk and isolate secrets in a server BFF.",
    keepWhen:
      "Browser or client modules calling OrderCloudSDK.Config or passing clientSecret into Auth.Anonymous.",
    dropWhen:
      "Server-only BFF route handlers executing confidential OrderCloud authentication.",
  },
  {
    ruleId: "datalayer-unhashed-pii",
    guideId: "ga4-datalayer-measurement-protocol",
    severity: "error",
    message:
      "Detected raw PII key (email/phone/first_name/last_name) in dataLayer.push or gtag event; hash with SHA-256 or strip PII before client dispatch.",
    keepWhen:
      "dataLayer.push or gtag('event', ...) payload containing unhashed email, phone, first_name, or last_name fields.",
    dropWhen:
      "Payloads passing SHA-256 hashed values (sha256/hashEmail/redactPii) or explicit redacted placeholders.",
  },
  {
    ruleId: "optimizely-odp-legacy-zaius",
    guideId: "optimizely-odp-identity",
    severity: "warning",
    message:
      "Detected legacy Zaius SDK/endpoint (zaius.event / zaius.customer / cloudfront.net/v2/zaius); migrate to Optimizely Data Platform (ODP) Web SDK and v3 REST API.",
    keepWhen:
      "Client or server tracking invoking legacy zaius.event, zaius.customer, or cloudfront.net/v2/zaius.",
    dropWhen:
      "Compatibility shims annotated with odp-migration-shim.",
  },
  {
    ruleId: "sitecore-cdp-legacy-boxever",
    guideId: "sitecore-cdp-cloud-sdk",
    severity: "error",
    message:
      "Detected legacy Boxever queue/script (_boxeverq / boxever.min.js / api.boxever.com); migrate to @sitecore-cloudsdk/core and @sitecore-cloudsdk/events.",
    keepWhen:
      "Client code queuing events via _boxeverq or loading legacy boxever.min.js / api.boxever.com.",
    dropWhen:
      "Transition shims annotated with cloudsdk-migration-shim.",
  },
  {
    ruleId: "optimizely-legacy-web-sync-snippet",
    guideId: "optimizely-feature-experimentation",
    severity: "warning",
    message:
      "Detected synchronous render-blocking Optimizely Web snippet (cdn.optimizely.com/js/ without async/defer); migrate to Optimizely Feature Experimentation at the edge or add async.",
    keepWhen:
      "Synchronous <script src='https://cdn.optimizely.com/js/...'> tag missing async or defer.",
    dropWhen:
      "Script tag configured with async or defer, or server/edge Feature Experimentation SDK.",
  },
  {
    ruleId: "launchdarkly-legacy-v1-sdk",
    guideId: "launchdarkly-feature-flags",
    severity: "warning",
    message:
      "Detected legacy LaunchDarkly package (launchdarkly-node-server-sdk / ldclient-node) or .variation() inline user object missing kind; migrate to @launchdarkly/node-server-sdk and multi-kind LDContext.",
    keepWhen:
      "Unscoped launchdarkly-node-server-sdk/ldclient-node imports or .variation() calls passing inline object literals without a kind property.",
    dropWhen:
      "@launchdarkly/node-server-sdk with typed LDContext variables or inline contexts declaring kind.",
  },
  {
    ruleId: "unconsented-third-party-pixel",
    guideId: "cmp-tcf-gpp-implementation",
    severity: "error",
    message:
      "Detected eager third-party marketing pixel (fbq init / fbevents.js / snaptr init / ttq.load) without CMP consent gating; gate pixel initialization behind OneTrust/Cookiebot/Usercentrics or IAB TCF/GPP.",
    keepWhen:
      "Eager Meta, Snap, or TikTok pixel initialization executing without CMP or TCF/GPP consent checks.",
    dropWhen:
      "Pixel wrapped by OneTrust/Optanon/Cookiebot/Usercentrics, __tcfapi/__gpp, or text/plain data-cookieconsent blocking.",
  },
  {
    ruleId: "legacy-dnt-without-sec-gpc",
    guideId: "gpc-ccpa-gdpr-technical-enforcement",
    severity: "warning",
    message:
      "Detected legacy Do Not Track (navigator.doNotTrack / dnt header) without Global Privacy Control (globalPrivacyControl / sec-gpc); honor Sec-GPC and navigator.globalPrivacyControl.",
    keepWhen:
      "Privacy middleware or client gate checking DNT without also enforcing Sec-GPC / navigator.globalPrivacyControl.",
    dropWhen:
      "Code that checks globalPrivacyControl or sec-gpc alongside legacy DNT fallback.",
  },
  {
    ruleId: "marketo-legacy-soap-or-unbounded",
    guideId: "marketo-engage-rest-integrations",
    severity: "warning",
    message:
      "Detected legacy Marketo SOAP client (MktowsClient/mktows) or unbounded Promise.all fan-out to rest/v1/leads.json; migrate to REST bulk/sync APIs with bounded concurrency.",
    keepWhen:
      "Marketo SOAP client usage or Promise.all(.map(...)) calling rest/v1/leads.json without a concurrency limiter.",
    dropWhen:
      "Marketo REST integrations guarded by pLimit, concurrency, Semaphore, or maxConcurrent limits.",
  },
  {
    ruleId: "sfmc-legacy-v1-auth-or-soap",
    guideId: "salesforce-marketing-cloud-apis",
    severity: "error",
    message:
      "Detected legacy SFMC v1 requestToken or SOAP Service.asmx endpoint; migrate to tenant-specific v2 OAuth2 (auth.marketingcloudapis.com/v2/token) and REST APIs.",
    keepWhen:
      "SFMC integrations calling auth.exacttargetapis.com/v1/requestToken or webservice.exacttarget.com/Service.asmx.",
    dropWhen:
      "Explicitly documented SOAP_BOUNDARY, QueryDefinition, or TriggeredSend boundary adapters.",
  },
  {
    ruleId: "client-only-json-ld-injection",
    guideId: "structured-data-json-ld",
    severity: "note",
    message:
      "Detected client-side document.createElement('script') injecting application/ld+json; render Schema.org JSON-LD on the server so crawlers receive structured data on initial HTML.",
    keepWhen:
      "Client JavaScript dynamically appending <script type='application/ld+json'> to the DOM.",
    dropWhen:
      "Server-rendered <script type='application/ld+json'> markup.",
  },
  {
    ruleId: "ga4-legacy-ip-or-signals-backstop",
    guideId: "google-analytics-ads-ip-consent-governance",
    severity: "error",
    message:
      "Detected legacy GA4 anonymize_ip/signals backstop or unmasked Measurement Protocol ip_override; enforce Consent Mode v2 (ad_user_data, ad_personalization) and mask ip_override before dispatch.",
    keepWhen:
      "Legacy anonymize_ip, allow_google_signals: false, or allow_ad_personalization_signals: false without full Consent Mode v2 default, or /mp/collect payloads passing unmasked ip_override.",
    dropWhen:
      "Full Consent Mode v2 default (ad_user_data and ad_personalization) initialized alongside gtag config, or Measurement Protocol ip_override anonymized before dispatch.",
  },
  {
    ruleId: "sgtm-unredacted-ads-ip-forwarding",
    guideId: "google-analytics-ads-ip-consent-governance",
    severity: "error",
    message:
      "Detected server-side GTM edge proxy forwarding raw client IP headers or Google Ads/Floodlight sGTM tags without ip_override redaction; mask client IPs at the proxy or strip ip_override via an sGTM transformation.",
    keepWhen:
      "sGTM proxy forwarding raw CF-Connecting-IP/x-real-ip/clientIp into X-Forwarded-For without IP masking, or sGTM container JSON with Google Ads/Floodlight tags lacking an ip_override transformation.",
    dropWhen:
      "Edge proxy invoking getAnonymizedIpAddress/anonymizeIp/maskIp/truncateIp/redactIp/ipAnonymizer or @ip-forwarding-consented, or sGTM container JSON declaring an ip_override transformation / AUGMENT_EVENT.",
  },
  {
    ruleId: "ga4-ads-missing-redaction-or-tcf",
    guideId: "google-analytics-ads-ip-consent-governance",
    severity: "warning",
    message:
      "Detected ads_data_redaction disabled, Consent Mode v2 default-denied gtag config missing ads_data_redaction: true, or Firebase Analytics initialized without setConsent(ad_user_data, ad_personalization).",
    keepWhen:
      "ads_data_redaction set to false, gtag consent default denied paired with gtag config G-/AW- without ads_data_redaction true, or firebase/analytics getAnalytics() without setConsent(ad_user_data, ad_personalization).",
    dropWhen:
      "ads_data_redaction set to true alongside Consent Mode v2 default, or Firebase Analytics wired with setConsent setting both ad_user_data and ad_personalization.",
  },
];

const RULE_BY_ID = new Map<string, LegacyRuleDefinition>(
  LEGACY_RULES.map((r) => [r.ruleId, r]),
);

function lineNumberAtIndex(content: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < content.length; i++) {
    if (content.charCodeAt(i) === 10) {
      line++;
    }
  }
  return line;
}

function getLineSnippet(lines: string[], lineNumber: number): string {
  const line = lines[lineNumber - 1] ?? "";
  const trimmed = line.trim();
  return trimmed.length > 180 ? trimmed.slice(0, 177) + "..." : trimmed;
}

function makeFinding(
  ruleId: string,
  file: string,
  line: number,
  lines: string[],
  customSnippet?: string,
): LegacyFinding {
  const rule = RULE_BY_ID.get(ruleId)!;
  return {
    file,
    line,
    ruleId: rule.ruleId,
    severity: rule.severity,
    snippet: customSnippet ?? getLineSnippet(lines, line),
    message: rule.message,
    keepWhen: rule.keepWhen,
    dropWhen: rule.dropWhen,
  };
}

function extractBalancedCallBlock(content: string, openParenIndex: number): string {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;
  const maxEnd = Math.min(content.length, openParenIndex + 4000);

  for (let i = openParenIndex; i < maxEnd; i++) {
    const ch = content[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === "`") inTemplate = false;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === "`") {
      inTemplate = true;
    } else if (ch === "(") {
      depth++;
    } else if (ch === ")") {
      depth--;
      if (depth === 0) {
        return content.slice(openParenIndex, i + 1);
      }
    }
  }
  return content.slice(openParenIndex, maxEnd);
}

function splitTopLevelCallArgs(callBlock: string): string[] {
  const inner =
    callBlock.startsWith("(") && callBlock.endsWith(")")
      ? callBlock.slice(1, -1)
      : callBlock.startsWith("(")
        ? callBlock.slice(1)
        : callBlock;
  const args: string[] = [];
  let parenDepth = 0;
  let braceDepth = 0;
  let bracketDepth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;
  let start = 0;

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      continue;
    }
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === "`") inTemplate = false;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
    } else if (ch === '"') {
      inDouble = true;
    } else if (ch === "`") {
      inTemplate = true;
    } else if (ch === "(") {
      parenDepth++;
    } else if (ch === ")") {
      if (parenDepth > 0) parenDepth--;
    } else if (ch === "{") {
      braceDepth++;
    } else if (ch === "}") {
      if (braceDepth > 0) braceDepth--;
    } else if (ch === "[") {
      bracketDepth++;
    } else if (ch === "]") {
      if (bracketDepth > 0) bracketDepth--;
    } else if (
      ch === "," &&
      parenDepth === 0 &&
      braceDepth === 0 &&
      bracketDepth === 0
    ) {
      args.push(inner.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = inner.slice(start).trim();
  if (tail.length > 0) {
    args.push(tail);
  }
  return args;
}

function isServerBffContext(relFile: string, content: string): boolean {
  const hasUseClient = /^\s*["']use client["']\s*;?/m.test(content);
  if (hasUseClient) {
    return false;
  }
  if (
    /(?:^|\/)(?:api|server|bff)\/|\/route\.[cm]?[tj]sx?$|\.server\.[cm]?[tj]sx?$/i.test(
      relFile,
    )
  ) {
    return true;
  }
  if (
    /^\s*["']use server["']\s*;?/m.test(content) ||
    /\b(?:NextRequest|NextResponse|NextApiRequest|NextApiResponse)\b/.test(content)
  ) {
    return true;
  }
  return false;
}

function scanGtagConsentV2(
  relFile: string,
  content: string,
  lines: string[],
): Array<{ guideId: string; finding: LegacyFinding }> {
  const results: Array<{ guideId: string; finding: LegacyFinding }> = [];
  const consentCallRegex = /\bgtag\s*\(\s*['"]consent['"]\s*,\s*['"](default|update)['"]/g;
  let hasValidDefaultV2 = false;
  let hasAnyDefaultCall = false;

  let match: RegExpExecArray | null;
  while ((match = consentCallRegex.exec(content)) !== null) {
    const callType = match[1];
    const openParen = content.indexOf("(", match.index);
    const callBlock = extractBalancedCallBlock(content, openParen);
    const hasAdUserData = /\bad_user_data\b/.test(callBlock);
    const hasAdPersonalization = /\bad_personalization\b/.test(callBlock);

    if (callType === "default") {
      hasAnyDefaultCall = true;
      if (hasAdUserData && hasAdPersonalization) {
        hasValidDefaultV2 = true;
      }
    }

    if (!hasAdUserData || !hasAdPersonalization) {
      const line = lineNumberAtIndex(content, match.index);
      results.push({
        guideId: "google-consent-mode-v2",
        finding: makeFinding("gtag-missing-consent-v2", relFile, line, lines),
      });
    }
  }

  if (!hasValidDefaultV2 && !hasAnyDefaultCall) {
    const configRegex = /\bgtag\s*\(\s*['"]config['"]/g;
    let cfgMatch: RegExpExecArray | null;
    while ((cfgMatch = configRegex.exec(content)) !== null) {
      const line = lineNumberAtIndex(content, cfgMatch.index);
      results.push({
        guideId: "google-consent-mode-v2",
        finding: makeFinding("gtag-missing-consent-v2", relFile, line, lines),
      });
    }
  }

  return results;
}

function scanRegexPerLine(
  ruleId: string,
  guideId: string,
  relFile: string,
  lines: string[],
  pattern: RegExp,
  excludePattern?: RegExp,
): Array<{ guideId: string; finding: LegacyFinding }> {
  const results: Array<{ guideId: string; finding: LegacyFinding }> = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const lineText = lines[idx];
    if (pattern.test(lineText)) {
      if (excludePattern && excludePattern.test(lineText)) {
        continue;
      }
      results.push({
        guideId,
        finding: makeFinding(ruleId, relFile, idx + 1, lines),
      });
    }
  }
  return results;
}

export function scanFileContent(
  relFile: string,
  content: string,
  ctx: ScanContext,
): Array<{ guideId: string; finding: LegacyFinding }> {
  const normalized = content.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const findings: Array<{ guideId: string; finding: LegacyFinding }> = [];

  // Rule 1: sitecore-legacy-jss
  if (relFile.endsWith("scjssconfig.json")) {
    findings.push({
      guideId: "sitecore-xm-cloud-content-sdk",
      finding: makeFinding(
        "sitecore-legacy-jss",
        relFile,
        1,
        lines,
        lines[0]?.trim() || "scjssconfig.json",
      ),
    });
  }
  findings.push(
    ...scanRegexPerLine(
      "sitecore-legacy-jss",
      "sitecore-xm-cloud-content-sdk",
      relFile,
      lines,
      /@sitecore-jss\/|scjssconfig\.json|\bExperienceEditor\b|\bwithSitecoreContext\b/,
    ),
  );

  // Rule 2: google-content-api-shopping
  findings.push(
    ...scanRegexPerLine(
      "google-content-api-shopping",
      "first-party-attribution-google-merchant-api",
      relFile,
      lines,
      /\bshoppingcontent\b|content\.googleapis\.com\/content\/v2(?:\.1)?/,
    ),
  );

  // Rule 3: adobe-legacy-analytics
  findings.push(
    ...scanRegexPerLine(
      "adobe-legacy-analytics",
      "adobe-aep-alloy-xdm",
      relFile,
      lines,
      /\bAppMeasurement\b|\bVisitor\.getInstance\b|\badobe\.target\b|\bmboxCreate\b|\/at\.js\b/,
    ),
  );

  // Rule 4: universal-analytics-ua
  findings.push(
    ...scanRegexPerLine(
      "universal-analytics-ua",
      "ga4-datalayer-measurement-protocol",
      relFile,
      lines,
      /\bUA-\d{4,10}-\d+\b|\bga\s*\(\s*['"]create['"]|google-analytics\.com\/analytics\.js/,
    ),
  );

  // Rule 5: gtag-missing-consent-v2
  findings.push(...scanGtagConsentV2(relFile, normalized, lines));

  // Rule 6: shopify-deprecated-checkout-api
  findings.push(
    ...scanRegexPerLine(
      "shopify-deprecated-checkout-api",
      "shopify-hydrogen-storefront-functions",
      relFile,
      lines,
      /\b(?:checkoutCreate|checkoutLineItemsAdd)\b/,
    ),
  );

  // Rule 7: hubspot-legacy-hapikey
  findings.push(
    ...scanRegexPerLine(
      "hubspot-legacy-hapikey",
      "hubspot-crm-forms-webhooks",
      relFile,
      lines,
      /\bhapikey\s*=|api\.hubapi\.com\/contacts\/v1\//i,
    ),
  );

  // Rule 8: segment-legacy-v1-snippet
  findings.push(
    ...scanRegexPerLine(
      "segment-legacy-v1-snippet",
      "segment-protocols-unify-edge",
      relFile,
      lines,
      /analytics\.SNIPPET_VERSION\s*=\s*["']4\.|cdn\.segment\.com\/analytics\.js\/v1\//,
    ),
  );

  // Rule 9: sitecore-engage-with-xmcloud-cloudsdk
  const fileHasContentSdk = /@sitecore-content-sdk\//.test(normalized);
  if (ctx.workspaceHasSitecoreContentSdk || fileHasContentSdk) {
    findings.push(
      ...scanRegexPerLine(
        "sitecore-engage-with-xmcloud-cloudsdk",
        "sitecore-cdp-cloud-sdk",
        relFile,
        lines,
        /@sitecore\/engage\b/,
      ),
    );
  }

  // Rule 10: sync-ab-antiflicker-snippet
  const antiflickerMatchedLines = new Set<number>();
  for (let idx = 0; idx < lines.length; idx++) {
    const lineText = lines[idx];
    if (/\basync-hide\b/.test(lineText)) {
      antiflickerMatchedLines.add(idx + 1);
      findings.push({
        guideId: "edge-zero-flicker-experimentation",
        finding: makeFinding("sync-ab-antiflicker-snippet", relFile, idx + 1, lines),
      });
    }
  }
  const opacityZeroRegex = /opacity\s*:\s*0(?:\s*;|\s*!important)/gi;
  let opMatch: RegExpExecArray | null;
  while ((opMatch = opacityZeroRegex.exec(normalized)) !== null) {
    const windowStart = Math.max(0, opMatch.index - 200);
    const windowEnd = Math.min(normalized.length, opMatch.index + 600);
    const nearby = normalized.slice(windowStart, windowEnd);
    if (/\bsetTimeout\b|\banti[-_]?flicker\b|\bdataLayer\b/i.test(nearby)) {
      const line = lineNumberAtIndex(normalized, opMatch.index);
      if (!antiflickerMatchedLines.has(line)) {
        antiflickerMatchedLines.add(line);
        findings.push({
          guideId: "edge-zero-flicker-experimentation",
          finding: makeFinding("sync-ab-antiflicker-snippet", relFile, line, lines),
        });
      }
    }
  }

  // Rule 11: sitecore-legacy-xp-mvc
  if (!/@legacy-xp-adapter\b/.test(normalized)) {
    findings.push(
      ...scanRegexPerLine(
        "sitecore-legacy-xp-mvc",
        "sitecore-xm-cloud-content-sdk",
        relFile,
        lines,
        /@Html\.Sitecore\s*\(|Sitecore\.Context\.Item\b|\bGlass\.Mapper\.Sc\b/,
      ),
    );
  }

  // Rule 12: optimizely-cms11-legacy-api
  if (!/@cms12-migration-shim\b/.test(normalized)) {
    findings.push(
      ...scanRegexPerLine(
        "optimizely-cms11-legacy-api",
        "optimizely-cms-saas-graph",
        relFile,
        lines,
        /\bEPiServer\.Core\b|\bIContentLoader\b|\bContentAreaFor\b|@episerver\//,
      ),
    );
  }

  // Rule 13: aem-legacy-clientlibs-sightly
  if (!/\baem-ams-legacy\b/.test(normalized)) {
    findings.push(
      ...scanRegexPerLine(
        "aem-legacy-clientlibs-sightly",
        "aem-edge-delivery-services",
        relFile,
        lines,
        /cq:includeClientLib\b|data-sly-use\b|\/etc\.clientlibs\/|\bgranite\.jquery\b/,
      ),
    );
  }

  // Rule 14: contentful-legacy-preview-token-client
  const hasDraftModeCheck = /\bdraftMode\b/.test(normalized);
  const contentfulLines = new Set<number>();
  for (let idx = 0; idx < lines.length; idx++) {
    const lineText = lines[idx];
    if (/\b(?:NEXT_PUBLIC_CONTENTFUL_PREVIEW_TOKEN|VITE_CONTENTFUL_PREVIEW_TOKEN)\b/.test(lineText)) {
      contentfulLines.add(idx + 1);
      findings.push({
        guideId: "contentful-sanity-headless-patterns",
        finding: makeFinding("contentful-legacy-preview-token-client", relFile, idx + 1, lines),
      });
    }
  }
  if (!hasDraftModeCheck) {
    const previewHostRegex = /preview\.contentful\.com/g;
    let cfMatch: RegExpExecArray | null;
    while ((cfMatch = previewHostRegex.exec(normalized)) !== null) {
      const windowStart = Math.max(0, cfMatch.index - 300);
      const windowEnd = Math.min(normalized.length, cfMatch.index + 500);
      const nearby = normalized.slice(windowStart, windowEnd);
      if (/\baccessToken\s*:\s*["'][^"']+["']|access_token=/.test(nearby)) {
        const line = lineNumberAtIndex(normalized, cfMatch.index);
        if (!contentfulLines.has(line)) {
          contentfulLines.add(line);
          findings.push({
            guideId: "contentful-sanity-headless-patterns",
            finding: makeFinding("contentful-legacy-preview-token-client", relFile, line, lines),
          });
        }
      }
    }
  }

  // Rule 15: dxp-insecure-preview-bypass
  const hasPreviewSecretVerification =
    /\b(?:timingSafeEqual|verifyPreviewSecret)\b|x-preview-secret/i.test(normalized);
  if (!hasPreviewSecretVerification) {
    const hasDraftModeCall = /\bdraftMode\s*\(\s*\)/.test(normalized);
    for (let idx = 0; idx < lines.length; idx++) {
      const lineText = lines[idx];
      const matchesDirect =
        /\bres\.setPreviewData\s*\(|\bdraftMode\s*\(\s*\)\s*\.enable\s*\(|\(\s*await\s+draftMode\s*\(\s*\)\s*\)\s*\.enable\s*\(/.test(
          lineText,
        );
      const matchesVarDraft =
        hasDraftModeCall && /\.\s*enable\s*\(\s*\)/.test(lineText);
      if (matchesDirect || matchesVarDraft) {
        findings.push({
          guideId: "dxp-preview-and-revalidation",
          finding: makeFinding("dxp-insecure-preview-bypass", relFile, idx + 1, lines),
        });
      }
    }
  }

  // Rule 16: dxp-unverified-revalidation-webhook
  const isHttpRouteHandler =
    /\bexport\s+(?:async\s+)?function\s+(?:POST|GET|PUT|PATCH|DELETE)\b|\b(?:NextRequest|NextApiRequest)\b|\(\s*(?:req|request)\b/.test(
      normalized,
    );
  const hasWebhookSignatureCheck =
    /\b(?:createHmac|timingSafeEqual|verifySignature)\b/.test(normalized);
  if (isHttpRouteHandler && !hasWebhookSignatureCheck) {
    findings.push(
      ...scanRegexPerLine(
        "dxp-unverified-revalidation-webhook",
        "dxp-preview-and-revalidation",
        relFile,
        lines,
        /\b(?:revalidateTag|revalidatePath)\s*\(/,
      ),
    );
  }

  // Rule 17: shopify-legacy-ajax-cart
  const isLiquidTemplate =
    relFile.endsWith(".liquid") || /\btheme\.liquid\b/i.test(normalized);
  if (!isLiquidTemplate) {
    findings.push(
      ...scanRegexPerLine(
        "shopify-legacy-ajax-cart",
        "shopify-hydrogen-storefront-functions",
        relFile,
        lines,
        /\/cart\/(?:add|update)\.js\b|@shopify\/buy-button-js\b/,
      ),
    );
  }

  // Rule 18: commercetools-legacy-v1-sdk
  if (!/@commercetools\/ts-client\b/.test(normalized)) {
    findings.push(
      ...scanRegexPerLine(
        "commercetools-legacy-v1-sdk",
        "commercetools-composable-checkout",
        relFile,
        lines,
        /@commercetools\/(?:sdk-client(?![-\w])|api-request-builder(?![-\w])|sdk-middleware-auth(?![-\w]))/,
      ),
    );
  }

  // Rule 19: adobe-commerce-legacy-rest-checkout
  if (!/\bluma-legacy\b/.test(normalized)) {
    findings.push(
      ...scanRegexPerLine(
        "adobe-commerce-legacy-rest-checkout",
        "adobe-commerce-dropins-mesh",
        relFile,
        lines,
        /\/V1\/guest-carts\b|\/V1\/carts\/mine\b|Magento_Checkout\/js\//,
      ),
    );
  }

  // Rule 20: ordercloud-legacy-sdk-or-secret
  if (!isServerBffContext(relFile, normalized)) {
    const ocMatchedLines = new Set<number>();
    for (let idx = 0; idx < lines.length; idx++) {
      if (/\bOrderCloudSDK\.Config\b/.test(lines[idx])) {
        ocMatchedLines.add(idx + 1);
        findings.push({
          guideId: "ordercloud-configured-commerce",
          finding: makeFinding("ordercloud-legacy-sdk-or-secret", relFile, idx + 1, lines),
        });
      }
    }
    const authAnonRegex = /\bAuth\.Anonymous\s*\(/g;
    let ocMatch: RegExpExecArray | null;
    while ((ocMatch = authAnonRegex.exec(normalized)) !== null) {
      const openParen = normalized.indexOf("(", ocMatch.index);
      const callBlock = extractBalancedCallBlock(normalized, openParen);
      const args = splitTopLevelCallArgs(callBlock);
      const thirdArg = args[2] ?? "";
      const hasSecretArg =
        (thirdArg.length > 0 && !/^["']{2}$|^undefined$|^null$/.test(thirdArg)) ||
        /\bclientSecret\s*:\s*(?!["']{2}|undefined\b|null\b)\S+/.test(callBlock);
      if (hasSecretArg) {
        const line = lineNumberAtIndex(normalized, ocMatch.index);
        if (!ocMatchedLines.has(line)) {
          ocMatchedLines.add(line);
          findings.push({
            guideId: "ordercloud-configured-commerce",
            finding: makeFinding("ordercloud-legacy-sdk-or-secret", relFile, line, lines),
          });
        }
      }
    }
  }

  // Rule 21: datalayer-unhashed-pii
  const piiCallRegex = /\bdataLayer\.push\s*\(|\bgtag\s*\(\s*['"]event['"]\s*,/g;
  const piiMatchedLines = new Set<number>();
  let piiMatch: RegExpExecArray | null;
  while ((piiMatch = piiCallRegex.exec(normalized)) !== null) {
    const openParen = normalized.indexOf("(", piiMatch.index);
    const callBlock = extractBalancedCallBlock(normalized, openParen);
    const hasPiiKey = /\b(?:email|phone|first_name|last_name)\s*:/.test(callBlock);
    if (!hasPiiKey) {
      continue;
    }
    const isHashedOrRedacted =
      /\b(?:sha256|hashEmail|redactPii)\b|redacted/i.test(callBlock);
    if (isHashedOrRedacted) {
      continue;
    }
    const line = lineNumberAtIndex(normalized, piiMatch.index);
    if (!piiMatchedLines.has(line)) {
      piiMatchedLines.add(line);
      findings.push({
        guideId: "ga4-datalayer-measurement-protocol",
        finding: makeFinding("datalayer-unhashed-pii", relFile, line, lines),
      });
    }
  }

  // Rule 22: optimizely-odp-legacy-zaius
  if (!/\bodp-migration-shim\b/.test(normalized)) {
    findings.push(
      ...scanRegexPerLine(
        "optimizely-odp-legacy-zaius",
        "optimizely-odp-identity",
        relFile,
        lines,
        /\bzaius\.(?:event|customer)\b|cloudfront\.net\/v2\/zaius\b/,
      ),
    );
  }

  // Rule 23: sitecore-cdp-legacy-boxever
  if (!/\bcloudsdk-migration-shim\b/.test(normalized)) {
    findings.push(
      ...scanRegexPerLine(
        "sitecore-cdp-legacy-boxever",
        "sitecore-cdp-cloud-sdk",
        relFile,
        lines,
        /\b_boxeverq\b|boxever\.min\.js\b|api\.boxever\.com\b/,
      ),
    );
  }

  // Rule 24: optimizely-legacy-web-sync-snippet
  const optiScriptRegex =
    /<script\b[^>]*src\s*=\s*["']https:\/\/cdn\.optimizely\.com\/js\/[^"']*["'][^>]*>/gi;
  let optiMatch: RegExpExecArray | null;
  while ((optiMatch = optiScriptRegex.exec(normalized)) !== null) {
    if (!/\b(?:async|defer)\b/i.test(optiMatch[0])) {
      const line = lineNumberAtIndex(normalized, optiMatch.index);
      findings.push({
        guideId: "optimizely-feature-experimentation",
        finding: makeFinding("optimizely-legacy-web-sync-snippet", relFile, line, lines),
      });
    }
  }

  // Rule 25: launchdarkly-legacy-v1-sdk
  const ldMatchedLines = new Set<number>();
  for (let idx = 0; idx < lines.length; idx++) {
    if (/(?<![\w/-])launchdarkly-node-server-sdk\b|\bldclient-node\b/.test(lines[idx])) {
      ldMatchedLines.add(idx + 1);
      findings.push({
        guideId: "launchdarkly-feature-flags",
        finding: makeFinding("launchdarkly-legacy-v1-sdk", relFile, idx + 1, lines),
      });
    }
  }
  const ldVariationRegex = /\.variation\s*\(/g;
  let ldVarMatch: RegExpExecArray | null;
  while ((ldVarMatch = ldVariationRegex.exec(normalized)) !== null) {
    const openParen = normalized.indexOf("(", ldVarMatch.index);
    const callBlock = extractBalancedCallBlock(normalized, openParen);
    const args = splitTopLevelCallArgs(callBlock);
    const contextArg = args[1] ?? "";
    if (contextArg.startsWith("{") && !/\bkind\s*:/.test(contextArg)) {
      const line = lineNumberAtIndex(normalized, ldVarMatch.index);
      if (!ldMatchedLines.has(line)) {
        ldMatchedLines.add(line);
        findings.push({
          guideId: "launchdarkly-feature-flags",
          finding: makeFinding("launchdarkly-legacy-v1-sdk", relFile, line, lines),
        });
      }
    }
  }

  // Rule 26: unconsented-third-party-pixel
  const hasCmpGate =
    /\b(?:OneTrust|Optanon|Cookiebot|Usercentrics|__tcfapi|__gpp)\b|type\s*=\s*["']text\/plain["']|data-cookieconsent|optanon-category/i.test(
      normalized,
    );
  if (!hasCmpGate) {
    findings.push(
      ...scanRegexPerLine(
        "unconsented-third-party-pixel",
        "cmp-tcf-gpp-implementation",
        relFile,
        lines,
        /\bfbq\s*\(\s*['"]init['"]|connect\.facebook\.net\/en_US\/fbevents\.js|\bsnaptr\s*\(\s*['"]init['"]|\bttq\.load\s*\(/,
      ),
    );
  }

  // Rule 27: legacy-dnt-without-sec-gpc
  const hasSecGpc = /\bglobalPrivacyControl\b|sec-gpc/i.test(normalized);
  if (!hasSecGpc) {
    findings.push(
      ...scanRegexPerLine(
        "legacy-dnt-without-sec-gpc",
        "gpc-ccpa-gdpr-technical-enforcement",
        relFile,
        lines,
        /\bnavigator\.doNotTrack\b|headers\s*(?:\[\s*['"]dnt['"]\s*\]|\.get\s*\(\s*['"]dnt['"]\s*\))/i,
      ),
    );
  }

  // Rule 28: marketo-legacy-soap-or-unbounded
  const marketoMatchedLines = new Set<number>();
  for (let idx = 0; idx < lines.length; idx++) {
    if (/\bMktowsClient\b|\bmktows\b/i.test(lines[idx])) {
      marketoMatchedLines.add(idx + 1);
      findings.push({
        guideId: "marketo-engage-rest-integrations",
        finding: makeFinding("marketo-legacy-soap-or-unbounded", relFile, idx + 1, lines),
      });
    }
  }
  const hasConcurrencyLimiter =
    /\b(?:pLimit|concurrency|Semaphore|maxConcurrent)\b/i.test(normalized);
  if (!hasConcurrencyLimiter) {
    const promiseAllRegex = /\bPromise\.all\s*\(/g;
    let mktMatch: RegExpExecArray | null;
    while ((mktMatch = promiseAllRegex.exec(normalized)) !== null) {
      const openParen = normalized.indexOf("(", mktMatch.index);
      const callBlock = extractBalancedCallBlock(normalized, openParen);
      if (/\.map\s*\(/.test(callBlock) && /rest\/v1\/leads\.json/.test(callBlock)) {
        const line = lineNumberAtIndex(normalized, mktMatch.index);
        if (!marketoMatchedLines.has(line)) {
          marketoMatchedLines.add(line);
          findings.push({
            guideId: "marketo-engage-rest-integrations",
            finding: makeFinding("marketo-legacy-soap-or-unbounded", relFile, line, lines),
          });
        }
      }
    }
  }

  // Rule 29: sfmc-legacy-v1-auth-or-soap
  const hasSfmcSoapBoundary =
    /(?:\/\/|#|<!--|\/\*)\s*[^\n]*\b(?:SOAP_BOUNDARY|QueryDefinition|TriggeredSend)\b|\bSOAP_BOUNDARY\b/.test(
      normalized,
    );
  if (!hasSfmcSoapBoundary) {
    findings.push(
      ...scanRegexPerLine(
        "sfmc-legacy-v1-auth-or-soap",
        "salesforce-marketing-cloud-apis",
        relFile,
        lines,
        /auth\.exacttargetapis\.com\/v1\/requestToken\b|webservice\.exacttarget\.com\/Service\.asmx\b/i,
      ),
    );
  }

  // Rule 30: client-only-json-ld-injection
  const hasServerJsonLdTag =
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>/i.test(normalized);
  if (!hasServerJsonLdTag) {
    const createScriptRegex =
      /\bdocument\.createElement\s*\(\s*['"]script['"]\s*\)/g;
    let ldJsonMatch: RegExpExecArray | null;
    while ((ldJsonMatch = createScriptRegex.exec(normalized)) !== null) {
      const windowStart = Math.max(0, ldJsonMatch.index - 100);
      const windowEnd = Math.min(normalized.length, ldJsonMatch.index + 500);
      const nearby = normalized.slice(windowStart, windowEnd);
      if (/application\/ld\+json/i.test(nearby)) {
        const line = lineNumberAtIndex(normalized, ldJsonMatch.index);
        findings.push({
          guideId: "structured-data-json-ld",
          finding: makeFinding("client-only-json-ld-injection", relFile, line, lines),
        });
      }
    }
  }

  // Shared Consent Mode v2 default check for Rules 31 and 33
  const defaultConsentRegex = /\bgtag\s*\(\s*['"]consent['"]\s*,\s*['"]default['"]/g;
  let hasFullDefaultConsentV2 = false;
  let hasDeniedDefaultConsent = false;
  let dcMatch: RegExpExecArray | null;
  while ((dcMatch = defaultConsentRegex.exec(normalized)) !== null) {
    const openParen = normalized.indexOf("(", dcMatch.index);
    const callBlock = extractBalancedCallBlock(normalized, openParen);
    if (/\bad_user_data\b/.test(callBlock) && /\bad_personalization\b/.test(callBlock)) {
      hasFullDefaultConsentV2 = true;
    }
    if (/['"]denied['"]/.test(callBlock)) {
      hasDeniedDefaultConsent = true;
    }
  }

  // Rule 31: ga4-legacy-ip-or-signals-backstop
  const rule31MatchedLines = new Set<number>();
  if (!hasFullDefaultConsentV2) {
    const legacyBackstopFindings = scanRegexPerLine(
      "ga4-legacy-ip-or-signals-backstop",
      "google-analytics-ads-ip-consent-governance",
      relFile,
      lines,
      /(?:['"]anonymize_ip['"]|\banonymize_ip)\s*:\s*true\b|['"]anonymize_ip['"]\s*,\s*true\b|(?:['"]allow_google_signals['"]|\ballow_google_signals)\s*:\s*false\b|['"]allow_google_signals['"]\s*,\s*false\b|(?:['"]allow_ad_personalization_signals['"]|\ballow_ad_personalization_signals)\s*:\s*false\b|['"]allow_ad_personalization_signals['"]\s*,\s*false\b/,
    );
    for (const item of legacyBackstopFindings) {
      rule31MatchedLines.add(item.finding.line);
      findings.push(item);
    }
  }
  const hasMpCollect = /\/mp\/collect\b/.test(normalized);
  const hasMpIpAnonymizer =
    /(?:\b(?:getAnonymizedIpAddress|anonymizeIp|maskIp|truncateIp|redactIp)|@ip-override-consented)/.test(
      normalized,
    );
  if (hasMpCollect && !hasMpIpAnonymizer) {
    for (let idx = 0; idx < lines.length; idx++) {
      if (/\bip_override\b|['"]ip_override['"]/.test(lines[idx])) {
        const line = idx + 1;
        if (!rule31MatchedLines.has(line)) {
          rule31MatchedLines.add(line);
          findings.push({
            guideId: "google-analytics-ads-ip-consent-governance",
            finding: makeFinding(
              "ga4-legacy-ip-or-signals-backstop",
              relFile,
              line,
              lines,
            ),
          });
        }
      }
    }
  }

  // Rule 32: sgtm-unredacted-ads-ip-forwarding
  const hasSgtmIpAnonymizer =
    /(?:\b(?:getAnonymizedIpAddress|anonymizeIp|maskIp|truncateIp|redactIp|ipAnonymizer)|@ip-forwarding-consented)/.test(
      normalized,
    );
  if (!hasSgtmIpAnonymizer) {
    const hasSgtmProxyContext =
      /\bSGTM_ORIGIN\b|\bsgtm\b|\bserver_container_url\b|\bgtm-server\b|\/metrics\b/i.test(
        normalized,
      );
    if (hasSgtmProxyContext) {
      const rule32ProxyLines = new Set<number>();
      const xffRegex = /x-forwarded-for/gi;
      let xffMatch: RegExpExecArray | null;
      while ((xffMatch = xffRegex.exec(normalized)) !== null) {
        const windowStart = Math.max(0, xffMatch.index - 500);
        const windowEnd = Math.min(normalized.length, xffMatch.index + 300);
        const nearby = normalized.slice(windowStart, windowEnd);
        if (/(?:cf-connecting-ip|x-real-ip|\bclientIp\b)/i.test(nearby)) {
          const line = lineNumberAtIndex(normalized, xffMatch.index);
          if (!rule32ProxyLines.has(line)) {
            rule32ProxyLines.add(line);
            findings.push({
              guideId: "google-analytics-ads-ip-consent-governance",
              finding: makeFinding(
                "sgtm-unredacted-ads-ip-forwarding",
                relFile,
                line,
                lines,
              ),
            });
          }
        }
      }
    }

    const isSgtmExportJson =
      relFile.toLowerCase().endsWith(".json") &&
      /"containerVersion"\s*:/.test(normalized) &&
      /"tag"\s*:/.test(normalized);
    if (isSgtmExportJson) {
      const hasIpOverrideTransform =
        /"ip_override"|ip_override/.test(normalized) &&
        (/"transformation"\s*:/.test(normalized) || /\bAUGMENT_EVENT\b/.test(normalized));
      if (!hasIpOverrideTransform) {
        findings.push(
          ...scanRegexPerLine(
            "sgtm-unredacted-ads-ip-forwarding",
            "google-analytics-ads-ip-consent-governance",
            relFile,
            lines,
            /"(?:sgtm_ads_ct|awct|sp|flc|fls|gads_conversion|gads_remarketing|floodlight_counter|floodlight_sales)"/,
          ),
        );
      }
    }
  }

  // Rule 33: ga4-ads-missing-redaction-or-tcf
  const rule33MatchedLines = new Set<number>();
  const redactionFalseFindings = scanRegexPerLine(
    "ga4-ads-missing-redaction-or-tcf",
    "google-analytics-ads-ip-consent-governance",
    relFile,
    lines,
    /\bgtag\s*\(\s*['"]set['"]\s*,\s*['"]ads_data_redaction['"]\s*,\s*false\b|(?:['"]ads_data_redaction['"]|\bads_data_redaction)\s*:\s*false\b/,
  );
  for (const item of redactionFalseFindings) {
    rule33MatchedLines.add(item.finding.line);
    findings.push(item);
  }

  const hasAdsDataRedactionTrue = /\bads_data_redaction\b[\s\S]{0,40}\btrue\b/.test(
    normalized,
  );
  if (hasDeniedDefaultConsent && !hasAdsDataRedactionTrue) {
    const gtagAdsConfigRegex =
      /\bgtag\s*\(\s*['"]config['"]\s*,\s*['"](?:AW|G)-[A-Z0-9-]+['"]/g;
    let cfgAdsMatch: RegExpExecArray | null;
    while ((cfgAdsMatch = gtagAdsConfigRegex.exec(normalized)) !== null) {
      const line = lineNumberAtIndex(normalized, cfgAdsMatch.index);
      if (!rule33MatchedLines.has(line)) {
        rule33MatchedLines.add(line);
        findings.push({
          guideId: "google-analytics-ads-ip-consent-governance",
          finding: makeFinding(
            "ga4-ads-missing-redaction-or-tcf",
            relFile,
            line,
            lines,
          ),
        });
      }
    }
  }

  const hasFirebaseAnalytics =
    /['"]@?firebase\/analytics(?:\/[^'"]*)?['"]|\bgetAnalytics\s*\(/.test(
      normalized,
    );
  if (hasFirebaseAnalytics) {
    const setConsentRegex = /\bsetConsent\s*\(/g;
    let hasValidFirebaseConsent = false;
    let scMatch: RegExpExecArray | null;
    while ((scMatch = setConsentRegex.exec(normalized)) !== null) {
      const openParen = normalized.indexOf("(", scMatch.index);
      const callBlock = extractBalancedCallBlock(normalized, openParen);
      if (callBlock.includes("{")) {
        if (
          /\bad_user_data\b/.test(callBlock) &&
          /\bad_personalization\b/.test(callBlock)
        ) {
          hasValidFirebaseConsent = true;
          break;
        }
      } else if (
        /\bad_user_data\b/.test(normalized) &&
        /\bad_personalization\b/.test(normalized)
      ) {
        hasValidFirebaseConsent = true;
        break;
      }
    }
    if (!hasValidFirebaseConsent) {
      for (let idx = 0; idx < lines.length; idx++) {
        if (
          /['"]@?firebase\/analytics(?:\/[^'"]*)?['"]|\bgetAnalytics\s*\(/.test(
            lines[idx],
          )
        ) {
          const line = idx + 1;
          if (!rule33MatchedLines.has(line)) {
            rule33MatchedLines.add(line);
            findings.push({
              guideId: "google-analytics-ads-ip-consent-governance",
              finding: makeFinding(
                "ga4-ads-missing-redaction-or-tcf",
                relFile,
                line,
                lines,
              ),
            });
          }
        }
      }
    }
  }

  return findings;
}
