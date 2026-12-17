import test from "node:test";
import assert from "node:assert/strict";
import { chart } from "../../../src/index.js";
import { getMarkItems } from "../../../src/inspection.js";
import { planTransition, sampleTransition, serializeAnimation, deserializeAnimation } from "../../../src/animation.js";
import { animationSceneRows } from "../../../src/core/sceneRows.js";
import { assertClose } from "../../support/numeric-assertions.js";

const points = (id, rows) => ({
  id, format: "geojson", coordinateKind: "planar", featureKey: "id",
  values: { type: "FeatureCollection", features: rows.map(([id, x]) => ({
    type: "Feature", id, properties: {}, geometry: { type: "Point", coordinates: [x, 30] }
  })) }
});
const map = (coarse, fine) => chart().createCanvas({ width: 200, height: 100, margin: 0 })
  .createGeometryData(points("towns", coarse))
  .createGeometryData(points("sites", fine))
  .createGeoLODData({ id: "levels", levels: [
    { id: "far", geometry: "towns" },
    { id: "near", geometry: "sites", parents: fine.map(([key, , parent = key]) => ({ key, parent })),
      enterZoom: 3, exitZoom: 2 }
  ] })
  .createProjection({ id: "map", type: "identity" })
  .createCoordinate({ type: "geo", id: "mapxy" })
  .createGeoPointMark({ id: "places", geometry: "levels", radiusPx: 3, opacity: .8, fill: "red" });
const zoom = p => p.editGeoLODData({ target: "levels", zoom: 4 })
  .editGeoPointMark({ target: "places", radiusPx: 9, fill: "blue" })
  .editProjection({ target: "map", translatePx: [30, 0] });
const plan = (from, to, options = {}) => planTransition({ from, to, options: { durationMs: 100, easing: "linear", ...options } });
const circles = frame => [...animationSceneRows(frame.scene)].filter(row => row.node.type === "circle")
  .map(({ node, decision, index }) => ({ ...node.properties, decision: decision ?? frame.decisions[index] }));

test("shared level points stay opaque through a moving camera and keep destination feature keys", () => {
  const a = map([["A", 30], ["B", 80]], [["B", 80], ["C", 100, "B"], ["A", 30]]);
  const b = zoom(a), [first, , last] = getMarkItems(b);
  const transition = plan(a, b, { formatVersion: 6 });
  const restored = deserializeAnimation(serializeAnimation(transition)).plan;
  for (const t of [5, 25, 50, 75, 95]) {
    const frame = sampleTransition(transition, t), [east, extra, west] = circles(frame);
    assert.deepEqual(frame.scene, sampleTransition(restored, t).scene);
    assert.equal(east.decision.itemKey, first.key);
    assert.equal(west.decision.itemKey, last.key);
    assert.equal(extra.decision.kind, "enter");
    assertClose(extra.opacity, .8 * t / 100);
    assertClose([east.x, west.x], [80 + .3 * t, 30 + .3 * t]);
    for (const dot of [west, east]) {
      assert.equal(dot.decision.kernel, "native-geo");
      assert.equal(dot.opacity, .8);
      assertClose(dot.radius, 3 + .06 * t);
    }
  }
  const reverse = circles(sampleTransition(plan(b, a), 50));
  assert.deepEqual(reverse.filter(row => row.decision.kernel === "native-geo").map(row => row.decision.itemKey),
    getMarkItems(a).map(item => item.key));
  assert.equal(reverse.filter(row => row.decision.kind === "exit").length, 1);
});

test("a point needs the same typed key, source coordinates and logical geometry across levels", () => {
  const a = map([[7, 10], ["A", 30], ["B", 60]], [["7", 10, 7], ["A", 31], ["C", 60, "B"]]);
  const distinct = map([[7, 10], ["A", 30], ["B", 60]], [[7, 10], ["A", 30], ["B", 60]]);
  for (const target of [zoom(a), zoom(distinct)]) {
    const rows = circles(sampleTransition(plan(a, target), 50));
    assert.deepEqual(rows.map(row => row.decision.kind).sort(), ["enter", "enter", "enter", "exit", "exit", "exit"]);
  }
});
