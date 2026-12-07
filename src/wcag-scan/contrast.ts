import type { WcagLevel } from "./rules.ts";

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

// Compact CSS color keyword dictionary: hex packed as 24-bit integer
const CSS_COLOR_HEX: Readonly<Record<string, number>> = {
  aliceblue: 0xf0f8ff, antiquewhite: 0xfaebd7, aqua: 0x00ffff, aquamarine: 0x7fffd4,
  azure: 0xf0ffff, beige: 0xf5f5dc, bisque: 0xffe4c4, black: 0x000000,
  blanchedalmond: 0xffebcd, blue: 0x0000ff, blueviolet: 0x8a2be2, brown: 0xa52a2a,
  burlywood: 0xdeb887, cadetblue: 0x5f9ea0, chartreuse: 0x7fff00, chocolate: 0xd2691e,
  coral: 0xff7f50, cornflowerblue: 0x6495ed, cornsilk: 0xfff8dc, crimson: 0xdc143c,
  cyan: 0x00ffff, darkblue: 0x00008b, darkcyan: 0x008b8b, darkgoldenrod: 0xb8860b,
  darkgray: 0xa9a9a9, darkgreen: 0x006400, darkgrey: 0xa9a9a9, darkkhaki: 0xbdb76b,
  darkmagenta: 0x8b008b, darkolivegreen: 0x556b2f, darkorange: 0xff8c00, darkorchid: 0x9932cc,
  darkred: 0x8b0000, darksalmon: 0xe9967a, darkseagreen: 0x8fbc8f, darkslateblue: 0x483d8b,
  darkslategray: 0x2f4f4f, darkslategrey: 0x2f4f4f, darkturquoise: 0x00ced1, darkviolet: 0x9400d3,
  deeppink: 0xff1493, deepskyblue: 0x00bfff, dimgray: 0x696969, dimgrey: 0x696969,
  dodgerblue: 0x1e90ff, firebrick: 0xb22222, floralwhite: 0xfffaf0, forestgreen: 0x228b22,
  fuchsia: 0xff00ff, gainsboro: 0xdcdcdc, ghostwhite: 0xf8f8ff, gold: 0xffd700,
  goldenrod: 0xdaa520, gray: 0x808080, green: 0x008000, greenyellow: 0xadff2f,
  grey: 0x808080, honeydew: 0xf0fff0, hotpink: 0xff69b4, indianred: 0xcd5c5c,
  indigo: 0x4b0082, ivory: 0xfffff0, khaki: 0xf0e68c, lavender: 0xe6e6fa,
  lavenderblush: 0xfff0f5, lawngreen: 0x7cfc00, lemonchiffon: 0xfffacd, lightblue: 0xadd8e6,
  lightcoral: 0xf08080, lightcyan: 0xe0ffff, lightgoldenrodyellow: 0xfafad2, lightgray: 0xd3d3d3,
  lightgreen: 0x90ee90, lightgrey: 0xd3d3d3, lightpink: 0xffb6c1, lightsalmon: 0xffa07a,
  lightseagreen: 0x20b2aa, lightskyblue: 0x87cefa, lightslategray: 0x778899, lightslategrey: 0x778899,
  lightsteelblue: 0xb0c4de, lightyellow: 0xffffe0, lime: 0x00ff00, limegreen: 0x32cd32,
  linen: 0xfaf0e6, magenta: 0xff00ff, maroon: 0x800000, mediumaquamarine: 0x66cdaa,
  mediumblue: 0x0000cd, mediumorchid: 0xba55d3, mediumpurple: 0x9370db, mediumseagreen: 0x3cb371,
  mediumslateblue: 0x7b68ee, mediumspringgreen: 0x00fa9a, mediumturquoise: 0x48d1cc,
  mediumvioletred: 0xc71585, midnightblue: 0x191970, mintcream: 0xf5fffa, mistyrose: 0xffe4e1,
  moccasin: 0xffe4b5, navajowhite: 0xffdead, navy: 0x000080, oldlace: 0xfdf5e6,
  olive: 0x808000, olivedrab: 0x6b8e23, orange: 0xffa500, orangered: 0xff4500,
  orchid: 0xda70d6, palegoldenrod: 0xeee8aa, palegreen: 0x98fb98, paleturquoise: 0xafeeee,
  palevioletred: 0xdb7093, papayawhip: 0xffefd5, peachpuff: 0xffdab9, peru: 0xcd853f,
  pink: 0xffc0cb, plum: 0xdda0dd, powderblue: 0xb0e0e6, purple: 0x800080,
  rebeccapurple: 0x663399, red: 0xff0000, rosybrown: 0xbc8f8f, royalblue: 0x4169e1,
  saddlebrown: 0x8b4513, salmon: 0xfa8072, sandybrown: 0xf4a460, seagreen: 0x2e8b57,
  seashell: 0xfff5ee, sienna: 0xa0522d, silver: 0xc0c0c0, skyblue: 0x87ceeb,
  slateblue: 0x6a5acd, slategray: 0x708090, slategrey: 0x708090, snow: 0xfffafa,
  springgreen: 0x00ff7f, steelblue: 0x4682b4, tan: 0xd2b48c, teal: 0x008080,
  thistle: 0xd8bfd8, tomato: 0xff6347, turquoise: 0x40e0d0, violet: 0xee82ee,
  wheat: 0xf5deb3, white: 0xffffff, whitesmoke: 0xf5f5f5, yellow: 0xffff00, yellowgreen: 0x9acd32,
};

function clampByte(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function clampAlpha(a: number): number {
  if (!Number.isFinite(a)) return 1;
  return Math.max(0, Math.min(1, a));
}

function parseAlphaToken(token: string | undefined): number {
  if (!token) return 1;
  const trimmed = token.trim();
  if (trimmed.endsWith("%")) {
    const pct = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(pct) ? clampAlpha(pct / 100) : 1;
  }
  const num = Number.parseFloat(trimmed);
  return Number.isFinite(num) ? clampAlpha(num) : 1;
}

function parseRgbChannel(token: string): number | null {
  const trimmed = token.trim();
  if (trimmed.endsWith("%")) {
    const pct = Number.parseFloat(trimmed.slice(0, -1));
    return Number.isFinite(pct) ? clampByte((pct / 100) * 255) : null;
  }
  const num = Number.parseFloat(trimmed);
  return Number.isFinite(num) ? clampByte(num) : null;
}

function parseHueDegrees(token: string): number | null {
  const trimmed = token.trim().toLowerCase();
  if (trimmed.endsWith("deg")) {
    const v = Number.parseFloat(trimmed.slice(0, -3));
    return Number.isFinite(v) ? v : null;
  }
  if (trimmed.endsWith("turn")) {
    const v = Number.parseFloat(trimmed.slice(0, -4));
    return Number.isFinite(v) ? v * 360 : null;
  }
  if (trimmed.endsWith("rad")) {
    const v = Number.parseFloat(trimmed.slice(0, -3));
    return Number.isFinite(v) ? (v * 180) / Math.PI : null;
  }
  if (trimmed.endsWith("grad")) {
    const v = Number.parseFloat(trimmed.slice(0, -4));
    return Number.isFinite(v) ? v * 0.9 : null;
  }
  const v = Number.parseFloat(trimmed);
  return Number.isFinite(v) ? v : null;
}

function hslToRgb(hDeg: number, sPct: number, lPct: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const s = Math.max(0, Math.min(1, sPct / 100));
  const l = Math.max(0, Math.min(1, lPct / 100));
  if (s === 0) {
    const v = clampByte(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number): number => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    clampByte(hue2rgb(h + 1 / 3) * 255),
    clampByte(hue2rgb(h) * 255),
    clampByte(hue2rgb(h - 1 / 3) * 255),
  ];
}

export function resolveCssVars(
  rawValue: string,
  vars: ReadonlyMap<string, string>,
  maxDepth: number = 8,
): string {
  let current = rawValue.trim();
  for (let depth = 0; depth < maxDepth; depth++) {
    const varIdx = current.indexOf("var(");
    if (varIdx === -1) break;
    let openCount = 0;
    let endIdx = -1;
    for (let i = varIdx + 3; i < current.length; i++) {
      const ch = current[i];
      if (ch === "(") openCount++;
      else if (ch === ")") {
        openCount--;
        if (openCount === 0) {
          endIdx = i;
          break;
        }
      }
    }
    if (endIdx === -1) break;
    const inner = current.slice(varIdx + 4, endIdx);
    const commaIdx = inner.indexOf(",");
    const varName = (commaIdx === -1 ? inner : inner.slice(0, commaIdx)).trim();
    const fallback = commaIdx === -1 ? "" : inner.slice(commaIdx + 1).trim();
    const resolved = vars.get(varName);
    const replacement =
      resolved !== undefined && resolved.trim().length > 0 ? resolved.trim() : fallback;
    if (!replacement) break;
    current = current.slice(0, varIdx) + replacement + current.slice(endIdx + 1);
  }
  return current.trim();
}

export function parseCssColor(
  raw: string,
  vars?: ReadonlyMap<string, string>,
  currentColor?: RgbaColor,
): RgbaColor | null {
  if (!raw) return null;
  let value = vars ? resolveCssVars(raw, vars) : raw.trim();
  value = value.replace(/\s*!important\s*$/i, "").trim().toLowerCase();
  if (!value || value === "inherit" || value === "initial" || value === "unset" || value === "none") {
    return null;
  }
  if (value === "transparent") {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  if (value === "currentcolor") {
    return currentColor ? { ...currentColor } : null;
  }

  if (value.startsWith("#")) {
    const hex = value.slice(1);
    if (!/^[0-9a-f]+$/.test(hex)) return null;
    if (hex.length === 3 || hex.length === 4) {
      const r = Number.parseInt(hex[0] + hex[0], 16);
      const g = Number.parseInt(hex[1] + hex[1], 16);
      const b = Number.parseInt(hex[2] + hex[2], 16);
      const a = hex.length === 4 ? Number.parseInt(hex[3] + hex[3], 16) / 255 : 1;
      return { r, g, b, a };
    }
    if (hex.length === 6 || hex.length === 8) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a };
    }
    return null;
  }

  const packed = CSS_COLOR_HEX[value];
  if (packed !== undefined) {
    return {
      r: (packed >> 16) & 0xff,
      g: (packed >> 8) & 0xff,
      b: packed & 0xff,
      a: 1,
    };
  }

  const rgbMatch = /^rgba?\(([^)]+)\)$/.exec(value);
  if (rgbMatch) {
    const body = rgbMatch[1].trim();
    const slashSplit = body.split("/");
    const channelsPart = slashSplit[0].trim();
    const alphaPart = slashSplit[1]?.trim();
    const parts = channelsPart.includes(",")
      ? channelsPart.split(",").map((s) => s.trim())
      : channelsPart.split(/\s+/).filter(Boolean);
    if (parts.length < 3) return null;
    const r = parseRgbChannel(parts[0]);
    const g = parseRgbChannel(parts[1]);
    const b = parseRgbChannel(parts[2]);
    if (r === null || g === null || b === null) return null;
    const a = alphaPart !== undefined ? parseAlphaToken(alphaPart) : parseAlphaToken(parts[3]);
    return { r, g, b, a };
  }

  const hslMatch = /^hsla?\(([^)]+)\)$/.exec(value);
  if (hslMatch) {
    const body = hslMatch[1].trim();
    const slashSplit = body.split("/");
    const channelsPart = slashSplit[0].trim();
    const alphaPart = slashSplit[1]?.trim();
    const parts = channelsPart.includes(",")
      ? channelsPart.split(",").map((s) => s.trim())
      : channelsPart.split(/\s+/).filter(Boolean);
    if (parts.length < 3) return null;
    const h = parseHueDegrees(parts[0]);
    const s = Number.parseFloat(parts[1].replace("%", ""));
    const l = Number.parseFloat(parts[2].replace("%", ""));
    if (h === null || !Number.isFinite(s) || !Number.isFinite(l)) return null;
    const [r, g, b] = hslToRgb(h, s, l);
    const a = alphaPart !== undefined ? parseAlphaToken(alphaPart) : parseAlphaToken(parts[3]);
    return { r, g, b, a };
  }

  return null;
}

export function compositeOver(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  if (fg.a >= 0.999) {
    return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
  }
  const a = fg.a + bg.a * (1 - fg.a);
  if (a <= 0) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  return {
    r: Math.round((fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a),
    g: Math.round((fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a),
    b: Math.round((fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a),
    a,
  };
}

function linearizeChannel(channel255: number): number {
  const s = channel255 / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(color: RgbaColor): number {
  const r = linearizeChannel(color.r);
  const g = linearizeChannel(color.g);
  const b = linearizeChannel(color.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: RgbaColor, background: RgbaColor): number {
  const bgOpaque = background.a < 0.999 ? compositeOver(background, { r: 255, g: 255, b: 255, a: 1 }) : background;
  const fgResolved = foreground.a < 0.999 ? compositeOver(foreground, bgOpaque) : foreground;
  const l1 = relativeLuminance(fgResolved);
  const l2 = relativeLuminance(bgOpaque);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function formatHexColor(c: RgbaColor): string {
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, "0");
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
}

export function parseCssPx(raw: string | undefined, baseFontPx: number = 16): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\s*!important\s*$/i, "").trim().toLowerCase();
  if (cleaned === "0") return 0;
  if (cleaned.endsWith("px")) {
    const val = Number.parseFloat(cleaned.slice(0, -2));
    return Number.isFinite(val) ? val : null;
  }
  if (cleaned.endsWith("rem")) {
    const val = Number.parseFloat(cleaned.slice(0, -3));
    return Number.isFinite(val) ? val * 16 : null;
  }
  if (cleaned.endsWith("em")) {
    const val = Number.parseFloat(cleaned.slice(0, -2));
    return Number.isFinite(val) ? val * baseFontPx : null;
  }
  if (cleaned.endsWith("pt")) {
    const val = Number.parseFloat(cleaned.slice(0, -2));
    return Number.isFinite(val) ? (val * 96) / 72 : null;
  }
  return null;
}

export function parseFontWeight(raw: string | undefined): number {
  if (!raw) return 400;
  const cleaned = raw.replace(/\s*!important\s*$/i, "").trim().toLowerCase();
  if (cleaned === "bold" || cleaned === "bolder") return 700;
  if (cleaned === "normal" || cleaned === "lighter") return 400;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : 400;
}

export function isLargeText(fontSizePx: number, fontWeight: number): boolean {
  return fontSizePx >= 24 || (fontSizePx >= 18.66 && fontWeight >= 700);
}

export function requiredTextContrast(level: WcagLevel, large: boolean): number {
  if (level === "AAA") {
    return large ? 4.5 : 7.0;
  }
  return large ? 3.0 : 4.5;
}
