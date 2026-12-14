import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";

function barProgram(values = [{ Displacement: 68 }, { Displacement: 455 }]) {
  return chart()
    .createCanvas({
      width: 432,
      height: 460,
      margin: { top: 80, right: 60, bottom: 130, left: 80 }
    })
    .createData({ id: "cars", values })
    .createBarMark({ id: "bars" });
}

test("encodes a binned quantitative bar x field with defaults", () => {
  const before = barProgram();
  const program = before.encodeX({
    field: "Displacement",
    bin: {}
  });

  assert.deepEqual(program.semanticSpec.layers, [
    {
      id: "bars",
      mark: { type: "bar" },
      data: "cars",
      coordinate: "main",
      encoding: {
        x: {
          field: "Displacement",
          fieldType: "quantitative",
          bin: { maxBins: 10 },
          scale: "x"
        }
      }
    }
  ]);
  assert.deepEqual(program.semanticSpec.scales, [
    {
      id: "x",
      type: "linear",
      domain: "auto",
      range: "auto",
      nice: true,
      zero: false
    }
  ]);
  assert.deepEqual(program.semanticSpec.coordinates, [
    { id: "main", type: "cartesian" }
  ]);
  assert.deepEqual(program.resolvedScales.x, {
    type: "linear",
    domain: [50, 500],
    range: [80, 372]
  });
  assert.deepEqual(program.graphicSpec.objects.bars, {
    type: "rect",
    items: []
  });
  assert.equal(before.semanticSpec.layers[0].encoding, undefined);

  const node = program.trace.children.at(-1);
  assert.equal(node.op, "encodeX");
  assert.deepEqual(node.children.map(child => child.op), [
    "createCoordinate",
    "editSemantic",
    "editSemantic",
    "editSemantic",
    "editSemantic",
    "createScale",
    "rematerializeScale"
  ]);
  assert.deepEqual(node.children[3].args, {
    property: "layer[bars].encoding.x.bin.maxBins",
    value: 10
  });
});

test("keeps explicit scale bounds ahead of nice and zero", () => {
  const program = barProgram([]).encodeX({
    field: "Displacement",
    bin: { maxBins: 5 },
    scale: {
      id: "displacementX",
      domain: [0, 500],
      range: [10, 210],
      nice: true,
      zero: true
    }
  });

  assert.equal(program.semanticSpec.layers[0].encoding.x.scale, "displacementX");
  assert.deepEqual(program.resolvedScales.displacementX, {
    type: "linear",
    domain: [0, 500],
    range: [10, 210]
  });
  assert.equal(program.graphicSpec.objects.bars.items.length, 0);
});

test("supports a non-nice automatic binned domain", () => {
  const program = barProgram().encodeX({
    field: "Displacement",
    bin: { maxBins: 10 },
    scale: { nice: false, zero: false }
  });

  assert.deepEqual(program.resolvedScales.x.domain, [68, 455]);
  assert.equal(program.semanticSpec.scales[0].nice, false);
});

test("validates bar bin and x scale options before changing the program", () => {
  const program = barProgram();

  const pending = program.encodeX({ field: "Displacement" });
  assert.equal(pending.semanticSpec.layers[0].encoding.x.aggregate, undefined);
  assert.equal(pending.graphicSpec.objects.bars.items.length, 0);
  assert.throws(
    () => program.encodeX({ field: "Displacement", bin: true }),
    /plain object/
  );
  assert.throws(
    () =>
      program.encodeX({
        field: "Displacement",
        bin: { maxBins: 0 }
      }),
    /positive integer/
  );
  assert.throws(
    () =>
      program.encodeX({
        field: "Displacement",
        bin: { maxBins: 10, step: 5 }
      }),
    /only one/
  );
  assert.throws(
    () =>
      program.encodeX({
        field: "Displacement",
        fieldType: "temporal",
        bin: {}
      }),
    /requires a quantitative field/
  );
  assert.throws(
    () =>
      program.encodeX({
        field: "Displacement",
        aggregate: "mean",
        bin: {}
      }),
    /does not support aggregate/
  );
  assert.throws(
    () =>
      program.encodeX({
        field: "Displacement",
        bin: {},
        scale: { domain: [500, 0] }
      }),
    /ascending/
  );
  // Either position can be the binned one: a binned y waits for its count on x.
  const pendingY = program.encodeY({ field: "Displacement", bin: {} });
  assert.deepEqual(pendingY.semanticSpec.layers[0].encoding.y.bin, { maxBins: 10 });
  assert.equal(pendingY.graphicSpec.objects.bars.items.length, 0);
  assert.throws(
    () => pendingY.encodeX({ field: "Displacement", bin: {} }),
    /does not support bin while its y encoding is binned/
  );
  assert.equal(program.semanticSpec.layers[0].encoding, undefined);
});

test("rejects ambiguous binned scale sharing", () => {
  const withPoint = chart()
    .createCanvas({ width: 200, height: 200 })
    .createData({ id: "values", values: [{ value: 1, other: 11 }, { value: 2, other: 12 }] })
    .createPointMark({ id: "points" })
    .encodeX({
      field: "value",
      scale: { nice: true, zero: false }
    })
    .createBarMark({ id: "bars" });

  assert.throws(
    () =>
      withPoint.encodeX({
        field: "other",
        bin: {},
        scale: { nice: true, zero: false }
      }),
    /cannot be shared with an unbinned consumer/
  );

  const firstBar = barProgram()
    .encodeX({ field: "Displacement", bin: { maxBins: 10 } })
    .createBarMark({ id: "otherBars", data: "cars" });

  assert.throws(
    () =>
      firstBar.encodeX({
        target: "otherBars",
        field: "Displacement",
        bin: { maxBins: 5 }
      }),
    /one shared bin definition/
  );
});

test("stores exact-step and explicit-boundary bin assignments", () => {
  const stepped = barProgram().encodeX({
    field: "Displacement",
    bin: { step: 60 }
  });
  const bounded = barProgram().encodeX({
    field: "Displacement",
    bin: { boundaries: [50, 100, 225, 500] }
  });

  assert.deepEqual(stepped.semanticSpec.layers[0].encoding.x.bin, { step: 60 });
  assert.deepEqual(stepped.resolvedScales.x.domain, [60, 480]);
  assert.deepEqual(bounded.semanticSpec.layers[0].encoding.x.bin, {
    boundaries: [50, 100, 225, 500]
  });
  assert.deepEqual(bounded.resolvedScales.x.domain, [50, 500]);
});

test("replaces the complete bin mode without retaining stale properties", () => {
  const maximum = barProgram().encodeX({
    field: "Displacement",
    bin: { maxBins: 10 }
  });
  const stepped = maximum.encodeX({
    field: "Displacement",
    bin: { step: 60 }
  });
  const bounded = stepped.encodeX({
    field: "Displacement",
    bin: { boundaries: [50, 100, 225, 500] }
  });

  assert.deepEqual(maximum.semanticSpec.layers[0].encoding.x.bin, { maxBins: 10 });
  assert.deepEqual(stepped.semanticSpec.layers[0].encoding.x.bin, { step: 60 });
  assert.deepEqual(bounded.semanticSpec.layers[0].encoding.x.bin, {
    boundaries: [50, 100, 225, 500]
  });
  assert.deepEqual(maximum.resolvedScales.x.domain, [50, 500]);
  assert.deepEqual(stepped.resolvedScales.x.domain, [60, 480]);
  assert.deepEqual(bounded.resolvedScales.x.domain, [50, 500]);
});
