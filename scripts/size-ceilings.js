import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// One policy for every size ceiling the checks enforce: the browser bundles
// (scripts/browser-bundle-size.js), the packed package
// (scripts/package-artifact.js) and the documentation search index
// (scripts/generate-doc-search-index.js).
//
// - scripts/release-sizes.json records what the last release measured. A size
//   that depends on the Node version (gzip output follows the zlib each Node
//   bundles) is the maximum over the CI matrix, Node 20, 22 and 24.
// - A ceiling is that size plus SIZE_MARGIN_PERCENT, rounded up to the size's
//   step. No ceiling is written by hand, so no change raises one to pass.
// - Between releases a change may grow a size up to its ceiling without
//   touching any of this. A change that needs more fails package:check,
//   test:package or the documentation build with the measured size and the
//   ceiling. Make it smaller, or raise SIZE_MARGIN_PERCENT in a commit of its
//   own that says why: that is a policy change and is reviewed as one.
// - After a release passes CI, scripts/record-release-sizes.js reads the
//   sizes-node-* artifacts of that CI run and writes the new release sizes,
//   the ceiling table in agent_docs/SECOND_ARCHITECTURE.md and the README
//   sentence that quotes the basic entry's ceiling.

const root = fileURLToPath(new URL("../", import.meta.url));

// 22 since the append-only editing work that follows 0.0.29. The plot record,
// role words, typed refusals and the intent that edits carry grew the packed
// package to 10.7% over the 0.0.29 artifact (2,097,155 bytes), which took the
// margin from 10 to 12; the inspection surface (listPlots, the typed plot
// record), remove actions named on every card and the statistic and histogram
// rules then reached 12.2% (2,126,155 bytes), with the typed-refusal, option
// vocabulary and layering work of the same upgrade still to land. That work
// (every refusal typed with a way on, one table of neighbouring option words,
// legend settings that wait, the Basic entry's typed stubs) measured 18.2%
// (2,240,571 bytes), which took the margin to 20. The last round of the same
// upgrade (action cards that list each action's refusals, generated action
// facts written one record per line, the examples and pages of editing by
// appending) measured 20.3% (2,279,250 bytes), so the margin is 22. 0.0.30
// records its own sizes, so this margin only spans the one upgrade.
//
// How a release resets it: the release commit that runs
// scripts/record-release-sizes.js (new release sizes, so every ceiling is
// measured from the released artifact again) also sets SIZE_MARGIN_PERCENT back
// to BASE_SIZE_MARGIN_PERCENT and drops this paragraph. A margin above the base
// only ever spans the work between two releases. Every document that quotes
// the margin quotes this number: agent_docs/SECOND_ARCHITECTURE.md (rewritten
// by record-release-sizes.js) and the current CHANGELOG section;
// test/contracts/size-ceilings.test.js checks both.
export const BASE_SIZE_MARGIN_PERCENT = 10;
export const SIZE_MARGIN_PERCENT = 22;
export const SIZE_STEPS = Object.freeze({ bytes: 1000, entries: 10 });
export const RELEASE_SIZES_FILE = path.join(root, "scripts/release-sizes.json");
export const MEASURED_SIZES_DIRECTORY = path.join(root, ".artifacts/sizes");

const freezeDeep = value => {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
};

export const RELEASE_SIZES = freezeDeep(JSON.parse(readFileSync(RELEASE_SIZES_FILE, "utf8")));

/** The ceiling for a size the last release measured: the margin added, rounded up to the step. */
export function sizeCeiling(measured, step = SIZE_STEPS.bytes) {
  if (!Number.isInteger(measured) || measured < 0) throw new TypeError(`A measured size must be a non-negative integer, got ${measured}.`);
  return Math.ceil((measured * (100 + SIZE_MARGIN_PERCENT)) / (100 * step)) * step;
}

/** Every ceiling, derived from the release sizes. */
export function sizeCeilings(sizes = RELEASE_SIZES) {
  return freezeDeep({
    browserBundleGzipBytes: Object.fromEntries(Object.entries(sizes.browserBundleGzipBytes)
      .map(([entry, bytes]) => [entry, sizeCeiling(bytes)])),
    package: {
      entries: sizeCeiling(sizes.package.entries, SIZE_STEPS.entries),
      packedBytes: sizeCeiling(sizes.package.packedBytes),
      unpackedBytes: sizeCeiling(sizes.package.unpackedBytes)
    },
    searchIndexBytes: sizeCeiling(sizes.searchIndexBytes)
  });
}

/**
 * Writes what a check measured to .artifacts/sizes/<kind>.json, before it is
 * compared with the ceiling, so CI can hand the measurements of every Node
 * version to scripts/record-release-sizes.js.
 */
export function recordMeasuredSizes(kind, values, directory = MEASURED_SIZES_DIRECTORY) {
  mkdirSync(directory, { recursive: true });
  writeFileSync(path.join(directory, `${kind}.json`), `${JSON.stringify({
    kind, node: process.version, platform: process.platform, values
  }, null, 2)}\n`);
}
