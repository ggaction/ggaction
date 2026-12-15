import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { readDocChartCatalog } from "../../scripts/doc-chart-catalog.js";

// One order for the tutorials: the page manifest (sidebar, previous/next, LLM
// order) and the tutorials index cards (tutorial_order) list them alike, and
// the first ones teach the common charts before interaction and polar charts.

const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
const pages = [...read("docs/_data/pages.yml").matchAll(/^- title:\s+(.+)\n((?: {2}.+\n?)+)/gm)]
  .map(match => Object.fromEntries([["title", match[1]], ...[...match[2].matchAll(/^ {2}([a-z_]+):\s*(.+)$/gm)]
    .map(property => [property[1], property[2]])]));

test("the manifest and the tutorials index give the tutorials one order", () => {
  const manifest = pages.filter(page => page.parent === "/tutorials/").map(page => page.url);
  const cards = readDocChartCatalog(read("docs/_data/chart_examples.yml"))
    .filter(chart => chart.tutorial_order !== undefined)
    .sort((left, right) => Number(left.tutorial_order) - Number(right.tutorial_order))
    .map(chart => chart.url);
  assert.deepEqual(cards, manifest);
  assert.deepEqual(manifest.slice(0, 4), [
    "/tutorials/scatterplot/", "/tutorials/grouped-bar/", "/tutorials/line-chart/", "/tutorials/histogram/"
  ]);
});

test("troubleshooting and the error reference sit together in the start group", () => {
  const group = url => pages.find(page => page.url === url)?.nav_group;
  assert.equal(group("/troubleshooting/"), "start");
  assert.equal(group("/errors-and-recovery/"), "start");
  const order = url => Number(pages.find(page => page.url === url).nav_order);
  assert.equal(order("/errors-and-recovery/"), order("/troubleshooting/") + 1);
});

test("pages sit under the section that owns their topic", () => {
  const parent = url => pages.find(page => page.url === url);
  assert.equal(parent("/version/").parent, "/versioning/");
  assert.equal(parent("/concepts/authoring-conventions/").nav_group, "concepts");
});

test("the examples index names every examples folder and is current", async () => {
  const { readdirSync } = await import("node:fs");
  const { generateExamplesReadme } = await import("../../scripts/generate-examples-readme.js");
  await generateExamplesReadme({ check: true });
  const index = read("examples/README.md");
  const folders = readdirSync(new URL("../../examples/", import.meta.url), { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => entry.name);
  assert.deepEqual(folders.filter(name => !index.includes(`(./${name}/`)), []);
});
