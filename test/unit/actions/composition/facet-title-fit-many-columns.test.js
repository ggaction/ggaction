import assert from "node:assert/strict";
import test from "node:test";
import { analysisFigure, analysisFigureCases, assertTitleHeld, canvasOf } from "../../../support/composed-title-fit.js";

// The whole-figure Canvas of a faceted chart is shared by its panels, so a
// title asked to be as wide as the panels' own Canvases laid side by side is
// wider than the figure. The figure grows to hold it instead of refusing.

for (const columns of [3, 4]) {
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
