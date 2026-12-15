import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

import { drawnLayoutIssues, guideBlockOf, markBlocksOf } from "../../support/layoutBounds.js";

const rows = Array.from({ length: 30 }, (_, index) => ({ id: index, u: index, v: (index * 7) % 30, c: "abc"[index % 3] }));

const scatter = () => chart()
  .createCanvas({ width: 360, height: 260 })
  .createData({ id: "d", values: rows, keyField: "id" })
  .createScatterPlot({ id: "m", x: "u", y: "v" })
  .encodeColor({ field: "c" })
  .editLegend({ position: "top" });

// Moves every item of a drawn graphic by (dx, dy), as a layout defect would.
function shifted(program, id, dx, dy) {
  const graphicSpec = structuredClone(program.graphicSpec);
  const object = graphicSpec.objects[id];
  const move = properties => {
    for (const key of ["x", "x1", "x2"]) if (typeof properties[key] === "number") properties[key] += dx;
    for (const key of ["y", "y1", "y2"]) if (typeof properties[key] === "number") properties[key] += dy;
  };
  if (Array.isArray(object.items)) for (const item of object.items) move(item.properties);
  else move(object.properties);
  return { graphicSpec };
}

function center(program, id) {
  const { items } = program.graphicSpec.objects[id];
  return items[Math.floor(items.length / 2)].properties;
}

test("each plot's marks are one block; axis parts, grid lines and labels are not marks", () => {
  const program = scatter().createMarkLabels({});
  const marks = markBlocksOf(program.graphicSpec);
  assert.deepEqual([...marks.keys()], ["m"]);
  assert.equal(marks.get("m"), "plot-main:marks");
  assert.equal(guideBlockOf("colorLegendLabels"), "legend:colorLegend");
  assert.equal(guideBlockOf("m"), undefined);
});

test("a chart the library lays out has no layout issue", () => {
  assert.deepEqual(drawnLayoutIssues(scatter()), []);
});

test("a legend drawn over the marks is a guide-over-marks issue", () => {
  const program = scatter();
  const mark = center(program, "m"), label = center(program, "colorLegendLabels");
  const moved = shifted(program, "colorLegendLabels", mark.x - label.x, mark.y - label.y);
  const issues = drawnLayoutIssues(moved);
  assert.ok(issues.some(issue => issue.property === "guide-over-marks" &&
    issue.ids.some(id => id.startsWith("colorLegendLabels:")) && issue.ids.some(id => id.startsWith("m:"))), JSON.stringify(issues));
});

test("every layout issue is reported, not only the first", () => {
  const program = scatter();
  const mark = center(program, "m"), label = center(program, "colorLegendLabels");
  const onMarks = shifted(program, "colorLegendLabels", mark.x - label.x, mark.y - label.y);
  // The title also leaves the Canvas: one chart, two kinds of issue.
  const title = onMarks.graphicSpec.objects.xAxisTitle.properties;
  title.y += 400;
  const properties = new Set(drawnLayoutIssues(onMarks).map(issue => issue.property));
  assert.ok(properties.has("guide-over-marks"));
  assert.ok(properties.has("outside-canvas"));
});
