import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { gzipSync } from "node:zlib";
import {
  extractTarEntries,
  syncWebFromTarballBuffer,
  verifyTarballIntegrity,
} from "../src/build/sync-web.ts";

function buildTarHeader(
  name: string,
  size: number,
  typeFlag: string,
  prefix = "",
): Buffer {
  const header = Buffer.alloc(512, 0);
  header.write(name, 0, 100, "utf8");
  header.write(typeFlag === "5" ? "0000755\0" : "0000644\0", 100, 8, "ascii");
  header.write("0000000\0", 108, 8, "ascii");
  header.write("0000000\0", 116, 8, "ascii");
  header.write(size.toString(8).padStart(11, "0") + "\0", 124, 12, "ascii");
  header.write("00000000000\0", 136, 12, "ascii");
  header.fill(0x20, 148, 156); // checksum placeholder
  header.write(typeFlag, 156, 1, "ascii");
  header.write("ustar\0", 257, 6, "ascii");
  header.write("00", 263, 2, "ascii");
  if (prefix) {
    header.write(prefix, 345, 155, "utf8");
  }
  let checksum = 0;
  for (let i = 0; i < 512; i++) {
    checksum += header[i];
  }
  header.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, 8, "ascii");
  return header;
}

function buildTarEntry(
  name: string,
  data: Buffer,
  typeFlag = "0",
  prefix = "",
): Buffer {
  const header = buildTarHeader(name, data.length, typeFlag, prefix);
  const padLen = (512 - (data.length % 512)) % 512;
  return Buffer.concat([header, data, Buffer.alloc(padLen, 0)]);
}

function makePaxRecord(key: string, value: string): Buffer {
  const body = ` ${key}=${value}\n`;
  let totalLen = Buffer.byteLength(body, "utf8") + 1;
  while (true) {
    const candidate = `${totalLen}${body}`;
    const actualLen = Buffer.byteLength(candidate, "utf8");
    if (actualLen === totalLen) {
      return Buffer.from(candidate, "utf8");
    }
    totalLen = actualLen;
  }
}

describe("Upstream modern-web-guidance sync helpers (offline)", () => {
  it("extracts ustar prefix entries and PAX extended long paths and rejects traversal", () => {
    const paxPath = "package/skills/modern-web-guidance/guides/css/very-long-guide-name-for-pax.md";
    const tar = Buffer.concat([
      buildTarEntry("SKILL.md", Buffer.from("skill-body"), "0", "package/skills/modern-web-guidance"),
      buildTarEntry("PaxHeader/guide.md", makePaxRecord("path", paxPath), "x"),
      buildTarEntry("truncated-name", Buffer.from("# Long Guide\n"), "0"),
      Buffer.alloc(1024, 0),
    ]);

    const entries = extractTarEntries(tar);
    assert.equal(entries.length, 2);
    assert.equal(entries[0].path, "package/skills/modern-web-guidance/SKILL.md");
    assert.equal(entries[0].data.toString("utf8"), "skill-body");
    assert.equal(entries[1].path, paxPath);
    assert.equal(entries[1].data.toString("utf8"), "# Long Guide\n");

    const unsafeTar = Buffer.concat([
      buildTarEntry("../../evil.txt", Buffer.from("nope"), "0"),
      Buffer.alloc(1024, 0),
    ]);
    assert.throws(() => extractTarEntries(unsafeTar), /Unsafe parent traversal/);
  });

  it("verifies sha512 integrity and sha1 shasum and rejects mismatches", () => {
    const sample = Buffer.from("sample tarball bytes", "utf8");
    const sha512 = `sha512-${createHash("sha512").update(sample).digest("base64")}`;
    const sha1 = createHash("sha1").update(sample).digest("hex");

    verifyTarballIntegrity(sample, sha512, sha1);
    assert.throws(() => verifyTarballIntegrity(sample, "sha512-deadbeef", sha1), /integrity mismatch/);
    assert.throws(() => verifyTarballIntegrity(sample, sha512, "0000"), /shasum mismatch/);
  });

  it("syncs synthetic modern-web-guidance tarball into vendor/ preserving binary bytes", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "mdg-sync-web-"));
    try {
      const binaryBytes = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x00, 0xff, 0xfe, 0x01, 0x02]);
      const tar = Buffer.concat([
        buildTarEntry("package/LICENSE", Buffer.from("Apache License 2.0\n"), "0"),
        buildTarEntry("package/THIRD_PARTY_NOTICES", Buffer.from("Notice\n"), "0"),
        buildTarEntry("package/README.md", Buffer.from("ignored root readme"), "0"),
        buildTarEntry(
          "package/skills/modern-web-guidance/SKILL.md",
          Buffer.from("---\nname: modern-web-guidance\ndescription: Test. DO NOT trigger for backend.\n---\n"),
          "0",
        ),
        buildTarEntry(
          "package/skills/modern-web-guidance/modern-web.mjs",
          Buffer.from("#!/usr/bin/env node\nconsole.log('ok');\n"),
          "0",
        ),
        buildTarEntry(
          "package/skills/modern-web-guidance/package.json",
          Buffer.from('{"name":"modern-web-guidance","type":"module"}\n'),
          "0",
        ),
        buildTarEntry(
          "package/skills/modern-web-guidance/gen/guides.json",
          Buffer.from("[]\n"),
          "0",
        ),
        buildTarEntry(
          "package/skills/modern-web-guidance/gen/query-words.i8",
          binaryBytes,
          "0",
        ),
        buildTarEntry(
          "package/skills/modern-web-guidance/guides/css/demo.md",
          Buffer.from("# Demo CSS Guide\n"),
          "0",
        ),
        Buffer.alloc(1024, 0),
      ]);

      const tgz = gzipSync(tar);
      const integrity = `sha512-${createHash("sha512").update(tgz).digest("base64")}`;

      const res = syncWebFromTarballBuffer(tmpRoot, tgz, {
        version: "9.9.9-test",
        tarball: "https://example.invalid/mwg.tgz",
        integrity,
        build: false,
      });

      assert.equal(res.version, "9.9.9-test");
      assert.equal(res.guideCount, 1);

      const vendorDir = path.join(tmpRoot, "vendor", "modern-web-guidance");
      assert.ok(fs.existsSync(path.join(vendorDir, "LICENSE")));
      assert.ok(fs.existsSync(path.join(vendorDir, "THIRD_PARTY_NOTICES")));
      assert.equal(fs.existsSync(path.join(vendorDir, "README.md")), false);

      const roundTrippedBinary = fs.readFileSync(
        path.join(vendorDir, "skill", "gen", "query-words.i8"),
      );
      assert.ok(roundTrippedBinary.equals(binaryBytes), "binary bytes must be preserved verbatim");

      const upstreamMeta = JSON.parse(
        fs.readFileSync(path.join(vendorDir, "UPSTREAM.json"), "utf8"),
      ) as { version: string; guideCount: number; guidesLicense: string };
      assert.equal(upstreamMeta.version, "9.9.9-test");
      assert.equal(upstreamMeta.guideCount, 1);
      assert.equal(upstreamMeta.guidesLicense, "CC-BY-4.0");
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
