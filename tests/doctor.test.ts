import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { formatDoctorText, runDoctor, runDoctorCli } from "../src/cli/doctor.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SOURCE_CLI = path.join(REPO_ROOT, "src", "cli", "modern-dx.ts");

function makeTempDir(prefix = "mdg-doctor-test-"): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("Offline workspace doctor stack detector & recommender", () => {
  it("detects Sitecore XM Cloud + Next.js monorepo, recommends enterprise, and returns null existingMdgrc when absent", () => {
    const tmpDir = makeTempDir("mdg-doc-sitecore-");
    const fakeHome = makeTempDir("mdg-doc-home-");
    const prevHome = process.env.HOME;
    const prevUserProfile = process.env.USERPROFILE;
    process.env.HOME = fakeHome;
    process.env.USERPROFILE = fakeHome;

    try {
      // Write a global ~/.mdgrc to verify doctor does NOT fall back to home ~/.mdgrc
      fs.writeFileSync(
        path.join(fakeHome, ".mdgrc"),
        JSON.stringify({ deliveryProfile: "standard", telemetry: false }),
        "utf8",
      );

      // Workspace with .git root and apps/web/package.json
      fs.mkdirSync(path.join(tmpDir, ".git"), { recursive: true });
      fs.mkdirSync(path.join(tmpDir, "apps", "web"), { recursive: true });
      fs.writeFileSync(
        path.join(tmpDir, "package.json"),
        JSON.stringify({ name: "xmcloud-monorepo", private: true, workspaces: ["apps/*"] }),
        "utf8",
      );
      fs.writeFileSync(
        path.join(tmpDir, "apps", "web", "package.json"),
        JSON.stringify({
          name: "web",
          dependencies: {
            next: "15.0.0",
            "@sitecore-content-sdk/nextjs": "1.0.0",
          },
        }),
        "utf8",
      );
      fs.writeFileSync(path.join(tmpDir, "sitecore.config.ts"), "export default {};\n", "utf8");
      fs.writeFileSync(path.join(tmpDir, "next.config.mjs"), "export default {};\n", "utf8");

      const report = runDoctor({ targetDir: tmpDir });
      assert.equal(report.existingMdgrc, null, "existingMdgrc must be null when no workspace .mdgrc exists");
      assert.equal(report.recommendedProfile, "enterprise");
      assert.ok(report.detectedStack.frameworks.includes("Next.js"));
      assert.ok(report.detectedStack.dxp.includes("Sitecore XM Cloud (Content SDK)"));
      assert.ok(
        report.recommendedGuides.some((g) => g.id === "sitecore-xm-cloud-content-sdk" && g.priority === "high"),
      );
      assert.ok(
        report.recommendedGuides.some((g) => g.id === "dxp-preview-and-revalidation"),
      );
      assert.equal(report.legacyScanSummary.totalFindings, 0);
      assert.equal(report.legacyScanSummary.modernizationScore, 100);
      assert.equal(report.legacyScanSummary.modernizationGrade, "A+");
    } finally {
      if (prevHome === undefined) delete process.env.HOME;
      else process.env.HOME = prevHome;
      if (prevUserProfile === undefined) delete process.env.USERPROFILE;
      else process.env.USERPROFILE = prevUserProfile;
      fs.rmSync(tmpDir, { recursive: true, force: true });
      fs.rmSync(fakeHome, { recursive: true, force: true });
    }
  });

  it("does not pick up ~/.mdgrc when scanning a non-git workspace nested under HOME", () => {
    const fakeHome = makeTempDir("mdg-doc-home-nongit-");
    const prevHome = process.env.HOME;
    const prevUserProfile = process.env.USERPROFILE;
    process.env.HOME = fakeHome;
    process.env.USERPROFILE = fakeHome;

    try {
      fs.writeFileSync(
        path.join(fakeHome, ".mdgrc"),
        JSON.stringify({ deliveryProfile: "standard", telemetry: false }),
        "utf8",
      );

      const nonGitWorkspace = path.join(fakeHome, "projects", "non-git-app");
      fs.mkdirSync(nonGitWorkspace, { recursive: true });
      fs.writeFileSync(
        path.join(nonGitWorkspace, "package.json"),
        JSON.stringify({ name: "non-git-app", dependencies: { next: "15.0.0" } }),
        "utf8",
      );

      const report = runDoctor({ targetDir: nonGitWorkspace });
      assert.equal(
        report.existingMdgrc,
        null,
        "existingMdgrc must be null for a non-git workspace under HOME when only ~/.mdgrc exists",
      );
    } finally {
      if (prevHome === undefined) delete process.env.HOME;
      else process.env.HOME = prevHome;
      if (prevUserProfile === undefined) delete process.env.USERPROFILE;
      else process.env.USERPROFILE = prevUserProfile;
      fs.rmSync(fakeHome, { recursive: true, force: true });
    }
  });

  it("detects Shopify Hydrogen composable stack and recommends composable profile", () => {
    const tmpDir = makeTempDir("mdg-doc-shopify-");
    try {
      fs.writeFileSync(
        path.join(tmpDir, "package.json"),
        JSON.stringify({
          name: "hydrogen-storefront",
          dependencies: {
            "@shopify/hydrogen": "2025.1.0",
            "@vercel/flags": "1.0.0",
          },
        }),
        "utf8",
      );
      fs.writeFileSync(path.join(tmpDir, "hydrogen.config.ts"), "export default {};\n", "utf8");

      const report = runDoctor({ targetDir: tmpDir });
      assert.equal(report.recommendedProfile, "composable");
      assert.ok(report.detectedStack.commerce.includes("Shopify"));
      assert.ok(report.detectedStack.personalization.includes("Vercel Flags SDK"));
      assert.ok(
        report.recommendedGuides.some((g) => g.id === "shopify-hydrogen-storefront-functions"),
      );
      assert.ok(
        report.recommendedGuides.some((g) => g.id === "edge-zero-flicker-experimentation"),
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("detects legacy consent/analytics findings, reads workspace .mdgrc, and ranks high-priority guides", () => {
    const tmpDir = makeTempDir("mdg-doc-consent-");
    try {
      fs.mkdirSync(path.join(tmpDir, ".git"), { recursive: true });
      fs.writeFileSync(
        path.join(tmpDir, ".mdgrc"),
        JSON.stringify({ deliveryProfile: "composable", allowPreviewFeatures: true }),
        "utf8",
      );
      fs.mkdirSync(path.join(tmpDir, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(tmpDir, "src", "tracking.ts"),
        [
          `gtag('config', 'G-TEST1234');`,
          `ga('create', 'UA-12345678-1', 'auto');`,
          `fbq('init', '1234567890');`,
        ].join("\n"),
        "utf8",
      );

      const report = runDoctor({ targetDir: path.join(tmpDir, "src") });
      assert.deepEqual(report.existingMdgrc, {
        deliveryProfile: "composable",
        allowPreviewFeatures: true,
      });
      // Only 2 DX domains detected (analyticsAndCdp + privacy), no enterprise/composable package -> "standard"
      assert.equal(report.recommendedProfile, "standard");
      assert.ok(report.legacyScanSummary.totalFindings >= 3);
      assert.ok(report.legacyScanSummary.modernizationScore < 100);
      assert.ok(report.legacyScanSummary.topRuleIds.includes("gtag-missing-consent-v2"));
      assert.ok(
        report.recommendedGuides.some((g) => g.id === "google-consent-mode-v2" && g.priority === "high"),
      );

      // Adding a 3rd distinct DX domain (CRM) promotes recommendedProfile to "enterprise"
      fs.writeFileSync(
        path.join(tmpDir, "src", "crm.ts"),
        `fetch("https://api.hubapi.com/contacts/v1/lists/all/contacts/all?hapikey=demo");\n`,
        "utf8",
      );
      const threeDomainReport = runDoctor({ targetDir: path.join(tmpDir, "src") });
      assert.equal(threeDomainReport.recommendedProfile, "enterprise");

      const text = formatDoctorText(threeDomainReport);
      assert.match(text, /Modern DX Guidance — Workspace Doctor/);
      assert.match(text, /Recommended Delivery Profile: enterprise/);
      assert.match(text, /Legacy Audit Score:/);
      assert.match(text, /Recommended Guides:/);
      assert.match(text, /Next Commands:/);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("provides baseline fallback recommendations on an empty workspace", () => {
    const tmpDir = makeTempDir("mdg-doc-empty-");
    try {
      const report = runDoctor({ targetDir: tmpDir });
      assert.equal(report.existingMdgrc, null);
      assert.equal(report.recommendedProfile, "standard");
      assert.equal(report.legacyScanSummary.totalFindings, 0);
      assert.equal(report.legacyScanSummary.modernizationScore, 100);
      assert.equal(report.legacyScanSummary.modernizationGrade, "A+");
      assert.deepEqual(
        report.recommendedGuides.map((g) => g.id),
        ["dxp", "privacy", "technical-seo"],
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("supports CLI flags (--json, text, --help) and rejects invalid arguments/targets", () => {
    const tmpDir = makeTempDir("mdg-doc-cli-");
    try {
      const filePath = path.join(tmpDir, "not-a-dir.txt");
      fs.writeFileSync(filePath, "hello\n", "utf8");

      const jsonRun = spawnSync(process.execPath, [SOURCE_CLI, "doctor", tmpDir, "--json"], {
        cwd: REPO_ROOT,
        encoding: "utf8",
      });
      assert.equal(jsonRun.status, 0, jsonRun.stderr);
      const parsed = JSON.parse(jsonRun.stdout) as {
        targetDir: string;
        recommendedProfile: string;
      };
      assert.equal(parsed.targetDir.includes("\\"), false);
      assert.equal(parsed.recommendedProfile, "standard");

      const textRun = spawnSync(process.execPath, [SOURCE_CLI, "doctor", tmpDir], {
        cwd: REPO_ROOT,
        encoding: "utf8",
      });
      assert.equal(textRun.status, 0, textRun.stderr);
      assert.match(textRun.stdout, /Workspace Doctor/);

      const helpRun = runDoctorCli(["--help"]);
      assert.equal(helpRun.exitCode, 0);
      assert.match(helpRun.stdout, /Usage: modern-dx-guidance doctor/);

      const unknownFlag = runDoctorCli(["--bad-flag"]);
      assert.equal(unknownFlag.exitCode, 1);

      const multiPath = runDoctorCli([tmpDir, REPO_ROOT]);
      assert.equal(multiPath.exitCode, 1);

      const missingDir = runDoctorCli([path.join(tmpDir, "does-not-exist")]);
      assert.equal(missingDir.exitCode, 1);

      const notADir = runDoctorCli([filePath]);
      assert.equal(notADir.exitCode, 1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("detects Firebase Analytics, GA4 IP backstops, and sGTM IP forwarding and recommends google-analytics-ads-ip-consent-governance at high priority", () => {
    const tmpDir = makeTempDir("mdg-doc-ga4-ip-");
    try {
      fs.writeFileSync(
        path.join(tmpDir, "package.json"),
        JSON.stringify({
          name: "ga4-sgtm-ip-storefront",
          dependencies: {
            firebase: "11.0.0",
          },
        }),
        "utf8",
      );
      fs.mkdirSync(path.join(tmpDir, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(tmpDir, "src", "firebase-init.ts"),
        [
          `import { getAnalytics } from "firebase/analytics";`,
          `export const analytics = getAnalytics({} as never);`,
          `gtag("config", "G-IPTEST123", { anonymize_ip: true });`,
        ].join("\n"),
        "utf8",
      );
      fs.writeFileSync(
        path.join(tmpDir, "src", "sgtm-proxy.ts"),
        [
          `const SGTM_ORIGIN = "https://sgtm.example.com";`,
          `export function buildHeaders(req: Request) {`,
          `  const headers = new Headers(req.headers);`,
          `  headers.set("X-Forwarded-For", req.headers.get("CF-Connecting-IP") ?? "");`,
          `  return { SGTM_ORIGIN, headers };`,
          `}`,
        ].join("\n"),
        "utf8",
      );

      const report = runDoctor({ targetDir: tmpDir });
      assert.ok(report.detectedStack.analyticsAndCdp.includes("Firebase Analytics"));
      assert.ok(report.detectedStack.analyticsAndCdp.includes("Google Analytics 4 (GA4)"));
      assert.ok(report.detectedStack.privacy.includes("Google Consent Mode v2"));
      assert.ok(report.detectedStack.privacy.includes("sGTM IP Redaction"));
      assert.ok(
        report.legacyScanSummary.topRuleIds.includes("ga4-legacy-ip-or-signals-backstop"),
      );
      assert.ok(
        report.legacyScanSummary.topRuleIds.includes("sgtm-unredacted-ads-ip-forwarding"),
      );
      assert.ok(
        report.legacyScanSummary.topRuleIds.includes("ga4-ads-missing-redaction-or-tcf"),
      );
      const featuredRec = report.recommendedGuides.find(
        (g) => g.id === "google-analytics-ads-ip-consent-governance",
      );
      assert.ok(featuredRec, "Expected google-analytics-ads-ip-consent-governance recommendation");
      assert.equal(featuredRec.priority, "high");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
