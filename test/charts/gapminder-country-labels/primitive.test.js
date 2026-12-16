import assert from "node:assert/strict";
import test from "node:test";

import { loadGapminder } from "../../support/data.js";
import {
  enumerateLabelOffsets,
  resolveLabelLayoutOracle as resolveWithMeasure,
  resolveLeaderSegment
} from "../../oracles/label-layout.js";
import { productionTextBounds, productionTextWidth } from "../../support/text-bounds.js";

// The oracle places labels whose extents the library's own metrics give.
const resolveLabelLayoutOracle = options => resolveWithMeasure(options, productionTextBounds);
import { LABEL_LAYOUT } from "./fixture.js";
import { createGapminderCountryLabelPrimitiveResult } from "./primitive.program.js";
import { assertClose } from "../../support/numeric-assertions.js";

test("locks the measured text extents and displacement candidate order", () => {
  assertClose(productionTextWidth("Wi", 10), 10.9, { tolerance: 1e-12 });
  // Digits are as wide as capitals, the narrow class is i, l, I and punctuation.
  assertClose(productionTextWidth("10", 10), 12.2, { tolerance: 1e-12 });
  const bounds = productionTextBounds({
      x: 50,
      y: 20,
      text: "Wi",
      fontSize: 10,
      textAlign: "center",
      textBaseline: "middle"
  });
  assertClose(bounds.left, 44.55, { tolerance: 1e-12 });
  assertClose(bounds.right, 55.45, { tolerance: 1e-12 });
  assert.equal(bounds.top, 15);
  assert.equal(bounds.bottom, 25);
  assert.deepEqual(
    enumerateLabelOffsets({ axis: "both", padding: 3, maxDisplacement: 6 })
      .slice(0, 5)
      .map(({ x, y }) => ({ x, y })),
    [
      { x: 0, y: 0 },
      { x: 0, y: -3 },
      { x: 0, y: 3 },
      { x: 3, y: 0 },
      { x: -3, y: 0 }
    ]
  );
});

test("keeps separated labels fixed and warns deterministically when impossible", () => {
  const separated = resolveLabelLayoutOracle({
    items: [
      { id: "a", x: 10, y: 10, sourceX: 10, sourceY: 10, text: "A", fontSize: 10 },
      { id: "b", x: 70, y: 40, sourceX: 70, sourceY: 40, text: "B", fontSize: 10 }
    ],
    bounds: { left: 0, right: 100, top: 0, bottom: 50 }
  });
  assert.deepEqual(separated.items.map(item => [item.dx, item.dy]), [[0, 0], [0, 0]]);
  assert.deepEqual(separated.warnings, []);

  const impossible = resolveLabelLayoutOracle({
    items: [
      { id: "a", x: 5, y: 5, sourceX: 5, sourceY: 5, text: "Wide", fontSize: 20 },
      { id: "b", x: 5, y: 5, sourceX: 5, sourceY: 5, text: "Wide", fontSize: 20 }
    ],
    padding: 3,
    maxDisplacement: 0,
    bounds: { left: 0, right: 20, top: 0, bottom: 10 }
  });
  assert.deepEqual(impossible.warnings.map(warning => warning.code), ["overlap", "bounds"]);
});

test("authors the Gapminder primitive with bounded labels and exact leaders", () => {
  const result = createGapminderCountryLabelPrimitiveResult(loadGapminder());
  assert.equal(result.rows.length, 18);
  assert.equal(result.resolution.overlapBefore > 0, true);
  assert.equal(result.resolution.overlapAfter, 0);
  assert.deepEqual(result.resolution.warnings, []);
  assert.equal(result.leaders.length > 0, true);
  assert.equal(result.resolution.items.every(item =>
    item.distance <= LABEL_LAYOUT.maxDisplacement + 1e-9 &&
    item.collisionBounds.left >= LABEL_LAYOUT.plot.left &&
    item.collisionBounds.right <= LABEL_LAYOUT.plot.right &&
    item.collisionBounds.top >= LABEL_LAYOUT.plot.top &&
    item.collisionBounds.bottom <= LABEL_LAYOUT.plot.bottom
  ), true);
  assert.deepEqual(
    result.leaders,
    result.resolution.items.map(resolveLeaderSegment).filter(Boolean)
  );
  assert.deepEqual(
    result.program.graphicSpec.objects.countryLabels.items.map(
      item => [item.properties.x, item.properties.y]
    ),
    result.resolution.items.map(item => [item.x, item.y])
  );
  const children = result.program.graphicSpec.objects["plot-main"].children;
  assert.equal(
    children.indexOf("countryLabels-label-leaders") < children.indexOf("countries"),
    true
  );
  assert.equal(children.indexOf("countries") < children.indexOf("countryLabels"), true);
  assert.equal(result.program.trace.children.some(node => node.op === "layoutLabels"), false);
});
