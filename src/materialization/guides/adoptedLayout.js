import { annotateError, getErrorDetails } from "../../core/diagnostics.js";
import { LEAST_SHARED_PLOT, MINIMUM_PLOT_SIZE, normalizeResponsiveCanvas } from "../../grammar/responsiveCanvas.js";

// Failures that more guide space, a smaller plot or a label fallback can cure.
// Each source annotates its own reason; messages are never parsed here.
const GUIDE_SPACE_REASONS = Object.freeze([
  "canvas-overflow", "guide-space", "guide-collision", "label-overlap", "layout-unsatisfied"
]);

export function isGuideSpaceError(error) {
  const details = getErrorDetails(error);
  return GUIDE_SPACE_REASONS.includes(details?.reason) && details.requiresExplicitCanvas !== true;
}

// Only a single chart with a fixed outer size adopts: an exact inner plot grows
// its Canvas instead, and facet cells or composition children follow their owner.
export function canAdoptMeasuredLayout(program) {
  const canvas = program.materializationConfigs.canvas;
  return canvas?.margin !== undefined && canvas.plot === undefined && canvas.responsive === undefined &&
    canvas.layout !== "strict" && program.context.strictGuideLayout !== true &&
    program.compositionSpec === undefined &&
    program.context.facetMaterialization === undefined && program.context.compositionCollectedLegends === undefined &&
    program.graphicSpec.objects.canvas?.type === "canvas";
}

/**
 * Run `apply` on `program` laid out exactly: its margins hold every guide or
 * the layout refuses, and it never adopts measured layout to make them hold.
 * The program returned keeps the context `program` had.
 */
/**
 * Whether guides keep the offsets their author wrote exactly, refusing what
 * collides: a strict Canvas, or a strict probe of a layout not yet adopted.
 * Everywhere else an authored offset is a minimum.
 */
export function keepsAuthoredGuideOffsets(program) {
  return program.materializationConfigs.canvas?.layout === "strict" ||
    program.context.strictGuideLayout === true && !hasAdoptedLayout(program);
}

/**
 * Whether an authored guide offset is a minimum the layout may raise: in
 * adopted layout, and around an exact plot, whose margins grow to hold what
 * the raised guide then needs.
 */
export function raisesAuthoredGuideOffsets(program) {
  return hasAdoptedLayout(program) ||
    program.materializationConfigs.canvas?.plot !== undefined && !keepsAuthoredGuideOffsets(program);
}

export function withExactGuideLayout(program, apply) {
  if (program.context.strictGuideLayout === true) return apply(program);
  const result = apply(program._withContext({ strictGuideLayout: true }));
  const { strictGuideLayout: _exact, ...context } = result.context;
  return result._clone({ context });
}

/** Whether a chart, or any chart a composition is built from, asked for exact layout. */
export function asksStrictLayout(program) {
  return program.compositionSpec === undefined ? program.materializationConfigs.canvas?.layout === "strict"
    : program.compositionSpec.children.some(id => asksStrictLayout(program.children[id]));
}

// The adopted plot keeps the usual minimum, or half of a Canvas too small for it.
export function adoptedResponsivePolicy({ width, height }) {
  return normalizeResponsiveCanvas({ minPlotSize: {
    width: Math.min(MINIMUM_PLOT_SIZE.width, width / 2),
    height: Math.min(MINIMUM_PLOT_SIZE.height, height / 2)
  } });
}

// A Canvas whose size is its share of a figure (a facet cell, a view of a
// composition asked for a whole size) and not a size its author gave it.
export function sharesFigure(program) {
  return program.materializationConfigs.canvas?.shared !== undefined;
}

// The part of each pixel of the figure a view gets on each side: one of six
// rows gets a sixth of every pixel the figure is taller by. A figure has whole
// pixels a side, so a view that grows past its share grows to a whole count
// of these steps: six rows of one such size are a whole pixel count, whatever
// share they were asked for. Stated by the composition that shares the figure
// out; a whole pixel when it states none.
export function shareSteps(steps = {}, previous = {}) {
  const step = side => {
    const value = steps[side] ?? previous[side];
    return Number.isFinite(value) && value > 0 && value <= 1 ? value : 1;
  };
  return { width: step("width"), height: step("height") };
}

// The sizes a share grows to on one side: `at(0)` is the share, `at(count)`
// the count-th whole number of steps above it, and `to(value)` the least
// count whose size is at least `value`.
function shareSizes(share, step) {
  const per = 1 / step, parts = Math.abs(per - Math.round(per)) < 1e-9 ? Math.round(per) : undefined;
  const under = Math.floor(share / step + 1e-9);
  return {
    at: count => count === 0 ? share : parts === undefined ? (under + count) * step : (under + count) / parts,
    to: value => Math.max(0, Math.ceil(value / step - 1e-9) - under)
  };
}

// The least size on the steps of a share that is at least `needed`.
export function onShareSteps(share, needed, step) {
  const sizes = shareSizes(share, step);
  return needed > share ? sizes.at(sizes.to(needed)) : share;
}

// The least plot of a view that shares a figure: the figure is the size its
// author asked for, so a share too small for the usual minimum plot is kept
// while the view can be drawn in it at all.
export function leastSharedPolicy({ width, height }) {
  return normalizeResponsiveCanvas({ minPlotSize: {
    width: Math.min(LEAST_SHARED_PLOT.width, width / 2),
    height: Math.min(LEAST_SHARED_PLOT.height, height / 2)
  } });
}

export function adoptMeasuredLayout(program) {
  return program._withCanvasConfig({
    ...program.materializationConfigs.canvas,
    responsive: adoptedResponsivePolicy(program.graphicSpec.objects.canvas.properties),
    adoptedLayout: true
  });
}

// Layout the engine adopted, as opposed to a responsive policy the author
// chose. Its authored offsets are minimums and its margins may be released.
export function hasAdoptedLayout(program) {
  return program.materializationConfigs.canvas?.adoptedLayout === true;
}

// A Canvas that cannot hold its guides and the minimum plot at the size its
// author gave grows by what is missing: nothing is dropped, clipped or refused.
// The authored size stays the intent (`requestedSize`), so every later edit
// starts from it again and the Canvas returns to it once its guides fit.
const GROWTH_FACTOR = 1.5, GROWTH_STEP = 64, GROWTH_ATTEMPTS = 8, MEASURED_ATTEMPTS = 3, STEP_HALVINGS = 2, GROWTH_PADDING = 4;
// Growth stops where renderers stop: common raster surfaces end at this side
// length. Content that needs more is refused with that boundary named.
export const MAXIMUM_GROWN_SIDE = 16384;

export function requestedCanvasSize(program) {
  return program.materializationConfigs.canvas?.requestedSize;
}

function withCanvasSize(program, size, requested, policy = adoptedResponsivePolicy(requested ?? size)) {
  const { requestedSize: _requested, responsiveResult: _result, ...config } = program.materializationConfigs.canvas;
  const canvas = program.graphicSpec.objects.canvas.properties;
  let next = program;
  if (canvas.width !== size.width) next = next.editGraphics({ target: "canvas", property: "width", value: size.width });
  if (canvas.height !== size.height) next = next.editGraphics({ target: "canvas", property: "height", value: size.height });
  // The minimum plot follows the size the author gave, not the size grown to.
  return next._withCanvasConfig({ ...config, responsive: policy,
    ...(requested === undefined ? {} : { requestedSize: { width: requested.width, height: requested.height } }) });
}

// Back at the size the author gave, with no growth recorded. A share starts
// every layout from the usual minimum plot of its share, whatever plot an
// earlier layout left it.
export function atRequestedSize(program) {
  const requested = requestedCanvasSize(program);
  if (requested !== undefined) return withCanvasSize(program, requested);
  if (!sharesFigure(program)) return program;
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return withCanvasSize(program, { width, height });
}

const largerSide = side => Math.ceil(Math.max(side * GROWTH_FACTOR, side + GROWTH_STEP));

// What the failed layout measured it needs on each side: the side as it is
// where it does not fall short, and a little air for estimated text widths
// where it does.
function measuredSize(size, failure) {
  const { requiredCanvas: required, plotShortfall: shortfall } = getErrorDetails(failure) ?? {};
  const bounded = required !== undefined && [required.left, required.right, required.top, required.bottom].every(Number.isFinite);
  const finite = value => Number.isFinite(value) ? value : 0;
  // Only a side that falls short grows, with a little air for estimated text widths.
  const needed = (side, extent) => extent > side ? Math.ceil(extent) + GROWTH_PADDING : side;
  return {
    width: needed(size.width, Math.max(bounded ? required.right - Math.min(0, required.left) : 0, size.width + finite(shortfall?.width))),
    height: needed(size.height, Math.max(bounded ? required.bottom - Math.min(0, required.top) : 0, size.height + finite(shortfall?.height)))
  };
}

// The next size to try after `failure` at `size`: what the failed layout
// measured it needs when it says, and a larger step when it cannot.
function grownSize(size, failure, stepping) {
  const step = { width: largerSide(size.width), height: largerSide(size.height) };
  const measured = measuredSize(size, failure);
  // A measurement that asks for nothing more is not a cure, and measurements
  // that keep falling short are estimates; step instead.
  const stepped = stepping || measured.width === size.width && measured.height === size.height;
  const next = stepped ? step : measured;
  // A side the author already gave beyond the ceiling is kept as given.
  const capped = (side, given) => Math.max(given, Math.min(side, MAXIMUM_GROWN_SIDE));
  return { width: capped(next.width, size.width), height: capped(next.height, size.height), stepped };
}

// Growth on one side alone can leave a Canvas far from the shape its author
// gave. Once the grown sides differ by more than LOPSIDED_GROWTH in how much
// they grew, the requested shape is tried, first at the same area and then a
// step larger at a time while its longer side stays shorter than the longer
// side of the one-sided size and its area within SHAPE_AREA times that size's:
// content that re-wraps when it gets the other direction (a legend into
// columns, a title onto lines) fits a Canvas of the shape its author gave at
// about the area it needs, and content that does not (table rows, a title
// moved far along its side) keeps the one-sided size instead of a Canvas many
// times larger.
const LOPSIDED_GROWTH = 2, SHAPE_HALVINGS = 3, SHAPE_STEP = 1.25, SHAPE_AREA = 2;
function* requestedShapeStages(requested, grown, tried) {
  const wider = grown.width / requested.width, taller = grown.height / requested.height;
  if (Math.max(wider, taller) <= LOPSIDED_GROWTH * Math.min(wider, taller)) return undefined;
  const side = (given, scale) => Math.max(given, Math.min(Math.ceil(given * scale), MAXIMUM_GROWN_SIDE));
  const scaled = scale => ({ width: side(requested.width, scale), height: side(requested.height, scale) });
  const longest = Math.max(grown.width, grown.height);
  let low = 1, high = Math.sqrt(wider * taller);
  let { result } = yield* tried(scaled(high));
  while (result === undefined) {
    const next = high * SHAPE_STEP, size = scaled(next);
    if (Math.max(size.width, size.height) >= longest || size.width >= MAXIMUM_GROWN_SIDE || size.height >= MAXIMUM_GROWN_SIDE ||
        size.width * size.height > SHAPE_AREA * grown.width * grown.height) return undefined;
    low = high;
    high = next;
    ({ result } = yield* tried(size));
  }
  for (let halving = 0; result !== undefined && halving < SHAPE_HALVINGS; halving += 1) {
    const middle = (low + high) / 2, smaller = yield* tried(scaled(middle));
    if (smaller.result === undefined) low = middle;
    else { high = middle; result = smaller.result; }
  }
  return result;
}

// A refusal that leaves a layout transaction is that transaction's answer: the
// margins, measured layout and growth its Canvas allows were tried. A request
// refused for space outside any transaction has had none of them.
const settled = new WeakSet();
export function settleLayoutRefusal(error) {
  if (isGuideSpaceError(error)) settled.add(error);
  return error;
}
export function isUnsettledGuideSpaceError(error) {
  return isGuideSpaceError(error) && !settled.has(error);
}

// `attempt(program)` runs one whole layout transaction and throws a guide-space
// error when the Canvas is too small. Runs from the authored size upward.
export function* growCanvasStages(program, failure, attempt, known = new Map()) {
  const canvas = program.graphicSpec.objects.canvas.properties;
  const requested = requestedCanvasSize(program) ?? { width: canvas.width, height: canvas.height };
  const tried = function* (size) {
    const key = shareTrialKey(size);
    if (!known.has(key)) known.set(key, yield* canvasTrialStages(program, attempt, size, requested));
    return known.get(key);
  };
  let size = requested, last = failure;
  for (let index = 0; index < GROWTH_ATTEMPTS; index += 1) {
    const before = size;
    size = grownSize(size, last, index >= MEASURED_ATTEMPTS);
    if (size.width === before.width && size.height === before.height) break;
    let { result, error } = yield* tried(size);
    if (result === undefined) { last = error; continue; }
    // A step is a guess, so it overshoots: halve back toward the size that
    // failed. A measurement can overshoot too, when what it measured re-wraps
    // on the larger Canvas (a side legend into fewer, taller columns), so a
    // growth by more than one step is halved back the same way.
    let low = before, high = size;
    const overshoots = size.stepped || size.width - before.width > GROWTH_STEP || size.height - before.height > GROWTH_STEP;
    for (let halving = 0; overshoots && halving < STEP_HALVINGS; halving += 1) {
      const middle = { width: Math.ceil((low.width + high.width) / 2), height: Math.ceil((low.height + high.height) / 2) };
      const smaller = yield* tried(middle);
      if (smaller.result === undefined) low = middle;
      else { high = middle; result = smaller.result; }
    }
    return (yield* requestedShapeStages(requested, high, tried)) ?? result;
  }
  const final = annotateError(new Error(`${failure.message} Growing the Canvas to ${size.width}×${size.height} ` +
    `(at most ${MAXIMUM_GROWN_SIDE} pixels a side) did not make the room.`, { cause: failure }), getErrorDetails(failure));
  throw final;
}

const SIDES = Object.freeze(["width", "height"]);
// How many sizes one side is tried at before the view is taken not to be
// drawn by that side alone, and how often the room between a size that fails
// and one that draws is halved (24 halvings settle the ceiling in steps of a
// sixteenth of a pixel).
const SIDE_ATTEMPTS = 4, SIDE_HALVINGS = 24;

// The count of steps a drawn layout measures as the least that holds it: its
// Canvas less the plot it drew is the room its guides take, and the least
// plot is what the rest must leave.
function measuredLeast(result, side, sizes) {
  const layout = result?.materializationConfigs.canvas.responsiveResult;
  if (layout?.snapshot === undefined || layout.requiredPlotSize === undefined) return undefined;
  const { plot } = layout.snapshot;
  const extent = side === "width" ? plot.right - plot.left : plot.bottom - plot.top;
  const needed = result.graphicSpec.objects.canvas.properties[side] - extent + layout.requiredPlotSize[side];
  return Number.isFinite(needed) ? sizes.to(needed) : undefined;
}

// The least count of steps, above `low` (which fails) and at most `high`
// (which draws, as `result`), that still draws: `at(count)` is the size tried
// and `first` the first count tried between them. The count the drawn layout
// measures (`guess`) is tried first: when it draws, the count under it is
// tried; when it does not, or it is a count known to fail, the counts above
// the highest that fails are tried at doubling strides. A measurement that
// holds settles in two sizes, and a least size close to one that fails in a
// few, instead of a halving of the whole range each.
function* leastBetween(low, high, result, at, tried, first, guess) {
  let floor = low, least = high, drawn = result;
  const draws = function* (count) {
    const trial = yield* tried(at(count));
    if (trial.result === undefined) floor = count;
    else { least = count; drawn = trial.result; }
    return trial.result !== undefined;
  };
  if (Number.isFinite(guess)) {
    const start = Math.max(guess, floor + 1);
    if (start < least) {
      if (yield* draws(start)) {
        if (start - 1 > floor) yield* draws(start - 1);
      } else {
        for (let stride = 1; floor + stride < least; stride *= 2) {
          if (yield* draws(floor + stride)) break;
        }
      }
    }
  }
  let middle = first > floor && first < least ? first : Math.floor((floor + least) / 2);
  for (let halving = 0; halving < SIDE_HALVINGS && middle > floor && middle < least; halving += 1) {
    yield* draws(middle);
    middle = Math.floor((floor + least) / 2);
  }
  return { count: least, result: drawn };
}

// One side grown alone, the other kept as shared: the least size on the
// steps of the share that draws the view, or nothing when no size tried on
// this side does. The sizes tried depend only on the share and on what the
// view draws, never on a size the Canvas had before, so the same view asked
// for the same share grows to the same size. A side whose growth leaves the
// view short by as much as before (what it lacks grows with it) is not the
// side that holds it.
function* grownAlong(side, requested, sizes, failure, tried) {
  const at = count => ({ ...requested, [side]: sizes.at(count) });
  let low = 0, last = failure;
  for (let index = 0; index < SIDE_ATTEMPTS; index += 1) {
    // What the failed layout measured, then a step.
    const from = sizes.at(low);
    const measured = index < SIDE_ATTEMPTS - 1 ? measuredSize(at(low), last)[side] : from;
    const candidate = sizes.to(Math.min(measured > from ? measured : largerSide(from), MAXIMUM_GROWN_SIDE));
    if (!(candidate > low)) return undefined;
    const { result, error } = yield* tried(at(candidate));
    // A measurement carries a little air: the size just under it is tried first.
    if (result !== undefined) {
      return yield* leastBetween(low, candidate, result, at, tried,
        measured > from ? sizes.to(measured - GROWTH_PADDING - 1) : undefined, measuredLeast(result, side, sizes));
    }
    if (measured > from && measuredSize(at(candidate), error)[side] - sizes.at(candidate) >= measured - from) return undefined;
    low = candidate;
    last = error;
  }
  return undefined;
}

// A view asked for its share of a figure keeps the share while it can be drawn
// in it: its plot yields to its guides down to the least shared plot, in the
// layout that gave the authored margins up (the one the usual plot was last
// refused in). When it
// cannot, it grows only on the side its share is short on, by the least steps
// that draw it, and the side the figure can hold stays as shared. The side is
// the one the failed layout measures as short (the height when it names none
// or both), unless the other side draws the view with fewer pixels of the
// figure; then the other, and both sides grow only when neither alone draws
// the view. The size found is the least the view is drawn at, whatever
// smaller share it was asked for, so a figure asked for less than its views
// need is the same figure for every such size.
export function* growShareStages(program, failure, attempt, known = new Map()) {
  const canvas = program.graphicSpec.objects.canvas.properties;
  const requested = requestedCanvasSize(program) ?? { width: canvas.width, height: canvas.height };
  const step = shareSteps(program.materializationConfigs.canvas.shared);
  const sizes = { width: shareSizes(requested.width, step.width), height: shareSizes(requested.height, step.height) };
  const tried = function* (size) {
    const key = shareTrialKey(size);
    if (!known.has(key)) known.set(key, yield* shareTrialStages(program, attempt, size, requested));
    return known.get(key);
  };
  const atShare = yield* tried(requested);
  if (atShare.result !== undefined) return atShare.result;
  // A facet cell is laid out from the chart the facet draws, already grown
  // for this share: a cell that is drawn at that size, and at no size a step
  // under it, has the same least size and needs no search of its own.
  if (program.context.facetMaterialization !== undefined) {
    const grown = SIDES.filter(side => canvas[side] > requested[side]);
    const before = grown.length === 0 ? {} : yield* tried({ width: canvas.width, height: canvas.height });
    if (before.result !== undefined) {
      let least = true;
      for (const side of grown) {
        const under = sizes[side].at(sizes[side].to(canvas[side]) - 1);
        const smaller = under > requested[side] && under < canvas[side]
          ? yield* tried({ width: canvas.width, height: canvas.height, [side]: under }) : {};
        if (smaller.result !== undefined) { least = false; break; }
      }
      if (least) return before.result;
    }
  }
  const measured = measuredSize(requested, atShare.error);
  const short = SIDES.filter(side => measured[side] > requested[side]);
  const order = short.length === 1 ? [short[0], ...SIDES.filter(side => side !== short[0])] : ["height", "width"];
  for (const [index, side] of order.entries()) {
    const alone = yield* grownAlong(side, requested, sizes[side], atShare.error, tried);
    if (alone === undefined) continue;
    if (index > 0) return alone.result;
    // Each step is a pixel of the figure. When the other side draws the view
    // with fewer of them (labels turned or wrapped instead of spread out),
    // the figure grows less on that side: it is the one that grows.
    const other = order[1];
    const fewer = Math.min(alone.count, sizes[other].to(MAXIMUM_GROWN_SIDE)) - 1;
    const at = count => ({ ...requested, [other]: sizes[other].at(count) });
    const across = fewer >= 1 ? yield* tried(at(fewer)) : {};
    if (across.result === undefined) return alone.result;
    return (yield* leastBetween(0, fewer, across.result, at, tried, undefined, measuredLeast(across.result, other, sizes[other]))).result;
  }
  // Both sides fall short: they grow together as a Canvas of its own does,
  // then each comes back to the least that still draws the view.
  let size = requested, last = atShare.error;
  for (let index = 0; index < GROWTH_ATTEMPTS; index += 1) {
    const before = size;
    const next = grownSize(size, last, index >= MEASURED_ATTEMPTS);
    size = { width: sizes.width.at(sizes.width.to(next.width)), height: sizes.height.at(sizes.height.to(next.height)) };
    if (size.width === before.width && size.height === before.height) break;
    let { result, error } = yield* tried(size);
    if (result === undefined) { last = error; continue; }
    let least = { width: size.width, height: size.height };
    for (const side of ["height", "width"]) {
      if (least[side] === requested[side]) continue;
      const at = count => ({ ...least, [side]: sizes[side].at(count) });
      // With the other side grown this one may be held as shared after all.
      const held = yield* tried(at(0));
      const found = held.result !== undefined ? { count: 0, result: held.result }
        : yield* leastBetween(0, sizes[side].to(least[side]), result, at, tried, undefined, measuredLeast(result, side, sizes[side]));
      least = at(found.count);
      result = found.result;
    }
    return result;
  }
  throw annotateError(new Error(`${failure.message} Growing the Canvas to ${size.width}×${size.height} ` +
    `(at most ${MAXIMUM_GROWN_SIDE} pixels a side) did not make the room.`, { cause: failure }), getErrorDetails(failure));
}

const shareTrialKey = size => `${size.width}x${size.height}`;

// One size a Canvas of its own is tried at, grown from the size it was asked.
function* canvasTrialStages(program, attempt, size, requested, measured) {
  try {
    return { result: yield* attempt(withCanvasSize(program, { width: size.width, height: size.height }, requested), undefined, false, measured) };
  } catch (error) {
    if (!isGuideSpaceError(error)) throw error;
    return { error };
  }
}

// One size a view that shares a figure is tried at: the usual plot did not fit
// with the margins given up, so they stay given up and the plot that yields is
// the largest the guides leave.
function* shareTrialStages(program, attempt, size, requested, measured) {
  const grown = SIDES.some(side => size[side] !== requested[side]);
  try {
    return { result: yield* attempt(withCanvasSize(program, { width: size.width, height: size.height },
      grown ? requested : undefined, leastSharedPolicy(size)), undefined, true, measured) };
  } catch (error) {
    if (!isGuideSpaceError(error)) throw error;
    return { error };
  }
}

// A facet cell is drawn from the unit the facet draws, laid out already for
// its size. A cell that measures at the unit's size exactly what the unit
// measured there holds the same guides in the same room: the sizes the unit
// was refused at refuse it too, so it is laid out as the unit without a search
// of its own. A cell that measures otherwise is searched for, and what that
// search settles on is kept for the cells drawn from the same unit (`settledCells`,
// by the unit's canvas configuration): a later cell that measures the same at
// the settled size is laid out there. Each distinct cell is searched for once;
// `known` keeps the trial for the search. A unit laid out at its requested size
// is checked by the first attempt there (`atRequested`).
const settledCells = new WeakMap();

function* cellTrialStages(program, attempt, size, requested, measured) {
  return yield* (sharesFigure(program) ? shareTrialStages : canvasTrialStages)(program, attempt, size, requested, measured);
}

const measuresAs = (trial, measured) => {
  const result = trial.result?.materializationConfigs.canvas.responsiveResult;
  return result !== undefined && JSON.stringify(result) === JSON.stringify(measured);
};

export function* facetCellAsUnitStages(program, attempt, known) {
  const config = program.materializationConfigs.canvas;
  if (program.context.facetMaterialization === undefined || config?.responsiveResult === undefined) return {};
  const canvas = program.graphicSpec.objects.canvas.properties;
  const size = { width: canvas.width, height: canvas.height };
  const requested = requestedCanvasSize(program) ?? size;
  const key = JSON.stringify([sharesFigure(program), size, requested]);
  const settled = settledCells.get(config)?.get(key);
  const atSize = settled !== undefined && SIDES.every(side => settled.size[side] === size[side]);
  const measured = atSize ? settled.measured : config.responsiveResult;
  if (settled !== undefined && !atSize) {
    const trial = yield* cellTrialStages(program, attempt, settled.size, requested, settled.measured);
    known.set(shareTrialKey(settled.size), trial);
    if (measuresAs(trial, settled.measured)) return { result: trial.result };
  }
  const learn = result => {
    const at = result.graphicSpec.objects.canvas.properties;
    if (!settledCells.has(config)) settledCells.set(config, new Map());
    settledCells.get(config).set(key, {
      size: { width: at.width, height: at.height },
      measured: result.materializationConfigs.canvas.responsiveResult
    });
    return result;
  };
  const grown = SIDES.some(side => canvas[side] > requested[side]);
  // A share is laid out by a trial of its share: grown past it, or at it with
  // the least shared plot.
  if (!grown && (!sharesFigure(program) || JSON.stringify(config.responsive) !== JSON.stringify(leastSharedPolicy(size)))) {
    return { atRequested: sharesFigure(program) ? undefined : measured, learn };
  }
  const trial = yield* cellTrialStages(program, attempt, size, requested, measured);
  known.set(shareTrialKey(size), trial);
  return measuresAs(trial, measured) ? { result: trial.result } : { learn };
}

// The edit failed in the authored margins and in measured layout. Report the
// first failure when it names a guide, then what would cure it.
export function explainGuideSpace(shortfall, measured, program) {
  const canvas = program.graphicSpec.objects.canvas.properties;
  const minimum = adoptedResponsivePolicy(canvas).minPlotSize;
  const layout = getErrorDetails(measured)?.layout;
  const named = getErrorDetails(shortfall)?.reason === "layout-unsatisfied"
    ? "The guides of this chart need more space." : shortfall.message;
  const message = `${named} The ${canvas.width}×${canvas.height} Canvas cannot hold its guides ` +
    `and a plot of at least ${minimum.width}×${minimum.height}. Enlarge it with editCanvas({ width, height }), ` +
    `shorten or shrink the text, or use editCanvas({ plot: { width, height } }) so the Canvas grows around a fixed plot.`;
  // What the plot lacks is what the released layout measured, not the first attempt.
  const { plotShortfall: _first, ...first } = getErrorDetails(shortfall);
  const plotShortfall = getErrorDetails(measured)?.plotShortfall;
  return annotateError(new Error(message, { cause: shortfall }), {
    ...first,
    reason: "guide-space",
    canvas: { width: canvas.width, height: canvas.height },
    minPlotSize: { ...minimum },
    ...(plotShortfall === undefined ? {} : { plotShortfall }),
    // The last pass of the measured solve names the room its guides and minimum plot take.
    ...(layout?.status !== "unsatisfied" || layout.requiredBounds === undefined ? {} : { requiredCanvas: layout.requiredBounds }),
    measuredLayout: layout === undefined ? measured.message : { status: layout.status, reason: layout.reason }
  });
}
