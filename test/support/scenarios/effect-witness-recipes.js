import { readFileSync } from "node:fs";

import { chart, hconcat, prepareFontResource, prepareImageResource, prepareTextMetrics } from "../../../src/index.js";
import { computeGraphEdgeRoutesAsync, createGraphRouteExecutor, prepareGraphEdgeRoutes } from "../../../src/graph.js";
import { ROUTE_EXECUTION_MAXIMA } from "../../../src/grammar/graph/routes/execution.js";
import { loadZooDataset } from "../datasets/zoo.js";

// Charts whose final state keeps what each call did. The lifecycle recipes
// also call these actions, but on a resource a later call removes or with a
// value the chart already had; a call counts as covered only where the final
// chart still shows it (test/support/kept-effects.js), so each action here is
// called once with a value that changes the chart and nothing later undoes.

const DATASET = "zoo-multi-encoding-styles";

function styleRows() {
  return loadZooDataset(DATASET).map((row, index) => ({
    ...row,
    angle: index * 30,
    radius: 1 + (index % 5),
    category: `Category ${index % 4}`,
    group: `Group ${index % 3}`,
    positive: row.y + 1,
    order: (index * 7) % 12,
    value: 1 + ((index * 5) % 9),
    // Every group has a row at every slot (12 rows, 3 groups, 4 slots).
    slot: index % 4
  }));
}

const canvas = () => chart().createCanvas({ width: 760, height: 520, margin: { top: 70, right: 260, bottom: 130, left: 90 } });

// Scales, point transforms, legend parts and axis parts of one scatter plot.
function buildGuidedScatter() {
  return chart().createCanvas({ width: 1220, height: 820, margin: { top: 150, right: 310, bottom: 310, left: 230 } })
    .createData({ id: "styles", values: styleRows() })
    .createPointMark({ id: "witnessPoints" })
    .encodeX({ target: "witnessPoints", field: "x", scale: { nice: false, zero: false } })
    .encodeY({ target: "witnessPoints", field: "positive", scale: { nice: false, zero: false } })
    .encodeColor({ target: "witnessPoints", field: "color", scale: { palette: "tableau10" } })
    .encodeShape({ target: "witnessPoints", field: "color" })
    .encodeSize({ target: "witnessPoints", field: "size", scale: { range: [12, 80] } })
    .encodeOpacity({ target: "witnessPoints", field: "opacity" })
    .createGuides({ legend: { position: "right" } })
    .editXScale({ target: "witnessPoints", nice: true })
    .editYScale({ target: "witnessPoints", zero: true })
    .editColorScale({ target: "witnessPoints", palette: "set2" })
    .editShapeScale({ target: "witnessPoints", unknown: "square" })
    .editSizeScale({ target: "witnessPoints", range: [16, 96] })
    .editOpacityScale({ target: "witnessPoints", reverse: true })
    .jitterPoints({ target: "witnessPoints", channel: "y", maxOffset: { pixels: 2 }, seed: "witness-jitter", key: "id" })
    .editLegend({ target: "witnessPoints", channels: ["color"], itemGap: 22 })
    .editLegendBlock({ target: "witnessPoints", channel: "color", title: "Colour block" })
    .editLegendLayout({ target: "witnessPoints", position: "bottom", align: "left", offset: 30 })
    .editLegendLabels({ target: "witnessPoints", color: "#1e293b", fontSize: 12 })
    .editLegendTitle({ target: "witnessPoints", title: "Colour", fontSize: 13 })
    .editLegendBorder({ target: "witnessPoints", border: { color: "#94a3b8", lineWidth: 1, padding: 8 } })
    .editAxes({ x: { labels: { fontSize: 13 } } })
    .editXAxis({ title: { text: "Index" } })
    .editYAxis({ line: { color: "#0f172a" } });
}

// A size legend's symbols (a legend edit naming the colour block keeps only
// that block, so this legend has a chart of its own), and a removed title.
function buildSizeLegend() {
  return canvas()
    .createData({ id: "sizes", values: styleRows() })
    .createPointMark({ id: "sizedPoints" })
    .encodeX({ target: "sizedPoints", field: "x" })
    .encodeY({ target: "sizedPoints", field: "positive" })
    .encodeSize({ target: "sizedPoints", field: "size", scale: { range: [12, 80] } })
    .createGuides({ legend: { position: "right" } })
    .editLegendSymbols({ target: "sizedPoints", count: 3 })
    // A removal the final chart keeps: no title.
    .createTitle({ text: "Sizes" })
    .removeTitle();
}

// Path order, category order, tick and rule marks, series layout and packing.
function buildOrderedMarks() {
  const rows = styleRows();
  const lines = canvas()
    .createData({ id: "lines", values: rows })
    .createLineMark({ id: "witnessLines" })
    .encodeX({ target: "witnessLines", field: "x" })
    .encodeY({ target: "witnessLines", field: "positive" })
    .encodePathOrder({ target: "witnessLines", field: "order", order: "descending" })
    .createTickMark({ id: "witnessTicks", data: "lines", length: 12 })
    .encodeX({ target: "witnessTicks", field: "x", scale: { id: "x" } })
    .encodeY({ target: "witnessTicks", field: "positive", scale: { id: "y" } })
    .editTickMark({ target: "witnessTicks", length: 20, stroke: "#be123c" })
    .createRuleMark({ id: "witnessRule", data: "lines" })
    .encodeY({ target: "witnessRule", field: "positive", scale: { id: "y" } })
    .editRuleMark({ target: "witnessRule", stroke: "#0369a1", opacity: 0.4 });
  const bars = canvas()
    .createData({ id: "bars", values: rows })
    .createBarPlot({ id: "witnessBars", x: "category", y: { field: "value", aggregate: "sum" } })
    .orderCategories({ target: "witnessBars", channel: "x", by: { field: "value", aggregate: "sum" }, direction: "descending" });
  const areas = canvas()
    .createData({ id: "areas", values: rows })
    .createAreaPlot({ id: "witnessAreas", x: "slot", y: "value", groupBy: "group", color: "group" })
    .layoutSeries({ target: "witnessAreas", mode: "stack" });
  const strip = canvas()
    .createData({ id: "strip", values: rows })
    .createStripPlot({ id: "witnessStrip", x: "radius", y: { field: "group", fieldType: "nominal" }, guides: false })
    .encodePointRadius({ target: "witnessStrip", value: 6 })
    .removePointRadius({ target: "witnessStrip" })
    .packPoints({ target: "witnessStrip", channel: "y", overflow: "overlap" });
  return hconcat({ id: "witnessOrdered", programs: [
    { id: "lines", program: lines }, { id: "bars", program: bars }, { id: "areas", program: areas }, { id: "strip", program: strip }
  ] });
}

// Polar scale and axis parts, and one parallel axis edited and one removed.
function buildPolarAndParallel() {
  const rows = styleRows();
  const polar = chart().createCanvas({ width: 560, height: 560, margin: { top: 70, right: 70, bottom: 70, left: 70 } })
    .createData({ id: "polarRows", values: rows })
    .createPolarScatterPlot({ id: "witnessPolar", theta: "angle", radius: { field: "radius", scale: { zero: true } }, guides: false })
    .editRScale({ target: "witnessPolar", zero: false })
    .createThetaAxisLine({ color: "#334155", lineWidth: 1 })
    .createRadialAxisLine({ color: "#334155", lineWidth: 1 })
    .createThetaAxisTitle({ text: "Angle" })
    .editThetaAxisLine({ lineWidth: 2.5 })
    .editRadialAxisLine({ color: "#0f766e" })
    .editThetaAxisTitle({ text: "Direction" });
  const parallel = canvas()
    .createData({ id: "parallelRows", values: rows })
    .createParallelCoordinates({ id: "witnessParallel", dimensions: ["x", "positive", "size"] })
    .editParallelAxis({ field: "x", title: { text: "Index" }, line: { lineWidth: 2.5 } })
    .removeParallelAxis({ field: "size" });
  return hconcat({ id: "witnessPolarParallel", programs: [{ id: "polar", program: polar }, { id: "parallel", program: parallel }] });
}

// A layer and an inserted child that the composition keeps.
function buildKeptComposition() {
  const panel = (fill, title) => chart().createCanvas({ width: 340, height: 260, margin: { top: 60, right: 35, bottom: 60, left: 65 } })
    .createData({ values: styleRows() })
    .createPointMark({ fill })
    .encodeX({ field: "x", scale: { zero: false } })
    .encodeY({ field: "positive", scale: { zero: false } })
    .createGuides({ legend: false })
    .createTitle({ text: title });
  return hconcat({ id: "witnessPair", programs: [{ id: "left", program: panel("#2563eb", "Left") }, { id: "right", program: panel("#f97316", "Right") }] })
    .createLayerPlot({ target: { childPath: ["left"] }, source: "point", id: "witnessLayer", placement: "back",
      plot: { action: "createScatterPlot", inherit: { color: false }, options: { guides: false } } })
    .insertCompositionChild({ id: "inserted", program: panel("#16a34a", "Inserted"), after: "left" });
}

// A theme, a partition plot, the geo data and mark edits, and the prepared
// image, font, text-metrics and edge-route resources, all kept.
const imageBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><rect width="2" height="1" fill="red"/></svg>');
const imageSource = { uri: "fixture:witness-image", expectedHash: "3a12088d5970454aebf783f37e77640d75dab6494850606f04ca6646a62d005c", mimeType: "image/svg+xml" };
const imageHost = { requestToken: "witness-image", load: () => ({ bytes: imageBytes, mimeType: imageSource.mimeType }),
  decode: () => ({ width: 2, height: 1, originClean: true }) };
const fontBytes = new Uint8Array(readFileSync(new URL("../../fixtures/fonts/metric-fixture.ttf", import.meta.url)));
const fontSource = { uri: "fixture:witness-font", expectedHash: "cd7546c63196b68eda1205ca5544da143e0626cfb5623aa8a8988bf69b287878",
  mimeType: "font/ttf", family: "sans-serif", style: "normal", weight: 400, metricsProviderVersion: "witness@1" };
const fontHost = { requestToken: "witness-font", load: () => ({ bytes: fontBytes, mimeType: "font/ttf" }),
  decode: value => Object.fromEntries(["contentHash", "family", "style", "weight", "metricsProviderVersion"].map(key => [key, value[key]])),
  measure: ({ asset, queries }) => ({ contentHash: asset.contentHash, metricsProviderVersion: asset.metricsProviderVersion, widths: queries.map((_, index) => 5 + index) }) };

const imageBase = chart().createCanvas({ width: 760, height: 520 });
const imageCreated = imageBase.createImageResource({
  prepared: await prepareImageResource(imageBase, { kind: "create", id: "witnessImage", ...imageSource }, imageHost),
  requestToken: imageHost.requestToken
}).createImageMark({ id: "witnessImageMark", image: "witnessImage", viewport: { x: 0, y: 0, width: 40, height: 20 }, fit: "cover" })
  .editImageMark({ target: "witnessImageMark", opacity: 0.6, alt: "Witness image" });
const imageReplaced = imageCreated.replaceImageResource({
  prepared: await prepareImageResource(imageCreated, { kind: "replace", target: "witnessImage", ...imageSource }, imageHost),
  requestToken: imageHost.requestToken
});
const fontCreated = imageReplaced.createFontResource({
  prepared: await prepareFontResource(imageReplaced, { kind: "create", id: "witnessFont", ...fontSource }, fontHost),
  requestToken: fontHost.requestToken
});
const fontReplaced = fontCreated.replaceFontResource({
  prepared: await prepareFontResource(fontCreated, { kind: "replace", target: "witnessFont", ...fontSource }, fontHost),
  requestToken: fontHost.requestToken
});
const fontMeasured = fontReplaced.applyTextMetrics({
  prepared: await prepareTextMetrics(fontReplaced, { id: "witness-font-metrics", fonts: ["witnessFont"] },
    // Measured again with other widths, so the applied profile is new.
    { requestToken: fontHost.requestToken, decode: fontHost.decode,
      measure: ({ asset, queries }) => ({ contentHash: asset.contentHash, metricsProviderVersion: asset.metricsProviderVersion, widths: queries.map((_, index) => 7 + index) }) }),
  requestToken: fontHost.requestToken
});
const routeExecutor = createGraphRouteExecutor({ createWorker() {
  const listeners = new Map();
  return { addEventListener: (type, listener) => listeners.set(type, listener), removeEventListener: type => listeners.delete(type), terminate: () => listeners.clear(),
    postMessage({ job }) { computeGraphEdgeRoutesAsync(structuredClone(job)).then(data => listeners.get("message")?.({ data }), error => listeners.get("error")?.({ error })); } };
} });
const routeHost = { requestToken: "witness-route", executor: routeExecutor, deadlineMs: 30000 };
const routeBase = fontMeasured.createData({ id: "routeNodes", values: [{ id: 0 }, { id: 1 }, { id: 2 }] })
  .createData({ id: "routeEdges", values: [{ id: "a", source: 0, target: 1 }, { id: "b", source: 1, target: 2 }] })
  .createGraphData({ id: "routeGraph", nodes: "routeNodes", edges: "routeEdges", nodeKey: "id", edgeKey: "id", source: "source", target: "target" })
  .layoutGraph({ id: "routeLayout", graph: "routeGraph", method: "fixed", options: { positions: [{ key: 0, x: 0, y: 0 }, { key: 1, x: 10, y: 10 }, { key: 2, x: 20, y: 0 }] } });
const routeCreated = routeBase.bundleGraphEdges({ prepared: await prepareGraphEdgeRoutes(routeBase, { kind: "create", id: "witnessRoute", graph: "routeGraph",
  layout: "routeLayout", method: "edge-path", options: { execution: { policy: "bounded-route@1", ...ROUTE_EXECUTION_MAXIMA } } }, routeHost), requestToken: routeHost.requestToken });
const resourceBase = routeCreated.applyGraphEdgeRoutesUpdate({ prepared: await prepareGraphEdgeRoutes(routeCreated, { kind: "update", edit: { action: "editLayout",
  args: { target: "routeLayout", node: { key: 2, x: 30, y: 5 } } } }, routeHost), requestToken: routeHost.requestToken });
routeExecutor.dispose();

function buildKeptResources() {
  const rows = styleRows();
  return resourceBase
    .createData({ id: "source", values: rows })
    .createHierarchyData({ id: "witnessHierarchy", data: "source", groupFields: ["category"], value: "positive" })
    .layoutHierarchy({ id: "witnessPartitionLayout", hierarchy: "witnessHierarchy", method: "partition" })
    .createPartitionPlot({ id: "witnessPartition", layout: "witnessPartitionLayout", labels: false })
    .createGeometryData({ id: "witnessGeometry", format: "geojson", coordinateKind: "planar", featureKey: "id",
      values: { type: "FeatureCollection", features: rows.map(row => ({ type: "Feature", id: row.id,
        properties: { category: row.category }, geometry: { type: "Point", coordinates: [row.x, row.positive] } })) } })
    .createGeoJoinData({ id: "witnessJoin", geometry: "witnessGeometry", data: "source", geometryKey: "id", dataKey: "id" })
    .createData({ id: "otherSource", values: rows.map(row => ({ ...row, label: row.category })) })
    .editGeoJoinData({ target: "witnessJoin", data: "otherSource" })
    .createGeoRouteData({ id: "witnessRouteGeometry", routes: "witnessRoute", coordinateKind: "planar" })
    .editGeoRouteData({ target: "witnessRouteGeometry", coordinateKind: "geographic" })
    .createProjection({ id: "witnessProjection", type: "identity", fit: { geometry: "witnessGeometry", width: 200, height: 100, padding: 4 } })
    .createCoordinate({ id: "witnessGeo", type: "geo", projection: "witnessProjection" })
    .createGeoShapeMark({ id: "witnessShapes", coordinate: "witnessGeo", geometry: "witnessGeometry", opacity: 0.3 })
    .editGeoShapeMark({ target: "witnessShapes", fill: "#7c3aed" })
    .applyTheme({ theme: { base: "dark", tokens: { axisStrokeWidth: 2, gridStrokeWidth: 1 } } })
    .applyTextMetrics({ profile: { schemaVersion: 1, id: "witnessProfile", measurements: [] } });
}

function recipe(id, build) {
  return Object.freeze({ id, datasets: Object.freeze([DATASET]), factors: Object.freeze({ variant: Object.freeze(["kept"]) }), build });
}

export const EFFECT_WITNESS_RECIPES = Object.freeze([
  recipe("witness-guided-scatter", buildGuidedScatter),
  recipe("witness-size-legend", buildSizeLegend),
  recipe("witness-ordered-marks", buildOrderedMarks),
  recipe("witness-polar-parallel", buildPolarAndParallel),
  recipe("witness-kept-composition", buildKeptComposition),
  recipe("witness-kept-resources", buildKeptResources)
]);
