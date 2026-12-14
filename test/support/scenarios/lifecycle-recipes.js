import { directProgramOperations } from "../program-traces.js";
import { chart, hconcat, vconcat, prepareDataUpdate, prepareImageResource, prepareFontResource, prepareTextMetrics } from "../../../src/index.js";
import { readFileSync } from "node:fs";
import { prepareGraphEdgeRoutes, createGraphRouteExecutor, computeGraphEdgeRoutesAsync } from "../../../src/graph.js";
import { ROUTE_EXECUTION_MAXIMA } from "../../../src/grammar/graph/routes/execution.js";

import { loadZooDataset } from "../datasets/zoo.js";
import {
  realisticDatasetIds,
  realisticDatasetRoles,
  realisticDatasetSupports,
  realisticLifecycleEligible,
  realisticLifecycleRows,
  realisticSourceFields
} from "./realistic-data.js";
import { cellCanvas } from "./facet-cell-canvas.js";

// Prepare once, then keep every recipe build synchronous on the exact immutable
// receiver. This unused source fixture is separate from the chart's source rows.
const preparedSourceBase = chart();
const preparedSourceToken = "lifecycle-source";
const preparedSource = await prepareDataUpdate(preparedSourceBase, {
  kind: "create",
  id: "unusedPreparedLifecycleSource",
  source: { kind: "inline", values: [{ fixture: "prepared-source", value: 1 }] }
}, { requestToken: preparedSourceToken });

// Exercise asynchronous image authority once without changing synchronous recipe builds.
// The temporary image mark is removed before any chart data is authored.
const imageBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1"><rect width="2" height="1" fill="red"/></svg>');
const imageSource = { uri: "fixture:lifecycle-image", expectedHash: "3a12088d5970454aebf783f37e77640d75dab6494850606f04ca6646a62d005c", mimeType: "image/svg+xml" };
const imageHost = { requestToken: "lifecycle-image", load: () => ({ bytes: imageBytes, mimeType: imageSource.mimeType }),
  decode: () => ({ width: 2, height: 1, originClean: true }) };
const imageBase = preparedSourceBase.applyDataUpdate({ prepared: preparedSource, requestToken: preparedSourceToken }).createCanvas();
const imageCreate = await prepareImageResource(imageBase, { kind: "create", id: "unusedLifecycleImage", ...imageSource }, imageHost);
const imageMarked = imageBase.createImageResource({ prepared: imageCreate, requestToken: imageHost.requestToken })
  .createImageMark({ id: "unusedImageMark", image: "unusedLifecycleImage", viewport: { x: 0, y: 0, width: 10, height: 10 },
    fit: "cover", align: [0, 1], opacity: 0.5, alt: "Lifecycle fixture", clip: { x: 0, y: 0, width: 8, height: 8 } })
  .editImageMark({ target: "unusedImageMark", image: "unusedLifecycleImage", viewport: "auto", fit: "fill", align: [1, 0], opacity: 1, alt: "Updated fixture", clip: false });
const imageReplacement = await prepareImageResource(imageMarked, { kind: "replace", target: "unusedLifecycleImage", ...imageSource }, imageHost);
const imageResourceBase = imageMarked.replaceImageResource({ prepared: imageReplacement, requestToken: imageHost.requestToken })
  .removeMark({ target: "unusedImageMark" }).removeResource({ kind: "image", id: "unusedLifecycleImage", cascade: false });

const fontBytes = new Uint8Array(readFileSync(new URL("../../fixtures/fonts/metric-fixture.ttf", import.meta.url)));
const fontSource = { uri: "fixture:lifecycle-font", expectedHash: "cd7546c63196b68eda1205ca5544da143e0626cfb5623aa8a8988bf69b287878",
  mimeType: "font/ttf", family: "sans-serif", style: "normal", weight: 400, metricsProviderVersion: "lifecycle@1" };
const fontHost = { requestToken: "lifecycle-font", load: () => ({ bytes: fontBytes, mimeType: "font/ttf" }),
  decode: value => Object.fromEntries(["contentHash", "family", "style", "weight", "metricsProviderVersion"].map(key => [key, value[key]])),
  measure: ({ asset, queries }) => ({ contentHash: asset.contentHash, metricsProviderVersion: asset.metricsProviderVersion, widths: queries.map(() => 0) }) };
const fontCreated = imageResourceBase.createFontResource({ prepared: await prepareFontResource(imageResourceBase,
  { kind: "create", id: "unusedLifecycleFont", ...fontSource }, fontHost), requestToken: fontHost.requestToken });
const fontMeasured = fontCreated.applyTextMetrics({ prepared: await prepareTextMetrics(fontCreated, { id: "lifecycle-exact-font", fonts: ["unusedLifecycleFont"] },
  { requestToken: fontHost.requestToken, decode: fontHost.decode, measure: fontHost.measure }), requestToken: fontHost.requestToken });
const fontResourceBase = fontMeasured.replaceFontResource({ prepared: await prepareFontResource(fontMeasured,
  { kind: "replace", target: "unusedLifecycleFont", ...fontSource }, fontHost), requestToken: fontHost.requestToken })
  .removeResource({ kind: "font", id: "unusedLifecycleFont", cascade: true });

// Exercise one prepared native route update on its exact receiver, then remove
// the temporary graph so the recipes below start from the same resources.
const routeExecutor = createGraphRouteExecutor({ createWorker() {
  const listeners = new Map();
  return { addEventListener: (type, listener) => listeners.set(type, listener), removeEventListener: type => listeners.delete(type), terminate: () => listeners.clear(),
    postMessage({ job }) { computeGraphEdgeRoutesAsync(structuredClone(job)).then(data => listeners.get("message")?.({ data }), error => listeners.get("error")?.({ error })); } };
} });
const routeHost = { requestToken: "lifecycle-route", executor: routeExecutor, deadlineMs: 30000 };
const routeBase = fontResourceBase.createData({ id: "unusedRouteNodes", values: [{ id: 0 }, { id: 1 }] })
  .createData({ id: "unusedRouteEdges", values: [{ id: "e", source: 0, target: 1 }] })
  .createGraphData({ id: "unusedRouteGraph", nodes: "unusedRouteNodes", edges: "unusedRouteEdges", nodeKey: "id", edgeKey: "id", source: "source", target: "target" })
  .layoutGraph({ id: "unusedRouteLayout", graph: "unusedRouteGraph", method: "fixed", options: { positions: [{ key: 0, x: 0, y: 0 }, { key: 1, x: 10, y: 10 }] } });
const routeCreated = routeBase.bundleGraphEdges({ prepared: await prepareGraphEdgeRoutes(routeBase, { kind: "create", id: "unusedRoute", graph: "unusedRouteGraph",
  layout: "unusedRouteLayout", method: "edge-path", options: { execution: { policy: "bounded-route@1", ...ROUTE_EXECUTION_MAXIMA } } }, routeHost), requestToken: routeHost.requestToken });
const routeUpdated = routeCreated.applyGraphEdgeRoutesUpdate({ prepared: await prepareGraphEdgeRoutes(routeCreated, { kind: "update", edit: { action: "editLayout",
  args: { target: "unusedRouteLayout", node: { key: 1, x: 20, y: 5 } } } }, routeHost), requestToken: routeHost.requestToken });
routeExecutor.dispose();
const preparedResourceBase = routeUpdated.removeResource({ kind: "edge-route", id: "unusedRoute", cascade: false })
  .removeResource({ kind: "layout", id: "unusedRouteLayout", cascade: false }).removeResource({ kind: "graph", id: "unusedRouteGraph", cascade: false })
  .removeData({ id: "unusedRouteEdges" }).removeData({ id: "unusedRouteNodes" });

const CARTESIAN_CANVAS = Object.freeze({
  width: 920,
  height: 560,
  margin: Object.freeze({ top: 110, right: 220, bottom: 120, left: 150 })
});

function cartesianCanvas(factors) {
  return factors.dataset?.startsWith("tt-")
    ? {
        width: 3000,
        height: 1500,
        margin: { top: 460, right: 900, bottom: 520, left: 720 }
      }
    : CARTESIAN_CANVAS;
}

function recipe(id, datasets, factors, build) {
  return Object.freeze({
    id,
    datasets: Object.freeze(datasets),
    factors: Object.freeze(factors),
    build
  });
}

function lifecycleSourceRows(dataset, kind, zooDataset) {
  return dataset?.startsWith("tt-")
    ? realisticLifecycleRows(dataset, kind).rows
    : loadZooDataset(zooDataset);
}

function lifecycleTitle(factors, purpose) {
  if (!factors.dataset?.startsWith("tt-")) {
    const titles = {
      "Derived-data analysis": "Derived-data lifecycle",
      "Multivariate relationship": "Scatter facade lifecycle",
      "Temporal trend": "Line facade lifecycle",
      "Grouped comparison": "Bar facade lifecycle",
      "Multivariate profile": "Parallel-coordinate facade lifecycle",
      "Ranged observations": "Mark create-edit-remove lifecycle",
      "Compact deviations": "Horizon revision lifecycle",
      "Modeled relationship": "Regression owner lifecycle",
      "Distribution summary": "Box-plot revision lifecycle",
      "Gradient distribution": "Gradient-plot revision lifecycle",
      "Violin distribution": "Violin facade lifecycle",
      "Guide-rich relationship": "Guide lifecycle",
      "Polar category profile": "Polar guide lifecycle",
      "Selected observations": "Selection and filtering lifecycle",
      "Derived resource analysis": "Direct data and scale resources",
      "Annotated observations": "Direct point and text appearance",
      "Ranged comparison": "Direct ranged-mark encodings",
      "Observed distribution": "Direct histogram encoding",
      "Parallel multivariate profile": "Direct parallel-coordinate encoding",
      "Regression components": "Direct regression components",
      "Guided relationship": "Direct aggregate guides",
      "Axis comparison": "Direct axis and grid facades",
      "Polar guide components": "Direct Polar guide components"
    };
    if (purpose.endsWith(" uncertainty")) {
      return `Error ${purpose.slice(0, -" uncertainty".length)} lifecycle`;
    }
    if (purpose.endsWith(" grouped comparison")) {
      return `Direct ${purpose.slice(0, -" grouped comparison".length)} grouped offsets`;
    }
    if (purpose.startsWith("Axis ")) return `Direct axis ${purpose.slice("Axis ".length)}`;
    return titles[purpose] ?? purpose;
  }
  const roles = realisticDatasetRoles(factors.dataset);
  const fields = realisticSourceFields(factors.dataset, {
    measure: roles.measures[0],
    dimension: roles.dimensions[0]
  });
  const [measure, dimension] = fields;
  const unit = measure.unit === undefined ? "" : ` (${measure.unit})`;
  return `${purpose}: ${measure.label}${unit} by ${dimension.label}`;
}

function lifecyclePurpose(recipeId, factors) {
  const purposes = {
    "action-derived-data": "Derived-data analysis",
    "action-scatter-facade": "Multivariate relationship",
    "action-line-facade": "Temporal trend",
    "action-area-facade": "Temporal baseline area",
    "action-bar-facade": "Grouped comparison",
    "action-parallel-facade": "Multivariate profile",
    "action-mark-lifecycle": "Ranged observations",
    "action-horizon-lifecycle": "Compact deviations",
    "action-regression-lifecycle": "Modeled relationship",
    "action-box-lifecycle": "Distribution summary",
    "action-gradient-lifecycle": "Gradient distribution",
    "action-violin-facade": "Violin distribution",
    "action-cartesian-guides": "Guide-rich relationship",
    "action-polar-guides": "Polar category profile",
    "action-selection-lifecycle": "Selected observations",
    "action-composition-lifecycle": "Composition comparison",
    "action-facet-scale-lifecycle": "Faceted comparison",
    "action-facet-grid-lifecycle": "Row and column comparison",
    "action-repeat-charts-lifecycle": "Repeated metric comparison",
    "action-direct-data-resources": "Derived resource analysis",
    "action-direct-point-text": "Annotated observations",
    "action-direct-ranged-marks": "Ranged comparison",
    "action-direct-histogram": "Observed distribution",
    "action-direct-parallel": "Parallel multivariate profile",
    "action-direct-regression-components": "Regression components",
    "action-direct-guide-aggregates": "Guided relationship",
    "action-direct-axis-facades": "Axis comparison",
    "action-direct-polar-parts": "Polar guide components"
  };
  if (recipeId === "action-interval-lifecycle") return `${factors.kind} uncertainty`;
  if (recipeId === "action-direct-bar-offsets") {
    return `${factors.orientation} grouped comparison`;
  }
  if (recipeId === "action-direct-axis-parts") return `Axis ${factors.mode}`;
  return purposes[recipeId];
}

function polarCanvas(factors, direct = false) {
  if (factors.dataset?.startsWith("tt-")) {
    return direct
      ? {
          width: 1600,
          height: 1050,
          margin: { top: 280, right: 400, bottom: 250, left: 400 }
        }
      : {
          width: 1800,
          height: 1100,
          margin: { top: 280, right: 650, bottom: 250, left: 350 }
        };
  }
  return direct
    ? { width: 700, height: 700, margin: { top: 170, right: 170, bottom: 170, left: 170 } }
    : { width: 700, height: 700, margin: { top: 120, right: 170, bottom: 120, left: 170 } };
}

function temporalRows(dataset = "zoo-temporal-boundaries") {
  if (dataset.startsWith("tt-")) return realisticLifecycleRows(dataset, "temporal").rows;
  return loadZooDataset("zoo-temporal-boundaries").map((row, index) => ({
    ...row,
    order: index,
    value: row.value + (index % 3) * 0.25
  }));
}

function temporalPathRows(dataset = "zoo-temporal-boundaries") {
  const rows = temporalRows(dataset);
  const counts = new Map();
  for (const row of rows) counts.set(row.group, (counts.get(row.group) ?? 0) + 1);
  const grouped = rows.filter(row => counts.get(row.group) >= 2);
  if (grouped.length >= 2) return grouped;
  return rows.map(row => ({ ...row, group: "All" }));
}

function styleRows(dataset = "zoo-multi-encoding-styles") {
  if (dataset.startsWith("tt-")) return realisticLifecycleRows(dataset, "style").rows;
  return loadZooDataset("zoo-multi-encoding-styles").map((row, index) => ({
    ...row,
    angle: index * 30,
    category: `Category ${index % 4}`,
    group: `Group ${index % 3}`,
    positive: row.y + 1
  }));
}

function regressionRows(dataset = "zoo-label-collision-cloud") {
  if (dataset.startsWith("tt-")) return realisticLifecycleRows(dataset, "regression").rows;
  return loadZooDataset("zoo-label-collision-cloud").map((row, index) => ({
    id: row.id,
    x: index,
    y: 0.08 * index * index + (index % 2 === 0 ? 2 : -2) + Math.sin(index),
    group: index % 2 === 0 ? "even" : "odd"
  }));
}

function buildDerivedData(factors) {
  const rows = temporalRows(factors.dataset);
  const realistic = factors.dataset.startsWith("tt-");
  const values = rows.map(row => row.value).filter(Number.isFinite)
    .sort((left, right) => left - right);
  const groups = [...new Set(rows.map(row => row.group))];
  const lower = values[Math.floor((values.length - 1) * 0.1)];
  const upper = values[Math.ceil((values.length - 1) * 0.9)];
  const filter = factors.filter === "range"
    ? {
        field: "value",
        range: realistic
          ? { min: lower, max: upper, inclusive: true }
          : { min: -10, max: 10, inclusive: true }
      }
    : { field: "group", oneOf: realistic ? groups.slice(0, 2) : ["g0", "g1"] };
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "source", values: rows })
    .filterData({ id: "selected", source: "source", ...filter })
    .createWindowData({
      id: "ranked",
      source: "selected",
      partitionBy: "group",
      sortBy: [{ field: "order", order: factors.order }],
      operations: [
        { op: "rowNumber", as: "rank" },
        {
          op: "movingMean",
          field: "value",
          as: "movingValue",
          frame: { preceding: factors.frame, following: 0 }
        }
      ]
    })
    .createTimeUnitData({
      id: "bucketed",
      source: "ranked",
      field: "time",
      unit: factors.unit,
      as: "bucket"
    })
    .createIntervalData({
      id: "intervalSummary",
      source: "bucketed",
      field: "value",
      groupBy: "group",
      center: factors.interval === "median-iqr" ? "median" : "mean",
      extent: factors.interval === "median-iqr" ? "iqr" : "stderr"
    })
    .createRegressionData({
      id: "fit",
      source: "selected",
      x: "order",
      y: "value",
      method: factors.regression
    })
    .createPointMark({ id: "derivedPoints", data: "ranked" })
    .encodeX({ target: "derivedPoints", field: "order", scale: { zero: false } })
    .encodeY({ target: "derivedPoints", field: "movingValue", scale: { zero: false } })
    .encodeColor({ target: "derivedPoints", field: "group" })
    .createGuides({ legend: { position: "right" } })
    .createTitle({ text: lifecycleTitle(factors, "Derived-data analysis"), subtitle: factors.unit });
}

function buildScatterFacade(factors) {
  const rows = styleRows(factors.dataset);
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "styles", values: rows })
    .createScatterPlot({
      id: "scatterFacade",
      x: { field: "x", scale: { nice: factors.nice, zero: false } },
      y: { field: "positive", scale: { nice: true, zero: false } },
      color: { field: "color", scale: { palette: factors.palette } },
      shape: { field: "color" },
      point: { opacity: 0.72 },
      guides: { legend: { position: "right" } }
    })
    .editXScale({ target: "scatterFacade", nice: factors.nice })
    .editYScale({ target: "scatterFacade", nice: true })
    .editColorScale({ target: "scatterFacade", palette: factors.palette })
    .editShapeScale({ target: "scatterFacade", range: "auto" })
    .encodePointRadius({ target: "scatterFacade", value: factors.radius })
    .removePointRadius({ target: "scatterFacade" })
    .encodeAngle({ target: "scatterFacade", field: "angle" })
    .removeEncoding({ target: "scatterFacade", channel: "shape" })
    .createTextPlot({
      id: "scatterLabels",
      data: "styles",
      x: "x",
      y: "positive",
      text: "color",
      style: { fontSize: 10, dy: -8 }
    })
    .createTitle({ text: lifecycleTitle(factors, "Multivariate relationship") });
}

function buildAreaFacade(factors) {
  return chart().createCanvas(cartesianCanvas(factors))
    .createData({ id: "areaRows", values: temporalPathRows(factors.dataset) })
    .createAreaPlot({ id: "areaFacade", x: { field: "time", fieldType: "temporal" },
      y: "value", groupBy: "group", baseline: factors.baseline,
      color: { field: "group", scale: { palette: factors.palette } },
      area: { curve: factors.curve }, guides: { legend: { position: "right" } } })
    .layoutSeries({ target: "areaFacade", mode: "overlay" })
    .createTitle({ text: lifecycleTitle(factors, "Temporal baseline area") });
}

function buildLineFacade(factors) {
  const rows = temporalPathRows(factors.dataset);
  const times = [...new Set(rows.map(row => Date.parse(row.time)))]
    .sort((left, right) => left - right);
  const timeTicks = times.length < 2 ? times : [times[0], times.at(-1)];
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "timeRows", values: rows })
    .createLinePlot({
      id: "lineFacade",
      x: { field: "time", fieldType: "temporal", scale: { reverse: factors.reverse } },
      y: { field: "value", aggregate: "mean", scale: { nice: true, zero: false } },
      groupBy: "group",
      color: { field: "group", scale: { palette: factors.palette } },
      strokeDash: { field: "group" },
      line: { curve: factors.curve, strokeWidth: 2 },
      guides: {
        axes: { x: { ticksAndLabels: { values: timeTicks } } },
        legend: { position: "right" }
      }
    })
    .editStrokeDashScale({ target: "lineFacade", range: [[], [4, 2]] })
    .createTitle({ text: lifecycleTitle(factors, "Temporal trend") });
}

function buildBarFacade(factors) {
  const rows = lifecycleSourceRows(factors.dataset, "bar", "zoo-diverging-stacks").map(row => ({
    ...row,
    group: row.series
  }));
  const categories = [...new Set(rows.map(row => row.category))];
  const sparseCategories = categories.length <= 4
    ? categories
    : Array.from({ length: 4 }, (_, index) =>
      categories[Math.round(index * (categories.length - 1) / 3)]
    );
  const category = { field: "category", fieldType: "nominal" };
  const measure = {
    field: "value",
    aggregate: "sum",
    scale: { nice: true, zero: true }
  };
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "bars", values: rows })
    .createBarPlot({
      id: "barFacade",
      x: factors.orientation === "vertical" ? category : measure,
      y: factors.orientation === "vertical" ? measure : category,
      color: {
        field: "group",
        layout: "group",
        scale: { palette: factors.palette }
      },
      width: { band: factors.width },
      guides: {
        axes: factors.orientation === "vertical"
          ? { x: { ticksAndLabels: { values: sparseCategories } } }
          : { y: { ticksAndLabels: { values: sparseCategories } } },
        legend: { position: "right" }
      }
    })
    .createTitle({ text: lifecycleTitle(factors, "Grouped comparison"), subtitle: factors.orientation });
}

function buildParallelFacade(factors) {
  return chart()
    .createCanvas(factors.dataset.startsWith("tt-")
      ? cartesianCanvas(factors)
      : {
          width: 1040,
          height: 580,
          margin: { top: 120, right: 220, bottom: 80, left: 100 }
        })
    .createData({ id: "styles", values: styleRows(factors.dataset) })
    .createParallelCoordinates({
      id: "parallelFacade",
      dimensions: [
        { field: "x", title: "Index", scale: { nice: true, zero: false } },
        { field: "positive", title: "Positive", scale: { nice: true, zero: false } },
        { field: "size", title: "Size", scale: { nice: true, zero: true } },
        { field: "opacity", title: "Opacity", scale: { domain: [0, 1] } }
      ],
      key: "id",
      color: { field: "color", scale: { palette: factors.palette } },
      strokeDash: { field: "color" },
      line: { opacity: factors.opacity, strokeWidth: 1.4 },
      guides: { legend: { position: "right" } }
    })
    .createTitle({ text: lifecycleTitle(factors, "Multivariate profile") });
}

function buildMarkLifecycle(factors) {
  const rows = lifecycleSourceRows(factors.dataset, "path", "zoo-path-order")
    .filter(row => Number.isFinite(row.value))
    .map((row, index) => ({
      ...row,
      baseline: 0,
      angle: index % 2 === 0 ? 0 : 90
    }));
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "paths", values: rows })
    .createAreaMark({ id: "areaLifecycle", opacity: 0.35 })
    .encodeX({ target: "areaLifecycle", field: "position", scale: { zero: false } })
    .encodeYRange({ target: "areaLifecycle", lower: "baseline", upper: "value" })
    .encodeGroup({ target: "areaLifecycle", field: "series" })
    .editAreaMark({
      target: "areaLifecycle",
      fill: factors.fill,
      opacity: factors.opacity,
      stroke: "#1e3a8a",
      strokeWidth: 1
    })
    .createTickMark({ id: "ticks", data: "paths", length: 16 })
    .encodeX({ target: "ticks", field: "position", scale: { id: "x" } })
    .encodeY({ target: "ticks", field: "value", scale: { id: "y" } })
    .encodeAngle({ target: "ticks", field: "angle" })
    .editTickMark({ target: "ticks", length: factors.length, stroke: "#dc2626" })
    .removeEncoding({ target: "ticks", channel: "angle" })
    .removeMark({ target: "ticks" })
    .createGuides({ legend: false })
    .createTitle({ text: lifecycleTitle(factors, "Ranged observations") });
}

function buildHorizonLifecycle(factors) {
  const realistic = factors.dataset.startsWith("tt-");
  const rows = lifecycleSourceRows(factors.dataset, "path", "zoo-path-order")
    .filter(row => Number.isFinite(row.value))
    .map((row, index) => ({
      ...row,
      position: realistic ? row.position : index % 7
    }));
  const ordered = rows.map(row => row.value).sort((left, right) => left - right);
  const positions = [...new Set(rows.map(row => row.position))]
    .sort((left, right) => left - right);
  const tickSpan = Math.max(1, Math.min(1, positions.length - 1));
  const ticks = Array.from({ length: Math.min(2, positions.length) }, (_, index) =>
    positions[Math.round(index * (positions.length - 1) / tickSpan)]
  );
  const baseline = realistic
    ? ordered[Math.floor((ordered.length - 1) * (factors.baseline === 2 ? 0.4 : 0.6))]
    : factors.baseline;
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "horizonSource", values: rows })
    .createAreaMark({ id: "horizon" })
    .encodeHorizon({
      target: "horizon",
      x: "position",
      y: "value",
      groupBy: "series",
      bands: factors.bands,
      baseline,
      palette: { positive: "blues", negative: "reds" }
    })
    .editHorizon({
      target: "horizon",
      bands: factors.bands === 2 ? 3 : 2,
      baseline: realistic
        ? ordered[Math.floor((ordered.length - 1) * 0.5)]
        : factors.baseline + 0.5,
      palette: { positive: "greens", negative: "oranges" }
    })
    .createGuides({
      axes: { x: { ticksAndLabels: { values: ticks } }, y: false },
      legend: false
    })
    .createTitle({ text: lifecycleTitle(factors, "Compact deviations") });
}

function buildRegressionLifecycle(factors) {
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "regressionSource", values: regressionRows(factors.dataset) })
    .createPointMark({ id: "points", opacity: 0.42 })
    .encodeX({ target: "points", field: "x", scale: { nice: true, zero: false } })
    .encodeY({ target: "points", field: "y", scale: { nice: true, zero: false } })
    .encodeColor({ target: "points", field: "group" })
    // A first fit taken off again: the regression below starts from the points alone.
    .createRegression({ target: "points", method: "loess" })
    .removeRegression({ target: "points" })
    .createRegression({
      target: "points",
      method: "linear",
      confidence: factors.confidence,
      interval: factors.interval,
      band: { opacity: 0.16, stroke: "#64748b", strokeWidth: 0.8 },
      line: { strokeWidth: 2.5 }
    })
    .editRegressionBand({
      target: "pointsRegressionBands",
      color: "#94a3b8",
      opacity: 0.2,
      strokeWidth: 1.2
    })
    .editRegressionLine({
      target: "pointsRegressionLines",
      strokeWidth: 3.5,
      curve: "linear"
    })
    .editRegression({
      target: "points",
      method: "polynomial",
      degree: factors.degree,
      confidence: factors.confidence,
      interval: factors.interval,
      band: { opacity: 0.13 },
      line: { strokeWidth: 3 }
    })
    .createGuides({ legend: false })
    .createTitle({ text: lifecycleTitle(factors, "Modeled relationship") });
}

function buildIntervalLifecycle(factors) {
  const rows = lifecycleSourceRows(
    factors.dataset,
    "interval",
    "zoo-asymmetric-intervals"
  ).map((row, index) => ({
    ...row,
    position: row.position ?? index + 1,
    group: factors.dataset.startsWith("tt-")
      ? row.group
      : index % 2 === 0 ? "even" : "odd"
  }));
  let program = chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "intervals", values: rows });
  if (factors.kind === "bar") {
    program = program
      .createErrorBar({
        id: "errorOwner",
        x: { field: "category", fieldType: "nominal" },
        y: { center: "center", lower: "lower", upper: "upper" },
        caps: true
      })
      .editErrorBar({
        target: "errorOwner",
        caps: true,
        capSize: factors.capSize,
        stroke: "#be123c",
        strokeWidth: 2,
        strokeDash: factors.dash,
        opacity: 0.8
      });
  } else {
    program = program
      .createErrorBand({
        id: "bandOwner",
        x: { field: "position" },
        y: { center: "center", lower: "lower", upper: "upper" },
        groupBy: "group",
        boundaries: false,
        opacity: 0.25
      })
      .editErrorBand({
        target: "bandOwner",
        fill: "#7dd3fc",
        opacity: factors.capSize === 6 ? 0.26 : 0.36,
        curve: "linear",
        boundaries: {}
      })
      .editErrorBandBoundary({
        target: "bandOwner",
        boundary: "both",
        stroke: "#0369a1",
        strokeWidth: factors.capSize === 6 ? 1.25 : 2,
        strokeDash: factors.dash
      });
  }
  return program
    .createGuides({
      axes: {
        x: { title: { text: "Category or position" } },
        y: { title: { text: "Interval" } }
      },
      legend: false
    })
    .createTitle({ text: lifecycleTitle(factors, `${factors.kind} uncertainty`) });
}

function buildBoxLifecycle(factors) {
  const rows = lifecycleSourceRows(factors.dataset, "box", "zoo-boxplot-thresholds");
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "boxRows", values: rows })
    .createBoxPlot({
      id: "boxOwner",
      x: { field: "group", fieldType: "nominal" },
      y: { field: "value" },
      outliers: true,
      guides: false
    })
    .editBoxPlot({
      target: "boxOwner",
      whisker: { type: "tukey", factor: factors.factor },
      width: { band: factors.width },
      box: { fill: "#f59e0b", opacity: 0.72, stroke: "#78350f" },
      median: { stroke: "#451a03", strokeWidth: 2.5 },
      outlier: { shape: "diamond", radius: 4, opacity: 0.85 }
    })
    .createTitle({ text: lifecycleTitle(factors, "Distribution summary") });
}

function densityBandwidth(rows, fraction, dataset) {
  if (!dataset.startsWith("tt-")) return fraction;
  const values = rows.map(row => row.value).filter(Number.isFinite)
    .sort((left, right) => left - right);
  const lower = values[Math.floor((values.length - 1) * 0.25)];
  const upper = values[Math.ceil((values.length - 1) * 0.75)];
  const spread = upper - lower || values.at(-1) - values[0] || 1;
  return spread * fraction;
}

function buildGradientLifecycle(factors) {
  const rows = lifecycleSourceRows(factors.dataset, "box", "zoo-boxplot-thresholds");
  const bandwidth = densityBandwidth(rows, factors.bandwidth, factors.dataset);
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "gradientRows", values: rows })
    .createGradientPlot({
      id: "gradientOwner",
      x: { field: "group", fieldType: "nominal" },
      y: { field: "value" },
      density: { bandwidth, steps: factors.steps },
      width: { band: 0.7 },
      gradient: { opacity: [0.05, 0.95] },
      center: { type: "median" },
      guides: { legend: { position: "right" } }
    })
    .editGradientPlot({
      target: "gradientOwner",
      density: { bandwidth: bandwidth * 1.2, steps: factors.steps + 4 },
      width: { band: 0.58 },
      gradient: { opacity: [0.15, 0.85] },
      center: { type: "mean", stroke: "#7c2d12", strokeWidth: 2 }
    })
    .createTitle({ text: lifecycleTitle(factors, "Gradient distribution") });
}

function buildViolinLifecycle(factors) {
  const rows = lifecycleSourceRows(factors.dataset, "box", "zoo-boxplot-thresholds");
  const bandwidth = densityBandwidth(rows, factors.bandwidth, factors.dataset);
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "violinRows", values: rows })
    .createViolinPlot({
      id: "violins",
      x: { field: "group", fieldType: "nominal" },
      y: { field: "value", fieldType: "quantitative" },
      color: { field: "group", scale: { palette: factors.palette } },
      density: {
        bandwidth,
        steps: factors.steps,
        width: { band: 0.76, resolve: factors.resolve }
      },
      area: { opacity: 0.74, strokeWidth: 1 },
      guides: { legend: { position: "right" } }
    })
    .createTitle({ text: lifecycleTitle(factors, "Violin distribution") });
}

function buildCartesianGuideLifecycle(factors) {
  let program = chart()
    .createCanvas(factors.dataset.startsWith("tt-")
      ? {
          ...cartesianCanvas(factors),
          width: 4400,
          margin: { top: 460, right: 1000, bottom: 520, left: 1000 }
        }
      : {
          width: 1220,
          height: 820,
          margin: { top: 150, right: 310, bottom: 310, left: 230 }
        })
    .createData({ id: "styles", values: styleRows(factors.dataset) })
    .createPointMark({ id: "guidePoints", opacity: 0.68 })
    .encodeX({ target: "guidePoints", field: "x", scale: { nice: true, zero: false } })
    .encodeY({ target: "guidePoints", field: "positive", scale: { nice: true, zero: false } })
    .encodeColor({ target: "guidePoints", field: "color" })
    .encodeShape({ target: "guidePoints", field: "color" })
    .encodeSize({ target: "guidePoints", field: "size", scale: { range: [12, 80] } })
    .editSizeScale({ target: "guidePoints", range: [12, 80] })
    .createGuides({
      axes: {
        x: { ticksAndLabels: { count: 5 }, title: { text: "Index" } },
        y: {
          ticksAndLabels: { count: 5 },
          title: {
            text: "Positive value",
            ...(factors.dataset.startsWith("tt-") ? { offset: 400 } : {})
          }
        }
      },
      grid: { horizontal: true, vertical: true },
      legend: { position: "right", offset: 36 }
    })
    .createTitle({
      text: lifecycleTitle(factors, "Guide-rich relationship"),
      subtitle: "Every public edit and removal path"
    })
    .editAxes({x:{labels:{fontSize:11}},y:{labels:{fontSize:11}}})
    .editXAxisTicksAndLabels({
      count: factors.tickCount,
      ticks: { length: 8, lineWidth: 1.5 },
      labels: { fontSize: 11, color: "#334155" }
    })
    .editYAxisTicksAndLabels({
      count: factors.tickCount,
      ticks: { length: 7 },
      labels: { fontSize: 11 }
    })
    .editXAxis({
      position: "top",
      line: { color: "#475569", lineWidth: 1.5 },
      title: { text: "Edited index", offset: 56 }
    })
    .editYAxis({
      line: { color: "#475569" },
      title: {
        text: "Edited value",
        offset: factors.dataset.startsWith("tt-") ? 400 : 72
      }
    })
    .editHorizontalGrid({ count: factors.tickCount, color: "#cbd5e1" })
    .editVerticalGrid({ count: factors.tickCount, strokeDash: [3, 3] })
    .editGrid({
      horizontal: { lineWidth: 1.25 },
      vertical: { color: "#94a3b8" }
    })
    .editLegend({
      target: "guidePoints",
      offset: 40,
      itemGap: 26,
      count: 4,
      border: { color: "#cbd5e1", lineWidth: 1, padding: 10 }
    })
    .editLegendBlock({
      target: "guidePoints",
      channel: "color",
      title: "Encoded style block"
    })
    .editLegendLayout({
      target: "guidePoints",
      position: "bottom",
      align: factors.align,
      direction: "horizontal",
      offset: 42,
      itemGap: 28
    })
    .editLegendLabels({
      target: "guidePoints",
      color: "#334155",
      fontSize: 11,
      fontFamily: "sans-serif"
    })
    .editLegendTitle({
      target: "guidePoints",
      title: "Encoded style",
      color: "#0f172a",
      fontSize: 14,
      fontWeight: 700
    })
    .editLegendSymbols({ target: "guidePoints", count: 5 })
    .editLegendBorder({
      target: "guidePoints",
      border: {
        color: "#64748b",
        lineWidth: 1.5,
        padding: 12,
        background: "#f8fafc"
      }
    })
    .editTitle({
      text: "Edited guide lifecycle",
      subtitle: factors.subtitle ? "Focused and aggregate guide edits" : false,
      align: "center"
    });
  program = program
    .removeXAxis()
    .removeYAxis()
    .removeLegend({ target: "guidePoints" })
    .removeTitle()
    .createTitle({ text: lifecycleTitle(factors, "Guide-rich relationship") });
  return program;
}

function buildPolarGuideLifecycle(factors) {
  const rows = lifecycleSourceRows(factors.dataset, "polar", "zoo-polar-wrap");
  return chart()
    .createCanvas(polarCanvas(factors))
    .createData({ id: "polarRows", values: rows })
    .createPointMark({ id: "polarPoints", opacity: 0.65 })
    .encodeTheta({ target: "polarPoints", field: "angle" })
    .encodeR({ target: "polarPoints", field: "radius", scale: { zero: true } })
    .encodeColor({ target: "polarPoints", field: "group" })
    .editThetaScale({ target: "polarPoints", reverse: false })
    .editRScale({ target: "polarPoints", zero: true })
    .createGuides({ legend: { position: "right" } })
    .editThetaAxis({
      line: { color: "#334155", lineWidth: 1.5 },
      ticksAndLabels: {
        count: factors.count,
        ticks: { length: 7 },
        labels: { fontSize: 11 }
      },
      title: { text: "Angle" }
    })
    .editRadialAxis({
      angle: factors.angle,
      line: { color: "#334155" },
      ticksAndLabels: { count: factors.count },
      title: { text: "Radius", position: "outside" }
    })
    .editThetaGrid({ count: factors.count, color: "#cbd5e1", strokeDash: [3, 3] })
    .editRadialGrid({ count: factors.count, color: "#94a3b8", lineWidth: 1.25 })
    .createTitle({ text: lifecycleTitle(factors, "Polar category profile") });
}

function buildSelectionLifecycle(factors) {
  const rows = styleRows(factors.dataset);
  const ordered = rows.map(row => row.x).sort((left, right) => left - right);
  const realistic = factors.dataset.startsWith("tt-");
  const minimum = realistic
    ? ordered[Math.floor((ordered.length - 1) * (factors.min === 0 ? 0 : 0.2))]
    : factors.min;
  const maximum = realistic
    ? ordered[Math.ceil((ordered.length - 1) * 0.9)]
    : 11;
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "selectionRows", values: rows })
    .createPointMark({ id: "selectedPoints" })
    .encodeX({ target: "selectedPoints", field: "x", scale: { zero: false } })
    .encodeY({ target: "selectedPoints", field: "positive", scale: { zero: false } })
    .encodeColor({ target: "selectedPoints", field: "color" })
    .filterMarks({
      target: "selectedPoints",
      field: "x",
      op: "range",
      min: minimum,
      max: maximum,
      inclusive: true
    })
    .highlightMarks({
      id: "highestPoint",
      target: "selectedPoints",
      select: { field: "positive", op: "max", count: factors.count },
      color: "#dc2626",
      shape: "diamond",
      size: 2.2,
      stroke: "#ffffff",
      strokeWidth: 1,
      dimOthers: { opacity: 0.18 },
      bringToFront: true
    })
    .removeMarkHighlight({ selection: "highestPoint" })
    .createGuides({ legend: { position: "right" } })
    .createTitle({ text: lifecycleTitle(factors, "Selected observations") });
}

function miniaturePanel(rows, fill, title, realistic = false) {
  return chart()
    .createCanvas(realistic
      ? {
          width: 1500,
          height: 900,
          margin: { top: 320, right: 220, bottom: 240, left: 300 }
        }
      : {
          width: 340,
          height: 260,
          margin: { top: 60, right: 35, bottom: 60, left: 65 }
        })
    .createData({ values: rows })
    .createPointMark({ fill })
    .encodeX({ field: "x", scale: { zero: false } })
    .encodeY({ field: "positive", scale: { zero: false } })
    .createGuides({ legend: false })
    .createTitle({ text: title });
}

function buildCompositionLifecycle(factors) {
  const rows = styleRows(factors.dataset);
  const realistic = factors.dataset.startsWith("tt-");
  const left = miniaturePanel(rows, "#2563eb", "Original left", realistic);
  const right = miniaturePanel(
    [...rows].reverse(),
    "#f97316",
    "Original right",
    realistic
  );
  const replacement = miniaturePanel(
    rows.slice(2),
    "#16a34a",
    lifecycleTitle(factors, "Composition comparison"),
    realistic
  );
  return hconcat({
    id: "lifecyclePair",
    programs: [
      { id: "left", program: left },
      { id: "right", program: right }
    ],
    gap: 8,
    padding: 4
  })
    .createLayerPlot({ target: { childPath: ["left"] }, source: "point", id: "independentPoints", placement: "back",
      plot: { action: "createScatterPlot", inherit: { color: false }, options: { guides: false } } })
    .removeMark({ target: { childPath: ["left"], id: "independentPoints" } })
    .createOverlay({ target: { childPath: ["left"] }, id: "followingLine", source: "point", type: "line", orderBy: "x" })
    .editOverlay({ target: { childPath: ["left"], id: "followingLine" }, orderBy: "y" })
    .createAdjacentPlot({ target: { childPath: ["left"] }, id: "followingPanel", source: "point", position: "bottom",
      share: { x: true }, plot: { action: "createLinePlot", options: { x: "x", y: "positive", guides: false } } })
    .editCompositionScales({ share: { y: true } })
    .editCompositionLayout({
      gap: factors.gap,
      padding: factors.padding,
      align: factors.align
    })
    .insertCompositionChild({ id: "temporary", program: replacement, after: "left" })
    .reorderCompositionChildren({ order: ["right", "left", "temporary"] })
    .removeCompositionChild({ target: "temporary" })
    .replaceCompositionChild({ target: "right", program: replacement });
}

function facetLifecycleCanvas(factors) {
  return factors.dataset.startsWith("tt-")
    ? {
        // The requested column count still changes the final visual policy,
        // including when a two-facet dataset clamps both requests to two
        // materialized columns. These cell sizes retain a 440px-tall plot and
        // native-size labels while bounding an eight-facet raster.
        width: 1300 + factors.columns * 200,
        height: 900,
        margin: { top: 230, right: 220, bottom: 230, left: 300 }
      }
    : {
        width: 280 + factors.columns * 40,
        height: 280,
        margin: { top: 55, right: 90, bottom: 70, left: 75 }
      };
}

function buildFacetScaleLifecycle(factors) {
  const rows = lifecycleSourceRows(factors.dataset, "facet", "zoo-facet-imbalance");
  return chart()
    .createCanvas(cellCanvas(facetLifecycleCanvas(factors)))
    .createData({ id: "facetRows", values: rows })
    .createPointMark({ id: "facetPoints" })
    .encodeX({ target: "facetPoints", field: "x", scale: { zero: false } })
    .encodeY({ target: "facetPoints", field: "y", scale: { zero: false } })
    .encodeColor({ target: "facetPoints", field: "category" })
    .createGuides({ legend: false })
    .createTitle({ text: lifecycleTitle(factors, "Faceted comparison") })
    // Faceting is an edit like any other: removing it returns to the chart,
    // and faceting that chart again starts the lifecycle over.
    .facet({ field: "facet", columns: factors.columns })
    .removeFacet()
    .facet({
      field: "facet",
      columns: factors.columns,
      scales: { x: "shared", y: "shared" },
      guides: { axes: "each", legend: false }
    })
    .editFacetScales({ x: "independent", y: factors.yScale })
    .editFacetGuides({ axes: factors.axes });
}

function facetGridUnit(factors) {
  const rows = lifecycleSourceRows(factors.dataset, "facet", "zoo-facet-imbalance");
  return chart()
    .createCanvas(cellCanvas(facetLifecycleCanvas({ ...factors, columns: 2 })))
    .createData({ id: "gridRows", values: rows })
    .createPointMark({ id: "gridPoints" })
    .encodeX({ target: "gridPoints", field: "x", scale: { zero: false } })
    .encodeY({ target: "gridPoints", field: "y", scale: { zero: false } })
    .encodeColor({ target: "gridPoints", field: "category" });
}

function buildFacetGridLifecycle(factors) {
  const source = facetGridUnit(factors)
    .createTitle({ text: lifecycleTitle(factors, "Row and column comparison") });
  return source
    .facetGrid({
      id: "lifecycleGrid",
      rows: { field: "facet" },
      columns: { field: "category" },
      combinations: factors.combinations,
      guides: { legend: false }
    })
    .editFacetSource({ program: source });
}

function buildRepeatChartsLifecycle(factors) {
  const rows = styleRows(factors.dataset);
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "repeatRows", values: rows })
    .createPointMark({ id: "repeatPoints" })
    .encodeX({ target: "repeatPoints", field: "x", scale: { zero: false } })
    .encodeY({ target: "repeatPoints", field: "positive", scale: { zero: false } })
    .createTitle({ text: lifecycleTitle(factors, "Repeated metric comparison") })
    .repeatCharts({
      id: "lifecycleRepeat",
      target: "repeatPoints",
      channel: "x",
      fields: ["x", "positive"],
      columns: factors.columns,
      scales: { x: factors.xScale }
    });
}

function addDirectDerivedDataEdits(program) {
  const values = [
    {
      group: "a", category: "c1", x: 1, y: 2, value: 1,
      a: 1, b: 2, when: "2024-01-01T00:00:00Z", order: 1,
      missing: null
    },
    {
      group: "a", category: "c2", x: 2, y: 4, value: 2,
      a: 2, b: 3, when: "2024-01-02T00:00:00Z", order: 2,
      missing: 2
    },
    {
      group: "b", category: "c1", x: 3, y: 6, value: 3,
      a: 3, b: 4, when: "2024-01-03T00:00:00Z", order: 3,
      missing: null
    },
    {
      group: "b", category: "c2", x: 4, y: 8, value: 4,
      a: 4, b: 5, when: "2024-01-04T00:00:00Z", order: 4,
      missing: 4
    }
  ];
  return program
    .createData({ id: "editSource", values })
    .createParameter({ id: "computedOffset", type: "number", value: 1, nullable: false })
    .createComputedData({
      id: "parameterComputed",
      source: "editSource",
      as: "adjusted",
      expression: {
        version: 2,
        registry: "standard@1",
        root: {
          type: "binary", op: "add",
          left: { type: "field", name: "x" },
          right: { type: "parameter", id: "computedOffset" }
        }
      }
    })
    .filterData({ id: "parameterFiltered", source: "editSource", where: {
      version: 2, registry: "standard@1", root: { type: "binary", op: "gte",
        left: { type: "field", name: "x" }, right: { type: "parameter", id: "computedOffset" } }
    } })
    .editParameter({ target: "computedOffset", value: 2 })
    .editFilteredData({ target: "parameterFiltered", where: {
      version: 2, registry: "standard@1", root: { type: "binary", op: "gt",
        left: { type: "field", name: "x" }, right: { type: "parameter", id: "computedOffset" } }
    } })
    .createParameter({ id: "unusedLifecycleParameter", type: "boolean", value: null, nullable: true })
    .removeParameter({ id: "unusedLifecycleParameter" })
    .createComputedData({
      id: "editComputed",
      source: "editSource",
      as: "computed",
      expression: { field: "x" }
    })
    .editComputedData({
      target: "editComputed",
      expression: {
        op: "multiply",
        left: { field: "x" },
        right: { constant: 2 }
      }
    })
    .editDerivedData({
      target: "editComputed",
      definition: {
        type: "computed",
        as: "computed",
        expression: {
          op: "add",
          left: { field: "x" },
          right: { constant: 1 }
        }
      }
    })
    .filterData({
      id: "editFiltered",
      source: "editSource",
      field: "group",
      oneOf: ["a"]
    })
    .editFilteredData({ target: "editFiltered", oneOf: ["b"] })
    .createFoldData({
      id: "editFold",
      source: "editSource",
      fields: ["a", "b"],
      as: { key: "foldKey", value: "foldValue" }
    })
    .editFoldData({ target: "editFold", fields: ["a"] })
    .createSummaryData({
      id: "editSummary",
      source: "editSource",
      aggregates: [{ op: "mean", field: "value", as: "summaryValue" }]
    })
    .editSummaryData({
      target: "editSummary",
      aggregates: [{ op: "sum", field: "value", as: "summaryValue" }]
    })
    .createPivotData({
      id: "editPivot", source: "editSource", field: "category", value: "value", op: "sum"
    })
    .editPivotData({ target: "editPivot", op: "mean", groupBy: "group" })
    .createBinData({
      id: "editBin",
      source: "editSource",
      field: "value",
      boundaries: [0, 2, 4]
    })
    .editBinData({ target: "editBin", boundaries: [0, 3, 4] })
    .createTimeUnitData({
      id: "editTime",
      source: "editSource",
      field: "when",
      unit: "day",
      as: "bucket"
    })
    .editTimeUnitData({ target: "editTime", unit: "month" })
    .createWindowData({
      id: "editWindow",
      source: "editSource",
      sortBy: [{ field: "order" }],
      operations: [{ op: "rowNumber", as: "rank" }]
    })
    .editWindowData({
      target: "editWindow",
      operations: [{ op: "rank", as: "rank" }]
    })
    .createSortedData({
      id: "editSorted",
      source: "editSource",
      sortBy: [{ field: "order" }]
    })
    .editSortedData({
      target: "editSorted",
      sortBy: [{ field: "order", order: "descending" }]
    })
    .createDensityData({
      id: "editDensity",
      source: "editSource",
      field: "value",
      steps: 8
    })
    .editDensityData({ target: "editDensity", steps: 10 })
    .createStackData({
      id: "editStack",
      source: "editSource",
      category: "category",
      group: "group",
      value: "value"
    })
    .editStackData({ target: "editStack", mode: "fill" })
    .createRegressionData({
      id: "editRegression",
      source: "editSource",
      x: "x",
      y: "y"
    })
    .editRegressionData({ target: "editRegression", method: "polynomial" })
    .createRegressionData({
      id: "statisticsOriginalFit", source: "editSource", x: "x", y: "y", interval: false
    })
    .createRegressionStatisticsData({ id: "editStatistics", source: "statisticsOriginalFit" })
    .createRegressionData({
      id: "statisticsAlternateFit", source: "editSource", x: "x", y: "value", interval: false
    })
    .editRegressionStatisticsData({ target: "editStatistics", source: "statisticsAlternateFit" })
    .createIntervalData({
      id: "editInterval",
      source: "editSource",
      field: "value"
    })
    .editIntervalData({
      target: "editInterval",
      center: "median",
      extent: "iqr"
    })
    .createECDFData({
      id: "editECDF",
      source: "editSource",
      field: "value"
    })
    .editECDFData({ target: "editECDF", missing: "error" })
    .createNormalizedData({
      id: "editNormalized",
      source: "editSource",
      field: "value",
      as: "normalized",
      method: "share"
    })
    .editNormalizedData({ target: "editNormalized", method: "minmax" })
    .createCompleteData({
      id: "editComplete",
      source: "editSource",
      key: "category",
      groupBy: "group",
      values: ["c1", "c2"]
    })
    .editCompleteData({
      target: "editComplete",
      values: ["c1", "c2", "c3"]
    })
    .createImputedData({
      id: "editImputed",
      source: "editSource",
      fields: "missing",
      method: "constant",
      value: 0
    })
    .editImputedData({ target: "editImputed", value: 1 })
    .createData({id:"alignedSource",values:values.map(row=>({...row,pair:[row.x,row.y]}))})
    .createFlattenData({id:"alignedValues",source:"alignedSource",fields:["pair"],as:["expandedValue"]})
    .editFlattenData({target:"alignedValues",as:["coordinateValue"]})
    .createLookupData({id:"joinedRows",source:"editSource",field:"x",lookup:{data:"alignedSource",key:"x",fields:["y"],as:["lookupValue"]}})
    .editLookupData({target:"joinedRows",lookup:{data:"alignedSource",key:"x",fields:["value"],as:["lookupValue"]}});
}

function buildDirectDataResources(factors) {
  const sourceRows = styleRows(factors.dataset);
  const xValues = sourceRows.map(row => row.x);
  const xMinimum = Math.min(...xValues);
  const xMaximum = Math.max(...xValues);
  const ordinarySpan = xMaximum - xMinimum;
  const magnitude = Math.max(1, Math.abs(xMinimum), Math.abs(xMaximum));
  const stableSpan = Number.isFinite(ordinarySpan) && ordinarySpan > 0
    ? ordinarySpan
    : magnitude;
  const intervalHalfSpan = Math.max(
    stableSpan / 100,
    Number.EPSILON * magnitude
  );
  const rows = sourceRows.map(row => ({
    ...row,
    calendarDate: "2024-02-29",
    endpointStart: row.positive - 1,
    intervalLower: row.x - intervalHalfSpan,
    intervalCenter: row.x,
    intervalUpper: row.x + intervalHalfSpan
  }));
  const width = factors.dataset.startsWith("tt-") ? factors.width * 2 : factors.width;
  const ordered = [...xValues].sort((left, right) => left - right);
  const spread = ordered[Math.floor((ordered.length - 1) * 0.75)] -
    ordered[Math.floor((ordered.length - 1) * 0.25)] ||
    ordered.at(-1) - ordered[0] || 1;
  const bandwidth = factors.dataset.startsWith("tt-")
    ? spread * factors.bandwidth
    : factors.bandwidth;
  let program = preparedResourceBase
    .editCanvas(cartesianCanvas(factors))
    .editCanvas({
      width,
      background: factors.background
    })
    .createData({ id: "directSource", values: rows })
    .createData({ id: "unusedLifecycleData", values: [] })
    .createScale({ id: "unusedLifecycleScale", type: "linear" })
    .createCoordinate({ id: "unusedLifecycleCoordinate", type: "cartesian" })
    .removeData({ id: "unusedLifecycleData" })
    .removeScale({ id: "unusedLifecycleScale" })
    .removeCoordinate({ id: "unusedLifecycleCoordinate" });
  program = addDirectDerivedDataEdits(program);
  program = program
    .createData({ id: "directGraphNodes", values: [...new Set(rows.map(row => row.category))].map(category => ({ category })) })
    .createGraphData({ id: "directGraph", nodes: "directGraphNodes", edges: "directSource", nodeKey: "category",
      source: "category", target: "category", edgeKey: "id", weight: "positive", selfLoops: true })
    .layoutGraph({ id: "directGraphLayout", graph: "directGraph", method: "circular", options: { radius: 25 } })
    .bundleGraphEdges({ id: "directEdgeRoutes", layout: "directGraphLayout", method: "edge-path" })
    .editEdgeRoute({ target: "directEdgeRoutes", options: { exponent: 3 } })
    .createGeoRouteData({ id: "directRouteGeometry", routes: "directEdgeRoutes", coordinateKind: "planar" })
    .editGeoRouteData({ target: "directRouteGeometry", routes: "directEdgeRoutes", coordinateKind: "planar" })
    .createGraphPlot({ id: "directGraphPlot", layout: "directGraphLayout", labels: {} })
    .editGraphPlot({ target: "directGraphPlot", routes: false, nodes: { radius: 4 }, edges: { strokeWidth: 1 } })
    .editLayout({ target: "directGraphLayout", options: { startAngle: 30 } })
    .editGraphData({ target: "directGraph", definition: { directed: true } })
    .createInferredGraphData({ id: "directInferredGraph", data: "directSource", nodeKey: "id", ruleId: "source-order",
      rule: "sequence", options: { orderField: "x", groupBy: ["category"] } })
    .editInferredGraphData({ target: "directInferredGraph", definition: { options: { orderField: "x", groupBy: ["category"], lag: 2 } } })
    .createData({ id: "directFlowEdges", values: [...new Set(rows.map(row => row.category))].map(category => ({
      category, value: rows.filter(row => row.category === category).reduce((sum, row) => sum + row.positive, 0)
    })) })
    .createFlowData({ id: "directFlow", nodes: "directGraphNodes", edges: "directFlowEdges", nodeKey: "category", source: "category", target: "category", edgeKey: "category", value: "value", selfLoops: true, balance: "strict" })
    .layoutFlow({ id: "directFlowLayout", graph: "directFlow", method: "cyclic", options: { iterations: 0, nodePadding: 0 } })
    .createFlowLinks({ id: "directFlowLinks", layout: "directFlowLayout" })
    .createFlowNodes({ id: "directFlowNodes", layout: "directFlowLayout", labels: {} })
    .editFlowLinks({ target: "directFlowLinks", links: { opacity: .4 } })
    .editFlowNodes({ target: "directFlowNodes", nodes: { opacity: .8 } })
    .editFlowData({ target: "directFlow", definition: { balance: "allow" } })
    .createPyramidPlot({ id: "directPyramid", data: "directSource", stage: "category", value: "positive", labels: false, stages: { opacity: .2 } })
    .editPyramidPlot({ target: "directPyramid", encoding: "area" })
    .createCalendarLayout({ id: "directCalendarLayout", data: "directSource", date: "calendarDate", value: "positive", start: "2024-02-01", end: "2024-02-29", timeZone: "UTC", weekStartsOn: 1, aggregate: "sum", missing: "empty" })
    .createCalendarPlot({ id: "directCalendar", layout: "directCalendarLayout", color: false, labels: false, cells: { opacity: .2 } })
    .editCalendarPlot({ target: "directCalendar", cells: { gap: .1 }, monthBoundary: false })
    .createGeometryData({ id: "directGeometry", format: "geojson", coordinateKind: "planar", featureKey: "id",
      values: { type: "FeatureCollection", features: rows.map(row => ({ type: "Feature", id: row.id,
        properties: { category: row.category }, geometry: { type: "Point", coordinates: [row.x, row.positive] } })) } })
    .createGeoJoinData({ id: "directGeoJoin", geometry: "directGeometry", data: "directSource", geometryKey: "id", dataKey: "id" })
    .editGeoJoinData({ target: "directGeoJoin", geometryKey: ["id"], dataKey: ["id"] })
    .createGeoLODData({ id: "directGeoLOD", levels: [{ id: "detail", geometry: "directGeoJoin", tolerance: 0 }], zoom: 0 })
    .editGeoLODData({ target: "directGeoLOD", zoom: 1 })
    .createProjection({ id: "directProjection", type: "identity", fit: { geometry: "directGeometry", width: 200, height: 100, padding: 4 } })
    .editProjection({ target: "directProjection", reflectX: true })
    .navigateProjection({ target: "directProjection", operation: { type: "pan", deltaPx: [1, 0] } })
    .editGeometryData({ target: "directGeometry", limits: { maxFeatures: 100000 } })
    .createCoordinate({ id: "directGeoPlane", type: "geo", projection: "directProjection" })
    .createGeoAnnotation({ id: "directGeoAnnotation", coordinate: "directGeoPlane", anchor: { type: "feature", geometry: "directGeometry", key: rows[0].id }, text: rows[0].category })
    .editGeoAnnotation({ target: "directGeoAnnotation", dx: 4, text: `${rows[0].category}: ${rows[0].positive}` })
    .createGeoShapeMark({ id: "directGeoShape", coordinate: "directGeoPlane", geometry: "directGeometry", opacity: .3 })
    .editGeoShapeMark({ target: "directGeoShape", fill: "#2563eb" })
    .createGeoPointMark({ id: "directGeoPoints", coordinate: "directGeoPlane", geometry: "directGeometry", radiusPx: 3 })
    .editGeoPointMark({ target: "directGeoPoints", radiusPx: 4 })
    .createGeometryData({ id: "directGeoLines", format: "geojson", coordinateKind: "planar", values: { type: "LineString", coordinates: rows.map(row => [row.x, row.positive]) } })
    .createGeoLineMark({ id: "directGeoLinesMark", coordinate: "directGeoPlane", geometry: "directGeoLines", strokeWidth: 1 })
    .editGeoLineMark({ target: "directGeoLinesMark", opacity: .6 })
    .createGeometryData({ id: "directGeoWinding", format: "geojson", coordinateKind: "geographic", polygonWinding: factors.includeEmpty ? "right-hand" : "left-hand", featureKey: "id",
      values: { type: "FeatureCollection", features: rows.map((row, index) => ({ type: "Feature", id: row.id,
        properties: { category: row.category }, geometry: { type: "Point", coordinates: [index % 180, row.positive % 80] } })) } })
    .editGeometryData({ target: "directGeoWinding", polygonWinding: factors.includeEmpty ? "left-hand" : "right-hand" })
    .createProjection({ id: "directGeoSphere", type: "equirectangular", translatePx: [200, 150] })
    .createCoordinate({ id: "directGeoGridFrame", type: "geo", projection: "directGeoSphere" })
    .createGraticule({ id: "directGeoGrid", coordinate: "directGeoGridFrame", extentDeg: [[-40, -20], [40, 20]], stepDeg: [20, 20] })
    .editGraticule({ target: "directGeoGrid", opacity: .2 })
    .createContourData({ id: "directContourGrid", grid: { origin: [0, 0], dx: 1, dy: 1, width: 2, height: 2,
      values: rows.slice(0, 4).map(row => row.positive) }, thresholds: [0, Math.max(...rows.map(row => row.positive)) + 1] })
    .createDensityContourData({ id: "directContourDensity", data: "directSource", x: "x", y: "positive", estimator: "kde", normalization: "unit",
      grid: { origin: [xMinimum, 0], dx: stableSpan / 2, dy: Math.max(...rows.map(row => row.positive)) / 2, width: 3, height: 3 },
      bandwidth: [stableSpan, Math.max(...rows.map(row => row.positive))], kernel: "gaussian", thresholds: [0, 1] })
    .createContourMark({ id: "directContours", geometry: "directContourDensity", mode: "filled", color: false, opacity: .2, outline: { color: "white", width: 1 }, shadow: false })
    .editContourMark({ target: "directContours", opacity: .3, outline: false, shadow: false })
    .editContourData({ target: "directContourGrid", thresholds: [0, Math.max(...rows.map(row => row.positive)) + 2] })
    .createHierarchyData({ id: "directHierarchy", data: "directSource", groupFields: ["category"], value: "positive" })
    .editHierarchyData({ target: "directHierarchy", maxNodes: 1000 })
    .layoutHierarchy({ id: "directTreeLayout", hierarchy: "directHierarchy", method: "tree", options: { nodeSize: [10, 10], siblingGap: 8, depthGap: 30, orientation: "vertical" } })
    .editLayout({ target: "directTreeLayout", order: { by: "value", direction: "descending" } })
    .createTreePlot({ id: "directTree", layout: "directTreeLayout", labels: {} })
    .editTreePlot({ target: "directTree", nodes: { radius: 4 }, links: { strokeWidth: 1 } })
    .layoutHierarchy({ id: "directMapLayout", hierarchy: "directHierarchy", method: "treemap", options: { size: [160, 120], padding: 4, method: "squarify" } })
    .createTreemapPlot({ id: "directMap", layout: "directMapLayout", labels: {} })
    .editTreemapPlot({ target: "directMap", cells: { opacity: .7 } })
    .layoutHierarchy({ id: "unusedHierarchyLayout", hierarchy: "directHierarchy", method: "partition" })
    .createPartitionPlot({ id: "directPartition", layout: "unusedHierarchyLayout", padding: [2, 3], labels: {} })
    .editPartitionPlot({ target: "directPartition", rootVisible: false, reverseU: true, prunedSelection: "drop", labels: { minWidth: 8 } })
    .removeMark({ target: "directPartition" })
    .removeResource({ kind: "layout", id: "unusedHierarchyLayout" });
  const resources = program
    .createDensityData({
      id: "directDensity",
      source: "directSource",
      field: "x",
      groupBy: "color",
      bandwidth,
      steps: factors.steps
    })
    .createBin2DData({
      id: "directBins",
      source: "directSource",
      x: "x",
      y: "positive",
      bins: factors.bins,
      includeEmpty: factors.includeEmpty
    })
    .createECDFData({
      id: "directECDFData",
      source: "directSource",
      field: "x",
      groupBy: "color"
    })
    .createDerivedData({
      id: "declaredFilter",
      source: "directSource",
      transform: [{ type: "filter", field: "color", oneOf: [rows[0].color] }]
    })
    .createScale({
      id: "manualScale",
      type: "linear",
      domain: [Math.min(...xValues), Math.max(...xValues)],
      range: [150, width - 120],
      nice: false,
      zero: false
    })
    .createPointMark({ id: "resourcePoints", data: "directSource" })
    .encodeX({ target: "resourcePoints", field: "x" })
    .encodeY({ target: "resourcePoints", field: "positive", scale: { id: "directContours-y" } })
    .createAnnotation({ id: "resourceNote", space: "screen", x: 20, y: 20, text: rows[0].category })
    .editAnnotation({ target: "resourceNote", dx: 4 })
    .createStatisticalReference({id:"resourceMean",source:"resourcePoints",axis:"y"})
    // Each chart note and guide collection has its symmetric remover; the panel ends as it was.
    .createReferenceLine({ id: "resourceRule", y: rows[0].positive }).removeReferenceLine({ target: "resourceRule" })
    .createReferenceBand({ id: "resourceBand", y: [rows[0].positive, rows[0].positive + 1] }).removeReferenceBand({ target: "resourceBand" })
    .createStatisticalReference({ id: "resourceMedian", source: "resourcePoints", axis: "x" })
    .removeStatisticalReference({ target: "resourceMedian" })
    .createAnnotation({ id: "resourceGone", space: "screen", x: 30, y: 30, text: "gone" }).removeAnnotation({ target: "resourceGone" });
  const panel = () => chart().createCanvas(cartesianCanvas(factors))
    .createData({ id: "directSource", values: rows });
  const resourcePanels = vconcat({ id: "directAnalysis", programs: [
    { id: "resources", program: resources },
    { id: "dot", program: panel().createDotPlot({
      id: "directDot",
      data: "directSource",
      category: "category",
      orientation: "vertical",
      value: "x",
      summary: "mean",
      guides: false
    }).switchCategoryMark({ target: "directDot", to: "bar", fill: "#336699" })
      .switchCategoryMark({ target: "directDot", to: "point", radius: 4, fill: "#336699" }) },
    { id: "revised-plot", program: panel().createDotPlot({
      id: "revisedPlot",
      data: "directSource",
      category: "category",
      orientation: "vertical",
      value: "x",
      summary: "mean",
      guides: false
    }).editPlot({ target: "revisedPlot", summary: "median" })
      .switchMark({ target: "revisedPlot", to: "bar" }) },
    { id: "lollipop", program: panel().createLollipopPlot({
      id: "directLollipop",
      data: "directSource",
      category: "category",
      value: "positive",
      summary: "mean",
      guides: false
    }).createGuides().removeGuides({ grid: true, legend: true }).removeAxes() },
    { id: "dumbbell", program: panel().createDumbbellPlot({
      id: "directDumbbell",
      data: "directSource",
      category: "category",
      start: "x",
      end: "positive",
      summary: "mean",
      guides: false
    })
    .editEndpointPlot({
      target: "directDumbbell",
      start: "endpointStart"
    }) },
    { id: "interval", program: panel().createIntervalPlot({
      id: "directIntervalPlot",
      data: "directSource",
      x: { field: "category", fieldType: "nominal" },
      y: {
        center: "intervalCenter",
        lower: "intervalLower",
        upper: "intervalUpper"
      },
      guides: false
    }) },
    { id: "regression", program: panel().createRegressionPlot({
      id: "directRegressionPlot",
      data: "directSource",
      x: "x",
      y: "positive",
      guides: false
    }) },
    { id: "ecdf", program: panel().createECDFPlot({
      id: "directECDFPlot",
      data: "directSource",
      field: "x",
      groupBy: "color",
      guides: false
    })
    .editECDFPlot({ target: "directECDFPlot", groupBy: false }) }
  ] }).createTitle({ text: lifecycleTitle(factors, "Derived resource analysis") });
  // Preserve the existing source values and keep cumulative units in a separate panel.
  const waterfall = chart().createCanvas(cartesianCanvas(factors))
    .createData({ id: "waterfallSource", values: sourceRows.map(row => ({ ...row, stageRole: "delta" })) })
    .createWaterfallPlot({ id: "directWaterfall", x: "category", value: "positive", role: "stageRole", guides: false })
    .editWaterfallPlot({ target: "directWaterfall", connectors: false });
  // Sample widths retain the authentic source values; this is an API witness,
  // separate from the owning real-table width interpretation tests.
  const trail = chart().createCanvas(cartesianCanvas(factors))
    .createData({ id: "trailSource", values: sourceRows })
    .createTrailPlot({ id: "directTrail", x: "x", y: "y", width: 8, groupBy: "color", guides: false })
    .editTrailPlot({ target: "directTrail", width: 12, lineCap: "round" });
  // Table is an independent keyed presentation. All original source rows remain
  // available to its footer even when its explicit visible limit is smaller.
  const table = chart().createCanvas(cartesianCanvas(factors))
    .createData({ id: "tableSource", values: sourceRows })
    .createTablePlot({ id: "directTable", columns: ["category", { field: "positive", cell: "bar", footer: "sum" }], rowLimit: 3 })
    .editTablePlot({ target: "directTable", sortBy: [{ field: "positive", order: "descending" }], cells: { stroke: "#475569" } });
  return vconcat({ programs: [{ id: "resources", program: resourcePanels }, { id: "waterfall", program: waterfall }, { id: "trail", program: trail }, { id: "table", program: table }] });
}

function appendConditionalPoints(program) {
  const when = { version: 2, registry: "standard@1", root: {
    type: "binary", op: "gte", left: { type: "field", name: "x" }, right: { type: "literal", value: 2 }
  } };
  const options = (value, otherwise) => ({ target: "conditionalPoints",
    conditions: [{ when, value: { value } }], otherwise: { value: otherwise } });
  return program.createData({ id: "conditionalRows", values: [{ x: 1, y: 2 }, { x: 3, y: 4 }] })
    .createPointMark({ id: "conditionalPoints", data: "conditionalRows" })
    .encodeX({ target: "conditionalPoints", field: "x", scale: { id: "conditionalX" } })
    .encodeY({ target: "conditionalPoints", field: "y", scale: { id: "y" } })
    .encodeColor(options("red", "blue"))
    .encodeStroke(options("#111111", "#222222"))
    .encodeSize(options(36, 16))
    .encodeShape(options("square", "circle"))
    .encodeAngle(options(45, 0))
    .encodeOpacity(options(0, 1))
    .encodeStrokeWidth(options(2, 1));
}

function buildDirectPointText(factors) {
  const rows = styleRows(factors.dataset).map(row => ({ ...row, label: row.shape }));
  const program = chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "appearanceRows", values: rows })
    .createPointMark({ id: "appearancePoints" })
    .encodeX({ target: "appearancePoints", field: "x" })
    .encodeY({ target: "appearancePoints", field: "positive" })
    .encodeStroke({ target: "appearancePoints", field: "color" })
    .editStrokeScale({ target: "appearancePoints", palette: "set1" })
    .encodeRadius({ target: "appearancePoints", value: factors.radius })
    .encodeOpacity({
      target: "appearancePoints",
      field: "opacity",
      scale: { range: factors.opacityRange }
    })
    .editOpacityScale({ target: "appearancePoints", range: factors.opacityRange })
    .createMarkLabels({
      id: "selectedAppearanceLabels",
      source: "appearancePoints",
      field: "label",
      select: { field: "positive", op: "max", count: 2 }
    })
    .editMarkLabelSelection({
      target: "selectedAppearanceLabels",
      select: { field: "positive", op: "min", count: 2 }
    })
    .editMarkLabelPlacement({
      target: "selectedAppearanceLabels",
      placement: {
        anchor: "center"
      }
    })
    .createMarkLabels({
      id: "removableAppearanceLabels",
      source: "appearancePoints",
      field: "label"
    })
    .removeMarkLabels({ target: "removableAppearanceLabels" })
    .createTextMark({ id: "appearanceLabels", data: "appearanceRows" })
    .encodeX({ target: "appearanceLabels", field: "x", scale: { id: "x" } })
    .encodeY({
      target: "appearanceLabels",
      field: "positive",
      scale: { id: "y" }
    })
    .encodeText({ target: "appearanceLabels", field: "label" })
    .encodeDx({target:"appearanceLabels",value:1})
    .encodeDy({target:"appearanceLabels",value:-1})
    .editTextMark({
      target: "appearanceLabels",
      fill: factors.fill,
      fontSize: factors.fontSize,
      fontWeight: 700,
      align: "left"
    })
    .createTitle({ text: lifecycleTitle(factors, "Annotated observations") })
    .reviseData({ source: "appearanceRows", id: "appearanceRowsRevised", values: rows })
    .applyTextMetrics({
      profile: { schemaVersion: 1, id: "appearanceMetrics", measurements: [] }
    })
    .removeTextMetrics()
    .createData({id:"radarAppearanceRows",values:rows.map((row,index)=>({...row,seriesKey:index}))})
    .createCoordinate({id:"appearanceRadar",type:"polar"})
    .createRadarPlot({id:"appearanceRadarPlot",data:"radarAppearanceRows",coordinate:"appearanceRadar",wide:{fields:["x","positive","opacity"]},groupBy:"seriesKey",guides:false})
    .editRadarPlot({target:"appearanceRadarPlot",wide:{fields:["positive","opacity","x"]}})
    .removeMark({target:"appearanceRadarPlot"});
  return appendConditionalPoints(program);
}

function directRangeRows(dataset) {
  return lifecycleSourceRows(dataset, "interval", "zoo-asymmetric-intervals")
    .map((row, index) => ({
      ...row,
      position: row.position ?? index + 1,
      positionEnd: (row.position ?? index + 1) + 0.25,
      group: dataset?.startsWith("tt-")
        ? row.group
        : index % 2 === 0 ? "even" : "odd"
    }));
}

function buildDirectRangedMarks(factors) {
  const rows = directRangeRows(factors.dataset);
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "directRanges", values: rows })
    .createRuleMark({ id: "directRules", data: "directRanges" })
    .encodeX({
      target: "directRules",
      field: "lower",
      fieldType: "quantitative"
    })
    .encodeX2({
      target: "directRules",
      field: "upper",
      fieldType: "quantitative"
    })
    .encodeY({
      target: "directRules",
      field: "position",
      fieldType: "quantitative"
    })
    .encodeY2({
      target: "directRules",
      field: "positionEnd",
      fieldType: "quantitative"
    })
    .encodeStroke({ target: "directRules", value: factors.stroke })
    .encodeStrokeWidth({ target: "directRules", field: "position" })
    .editStrokeWidthScale({ target: "directRules", range: [1, 4] })
    .encodeOpacity({ target: "directRules", value: factors.opacity })
    .editRuleMark({ target: "directRules", stroke: factors.stroke, opacity: factors.opacity })
    .encodeStrokeDash({ target: "directRules", conditions: [{ when: {
      version: 2, registry: "standard@1", root: { type: "binary", op: "gt",
        left: { type: "field", name: "position" }, right: { type: "literal", value: 0 } }
    }, value: { value: [3, 2] } }], otherwise: { value: [1, 1] } })
    .createRectMark({ id: "directRects", data: "directRanges", opacity: 0.12 })
    .encodeX({ target: "directRects", field: "lower", scale: { id: "x" } })
    .encodeX2({ target: "directRects", field: "upper" })
    .encodeY({ target: "directRects", field: "position", scale: { id: "y" } })
    .encodeY2({ target: "directRects", field: "positionEnd" })
    .editRectMark({
      target: "directRects",
      fill: factors.fill,
      opacity: 0.18,
      stroke: "#1e3a8a",
      strokeWidth: 1
    })
    .createAreaMark({ id: "directBands", data: "directRanges", opacity: 0.2 })
    .encodeXRange({
      target: "directBands",
      lower: "lower",
      upper: "upper",
      scale: { id: "x" }
    })
    .encodeY({ target: "directBands", field: "position", scale: { id: "y" } })
    .encodeGroup({ target: "directBands", field: "group" })
    .createOHLCPlot({ id: "directOHLC", data: "directRanges", x: { field: "lower", scale: { id: "x" } },
      low: "position", open: "position", high: "positionEnd", close: "positionEnd", yScale: { id: "y" },
      width: { pixels: 5 }, labels: false, guides: false })
    .editOHLCPlot({ target: "directOHLC", body: { opacity: .3 }, doji: "none" })
    .createTitle({ text: lifecycleTitle(factors, "Ranged comparison") });
}

function buildDirectBarOffsets(factors) {
  const rows = lifecycleSourceRows(factors.dataset, "bar", "zoo-diverging-stacks").map(row => ({
    ...row,
    group: row.series
  }));
  let program = chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "offsetRows", values: rows })
    .createBarMark({ id: "offsetBars" });
  if (factors.orientation === "horizontal") {
    program = program
      .encodeX({ target: "offsetBars", field: "value", aggregate: "sum" })
      .encodeY({
        target: "offsetBars",
        field: "category",
        fieldType: "nominal"
      })
      .encodeYOffset({
        target: "offsetBars",
        field: "group",
        paddingInner: factors.padding
      })
      .editYOffsetScale({
        target: "offsetBars",
        paddingInner: factors.padding / 2
      });
  } else {
    program = program
      .encodeX({
        target: "offsetBars",
        field: "category",
        fieldType: "nominal"
      })
      .encodeY({ target: "offsetBars", field: "value", aggregate: "sum" })
      .encodeXOffset({
        target: "offsetBars",
        field: "group",
        paddingInner: factors.padding
      })
      .editXOffsetScale({
        target: "offsetBars",
        paddingInner: factors.padding / 2
      });
  }
  return program
    .encodeColor({ target: "offsetBars", field: "group", layout: "group" })
    .editBarMark({
      target: "offsetBars",
      opacity: 0.8,
      stroke: "#334155",
      strokeWidth: 1
    })
    .createTitle({ text: lifecycleTitle(factors, `${factors.orientation} grouped comparison`) });
}

function buildDirectHistogram(factors) {
  const rows = lifecycleSourceRows(
    factors.dataset,
    "histogram",
    "zoo-histogram-boundaries"
  );
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "histogramRows", values: rows })
    .createBarMark({ id: "directHistogram" })
    .encodeHistogram({
      target: "directHistogram",
      field: "value",
      maxBins: factors.maxBins,
      xScale: { nice: factors.nice, zero: false }
    })
    .editBarMark({
      target: "directHistogram",
      fill: factors.fill,
      opacity: 0.82
    })
    .createTitle({ text: lifecycleTitle(factors, "Observed distribution") });
}

function buildDirectParallel(factors) {
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "parallelRows", values: styleRows(factors.dataset) })
    .createCoordinate({ id: "parallelDirect", type: "parallel" })
    .editCoordinate({
      target: "parallelDirect",
      aspect: { mode: "frame", ratio: 1 }
    })
    .createLineMark({ id: "parallelLines", data: "parallelRows", opacity: 0.5 })
    .encodeParallelCoordinates({
      target: "parallelLines",
      coordinate: "parallelDirect",
      dimensions: [
        { field: "x", scale: { nice: factors.nice, zero: false } },
        { field: "positive", scale: { nice: true, zero: false } },
        { field: "size", scale: { nice: true, zero: true } },
        { field: "opacity", scale: { domain: [0, 1] } }
      ],
      key: "id",
      missing: factors.missing
    })
    .editParallelScale({
      target: "parallelLines",
      dimension: "positive",
      reverse: true
    })
    .createParallelAxes()
    .editParallelAxis({ field: "x", title: { text: "Primary dimension" }, line: { lineWidth: 2 } })
    .removeParallelAxis({ field: "positive" })
    .createParallelAxis({ field: "positive" })
    .removeParallelAxes()
    .createParallelAxes()
    .createTitle({ text: lifecycleTitle(factors, "Parallel multivariate profile") });
}

function buildDirectRegressionComponents(factors) {
  const rows = regressionRows(factors.dataset);
  return chart()
    .createCanvas(cartesianCanvas(factors))
    .createData({ id: "componentSource", values: rows })
    .createPointMark({ id: "componentPoints" })
    .encodeX({ target: "componentPoints", field: "x" })
    .encodeY({ target: "componentPoints", field: "y" })
    .createRegressionData({
      id: "componentFit",
      source: "componentSource",
      x: "x",
      y: "y",
      confidence: factors.confidence,
      interval: factors.interval
    })
    .createRegressionBand({
      id: "directRegressionBand",
      data: "componentFit",
      x: "x",
      lower: "__regression_ci_lower",
      upper: "__regression_ci_upper",
      coordinate: "main",
      xScale: "x",
      yScale: "y",
      color: "#94a3b8",
      opacity: 0.16
    })
    .createRegressionLine({
      id: "directRegressionLine",
      data: "componentFit",
      x: "x",
      y: "y",
      coordinate: "main",
      xScale: "x",
      yScale: "y",
      strokeWidth: factors.strokeWidth
    })
    .createTitle({ text: lifecycleTitle(factors, "Regression components") });
}

function directGuideBase(dataset) {
  return chart()
    .createCanvas(dataset.startsWith("tt-")
      ? {
          width: 2600,
          height: 1350,
          margin: { top: 420, right: 850, bottom: 420, left: 650 }
        }
      : {
          width: 920,
          height: 560,
          margin: { top: 130, right: 210, bottom: 130, left: 150 }
        })
    .createData({ id: "guideRows", values: styleRows(dataset) })
    .createPointMark({ id: "directGuidePoints" })
    .encodeX({ target: "directGuidePoints", field: "x" })
    .encodeY({ target: "directGuidePoints", field: "positive" })
    .encodeColor({ target: "directGuidePoints", field: "color" });
}

function buildDirectGuideAggregates(factors) {
  const realistic = factors.dataset.startsWith("tt-");
  return directGuideBase(factors.dataset)
    .createAxes(realistic
      ? {
          x: { ticksAndLabels: { count: 2 }, title: { offset: 160 } },
          y: { ticksAndLabels: { count: 2 }, title: { offset: 450 } }
        }
      : {})
    .createGrid()
    .createLegend({ target: "directGuidePoints", position: "right" })
    .editXAxisLine({ color: "#334155", lineWidth: 1.5 })
    .editYAxisLine({ color: "#334155", lineWidth: 1.5 })
    .editXAxisTicks({ count: factors.count, length: 7 })
    .editYAxisTicks({ count: factors.count, length: 7 })
    .editXAxisLabels({ count: factors.count, fontSize: 11 })
    .editYAxisLabels({ count: factors.count, fontSize: 11 })
    .editXAxisTitle({ text: "Direct X", offset: realistic ? 160 : 52 })
    .editYAxisTitle({ text: "Direct Y", offset: realistic ? 450 : 68 })
    .createTitle({ text: lifecycleTitle(factors, "Guided relationship") });
}

function buildDirectAxisFacades(factors) {
  return directGuideBase(factors.dataset)
    .createXAxis({ position: factors.xPosition })
    .createYAxis({ position: factors.yPosition })
    .createHorizontalGrid({ count: factors.count, color: "#cbd5e1" })
    .createVerticalGrid({ count: factors.count, strokeDash: [3, 3] })
    .createTitle({ text: lifecycleTitle(factors, "Axis comparison") });
}

function buildDirectAxisParts(factors) {
  let program = directGuideBase(factors.dataset);
  if (factors.mode === "leaves") {
    program = program
      .createXAxisLine({ lineWidth: 1.5 })
      .createYAxisLine({ lineWidth: 1.5 })
      .createXAxisTicks({ count: factors.count })
      .createYAxisTicks({ count: factors.count })
      .createXAxisLabels({ count: factors.count })
      .createYAxisLabels({ count: factors.count })
      .createXAxisTitle({ text: "Leaf X" })
      .createYAxisTitle({ text: "Leaf Y" });
  } else {
    program = program
      .createXAxisTicksAndLabels({
        count: factors.count,
        ticks: { length: 7 },
        labels: { fontSize: 11 }
      })
      .createYAxisTicksAndLabels({
        count: factors.count,
        ticks: { length: 7 },
        labels: { fontSize: 11 }
      });
  }
  return program.createTitle({ text: lifecycleTitle(factors, `Axis ${factors.mode}`) });
}

function buildDirectPolarParts(factors) {
  const rows = lifecycleSourceRows(factors.dataset, "polar", "zoo-polar-wrap")
    .map(row => ({ ...row, raincloudGroup: "All" }));
  const binding = { coordinate: "polar" };
  const theta = { ...binding, scale: "theta" };
  const radial = { ...binding, scale: "radius", angle: factors.angle };
  const tickMode = field => factors.count === 4 ? { count: factors.count } : {
    values: [Math.min(...rows.map(row => row[field])), Math.max(...rows.map(row => row[field]))]
  };
  const labels = { color: "#334155", offset: 12, fontSize: 11, fontFamily: "sans-serif", fontWeight: 600,
    format: factors.count === 4 ? "auto" : { decimals: 1 } };
  const title = { color: "#0f172a", fontSize: 13, fontFamily: "sans-serif", fontWeight: 600 };
  const polar = chart()
    .createCanvas(polarCanvas(factors, true))
    .createData({ id: "directPolarRows", values: rows })
    .createPolarScatterPlot({
      id: "directPolarPoints",
      theta: "angle",
      radius: { field: "radius", scale: { zero: true } },
      point: { radius: 3 },
      guides: false
    })
    .createThetaAxis()
    .createRadialAxis({ angle: factors.angle })
    .removeThetaAxis()
    .removeRadialAxis()
    .createThetaAxisLine({ ...theta, color: "#334155", lineWidth: 2 })
    .createThetaAxisTicks({ ...theta, ...tickMode("angle"), length: 7, color: "#334155", lineWidth: 1 })
    .createThetaAxisLabels({ ...theta, ...tickMode("angle"), ...labels })
    .createThetaAxisTitle({ ...theta, ...title, text: "Direct angle", offset: 28 })
    .createRadialAxisLine({ ...radial, color: "#334155", lineWidth: 2 })
    .createRadialAxisTicks({ ...radial, ...tickMode("radius"), length: 7, color: "#334155", lineWidth: 1 })
    .createRadialAxisLabels({ ...radial, ...tickMode("radius"), ...labels })
    .createRadialAxisTitle({ ...radial, ...title, text: "Direct radius", offset: 8, position: factors.angle === 45 ? "inside" : "outside" })
    .editThetaAxisLine({ lineWidth: 2 })
    .editRadialAxisLine({ color: "#334155" })
    .editThetaAxisTicks({ count: factors.count, length: 7 })
    .editRadialAxisTicks({ count: factors.count, length: 7 })
    .editThetaAxisLabels({ count: factors.count, fontSize: 11 })
    .editRadialAxisLabels({ count: factors.count, fontSize: 11 })
    .editThetaAxisTitle({ text: "Direct angle" })
    .editRadialAxisTitle({ text: "Direct radius", position: "outside" })
    .createThetaGrid({ count: factors.count, strokeDash: [3, 3] })
    .createRadialGrid({ count: factors.count, lineWidth: 1.25 })
    .createTitle({ text: lifecycleTitle(factors, "Polar guide components") })
    .createPolarLinePlot({
      id: "directPolarLine",
      data: "directPolarRows",
      coordinate: "polar",
      theta: { field: "angle", scale: { id: "theta" } },
      radius: { field: "radius", scale: { id: "radius", zero: true } },
      line: { strokeWidth: 1.5 },
      guides: false
    })
    .createCoordinate({ id: "directRadarCoordinate", type: "polar" })
    .createRadarPlot({
      id: "directRadar",
      data: "directPolarRows",
      coordinate: "directRadarCoordinate",
      category: { field: "angle", scale: { id: "directRadarTheta" } },
      value: { field: "radius", scale: { id: "directRadarRadius" } },
      order: [...new Set(rows.map(row => row.angle))],
      line: { strokeWidth: 1.5 },
      guides: false
    });
  const panel = () => chart().createCanvas(cartesianCanvas(factors))
    .createData({ id: "directPolarRows", values: rows });
  return vconcat({ id: "directProfiles", programs: [
    { id: "polar", program: polar },
    { id: "rug", program: panel().createRugPlot({
      id: "directRug",
      data: "directPolarRows",
      x: { field: "radius", scale: { id: "directRugX", zero: true } },
      edge: "bottom",
      tick: { length: 12, strokeWidth: 1.25 },
      guides: false
    }) },
    { id: "strip", program: panel().createStripPlot({
      id: "directStrip",
      data: "directPolarRows",
      x: { field: "radius", scale: { id: "directStripX", zero: true } },
      y: {
        field: "angle",
        fieldType: "nominal",
        scale: { id: "directStripY", type: "band" }
      },
      point: { radius: 3, opacity: 0.6 },
      guides: false
    })
    .packPoints({ target: "directStrip", channel: "y", overflow: "overlap" })
    .removePointPacking({ target: "directStrip" }) },
    { id: "beeswarm", program: panel().createBeeswarmPlot({
      id: "directBeeswarm",
      data: "directPolarRows",
      x: { field: "radius", scale: { id: "directBeeswarmX", zero: true } },
      y: {
        field: "angle",
        fieldType: "nominal",
        scale: { id: "directBeeswarmY", type: "band" }
      },
      point: { radius: 3, opacity: 0.6 },
      packing: { overflow: "overlap" },
      guides: false
    }) },
    { id: "raincloud", program: panel().createRaincloudPlot({
      id: "directRaincloud",
      data: "directPolarRows",
      category: { field: "raincloudGroup", fieldType: "nominal" },
      value: { field: "radius", fieldType: "quantitative" },
      density: { steps: 24 },
      points: { type: "beeswarm", packing: { overflow: "overlap" } },
      guides: false
    })
    .editRaincloudPlot({
      target: "directRaincloud",
      side: "after",
      summary: { type: "interval", center: "mean", extent: "stderr" },
      points: { type: "strip", jitter: false }
    }) }
  ] });
}

export const LIFECYCLE_SCENARIO_RECIPES = Object.freeze([
  recipe("action-derived-data", ["zoo-temporal-boundaries"], {
    filter: ["oneOf", "range"],
    order: ["ascending", "descending"],
    frame: [1, 2],
    unit: ["month", "year"],
    interval: ["mean-stderr", "median-iqr"],
    regression: ["linear", "polynomial"]
  }, buildDerivedData),
  recipe("action-scatter-facade", ["zoo-multi-encoding-styles"], {
    nice: [false, true], palette: ["tableau10", "set2"], radius: [3, 6]
  }, buildScatterFacade),
  recipe("action-area-facade", ["zoo-temporal-boundaries"], {
    baseline: [0, 1], palette: ["tableau10", "dark2"], curve: ["linear", "step"]
  }, buildAreaFacade),
  recipe("action-line-facade", ["zoo-temporal-boundaries"], {
    reverse: [false, true], palette: ["tableau10", "dark2"],
    curve: ["linear", "step"]
  }, buildLineFacade),
  recipe("action-bar-facade", ["zoo-diverging-stacks"], {
    orientation: ["horizontal", "vertical"],
    palette: ["tableau10", "set2"], width: [0.6, 0.85]
  }, buildBarFacade),
  recipe("action-parallel-facade", ["zoo-multi-encoding-styles"], {
    palette: ["tableau10", "dark2"], opacity: [0.35, 0.7]
  }, buildParallelFacade),
  recipe("action-mark-lifecycle", ["zoo-path-order"], {
    fill: ["#93c5fd", "#c4b5fd"], opacity: [0.4, 0.7], length: [18, 26]
  }, buildMarkLifecycle),
  recipe("action-horizon-lifecycle", ["zoo-path-order"], {
    bands: [2, 3], baseline: [2, 3]
  }, buildHorizonLifecycle),
  recipe("action-regression-lifecycle", ["zoo-label-collision-cloud"], {
    confidence: [0.9, 0.95], interval: ["mean", "prediction"], degree: [2, 3]
  }, buildRegressionLifecycle),
  recipe("action-interval-lifecycle", ["zoo-asymmetric-intervals"], {
    kind: ["bar", "band"], capSize: [6, 14], dash: ["dashed", [5, 3]]
  }, buildIntervalLifecycle),
  recipe("action-box-lifecycle", ["zoo-boxplot-thresholds"], {
    factor: [1, 1.5], width: [0.48, 0.76]
  }, buildBoxLifecycle),
  recipe("action-gradient-lifecycle", ["zoo-boxplot-thresholds"], {
    bandwidth: [0.25, 0.65], steps: [32, 64]
  }, buildGradientLifecycle),
  recipe("action-violin-facade", ["zoo-boxplot-thresholds"], {
    bandwidth: [0.25, 0.65], steps: [32, 64],
    resolve: ["shared", "independent"], palette: ["tableau10", "set2"]
  }, buildViolinLifecycle),
  recipe("action-cartesian-guides", ["zoo-multi-encoding-styles"], {
    tickCount: [4, 6], align: ["left", "right"], subtitle: [true, false]
  }, buildCartesianGuideLifecycle),
  recipe("action-polar-guides", ["zoo-polar-wrap"], {
    count: [4, 6], angle: [45, 135]
  }, buildPolarGuideLifecycle),
  recipe("action-selection-lifecycle", ["zoo-multi-encoding-styles"], {
    min: [0, 2], count: [1, 2]
  }, buildSelectionLifecycle),
  recipe("action-composition-lifecycle", ["zoo-multi-encoding-styles"], {
    gap: [12, 28], padding: [6, 14], align: ["start", "center"]
  }, buildCompositionLifecycle),
  recipe("action-facet-scale-lifecycle", ["zoo-facet-imbalance"], {
    columns: [2, 3], yScale: ["shared", "independent"], axes: ["each", "outer"]
  }, buildFacetScaleLifecycle),
  recipe("action-facet-grid-lifecycle", ["zoo-facet-imbalance"], {
    combinations: ["observed", "full"]
  }, buildFacetGridLifecycle),
  recipe("action-repeat-charts-lifecycle", ["zoo-multi-encoding-styles"], {
    columns: [1, 2], xScale: ["independent", "shared"]
  }, buildRepeatChartsLifecycle),
  recipe("action-direct-data-resources", ["zoo-multi-encoding-styles"], {
    width: [920, 1040], background: ["#ffffff", "#f8fafc"],
    bandwidth: [0.35, 0.7], steps: [24, 48], bins: [3, 5],
    includeEmpty: [false, true]
  }, buildDirectDataResources),
  recipe("action-direct-point-text", ["zoo-multi-encoding-styles"], {
    radius: [3, 6], opacityRange: [[0.2, 0.9], [0.35, 1]],
    fill: ["#111827", "#7c2d12"], fontSize: [10, 13]
  }, buildDirectPointText),
  recipe("action-direct-ranged-marks", ["zoo-asymmetric-intervals"], {
    stroke: ["#be123c", "#0369a1"], opacity: [0.55, 0.8],
    fill: ["#93c5fd", "#c4b5fd"]
  }, buildDirectRangedMarks),
  recipe("action-direct-bar-offsets", ["zoo-diverging-stacks"], {
    orientation: ["horizontal", "vertical"], padding: [0.08, 0.24]
  }, buildDirectBarOffsets),
  recipe("action-direct-histogram", ["zoo-histogram-boundaries"], {
    maxBins: [5, 9], nice: [false, true], fill: ["#0ea5e9", "#8b5cf6"]
  }, buildDirectHistogram),
  recipe("action-direct-parallel", ["zoo-multi-encoding-styles"], {
    nice: [false, true], missing: ["break", "drop-row"]
  }, buildDirectParallel),
  recipe("action-direct-regression-components", ["zoo-label-collision-cloud"], {
    confidence: [0.9, 0.95], interval: ["mean", "prediction"],
    strokeWidth: [2, 4]
  }, buildDirectRegressionComponents),
  recipe("action-direct-guide-aggregates", ["zoo-multi-encoding-styles"], {
    count: [4, 6]
  }, buildDirectGuideAggregates),
  recipe("action-direct-axis-facades", ["zoo-multi-encoding-styles"], {
    xPosition: ["bottom", "top"], yPosition: ["left", "right"], count: [4, 6]
  }, buildDirectAxisFacades),
  recipe("action-direct-axis-parts", ["zoo-multi-encoding-styles"], {
    mode: ["leaves", "groups"], count: [4, 6]
  }, buildDirectAxisParts),
  recipe("action-direct-polar-parts", ["zoo-polar-wrap"], {
    count: [4, 6], angle: [45, 135]
  }, buildDirectPolarParts)
]);

const REALISTIC_LIFECYCLE_KINDS = Object.freeze({
  "action-derived-data": "temporal",
  "action-scatter-facade": "style",
  "action-line-facade": "temporal",
  "action-area-facade": "temporal",
  "action-bar-facade": "bar",
  "action-parallel-facade": "parallel",
  "action-mark-lifecycle": "path",
  "action-horizon-lifecycle": "path",
  "action-regression-lifecycle": "regression",
  "action-interval-lifecycle": "interval",
  "action-box-lifecycle": "box",
  "action-gradient-lifecycle": "box",
  "action-violin-facade": "box",
  "action-cartesian-guides": "style",
  "action-polar-guides": "polar",
  "action-selection-lifecycle": "style",
  "action-composition-lifecycle": "style",
  "action-facet-scale-lifecycle": "facet",
  "action-facet-grid-lifecycle": "facet",
  "action-repeat-charts-lifecycle": "style",
  "action-direct-data-resources": "style",
  "action-direct-point-text": "style",
  "action-direct-ranged-marks": "interval",
  "action-direct-bar-offsets": "bar",
  "action-direct-histogram": "histogram",
  "action-direct-parallel": "parallel",
  "action-direct-regression-components": "regression",
  "action-direct-guide-aggregates": "style",
  "action-direct-axis-facades": "style",
  "action-direct-axis-parts": "style",
  "action-direct-polar-parts": "polar"
});

const COMPOSITE_LIFECYCLES = new Set([
  "action-derived-data",
  "action-regression-lifecycle",
  "action-cartesian-guides",
  "action-selection-lifecycle",
  "action-composition-lifecycle",
  "action-facet-scale-lifecycle",
  "action-facet-grid-lifecycle",
  "action-repeat-charts-lifecycle",
  "action-direct-data-resources"
]);

function chartFamilyCoverageSchedule(factor, variants) {
  const selectionVariantIds = Array.from({ length: 5 }, () => variants).flat();
  return Object.freeze({
    factor,
    selectionVariantIds: Object.freeze(selectionVariantIds),
    minimumSelections: selectionVariantIds.length,
    assignment: "round-robin-datasets-per-variant",
    variantRequirements: Object.freeze(variants.map(variantId => Object.freeze({
      variantId,
      minimumOccurrences: 5,
      minimumDatasets: 3
    }))),
    minimumDatasetsPerRequirement: 3
  });
}

const CHART_FAMILY_COVERAGE_SCHEDULES = Object.freeze({
  "action-interval-lifecycle": chartFamilyCoverageSchedule("kind", ["bar", "band"]),
  "action-direct-bar-offsets": chartFamilyCoverageSchedule(
    "orientation",
    ["horizontal", "vertical"]
  ),
  "action-direct-axis-parts": chartFamilyCoverageSchedule("mode", ["leaves", "groups"])
});

function realisticLifecycleMetadata(base, factors) {
  const kind = REALISTIC_LIFECYCLE_KINDS[base.id];
  const view = realisticLifecycleRows(factors.dataset, kind);
  const fields = realisticSourceFields(
    factors.dataset,
    view.provenance.fieldBindings
  );
  const measure = fields.find(field =>
    field.field === view.provenance.fieldBindings.measure
  );
  const dimension = fields.find(field =>
    field.field === view.provenance.fieldBindings.dimension
  );
  const complexity = COMPOSITE_LIFECYCLES.has(base.id) ? "composite" : "advanced";
  const purpose = lifecyclePurpose(base.id, factors);
  if (purpose === undefined) {
    throw new Error(`Missing lifecycle analysis purpose for ${base.id}.`);
  }
  const feature = `feature:${base.id.replace(/^action-/u, "")}`;
  const lifecycleClaims = {
    "action-derived-data": ["create", "filter"],
    "action-scatter-facade": ["create", "edit", "remove"],
    "action-line-facade": ["create", "edit"],
    "action-area-facade": ["create"],
    "action-bar-facade": ["create"],
    "action-parallel-facade": ["create"],
    "action-mark-lifecycle": ["create", "edit", "remove"],
    "action-horizon-lifecycle": ["create", "edit"],
    "action-regression-lifecycle": ["create", "edit", "remove"],
    "action-interval-lifecycle": ["create", "edit"],
    "action-box-lifecycle": ["create", "edit"],
    "action-gradient-lifecycle": ["create", "edit"],
    "action-violin-facade": ["create"],
    "action-cartesian-guides": ["create", "edit", "remove"],
    "action-polar-guides": ["create", "edit"],
    "action-selection-lifecycle": ["create", "remove", "filter", "select", "highlight"],
    "action-composition-lifecycle": ["create", "edit", "remove", "compose", "reassign"],
    "action-facet-scale-lifecycle": ["create", "edit", "remove", "compose"],
    "action-facet-grid-lifecycle": ["create", "edit", "compose"],
    "action-repeat-charts-lifecycle": ["create", "compose"],
    "action-direct-data-resources": ["create", "edit", "filter", "remove", "compose"],
    "action-direct-point-text": ["create", "edit", "remove"],
    "action-direct-ranged-marks": ["create", "edit"],
    "action-direct-bar-offsets": ["create", "edit"],
    "action-direct-histogram": ["create", "edit"],
    "action-direct-parallel": ["create", "edit", "remove"],
    "action-direct-regression-components": ["create"],
    "action-direct-guide-aggregates": ["create", "edit"],
    "action-direct-axis-facades": ["create"],
    "action-direct-axis-parts": ["create"],
    "action-direct-polar-parts": ["create", "edit", "remove", "compose"]
  }[base.id];
  const unit = measure?.unit === undefined ? "" : ` (${measure.unit})`;
  const sampleText = view.sample === undefined
    ? ""
    : ` This workflow derives from a deterministic stratified sample ` +
      `(n=${view.sample.displayedRowCount}/${view.sample.eligibleRowCount} eligible).`;
  return Object.freeze({
    corpus: "tidytuesday",
    chartFamily: purpose,
    complexity,
    sourceDatasetIds: Object.freeze([factors.dataset]),
    title: lifecycleTitle(factors, purpose),
    analysisQuestion:
      `How does ${measure?.label ?? "the measure"} vary by ${dimension?.label ?? "group"} ` +
      `under the ${purpose} authoring workflow?${sampleText}`,
    ...(view.sample === undefined ? {} : { sampling: view.sample }),
    sourceFields: fields,
    provenance: view.provenance,
    dataOperations: Object.freeze(view.provenance.transformations.map(item => item.op)),
    activeFeatures: Object.freeze([
      feature,
      ...lifecycleClaims.map(value => `lifecycle:${value}`)
    ])
  });
}

function lifecycleSignature(base, factors) {
  const signatures = {
    "action-derived-data": [
      "filterData", "createWindowData", "createTimeUnitData",
      "createIntervalData", "createRegressionData"
    ],
    "action-scatter-facade": [
      "createScatterPlot", "editXScale", "editYScale", "editColorScale", "editShapeScale",
      "encodePointRadius", "removePointRadius", "removeEncoding"
    ],
    "action-line-facade": ["createLinePlot", "editStrokeDashScale"],
    "action-area-facade": ["createAreaPlot", "layoutSeries"],
    "action-bar-facade": ["createBarPlot"],
    "action-parallel-facade": ["createParallelCoordinates"],
    "action-mark-lifecycle": [
      "createAreaMark", "editAreaMark", "createTickMark", "editTickMark", "removeMark"
    ],
    "action-horizon-lifecycle": ["encodeHorizon", "editHorizon"],
    "action-regression-lifecycle": [
      "createRegression", "removeRegression", "editRegressionBand", "editRegressionLine", "editRegression"
    ],
    "action-box-lifecycle": ["createBoxPlot", "editBoxPlot"],
    "action-gradient-lifecycle": ["createGradientPlot", "editGradientPlot"],
    "action-violin-facade": ["createViolinPlot"],
    "action-cartesian-guides": [
      "createGuides", "editSizeScale", "editXAxis", "editYAxis", "editGrid", "editLegend",
      "editTitle", "removeXAxis", "removeYAxis", "removeLegend", "removeTitle"
    ],
    "action-polar-guides": [
      "editThetaScale", "editRScale", "editThetaAxis", "editRadialAxis",
      "editThetaGrid", "editRadialGrid"
    ],
    "action-selection-lifecycle": [
      "filterMarks", "highlightMarks", "removeMarkHighlight"
    ],
    "action-composition-lifecycle": [
      "hconcat", "createOverlay", "editOverlay", "createLayerPlot", "createAdjacentPlot", "editCompositionScales", "editCompositionLayout", "insertCompositionChild",
      "reorderCompositionChildren", "removeCompositionChild", "replaceCompositionChild"
    ],
    "action-facet-scale-lifecycle": ["facet", "removeFacet", "editFacetScales", "editFacetGuides"],
    "action-facet-grid-lifecycle": ["facetGrid", "editFacetSource"],
    "action-repeat-charts-lifecycle": ["repeatCharts"],
    "action-direct-data-resources": [
      "createAnnotation", "editAnnotation", "removeReferenceLine", "removeReferenceBand", "removeStatisticalReference",
      "removeAnnotation", "removeGuides", "removeAxes", "applyDataUpdate", "createImageResource", "replaceImageResource", "createImageMark", "editImageMark", "createFontResource", "replaceFontResource", "removeResource",
      "editCanvas", "createDensityData", "createBin2DData", "createDerivedData", "createScale",
      "removeData", "removeScale", "removeCoordinate",
      "createParameter", "editParameter", "removeParameter",
      "createNormalizedData", "createCompleteData", "createImputedData",
      "createPivotData", "editPivotData", "editDerivedData",
      "editComputedData", "editFilteredData", "editFoldData", "editSummaryData",
      "editBinData", "editTimeUnitData", "editWindowData", "createSortedData", "editSortedData", "editDensityData",
      "editStackData", "editRegressionData", "createRegressionStatisticsData", "editRegressionStatisticsData", "editIntervalData", "editECDFData",
      "editNormalizedData", "editCompleteData", "editImputedData"
    ],
    "action-direct-point-text": [
      "reviseData", "applyTextMetrics", "removeTextMetrics", "encodeRadius", "encodeOpacity", "editOpacityScale", "createTextMark", "encodeText",
      "editTextMark", "createMarkLabels", "editMarkLabelSelection", "editMarkLabelPlacement", "removeMarkLabels",
      "editStrokeScale"
    ],
    "action-direct-ranged-marks": [
      "createRuleMark", "editRuleMark", "encodeX2", "encodeY2", "createRectMark", "editRectMark",
      "createAreaMark", "encodeXRange", "editStrokeWidthScale"
    ],
    "action-direct-histogram": ["createBarMark", "encodeHistogram", "editBarMark"],
    "action-direct-parallel": [
      "createCoordinate", "editCoordinate", "createLineMark", "encodeParallelCoordinates",
      "editParallelScale",
      "createParallelAxes", "createParallelAxis", "editParallelAxis", "removeParallelAxis", "removeParallelAxes"
    ],
    "action-direct-regression-components": [
      "createRegressionData", "createRegressionBand", "createRegressionLine"
    ],
    "action-direct-guide-aggregates": [
      "createAxes", "createGrid", "createLegend", "editXAxisLine", "editYAxisLine",
      "editXAxisTicks", "editYAxisTicks", "editXAxisLabels", "editYAxisLabels",
      "editXAxisTitle", "editYAxisTitle"
    ],
    "action-direct-axis-facades": [
      "createXAxis", "createYAxis", "createHorizontalGrid", "createVerticalGrid"
    ],
    "action-direct-polar-parts": [
      "createPolarScatterPlot", "createPolarLinePlot", "createRadarPlot",
      "createRugPlot", "createStripPlot", "packPoints", "removePointPacking",
      "createBeeswarmPlot", "createRaincloudPlot", "editRaincloudPlot",
      "createThetaAxisLine", "createThetaAxisTicks", "createThetaAxisLabels", "createThetaAxisTitle",
      "createRadialAxisLine", "createRadialAxisTicks", "createRadialAxisLabels", "createRadialAxisTitle",
      "createThetaAxis", "createRadialAxis", "editThetaAxisLine", "editRadialAxisLine",
      "editThetaAxisTicks", "editRadialAxisTicks", "editThetaAxisLabels",
      "editRadialAxisLabels", "editThetaAxisTitle", "editRadialAxisTitle",
      "createThetaGrid", "createRadialGrid"
    ]
  };
  if (base.id === "action-interval-lifecycle") {
    return factors.kind === "bar"
      ? ["createErrorBar", "editErrorBar"]
      : ["createErrorBand", "editErrorBand", "editErrorBandBoundary"];
  }
  if (base.id === "action-direct-bar-offsets") {
    return [
      "createBarMark",
      factors.orientation === "horizontal" ? "encodeYOffset" : "encodeXOffset",
      factors.orientation === "horizontal" ? "editYOffsetScale" : "editXOffsetScale",
      "editBarMark"
    ];
  }
  if (base.id === "action-direct-axis-parts") {
    return factors.mode === "leaves"
      ? [
          "createXAxisLine", "createYAxisLine", "createXAxisTicks", "createYAxisTicks",
          "createXAxisLabels", "createYAxisLabels", "createXAxisTitle", "createYAxisTitle"
        ]
      : ["createXAxisTicksAndLabels", "createYAxisTicksAndLabels"];
  }
  const signature = signatures[base.id];
  if (signature === undefined) {
    throw new Error(`Missing lifecycle trace signature for ${base.id}.`);
  }
  return signature;
}

function observeLifecycleFeatures(base, program, factors) {
  const operations = directProgramOperations(program);
  const features = [];
  const signature = lifecycleSignature(base, factors);
  if (signature.every(operation => operations.has(operation))) {
    features.push(`feature:${base.id.replace(/^action-/u, "")}`);
  }
  if ([...operations].some(value => value.startsWith("create"))) {
    features.push("lifecycle:create");
  }
  if ([...operations].some(value =>
    value.startsWith("edit") || value === "jitterPoints" || value === "packPoints" ||
      value === "orderCategories" || value === "switchCategoryMark" || value === "switchMark"
  )) features.push("lifecycle:edit");
  if ([...operations].some(value => value.startsWith("remove"))) {
    features.push("lifecycle:remove");
  }
  if (operations.has("filterData") || operations.has("filterMarks")) {
    features.push("lifecycle:filter");
  }
  if (operations.has("filterMarks")) features.push("lifecycle:select");
  if (operations.has("highlightMarks") || operations.has("removeMarkHighlight")) {
    features.push("lifecycle:highlight");
  }
  if ([
    "facet", "facetGrid", "repeatCharts", "hconcat", "vconcat",
    "replaceCompositionChild", "insertCompositionChild", "removeCompositionChild",
    "reorderCompositionChildren", "editFacetScales"
  ]
    .some(value => operations.has(value))) {
    features.push("lifecycle:compose");
  }
  if (operations.has("replaceCompositionChild")) features.push("lifecycle:reassign");
  return Object.freeze(features);
}

const TRACE_ONLY_LIFECYCLE_FACTORS = Object.freeze({
  "action-scatter-facade": Object.freeze(["radius"]),
  "action-mark-lifecycle": Object.freeze(["length"]),
  "action-horizon-lifecycle": Object.freeze(["baseline"]),
  "action-cartesian-guides": Object.freeze(["align", "subtitle"]),
});

function directTraceNode(program, operation) {
  return program.trace?.children?.find(node => node.op === operation)?.args;
}

function traceOnlyFactorEvidence(base, program, factors, factor) {
  if (base.id === "action-scatter-facade" && factor === "radius") {
    return directTraceNode(program, "encodePointRadius")?.value === factors.radius
      ? "trace-only:encodePointRadius.value-before-removePointRadius"
      : undefined;
  }
  if (base.id === "action-mark-lifecycle" && factor === "length") {
    return directTraceNode(program, "editTickMark")?.length === factors.length
      ? "trace-only:editTickMark.length-before-removeMark"
      : undefined;
  }
  if (base.id === "action-horizon-lifecycle" && factor === "baseline") {
    const rows = lifecycleSourceRows(factors.dataset, "path", "zoo-path-order")
      .filter(row => Number.isFinite(row.value));
    const ordered = rows.map(row => row.value).sort((left, right) => left - right);
    const expected = factors.dataset.startsWith("tt-")
      ? ordered[Math.floor((ordered.length - 1) * (factors.baseline === 2 ? 0.4 : 0.6))]
      : factors.baseline;
    return directTraceNode(program, "encodeHorizon")?.baseline === expected
      ? "trace-only:encodeHorizon.baseline-before-editHorizon"
      : undefined;
  }
  if (base.id === "action-cartesian-guides" && factor === "align") {
    return directTraceNode(program, "editLegendLayout")?.align === factors.align
      ? "trace-only:editLegendLayout.align-before-removeLegend"
      : undefined;
  }
  if (base.id === "action-cartesian-guides" && factor === "subtitle") {
    const expected = factors.subtitle ? "Focused and aggregate guide edits" : false;
    return directTraceNode(program, "editTitle")?.subtitle === expected
      ? "trace-only:editTitle.subtitle-before-removeTitle"
      : undefined;
  }
  return undefined;
}

function observeLifecycleFactorEffects(base, program, factors) {
  const traceOnly = new Set(TRACE_ONLY_LIFECYCLE_FACTORS[base.id] ?? []);
  return Object.freeze(Object.keys(factors)
    .filter(factor => factor !== "dataset")
    .flatMap(factor => {
      const evidence = traceOnly.has(factor)
        ? traceOnlyFactorEvidence(base, program, factors, factor)
        : base.id === "action-selection-lifecycle" && factor === "count"
          ? selectionCountEvidence(program, factors)
        : base.id === "action-facet-scale-lifecycle" && factor === "columns"
          ? facetColumnEvidence(program, factors)
          : `final-semantic-or-graphic:${base.id}:${factor}`;
      return evidence === undefined
        ? []
        : [Object.freeze({ factor, value: factors[factor], evidence })];
    }));
}

function selectionCountEvidence(program, factors) {
  // Removing appearance preserves the named selection's semantic predicate.
  const resource = program.semanticSpec.resources.find(value =>
    value.kind === "persistent-selection" && value.id === "highestPoint"
  );
  return resource?.options.predicate?.count === factors.count
    ? "final-semantic-or-graphic:persistent-selection.predicate.count"
    : undefined;
}

function facetColumnEvidence(program, factors) {
  const canvas = facetLifecycleCanvas(factors);
  const children = Object.values(program.children ?? {});
  const materializedColumns = Math.min(factors.columns, children.length);
  const finalX = canvas.width - canvas.margin.right;
  const finalRangesMatch = children.every(child =>
    child.resolvedScales.x?.range?.at(-1) === finalX
  );
  return directTraceNode(program, "facet")?.columns === factors.columns &&
    directTraceNode(program, "createCanvas")?.plot?.width === cellCanvas(canvas).plot.width &&
    program.compositionSpec?.columns === materializedColumns &&
    children.length > 0 && finalRangesMatch
    ? "final-semantic-or-graphic:facet.columns+canvas.width+composition+child-x-range"
    : undefined;
}

export const REALISTIC_LIFECYCLE_SCENARIO_RECIPES = Object.freeze(
  LIFECYCLE_SCENARIO_RECIPES.map(base => {
    const kind = REALISTIC_LIFECYCLE_KINDS[base.id];
    const coverageSchedule = CHART_FAMILY_COVERAGE_SCHEDULES[base.id];
    const datasets = realisticDatasetIds().filter(dataset =>
      realisticDatasetSupports(dataset, kind)
    );
    return Object.freeze({
      ...base,
      id: `realistic-${base.id}`,
      suite: "realistic",
      generation: "balanced-per-dataset",
      complexity: COMPOSITE_LIFECYCLES.has(base.id) ? "composite" : "advanced",
      enforceFactorEffects: true,
      datasets,
      ...(coverageSchedule === undefined
        ? {}
        : {
            coverageSchedule,
            minimumSelections: coverageSchedule.minimumSelections
          }),
      factorsForDataset: dataset => realisticLifecycleEligible(dataset, kind)
        ? base.factors
        : undefined,
      build: factors => base.build(factors),
      expectedDirectActionsFor: factors => Object.freeze(lifecycleSignature(base, factors)),
      observe: (program, factors) => observeLifecycleFeatures(base, program, factors),
      observeFactors: (program, factors) =>
        observeLifecycleFactorEffects(base, program, factors),
      describe: factors => realisticLifecycleMetadata(base, factors)
    });
  })
);

export const REALISTIC_LIFECYCLE_COUNTS = Object.freeze({
  advanced: LIFECYCLE_SCENARIO_RECIPES.length - COMPOSITE_LIFECYCLES.size,
  composite: COMPOSITE_LIFECYCLES.size
});

export const REALISTIC_LIFECYCLE_REQUIRED_FEATURES = Object.freeze([
  ...LIFECYCLE_SCENARIO_RECIPES.map(base =>
    `feature:${base.id.replace(/^action-/u, "")}`
  ),
  "lifecycle:compose",
  "lifecycle:create",
  "lifecycle:edit",
  "lifecycle:filter",
  "lifecycle:highlight",
  "lifecycle:reassign",
  "lifecycle:remove",
  "lifecycle:select"
]);

export const LIFECYCLE_EXPECTED_ACTIONS = Object.freeze([
  "createAnnotation", "editAnnotation",
  "createProjection", "editProjection", "navigateProjection",
  "createGeoAnnotation", "editGeoAnnotation",
  "createGeoShapeMark", "editGeoShapeMark", "createGeoPointMark", "editGeoPointMark", "createGeoLineMark", "editGeoLineMark", "createGraticule", "editGraticule",
  "createOverlay", "editOverlay", "createLayerPlot", "createAdjacentPlot", "editCompositionScales",
  "reviseData", "applyDataUpdate", "createImageResource", "replaceImageResource", "createImageMark", "editImageMark", "createFontResource", "replaceFontResource", "removeResource", "applyTextMetrics", "removeTextMetrics",
  "createParameter", "editParameter", "removeParameter",
  "filterData", "createRegressionData", "createWindowData", "createTimeUnitData",
  "createSortedData", "editSortedData",
  "createIntervalData", "createTickMark", "editTickMark", "removeMark",
  "createNormalizedData", "createCompleteData", "createImputedData",
  "createPivotData", "editPivotData",
  "editDerivedData", "editComputedData", "editFilteredData", "editFoldData",
  "editSummaryData", "editBinData", "editTimeUnitData", "editWindowData",
  "editDensityData", "editStackData", "editRegressionData", "createRegressionStatisticsData", "editRegressionStatisticsData", "editIntervalData",
  "editECDFData", "editNormalizedData", "editCompleteData", "editImputedData",
  "editAreaMark", "editRuleMark", "encodeShape", "encodeAngle", "removePointRadius",
  "encodeYOffset", "encodeParallelCoordinates", "removeEncoding", "encodeHorizon",
  "editHorizon", "createRegression", "editRegression", "removeRegression", "editErrorBar",
  "editErrorBand", "editErrorBandBoundary", "editBoxPlot", "createGradientPlot",
  "editGradientPlot", "createViolinPlot", "editXAxisTicksAndLabels",
  "editYAxisTicksAndLabels", "editXAxis", "editYAxis", "removeXAxis",
  "removeYAxis", "editHorizontalGrid", "editVerticalGrid", "editGrid",
  "editLegend", "editLegendBlock", "editLegendLayout", "editLegendLabels", "editLegendTitle",
  "editLegendSymbols", "editLegendBorder", "removeLegend", "editTitle",
  "removeTitle", "createRegressionBand", "editRegressionBand",
  "createRegressionLine", "editRegressionLine", "filterMarks", "editMarkLabelSelection",
  "editMarkLabelPlacement",
  "removeMarkLabels", "editCoordinate", "editXOffsetScale", "editYOffsetScale",
  "editParallelScale", "editStrokeScale",
  "removeMarkHighlight", "highlightMarks", "editThetaAxis", "editRadialAxis",
  "editThetaGrid", "editRadialGrid", "replaceCompositionChild", "editFacetScales",
  "facetGrid", "repeatCharts", "editFacetSource", "removeFacet", "insertCompositionChild",
  "removeCompositionChild", "reorderCompositionChildren",
  "createScatterPlot", "createTextPlot", "createLinePlot", "createAreaPlot", "layoutSeries", "createBarPlot", "createParallelCoordinates",
  "createRugPlot", "createStripPlot", "packPoints", "removePointPacking",
  "createBeeswarmPlot", "createRaincloudPlot", "editRaincloudPlot",
  "createECDFData", "createDotPlot", "switchCategoryMark", "editPlot", "switchMark",
  "createLollipopPlot", "createDumbbellPlot", "editEndpointPlot",
  "removeData", "removeScale", "removeCoordinate",
  "createECDFPlot", "editECDFPlot", "createIntervalPlot", "createRegressionPlot",
  "editXScale", "editYScale", "editThetaScale", "editRScale", "editColorScale",
  "editSizeScale", "editOpacityScale", "editShapeScale", "editStrokeWidthScale",
  "editStrokeDashScale"
]);
