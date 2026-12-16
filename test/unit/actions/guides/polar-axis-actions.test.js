import { graphicDrawOrder } from "../../../support/graphic-tree.js";
import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { resolveConcreteGraphicBounds } from "../../../../src/grammar/schemas/graphicBounds.js";
import { assertClose } from "../../../support/numeric-assertions.js";

function polarProgram() {
  return chart()
    .createCanvas({ width: 300, height: 300, margin: 60 })
    .createData({ values: [
      { a: 0, a2: 5, r: 0 },
      { a: 10, a2: 15, r: 20 }
    ] })
    .createPointMark()
    .encodeTheta({ field: "a" })
    .encodeR({ field: "r", scale: { zero: true } });
}

test("creates complete theta and radial axes above marks", () => {
  const base = polarProgram();
  const program = base
    .createThetaAxis({ ticksAndLabels: { values: [0, 10] } })
    .createRadialAxis({ ticksAndLabels: { values: [0, 10, 20] } });

  assert.deepEqual(program.semanticSpec.guides.axis, {
    theta: {
      scale: "theta",
      coordinate: "polar",
      title: "a"
    },
    radius: {
      scale: "radius",
      coordinate: "polar",
      title: "r"
    }
  });
  assert.equal(program.graphicSpec.objects.thetaAxisLine.type, "path");
  assert.equal(program.graphicSpec.objects.radialAxisLine.type, "line");
  assert.equal(program.graphicSpec.objects.thetaAxisTicks.items.length, 2);
  assert.equal(program.graphicSpec.objects.radialAxisLabels.items.length, 3);
  assert.equal(program.graphicSpec.objects.radialAxisTitle.properties.x, 195);
  assert.equal(program.graphicSpec.objects.radialAxisTitle.properties.y, 158);
  assert.equal(program.guideConfigs.axis.radius.title.position, "inside");
  const order = graphicDrawOrder(program);
  assert.equal(order.indexOf("point") < order.indexOf("thetaAxisLine"), true);
  assert.equal(order.indexOf("point") < order.indexOf("radialAxisLine"), true);
  assert.deepEqual(
    program.trace.children.at(-1).children.map(child => child.op),
    [
      "createRadialAxisLine",
      "createRadialAxisTicks",
      "createRadialAxisLabels",
      "createRadialAxisTitle"
    ]
  );
  assert.equal(base.semanticSpec.guides.axis, undefined);
});

test("maps categorical theta labels without widening continuous or radial labels", () => {
  const categorical = chart()
    .createCanvas({ width: 360, height: 360, margin: 80 })
    .createData({ values: [
      { category: "A", value: 10 },
      { category: "B", value: 20 }
    ] })
    .createPointMark()
    .encodeTheta({ field: "category", fieldType: "nominal" })
    .encodeR({ field: "value", scale: { zero: true } });
  const mapped = categorical.createThetaAxis({
    ticksAndLabels: {
      values: ["A", "B"],
      labels: { labelMap: [{ value: "A", label: "Alpha" }] }
    },
    title: false
  });
  assert.deepEqual(
    mapped.graphicSpec.objects.thetaAxisLabels.items.map(item => item.properties.text),
    ["Alpha", "B"]
  );
  const reset = mapped.editThetaAxis({
    labels: { labelMap: "auto" }
  });
  assert.deepEqual(
    reset.graphicSpec.objects.thetaAxisLabels.items.map(item => item.properties.text),
    ["A", "B"]
  );
  assert.equal(Object.hasOwn(reset.guideConfigs.axis.theta.labels, "labelMap"), false);

  assert.throws(
    () => mapped.createRadialAxisLabels({ labelMap: [] }),
    /Unknown createRadialAxisLabels option "labelMap"/
  );
  assert.throws(
    () => polarProgram().createThetaAxisLabels({ labelMap: [] }),
    /labelMap requires a categorical theta scale/
  );
});

test("edits focused Polar axis components without raw graphic targets", () => {
  const created = polarProgram()
    .createThetaAxis()
    .createRadialAxis();
  const edited = created
    .editThetaAxisLine({ lineWidth: 2 })
    .editThetaAxisTicks({ count: 3, length: 8 })
    .editThetaAxisLabels({ count: 3, fontSize: 12 })
    .editThetaAxisTitle({ text: "Angle" })
    .editRadialAxisLine({ color: "#111827" })
    .editRadialAxisTicks({ values: [0, 20] })
    .editRadialAxisLabels({ values: [0, 20] })
    .editRadialAxisTitle({ offset: 10 });

  assert.equal(edited.graphicSpec.objects.thetaAxisLine.properties.strokeWidth, 2);
  assert.equal(edited.graphicSpec.objects.thetaAxisTicks.items.length >= 2, true);
  assert.equal(edited.semanticSpec.guides.axis.theta.title, "Angle");
  assert.equal(edited.graphicSpec.objects.radialAxisLine.properties.stroke, "#111827");
  assert.equal(edited.graphicSpec.objects.radialAxisTicks.items.length, 2);
  assert.equal(edited.graphicSpec.objects.radialAxisTitle.properties.y, 160);
  assert.equal(created.semanticSpec.guides.axis.theta.title, "a");
});

test("supports an arbitrary radial-axis angle from the aggregate action", () => {
  const program = polarProgram().createRadialAxis({
    angle: 180,
    ticksAndLabels: { values: [0, 20] }
  });
  const line = program.graphicSpec.objects.radialAxisLine.properties;
  assertClose(line.x2, 150, { tolerance: 1e-10 });
  assert.equal(line.y2, 240);
  assert.equal(program.guideConfigs.axis.radius.layout.angle, 180);
});

test("starts a radial axis at the resolved inner radius", () => {
  const program = chart()
    .createCanvas({ width: 300, height: 300, margin: 30 })
    .createData({ values: [{ category: "A", value: 10 }] })
    .createArcMark({ innerRadius: 0.25 })
    .encodeTheta({ field: "category", fieldType: "nominal" })
    .encodeR({ field: "value", scale: { domain: [0, 20], zero: true } })
    .createRadialAxis();

  assert.equal(program.resolvedScales.radius.range[0], 30);
  assert.deepEqual(program.graphicSpec.objects.radialAxisLine.properties, {
    x1: 180,
    y1: 150,
    x2: 270,
    y2: 150,
    stroke: "#475569",
    strokeWidth: 1.25
  });
});

test("can omit a Polar axis title at creation", () => {
  const program = polarProgram().createThetaAxis({ title: false });

  assert.equal(program.graphicSpec.objects.thetaAxisTitle, undefined);
  assert.equal(program.semanticSpec.guides.axis.theta.title, undefined);
  assert.deepEqual(
    program.trace.children.at(-1).children.map(child => child.op),
    ["createThetaAxisLine", "createThetaAxisTicks", "createThetaAxisLabels"]
  );
});

test("places radial titles inside by default and outside only when requested", () => {
  const inside = polarProgram().createRadialAxis();
  const outside = polarProgram().createRadialAxis({
    title: { position: "outside" }
  });
  const moved = inside.editRadialAxisTitle({ position: "outside", offset: 12 });
  const restored = moved.editRadialAxisTitle({ position: "inside", offset: 8 });

  assert.deepEqual(
    outside.graphicSpec.objects.radialAxisTitle.properties,
    {
      x: 248,
      y: 150,
      text: "r",
      fill: "#0f172a",
      fontSize: 13,
      fontFamily: "sans-serif",
      fontWeight: 600,
      textAlign: "left",
      textBaseline: "middle"
    }
  );
  assert.equal(moved.graphicSpec.objects.radialAxisTitle.properties.x, 252);
  assert.equal(moved.guideConfigs.axis.radius.title.position, "outside");
  assert.deepEqual(
    restored.graphicSpec.objects.radialAxisTitle,
    inside.graphicSpec.objects.radialAxisTitle
  );
  assert.throws(
    () => polarProgram().createThetaAxis({ title: { position: "inside" } }),
    /Unknown createThetaAxis\.title option "position"/
  );
  assert.throws(
    () => inside.editRadialAxisTitle({ position: "sideways" }),
    /Unknown radial-axis title position/
  );
});

test("dispatches createAxes and rematerializes Polar axis consumers", () => {
  const created = polarProgram().createAxes({
    theta: { ticksAndLabels: { values: [0, 10] } },
    radius: { ticksAndLabels: { values: [0, 20] } }
  });
  assert.deepEqual(
    created.trace.children.at(-1).children.map(child => child.op),
    ["createThetaAxis", "createRadialAxis"]
  );
  const before = created.graphicSpec.objects.thetaAxisLine.properties.commands;
  const resized = created.editCanvas({ width: 400, height: 400 });
  assert.notDeepEqual(
    resized.graphicSpec.objects.thetaAxisLine.properties.commands,
    before
  );
  const reversed = resized.editScale({ id: "theta", reverse: true });
  assert.notDeepEqual(
    reversed.graphicSpec.objects.thetaAxisTicks,
    resized.graphicSpec.objects.thetaAxisTicks
  );
});

test("moves every radial-axis component through one aggregate edit", () => {
  const created = polarProgram().createRadialAxis({
    ticksAndLabels: { values: [0, 20] }
  });
  const moved = created.editRadialAxis({ angle: 180 });

  assert.equal(moved.guideConfigs.axis.radius.layout.angle, 180);
  assert.equal(moved.graphicSpec.objects.radialAxisLine.properties.y2, 240);
  assert.notDeepEqual(
    moved.graphicSpec.objects.radialAxisTicks,
    created.graphicSpec.objects.radialAxisTicks
  );
  assert.notDeepEqual(
    moved.graphicSpec.objects.radialAxisTitle,
    created.graphicSpec.objects.radialAxisTitle
  );
  assert.deepEqual(
    moved.trace.children.at(-1).children.map(child => child.op),
    [
      "editRadialAxisLine",
      "editRadialAxisTicks",
      "editRadialAxisLabels",
      "editRadialAxisTitle"
    ]
  );
});

test("removes complete Polar axes and preserves earlier programs", () => {
  const created = polarProgram().createAxes();
  const removed = created.removeThetaAxis().removeRadialAxis();

  assert.equal(removed.semanticSpec.guides.axis, undefined);
  assert.equal(removed.graphicSpec.objects.thetaAxisLine, undefined);
  assert.equal(removed.graphicSpec.objects.radialAxisTitle, undefined);
  assert.ok(created.graphicSpec.objects.thetaAxisLine);
  // Removing an axis that is not there changes nothing.
  assert.deepEqual(removed.removeThetaAxis().graphicSpec, removed.graphicSpec);
});

test("creates the approved default Polar guide hierarchy", () => {
  const program = polarProgram().createGuides();
  assert.deepEqual(
    program.trace.children.at(-1).children.map(child => child.op),
    ["createAxes", "createGrid"]
  );
  assert.ok(program.graphicSpec.objects.thetaAxisLine);
  assert.ok(program.graphicSpec.objects.radialAxisLine);
  assert.ok(program.graphicSpec.objects.thetaGridLines);
  assert.ok(program.graphicSpec.objects.radialGridCircles);
});

test("converges Polar guides after a position encoding reassignment", () => {
  const created = polarProgram().createGuides();
  const reassigned = created.encodeTheta({ field: "a2" });

  assert.equal(
    reassigned.semanticSpec.layers[0].encoding.theta.field,
    "a2"
  );
  assert.equal(
    reassigned.semanticSpec.guides.axis.theta.title,
    "a2"
  );
  assert.notDeepEqual(
    reassigned.graphicSpec.objects.thetaAxisTicks,
    created.graphicSpec.objects.thetaAxisTicks
  );
  assert.ok(reassigned.graphicSpec.objects.thetaGridLines);
});

test("a strict Canvas rejects clipped Polar labels and titles before changing the program", () => {
  const rows = Object.freeze(Array.from({ length: 8 }, (_, index) =>
    Object.freeze({
      category: `This is an extremely long category label ${index}`,
      value: (index + 1) / 8
    })
  ));
  const longLabels = canvas => chart()
    .createCanvas({ width: 240, height: 240, margin: 10, ...canvas })
    .createData({ values: rows })
    .createLineMark({ closed: true })
    .encodeTheta({ field: "category", fieldType: "nominal" })
    .encodeR({ field: "value", scale: { domain: [0, 1] } });
  const clippedLabels = longLabels({ layout: "strict" });
  assert.throws(
    () => clippedLabels.createThetaAxis(),
    /Theta axis labels require sufficient non-overlapping Canvas space/
  );
  assert.equal(clippedLabels.semanticSpec.guides.axis, undefined);

  const longTitle = canvas => chart()
    .createCanvas({ width: 240, height: 240, margin: 60, ...canvas })
    .createData({ values: [{ angle: 0, value: 0 }, { angle: 1, value: 1 }] })
    .createPointMark()
    .encodeTheta({ field: "angle" })
    .encodeR({ field: "value", scale: { zero: true } });
  const clippedTitle = longTitle({ layout: "strict" });
  const title = { text: "A tremendously long angular title that cannot fit" };
  assert.throws(
    () => clippedTitle.createThetaAxis({ title }),
    /Theta axis title requires sufficient non-overlapping Canvas space/
  );
  assert.equal(clippedTitle.semanticSpec.guides.axis, undefined);

  const created = polarProgram().editCanvas({ layout: "strict" }).createThetaAxis();
  assert.throws(
    () => created.editThetaAxisLabels({ fontSize: 200 }),
    /Theta axis labels require sufficient non-overlapping Canvas space/
  );
  assert.throws(
    () => created.editThetaAxisTitle({
      text: "A tremendously long edited angular title that cannot fit"
    }),
    /Theta axis title requires sufficient non-overlapping Canvas space/
  );
  assert.equal(
    created.graphicSpec.objects.thetaAxisLabels.items[0].properties.fontSize,
    11
  );
  assert.equal(created.semanticSpec.guides.axis.theta.title, "a");

  // Without the strict layout the Canvas grows to hold the same text, and
  // the size its author gave stays the intent.
  for (const grown of [longLabels().createThetaAxis(), longTitle().createThetaAxis({ title })]) {
    const { width, height } = grown.graphicSpec.objects.canvas.properties;
    assert.ok(width > 240 || height > 240);
    assert.deepEqual(grown.materializationConfigs.canvas.requestedSize, { width: 240, height: 240 });
    for (const id of ["thetaAxisLabels", "thetaAxisTitle"]) {
      for (const item of grown.graphicSpec.objects[id]?.items ?? []) {
        const bounds = resolveConcreteGraphicBounds(grown.graphicSpec, item.id);
        assert.ok(bounds.left >= 0 && bounds.top >= 0 && bounds.right <= width && bounds.bottom <= height, `${item.id} leaves the Canvas`);
      }
    }
  }
});

test("validates Polar axis conflicts before returning partial state", () => {
  const base = polarProgram();
  assert.throws(
    () => base.createThetaAxis({
      ticksAndLabels: { count: 3, values: [0] }
    }),
    /cannot use count and values together/
  );
  assert.throws(
    () => base.createRadialAxis({ angle: Infinity }),
    /angle must be finite/
  );
  assert.throws(
    () => base.createThetaAxisTicks({ count: 10_001 }),
    /count must not exceed 10000/
  );
  assert.throws(
    () => base.createThetaAxisLabels({ values: Array(10_001).fill(0) }),
    /value count must not exceed 10000/
  );
  const created = base.createAxes();
  assert.throws(
    () => created.editThetaAxisTicks({ count: 10_001 }),
    /count must not exceed 10000/
  );
  assert.throws(
    () => created.editRadialAxisLabels({ values: Array(10_001).fill(0) }),
    /value count must not exceed 10000/
  );
  assert.equal(base.semanticSpec.guides.axis, undefined);
  assert.equal(base.graphicSpec.objects.thetaAxisLine, undefined);
});
