import { isPlainObject } from "../../core/immutable.js";
import { SCALAR_AGGREGATE_OPERATIONS, validateAggregate } from "../../grammar/aggregate.js";
import { binnedPositionChannel } from "../../grammar/binnedPosition.js";

// What every plot kind has in common, so one kind can be rebuilt as another.
//
// A plot answers the same few questions whatever its marks are:
//   along        the variable the marks are laid out along (a category or a
//                continuous variable), with its field type
//   value        the variable that is measured, with the aggregate if any
//   series       the variable that separates the marks into series
//   orientation  "vertical" when `along` runs on x, "horizontal" on y
//
// Each kind below names its complete-plot action and says how that action
// spells those roles. Switching kind is then one rule for all of them: read
// the roles out of the current plot, write them in the new kind's options.
// A kind is added here once and is reachable from every other kind.

const DISCRETE = new Set(["nominal", "ordinal"]);

function spec(value) {
  if (typeof value === "string") return { field: value };
  return isPlainObject(value) ? value : undefined;
}

function fieldOf(value) {
  if (Array.isArray(value)) return typeof value[0] === "string" ? value[0] : undefined;
  return spec(value)?.field;
}

// A statistic as a request states it: an operation, a parameter object
// (`{ op: "quantile", probability }`), or `false` for none.
export function isStatistic(value) {
  return typeof value === "string" || value === false || isPlainObject(value) && typeof value.op === "string";
}

export function isDiscrete(role) {
  return DISCRETE.has(role?.fieldType);
}

function typed(value, context) {
  const entry = spec(value);
  if (typeof entry?.field !== "string") return undefined;
  return { field: entry.field, fieldType: entry.fieldType ?? context.fieldType(entry.field),
    ...(entry.aggregate === undefined ? {} : { aggregate: entry.aggregate }) };
}

function measure(role) {
  if (role === undefined) return undefined;
  return { field: role.field, ...(role.aggregate === undefined ? {} : { aggregate: role.aggregate }) };
}

function seriesOf(options, context, taken = []) {
  for (const key of ["groupBy", "color", "split"]) {
    const field = fieldOf(options[key]);
    if (typeof field === "string" && !taken.includes(field) && context.hasField(field)) return { field };
  }
  return undefined;
}

// Two position options: the measured one is the aggregated one, else the
// continuous one that faces a category, else y.
function readPositions(options, context, { partial = false, along: laidAlong, orientation } = {}) {
  const x = typed(options.x, context);
  const y = typed(options.y, context);
  if (x === undefined && y === undefined) return undefined;
  // One position named beside a request says which role it is by what it is:
  // a category lays the marks along its axis, a measure is what they show.
  // Where the kind lays its marks along a measure too, what it is cannot say:
  // the axis it was named on does, in the plot's orientation as it stands.
  const lone = partial && options.valueChannel === undefined && (x === undefined) !== (y === undefined) ? x ?? y : undefined;
  if (lone !== undefined) {
    // A date is where a mark stands, never what it measures.
    const measured = laidAlong === "continuous" && lone.aggregate === undefined && !isDiscrete(lone)
      ? (x !== undefined) === (orientation === "horizontal")
      : lone.aggregate !== undefined || lone.fieldType === "quantitative";
    return {
      ...(measured ? { value: measure(lone) } : { along: { field: lone.field, fieldType: lone.fieldType } }),
      orientation: (x !== undefined) === measured ? "horizontal" : "vertical",
      series: seriesOf(options, context, [measured ? undefined : lone.field])
    };
  }
  const valueOnX = options.valueChannel === "x" || options.valueChannel === undefined && (
    y === undefined || x?.aggregate !== undefined ||
    x !== undefined && y.aggregate === undefined && isDiscrete(y) && !isDiscrete(x) ||
    x !== undefined && y.aggregate === undefined && y.fieldType === "temporal" && x.fieldType === "quantitative");
  const [along, value] = valueOnX ? [y, x] : [x, y];
  return {
    ...(along === undefined ? {} : { along: { field: along.field, fieldType: along.fieldType } }),
    ...(value === undefined ? {} : { value: measure(value) }),
    orientation: valueOnX ? "horizontal" : "vertical",
    series: seriesOf(options, context, [along?.field])
  };
}

// `partial`: options given beside a request, not a whole request, so a
// missing value says nothing (a whole pie request without one counts rows).
function readCategoryValue(aggregateKey) {
  return (options, context, { partial = false } = {}) => {
    const category = typed(options.category, context);
    // `value: { field, aggregate }` states the summary the way a position channel does.
    const aggregate = isStatistic(options[aggregateKey]) ? options[aggregateKey]
      : isStatistic(options.value?.aggregate) ? options.value.aggregate : undefined;
    const field = fieldOf(options.value);
    // An aggregate named alone beside a request revises the value it has.
    if (partial && field === undefined && category === undefined && aggregate !== undefined) return { aggregate };
    return {
      ...(category === undefined ? {} : { along: { field: category.field,
        fieldType: isDiscrete(category) ? category.fieldType : "nominal" } }),
      ...(field === undefined
        ? (aggregate === "count" || aggregateKey === "aggregate" && !partial ? { value: { aggregate: "count" } } : {})
        : { value: { field, ...(aggregate !== undefined ? { aggregate }
          : aggregateKey === "aggregate" ? { aggregate: "sum" } : {}) } }),
      orientation: options.orientation ?? context.orientationOf(category?.field),
      series: seriesOf(options, context, [category?.field])
    };
  };
}

// A kind measured along one field may lay it along either axis: "horizontal"
// lays the field along y, the way a horizontal bar lays its category there.
// `turn` is the option the kind's action is turned with and the values it
// takes for each orientation; the role table reads the same spelling.
const OWN_ORIENTATION = Object.freeze({ word: "orientation", vertical: "vertical", horizontal: "horizontal" });
const DENSITY_CHANNEL = Object.freeze({ word: "densityChannel", vertical: "y", horizontal: "x" });

function turnOf(turn, options) {
  const said = turn === undefined ? undefined : options[turn.word];
  return said === undefined ? undefined : said === turn.horizontal ? "horizontal" : "vertical";
}

function turned(turn, roles) {
  return turn !== undefined && roles.orientation === "horizontal" ? { [turn.word]: turn.horizontal } : {};
}

function readField(turn) {
  return (options, context) => {
    const field = typeof options.field === "string" ? options.field : undefined;
    const orientation = turnOf(turn, options);
    return { ...(field === undefined ? {} : { value: { field } }), series: seriesOf(options, context, [field]),
      ...(orientation === undefined ? {} : { orientation }) };
  };
}

function position(role) {
  return role.fieldType === undefined ? role.field : { field: role.field, fieldType: role.fieldType };
}

// `false`: the value is drawn as it is, without a summary.
function measured(role, aggregates = true) {
  return aggregates && role.aggregate !== undefined && role.aggregate !== false
    ? { field: role.field, aggregate: role.aggregate } : role.field;
}

function placed(roles, along, value) {
  return roles.orientation === "horizontal" ? { x: value, y: along } : { x: along, y: value };
}

function colored(roles) {
  return roles.series === undefined ? {} : { color: roles.series.field };
}

function grouped(roles) {
  const field = roles.series?.field ?? (isDiscrete(roles.along) ? roles.along.field : undefined);
  return field === undefined ? {} : { groupBy: field };
}

function writePositions({ aggregates = true, series = colored } = {}) {
  return roles => ({ ...placed(roles, position(roles.along), measured(roles.value, aggregates)), ...series(roles) });
}

function writeTypedPositions(roles) {
  return placed(roles, { field: roles.along.field, fieldType: roles.along.fieldType },
    { field: roles.value.field, fieldType: "quantitative" });
}

function writeCategoryValue(aggregateKey, series = () => ({})) {
  return roles => ({
    ...series(roles),
    category: roles.along.field,
    // Counted rows name no field where the count is the whole request.
    ...(roles.value?.field === undefined || aggregateKey === "aggregate" && roles.value.aggregate === "count"
      ? {} : { value: roles.value.field }),
    ...(roles.value?.aggregate === undefined || aggregateKey === "aggregate" && roles.value.aggregate === "sum" &&
      roles.value.field !== undefined ? {} : { [aggregateKey]: roles.value.aggregate }),
    ...(aggregateKey === "summary" ? { orientation: roles.orientation ?? "vertical" } : {})
  });
}

const CATEGORY = Object.freeze({ along: "category", value: true });
const POSITIONS = Object.freeze({ along: "any", value: true });
const CONTINUOUS = Object.freeze({ along: "continuous", value: true });
const FIELD = Object.freeze({ value: true });

// How a kind's create action is told to separate its marks by one more field.
// A kind without `split` draws one mark per category and has no series.
const BY_COLOR = field => ({ color: field });
const BY_GROUP = field => ({ groupBy: field });
const BY_GROUP_AND_COLOR = field => ({ groupBy: field, color: field });

// `statistics`: what a kind draws as the value's statistic. `none` whether it
// draws the value unsummarized (`aggregate: false`); `operations` the ones it
// takes (else any aggregate operation or parameter object). A kind without it
// takes no statistic (one carried by `aggregates: false` excepted).
const ANY_STATISTIC = Object.freeze({ none: true });
const SUMMARIZED = Object.freeze({ none: false });
export const ENDPOINT_STATISTICS = Object.freeze({ none: true, operations: Object.freeze(["mean", "median", "sum", "min", "max"]) });
const TOTALS = Object.freeze({ none: false, operations: Object.freeze(["count", "sum"]) });

// `seriesKind`: of a kind without a series, the kind that draws its roles
// with one, which a request for a series is pointed to.
// `needs.along`: "category" a discrete variable, "any" a variable of any type.
// `aggregates: false`: the action draws one mark per row and takes no summary,
// so an aggregated value is summarized into its own dataset first. An action
// that takes `{ field, aggregate }` (an area, a heatmap) summarizes itself.
// `axes`: where the roles sit; "field" kinds measure along x and count on y,
// or, those with a `turn` turned horizontal, measure along y and count on x.
export const PLOT_KINDS = Object.freeze({
  bar: { action: "createBarPlot", spelling: "positions", mark: "bar", needs: CATEGORY, read: readPositions, write: writePositions(),
    split: BY_COLOR, statistics: SUMMARIZED },
  line: { action: "createLinePlot", spelling: "positions", mark: "line", needs: POSITIONS, read: readPositions, write: writePositions(),
    split: BY_COLOR, statistics: ANY_STATISTIC },
  area: { action: "createAreaPlot", spelling: "positions", mark: "area", needs: POSITIONS, read: readPositions,
    write: roles => ({ ...placed(roles, position(roles.along), measured(roles.value)),
      ...(roles.orientation === "horizontal" ? { valueChannel: "x" } : {}),
      ...(roles.series === undefined ? {} : { groupBy: roles.series.field, color: roles.series.field }) }),
    split: BY_GROUP_AND_COLOR, statistics: ANY_STATISTIC },
  point: { action: "createScatterPlot", spelling: "positions", mark: "point", needs: POSITIONS, aggregates: false, read: readPositions,
    write: writePositions({ aggregates: false }), split: BY_COLOR },
  dot: { action: "createDotPlot", spelling: "category", summarized: "summary", needs: CATEGORY, read: readCategoryValue("summary"),
    write: writeCategoryValue("summary", colored), split: BY_COLOR, statistics: ENDPOINT_STATISTICS },
  lollipop: { action: "createLollipopPlot", spelling: "category", summarized: "summary", needs: CATEGORY, read: readCategoryValue("summary"),
    write: writeCategoryValue("summary", colored), split: BY_COLOR, statistics: ENDPOINT_STATISTICS },
  pie: { action: "createPiePlot", spelling: "category", summarized: "aggregate", mark: "arc", needs: { along: "category" }, polar: true, totals: true,
    seriesKind: "bar",
    read: readCategoryValue("aggregate"), write: writeCategoryValue("aggregate"), statistics: TOTALS },
  rose: { action: "createRosePlot", spelling: "category", summarized: "aggregate", needs: { along: "category" }, polar: true, totals: true,
    seriesKind: "bar",
    read: readCategoryValue("aggregate"), write: writeCategoryValue("aggregate"), statistics: TOTALS },
  radialBar: { action: "createRadialBarPlot", spelling: "category", summarized: "aggregate", needs: { along: "category" }, polar: true, totals: true,
    seriesKind: "bar",
    read: readCategoryValue("aggregate"), write: writeCategoryValue("aggregate"), statistics: TOTALS },
  histogram: { action: "createHistogram", spelling: "field", needs: FIELD, axes: "field", read: readField(OWN_ORIENTATION),
    turn: OWN_ORIENTATION, write: roles => ({ field: roles.value.field, ...turned(OWN_ORIENTATION, roles) }), split: BY_COLOR },
  density: { action: "createDensityPlot", spelling: "field", needs: FIELD, axes: "field", read: readField(DENSITY_CHANNEL),
    turn: DENSITY_CHANNEL, write: roles => ({ field: roles.value.field, ...grouped(roles), ...turned(DENSITY_CHANNEL, roles) }),
    split: BY_GROUP_AND_COLOR },
  ecdf: { action: "createECDFPlot", spelling: "field", needs: FIELD, axes: "field", read: readField(),
    write: roles => ({ field: roles.value.field, ...grouped(roles) }), split: BY_GROUP_AND_COLOR },
  // A box or violin plot coloured by a second field stands one distribution
  // per category and series side by side in the band (grouped boxes). Like
  // every create facade, it draws the default guides unless told not to.
  // A box's `summary` names its precomputed summary columns: its own word.
  box: { action: "createBoxPlot", spelling: "positions", own: ["summary"], needs: CATEGORY, aggregates: "ignored", read: readPositions,
    write: writeTypedPositions, split: BY_COLOR },
  violin: { action: "createViolinPlot", spelling: "positions", needs: CATEGORY, aggregates: "ignored", read: readPositions,
    write: writeTypedPositions, split: BY_COLOR },
  gradient: { action: "createGradientPlot", spelling: "positions", needs: CATEGORY, aggregates: "ignored", read: readPositions,
    write: writeTypedPositions, seriesKind: "box" },
  strip: { action: "createStripPlot", spelling: "positions", needs: CATEGORY, aggregates: "ignored", read: readPositions,
    write: writePositions({ aggregates: false }), split: BY_COLOR },
  beeswarm: { action: "createBeeswarmPlot", spelling: "positions", needs: CATEGORY, aggregates: "ignored", read: readPositions,
    write: writePositions({ aggregates: false }), split: BY_COLOR },
  raincloud: { action: "createRaincloudPlot", spelling: "category", summarized: "summary", needs: CATEGORY, aggregates: "ignored",
    seriesKind: "box",
    read: readCategoryValue("summary"),
    write: roles => ({ category: roles.along.field, value: roles.value.field,
      orientation: roles.orientation ?? "vertical" }) },
  regression: { action: "createRegressionPlot", spelling: "positions", needs: CONTINUOUS, aggregates: "ignored", read: readPositions,
    write: writePositions({ aggregates: false }), split: BY_COLOR },
  heatmap: { action: "createHeatmap", spelling: "grid", mark: "rect", needs: { along: "category", value: true, series: true },
    read: (options, context) => {
      const x = typed(options.x, context);
      const y = typed(options.y, context);
      const color = typed(options.color, context);
      return { ...(x === undefined ? {} : { along: { field: x.field, fieldType: x.fieldType } }),
        ...(y === undefined ? {} : { series: { field: y.field } }),
        ...(color === undefined ? {} : { value: measure(color) }), orientation: "vertical" };
    },
    write: roles => ({ x: roles.along.field, y: roles.series.field,
      color: { field: roles.value.field, fieldType: "quantitative",
        ...(roles.value.aggregate === undefined ? {} : { aggregate: roles.value.aggregate }) } }),
    statistics: ANY_STATISTIC }
});

/**
 * The statistics a kind draws, one list for its create action, editPlot and
 * switchMark alike: `operations` by name, whether it takes a parameter object
 * (`parameters`), `false` for none where it draws values unsummarized, and the
 * `candidates` a refusal names. `undefined` for a kind that takes none.
 */
export function kindStatistics(kind) {
  const statistics = PLOT_KINDS[kind]?.statistics;
  if (statistics === undefined) return undefined;
  const operations = statistics.operations ?? SCALAR_AGGREGATE_OPERATIONS;
  return { operations, parameters: statistics.operations === undefined, none: statistics.none === true,
    candidates: [...operations, ...(statistics.none ? [false] : [])] };
}

/** Whether `kind` draws `value` as its statistic. */
export function drawsStatistic(kind, value) {
  const statistics = kindStatistics(kind);
  if (statistics === undefined) return false;
  if (value === false) return statistics.none;
  if (typeof value === "string") return statistics.operations.includes(value);
  if (!isPlainObject(value) || !statistics.parameters) return false;
  try { validateAggregate(value); return true; } catch { return false; }
}

// `spelling` says how a kind's create action names its roles: "positions" by
// channel (x, y), "category" as a category and a value, "field" as one
// measured field, "grid" as two categories and a colour.
const ROLE_OPTIONS = Object.freeze({
  positions: { along: "x", value: "y", series: "color" },
  category: { along: "category", value: "value", series: "color" },
  field: { value: "field", series: "color" },
  grid: { along: "x", value: "color", series: "y" }
});

// The words every plot answers to, whatever its own create action calls them:
// a category, a value (a field, or `{ field, aggregate }`), and the summary
// taken per category under either of the names the create actions give it.
export const SHARED_WORDS = Object.freeze(["category", "value", "summary", "aggregate"]);
const readShared = readCategoryValue("summary");

/**
 * Role words a kind's create action does not take, split from the rest of a
 * request and read as roles. `undefined` when the request has none.
 */
export function sharedRoles(kind, changes, context) {
  const definition = PLOT_KINDS[kind];
  const own = new Set([...Object.values(ROLE_OPTIONS[definition.spelling]), definition.summarized, ...(definition.own ?? [])]);
  const foreign = Object.keys(changes).filter(word => SHARED_WORDS.includes(word) && !own.has(word));
  if (foreign.length === 0) return undefined;
  const said = {};
  for (const word of foreign) said[word === "aggregate" ? "summary" : word] = changes[word];
  const { along, value, aggregate } = readShared(said, context, { partial: true });
  const rest = Object.fromEntries(Object.entries(changes).filter(([word]) => !foreign.includes(word)));
  return { words: foreign, rest, roles: { ...(along === undefined ? {} : { along }), ...(value === undefined ? {} : { value }),
    ...(aggregate === undefined ? {} : { aggregate }) } };
}

/** The option of a kind's create action that names one role. */
export function roleOption(kind, role) {
  return ROLE_OPTIONS[PLOT_KINDS[kind].spelling][role];
}

/** The options that make a kind's create action separate its marks by `field`, or undefined when it has no series. */
export function splitOptions(kind, field) {
  return PLOT_KINDS[kind]?.split?.(field);
}

/** The option names by which any kind is told its series. */
export const SERIES_OPTIONS = Object.freeze(["color", "groupBy", "split"]);

/**
 * The field that tells a kind's marks apart. A plot measured along one field
 * has no category axis: the category that named its marks separates them.
 */
export function seriesField(kind, roles) {
  return roles.series?.field ??
    (PLOT_KINDS[kind].spelling === "field" && isDiscrete(roles.along) ? roles.along.field : undefined);
}

/** Whether `kind` can draw one mark per value of a series field. */
export function drawsSeries(kind) {
  const definition = PLOT_KINDS[kind];
  // A kind that needs a second category places the series itself.
  if (definition.needs.series === true) return true;
  return definition.split !== undefined;
}

/**
 * The guide options a plot shows: those it was created with, and for a kind
 * whose create action draws guides only when asked, none when it was not asked.
 */
export function shownGuides(kind, guides) {
  return guides === undefined && PLOT_KINDS[kind]?.guidesWhenAsked === true ? false : guides;
}

/** The request that makes `kind` draw these roles, its series included. */
export function spellRoles(kind, roles, { series = true } = {}) {
  const apart = series ? seriesField(kind, roles) : undefined;
  return { ...PLOT_KINDS[kind].write(roles), ...(apart === undefined ? {} : splitOptions(kind, apart)) };
}

/** Whether an action takes its positions as `x` and `y` options. */
export function takesPositionOptions(action) {
  const kind = plotKindOfAction(action);
  return kind !== undefined && ["positions", "grid"].includes(PLOT_KINDS[kind].spelling);
}

const ALIASES = Object.freeze({ scatter: "point", points: "point", bars: "bar", lines: "line" });

export function plotKindNames() {
  return Object.keys(PLOT_KINDS);
}

export function resolvePlotKind(name) {
  const kind = ALIASES[name] ?? name;
  return Object.hasOwn(PLOT_KINDS, kind) ? kind : undefined;
}

export function plotKindOfAction(action) {
  return Object.keys(PLOT_KINDS).find(kind => PLOT_KINDS[kind].action === action);
}

export function plotKindOfMark(type) {
  return Object.keys(PLOT_KINDS).find(kind => PLOT_KINDS[kind].mark === type);
}

// What an assembled histogram's encoder was told beside its field, in the
// words of `createHistogram`: its bins, its weight and its stack. A revision
// that does not restate them keeps them, as it keeps a created histogram's.
function histogramStatement(layer) {
  const binned = binnedPositionChannel(layer);
  const along = layer.encoding[binned];
  const measure = layer.encoding[binned === "x" ? "y" : "x"];
  const bin = along.bin ?? {};
  // The stack is drawn as the layer's layout: said back in the encoder's word.
  const stack = { fill: "normalize", center: "center", overlay: null }[layer.layout?.mode];
  return {
    ...(bin.boundaries !== undefined ? { binBoundaries: bin.boundaries }
      : bin.step !== undefined ? { binStep: bin.step }
        : bin.maxBins !== undefined ? { maxBins: bin.maxBins } : {}),
    ...(along.weight === undefined ? {} : { weight: along.weight }),
    ...(stack !== undefined ? { stack }
      : measure?.stack === undefined || measure.stack === "zero" ? {} : { stack: measure.stack })
  };
}

/**
 * The options a mark assembled from encoders would be created with as `kind`,
 * beyond its roles: what its encoders were told that the roles do not carry.
 */
export function statedOptionsOfLayer(kind, layer, written = {}) {
  if (kind === "histogram") return histogramStatement(layer);
  // A bar binned along a position and measured by a statistic: the position
  // keeps its bins, as the position of the create request states them.
  const binned = binnedPositionChannel(layer);
  if (kind !== "bar" || binned === undefined || spec(written[binned]) === undefined) return {};
  return { [binned]: { ...spec(written[binned]), bin: layer.encoding[binned].bin } };
}

/**
 * The kind a mark assembled from encoders is: its mark type's kind, read with
 * its encodings. Bars binned along a position are a histogram (the plot
 * `createHistogram` makes of the same mark and encoder), so they are revised
 * and turned as one, not as bars that lack a category.
 */
export function plotKindOfLayer(layer) {
  const kind = plotKindOfMark(layer?.mark?.type);
  if (kind !== "bar") return kind;
  const binned = binnedPositionChannel(layer);
  if (binned === undefined) return kind;
  // Bins that measure another field's statistic are binned bars, not counts.
  const measure = layer.encoding[binned === "x" ? "y" : "x"];
  return measure?.aggregate === undefined || measure.aggregate === "count" ? "histogram" : kind;
}

// The channels the two position roles sit on, for one kind and orientation.
export function roleChannels(kind, roles) {
  const definition = PLOT_KINDS[kind];
  if (definition === undefined || definition.polar === true) return {};
  if (definition.axes === "field") return { value: definition.turn !== undefined && roles.orientation === "horizontal" ? "y" : "x" };
  if (kind === "heatmap") return { along: "x" };
  return roles.orientation === "horizontal" ? { along: "y", value: "x" } : { along: "x", value: "y" };
}

// Roles a layer assembled from encoders carries: the same reading, taken from
// its position encodings instead of a creation request.
export function readLayerRoles(layer, context, kind = plotKindOfLayer(layer)) {
  const encoding = layer.encoding ?? {};
  const entry = channel => encoding[channel]?.field === undefined ? undefined : {
    field: encoding[channel].field, fieldType: encoding[channel].fieldType,
    ...(encoding[channel].aggregate === undefined ? {} : { aggregate: encoding[channel].aggregate })
  };
  if (layer.mark?.type === "arc") {
    const category = encoding.color?.field ?? encoding.theta?.field;
    if (category === undefined) return undefined;
    return { along: { field: category, fieldType: "nominal" }, value: { aggregate: "count" } };
  }
  const options = { ...(entry("x") === undefined ? {} : { x: entry("x") }), ...(entry("y") === undefined ? {} : { y: entry("y") }) };
  // A histogram measures the field it bins. Bars whose bins are measured by
  // another field's statistic are laid along the binned position, as the bar
  // plot made with `{ field, bin }` there is.
  const binned = binnedPositionChannel(layer);
  if (binned !== undefined && (kind !== "bar" || encoding[binned === "x" ? "y" : "x"]?.field === undefined)) {
    return { value: { field: encoding[binned].field }, orientation: binned === "y" ? "horizontal" : "vertical" };
  }
  const roles = readPositions(binned === undefined ? options : { ...options, valueChannel: binned === "x" ? "y" : "x" }, context);
  if (roles === undefined) return undefined;
  const series = [encoding.color?.field, encoding.group?.field]
    .find(field => typeof field === "string" && field !== roles.along?.field);
  return { ...roles, series: series === undefined ? undefined : { field: series } };
}
