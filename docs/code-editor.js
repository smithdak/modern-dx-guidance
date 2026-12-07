/* Synchronized line-numbered code editor with finding markers and click-to-jump line highlight */
import { el, scrollBehavior } from "./syntax.js";

const LINE_HEIGHT_PX = 21;
const PAD_BLOCK_PX = 14;
const SEV_RANK = { error: 3, warning: 2, note: 1 };

export function createCodeEditor({
  id,
  ariaLabel,
  placeholder = "",
  initialValue = "",
  minLines = 16,
  extraClass = "",
  onInput,
}) {
  const gutterInner = el("div", "editor-gutter-inner");
  const gutterEl = el("div", "editor-gutter", [gutterInner], { "aria-hidden": "true" });

  const highlightBand = el("div", "editor-highlight-band", "", { "aria-hidden": "true" });
  const textarea = el("textarea", `code-editor ${extraClass}`.trim(), "", {
    id,
    spellcheck: "false",
    wrap: "off",
    placeholder,
    "aria-label": ariaLabel,
  });
  textarea.value = initialValue;

  const stageEl = el("div", "editor-stage", [highlightBand, textarea]);
  const shellEl = el("div", "editor-shell", [gutterEl, stageEl]);

  let currentLineCount = 0;
  let activeLine = 0;
  let activeSeverity = "accent";
  let markerMap = new Map();

  function ensureGutterLines(count) {
    const target = Math.max(minLines, count);
    if (target === currentLineCount) return;
    if (target > currentLineCount) {
      const frag = document.createDocumentFragment();
      for (let i = currentLineCount + 1; i <= target; i++) {
        frag.appendChild(el("span", "editor-ln", String(i)));
      }
      gutterInner.appendChild(frag);
    } else {
      while (gutterInner.childElementCount > target && gutterInner.lastElementChild) {
        gutterInner.lastElementChild.remove();
      }
    }
    currentLineCount = target;
  }

  function applyGutterMarks() {
    const children = gutterInner.children;
    for (let i = 0; i < children.length; i++) {
      const ln = i + 1;
      const node = children[i];
      const sev = markerMap.get(ln);
      if (sev) node.dataset.sev = sev;
      else delete node.dataset.sev;
      if (ln === activeLine) node.dataset.active = "true";
      else delete node.dataset.active;
    }
  }

  function updateHighlightPosition() {
    if (activeLine < 1) {
      highlightBand.hidden = true;
      return;
    }
    const y = PAD_BLOCK_PX + (activeLine - 1) * LINE_HEIGHT_PX - textarea.scrollTop;
    highlightBand.hidden = false;
    highlightBand.dataset.sev = activeSeverity;
    highlightBand.style.transform = `translate3d(0, ${y}px, 0)`;
  }

  function syncScroll() {
    gutterInner.style.transform = `translate3d(0, ${-textarea.scrollTop}px, 0)`;
    updateHighlightPosition();
  }

  function syncLines() {
    const lines = (textarea.value || "").split("\n").length;
    ensureGutterLines(lines);
    applyGutterMarks();
    syncScroll();
  }

  textarea.addEventListener("scroll", syncScroll, { passive: true });
  textarea.addEventListener("input", () => {
    if (activeLine > 0) {
      activeLine = 0;
      highlightBand.hidden = true;
    }
    syncLines();
    onInput?.(textarea.value);
  });

  syncLines();

  return {
    root: shellEl,
    textarea,
    getValue() {
      return textarea.value;
    },
    setValue(text) {
      textarea.value = text || "";
      activeLine = 0;
      highlightBand.hidden = true;
      syncLines();
    },
    getLineCount() {
      return (textarea.value || "").split("\n").length;
    },
    setMarkers(findings) {
      const next = new Map();
      for (const f of findings || []) {
        const ln = Number(f.line) || 1;
        const sev = f.severity || "warning";
        const prev = next.get(ln);
        if (!prev || (SEV_RANK[sev] || 0) > (SEV_RANK[prev] || 0)) {
          next.set(ln, sev);
        }
      }
      markerMap = next;
      applyGutterMarks();
    },
    highlightLine(lineNumber, severity = "accent") {
      const lines = (textarea.value || "").split("\n");
      const clamped = Math.max(1, Math.min(lines.length, Number(lineNumber) || 1));
      activeLine = clamped;
      activeSeverity = severity || "accent";

      // Move caret to start of the target line
      let offset = 0;
      for (let i = 0; i < clamped - 1; i++) {
        offset += lines[i].length + 1;
      }
      const lineTop = PAD_BLOCK_PX + (clamped - 1) * LINE_HEIGHT_PX;
      const desiredScroll = Math.max(0, lineTop - Math.max(60, textarea.clientHeight * 0.32));
      textarea.scrollTo({ top: desiredScroll, behavior: scrollBehavior() });
      textarea.focus({ preventScroll: true });
      textarea.setSelectionRange(offset, offset + lines[clamped - 1].length);

      applyGutterMarks();
      syncScroll();
      shellEl.scrollIntoView({ behavior: scrollBehavior(), block: "nearest" });
    },
    clearHighlight() {
      activeLine = 0;
      highlightBand.hidden = true;
      applyGutterMarks();
    },
    focus() {
      textarea.focus();
    },
    syncScroll,
  };
}
