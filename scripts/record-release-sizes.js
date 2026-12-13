import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { RELEASE_SIZES, RELEASE_SIZES_FILE, SIZE_MARGIN_PERCENT, sizeCeilings } from "./size-ceilings.js";

// Records the sizes a release measured; scripts/size-ceilings.js derives every
// ceiling from them.
//
//   node scripts/record-release-sizes.js --release 0.0.30 <folder or file>...
//     Reads the measured sizes the CI package job uploaded for each Node version
//     (the sizes-node-* artifacts: .artifacts/sizes/package.json and
//     browser-bundles.json), takes the largest value of each size, measures
//     docs/search-index.json, and writes scripts/release-sizes.json, the
//     ceiling table in agent_docs/SECOND_ARCHITECTURE.md and the README
//     sentence that quotes the basic entry's ceiling.
//   node scripts/record-release-sizes.js --check
//     Fails when that table or sentence differs from what the release sizes give.

const root = fileURLToPath(new URL("../", import.meta.url));
const ARCHITECTURE = "agent_docs/SECOND_ARCHITECTURE.md";
const README = "README.md";
const SEARCH_INDEX = "docs/search-index.json";
const HEADING = "### Browser bundle regression ceilings";
const README_SENTENCE = /current [\d,]+-byte gzip regression ceiling/;

const bytes = value => `${value.toLocaleString("en-US")} bytes`;

/** The ceiling table of agent_docs/SECOND_ARCHITECTURE.md for the given release sizes. */
export function ceilingTable(sizes = RELEASE_SIZES) {
  const ceilings = sizeCeilings(sizes).browserBundleGzipBytes;
  return [
    `| Entry | Release size (${sizes.release}) | Gzip ceiling |`,
    "| --- | --- | --- |",
    ...Object.entries(sizes.browserBundleGzipBytes)
      .map(([entry, measured]) => `| \`${entry}\` | ${bytes(measured)} | ${bytes(ceilings[entry])} |`)
  ].join("\n");
}

/** The architecture text with its ceiling table replaced. */
export function rewriteArchitecture(text, sizes = RELEASE_SIZES) {
  const lines = text.split("\n");
  const heading = lines.indexOf(HEADING);
  if (heading < 0) throw new Error(`${ARCHITECTURE} has no "${HEADING}" section.`);
  const start = lines.findIndex((line, index) => index > heading && line.startsWith("| Entry |"));
  const next = lines.findIndex((line, index) => index > heading && /^#{1,3} /.test(line));
  if (start < 0 || (next >= 0 && start > next)) throw new Error(`The "${HEADING}" section has no ceiling table.`);
  let end = start;
  while (end < lines.length && lines[end].startsWith("|")) end += 1;
  const after = lines.slice(end).join("\n");
  const margin = after.search(/margin \d+%/);
  if (margin < 0 || (next >= 0 && margin > after.indexOf(lines[next]))) {
    throw new Error(`The "${HEADING}" section no longer states the margin.`);
  }
  const stated = after.slice(0, margin) + after.slice(margin).replace(/margin \d+%/, `margin ${SIZE_MARGIN_PERCENT}%`);
  return [...lines.slice(0, start), ceilingTable(sizes)].join("\n") + "\n" + stated;
}

/** The README text with the basic entry's ceiling in its sentence. */
export function rewriteReadme(text, sizes = RELEASE_SIZES) {
  if (!README_SENTENCE.test(text)) throw new Error(`${README} no longer quotes the basic entry's gzip ceiling.`);
  const basic = sizeCeilings(sizes).browserBundleGzipBytes["ggaction/basic"];
  return text.replace(README_SENTENCE, `current ${basic.toLocaleString("en-US")}-byte gzip regression ceiling`);
}

function measuredFiles(target) {
  const stats = statSync(target);
  if (stats.isFile()) return target.endsWith(".json") ? [target] : [];
  return readdirSync(target).flatMap(name => measuredFiles(path.join(target, name)));
}

/** The largest value of each size over the measurement files, and the Node versions they came from. */
export function largestMeasured(records) {
  const largest = { browserBundleGzipBytes: {}, package: {} };
  const nodes = new Set();
  for (const record of records) {
    const into = record.kind === "browser-bundles" ? largest.browserBundleGzipBytes
      : record.kind === "package" ? largest.package : undefined;
    if (into === undefined) continue;
    nodes.add(record.node);
    for (const [name, value] of Object.entries(record.values)) {
      if (!Number.isInteger(value) || value < 0) throw new Error(`Measured ${record.kind} size "${name}" is not a byte count: ${value}.`);
      into[name] = Math.max(into[name] ?? 0, value);
    }
  }
  return { ...largest, nodes: [...nodes].sort() };
}

function released(version) {
  return readFileSync(path.join(root, "CHANGELOG.md"), "utf8").includes(`\n## [${version}] - `);
}

export function recordReleaseSizes({ release, targets }) {
  if (!released(release)) throw new Error(`CHANGELOG.md has no release ${release}.`);
  const records = targets.flatMap(measuredFiles).map(file => JSON.parse(readFileSync(file, "utf8")));
  const measured = largestMeasured(records);
  const missing = [
    ...Object.keys(RELEASE_SIZES.browserBundleGzipBytes).filter(entry => measured.browserBundleGzipBytes[entry] === undefined),
    ...Object.keys(RELEASE_SIZES.package).filter(name => measured.package[name] === undefined).map(name => `package ${name}`)
  ];
  if (missing.length) throw new Error(`No measurement for ${missing.join(", ")}.`);
  const sizes = {
    release,
    source: `Largest of ${measured.nodes.join(", ")} measured by the CI package job for ${release}; search index: ${SEARCH_INDEX} of ${release}.`,
    browserBundleGzipBytes: Object.fromEntries(Object.keys(RELEASE_SIZES.browserBundleGzipBytes)
      .map(entry => [entry, measured.browserBundleGzipBytes[entry]])),
    package: Object.fromEntries(Object.keys(RELEASE_SIZES.package).map(name => [name, measured.package[name]])),
    searchIndexBytes: statSync(path.join(root, SEARCH_INDEX)).size
  };
  writeFileSync(RELEASE_SIZES_FILE, `${JSON.stringify(sizes, null, 2)}\n`);
  for (const [file, rewrite] of [[ARCHITECTURE, rewriteArchitecture], [README, rewriteReadme]]) {
    const absolute = path.join(root, file);
    writeFileSync(absolute, rewrite(readFileSync(absolute, "utf8"), sizes));
  }
  return { sizes, nodes: measured.nodes };
}

/** The documents that quote a ceiling and differ from what the release sizes give. */
export function staleCeilingDocuments() {
  return [[ARCHITECTURE, rewriteArchitecture], [README, rewriteReadme]].filter(([file, rewrite]) => {
    const text = readFileSync(path.join(root, file), "utf8");
    return rewrite(text) !== text;
  }).map(([file]) => file);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  if (args.includes("--check")) {
    const stale = staleCeilingDocuments();
    if (stale.length) {
      process.stderr.write(`Ceilings in ${stale.join(" and ")} differ from scripts/release-sizes.json; run node scripts/record-release-sizes.js.\n`);
      process.exitCode = 1;
    }
  } else {
    const at = args.indexOf("--release");
    const release = at >= 0 ? args[at + 1] : undefined;
    const targets = args.filter((arg, index) => arg !== "--release" && index !== at + 1);
    if (!release || targets.length === 0) {
      process.stderr.write("Usage: node scripts/record-release-sizes.js --release <version> <measured sizes folder or file>...\n");
      process.exitCode = 2;
    } else {
      const { sizes, nodes } = recordReleaseSizes({ release, targets });
      if (nodes.length < 3) process.stderr.write(`Only ${nodes.join(", ")} measured: the release sizes should be the largest over Node 20, 22 and 24.\n`);
      process.stdout.write(`${JSON.stringify({ margin: `${SIZE_MARGIN_PERCENT}%`, sizes, ceilings: sizeCeilings(sizes) }, null, 2)}\n`);
    }
  }
}
