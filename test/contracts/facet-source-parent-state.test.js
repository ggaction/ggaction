import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// editFacetSource replays the faceted recipe on a revised source. Every
// state the parent holds beside that recipe (its title, theme, header and
// guide policies, legends, the composition settings and any key added later)
// must come through the replay: the contract reads every parent-level key, so
// a new key that the replay forgets fails here.

const rows = [{ g: "a", x: 1, y: 2, c: "p" }, { g: "a", x: 2, y: 3, c: "q" }, { g: "b", x: 1, y: 1, c: "p" }, { g: "b", x: 3, y: 2, c: "q" }];

function faceted() {
  return chart().createCanvas({ width: 520, height: 320 }).createData({ id: "d", values: rows })
    .createScatterPlot({ id: "m", x: "x", y: "y", color: "c" })
    .facet({ field: "g" })
    .editFacetHeaders({ fontSize: 15 })
    .createTitle({ text: "Parent title" })
    .applyTheme({ theme: "dark" });
}

// What the source edit itself changes: the marks and their plot records.
const EDITED = new Set(["marks", "plots"]);

test("every parent-level state key survives editFacetSource", () => {
  const before = faceted();
  const after = before.editFacetSource({ action: { action: "editPointMark", options: { opacity: 0.5 } } });
  assert.deepEqual(Object.keys(after.materializationConfigs).sort(), Object.keys(before.materializationConfigs).sort());
  for (const key of Object.keys(before.materializationConfigs)) {
    if (EDITED.has(key)) continue;
    assert.deepEqual(after.materializationConfigs[key], before.materializationConfigs[key], `materializationConfigs.${key}`);
  }
  assert.deepEqual(after.semanticSpec.title, before.semanticSpec.title);
  assert.deepEqual(after.titleConfig, before.titleConfig);
  assert.deepEqual(Object.keys(after.semanticSpec.guides).sort(), Object.keys(before.semanticSpec.guides).sort());
  const { children: _a, ...afterComposition } = after.compositionSpec;
  const { children: _b, ...beforeComposition } = before.compositionSpec;
  assert.deepEqual(afterComposition, beforeComposition);
  // The edit itself reached every cell.
  for (const child of Object.values(after.children)) assert.equal(child.graphicSpec.objects.m.items[0].properties.opacity, 0.5);
});
