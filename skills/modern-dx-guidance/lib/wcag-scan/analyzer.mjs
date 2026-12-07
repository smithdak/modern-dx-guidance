import {
  compositeOver,
  contrastRatio,
  formatHexColor,
  isLargeText,
  parseCssColor,
  parseCssPx,
  parseFontWeight,
  requiredTextContrast,
  resolveCssVars,
                 
} from "./contrast.mjs";
import {
  buildNodeSelector,
  compareSpecificity,
  getAttr,
  getAttrEntry,
  getSubtreeText,
  hasAttr,
  matchComplexSelector,
  parseCssStylesheet,
  parseMarkupDocument,
                      
                      
                     
                            
                        
} from "./dom-parser.mjs";
import {
  levelSatisfiesFilter,
  WCAG_RULE_BY_ID,
                   
                 
                    
                      
                    
} from "./rules.mjs";

                                     
                    
                          
                  
 

                                        
                          
                          
                    
 

                                   
                
                
                     
                       
                    
                         
 

const VALID_ARIA_ROLES = new Set        ([
  "alert", "alertdialog", "application", "article", "banner", "blockquote",
  "button", "caption", "cell", "checkbox", "code", "columnheader", "combobox",
  "complementary", "contentinfo", "definition", "deletion", "dialog",
  "directory", "document", "emphasis", "feed", "figure", "form", "generic",
  "grid", "gridcell", "group", "heading", "img", "insertion", "link", "list",
  "listbox", "listitem", "log", "main", "mark", "marquee", "math", "menu",
  "menubar", "menuitem", "menuitemcheckbox", "menuitemradio", "meter",
  "navigation", "none", "note", "option", "paragraph", "presentation",
  "progressbar", "radio", "radiogroup", "region", "row", "rowgroup",
  "rowheader", "scrollbar", "search", "searchbox", "separator", "slider",
  "spinbutton", "status", "strong", "subscript", "superscript", "switch",
  "tab", "table", "tablist", "tabpanel", "term", "textbox", "time", "timer",
  "toolbar", "tooltip", "tree", "treegrid", "treeitem",
]);

const VALID_ARIA_ATTRS = new Set        ([
  "aria-activedescendant", "aria-atomic", "aria-autocomplete", "aria-braillelabel",
  "aria-brailleroledescription", "aria-busy", "aria-checked", "aria-colcount",
  "aria-colindex", "aria-colindextext", "aria-colspan", "aria-controls",
  "aria-current", "aria-describedby", "aria-description", "aria-details",
  "aria-disabled", "aria-dropeffect", "aria-errormessage", "aria-expanded",
  "aria-flowto", "aria-grabbed", "aria-haspopup", "aria-hidden", "aria-invalid",
  "aria-keyshortcuts", "aria-label", "aria-labelledby", "aria-level",
  "aria-live", "aria-modal", "aria-multiline", "aria-multiselectable",
  "aria-orientation", "aria-owns", "aria-placeholder", "aria-posinset",
  "aria-pressed", "aria-readonly", "aria-relevant", "aria-required",
  "aria-roledescription", "aria-rowcount", "aria-rowindex", "aria-rowindextext",
  "aria-rowspan", "aria-selected", "aria-setsize", "aria-sort", "aria-valuemax",
  "aria-valuemin", "aria-valuenow", "aria-valuetext",
]);

const REQUIRED_ARIA_ATTRS_BY_ROLE                                              = {
  checkbox: ["aria-checked"],
  combobox: ["aria-expanded"],
  heading: ["aria-level"],
  meter: ["aria-valuenow"],
  radio: ["aria-checked"],
  scrollbar: ["aria-controls", "aria-valuenow"],
  slider: ["aria-valuenow"],
  switch: ["aria-checked"],
};

const INTERACTIVE_ROLES = new Set        ([
  "button", "link", "menuitem", "menuitemcheckbox", "menuitemradio",
  "option", "radio", "switch", "tab", "checkbox", "treeitem", "gridcell",
]);

const NON_DESCRIPTIVE_NAMES = new Set        ([
  "click here", "here", "learn more", "read more", "more", "link", "details", "go",
]);

const PERSONAL_AUTOCOMPLETE_TYPES = new Set        (["email", "tel"]);
const PERSONAL_AUTOCOMPLETE_NAME_RE =
  /^(?:email|e-?mail|user[-_]?email|phone|tel|telephone|mobile|first[-_]?name|given[-_]?name|last[-_]?name|family[-_]?name|postal[-_]?code|zip|zipcode)$/i;

const PROSE_ANCESTOR_TAGS = new Set        ([
  "p", "li", "dd", "dt", "blockquote", "figcaption", "td", "th",
  "h1", "h2", "h3", "h4", "h5", "h6",
]);

const INLINE_DEFAULT_TAGS = new Set        ([
  "a", "abbr", "b", "bdi", "bdo", "cite", "code", "data", "del", "dfn",
  "em", "i", "ins", "kbd", "label", "mark", "q", "s", "samp", "small",
  "span", "strong", "sub", "sup", "time", "u", "var",
]);

const FILENAME_ALT_RE =
  /^(?:[\w.-]+\.(?:png|jpe?g|gif|webp|svg|avif|bmp|ico)|IMG[_-]?\d+|DSC[_-]?\d+|screenshot[\s_-]*\d*)$/i;

const WHITE_COLOR            = { r: 255, g: 255, b: 255, a: 1 };

function makeFinding(
  ruleId        ,
  file        ,
  line        ,
  sourceMode                ,
  snippet        ,
  opts   
                    
                      
                            
                    
    = {},
)              {
  const rule = WCAG_RULE_BY_ID.get(ruleId) ;
  return {
    file,
    line: Math.max(1, line),
    ...(opts.column !== undefined ? { column: opts.column } : {}),
    ...(opts.selector ? { selector: opts.selector } : {}),
    ruleId: rule.ruleId,
    criterion: rule.criterion,
    level: rule.level,
    principle: rule.principle,
    severity: rule.severity,
    sourceMode,
    ...(opts.viewport ? { viewport: opts.viewport } : {}),
    snippet,
    ...(opts.detail ? { detail: opts.detail } : {}),
    message: rule.message,
    remediation: rule.remediation,
    keepWhen: rule.keepWhen,
    dropWhen: rule.dropWhen,
  };
}

function parseInlineStyle(styleValue        )                      {
  const decls = new Map                ();
  let parenDepth = 0;
  let inSingle = false;
  let inDouble = false;
  let start = 0;

  for (let i = 0; i < styleValue.length; i++) {
    const ch = styleValue[i];
    if (inSingle) {
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === "'") inSingle = true;
    else if (ch === '"') inDouble = true;
    else if (ch === "(") parenDepth++;
    else if (ch === ")" && parenDepth > 0) parenDepth--;
    else if (ch === ";" && parenDepth === 0) {
      const part = styleValue.slice(start, i);
      const colon = part.indexOf(":");
      if (colon !== -1) {
        const k = part.slice(0, colon).trim().toLowerCase();
        const v = part.slice(colon + 1).trim();
        if (k && v) decls.set(k, v);
      }
      start = i + 1;
    }
  }
  const tail = styleValue.slice(start);
  const colon = tail.indexOf(":");
  if (colon !== -1) {
    const k = tail.slice(0, colon).trim().toLowerCase();
    const v = tail.slice(colon + 1).trim();
    if (k && v) decls.set(k, v);
  }
  return decls;
}

function extractColorFromBackgroundShorthand(
  rawBg        ,
  vars                             ,
)                   {
  const resolved = resolveCssVars(rawBg, vars).replace(/\s*!important\s*$/i, "").trim();
  if (/url\s*\(|gradient\s*\(/i.test(resolved)) {
    return null;
  }
  const direct = parseCssColor(resolved, vars);
  if (direct) return direct;
  const parts = resolved.split(/\s+/);
  for (const part of parts) {
    const c = parseCssColor(part, vars);
    if (c) return c;
  }
  return null;
}

function extractBorderColor(
  decls                             ,
  vars                             ,
)                                                         {
  const borderWidth = decls.get("border-width");
  const borderStyle = decls.get("border-style");
  const borderColorRaw = decls.get("border-color");
  const borderShorthand = decls.get("border");

  if (borderShorthand) {
    const lower = borderShorthand.trim().toLowerCase();
    if (lower === "0" || lower === "none" || /\bnone\b/.test(lower)) {
      return { hasVisibleBorder: false, color: null };
    }
    const tokens = borderShorthand.trim().split(/\s+/);
    for (const tok of tokens) {
      const c = parseCssColor(tok, vars);
      if (c) {
        return { hasVisibleBorder: c.a > 0.01, color: c };
      }
    }
    if (borderColorRaw) {
      const c = parseCssColor(borderColorRaw, vars);
      return { hasVisibleBorder: Boolean(c && c.a > 0.01), color: c };
    }
  }

  if (borderWidth === "0" || borderWidth === "0px" || borderStyle === "none") {
    return { hasVisibleBorder: false, color: null };
  }

  if (borderColorRaw) {
    const c = parseCssColor(borderColorRaw, vars);
    if (c) return { hasVisibleBorder: c.a > 0.01, color: c };
  }

  return { hasVisibleBorder: false, color: null };
}

                             
                  
                     
                          
                                    
                                
                            
                     
                     
                         
                          
                            
                             
                   
                   
                    
                            
 

function matchesMediaForViewport(mediaQuery        , viewportWidthPx        )          {
  if (!mediaQuery) return true;
  const lower = mediaQuery.toLowerCase();
  if (
    /prefers-color-scheme\s*:\s*dark/.test(lower) ||
    /prefers-contrast\s*:\s*more/.test(lower) ||
    /prefers-reduced-transparency\s*:\s*reduce/.test(lower) ||
    /prefers-reduced-motion\s*:\s*reduce/.test(lower)
  ) {
    return false;
  }
  if (/print\b/.test(lower) && !/screen\b/.test(lower)) {
    return false;
  }
  const maxRe = /max-width\s*:\s*(\d+(?:\.\d+)?)px/g;
  let m                        ;
  while ((m = maxRe.exec(lower)) !== null) {
    const maxW = Number.parseFloat(m[1]);
    if (Number.isFinite(maxW) && viewportWidthPx > maxW) {
      return false;
    }
  }
  const minRe = /min-width\s*:\s*(\d+(?:\.\d+)?)px/g;
  while ((m = minRe.exec(lower)) !== null) {
    const minW = Number.parseFloat(m[1]);
    if (Number.isFinite(minW) && viewportWidthPx < minW) {
      return false;
    }
  }
  return true;
}

function parsePaddingBox(decls                             , baseFontPx        )                           {
  let x = 0;
  let y = 0;
  const padding = decls.get("padding");
  if (padding) {
    const toks = padding.trim().split(/\s+/).map((t) => parseCssPx(t, baseFontPx));
    if (toks.length === 1 && toks[0] !== null) {
      x = toks[0] * 2;
      y = toks[0] * 2;
    } else if (toks.length === 2 && toks[0] !== null && toks[1] !== null) {
      y = toks[0] * 2;
      x = toks[1] * 2;
    } else if (toks.length === 3 && toks[0] !== null && toks[1] !== null && toks[2] !== null) {
      y = toks[0] + toks[2];
      x = toks[1] * 2;
    } else if (toks.length >= 4 && toks[0] !== null && toks[1] !== null && toks[2] !== null && toks[3] !== null) {
      y = toks[0] + toks[2];
      x = toks[1] + toks[3];
    }
  }
  const pl = parseCssPx(decls.get("padding-left"), baseFontPx);
  const pr = parseCssPx(decls.get("padding-right"), baseFontPx);
  const pt = parseCssPx(decls.get("padding-top"), baseFontPx);
  const pb = parseCssPx(decls.get("padding-bottom"), baseFontPx);
  if (pl !== null || pr !== null) {
    x = (pl ?? x / 2) + (pr ?? x / 2);
  }
  if (pt !== null || pb !== null) {
    y = (pt ?? y / 2) + (pb ?? y / 2);
  }
  return { x, y };
}

function computeCascadeStyles(
  doc                      ,
  stylesheets                    ,
  viewportWidthPx        ,
)                                         {
  const result = new Map                                   ();

  // Base root variables
  const baseVars = new Map                ();
  for (const sheet of stylesheets) {
    for (const [k, v] of sheet.rootCustomProperties.entries()) {
      baseVars.set(k, v);
    }
  }

  const activeRules                  = [];
  for (const sheet of stylesheets) {
    for (const rule of sheet.rules) {
      if (rule.isDarkThemeRule || rule.hasFocusPseudo || rule.hasFocusVisiblePseudo) {
        continue;
      }
      if (!matchesMediaForViewport(rule.mediaQuery, viewportWidthPx)) {
        continue;
      }
      activeRules.push(rule);
    }
  }

  const walk = (node                , parentStyle                          )       => {
    const vars = new Map                (parentStyle ? parentStyle.vars : baseVars);
    const matched                                                                             = [];

    for (const rule of activeRules) {
      let bestSpec                        = null;
      for (const sel of rule.selectors) {
        const spec = matchComplexSelector(node, sel, true);
        if (spec && (!bestSpec || compareSpecificity(spec, bestSpec) > 0)) {
          bestSpec = spec;
        }
      }
      if (bestSpec) {
        matched.push({ spec: bestSpec, order: rule.order, decls: rule.declarations });
      }
    }

    matched.sort((a, b) => compareSpecificity(a.spec, b.spec) || a.order - b.order);

    const decls = new Map                ();
    const importantDecls = new Map                ();

    const applyDecls = (map                             )       => {
      for (const [k, v] of map.entries()) {
        if (k.startsWith("--")) {
          vars.set(k, v);
          continue;
        }
        if (/!\s*important\s*$/i.test(v)) {
          importantDecls.set(k, v);
        } else {
          decls.set(k, v);
        }
      }
    };

    for (const item of matched) {
      applyDecls(item.decls);
    }

    const inlineStyleEntry = getAttrEntry(node, "style");
    if (inlineStyleEntry && !inlineStyleEntry.isDynamic && inlineStyleEntry.value) {
      applyDecls(parseInlineStyle(inlineStyleEntry.value));
    }

    for (const [k, v] of importantDecls.entries()) {
      decls.set(k, v);
    }

    const display = (decls.get("display") ?? "").replace(/\s*!important\s*$/i, "").trim().toLowerCase() ||
      (node.tag === "head" || node.tag === "script" || node.tag === "style" || node.tag === "meta" || node.tag === "link" || node.tag === "title"
        ? "none"
        : INLINE_DEFAULT_TAGS.has(node.tag)
          ? "inline"
          : "block");
    const visibility = (decls.get("visibility") ?? "").replace(/\s*!important\s*$/i, "").trim().toLowerCase() ||
      (parentStyle ? parentStyle.visibility : "visible");

    const parentFontSize = parentStyle ? parentStyle.fontSizePx : 16;
    const rawFontSize = decls.get("font-size");
    const fontSizePx = (rawFontSize ? parseCssPx(resolveCssVars(rawFontSize, vars), parentFontSize) : null) ?? parentFontSize;
    const rawFontWeight = decls.get("font-weight");
    const fontWeight = rawFontWeight ? parseFontWeight(resolveCssVars(rawFontWeight, vars)) : (parentStyle?.fontWeight ?? 400);

    const rawColor = decls.get("color");
    const parsedColor = rawColor ? parseCssColor(rawColor, vars, parentStyle?.color ?? undefined) : null;
    const color = parsedColor ?? parentStyle?.color ?? { r: 17, g: 17, b: 19, a: 1 };

    let backgroundColor                   = null;
    const rawBgColor = decls.get("background-color");
    if (rawBgColor) {
      backgroundColor = parseCssColor(rawBgColor, vars, color);
    } else if (decls.has("background")) {
      backgroundColor = extractColorFromBackgroundShorthand(decls.get("background") , vars);
    }

    const borderInfo = extractBorderColor(decls, vars);
    const widthPx = parseCssPx(decls.get("width") ? resolveCssVars(decls.get("width") , vars) : undefined, fontSizePx);
    const heightPx = parseCssPx(decls.get("height") ? resolveCssVars(decls.get("height") , vars) : undefined, fontSizePx);
    const minWidthPx = parseCssPx(decls.get("min-width") ? resolveCssVars(decls.get("min-width") , vars) : undefined, fontSizePx);
    const minHeightPx = parseCssPx(decls.get("min-height") ? resolveCssVars(decls.get("min-height") , vars) : undefined, fontSizePx);
    const padding = parsePaddingBox(decls, fontSizePx);

    const clipVal = (decls.get("clip") ?? "").toLowerCase();
    const classes = (getAttr(node, "class") ?? "").split(/\s+/);
    const isSrOnly =
      classes.includes("sr-only") ||
      classes.includes("visually-hidden") ||
      (clipVal.includes("rect(0") && (widthPx === 1 || heightPx === 1));

    const styleObj                    = {
      display,
      visibility,
      color,
      backgroundColor,
      borderColor: borderInfo.color,
      hasVisibleBorder: borderInfo.hasVisibleBorder,
      fontSizePx,
      fontWeight,
      widthPx,
      heightPx,
      minWidthPx,
      minHeightPx,
      paddingX: padding.x,
      paddingY: padding.y,
      isSrOnly,
      vars,
    };

    if (!node.tag.startsWith("#")) {
      result.set(node, styleObj);
    }

    for (const child of node.children) {
      walk(child, node.tag.startsWith("#") ? parentStyle : styleObj);
    }
  };

  walk(doc.root, null);
  return result;
}

function getEffectiveBackground(
  node                ,
  computed                                                ,
)            {
  const stack              = [];
  let cur                        = node;
  while (cur && !cur.tag.startsWith("#")) {
    const st = computed.get(cur);
    if (st?.backgroundColor && st.backgroundColor.a > 0.001) {
      stack.push(st.backgroundColor);
      if (st.backgroundColor.a >= 0.999) {
        break;
      }
    }
    cur = cur.parent;
  }
  let bg            = WHITE_COLOR;
  for (let i = stack.length - 1; i >= 0; i--) {
    bg = compositeOver(stack[i], bg);
  }
  return bg;
}

function isHiddenInDom(
  node                ,
  computed                                                       ,
)          {
  let cur                        = node;
  while (cur && !cur.tag.startsWith("#")) {
    if (hasAttr(cur, "hidden") || hasAttr(cur, "inert")) {
      return true;
    }
    const cls = (getAttr(cur, "class") ?? "").split(/\s+/);
    if (!computed && (cls.includes("hidden") || getAttr(cur, "data-state") === "closed")) {
      return true;
    }
    const inlineStyle = getAttr(cur, "style") ?? "";
    if (/display\s*:\s*none/i.test(inlineStyle) || /visibility\s*:\s*hidden/i.test(inlineStyle)) {
      return true;
    }
    if (computed) {
      const st = computed.get(cur);
      if (st && (st.display === "none" || st.visibility === "hidden" || st.visibility === "collapse")) {
        return true;
      }
    }
    cur = cur.parent;
  }
  return false;
}

function isAriaHiddenSubtree(node                )          {
  let cur                        = node;
  while (cur && !cur.tag.startsWith("#")) {
    const ah = getAttrEntry(cur, "aria-hidden");
    if (ah && !ah.isDynamic && ah.value.toLowerCase() === "true") {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

function hasAncestorTag(node                , tags                     )                        {
  let cur = node.parent;
  while (cur && !cur.tag.startsWith("#")) {
    if (tags.has(cur.tag)) return cur;
    cur = cur.parent;
  }
  return null;
}

function isFocusableElement(node                )          {
  if (hasAttr(node, "disabled") || hasAttr(node, "inert") || hasAttr(node, "hidden")) {
    return false;
  }
  const tabIdxEntry = getAttrEntry(node, "tabindex");
  if (tabIdxEntry && !tabIdxEntry.isDynamic) {
    const num = Number.parseInt(tabIdxEntry.value, 10);
    if (Number.isFinite(num)) {
      return num >= 0;
    }
  }
  if (node.tag === "a" || node.tag === "area") {
    return hasAttr(node, "href");
  }
  if (node.tag === "button" || node.tag === "select" || node.tag === "textarea" || node.tag === "summary") {
    return true;
  }
  if (node.tag === "input") {
    return (getAttr(node, "type") ?? "").toLowerCase() !== "hidden";
  }
  return false;
}

function computeAccName(
  node                ,
  idMap                                     ,
  labelsByFor                                       ,
)                                       {
  const labelledBy = getAttrEntry(node, "aria-labelledby");
  if (labelledBy) {
    if (labelledBy.isDynamic) return { name: "{dynamic}", isDynamic: true };
    const ids = labelledBy.value.trim().split(/\s+/).filter(Boolean);
    const parts           = [];
    for (const id of ids) {
      const target = idMap.get(id);
      if (target) {
        const t = getSubtreeText(target) || getAttr(target, "aria-label") || "";
        if (t) parts.push(t);
      }
    }
    if (parts.length > 0) return { name: parts.join(" ").trim(), isDynamic: false };
  }

  const ariaLabel = getAttrEntry(node, "aria-label");
  if (ariaLabel) {
    if (ariaLabel.isDynamic) return { name: "{dynamic}", isDynamic: true };
    if (ariaLabel.value.trim().length > 0) {
      return { name: ariaLabel.value.trim(), isDynamic: false };
    }
  }

  if (node.tag === "input" || node.tag === "select" || node.tag === "textarea") {
    const idEntry = getAttrEntry(node, "id");
    if (idEntry?.isDynamic) return { name: "{dynamic}", isDynamic: true };
    if (idEntry && idEntry.value) {
      const associated = labelsByFor.get(idEntry.value) ?? [];
      for (const lbl of associated) {
        const txt = getSubtreeText(lbl);
        if (txt) return { name: txt, isDynamic: false };
      }
    }
    const ancestorLabel = hasAncestorTag(node, new Set(["label"]));
    if (ancestorLabel) {
      const txt = getSubtreeText(ancestorLabel);
      if (txt || ancestorLabel.hasDynamicChildExpr) {
        return { name: txt || "{dynamic}", isDynamic: ancestorLabel.hasDynamicChildExpr };
      }
    }
  }

  if (node.tag === "img") {
    const alt = getAttrEntry(node, "alt");
    if (alt) {
      return { name: alt.value.trim(), isDynamic: alt.isDynamic };
    }
  }

  if (node.tag === "svg") {
    const titleNode = node.children.find((c) => c.tag === "title");
    if (titleNode) {
      const txt = getSubtreeText(titleNode);
      if (txt || titleNode.hasDynamicChildExpr) {
        return { name: txt || "{dynamic}", isDynamic: titleNode.hasDynamicChildExpr };
      }
    }
  }

  // Descendant text, img alt, svg title
  let hasDynamic = node.hasDynamicChildExpr || node.hasDynamicSpread;
  const parts           = [];
  const walkDesc = (cur                )       => {
    const ah = getAttrEntry(cur, "aria-hidden");
    if ((ah && !ah.isDynamic && ah.value === "true") || hasAttr(cur, "hidden")) {
      return;
    }
    if (cur.hasDynamicChildExpr || cur.hasDynamicSpread) {
      hasDynamic = true;
    }
    if (cur.directText.trim()) {
      parts.push(cur.directText.trim());
    }
    if (cur.tag === "img") {
      const alt = getAttrEntry(cur, "alt");
      if (alt?.isDynamic) hasDynamic = true;
      else if (alt?.value.trim()) parts.push(alt.value.trim());
    }
    if (cur.tag === "svg") {
      const titleChild = cur.children.find((c) => c.tag === "title");
      if (titleChild) {
        const t = getSubtreeText(titleChild);
        if (t) parts.push(t);
      }
      return;
    }
    for (const child of cur.children) {
      walkDesc(child);
    }
  };
  walkDesc(node);
  const combined = parts.join(" ").replace(/\s+/g, " ").trim();
  if (combined) {
    return { name: combined, isDynamic: false };
  }
  if (hasDynamic) {
    return { name: "{dynamic}", isDynamic: true };
  }

  const titleAttr = getAttrEntry(node, "title");
  if (titleAttr && (titleAttr.isDynamic || titleAttr.value.trim())) {
    return { name: titleAttr.value.trim(), isDynamic: titleAttr.isDynamic };
  }

  if (node.tag === "input") {
    const type = (getAttr(node, "type") ?? "text").toLowerCase();
    if (type === "submit" || type === "reset") {
      return { name: getAttr(node, "value")?.trim() || type, isDynamic: false };
    }
    if (type === "button") {
      return { name: getAttr(node, "value")?.trim() || "", isDynamic: false };
    }
  }

  return { name: "", isDynamic: false };
}

function analyzeStylesheetRules(
  file        ,
  stylesheets                    ,
  sourceMode                ,
  targetLevel           ,
  computed                                                       ,
  doc                             ,
  viewport                          ,
  findings               ,
)       {
  const allRules                  = [];
  const mergedRootVars = new Map                ();
  let anyReducedMotion = false;
  let anyAnimation = false;

  for (const sheet of stylesheets) {
    if (sheet.hasReducedMotionQuery) anyReducedMotion = true;
    if (sheet.hasKeyframesOrAnimation) anyAnimation = true;
    for (const [k, v] of sheet.rootCustomProperties.entries()) {
      mergedRootVars.set(k, v);
    }
    allRules.push(...sheet.rules);
  }

  // Track :focus-visible rules with visible indicators per stylesheet
  const focusVisibleRules = allRules.filter(
    (r) =>
      r.hasFocusVisiblePseudo &&
      (() => {
        const outline = (r.declarations.get("outline") ?? "").toLowerCase();
        const boxShadow = (r.declarations.get("box-shadow") ?? "").toLowerCase();
        const hasVisibleOutline = Boolean(outline && outline !== "none" && outline !== "0" && outline !== "0px");
        const hasVisibleShadow = Boolean(boxShadow && boxShadow !== "none");
        return hasVisibleOutline || hasVisibleShadow;
      })(),
  );

  // Rule 14: wcag-reduced-motion-guard (level AAA)
  if (
    levelSatisfiesFilter("AAA", targetLevel) &&
    anyAnimation &&
    !anyReducedMotion
  ) {
    const firstAnimRule = allRules.find(
      (r) =>
        r.declarations.has("animation") ||
        r.declarations.has("animation-name") ||
        r.declarations.get("scroll-behavior") === "smooth",
    );
    findings.push(
      makeFinding(
        "wcag-reduced-motion-guard",
        file,
        firstAnimRule?.line ?? 1,
        sourceMode,
        firstAnimRule?.selectorRaw ?? "@keyframes / animation",
        {
          viewport,
          detail: "Animations or smooth scrolling defined without @media (prefers-reduced-motion: reduce)",
        },
      ),
    );
  }

  for (const rule of allRules) {
    const decls = rule.declarations;

    // Rule 12: wcag-focus-visible-suppressed (level AA)
    if (
      levelSatisfiesFilter("AA", targetLevel) &&
      (rule.hasFocusPseudo || rule.hasFocusVisiblePseudo)
    ) {
      const outline = (decls.get("outline") ?? "").replace(/\s*!important\s*$/i, "").trim().toLowerCase();
      const outlineWidth = (decls.get("outline-width") ?? "").replace(/\s*!important\s*$/i, "").trim().toLowerCase();
      const suppressesOutline =
        outline === "none" || outline === "0" || outline === "0px" || outlineWidth === "0" || outlineWidth === "0px";

      if (suppressesOutline) {
        const boxShadow = (decls.get("box-shadow") ?? "").trim().toLowerCase();
        const border = (decls.get("border") ?? "").trim().toLowerCase();
        const borderColor = (decls.get("border-color") ?? "").trim().toLowerCase();
        const hasReplacementInSameRule =
          (Boolean(boxShadow) && boxShadow !== "none") ||
          (Boolean(border) && border !== "none" && border !== "0") ||
          (Boolean(borderColor) && borderColor !== "transparent");

        // Check if rule only targets [tabindex="-1"] or programmatic containers
        const isProgrammaticFocusOnly = rule.selectors.every((s) =>
          /\[tabindex\s*=\s*["']?-1["']?\]/.test(s),
        );

        let isExempt = hasReplacementInSameRule || isProgrammaticFocusOnly;

        if (!isExempt && doc && computed) {
          // Check rendered DOM: if all matched nodes are hidden OR tabindex="-1" OR covered by a :focus-visible rule with indicator
          const matchedNodes                   = [];
          for (const node of doc.allElements) {
            for (const sel of rule.selectors) {
              if (matchComplexSelector(node, sel, false)) {
                matchedNodes.push(node);
                break;
              }
            }
          }
          if (matchedNodes.length === 0) {
            // Selector matches nothing in this document (unused or programmatic)
            isExempt = rule.selectors.every((s) => /\.-?drawer-panel\b/.test(s));
          } else {
            const anyExposedInteractiveWithoutRing = matchedNodes.some((node) => {
              if (isHiddenInDom(node, computed)) return false;
              const ti = getAttr(node, "tabindex");
              if (ti === "-1") return false;
              // Check if a :focus-visible rule matches this node and provides box-shadow or outline
              const hasFocusVisibleBackup =
                !rule.hasFocusVisiblePseudo &&
                focusVisibleRules.some((fvr) =>
                  fvr.selectors.some((sel) => matchComplexSelector(node, sel, false) !== null),
                );
              return !hasFocusVisibleBackup;
            });
            if (!anyExposedInteractiveWithoutRing) {
              isExempt = true;
            }
          }
        } else if (!isExempt && !computed && !rule.hasFocusVisiblePseudo && focusVisibleRules.length > 0) {
          // In static source scan (standalone CSS or HTML with inline <style>), :focus { outline: none } paired with :focus-visible indicator
          isExempt = true;
        }

        if (!isExempt) {
          findings.push(
            makeFinding(
              "wcag-focus-visible-suppressed",
              file,
              rule.line,
              sourceMode,
              `${rule.selectorRaw} { outline: ${outline || outlineWidth} }`,
              {
                selector: rule.selectorRaw,
                viewport,
                detail: "Focus outline removed without replacement focus-visible ring, box-shadow, or border",
              },
            ),
          );
        }
      }
    }

    // Rule 6 (CSS checks): wcag-text-spacing-zoom (level AA)
    if (levelSatisfiesFilter("AA", targetLevel) && !rule.hasReducedMotionMedia) {
      const fsRaw = decls.get("font-size");
      if (fsRaw) {
        const fsPx = parseCssPx(resolveCssVars(fsRaw, mergedRootVars), 16);
        if (fsPx !== null && fsPx > 0 && fsPx < 10) {
          const isMicroUtility = rule.selectors.every((s) =>
            /(?:\.sr-only|\.visually-hidden|\bsub\b|\bsup\b)/i.test(s),
          );
          if (!isMicroUtility) {
            findings.push(
              makeFinding(
                "wcag-text-spacing-zoom",
                file,
                rule.line,
                sourceMode,
                `${rule.selectorRaw} { font-size: ${fsRaw} }`,
                {
                  selector: rule.selectorRaw,
                  viewport,
                  detail: `Font size ${fsPx.toFixed(1)}px is below 10px minimum readability threshold`,
                },
              ),
            );
          }
        }
      }

      // Fixed height + overflow: hidden clipping text in standalone CSS
      if (sourceMode === "static") {
        const hRaw = decls.get("height");
        const overflow = (decls.get("overflow") ?? "").toLowerCase();
        if (hRaw && overflow === "hidden") {
          const hPx = parseCssPx(resolveCssVars(hRaw, mergedRootVars), 16);
          const isNonTextBox = rule.selectors.every((s) =>
            /(?:icon|dot|meter|bar|avatar|btn|button|switch|toggle|checkbox|progress|spinner|sr-only|visually-hidden)/i.test(s),
          );
          if (hPx !== null && hPx > 0 && hPx < 24 && !isNonTextBox) {
            findings.push(
              makeFinding(
                "wcag-text-spacing-zoom",
                file,
                rule.line,
                sourceMode,
                `${rule.selectorRaw} { height: ${hRaw}; overflow: hidden }`,
                {
                  selector: rule.selectorRaw,
                  viewport,
                  detail: `Fixed height ${hPx}px with overflow: hidden can clip resized text`,
                },
              ),
            );
          }
        }
      }
    }

    // Static CSS-only checks when no DOM is present (e.g. scanning styles.css directly)
    if (!doc) {
      // Static CSS Rule 4: wcag-color-contrast when same rule defines color + bg
      if (levelSatisfiesFilter("AA", targetLevel)) {
        const rawFg = decls.get("color");
        const rawBg = decls.get("background-color") ?? decls.get("background");
        if (rawFg && rawBg) {
          const ruleVars = new Map                (mergedRootVars);
          for (const [k, v] of decls.entries()) {
            if (k.startsWith("--")) ruleVars.set(k, v);
          }
          const fg = parseCssColor(rawFg, ruleVars);
          const bg = decls.has("background-color")
            ? parseCssColor(rawBg, ruleVars)
            : extractColorFromBackgroundShorthand(rawBg, ruleVars);
          if (fg && bg && bg.a >= 0.85) {
            const fsPx = parseCssPx(decls.get("font-size") ? resolveCssVars(decls.get("font-size") , ruleVars) : undefined, 16) ?? 16;
            const fw = parseFontWeight(decls.get("font-weight") ? resolveCssVars(decls.get("font-weight") , ruleVars) : undefined);
            const large = isLargeText(fsPx, fw);
            const req = requiredTextContrast(targetLevel, large);
            const ratio = contrastRatio(fg, bg);
            if (ratio < req) {
              findings.push(
                makeFinding(
                  "wcag-color-contrast",
                  file,
                  rule.line,
                  sourceMode,
                  `${rule.selectorRaw} { color: ${rawFg}; background: ${rawBg} }`,
                  {
                    selector: rule.selectorRaw,
                    viewport,
                    detail: `Contrast ${ratio.toFixed(2)}:1 < ${req.toFixed(1)}:1 (${formatHexColor(fg)} on ${formatHexColor(bg)})`,
                  },
                ),
              );
            }
          }
        }
      }

      // Static CSS Rule 13: wcag-target-size-minimum on interactive selectors
      if (levelSatisfiesFilter("AA", targetLevel)) {
        const isInteractiveSel = rule.selectors.some((s) =>
          /^(?:button|a(?:\[|\.)|input\[type=["']?(?:button|submit|reset)|\[role=["']button["']\]|\.btn\b)/i.test(s.trim()),
        );
        if (isInteractiveSel) {
          const wPx = parseCssPx(decls.get("width") ? resolveCssVars(decls.get("width") , mergedRootVars) : undefined, 16);
          const hPx = parseCssPx(decls.get("height") ? resolveCssVars(decls.get("height") , mergedRootVars) : undefined, 16);
          if ((wPx !== null && wPx > 0 && wPx < 24) || (hPx !== null && hPx > 0 && hPx < 24)) {
            findings.push(
              makeFinding(
                "wcag-target-size-minimum",
                file,
                rule.line,
                sourceMode,
                `${rule.selectorRaw} { width/height < 24px }`,
                {
                  selector: rule.selectorRaw,
                  viewport,
                  detail: `Interactive target dimension (${wPx ?? "?"}x${hPx ?? "?"}px) is below 24x24px minimum`,
                },
              ),
            );
          }
        }
      }
    }
  }
}

function analyzeDomDocument(
  file        ,
  doc                      ,
  stylesheets                    ,
  sourceMode                ,
  targetLevel           ,
  viewport                          ,
  isJsx         ,
  findings               ,
)       {
  const viewportWidthPx = viewport === "mobile" ? 390 : 1280;
  const computed =
    sourceMode === "rendered" || stylesheets.length > 0
      ? computeCascadeStyles(doc, stylesheets, viewportWidthPx)
      : null;

  // Build ID map and <label for> map
  const idMap = new Map                        ();
  const idOccurrences = new Map                          ();
  const labelsByFor = new Map                          ();

  for (const node of doc.allElements) {
    const idEntry = getAttrEntry(node, "id");
    if (idEntry && !idEntry.isDynamic && idEntry.value.trim().length > 0) {
      const idVal = idEntry.value.trim();
      if (!idMap.has(idVal)) {
        idMap.set(idVal, node);
      }
      if (!node.isInSvgDefs) {
        const list = idOccurrences.get(idVal) ?? [];
        list.push(node);
        idOccurrences.set(idVal, list);
      }
    }

    if (node.tag === "label") {
      const forEntry = getAttrEntry(node, "for");
      if (forEntry && !forEntry.isDynamic && forEntry.value.trim().length > 0) {
        const list = labelsByFor.get(forEntry.value.trim()) ?? [];
        list.push(node);
        labelsByFor.set(forEntry.value.trim(), list);
      }
    }
  }

  // Rule 21: wcag-duplicate-ids
  if (!doc.hasUseIdHook) {
    for (const [idVal, nodes] of idOccurrences.entries()) {
      if (nodes.length > 1) {
        for (let idx = 1; idx < nodes.length; idx++) {
          const dup = nodes[idx];
          findings.push(
            makeFinding("wcag-duplicate-ids", file, dup.line, sourceMode, dup.snippet, {
              column: dup.column,
              selector: buildNodeSelector(dup),
              viewport,
              detail: `Duplicate static id="${idVal}" (first defined on line ${nodes[0].line})`,
            }),
          );
        }
      }
    }
  }

  // Document-level rules when full document
  const htmlEl = doc.allElements.find((n) => n.tag === "html");
  const headEl = doc.allElements.find((n) => n.tag === "head");
  const bodyEl = doc.allElements.find((n) => n.tag === "body");

  // Rule 11: wcag-document-title-lang
  if (htmlEl && !doc.hasFrameworkMetadata) {
    const langEntry = getAttrEntry(htmlEl, "lang");
    if (!langEntry || (!langEntry.isDynamic && !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(langEntry.value.trim()))) {
      findings.push(
        makeFinding("wcag-document-title-lang", file, htmlEl.line, sourceMode, htmlEl.snippet, {
          column: htmlEl.column,
          selector: "html",
          viewport,
          detail: langEntry ? `Invalid <html lang="${langEntry.value}"> attribute` : "Missing lang attribute on <html>",
        }),
      );
    }
  }
  if (headEl && !doc.hasFrameworkMetadata) {
    const titleEl = doc.allElements.find((n) => n.tag === "title");
    const titleText = titleEl ? getSubtreeText(titleEl) : "";
    if (!titleEl || (!titleEl.hasDynamicChildExpr && titleText.length === 0)) {
      findings.push(
        makeFinding(
          "wcag-document-title-lang",
          file,
          titleEl?.line ?? headEl.line,
          sourceMode,
          titleEl?.snippet ?? headEl.snippet,
          {
            selector: "head > title",
            viewport,
            detail: "Full HTML document is missing a non-empty <title> element",
          },
        ),
      );
    }
  }

  // Rule 6 (viewport meta): wcag-text-spacing-zoom
  if (levelSatisfiesFilter("AA", targetLevel)) {
    for (const meta of doc.allElements) {
      if (meta.tag === "meta" && (getAttr(meta, "name") ?? "").toLowerCase() === "viewport") {
        const contentVal = (getAttr(meta, "content") ?? "").toLowerCase();
        const blocksUserScalable = /user-scalable\s*=\s*(?:no|0)\b/.test(contentVal);
        const maxScaleMatch = /maximum-scale\s*=\s*([0-9.]+)/.exec(contentVal);
        const maxScaleNum = maxScaleMatch ? Number.parseFloat(maxScaleMatch[1]) : null;
        if (blocksUserScalable || (maxScaleNum !== null && maxScaleNum < 2)) {
          findings.push(
            makeFinding("wcag-text-spacing-zoom", file, meta.line, sourceMode, meta.snippet, {
              column: meta.column,
              selector: "meta[name=\"viewport\"]",
              viewport,
              detail: "Viewport meta disables or severely restricts pinch-to-zoom",
            }),
          );
        }
      }
    }
  }

  // Visible headings & landmarks tracking for full documents
  const visibleHeadings                                                 = [];
  const visibleMains                   = [];
  const visibleNavs                   = [];
  let hasSkipLink = false;

  if (bodyEl) {
    const linksInBody = doc.allElements.filter(
      (n) => n.tag === "a" && hasAttr(n, "href") && !isHiddenInDom(n, computed),
    );
    for (const link of linksInBody.slice(0, 6)) {
      const href = (getAttr(link, "href") ?? "").trim();
      if (href.startsWith("#") && href.length > 1) {
        hasSkipLink = true;
        break;
      }
    }
  }

  // Walk every element for element-level rules
  for (const node of doc.allElements) {
    if (node.tag.startsWith("#") || node.isInSvgDefs) continue;
    const hidden = isHiddenInDom(node, computed);
    const ariaHidden = isAriaHiddenSubtree(node);
    const selector = buildNodeSelector(node);

    // Headings collection (skip hidden)
    const hMatch = /^h([1-6])$/.exec(node.tag);
    if (hMatch && !hidden && !ariaHidden) {
      const hLevel = Number.parseInt(hMatch[1], 10);
      visibleHeadings.push({ level: hLevel, node });
      const hName = computeAccName(node, idMap, labelsByFor);
      if (!hName.isDynamic && hName.name.length === 0) {
        findings.push(
          makeFinding("wcag-heading-hierarchy", file, node.line, sourceMode, node.snippet, {
            column: node.column,
            selector,
            viewport,
            detail: `Empty <${node.tag}> heading element`,
          }),
        );
      }
    }

    // Landmarks collection (skip hidden)
    const roleAttr = (getAttr(node, "role") ?? "").trim().toLowerCase();
    if (!hidden && !ariaHidden) {
      if (node.tag === "main" || roleAttr === "main") {
        visibleMains.push(node);
      }
      if (node.tag === "nav" || roleAttr === "navigation") {
        visibleNavs.push(node);
      }
    }

    // Rule 1: wcag-img-alt
    if (!hidden && !ariaHidden) {
      if (node.tag === "img") {
        const altEntry = getAttrEntry(node, "alt");
        const hasLabel = hasAttr(node, "aria-label") || hasAttr(node, "aria-labelledby");
        const isDecorativeRole = roleAttr === "presentation" || roleAttr === "none";
        if (!altEntry && !hasLabel && !isDecorativeRole && !node.hasDynamicSpread) {
          findings.push(
            makeFinding("wcag-img-alt", file, node.line, sourceMode, node.snippet, {
              column: node.column,
              selector,
              viewport,
              detail: "<img> is missing an alt attribute",
            }),
          );
        } else if (altEntry && !altEntry.isDynamic && FILENAME_ALT_RE.test(altEntry.value.trim())) {
          findings.push(
            makeFinding("wcag-img-alt", file, node.line, sourceMode, node.snippet, {
              column: node.column,
              selector,
              viewport,
              detail: `<img> alt="${altEntry.value}" appears to be a raw filename`,
            }),
          );
        }
      } else if (node.tag === "input" && (getAttr(node, "type") ?? "").toLowerCase() === "image") {
        const acc = computeAccName(node, idMap, labelsByFor);
        if (!acc.isDynamic && acc.name.length === 0) {
          findings.push(
            makeFinding("wcag-img-alt", file, node.line, sourceMode, node.snippet, {
              column: node.column,
              selector,
              viewport,
              detail: "<input type=\"image\"> is missing alt, aria-label, or aria-labelledby",
            }),
          );
        }
      } else if (roleAttr === "img" && node.tag !== "svg") {
        const acc = computeAccName(node, idMap, labelsByFor);
        if (!acc.isDynamic && acc.name.length === 0) {
          findings.push(
            makeFinding("wcag-img-alt", file, node.line, sourceMode, node.snippet, {
              column: node.column,
              selector,
              viewport,
              detail: "[role=\"img\"] element is missing aria-label or aria-labelledby",
            }),
          );
        }
      }
    }

    // Rule 2: wcag-svg-accessible-name
    if (node.tag === "svg" && !hidden && !ariaHidden) {
      const isSpriteSheetOnly =
        node.children.length > 0 &&
        node.children.every((c) => c.tag === "defs" || c.tag === "symbol" || c.tag === "metadata");
      if (!isSpriteSheetOnly && roleAttr !== "presentation" && roleAttr !== "none" && !node.hasDynamicSpread) {
        const hasTitleChild = node.children.some((c) => c.tag === "title" && (getSubtreeText(c).length > 0 || c.hasDynamicChildExpr));
        const hasAriaLabel = Boolean(getAttrEntry(node, "aria-label")?.value.trim()) || Boolean(getAttrEntry(node, "aria-labelledby")?.value.trim());
        const hasTitleAttr = Boolean(getAttrEntry(node, "title")?.value.trim());
        if (!hasTitleChild && !hasAriaLabel && !hasTitleAttr) {
          findings.push(
            makeFinding("wcag-svg-accessible-name", file, node.line, sourceMode, node.snippet, {
              column: node.column,
              selector,
              viewport,
              detail: "Non-hidden inline <svg> is missing <title>, aria-label, or aria-labelledby",
            }),
          );
        }
      }
    }

    // Rule 3: wcag-media-captions
    if (node.tag === "video" && !hidden) {
      const hasTrack = node.children.some((c) => {
        if (c.tag !== "track") return false;
        const kind = (getAttr(c, "kind") ?? "").toLowerCase();
        return kind === "captions" || kind === "subtitles";
      });
      const isMutedDecorative = hasAttr(node, "muted") && ariaHidden;
      if (!hasTrack && !isMutedDecorative) {
        findings.push(
          makeFinding("wcag-media-captions", file, node.line, sourceMode, node.snippet, {
            column: node.column,
            selector,
            viewport,
            detail: "<video> is missing <track kind=\"captions\"> or <track kind=\"subtitles\">",
          }),
        );
      }
    }

    // Rule 7: wcag-autoplay-audio
    if ((node.tag === "audio" || node.tag === "video") && hasAttr(node, "autoplay") && !hidden) {
      const hasMuted = hasAttr(node, "muted");
      const hasControls = hasAttr(node, "controls");
      if (!hasMuted && !hasControls) {
        findings.push(
          makeFinding("wcag-autoplay-audio", file, node.line, sourceMode, node.snippet, {
            column: node.column,
            selector,
            viewport,
            detail: `<${node.tag} autoplay> plays audio without muted or controls`,
          }),
        );
      }
    }

    // Rule 8: wcag-keyboard-interactive
    if (!hidden && !ariaHidden && !hasAttr(node, "disabled")) {
      const hasClick = hasAttr(node, "onclick");
      if (hasClick) {
        const nonSemanticClickable = new Set(["div", "span", "li", "td", "p", "img", "svg"]);
        const hasKeyHandler = hasAttr(node, "onkeydown") || hasAttr(node, "onkeyup") || hasAttr(node, "onkeypress");
        const tabIdxEntry = getAttrEntry(node, "tabindex");
        const tabIdxNum = tabIdxEntry && !tabIdxEntry.isDynamic ? Number.parseInt(tabIdxEntry.value, 10) : null;
        const isKeyboardFocusable =
          (tabIdxEntry?.isDynamic ?? false) || (tabIdxNum !== null && tabIdxNum >= 0);

        if (nonSemanticClickable.has(node.tag)) {
          const validRole = INTERACTIVE_ROLES.has(roleAttr);
          if (!validRole || !isKeyboardFocusable || !hasKeyHandler) {
            findings.push(
              makeFinding("wcag-keyboard-interactive", file, node.line, sourceMode, node.snippet, {
                column: node.column,
                selector,
                viewport,
                detail: `Clickable <${node.tag}> missing interactive role, tabindex="0", or keyboard handler`,
              }),
            );
          }
        } else if (node.tag === "a" && !hasAttr(node, "href")) {
          if (roleAttr !== "button" || !isKeyboardFocusable) {
            findings.push(
              makeFinding("wcag-keyboard-interactive", file, node.line, sourceMode, node.snippet, {
                column: node.column,
                selector,
                viewport,
                detail: "Clickable <a> missing href, role=\"button\", or tabindex=\"0\"",
              }),
            );
          }
        }
      }
    }

    // Rule 9: wcag-positive-tabindex
    const tabEntry = getAttrEntry(node, "tabindex");
    if (tabEntry && !tabEntry.isDynamic && !hidden) {
      const num = Number.parseInt(tabEntry.value.trim(), 10);
      if (Number.isFinite(num) && num > 0) {
        findings.push(
          makeFinding("wcag-positive-tabindex", file, node.line, sourceMode, node.snippet, {
            column: node.column,
            selector,
            viewport,
            detail: `Positive tabindex="${num}" disrupts natural DOM focus order`,
          }),
        );
      }
    }

    // Rule 15 & Rule 18: wcag-form-labels & wcag-autocomplete-purpose
    if ((node.tag === "input" || node.tag === "select" || node.tag === "textarea") && !hidden && !ariaHidden) {
      const type = (getAttr(node, "type") ?? "text").toLowerCase();
      const isNonLabelableInput =
        node.tag === "input" &&
        (type === "hidden" || type === "submit" || type === "reset" || type === "button" || type === "image");

      if (!isNonLabelableInput && !node.hasDynamicSpread) {
        const hasExplicitLabel = computeAccName(node, idMap, labelsByFor);
        const hasTitle = Boolean(getAttrEntry(node, "title")?.value.trim());
        if (!hasExplicitLabel.isDynamic && hasExplicitLabel.name.length === 0 && !hasTitle) {
          const hasPlaceholderOnly = hasAttr(node, "placeholder");
          findings.push(
            makeFinding("wcag-form-labels", file, node.line, sourceMode, node.snippet, {
              column: node.column,
              selector,
              viewport,
              detail: hasPlaceholderOnly
                ? "Control relies on placeholder alone; add <label for>, enclosing <label>, aria-label, or aria-labelledby"
                : "Form control is missing an accessible label",
            }),
          );
        }
      }

      // Rule 18: wcag-autocomplete-purpose (AA)
      if (
        levelSatisfiesFilter("AA", targetLevel) &&
        node.tag === "input" &&
        !isNonLabelableInput &&
        !hasAttr(node, "disabled") &&
        !hasAttr(node, "readonly") &&
        !hasAttr(node, "autocomplete")
      ) {
        const nameAttr = getAttr(node, "name") ?? "";
        const idAttr = getAttr(node, "id") ?? "";
        if (
          PERSONAL_AUTOCOMPLETE_TYPES.has(type) ||
          PERSONAL_AUTOCOMPLETE_NAME_RE.test(nameAttr) ||
          PERSONAL_AUTOCOMPLETE_NAME_RE.test(idAttr)
        ) {
          findings.push(
            makeFinding("wcag-autocomplete-purpose", file, node.line, sourceMode, node.snippet, {
              column: node.column,
              selector,
              viewport,
              detail: `Personal input (${type || nameAttr || idAttr}) is missing an autocomplete attribute`,
            }),
          );
        }
      }
    }

    // Rule 17: wcag-link-button-name
    if (!hidden && !ariaHidden) {
      const isButtonOrLink =
        node.tag === "button" ||
        (node.tag === "a" && hasAttr(node, "href")) ||
        roleAttr === "button" ||
        roleAttr === "link";
      if (isButtonOrLink && !hasAttr(node, "disabled")) {
        const acc = computeAccName(node, idMap, labelsByFor);
        if (!acc.isDynamic) {
          if (acc.name.length === 0) {
            findings.push(
              makeFinding("wcag-link-button-name", file, node.line, sourceMode, node.snippet, {
                column: node.column,
                selector,
                viewport,
                detail: `<${node.tag}> has an empty accessible name`,
              }),
            );
          } else if (
            NON_DESCRIPTIVE_NAMES.has(acc.name.toLowerCase()) &&
            !hasAttr(node, "aria-label") &&
            !hasAttr(node, "aria-labelledby") &&
            !hasAttr(node, "aria-describedby")
          ) {
            findings.push(
              makeFinding("wcag-link-button-name", file, node.line, sourceMode, node.snippet, {
                column: node.column,
                selector,
                viewport,
                detail: `Non-descriptive accessible name "${acc.name}" without aria-label or aria-describedby context`,
              }),
            );
          }
        }

        // Siteimprove-style broken/placeholder link target check (SC 2.4.4 / 4.1.2)
        if (node.tag === "a" && roleAttr !== "button") {
          const hrefEntry = getAttrEntry(node, "href");
          if (hrefEntry && !hrefEntry.isDynamic) {
            const hrefVal = hrefEntry.value.trim();
            const isEmptyHref = hrefVal === "";
            const isBareHash = hrefVal === "#";
            const isJsVoidHref = /^javascript\s*:\s*(?:void\s*(?:\(\s*0\s*\)|0)\s*;?|;|\/\/)?$/i.test(
              hrefVal,
            );
            if (isEmptyHref || isBareHash || isJsVoidHref) {
              findings.push(
                makeFinding("wcag-link-button-name", file, node.line, sourceMode, node.snippet, {
                  column: node.column,
                  selector,
                  viewport,
                  detail: `Broken or placeholder link target href="${hrefVal}" without role="button" (SC 2.4.4 / 4.1.2)`,
                }),
              );
            }
          }
        }
      }
    }

    // Rule 20: wcag-aria-valid-roles-and-attrs
    if (!node.hasDynamicSpread) {
      const roleEntry = getAttrEntry(node, "role");
      if (roleEntry && !roleEntry.isDynamic && roleEntry.value.trim().length > 0) {
        const roles = roleEntry.value.trim().toLowerCase().split(/\s+/);
        const primaryRole = roles.find((r) => VALID_ARIA_ROLES.has(r));
        if (!primaryRole) {
          findings.push(
            makeFinding("wcag-aria-valid-roles-and-attrs", file, node.line, sourceMode, node.snippet, {
              column: node.column,
              selector,
              viewport,
              detail: `Unknown ARIA role="${roleEntry.value}"`,
            }),
          );
        } else {
          const required = REQUIRED_ARIA_ATTRS_BY_ROLE[primaryRole];
          if (required) {
            for (const reqAttr of required) {
              if (!hasAttr(node, reqAttr)) {
                findings.push(
                  makeFinding("wcag-aria-valid-roles-and-attrs", file, node.line, sourceMode, node.snippet, {
                    column: node.column,
                    selector,
                    viewport,
                    detail: `role="${primaryRole}" is missing required attribute ${reqAttr}`,
                  }),
                );
              }
            }
          }
        }
      }

      for (const [attrName, attrObj] of node.attrs.entries()) {
        if (attrName.startsWith("aria-") && !VALID_ARIA_ATTRS.has(attrName)) {
          findings.push(
            makeFinding("wcag-aria-valid-roles-and-attrs", file, node.line, sourceMode, node.snippet, {
              column: node.column,
              selector,
              viewport,
              detail: `Invalid ARIA attribute "${attrName}"`,
            }),
          );
        }
        if (
          doc.isFullDocument &&
          !attrObj.isDynamic &&
          attrObj.value.trim().length > 0 &&
          (attrName === "aria-labelledby" ||
            attrName === "aria-describedby" ||
            attrName === "aria-controls" ||
            attrName === "aria-owns" ||
            (attrName === "for" && node.tag === "label"))
        ) {
          const refIds = attrObj.value.trim().split(/\s+/).filter(Boolean);
          for (const refId of refIds) {
            if (!idMap.has(refId)) {
              findings.push(
                makeFinding("wcag-aria-valid-roles-and-attrs", file, node.line, sourceMode, node.snippet, {
                  column: node.column,
                  selector,
                  viewport,
                  detail: `Broken IDREF ${attrName}="${refId}" (target #${refId} not found in document)`,
                }),
              );
            }
          }
        }
      }

      // aria-hidden="true" on or around visible focusable element
      if (ariaHidden && !hidden && isFocusableElement(node)) {
        findings.push(
          makeFinding("wcag-aria-valid-roles-and-attrs", file, node.line, sourceMode, node.snippet, {
            column: node.column,
            selector,
            viewport,
            detail: "Focusable element is exposed inside aria-hidden=\"true\" without tabindex=\"-1\" or hidden container",
          }),
        );
      }
    }

    // Rule 22: wcag-table-semantics
    if (node.tag === "table" && !hidden && !ariaHidden && roleAttr !== "presentation" && roleAttr !== "none") {
      let hasHeaderCell = false;
      const walkTable = (cur                )       => {
        if (hasHeaderCell) return;
        if (cur !== node && cur.tag === "table") return;
        const r = (getAttr(cur, "role") ?? "").toLowerCase();
        if (cur.tag === "th" || r === "columnheader" || r === "rowheader") {
          hasHeaderCell = true;
          return;
        }
        for (const ch of cur.children) walkTable(ch);
      };
      walkTable(node);
      if (!hasHeaderCell) {
        findings.push(
          makeFinding("wcag-table-semantics", file, node.line, sourceMode, node.snippet, {
            column: node.column,
            selector,
            viewport,
            detail: "Data <table> is missing <th>, [role=\"columnheader\"], or [role=\"rowheader\"]",
          }),
        );
      }
    }

    // Rendered & inline-style contrast / target-size checks (level AA+)
    if (levelSatisfiesFilter("AA", targetLevel) && !hidden) {
      if (computed) {
        const st = computed.get(node);
        // Rule 4: wcag-color-contrast
        if (st && !st.isSrOnly && node.directText.trim().length > 0 && st.color) {
          const bg = getEffectiveBackground(node, computed);
          const ratio = contrastRatio(st.color, bg);
          const large = isLargeText(st.fontSizePx, st.fontWeight);
          const req = requiredTextContrast(targetLevel, large);
          if (ratio < req) {
            findings.push(
              makeFinding("wcag-color-contrast", file, node.line, sourceMode, node.snippet, {
                column: node.column,
                selector,
                viewport,
                detail: `Contrast ${ratio.toFixed(2)}:1 < ${req.toFixed(1)}:1 (${formatHexColor(st.color)} on ${formatHexColor(bg)})`,
              }),
            );
          }
        }

        // Rule 5: wcag-non-text-contrast (inputs/selects/textareas/checkboxes/radios with explicit border/bg)
        const typeAttr = (getAttr(node, "type") ?? "text").toLowerCase();
        const isBoundaryControl =
          ((node.tag === "input" &&
            typeAttr !== "hidden" &&
            typeAttr !== "submit" &&
            typeAttr !== "reset" &&
            typeAttr !== "button") ||
            node.tag === "select" ||
            node.tag === "textarea" ||
            roleAttr === "checkbox" ||
            roleAttr === "switch" ||
            roleAttr === "slider") &&
          !hasAttr(node, "disabled");

        if (st && isBoundaryControl && !st.isSrOnly) {
          const parentBg = node.parent ? getEffectiveBackground(node.parent, computed) : WHITE_COLOR;
          const hasVisibleBg = Boolean(st.backgroundColor && st.backgroundColor.a > 0.05);
          const bgContrast = hasVisibleBg && st.backgroundColor
            ? contrastRatio(st.backgroundColor, parentBg)
            : 1;
          const borderContrast = st.hasVisibleBorder && st.borderColor
            ? contrastRatio(st.borderColor, parentBg)
            : 1;
          if ((st.hasVisibleBorder || hasVisibleBg) && Math.max(bgContrast, borderContrast) < 3.0) {
            findings.push(
              makeFinding("wcag-non-text-contrast", file, node.line, sourceMode, node.snippet, {
                column: node.column,
                selector,
                viewport,
                detail: `Control boundary contrast ${Math.max(bgContrast, borderContrast).toFixed(2)}:1 < 3.0:1`,
              }),
            );
          }
        }

        // Rule 13: wcag-target-size-minimum
        const isInteractiveTarget =
          node.tag === "button" ||
          (node.tag === "a" && hasAttr(node, "href")) ||
          (node.tag === "input" && typeAttr !== "hidden") ||
          INTERACTIVE_ROLES.has(roleAttr);

        if (st && isInteractiveTarget && !st.isSrOnly && !hasAttr(node, "disabled")) {
          // Exempt inline prose links
          const isProseLink =
            node.tag === "a" &&
            hasAncestorTag(node, PROSE_ANCESTOR_TAGS) !== null &&
            st.display === "inline";
          if (!isProseLink) {
            let measureStyle                    = st;
            // Enclosing <label> or <label for> measurement for checkbox/radio
            if (node.tag === "input" && (typeAttr === "checkbox" || typeAttr === "radio")) {
              const encLabel = hasAncestorTag(node, new Set(["label"]));
              const forId = getAttr(node, "id");
              const assocLabel = forId ? (labelsByFor.get(forId) ?? [])[0] : undefined;
              const targetLabel = encLabel ?? assocLabel;
              if (targetLabel) {
                const labelSt = computed.get(targetLabel);
                if (labelSt) measureStyle = labelSt;
              }
            }

            const w = measureStyle.widthPx ?? measureStyle.minWidthPx;
            const h = measureStyle.heightPx ?? measureStyle.minHeightPx;
            if ((w !== null && w > 0 && w < 24) || (h !== null && h > 0 && h < 24)) {
              const totalW = w !== null ? w : 24;
              const totalH = h !== null ? h : 24;
              if (totalW < 24 || totalH < 24) {
                findings.push(
                  makeFinding("wcag-target-size-minimum", file, node.line, sourceMode, node.snippet, {
                    column: node.column,
                    selector,
                    viewport,
                    detail: `Rendered target ${Math.round(totalW)}x${Math.round(totalH)}px is below 24x24px minimum`,
                  }),
                );
              }
            }
          }
        }
      } else {
        // Static inline style checks without full stylesheet
        const inlineStyleEntry = getAttrEntry(node, "style");
        if (inlineStyleEntry && !inlineStyleEntry.isDynamic && inlineStyleEntry.value) {
          const decls = parseInlineStyle(inlineStyleEntry.value);
          const rawFg = decls.get("color");
          const rawBg = decls.get("background-color") ?? decls.get("background");
          if (rawFg && rawBg) {
            const emptyVars = new Map                ();
            const fg = parseCssColor(rawFg, emptyVars);
            const bg = decls.has("background-color")
              ? parseCssColor(rawBg, emptyVars)
              : extractColorFromBackgroundShorthand(rawBg, emptyVars);
            if (fg && bg && bg.a >= 0.85) {
              const fsPx = parseCssPx(decls.get("font-size"), 16) ?? 16;
              const fw = parseFontWeight(decls.get("font-weight"));
              const large = isLargeText(fsPx, fw);
              const req = requiredTextContrast(targetLevel, large);
              const ratio = contrastRatio(fg, bg);
              if (ratio < req) {
                findings.push(
                  makeFinding("wcag-color-contrast", file, node.line, sourceMode, node.snippet, {
                    column: node.column,
                    selector,
                    viewport,
                    detail: `Inline style contrast ${ratio.toFixed(2)}:1 < ${req.toFixed(1)}:1`,
                  }),
                );
              }
            }
          }
        }
      }
    }
  }

  // Rule 16: wcag-heading-hierarchy (sequence + h1 count)
  if (visibleHeadings.length > 0) {
    let prevLevel = 0;
    for (const h of visibleHeadings) {
      if (prevLevel > 0 && h.level > prevLevel + 1) {
        findings.push(
          makeFinding("wcag-heading-hierarchy", file, h.node.line, sourceMode, h.node.snippet, {
            column: h.node.column,
            selector: buildNodeSelector(h.node),
            viewport,
            detail: `Skipped heading level: <h${prevLevel}> followed by <h${h.level}>`,
          }),
        );
      }
      prevLevel = h.level;
    }
  }
  if (doc.isFullDocument && bodyEl && !doc.hasFrameworkMetadata) {
    const h1s = visibleHeadings.filter((h) => h.level === 1);
    if (h1s.length === 0) {
      findings.push(
        makeFinding("wcag-heading-hierarchy", file, bodyEl.line, sourceMode, bodyEl.snippet, {
          selector: "body",
          viewport,
          detail: "Full document is missing a primary <h1> heading",
        }),
      );
    } else if (h1s.length > 1) {
      findings.push(
        makeFinding("wcag-heading-hierarchy", file, h1s[1].node.line, sourceMode, h1s[1].node.snippet, {
          selector: buildNodeSelector(h1s[1].node),
          viewport,
          detail: `Multiple visible <h1> headings found (${h1s.length})`,
        }),
      );
    }
  }

  // Rule 10 & Rule 19: wcag-bypass-blocks & wcag-landmarks-and-regions
  if (doc.isFullDocument && bodyEl) {
    if (visibleMains.length === 0) {
      findings.push(
        makeFinding("wcag-landmarks-and-regions", file, bodyEl.line, sourceMode, bodyEl.snippet, {
          selector: "body",
          viewport,
          detail: "Full document is missing a <main> or [role=\"main\"] landmark",
        }),
      );
    } else if (visibleMains.length > 1) {
      const unlabeled = visibleMains.filter(
        (m) => !hasAttr(m, "aria-label") && !hasAttr(m, "aria-labelledby"),
      );
      if (unlabeled.length > 0) {
        findings.push(
          makeFinding("wcag-landmarks-and-regions", file, unlabeled[0].line, sourceMode, unlabeled[0].snippet, {
            selector: buildNodeSelector(unlabeled[0]),
            viewport,
            detail: `Multiple <main> landmarks (${visibleMains.length}) without distinguishing aria-label`,
          }),
        );
      }
    }

    if (visibleNavs.length > 1) {
      const unlabeledNavs = visibleNavs.filter(
        (n) => !hasAttr(n, "aria-label") && !hasAttr(n, "aria-labelledby"),
      );
      if (unlabeledNavs.length > 0) {
        findings.push(
          makeFinding("wcag-landmarks-and-regions", file, unlabeledNavs[0].line, sourceMode, unlabeledNavs[0].snippet, {
            selector: buildNodeSelector(unlabeledNavs[0]),
            viewport,
            detail: `Multiple <nav> landmarks (${visibleNavs.length}) without unique aria-label/aria-labelledby`,
          }),
        );
      }
    }

    if (!hasSkipLink && (visibleMains.length === 0 || visibleNavs.length > 0)) {
      findings.push(
        makeFinding("wcag-bypass-blocks", file, bodyEl.line, sourceMode, bodyEl.snippet, {
          selector: "body",
          viewport,
          detail: "Full document lacks a top skip link (<a href=\"#...\">) to bypass navigation blocks",
        }),
      );
    }
  }
}

function deduplicateFindings(findings               )                {
  const seen = new Set        ();
  const out                = [];
  for (const f of findings) {
    const key = `${f.ruleId}|${f.file}|${f.line}|${f.viewport ?? ""}|${f.selector ?? ""}|${f.detail ?? ""}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(f);
    }
  }
  return out;
}

export function analyzeStaticSource(
  relFile        ,
  content        ,
  options                     = {},
)                {
  const targetLevel            = options.level ?? "AA";
  const lowerFile = relFile.toLowerCase();
  const findings                = [];

  const isCss = /\.(?:css|scss|less)$/i.test(lowerFile);
  if (isCss) {
    const sheet = parseCssStylesheet(content, 1, 0);
    analyzeStylesheetRules(
      relFile,
      [sheet],
      "static",
      targetLevel,
      null,
      null,
      options.viewport,
      findings,
    );
    return deduplicateFindings(findings).filter((f) =>
      levelSatisfiesFilter(f.level, targetLevel),
    );
  }

  const isJsx =
    options.isJsx ?? /\.(?:jsx|tsx)$/i.test(lowerFile);
  const isMarkupCapable = /\.(?:html?|jsx|tsx|vue|svelte|astro)$/i.test(lowerFile);
  if (!isMarkupCapable) {
    return [];
  }

  const doc = parseMarkupDocument(content, { isJsx });
  const stylesheets                     = [];
  let order = 0;
  for (const blk of doc.inlineStyles) {
    const parsed = parseCssStylesheet(blk.css, blk.startLine, order);
    order += parsed.rules.length;
    stylesheets.push(parsed);
  }

  if (stylesheets.length > 0) {
    analyzeStylesheetRules(
      relFile,
      stylesheets,
      "static",
      targetLevel,
      null,
      doc,
      options.viewport,
      findings,
    );
  }

  analyzeDomDocument(
    relFile,
    doc,
    stylesheets,
    "static",
    targetLevel,
    options.viewport,
    isJsx,
    findings,
  );

  return deduplicateFindings(findings).filter((f) =>
    levelSatisfiesFilter(f.level, targetLevel),
  );
}

export function analyzeRenderedDocument(
  targetName        ,
  html        ,
  externalCssTexts                    = [],
  options                     = {},
)                        {
  const targetLevel            = options.level ?? "AA";
  const viewport               = options.viewport ?? "desktop";
  const doc = parseMarkupDocument(html, { isJsx: false });

  const stylesheets                     = [];
  let order = 0;
  for (const cssText of externalCssTexts) {
    if (!cssText.trim()) continue;
    const sheet = parseCssStylesheet(cssText, 1, order);
    order += sheet.rules.length;
    stylesheets.push(sheet);
  }
  for (const blk of doc.inlineStyles) {
    const sheet = parseCssStylesheet(blk.css, blk.startLine, order);
    order += sheet.rules.length;
    stylesheets.push(sheet);
  }

  const findings                = [];
  const viewportWidthPx = viewport === "mobile" ? 390 : 1280;
  const computed = computeCascadeStyles(doc, stylesheets, viewportWidthPx);

  if (stylesheets.length > 0) {
    analyzeStylesheetRules(
      targetName,
      stylesheets,
      "rendered",
      targetLevel,
      computed,
      doc,
      viewport,
      findings,
    );
  }

  analyzeDomDocument(
    targetName,
    doc,
    stylesheets,
    "rendered",
    targetLevel,
    viewport,
    false,
    findings,
  );

  const filtered = deduplicateFindings(findings).filter((f) =>
    levelSatisfiesFilter(f.level, targetLevel),
  );

  return {
    findings: filtered,
    stylesheetCount: stylesheets.length,
    nodeCount: doc.allElements.length,
  };
}

const SEVERITY_WEIGHT                               = {
  error: 10,
  warning: 5,
  note: 2,
};

const SEVERITY_RANK                               = {
  error: 3,
  warning: 2,
  note: 1,
};

function gradeFromScore(score        )         {
  if (score >= 95) return "A+";
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

export function computeWcagScore(findings                        )                   {
  const ruleCounts = new Map                                                   ();
  let errorCount = 0;
  let warningCount = 0;
  let noteCount = 0;

  for (const f of findings) {
    if (f.severity === "error") errorCount++;
    else if (f.severity === "warning") warningCount++;
    else noteCount++;

    const existing = ruleCounts.get(f.ruleId);
    if (existing) {
      existing.count += 1;
      if (SEVERITY_RANK[f.severity] > SEVERITY_RANK[existing.severity]) {
        existing.severity = f.severity;
      }
    } else {
      ruleCounts.set(f.ruleId, { count: 1, severity: f.severity });
    }
  }

  let totalPenalty = 0;
  for (const { count, severity } of ruleCounts.values()) {
    const w = SEVERITY_WEIGHT[severity];
    totalPenalty += w + Math.min(count - 1, 4) * Math.ceil(w / 2);
  }

  const score = Math.max(0, Math.min(100, 100 - totalPenalty));
  return {
    score,
    grade: gradeFromScore(score),
    errorCount,
    warningCount,
    noteCount,
    triggeredRules: ruleCounts.size,
  };
}
