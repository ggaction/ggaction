import { chart } from "../src/index.js";
import { getErrorDetails } from "../src/diagnostics.js";
import { PLOT_KINDS } from "../src/actions/charts/plotKinds.js";
import { isPlotCreator } from "../src/actions/charts/plotRecord.js";
import { SCALE_OPTION_UNITS } from "../src/grammar/scales/types.js";

const ROLE_ORDER = Object.freeze(["H0", "H1", "H2", "H3", "H4"]);
// One meaning per tag; the reference prints it beside every tag it assigns.
export const AUTHORING_ROLE_MEANINGS = Object.freeze({
  H0: "complete chart or composed structure",
  H1: "statistical or composite task",
  H2: "new data, mark, encoding, scale, or coordinate part",
  H3: "Canvas, presentation, guide, or change to an existing part",
  H4: "extension primitive"
});

const analysisChartNames = new Set([
  "createTablePlot",
  "createTrailPlot",
  "createWaterfallPlot",
  "createOHLCPlot",
  "createPyramidPlot",
  "createCalendarPlot",
  "createDotPlot",
  "createLollipopPlot",
  "createDumbbellPlot",
  "createECDFPlot",
  "createIntervalPlot",
  "createRegressionPlot",
  "createRaincloudPlot",
  "createHistogram",
  "createDensityPlot",
  "createHorizonPlot",
  "createTreePlot",
  "createGraphPlot",
  "createPartitionPlot",
  "createTreemapPlot"
]);
const analysisChartEditorNames = new Set([
  "editTablePlot",
  "editTrailPlot",
  "editPyramidPlot",
  "editCalendarPlot",
  "editEndpointPlot",
  "editECDFPlot",
  "editRadarPlot",
  "editRaincloudPlot",
  "editTreePlot",
  "editGraphPlot",
  "editPartitionPlot",
  "editTreemapPlot"
]);

const h0CompositionNames = new Set(["facet", "facetGrid", "repeatCharts", "createAdjacentPlot", "createLayerPlot"]);
const coreH3Names = new Set([
  "editGeoJoinData",
  "editGeoLODData",
  "editProjection",
  "navigateProjection",
  "editGeometryData",
  "editEdgeRoute", "applyGraphEdgeRoutesUpdate",
  "editContourData", "editInferredGraphData", "editFlowData", "editGraphData", "applyDataUpdate", "createImageResource", "replaceImageResource", "createFontResource", "replaceFontResource", "removeResource",
  "applyTextMetrics",
  "removeTextMetrics",
  "reviseData",
  "editParameter",
  "removeParameter",
  "createCanvas",
  "editCanvas",
  "fitCanvas",
  "applyTheme",
  "removeTheme"
]);
const analyticMarkNames = new Set([
  "createOverlay",
  "createStatisticalReference",
  "createReferenceLine",
  "createReferenceBand",
  "createMarkLabels",
  "createAnnotation"
]);

const explicitFacadeEditors = Object.freeze({
  createLayerPlot: ["encodeColor", "encodeOpacity", "removeMark"],
  createAdjacentPlot: ["editCompositionLayout", "editCompositionScales", "replaceCompositionChild"],
  createOverlay: ["editOverlay", "editLineMark", "editPointMark"],
  createDotPlot: ["editEndpointPlot"],
  createLollipopPlot: ["editEndpointPlot"],
  createDumbbellPlot: ["editEndpointPlot"],
  createECDFPlot: ["editECDFPlot"],
  createRaincloudPlot: ["editRaincloudPlot"],
  createRadarPlot: ["editRadarPlot"],
  facet: ["editFacetSource", "editFacetHeaders", "editFacetScales", "editFacetGuides", "editCompositionLayout", "removeFacet"],
  facetGrid: ["editFacetSource", "editFacetHeaders", "editFacetScales", "editFacetGuides", "editCompositionLayout", "removeFacet"],
  repeatCharts: ["editFacetSource", "editFacetHeaders", "editFacetScales", "editFacetGuides", "editCompositionLayout", "removeFacet"]
});

const explicitLifecycleEditors = Object.freeze({
  createGeoShapeMark: ["editGeoShapeMark", "removeMark"],
  editGeoShapeMark: ["editGeoShapeMark", "removeMark"],
  createGeoPointMark: ["editGeoPointMark", "removeMark"],
  editGeoPointMark: ["editGeoPointMark", "removeMark"],
  createGeoLineMark: ["editGeoLineMark", "removeMark"],
  editGeoLineMark: ["editGeoLineMark", "removeMark"],
  createGeoAnnotation: ["editGeoAnnotation", "removeMark"],
  editGeoAnnotation: ["editGeoAnnotation", "removeMark"],
  createGraticule: ["editGraticule", "removeMark"],
  editGraticule: ["editGraticule", "removeMark"],
  createProjection: ["editProjection", "removeResource"],
  editProjection: ["editProjection", "removeResource"],
  navigateProjection: ["editProjection", "navigateProjection"],
  createGeometryData: ["editGeometryData", "removeResource"],
  editGeometryData: ["editGeometryData", "removeResource"],
  createGeoLODData: ["editGeoLODData", "removeResource"],
  editGeoLODData: ["editGeoLODData", "removeResource"],
  createGeoRouteData: ["editGeoRouteData", "removeResource"],
  editGeoRouteData: ["editGeoRouteData", "removeResource"],
  createGeoJoinData: ["editGeoJoinData", "removeResource"],
  editGeoJoinData: ["editGeoJoinData", "removeResource"],
  bundleGraphEdges: ["editEdgeRoute", "removeResource"],
  editEdgeRoute: ["editEdgeRoute", "removeResource"],
  applyGraphEdgeRoutesUpdate: ["applyGraphEdgeRoutesUpdate", "editEdgeRoute", "removeResource"],
  createCalendarLayout: ["editLayout", "removeResource"],
  createTablePlot: ["editTablePlot", "removeMark"],
  createTrailPlot: ["editTrailPlot", "removeMark"],
  createWaterfallPlot: ["editWaterfallPlot", "removeMark"],
  createOHLCPlot: ["editOHLCPlot", "removeMark"],
  createPyramidPlot: ["editPyramidPlot", "removeMark"],
  editPyramidPlot: ["editPyramidPlot", "removeMark"],
  createCalendarPlot: ["editCalendarPlot", "removeMark"],
  editCalendarPlot: ["editCalendarPlot", "removeMark"],
  createContourData: ["editContourData", "removeResource"],
  createDensityContourData: ["editContourData", "removeResource"],
  editContourData: ["editContourData", "removeResource"],
  createContourMark: ["editContourMark", "removeMark"],
  editContourMark: ["editContourMark", "removeMark"],
  createInferredGraphData: ["editInferredGraphData", "removeResource"],
  editInferredGraphData: ["editInferredGraphData", "removeResource"],
  createFlowData: ["editFlowData", "removeResource"],
  editFlowData: ["editFlowData", "removeResource"],
  layoutFlow: ["editLayout", "removeResource"],
  createFlowNodes: ["editFlowNodes", "removeMark"],
  editFlowNodes: ["editFlowNodes", "removeMark"],
  createFlowLinks: ["editFlowLinks", "removeMark"],
  editFlowLinks: ["editFlowLinks", "removeMark"],

  createHierarchyData: ["editHierarchyData", "removeResource"],
  editHierarchyData: ["editHierarchyData", "removeResource"],
  layoutHierarchy: ["editLayout", "removeResource"],
  layoutGraph: ["editLayout", "removeResource"],
  editLayout: ["editLayout", "removeResource"],
  removeResource: ["removeResource"],
  createTreePlot: ["editTreePlot", "removeMark"],
  createGraphPlot: ["editGraphPlot", "removeMark"],
  editGraphPlot: ["editGraphPlot", "removeMark"],
  editTreePlot: ["editTreePlot", "removeMark"],
  createPartitionPlot: ["editPartitionPlot", "removeMark"],
  editPartitionPlot: ["editPartitionPlot", "removeMark"],
  createTreemapPlot: ["editTreemapPlot", "removeMark"],
  editTreemapPlot: ["editTreemapPlot", "removeMark"],
  applyDataUpdate: ["applyDataUpdate", "reviseData", "removeData"],
  createImageResource: ["replaceImageResource", "removeResource"],
  replaceImageResource: ["replaceImageResource"],
  createFontResource: ["replaceFontResource", "removeResource"],
  replaceFontResource: ["replaceFontResource"],
  createImageMark: ["editImageMark", "removeMark"],
  applyTheme: ["applyTheme", "removeTheme"],
  removeTheme: ["applyTheme"],
  bindMarkData: ["bindMarkData"],
  filterData: ["editFilteredData"],
  layoutLabels: ["layoutLabels", "removeLabelLayout"],
  jitterPoints: ["jitterPoints", "removeJitter"],
  packPoints: ["packPoints", "removePointPacking"],
  filterMarks: ["removeMarkFilter"],
  setMarkVisibility: ["setMarkVisibility", "removeMarkVisibility"],
  createMarkLabels: ["editMarkLabelSelection", "editMarkLabelPlacement", "removeMarkLabels"],
  editMarkLabelSelection: ["editMarkLabelSelection", "editMarkLabelPlacement", "removeMarkLabels"],
  editMarkLabelPlacement: ["editMarkLabelPlacement", "removeMarkLabels"],
  selectMarks: ["editMarkSelection", "removeMarkSelection"],
  editMarkSelection: ["editMarkSelection", "removeMarkSelection"],
  highlightMarks: ["removeMarkHighlight"],
  encodePointRadius: ["removePointRadius"],
  encodePathOrder: ["removePathOrder"],
  switchCategoryMark: ["switchCategoryMark", "removeMark"],
  changeAggregate: ["changeAggregate", "editPlot", "removeMark"],
  changeOrientation: ["changeOrientation", "editPlot", "removeMark"],
  editPlot: ["editPlot", "switchMark", "removeMark"],
  switchMark: ["switchMark", "editPlot", "removeMark"],
  orderCategories: ["removeCategoryOrder"],
  createRegression: ["editRegression", "removeRegression"],
  editRegression: ["editRegression", "removeRegression"],
  editEndpointPlot: ["editEndpointPlot"],
  editECDFPlot: ["editECDFPlot"],
  editRadarPlot: ["editRadarPlot"],
  editRaincloudPlot: ["editRaincloudPlot"]
});

const selectorInputs = new Set([
  "target",
  "data",
  "source",
  "coordinate",
  "scale",
  "xScale",
  "yScale",
  "selection",
  "parent",
  "before",
  "after"
]);
const explicitSelectorActions = new Set([
  "editMarkLabelSelection",
  "editMarkLabelPlacement",
  "removeMarkLabels"
]);

const logicalPixelNames = new Set([
  "width",
  "height",
  "margin",
  "padding",
  "minPlotWidth",
  "minPlotHeight",
  "strokeWidth",
  "lineWidth",
  "fontSize",
  "offset",
  "rowPadding",
  "titlePadding",
  "alongOffset",
  "maxWidth",
  "lineHeight",
  "capSize",
  "length",
  "radius"
]);

const countNames = new Set(["count", "columns", "bands", "steps", "maxBins", "precision"]);
const emptyResultActions = new Set([
  "createGeoAnnotation", "editGeoAnnotation",
  "createGeoLODData", "editGeoLODData",
  "createGeoJoinData", "editGeoJoinData",
  "createGeoRouteData", "editGeoRouteData",
  "createGeometryData", "editGeometryData",
  "bundleGraphEdges", "editEdgeRoute", "applyGraphEdgeRoutesUpdate",
  "createCalendarLayout", "createCalendarPlot", "editCalendarPlot",
  "createContourData", "createDensityContourData", "editContourData", "createContourMark", "editContourMark",
  "createFlowData", "editFlowData", "layoutFlow", "createFlowNodes", "editFlowNodes", "createFlowLinks", "editFlowLinks",
  "layoutGraph",
  "createGraphData",
  "createInferredGraphData",
  "editGraphData",
  "filterData",
  "filterMarks",
  "setMarkVisibility",
  "createLookupData",
  "createFlattenData",
  "createData",
  "createPointMark",
  "createTickMark",
  "createLineMark",
  "createBarMark",
  "createAreaMark",
  "createArcMark",
  "createRectMark",
  "createRuleMark",
  "createTextMark",
  "encodeDx",
  "encodeDy"
]);

function unique(values) {
  return [...new Set(values)];
}

function operation(name) {
  return name === "facet" || name === "facetGrid" || name === "repeatCharts"
    ? "compose"
    : name.match(/^[a-z]+/)?.[0] ?? "";
}

// Options an ordinary request never states: each is a value another call hands
// over, or a policy whose default is what a chart author wants. Cards mark
// them `advanced`; describeAction lists them only when the call states one.
export const ADVANCED_OPTIONS = Object.freeze({
  prepared: "the result of the matching prepare* function",
  requestToken: "the token the matching prepare* call was given",
  dependents: "what happens to data and marks derived from the edited dataset (default: recompute)",
  sourceBinding: "whether the regression refits when its points change (default from the stated options)",
  population: "which rows a statistic reads (default: the bound data)",
  scaleDomain: "which rows a hidden category keeps in the scale domain"
});

export function authoringRoles(action) {
  if (action.layer === "primitive") return ["H4"];
  const roles = [];
  if (action.domain === "charts") {
    if (action.name.startsWith("create")) roles.push("H0");
    if (analysisChartNames.has(action.name) || analysisChartEditorNames.has(action.name)) roles.push("H1");
    if (action.name.startsWith("edit") || ["switchCategoryMark", "switchMark", "changeAggregate", "changeOrientation"].includes(action.name)) roles.push("H3");
  } else if (action.domain === "composition") {
    roles.push(h0CompositionNames.has(action.name) ? "H0" : "H3");
  } else if (action.domain === "statistics") {
    roles.push("H1");
    if (action.name.startsWith("create") && action.name.endsWith("Plot")) roles.unshift("H0");
    if (action.name.startsWith("edit") || action.name.startsWith("remove")) roles.push("H3");
  } else if (action.domain === "marks") {
    if (analyticMarkNames.has(action.name)) roles.push("H1");
    roles.push(action.name.startsWith("create") ? "H2" : "H3");
  } else if (action.domain === "encodings") {
    roles.push("H2");
    if (action.name.startsWith("edit") || action.name.startsWith("remove")) roles.push("H3");
  } else if (action.domain === "core") {
    // A change to an existing part is H3 in every domain; creating a part is H2.
    roles.push(coreH3Names.has(action.name) || /^(?:edit|remove|revise|apply|replace|navigate|fit)[A-Z]/.test(action.name) ? "H3" : "H2");
  } else if (["axes", "grid", "legend_and_title", "mark-selection"].includes(action.domain)) {
    roles.push("H3");
  } else {
    throw new Error(`Authoring role classification is missing for ${action.name}.`);
  }
  return ROLE_ORDER.filter(role => roles.includes(role));
}

function referencedUpdateActions(action, actionNames) {
  return [...action.update.matchAll(/`([A-Za-z][A-Za-z0-9]*)`/g)]
    .map(match => match[1])
    .filter(name => actionNames.has(name));
}

const redrawablePlotCreators = new Set(Object.values(PLOT_KINDS).map(kind => kind.action));

// The library's own rules, not a list kept here: every plot creator leaves a
// record that editPlot revises, and a plot whose kind is in the kind registry
// can be redrawn as another kind by switchMark.
function plotEditors(name) {
  if (!isPlotCreator(name)) return [];
  // removeMark({ target }) removes a plot with every part and dataset it made.
  return redrawablePlotCreators.has(name) ? ["editPlot", "switchMark", "removeMark"] : ["editPlot", "removeMark"];
}

export function editableVia(action, actionNames) {
  // A plot with a lifecycle of its own keeps the editors that lifecycle names.
  if (explicitLifecycleEditors[action.name]) return explicitLifecycleEditors[action.name];
  return unique([...plotEditors(action.name), ...kindEditors(action, actionNames)]);
}

// Refusals of the two actions that revise any plot, each with the recovery its
// structured details name. Read them with getErrorDetails(error).
const revisionErrors = Object.freeze({
  editPlot: [
    {
      error: 'code "incompatible-resource", reason "no-such-role" or "single-orientation": the plot kind does not take the option at details.optionPath.',
      fix: "Drop that option, or use an option of the action that created the plot."
    },
    {
      error: 'code "missing-resource": the chart has no plot, or target names none.',
      fix: "Call the action in details.use to create a plot, or pass a target from details.candidates."
    }
  ],
  switchMark: [
    {
      error: 'code "invalid-option" at details.optionPath "to": the kind is not one switchMark draws.',
      fix: "Use a kind from details.candidates."
    },
    {
      error: 'reason "not-a-total": the new kind shows parts of a whole and the current statistic does not add up.',
      fix: 'Repeat the call with aggregate from details.candidates, for example switchMark({ to: "pie", aggregate: "sum" }).'
    }
  ]
});

// The refusals an action gives when it is called the way a first attempt is
// written: on a chart with only Canvas and data, on a bar chart, and with an
// option it does not take. Each is read from the action itself, with the
// structured way on its details carry. Two at most, those with a way on first.
const probeRows = Object.freeze([{ c: "a", g: "x", v: 1, u: 2 }, { c: "b", g: "y", v: 3, u: 4 }]);
let probeCharts;
function observedRefusals(name) {
  probeCharts ??= (() => {
    const empty = chart().createCanvas().createData({ id: "d", values: probeRows });
    return [empty, empty.createBarPlot({ id: "bars", x: "c", y: "v" })];
  })();
  const seen = new Map();
  for (const [program, options] of [[probeCharts[0], {}], [probeCharts[1], {}], [probeCharts[1], { unknownOption: 1 }]]) {
    if (typeof program[name] !== "function") return [];
    let details;
    try { program[name](options); continue; } catch (error) {
      details = { ...getErrorDetails(error), message: String(error?.message ?? "").split(/(?<=[.:])\s/u)[0].slice(0, 110) };
    }
    if (details?.reason === undefined || details.code === "action-failed" || details.code === "unsupported-request") continue;
    const key = `${details.code}/${details.reason}`;
    if (seen.has(key)) continue;
    seen.set(key, details);
  }
  const ranked = [...seen.values()].sort((left, right) =>
    Number(right.use !== undefined) - Number(left.use !== undefined) ||
    Number(left.reason === "unknown-option") - Number(right.reason === "unknown-option"));
  return ranked.slice(0, 2).map(details => ({
    error: `code "${details.code}", reason "${details.reason}"${details.optionPath === undefined ? "" : ` at "${details.optionPath}"`}${
      details.operation !== undefined && details.operation !== name ? ` (from ${details.operation})` : ""}: ${details.message}`.slice(0, 220),
    fix: (details.use !== undefined ? `Call details.use (${details.use})${details.candidates?.length ? " on one of details.candidates" : ""}.`
      : details.candidates?.length ? `Pass one of details.candidates (${details.candidates.slice(0, 4).join(", ")}${details.candidates.length > 4 ? ", ..." : ""}).`
        : details.expected !== undefined ? `Pass ${typeof details.expected === "string" ? details.expected : "a value in details.expected"}.`
          : "State the option details.optionPath names, or the resource the action needs first.").slice(0, 220)
  }));
}

export function recoveryErrors(action) {
  return revisionErrors[action.name] ?? observedRefusals(action.name);
}

function kindEditors(action, actionNames) {
  if (explicitFacadeEditors[action.name]) return explicitFacadeEditors[action.name];
  if (action.domain === "charts") return [];
  const candidates = [];
  if (action.name.startsWith("edit")) candidates.push(action.name);
  if (action.name.startsWith("create")) {
    const conventional = `edit${action.name.slice("create".length)}`;
    if (actionNames.has(conventional)) candidates.push(conventional);
  }
  // What a create or edit action makes is taken away by the remove action of
  // the same name (createLegend, editLegend, removeLegend).
  const made = /^(?:create|edit)([A-Z][A-Za-z0-9]*)$/.exec(action.name)?.[1];
  if (made !== undefined && actionNames.has(`remove${made}`)) candidates.push(`remove${made}`);
  candidates.push(...referencedUpdateActions(action, actionNames));
  if (action.domain === "encodings" && action.name.startsWith("encode") && actionNames.has("removeEncoding")) {
    candidates.push("removeEncoding");
  }
  return unique(candidates);
}

export function supportedEntryPoints(action, basicActionNames) {
  return basicActionNames.has(action.name) ? ["default", "basic"] : ["default"];
}

function includesNumber(type) {
  return /(?:^|[^A-Za-z])number(?:$|[^A-Za-z])/.test(type);
}

export function optionUnits(action, options) {
  const units = [];
  if (["createProjection", "editProjection"].includes(action.name)) {
    for (const option of options) {
      if (option.name.endsWith("Deg")) units.push({ path: option.name, unit: "degree" });
      if (option.name.endsWith("Px")) units.push({ path: option.name, unit: "logical-pixel" });
    }
    for (const key of ["width", "height", "padding", "pointScale"]) units.push({ path: `fit.${key}`, unit: "logical-pixel" });
  }
  if (["createMarkLabels", "editMarkLabelPlacement"].includes(action.name)) {
    units.push(
      { path: "placement.gap", unit: "logical-pixel" },
      { path: "placement.leader.strokeWidth", unit: "logical-pixel" }
    );
  }
  for (const option of options) {
    let unit;
    if (/^(create|edit).*Scale$/.test(action.name) &&
        Object.hasOwn(SCALE_OPTION_UNITS, option.name) && includesNumber(option.type)) {
      unit = SCALE_OPTION_UNITS[option.name];
    } else if (["encodeDx", "encodeDy"].includes(action.name) && option.name === "value") unit = "logical-pixel";
    else if (option.name === "temporalUnit") unit = "temporal-input";
    else if (action.name === "createTimeUnitData" && option.name === "unit") unit = "calendar-unit";
    else if (option.name === "rotation" && option.type.includes("RotationInput")) unit = "angle";
    else if (option.name === "offset" && option.type.includes("AxisTitleOffset")) {
      unit = "logical-pixel";
      units.push({ path: "offset.gap", unit: "logical-pixel" });
    }
    else if ((option.name === "angle" || option.name === "padAngle") && includesNumber(option.type)) unit = "degree";
    else if (option.name === "innerRadius" && (includesNumber(option.type) || option.type.includes("ArcInnerRadius"))) {
      unit = "ratio";
      if (option.type.includes("ArcInnerRadius")) units.push({ path: "innerRadius.value", unit: "logical-pixel" });
    } else if (option.name === "arc" && option.type.includes("ArcInnerRadius")) {
      units.push({ path: "arc.innerRadius", unit: "ratio" },
        { path: "arc.innerRadius.value", unit: "logical-pixel" });
    }
    else if (["createBoxPlot", "editBoxPlot", "createGradientPlot", "editGradientPlot"].includes(action.name) && option.name === "width") {
      unit = "band-fraction";
    } else if (action.name === "createBarPlot" && option.name === "width") {
      units.push({ path: option.name, unit: "logical-pixel" });
      unit = "band-fraction";
    } else if (["paddingInner", "paddingOuter"].includes(option.name) && includesNumber(option.type)) unit = "band-fraction";
    else if (option.name === "opacity" && includesNumber(option.type)) unit = "probability";
    else if (option.name === "bandwidth" && includesNumber(option.type)) unit = "data-value";
    else if ((countNames.has(option.name) || (action.name === "createGraphics" && option.name === "length")) && includesNumber(option.type)) unit = "count";
    else if (logicalPixelNames.has(option.name) && includesNumber(option.type)) {
      unit = "logical-pixel";
    }
    if (unit) units.push({ path: option.name, unit });
  }
  return action.name === "createTimeUnitData"
    ? units.sort((left, right) => left.path === "unit" ? -1 : right.path === "unit" ? 1 : 0)
    : units;
}

export function optionInference(action, options) {
  const inference = [];
  for (const option of options) {
    if (["parent", "before", "after"].includes(option.name)) {
      inference.push({ input: option.name, strategy: "explicit" });
    } else if (selectorInputs.has(option.name)) {
      inference.push({
        input: option.name,
        strategy: option.required || explicitSelectorActions.has(action.name)
          ? "explicit"
          : "explicit-current-unique-or-error"
      });
    }
    if (option.type.includes('"auto"')) {
      inference.push({ input: option.name, strategy: "documented-auto" });
    }
  }
  if (
    ["create", "compose"].includes(operation(action.name)) &&
    options.some(option => !option.required && !selectorInputs.has(option.name))
  ) {
    inference.push({ input: "omitted optional options", strategy: "documented-default" });
  }
  return unique(inference.map(entry => JSON.stringify(entry))).map(JSON.parse);
}

export function completionRequirements(action, prerequisites) {
  let state = "contextual";
  if (action.layer === "primitive") state = "not-applicable";
  else if (["createBoxPlot", "createGradientPlot"].includes(action.name)) state = "deferred";
  else if (authoringRoles(action).includes("H0")) state = "complete";
  return {
    state,
    requires: state === "not-applicable" ? [] : prerequisites,
    allowsEmpty: emptyResultActions.has(action.name)
  };
}
