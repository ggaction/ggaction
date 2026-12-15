import { withResponsiveLayoutStages, drawnInkOverflow } from "../responsiveLayout.js";
import { annotateError } from "../../core/diagnostics.js";
import { restoreGuideVisibilityPaint, applyGuideVisibilityPaint } from "./visibility.js";
import { restoreLegendItemsOffset, applyLegendItemsOffset } from "../legendItemsOffset.js";
import {resetLegendClipGraphics, hasLegendClipGraphics}from"../legendClip.js";
import { localLegendPosition } from "../legendGroups.js";
import { hasDensityLegend } from "./legendLaneState.js";
import { needsLegendAxisReflow, needsSideLegendAxisReflow } from "./resources.js";
import { getErrorDetails, withGuidance } from "../../core/diagnostics.js";
import { planCanvasRematerialization } from "../layout.js";
import { applyMaterializationPlan } from "../planner.js";
import { assertGuideCollisionBlocks } from "../../layout/guideCollisions.js";
import { exactPlotCanvas, resolveGraphicBounds } from "../../layout/canvas.js";
import { resolveGuideCollisionBlocks } from "./resources.js";
import { hasPlotUnderlays } from "../plotDrawOrder.js";
import { canAdoptMeasuredLayout, adoptMeasuredLayout, hasAdoptedLayout, isGuideSpaceError, isUnsettledGuideSpaceError,
  settleLayoutRefusal, explainGuideSpace, atRequestedSize, growCanvasStages, growShareStages, sharesFigure, facetCellAsUnitStages } from "./adoptedLayout.js";
import { isNestedRequest, registerRequestRecovery, registerRequestInvariant } from "../../core/action.js";
import { resolveConcreteGraphicBounds } from "../../grammar/schemas/graphicBounds.js";
import { isPreparedRequirement } from "../../core/preparedRequirement.js";
import { isCanvasPinnedInk } from "../pinnedInk.js";
import { prepareCanvasResourceRevisionStages, applyCanvasResourceRevision, finishCanvasStages } from "../canvasResourceRevision.js";
export { resolveGuideCollisionBlocks } from "./resources.js";

// Whole-axis edits can replace label and relative-title siblings together.
// Keep their temporary dependency scope out of persisted and returned context.
export function withPendingRelativeAxisTitle(program, axisId, apply) {
  const result = apply(program._withContext({ pendingRelativeTitleAxis: axisId }));
  const { pendingRelativeTitleAxis: _pending, ...context } = result.context;
  if (Object.hasOwn(program.context, "pendingRelativeTitleAxis")) {
    context.pendingRelativeTitleAxis = program.context.pendingRelativeTitleAxis;
  }
  return result._clone({ context });
}

// A program that a later step lays out again from its authored size is
// assembled without a layout pass of its own: that pass would be dropped
// unread. The scope never survives the returned program.
export function withoutGuideLayoutPass(program, apply) {
  const result = apply(program._withContext({ deferGuideLayoutValidation: true }));
  const { deferGuideLayoutValidation: _deferred, ...context } = result.context;
  if (Object.hasOwn(program.context, "deferGuideLayoutValidation")) {
    context.deferGuideLayoutValidation = program.context.deferGuideLayoutValidation;
  }
  return result._clone({ context });
}

function* applyGuidePassStages(program, apply) {
  let result = yield* apply(program);
  if (hasLegendClipGraphics(program) && !hasLegendClipGraphics(result) &&
      Object.values(result.guideConfigs.legend ?? {}).some(config => config.clipHeight !== undefined)) {
    result = result.rematerializeLegend();
  }
  if (result.compositionSpec === undefined && needsSideLegendAxisReflow(program, result)) {
    // Rebuild the native anchor before applying the current axis clearance.
    // Axis removal must also discard any previously inferred displacement.
    result = result.rematerializeLegend();
  }
  if (result.compositionSpec === undefined && (hasDensityLegend(result) || Object.values(result.guideConfigs.legend ?? {}).some(config =>
    ["left", "right"].includes(config.position)))) {
    result = result.rematerializeSideLegendLane();
  }
  if (result.compositionSpec === undefined && needsLegendAxisReflow(program, result)) {
    result = result.rematerializeHorizontalLegendLane();
  }
  if (result.compositionSpec === undefined && (Object.keys(result.guideConfigs.legendGroups ?? {}).length > 0 || Object.values(result.guideConfigs.legend ?? {}).some(config=>localLegendPosition(config)!==undefined))) {
    result = result.rematerializeLegendGroups();
  }
  if ((program.materializationConfigs.canvas?.plot !== undefined || program.materializationConfigs.canvas?.responsive !== undefined) && result.titleConfig !== undefined) result = result.rematerializeTitle();
  if (hasPlotUnderlays(program) || hasPlotUnderlays(result)) result = result.rematerializePlotDrawOrder();
  result = applyLegendItemsOffset(result);
  return result;
}

function validateFinalGuideLayout(program) {
  const hidden = program.context.compositionCollectedLegends;
  const guides = hidden ? { ...program.guideConfigs, legend: Object.fromEntries(Object.entries(program.guideConfigs.legend ?? {})
    .filter(([kind]) => !hidden.includes(kind))) } : program.guideConfigs;
  assertGuideCollisionBlocks(resolveGuideCollisionBlocks(program.graphicSpec, guides, program.titleConfig, program.materializationConfigs.textMetrics));
  return applyGuideVisibilityPaint(program);
}

// Defer cross-guide checks while sibling materializers still carry old
// coordinates. The scope is transient and never survives a returned program.
export function withGuideLayoutTransaction(program, apply, options = {}) {
  return finishCanvasStages(withGuideLayoutTransactionStages(program, function* (candidate) { return apply(candidate); }, options));
}

function* measuredTransactionStages(program, apply, validateCandidate, scope, solve) {
  const result = yield* withResponsiveLayoutStages(program, function* (candidate) {
    return yield* applyGuidePassStages(candidate, function* (current) {
      const applied = yield* apply(resetLegendClipGraphics(restoreLegendItemsOffset(restoreGuideVisibilityPaint(current))));
      // A source action already computes its route closure against this pass's
      // bounds. Guide-only edits still need their viewport-dependent results.
      const resources = yield* prepareCanvasResourceRevisionStages(applied, scope);
      const settled = applyCanvasResourceRevision(applied, resources);
      return applyMaterializationPlan(settled, planCanvasRematerialization(settled));
    });
  }, validateCandidate, solve);
  return validateFinalGuideLayout(result);
}

// Guides that reach past the authored margin keep this distance from the
// Canvas edge: measured text widths are estimates.
const ADOPTED_EDGE_PADDING = 4;

// Adopted layout first keeps the authored margins as minimums. When the guides
// still do not fit, the margins are released to the plot and its guides.
// `released`: the margins were given up already (a share whose plot yields
// further keeps them given up, so the plot is as large as the guides leave).
function* adoptedTransactionStages(program, apply, validateCandidate, scope, shortfall, released = false, measured) {
  let first = shortfall;
  if (!released) {
    try {
      return yield* measuredTransactionStages(program, apply, validateCandidate, scope, { padding: ADOPTED_EDGE_PADDING, measured });
    } catch (error) {
      if (!isGuideSpaceError(error)) throw error;
      first ??= error;
    }
  }
  try {
    return yield* measuredTransactionStages(program, apply, validateCandidate, scope,
      { releaseMargins: true, padding: ADOPTED_EDGE_PADDING, measured });
  } catch (error) {
    if (!isGuideSpaceError(error)) throw error;
    throw explainGuideSpace(first ?? error, error, program);
  }
}

// Adopted layout at the authored size first; when the Canvas cannot hold its
// guides and the minimum plot there, the Canvas grows until it can. A Canvas
// that is a share of a figure gives up plot first and then grows only on the
// side its share is short on (`growShareStages`).
function* fittedTransactionStages(program, apply, validateCandidate, scope, shortfall) {
  const attempt = function* (candidate, first, released, measured) {
    return yield* adoptedTransactionStages(candidate, apply, validateCandidate, scope, first, released, measured);
  };
  const known = new Map();
  const asUnit = yield* facetCellAsUnitStages(program, attempt, known);
  if (asUnit.result !== undefined) return asUnit.result;
  const learn = asUnit.learn ?? (result => result);
  try {
    return learn(yield* attempt(atRequestedSize(program), shortfall, false, asUnit.atRequested));
  } catch (error) {
    if (!isGuideSpaceError(error)) throw error;
    return learn(yield* (sharesFigure(program) ? growShareStages : growCanvasStages)(program, error, attempt, known));
  }
}

// A fixed-size Canvas places guides in its authored margins. When they do not
// fit, it keeps its outer size and adopts measured layout (authored margins
// become minimums, the plot yields the space). When even the minimum plot does
// not fit, the Canvas grows by what is missing. No step fails the edit.
// `layout: "strict"` keeps the margins and the size exact.
export function* withGuideLayoutTransactionStages(program, apply, options = {}, scope) {
  if (program.context.deferGuideLayoutValidation === true) return yield* apply(program);
  let result;
  try {
    result = yield* layoutTransactionStages(program, apply, options, scope);
  } catch (error) {
    throw settleLayoutRefusal(error);
  }
  laidOut.add(result.graphicSpec);
  return result;
}

// Concrete output a layout transaction produced: its Canvas and plot are what
// that content needs.
const laidOut = new WeakSet();

// A Canvas whose layout the engine owns: one that adopted measured layout or
// follows an authored responsive policy, and one around an exact plot. A
// fixed Canvas with authored margins has nothing to give back.
// A program an internal owner is still assembling (a facet cell, a collected
// or intrinsic legend source, a step inside a layout transaction) is laid out
// by that owner, not after each of its steps.
function ownsCanvasLayout(program) {
  const config = program.materializationConfigs.canvas, context = program.context;
  return config !== undefined && (config.responsive !== undefined || config.plot !== undefined) &&
    program.compositionSpec === undefined && context.facetMaterialization === undefined &&
    context.deferGuideLayoutValidation !== true && context.facetLegendIntrinsic === undefined &&
    context.compositionCollectedLegends === undefined &&
    program.graphicSpec.objects.canvas?.type === "canvas";
}

// Where every drawn graphic reaches, rounded to the layout's quarter-pixel grid.
const inkSignatures = new WeakMap();
function inkSignature(program) {
  const graphic = program.graphicSpec;
  if (inkSignatures.has(graphic)) return inkSignatures.get(graphic);
  const canvas = graphic.objects.canvas;
  const ids = graphic.order.flatMap(id => id === "canvas" ? canvas?.children ?? [] : [id]);
  const quarter = value => Math.round(value * 4) / 4;
  const signature = JSON.stringify([canvas?.properties?.width, canvas?.properties?.height, ids.map(id => {
    const bounds = resolveConcreteGraphicBounds(graphic, id, program.materializationConfigs.textMetrics);
    return bounds === undefined ? [id] : [id, quarter(bounds.left), quarter(bounds.right), quarter(bounds.top), quarter(bounds.bottom)];
  })]);
  inkSignatures.set(graphic, signature);
  return signature;
}

function sameCanvasConfig(first, second) {
  const a = first.materializationConfigs.canvas, b = second.materializationConfigs.canvas;
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

// The Canvas size and plot are a function of what the chart holds and the size
// its author gave, never of what an earlier step held. A request that changed
// what is drawn without a layout pass (a removed legend, a filter, a mark edit)
// is laid out once more, so room it freed returns to the plot and a grown
// Canvas shrinks back toward the size its author gave.
// The extension primitives write graphics and meaning as given; no layout
// pass follows them.
const UNLAID_PRIMITIVES = new Set(["createGraphics", "editGraphics", "editSemantic"]);

function settleOwnedCanvasLayout(result, { source, operation }) {
  if (isNestedRequest() || laidOut.has(result.graphicSpec)) return result;
  // A domain request on a Canvas the layout may make room in that drew past
  // its edge (a mark, a mark label) is laid out, so the Canvas makes the room.
  if (!ownsCanvasLayout(result)) {
    return !UNLAID_PRIMITIVES.has(operation) && outgrewCanvas(result, source) ? layOutAgain(result) : result;
  }
  if (result.graphicSpec === source.graphicSpec && result.materializationConfigs.canvas === source.materializationConfigs.canvas) return result;
  if (source.graphicSpec?.objects?.canvas?.type === "canvas" && sameCanvasConfig(result, source) &&
      inkSignature(result) === inkSignature(source)) return result;
  if (settledAroundExactPlot(result)) return result;
  return layOutAgain(result);
}

function outgrewCanvas(result, source) {
  if (!canAdoptMeasuredLayout(result) || result.graphicSpec === source.graphicSpec) return false;
  const overflow = drawnInkOverflow(result);
  if (overflow === undefined) return false;
  const before = source.graphicSpec?.objects?.canvas?.type === "canvas" ? drawnInkOverflow(source) : undefined;
  return before === undefined || Object.keys(overflow).some(side => overflow[side] > before[side] + 0.5);
}

function layOutAgain(result) {
  try {
    return withGuideLayoutTransaction(result, candidate => candidate.materializationConfigs.canvas?.responsive === undefined
      ? applyMaterializationPlan(candidate, planCanvasRematerialization(candidate)) : candidate);
  } catch (error) {
    // Bounded edge routes are laid out only by prepared, staged work; a
    // synchronous pass cannot redo them, so the request keeps its own layout
    // and the next staged Canvas edit settles it.
    if (isPreparedRequirement(error)) return result;
    throw error;
  }
}
registerRequestInvariant(settleOwnedCanvasLayout);

function* layoutTransactionStages(program, apply, options, scope) {
  if (program.materializationConfigs.canvas?.responsive !== undefined) {
    return hasAdoptedLayout(program)
      ? yield* fittedTransactionStages(program, apply, options.validateCandidate, scope)
      : yield* measuredTransactionStages(program, apply, options.validateCandidate, scope);
  }
  if (!canAdoptMeasuredLayout(program)) {
    try {
      return yield* authoredMarginTransactionStages(program, apply, options, scope);
    } catch (error) {
      throw exactPlotRefusal(program, error);
    }
  }
  let shortfall;
  try {
    return yield* authoredMarginTransactionStages(program, apply, options, scope);
  } catch (error) {
    if (!isGuideSpaceError(error)) throw error;
    shortfall = error;
  }
  const asAuthored = drawnAsAuthored.get(shortfall);
  if (asAuthored === undefined) return yield* fittedTransactionStages(adoptMeasuredLayout(program), apply, options.validateCandidate, scope, shortfall);
  try {
    return yield* fittedTransactionStages(adoptMeasuredLayout(program), apply, options.validateCandidate, scope, shortfall);
  } catch (error) {
    if (!isGuideSpaceError(error)) throw error;
    return asAuthored();
  }
}

// Margins grow around an exact plot, but the plot keeps the size its author
// gave. What needs a larger plot (an in-plot legend, table rows, packed points,
// labels around a circle) is refused with what the plot lacks and two calls
// that cure it: a plot that size, or no exact plot, so the Canvas keeps its
// outer size and grows to hold it. Two guides placed onto each other at the
// offsets their author wrote (`guide-collision`) are not cured by a larger
// plot, so that refusal keeps its own guidance.
function exactPlotRefusal(program, error) {
  const plot = program.materializationConfigs.canvas?.plot;
  const details = getErrorDetails(error);
  if (plot === undefined || !isGuideSpaceError(error) || details.reason === "guide-collision" ||
      details.canvasOverflow !== undefined || details.use !== undefined) return error;
  const shortfall = details.plotShortfall;
  const needed = shortfall === undefined || !(shortfall.width > 0 || shortfall.height > 0) ? undefined : {
    width: Math.ceil(plot.width + Math.max(0, shortfall.width)), height: Math.ceil(plot.height + Math.max(0, shortfall.height))
  };
  const larger = needed === undefined ? "a larger plot with editCanvas({ plot: { width, height } })"
    : `a ${needed.width}×${needed.height} plot with editCanvas({ plot: { width: ${needed.width}, height: ${needed.height} } })`;
  // A strict Canvas without an exact plot does not grow either.
  const unfixed = program.materializationConfigs.canvas.layout === "strict" ? "."
    : ", or use editCanvas({ plot: false }) so the Canvas keeps its outer size and grows to hold it.";
  return withGuidance(error, `The ${plot.width}×${plot.height} plot you gave cannot hold it. Give it ${larger}${unfixed}`,
    { use: "editCanvas", ...(needed === undefined ? {} : { requiredPlot: needed }) });
}

function exactPlotCandidate(program, plot, margin) {
  const outer = exactPlotCanvas(plot, margin);
  const candidate = program
    .editGraphics({ target: "canvas", property: "width", value: outer.width })
    .editGraphics({ target: "canvas", property: "height", value: outer.height })
    ._withCanvasConfig({ ...program.materializationConfigs.canvas, margin: outer.margin });
  return applyMaterializationPlan(candidate, planCanvasRematerialization(candidate));
}

// Margins on the layout's quarter-pixel grid that grow only the sides `overflow` names.
function grownMargin(margin, overflow) {
  return Object.fromEntries(Object.keys(margin).map(side => [side,
    overflow[side] > 0 ? Math.ceil((margin[side] + overflow[side]) * 4) / 4 : margin[side]]));
}

const MARGIN_SIDES = Object.freeze(["top", "right", "bottom", "left"]);

// The margins an exact plot needs for what it now draws: the authored margins,
// or more on a side whose ink reaches past them.
function neededExactPlotMargin(program, requested) {
  const graphic = program.graphicSpec, canvas = graphic.objects.canvas;
  const plot = resolveGraphicBounds(program);
  const reach = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const id of graphic.order.flatMap(id => id === "canvas" ? canvas.children ?? [] : [id])) {
    if (isCanvasPinnedInk(graphic, id)) continue;
    const bounds = resolveConcreteGraphicBounds(graphic, id, program.materializationConfigs.textMetrics);
    if (bounds === undefined || ![bounds.left, bounds.right, bounds.top, bounds.bottom].every(Number.isFinite)) continue;
    reach.left = Math.max(reach.left, plot.x - bounds.left);
    reach.right = Math.max(reach.right, bounds.right - plot.x - plot.width);
    reach.top = Math.max(reach.top, plot.y - bounds.top);
    reach.bottom = Math.max(reach.bottom, bounds.bottom - plot.y - plot.height);
  }
  return Object.fromEntries(MARGIN_SIDES.map(side => [side, Math.max(requested[side], Math.ceil(reach[side] * 4) / 4)]));
}

// Around an exact plot a layout pass only moves the margins, so one whose
// margins already are what its ink needs has nothing left to settle.
function settledAroundExactPlot(program) {
  const config = program.materializationConfigs.canvas;
  if (config.plot === undefined || config.responsive !== undefined || hasAdoptedLayout(program) ||
      typeof config.margin !== "object" || config.margin === null) return false;
  const needed = neededExactPlotMargin(program, config.requestedMargin ?? config.margin);
  return MARGIN_SIDES.every(side => needed[side] === config.margin[side]);
}

function* exactPlotPassStages(program, candidate, apply, scope) {
  let result = yield* applyGuidePassStages(candidate, apply);
  const resources = yield* prepareCanvasResourceRevisionStages(result, scope);
  if (resources !== undefined) {
    result = applyCanvasResourceRevision(result, resources);
    result = applyMaterializationPlan(result, planCanvasRematerialization(result));
  }
  return result;
}

function marginGrowthExhausted(error, overflow) {
  const sides = MARGIN_SIDES.filter(side => overflow[side] > 0).map(side => `${side} ${Math.round(overflow[side] * 100) / 100} px`).join(", ");
  return annotateError(new Error(`${error.message} The margins around the plot grew 16 times and the guides still reach past ` +
    `the Canvas (${sides}): each growth moved them again.`), { reason: "layout-unsatisfied", canvasOverflow: overflow });
}

function* authoredMarginTransactionStages(program, apply, { validateCandidate } = {}, scope) {
  const config = program.materializationConfigs.canvas;
  const plot = config?.plot;
  const prepared = current => resetLegendClipGraphics(restoreLegendItemsOffset(restoreGuideVisibilityPaint(current)))._withContext({ deferGuideLayoutValidation: true });
  let margin = config?.margin;
  let result;
  for (let attempt = 0; ; attempt += 1) {
    try {
      let candidate = prepared(program);
      if (attempt > 0) {
        candidate = exactPlotCandidate(candidate, plot, margin);
        margin = candidate.materializationConfigs.canvas.margin;
      }
      result = yield* exactPlotPassStages(program, candidate, apply, scope);
      break;
    } catch (error) {
      const details = getErrorDetails(error), overflow = details?.canvasOverflow;
      if (plot === undefined || overflow === undefined || details.requiresExplicitCanvas) throw error;
      // Margins that grew as far as the guides asked sixteen times and still
      // do not hold them never settle: say so, with what is still outside.
      if (attempt >= 16) throw marginGrowthExhausted(error, overflow);
      margin = grownMargin(margin, overflow);
    }
  }
  // The margins around an exact plot are a function of what it draws now and
  // the margins its author gave, never of what an earlier guide needed: room a
  // removed or smaller guide held returns, and the Canvas shrinks with it.
  if (plot !== undefined && config.requestedMargin !== undefined) {
    let needed = neededExactPlotMargin(result, config.requestedMargin);
    for (let attempt = 0; attempt < 16 && MARGIN_SIDES.some(side => needed[side] < result.materializationConfigs.canvas.margin[side]); attempt += 1) {
      try {
        result = yield* exactPlotPassStages(program, exactPlotCandidate(prepared(result), plot, needed), function* (candidate) { return candidate; }, scope);
        break;
      } catch (error) {
        const overflow = getErrorDetails(error)?.canvasOverflow;
        // What the content measured at the larger margins stands.
        if (overflow === undefined) break;
        needed = grownMargin(needed, overflow);
      }
    }
  }
  const { deferGuideLayoutValidation: _deferred, ...context } = result.context;
  if (Object.hasOwn(program.context, "deferGuideLayoutValidation")) {
    context.deferGuideLayoutValidation = program.context.deferGuideLayoutValidation;
  }
  const next = result._clone({ context });
  // On a Canvas the layout may make room in, what a finished request draws
  // past its edge (marks, their labels) is short of room as a guide is: the
  // Canvas adopts measured layout, which holds all of it, instead of cutting
  // it off. A step inside a request may draw in passing what the request
  // then places, so only the request as a whole is measured.
  if (!isNestedRequest() && canAdoptMeasuredLayout(program)) {
    const overflow = drawnInkOverflow(next);
    if (overflow !== undefined) {
      const sides = Object.entries(overflow).filter(([, value]) => value > 0.5)
        .map(([side, value]) => `${side} ${Math.round(value * 100) / 100} px`).join(", ");
      const error = annotateError(new Error(`What the chart draws reaches past the Canvas edge (${sides}).`),
        { reason: "canvas-overflow", canvasOverflow: overflow });
      drawnAsAuthored.set(error, () => validateFinalGuideLayout(next));
      throw error;
    }
  }
  return validateFinalGuideLayout(next);
}

// The chart as its author laid it out, for ink past the Canvas that measured
// layout could not make room for either (marks outside their own scale's
// range reach past any plot): it is drawn as written, and inspection reports
// what is cut off (`drawn-outside`).
const drawnAsAuthored = new WeakMap();

// A request refused for space outside any layout transaction (a mark that
// needs a larger plot than the Canvas leaves it) is run again inside one, so
// the Canvas makes the room the same way it does for a guide. The transaction
// measures one chart. A request it cannot measure (one that composes the chart
// into views, whose plots are not the plot being measured) ends in something
// that is not a refusal at all, and then the refusal the request gave stands.
function replayInLayoutTransaction(program, error, replay) {
  const exactPlot = program.materializationConfigs.canvas?.plot !== undefined && ownsCanvasLayout(program) && !isNestedRequest();
  if (!isUnsettledGuideSpaceError(error) || !(canAdoptMeasuredLayout(program) || hasAdoptedLayout(program) || exactPlot)) return undefined;
  try {
    return withGuideLayoutTransaction(program, replay);
  } catch (retried) {
    if (getErrorDetails(retried)?.reason === undefined) return undefined;
    throw retried;
  }
}
registerRequestRecovery(replayInLayoutTransaction);

export function withGuideLayoutValidation(implementation) {
  return function (args) {
    return withGuideLayoutTransaction(this, program => implementation.call(program, args));
  };
}
