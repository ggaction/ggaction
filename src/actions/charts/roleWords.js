import { currentDataId } from "../../selectors/datasets.js";
import { registerActionArgumentReader } from "../../core/action.js";
import { annotateError, getErrorDetails, restateErrorDetails, unavailableField } from "../../core/diagnostics.js";
import { callText, useDetails, workingCall } from "../../core/suggestion.js";
import { isPlainObject } from "../../core/immutable.js";
import { validateAggregate, validateAggregateFieldType } from "../../grammar/aggregate.js";
import { columnsOfType, fieldTypeOf, fieldTypeRefused } from "./fieldFit.js";
import { inferFieldTypeOfValues } from "../../grammar/scales/fields.js";
import { findDataset } from "../../selectors/datasets.js";
import { carryPositionScaleBindings } from "../encodings/position/scope.js";
import { PLOT_KINDS, SHARED_WORDS, drawsStatistic, kindStatistics, plotKindOfAction } from "./plotKinds.js";
import { isPlotCreator, mergeOption } from "./plotRecord.js";
import { liftMeasure } from "./shared.js";
import { chooseUntargetedData } from "./dataChoice.js";

// One vocabulary for the roles of every complete-plot action.
//
// A plot answers the same few questions whatever its marks are, and every
// create action takes them in the same words and shapes:
//
//   category     the discrete field the marks stand on, or that names them
//   value        the measured field: "field", { field }, or { field, aggregate }
//   aggregate    the summary taken per category; `summary` is the same word
//   color        the field that separates the marks into series
//                (`groupBy` and `split` name the same role)
//   x, y         a position, on a Cartesian kind
//   theta, radius a position, on a polar kind
//   orientation  "vertical" (the category runs along x, the value up y) or
//                "horizontal"; a kind measured along one field stands
//                vertical when its field runs along x
//   data         the dataset the plot reads
//
// A kind may spell a role in words of its own (a histogram's `field`, a
// pyramid's `stage`, an area's `valueChannel`, a dumbbell's `start` and
// `end`). Those stay its words; the shared word is read as the same option,
// so a request means the same whichever words it is written in. A role a kind
// does not have is refused by name (`reason: "no-such-role"`), with the roles
// it has in `candidates` and, where one has it, the sibling action in `use`.
//
// One table, read before every create action runs (the action then sees only
// its own words, and so does the record of the request it made) and by
// `editPlot` when it restates a plot.

// The options a restatement states whole: a turn moves each position to the
// other axis as it stands, so it replaces the option there instead of
// revising it.
export const WHOLE_OPTIONS = Symbol("wholeOptions");

export const ROLE_WORDS = Object.freeze([
  "category", "value", "aggregate", "summary", "color", "x", "y", "theta", "radius", "orientation", "data"
]);
const SERIES_WORDS = Object.freeze(["color", "groupBy", "split"]);
// Options that name one axis each and trade places when a plot turns.
const AXIS_PAIRS = Object.freeze([["x", "y"], ["xOffset", "yOffset"]]);
const ORIENTATIONS = Object.freeze(["vertical", "horizontal"]);

const POSITIONS = "positions"; // x and y
const CATEGORY = "category";   // a category option beside a value option
const FIELD = "field";         // one measured field
const GRID = "grid";           // two categories and a measured colour
const POLAR = "polar";         // theta and radius
const EDGE = "edge";           // one position drawn at a plot edge
const NONE = "none";           // no category or value: dimensions, columns, a layout

function kind(place, spec) {
  return Object.freeze({ place, series: [], use: {}, refuse: {}, rename: {}, ...spec });
}

const CARTESIAN_POINTS = Object.freeze({ aggregate: "createDotPlot", theta: "createPolarScatterPlot",
  radius: "createPolarScatterPlot" });
const DISTRIBUTION = "it draws the distribution of its values";
// A hierarchy plot draws the hierarchy it reads: its data, categories and
// values are the hierarchy's, given to createHierarchyData.
// No sibling plot has the role: the hierarchy that names groups and value is
// made by a data action, which the reason names.
const HIERARCHY_ROLE = Object.freeze({ why: "it draws the hierarchy createHierarchyData makes of the rows, which names its groups and value" });
const NO_LAYOUT_DATA = Object.freeze({ data: HIERARCHY_ROLE, value: HIERARCHY_ROLE, category: HIERARCHY_ROLE });

// `own`: the shared words the action takes itself. `series`: its own words for
// the series, first preferred (`oneSeries`: they name one field, each series
// drawn in its own colour, so one restated word restates them all); `false` in any of them asks for no series,
// except in a word listed in `ownFalse`, whose `false` the action reads itself. `summary`: where an aggregate goes: "channel"
// (inside the measured position), "data" (the action summarizes its rows
// first), "center" (an interval's centre), or the name of its own option.
// `names`: its own options that take a field name only (`{ field }` is read
// as the name).
// `orient`: how it is turned: "positions" (the category and the value trade
// axes), "own" (its own orientation option), "numeric" (its own option for two
// numeric positions), "edge", "single", or `{ word, vertical, horizontal }`.
const TABLE = Object.freeze({
  createBarPlot: kind(POSITIONS, { own: ["x", "y", "color", "data"], series: ["color"],
    summary: "channel", orient: "numeric", use: { theta: "createRosePlot", radius: "createRosePlot" } }),
  createLinePlot: kind(POSITIONS, { own: ["x", "y", "color", "data"], series: ["color", "groupBy"],
    summary: "channel", orient: "positions", use: { theta: "createPolarLinePlot", radius: "createPolarLinePlot" } }),
  createAreaPlot: kind(POSITIONS, { own: ["x", "y", "color", "data"], series: ["color", "groupBy"], summary: "data",
    orient: { word: "valueChannel", vertical: "y", horizontal: "x" } }),
  createScatterPlot: kind(POSITIONS, { own: ["x", "y", "color", "data"], series: ["color"], orient: "positions",
    use: CARTESIAN_POINTS }),
  createTextPlot: kind(POSITIONS, { own: ["x", "y", "color", "data"], series: ["color"], orient: "positions" }),
  createStripPlot: kind(POSITIONS, { own: ["x", "y", "color", "data"], series: ["color"], orient: "positions",
    use: CARTESIAN_POINTS }),
  createBeeswarmPlot: kind(POSITIONS, { own: ["x", "y", "color", "data"], series: ["color"], orient: "positions",
    use: CARTESIAN_POINTS }),
  // A box plot's own `summary` is the box it draws, not a summary per category.
  createBoxPlot: kind(POSITIONS, { summaryWhy: DISTRIBUTION, own: ["x", "y", "color", "data", "summary"], series: ["color"], orient: "positions",
    use: CARTESIAN_POINTS }),
  createViolinPlot: kind(POSITIONS, { summaryWhy: DISTRIBUTION, own: ["x", "y", "color", "data"], series: ["color", "split"], orient: "positions",
    use: CARTESIAN_POINTS }),
  createGradientPlot: kind(POSITIONS, { summaryWhy: DISTRIBUTION, own: ["x", "y", "color", "data"], series: ["color"], orient: "positions",
    use: CARTESIAN_POINTS }),
  createIntervalPlot: kind(POSITIONS, { own: ["x", "y", "color", "data"], series: ["color", "groupBy"],
    summary: "center", orient: "positions" }),
  // A regression's own `groupBy: false` draws one fit across its coloured points.
  createRegressionPlot: kind(POSITIONS, { own: ["x", "y", "color", "data"], series: ["color", "groupBy"], along: "continuous",
    ownFalse: ["groupBy"],
    orient: "positions", use: { ...CARTESIAN_POINTS, category: "createStripPlot" } }),
  createHorizonPlot: kind(POSITIONS, { own: ["x", "y", "data"], series: ["groupBy"], along: "continuous", orient: "single",
    use: { aggregate: "createLinePlot", category: "createLinePlot" },
    refuse: { color: { why: "its colours show how far each value reaches; its series are named with groupBy" } } }),
  createTrailPlot: kind(POSITIONS, { own: ["x", "y", "theta", "radius", "color", "data"], series: ["color", "groupBy"],
    orient: "single", use: { aggregate: "createLinePlot" } }),
  createOHLCPlot: kind(CATEGORY, { own: ["x", "color", "data"], rename: { category: "x" }, orient: "single",
    refuse: { value: { why: "its values are low, high, open and close" }, y: { why: "its values are low, high, open and close" } } }),
  createWaterfallPlot: kind(CATEGORY, { own: ["x", "value", "color", "data"], rename: { category: "x", y: "value" },
    orient: "single", names: ["value"] }),
  createDotPlot: kind(CATEGORY, { own: ["category", "value", "summary", "orientation", "color", "data"], series: ["color"],
    summary: "summary", orient: "own", cartesian: "horizontal" }),
  createLollipopPlot: kind(CATEGORY, { own: ["category", "value", "summary", "orientation", "color", "data"], series: ["color"],
    summary: "summary", orient: "own", cartesian: "horizontal" }),
  createDumbbellPlot: kind(CATEGORY, { own: ["category", "summary", "orientation", "data"], measures: ["start", "end"],
    summary: "summary", orient: "own", cartesian: "horizontal",
    use: { value: "createDotPlot", color: "createDotPlot" },
    refuse: { value: { why: "it measures two fields, start and end" } } }),
  // A raincloud's own `summary` is the box it draws.
  createRaincloudPlot: kind(CATEGORY, { summaryWhy: DISTRIBUTION, own: ["category", "value", "orientation", "color", "data", "summary"], series: ["color"],
    orient: "own", cartesian: "vertical", use: { aggregate: "createDotPlot" } }),
  createPiePlot: kind(CATEGORY, { own: ["category", "value", "aggregate", "color", "data", "radius"], summary: "aggregate",
    orient: "single", polar: { theta: "value" }, use: { x: "createBarPlot", y: "createBarPlot" } }),
  createRosePlot: kind(CATEGORY, { own: ["category", "value", "aggregate", "color", "data"], summary: "aggregate",
    orient: "single", polar: { theta: "category", radius: "value" }, use: { x: "createBarPlot", y: "createBarPlot" } }),
  createRadialBarPlot: kind(CATEGORY, { own: ["category", "value", "aggregate", "color", "data"], summary: "aggregate",
    orient: "single", polar: { theta: "category", radius: "value" }, use: { x: "createBarPlot", y: "createBarPlot" } }),
  createRadarPlot: kind(CATEGORY, { own: ["category", "value", "color", "data"], series: ["color", "groupBy"], makesWith: "wide",
    summary: "data", orient: "single", polar: { theta: "category", radius: "value" },
    use: { x: "createLinePlot", y: "createLinePlot" } }),
  // A pyramid's own `orientation` says where its apex points.
  createPyramidPlot: kind(CATEGORY, { own: ["value", "color", "data", "orientation"], series: ["color"],
    rename: { category: "stage" }, orient: "own", names: ["stage", "value"],
    // Its own words name the side the apex points to: down and up stand
    // vertical, right and left horizontal; a turn is a quarter turn.
    directions: { vertical: ["down", "up"], horizontal: ["right", "left"], first: "down" } }),
  // `orientation` and `y` are forwarded to the histogram's own orientation.
  createHistogram: kind(FIELD, { summaryWhy: DISTRIBUTION, own: ["color", "data", "orientation"], series: ["color"],
    rename: { value: "field", x: "field", category: "color" }, orient: "own", horizontal: { orientation: "horizontal" },
    valueScale: "xScale", use: { aggregate: "createBarPlot" } }),
  createDensityPlot: kind(FIELD, { summaryWhy: DISTRIBUTION, own: ["color", "data"], series: ["color", "groupBy"], oneSeries: true,
    rename: { value: "field", x: "field", category: "groupBy" }, orient: PLOT_KINDS.density.turn,
    horizontal: { densityChannel: "x" }, valueScale: "valueScale", use: { aggregate: "createBarPlot" } }),
  createECDFPlot: kind(FIELD, { summaryWhy: DISTRIBUTION, own: ["color", "data"], series: ["color", "groupBy"], oneSeries: true,
    rename: { value: "field", x: "field", category: "groupBy" }, orient: "single", use: { aggregate: "createBarPlot" },
    refuse: { y: { why: "it measures along x, and its y is the cumulative share" } } }),
  createRugPlot: kind(EDGE, { summaryWhy: DISTRIBUTION, own: ["x", "y", "data"], orient: "edge", use: { aggregate: "createBarPlot" } }),
  createHeatmap: kind(GRID, { own: ["x", "y", "color", "data"], rename: { category: "x", value: "color" }, summary: "data",
    orient: "single" }),
  createPolarScatterPlot: kind(POLAR, { own: ["theta", "radius", "color", "data"], series: ["color"],
    rename: { category: "theta", value: "radius" }, orient: "single",
    use: { x: "createScatterPlot", y: "createScatterPlot" } }),
  createPolarLinePlot: kind(POLAR, { own: ["theta", "radius", "color", "data"], series: ["color", "groupBy"],
    rename: { category: "theta", value: "radius" }, orient: "single",
    use: { x: "createLinePlot", y: "createLinePlot", aggregate: "createRadarPlot" } }),
  createParallelCoordinates: kind(NONE, { own: ["color", "data"], series: ["color"], words: ["dimensions"],
    why: "its axes are its dimensions" }),
  createTablePlot: kind(NONE, { own: ["color", "data"], series: ["color"], words: ["columns"], why: "its fields are its columns" }),
  // A tree or a treemap is drawn from rows (category, outer to inner, and value) or from a hierarchy layout.
  createTreePlot: kind(NONE, { own: ["category", "value", "data"], rows: ["category", "value"], words: ["layout"], why: "it draws a hierarchy of its rows or a layout" }),
  // A treemap is drawn from rows (category, outer to inner, and value) or from a hierarchy layout.
  createTreemapPlot: kind(NONE, { own: ["category", "value", "data"], rows: ["category", "value"], words: ["layout"], why: "it draws a hierarchy of its rows or a layout" }),
  createPartitionPlot: kind(NONE, { own: ["orientation"], words: ["layout"], why: "it draws a hierarchy layout",
    refuse: NO_LAYOUT_DATA }),
  // A graph is drawn from rows of edges (source and target) or from a graph layout.
  createGraphPlot: kind(NONE, { own: ["data", "source", "target"], rows: ["source", "target"], words: ["layout"], why: "it draws the edges of its rows or a graph layout" }),
  // A calendar is drawn from rows (date, and a value) or from a calendar layout.
  createCalendarPlot: kind(NONE, { own: ["color", "date", "value", "data"], rows: ["date", "value"], series: [], words: ["layout"],
    why: "it draws the days of its rows or a calendar layout" })
});

/** The role entry of a create action, or undefined for an action outside the table. */
export function roleEntry(operation) {
  return TABLE[operation];
}


/** The create actions the table speaks for. */
export function roleTableActions() {
  return Object.keys(TABLE);
}

/**
 * The shared words a create action answers to: its own and the ones read as
 * its own. The vocabulary inspection and refusals report.
 */
export function roleWordsOf(operation) {
  const entry = TABLE[operation];
  if (entry === undefined) return [];
  const words = new Set();
  for (const word of [...ROLE_WORDS, "groupBy", "split"]) if (hasRole(entry, word)) words.add(word);
  return [...words];
}

function hasRole(entry, word) {
  if (entry.refuse[word] !== undefined) return false;
  if (entry.own.includes(word)) return true;
  const { place } = entry;
  switch (word) {
    case "color": case "groupBy": case "split": return entry.series.length > 0;
    case "data": return place !== NONE || entry.own.includes("data");
    case "category":
      return entry.rename.category !== undefined ||
        place === POSITIONS && entry.along !== "continuous" || place === CATEGORY || place === GRID;
    case "value":
      return entry.rename.value !== undefined || entry.measures === undefined && [POSITIONS, CATEGORY, EDGE].includes(place);
    case "aggregate": case "summary": return entry.summary !== undefined;
    case "x": case "y":
      return entry.rename[word] !== undefined || place === POSITIONS || place === EDGE ||
        place === CATEGORY && entry.cartesian !== undefined || place === FIELD && word === "y" && entry.horizontal !== undefined;
    case "theta": case "radius": return entry.polar?.[word] !== undefined;
    case "orientation": return entry.orient !== "single" && entry.orient !== undefined;
    default: return false;
  }
}

// ---------------------------------------------------------------------------
// Errors

function roleNoun(word) {
  return {
    category: "category", value: "value", aggregate: "summary", summary: "summary", color: "series",
    groupBy: "series", split: "series", x: "x position", y: "y position", theta: "angle position",
    radius: "radial position", orientation: "orientation", data: "dataset"
  }[word] ?? word;
}

function article(text) {
  return /^[aeiou]/.test(text) ? "an" : "a";
}

function noSuchRole(operation, entry, word, { why, use, path = word } = {}) {
  const refusal = entry.refuse[word] ?? {};
  const summary = word === "aggregate" || word === "summary"
    ? entry.summaryWhy ?? (entry.place === NONE ? undefined : "it draws one mark per row") : undefined;
  const reason = refusal.why ?? why ?? summary ?? entry.why;
  const sibling = refusal.use ?? use ?? entry.use[word] ??
    (word === "summary" ? entry.use.aggregate : undefined);
  const candidates = roleWordsOf(operation).concat(entry.words ?? []);
  const noun = roleNoun(word);
  const [channel, key] = path.includes(".") ? path.split(".") : [undefined, word];
  return annotateError(new Error(
    `Unknown ${operation}${channel === undefined ? "" : ` ${channel}`} option "${key}". ${operation} has no ${noun} role` +
    (reason === undefined ? "." : `: ${reason}.`) +
    (sibling === undefined ? "" : ` ${sibling} has ${article(noun)} ${noun}.`) +
    (candidates.length === 0 ? "" : ` It takes ${candidates.join(", ")}.`)
  ), { code: "incompatible-resource", reason: "no-such-role", optionPath: path, candidates,
    ...(sibling === undefined ? {} : { use: sibling }) });
}

function oneOrientation(operation) {
  return annotateError(new Error(
    `Unknown ${operation} option "orientation". ${operation} has one orientation.`
  ), { code: "incompatible-resource", reason: "single-orientation", optionPath: "orientation" });
}

function show(value) {
  return typeof value === "string" ? `"${value}"` : JSON.stringify(value);
}

function stated(operation, role, word, given, own, existing) {
  return annotateError(new Error(
    `${operation} states the ${role} twice: ${word} ${show(given)} and ${own} ${show(existing)}. State it once.`
    // The statistic stated twice is the refusal editPlot gives it too.
  ), role === "summary"
    ? { code: "invalid-option", reason: "statistic-stated-twice", optionPath: word, use: operation }
    : { code: "invalid-option", reason: "role-conflict", optionPath: word });
}

// Two statements of one role agree when every key both state is the same; a
// field named as a string is `{ field }`.
function sameValue(left, right) {
  if (Object.is(left, right)) return true;
  const field = value => typeof value === "string" ? { field: value } : value;
  const a = field(left), b = field(right);
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  return Object.keys(a).every(key => a[key] === undefined || b[key] === undefined ||
    JSON.stringify(a[key]) === JSON.stringify(b[key]));
}

// ---------------------------------------------------------------------------
// Field types

function rowsOf(program, args, current) {
  const id = args.data ?? current?.data ?? currentDataId(program) ??
    (program.semanticSpec.datasets.length === 1 ? program.semanticSpec.datasets[0].id : undefined);
  return typeof id === "string" ? findDataset(program, id)?.values : undefined;
}

// A field named by a role word is a column of the data the plot reads; one
// that is not is refused with the columns there are, whichever word named it.
const FIELD_ROLE_WORDS = Object.freeze(["category", "value", "x", "y", "theta", "radius", "groupBy", "split"]);
// The kind's own words name columns too, and are checked the same way, except
// where they name a column the kind makes itself (a wide radar's `category`
// and `value` name the columns it folds its fields into).
function assertRoleFields({ entry, operation: reading, given, rows, foreign, asked, base }) {
  // A refusal about a field names the call that was made: the edit of a
  // plot that exists, on that plot, where the words are read for one.
  const operation = asked?.operation ?? reading;
  const target = asked?.target ?? targetOf(given);
  if (!Array.isArray(rows) || rows.length === 0) return;
  const present = field => rows.some(row => row !== null && typeof row === "object" && Object.hasOwn(row, field));
  const makes = entry.makesWith !== undefined && given[entry.makesWith] !== undefined;
  // A word the kind has no role for is refused as such first.
  for (const word of FIELD_ROLE_WORDS.filter(word => Object.hasOwn(given, word) && hasRole(entry, word) &&
    (foreign(word) || !makes))) {
    const value = given[word];
    const fields = Array.isArray(value) ? value : [typeof value === "string" ? value : isPlainObject(value) ? value.field : undefined];
    for (const field of fields) {
      if (typeof field !== "string" || field.length === 0 || present(field)) continue;
      throw annotateError(unavailableField(`${operation} ${word} field "${field}" is not a column of its data.`, rows, field),
        { optionPath: word });
    }
    assertSummarizable({ operation, target, given, rows, word });
  }
  // A weight counts each row by a number.
  if (typeof given.weight === "string" && present(given.weight)) {
    const holds = fieldTypeOf(rows, given.weight);
    if (holds !== "quantitative") {
      // The columns the same call takes: a weight is no field another role
      // of the plot reads.
      const read = new Set(Object.entries({ ...base, ...given }).filter(([word]) => word !== "weight")
        .flatMap(([, value]) => Array.isArray(value) ? value : [isPlainObject(value) ? value.field : value])
        .filter(value => typeof value === "string" && present(value)));
      throw fieldTypeRefused({ operation, target, key: "weight", field: given.weight, holds, reads: "quantitative", rows,
        candidates: columnsOfType(rows, "quantitative", [given.weight, ...read]), only: true });
    }
  }
}

const targetOf = given => typeof given.target === "string" ? given.target : undefined;

// A role summarized by a statistic reads the type that statistic takes: a sum
// or a mean of words is the field of another type, said as that mistake.
function assertSummarizable({ operation, target, given, rows, word }) {
  const value = spec(given[word]);
  if (typeof value?.field !== "string" || typeof value.aggregate !== "string" || value.fieldType !== undefined) return;
  const holds = fieldTypeOf(rows, value.field);
  if (holds === undefined) return;
  try { validateAggregateFieldType(value.aggregate, holds); return; } catch { /* the type is the mistake, said below */ }
  try { validateAggregateFieldType(value.aggregate, "quantitative"); } catch { return; /* the statistic itself is wrong */ }
  throw fieldTypeRefused({ operation, target, key: word, field: value.field, holds, reads: "quantitative", rows,
    written: column => ({ ...value, field: column }) });
}

function spec(value) {
  if (typeof value === "string") return { field: value };
  return isPlainObject(value) ? value : undefined;
}

// What a position is: "measure" (a number, or a summary), "along" (anything
// the marks stand on: a category, a date), or undefined when it cannot say.
function natureOf(value, rows) {
  const entry = spec(value);
  if (entry === undefined) return undefined;
  if (entry.aggregate !== undefined || entry.lower !== undefined || entry.upper !== undefined ||
    entry.center !== undefined || entry.extent !== undefined || entry.bin !== undefined) return "measure";
  const type = entry.fieldType ?? (typeof entry.field === "string" && rows !== undefined
    ? inferFieldTypeOfValues(rows, entry.field, { temporal: true }) : undefined);
  if (type === undefined) return undefined;
  return type === "quantitative" ? "measure" : "along";
}

// The orientation two positions state: the value runs along y unless x is the
// measure facing a position the marks stand on.
function orientationOfPositions(x, y, rows) {
  const nx = natureOf(x, rows);
  const ny = natureOf(y, rows);
  if (spec(x)?.aggregate !== undefined) return "horizontal";
  if (spec(y)?.aggregate !== undefined) return "vertical";
  if (nx === "measure" && ny === "along") return "horizontal";
  if (nx === "along" && ny === "measure") return "vertical";
  if (x !== undefined && y === undefined) return nx === "measure" ? "horizontal" : nx === "along" ? "vertical" : undefined;
  if (y !== undefined && x === undefined) return ny === "measure" ? "vertical" : ny === "along" ? "horizontal" : undefined;
  if (nx === "measure" && ny === "measure") return "vertical";
  return undefined;
}

// A position the marks stand on (a category, a date), with its type stated.
function typedField(value, rows) {
  const entry = spec(value);
  if (entry === undefined || entry.fieldType !== undefined || natureOf(entry, rows) !== "along") return value;
  return { ...entry, fieldType: inferFieldTypeOfValues(rows, entry.field, { temporal: true }) };
}

// A category is discrete, and says so: a field read as anything else is read
// as its values, so no kind takes it for the measure.
function categoryValue(value, rows) {
  const entry = spec(value);
  if (entry === undefined || entry.fieldType !== undefined) return value;
  const type = typeof entry.field === "string" && rows !== undefined
    ? inferFieldTypeOfValues(rows, entry.field, { temporal: true }) : undefined;
  return { ...entry, fieldType: type === "ordinal" ? "ordinal" : "nominal" };
}

// ---------------------------------------------------------------------------
// Reading

// Write a role under the option the kind names it with. The same role stated
// twice must say the same thing.
function put(out, operation, role, word, own, value) {
  if (out[own] !== undefined && !sameValue(out[own], value)) {
    throw stated(operation, role, word, value, own, out[own]);
  }
  out[own] = isPlainObject(out[own]) && isPlainObject(value) ? { ...value, ...out[own] } : value;
}

function unknownKey(operation, word, key) {
  return annotateError(new Error(`Unknown ${operation} ${word} option "${key}".`),
    { code: "invalid-option", optionPath: `${word}.${key}` });
}

// A measured field written to an option that takes a field name: a string or
// `{ field }`, and a scale where the kind has an option for it.
function fieldName(operation, entry, word, value, scaleWord) {
  const given = spec(value);
  if (given === undefined) return { field: value };
  const { field, aggregate, scale, ...rest } = given;
  if (aggregate !== undefined) throw noSuchRole(operation, entry, "aggregate", { path: `${word}.aggregate` });
  const extra = Object.keys(rest)[0] ?? (scale !== undefined && scaleWord === undefined ? "scale" : undefined);
  if (extra !== undefined) throw unknownKey(operation, word, extra);
  return { field, ...(scale === undefined ? {} : { scale }) };
}

function withAggregate(value, aggregate) {
  return { ...(spec(value) ?? {}), aggregate };
}

function validOrientation(operation, value) {
  if (!ORIENTATIONS.includes(value)) {
    throw annotateError(new Error(`${operation} orientation must be "vertical" or "horizontal".`),
      { code: "invalid-option", optionPath: "orientation", candidates: [...ORIENTATIONS] });
  }
  return value;
}

function orientationConflict(operation, asked, said) {
  return annotateError(new Error(
    `${operation} states the orientation twice: orientation "${asked}" and positions that stand ${said}. ` +
    `State the roles as category and value beside the orientation, or swap x and y.`
  ), { code: "invalid-option", reason: "role-conflict", optionPath: "orientation", use: operation });
}

/**
 * The arguments of a create action in its own words. With `current`, the
 * request a plot was made with, the arguments are an `editPlot` restatement:
 * a role lands where the plot has it now, a value object revises the option it
 * names, and a turn moves what the plot has. `skip` names shared words the
 * caller reads itself; they pass through unchanged.
 */
export function readRoleWords(program, operation, given, { current, skip = [], asked } = {}) {
  const entry = TABLE[operation];
  if (entry === undefined || !isPlainObject(given)) return given;
  given = withoutNullSeries(given);
  const editing = current !== undefined;
  const base = current ?? {};
  const own = new Set([...entry.own, ...entry.series]);
  const shared = word => ROLE_WORDS.includes(word) || SERIES_WORDS.includes(word);
  const foreign = word => Object.hasOwn(given, word) && !own.has(word) && !skip.includes(word);
  const out = Object.fromEntries(Object.entries(given).filter(([word]) => !shared(word) || !foreign(word)));
  const rows = rowsOf(program, given, current);
  const context = { entry, operation, given, out, foreign, rows, editing, base, asked };
  for (const word of Object.keys(entry.refuse)) {
    // `false` in a series word the kind does not have asks for no series: it has none.
    if (SERIES_WORDS.includes(word) && given[word] === false) continue;
    if (Object.hasOwn(given, word) && given[word] !== undefined) throw noSuchRole(operation, entry, word);
  }
  assertRoleFields(context);

  readSeries(context);
  const beside = readSummary(context);
  if (entry.place === NONE) {
    for (const word of ROLE_WORDS) if (foreign(word)) throw noSuchRole(operation, entry, word);
    return out;
  }
  if (entry.along === "continuous" && foreign("category")) throw noSuchRole(operation, entry, "category");
  const readers = { [POSITIONS]: readPositionRoles, [CATEGORY]: readCategoryRoles, [FIELD]: readFieldRoles,
    [GRID]: readGridRoles, [POLAR]: readPolarRoles, [EDGE]: readEdgeRoles };
  const placed = readers[entry.place](context, beside);
  for (const word of ["aggregate", "summary", "color", "data"]) placed.add(word);
  for (const word of ROLE_WORDS) {
    if (!foreign(word) || placed.has(word)) continue;
    throw word === "orientation" ? oneOrientation(operation) : noSuchRole(operation, entry, word);
  }
  if (!editing) readPartOfWholeColor(program, context);
  liftOwnMeasures(context);
  refuseUnsummarized(context);
  if (!editing) checkStatistic(context);
  for (const option of entry.names ?? []) {
    if (isPlainObject(out[option])) out[option] = fieldName(operation, entry, option, out[option]).field;
  }
  return out;
}

/**
 * `null` in a series word says what `false` says: no series. One spelling is
 * read, so every reader of the request sees `false`.
 */
export function withoutNullSeries(given) {
  if (!SERIES_WORDS.some(word => given[word] === null)) return given;
  return Object.fromEntries(Object.entries(given).map(([word, value]) =>
    [word, value === null && SERIES_WORDS.includes(word) ? false : value]));
}

/**
 * The series words of a create action whose `false` puts its series down:
 * every series word, the kind's own and the shared ones, except a word whose
 * `false` the action reads itself (`ownFalse`).
 */
export function seriesFalseWords(operation, { handover = false } = {}) {
  const entry = TABLE[operation];
  if (entry === undefined) return [...SERIES_WORDS];
  // A word the kind takes as something other than a series keeps its `false`;
  // a plot handed over to the kind is handed over without its series either way.
  const ownMeaning = word => (entry.ownFalse ?? []).includes(word) ||
    !handover && entry.own.includes(word) && !entry.series.includes(word);
  return SERIES_WORDS.filter(word => !ownMeaning(word));
}

// The series under whichever word: the kind's own, preferred first. A request
// made afresh with `false` in a series word asks for no series, which is what
// omitting it asks, whichever word says it. A kind's `color: false` where
// colour is no series of it (a pie, a calendar without a colour scale) is its
// own decision and stays; so is a `false` the kind reads itself (`ownFalse`).
// On an edit, `false` reaches the revision, which puts the series down.
function readSeries({ entry, operation, given, out, foreign, editing }) {
  for (const word of SERIES_WORDS) {
    const value = given[word];
    if (!editing && value === false && (foreign(word) || entry.series.includes(word)) &&
      !(entry.ownFalse ?? []).includes(word)) {
      delete out[word];
      continue;
    }
    if (!foreign(word)) continue;
    // No series to put down: `false` states nothing.
    if (entry.series.length === 0 && value === false) {
      delete out[word];
      continue;
    }
    if (entry.series.length === 0) throw noSuchRole(operation, entry, word);
    const target = entry.series[0];
    put(out, operation, "series", word, target, target === "groupBy" ? spec(value)?.field ?? value : oneSeriesField(operation, word, value));
  }
}

// A series word written as a list (`groupBy: ["s"]`, as a grouping takes it)
// names the one field a kind's single series word takes: a list of one is
// that field; a list of several is refused with them as the choice.
function oneSeriesField(operation, word, value) {
  if (!Array.isArray(value)) return value;
  if (value.length === 1 && typeof value[0] === "string") return value[0];
  throw annotateError(new TypeError(`${operation} ${word} names one field for its series; name one of them.`),
    { code: "invalid-value", reason: "bad-value", optionPath: word,
      ...(value.every(field => typeof field === "string") && value.length > 0 ? { candidates: value } : { expected: "one field name" }) });
}

// The summary beside the value, under either name. A kind that names it with
// an option of its own takes it there; the rest take it inside the value.
function readSummary({ entry, operation, given, out, foreign }) {
  let beside;
  for (const word of ["aggregate", "summary"]) {
    if (!foreign(word)) continue;
    if (entry.summary === undefined) throw noSuchRole(operation, entry, word);
    if (entry.summary === "summary" || entry.summary === "aggregate") {
      put(out, operation, "summary", word, entry.summary, given[word]);
    } else if (beside !== undefined && beside !== given[word]) {
      throw stated(operation, "summary", word, given[word], "aggregate", beside);
    } else beside = given[word];
  }
  return beside;
}

// x and y: the category stands along one, the value runs along the other.
function readPositionRoles({ entry, operation, given, out, foreign, rows, editing, base }, beside) {
  const placed = new Set(["category", "value"]);
  const word = isPlainObject(entry.orient) ? entry.orient : undefined;
  const asked = foreign("orientation") ? validOrientation(operation, given.orientation) : undefined;
  if (asked !== undefined && entry.orient === "single") throw oneOrientation(operation);
  if (asked !== undefined) placed.add("orientation");
  const ownSaid = word === undefined ? undefined : (out[word.word] ?? base[word.word]) === undefined ? undefined
    : (out[word.word] ?? base[word.word]) === word.horizontal ? "horizontal" : "vertical";
  // Where the roles stated in shared words go: on an edit, where the plot has
  // them now (a turn asked beside them carries them over); made afresh, where
  // the orientation, the kind's own option, or a position given literally says.
  // A role stated beside one position given literally takes the other axis.
  const lone = !editing && foreign("category") !== foreign("value") && (out.x === undefined) !== (out.y === undefined)
    ? (out.x === undefined ? "x" : "y") : undefined;
  const loneStands = lone === undefined ? undefined : (lone === "x") === foreign("category") ? "vertical" : "horizontal";
  const stands = editing
    ? ownSaid ?? orientationOfPositions(base.x, base.y, rows) ?? "vertical"
    : asked ?? ownSaid ?? loneStands ?? orientationOfPositions(out.x, out.y, rows) ?? "vertical";
  const [along, measure] = stands === "horizontal" ? ["y", "x"] : ["x", "y"];
  if (foreign("category")) put(out, operation, "category", "category", along, categoryValue(given.category, rows));
  if (foreign("value")) {
    const value = given.value;
    put(out, operation, "value", "value", measure, editing && typeof value === "string" ? { field: value } : value);
  }
  if (beside !== undefined) {
    // A previous interval centre is the decision being replaced. Only a
    // centre in this request can conflict with the new statistic.
    const object = spec(out[measure] ?? (editing && entry.summary !== "center" ? base[measure] : undefined)) ?? {};
    if (object.aggregate !== undefined && object.aggregate !== beside) {
      throw stated(operation, "summary", "aggregate", beside, `${measure}.aggregate`, object.aggregate);
    }
    out[measure] = { ...object, aggregate: beside };
  }
  if (entry.summary === "center") centerFromAggregate(operation, out, base);
  if (asked === undefined) return placed;
  if (editing) {
    if (asked === stands) return placed;
    if (word !== undefined) out[word.word] = word[asked];
    else if (entry.orient === "own" || entry.orient === "numeric") out.orientation = asked;
    else {
      // The two positions trade axes, with what this request stated on them,
      // each saying what it is so the kind reads them the same way round.
      // An option tied to an axis (an offset within the band) goes with it.
      const moved = [];
      for (const [a, b] of AXIS_PAIRS) {
        if (base[a] === undefined && base[b] === undefined && out[a] === undefined && out[b] === undefined) continue;
        const now = Object.fromEntries([a, b].map(option => [option,
          out[option] === undefined ? base[option] : mergeOption(base[option], out[option])]));
        out[b] = a === "x" ? typedField(now[a], rows) : now[a];
        out[a] = a === "x" ? typedField(now[b], rows) : now[b];
        moved.push(a, b);
      }
      // Bookkeeping for the revision, not an option: kept out of the request.
      Object.defineProperty(out, WHOLE_OPTIONS, { value: moved, enumerable: false });
    }
    return placed;
  }
  if (word !== undefined) {
    put(out, operation, "orientation", "orientation", word.word, word[asked]);
    return placed;
  }
  const numeric = natureOf(out.x, rows) === "measure" && natureOf(out.y, rows) === "measure" &&
    spec(out.x)?.aggregate === undefined && spec(out.y)?.aggregate === undefined;
  if (entry.orient === "numeric" && numeric) {
    out.orientation = asked;
    return placed;
  }
  const said = orientationOfPositions(out.x, out.y, rows);
  if (said !== undefined && said !== asked) throw orientationConflict(operation, asked, said);
  if (entry.orient === "numeric") delete out.orientation;
  return placed;
}

// An interval's centre is the summary its marks stand for.
function centerFromAggregate(operation, out, base) {
  for (const channel of ["x", "y"]) {
    const object = spec(out[channel]);
    if (object?.aggregate === undefined) continue;
    if (!["mean", "median"].includes(object.aggregate)) {
      throw annotateError(new Error(
        `${operation} centres its interval on a mean or a median, not ${show(object.aggregate)}.`
      ), { code: "invalid-value", optionPath: `${channel}.aggregate`, candidates: ["mean", "median"] });
    }
    const { aggregate, ...rest } = object;
    if (rest.center !== undefined && rest.center !== aggregate) {
      throw stated(operation, "summary", `${channel}.aggregate`, aggregate, `${channel}.center`, rest.center);
    }
    // A median interval spans the quartiles: the one extent it has.
    const previous = spec(base[channel]);
    const extent = rest.extent ?? (aggregate === "median" ? "iqr" : previous?.extent === "iqr" ? "ci" : undefined);
    // Confidence settings belong to the old extent, not to the quartiles.
    if (extent === "iqr") {
      for (const key of ["method", "level"]) {
        if (previous?.[key] !== undefined && !Object.hasOwn(rest, key)) rest[key] = undefined;
      }
    }
    out[channel] = { ...rest, center: aggregate, ...(extent === undefined ? {} : { extent }) };
  }
}

// A category option beside a value option. Cartesian kinds read x and y as
// those two roles; polar kinds read theta and radius.
function readCategoryRoles({ entry, operation, given, out, foreign, rows, editing, base }, beside) {
  const placed = new Set();
  for (const [word, target] of Object.entries(entry.rename)) {
    if (!foreign(word)) continue;
    placed.add(word);
    put(out, operation, roleNoun(word), word, target, given[word]);
  }
  if (foreign("orientation")) {
    if (entry.orient === "single") throw oneOrientation(operation);
  }
  if (entry.directions !== undefined && ORIENTATIONS.includes(given.orientation)) {
    out.orientation = directionOf(entry.directions, given.orientation, base.orientation);
  }
  for (const word of ["theta", "radius"]) {
    if (!foreign(word) || entry.polar?.[word] === undefined) continue;
    placed.add(word);
    put(out, operation, entry.polar[word], word, entry.polar[word], given[word]);
  }
  if (entry.cartesian !== undefined) readCartesianCategory({ entry, operation, given, out, foreign, rows, editing, base }, placed);
  if (beside !== undefined) {
    // A kind that summarizes its rows first takes the summary with its value.
    const value = out.value ?? base.value;
    if (value === undefined) throw noSuchRole(operation, entry, "aggregate");
    out.value = withAggregate(value, beside);
  }
  return placed;
}

// The shared words "vertical" and "horizontal" read in a kind that names its
// orientation in words of its own (a pyramid's apex side): the direction it
// has when it already stands that way, else the one a quarter turn gives.
function directionOf(directions, asked, current = directions.first) {
  if (directions[asked].includes(current)) return current;
  const other = asked === "vertical" ? "horizontal" : "vertical";
  const index = directions[other].indexOf(current);
  return directions[asked][index < 0 ? 0 : index];
}

function readCartesianCategory({ entry, operation, given, out, foreign, rows, editing, base }, placed) {
  const x = foreign("x") ? given.x : undefined;
  const y = foreign("y") ? given.y : undefined;
  if (x === undefined && y === undefined) return;
  placed.add("x").add("y");
  const nx = natureOf(x, rows);
  const ny = natureOf(y, rows);
  let categoryChannel;
  if (x !== undefined && y !== undefined) {
    categoryChannel = spec(x)?.aggregate !== undefined ? "y" : spec(y)?.aggregate !== undefined ? "x"
      : nx === "along" && ny === "measure" ? "x" : ny === "along" && nx === "measure" ? "y" : undefined;
    if (categoryChannel === undefined) {
      const measures = nx === "measure";
      throw annotateError(new Error(
        `${operation} cannot tell its category from its value: x and y are both ${measures ? "measures" : "categories"}. ` +
        `Name them: ${operation}({ category, ${entry.measures === undefined ? "value" : entry.measures.join(", ")} }).`
      ), { code: "invalid-option", reason: "role-missing", role: measures ? "along" : "value",
        optionPath: measures ? "category" : "value", candidates: ["category", ...(entry.measures ?? ["value"])] });
    }
  } else {
    const channel = x !== undefined ? "x" : "y";
    const nature = x !== undefined ? nx : ny;
    // On an edit a position restates the role the plot has on that axis.
    const standing = editing ? base.orientation ?? entry.cartesian : undefined;
    categoryChannel = standing !== undefined ? (channel === (standing === "horizontal" ? "y" : "x") ? channel : undefined)
      : nature === "along" ? channel : nature === "measure" ? undefined
        : channel === (entry.cartesian === "horizontal" ? "y" : "x") ? channel : undefined;
  }
  const given2 = { x, y };
  const valueChannel = categoryChannel === undefined ? (x !== undefined ? "x" : "y") : categoryChannel === "x" ? "y" : "x";
  if (categoryChannel !== undefined) put(out, operation, "category", categoryChannel, "category", given2[categoryChannel]);
  if (given2[valueChannel] !== undefined) {
    if (entry.measures !== undefined) throw noSuchRole(operation, entry, "value", { path: valueChannel });
    put(out, operation, "value", valueChannel, "value", given2[valueChannel]);
  }
  if (editing || entry.orient !== "own") return;
  const stands = categoryChannel === "y" || categoryChannel === undefined && valueChannel === "x" ? "horizontal" : "vertical";
  if (out.orientation !== undefined && out.orientation !== stands) throw orientationConflict(operation, out.orientation, stands);
  out.orientation = stands;
}

// One measured field: its own `field`. A category names the series; a field
// along y stands the plot on its side where the kind can.
function readFieldRoles({ entry, operation, given, out, foreign }) {
  const placed = new Set();
  for (const word of ["value", "x", "y"]) {
    if (!foreign(word)) continue;
    if (word === "y" && entry.horizontal === undefined) continue;
    placed.add(word);
    const { field, scale } = fieldName(operation, entry, word, given[word], entry.valueScale);
    put(out, operation, "value", word, "field", field);
    if (scale !== undefined) put(out, operation, "scale", `${word}.scale`, entry.valueScale, scale);
    if (word === "y") for (const [key, value] of Object.entries(entry.horizontal)) put(out, operation, "orientation", "y", key, value);
  }
  if (foreign("category")) {
    placed.add("category");
    const target = entry.rename.category;
    put(out, operation, "series", "category", target, target === "groupBy" ? spec(given.category)?.field ?? given.category : given.category);
  }
  if (foreign("orientation")) {
    const asked = validOrientation(operation, given.orientation);
    if (!isPlainObject(entry.orient)) throw oneOrientation(operation);
    placed.add("orientation");
    put(out, operation, "orientation", "orientation", entry.orient.word, entry.orient[asked]);
  }
  return placed;
}

// Two categories and a measured colour: the category is x, the value the colour.
function readGridRoles({ entry, operation, given, out, foreign, rows, base }, beside) {
  const placed = new Set();
  if (foreign("category")) {
    placed.add("category");
    put(out, operation, "category", "category", entry.rename.category, categoryValue(given.category, rows));
  }
  if (foreign("value")) {
    placed.add("value");
    const value = spec(given.value) ?? given.value;
    put(out, operation, "value", "value", entry.rename.value,
      isPlainObject(value) ? { ...value, fieldType: value.fieldType ?? "quantitative" } : value);
  }
  if (beside !== undefined) {
    const target = entry.rename.value;
    const value = out[target] ?? base[target];
    if (value === undefined) throw noSuchRole(operation, entry, "aggregate");
    out[target] = withAggregate(value, beside);
  }
  return placed;
}

// theta and radius: the category stands around the circle, the value runs out.
function readPolarRoles({ entry, operation, given, out, foreign, rows }) {
  const placed = new Set();
  if (foreign("category")) {
    placed.add("category");
    put(out, operation, "category", "category", entry.rename.category, categoryValue(given.category, rows));
  }
  if (foreign("value")) {
    placed.add("value");
    put(out, operation, "value", "value", entry.rename.value, given.value);
  }
  return placed;
}

// One position at a plot edge: the value runs along x (an upright rug) or y.
function readEdgeRoles({ operation, given, out, foreign, editing, base }) {
  const placed = new Set();
  const now = base.y !== undefined && base.x === undefined ? "y" : "x";
  // An edge of the other axis turns the rug there: its measure moves with it.
  const edgeTurn = editing && !foreign("orientation") && given.x === undefined && given.y === undefined &&
    ({ top: "x", bottom: "x", left: "y", right: "y" })[given.edge] === (now === "x" ? "y" : "x");
  const asked = foreign("orientation") ? validOrientation(operation, given.orientation)
    : edgeTurn ? (now === "x" ? "horizontal" : "vertical") : undefined;
  const channel = asked !== undefined ? (asked === "horizontal" ? "y" : "x")
    : out.x !== undefined ? "x" : out.y !== undefined ? "y" : editing ? now : "x";
  if (foreign("value")) {
    placed.add("value");
    put(out, operation, "value", "value", channel, given.value);
  }
  if (asked !== undefined) {
    placed.add("orientation");
    const other = channel === "x" ? "y" : "x";
    if (editing && now !== channel) {
      // Turned: the measure moves to the other axis, and its edge with it.
      out[channel] ??= base[now];
      out[now] = undefined;
      const edge = out.edge ?? base.edge;
      out.edge = edgeTurn ? given.edge
        : { bottom: "left", top: "right", left: "bottom", right: "top" }[edge] ?? (channel === "x" ? "bottom" : "left");
    } else if (!editing && out[other] !== undefined) {
      throw orientationConflict(operation, asked, other === "x" ? "vertical" : "horizontal");
    }
  }
  // A rug stands at the near edge of the axis it measures unless told otherwise.
  if (!editing && given.edge === undefined) {
    if (out.x !== undefined && out.y === undefined) out.edge = "bottom";
    else if (out.y !== undefined && out.x === undefined) out.edge = "left";
  }
  return placed;
}

// A value stated with its summary, on a kind that names the summary beside
// the value, is the same request as the two options apart.
// A role it leaves without a field (`{ aggregate: "count" }`) is counted rows:
// omitted on a new plot, withdrawn on an edit.
// A part-of-whole kind colours its sectors by its category: a colour named
// without a category names the category. A colour of another field asks for
// a series, which its sectors cannot keep: the request is refused, naming
// the bars that draw it.
// A field splits the marks of a plot drawn one per category when some
// category's rows carry two values of it; a field constant within each
// category (a sector's own level) colours the marks without a series.
export function splitsCategories(rows, category, field) {
  if (!Array.isArray(rows) || typeof category !== "string") return true;
  const seen = new Map();
  for (const row of rows) {
    if (row === null || typeof row !== "object") continue;
    const key = JSON.stringify(row[category] ?? null), value = JSON.stringify(row[field] ?? null);
    if (!seen.has(key)) seen.set(key, value);
    else if (seen.get(key) !== value) return true;
  }
  return false;
}

// A plot's paths grouped within their colours (a line or area plot's
// `groupBy`) give way to a colour the groups would split: that colour is the
// series. One rule for create, editPlot and encodeColor.
export function groupGivesWayToColor(rows, groupBy, color) {
  const field = typeof color === "string" ? color : color?.field;
  const group = Array.isArray(groupBy) && groupBy.length === 1 ? groupBy[0] : groupBy;
  return typeof group === "string" && typeof field === "string" && group !== field && Array.isArray(rows) &&
    rows.some(row => row !== null && typeof row === "object" && Object.hasOwn(row, field)) &&
    splitsCategories(rows, group, field);
}

function readPartOfWholeColor(program, { operation, out }) {
  const kind = plotKindOfAction(operation);
  if (kind === undefined || PLOT_KINDS[kind].totals !== true) return;
  const color = spec(out.color)?.field;
  if (typeof color !== "string") return;
  if (out.category === undefined) {
    out.category = out.color;
    delete out.color;
    return;
  }
  const category = spec(out.category)?.field;
  if (category === undefined || category === color) return;
  const data = typeof out.data === "string" ? out.data : currentDataId(program);
  if (!splitsCategories(findDataset(program, data)?.values, category, color)) return;
  const measure = spec(out.value);
  const statistic = out.aggregate ?? measure?.aggregate ?? (measure?.field === undefined ? "count" : "sum");
  const bars = { ...(out.id === undefined ? {} : { id: out.id }), ...(out.data === undefined ? {} : { data: out.data }),
    x: category, y: measure?.field === undefined ? { field: category, aggregate: "count" } : { field: measure.field, aggregate: statistic },
    color };
  const call = workingCall(program, [{ action: "createBarPlot", options: bars }]);
  throw annotateError(new Error(
    `${operation} cannot separate its sectors by "${color}": a ${kind} plot draws one sector per category ` +
    `("${category}") and has no series.${call === undefined ? "" : ` Use ${callText(call)}.`}`
  ), { code: "incompatible-resource", reason: "series-not-kept", optionPath: "color", field: color, channel: "color",
    ...useDetails(call) });
}

function liftOwnMeasures({ entry, operation, out, editing }) {
  if (entry.summary !== "summary" && entry.summary !== "aggregate") return;
  const lifted = liftMeasure(out, operation, entry.summary, entry.measures ?? ["value"]);
  for (const [option, value] of Object.entries(lifted)) {
    if (value === undefined && !editing) delete out[option]; else out[option] = value;
  }
}

// A summarizing kind draws the statistics its kind lists (plotKinds
// `statistics`), the one list editPlot and switchMark check too: any other is
// refused with that list. `false` in a measure, where the kind draws values
// unsummarized, is that: the measure without a summary. A part-of-whole kind
// says itself why a mean is not part of its whole.
function checkStatistic({ operation, out }) {
  const kind = plotKindOfAction(operation);
  const statistics = kind === undefined ? undefined : kindStatistics(kind);
  if (statistics === undefined) return;
  const definition = PLOT_KINDS[kind];
  const places = definition.summarized !== undefined ? [[definition.summarized]]
    : definition.spelling === "grid" ? [["color", "aggregate"]] : [["x", "aggregate"], ["y", "aggregate"]];
  for (const [option, key] of places) {
    const holder = key === undefined ? out : spec(out[option]);
    const value = holder?.[key ?? option];
    if (value === undefined) continue;
    if (drawsStatistic(kind, value)) {
      if (value === false && key !== undefined) {
        const { [key]: _none, ...rest } = holder;
        void _none;
        out[option] = rest;
      }
      continue;
    }
    if (definition.totals === true && typeof value === "string") continue;
    // A parameter object the kind takes, but malformed, says what is wrong with it.
    if (statistics.parameters && isPlainObject(value)) validateAggregate(value);
    const path = key === undefined ? option : `${option}.${key}`;
    throw annotateError(new Error(
      `${operation} cannot draw ${show(value)} as its statistic: a ${kind} plot draws ` +
      `${statistics.parameters ? "an aggregate operation or parameter object" : statistics.operations.map(name => `"${name}"`).join(", ")}` +
      `${statistics.none ? ", or false for none" : ""}.`
    ), { code: "invalid-value", reason: "statistic-unsupported", optionPath: path, candidates: statistics.candidates,
      use: operation });
  }
}

// A kind that draws one mark per row has no summary: a measured position
// stated with an aggregate asks for one.
function refuseUnsummarized({ entry, operation, out }) {
  if (entry.summary !== undefined) return;
  for (const channel of ["x", "y", "value", "theta", "radius", "field"]) {
    if (spec(out[channel])?.aggregate !== undefined) {
      throw noSuchRole(operation, entry, "aggregate", { path: `${channel}.aggregate` });
    }
  }
}

/**
 * The changes an `editPlot` request states, in the words of the plot's create
 * action. Words the revision of a switchable kind reads as roles itself (a
 * category, a value, a summary, and a turn where the kind has one) are left
 * to it.
 */
export function restateRoleWords(program, operation, changes, current = {}, target = undefined, asked = undefined) {
  const entry = TABLE[operation];
  if (entry === undefined) return changes;
  const kind = plotKindOfAction(operation);
  const skip = kind === undefined ? [] : [...SHARED_WORDS.filter(word => !entry.own.includes(word)),
    ...(["positions", "category"].includes(PLOT_KINDS[kind].spelling) ? ["orientation"] : [])]
    .filter(word => hasRole(entry, word));
  try {
    return readRoleWords(program, operation, changes, { current, skip,
      asked: asked === undefined ? undefined : { operation: asked, target } });
  } catch (error) {
    // On a plot that exists, the kind with the role is reached by redrawing
    // the plot as that kind, when the plot can be redrawn as it: the call to
    // name is then that switchMark, with the role. A create action is no way
    // to revise the plot there is, so without one the refusal names no call.
    const details = getErrorDetails(error);
    const to = details?.reason === "no-such-role" && details.use !== undefined ? plotKindOfAction(details.use) : undefined;
    if (to === undefined) throw error;
    const word = details.optionPath?.split(".")[0];
    const call = workingCall(program, [{ action: "switchMark", options: { ...(target === undefined ? {} : { target }), to,
      ...(word !== undefined && changes[word] !== undefined ? { [word]: changes[word] } : {}) } }]);
    const { use: _use, ...rest } = details;
    void _use;
    if (call === undefined) {
      restateErrorDetails(error, rest);
      throw error;
    }
    throw restateErrorDetails(new Error(`${error.message} Redraw the plot as one: ${callText(call)}.`), { ...rest, ...useDetails(call) });
  }
}

// A request that names no data is read with the data its fields choose.
const readCreateArguments = (program, args, operation) => {
  // A plot drawn from rows or from a layout (`rows`: the roles of its rows)
  // reads rows where the request states one of those roles; a request that
  // states none draws the layout, and no data is chosen for it.
  const entry = TABLE[operation];
  const readsRows = entry?.rows === undefined || (isPlainObject(args) && entry.rows.some(word => args[word] !== undefined));
  const data = program.actionStack.length === 0 && entry?.own.includes("data") && readsRows
    ? chooseUntargetedData(program, args, operation) : undefined;
  const given = data === undefined ? args : carryPositionScaleBindings(args, { ...args, data });
  return carryPositionScaleBindings(given, readRoleWords(program, operation, given));
};

/**
 * Register the shared reading for every complete-plot action of a program
 * class. The reading belongs to the action, so the Full and Basic programs
 * share it.
 */
export function registerRoleWords(ProgramClass) {
  for (const name of Object.getOwnPropertyNames(ProgramClass.prototype)) {
    if (!isPlotCreator(name) || TABLE[name] === undefined) continue;
    registerActionArgumentReader(name, readCreateArguments);
  }
}
