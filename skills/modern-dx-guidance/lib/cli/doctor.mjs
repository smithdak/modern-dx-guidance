import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  normalizeDeliveryProfile,
                       
                   
} from "../core/mdgrc.mjs";
import { computeModernizationScore } from "../legacy-scan/reporters.mjs";
import { getRuleSuite } from "../legacy-scan/rules.mjs";
import {
  getKnownScanGuideIds,
  scanTargets,
  toPosixPath,
} from "../legacy-scan/scanner.mjs";
import { GUIDES } from "../rag/guides.mjs";
import { analyzeStaticSource } from "../wcag-scan/analyzer.mjs";

                                            
             
                 
                              
 

                               
                    
                  
                         
                  
                       
                              
                              
                      
                  
    
                                    
                                      
                                                 
                      
                          
                               
                               
                         
    
                         
 

                                  
                   
                 
                 
 

                            
                       
                                        
                                           
                                            
 

function parseMdgrcFileStrict(filePath        )                     {
  if (!existsSync(filePath)) {
    return null;
  }
  try {
    const st = statSync(filePath);
    if (!st.isFile()) {
      return null;
    }
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw)           ;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed                           ;
    const config              = {};
    if (typeof obj.allowPreviewFeatures === "boolean") {
      config.allowPreviewFeatures = obj.allowPreviewFeatures;
    }
    if (typeof obj.deliveryProfile === "string") {
      const normalized = normalizeDeliveryProfile(obj.deliveryProfile);
      if (normalized) {
        config.deliveryProfile = normalized;
      }
    }
    if (typeof obj.telemetry === "boolean") {
      config.telemetry = obj.telemetry;
    }
    return config;
  } catch {
    return null;
  }
}

function isSameDir(a        , b        )          {
  const normA = path.resolve(a);
  const normB = path.resolve(b);
  return process.platform === "win32"
    ? normA.toLowerCase() === normB.toLowerCase()
    : normA === normB;
}

function findWorkspaceMdgrc(targetDir        )                     {
  const rawHome = process.env.HOME || process.env.USERPROFILE || os.homedir();
  const resolvedHome = rawHome ? path.resolve(rawHome) : null;
  let current = path.resolve(targetDir);
  while (true) {
    const hasGit = existsSync(path.join(current, ".git"));
    if (resolvedHome && isSameDir(current, resolvedHome) && !hasGit) {
      break;
    }
    const candidate = path.join(current, ".mdgrc");
    const parsed = parseMdgrcFileStrict(candidate);
    if (parsed !== null) {
      return parsed;
    }
    if (hasGit) {
      break;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }
  return null;
}

function readPackageJsonDeps(
  pkgPath        ,
  deps             ,
)                          {
  if (!existsSync(pkgPath)) {
    return null;
  }
  try {
    const parsed = JSON.parse(readFileSync(pkgPath, "utf8"))           ;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const pkg = parsed                    ;
    for (const section of [
      pkg.dependencies,
      pkg.devDependencies,
      pkg.peerDependencies,
    ]) {
      if (section && typeof section === "object") {
        for (const name of Object.keys(section)) {
          deps.add(name);
        }
      }
    }
    return pkg;
  } catch {
    return null;
  }
}

function collectWorkspacePackages(targetDir        )   
                    
                                
                              
  {
  const deps = new Set        ();
  const rootPkg = readPackageJsonDeps(path.join(targetDir, "package.json"), deps);
  let workspacePackageCount = rootPkg ? 1 : 0;
  const hasWorkspacesField = Boolean(rootPkg && rootPkg.workspaces);

  for (const parentDirName of ["apps", "packages"]) {
    const parentDir = path.join(targetDir, parentDirName);
    if (!existsSync(parentDir)) {
      continue;
    }
    try {
      if (!statSync(parentDir).isDirectory()) {
        continue;
      }
      const entries = readdirSync(parentDir, { withFileTypes: true }).sort(
        (a, b) => a.name.localeCompare(b.name),
      );
      for (const entry of entries) {
        if (!entry.isDirectory()) {
          continue;
        }
        const subPkgPath = path.join(parentDir, entry.name, "package.json");
        if (readPackageJsonDeps(subPkgPath, deps) !== null) {
          workspacePackageCount++;
        }
      }
    } catch {
      // ignore unreadable workspace dirs
    }
  }

  return { deps, workspacePackageCount, hasWorkspacesField };
}

function collectConfigMarkers(targetDir        )              {
  const markers = new Set        ();
  let entries           = [];
  try {
    entries = readdirSync(targetDir);
  } catch {
    return markers;
  }

  for (const name of entries) {
    const lower = name.toLowerCase();
    if (
      lower === ".mdgrc" ||
      lower.startsWith("next.config.") ||
      lower.startsWith("sitecore.config.") ||
      lower === "scjssconfig.json" ||
      lower.startsWith("hydrogen.config.") ||
      lower === "shopify.app.toml" ||
      lower === "mesh.json" ||
      lower === "app.config.yaml" ||
      lower === "fstab.yaml" ||
      lower === "helix-query.yaml" ||
      lower.startsWith("sanity.config.")
    ) {
      markers.add(lower);
    }
  }
  return markers;
}

function hasAnyDep(deps             , exactOrPrefix        )          {
  if (exactOrPrefix.endsWith("*")) {
    const prefix = exactOrPrefix.slice(0, -1);
    for (const dep of deps) {
      if (dep.startsWith(prefix)) {
        return true;
      }
    }
    return false;
  }
  return deps.has(exactOrPrefix);
}

function hasMarkerPrefix(markers             , prefix        )          {
  for (const m of markers) {
    if (m.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

const DOCTOR_IGNORED_DIRS = new Set        ([
  "node_modules",
  ".git",
  "dist",
  ".next",
  "build",
  "coverage",
  ".agents",
  ".claude",
  ".cursor",
  ".codex",
  ".gemini",
]);

const DOCTOR_SELF_REPO_IGNORED_DIRS = new Set        ([
  "docs",
  "evals",
  "guides",
  "skills",
  "skills-src",
  "tests",
  "vendor",
]);

const UI_FILE_EXTENSIONS = new Set        ([
  ".html",
  ".htm",
  ".tsx",
  ".jsx",
  ".vue",
  ".svelte",
  ".astro",
]);

const CSS_FILE_EXTENSIONS = new Set        ([".css", ".scss", ".less"]);

function isSelfGuidanceRepoDir(dirPath        )          {
  const pkgPath = path.join(dirPath, "package.json");
  if (!existsSync(pkgPath)) {
    return false;
  }
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"))                      ;
    return pkg.name === "modern-dx-guidance";
  } catch {
    return false;
  }
}

function detectFrontendUiSurface(targetDir        )   
                      
                                 
  {
  const selfRepo = isSelfGuidanceRepoDir(targetDir);
  let hasUiFiles = false;
  let hasWcagStaticFindings = false;
  let inspectedFiles = 0;
  const MAX_INSPECTED_FILES = 300;

  const walk = (dir        )       => {
    if (hasUiFiles && hasWcagStaticFindings) {
      return;
    }
    if (inspectedFiles >= MAX_INSPECTED_FILES) {
      return;
    }
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
        a.name.localeCompare(b.name),
      );
    } catch {
      return;
    }

    for (const entry of entries) {
      if (hasUiFiles && hasWcagStaticFindings) {
        return;
      }
      if (inspectedFiles >= MAX_INSPECTED_FILES) {
        return;
      }
      if (entry.isDirectory()) {
        if (DOCTOR_IGNORED_DIRS.has(entry.name)) {
          continue;
        }
        if (selfRepo && DOCTOR_SELF_REPO_IGNORED_DIRS.has(entry.name)) {
          continue;
        }
        walk(path.join(dir, entry.name));
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        const isUi = UI_FILE_EXTENSIONS.has(ext);
        const isCss = CSS_FILE_EXTENSIONS.has(ext);
        if (!isUi && !isCss) {
          continue;
        }
        if (isUi) {
          hasUiFiles = true;
        }
        inspectedFiles++;
        if (!hasWcagStaticFindings) {
          const fullPath = path.join(dir, entry.name);
          try {
            const st = statSync(fullPath);
            if (st.size <= 512 * 1024) {
              const rel = toPosixPath(path.relative(targetDir, fullPath));
              const content = readFileSync(fullPath, "utf8");
              const findings = analyzeStaticSource(rel, content, { level: "AA" });
              if (findings.length > 0) {
                hasWcagStaticFindings = true;
              }
            }
          } catch {
            // ignore unreadable files
          }
        }
      }
    }
  };

  walk(targetDir);
  return { hasUiFiles, hasWcagStaticFindings };
}

function getValidGuideIdSet()              {
  const known = getKnownScanGuideIds();
  for (const g of GUIDES) {
    known.add(g.id);
  }
  return known;
}

export function runDoctor(options                         )               {
  const absTarget = path.resolve(options?.targetDir ?? process.cwd());
  if (!existsSync(absTarget)) {
    throw new Error(`Target path does not exist: ${absTarget}`);
  }
  if (!statSync(absTarget).isDirectory()) {
    throw new Error(`Target path is not a directory: ${absTarget}`);
  }

  const existingMdgrc = findWorkspaceMdgrc(absTarget);
  const { deps, workspacePackageCount, hasWorkspacesField } =
    collectWorkspacePackages(absTarget);
  const markers = collectConfigMarkers(absTarget);

  const scanResult = scanTargets({
    targets: [absTarget],
    cwd: absTarget,
    includeSkills: false,
  });
  const scoreInfo = computeModernizationScore(scanResult);

  const ruleFrequency = new Map                ();
  const triggeredRuleIds = new Set        ();
  let hasSecurityFindings = false;
  let hasSiteimproveFindings = false;
  for (const group of scanResult.guides) {
    for (const f of group.findings) {
      triggeredRuleIds.add(f.ruleId);
      ruleFrequency.set(f.ruleId, (ruleFrequency.get(f.ruleId) ?? 0) + 1);
      const suite = getRuleSuite(f.ruleId);
      if (suite === "security") {
        hasSecurityFindings = true;
      } else if (suite === "siteimprove") {
        hasSiteimproveFindings = true;
      }
    }
  }
  const { hasUiFiles, hasWcagStaticFindings } =
    detectFrontendUiSurface(absTarget);
  const topRuleIds = Array.from(ruleFrequency.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([ruleId]) => ruleId);

  const frameworks = new Set        ();
  const dxp = new Set        ();
  const commerce = new Set        ();
  const analyticsAndCdp = new Set        ();
  const personalization = new Set        ();
  const privacy = new Set        ();
  const crm = new Set        ();

  // Frameworks
  if (hasAnyDep(deps, "next") || hasMarkerPrefix(markers, "next.config.")) {
    frameworks.add("Next.js");
  }
  if (
    hasAnyDep(deps, "@remix-run/*") ||
    hasAnyDep(deps, "react-router")
  ) {
    frameworks.add("Remix / React Router");
  }
  if (hasAnyDep(deps, "astro")) {
    frameworks.add("Astro");
  }
  if (hasAnyDep(deps, "nuxt")) {
    frameworks.add("Nuxt");
  }
  if (hasAnyDep(deps, "@sveltejs/kit")) {
    frameworks.add("SvelteKit");
  }
  if (hasAnyDep(deps, "react") && frameworks.size === 0) {
    frameworks.add("React");
  }

  // DXP
  const hasSitecoreContentSdk =
    hasAnyDep(deps, "@sitecore-content-sdk/*") ||
    hasMarkerPrefix(markers, "sitecore.config.");
  const hasSitecoreLegacy =
    hasAnyDep(deps, "@sitecore-jss/*") ||
    markers.has("scjssconfig.json") ||
    triggeredRuleIds.has("sitecore-legacy-jss") ||
    triggeredRuleIds.has("sitecore-legacy-xp-mvc");
  if (hasSitecoreContentSdk) {
    dxp.add("Sitecore XM Cloud (Content SDK)");
  }
  if (hasSitecoreLegacy) {
    dxp.add("Sitecore JSS / XP (Legacy)");
  }

  const hasOptimizelyCms =
    hasAnyDep(deps, "@optimizely/cms-sdk") ||
    hasAnyDep(deps, "@optimizely/graph") ||
    hasAnyDep(deps, "@episerver/*") ||
    triggeredRuleIds.has("optimizely-cms11-legacy-api");
  if (hasOptimizelyCms) {
    dxp.add("Optimizely CMS");
  }

  const hasContentful =
    hasAnyDep(deps, "contentful") ||
    hasAnyDep(deps, "@contentful/*") ||
    triggeredRuleIds.has("contentful-legacy-preview-token-client");
  if (hasContentful) {
    dxp.add("Contentful");
  }

  const hasSanity =
    hasAnyDep(deps, "sanity") ||
    hasAnyDep(deps, "@sanity/*") ||
    hasMarkerPrefix(markers, "sanity.config.");
  if (hasSanity) {
    dxp.add("Sanity");
  }

  const hasAem =
    markers.has("fstab.yaml") ||
    markers.has("helix-query.yaml") ||
    triggeredRuleIds.has("aem-legacy-clientlibs-sightly");
  if (hasAem) {
    dxp.add("Adobe Experience Manager (AEM)");
  }

  // Commerce
  const hasShopify =
    hasAnyDep(deps, "@shopify/hydrogen") ||
    hasAnyDep(deps, "@shopify/storefront-api-client") ||
    hasAnyDep(deps, "@shopify/buy-button-js") ||
    hasMarkerPrefix(markers, "hydrogen.config.") ||
    markers.has("shopify.app.toml") ||
    triggeredRuleIds.has("shopify-deprecated-checkout-api") ||
    triggeredRuleIds.has("shopify-legacy-ajax-cart");
  if (hasShopify) {
    commerce.add("Shopify");
  }

  const hasCommercetools =
    hasAnyDep(deps, "@commercetools/*") ||
    triggeredRuleIds.has("commercetools-legacy-v1-sdk");
  if (hasCommercetools) {
    commerce.add("commercetools");
  }

  const hasAdobeCommerce =
    markers.has("mesh.json") ||
    markers.has("app.config.yaml") ||
    hasAnyDep(deps, "@adobe/aio-*") ||
    triggeredRuleIds.has("adobe-commerce-legacy-rest-checkout");
  if (hasAdobeCommerce) {
    commerce.add("Adobe Commerce");
  }

  const hasOrderCloud =
    hasAnyDep(deps, "ordercloud-javascript-sdk") ||
    hasAnyDep(deps, "@ordercloud/*") ||
    triggeredRuleIds.has("ordercloud-legacy-sdk-or-secret");
  if (hasOrderCloud) {
    commerce.add("Sitecore OrderCloud");
  }

  // Analytics & CDP
  const hasGoogleIpRule =
    triggeredRuleIds.has("ga4-legacy-ip-or-signals-backstop") ||
    triggeredRuleIds.has("sgtm-unredacted-ads-ip-forwarding") ||
    triggeredRuleIds.has("ga4-ads-missing-redaction-or-tcf");

  const hasFirebaseAnalytics =
    hasAnyDep(deps, "firebase") ||
    hasAnyDep(deps, "@firebase/analytics") ||
    triggeredRuleIds.has("ga4-ads-missing-redaction-or-tcf");

  const hasGa4 =
    hasAnyDep(deps, "react-ga4") ||
    hasAnyDep(deps, "@next/third-parties") ||
    triggeredRuleIds.has("universal-analytics-ua") ||
    triggeredRuleIds.has("datalayer-unhashed-pii") ||
    triggeredRuleIds.has("ga4-legacy-ip-or-signals-backstop") ||
    triggeredRuleIds.has("sgtm-unredacted-ads-ip-forwarding");
  if (hasGa4) {
    analyticsAndCdp.add("Google Analytics 4 (GA4)");
  }
  if (hasFirebaseAnalytics) {
    analyticsAndCdp.add("Firebase Analytics");
  }

  const hasSegment =
    hasAnyDep(deps, "@segment/analytics-next") ||
    hasAnyDep(deps, "@segment/analytics-node") ||
    triggeredRuleIds.has("segment-legacy-v1-snippet");
  if (hasSegment) {
    analyticsAndCdp.add("Twilio Segment");
  }

  const hasAep =
    hasAnyDep(deps, "@adobe/alloy") ||
    triggeredRuleIds.has("adobe-legacy-analytics");
  if (hasAep) {
    analyticsAndCdp.add("Adobe Experience Platform (AEP)");
  }

  const hasSitecoreCdp =
    hasAnyDep(deps, "@sitecore-cloudsdk/*") ||
    hasAnyDep(deps, "@sitecore/engage") ||
    triggeredRuleIds.has("sitecore-cdp-legacy-boxever") ||
    triggeredRuleIds.has("sitecore-engage-with-xmcloud-cloudsdk");
  if (hasSitecoreCdp) {
    analyticsAndCdp.add("Sitecore CDP / Cloud SDK");
  }

  const hasOptimizelyOdp =
    hasAnyDep(deps, "@optimizely/odp") ||
    triggeredRuleIds.has("optimizely-odp-legacy-zaius");
  if (hasOptimizelyOdp) {
    analyticsAndCdp.add("Optimizely Data Platform (ODP)");
  }

  const hasRudderOrSnowplow =
    hasAnyDep(deps, "@rudderstack/*") || hasAnyDep(deps, "@snowplow/*");
  if (hasRudderOrSnowplow) {
    analyticsAndCdp.add("RudderStack / Snowplow");
  }

  // Personalization
  const hasVercelFlags =
    hasAnyDep(deps, "@vercel/flags") || hasAnyDep(deps, "flags");
  if (hasVercelFlags) {
    personalization.add("Vercel Flags SDK");
  }

  const hasOptimizelyFe =
    hasAnyDep(deps, "@optimizely/optimizely-sdk") ||
    triggeredRuleIds.has("optimizely-legacy-web-sync-snippet");
  if (hasOptimizelyFe) {
    personalization.add("Optimizely Feature Experimentation");
  }

  const hasLaunchDarkly =
    hasAnyDep(deps, "@launchdarkly/*") ||
    hasAnyDep(deps, "launchdarkly-node-server-sdk") ||
    hasAnyDep(deps, "ldclient-node") ||
    triggeredRuleIds.has("launchdarkly-legacy-v1-sdk");
  if (hasLaunchDarkly) {
    personalization.add("LaunchDarkly");
  }

  const hasSitecorePersonalize = hasAnyDep(deps, "@sitecore-cloudsdk/personalize");
  if (hasSitecorePersonalize) {
    personalization.add("Sitecore Personalize");
  }

  if (triggeredRuleIds.has("sync-ab-antiflicker-snippet")) {
    personalization.add("Client Anti-Flicker Snippet (Legacy)");
  }

  // Privacy
  const hasConsentMode =
    triggeredRuleIds.has("gtag-missing-consent-v2") ||
    triggeredRuleIds.has("ga4-legacy-ip-or-signals-backstop") ||
    triggeredRuleIds.has("ga4-ads-missing-redaction-or-tcf") ||
    hasAnyDep(deps, "@next/third-parties");
  if (hasConsentMode) {
    privacy.add("Google Consent Mode v2");
  }
  if (triggeredRuleIds.has("sgtm-unredacted-ads-ip-forwarding")) {
    privacy.add("sGTM IP Redaction");
  }
  const hasCmp =
    hasAnyDep(deps, "@iabtcf/*") ||
    hasAnyDep(deps, "cookiebot") ||
    triggeredRuleIds.has("unconsented-third-party-pixel");
  if (hasCmp) {
    privacy.add("CMP (TCF / GPP)");
  }
  const hasGpcSignal = triggeredRuleIds.has("legacy-dnt-without-sec-gpc");
  if (hasGpcSignal) {
    privacy.add("Global Privacy Control (Sec-GPC)");
  }

  // CRM
  const hasHubSpot =
    hasAnyDep(deps, "@hubspot/api-client") ||
    triggeredRuleIds.has("hubspot-legacy-hapikey");
  if (hasHubSpot) {
    crm.add("HubSpot CRM");
  }
  const hasMarketo = triggeredRuleIds.has("marketo-legacy-soap-or-unbounded");
  if (hasMarketo) {
    crm.add("Marketo Engage");
  }
  const hasSfmc = triggeredRuleIds.has("sfmc-legacy-v1-auth-or-soap");
  if (hasSfmc) {
    crm.add("Salesforce Marketing Cloud (SFMC)");
  }

  const detectedStack = {
    frameworks: Array.from(frameworks).sort(),
    dxp: Array.from(dxp).sort(),
    commerce: Array.from(commerce).sort(),
    analyticsAndCdp: Array.from(analyticsAndCdp).sort(),
    personalization: Array.from(personalization).sort(),
    privacy: Array.from(privacy).sort(),
    crm: Array.from(crm).sort(),
  };

  // Determine recommendedProfile
  const domainBucketCount = [
    dxp,
    commerce,
    analyticsAndCdp,
    personalization,
    privacy,
    crm,
  ].filter((set) => set.size > 0).length;

  const hasEnterprisePlatform =
    hasSitecoreContentSdk ||
    hasSitecoreLegacy ||
    hasSitecoreCdp ||
    hasSitecorePersonalize ||
    hasOrderCloud ||
    hasAdobeCommerce ||
    hasAem ||
    hasAep ||
    hasOptimizelyCms ||
    hasMarketo ||
    hasSfmc;

  const hasComposableStack =
    hasContentful ||
    hasSanity ||
    hasCommercetools ||
    hasShopify ||
    hasVercelFlags ||
    hasLaunchDarkly ||
    hasOptimizelyFe ||
    hasSegment ||
    (frameworks.has("Next.js") && domainBucketCount >= 1);

  let recommendedProfile                  = "standard";
  if (
    hasEnterprisePlatform ||
    domainBucketCount >= 3 ||
    workspacePackageCount >= 2 ||
    hasWorkspacesField
  ) {
    recommendedProfile = "enterprise";
  } else if (hasComposableStack) {
    recommendedProfile = "composable";
  }

  // Build prioritized, deduplicated guide recommendations
  const validIds = getValidGuideIdSet();
  const guideMap = new Map                                   ();
  const addGuide = (
    id        ,
    reason        ,
    priority                   ,
  )       => {
    if (!validIds.has(id)) {
      return;
    }
    const existing = guideMap.get(id);
    if (!existing) {
      guideMap.set(id, { id, reason, priority });
    } else if (existing.priority === "medium" && priority === "high") {
      guideMap.set(id, { id, reason, priority });
    }
  };

  // 1. Legacy scan findings first (high priority)
  for (const group of scanResult.guides) {
    const ruleIds = Array.from(
      new Set(group.findings.map((f) => f.ruleId)),
    ).join(", ");
    addGuide(
      group.guideId,
      `Detected ${group.count} legacy finding(s) (${ruleIds})`,
      "high",
    );
  }

  // 2. Stack-matched guides
  if (hasSitecoreContentSdk || hasSitecoreLegacy) {
    addGuide(
      "sitecore-xm-cloud-content-sdk",
      "SitecoreAI / JSS stack detected",
      "high",
    );
    addGuide(
      "dxp-preview-and-revalidation",
      "Sitecore preview & webhook cache revalidation",
      "medium",
    );
  }
  if (hasOptimizelyCms) {
    addGuide(
      "optimizely-cms-saas-graph",
      "Optimizely CMS / EPiServer stack detected",
      "high",
    );
    addGuide(
      "dxp-preview-and-revalidation",
      "Optimizely CMS preview & revalidation",
      "medium",
    );
  }
  if (hasContentful || hasSanity) {
    addGuide(
      "contentful-sanity-headless-patterns",
      "Contentful or Sanity headless CMS detected",
      "high",
    );
    addGuide(
      "dxp-preview-and-revalidation",
      "Headless CMS draft mode & cache revalidation",
      "medium",
    );
  }
  if (hasAem) {
    addGuide(
      "aem-edge-delivery-services",
      "Adobe Experience Manager / Edge Delivery markers detected",
      "high",
    );
  }
  if (hasShopify) {
    addGuide(
      "shopify-hydrogen-storefront-functions",
      "Shopify storefront / Hydrogen stack detected",
      "high",
    );
  }
  if (hasCommercetools) {
    addGuide(
      "commercetools-composable-checkout",
      "commercetools SDK or checkout integration detected",
      "high",
    );
  }
  if (hasAdobeCommerce) {
    addGuide(
      "adobe-commerce-dropins-mesh",
      "Adobe Commerce / API Mesh configuration detected",
      "high",
    );
  }
  if (hasOrderCloud) {
    addGuide(
      "ordercloud-configured-commerce",
      "Sitecore OrderCloud integration detected",
      "high",
    );
  }
  if (hasGa4) {
    addGuide(
      "ga4-datalayer-measurement-protocol",
      "GA4 / Data Layer telemetry signals detected",
      "high",
    );
    addGuide(
      "server-side-gtm-architecture",
      "Recommended first-party server-side tagging architecture",
      "medium",
    );
  }
  if (hasSegment) {
    addGuide(
      "segment-protocols-unify-edge",
      "Twilio Segment SDK or snippet detected",
      "high",
    );
  }
  if (hasAep) {
    addGuide(
      "adobe-aep-alloy-xdm",
      "Adobe Experience Platform / Analytics signals detected",
      "high",
    );
  }
  if (hasSitecoreCdp) {
    addGuide(
      "sitecore-cdp-cloud-sdk",
      "Sitecore CDP / Cloud SDK signals detected",
      "high",
    );
  }
  if (hasOptimizelyOdp) {
    addGuide(
      "optimizely-odp-identity",
      "Optimizely Data Platform (ODP) signals detected",
      "high",
    );
  }
  if (hasRudderOrSnowplow) {
    addGuide(
      "rudderstack-snowplow-otel-events",
      "RudderStack or Snowplow event pipeline detected",
      "high",
    );
  }
  if (hasVercelFlags || triggeredRuleIds.has("sync-ab-antiflicker-snippet")) {
    addGuide(
      "edge-zero-flicker-experimentation",
      "Edge feature flags or experimentation signals detected",
      "high",
    );
  }
  if (hasOptimizelyFe) {
    addGuide(
      "optimizely-feature-experimentation",
      "Optimizely Feature Experimentation signals detected",
      "high",
    );
  }
  if (hasLaunchDarkly) {
    addGuide(
      "launchdarkly-feature-flags",
      "LaunchDarkly SDK or flag evaluation detected",
      "high",
    );
  }
  if (hasSitecorePersonalize) {
    addGuide(
      "sitecore-personalize-decision-models",
      "Sitecore Personalize SDK detected",
      "high",
    );
  }
  if (
    hasGa4 ||
    hasConsentMode ||
    hasCmp ||
    hasFirebaseAnalytics ||
    hasGoogleIpRule
  ) {
    addGuide(
      "google-analytics-ads-ip-consent-governance",
      "Featured 2027 Readiness (Jan 11 sGTM / Feb 1 GA4->Ads): audit IP forwarding, Consent Mode v2 & sGTM ip_override redaction",
      "high",
    );
  }
  if (privacy.size > 0 || analyticsAndCdp.size > 0 || personalization.size > 0) {
    addGuide(
      "google-consent-mode-v2",
      "Ensure default-deny Consent Mode v2 gating for telemetry and tags",
      privacy.size > 0 ? "high" : "medium",
    );
  }
  if (hasCmp) {
    addGuide(
      "cmp-tcf-gpp-implementation",
      "CMP / third-party pixel consent enforcement needed",
      "high",
    );
  }
  if (hasGpcSignal) {
    addGuide(
      "gpc-ccpa-gdpr-technical-enforcement",
      "Global Privacy Control (Sec-GPC) enforcement needed",
      "high",
    );
  }
  if (hasHubSpot) {
    addGuide(
      "hubspot-crm-forms-webhooks",
      "HubSpot CRM integration detected",
      "high",
    );
  }
  if (hasMarketo) {
    addGuide(
      "marketo-engage-rest-integrations",
      "Marketo Engage integration detected",
      "high",
    );
  }
  if (hasSfmc) {
    addGuide(
      "salesforce-marketing-cloud-apis",
      "Salesforce Marketing Cloud integration detected",
      "high",
    );
  }
  const hasFrontendSurface = frameworks.size > 0 || hasUiFiles;

  if (hasFrontendSurface) {
    addGuide(
      "structured-data-json-ld",
      "Server-rendered Schema.org JSON-LD for storefront/web framework",
      "medium",
    );
  }
  if (hasFrontendSurface || hasSecurityFindings) {
    addGuide(
      "frontend-security-and-csp",
      hasSecurityFindings
        ? "Snyk-style security vulnerabilities detected (SAST, secrets, config/cookies, or package.json supply-chain)"
        : "Snyk-style application security hygiene (SAST, secrets, CSP, cookies & package.json supply-chain)",
      hasSecurityFindings ? "high" : "medium",
    );
  }
  if (hasFrontendSurface || hasSiteimproveFindings) {
    addGuide(
      "site-quality-links-and-seo-qa",
      hasSiteimproveFindings
        ? "Site Quality & Technical SEO issues (metadata, canonicals, broken links, CLS, duplicate IDs) detected"
        : "Pre-release site quality, link integrity & technical SEO QA checks (--suite site-quality)",
      hasSiteimproveFindings ? "high" : "medium",
    );
  }
  if (hasFrontendSurface || hasWcagStaticFindings) {
    addGuide(
      "wcag-accessibility-engineering",
      hasWcagStaticFindings
        ? "Siteimprove-style WCAG 2.2 accessibility & quality issues detected in static markup or CSS"
        : "Siteimprove-style WCAG 2.2 Level A/AA/AAA accessibility & digital quality engineering (contrast, targets, keyboard & ARIA)",
      hasWcagStaticFindings ? "high" : "medium",
    );
  }

  // 3. Minimal stack fallback
  if (guideMap.size === 0) {
    addGuide(
      "dxp",
      "Baseline composable DXP architecture & delivery guidance",
      "medium",
    );
    addGuide(
      "privacy",
      "Baseline consent-first privacy & telemetry governance",
      "medium",
    );
    addGuide(
      "technical-seo",
      "Baseline technical SEO, structured data & crawlability checks",
      "medium",
    );
  }

  const recommendedGuides = Array.from(guideMap.values()).sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority === "high" ? -1 : 1;
    }
    return 0;
  });

  const topGuideIds = recommendedGuides
    .slice(0, 3)
    .map((g) => g.id)
    .join(",");

  const nextCommands = [
    `npx -y modern-dx-guidance@latest set-delivery-profile ${recommendedProfile}`,
    `npx -y modern-dx-guidance@latest retrieve "${topGuideIds}"`,
    `npx -y modern-dx-guidance@latest legacy-scan . --format markdown`,
  ];
  if (hasFrontendSurface || hasSecurityFindings) {
    nextCommands.push(
      `npx -y modern-dx-guidance@latest security-scan . --format markdown`,
    );
  }
  if (hasFrontendSurface || hasWcagStaticFindings || hasSiteimproveFindings) {
    nextCommands.push(
      `npx -y modern-dx-guidance@latest wcag-scan . --format markdown`,
    );
  }
  if (hasSiteimproveFindings) {
    nextCommands.push(
      `npx -y modern-dx-guidance@latest legacy-scan . --suite site-quality --format markdown`,
    );
  }

  return {
    targetDir: toPosixPath(absTarget),
    detectedStack,
    existingMdgrc,
    recommendedProfile,
    recommendedGuides,
    legacyScanSummary: {
      totalFindings: scanResult.totalFindings,
      modernizationScore: scoreInfo.score,
      modernizationGrade: scoreInfo.grade,
      topRuleIds,
    },
    nextCommands,
  };
}

export function formatDoctorText(report              )         {
  const lines           = [];
  lines.push("Modern DX Guidance — Workspace Doctor");
  lines.push(`Target: ${report.targetDir}`);
  lines.push("");

  lines.push("Detected Stack:");
  const buckets                            = [
    ["Frameworks", report.detectedStack.frameworks],
    ["DXP", report.detectedStack.dxp],
    ["Commerce", report.detectedStack.commerce],
    ["Analytics & CDP", report.detectedStack.analyticsAndCdp],
    ["Personalization", report.detectedStack.personalization],
    ["Privacy", report.detectedStack.privacy],
    ["CRM", report.detectedStack.crm],
  ];
  const anyDetected = buckets.some(([, items]) => items.length > 0);
  if (!anyDetected) {
    lines.push("  - None detected (minimal or non-Node workspace)");
  } else {
    for (const [label, items] of buckets) {
      if (items.length > 0) {
        lines.push(`  - ${label}: ${items.join(", ")}`);
      }
    }
  }
  lines.push("");

  lines.push(
    `Existing .mdgrc: ${report.existingMdgrc ? JSON.stringify(report.existingMdgrc) : "none (workspace .mdgrc not found)"}`,
  );
  lines.push(`Recommended Delivery Profile: ${report.recommendedProfile}`);
  lines.push(
    `Legacy Audit Score: ${report.legacyScanSummary.modernizationScore}/100 (${report.legacyScanSummary.modernizationGrade}) — ${report.legacyScanSummary.totalFindings} finding(s)`,
  );
  if (report.legacyScanSummary.topRuleIds.length > 0) {
    lines.push(
      `Top Triggered Rules: ${report.legacyScanSummary.topRuleIds.join(", ")}`,
    );
  }
  lines.push("");

  lines.push("Recommended Guides:");
  for (const guide of report.recommendedGuides) {
    lines.push(`  - [${guide.priority.toUpperCase()}] ${guide.id} — ${guide.reason}`);
  }
  lines.push("");

  lines.push("Next Commands:");
  for (const cmd of report.nextCommands) {
    lines.push(`  ${cmd}`);
  }

  return lines.join("\n") + "\n";
}

export function runDoctorCli(args                   )                  {
  let json = false;
  const positional           = [];

  for (const arg of args) {
    if (arg === "-h" || arg === "--help") {
      return {
        exitCode: 0,
        stdout:
          "Usage: modern-dx-guidance doctor [path] [options]\n\n" +
          "Inspect workspace dependencies, config markers, .mdgrc, legacy/security/site-quality patterns, and WCAG 2.2 surface offline.\n\n" +
          "Options:\n" +
          "  --json       Output structured DoctorReport JSON\n" +
          "  -h, --help   Show help\n",
        stderr: "",
      };
    }
    if (arg === "--json") {
      json = true;
      continue;
    }
    if (arg.startsWith("-")) {
      return {
        exitCode: 1,
        stdout: "",
        stderr: `Error: Unknown option "${arg}".\n`,
      };
    }
    positional.push(arg);
  }

  if (positional.length > 1) {
    return {
      exitCode: 1,
      stdout: "",
      stderr: "Error: doctor accepts at most one [path] argument.\n",
    };
  }

  const targetDir = positional[0] ?? process.cwd();
  try {
    const report = runDoctor({ targetDir });
    const stdout = json
      ? JSON.stringify(report, null, 2) + "\n"
      : formatDoctorText(report);
    return {
      exitCode: 0,
      stdout,
      stderr: "",
    };
  } catch (err         ) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      exitCode: 1,
      stdout: "",
      stderr: `Error: ${msg}\n`,
    };
  }
}
