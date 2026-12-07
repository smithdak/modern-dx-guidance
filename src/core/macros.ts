export const GUIDE_REF_REGEX =
  /\{\{\s*GUIDE_REF\(\s*(?:'([^']+)'|"([^"]+)")\s*\)\s*\}\}/g;

export function extractGuideRefs(markdown: string): string[] {
  const refs: string[] = [];
  const seen = new Set<string>();
  const regex = new RegExp(GUIDE_REF_REGEX.source, "g");
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    const id = (match[1] ?? match[2] ?? "").trim();
    if (id && !seen.has(id)) {
      seen.add(id);
      refs.push(id);
    }
  }
  return refs;
}

export function formatGuideRef(targetId: string): string {
  return `\`${targetId}\` (via \`npx -y modern-dx-guidance@latest retrieve "${targetId}"\`)`;
}

export function expandGuideRefs(
  markdown: string,
  validIds: ReadonlySet<string>,
  sourceLabel = "guide",
): string {
  return markdown.replace(
    new RegExp(GUIDE_REF_REGEX.source, "g"),
    (_full, singleQuoted: string | undefined, doubleQuoted: string | undefined) => {
      const targetId = (singleQuoted ?? doubleQuoted ?? "").trim();
      if (!validIds.has(targetId)) {
        throw new Error(
          `Unknown GUIDE_REF target "${targetId}" in ${sourceLabel}`,
        );
      }
      return formatGuideRef(targetId);
    },
  );
}
