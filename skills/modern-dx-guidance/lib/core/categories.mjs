                          
                     
                     
                     
         
              
               
         
                     
             
                      
                    

                                     
                     
                
                      
 

export const VALID_CATEGORIES                                = [
  {
    slug: "agency-presales",
    title: "Agency Pre-Sales, Discovery & Solution Architecture",
    description:
      "Digital consulting pre-sales governance, RFP/RFI technical proposals, technical discovery and platform audits, bottom-up SOW estimation, and Solution Architecture Review Board (ARB) gates.",
  },
  {
    slug: "agency-delivery",
    title: "Enterprise & Multi-Team Agency Delivery",
    description:
      "Multi-team digital experience & commerce delivery operations, engagement governance, QA/release management, client onboarding/enablement, managed services, composable architecture boundaries, multi-brand/multi-locale routing, and engineering-vs-MarOps scope contracts.",
  },
  {
    slug: "agency-practice",
    title: "Internal Agency Practice Operations & Partner Ecosystem",
    description:
      "Behind-the-scenes consulting practice operations covering capacity and utilization planning, reusable accelerators and IP governance, engineering knowledge management, and partner co-sell and certification programs.",
  },
  {
    slug: "dxp",
    title: "Composable & Headless DXP",
    description:
      "Headless DXP modeling, preview sessions, webhook cache revalidation, Sitecore XM Cloud Content SDK, Optimizely CMS SaaS/Graph, Contentful/Sanity, and AEM Edge Delivery Services.",
  },
  {
    slug: "commerce",
    title: "Composable & Enterprise Commerce",
    description:
      "Headless cart/checkout state machines, Shopify Hydrogen & Functions, commercetools Checkout SDK, Adobe Commerce Drop-ins/API Mesh/App Builder, OrderCloud, and Configured Commerce.",
  },
  {
    slug: "analytics",
    title: "Analytics, Event Schemas & Server-Side Tagging",
    description:
      "Typed event schemas, GA4 Data Layer & Measurement Protocol v2, server-side Google Tag Manager (sGTM), RudderStack, Snowplow Iglu schemas, and OpenTelemetry correlation.",
  },
  {
    slug: "cdp",
    title: "CDPs & Identity Resolution",
    description:
      "Anonymous-to-known identity stitching, Segment Protocols/Unify/Edge SDK, Sitecore CDP Cloud SDK/Engage, Adobe Experience Platform alloy.js/XDM, and Optimizely Data Platform (ODP).",
  },
  {
    slug: "personalization",
    title: "Personalization, Feature Flagging & Experimentation",
    description:
      "Zero-flicker Edge Middleware bucketing, Vercel Flags SDK, Optimizely Feature Experimentation, Sitecore Personalize Decision Models, and LaunchDarkly server/edge SDKs.",
  },
  {
    slug: "privacy",
    title: "Consent Management & Privacy Compliance",
    description:
      "Default-deny tag gating, Google Consent Mode v2 (Basic & Advanced), OneTrust/Cookiebot/Usercentrics, IAB TCF v2.2 & GPP, Sec-GPC, and GDPR/CCPA server-side enforcement.",
  },
  {
    slug: "crm-integrations",
    title: "Marketing Automation & CRM Integrations",
    description:
      "Resilient webhook HMAC verification, outbox/idempotency patterns, HubSpot CRM/Forms v3 & date-versioned APIs, Marketo Engage REST API, and Salesforce Marketing Cloud APIs.",
  },
  {
    slug: "technical-seo",
    title: "Technical SEO, Structured Data & Attribution",
    description:
      "Server-rendered Schema.org JSON-LD, dynamic sharded XML sitemaps, edge robots.txt, hreflang/canonicals, first-party UTM/click-ID capture, and Google Merchant API v1.",
  },
];

const CATEGORY_SET = new Set        (VALID_CATEGORIES.map((c) => c.slug));

export function isValidCategory(slug        )                       {
  return CATEGORY_SET.has(slug);
}
