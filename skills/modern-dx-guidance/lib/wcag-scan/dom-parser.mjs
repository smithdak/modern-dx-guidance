export const MAX_PARSE_CHARS = 1_500_000;
export const MAX_DOM_DEPTH = 256;

                               
               
                
                     
                    
 

                                 
                                                                           
                 
               
                 
                                   
                            
                             
                                
                     
                               
                  
                         
                       
                      
 

                                   
              
                    
 

                                       
                       
                                
                                   
                            
                          
                        
                                
                     
 

                                 
            
            
            
 

                                
                      
                      
                                    
               
                     
                                 
                           
                          
                                 
                
 

                                   
                         
                                            
                                 
                                   
 

const VOID_HTML_TAGS = new Set        ([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const RAW_TEXT_HTML_TAGS = new Set        (["script", "style"]);

function computeLineStarts(text        )           {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      starts.push(i + 1);
    }
  }
  return starts;
}

function positionAtIndex(
  lineStarts          ,
  index        ,
)                                   {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lineStarts[mid] <= index) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  const lineIdx = Math.max(0, lo - 1);
  return {
    line: lineIdx + 1,
    column: index - lineStarts[lineIdx] + 1,
  };
}

function normalizeAttrName(rawName        , isJsx         )         {
  if (!isJsx) {
    return rawName.toLowerCase();
  }
  if (rawName === "className") return "class";
  if (rawName === "htmlFor") return "for";
  if (rawName === "tabIndex") return "tabindex";
  if (rawName === "readOnly") return "readonly";
  if (rawName === "autoComplete") return "autocomplete";
  if (rawName === "autoPlay") return "autoplay";
  if (rawName === "noValidate") return "novalidate";
  return rawName.toLowerCase();
}

function makeSnippet(text        , start        , end        )         {
  const raw = text.slice(start, Math.min(end, start + 200)).replace(/\s+/g, " ").trim();
  return raw.length > 160 ? `${raw.slice(0, 157)}...` : raw;
}

function isWordOrCloseChar(ch        )          {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    ch === "_" ||
    ch === "$" ||
    ch === ")" ||
    ch === "]"
  );
}

function isIdentStart(ch        )          {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    ch === "_" ||
    ch === "$"
  );
}

function isTagNameChar(ch        )          {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) ||
    ch === "-" ||
    ch === "_" ||
    ch === "." ||
    ch === ":"
  );
}

function isAttrNameChar(ch        )          {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) ||
    ch === "-" ||
    ch === "_" ||
    ch === ":" ||
    ch === "." ||
    ch === "@"
  );
}

function decodeBasicEntities(s        )         {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

export function parseMarkupDocument(
  rawContent        ,
  options                      = {},
)                       {
  const isJsx = options.isJsx ?? false;
  const truncated = rawContent.length > MAX_PARSE_CHARS;
  const content = truncated
    ? rawContent.slice(0, MAX_PARSE_CHARS).replace(/\r\n/g, "\n")
    : rawContent.replace(/\r\n/g, "\n");
  const lineStarts = computeLineStarts(content);

  const root                 = {
    tag: "#document",
    rawTag: "#document",
    line: 1,
    column: 1,
    attrs: new Map(),
    hasDynamicSpread: false,
    children: [],
    parent: null,
    directText: "",
    hasDynamicChildExpr: false,
    snippet: "",
    isSelfClosing: false,
    isInSvgDefs: false,
    isFragment: false,
  };

  const allElements                   = [];
  const inlineStyles                     = [];
  const stylesheetHrefs           = [];
  const stack                   = [root];

  const hasUseIdHook = isJsx && /\buseId\s*\(/.test(content);
  const hasFrameworkMetadata =
    isJsx && /\bgenerateMetadata\b|<Head\b|<svelte:head\b/.test(content);

  const len = content.length;
  let i = 0;

  while (i < len) {
    const currentParent = stack[stack.length - 1];

    // Inside JS outside any open JSX element: skip JS comments and string/template literals cleanly
    if (isJsx && stack.length === 1) {
      const ch = content[i];
      if (ch === "/" && content[i + 1] === "/") {
        const nl = content.indexOf("\n", i + 2);
        i = nl === -1 ? len : nl + 1;
        continue;
      }
      if (ch === "/" && content[i + 1] === "*") {
        const close = content.indexOf("*/", i + 2);
        i = close === -1 ? len : close + 2;
        continue;
      }
      if (ch === "'" || ch === '"' || ch === "`") {
        const quote = ch;
        i++;
        while (i < len) {
          if (content[i] === "\\") {
            i += 2;
            continue;
          }
          if (content[i] === quote) {
            i++;
            break;
          }
          i++;
        }
        continue;
      }
    }

    const lt = content.indexOf("<", i);
    if (lt === -1) {
      if (stack.length > 1) {
        const txt = content.slice(i);
        if (txt) {
          currentParent.directText += decodeBasicEntities(txt);
        }
      }
      break;
    }

    if (lt > i && stack.length > 1) {
      const segment = content.slice(i, lt);
      if (isJsx) {
        if (/\{[^}]*\}/.test(segment)) {
          currentParent.hasDynamicChildExpr = true;
        }
        const strippedExprs = segment.replace(/\{[^}]*\}/g, " ");
        currentParent.directText += decodeBasicEntities(strippedExprs);
      } else {
        currentParent.directText += decodeBasicEntities(segment);
      }
    }

    i = lt;

    // HTML comment <!-- ... -->
    if (content.startsWith("<!--", i)) {
      const closeIdx = content.indexOf("-->", i + 4);
      i = closeIdx === -1 ? len : closeIdx + 3;
      continue;
    }

    // DOCTYPE or processing instruction <!...> / <?...>
    if (content[i + 1] === "!" || content[i + 1] === "?") {
      const gt = content.indexOf(">", i + 2);
      i = gt === -1 ? len : gt + 1;
      continue;
    }

    // Closing tag </...>
    if (content[i + 1] === "/") {
      let j = i + 2;
      while (j < len && content[j] !== ">" && !/\s/.test(content[j])) {
        j++;
      }
      const closeRaw = content.slice(i + 2, j);
      const closeTag = closeRaw.toLowerCase();
      const gt = content.indexOf(">", j);
      i = gt === -1 ? len : gt + 1;

      if (closeRaw === "" && stack.length > 1 && stack[stack.length - 1].isFragment) {
        stack.pop();
        continue;
      }

      for (let s = stack.length - 1; s >= 1; s--) {
        if (stack[s].tag === closeTag || stack[s].rawTag === closeRaw) {
          stack.length = s;
          break;
        }
      }
      continue;
    }

    // JSX Fragment <>
    if (isJsx && content[i + 1] === ">") {
      const pos = positionAtIndex(lineStarts, i);
      if (stack.length < MAX_DOM_DEPTH) {
        const fragNode                 = {
          tag: "#fragment",
          rawTag: "",
          line: pos.line,
          column: pos.column,
          attrs: new Map(),
          hasDynamicSpread: false,
          children: [],
          parent: currentParent,
          directText: "",
          hasDynamicChildExpr: false,
          snippet: "<>",
          isSelfClosing: false,
          isInSvgDefs: currentParent.isInSvgDefs,
          isFragment: true,
        };
        currentParent.children.push(fragNode);
        stack.push(fragNode);
      }
      i += 2;
      continue;
    }

    // Check if this is actually an opening tag (and not `<` operator or TypeScript generic)
    const firstNameChar = content[i + 1] ?? "";
    if (!isIdentStart(firstNameChar)) {
      if (stack.length > 1) {
        currentParent.directText += "<";
      }
      i++;
      continue;
    }

    if (isJsx && i > 0) {
      let prevIdx = i - 1;
      while (prevIdx >= 0 && (content[prevIdx] === " " || content[prevIdx] === "\t")) {
        prevIdx--;
      }
      // If `foo<Bar>` without whitespace or `foo < b` inside JS expression
      if (i > 0 && isWordOrCloseChar(content[i - 1])) {
        i++;
        continue;
      }
    }

    // Read tag name
    let nameEnd = i + 1;
    while (nameEnd < len && isTagNameChar(content[nameEnd])) {
      nameEnd++;
    }
    const rawTag = content.slice(i + 1, nameEnd);
    const lowerTag = rawTag.toLowerCase();
    const pos = positionAtIndex(lineStarts, i);

    // Parse attributes up to `>` or `/>`
    const attrs = new Map                      ();
    let hasDynamicSpread = false;
    let selfClosing = false;
    let cursor = nameEnd;
    let validTagClose = false;

    while (cursor < len) {
      while (cursor < len && /\s/.test(content[cursor])) {
        cursor++;
      }
      if (cursor >= len) break;

      if (content[cursor] === "/" && content[cursor + 1] === ">") {
        selfClosing = true;
        cursor += 2;
        validTagClose = true;
        break;
      }
      if (content[cursor] === ">") {
        cursor++;
        validTagClose = true;
        break;
      }

      // JSX spread `{...props}` or inline `{...}`
      if (isJsx && content[cursor] === "{") {
        let braceDepth = 0;
        const exprStart = cursor;
        while (cursor < len) {
          const ch = content[cursor];
          if (ch === "'" || ch === '"' || ch === "`") {
            const q = ch;
            cursor++;
            while (cursor < len) {
              if (content[cursor] === "\\") {
                cursor += 2;
                continue;
              }
              if (content[cursor] === q) {
                cursor++;
                break;
              }
              cursor++;
            }
            continue;
          }
          if (ch === "{") braceDepth++;
          else if (ch === "}") {
            braceDepth--;
            if (braceDepth === 0) {
              cursor++;
              break;
            }
          }
          cursor++;
        }
        const exprText = content.slice(exprStart, cursor);
        if (exprText.includes("...")) {
          hasDynamicSpread = true;
        }
        continue;
      }

      if (!isAttrNameChar(content[cursor])) {
        // Likely not a valid HTML/JSX tag (e.g. `a < b && c > d`)
        break;
      }

      const attrStart = cursor;
      while (cursor < len && isAttrNameChar(content[cursor])) {
        cursor++;
      }
      const rawAttrName = content.slice(attrStart, cursor);
      const normAttrName = normalizeAttrName(rawAttrName, isJsx);

      while (cursor < len && /\s/.test(content[cursor])) {
        cursor++;
      }

      let attrVal = "";
      let isDynamic = false;
      let hasValue = false;

      if (content[cursor] === "=") {
        hasValue = true;
        cursor++;
        while (cursor < len && /\s/.test(content[cursor])) {
          cursor++;
        }
        const valChar = content[cursor];
        if (valChar === '"' || valChar === "'") {
          const q = valChar;
          cursor++;
          const vStart = cursor;
          while (cursor < len && content[cursor] !== q) {
            if (content[cursor] === "\\" && isJsx) {
              cursor += 2;
              continue;
            }
            cursor++;
          }
          attrVal = decodeBasicEntities(content.slice(vStart, cursor));
          if (content[cursor] === q) cursor++;
          if (/\$\{[^}]*\}/.test(attrVal)) {
            isDynamic = true;
          }
        } else if (isJsx && valChar === "{") {
          isDynamic = true;
          let braceDepth = 0;
          const vStart = cursor + 1;
          while (cursor < len) {
            const ch = content[cursor];
            if (ch === "'" || ch === '"' || ch === "`") {
              const q = ch;
              cursor++;
              while (cursor < len) {
                if (content[cursor] === "\\") {
                  cursor += 2;
                  continue;
                }
                if (content[cursor] === q) {
                  cursor++;
                  break;
                }
                cursor++;
              }
              continue;
            }
            if (ch === "{") braceDepth++;
            else if (ch === "}") {
              braceDepth--;
              if (braceDepth === 0) {
                const rawInner = content.slice(vStart, cursor).trim();
                // Unwrap literal string/number expressions like {"foo"} or {0}
                const strLit = /^(?:"([^"\\]*)"|'([^'\\]*)')$/.exec(rawInner);
                if (strLit) {
                  attrVal = strLit[1] ?? strLit[2] ?? "";
                  isDynamic = false;
                } else if (/^-?\d+(?:\.\d+)?$/.test(rawInner)) {
                  attrVal = rawInner;
                  isDynamic = false;
                } else {
                  attrVal = `{${rawInner}}`;
                }
                cursor++;
                break;
              }
            }
            cursor++;
          }
        } else {
          const vStart = cursor;
          while (cursor < len && !/[\s>]/.test(content[cursor])) {
            if (content[cursor] === "/" && content[cursor + 1] === ">") break;
            cursor++;
          }
          attrVal = content.slice(vStart, cursor);
        }
      }

      if (!attrs.has(normAttrName)) {
        attrs.set(normAttrName, {
          name: normAttrName,
          value: attrVal,
          isDynamic,
          hasValue,
        });
      }
    }

    if (!validTagClose) {
      if (stack.length > 1) {
        currentParent.directText += "<";
      }
      i++;
      continue;
    }

    const isVoid = !isJsx && VOID_HTML_TAGS.has(lowerTag);
    const isClosed = selfClosing || isVoid;
    const isInSvgDefs =
      currentParent.isInSvgDefs || lowerTag === "defs" || lowerTag === "symbol";

    const node                 = {
      tag: lowerTag,
      rawTag,
      line: pos.line,
      column: pos.column,
      attrs,
      hasDynamicSpread,
      children: [],
      parent: currentParent,
      directText: "",
      hasDynamicChildExpr: false,
      snippet: makeSnippet(content, i, cursor),
      isSelfClosing: isClosed,
      isInSvgDefs,
      isFragment: false,
    };

    if (stack.length < MAX_DOM_DEPTH) {
      currentParent.children.push(node);
      allElements.push(node);
    }

    if (lowerTag === "link") {
      const rel = attrs.get("rel")?.value.toLowerCase() ?? "";
      const href = attrs.get("href")?.value ?? "";
      if (rel.split(/\s+/).includes("stylesheet") && href) {
        stylesheetHrefs.push(href);
      }
    }

    i = cursor;

    // Handle raw text content inside <style> or <script> in HTML
    if (!isClosed && !isJsx && RAW_TEXT_HTML_TAGS.has(lowerTag)) {
      const closeNeedle = `</${lowerTag}`;
      const lowerContent = content.toLowerCase();
      const closeStart = lowerContent.indexOf(closeNeedle, i);
      const rawEnd = closeStart === -1 ? len : closeStart;
      const innerText = content.slice(i, rawEnd);
      if (lowerTag === "style" && innerText.trim().length > 0) {
        const stylePos = positionAtIndex(lineStarts, i);
        inlineStyles.push({ css: innerText, startLine: stylePos.line });
      }
      node.directText = innerText;
      if (closeStart !== -1) {
        const gt = content.indexOf(">", closeStart + closeNeedle.length);
        i = gt === -1 ? len : gt + 1;
      } else {
        i = len;
      }
      continue;
    }

    if (!isClosed && stack.length < MAX_DOM_DEPTH) {
      stack.push(node);
    }
  }

  const hasHtmlTag = allElements.some((el) => el.tag === "html");
  const hasBodyTag = allElements.some((el) => el.tag === "body");
  const hasHeadTag = allElements.some((el) => el.tag === "head");
  const isFullDocument = hasHtmlTag || (hasHeadTag && hasBodyTag);

  return {
    root,
    allElements,
    inlineStyles,
    stylesheetHrefs,
    isFullDocument,
    hasUseIdHook,
    hasFrameworkMetadata,
    truncated,
  };
}

export function getAttr(
  node                ,
  attrName        ,
)                     {
  return node.attrs.get(attrName.toLowerCase())?.value;
}

export function getAttrEntry(
  node                ,
  attrName        ,
)                           {
  return node.attrs.get(attrName.toLowerCase());
}

export function hasAttr(node                , attrName        )          {
  return node.attrs.has(attrName.toLowerCase());
}

export function getSubtreeText(node                )         {
  const parts           = [];
  const walk = (cur                )       => {
    const ariaHidden = getAttr(cur, "aria-hidden");
    if (ariaHidden === "true" || hasAttr(cur, "hidden")) {
      return;
    }
    if (cur.directText) {
      parts.push(cur.directText);
    }
    for (const child of cur.children) {
      walk(child);
    }
  };
  walk(node);
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export function buildNodeSelector(node                )         {
  const parts           = [];
  let cur                        = node;
  let steps = 0;
  while (cur && cur.tag !== "#document" && steps < 6) {
    if (!cur.isFragment) {
      let seg = cur.rawTag || cur.tag;
      const id = cur.attrs.get("id");
      if (id && !id.isDynamic && id.value) {
        seg += `#${id.value}`;
        parts.unshift(seg);
        break;
      }
      const cls = cur.attrs.get("class");
      if (cls && !cls.isDynamic && cls.value) {
        const firstClasses = cls.value
          .trim()
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2);
        if (firstClasses.length > 0) {
          seg += `.${firstClasses.join(".")}`;
        }
      }
      parts.unshift(seg);
      steps++;
    }
    cur = cur.parent;
  }
  return parts.join(" > ");
}

// Single-pass O(n) CSS parser
export function parseCssStylesheet(
  rawCss        ,
  startLineOffset         = 1,
  initialOrder         = 0,
)                   {
  const css =
    rawCss.length > MAX_PARSE_CHARS
      ? rawCss.slice(0, MAX_PARSE_CHARS).replace(/\r\n/g, "\n")
      : rawCss.replace(/\r\n/g, "\n");
  const lineStarts = computeLineStarts(css);

  const rules                  = [];
  const rootCustomProperties = new Map                ();
  let hasReducedMotionQuery = false;
  let hasKeyframesOrAnimation = false;
  let orderCounter = initialOrder;

  const parseBlock = (
    startIdx        ,
    endIdx        ,
    mediaQuery        ,
  )       => {
    let i = startIdx;
    while (i < endIdx) {
      // Skip whitespace & comments
      while (i < endIdx) {
        if (/\s/.test(css[i])) {
          i++;
          continue;
        }
        if (css[i] === "/" && css[i + 1] === "*") {
          const close = css.indexOf("*/", i + 2);
          i = close === -1 || close + 2 > endIdx ? endIdx : close + 2;
          continue;
        }
        break;
      }
      if (i >= endIdx) break;

      const headerStart = i;
      let braceOpen = -1;
      let semi = -1;
      let parenDepth = 0;
      let inSingle = false;
      let inDouble = false;

      while (i < endIdx) {
        const ch = css[i];
        if (ch === "/" && css[i + 1] === "*" && !inSingle && !inDouble) {
          const close = css.indexOf("*/", i + 2);
          i = close === -1 || close + 2 > endIdx ? endIdx : close + 2;
          continue;
        }
        if (inSingle) {
          if (ch === "\\" && i + 1 < endIdx) i += 2;
          else {
            if (ch === "'") inSingle = false;
            i++;
          }
          continue;
        }
        if (inDouble) {
          if (ch === "\\" && i + 1 < endIdx) i += 2;
          else {
            if (ch === '"') inDouble = false;
            i++;
          }
          continue;
        }
        if (ch === "'") inSingle = true;
        else if (ch === '"') inDouble = true;
        else if (ch === "(") parenDepth++;
        else if (ch === ")" && parenDepth > 0) parenDepth--;
        else if (ch === "{" && parenDepth === 0) {
          braceOpen = i;
          break;
        } else if (ch === ";" && parenDepth === 0) {
          semi = i;
          break;
        }
        i++;
      }

      if (semi !== -1) {
        i = semi + 1;
        continue;
      }
      if (braceOpen === -1) break;

      // Find matching closing brace
      let braceDepth = 1;
      let j = braceOpen + 1;
      inSingle = false;
      inDouble = false;
      while (j < endIdx && braceDepth > 0) {
        const ch = css[j];
        if (ch === "/" && css[j + 1] === "*" && !inSingle && !inDouble) {
          const close = css.indexOf("*/", j + 2);
          j = close === -1 || close + 2 > endIdx ? endIdx : close + 2;
          continue;
        }
        if (inSingle) {
          if (ch === "\\" && j + 1 < endIdx) j += 2;
          else {
            if (ch === "'") inSingle = false;
            j++;
          }
          continue;
        }
        if (inDouble) {
          if (ch === "\\" && j + 1 < endIdx) j += 2;
          else {
            if (ch === '"') inDouble = false;
            j++;
          }
          continue;
        }
        if (ch === "'") inSingle = true;
        else if (ch === '"') inDouble = true;
        else if (ch === "{") braceDepth++;
        else if (ch === "}") braceDepth--;
        j++;
      }

      const blockEnd = braceDepth === 0 ? j - 1 : endIdx;
      const rawPrelude = css
        .slice(headerStart, braceOpen)
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .trim();
      const preludeLine =
        positionAtIndex(lineStarts, headerStart).line + startLineOffset - 1;

      if (rawPrelude.startsWith("@")) {
        const lowerPrelude = rawPrelude.toLowerCase();
        if (lowerPrelude.startsWith("@keyframes") || lowerPrelude.startsWith("@-webkit-keyframes")) {
          hasKeyframesOrAnimation = true;
        } else if (lowerPrelude.startsWith("@media")) {
          const mq = rawPrelude.slice(6).trim();
          if (/prefers-reduced-motion\s*:\s*reduce/i.test(mq)) {
            hasReducedMotionQuery = true;
          }
          const combinedMq = mediaQuery ? `${mediaQuery} and ${mq}` : mq;
          parseBlock(braceOpen + 1, blockEnd, combinedMq);
        } else if (
          lowerPrelude.startsWith("@supports") ||
          lowerPrelude.startsWith("@layer")
        ) {
          parseBlock(braceOpen + 1, blockEnd, mediaQuery);
        }
        i = j;
        continue;
      }

      // Parse declarations
      const bodyStr = css
        .slice(braceOpen + 1, blockEnd)
        .replace(/\/\*[\s\S]*?\*\//g, "");
      const declarations = parseCssDeclarations(bodyStr);

      if (
        declarations.has("animation") ||
        declarations.has("animation-name") ||
        declarations.get("scroll-behavior") === "smooth"
      ) {
        hasKeyframesOrAnimation = true;
      }

      const selectors = splitTopLevelCssList(rawPrelude);
      const isReducedMotionMedia = /prefers-reduced-motion\s*:\s*reduce/i.test(
        mediaQuery,
      );
      const isDarkMedia = /prefers-color-scheme\s*:\s*dark/i.test(mediaQuery);
      const isDarkSelector = selectors.some((s) =>
        /\[data-theme\s*=\s*["']?dark["']?\]/i.test(s),
      );
      const isDarkThemeRule = isDarkMedia || isDarkSelector;

      const hasFocusVisiblePseudo = selectors.some((s) =>
        /:focus-visible\b/i.test(s),
      );
      const hasFocusPseudo = selectors.some((s) =>
        /:focus\b(?!-within)/i.test(s),
      );

      // Extract :root custom properties (default light theme)
      if (!isDarkThemeRule && !mediaQuery) {
        const isRootRule = selectors.some(
          (s) => s.trim() === ":root" || s.trim() === "html" || s.trim() === "body",
        );
        if (isRootRule) {
          for (const [prop, val] of declarations.entries()) {
            if (prop.startsWith("--")) {
              rootCustomProperties.set(prop, val);
            }
          }
        }
      }

      if (declarations.size > 0 && selectors.length > 0) {
        rules.push({
          selectorRaw: rawPrelude,
          selectors,
          declarations,
          line: preludeLine,
          mediaQuery,
          hasReducedMotionMedia: isReducedMotionMedia,
          isDarkThemeRule,
          hasFocusPseudo,
          hasFocusVisiblePseudo,
          order: orderCounter++,
        });
      }

      i = j;
    }
  };

  parseBlock(0, css.length, "");

  return {
    rules,
    rootCustomProperties,
    hasReducedMotionQuery,
    hasKeyframesOrAnimation,
  };
}

function parseCssDeclarations(body        )                      {
  const decls = new Map                ();
  const parts           = [];
  let parenDepth = 0;
  let inSingle = false;
  let inDouble = false;
  let start = 0;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inSingle) {
      if (ch === "\\" && i + 1 < body.length) i++;
      else if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === "\\" && i + 1 < body.length) i++;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === "'") inSingle = true;
    else if (ch === '"') inDouble = true;
    else if (ch === "(") parenDepth++;
    else if (ch === ")" && parenDepth > 0) parenDepth--;
    else if (ch === ";" && parenDepth === 0) {
      parts.push(body.slice(start, i));
      start = i + 1;
    }
  }
  if (start < body.length) {
    parts.push(body.slice(start));
  }

  for (const part of parts) {
    const colon = part.indexOf(":");
    if (colon === -1) continue;
    const rawProp = part.slice(0, colon).trim();
    const prop = rawProp.startsWith("--") ? rawProp : rawProp.toLowerCase();
    const val = part.slice(colon + 1).trim();
    if (prop && val) {
      decls.set(prop, val);
    }
  }
  return decls;
}

export function splitTopLevelCssList(selectorText        )           {
  const result           = [];
  let parenDepth = 0;
  let bracketDepth = 0;
  let inSingle = false;
  let inDouble = false;
  let start = 0;

  for (let i = 0; i < selectorText.length; i++) {
    const ch = selectorText[i];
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
    else if (ch === "[") bracketDepth++;
    else if (ch === "]" && bracketDepth > 0) bracketDepth--;
    else if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      const item = selectorText.slice(start, i).trim();
      if (item) result.push(item);
      start = i + 1;
    }
  }
  const tail = selectorText.slice(start).trim();
  if (tail) result.push(tail);
  return result;
}

export function compareSpecificity(
  left                ,
  right                ,
)         {
  if (left.a !== right.a) return left.a - right.a;
  if (left.b !== right.b) return left.b - right.b;
  return left.c - right.c;
}

function addSpecificity(
  target                ,
  delta                ,
)       {
  target.a += delta.a;
  target.b += delta.b;
  target.c += delta.c;
}

function tokenizeComplexSelector(
  selector        ,
)                                                      {
  const tokens                                                      = [];
  let i = 0;
  const len = selector.length;

  while (i < len) {
    while (i < len && /\s/.test(selector[i])) i++;
    if (i >= len) break;

    if (selector[i] === ">" || selector[i] === "+" || selector[i] === "~") {
      tokens.push({ type: "comb", value: selector[i] });
      i++;
      continue;
    }

    const start = i;
    let parenDepth = 0;
    let bracketDepth = 0;
    let inSingle = false;
    let inDouble = false;

    while (i < len) {
      const ch = selector[i];
      if (inSingle) {
        if (ch === "'") inSingle = false;
        i++;
        continue;
      }
      if (inDouble) {
        if (ch === '"') inDouble = false;
        i++;
        continue;
      }
      if (ch === "'") inSingle = true;
      else if (ch === '"') inDouble = true;
      else if (ch === "(") parenDepth++;
      else if (ch === ")" && parenDepth > 0) parenDepth--;
      else if (ch === "[") bracketDepth++;
      else if (ch === "]" && bracketDepth > 0) bracketDepth--;
      else if (
        parenDepth === 0 &&
        bracketDepth === 0 &&
        (/\s/.test(ch) || ch === ">" || ch === "+" || ch === "~")
      ) {
        break;
      }
      i++;
    }

    const compound = selector.slice(start, i).trim();
    if (compound) {
      if (
        tokens.length > 0 &&
        tokens[tokens.length - 1].type === "compound"
      ) {
        tokens.push({ type: "comb", value: " " });
      }
      tokens.push({ type: "compound", value: compound });
    }
  }

  return tokens;
}

function matchAttributeSelector(node                , expr        )          {
  const eqIdx = expr.indexOf("=");
  if (eqIdx === -1) {
    return hasAttr(node, expr.trim());
  }

  let op = "=";
  let nameEnd = eqIdx;
  const pre = expr[eqIdx - 1];
  if (pre === "~" || pre === "^" || pre === "$" || pre === "*" || pre === "|") {
    op = pre + "=";
    nameEnd = eqIdx - 1;
  }

  const attrName = expr.slice(0, nameEnd).trim();
  let expected = expr.slice(eqIdx + 1).trim();
  let caseInsensitive = false;
  if (/\s+i$/i.test(expected)) {
    caseInsensitive = true;
    expected = expected.slice(0, -1).trim();
  }
  if (
    (expected.startsWith('"') && expected.endsWith('"')) ||
    (expected.startsWith("'") && expected.endsWith("'"))
  ) {
    expected = expected.slice(1, -1);
  }

  const actualRaw = getAttr(node, attrName);
  if (actualRaw === undefined) return false;
  const actual = caseInsensitive ? actualRaw.toLowerCase() : actualRaw;
  const target = caseInsensitive ? expected.toLowerCase() : expected;

  if (op === "=") return actual === target;
  if (op === "~=") return target.length > 0 && actual.split(/\s+/).includes(target);
  if (op === "^=") return target.length > 0 && actual.startsWith(target);
  if (op === "$=") return target.length > 0 && actual.endsWith(target);
  if (op === "*=") return target.length > 0 && actual.includes(target);
  if (op === "|=") return actual === target || actual.startsWith(`${target}-`);
  return false;
}

function matchCompoundSelector(
  node                ,
  compound        ,
  ignorePseudoFocus         ,
)                                                    {
  const spec                 = { a: 0, b: 0, c: 0 };
  if (node.tag.startsWith("#")) {
    return { matched: false, specificity: spec };
  }

  let i = 0;
  const len = compound.length;

  while (i < len) {
    const ch = compound[i];
    if (ch === "*") {
      i++;
      continue;
    }
    if (ch === "#") {
      i++;
      const start = i;
      while (i < len && !/[.#:[\s]/.test(compound[i])) i++;
      const id = compound.slice(start, i);
      spec.a += 1;
      if (getAttr(node, "id") !== id) {
        return { matched: false, specificity: spec };
      }
      continue;
    }
    if (ch === ".") {
      i++;
      const start = i;
      while (i < len && !/[.#:[\s]/.test(compound[i])) i++;
      const cls = compound.slice(start, i);
      spec.b += 1;
      const classes = (getAttr(node, "class") ?? "").split(/\s+/).filter(Boolean);
      if (!classes.includes(cls)) {
        return { matched: false, specificity: spec };
      }
      continue;
    }
    if (ch === "[") {
      i++;
      const start = i;
      let inSingle = false;
      let inDouble = false;
      while (i < len) {
        const c = compound[i];
        if (inSingle) {
          if (c === "'") inSingle = false;
        } else if (inDouble) {
          if (c === '"') inDouble = false;
        } else if (c === "'") inSingle = true;
        else if (c === '"') inDouble = true;
        else if (c === "]") break;
        i++;
      }
      const attrExpr = compound.slice(start, i);
      if (compound[i] === "]") i++;
      spec.b += 1;
      if (!matchAttributeSelector(node, attrExpr)) {
        return { matched: false, specificity: spec };
      }
      continue;
    }
    if (ch === ":") {
      // Pseudo-element ::before / ::after doesn't match element itself
      if (compound[i + 1] === ":") {
        return { matched: false, specificity: spec };
      }
      i++;
      const start = i;
      while (i < len && !/[(.#:[]/.test(compound[i])) i++;
      const pseudoName = compound.slice(start, i).toLowerCase();
      let pseudoArg = "";
      if (compound[i] === "(") {
        let pDepth = 1;
        i++;
        const argStart = i;
        while (i < len && pDepth > 0) {
          if (compound[i] === "(") pDepth++;
          else if (compound[i] === ")") pDepth--;
          i++;
        }
        pseudoArg = compound.slice(argStart, pDepth === 0 ? i - 1 : i).trim();
      }

      if (pseudoName === "root") {
        spec.b += 1;
        if (node.tag !== "html") return { matched: false, specificity: spec };
      } else if (pseudoName === "is" || pseudoName === "where") {
        const args = splitTopLevelCssList(pseudoArg);
        let bestSpec                        = null;
        for (const subSel of args) {
          const res = matchComplexSelector(node, subSel, ignorePseudoFocus);
          if (res) {
            if (!bestSpec || compareSpecificity(res, bestSpec) > 0) {
              bestSpec = res;
            }
          }
        }
        if (!bestSpec) return { matched: false, specificity: spec };
        if (pseudoName === "is") addSpecificity(spec, bestSpec);
      } else if (pseudoName === "not") {
        spec.b += 0;
        const args = splitTopLevelCssList(pseudoArg);
        let maxArgSpec                 = { a: 0, b: 0, c: 0 };
        for (const subSel of args) {
          const res = matchComplexSelector(node, subSel, ignorePseudoFocus);
          if (res) {
            return { matched: false, specificity: spec };
          }
          const argTokens = tokenizeComplexSelector(subSel);
          for (const t of argTokens) {
            if (t.type === "compound") {
              const dummySpec = estimateCompoundSpecificity(t.value);
              if (compareSpecificity(dummySpec, maxArgSpec) > 0) {
                maxArgSpec = dummySpec;
              }
            }
          }
        }
        addSpecificity(spec, maxArgSpec);
      } else if (pseudoName === "first-child") {
        spec.b += 1;
        const siblings = node.parent?.children ?? [];
        if (siblings[0] !== node) return { matched: false, specificity: spec };
      } else if (pseudoName === "last-child") {
        spec.b += 1;
        const siblings = node.parent?.children ?? [];
        if (siblings[siblings.length - 1] !== node) return { matched: false, specificity: spec };
      } else if (pseudoName === "checked") {
        spec.b += 1;
        if (!hasAttr(node, "checked")) return { matched: false, specificity: spec };
      } else if (pseudoName === "disabled") {
        spec.b += 1;
        if (!hasAttr(node, "disabled")) return { matched: false, specificity: spec };
      } else if (
        ignorePseudoFocus &&
        (pseudoName === "focus" ||
          pseudoName === "focus-visible" ||
          pseudoName === "hover" ||
          pseudoName === "active" ||
          pseudoName === "focus-within")
      ) {
        spec.b += 1;
        // Not active in static rest state unless caller specifically evaluates focus
        return { matched: false, specificity: spec };
      } else if (
        pseudoName === "focus" ||
        pseudoName === "focus-visible" ||
        pseudoName === "hover" ||
        pseudoName === "active" ||
        pseudoName === "focus-within"
      ) {
        spec.b += 1;
      } else {
        spec.b += 1;
        return { matched: false, specificity: spec };
      }
      continue;
    }

    // Tag name
    const start = i;
    while (i < len && !/[.#:[\s]/.test(compound[i])) i++;
    const tagSel = compound.slice(start, i).toLowerCase();
    spec.c += 1;
    if (node.tag !== tagSel) {
      return { matched: false, specificity: spec };
    }
  }

  return { matched: true, specificity: spec };
}

function estimateCompoundSpecificity(compound        )                 {
  const spec                 = { a: 0, b: 0, c: 0 };
  let i = 0;
  while (i < compound.length) {
    const ch = compound[i];
    if (ch === "#") {
      spec.a++;
      i++;
      while (i < compound.length && !/[.#:[]/.test(compound[i])) i++;
    } else if (ch === "." || ch === "[") {
      spec.b++;
      i++;
      while (i < compound.length && !/[.#:\]]/.test(compound[i])) i++;
      if (compound[i] === "]") i++;
    } else if (ch === ":") {
      spec.b++;
      i++;
      while (i < compound.length && !/[.#:[(]/.test(compound[i])) i++;
      if (compound[i] === "(") {
        let d = 1;
        i++;
        while (i < compound.length && d > 0) {
          if (compound[i] === "(") d++;
          else if (compound[i] === ")") d--;
          i++;
        }
      }
    } else if (ch === "*") {
      i++;
    } else {
      spec.c++;
      while (i < compound.length && !/[.#:[]/.test(compound[i])) i++;
    }
  }
  return spec;
}

export function matchComplexSelector(
  node                ,
  selector        ,
  ignorePseudoFocus          = true,
)                        {
  const tokens = tokenizeComplexSelector(selector);
  if (tokens.length === 0) return null;

  const last = tokens[tokens.length - 1];
  if (last.type !== "compound") return null;

  const headRes = matchCompoundSelector(node, last.value, ignorePseudoFocus);
  if (!headRes.matched) return null;

  const totalSpec                 = { ...headRes.specificity };

  let curNode                        = node;
  let idx = tokens.length - 2;

  while (idx >= 1) {
    const comb = tokens[idx];
    const prevComp = tokens[idx - 1];
    if (comb.type !== "comb" || prevComp.type !== "compound") return null;

    if (comb.value === ">") {
      const parent                        = curNode?.parent ?? null;
      if (!parent || parent.tag.startsWith("#")) return null;
      const res = matchCompoundSelector(parent, prevComp.value, ignorePseudoFocus);
      if (!res.matched) return null;
      addSpecificity(totalSpec, res.specificity);
      curNode = parent;
    } else if (comb.value === " ") {
      let anc                        = curNode?.parent ?? null;
      let found                        = null;
      while (anc && !anc.tag.startsWith("#")) {
        const res = matchCompoundSelector(anc, prevComp.value, ignorePseudoFocus);
        if (res.matched) {
          addSpecificity(totalSpec, res.specificity);
          found = anc;
          break;
        }
        anc = anc.parent;
      }
      if (!found) return null;
      curNode = found;
    } else if (comb.value === "+" || comb.value === "~") {
      const siblings = curNode?.parent?.children ?? [];
      const curPos = curNode ? siblings.indexOf(curNode) : -1;
      if (curPos <= 0) return null;
      if (comb.value === "+") {
        const prevSib = siblings[curPos - 1];
        const res = matchCompoundSelector(prevSib, prevComp.value, ignorePseudoFocus);
        if (!res.matched) return null;
        addSpecificity(totalSpec, res.specificity);
        curNode = prevSib;
      } else {
        let found                        = null;
        for (let s = curPos - 1; s >= 0; s--) {
          const res = matchCompoundSelector(siblings[s], prevComp.value, ignorePseudoFocus);
          if (res.matched) {
            addSpecificity(totalSpec, res.specificity);
            found = siblings[s];
            break;
          }
        }
        if (!found) return null;
        curNode = found;
      }
    }
    idx -= 2;
  }

  return totalSpec;
}
