import { findCanvasGraphic } from "../../materialization/graphicHierarchy.js";
import { cloneAndFreeze } from "../../core/immutable.js";
import { dispatchToCompositionViews } from "./views.js";

// The Canvas of a composition is the one it composes. What is asked of it is
// asked of every view it is built from, except its size: the size of a
// composed Canvas is the whole figure, so a size asked of it is shared out
// among the views.
//
// One meaning of a Canvas size: it is the whole figure. A facet, grid or
// repeat draws one chart several times, so the Canvas that chart had (stated
// or the default) stays the size of the whole figure and the cells share it;
// only an exact `plot` size states the size of each cell. A concatenation
// draws several charts, each with its own Canvas; a size asked of the
// composition itself is its whole figure. The asked size is kept
// (`requestedSize`), so a later edit that changes the room the composition
// adds (a title, a legend lane, headers, gaps, columns) shares the same size
// out again instead of growing the figure. When the views cannot be drawn at
// their share the figure takes the closest size they can be drawn at, and that
// size is kept as settled (`settledSize`): a later request that leaves the
// figure at that size does not settle it again.

const SIDES = Object.freeze(["width", "height"]);

// A share-out in progress. Its own edits are not requests of the author: the
// size kept on the composition is settled once, by the share-out itself.
let share;

/** Whether a composed size is being shared out, and how (`keepModes`). */
export function composedSizeShare() {
  return share;
}

function sharing(options, run) {
  const outer = share;
  share = options;
  try {
    return run();
  } finally {
    share = outer;
  }
}

/** Run Canvas edits that make room for a composition: they are its share, not sizes the author gave. */
export function asComposedShare(run) {
  return sharing({ keepModes: true }, run);
}

function sizeOf(program) {
  const { width, height } = findCanvasGraphic(program).properties;
  return { width, height };
}

// The size the author gave a Canvas, before it grew to hold its guides.
function authoredSizeOf(program) {
  return program.materializationConfigs.canvas?.requestedSize ?? sizeOf(program);
}

/** The whole-figure size asked of a composition, when one was asked. */
export function composedSizeRequest(program) {
  return program.compositionSpec === undefined ? undefined
    : program.materializationConfigs.canvas?.requestedSize;
}

/** Keep (or with `undefined`, forget) the whole-figure size asked of a composition. */
export function withComposedSizeRequest(program, request) {
  const { requestedSize: _previous, settledSize: _settled, ...config } = program.materializationConfigs.canvas ?? {};
  if (request === undefined || Object.keys(request).length === 0) {
    return _previous === undefined && _settled === undefined ? program : program._withCanvasConfig(config);
  }
  return program._withCanvasConfig({ ...config, requestedSize: cloneAndFreeze({ ...request }) });
}

function reaches(program, asked) {
  return SIDES.every(side => asked[side] === undefined || missOn(program, asked, side) < 0.5);
}

// A figure that cannot have the size asked of it is settled at the closest
// size found; the settled size is kept so that it is not searched for again
// while the figure stays at it.
function markSettled(program, asked) {
  const { settledSize: previous, ...config } = program.materializationConfigs.canvas ?? {};
  if (reaches(program, asked)) return previous === undefined ? program : program._withCanvasConfig(config);
  return program._withCanvasConfig({ ...config, settledSize: cloneAndFreeze(sizeOf(program)) });
}

function isSettled(program, asked) {
  if (reaches(program, asked)) return true;
  const settled = program.materializationConfigs.canvas?.settledSize, size = sizeOf(program);
  return settled !== undefined && SIDES.every(side => settled[side] === size[side]);
}

/**
 * The whole figure a unit chart asks for when it is drawn as a facet, grid or
 * repeat: the size its author gave its Canvas (or the default). An exact
 * `plot` size states each cell instead, so it asks for no whole size.
 */
export function unitFigureSize(unit) {
  const config = unit.materializationConfigs.canvas;
  if (config?.plot !== undefined) return undefined;
  const canvas = findCanvasGraphic(unit);
  if (canvas?.type !== "canvas") return undefined;
  const size = authoredSizeOf(unit);
  return SIDES.every(side => Number.isFinite(size[side])) ? { width: size.width, height: size.height } : undefined;
}

/**
 * A unit as its author gave it, before the layout adopted for a share: the
 * measured layout the engine adopts at one size is not an authored decision,
 * so a cell drawn at another size starts again from the authored margins.
 */
export function withoutAdoptedLayout(unit) {
  const config = unit.materializationConfigs.canvas;
  if (config?.adoptedLayout !== true) return unit;
  const { adoptedLayout: _adopted, responsive: _responsive, responsiveResult: _result,
    requestedSize: _requested, ...authored } = config;
  return unit._withCanvasConfig(authored);
}

function facetTracks(spec) {
  const ids = spec.children;
  const columns = Math.min(spec.columns ?? ids.length, ids.length);
  return { width: columns, height: Math.ceil(ids.length / columns) };
}

// What each view would be asked for: the room the composition adds around
// its views stays as it is and the views take the rest. A facet has one unit,
// drawn once per column and once per row; the views of a concatenation keep
// the proportions they have, along it and across it.
function shares(program, asked) {
  const spec = program.compositionSpec, ids = spec.children, total = sizeOf(program);
  if (spec.type === "facet") {
    // Cells drawn at one share can differ (independent scales, a cell whose
    // guides need more room): the tracks are as large as the largest cell.
    const drawn = facetTracks(spec), cells = ids.map(id => sizeOf(program.children[id]));
    const unit = Object.fromEntries(SIDES.map(side => [side, Math.max(...cells.map(cell => cell[side]))]));
    const size = {};
    for (const side of SIDES) {
      if (asked[side] !== undefined) {
        size[side] = Math.max(1, unit[side] + (asked[side] - total[side]) / drawn[side]);
      }
    }
    return [{ id: ids[0], size, authored: authoredSizeOf(program.children[ids[0]]) }];
  }
  const along = spec.direction === "horizontal" ? "width" : "height";
  const sizes = ids.map(id => sizeOf(program.children[id]));
  const held = {};
  for (const side of SIDES) {
    held[side] = side === along ? sizes.reduce((sum, size) => sum + size[side], 0)
      : Math.max(...sizes.map(size => size[side]));
  }
  return ids.map((id, index) => {
    const size = {}, child = program.children[id];
    for (const side of SIDES) {
      if (asked[side] !== undefined) {
        size[side] = Math.max(1, sizes[index][side] * (asked[side] - (total[side] - held[side])) / held[side]);
      }
    }
    return { id, size, authored: composedSizeRequest(child) ?? authoredSizeOf(child) };
  });
}

// A share-out that would ask every view for the size it already has changes
// nothing: the views are drawn at the closest size they can be.
function changesAnyView(planned) {
  return planned.some(({ size, authored }) =>
    Object.entries(size).some(([side, value]) => Math.abs(value - authored[side]) >= 0.5));
}

function shareOut(program, asked, editCanvas, planned, keepModes) {
  const spec = program.compositionSpec;
  return sharing({ keepModes }, () => {
    if (spec.type === "facet") {
      return program.editFacetSource({ action: { method: "editCanvas", options: planned[0].size } });
    }
    return planned.reduce((next, { id, size }) =>
      editCanvas.call(next, { ...size, target: { childPath: [id] } }), program);
  });
}

// How far the Canvas is from the asked size on one side.
function missOn(program, asked, side) {
  return Math.abs(sizeOf(program)[side] - asked[side]);
}

function onSides(asked, sides) {
  return Object.fromEntries(sides.map(side => [side, asked[side]]));
}

function missBy(program, asked) {
  return SIDES.reduce((sum, side) => asked[side] === undefined ? sum : sum + missOn(program, asked, side), 0);
}

// How many times one settling shares a size out. Each share-out draws every
// view again; a figure that is not reached within it keeps the closest one.
const SHARE_OUTS = 4;

// The room a composition adds can change with its views (a title wraps, a
// legend takes another row, a view keeps the room its guides need), so the
// share is settled again until the Canvas has the size asked for or stops
// getting closer to it. A share-out is kept only when it brings the figure
// closer on every side it shares out: views that cannot be drawn at their share grow, and sharing out
// less to make up for that only makes them grow again. When sharing out every
// side that misses does not bring the figure closer, each side is tried
// alone: a side held by something other than the views (a legend taller than
// the figure, a header wider than a cell) keeps its size, and the other side
// still settles.
function settle(program, asked, editCanvas, keepModes) {
  if (program.compositionSpec.children.length === 0) return program;
  let next = program, budget = SHARE_OUTS;
  while (budget > 0) {
    const missing = SIDES.filter(side => asked[side] !== undefined && missOn(next, asked, side) >= 0.5);
    if (missing.length === 0) break;
    let closer;
    for (const sides of missing.length > 1 ? [missing, ...missing.map(side => [side])] : [missing]) {
      if (budget === 0) break;
      const planned = shares(next, onSides(asked, sides));
      if (!changesAnyView(planned)) continue;
      budget -= 1;
      let candidate;
      try {
        candidate = withComposedSizeRequest(shareOut(next, asked, editCanvas, planned, keepModes), asked);
      } catch (error) {
        // A share the views refuse (a strict layout that cannot hold its
        // guides) leaves the closest figure found so far; a size the author
        // states is refused as the views refuse it.
        if (!keepModes) throw error;
        continue;
      }
      // Every side shared out must come closer: a side the views cannot
      // bring closer (a legend that holds the height) keeps their size.
      if (missBy(candidate, asked) <= missBy(next, asked) - 0.5 &&
          sides.every(side => missOn(candidate, asked, side) < missOn(next, asked, side) - 0.25)) {
        closer = candidate;
        break;
      }
    }
    if (closer === undefined) break;
    next = closer;
  }
  return next;
}

/**
 * A composition asked for a whole size: keep the request and share it out.
 * The views keep how their own sizes were given (`keepModes`) unless the
 * author is the one stating the size.
 */
export function settleComposedSize(program, request, editCanvas, { keepModes = true, settled } = {}) {
  let kept = withComposedSizeRequest(program, request);
  if (request === undefined || share !== undefined) return kept;
  // A figure rebuilt at the size it was settled at for the same request is
  // settled already.
  if (settled !== undefined) kept = kept._withCanvasConfig({ ...kept.materializationConfigs.canvas, settledSize: settled });
  if (isSettled(kept, request)) return markSettled(kept, request);
  return markSettled(settle(kept, request, editCanvas, keepModes), request);
}

/** The size a composition was settled at, while it is still asked for the same whole size. */
export function settledComposedSize(program, request) {
  const asked = composedSizeRequest(program), settled = program.materializationConfigs.canvas?.settledSize;
  if (asked === undefined || request === undefined || settled === undefined) return undefined;
  return SIDES.every(side => asked[side] === request[side]) ? settled : undefined;
}

/** `editCanvas` said to a composition: its size is shared out, the rest is said to every view. */
export function editComposedCanvas(program, args, editCanvas) {
  const { width, height, ...rest } = args;
  let next = program;
  if (Object.keys(rest).length > 0) {
    next = program.compositionSpec.type === "facet"
      ? program.editFacetSource({ action: { method: "editCanvas", options: rest } })
      : dispatchToCompositionViews(program, editCanvas, rest);
  }
  const asked = { ...(width === undefined ? {} : { width }), ...(height === undefined ? {} : { height }) };
  if (Object.keys(asked).length === 0 || program.compositionSpec.children.length === 0) return next;
  // A size said to the composition is the whole figure from now on; a side it
  // does not name keeps what was asked of it before.
  const request = { ...(composedSizeRequest(next) ?? {}), ...asked };
  // A view that is itself a composition, asked for its share by the
  // composition around it, shares that share out among its own views.
  if (share !== undefined) {
    return markSettled(settle(withComposedSizeRequest(next, request), request, editCanvas, share.keepModes), request);
  }
  return settleComposedSize(next, request, editCanvas, { keepModes: false, settled: settledComposedSize(next, request) });
}

function settleTree(program, editCanvas) {
  const spec = program.compositionSpec;
  if (spec === undefined) return program;
  let next = program;
  if (spec.type !== "facet") {
    let children = program.children, changed = false;
    for (const id of spec.children) {
      const settled = settleTree(program.children[id], editCanvas);
      if (settled !== program.children[id]) {
        children = { ...children, [id]: settled };
        changed = true;
      }
    }
    if (changed) next = next._withCompositionState({ compositionSpec: spec, children }).materializeComposition();
  }
  const request = composedSizeRequest(next);
  if (request === undefined || isSettled(next, request)) return next;
  return markSettled(settle(next, request, editCanvas, true), request);
}

/**
 * After every request an author writes: a composition asked for a whole size
 * keeps it. Nothing to do (no composition, no request, the size is held)
 * costs one comparison per composition.
 */
export function holdComposedSizes(result, editCanvas) {
  if (result.compositionSpec === undefined || share !== undefined) return result;
  return settleTree(result, editCanvas);
}
