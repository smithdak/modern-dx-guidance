export interface ParsedFrontmatter {
  data: Record<string, string | boolean | string[]>;
  body: string;
  rawYaml: string;
}

function stripQuotes(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseInlineArray(val: string): string[] {
  const inner = val.slice(1, -1).trim();
  if (!inner) {
    return [];
  }
  return inner
    .split(",")
    .map((item) => stripQuotes(item))
    .filter((item) => item.length > 0);
}

export function parseFrontmatter(markdown: string): ParsedFrontmatter | null {
  const normalized = markdown.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return null;
  }
  const endMarker = normalized.indexOf("\n---\n", 4);
  const endAtEof = endMarker === -1 && normalized.endsWith("\n---");
  if (endMarker === -1 && !endAtEof) {
    return null;
  }

  const rawYaml =
    endMarker !== -1
      ? normalized.slice(4, endMarker)
      : normalized.slice(4, normalized.length - 4);
  const body =
    endMarker !== -1
      ? normalized.slice(endMarker + 5).replace(/^\n+/, "")
      : "";

  const data: Record<string, string | boolean | string[]> = {};
  const lines = rawYaml.split("\n");

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) {
      i++;
      continue;
    }

    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) {
      i++;
      continue;
    }

    const key = match[1];
    const rest = match[2].trim();

    // Multiline folded/literal scalar (`>` or `|`)
    if (rest === ">" || rest === "|" || rest === ">-" || rest === "|-") {
      const blockLines: string[] = [];
      i++;
      while (i < lines.length && (/^\s+/.test(lines[i]) || lines[i].trim() === "")) {
        blockLines.push(lines[i].replace(/^\s{2}/, ""));
        i++;
      }
      const joined =
        rest.startsWith(">")
          ? blockLines.map((l) => l.trim()).filter(Boolean).join(" ")
          : blockLines.join("\n").trim();
      data[key] = joined;
      continue;
    }

    // Empty value followed by YAML list items `- ...`
    if (rest === "") {
      const items: string[] = [];
      i++;
      while (i < lines.length && /^\s*-\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*-\s+/, "");
        items.push(stripQuotes(itemText));
        i++;
      }
      if (items.length > 0) {
        data[key] = items;
      } else {
        data[key] = "";
      }
      continue;
    }

    // Inline array `[a, b]`
    if (rest.startsWith("[") && rest.endsWith("]")) {
      data[key] = parseInlineArray(rest);
      i++;
      continue;
    }

    // Booleans
    if (rest === "true") {
      data[key] = true;
      i++;
      continue;
    }
    if (rest === "false") {
      data[key] = false;
      i++;
      continue;
    }

    data[key] = stripQuotes(rest);
    i++;
  }

  return { data, body, rawYaml };
}

export function stripFrontmatter(markdown: string): string {
  const parsed = parseFrontmatter(markdown);
  return parsed ? parsed.body : markdown.replace(/\r\n/g, "\n");
}
