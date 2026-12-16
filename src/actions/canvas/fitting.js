import { annotateError } from "../../core/diagnostics.js";
import { action } from "../../core/action.js";
import { validateNonNegativeFinite, validatePositiveFinite, validateOptionObject } from "../../core/validation.js";
import { resolveGraphicBounds } from "../../layout/canvas.js";
import { findCanvasGraphic } from "../../materialization/graphicHierarchy.js";
import { isOwned } from "../../core/immutable.js";
import { MINIMUM_PLOT_SIZE } from "../../grammar/responsiveCanvas.js";
import { adoptedResponsivePolicy, requestedCanvasSize } from "../../materialization/guides/adoptedLayout.js";
import { probe } from "./fitProbe.js";
import { fitMargins, sameMargin } from "./fitMargins.js";
import { fitExactPlot } from "./fitExactPlot.js";
export { registerFitContinuationCheck } from "./fitProbe.js";

const OPTIONS = Object.freeze([
  "padding",
  "minPlotWidth",
  "minPlotHeight",
  "iterationLimit",
  "overflow",
  "align"
]);
const DEFAULTS = Object.freeze({
  padding: 0,
  minPlotWidth: MINIMUM_PLOT_SIZE.width,
  minPlotHeight: MINIMUM_PLOT_SIZE.height,
  iterationLimit: 32,
  overflow: "error",
  align: "preserve"
});
const signatures = new WeakMap();

// The plot a fit accepts when the author names no minimum: the one the rest of
// the layout holds this Canvas to (the usual minimum, or half of a Canvas too
// small for it), and never more than an exact plot the author gave.
function defaultMinimumPlot(program) {
  const config = program.materializationConfigs.canvas, canvas = findCanvasGraphic(program);
  if (canvas?.type !== "canvas" || config?.margin === undefined) return MINIMUM_PLOT_SIZE;
  if (config.plot !== undefined) {
    return { width: Math.min(MINIMUM_PLOT_SIZE.width, config.plot.width), height: Math.min(MINIMUM_PLOT_SIZE.height, config.plot.height) };
  }
  // A view that shares a figure is held to the plot its share was laid out with.
  if (config.adoptedLayout === true && config.shared !== undefined && config.responsive !== undefined) return config.responsive.minPlotSize;
  return adoptedResponsivePolicy(requestedCanvasSize(program) ?? canvas.properties).minPlotSize;
}

function normalizeOptions(args, minimum = MINIMUM_PLOT_SIZE) {
  validateOptionObject(args, OPTIONS, "fitCanvas", { allowEmpty: true });
  const policy = { ...DEFAULTS, minPlotWidth: minimum.width, minPlotHeight: minimum.height, ...args };
  validateNonNegativeFinite(policy.padding, "fitCanvas padding");
  validatePositiveFinite(policy.minPlotWidth, "fitCanvas minPlotWidth");
  validatePositiveFinite(policy.minPlotHeight, "fitCanvas minPlotHeight");
  if (!Number.isInteger(policy.iterationLimit) ||
      policy.iterationLimit <= 0 || policy.iterationLimit > 64) {
    throw new RangeError(
      "fitCanvas iterationLimit must be an integer from 1 through 64."
    );
  }
  if (!["error", "report"].includes(policy.overflow)) {
    throw new Error(`Unsupported fitCanvas overflow policy "${policy.overflow}".`);
  }
  if (!["preserve", "center"].includes(policy.align)) throw new Error('fitCanvas align must be "preserve" or "center".');
  return policy;
}

function samePolicy(first, second) {
  return OPTIONS.every(option => first?.[option] === second[option]);
}

function layoutSignature(program) {
  const graphicSpec = program.graphicSpec, configs = program.materializationConfigs;
  const cached = signatures.get(graphicSpec);
  if (cached && cached.canvas === configs.canvas && cached.guides === configs.guides && cached.title === configs.title) {
    return cached.signature;
  }
  const source = JSON.stringify({
    graphicSpec,
    canvas: configs.canvas,
    guides: configs.guides,
    title: configs.title
  });
  // Two independent 32-bit lanes avoid a BigInt allocation for every byte of
  // a large facet/mark scene. This is an invalidation fingerprint, not a digest.
  let first = 0x811c9dc5, second = 0x9e3779b9;
  for (let index = 0; index < source.length; index += 1) {
    const code = source.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ code, 0x85ebca6b);
  }
  const signature = [first, second].map(value => (value >>> 0).toString(16).padStart(8, "0")).join("");
  // Fitting itself only adds its result metadata, leaving these four immutable
  // inputs unchanged. Preserve the persisted signature while avoiding another
  // full-scene serialization/hash on subsequent no-op fits.
  if (isOwned(graphicSpec)) signatures.set(graphicSpec, {
    canvas: configs.canvas, guides: configs.guides, title: configs.title, signature
  });
  return signature;
}

// A fit that leaves the plot under the minimum it was asked to keep. A larger
// Canvas, a smaller minimum or a report of the overflow cures it. It is not a
// refusal for room a layout transaction could make: the Canvas keeps its size.
function overflowRefusal(issues, plot, policy) {
  return annotateError(new Error(`fitCanvas overflow: ${issues.join("; ")}. Give the Canvas more room with ` +
    "editCanvas({ width, height }), ask for a smaller minPlotWidth or minPlotHeight, or use fitCanvas({ overflow: \"report\" }) " +
    "to keep the fit and record the overflow."), {
    code: "incompatible-resource", reason: "unsupported-request", use: "editCanvas",
    optionPath: plot.width < policy.minPlotWidth ? "minPlotWidth" : "minPlotHeight",
    plotShortfall: { width: Math.max(0, policy.minPlotWidth - plot.width), height: Math.max(0, policy.minPlotHeight - plot.height) }
  });
}

function minimumPlotIssues(plot, policy) {
  const issues = [];
  if (plot.width < policy.minPlotWidth) issues.push(`plot width ${plot.width} is smaller than minPlotWidth ${policy.minPlotWidth}`);
  if (plot.height < policy.minPlotHeight) issues.push(`plot height ${plot.height} is smaller than minPlotHeight ${policy.minPlotHeight}`);
  return issues;
}

// The fixed Canvas laid out at the fitted margins: the probe that measured
// them when it holds exactly them, and otherwise one edit.
function laidOutAt(program, fitted) {
  if (sameMargin(program.materializationConfigs.canvas.margin, fitted.margin)) return program;
  const probed = fitted.program;
  if (probed !== undefined && sameMargin(probed.materializationConfigs.canvas.margin, fitted.margin)) return probed;
  return program.editCanvas({ margin: fitted.margin });
}

function fitFixedCanvas(program, policy) {
  const fitted = fitMargins(program, policy);
  // Centred, the plot stands in the middle of the Canvas: opposite margins
  // are equal, each the larger of the two the guides need.
  if (policy.align === "center") {
    const across = Math.max(fitted.margin.left, fitted.margin.right), down = Math.max(fitted.margin.top, fitted.margin.bottom);
    const centred = { top: down, right: across, bottom: down, left: across };
    if (!sameMargin(centred, fitted.margin)) {
      const held = probe(program, centred);
      fitted.iterations += 1;
      if (held.ok) Object.assign(fitted, { margin: centred, program: held.program });
      else fitted.unfitted.push({ side: "center", message: held.message, ...(held.reason === undefined ? {} : { reason: held.reason }) });
    }
  }
  const next = laidOutAt(program, fitted);
  const plot = resolveGraphicBounds(next);
  return { program: next, plot: { width: plot.width, height: plot.height }, margin: fitted.margin,
    iterations: fitted.iterations, issues: [...fitted.issues, ...minimumPlotIssues(plot, policy)], unfitted: fitted.unfitted };
}

export const fitCanvas = /* @__PURE__ */ action(
  {
    op: "fitCanvas",
    description: "Fit Canvas margins around existing layout resources."
  },
  function (args = {}) {
    const policy = normalizeOptions(args, defaultMinimumPlot(this));
    const canvas = findCanvasGraphic(this);
    if (canvas?.type !== "canvas" || this.materializationConfigs.canvas?.margin === undefined) {
      throw new Error("fitCanvas requires an existing Canvas.");
    }
    const previous = this.materializationConfigs.fitting;
    if (samePolicy(previous?.policy, policy) && previous?.result?.signature === layoutSignature(this)) return this;
    const exact = this.materializationConfigs.canvas.plot !== undefined;
    const fitted = exact ? fitExactPlot(this, policy) : fitFixedCanvas(this, policy);
    if (exact) fitted.issues.push(...minimumPlotIssues(fitted.plot, policy));
    if (fitted.issues.length > 0 && policy.overflow === "error") throw overflowRefusal(fitted.issues, fitted.plot, policy);
    const unfitted = fitted.unfitted ?? [];
    const next = fitted.program;
    return next._withMaterializationConfig(["fitting"], {
      policy,
      result: {
        // "unfitted": no side overflows, but a side was left as it is because
        // its margin does not hold the guides exactly; `unfitted` says which and why.
        status: fitted.issues.length > 0 ? "overflow" : unfitted.length > 0 ? "unfitted" : "fit",
        margin: exact ? next.materializationConfigs.canvas.margin : fitted.margin,
        plot: fitted.plot,
        iterations: fitted.iterations ?? 1,
        issues: fitted.issues,
        ...(unfitted.length === 0 ? {} : { unfitted }),
        signature: layoutSignature(next)
      }
    });
  }
);
