import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { MARGIN_NOTE, passesMargin } from "../../scripts/generate-doc-showcase.js";

// The layout makes room for titles, legends, and axes, so a page that teaches
// charts does not size margins by hand. A program that does pass `margin` must
// say why on the page: a generated copy of an example carries MARGIN_NOTE (the
// example is a pixel-comparison fixture), and any other block is preceded by
// prose that mentions the margin.

const root = new URL("../../", import.meta.url);
const read = relative => readFileSync(new URL(relative, root), "utf8");
const pages = [
  ...["docs/tutorials", "docs/recipes"].flatMap(folder =>
    readdirSync(new URL(`${folder}/`, root)).filter(name => name.endsWith(".md")).map(name => `${folder}/${name}`)),
  "docs/getting-started.md",
  "README.md"
];

// The prose before a block, without code, markup comments, and callouts.
function proseBefore(source, index) {
  return source.slice(0, index)
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .slice(-600);
}

test("every documentation program that passes a margin says why", () => {
  const unexplained = [];
  let explained = 0;
  for (const page of pages) {
    const source = read(page);
    const regions = [...source.matchAll(
      /<!-- (workflow-program|showcase-program:[^ ]+):start -->([\s\S]*?)<!-- \1:end -->/g
    )].map(match => ({ start: match.index, end: match.index + match[0].length, text: match[2] }));
    for (const match of source.matchAll(/```(?:js|javascript)\n([\s\S]*?)```/g)) {
      if (!passesMargin(match[1])) continue;
      const region = regions.find(candidate => candidate.start <= match.index && match.index <= candidate.end);
      const banner = source.slice(Math.max(0, match.index - 1200), match.index)
        .match(/<!-- snippet-context:start -->([\s\S]*?)<!-- snippet-context:end -->\s*$/)?.[1] ?? "";
      // The reason comes before the program a reader copies.
      const stated = region ? source.slice(region.start, match.index).includes(MARGIN_NOTE)
        : banner.includes(MARGIN_NOTE) || /\bmargins?\b/i.test(proseBefore(source, match.index));
      if (stated) explained += 1;
      else unexplained.push(`${page}:${source.slice(0, match.index).split("\n").length}`);
    }
  }
  assert.deepEqual(unexplained, [], "pass no margin, or say on the page why this program needs one");
  assert.ok(explained > 0);
});

// Examples that keep a margin for a recorded reason other than a pixel baseline.
const MARGIN_KEPT = Object.freeze({
  // Without its margin, encodeR({ field, mapping: false }) after createRosePlot
  // re-measures the guides and the measured arc refuses ("Measured Arc requires
  // equal-angle categorical theta and count or sum radius."): a library defect.
  "readme-rose-sequence": "measured rose layout refuses a value radius",
  // The sunburst in this folder keeps its margin: without it the partition plot
  // throws an untyped RangeError ("Partition radii must fit inside the polar
  // frame."), a library defect. The treemap beside it passes none.
  "world-population-treemap": "sunburst partition radii exceed the measured polar frame",
  // The Quarto page loads the pinned 0.0.13 release from a CDN, which predates
  // the measured default margin; its program is written for that release.
  "quarto-ojs": "runs against the pinned 0.0.13 CDN release",
  // test/browser drags selection handles and clicks marks at pixel positions in
  // these charts (interaction-handles, interaction-session and their siblings).
  "inspect-chart": "browser interaction tests act at pixel positions in it"
});

// An example passes no margin unless it is a pixel-comparison fixture: a chart
// slice under test/charts draws its hand-placed primitive baseline from it.
test("an example sizes a margin only when a primitive baseline is drawn from it", () => {
  const examples = new URL("examples/", root);
  const charts = new URL("test/charts/", root);
  const files = directory => readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? files(new URL(`${entry.name}/`, directory)) : entry.name.endsWith(".js") ? [new URL(entry.name, directory)] : []);
  const chartFiles = files(charts);
  const fixtures = new Set();
  for (const file of chartFiles) {
    const slice = file.href.slice(charts.href.length).split("/")[0];
    const hasBaseline = chartFiles.some(other => other.href.startsWith(new URL(`${slice}/`, charts).href) && other.href.endsWith("primitive.program.js"));
    if (!hasBaseline) continue;
    for (const match of readFileSync(file, "utf8").matchAll(/examples\/([a-z0-9-]+)\//g)) fixtures.add(match[1]);
  }
  const sized = readdirSync(examples, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name)
    .filter(name => files(new URL(`${name}/`, examples)).some(file => /\bmargin\s*[:=]|\bmargin\b\s*[,}]/.test(readFileSync(file, "utf8"))));
  assert.deepEqual(sized.filter(name => !fixtures.has(name) && !(name in MARGIN_KEPT)), [],
    "leave margin out of an example that is not a pixel fixture");
});

// A complete plot skips a row whose encoded value is missing and reports it
// (`missing-input`), so a page program that draws one does not filter such rows
// first. A program built from a mark and its encoders still filters: those
// refuse a row whose position is not a finite number.
test("no hand-written page program pre-filters rows with missing values", () => {
  const filtered = [];
  for (const page of pages) {
    const source = read(page);
    const regions = [...source.matchAll(
      /<!-- (workflow-program|showcase-program:[^ ]+):start -->([\s\S]*?)<!-- \1:end -->/g
    )].map(match => [match.index, match.index + match[0].length]);
    for (const match of source.matchAll(/```(?:js|javascript)\n([\s\S]*?)```/g)) {
      if (regions.some(([start, end]) => start <= match.index && match.index <= end)) continue;
      if (/\.create\w+Plot\(/.test(match[1]) && /\.filter\([^;]*Number\.isFinite\((?!Date\.parse)/.test(match[1])) {
        filtered.push(`${page}:${source.slice(0, match.index).split("\n").length}`);
      }
    }
  }
  assert.deepEqual(filtered, []);
});
