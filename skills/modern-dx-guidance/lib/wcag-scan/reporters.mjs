import { createHash } from "node:crypto";
import { WCAG_RULES,                  } from "./rules.mjs";
import { toPosixPath,                     } from "./scanner.mjs";
import { isHttpUrl } from "./render-engine.mjs";

function formatInlineCode(value        )         {
  if (!value.includes("`")) {
    return `\`${value}\``;
  }
  return `\`\` ${value} \`\``;
}

function formatLocation(finding             )         {
  const target = isHttpUrl(finding.file) ? finding.file : toPosixPath(finding.file);
  return `${target}:${finding.line}`;
}

export function formatWcagTextReport(result                )         {
  const lines           = [];
  lines.push(
    `Siteimprove-style Frontier WCAG 2.2 Accessibility & Digital Quality scan (${result.level}) complete: ${result.totalFindings} finding(s) (${result.errorCount} error, ${result.warningCount} warning, ${result.noteCount} note) | Accessibility & Quality Score: ${result.score}/100 (${result.grade}) | Mode: ${result.mode}${result.browserUsed ? ` + CDP (${result.browserEngine ?? "browser"})` : " (CSSOM+DOM)"}`,
  );
  lines.push(
    `Conformance: WCAG 2.2 Level ${result.level} (A/AA/AAA) | POUR breakdown across ${result.scannedFileCount} file(s) (${result.eligibleFileCount} eligible) and ${result.renderedTargetCount} rendered target(s).`,
  );
  if (result.note) {
    lines.push(`Note: ${result.note}`);
  }

  for (const group of result.principles) {
    lines.push("");
    lines.push(
      `Principle: ${group.principle.toUpperCase()} (${group.count} finding${group.count === 1 ? "" : "s"})`,
    );
    for (const f of group.findings) {
      const vp = f.viewport ? ` [${f.viewport}]` : "";
      lines.push(
        `  - ${formatLocation(f)} [${f.ruleId}] (SC ${f.criterion} ${f.level}, ${f.severity}, ${f.sourceMode}${vp}) ${f.message}`,
      );
      if (f.detail) {
        lines.push(`    detail: ${f.detail}`);
      }
      if (f.selector) {
        lines.push(`    selector: ${f.selector}`);
      }
      if (f.snippet) {
        lines.push(`    snippet: ${f.snippet}`);
      }
      lines.push(`    remediation: ${f.remediation}`);
    }
  }

  return lines.join("\n") + "\n";
}

export function formatWcagMarkdownReport(result                )         {
  const lines           = [];

  lines.push("## Modern DX Guidance — Frontier WCAG 2.2 Accessibility Audit (Siteimprove-Style)");
  lines.push("");
  lines.push(
    `- **Scanner:** Siteimprove-style Frontier WCAG 2.2 Accessibility & Digital Quality Scanner (static + rendered DOM/CSSOM + optional Chrome/Edge CDP)`,
  );
  lines.push(`- **Accessibility & Quality Score:** ${result.score}/100 (${result.grade})`);
  lines.push(`- **Conformance Target:** WCAG 2.2 Level ${result.level} (A / AA / AAA)`);
  lines.push(
    `- **Scan Mode:** ${result.mode}${result.browserUsed ? ` (Mode A CSSOM + Mode B CDP: ${result.browserEngine ?? "chromium"})` : " (Mode A CSSOM+DOM)"}`,
  );
  lines.push(`- **Viewports:** ${result.viewports.join(", ")}`);
  lines.push(
    `- **Total POUR Findings:** ${result.totalFindings} (${result.errorCount} errors, ${result.warningCount} warnings, ${result.noteCount} notes)`,
  );
  lines.push(`- **Scanned Files:** ${result.scannedFileCount} (${result.eligibleFileCount} eligible)`);
  lines.push(`- **Rendered Targets:** ${result.renderedTargetCount}`);

  if (result.note) {
    lines.push(`- **Note:** ${result.note}`);
  }

  lines.push("");

  if (result.totalFindings === 0) {
    lines.push(`Clean audit: zero WCAG 2.2 ${result.level} accessibility or digital quality findings detected.`);
    return lines.join("\n") + "\n";
  }

  lines.push("### Summary by WCAG Principle (POUR)");
  lines.push("");
  lines.push("| Principle | Findings | Errors | Warnings | Notes |");
  lines.push("| :--- | ---: | ---: | ---: | ---: |");

  for (const group of result.principles) {
    let errors = 0;
    let warnings = 0;
    let notes = 0;
    for (const f of group.findings) {
      if (f.severity === "error") errors++;
      else if (f.severity === "warning") warnings++;
      else notes++;
    }
    lines.push(
      `| ${group.principle} | ${group.count} | ${errors} | ${warnings} | ${notes} |`,
    );
  }

  lines.push("");
  lines.push("### Detailed Findings");

  for (const group of result.principles) {
    lines.push("");
    lines.push(
      `#### ${group.principle.toUpperCase()} (${group.count} finding${group.count === 1 ? "" : "s"})`,
    );
    lines.push("");
    for (const f of group.findings) {
      const vp = f.viewport ? `, ${f.viewport}` : "";
      lines.push(
        `- \`${formatLocation(f)}\` \`[${f.ruleId}]\` **${f.severity}** (SC ${f.criterion} ${f.level}, ${f.sourceMode}${vp}) — ${f.message}`,
      );
      if (f.detail) {
        lines.push(`  - detail: ${f.detail}`);
      }
      if (f.selector) {
        lines.push(`  - selector: ${formatInlineCode(f.selector)}`);
      }
      if (f.snippet) {
        lines.push(`  - snippet: ${formatInlineCode(f.snippet)}`);
      }
      lines.push(`  - remediation: ${f.remediation}`);
      lines.push(`  - keepWhen: ${f.keepWhen}`);
      lines.push(`  - dropWhen: ${f.dropWhen}`);
    }
  }

  return lines.join("\n") + "\n";
}

export function formatWcagSarifReport(
  result                ,
  toolVersion        ,
)         {
  const ruleIndexById = new Map                (
    WCAG_RULES.map((r, idx) => [r.ruleId, idx]),
  );

  const sarifRules = WCAG_RULES.map((rule) => ({
    id: rule.ruleId,
    name: rule.ruleId,
    shortDescription: {
      text: `WCAG ${rule.criterion} (${rule.level}) — ${rule.criterionName}: ${rule.message}`,
    },
    fullDescription: {
      text: `${rule.message} Remediation: ${rule.remediation} Keep when: ${rule.keepWhen} Drop when: ${rule.dropWhen}`,
    },
    helpUri:
      "https://github.com/smithdak/modern-dx-guidance/blob/main/guides/technical-seo/wcag-accessibility-engineering.md",
    help: {
      text: `Retrieve guidance: npx -y modern-dx-guidance@latest retrieve "${rule.guideId}"`,
      markdown:
        `Retrieve guidance:\n\n` +
        `\`\`\`sh\nnpx -y modern-dx-guidance@latest retrieve "${rule.guideId}"\n\`\`\`\n\n` +
        `- **Criterion:** WCAG 2.2 SC ${rule.criterion} (${rule.criterionName}, Level ${rule.level})\n` +
        `- **Remediation:** ${rule.remediation}\n` +
        `- **Keep when:** ${rule.keepWhen}\n` +
        `- **Drop when:** ${rule.dropWhen}`,
    },
    defaultConfiguration: {
      level: rule.severity,
    },
    properties: {
      criterion: rule.criterion,
      criterionName: rule.criterionName,
      wcagLevel: rule.level,
      principle: rule.principle,
      guideId: rule.guideId,
    },
  }));

  const sarifResults = result.findings.map((f) => {
    const uri = isHttpUrl(f.file) ? f.file : toPosixPath(f.file);
    const startLine = Math.max(1, f.line);
    const fingerprint = createHash("sha256")
      .update(`${f.ruleId}:${uri}:${startLine}:${f.selector ?? ""}:${f.snippet}`)
      .digest("hex")
      .slice(0, 16);

    return {
      ruleId: f.ruleId,
      ruleIndex: ruleIndexById.get(f.ruleId) ?? 0,
      level: f.severity,
      message: {
        text: f.detail ? `${f.message} (${f.detail})` : f.message,
      },
      locations: [
        {
          physicalLocation: {
            artifactLocation: {
              uri,
              ...(isHttpUrl(f.file) ? {} : { uriBaseId: "%SRCROOT%" }),
            },
            region: {
              startLine,
              ...(f.column !== undefined ? { startColumn: Math.max(1, f.column) } : {}),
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
        criterion: f.criterion,
        wcagLevel: f.level,
        principle: f.principle,
        sourceMode: f.sourceMode,
        ...(f.viewport ? { viewport: f.viewport } : {}),
        ...(f.selector ? { selector: f.selector } : {}),
        ...(f.detail ? { detail: f.detail } : {}),
        remediation: f.remediation,
        keepWhen: f.keepWhen,
        dropWhen: f.dropWhen,
      },
    };
  });

  const sarif = {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "modern-dx-guidance-wcag-scan",
            fullName:
              "Modern DX Guidance — Siteimprove-Style Frontier WCAG 2.2 Accessibility & Digital Quality Scanner",
            shortDescription: {
              text: "Siteimprove-style Frontier WCAG 2.2 Accessibility & Digital Quality Scanner with 0-100 score, A/AA/AAA conformance, POUR breakdown, actionable remediation, and static + rendered DOM/CSSOM + optional Chrome/Edge CDP evaluation.",
            },
            informationUri: "https://github.com/smithdak/modern-dx-guidance",
            semanticVersion: toolVersion,
            rules: sarifRules,
          },
        },
        results: sarifResults,
        properties: {
          scannerStyle: "siteimprove-wcag-2.2",
          accessibilityQualityScore: result.score,
          wcagScore: result.score,
          wcagGrade: result.grade,
          wcagLevel: result.level,
          mode: result.mode,
          browserUsed: result.browserUsed,
          scannedFileCount: result.scannedFileCount,
          eligibleFileCount: result.eligibleFileCount,
          renderedTargetCount: result.renderedTargetCount,
          totalFindings: result.totalFindings,
        },
      },
    ],
  };

  return JSON.stringify(sarif, null, 2) + "\n";
}
