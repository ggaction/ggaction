import { findCanvasGraphic } from "../../materialization/graphicHierarchy.js";
import { compositionTitleHold } from "../../materialization/compositionTitleHold.js";
import { resolveGraphicBounds } from "../../layout/canvas.js";
import { cloneAndFreeze } from "../../core/immutable.js";
import { facetGapAxis, normalizeFacetGap } from "../../core/facetGap.js";
import { DEFAULT_COMPOSITION_LAYOUT, normalizeCompositionPadding } from "../../layout/composition.js";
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
// their share the figure takes the closest size they can be drawn at that is
// not under the asked one, and that size is kept as settled (`settledSize`).
// The settled size stands only for
// what the figure drew when it was settled: a later request that leaves the
// drawing as it was does not settle it again, but one that changes what the
// cells hold (guides, axes, columns, gaps, headers, a legend, data) settles it
// again toward the asked size, so room it frees returns the figure toward it.
// The settled size is a function of what is asked (the whole size, the views'
// own sizes and how they were given) and of what is drawn, never of the
// requests that led there: every settling starts from the same figure.

const SIDES = Object.freeze(["width", "height"]);

// A share-out in progress. Its own edits are not requests of the author: the
// size kept on the composition is settled once, by the share-out itself.
let share;

/**
 * Whether a composed size is being shared out, and how: `keepModes`, and
 * `step`, the part of each pixel of the figure the view asked gets a side.
 */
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
export function asComposedShare(run, step) {
  return sharing({ keepModes: true, step }, run);
}

/** The part of each pixel of a figure one of its `tracks` columns and rows gets. */
export function trackSteps(tracks) {
  return { width: 1 / tracks.width, height: 1 / tracks.height };
}

function sizeOf(program) {
  const { width, height } = findCanvasGraphic(program).properties;
  return { width, height };
}

// The size the views of a figure make: the figure without the room it adds
// only to hold a title that reaches past them. A title held that way stands
// where it is whatever its views are asked (a figure as wide as the title is
// no wider for narrower views), so the views share the asked size by what
// they make, and the figure is then that and what the title passes it by.
function viewsSizeOf(program) {
  const size = sizeOf(program), hold = compositionTitleHold(program);
  return hold.width === 0 && hold.height === 0 ? size
    : { width: size.width - hold.width, height: size.height - hold.height };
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
// Drawings settled for the size asked of them: settling the same drawing for
// the same size again would only repeat the same search.
const settledDrawings = new WeakMap();
const askedKey = asked => SIDES.map(side => asked[side] ?? "").join("x");

function markSettled(program, asked) {
  const { settledSize: previous, ...config } = program.materializationConfigs.canvas ?? {};
  const marked = reaches(program, asked)
    ? previous === undefined ? program : program._withCanvasConfig(config)
    : program._withCanvasConfig({ ...config, settledSize: cloneAndFreeze(sizeOf(program)) });
  settledDrawings.set(marked.graphicSpec, askedKey(asked));
  return marked;
}

// `stamped`: whether a kept settled size still stands, because the drawing is
// the one it was settled for.
function isSettled(program, asked, stamped = true) {
  if (reaches(program, asked) || settledDrawings.get(program.graphicSpec) === askedKey(asked)) return true;
  if (!stamped) return false;
  const settled = program.materializationConfigs.canvas?.settledSize, size = sizeOf(program);
  return settled !== undefined && SIDES.every(side => settled[side] === size[side]);
}

/**
 * Whether a chart drawn at a share keeps a plot it can be drawn in: never one
 * of no width or height, and never one smaller than the chart's own minimum.
 * A share that would leave one is refused, as a share the views reject is.
 */
export function keepsItsPlot(program) {
  if (program.compositionSpec !== undefined) {
    return program.compositionSpec.children.every(id => keepsItsPlot(program.children[id]));
  }
  if (findCanvasGraphic(program)?.type !== "canvas") return true;
  let plot;
  try {
    plot = resolveGraphicBounds(program);
  } catch {
    return true;
  }
  if (!(plot.width > 0 && plot.height > 0)) return false;
  const least = program.materializationConfigs.canvas?.responsive?.minPlotSize;
  return least === undefined || plot.width >= least.width - 0.5 && plot.height >= least.height - 0.5;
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
 * so a cell drawn at another size starts again from the authored margins. The
 * size it was asked for stays (`requestedSize`): a side the next request does
 * not name is laid out from what was asked on it, not from what it grew to.
 */
export function withoutAdoptedLayout(unit) {
  const config = unit.materializationConfigs.canvas;
  if (config?.adoptedLayout !== true) return unit;
  const { adoptedLayout: _adopted, responsive: _responsive, responsiveResult: _result, ...authored } = config;
  return unit._withCanvasConfig(authored);
}

/**
 * The plain share of a whole figure: what each cell of a facet drawn on
 * `tracks` (columns by rows) is asked for once the gaps and padding are set
 * aside. It depends only on the asked size and the layout, so it is where
 * every settling of a facet starts. `undefined` when a side leaves no cell.
 */
export function plainCellShare(whole, tracks, gap = DEFAULT_COMPOSITION_LAYOUT.gap,
  padding = DEFAULT_COMPOSITION_LAYOUT.padding) {
  const gaps = normalizeFacetGap(gap), edges = normalizeCompositionPadding(padding);
  const share = {
    width: (whole.width - facetGapAxis(gaps, "x") * (tracks.width - 1) - edges.left - edges.right) / tracks.width,
    height: (whole.height - facetGapAxis(gaps, "y") * (tracks.height - 1) - edges.top - edges.bottom) / tracks.height
  };
  return share.width >= 1 && share.height >= 1 ? share : undefined;
}

// A view that grew past the share it was asked for is at the least size it is
// drawn at (see `growShareStages`): asking it for less changes nothing.
function grewOn(view, side) {
  const asked = view.materializationConfigs.canvas?.requestedSize?.[side];
  if (asked === undefined || !isShare(view)) return false;
  // A chart grows by steps of its share, which can be a part of a pixel; a
  // composition has whole pixels and is at its least when its own views are.
  return view.compositionSpec === undefined ? sizeOf(view)[side] > asked + 1e-6
    : sizeOf(view)[side] > asked + 0.5 && heldByViews(view, side);
}

// Whether a view's size is its share of a figure: a composition asked for a
// whole size shares it out in turn, and a chart is marked when it is asked
// (`shared`, see `editCanvas`). A chart that cannot be marked (an exact plot
// keeps the size its author gave) counts as one.
function isShare(view) {
  const config = view.materializationConfigs.canvas;
  return view.compositionSpec !== undefined || config === undefined || config.shared !== undefined || config.plot !== undefined;
}

// The columns and rows a facet is drawn on. A row-column grid keeps a track
// for every row and column value, whether or not each combination has a cell.
function facetTracks(spec) {
  const grid = spec.facet?.grid;
  if (grid !== undefined) return { width: grid.columns.values.length, height: grid.rows.values.length };
  const ids = spec.children;
  const columns = Math.min(spec.columns ?? ids.length, ids.length);
  return { width: columns, height: Math.ceil(ids.length / columns) };
}

// What each view would be asked for: the room the composition adds around
// its views stays as it is and the views take the rest. A facet has one unit,
// drawn once per column and once per row; the views of a concatenation keep
// the proportions they have, along it and across it.
//
// A facet's first share is what the asked size leaves each cell once the room
// the composition adds is set aside: it depends on what the figure holds, not
// on how it got there. Later shares (`fromAsked`) start from the size the
// cells were asked last: a cell that grew to hold its guides grows the same
// way from a smaller ask.
function shares(program, asked, fromAsked = false, measure = sizeOf) {
  const spec = program.compositionSpec, ids = spec.children, total = measure(program);
  if (spec.type === "facet") {
    // Cells drawn at one share can differ (independent scales, a cell whose
    // guides need more room): the tracks are as large as the largest cell.
    const drawn = facetTracks(spec), cells = ids.map(id => sizeOf(program.children[id]));
    const authored = authoredSizeOf(program.children[ids[0]]);
    const base = fromAsked ? authored
      : Object.fromEntries(SIDES.map(side => [side, Math.max(...cells.map(cell => cell[side]))]));
    const size = {}, moves = {};
    for (const side of SIDES) {
      if (asked[side] === undefined) continue;
      const share = base[side] + (asked[side] - total[side]) / drawn[side];
      // What the composition adds on a side (a shared legend taller than the
      // asked figure) can hold it on its own: the cells keep their size there
      // rather than shrinking to no purpose.
      if (share < 1) continue;
      size[side] = share;
      moves[side] = (size[side] - authored[side]) * drawn[side];
    }
    return Object.assign([{ id: ids[0], size, authored, step: trackSteps(drawn) }], { moves });
  }
  const along = spec.direction === "horizontal" ? "width" : "height";
  const sizes = ids.map(id => sizeOf(program.children[id]));
  const held = {};
  for (const side of SIDES) {
    held[side] = side === along ? sizes.reduce((sum, size) => sum + size[side], 0)
      : Math.max(...sizes.map(size => size[side]));
  }
  // Along a concatenation that is to get smaller, a view already at the least
  // size it is drawn at keeps what it was asked and stands with the room the
  // composition adds: the other views share what is left.
  const least = asked[along] !== undefined && asked[along] < total[along]
    ? ids.map(id => grewOn(program.children[id], along)) : [];
  const kept = least.some(Boolean) && !least.every(Boolean)
    ? sizes.reduce((sum, size, index) => least[index] ? sum + size[along] : sum, 0) : 0;
  return ids.map((id, index) => {
    const size = {}, step = {}, child = program.children[id];
    for (const side of SIDES) {
      if (asked[side] === undefined) continue;
      const fixed = side === along ? kept : 0;
      if (fixed > 0 && least[index]) continue;
      // A view grows by an even part of each pixel of the figure along the
      // concatenation, whatever its proportion: the least size it is drawn
      // at is then the same for every share it is asked.
      step[side] = side === along ? 1 / ids.length : 1;
      size[side] = Math.max(1, sizes[index][side] * (asked[side] - (total[side] - held[side]) - fixed) / (held[side] - fixed));
    }
    return { id, size, step, authored: composedSizeRequest(child) ?? authoredSizeOf(child) };
  });
}

// A share-out that would ask every view for the size it already has changes
// nothing: the views are drawn at the closest size they can be.
function changesAnyView(planned) {
  return planned.some(({ size, authored }) =>
    Object.entries(size).some(([side, value]) => Math.abs(value - authored[side]) >= 0.5));
}

// A figure drawn by asking its views for a share draws again the same when
// the same views are asked for the same share: a share-out, the start of a
// settling or a facet derived at its share is not drawn a second time.
const drawnAtShare = new WeakMap();
const shareKey = (planned, keepModes) => JSON.stringify([keepModes,
  planned.map(({ id, size }) => [id, SIDES.map(side => size[side] ?? null)])]);

/** Record that `program` was drawn by asking its views for `planned` (`[{ id, size }]`). */
export function markDrawnAtShare(program, planned, keepModes = true) {
  drawnAtShare.set(program.graphicSpec, shareKey(planned, keepModes));
  return program;
}

function drawnAt(program, planned, keepModes) {
  return drawnAtShare.get(program.graphicSpec) === shareKey(planned, keepModes);
}

function shareOut(program, asked, editCanvas, planned, keepModes) {
  if (drawnAt(program, planned, keepModes)) return program;
  const spec = program.compositionSpec;
  const shared = spec.type === "facet"
    ? sharing({ keepModes, step: planned[0].step }, () =>
      program.editFacetSource({ action: { method: "editCanvas", options: planned[0].size } }))
    : planned.reduce((next, { id, size, step }) => Object.keys(size).length === 0 ? next
      : sharing({ keepModes, step }, () => editCanvas.call(next, { ...size, target: { childPath: [id] } })), program);
  return markDrawnAtShare(shared, planned, keepModes);
}

// How far the Canvas is from the asked size on one side.
function missOn(program, asked, side, measure = sizeOf) {
  return Math.abs(measure(program)[side] - asked[side]);
}

function onSides(asked, sides) {
  return Object.fromEntries(sides.map(side => [side, asked[side]]));
}

function missBy(program, asked, measure = sizeOf) {
  return SIDES.reduce((sum, side) => asked[side] === undefined ? sum : sum + missOn(program, asked, side, measure), 0);
}

// Whether the views hold the figure on a side: along a concatenation every
// view is at its least; across it, and on the tracks of a facet, the largest
// view is.
function heldByViews(program, side) {
  const spec = program.compositionSpec, views = spec.children.map(id => program.children[id]);
  if (spec.type !== "facet" && side === (spec.direction === "horizontal" ? "width" : "height")) {
    return views.every(view => grewOn(view, side));
  }
  const largest = Math.max(...views.map(view => sizeOf(view)[side]));
  return views.some(view => sizeOf(view)[side] >= largest - 0.5 && grewOn(view, side));
}

// How many times one settling shares a size out after its plain share. Each
// share-out draws every view again; a figure that is not reached within it
// keeps the closest one.
const SHARE_OUTS = 4;

// How far the figure moves, at least, for each pixel shared out on a side
// before the step is learned. Views that grow to hold their guides move the
// figure less than the share they are given.
const LEAST_PACE = 0.1;

// The room a composition adds can change with its views (a title wraps, a
// legend takes another row, a view keeps the room its guides need), so the
// share is settled again until the Canvas has the size asked for or stops
// getting closer to it. A share-out is kept only when it brings the figure
// closer on every side it shares out: views that cannot be drawn at their
// share grow, and sharing out less to make up for that only makes them grow
// again. Each side learns how far the figure moved for what it shared out
// (its pace), so the next share-out asks for the rest at that pace. When
// sharing out every side that misses does not bring the figure closer, each
// side is tried alone: a side held by something other than the views (a
// legend taller than the figure, a header wider than a cell) keeps its size,
// and the other side still settles.
//
// What a settling finds depends only on what the figure holds and the size
// asked of it, never on the sizes it had before or the requests that led
// there: every settling starts from one starting figure (see `startFrom`),
// its first share-out is the plain share (see `shares`) and the search goes
// on from what it draws, even when the figure it started from was closer. A
// first build, a rebuild of the same chart (a source replay, the same rows,
// a facet removed and made again) and an edit followed by its inverse settle
// at the same size.
//
// The figure never settles under the asked size on a side while a share-out
// draws it at or over it: a share-out that takes a side under the asked size
// is not kept, one that brings a side up to it is, and a side still under it
// that a larger share did not move (something other than the views holds the
// figure there: a title, a legend) is asked for twice as much.
function settle(program, asked, editCanvas, keepModes) {
  if (program.compositionSpec.children.length === 0) return program;
  // The views first share the asked size by what they make. A figure that
  // then holds a title past them is over the asked size by what the title
  // passes it by: the views are asked for less only if that brings the
  // figure back toward the asked size (a title that reaches past the first
  // view moves in with them; one that reaches past the last stays).
  // Rounding to track steps can ask the same view sizes again at a new
  // pace. Reuse that drawing (or refusal) only while the source is identical.
  // Each probe still spends its budget and teaches the search its own pace.
  const probes = new Map();
  const shared = search(startFrom(program, asked, keepModes), asked, editCanvas, keepModes, viewsSizeOf, true, probes);
  const hold = compositionTitleHold(shared);
  return hold.width === 0 && hold.height === 0 ? shared
    : search(shared, asked, editCanvas, keepModes, sizeOf, false, probes);
}

// `measure` is the size the search brings to the asked one: what the views
// make (`viewsSizeOf`) or the whole figure. `first`: whether the search opens
// with the plain share.
function search(next, asked, editCanvas, keepModes, measure, first, probes) {
  let budget = SHARE_OUTS;
  const pace = { width: 1, height: 1 };
  const under = (figure, side) => asked[side] !== undefined && measure(figure)[side] < asked[side] - 0.5;
  while (budget > 0) {
    // A side the figure exceeds because its views are at their least is
    // settled: the figure grew there only as much as they need.
    const missing = SIDES.filter(side => asked[side] !== undefined && missOn(next, asked, side, measure) >= 0.5 &&
      !(measure(next)[side] > asked[side] && heldByViews(next, side)));
    if (missing.length === 0) break;
    let closer, learned = false;
    for (const sides of missing.length > 1 ? [missing, ...missing.map(side => [side])] : [missing]) {
      if (budget === 0) break;
      const from = measure(next), aim = {};
      for (const side of sides) aim[side] = from[side] + (asked[side] - from[side]) / pace[side];
      let planned = shares(next, aim, !first, measure), plain = first && changesAnyView(planned);
      // Cells already asked for the first share go on from what they were asked.
      if (first && !plain) planned = shares(next, aim, true, measure);
      if (!changesAnyView(planned)) continue;
      if (!plain) budget -= 1;
      const key = shareKey(planned, keepModes);
      let candidate = probes.get(key);
      if (!probes.has(key)) {
        try {
          candidate = withComposedSizeRequest(shareOut(next, asked, editCanvas, planned, keepModes), asked);
          if (!keepsItsPlot(candidate)) candidate = undefined;
        } catch (error) {
          // A size the author states is refused as the views refuse it.
          if (!keepModes && first) throw error;
          candidate = undefined;
        }
        probes.set(key, candidate);
      }
      if (candidate === undefined) {
        // A share the views refuse (a strict layout that cannot hold its
        // guides, a plot below its minimum) or that leaves a view no plot to
        // draw in is asked again at half its length: the figure grows only as
        // much as its views need.
        first = false;
        for (const side of sides) {
          const moved = planned.moves?.[side] ?? aim[side] - from[side];
          if (Math.abs(moved) >= 2) { pace[side] = Math.max(pace[side], 1) * 2; learned = true; }
        }
        continue;
      }
      first = false;
      const to = measure(candidate);
      // A side at or over the asked size is never given up for one under it,
      // and a share-out that brings a side up to the asked size is kept.
      const falls = SIDES.some(side => under(candidate, side) && !under(next, side));
      const risen = sides.filter(side => under(next, side) && !under(candidate, side));
      // Every side shared out must come closer: a side the views cannot
      // bring closer (a legend that holds the height) keeps their size. The
      // plain share is where the search starts.
      const nearer = plain || !falls && (risen.length > 0 ||
        missBy(candidate, asked, measure) <= missBy(next, asked, measure) - 0.5 &&
        sides.every(side => missOn(candidate, asked, side, measure) < missOn(next, asked, side, measure) - 0.25));
      // A share-out that moved a side it did not share farther from the asked
      // size (narrower cells that stack their legend taller) stepped too far.
      const kept = SIDES.every(side => sides.includes(side) || asked[side] === undefined ||
        missOn(candidate, asked, side, measure) <= missOn(next, asked, side, measure) + 0.25);
      // The plain share starts the search: what it moved is measured from
      // sizes the figure had before, so no pace is learned from it.
      for (const side of plain ? [] : sides) {
        // How far the share-out asked the figure to move on this side.
        const moved = planned.moves?.[side] ?? aim[side] - from[side];
        if (Math.abs(moved) < 0.5) continue;
        if (Math.abs(to[side] - from[side]) < 0.5) {
          // A side under the asked size that a larger share did not move is
          // held by something other than the views: they are asked for twice
          // as much. A side over it that a smaller share did not move is held
          // where it is (the views are as small as they can be drawn, or do
          // not hold the figure): there is no pace to learn.
          if (moved > 0 && under(next, side)) { pace[side] /= 2; learned = true; }
          continue;
        }
        // A side brought up to the asked size goes on from there at the pace
        // of the views that now hold it, not at the one learned on the way.
        if (nearer && risen.includes(side)) { pace[side] = 1; continue; }
        const used = pace[side];
        const learnt = Math.min(1, Math.max(LEAST_PACE, (to[side] - from[side]) / moved));
        if (nearer || kept && Math.abs(learnt - used) > 0.01) pace[side] = learnt;
        // A step that came no closer at the pace it was asked at is asked
        // again at half its length.
        else if (Math.abs(moved) >= 2) pace[side] = used * 2;
        else continue;
        if (!nearer) learned = true;
      }
      if (nearer) {
        closer = candidate;
        break;
      }
    }
    // A share-out that came no closer is tried once more when it taught a
    // side its pace.
    if (closer === undefined && !learned) break;
    if (closer !== undefined) {
      next = closer;
      probes.clear();
    }
  }
  return next;
}

// The figure every settling of a facet starts from: its cells drawn at the
// plain share of the asked size (`plainCellShare`), the share a facet is
// first derived at. Cells that cannot be drawn there, or would keep no plot
// they can be drawn in, start from the whole asked size, as a unit that
// cannot be faceted at its share is faceted at its own size. Cells already
// asked for that start are not drawn again.
function startFrom(program, asked, keepModes) {
  const spec = program.compositionSpec;
  if (spec.type !== "facet") return program;
  const authored = authoredSizeOf(program.children[spec.children[0]]);
  const whole = Object.fromEntries(SIDES.map(side => [side, asked[side] ?? sizeOf(program)[side]]));
  let plain;
  try {
    plain = plainCellShare(whole, facetTracks(spec), spec.gap, spec.padding);
  } catch {
    plain = undefined;
  }
  for (const start of [plain, whole]) {
    if (start === undefined) continue;
    // A side the figure is not asked for keeps the cells' size on it.
    const size = Object.fromEntries(SIDES.filter(side => asked[side] !== undefined).map(side => [side, start[side]]));
    // Cells that were asked for this size as a size of their own (a unit
    // faceted at its own size) are asked for it again as their share.
    if (!changesAnyView([{ size, authored }]) && isShare(program.children[spec.children[0]])) return program;
    const planned = [{ id: spec.children[0], size }];
    if (drawnAt(program, planned, keepModes) && keepsItsPlot(program)) return program;
    try {
      const started = withComposedSizeRequest(markDrawnAtShare(sharing({ keepModes, step: trackSteps(facetTracks(spec)) }, () =>
        program.editFacetSource({ action: { method: "editCanvas", options: size } })), planned, keepModes), asked);
      if (keepsItsPlot(started)) return started;
    } catch {
      // A start the cells refuse is not a size the author asked for: the
      // next start is tried, and the search reports what the author asked.
    }
  }
  return program;
}

/**
 * A composition asked for a whole size: keep the request and share it out.
 * The views keep how their own sizes were given (`keepModes`) unless the
 * author is the one stating the size.
 */
export function settleComposedSize(program, request, editCanvas, { keepModes = true } = {}) {
  const kept = withComposedSizeRequest(program, request);
  if (request === undefined || share !== undefined) return kept;
  // A figure built or rebuilt here may draw something other than the drawing
  // a kept settled size stands for: only the very drawing settled for this
  // size is settled already.
  if (isSettled(kept, request, false)) return markSettled(kept, request);
  return markSettled(settle(kept, request, editCanvas, keepModes), request);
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
  return settleComposedSize(next, request, editCanvas, { keepModes: false });
}

// `source` is the program the request started from: a composition whose
// drawing the request left as it was keeps the size it was settled at.
function settleTree(program, editCanvas, source) {
  const spec = program.compositionSpec;
  if (spec === undefined) return program;
  let next = program;
  if (spec.type !== "facet") {
    let children = program.children, changed = false;
    for (const id of spec.children) {
      const settled = settleTree(program.children[id], editCanvas, source?.children?.[id]);
      if (settled !== program.children[id]) {
        children = { ...children, [id]: settled };
        changed = true;
      }
    }
    if (changed) next = next._withCompositionState({ compositionSpec: spec, children }).materializeComposition();
  }
  const request = composedSizeRequest(next);
  const unchanged = source !== undefined && next.graphicSpec === source.graphicSpec;
  if (request === undefined || isSettled(next, request, unchanged)) return next;
  return markSettled(settle(next, request, editCanvas, true), request);
}

/**
 * After every request an author writes: a composition asked for a whole size
 * keeps it. Nothing to do (no composition, no request, the size is held)
 * costs one comparison per composition.
 */
export function holdComposedSizes(result, editCanvas, source) {
  if (result.compositionSpec === undefined || share !== undefined) return result;
  return settleTree(result, editCanvas, source);
}
