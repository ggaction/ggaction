import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  createGettingStartedChart
} from "../../examples/getting-started/program.js";
import { renderToSVG } from "../../src/renderers/svg.js";

function read(relative) {
  return readFileSync(new URL(`../../${relative}`, import.meta.url), "utf8");
}

test("keeps the first chart identifiable without color alone", () => {
  const cars = JSON.parse(read("data/cars.json"));
  const program = createGettingStartedChart(cars);
  const facade = program.trace.children.at(-1);
  const guides = facade.children.at(-1);
  const legend = program.semanticSpec.guides.legend.series;

  assert.deepEqual(facade.children.map(child => child.op), [
    "createPointMark",
    "encodeX",
    "encodeY",
    "encodeColor",
    "encodeShape",
    "createGuides"
  ]);
  assert.deepEqual(guides.children.map(child => child.op), [
    "createAxes",
    "createGrid",
    "createLegend"
  ]);
  assert.deepEqual(legend.channels, ["color", "shape"]);
  assert.deepEqual(legend.scales, ["color", "shape"]);
  assert.deepEqual(
    program.graphicSpec.objects.seriesLegendLabels.items.map(
      item => item.properties.text
    ),
    ["USA", "Japan", "Europe"]
  );
  const items = program.graphicSpec.objects.cars.items;
  assert.equal(items.length, 392);
  const shapeByOrigin = new Map();
  for (const [index, row] of program.semanticSpec.datasets[0].values.entries()) {
    shapeByOrigin.set(row.Origin, items[index].type ?? "circle");
  }
  assert.deepEqual([...shapeByOrigin], [["USA", "circle"], ["Japan", "rect"], ["Europe", "path"]]);
  // The layout makes room for the legend: the example and its copies set no margin.
  const objects = program.graphicSpec.objects;
  const legendLeft = Math.min(...objects.seriesLegendLabels.items.map(item => item.properties.x));
  const legendRight = Math.max(...objects.seriesLegendLabels.items.map(item => item.properties.x));
  const plotRight = objects.xAxisLine.properties.x2;
  assert.ok(legendRight < objects.canvas.properties.width, "the legend stays on the Canvas");
  assert.ok(plotRight < legendLeft, "the plot ends before the legend labels");

  assert.match(read("README.md"), /createCanvas\(\{ width: 640, height: 400 \}\)/);
  assert.match(read("README.md"), /shape: "origin"/);
  const faded = program.editPointMark({ target: "cars", opacity: 0.5 });
  assert.deepEqual(faded.trace.children.map(step => step.op),
    ["createCanvas", "createData", "createScatterPlot", "editPointMark"]);
  assert.equal(program.trace.children.at(-1).op, "createScatterPlot");
  assert.match(renderToSVG(faded), /^<svg /);
  assert.match(read("docs/getting-started.md"), /createCanvas\(\{ width: 640, height: 400 \}\)/);
  assert.match(read("docs/getting-started.md"), /shape: "Origin"/);
  assert.match(read("docs/getting-started.md"), /getting-started-chart\.html/);
  assert.match(
    read("docs/_includes/getting-started-chart.html"),
    /assets\/images\/getting-started\.png/
  );

  for (const source of [read("README.md"), read("docs/getting-started.md"), read("examples/getting-started/index.html")]) {
    const canvas = source.match(/<canvas[^>]*id="chart"[^>]*aria-label="([^"]+)"[^>]*>([\s\S]*?)<\/canvas>/);
    assert.ok(canvas, "The chart needs an accessible name and fallback content");
    assert.ok(canvas[1].trim().length > 10);
    assert.ok(canvas[2].trim().length > 10);
  }
});
