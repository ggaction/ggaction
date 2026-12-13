import { withResponsiveLayoutStages } from "../responsiveLayout.js";
import { restoreGuideVisibilityPaint, applyGuideVisibilityPaint } from "./visibility.js";
import { restoreLegendItemsOffset, applyLegendItemsOffset } from "../legendItemsOffset.js";
import {resetLegendClipGraphics, hasLegendClipGraphics}from"../legendClip.js";
import { localLegendPosition } from "../legendGroups.js";
import { needsLegendAxisReflow, needsSideLegendAxisReflow } from "./resources.js";
import { getErrorDetails } from "../../core/diagnostics.js";
import { planCanvasRematerialization } from "../layout.js";
import { applyMaterializationPlan } from "../planner.js";
import { assertGuideCollisionBlocks } from "../../layout/guideCollisions.js";
import { exactPlotCanvas } from "../../layout/canvas.js";
import { resolveGuideCollisionBlocks } from "./resources.js";
import { hasPlotUnderlays } from "../plotDrawOrder.js";
import { canAdoptMeasuredLayout, adoptMeasuredLayout, hasAdoptedLayout, isGuideSpaceError, isUnsettledGuideSpaceError,
  settleLayoutRefusal, explainGuideSpace, atRequestedSize, growCanvasStages } from "./adoptedLayout.js";
import { registerRequestRecovery } from "../../core/action.js";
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
  if (result.compositionSpec === undefined && Object.values(result.guideConfigs.legend ?? {}).some(config =>
    ["left", "right"].includes(config.position))) {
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
function* adoptedTransactionStages(program, apply, validateCandidate, scope, shortfall) {
  let first = shortfall;
  try {
    return yield* measuredTransactionStages(program, apply, validateCandidate, scope, { padding: ADOPTED_EDGE_PADDING });
  } catch (error) {
    if (!isGuideSpaceError(error)) throw error;
    first ??= error;
  }
  try {
    return yield* measuredTransactionStages(program, apply, validateCandidate, scope,
      { releaseMargins: true, padding: ADOPTED_EDGE_PADDING });
  } catch (error) {
    if (!isGuideSpaceError(error)) throw error;
    throw explainGuideSpace(first, error, program);
  }
}

// Adopted layout at the authored size first; when the Canvas cannot hold its
// guides and the minimum plot there, the Canvas grows until it can.
function* fittedTransactionStages(program, apply, validateCandidate, scope, shortfall) {
  const attempt = function* (candidate, first) {
    return yield* adoptedTransactionStages(candidate, apply, validateCandidate, scope, first);
  };
  try {
    return yield* attempt(atRequestedSize(program), shortfall);
  } catch (error) {
    if (!isGuideSpaceError(error)) throw error;
    return yield* growCanvasStages(program, error, attempt);
  }
}

// A fixed-size Canvas places guides in its authored margins. When they do not
// fit, it keeps its outer size and adopts measured layout (authored margins
// become minimums, the plot yields the space). When even the minimum plot does
// not fit, the Canvas grows by what is missing. No step fails the edit.
// `layout: "strict"` keeps the margins and the size exact.
export function* withGuideLayoutTransactionStages(program, apply, options = {}, scope) {
  if (program.context.deferGuideLayoutValidation === true) return yield* apply(program);
  try {
    return yield* layoutTransactionStages(program, apply, options, scope);
  } catch (error) {
    throw settleLayoutRefusal(error);
  }
}

function* layoutTransactionStages(program, apply, options, scope) {
  if (program.materializationConfigs.canvas?.responsive !== undefined) {
    return hasAdoptedLayout(program)
      ? yield* fittedTransactionStages(program, apply, options.validateCandidate, scope)
      : yield* measuredTransactionStages(program, apply, options.validateCandidate, scope);
  }
  if (!canAdoptMeasuredLayout(program)) {
    return yield* authoredMarginTransactionStages(program, apply, options, scope);
  }
  let shortfall;
  try {
    return yield* authoredMarginTransactionStages(program, apply, options, scope);
  } catch (error) {
    if (!isGuideSpaceError(error)) throw error;
    shortfall = error;
  }
  return yield* fittedTransactionStages(adoptMeasuredLayout(program), apply, options.validateCandidate, scope, shortfall);
}

function* authoredMarginTransactionStages(program, apply, { validateCandidate } = {}, scope) {
  const plot = program.materializationConfigs.canvas?.plot;
  let margin = program.materializationConfigs.canvas?.margin;
  let result;
  for (let attempt = 0; ; attempt += 1) {
    try {
      let candidate = resetLegendClipGraphics(restoreLegendItemsOffset(restoreGuideVisibilityPaint(program)))._withContext({ deferGuideLayoutValidation: true });
      if (attempt > 0) {
        const outer = exactPlotCanvas(plot, margin);
        margin = outer.margin;
        candidate = candidate
          .editGraphics({ target: "canvas", property: "width", value: outer.width })
          .editGraphics({ target: "canvas", property: "height", value: outer.height })
          ._withCanvasConfig({ ...candidate.materializationConfigs.canvas, margin });
        candidate = applyMaterializationPlan(candidate, planCanvasRematerialization(candidate));
      }
      result = yield* applyGuidePassStages(candidate, apply);
      const resources = yield* prepareCanvasResourceRevisionStages(result, scope);
      if (resources !== undefined) {
        result = applyCanvasResourceRevision(result, resources);
        result = applyMaterializationPlan(result, planCanvasRematerialization(result));
      }
      break;
    } catch (error) {
      const details = getErrorDetails(error), overflow = details?.canvasOverflow;
      if (plot === undefined || overflow === undefined || details.requiresExplicitCanvas || attempt >= 16) throw error;
      margin = Object.fromEntries(Object.keys(margin).map(side => [side, overflow[side] > 0 ? Math.ceil((margin[side] + overflow[side]) * 4) / 4 : margin[side]]));
    }
  }
  const { deferGuideLayoutValidation: _deferred, ...context } = result.context;
  if (Object.hasOwn(program.context, "deferGuideLayoutValidation")) {
    context.deferGuideLayoutValidation = program.context.deferGuideLayoutValidation;
  }
  const next = result._clone({ context });
  return validateFinalGuideLayout(next);
}

// A request refused for space outside any layout transaction (a mark that
// needs a larger plot than the Canvas leaves it) is run again inside one, so
// the Canvas makes the room the same way it does for a guide.
function replayInLayoutTransaction(program, error, replay) {
  if (!isUnsettledGuideSpaceError(error) || !(canAdoptMeasuredLayout(program) || hasAdoptedLayout(program))) return undefined;
  return withGuideLayoutTransaction(program, replay);
}
registerRequestRecovery(replayInLayoutTransaction);

export function withGuideLayoutValidation(implementation) {
  return function (args) {
    return withGuideLayoutTransaction(this, program => implementation.call(program, args));
  };
}
