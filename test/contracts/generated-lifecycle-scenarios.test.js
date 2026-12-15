import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { assertEquivalentMeaning } from "../support/identity-equivalence.js";
import { directProgramTrace, programTraceOwners } from "../support/program-traces.js";

import { renderToSVG } from "../../src/renderers/svg.js";
import { assertGraphicIntegrity } from "../oracles/graphic-integrity.js";
import {
  buildScenario,
  generateScenarioDescriptors
} from "../support/scenarios/engine.js";
import { assertSvgIntegrity } from "../oracles/svg-integrity.js";
import {
  LIFECYCLE_EXPECTED_ACTIONS,
  LIFECYCLE_SCENARIO_RECIPES
} from "../support/scenarios/lifecycle-recipes.js";

function edgeFactors(recipe, index) {
  return Object.fromEntries(Object.entries(recipe.factors).map(([name, values]) =>
    [name, values.at(index)]
  ));
}

function directTraceOperations(program, operations = new Set()) {
  for (const child of directProgramTrace(program)) operations.add(child.op);
  return operations;
}

const namedResources = args => [args?.id, args?.target].filter(value => typeof value === "string");

// Calls whose effect the final chart still shows: a call on a resource that a
// later call of the same chart removes leaves nothing drawn, so it is not
// evidence that the action works (a removal itself is: the resource is gone).
function renderedTraceOperations(program, operations = new Set()) {
  for (const owner of programTraceOwners(program)) {
    const children = owner.trace?.children ?? [];
    children.forEach((child, index) => {
      const names = namedResources(child.args);
      const removedLater = !child.op.startsWith("remove") && names.length > 0 &&
        children.slice(index + 1).some(later => later.op.startsWith("remove") &&
          namedResources(later.args).some(name => names.includes(name)));
      if (!removedLater) operations.add(child.op);
    });
  }
  return operations;
}

// Actions whose only scenario call is on a resource removed later in the same
// chart. Each needs a scenario whose final chart keeps it; the list may only
// shrink, so no new action is claimed covered by a create-then-remove fixture.
const COVERED_ONLY_BEFORE_REMOVAL = Object.freeze([
  "bindMarkData", "createImageMark", "createPartitionPlot", "createScatterPlot", "createStripPlot",
  "createTickMark", "editColorScale", "editImageMark", "editLegend", "editLegendBlock", "editLegendBorder",
  "editLegendLabels", "editLegendLayout", "editLegendSymbols", "editLegendTitle", "editPartitionPlot",
  "editRadarPlot", "editShapeScale", "editSizeScale", "editTickMark", "editXScale", "editYScale",
  "encodePathOrder", "insertCompositionChild", "jitterPoints", "orderCategories", "packPoints"
]);

function buildLifecycleRecipe(id, overrides = {}) {
  const recipe = LIFECYCLE_SCENARIO_RECIPES.find(candidate => candidate.id === id);
  assert.ok(recipe, `unknown lifecycle recipe: ${id}`);
  return recipe.build({
    dataset: recipe.datasets[0],
    ...edgeFactors(recipe, 0),
    ...overrides
  });
}

function semanticResource(program, collection, id) {
  const resource = program.semanticSpec[collection].find(candidate => candidate.id === id);
  assert.ok(resource, `missing semantic ${collection} resource: ${id}`);
  return resource;
}

function currentDerivedDataset(program, family, id) {
  const current = program.materializationConfigs.data[family]?.[id]?.current;
  assert.equal(typeof current, "string", `missing ${family} owner: ${id}`);
  return semanticResource(program, "datasets", current);
}

function renderedObject(program, id) {
  const object = program.graphicSpec.objects[id];
  assert.ok(object, `missing rendered object: ${id}`);
  return object;
}

function assertRenderedItems(program, id) {
  const object = renderedObject(program, id);
  assert.ok(object.items?.length > 0, `${id} must retain rendered items`);
  return object.items;
}

test("executes deterministic lifecycle recipes through integrity and SVG oracles", () => {
  const operations = new Set();
  let scenarioCount = 0;
  let objectCount = 0;
  let svgBytes = 0;

  for (const recipe of LIFECYCLE_SCENARIO_RECIPES) {
    for (const index of [0, -1]) {
      const factors = {
        dataset: recipe.datasets[0],
        ...edgeFactors(recipe, index)
      };
      const first = recipe.build(factors);
      const replay = recipe.build(factors);
      const label = `${recipe.id}-${index === 0 ? "baseline" : "edge"}`;
      const graphic = assertGraphicIntegrity(first, label);
      const svg = renderToSVG(first, {
        resourceNamespace: "scenario",
        title: label,
        description: `Generated lifecycle scenario for ${recipe.id}.`
      });

      assertEquivalentMeaning(replay.semanticSpec, first.semanticSpec, `${label} semantic replay`);
      assertEquivalentMeaning(replay.graphicSpec, first.graphicSpec, `${label} graphic replay`);
      assert.equal(renderToSVG(replay, {
        resourceNamespace: "scenario",
        title: label,
        description: `Generated lifecycle scenario for ${recipe.id}.`
      }), svg, `${label} SVG replay`);
      assertSvgIntegrity(svg, label);
      directTraceOperations(first, operations);
      scenarioCount += 1;
      objectCount += graphic.objectCount;
      svgBytes += Buffer.byteLength(svg);
    }
  }

  assert.equal(scenarioCount, LIFECYCLE_SCENARIO_RECIPES.length * 2);
  assert.equal(objectCount >= 500, true);
  assert.equal(svgBytes >= 250_000, true);
  assert.deepEqual(
    LIFECYCLE_EXPECTED_ACTIONS.filter(operation => !operations.has(operation)),
    []
  );
});

test("calls every user-facing action directly from a generated scenario root", () => {
  const cards = JSON.parse(readFileSync(
    new URL("../../knowledge/action-cards.json", import.meta.url),
    "utf8"
  )).cards;
  const publicActions = cards
    .filter(card => card.layer === "user-facing")
    .map(card => card.name);
  const descriptors = generateScenarioDescriptors({
    mode: "smoke",
    includeTidyTuesday: false
  });
  const directOperations = new Set();
  const renderedOperations = new Set();

  for (const descriptor of descriptors) {
    const program = buildScenario(descriptor);
    directTraceOperations(program, directOperations);
    renderedTraceOperations(program, renderedOperations);
  }

  assert.equal(publicActions.length, 382);
  for (const operation of [
    "switchCategoryMark", "editPlot", "switchMark", "createTablePlot", "editTablePlot", "createTrailPlot", "editTrailPlot", "createWaterfallPlot", "editWaterfallPlot", "createOHLCPlot", "editOHLCPlot",
    "bundleGraphEdges", "editEdgeRoute", "applyGraphEdgeRoutesUpdate",
    "createGeometryData", "editGeometryData", "createGeoJoinData", "editGeoJoinData", "createGeoRouteData", "editGeoRouteData", "createGeoLODData", "editGeoLODData", "createProjection", "editProjection", "navigateProjection",
    "createGeoAnnotation", "editGeoAnnotation", "createGeoShapeMark", "editGeoShapeMark", "createGeoPointMark", "editGeoPointMark",
    "createGeoLineMark", "editGeoLineMark", "createGraticule", "editGraticule",
    "removeData", "removeScale", "removeCoordinate",
    "createParameter", "editParameter", "removeParameter", "applyDataUpdate",
    "createCalendarLayout", "createCalendarPlot", "editCalendarPlot",
    "createContourData", "createDensityContourData", "editContourData", "createContourMark", "editContourMark",
    "createFlowData", "editFlowData", "layoutFlow", "createFlowNodes", "editFlowNodes", "createFlowLinks", "editFlowLinks",
    "createGraphData", "editGraphData", "layoutGraph", "createPivotData", "editPivotData", "createHierarchyData", "editHierarchyData",
    "layoutHierarchy", "editLayout", "removeResource", "createTreePlot", "editTreePlot",
    "createTreemapPlot", "editTreemapPlot", "createImageResource", "replaceImageResource",
    "createImageMark", "editImageMark", "createPartitionPlot", "editPartitionPlot"
  ]) {
    assert.equal(publicActions.includes(operation), true, operation);
    assert.equal(directOperations.has(operation), true, operation);
  }
  assert.deepEqual(
    publicActions.filter(operation => !directOperations.has(operation)),
    []
  );
  const unrendered = publicActions.filter(operation => !renderedOperations.has(operation)).sort();
  assert.deepEqual(unrendered.filter(operation => !COVERED_ONLY_BEFORE_REMOVAL.includes(operation)), [],
    "an action is covered by a chart that keeps its effect, not by a call on a resource removed later");
  assert.deepEqual(COVERED_ONLY_BEFORE_REMOVAL.filter(operation => !unrendered.includes(operation)), [],
    "these actions are now covered by a chart that keeps them: remove them from COVERED_ONLY_BEFORE_REMOVAL");
});

test("retains direct action effects in final semantic and graphic state", () => {
  const resourceOwners = programTraceOwners(buildLifecycleRecipe("action-direct-data-resources"))
    .filter(owner => owner.semanticSpec.layers.some(layer => layer.id === "resourcePoints"));
  assert.equal(resourceOwners.length, 1, "prepared resource assertions require one explicit resource panel");
  const [resources] = resourceOwners;
  const note = semanticResource(resources, "layers", "resourceNote");
  assert.deepEqual(note.annotationAnchor, { space: "screen", x: 20, y: 20 });
  assert.equal(resources.graphicSpec.objects.resourceNote.items[0].properties.x, 24);
  const winding = semanticResource(resources, "resources", "directGeoWinding");
  assert.equal(winding.options.polygonWinding, "right-hand");
  assert.equal(winding.revision, 1);
  assert.deepEqual(resources.trace.children.filter(node =>
    (node.op === "createGeometryData" && node.args.id === winding.id) ||
    (node.op === "editGeometryData" && node.args.target === winding.id))
    .map(node => [node.op, node.args.polygonWinding]), [
    ["createGeometryData", "left-hand"], ["editGeometryData", "right-hand"]
  ]);
  const preparedSource = semanticResource(resources, "datasets", "unusedPreparedLifecycleSource");
  assert.deepEqual(preparedSource.values, [{ fixture: "prepared-source", value: 1 }]);
  assert.equal(preparedSource.sourceReceipt.sourceId, preparedSource.id);
  const sourceBinding = semanticResource(resources, "resources", preparedSource.id);
  assert.equal(sourceBinding.kind, "data-source");
  assert.equal(sourceBinding.result.data.id, preparedSource.id);
  const preparedActions = resources.trace.children.filter(node => node.op === "applyDataUpdate");
  assert.equal(preparedActions.length, 1);
  assert.equal(preparedActions[0], resources.trace.children[0]);
  assert.deepEqual(preparedActions[0].args, {
    prepared: { kind: "data-update", request: {
      kind: "create", id: "unusedPreparedLifecycleSource", sourceKind: "inline"
    } },
    requestToken: "lifecycle-source"
  });
  assert.deepEqual(preparedActions[0].children.filter(node => node.op === "createData")
    .map(node => node.args), [{ id: preparedSource.id, valuesCount: 1 }]);
  assert.equal(resources.semanticSpec.layers.find(layer => layer.id === "resourcePoints").data,
    "directSource", "the prepared fixture must not replace the chart's source rows");
  assert.equal(resources.graphicSpec.objects.canvas.properties.width, 920);
  assert.equal(resources.graphicSpec.objects.canvas.properties.background, "#ffffff");
  const pivot = currentDerivedDataset(resources, "pivot", "editPivot");
  assert.deepEqual(pivot.values, [{ group: "a", c1: 1, c2: 2 }, { group: "b", c1: 3, c2: 4 }]);
  assert.equal(pivot.transform[0].op, "mean");
  assert.deepEqual(pivot.transform[0].groupBy, ["group"]);
  const statistics = currentDerivedDataset(resources, "regressionStatistics", "editStatistics");
  assert.equal(statistics.source, "statisticsAlternateFit");
  assert.deepEqual(statistics.values, [{ count: 4, intercept: 0, slope: 1, rSquared: 1 }]);
  assert.ok(semanticResource(resources, "datasets", "directDensity").values.length > 0);
  assert.ok(semanticResource(resources, "datasets", "directBins").values.length > 0);
  assert.equal(
    semanticResource(resources, "datasets", "declaredFilter").transform[0].type,
    "filter"
  );
  assert.deepEqual(
    semanticResource(resources, "scales", "manualScale").range,
    [150, 800]
  );
  assert.deepEqual(
    currentDerivedDataset(resources, "computed", "editComputed")
      .values.map(row => row.computed),
    [2, 3, 4, 5]
  );
  const parameter = resources.semanticSpec.resources.find(resource =>
    resource.kind === "parameter" && resource.id === "computedOffset"
  );
  assert.equal(parameter.result.value, 2);
  assert.equal(parameter.revision, 1);
  assert.equal(resources.semanticSpec.resources.some(resource =>
    resource.kind === "parameter" && resource.id === "unusedLifecycleParameter"
  ), false);
  const parameterFiltered = currentDerivedDataset(resources, "filter", "parameterFiltered");
  assert.deepEqual(parameterFiltered.values.map(row => row.x), [3, 4]);
  assert.equal(parameterFiltered.transform[0].where.version, 2);
  assert.deepEqual(parameterFiltered.transform[0].parameterInputs,
    [{ kind: "parameter", id: "computedOffset", revision: 1 }]);
  const parameterComputed = currentDerivedDataset(resources, "computed", "parameterComputed");
  assert.deepEqual(parameterComputed.values.map(row => row.adjusted), [3, 4, 5, 6]);
  assert.equal(parameterComputed.transform[0].expression.version, 2);
  assert.deepEqual(parameterComputed.transform[0].parameterInputs,
    [{ kind: "parameter", id: "computedOffset", revision: 1 }]);
  assert.deepEqual(
    currentDerivedDataset(resources, "filter", "editFiltered")
      .values.map(row => row.group),
    ["b", "b"]
  );
  assert.deepEqual(
    currentDerivedDataset(resources, "fold", "editFold")
      .transform[0].fields,
    ["a"]
  );
  assert.equal(
    currentDerivedDataset(resources, "summary", "editSummary")
      .values[0].summaryValue,
    10
  );
  assert.deepEqual(
    currentDerivedDataset(resources, "bin", "editBin")
      .transform[0].resolved.boundaries,
    [0, 3, 4]
  );
  assert.equal(
    currentDerivedDataset(resources, "timeUnit", "editTime")
      .transform[0].unit,
    "month"
  );
  assert.equal(
    currentDerivedDataset(resources, "window", "editWindow")
      .transform[0].operations[0].op,
    "rank"
  );
  assert.equal(
    currentDerivedDataset(resources, "density", "editDensity")
      .transform[0].steps,
    10
  );
  assert.equal(
    currentDerivedDataset(resources, "stack", "editStack")
      .transform[0].mode,
    "fill"
  );
  assert.equal(
    currentDerivedDataset(resources, "regression", "editRegression")
      .transform[0].method,
    "polynomial"
  );
  assert.deepEqual(
    currentDerivedDataset(resources, "interval", "editInterval")
      .transform[0],
    {
      type: "interval",
      field: "value",
      groupBy: [],
      center: "median",
      extent: "iqr",
      as: {
        center: "__editInterval_center",
        lower: "__editInterval_lower",
        upper: "__editInterval_upper"
      }
    }
  );
  assert.equal(
    currentDerivedDataset(resources, "ecdf", "editECDF")
      .transform[0].missing,
    "error"
  );
  assert.deepEqual(
    currentDerivedDataset(resources, "normalize", "editNormalized")
      .values.map(row => row.normalized),
    [0, 1 / 3, 2 / 3, 1]
  );
  assert.deepEqual(
    currentDerivedDataset(resources, "complete", "editComplete")
      .values.filter(row => row.category === "c3").map(row => row.group),
    ["a", "b"]
  );
  assert.deepEqual(
    currentDerivedDataset(resources, "impute", "editImputed")
      .values.map(row => row.missing),
    [1, 2, 1, 4]
  );
  assertRenderedItems(resources, "resourcePoints");

  const appearance = buildLifecycleRecipe("action-direct-point-text");
  const conditional = semanticResource(appearance, "layers", "conditionalPoints");
  assert.deepEqual(Object.keys(conditional.conditionals).sort(),
    ["angle", "color", "opacity", "shape", "size", "stroke", "strokeWidth"]);
  assert.deepEqual(assertRenderedItems(appearance, "conditionalPoints").map(item => item.properties.opacity), [1, 0]);
  const points = assertRenderedItems(appearance, "appearancePoints");
  assert.ok(points.every(item => item.properties.radius === 3));
  assert.ok(points.every(item => item.properties.opacity >= 0.2));
  assert.ok(points.every(item => item.properties.opacity <= 0.9));
  assert.deepEqual(semanticResource(appearance, "scales", "stroke").range, {
    palette: "set1"
  });
  assert.equal(assertRenderedItems(appearance, "selectedAppearanceLabels").length, 2);
  assert.equal(appearance.graphicSpec.objects.removableAppearanceLabels, undefined);
  const labels = assertRenderedItems(appearance, "appearanceLabels");
  assert.ok(labels.every(item => item.properties.fill === "#111827"));
  assert.ok(labels.every(item => item.properties.fontSize === 10));
  assert.ok(labels.every(item => item.properties.fontWeight === 700));

  const ranges = buildLifecycleRecipe("action-direct-ranged-marks");
  const ruleLayer = semanticResource(ranges, "layers", "directRules");
  assert.deepEqual(ruleLayer.conditionals.strokeDash.conditions[0].value, { value: [3, 2] });
  assert.deepEqual(ruleLayer.conditionals.strokeDash.otherwise, { value: [1, 1] });
  assert.deepEqual(
    Object.keys(ruleLayer.encoding).sort(),
    ["strokeWidth", "x", "x2", "y", "y2"]
  );
  assert.ok(assertRenderedItems(ranges, "directRules").every(item =>
    item.properties.stroke === "#be123c" && item.properties.opacity === 0.55
  ));
  assert.ok(assertRenderedItems(ranges, "directRects").every(item =>
    item.properties.fill === "#93c5fd" && item.properties.opacity === 0.18
  ));
  assertRenderedItems(ranges, "directBands");
  assert.ok(semanticResource(ranges, "layers", "directBands").encoding.x2);

  const horizontalBars = buildLifecycleRecipe("action-direct-bar-offsets");
  assert.ok(semanticResource(horizontalBars, "layers", "offsetBars").encoding.yOffset);
  assert.equal(semanticResource(horizontalBars, "scales", "yOffset").paddingInner, 0.04);
  assert.ok(assertRenderedItems(horizontalBars, "offsetBars").every(item =>
    item.properties.opacity === 0.8 && item.properties.stroke === "#334155"
  ));
  const verticalBars = buildLifecycleRecipe("action-direct-bar-offsets", {
    orientation: "vertical"
  });
  assert.ok(semanticResource(verticalBars, "layers", "offsetBars").encoding.xOffset);
  assert.equal(semanticResource(verticalBars, "scales", "xOffset").paddingInner, 0.04);
  assertRenderedItems(verticalBars, "offsetBars");

  const histogram = buildLifecycleRecipe("action-direct-histogram");
  assert.deepEqual(
    semanticResource(histogram, "layers", "directHistogram").encoding.x.bin,
    { maxBins: 5 }
  );
  assert.ok(assertRenderedItems(histogram, "directHistogram").every(item =>
    item.properties.fill === "#0ea5e9" && item.properties.opacity === 0.82
  ));

  const parallel = buildLifecycleRecipe("action-direct-parallel");
  assert.equal(
    semanticResource(parallel, "coordinates", "parallelDirect").type,
    "parallel"
  );
  assert.deepEqual(
    semanticResource(parallel, "coordinates", "parallelDirect").aspect,
    { mode: "frame", ratio: 1, alignX: "center", alignY: "center" }
  );
  assert.equal(
    semanticResource(parallel, "layers", "parallelLines").encoding.parallel.dimensions.length,
    4
  );
  assert.equal(
    semanticResource(parallel, "scales", "parallelLines-parallel-1").reverse,
    true
  );
  assertRenderedItems(parallel, "parallelLines");

  const regression = buildLifecycleRecipe("action-direct-regression-components");
  assert.equal(
    semanticResource(regression, "datasets", "componentFit").transform[0].type,
    "regression"
  );
  assertRenderedItems(regression, "directRegressionBand");
  assertRenderedItems(regression, "directRegressionLine");

  const aggregateGuides = buildLifecycleRecipe("action-direct-guide-aggregates");
  assert.equal(
    renderedObject(aggregateGuides, "xAxisLine").properties.strokeWidth,
    1.5
  );
  assertRenderedItems(aggregateGuides, "xAxisTicks");
  assertRenderedItems(aggregateGuides, "yAxisLabels");
  assertRenderedItems(aggregateGuides, "horizontalGridLines");
  assertRenderedItems(aggregateGuides, "colorLegendSymbols");
  renderedObject(aggregateGuides, "colorLegendTitle");

  const axisFacades = buildLifecycleRecipe("action-direct-axis-facades");
  for (const id of [
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "horizontalGridLines", "verticalGridLines"
  ]) renderedObject(axisFacades, id);

  const axisLeaves = buildLifecycleRecipe("action-direct-axis-parts");
  for (const id of [
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle"
  ]) renderedObject(axisLeaves, id);
  const axisGroups = buildLifecycleRecipe("action-direct-axis-parts", {
    mode: "groups"
  });
  for (const id of ["xAxisTicks", "xAxisLabels", "yAxisTicks", "yAxisLabels"]) {
    assertRenderedItems(axisGroups, id);
  }

  const polarComposition = buildLifecycleRecipe("action-direct-polar-parts");
  const polar = polarComposition.children.polar;
  assert.ok(polar, "polar assertions require the explicit polar panel");
  assert.equal(renderedObject(polar, "thetaAxisLine").properties.strokeWidth, 2);
  for (const id of [
    "thetaAxisTicks", "thetaAxisLabels", "thetaAxisTitle",
    "radialAxisLine", "radialAxisTicks", "radialAxisLabels", "radialAxisTitle",
    "thetaGridLines", "radialGridCircles"
  ]) renderedObject(polar, id);
});
