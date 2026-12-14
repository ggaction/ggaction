import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A legend said again for more of a mark's channels replaces the block that
// explained only some of them, whatever legend the chart already had.

const values = [{ x: 1, y: 2, g: "A", n: 4 }, { x: 2, y: 3, g: "B", n: 16 }, { x: 3, y: 4, g: "A", n: 9 }];
const scatter = () => chart().createCanvas({ plot: { width: 260, height: 260 }, margin: 180 })
  .createData({ id: "data", values })
  .createScatterPlot({ id: "plot", x: "x", y: "y", color: { field: "g", fieldType: "nominal" } });
const drawn = program => JSON.parse(JSON.stringify(program.graphicSpec, (key, value) =>
  ["id", "identity", "key", "lineage", "logicalDataId", "rowKeys"].includes(key) ? undefined : value));
const blocks = program => Object.entries(program.guideConfigs.legend ?? {})
  .map(([kind, config]) => [kind, config.channels ?? null, config.position]);

test("a legend for color and shape replaces the color legend it covers", () => {
  const colored = scatter().createLegend({ target: "plot", channels: ["color"] });
  const shaped = colored.encodeShape({ target: "plot", field: "g" });
  assert.deepEqual(blocks(shaped.createLegend({ channels: ["color", "shape"] })), [["series", ["color", "shape"], "right"]]);
  assert.deepEqual(blocks(shaped.createLegend()), [["series", ["color", "shape"], "right"]]);
  assert.deepEqual(
    drawn(shaped.createLegend({ channels: ["color", "shape"] })),
    drawn(scatter().encodeShape({ target: "plot", field: "g" }).createLegend({ channels: ["color", "shape"] }))
  );
});

test("the replaced block keeps what the request does not state", () => {
  const bottom = scatter().createLegend({ target: "plot", channels: ["color"], position: "bottom" })
    .encodeShape({ target: "plot", field: "g" });
  assert.deepEqual(blocks(bottom.createLegend({ channels: ["color", "shape"] })), [["series", ["color", "shape"], "bottom"]]);
  assert.deepEqual(blocks(bottom.createLegend({ channels: ["color", "shape"], position: "top" })),
    [["series", ["color", "shape"], "top"]]);
});

test("a fused size and shape legend replaces the size legend and joins blocks on its edge", () => {
  const sized = scatter().removeLegend()
    .encodeShape({ target: "plot", field: "g" })
    .encodeSize({ target: "plot", field: "g", fieldType: "nominal" })
    .createLegend({ target: "plot", channels: ["color"] })
    .createLegend({ target: "plot", channels: ["size"] });
  assert.deepEqual(blocks(sized).map(([kind]) => kind), ["color", "size"]);
  const fused = sized.createLegend({ channels: ["size", "shape"], combine: "size-shape" });
  assert.deepEqual(blocks(fused), [["color", ["color"], "right"], ["series", ["shape", "size"], "right"]]);
});

test("blocks on different edges need a stated position, and the refusal lists the edges", () => {
  const apart = scatter().createLegend({ target: "plot", channels: ["color"], position: "bottom" })
    .encodeShape({ target: "plot", field: "g" })
    .encodeSize({ target: "plot", field: "g", fieldType: "nominal" })
    .removeLegend({ target: "plot", channels: ["size"] })
    .createLegend({ target: "plot", channels: ["size"], position: "right" });
  let caught;
  try { apart.createLegend({ channels: ["size", "shape"], combine: "size-shape" }); } catch (error) { caught = error; }
  assert.match(caught.message,
    /^Legend blockLayout requires an explicit anchor when existing blocks disagree\. .*pass position to say where the group goes\./);
  const details = getErrorDetails(caught);
  assert.equal(details.code, "invalid-option");
  assert.equal(details.optionPath, "position");
  assert.deepEqual(details.candidates, ["bottom", "right"]);
});
