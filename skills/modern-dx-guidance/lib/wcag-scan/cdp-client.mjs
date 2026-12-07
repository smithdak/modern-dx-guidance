import { spawn,                   } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { levelSatisfiesFilter, WCAG_RULE_BY_ID,                                                     } from "./rules.mjs";
import { isHttpUrl } from "./render-engine.mjs";
import { parseMarkupDocument, getAttr } from "./dom-parser.mjs";

                                   
                     
                       
                          
                                
                 
 

                                 
                      
                       
                       
               
                   
                                     
                     
 

const MIME_TYPES                                   = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

export function discoverBrowserBinary()                {
  const envOverrides = [process.env.MDG_BROWSER_PATH, process.env.CHROME_PATH];
  for (const candidate of envOverrides) {
    if (candidate && candidate.trim() && existsSync(candidate.trim())) {
      return candidate.trim();
    }
  }

  const candidates           = [];
  if (process.platform === "win32") {
    const pf = process.env.PROGRAMFILES || "C:\\Program Files";
    const pf86 = process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";
    const localApp = process.env.LOCALAPPDATA || "";
    candidates.push(
      path.join(pf, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(pf86, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"),
    );
    if (localApp) {
      candidates.push(
        path.join(localApp, "Google", "Chrome", "Application", "chrome.exe"),
        path.join(localApp, "Microsoft", "Edge", "Application", "msedge.exe"),
        path.join(localApp, "Chromium", "Application", "chrome.exe"),
      );
    }
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
    );
  } else {
    candidates.push(
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/usr/bin/microsoft-edge",
      "/snap/bin/chromium",
    );
    const pathDirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
    for (const dir of pathDirs) {
      for (const bin of ["google-chrome", "chromium", "chromium-browser", "microsoft-edge"]) {
        candidates.push(path.join(dir, bin));
      }
    }
  }

  for (const c of candidates) {
    if (existsSync(c)) {
      return c;
    }
  }
  return null;
}

async function startLocalStaticServer(
  siteRootAbs        ,
  entryHtmlAbs        ,
)                                                                      {
  const root = path.resolve(siteRootAbs);
  const relEntry = path.relative(root, path.resolve(entryHtmlAbs)).replace(/\\/g, "/");
  const entryPath = relEntry.startsWith("..") ? `/${path.basename(entryHtmlAbs)}` : `/${relEntry}`;

  const server = http.createServer((req, res) => {
    const reqUrl = req.url ? req.url.split("?")[0] : "/";
    let decoded        ;
    try {
      decoded = decodeURIComponent(reqUrl);
    } catch {
      res.writeHead(400);
      res.end("Bad Request");
      return;
    }
    const rel = decoded === "/" ? entryPath.slice(1) : decoded.replace(/^\/+/, "");
    const abs = path.resolve(root, rel);
    if (!abs.startsWith(root + path.sep) && abs !== root) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    let targetFile = abs;
    if (existsSync(targetFile)) {
      try {
        if (statSync(targetFile).isDirectory()) {
          targetFile = path.join(targetFile, "index.html");
        }
      } catch {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
    }
    if (!existsSync(targetFile)) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    const ext = path.extname(targetFile).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(readFileSync(targetFile));
  });

  await new Promise      ((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const addr = server.address();
  if (!addr || typeof addr === "string") {
    server.close();
    throw new Error("Failed to bind local static server on 127.0.0.1");
  }
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    server,
    baseUrl,
    entryUrl: `${baseUrl}${entryPath}`,
  };
}

class SimpleCdpConnection {
          ws           ;
          nextId = 1;
          pending = new Map 
           
                                                                                                           
   ();
          eventWaiters         
                   
                       
                                       
     = [];

  constructor(ws           ) {
    this.ws = ws;
    ws.addEventListener("message", (evt) => {
      try {
        const msg = JSON.parse(String(evt.data))     
                      
                             
                          
                           
                           
                                       
         ;
        if (typeof msg.id === "number") {
          const entry = this.pending.get(msg.id);
          if (entry) {
            clearTimeout(entry.timer);
            this.pending.delete(msg.id);
            if (msg.error) {
              entry.reject(new Error(msg.error.message ?? "CDP error"));
            } else {
              entry.resolve(msg.result);
            }
          }
        } else if (msg.method) {
          for (let i = this.eventWaiters.length - 1; i >= 0; i--) {
            const w = this.eventWaiters[i];
            if (
              w.method === msg.method &&
              (w.sessionId === undefined || w.sessionId === msg.sessionId)
            ) {
              this.eventWaiters.splice(i, 1);
              w.resolve(msg.params);
            }
          }
        }
      } catch {
        // Ignore malformed CDP message
      }
    });
  }

  send             (
    method        ,
    params                          = {},
    sessionId         ,
    timeoutMs         = 15_000,
  )             {
    const id = this.nextId++;
    return new Promise   ((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout waiting for ${method}`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: resolve                        ,
        reject,
        timer,
      });
      const payload                          = { id, method, params };
      if (sessionId) payload.sessionId = sessionId;
      this.ws.send(JSON.stringify(payload));
    });
  }

  waitForEvent(
    method        ,
    sessionId         ,
    timeoutMs         = 15_000,
  )                   {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.eventWaiters.findIndex((w) => w === waiter);
        if (idx !== -1) this.eventWaiters.splice(idx, 1);
        reject(new Error(`CDP timeout waiting for event ${method}`));
      }, timeoutMs);
      const waiter = {
        method,
        sessionId,
        resolve: (params         ) => {
          clearTimeout(timer);
          resolve(params);
        },
      };
      this.eventWaiters.push(waiter);
    });
  }

  close()       {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error("CDP connection closed"));
    }
    this.pending.clear();
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

async function launchBrowserCdp(
  browserPath        ,
  userDataDir        ,
  timeoutMs        ,
)                                                 {
  const args = [
    "--headless=new",
    "--remote-debugging-port=0",
    "--remote-debugging-address=127.0.0.1",
    `--user-data-dir=${userDataDir}`,
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-extensions",
    "--disable-dev-shm-usage",
  ];
  if (process.platform === "linux") {
    args.push("--no-sandbox");
  }
  args.push("about:blank");

  const proc = spawn(browserPath, args, {
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  const wsUrl = await new Promise        ((resolve, reject) => {
    let settled = false;
    let stderrBuf = "";
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`Browser launch timed out after ${timeoutMs}ms: ${stderrBuf.slice(-300)}`));
      }
    }, timeoutMs);

    const onData = (chunk        ) => {
      stderrBuf += chunk.toString("utf8");
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderrBuf);
      if (m && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve(m[1]);
      }
    };

    proc.stderr?.on("data", onData);
    proc.stdout?.on("data", onData);
    proc.once("error", (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });
    proc.once("exit", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Browser exited early with code ${String(code)}: ${stderrBuf.slice(-300)}`));
      }
    });
  });

  // Verify HTTP /json/version on 127.0.0.1 for reliability
  try {
    const parsed = new URL(wsUrl);
    const versionRes = await fetch(`http://127.0.0.1:${parsed.port}/json/version`, {
      signal: AbortSignal.timeout(3000),
    });
    if (versionRes.ok) {
      const json = (await versionRes.json())                                     ;
      if (json.webSocketDebuggerUrl) {
        return { proc, wsUrl: json.webSocketDebuggerUrl.replace("ws://localhost:", "ws://127.0.0.1:") };
      }
    }
  } catch {
    // Fall back to stderr wsUrl directly
  }

  return { proc, wsUrl };
}

async function removeDirSafe(dirPath        )                {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      rmSync(dirPath, { recursive: true, force: true });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 80));
    }
  }
}

                             
                 
                   
                  
                 
              
 

function buildInPageAuditScript(targetLevel           , viewport              )         {
  return `(() => {
    const LEVEL = ${JSON.stringify(targetLevel)};
    const VIEWPORT = ${JSON.stringify(viewport)};
    const findings = [];
    const seen = new Set();

    const add = (ruleId, el, detail, customSnippet) => {
      const selector = el ? buildSelector(el) : "document";
      let sn = customSnippet || "";
      if (!sn && el) {
        const tag = el.tagName ? el.tagName.toLowerCase() : "node";
        const idPart = el.id ? "#" + el.id : "";
        const clsPart = typeof el.className === "string" && el.className.trim()
          ? "." + el.className.trim().split(/\\s+/).slice(0, 2).join(".")
          : "";
        const txt = (el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 80);
        sn = "<" + tag + idPart + clsPart + ">" + (txt ? " " + txt : "");
      }
      const key = ruleId + "|" + selector + "|" + detail;
      if (!seen.has(key)) {
        seen.add(key);
        findings.push({ ruleId, selector, snippet: sn, detail, id: el && el.id ? el.id : undefined });
      }
    };

    const buildSelector = (el) => {
      const parts = [];
      let cur = el;
      let steps = 0;
      while (cur && cur.nodeType === 1 && steps < 5) {
        let seg = cur.tagName.toLowerCase();
        if (cur.id) {
          seg += "#" + cur.id;
          parts.unshift(seg);
          break;
        }
        if (typeof cur.className === "string" && cur.className.trim()) {
          seg += "." + cur.className.trim().split(/\\s+/).slice(0, 2).join(".");
        }
        parts.unshift(seg);
        cur = cur.parentElement;
        steps++;
      }
      return parts.join(" > ");
    };

    const isHidden = (el) => {
      if (!el || el.nodeType !== 1) return true;
      if (el.closest("[hidden], [inert]")) return true;
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const cs = getComputedStyle(cur);
        if (cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse") return true;
        cur = cur.parentElement;
      }
      return false;
    };

    const isAriaHidden = (el) => Boolean(el.closest('[aria-hidden="true"]'));

    const isSrOnly = (el, cs) => {
      if (el.classList && (el.classList.contains("sr-only") || el.classList.contains("visually-hidden"))) return true;
      return cs.position === "absolute" && parseFloat(cs.width) <= 2 && parseFloat(cs.height) <= 2 && cs.overflow === "hidden";
    };

    const parseColor = (str) => {
      if (!str || str === "none" || str === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
      const m = /^rgba?\\(([^)]+)\\)$/i.exec(str.trim());
      if (!m) return null;
      const parts = m[1].split(/[,/\\s]+/).filter(Boolean).map(Number);
      if (parts.length < 3 || parts.some(Number.isNaN)) return null;
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length >= 4 ? parts[3] : 1 };
    };

    const composite = (fg, bg) => {
      if (fg.a >= 0.999) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
      const a = fg.a + bg.a * (1 - fg.a);
      if (a <= 0) return { r: 255, g: 255, b: 255, a: 1 };
      return {
        r: Math.round((fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a),
        g: Math.round((fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a),
        b: Math.round((fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a),
        a,
      };
    };

    const lin = (c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };

    const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);

    const ratio = (fg, bg) => {
      const f = fg.a < 0.999 ? composite(fg, bg) : fg;
      const l1 = lum(f);
      const l2 = lum(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const getEffectiveBg = (el) => {
      const stack = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const c = parseColor(getComputedStyle(cur).backgroundColor);
        if (c && c.a > 0.005) {
          stack.push(c);
          if (c.a >= 0.999) break;
        }
        cur = cur.parentElement;
      }
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      for (let i = stack.length - 1; i >= 0; i--) bg = composite(stack[i], bg);
      return bg;
    };

    // 1. Horizontal overflow (SC 1.4.10)
    if (LEVEL === "AA" || LEVEL === "AAA") {
      const targetWidth = VIEWPORT === "mobile" ? 390 : 1280;
      const effectiveWidth = Math.min(window.innerWidth, document.documentElement.clientWidth || window.innerWidth, targetWidth);
      if (document.documentElement.scrollWidth > effectiveWidth + 1) {
        add("wcag-text-spacing-zoom", document.documentElement,
          "Horizontal overflow on " + VIEWPORT + " viewport: scrollWidth=" + document.documentElement.scrollWidth + " > effectiveWidth=" + effectiveWidth + " (innerWidth=" + window.innerWidth + ")");
      }
    }

    // 2. Broken images & alt checks
    for (const img of document.querySelectorAll("img")) {
      if (isHidden(img) || isAriaHidden(img)) continue;
      if (img.complete && img.naturalWidth === 0) {
        add("wcag-img-alt", img, "Image failed to load (naturalWidth === 0)");
      } else if (!img.hasAttribute("alt") && !img.hasAttribute("aria-label") && !img.hasAttribute("aria-labelledby") && img.getAttribute("role") !== "presentation" && img.getAttribute("role") !== "none") {
        add("wcag-img-alt", img, "<img> is missing alt attribute");
      }
    }

    // 3. Rendered contrast, non-text contrast, target size, aria-hidden focusable
    const allEls = document.querySelectorAll("body *");
    for (const el of allEls) {
      if (isHidden(el)) continue;
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();

      // Contrast on direct text
      if ((LEVEL === "AA" || LEVEL === "AAA") && !isSrOnly(el, cs) && rect.width > 0 && rect.height > 0 && parseFloat(cs.opacity) > 0.05) {
        let hasDirectText = false;
        for (const ch of el.childNodes) {
          if (ch.nodeType === 3 && ch.nodeValue && ch.nodeValue.trim().length > 0) {
            hasDirectText = true;
            break;
          }
        }
        if (hasDirectText) {
          const fg = parseColor(cs.color);
          if (fg && fg.a > 0.05) {
            const bg = getEffectiveBg(el);
            const r = ratio(fg, bg);
            const fs = parseFloat(cs.fontSize) || 16;
            const fw = parseFloat(cs.fontWeight) || 400;
            const isLarge = fs >= 24 || (fs >= 18.66 && fw >= 700);
            const req = LEVEL === "AAA" ? (isLarge ? 4.5 : 7.0) : (isLarge ? 3.0 : 4.5);
            if (r < req) {
              add("wcag-color-contrast", el,
                "Computed contrast " + r.toFixed(2) + ":1 < " + req.toFixed(1) + ":1 (" + cs.color + ")");
            }
          }
        }
      }

      const tag = el.tagName.toLowerCase();
      const role = (el.getAttribute("role") || "").toLowerCase();

      // Non-text contrast on boundary controls
      if ((LEVEL === "AA" || LEVEL === "AAA") && !isSrOnly(el, cs) && !el.disabled) {
        const type = (el.getAttribute("type") || "text").toLowerCase();
        const isBoundary =
          ((tag === "input" && type !== "hidden" && type !== "submit" && type !== "reset" && type !== "button") ||
            tag === "select" || tag === "textarea" || role === "checkbox" || role === "switch" || role === "slider");
        if (isBoundary && rect.width > 0 && rect.height > 0) {
          const parentBg = el.parentElement ? getEffectiveBg(el.parentElement) : { r: 255, g: 255, b: 255, a: 1 };
          const bgCol = parseColor(cs.backgroundColor);
          const bgR = bgCol && bgCol.a > 0.05 ? ratio(bgCol, parentBg) : 1;
          const bWidth = parseFloat(cs.borderTopWidth) || 0;
          const bCol = bWidth > 0 && cs.borderTopStyle !== "none" ? parseColor(cs.borderTopColor) : null;
          const bR = bCol && bCol.a > 0.05 ? ratio(bCol, parentBg) : 1;
          if ((bCol || (bgCol && bgCol.a > 0.05)) && Math.max(bgR, bR) < 3.0) {
            add("wcag-non-text-contrast", el,
              "Control boundary contrast " + Math.max(bgR, bR).toFixed(2) + ":1 < 3.0:1");
          }
        }
      }

      // Target size minimum (SC 2.5.8)
      if ((LEVEL === "AA" || LEVEL === "AAA") && !isSrOnly(el, cs) && !el.disabled) {
        const type = (el.getAttribute("type") || "text").toLowerCase();
        const isInteractive =
          tag === "button" ||
          (tag === "a" && el.hasAttribute("href")) ||
          (tag === "input" && type !== "hidden") ||
          ["button", "link", "checkbox", "switch", "tab"].includes(role);
        if (isInteractive && rect.width > 0 && rect.height > 0) {
          const inProse = tag === "a" && el.closest("p, li, dd, dt, blockquote, figcaption, td, th, h1, h2, h3, h4, h5, h6") && cs.display === "inline";
          if (!inProse) {
            let measureRect = rect;
            if (tag === "input" && (type === "checkbox" || type === "radio")) {
              const lbl = el.closest("label") || (el.id ? document.querySelector('label[for="' + CSS.escape(el.id) + '"]') : null);
              if (lbl) measureRect = lbl.getBoundingClientRect();
            }
            if (measureRect.width < 23.5 || measureRect.height < 23.5) {
              add("wcag-target-size-minimum", el,
                "Rendered target size " + Math.round(measureRect.width) + "x" + Math.round(measureRect.height) + "px < 24x24px");
            }
          }
        }
      }

      // aria-hidden="true" on visible focusable
      if (isAriaHidden(el) && !el.disabled) {
        const ti = el.getAttribute("tabindex");
        const isTabbable = ti !== "-1" && (
          (ti !== null && parseInt(ti, 10) >= 0) ||
          tag === "button" || (tag === "a" && el.hasAttribute("href")) ||
          tag === "select" || tag === "textarea" ||
          (tag === "input" && (el.getAttribute("type") || "").toLowerCase() !== "hidden")
        );
        if (isTabbable) {
          add("wcag-aria-valid-roles-and-attrs", el,
            "Visible focusable element is inside aria-hidden=\\"true\\"");
        }
      }
    }

    return findings;
  })()`;
}

export async function evaluateModeBCdp(
  options                ,
)                            {
  const browserPath = discoverBrowserBinary();
  if (!browserPath) {
    return {
      available: false,
      findings: [],
      usedViewports: [],
      error: "No local Chrome or Edge binary found",
    };
  }

  const timeoutMs = options.timeoutMs ?? 15_000;
  let tmpUserDataDir                = null;
  let proc                      = null;
  let server                     = null;
  let conn                             = null;

  try {
    tmpUserDataDir = mkdtempSync(path.join(os.tmpdir(), "mdg-wcag-cdp-"));

    let targetUrl        ;
    let parsedLineMap = new Map                ();

    if (options.url && isHttpUrl(options.url)) {
      targetUrl = options.url;
    } else if (options.htmlFileAbs) {
      const siteRoot = options.siteRootAbs ?? path.dirname(options.htmlFileAbs);
      const started = await startLocalStaticServer(siteRoot, options.htmlFileAbs);
      server = started.server;
      targetUrl = started.entryUrl;
      try {
        const rawHtml = readFileSync(options.htmlFileAbs, "utf8");
        const parsed = parseMarkupDocument(rawHtml, { isJsx: false });
        for (const node of parsed.allElements) {
          const id = getAttr(node, "id");
          if (id && !parsedLineMap.has(id)) {
            parsedLineMap.set(id, node.line);
          }
        }
      } catch {
        // Ignore line lookup error
      }
    } else {
      throw new Error("CDP evaluator requires either url or htmlFileAbs");
    }

    const launched = await launchBrowserCdp(browserPath, tmpUserDataDir, timeoutMs);
    proc = launched.proc;

    const ws = new WebSocket(launched.wsUrl);
    await new Promise      ((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("WebSocket connect timeout")), timeoutMs);
      ws.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      });
      ws.addEventListener("error", () => {
        clearTimeout(timer);
        reject(new Error("WebSocket connection error"));
      });
    });

    conn = new SimpleCdpConnection(ws);
    const { targetId } = await conn.send                      (
      "Target.createTarget",
      { url: "about:blank" },
    );
    const { sessionId } = await conn.send                       (
      "Target.attachToTarget",
      { targetId, flatten: true },
    );

    await conn.send("Page.enable", {}, sessionId);
    await conn.send("Runtime.enable", {}, sessionId);

    const loadEvent = conn.waitForEvent("Page.loadEventFired", sessionId, timeoutMs);
    await conn.send("Page.navigate", { url: targetUrl }, sessionId, timeoutMs);
    await loadEvent;

    // Brief settle for initial fonts/layout
    await new Promise((r) => setTimeout(r, 150));

    const viewports                 =
      options.viewports.length > 0 ? [...options.viewports] : ["desktop"];
    const findings                = [];
    const seen = new Set        ();

    for (const vp of viewports) {
      await conn.send(
        "Emulation.setDeviceMetricsOverride",
        vp === "mobile"
          ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }
          : { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
        sessionId,
      );
      await new Promise((r) => setTimeout(r, 60));

      const evalRes = await conn.send  
                                                 
                                             
        (
        "Runtime.evaluate",
        {
          expression: buildInPageAuditScript(options.level, vp),
          returnByValue: true,
        },
        sessionId,
        timeoutMs,
      );

      const rawList = evalRes.result?.value ?? [];
      for (const raw of rawList) {
        const rule = WCAG_RULE_BY_ID.get(raw.ruleId);
        if (!rule || !levelSatisfiesFilter(rule.level, options.level)) {
          continue;
        }
        const dedupKey = `${raw.ruleId}|${raw.selector}|${raw.detail}`;
        if (seen.has(dedupKey)) {
          continue;
        }
        seen.add(dedupKey);
        const line = (raw.id && parsedLineMap.get(raw.id)) ?? 1;
        findings.push({
          file: options.targetLabel,
          line,
          selector: raw.selector,
          ruleId: rule.ruleId,
          criterion: rule.criterion,
          level: rule.level,
          principle: rule.principle,
          severity: rule.severity,
          sourceMode: "rendered",
          viewport: vp,
          snippet: raw.snippet,
          detail: raw.detail,
          message: rule.message,
          remediation: rule.remediation,
          keepWhen: rule.keepWhen,
          dropWhen: rule.dropWhen,
        });
      }
    }

    return {
      available: true,
      browserPath,
      findings,
      usedViewports: viewports,
    };
  } catch (err         ) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      available: false,
      browserPath,
      findings: [],
      usedViewports: [],
      error: msg,
    };
  } finally {
    conn?.close();
    if (server) {
      await new Promise      ((resolve) => server .close(() => resolve()));
    }
    if (proc && !proc.killed) {
      try {
        proc.kill();
      } catch {
        // ignore
      }
      await new Promise      ((resolve) => {
        const t = setTimeout(resolve, 600);
        proc .once("exit", () => {
          clearTimeout(t);
          resolve();
        });
      });
    }
    if (tmpUserDataDir) {
      await removeDirSafe(tmpUserDataDir);
    }
  }
}
