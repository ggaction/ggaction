import assert from "node:assert/strict";
import test from "node:test";
import { analysisFigure, canvasOf } from "../../../support/composed-title-fit.js";
import { registerFacetTitleFits } from "../../../support/facet-title-fit.js";

for (const columns of [1, 2]) registerFacetTitleFits(columns);

test("the same title request settles at the same size whatever order it was reached in", () => {
  const { unit, facet, title, canvas } = analysisFigure({ columns: 2 });
  const direct = unit.facet(facet).createTitle(title);
  const promoted = unit.createTitle(title).facet(facet);
  const edited = unit.facet(facet).createTitle({ text: "Short" }).editTitle(title);
  const relaid = unit.facet({ ...facet, columns: 3 }).editCompositionLayout({ columns: 2 }).createTitle(title);
  for (const [name, other] of Object.entries({ promoted, edited, relaid })) {
    assert.deepEqual(canvasOf(other), canvasOf(direct), name);
    assert.deepEqual(other.materializationConfigs.canvas.requestedSize, { width: canvas.width, height: canvas.height }, name);
  }
  assert.deepEqual(promoted.graphicSpec, direct.graphicSpec);
  // The figure returns to the size it had without the title.
  assert.deepEqual(canvasOf(direct.removeTitle()), canvasOf(unit.facet(facet)));
});
