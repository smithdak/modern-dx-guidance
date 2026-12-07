import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { isValidCategory } from "../src/core/categories.ts";
import { parseFrontmatter } from "../src/core/frontmatter.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SRC_GUIDES_DIR = path.join(REPO_ROOT, "guides");
const BUILT_GUIDES_DIR = path.join(REPO_ROOT, "skills", "modern-dx-guidance", "guides");
const BUILT_CLI = path.join(REPO_ROOT, "skills", "modern-dx-guidance", "modern-dx.mjs");
const BUILT_REFS_DIR = path.join(REPO_ROOT, "skills", "agency-consulting-operations", "references");

interface ConsultingLifecycleGuideSpec {
  category: "agency-presales" | "agency-delivery" | "agency-practice";
  id: string;
  area: "area-1-presales" | "area-2-delivery" | "area-3-practice";
}

const CONSULTING_LIFECYCLE_GUIDES: readonly ConsultingLifecycleGuideSpec[] = [
  // Area 1: Pre-Sales, RFPs, Technical Discovery/Audits, SOW Estimation & Solution Architecture Reviews
  { category: "agency-presales", id: "agency-presales", area: "area-1-presales" },
  { category: "agency-presales", id: "rfp-response-and-technical-proposals", area: "area-1-presales" },
  { category: "agency-presales", id: "technical-discovery-and-platform-audits", area: "area-1-presales" },
  { category: "agency-presales", id: "sow-estimation-and-architecture-reviews", area: "area-1-presales" },
  // Area 2: Delivery Operations, Governance, QA/Release Management, Client Onboarding/Enablement & Managed Services
  { category: "agency-delivery", id: "delivery-operations-and-engagement-governance", area: "area-2-delivery" },
  { category: "agency-delivery", id: "qa-release-management-and-cutover", area: "area-2-delivery" },
  { category: "agency-delivery", id: "client-onboarding-enablement-and-managed-services", area: "area-2-delivery" },
  // Area 3: Internal Practice Operations — Staffing/Utilization, Reusable Accelerators/IP, Knowledge Management & Partner Co-Sell/Certifications
  { category: "agency-practice", id: "agency-practice", area: "area-3-practice" },
  { category: "agency-practice", id: "staffing-utilization-and-capacity-planning", area: "area-3-practice" },
  { category: "agency-practice", id: "reusable-accelerators-and-ip-governance", area: "area-3-practice" },
  { category: "agency-practice", id: "knowledge-management-and-partner-cosell", area: "area-3-practice" },
];

const MANDATORY_ROLE_H3_HEADINGS = [
  "### Internal Role Responsibilities",
  "### Client-Facing Role Responsibilities",
  "### Stage Handoffs & Escalation Paths",
  "### Concrete Deliverables & Artifacts",
] as const;

interface AreaCoverageRequirement {
  area: "area-1-presales" | "area-2-delivery" | "area-3-practice";
  label: string;
  guideIds: readonly string[];
  builtReferenceFile: string;
  requiredTopics: ReadonlyArray<{ topic: string; pattern: RegExp }>;
  searchQuery: string;
  retrieveId: string;
}

const R1_AREA_REQUIREMENTS: readonly AreaCoverageRequirement[] = [
  {
    area: "area-1-presales",
    label: "Pre-sales, RFPs, technical discovery/audits, SOW estimation, and solution architecture reviews",
    guideIds: [
      "agency-presales",
      "rfp-response-and-technical-proposals",
      "technical-discovery-and-platform-audits",
      "sow-estimation-and-architecture-reviews",
    ],
    builtReferenceFile: "presales-discovery-and-sows.md",
    requiredTopics: [
      { topic: "pre-sales", pattern: /\bpre[- ]?sales\b/i },
      { topic: "RFPs / proposals", pattern: /\brfp\b|\brfi\b|\bproposals?\b/i },
      { topic: "technical discovery / audits", pattern: /\bdiscovery\b|\baudits?\b/i },
      { topic: "SOW estimation", pattern: /\bsow\b|\bestimation\b|\bwbs\b/i },
      { topic: "solution architecture reviews", pattern: /\barchitecture\s+review|\barb\b/i },
    ],
    searchQuery: "rfp technical discovery audit sow estimation solution architecture review",
    retrieveId: "sow-estimation-and-architecture-reviews",
  },
  {
    area: "area-2-delivery",
    label: "Delivery operations, governance, QA/release management, client onboarding/enablement, and managed services",
    guideIds: [
      "delivery-operations-and-engagement-governance",
      "qa-release-management-and-cutover",
      "client-onboarding-enablement-and-managed-services",
    ],
    builtReferenceFile: "delivery-ops-release-and-managed-services.md",
    requiredTopics: [
      { topic: "delivery operations", pattern: /\bdelivery\s+operations\b/i },
      { topic: "governance", pattern: /\bgovernance\b|\braid\b|\bchange[- ]request\b/i },
      { topic: "QA / release management", pattern: /\bqa\b|\brelease\s+management\b|\bcutover\b/i },
      { topic: "client onboarding / enablement", pattern: /\bonboarding\b|\benablement\b|\bknowledge\s+transfer\b/i },
      { topic: "managed services", pattern: /\bmanaged\s+services\b|\bsla\b|\bhypercare\b/i },
    ],
    searchQuery: "delivery operations governance qa release cutover client onboarding managed services",
    retrieveId: "qa-release-management-and-cutover",
  },
  {
    area: "area-3-practice",
    label: "Internal practice operations: staffing/utilization, reusable accelerators/IP, knowledge management, and partner co-sell/certifications",
    guideIds: [
      "agency-practice",
      "staffing-utilization-and-capacity-planning",
      "reusable-accelerators-and-ip-governance",
      "knowledge-management-and-partner-cosell",
    ],
    builtReferenceFile: "practice-ops-accelerators-and-partners.md",
    requiredTopics: [
      { topic: "staffing / utilization", pattern: /\bstaffing\b|\butilization\b|\bcapacity\s+planning\b/i },
      { topic: "reusable accelerators / IP", pattern: /\baccelerators?\b|\bforeground[- ]ip\b|\bbackground[- ]ip\b|\bip\b/i },
      { topic: "knowledge management", pattern: /\bknowledge\s+management\b|\bretrospectives?\b/i },
      { topic: "partner co-sell / certifications", pattern: /\bco[- ]?sell\b|\bcertifications?\b|\bpartner\b/i },
    ],
    searchQuery: "staffing utilization reusable accelerators ip knowledge management partner cosell certifications",
    retrieveId: "reusable-accelerators-and-ip-governance",
  },
];

function extractH2Section(body: string, heading: string): string | null {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  let inFence = false;
  let capturing = false;
  const captured: string[] = [];

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
    }
    if (!inFence && line.trim() === heading) {
      capturing = true;
      continue;
    }
    if (!inFence && capturing && /^##\s+/.test(line)) {
      break;
    }
    if (capturing) {
      captured.push(line);
    }
  }

  return capturing ? captured.join("\n") : null;
}

function extractH3Section(sectionBody: string, heading: string): string | null {
  const lines = sectionBody.replace(/\r\n/g, "\n").split("\n");
  let inFence = false;
  let capturing = false;
  const captured: string[] = [];

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
    }
    if (!inFence && line.trim() === heading) {
      capturing = true;
      continue;
    }
    if (!inFence && capturing && (/^###\s+/.test(line) || /^##\s+/.test(line))) {
      break;
    }
    if (capturing) {
      captured.push(line);
    }
  }

  return capturing ? captured.join("\n") : null;
}

function assertSubstantiveRoleH3Sections(markdownBody: string, label: string): void {
  const recSection = extractH2Section(markdownBody, "## Recommended Architecture & Implementation");
  assert.ok(recSection !== null, `${label}: missing ## Recommended Architecture & Implementation`);

  for (const heading of MANDATORY_ROLE_H3_HEADINGS) {
    const h3Body = extractH3Section(recSection, heading);
    assert.ok(h3Body !== null, `${label}: missing mandatory H3 subsection "${heading}"`);
    const trimmedLen = h3Body.trim().length;
    assert.ok(
      trimmedLen >= 150,
      `${label}: subsection "${heading}" must contain >= 150 chars of content (got ${trimmedLen})`,
    );
  }

  const internalBody = extractH3Section(recSection, "### Internal Role Responsibilities") ?? "";
  assert.match(
    internalBody,
    /\b(lead|architect|manager|director|engineer|qa|steward|maintainer|sponsor|analyst|consultant|owner)\b/i,
    `${label}: Internal Role Responsibilities must name concrete internal agency roles`,
  );

  const clientFacingBody = extractH3Section(recSection, "### Client-Facing Role Responsibilities") ?? "";
  assert.match(
    clientFacingBody,
    /\b(client|sponsor|stakeholder|partner|director|lead|architect|owner|product|uat)\b/i,
    `${label}: Client-Facing Role Responsibilities must document client-facing and client-side roles`,
  );

  const handoffsBody = extractH3Section(recSection, "### Stage Handoffs & Escalation Paths") ?? "";
  assert.match(
    handoffsBody,
    /\b(handoffs?|gates?|escalations?|escalate|entry|exit|sign-?offs?|transitions?)\b/i,
    `${label}: Stage Handoffs & Escalation Paths must define handoff gates and escalations`,
  );

  const deliverablesBody = extractH3Section(recSection, "### Concrete Deliverables & Artifacts") ?? "";
  assert.match(
    deliverablesBody,
    /\b(artifact|deliverable|matrix|register|runbook|checklist|charter|plan|report|template|schema|contract|log|playbook)\b/i,
    `${label}: Concrete Deliverables & Artifacts must enumerate tangible deliverables`,
  );
}

describe("R1 consulting agency role & lifecycle coverage", () => {
  it("verifies all 11 consulting-lifecycle guides (source & built) contain substantive role, handoff, and deliverable sections", () => {
    for (const spec of CONSULTING_LIFECYCLE_GUIDES) {
      assert.ok(isValidCategory(spec.category), `Invalid category slug: ${spec.category}`);

      const srcPath = path.join(SRC_GUIDES_DIR, spec.category, `${spec.id}.md`);
      assert.ok(fs.existsSync(srcPath), `Missing source guide: ${srcPath}`);
      const srcRaw = fs.readFileSync(srcPath, "utf8");
      const parsed = parseFrontmatter(srcRaw);
      assert.ok(parsed, `Missing frontmatter in ${srcPath}`);
      assert.equal(parsed.data.name, spec.id);
      assert.equal(parsed.data.category, spec.category);
      assertSubstantiveRoleH3Sections(parsed.body, `source ${spec.category}/${spec.id}`);

      const builtPath = path.join(BUILT_GUIDES_DIR, spec.category, `${spec.id}.md`);
      assert.ok(fs.existsSync(builtPath), `Missing built guide: ${builtPath}`);
      const builtRaw = fs.readFileSync(builtPath, "utf8");
      assert.equal(builtRaw.startsWith("---"), false, `Built guide ${spec.id} must have frontmatter stripped`);
      assertSubstantiveRoleH3Sections(builtRaw, `built ${spec.category}/${spec.id}`);
    }
  });

  it("verifies each of the three R1 areas has dedicated guide + standalone reference coverage across all required sub-topics, roles, handoffs, and deliverables", () => {
    for (const req of R1_AREA_REQUIREMENTS) {
      const combinedGuideText = req.guideIds
        .map((id) => {
          const guideSpec = CONSULTING_LIFECYCLE_GUIDES.find((g) => g.id === id);
          assert.ok(guideSpec, `Unknown guide spec ${id}`);
          return fs.readFileSync(path.join(BUILT_GUIDES_DIR, guideSpec.category, `${id}.md`), "utf8");
        })
        .join("\n\n");

      const refPath = path.join(BUILT_REFS_DIR, req.builtReferenceFile);
      assert.ok(fs.existsSync(refPath), `Missing built standalone reference: ${refPath}`);
      const refContent = fs.readFileSync(refPath, "utf8");
      assert.ok(refContent.trim().length >= 500, `${req.builtReferenceFile} must be substantive`);

      // Standalone reference must document internal roles, client-facing roles, handoffs, and deliverables
      assert.match(refContent, /\binternal\s+role/i, `${req.builtReferenceFile}: must cover internal roles`);
      assert.match(refContent, /\bclient[- ]facing/i, `${req.builtReferenceFile}: must cover client-facing roles`);
      assert.match(refContent, /\bhandoff/i, `${req.builtReferenceFile}: must cover handoffs`);
      assert.match(refContent, /\b(deliverable|artifact)/i, `${req.builtReferenceFile}: must cover deliverables/artifacts`);

      const combinedAll = `${combinedGuideText}\n\n${refContent}`;
      for (const topicReq of req.requiredTopics) {
        assert.match(
          combinedGuideText,
          topicReq.pattern,
          `${req.area} guides must cover required R1 sub-topic: ${topicReq.topic}`,
        );
        assert.match(
          combinedAll,
          topicReq.pattern,
          `${req.area} reference/guides must cover required R1 sub-topic: ${topicReq.topic}`,
        );
      }
    }
  });

  it("verifies black-box CLI search and retrieve surface R1 guides with role, handoff, and deliverable sections", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mdg-role-cov-"));
    const env = { ...process.env, HOME: tmpDir, USERPROFILE: tmpDir };
    const spilledFiles: string[] = [];

    try {
      for (const req of R1_AREA_REQUIREMENTS) {
        const searchRes = spawnSync(process.execPath, [BUILT_CLI, "search", req.searchQuery], {
          cwd: tmpDir,
          env,
          encoding: "utf8",
        });
        assert.equal(searchRes.status, 0, `search failed for ${req.area}: ${searchRes.stderr}`);
        const searchItems = JSON.parse(searchRes.stdout) as Array<{ id: string; description: string }>;
        assert.ok(searchItems.length >= 1, `${req.area} search must return matches`);
        const returnedIds = searchItems.map((item) => item.id);
        assert.ok(
          req.guideIds.some((id) => returnedIds.includes(id)),
          `${req.area} search results [${returnedIds.join(", ")}] must rank at least one of [${req.guideIds.join(", ")}]`,
        );

        const retrieveRes = spawnSync(process.execPath, [BUILT_CLI, "retrieve", req.retrieveId], {
          cwd: tmpDir,
          env,
          encoding: "utf8",
        });
        assert.equal(retrieveRes.status, 0, `retrieve ${req.retrieveId} failed: ${retrieveRes.stderr}`);
        let retrievedBody = retrieveRes.stdout;
        const spillMatch = retrievedBody.match(/saved to ([^\r\n]+) to prevent CLI stdout truncation/i);
        if (spillMatch) {
          const spillPath = spillMatch[1].trim();
          spilledFiles.push(spillPath);
          retrievedBody = fs.readFileSync(spillPath, "utf8");
        }
        assert.match(retrievedBody, new RegExp(`--- Guide for ${req.retrieveId} ---`));
        for (const heading of MANDATORY_ROLE_H3_HEADINGS) {
          assert.ok(
            retrievedBody.includes(heading),
            `retrieved ${req.retrieveId} output must include "${heading}"`,
          );
        }
      }
    } finally {
      for (const file of spilledFiles) {
        fs.rmSync(file, { force: true });
      }
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
