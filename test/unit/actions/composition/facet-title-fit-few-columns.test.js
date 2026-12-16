import assert from "node:assert/strict";
import test from "node:test";
import { analysisFigure, analysisFigureCases, assertTitleHeld, canvasOf } from "../../../support/composed-title-fit.js";

// The whole-figure Canvas of a faceted chart is shared by its panels, so a
// title asked to be as wide as the panels' own Canvases laid side by side is
// wider than the figure. The figure grows to hold it instead of refusing.

for (const columns of [1, 2]) {
  for (const { label, ...policy } of analysisFigureCases(columns)) {
    test(`a title wider than the figure is held: ${label}`, () => {
      const { unit, facet, title } = analysisFigure(policy);
      const titled = unit.facet(facet).createTitle(title);
      assertTitleHeld(titled, title, label);
      const { width, height } = canvasOf(titled);
      assert.ok(Number.isInteger(width) && Number.isInteger(height));
    });
  }
}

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
