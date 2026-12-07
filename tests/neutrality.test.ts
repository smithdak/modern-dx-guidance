import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { validateNeutrality, validateRepo } from "../src/build/validate-repo.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

function withTempDir(fn: (dir: string) => void): void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mdg-neutrality-"));
  try {
    fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function writeRel(root: string, relPath: string, content: string | Buffer): void {
  const abs = path.join(root, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
}

describe("Neutrality gate (validateNeutrality) and OSS metadata validation", () => {
  it("passes validateNeutrality and validateRepo cleanly on the repository", () => {
    const errors: string[] = [];
    validateNeutrality(REPO_ROOT, errors);
    assert.deepEqual(errors, [], `Expected 0 neutrality violations on repo, got:\n${errors.join("\n")}`);

    const repoResult = validateRepo(REPO_ROOT);
    assert.equal(
      repoResult.ok,
      true,
      `Expected validateRepo(REPO_ROOT) to pass, got:\n${repoResult.errors.join("\n")}`,
    );
  });

  it("detects personal Windows, macOS, Linux, and IDE scratch paths while allowing doc placeholders", () => {
    withTempDir((dir) => {
      const winLeak = ["C:", "Users", "alice", "projects", "app.ts"].join("\\");
      const macLeak = ["", "Users", "alice", "dev", "app.ts"].join("/");
      const linuxLeak = ["", "home", "alice", "workspace", "app.ts"].join("/");
      const gemScratch = [
        ["", "tmp"].join("/"),
        [".gem", "ini"].join(""),
        ["anti", "gravity"].join(""),
        ["scrat", "ch"].join(""),
        "note.md",
      ].join("/");
      const claudeProj = [
        "~",
        [".clau", "de"].join(""),
        ["proj", "ects"].join(""),
        "session.json",
      ].join("/");

      writeRel(
        dir,
        "src/leaks.ts",
        [
          `const a = "${winLeak.replace(/\\/g, "\\\\")}";`,
          `const b = "${macLeak}";`,
          `const c = "${linuxLeak}";`,
          `const d = "${gemScratch}";`,
          `const e = "${claudeProj}";`,
        ].join("\n"),
      );

      // Safe doc placeholders and lowercase /users/ API paths
      const winSafe = ["C:", "Users", "username", "project"].join("\\");
      const macSafe = ["", "Users", "your-user", "project"].join("/");
      const linuxSafe = ["", "home", "runner", "work"].join("/");
      const apiPath = ["", "v1", "collections", "users", "profiles"].join("/");
      writeRel(
        dir,
        "docs-safe.md",
        [
          `Path: ${winSafe}`,
          `Path: ${macSafe}`,
          `Path: ${linuxSafe}`,
          `Endpoint: ${apiPath}`,
        ].join("\n"),
      );

      const errors: string[] = [];
      validateNeutrality(dir, errors);

      assert.equal(errors.length, 5, `Expected 5 path violations, got:\n${errors.join("\n")}`);
      assert.ok(errors.some((e) => e.includes("(personal_path_windows) in src/leaks.ts:1:")));
      assert.ok(errors.some((e) => e.includes("(personal_path_macos) in src/leaks.ts:2:")));
      assert.ok(errors.some((e) => e.includes("(personal_path_linux) in src/leaks.ts:3:")));
      assert.ok(errors.some((e) => e.includes("(ide_scratch_path) in src/leaks.ts:4:")));
      assert.ok(errors.some((e) => e.includes("(ide_scratch_path) in src/leaks.ts:5:")));
      for (const err of errors) {
        assert.ok(err.includes("[REDACTED]"), `Expected redacted excerpt in: ${err}`);
      }
    });
  });

  it("detects stale repo names, internal plugin/company tokens, and proprietary markings", () => {
    withTempDir((dir) => {
      const staleDxp = ["modern", "dxp", "guidance"].join("-");
      const staleDxc = ["modern", "dxc", "guidance"].join("-");
      const pluginOne = ["two", "fold", "-", "eng"].join("");
      const pluginTwo = ["dx", "-", "ops"].join("");
      const pluginThree = ["r", "b", "a", "-", "govern"].join("");
      const companyName = ["r", "b", "a", " ", "consult", "ing"].join("");
      const markingOne = ["PROPRIETARY", "AND", "CONFIDENTIAL"].join(" ");
      const markingTwo = ["INTERNAL", "USE", "ONLY"].join(" ");
      const markingThree = ["DO", "NOT", "DISTRIBUTE"].join(" ");

      writeRel(
        dir,
        "notes/audit.md",
        [
          `Repo: ${staleDxp} and ${staleDxc}`,
          `Plugins: ${pluginOne}, ${pluginTwo}, ${pluginThree}`,
          `Company: ${companyName}`,
          `Header: ${markingOne}`,
          `Footer: ${markingTwo} / ${markingThree}`,
        ].join("\n"),
      );

      // Normal technical prose discussing NDA/IP should not trigger proprietary_marking
      writeRel(
        dir,
        "notes/safe-ip.md",
        "Client engagements cover proprietary foreground IP vs. reusable open-source accelerators under NDA.",
      );

      const errors: string[] = [];
      validateNeutrality(dir, errors);

      assert.equal(errors.filter((e) => e.includes("safe-ip.md")).length, 0);
      assert.equal(errors.filter((e) => e.includes("(stale_product_name)")).length, 2);
      assert.equal(errors.filter((e) => e.includes("(internal_name)")).length, 4);
      assert.equal(errors.filter((e) => e.includes("(proprietary_marking)")).length, 3);
    });
  });

  it("detects internal hostnames and non-public emails while allowing safe public patterns", () => {
    withTempDir((dir) => {
      const corpUrl = ["https://intranet", "corp/api"].join(".");
      const internalUrl = ["http://svc", "internal:8080/status"].join(".");
      const localUrl = ["https://dev", "localdomain/hook"].join(".");
      const badEmail = ["alice", ["privatecorp", "io"].join(".")].join("@");

      writeRel(
        dir,
        "config/endpoints.txt",
        [corpUrl, internalUrl, localUrl, `Contact: ${badEmail}`].join("\n"),
      );

      // Safe allowlisted public emails, subdomains of example.com, npm scopes, AdobeOrg, and versioned CDN URLs
      const safeEmail = ["security", "example.com"].join("@");
      const noreplyEmail = ["41898282+github-actions[bot]", "users.noreply.github.com"].join("@");
      const safeSubdomain = ["https://sgtm-prod", "internal", "example", "com"].join(".");
      const cdnUrl = "https://cdn.jsdelivr.net/npm/@sitecore-content-sdk/nextjs@1.2.0-rc.1/dist/index.mjs";
      const adobeOrg = "imsOrgId=1234567890ABCDEF@AdobeOrg";
      const razorCall = 'const razor = "// @legacy-xp-adapter\\n@Html.Sitecore().Field(\\"Title\\")";';

      writeRel(
        dir,
        "config/safe.txt",
        [safeEmail, noreplyEmail, safeSubdomain, cdnUrl, adobeOrg, razorCall].join("\n"),
      );

      const errors: string[] = [];
      validateNeutrality(dir, errors);

      assert.equal(errors.filter((e) => e.includes("safe.txt")).length, 0);
      assert.equal(errors.filter((e) => e.includes("(internal_hostname)")).length, 3);
      assert.equal(errors.filter((e) => e.includes("(non_public_email)")).length, 1);
    });
  });

  it("skips binary files, ignored directories, and vendored email checks while still catching vendored local paths", () => {
    withTempDir((dir) => {
      const macLeak = ["", "Users", "alice", "secret"].join("/");
      const vendorEmail = ["contributor", ["chromium", "org"].join(".")].join("@");

      // Skipped directories
      writeRel(dir, ".git/config", macLeak);
      writeRel(dir, "node_modules/pkg/index.js", macLeak);

      // Binary files (by extension and by null byte)
      writeRel(dir, "assets/image.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      writeRel(dir, "bin/blob.dat", Buffer.from(`prefix\0${macLeak}`, "utf8"));

      // Vendored path: email skipped, local path still caught
      writeRel(
        dir,
        "vendor/modern-web-guidance/THIRD_PARTY_NOTICES",
        `Author: ${vendorEmail}\nLocal: ${macLeak}`,
      );

      const errors: string[] = [];
      validateNeutrality(dir, errors);

      assert.equal(errors.length, 1, `Expected only 1 error from vendored local path, got:\n${errors.join("\n")}`);
      assert.ok(errors[0].includes("(personal_path_macos) in vendor/modern-web-guidance/THIRD_PARTY_NOTICES:2:"));
    });
  });
});
