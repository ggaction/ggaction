import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { renderToSVG } from "ggaction/svg";

// Tree, treemap, graph and calendar plots are made from rows like every other
// plot: their role words build the layout inside the plot action, sized to
// the plot area. A layout made first is still drawn as before, and a plot with
// neither refuses with the call that makes its layout.

const tree = [{ g: "a", c: "x", v: 1 }, { g: "a", c: "y", v: 2 }, { g: "b", c: "z", v: 3 }, { g: "b", c: "w", v: 4 }];
const edges = [{ s: "a", t: "b" }, { s: "b", t: "c" }, { s: "c", t: "a" }];
const days = [{ date: "2024-01-01", v: 1 }, { date: "2024-01-02", v: 2 }, { date: "2024-01-09", v: 5 }];
const circles = program => [...renderToSVG(program).matchAll(/<circle[^>]*cx="([\d.-]+)"[^>]*cy="([\d.-]+)"/g)]
  .map(match => [Number(match[1]), Number(match[2])]);
const inside = (program, points) => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return points.length > 0 && points.every(([x, y]) => x >= 0 && x <= width && y >= 0 && y <= height);
};

test("a tree plot is drawn from rows, with or without a value, inside the Canvas", () => {
  for (const options of [{ category: ["g", "c"] }, { category: ["g", "c"], value: "v" }]) {
    const program = chart().createCanvas().createData({ id: "t", values: tree }).createTreePlot(options);
    assert.equal(circles(program).length, 6);
    assert.ok(inside(program, circles(program)));
  }
  // A hierarchy made first is laid out by the plot, as a treemap's is.
  const fromHierarchy = chart().createCanvas().createData({ id: "t", values: tree })
    .createHierarchyData({ id: "h", data: "t", groupFields: ["g", "c"], value: "v" }).createTreePlot({});
  assert.equal(circles(fromHierarchy).length, 6);
});

test("a graph plot is drawn from rows of edges inside the Canvas", () => {
  const program = chart().createCanvas().createData({ id: "e", values: edges }).createGraphPlot({ data: "e", source: "s", target: "t" });
  assert.equal(circles(program).length, 3);
  assert.ok(inside(program, circles(program)));
  assert.throws(() => chart().createCanvas().createData({ id: "e", values: edges }).createGraphPlot({ data: "e", source: "s" }),
    error => getErrorDetails(error).optionPath === "target");
});

test("a calendar plot is drawn from rows of dates, and its refusal names the call that makes a calendar layout", () => {
  const rects = program => (renderToSVG(program).match(/<rect /g) ?? []).length;
  const counted = chart().createCanvas().createData({ id: "c", values: days }).createCalendarPlot({ date: "date" });
  const summed = chart().createCanvas().createData({ id: "c", values: days }).createCalendarPlot({ date: "date", value: "v" });
  const laidOut = chart().createCanvas().createData({ id: "c", values: days })
    .createCalendarLayout({ id: "L", date: "date", value: "v", start: "2024-01-01", end: "2024-01-09", timeZone: "UTC",
      weekStartsOn: 0, aggregate: "sum", missing: "empty" }).createCalendarPlot({ layout: "L" });
  assert.ok(rects(counted) > 3);
  assert.equal(rects(summed), rects(laidOut));
  assert.throws(() => chart().createCanvas().createData({ id: "c", values: days }).createCalendarPlot({}),
    error => getErrorDetails(error).use === "createCalendarLayout");
});
