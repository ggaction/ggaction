import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/ChartProgram.js";
import { resolveGraphicBounds } from "../../../../src/layout/canvas.js";

test("creates a canvas with defaults through nested actions", () => {
  const empty = chart();
  const program = empty.createCanvas();

  assert.deepEqual(empty.graphicSpec, { objects: {}, order: [] });
  assert.deepEqual(program.graphicSpec.objects.canvas, {
    type: "canvas",
    properties: {
      width: 640,
      height: 400,
      background: "white"
    },
    children: ["plot-main"]
  });
  assert.deepEqual(program.graphicSpec.objects["plot-main"], {
    type: "collection",
    items: []
  });
  assert.deepEqual(program.graphicSpec.order, ["canvas"]);
  assert.deepEqual(program.materializationConfigs.canvas, {
    margin: { top: 30, right: 30, bottom: 60, left: 70 },
    size: { width: "auto", height: "auto" }
  });
  assert.deepEqual(resolveGraphicBounds(program), {
    x: 70, y: 30, width: 540, height: 310
  });
  assert.deepEqual(program.context, {});

  const createNode = program.trace.children[0];
  assert.equal(createNode.op, "createCanvas");
  assert.deepEqual(
    createNode.children.map(node => node.op),
    ["createGraphics", "createGraphics", "editCanvas"]
  );
  assert.deepEqual(createNode.children[1].args, {
    id: "plot-main",
    type: "collection",
    parent: "canvas"
  });
  assert.deepEqual(
    createNode.children[2].children.map(node => node.op),
    ["editGraphics", "editGraphics", "editGraphics"]
  );
  assert.deepEqual(
    createNode.children[2].children.map(node => node.args.property),
    ["width", "height", "background"]
  );
  assert.deepEqual(program.actionStack, []);
});

test("creates a canvas with explicit and partially specified options", () => {
  const program = chart().createCanvas({
    width: 800,
    height: 500,
    background: "#f8fafc",
    margin: { left: 80, bottom: 70 }
  });

  assert.deepEqual(program.materializationConfigs.canvas.margin, {
    top: 30,
    right: 30,
    bottom: 70,
    left: 80
  });
  assert.deepEqual(program.materializationConfigs.canvas.size, {
    width: "explicit",
    height: "explicit"
  });
  assert.deepEqual(resolveGraphicBounds(program), {
    x: 80,
    y: 30,
    width: 690,
    height: 400
  });
});

test("preserves positive fractional Canvas dimensions", () => {
  const program = chart().createCanvas({
    width: 100.5,
    height: 80.25,
    margin: 10
  });

  assert.deepEqual(program.graphicSpec.objects.canvas.properties, {
    width: 100.5,
    height: 80.25,
    background: "white"
  });
  assert.deepEqual(resolveGraphicBounds(program), {
    x: 10,
    y: 10,
    width: 80.5,
    height: 60.25
  });
});

test("rejects duplicate and invalid createCanvas calls", () => {
  const program = chart().createCanvas();

  // A chart has one Canvas: asking for it again revises it, and says nothing new when it names nothing.
  assert.deepEqual(program.createCanvas().graphicSpec, program.graphicSpec);
  assert.deepEqual(program.createCanvas({ width: 800, background: "#fafafa" }).graphicSpec,
    program.editCanvas({ width: 800, background: "#fafafa" }).graphicSpec);
  // A value the Canvas cannot take is refused as that value, before the Canvas is found to exist.
  assert.throws(() => program.createCanvas({ width: -1 }), /width must be a positive finite number/);
  assert.throws(
    () => chart().createCanvas({ canvasId: "other" }),
    /Unknown createCanvas option/
  );
  for (const width of [0, -1, Number.NaN, Infinity]) {
    assert.throws(
      () => chart().createCanvas({ width }),
      /width must be a positive finite number/
    );
  }
  // Exact layout refuses margins that leave no plot; the default lays the
  // Canvas out from the size given and releases what cannot be kept.
  assert.throws(
    () => chart().createCanvas({ margin: { left: 610 }, layout: "strict" }),
    /horizontal margins/
  );
  const cramped = chart().createCanvas({ margin: { left: 610 } })
    .createData({ values: [{ x: 1, y: 2 }, { x: 2, y: 4 }] }).createScatterPlot({ x: "x", y: "y" });
  assert.equal(cramped.graphicSpec.objects.canvas.properties.width, 640);
  assert.ok(cramped.graphicSpec.objects.scatterPlot.items.every(item => item.properties.x > 0 && item.properties.x < 640));
  assert.throws(
    () => chart()
      .createGraphics({ id: "plot-main", type: "collection" })
      .createCanvas(),
    /reserved graphic id "plot-main"/
  );
  assert.throws(
    () => chart()
      .createGraphics({ id: "canvas", type: "rect" })
      .createCanvas(),
    /reserved graphic id "canvas"/
  );
});
