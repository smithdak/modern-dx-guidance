import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { analyzeRenderedDocument } from "./analyzer.mjs";
import { parseMarkupDocument } from "./dom-parser.mjs";
                                                                       

                                     
                      
                       
                       
                   
                       
                   
                                     
                          
 

                                    
                          
                          
                    
                                
 

export function isHttpUrl(value        )          {
  const trimmed = value.trim();
  if (/^[a-zA-Z]:[\\/]/.test(trimmed)) {
    return false;
  }
  return /^https?:\/\//i.test(trimmed);
}

export async function fetchTextWithTimeout(
  url        ,
  timeoutMs         = 10_000,
)                  {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "modern-dx-guidance-wcag-scan/1.0",
        Accept: "text/html,text/css,*/*;q=0.8",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${url}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export function resolveLocalStylesheetPath(
  rawHref        ,
  htmlFileAbs        ,
  siteRootAbs        ,
)                {
  const cleaned = rawHref.trim().split(/[?#]/)[0];
  if (!cleaned) return null;
  if (
    /^(?:https?:)?\/\//i.test(cleaned) ||
    /^(?:data|blob|javascript):/i.test(cleaned)
  ) {
    return null;
  }

  const normalizedRoot = path.resolve(siteRootAbs);
  const htmlDir = path.dirname(path.resolve(htmlFileAbs));

  let candidate        ;
  if (cleaned.startsWith("/")) {
    const rel = cleaned.replace(/^\/+/, "");
    candidate = path.resolve(normalizedRoot, rel);
  } else {
    candidate = path.resolve(htmlDir, cleaned);
  }

  if (existsSync(candidate)) {
    return candidate;
  }
  return null;
}

export async function evaluateModeARenderedHtml(
  options                    ,
)                             {
  const timeoutMs = options.fetchTimeoutMs ?? 10_000;
  let html = options.htmlContent;
  if (html === undefined) {
    if (options.htmlUrl) {
      html = await fetchTextWithTimeout(options.htmlUrl, timeoutMs);
    } else if (options.htmlFileAbs) {
      html = readFileSync(options.htmlFileAbs, "utf8");
    } else {
      throw new Error("Mode A render engine requires htmlContent, htmlFileAbs, or htmlUrl.");
    }
  }

  const parsed = parseMarkupDocument(html, { isJsx: false });
  const externalCssTexts           = [];
  const seenCssSources = new Set        ();

  for (const href of parsed.stylesheetHrefs) {
    if (options.htmlUrl) {
      try {
        const resolvedUrl = new URL(href, options.htmlUrl).toString();
        if (!/^https?:\/\//i.test(resolvedUrl) || seenCssSources.has(resolvedUrl)) {
          continue;
        }
        seenCssSources.add(resolvedUrl);
        const cssText = await fetchTextWithTimeout(resolvedUrl, Math.min(timeoutMs, 5000));
        if (cssText.trim().length > 0) {
          externalCssTexts.push(cssText);
        }
      } catch {
        // Gracefully skip unreachable external stylesheets in Mode A
      }
    } else if (options.htmlFileAbs) {
      const siteRoot = options.siteRootAbs ?? path.dirname(options.htmlFileAbs);
      const localCssPath = resolveLocalStylesheetPath(href, options.htmlFileAbs, siteRoot);
      if (localCssPath && !seenCssSources.has(localCssPath)) {
        seenCssSources.add(localCssPath);
        try {
          externalCssTexts.push(readFileSync(localCssPath, "utf8"));
        } catch {
          // Skip unreadable stylesheet
        }
      }
    }
  }

  const viewports                 =
    options.viewports.length > 0 ? [...options.viewports] : ["desktop"];

  const combinedFindings                = [];
  const seenNonViewport = new Set        ();
  let stylesheetCount = 0;
  let nodeCount = 0;

  for (const vp of viewports) {
    const res = analyzeRenderedDocument(options.targetLabel, html, externalCssTexts, {
      level: options.level,
      viewport: vp,
    });
    stylesheetCount = Math.max(stylesheetCount, res.stylesheetCount);
    nodeCount = Math.max(nodeCount, res.nodeCount);

    for (const f of res.findings) {
      const dedupKey = `${f.ruleId}|${f.file}|${f.line}|${f.selector ?? ""}|${f.detail ?? ""}`;
      if (!seenNonViewport.has(dedupKey)) {
        seenNonViewport.add(dedupKey);
        combinedFindings.push(f);
      }
    }
  }

  return {
    findings: combinedFindings,
    stylesheetCount,
    nodeCount,
    usedViewports: viewports,
  };
}
