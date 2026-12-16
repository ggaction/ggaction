import { assertEquivalentMeaning } from "../../../support/identity-equivalence.js";
import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/ChartProgram.js";
import { linearPathCommands } from "../../../support/path.js";
import { assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";

const rows = [
  { year: "2021-01-01", value: 10 },
  { year: "2020-01-01", value: 2 },
  { year: "2020-01-01", value: 6 },
  { year: "2021-01-01", value: 14 }
];

function createXEncodedLine(values = rows) {
  return chart()
    .createCanvas({ width: 240, height: 160, margin: 20 })
    .createData({ id: "data", values })
    .createLineMark({ id: "trends" })
    .encodeX({ field: "year", fieldType: "temporal", scale: { nice: true } });
}

test("encodes aggregate y and materializes one sorted mean line", () => {
  const before = createXEncodedLine();
  const program = before.encodeY({
    field: "value",
    fieldType: "quantitative",
    aggregate: "mean",
    scale: { nice: true, zero: false }
  });
  const layer = program.semanticSpec.layers[0];
  const paths = program.graphicSpec.objects.trends.items;

  assert.deepEqual(layer.encoding.y, {
    field: "value",
    fieldType: "quantitative",
    aggregate: "mean",
    scale: "y"
  });
  assert.deepEqual(program.semanticSpec.scales[1], {
    id: "y",
    type: "linear",
    domain: "auto",
    range: "auto",
    nice: true,
    zero: false
  });
  assert.deepEqual(program.resolvedScales.y, {
    type: "linear",
    domain: [4, 12],
    range: [140, 20]
  });
  assert.equal(paths.length, 1);
  assert.deepEqual(paths[0].properties, {
    commands: linearPathCommands([
      { x: 20, y: 140 },
      { x: 220, y: 20 }
    ]),
    stroke: "#4c78a8",
    strokeWidth: 2,
    strokeDash: []
  });
  assert.equal(before.semanticSpec.layers[0].encoding.y, undefined);
  assert.deepEqual(before.graphicSpec.objects.trends.items, []);
  assert.deepEqual(before.resolvedScales.y, undefined);
});

test("records aggregate y and line materialization as wrapped actions", () => {
  const program = createXEncodedLine().encodeY({
    field: "value",
    aggregate: "mean"
  });
  const node = program.trace.children.at(-1);

  assert.equal(node.op, "encodeY");
  assert.deepEqual(node.children.map(child => child.op), [
    "createCoordinate",
    "editSemantic",
    "editSemantic",
    "editSemantic",
    "editSemantic",
    "createScale",
    "rematerializeLineMark"
  ]);
  assert.deepEqual(
    node.children.at(-1).children.map(child => child.op),
    [
      "rematerializeScale",
      "rematerializeScale",
      "editGraphics",
      "editGraphics",
      "editGraphics",
      "editGraphics",
      "editGraphics",
      "editGraphics"
    ]
  );
});

test("keeps explicit y domains ahead of zero and nice", () => {
  const program = createXEncodedLine().encodeY({
    field: "value",
    aggregate: "mean",
    scale: { domain: [0, 20], nice: true, zero: true }
  });

  assert.deepEqual(program.resolvedScales.y.domain, [0, 20]);
  assert.deepEqual(
    program.graphicSpec.objects.trends.items[0].properties.commands,
    linearPathCommands([
      { x: 20, y: 116 },
      { x: 220, y: 68 }
    ])
  );
});

test("rematerializes line scales and points after Canvas bounds change", () => {
  const before = createXEncodedLine()
    .encodeY({ field: "value", aggregate: "mean" })
    .editGraphics({ target: "trends", property: "stroke", value: "red" })
    .editGraphics({ target: "trends", property: "strokeWidth", value: 4 })
    .editGraphics({ target: "trends", property: "strokeDash", value: [[5, 2]] });
  const program = before.editCanvas({ width: 440, margin: 40 });

  assert.deepEqual(program.resolvedScales.x.range, [40, 400]);
  assert.deepEqual(program.resolvedScales.y.range, [120, 40]);
  assert.deepEqual(
    program.graphicSpec.objects.trends.items[0].properties.commands,
    linearPathCommands([
      { x: 40, y: 120 },
      { x: 400, y: 40 }
    ])
  );
  assert.equal(
    program.graphicSpec.objects.trends.items[0].properties.stroke,
    "red"
  );
  assert.equal(
    program.graphicSpec.objects.trends.items[0].properties.strokeWidth,
    4
  );
  assert.deepEqual(
    program.graphicSpec.objects.trends.items[0].properties.strokeDash,
    [5, 2]
  );
  assert.deepEqual(
    program.trace.children.at(-1).children
      .filter(child => child.op === "rematerializeLineMark")
      .map(child => child.args.id),
    ["trends"]
  );
  assert.deepEqual(before.resolvedScales.x.range, [20, 220]);
});

test("regroups and rematerializes paths when a series field is introduced", () => {
  const values = [
    { year: "2021-01-01", value: 10, origin: "A" },
    { year: "2020-01-01", value: 2, origin: "A" },
    { year: "2020-01-01", value: 6, origin: "B" },
    { year: "2021-01-01", value: 14, origin: "B" }
  ];
  const program = createXEncodedLine(values)
    .encodeY({ field: "value", aggregate: "mean" })
    .editSemantic({
      property: "layer[trends].encoding.color.field",
      value: "origin"
    })
    .editSemantic({
      property: "layer[trends].encoding.color.fieldType",
      value: "nominal"
    })
    .rematerializeLineMark({ id: "trends" });
  const paths = program.graphicSpec.objects.trends.items;

  assert.deepEqual(program.resolvedScales.y.domain, [2, 14]);
  assert.equal(paths.length, 2);
  assert.deepEqual(paths.map(path => path.properties.commands), [
    linearPathCommands([
      { x: 20, y: 140 },
      { x: 220, y: 60 }
    ]),
    linearPathCommands([
      { x: 20, y: 100 },
      { x: 220, y: 20 }
    ])
  ]);
});

test("validates aggregate line y requirements", () => {
  const raw = createXEncodedLine().encodeY({ field: "value" });
  assert.equal(raw.semanticSpec.layers[0].encoding.y.aggregate, undefined);
  assert.equal(raw.graphicSpec.objects.trends.items[0].properties.commands.length, rows.length);
  const reverseOrder = chart().createCanvas({ width: 240, height: 160, margin: 20 })
    .createData({ id: "data", values: rows }).createLineMark({ id: "trends" })
    .encodeY({ field: "value" })
    .encodeX({ field: "year", fieldType: "temporal", scale: { nice: true } });
  assertEquivalentMeaning(reverseOrder.graphicSpec, raw.graphicSpec);
  assert.throws(
    () => createXEncodedLine().encodeY({
      field: "value",
      fieldType: "temporal",
      aggregate: "mean"
    }),
    /does not support field type "temporal"/
  );
  const aggregateYPartial = chart()
    .createCanvas({ width: 240, height: 160, margin: 20 })
    .createData({ id: "data", values: rows })
    .createLineMark({ id: "trends" })
    .encodeY({ field: "value", aggregate: "mean" });
  assert.equal(
    aggregateYPartial.semanticSpec.layers[0].encoding.y.aggregate,
    "mean"
  );
  assert.deepEqual(aggregateYPartial.graphicSpec.objects.trends.items, []);
  const beforeInvalidType = stateSnapshot(aggregateYPartial);
  // A type the values do not have names the row that does not fit.
  assert.throws(
    () => aggregateYPartial.encodeX({ field: "year", fieldType: "quantitative" }),
    /Field "year" must contain a finite number at row 0/
  );
  assertStateUnchanged(aggregateYPartial, beforeInvalidType);
  const temporal = aggregateYPartial.encodeX({ field: "year", fieldType: "temporal" });
  assert.equal(temporal.semanticSpec.layers[0].encoding.x.fieldType, "temporal");
  assert.equal(temporal.graphicSpec.objects.trends.items[0].properties.commands.length, 2);
  // A field named without a type takes the type of its values: dates lie on a time axis.
  const inferred = aggregateYPartial.encodeX({ field: "year" });
  assert.equal(inferred.semanticSpec.layers[0].encoding.x.fieldType, "temporal");
  assertEquivalentMeaning(inferred.graphicSpec, temporal.graphicSpec);
  // One aggregate point is a series of one point: a path with a single M command.
  const single = createXEncodedLine([{ year: "2020-01-01", value: 1 }]).encodeY({ field: "value", aggregate: "mean" });
  assert.deepEqual(single.graphicSpec.objects.trends.items.map(item => item.properties.commands.length), [1]);
});
