import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../src/index.js";

// An edit writes its own part of a mark's stored configuration and keeps
// what other actions stored beside it, as every other plot edit does.
test("editGeoAnnotation keeps the mark configuration other actions stored beside its own", () => {
  const created = chart().createCanvas({ width: 300, height: 200, margin: 0 })
    .createProjection({ id: "map", type: "identity" }).createCoordinate({ type: "geo" })
    .createGeoAnnotation({ anchor: { type: "position", position: [30, 40] }, text: "Here" });
  const id = "geo-annotation";
  const beside = created._withMarkConfig(id, { ...created.markConfigs[id], labelAuthoring: { kept: true } });
  const edited = beside.editGeoAnnotation({ text: "There" });
  assert.deepEqual(edited.markConfigs[id].labelAuthoring, { kept: true });
  assert.equal(edited.graphicSpec.objects[id].items[0].properties.text, "There");
});
