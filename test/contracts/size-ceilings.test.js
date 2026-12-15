import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { BROWSER_BUNDLE_GZIP_LIMITS } from "../../scripts/browser-bundle-size.js";
import { SEARCH_INDEX_MAX_BYTES } from "../../scripts/generate-doc-search-index.js";
import { PACKAGE_LIMITS } from "../../scripts/package-artifact.js";
import { ceilingTable, largestMeasured, rewriteArchitecture, rewriteReadme } from "../../scripts/record-release-sizes.js";
import {
  RELEASE_SIZES, SIZE_MARGIN_PERCENT, SIZE_STEPS, recordMeasuredSizes, sizeCeiling, sizeCeilings
} from "../../scripts/size-ceilings.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = file => readFileSync(path.join(root, file), "utf8");

test("a ceiling is the release size plus the stated margin, rounded up to its step", () => {
  assert.equal(SIZE_MARGIN_PERCENT, 22);
  assert.equal(sizeCeiling(10_000), 12_000);
  assert.equal(sizeCeiling(12_500), 15_000);
  assert.equal(sizeCeiling(12_501), 16_000);
  assert.equal(sizeCeiling(1288, SIZE_STEPS.entries), 1550);
  const factor = (100 + SIZE_MARGIN_PERCENT) / 100;
  for (const measured of [1, 999, 27_461, 804_801, 1_895_091]) {
    const ceiling = sizeCeiling(measured);
    assert.ok(ceiling >= measured * factor - 1e-6 && ceiling - measured * factor < SIZE_STEPS.bytes, String(measured));
  }
  assert.throws(() => sizeCeiling(1.5), TypeError);
});

test("every enforced ceiling is derived from the release sizes, none is written by hand", () => {
  const ceilings = sizeCeilings();
  assert.deepEqual(BROWSER_BUNDLE_GZIP_LIMITS, ceilings.browserBundleGzipBytes);
  assert.deepEqual(PACKAGE_LIMITS, ceilings.package);
  assert.equal(SEARCH_INDEX_MAX_BYTES, ceilings.searchIndexBytes);
  for (const [file, owner] of [
    ["scripts/browser-bundle-size.js", "BROWSER_BUNDLE_GZIP_LIMITS"],
    ["scripts/package-artifact.js", "PACKAGE_LIMITS"],
    ["scripts/generate-doc-search-index.js", "SEARCH_INDEX_MAX_BYTES"]
  ]) {
    assert.match(read(file), new RegExp(`export const ${owner} = sizeCeilings\\(\\)\\.`), file);
  }
});

test("the release sizes name a released version and cover every measured entry", () => {
  const changelog = read("CHANGELOG.md");
  assert.ok(changelog.includes(`\n## [${RELEASE_SIZES.release}] - `), RELEASE_SIZES.release);
  const parts = version => version.split(".").map(Number);
  const [release, current] = [parts(RELEASE_SIZES.release), parts(JSON.parse(read("package.json")).version)];
  const differs = release.findIndex((part, index) => part !== current[index]);
  assert.ok(differs < 0 || release[differs] < current[differs], "the release sizes are not from a later version");
  // The entries the package consumer measures are the entries with a size.
  const consumer = read("scripts/package-consumer.js");
  const measured = [...consumer.matchAll(/bundle\("([^"]+)"\)/g)].map(match => match[1]).sort();
  assert.deepEqual(Object.keys(RELEASE_SIZES.browserBundleGzipBytes).sort(), measured);
  assert.deepEqual(Object.keys(RELEASE_SIZES.package).sort(), ["entries", "packedBytes", "unpackedBytes"]);
  assert.ok(Number.isInteger(RELEASE_SIZES.searchIndexBytes));
});

test("release sizes are the largest measurement over the Node versions", () => {
  const largest = largestMeasured([
    { kind: "browser-bundles", node: "v20.0.0", values: { ggaction: 10, "ggaction/basic": 7 } },
    { kind: "browser-bundles", node: "v24.0.0", values: { ggaction: 12, "ggaction/basic": 6 } },
    { kind: "package", node: "v22.0.0", values: { entries: 3, packedBytes: 40, unpackedBytes: 90 } },
    { kind: "unrelated", node: "v18.0.0", values: { ggaction: 99 } }
  ]);
  assert.deepEqual(largest, {
    browserBundleGzipBytes: { ggaction: 12, "ggaction/basic": 7 },
    package: { entries: 3, packedBytes: 40, unpackedBytes: 90 },
    nodes: ["v20.0.0", "v22.0.0", "v24.0.0"]
  });
  assert.throws(() => largestMeasured([{ kind: "package", node: "v20.0.0", values: { entries: "3" } }]), /not a byte count/);
});

test("a check records what it measured before comparing it with the ceiling", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "ggaction-sizes-"));
  try {
    recordMeasuredSizes("package", { entries: 1, packedBytes: 2, unpackedBytes: 3 }, directory);
    const record = JSON.parse(readFileSync(path.join(directory, "package.json"), "utf8"));
    assert.deepEqual(record, {
      kind: "package", node: process.version, platform: process.platform,
      values: { entries: 1, packedBytes: 2, unpackedBytes: 3 }
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  for (const file of ["scripts/package-artifact.js", "scripts/package-consumer.js"]) {
    assert.match(read(file), /recordMeasuredSizes\(/, file);
  }
  // CI keeps every Node version's measurements for the release that follows.
  const ci = read(".github/workflows/ci.yml");
  assert.match(ci, /name: sizes-node-\$\{\{ matrix\.node-version \}\}/);
  assert.match(ci, /path: \.artifacts\/sizes/);
});

test("the architecture page and the current CHANGELOG section quote the margin in force", () => {
  assert.match(read("agent_docs/SECOND_ARCHITECTURE.md"), new RegExp(`margin ${SIZE_MARGIN_PERCENT}%`));
  const changelog = read("CHANGELOG.md");
  const start = changelog.indexOf("\n## ");
  const current = changelog.slice(start, changelog.indexOf("\n## ", start + 1));
  const quoted = current.split("\n").filter(line => line.includes("scripts/size-ceilings.js"))
    .flatMap(line => [...line.matchAll(/(\d+)%/g)].map(match => Number(match[1])));
  assert.ok(quoted.length > 0, "the current CHANGELOG section states the size margin");
  assert.deepEqual([...new Set(quoted)], [SIZE_MARGIN_PERCENT], "the CHANGELOG quotes the margin scripts/size-ceilings.js uses");
});

test("the documents that quote a ceiling are rewritten from the release sizes", () => {
  const sizes = {
    ...RELEASE_SIZES,
    release: "9.9.9",
    browserBundleGzipBytes: { ...RELEASE_SIZES.browserBundleGzipBytes, "ggaction/basic": 500_000 }
  };
  const architecture = rewriteArchitecture(read("agent_docs/SECOND_ARCHITECTURE.md"), sizes);
  assert.ok(architecture.includes(ceilingTable(sizes)));
  const basic = sizeCeiling(500_000).toLocaleString("en-US");
  assert.ok(architecture.includes(`| \`ggaction/basic\` | 500,000 bytes | ${basic} bytes |`));
  assert.match(architecture, new RegExp(`margin ${SIZE_MARGIN_PERCENT}%`));
  assert.ok(rewriteReadme(read("README.md"), sizes).includes(`at most ${basic} bytes gzipped`));
});
