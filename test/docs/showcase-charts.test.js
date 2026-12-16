import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { DOCUMENTATION_WORKFLOWS, SHOWCASE_CHARTS, publicExamples } from "../../examples/registry.js";
import { SHOWCASE_DATASETS } from "../../examples/showcase-data.js";
import { showcaseImages } from "../../scripts/generate-doc-images.js";
import { SHOWCASE_PAGES } from "../../scripts/generate-doc-showcase.js";
import { readDocChartCatalog } from "../../scripts/doc-chart-catalog.js";
import { renderToSVG } from "../../src/renderers/svg.js";
import { deserializeProgram, serializeProgram } from "../../src/persistence.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const read = file => readFileSync(path.join(root, file));
// Each SVG render draws a fresh clip-path id prefix; the drawing itself must match.
const svgOf = program => renderToSVG(program).replace(/ggaction-clip-[a-z0-9]+-/g, "ggaction-clip-");

test("pins every showcase data file to its recorded source, license, and bytes", () => {
  const manifest = JSON.parse(read("data/showcase/manifest.json"));
  const files = Object.values(SHOWCASE_DATASETS).map(dataset => path.basename(dataset.file)).sort();
  assert.deepEqual(Object.keys(manifest).sort(), files);
  for (const [file, entry] of Object.entries(manifest)) {
    const bytes = read(`data/showcase/${file}`);
    assert.equal(entry.bytes, bytes.length, file);
    assert.equal(entry.sha256, createHash("sha256").update(bytes).digest("hex"), file);
    for (const key of ["name", "url", "origin", "license", "attribution", "retrievedAt"]) {
      assert.equal(typeof entry[key], "string", `${file} ${key}`);
      assert.ok(entry[key].length > 0, `${file} ${key}`);
    }
  }
});

test("lists every showcase chart in the gallery and once on each owning page", () => {
  const catalog = new Map(readDocChartCatalog(read("docs/_data/chart_examples.yml").toString())
    .map(entry => [entry.id, entry]));
  assert.deepEqual(Object.keys(SHOWCASE_PAGES).sort(), SHOWCASE_CHARTS.map(chart => chart.id).sort());
  for (const chart of SHOWCASE_CHARTS) {
    const entry = catalog.get(chart.id);
    assert.ok(entry, `${chart.id} catalog entry`);
    assert.notEqual(entry.figure_only, true, `${chart.id} stays in the gallery`);
    assert.equal(entry.example, `/examples/${chart.id}/`);
    assert.deepEqual([entry.width, entry.height], [chart.width * 2, chart.height * 2]);
    for (const owner of [SHOWCASE_PAGES[chart.id]].flat()) {
      const page = read(owner).toString();
      assert.equal(page.split(`<!-- showcase-program:${chart.id}:start -->`).length, 2, `${chart.id} on ${owner}`);
    }
  }
});

test("renders every showcase chart deterministically and restores it from a snapshot", () => {
  for (const definition of showcaseImages) {
    const program = definition.createProgram();
    const svg = svgOf(program);
    assert.match(svg, new RegExp(`width="${definition.width}"`), definition.id);
    assert.equal(svgOf(definition.createProgram()), svg, `${definition.id} is deterministic`);
    assert.equal(svgOf(deserializeProgram(serializeProgram(program))), svg, `${definition.id} restores`);
  }
});

// The browser page and the documentation image are both sized from the
// registry, so a workflow whose program changed shape must be recorded again.
test("records every documentation workflow at the Canvas its program draws", () => {
  const recorded = [], drawn = [];
  for (const workflow of DOCUMENTATION_WORKFLOWS) {
    const canvas = workflow.createProgram(workflow.data).graphicSpec.objects.canvas.properties;
    recorded.push([workflow.id, workflow.width, workflow.height]);
    drawn.push([workflow.id, canvas.width, canvas.height]);
  }
  assert.ok(recorded.length > 0);
  assert.deepEqual(recorded, drawn);
});

// A browser page reports the size it drew; the registry states the size it
// expects the page to report. That is a second copy of the recorded size.
test("the size an example's browser page is expected to report is its recorded size", () => {
  const stated = [], recorded = [];
  for (const example of publicExamples({ browser: true })) {
    const expected = example.browser.state?.expected;
    if (expected?.width === undefined && expected?.height === undefined) continue;
    stated.push([example.id, expected.width, expected.height]);
    recorded.push([example.id, example.width, example.height]);
  }
  assert.ok(stated.length > 0);
  assert.deepEqual(stated, recorded);
});
