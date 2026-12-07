                                           
                                                                                     
                                                   
                                                        
                                                

                                     
                 
                    
                        
                   
                           
                         
                          
                            
                  
                  
                      
                   
                   
 

                              
               
               
                  
                    
                 
                    
                   
                           
                         
                             
                          
                  
                  
                  
                      
                   
                   
 

const GUIDE_ID = "wcag-accessibility-engineering";

export const WCAG_RULES                                = [
  // Perceivable (7 rules)
  {
    ruleId: "wcag-img-alt",
    criterion: "1.1.1",
    criterionName: "Non-text Content",
    level: "A",
    principle: "perceivable",
    severity: "error",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Image or graphical control is missing a valid text alternative (alt, aria-label, or aria-labelledby) or uses a raw filename as alt text.",
    remediation:
      "Add descriptive alt text conveying the image purpose, or use alt=\"\" for purely decorative images.",
    keepWhen:
      "Visible <img>, <input type=\"image\">, or [role=\"img\"] missing alt/accessible name, broken image (naturalWidth === 0), or filename-like alt text.",
    dropWhen:
      "Decorative images marked with alt=\"\" (on <img>), role=\"presentation\"/\"none\", or hidden/aria-hidden=\"true\" subtrees.",
  },
  {
    ruleId: "wcag-svg-accessible-name",
    criterion: "1.1.1",
    criterionName: "Non-text Content",
    level: "A",
    principle: "perceivable",
    severity: "warning",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Non-hidden inline <svg> lacks an accessible name (<title>, aria-label, or aria-labelledby).",
    remediation:
      "Add aria-hidden=\"true\" if the SVG is decorative, or add role=\"img\" with a <title> or aria-label.",
    keepWhen:
      "Inline <svg> exposed to assistive technology without <title>, aria-label, or aria-labelledby.",
    dropWhen:
      "SVG or ancestor has aria-hidden=\"true\", role=\"presentation\"/\"none\", is inside <defs>/<symbol>, or is inside a hidden subtree.",
  },
  {
    ruleId: "wcag-media-captions",
    criterion: "1.2.2",
    criterionName: "Captions (Prerecorded)",
    level: "A",
    principle: "perceivable",
    severity: "warning",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "<video> element is missing a <track kind=\"captions\"> or <track kind=\"subtitles\"> track for spoken audio.",
    remediation:
      "Add a WebVTT captions track (<track kind=\"captions\" src=\"...\" srclang=\"en\" label=\"English\">) or mark silent background video muted and aria-hidden=\"true\".",
    keepWhen:
      "Prerecorded <video> content lacking captions or subtitles <track>.",
    dropWhen:
      "Muted decorative background video marked with muted and aria-hidden=\"true\".",
  },
  {
    ruleId: "wcag-color-contrast",
    criterion: "1.4.3",
    criterionName: "Contrast (Minimum)",
    level: "AA",
    principle: "perceivable",
    severity: "error",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Text foreground/background color pair falls below the required WCAG contrast ratio (4.5:1 normal, 3.0:1 large text at AA; 7.0:1 / 4.5:1 at AAA).",
    remediation:
      "Darken foreground text or lighten/adjust background surface until contrast meets >= 4.5:1 (or >= 3.0:1 for >= 24px / >= 18.66px bold).",
    keepWhen:
      "Visible text element or CSS rule whose resolved foreground and composited background contrast ratio is below threshold.",
    dropWhen:
      "Elements inside display: none, visibility: hidden, [hidden], [inert], or visually-hidden .sr-only regions.",
  },
  {
    ruleId: "wcag-non-text-contrast",
    criterion: "1.4.11",
    criterionName: "Non-text Contrast",
    level: "AA",
    principle: "perceivable",
    severity: "warning",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Interactive UI control border or surface contrast against adjacent background is below 3.0:1.",
    remediation:
      "Increase border or control fill contrast to at least 3.0:1 against the adjacent surface so control boundaries remain discernible.",
    keepWhen:
      "Visible form inputs, checkboxes, selects, textareas, or boundary-dependent buttons with explicit border/background < 3.0:1 against surrounding surface.",
    dropWhen:
      "Disabled or hidden controls, or text-only links/buttons without boundary reliance.",
  },
  {
    ruleId: "wcag-text-spacing-zoom",
    criterion: "1.4.4",
    criterionName: "Resize Text & Reflow",
    level: "AA",
    principle: "perceivable",
    severity: "error",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Page restricts pinch-to-zoom, clips text in fixed-height overflow: hidden boxes, uses sub-10px body text, or overflows horizontally.",
    remediation:
      "Remove user-scalable=no and maximum-scale=1 from viewport meta, avoid fixed-height overflow: hidden on text blocks, and prevent horizontal overflow.",
    keepWhen:
      "Viewport meta disables zoom, CSS clips text or sets tiny font-size < 10px, or rendered viewport has horizontal scrollWidth > innerWidth.",
    dropWhen:
      "Icon-only containers, decorative dots, or deliberately scrollable horizontal strips (overflow-x: auto).",
  },
  {
    ruleId: "wcag-autoplay-audio",
    criterion: "1.4.2",
    criterionName: "Audio Control",
    level: "A",
    principle: "perceivable",
    severity: "error",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Media element autoplays audio without muted or user-accessible pause/volume controls.",
    remediation:
      "Remove autoplay, add muted, or provide visible playback controls so users can pause or mute audio immediately.",
    keepWhen:
      "<audio autoplay> or <video autoplay> without muted and without controls.",
    dropWhen:
      "<video autoplay muted> or media without autoplay.",
  },

  // Operable (7 rules)
  {
    ruleId: "wcag-keyboard-interactive",
    criterion: "2.1.1",
    criterionName: "Keyboard",
    level: "A",
    principle: "operable",
    severity: "error",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Non-semantic clickable element or href-less <a> lacks keyboard focusability, interactive role, or keyboard event handler.",
    remediation:
      "Use a native <button type=\"button\"> or <a href=\"...\">, or add role=\"button\", tabindex=\"0\", and Enter/Space onKeyDown support.",
    keepWhen:
      "<div>, <span>, <li>, <td>, <img>, or <svg> with click handler missing role/tabindex/keyboard handler, or <a> with click handler missing href and role.",
    dropWhen:
      "Native <button>, <a href>, <input>, or elements with interactive role + tabindex >= 0 + keyboard handler, or disabled/hidden elements.",
  },
  {
    ruleId: "wcag-positive-tabindex",
    criterion: "2.4.3",
    criterionName: "Focus Order",
    level: "A",
    principle: "operable",
    severity: "warning",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Positive tabindex (> 0) overrides natural DOM focus order and disorients keyboard users.",
    remediation:
      "Remove positive tabindex values, reorder the DOM to match visual sequence, and use only tabindex=\"0\" or tabindex=\"-1\".",
    keepWhen:
      "Any element declaring a numeric tabindex greater than 0.",
    dropWhen:
      "tabindex=\"0\", tabindex=\"-1\", or dynamic JSX expressions.",
  },
  {
    ruleId: "wcag-bypass-blocks",
    criterion: "2.4.1",
    criterionName: "Bypass Blocks",
    level: "A",
    principle: "operable",
    severity: "warning",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Full document lacks a skip navigation link (<a href=\"#...\">) or <main> / [role=\"main\"] landmark to bypass repeated header/nav blocks.",
    remediation:
      "Add a skip-to-content link as the first focusable element in <body> pointing to <main id=\"main\">.",
    keepWhen:
      "Full HTML document missing both a skip link and <main> landmark, or containing <nav>/<header> navigation links without a skip link.",
    dropWhen:
      "HTML partials/fragments without <body> or documents containing a valid skip link and <main> landmark.",
  },
  {
    ruleId: "wcag-document-title-lang",
    criterion: "2.4.2",
    criterionName: "Page Titled & Language of Page",
    level: "A",
    principle: "operable",
    severity: "error",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Full document is missing a valid <html lang=\"...\"> attribute (SC 3.1.1) or non-empty <title> element (SC 2.4.2).",
    remediation:
      "Set a valid BCP-47 language code on <html lang=\"en\"> and provide a unique, descriptive <title> in <head>.",
    keepWhen:
      "Document with <html> missing lang attribute or full <head> missing non-empty <title>.",
    dropWhen:
      "Component partials without <html>, or Next.js/framework metadata exports handling <title> dynamically.",
  },
  {
    ruleId: "wcag-focus-visible-suppressed",
    criterion: "2.4.7",
    criterionName: "Focus Visible",
    level: "AA",
    principle: "operable",
    severity: "error",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Focus indicator is suppressed (outline: none / 0) without an equivalent :focus-visible outline, box-shadow, or border replacement.",
    remediation:
      "Restore a >= 2px high-contrast :focus-visible outline or box-shadow ring on all interactive controls.",
    keepWhen:
      "CSS suppresses outline on :focus/:focus-visible or interactive selectors without replacement box-shadow/border or active :focus-visible indicator.",
    dropWhen:
      "Programmatic focus containers (tabindex=\"-1\") or :focus rules paired with an unoverridden :focus-visible indicator.",
  },
  {
    ruleId: "wcag-target-size-minimum",
    criterion: "2.5.8",
    criterionName: "Target Size (Minimum)",
    level: "AA",
    principle: "operable",
    severity: "warning",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Interactive control target size is smaller than the WCAG 2.2 minimum of 24x24 CSS pixels.",
    remediation:
      "Increase width/height or padding of the interactive target (or wrap checkbox/radio in a larger <label>) to at least 24x24 CSS px.",
    keepWhen:
      "Visible standalone interactive control with explicit CSS or rendered bounding box < 24x24 CSS px.",
    dropWhen:
      "Inline prose links inside <p>/<li>/<dd>/<dt>/<blockquote>/<td>, checkbox/radio controls whose enclosing/associated <label> >= 24x24, or hidden subtrees.",
  },
  {
    ruleId: "wcag-reduced-motion-guard",
    criterion: "2.3.3",
    criterionName: "Animation from Interactions",
    level: "AAA",
    principle: "operable",
    severity: "note",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Stylesheet defines animations, @keyframes, or smooth scrolling without a @media (prefers-reduced-motion: reduce) guard.",
    remediation:
      "Add a @media (prefers-reduced-motion: reduce) rule disabling or reducing animations and setting scroll-behavior: auto.",
    keepWhen:
      "CSS file or rendered document uses @keyframes, animation, or scroll-behavior: smooth without prefers-reduced-motion: reduce.",
    dropWhen:
      "Stylesheet includes @media (prefers-reduced-motion: reduce).",
  },

  // Understandable (4 rules)
  {
    ruleId: "wcag-form-labels",
    criterion: "3.3.2",
    criterionName: "Labels or Instructions",
    level: "A",
    principle: "understandable",
    severity: "error",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Form control (<input>, <select>, <textarea>) lacks a programmatic label (<label for>, enclosing <label>, aria-label, aria-labelledby, or title).",
    remediation:
      "Associate a visible <label for=\"...\"> (htmlFor in JSX) or wrap the control in <label>; placeholder alone is not an accessible label.",
    keepWhen:
      "Visible form input/select/textarea lacking <label for/htmlFor>, ancestor <label>, aria-label, aria-labelledby, or title.",
    dropWhen:
      "input[type=\"hidden\"|\"submit\"|\"reset\"|\"button\"|\"image\"], hidden/aria-hidden subtrees, or JSX props spread.",
  },
  {
    ruleId: "wcag-heading-hierarchy",
    criterion: "1.3.1",
    criterionName: "Headings and Labels",
    level: "A",
    principle: "understandable",
    severity: "warning",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Heading hierarchy skips a level (e.g. h1 to h3), contains an empty heading, or full document lacks a single visible <h1>.",
    remediation:
      "Maintain sequential heading levels (h1 -> h2 -> h3), ensure every heading has non-empty text, and keep one primary <h1> per page.",
    keepWhen:
      "Visible headings skip a level, have empty text, or full document has 0 or > 1 visible <h1> elements.",
    dropWhen:
      "Headings inside hidden subtrees or dynamic JSX headings.",
  },
  {
    ruleId: "wcag-link-button-name",
    criterion: "4.1.2",
    criterionName: "Link Purpose & Button Name",
    level: "A",
    principle: "understandable",
    severity: "error",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Button or link has an empty accessible name, uses generic non-descriptive text (e.g., \"click here\", \"learn more\") without context, or uses a broken/placeholder href (\"#\", \"\", \"javascript:void(0)\") without role=\"button\" (SC 2.4.4 / 4.1.2).",
    remediation:
      "Provide descriptive visible text, an <img alt>, <svg><title>, or aria-label / aria-labelledby, and replace placeholder href=\"#\", \"\", or \"javascript:void(0)\" links with valid destinations or semantic <button type=\"button\"> controls.",
    keepWhen:
      "Visible <button>, <a href>, [role=\"button\"], or [role=\"link\"] with empty AccName 1.2 name, generic label lacking aria-label/aria-describedby, or <a> with broken/placeholder href (\"#\", \"\", \"javascript:void(0)\") when not role=\"button\".",
    dropWhen:
      "Hidden/inert subtrees, aria-hidden=\"true\", named fragment links (href=\"#section\"), explicit role=\"button\" widgets, or JSX components rendering dynamic {children} props.",
  },
  {
    ruleId: "wcag-autocomplete-purpose",
    criterion: "1.3.5",
    criterionName: "Identify Input Purpose",
    level: "AA",
    principle: "understandable",
    severity: "note",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Personal user-data input (email, tel, name, postal-code) is missing an autocomplete attribute.",
    remediation:
      "Add the appropriate HTML autocomplete token (e.g. autocomplete=\"email\", \"tel\", \"given-name\", \"family-name\", \"postal-code\").",
    keepWhen:
      "Visible personal-data <input> missing autocomplete attribute.",
    dropWhen:
      "Non-personal inputs (search, filters, code filenames), readonly/disabled inputs, or hidden controls.",
  },

  // Robust (4 rules)
  {
    ruleId: "wcag-landmarks-and-regions",
    criterion: "1.3.1",
    criterionName: "Landmarks and Regions",
    level: "A",
    principle: "robust",
    severity: "warning",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Document is missing a <main> landmark, has multiple <main> landmarks without unique labels, or has multiple <nav> landmarks without distinguishing aria-label.",
    remediation:
      "Wrap primary page content in a single <main> landmark and add unique aria-label attributes when multiple <nav> or <main> regions exist.",
    keepWhen:
      "Full HTML document lacking <main>/[role=\"main\"], or having >= 2 visible <nav>/<main> landmarks without unique accessible labels.",
    dropWhen:
      "Partial templates lacking <body> or single uniquely labeled landmarks.",
  },
  {
    ruleId: "wcag-aria-valid-roles-and-attrs",
    criterion: "4.1.2",
    criterionName: "Name, Role, Value",
    level: "A",
    principle: "robust",
    severity: "error",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Invalid ARIA role or aria-* attribute, missing required ARIA state, broken IDREF target, or aria-hidden=\"true\" wrapping focusable descendants.",
    remediation:
      "Use valid WAI-ARIA 1.2 roles/attributes with required states, verify referenced IDs exist, and never place aria-hidden=\"true\" on visible focusable elements.",
    keepWhen:
      "Unknown role, invalid aria-* attribute, missing required state (e.g., checkbox missing aria-checked), dangling IDREF in full doc, or active focusable inside aria-hidden=\"true\".",
    dropWhen:
      "Dynamic JSX attribute expressions ({...}), or focusable elements inside display: none / visibility: hidden / [hidden] / [inert] closed overlays.",
  },
  {
    ruleId: "wcag-duplicate-ids",
    criterion: "4.1.1",
    criterionName: "Parsing / Unique IDs",
    level: "A",
    principle: "robust",
    severity: "error",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Duplicate static id attribute detected in the same document, breaking label associations and ARIA IDREFs.",
    remediation:
      "Ensure every static id attribute is unique within the document, or generate unique IDs with React useId().",
    keepWhen:
      "Two or more elements share the exact same static id attribute in the same file.",
    dropWhen:
      "Dynamic IDs (id={...}, id=\"${...}\"), React useId(), or <svg><defs> symbol blocks.",
  },
  {
    ruleId: "wcag-table-semantics",
    criterion: "1.3.1",
    criterionName: "Table Semantics",
    level: "A",
    principle: "robust",
    severity: "warning",
    supportsStatic: true,
    supportsRendered: true,
    guideId: GUIDE_ID,
    message:
      "Data <table> element is missing <th> header cells (or columnheader/rowheader roles).",
    remediation:
      "Add <thead> with <th scope=\"col\"> (or <th scope=\"row\">) headers, or mark purely visual layout tables role=\"presentation\".",
    keepWhen:
      "Visible data <table> without <th>, [role=\"columnheader\"], or [role=\"rowheader\"].",
    dropWhen:
      "Tables with role=\"presentation\" or role=\"none\", or hidden tables.",
  },
];

export const WCAG_RULE_BY_ID                                          = new Map(
  WCAG_RULES.map((rule) => [rule.ruleId, rule]),
);

const LEVEL_RANK                            = {
  A: 1,
  AA: 2,
  AAA: 3,
};

export function levelSatisfiesFilter(
  ruleLevel           ,
  targetLevel           ,
)          {
  return LEVEL_RANK[ruleLevel] <= LEVEL_RANK[targetLevel];
}
