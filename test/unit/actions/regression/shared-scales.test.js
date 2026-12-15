import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/ChartProgram.js";
import { assertClose } from "../../../support/numeric-assertions.js";

function scatter(values) {
  return chart()
    .createCanvas({ width: 600, height: 440, margin: 55 })
    .createData({ id: "data", values })
    .createScatterPlot({ id: "points", data: "data", x: "x", y: "y", guides: false })
    .createRegression({ target: "points", sourceBinding: "follow", interval: false });
}

function rule(program, id) {
  return program.graphicSpec.objects[id].items[0].properties;
}

function assertMeanPosition(program, axis) {
  const points = program.graphicSpec.objects.points.items;
  const center = points.reduce((sum, item) => sum + item.properties[axis], 0) / points.length;
  const line = rule(program, "mean");
  for (const endpoint of [axis + "1", axis + "2"]) {
    assertClose(line[endpoint], center, { tolerance: 1e-8, message: `${endpoint} should equal ${center}, got ${line[endpoint]}` });
  }
}

const rows = [1, 2, 3, 4, 5].map((x, i) => ({
  x: x * 10, y: [20, 40, 30, 50, 60][i], z: [1, 3, 2, 5, 4][i]
}));

for (const axis of ["x", "y"]) {
  test(`following regression realigns the ${axis} mean with its source after remapping`, () => {
    const before = scatter(rows).createStatisticalReference({ id: "mean", source: "points", axis });
    const after = before.encodeChannels({ target: "points", channels: { [axis]: { field: "z" } } });

    assert.deepEqual(after.resolvedScales[axis].domain, [1, 5]);
    assertMeanPosition(after, axis);
    assertMeanPosition(before, axis);
    assert.equal(before.markConfigs.points.regression[axis], axis);
  });
}

test("a fixed rule keeps its data value when a following fit shrinks the shared domain", () => {
  const before = scatter(rows).createReferenceLine({ id: "pinned", source: "points", y: 40 });
  const after = before.encodeY({ target: "points", field: "z" });

  assert.deepEqual(after.resolvedScales.y.domain, [1, 40]);
  assert.equal(rule(after, "pinned").y1, 55);
  assert.equal(rule(after, "pinned").y2, 55);
  assert.equal(rule(before, "pinned").y1, 220);
});

test("regrouping a regression with a confidence band updates other marks on its scale", () => {
  const data = rows.concat(rows.map(({ x, y, z }) => ({ x: x + 0.5, y: y + 2 * z ** 2, z })))
    .map((row, i) => ({ ...row, group: i < rows.length ? "A" : "B" }));
  const before = scatter(data)
    .editRegression({ interval: "mean", band: {} })
    .createStatisticalReference({ id: "mean", source: "points", axis: "y" });
  const after = before.editRegression({ groupBy: "group", line: { strokeWidth: 3 } });

  assert.notDeepEqual(after.resolvedScales.y.domain, before.resolvedScales.y.domain);
  assertMeanPosition(after, "y");
  assertMeanPosition(before, "y");
  assertMeanPosition(after.editRegression({ groupBy: false }), "y");
});

test("removing a band restores the automatic domain without refitting", () => {
  const withBand = scatter(rows)
    .editRegression({ interval: "mean", band: {} })
    .createStatisticalReference({ id: "mean", source: "points", axis: "y" });
  const withoutBand = withBand.editRegression({ band: false });

  assert.notDeepEqual(withBand.resolvedScales.y.domain, [20, 60]);
  assert.deepEqual(withoutBand.resolvedScales.y.domain, [20, 60]);
  assert.equal(withoutBand.markConfigs.points.regression.dataId, withBand.markConfigs.points.regression.dataId);
  assertMeanPosition(withoutBand, "y");
  assertMeanPosition(withBand, "y");
});
