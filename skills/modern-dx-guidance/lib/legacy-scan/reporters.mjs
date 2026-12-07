import { createHash } from "node:crypto";
import { GUIDES } from "../rag/guides.mjs";
import {
  getRuleSuite,
  LEGACY_RULES,
                     
                    
} from "./rules.mjs";
import { toPosixPath,                       } from "./scanner.mjs";

                                     
                
                
                         
 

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

const RULE_MAP = new Map(LEGACY_RULES.map((rule) => [rule.ruleId, rule]));

function resolveFindingSeverity(finding               )               {
  if (
    finding.severity === "error" ||
    finding.severity === "warning" ||
    finding.severity === "note"
  ) {
    return finding.severity;
  }
  return RULE_MAP.get(finding.ruleId)?.severity ?? "warning";
}

function gradeFromScore(score        )         {
  if (score >= 95) return "A+";
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

export function computeModernizationScore(
  result                  ,
)                     {
  const ruleCounts = new Map                                                   ();

  for (const group of result.guides) {
    for (const finding of group.findings) {
      const existing = ruleCounts.get(finding.ruleId);
      const sev = resolveFindingSeverity(finding);
      if (existing) {
        existing.count += 1;
        if (SEVERITY_RANK[sev] > SEVERITY_RANK[existing.severity]) {
          existing.severity = sev;
        }
      } else {
        ruleCounts.set(finding.ruleId, { count: 1, severity: sev });
      }
    }
  }

  let totalPenalty = 0;
  for (const { count, severity } of ruleCounts.values()) {
    const w = SEVERITY_WEIGHT[severity];
    const rulePenalty = w + Math.min(count - 1, 4) * Math.ceil(w / 2);
    totalPenalty += rulePenalty;
  }

  const score = Math.max(0, Math.min(100, 100 - totalPenalty));
  return {
    score,
    grade: gradeFromScore(score),
    triggeredRules: ruleCounts.size,
  };
}

function formatInlineCode(value        )         {
  if (!value.includes("`")) {
    return `\`${value}\``;
  }
  return `\`\` ${value} \`\``;
}

export function formatMarkdownReport(result                  )         {
  const score = computeModernizationScore(result);
  const lines           = [];

  lines.push("## Modern DX Guidance — Legacy Pattern Audit");
  lines.push("");
  lines.push(
    `- **Modernization Score:** ${score.score}/100 (${score.grade})`,
  );
  lines.push(`- **Total Findings:** ${result.totalFindings}`);
  if (result.suiteFilter) {
    lines.push(`- **Suite Filter:** ${result.suiteFilter}`);
  }
  lines.push(`- **Scanned Files:** ${result.scannedFileCount}`);
  lines.push(`- **Eligible Files:** ${result.eligibleFileCount}`);
  lines.push(`- **Triggered Rules:** ${score.triggeredRules}`);

  if (result.note) {
    lines.push(`- **Note:** ${result.note}`);
  }

  lines.push("");

  if (result.totalFindings === 0) {
    lines.push(
      "Clean audit: no deprecated DXP, commerce, or Martech patterns detected.",
    );
    return lines.join("\n") + "\n";
  }

  lines.push("### Summary by Guide");
  lines.push("");
  lines.push("| Guide ID | Findings | Max Severity | Retrieve Command |");
  lines.push("| :--- | ---: | :--- | :--- |");

  for (const group of result.guides) {
    let maxSeverity               = "note";
    for (const f of group.findings) {
      const sev = resolveFindingSeverity(f);
      if (SEVERITY_RANK[sev] > SEVERITY_RANK[maxSeverity]) {
        maxSeverity = sev;
      }
    }
    lines.push(
      `| \`${group.guideId}\` | ${group.count} | ${maxSeverity} | \`npx -y modern-dx-guidance@latest retrieve "${group.guideId}"\` |`,
    );
  }

  lines.push("");
  lines.push("### Detailed Findings");

  for (const group of result.guides) {
    lines.push("");
    lines.push(
      `#### \`${group.guideId}\` (${group.count} finding${group.count === 1 ? "" : "s"})`,
    );
    lines.push("");
    for (const f of group.findings) {
      const sev = resolveFindingSeverity(f);
      const posixFile = toPosixPath(f.file);
      const secMeta = [
        f.cwe ? `\`[${f.cwe}]\`` : "",
        f.owasp ? `\`[OWASP ${f.owasp}]\`` : "",
      ]
        .filter(Boolean)
        .join(" ");
      const secSuffix = secMeta ? ` ${secMeta}` : "";
      lines.push(
        `- \`${posixFile}:${f.line}\` \`[${f.ruleId}]\` **${sev}**${secSuffix} — ${f.message}`,
      );
      if (f.snippet) {
        lines.push(`  - snippet: ${formatInlineCode(f.snippet)}`);
      }
      lines.push(`  - keepWhen: ${f.keepWhen}`);
      lines.push(`  - dropWhen: ${f.dropWhen}`);
    }
  }

  return lines.join("\n") + "\n";
}

export function formatSarifReport(
  result                  ,
  toolVersion        ,
)         {
  const score = computeModernizationScore(result);
  const guideCategoryMap = new Map                (
    GUIDES.map((g) => [g.id, g.category]),
  );
  const activeRules = result.suiteFilter
    ? LEGACY_RULES.filter((r) => getRuleSuite(r) === result.suiteFilter)
    : LEGACY_RULES;
  const ruleIndexById = new Map                (
    activeRules.map((r, idx) => [r.ruleId, idx]),
  );

  const sarifRules = activeRules.map((rule) => {
    const category = guideCategoryMap.get(rule.guideId);
    const helpUri = category
      ? `https://github.com/smithdak/modern-dx-guidance/blob/main/guides/${category}/${rule.guideId}.md`
      : "https://github.com/smithdak/modern-dx-guidance#readme";

    return {
      id: rule.ruleId,
      name: rule.ruleId,
      shortDescription: {
        text: rule.message,
      },
      fullDescription: {
        text: `${rule.message} Keep when: ${rule.keepWhen} Drop when: ${rule.dropWhen}`,
      },
      helpUri,
      help: {
        text: `Retrieve guidance: npx -y modern-dx-guidance@latest retrieve "${rule.guideId}"`,
        markdown:
          `Retrieve guidance:\n\n` +
          `\`\`\`sh\nnpx -y modern-dx-guidance@latest retrieve "${rule.guideId}"\n\`\`\`\n\n` +
          `- **Keep when:** ${rule.keepWhen}\n` +
          `- **Drop when:** ${rule.dropWhen}`,
      },
      defaultConfiguration: {
        level: rule.severity,
      },
      properties: {
        suite: getRuleSuite(rule),
        guideId: rule.guideId,
        ...(rule.cwe ? { cwe: rule.cwe } : {}),
        ...(rule.owasp ? { owasp: rule.owasp } : {}),
        ...(rule.securityCategory ? { securityCategory: rule.securityCategory } : {}),
      },
    };
  });

  const sarifResults                                 = [];
  for (const group of result.guides) {
    for (const f of group.findings) {
      const sev = resolveFindingSeverity(f);
      const posixFile = toPosixPath(f.file);
      const startLine = Math.max(1, f.line);
      const ruleMeta = RULE_MAP.get(f.ruleId);
      const cwe = f.cwe ?? ruleMeta?.cwe;
      const owasp = f.owasp ?? ruleMeta?.owasp;
      const securityCategory = f.securityCategory ?? ruleMeta?.securityCategory;
      const fingerprint = createHash("sha256")
        .update(`${f.ruleId}:${posixFile}:${startLine}:${f.snippet}`)
        .digest("hex")
        .slice(0, 16);

      sarifResults.push({
        ruleId: f.ruleId,
        ruleIndex: ruleIndexById.get(f.ruleId) ?? 0,
        level: sev,
        message: {
          text: `${f.message} (Guide: ${group.guideId})`,
        },
        locations: [
          {
            physicalLocation: {
              artifactLocation: {
                uri: posixFile,
                uriBaseId: "%SRCROOT%",
              },
              region: {
                startLine,
                snippet: {
                  text: f.snippet,
                },
              },
            },
          },
        ],
        partialFingerprints: {
          primaryLocationLineHash: fingerprint,
        },
        properties: {
          guideId: group.guideId,
          suite: getRuleSuite(f.ruleId),
          ...(cwe ? { cwe } : {}),
          ...(owasp ? { owasp } : {}),
          ...(securityCategory ? { securityCategory } : {}),
          keepWhen: f.keepWhen,
          dropWhen: f.dropWhen,
        },
      });
    }
  }

  const sarif = {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "modern-dx-guidance",
            informationUri: "https://github.com/smithdak/modern-dx-guidance",
            semanticVersion: toolVersion,
            rules: sarifRules,
          },
        },
        results: sarifResults,
        properties: {
          modernizationScore: score.score,
          modernizationGrade: score.grade,
          scannedFileCount: result.scannedFileCount,
          eligibleFileCount: result.eligibleFileCount,
          totalFindings: result.totalFindings,
          ...(result.suiteFilter ? { suiteFilter: result.suiteFilter } : {}),
        },
      },
    ],
  };

  return JSON.stringify(sarif, null, 2) + "\n";
}
