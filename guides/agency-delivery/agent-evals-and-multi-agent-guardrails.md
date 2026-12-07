---
name: agent-evals-and-multi-agent-guardrails
description: Build deterministic coding agent eval suites with baseline-vs-golden calibration, SKILL.md progressive disclosure budgets, concise AGENTS.md rules, SARIF checks, and multi-agent CI guardrails.
category: agency-delivery
guide-type: pattern
platforms:
  - nodejs
  - github-actions
  - vercel
standards:
  - agent-skills
  - sarif-2-1-0
  - agents-md
previewFeature: false
last-verified: "2026-12"
---

# Coding Agent Evals, Skill Packaging & Multi-Agent CI Guardrails

Engineering teams adopting coding agents and multi-agent workflows for composable DXP and commerce delivery often ship brittle `AGENTS.md` files, bloated `SKILL.md` prompts that trigger on unrelated tasks, and unverified agent-authored pull requests. Treating agent guidance, skill packaging, and multi-agent verification as deterministic software artifacts—calibrated with baseline-vs-golden evals and enforced through SARIF CI gates—keeps automated code generation accurate, auditable, and safe at enterprise scale.

## When to Use

- Establishing measurable quality benchmarks (`0%` baseline vs. `100%` golden uplift) before rolling out internal coding-agent skills or guidance packs across squads.
- Authoring or auditing `SKILL.md` frontmatter trigger budgets, `references/` progressive disclosure layouts, and concise repository `AGENTS.md` contracts.
- Wiring deterministic static analysis (`SARIF 2.1.0`) and read-only challenger verification into GitHub Actions pull-request gates for agent-generated code.
- Coordinating multi-agent ownership boundaries alongside {{ GUIDE_REF('agency-delivery') }} and {{ GUIDE_REF('qa-release-management-and-cutover') }}.

## Recommended Architecture & Implementation

### 1. Deterministic Fixture Graders (`0%` Baseline vs. `100%` Golden Calibration)

Never rely solely on subjective prompt vibes or non-deterministic LLM-as-a-judge scores to validate agent guidance. Build an offline evaluation harness with two fixture sets per task: an **unguided baseline** fixture (expected to fail deterministic assertions, proving the task tests real domain knowledge) and a **guided golden** fixture (expected to pass 100% of assertions).

```typescript
// src/evals/calibration-harness.ts
export interface EvalAssertionResult {
  id: string;
  passed: boolean;
  detail: string;
}

export interface EvalTaskDefinition {
  taskId: string;
  category: "dxp" | "commerce" | "privacy" | "technical-seo" | "agency-delivery";
  grade(candidateOutput: string): EvalAssertionResult[];
}

export interface CalibrationReport {
  taskId: string;
  baselinePassRate: number;
  goldenPassRate: number;
  uplift: number;
  calibrated: boolean;
}

export function calibrateTask(
  task: EvalTaskDefinition,
  baselineOutput: string,
  goldenOutput: string
): CalibrationReport {
  const baselineResults = task.grade(baselineOutput);
  const goldenResults = task.grade(goldenOutput);

  const passRate = (results: EvalAssertionResult[]): number => {
    if (results.length === 0) return 0;
    const passed = results.filter((r) => r.passed).length;
    return Number((passed / results.length).toFixed(4));
  };

  const baselinePassRate = passRate(baselineResults);
  const goldenPassRate = passRate(goldenResults);
  const uplift = Number((goldenPassRate - baselinePassRate).toFixed(4));

  return {
    taskId: task.taskId,
    baselinePassRate,
    goldenPassRate,
    uplift,
    // Strict calibration: baseline must expose the gap (0%) and golden must pass (100%)
    calibrated: baselinePassRate === 0 && goldenPassRate === 1,
  };
}
```

### 2. Bounded `SKILL.md` Progressive Disclosure & Concise `AGENTS.md`

Coding agents load `AGENTS.md` and `SKILL.md` frontmatter (`name`, `description`) into high-priority context on every session. Keep `AGENTS.md` strictly focused on repository architecture, build/test commands, and hard invariants, and keep `SKILL.md` frontmatter descriptions bounded (`<= 1024` chars) with explicit positive triggers and `DO NOT trigger` exclusions—pushing deep reference schemas into `references/*.md` loaded only on demand.

```typescript
// src/evals/skill-budget-linter.ts
export interface SkillBudgetViolation {
  file: string;
  rule: string;
  message: string;
}

export function lintSkillFrontmatterAndBudget(params: {
  file: string;
  name: string;
  dirName: string;
  description: string;
  bodyLineCount: number;
  agentsMdLineCount?: number;
}): SkillBudgetViolation[] {
  const violations: SkillBudgetViolation[] = [];

  if (params.name !== params.dirName) {
    violations.push({
      file: params.file,
      rule: "skill-name-match",
      message: `Frontmatter name "${params.name}" must match folder "${params.dirName}".`,
    });
  }

  if (params.description.length < 40 || params.description.length > 1024) {
    violations.push({
      file: params.file,
      rule: "description-length-budget",
      message: `Description must be 40-1024 chars (got ${params.description.length}).`,
    });
  }

  if (!/\bDO NOT trigger\b/i.test(params.description)) {
    violations.push({
      file: params.file,
      rule: "negative-trigger-required",
      message: `Description must include explicit "DO NOT trigger" scope exclusions.`,
    });
  }

  if (params.bodyLineCount > 250) {
    violations.push({
      file: params.file,
      rule: "progressive-disclosure-body",
      message: `Keep SKILL.md under 250 lines (${params.bodyLineCount}); move details to references/.`,
    });
  }

  if (params.agentsMdLineCount !== undefined && params.agentsMdLineCount > 150) {
    violations.push({
      file: "AGENTS.md",
      rule: "agents-md-conciseness",
      message: `Keep AGENTS.md <= 150 lines (${params.agentsMdLineCount}) to preserve agent context.`,
    });
  }

  return violations;
}
```

### 3. SARIF 2.1.0 CI Scanner Gates & Read-Only Challenger Separation

When multiple coding agents modify storefront, BFF, or Martech code in parallel, enforce **exclusive file ownership** per worker and pair every implementation pass with a **read-only challenger/verifier** plus deterministic static scanning that outputs `SARIF 2.1.0` directly to GitHub Code Scanning. Combine this with the tool isolation patterns in {{ GUIDE_REF('mcp-and-agentic-tool-boundaries') }}.

```typescript
// src/evals/sarif-reporter.ts
export interface ScannerFinding {
  ruleId: string;
  severity: "error" | "warning" | "note";
  message: string;
  filePath: string;
  line: number;
}

export function buildSarifLog(toolName: string, version: string, findings: readonly ScannerFinding[]) {
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: toolName,
            version,
            rules: Array.from(new Set(findings.map((f) => f.ruleId))).map((id) => ({ id })),
          },
        },
        results: findings.map((finding) => ({
          ruleId: finding.ruleId,
          level: finding.severity,
          message: { text: finding.message },
          locations: [
            {
              physicalLocation: {
                artifactLocation: { uri: finding.filePath.replace(/\\/g, "/") },
                region: { startLine: Math.max(1, finding.line) },
              },
            },
          ],
        })),
      },
    ],
  };
}
```

## Anti-Patterns & Deprecated Approaches

- **Self-Grading Writer Agents:** Allowing the same agent instance that wrote a feature to assert "tests pass" without running an independent CI gate or read-only challenger hides skipped assertions and broken edge cases.
- **Monolithic 1,500-Line `AGENTS.md` or `SKILL.md` Files:** Stuffing every API schema and historical decision into always-loaded prompt files causes instruction dilution and triggers wrong-domain edits.
- **Unanchored LLM-Only Eval Suites:** Judging guidance quality solely with an LLM grader without deterministic `0% -> 100%` calibrated baseline/golden assertions produces noisy scores that mask regressions.
- **Overlapping Multi-Agent File Edits Without Locks:** Letting parallel agents edit shared manifest or barrel files simultaneously introduces merge corruption and non-deterministic CI failures.

## Enterprise & Multi-Team Delivery Considerations

- **Separate Authoring from Verification:** Configure CI workflows so agent-generated PRs cannot self-merge; require deterministic `typecheck`, `lint`, `SARIF` security/legacy-pattern scans, unit/E2E tests, and human `CODEOWNERS` review.
- **Cross-Platform Path & Environment Parity:** Normalize file paths to POSIX forward slashes (`/`) in eval assertions and SARIF URIs so Windows developer workstations and Linux CI runners produce identical results.
- **Graduating Recurring Failures into Deterministic Rules:** Whenever an agent review catches a recurring anti-pattern (e.g., missing `timingSafeEqual`, synchronous Martech scripts in `<head>`, or `dangerouslySetInnerHTML` XSS), promote it into a deterministic scanner rule with `keepWhen`/`dropWhen` false-positive guards and add a regression fixture to the eval suite.
- **Telemetry & Prompt-Drift Auditing:** Track baseline vs. golden pass rates across model upgrades in version control so model regressions are detected before rolling out new coding-agent defaults to delivery squads.

## Verification Checklist

- [ ] Every evaluation task defines deterministic assertions where the unguided baseline scores `0%` and the guided golden fixture scores `100%`.
- [ ] All `SKILL.md` files match their directory `name`, stay within description/line budgets, include explicit `DO NOT trigger` exclusions, and link valid `references/*.md` files.
- [ ] `AGENTS.md` remains concise (`<= 150` lines) and documents exact build, validation, and test preflight commands.
- [ ] CI emits `SARIF 2.1.0` findings on pull requests and blocks merges on `error`-level security, consent, or legacy-pattern violations.
- [ ] Multi-agent workflows enforce exclusive file ownership for writers and use independent read-only verification before human approval.
