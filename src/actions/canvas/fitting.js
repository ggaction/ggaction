import { annotateError } from "../../core/diagnostics.js";
import { cartesianAxisOwners } from "../../selectors/axes.js";
import { axisGraphicIds } from "../../materialization/guides/resources.js";
import { action } from "../../core/action.js";
import {
  validateNonNegativeFinite,
  validatePositiveFinite,
  validateOptionObject
} from "../../core/validation.js";
import { resolveGraphicBounds } from "../../layout/canvas.js";
import { findCanvasGraphic } from
  "../../materialization/graphicHierarchy.js";
import { resolveConcreteGraphicBounds } from "../../grammar/schemas/graphicBounds.js";
import { textBoundsFitCanvas } from "../../core/textMetrics.js";
import { isOwned } from "../../core/immutable.js";
import { getErrorDetails } from "../../core/diagnostics.js";
import { MINIMUM_PLOT_SIZE } from "../../grammar/responsiveCanvas.js";
import { adoptedResponsivePolicy, hasAdoptedLayout, requestedCanvasSize } from "../../materialization/guides/adoptedLayout.js";

const OPTIONS = Object.freeze([
  "padding",
  "minPlotWidth",
  "minPlotHeight",
  "iterationLimit",
  "overflow",
  "align"
]);
const SIDES = Object.freeze(["top", "right", "bottom", "left"]);
const DEFAULTS = Object.freeze({
  padding: 0,
  minPlotWidth: MINIMUM_PLOT_SIZE.width,
  minPlotHeight: MINIMUM_PLOT_SIZE.height,
  iterationLimit: 32,
  overflow: "error",
  align: "preserve"
});
const UNITS_PER_PIXEL = 4;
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

// In exact-plot mode only the outer space is fitted. User-authored margins
// are a minimum; temporary guide reservations may be reclaimed. Their origin
// survives persistence and repeated centering, unlike the resolved margins.
// How far what is drawn reaches past the plot on each side.
function contentReach(program) {
  const plot = resolveGraphicBounds(program);
  const bounds = [];
  const collect = id => {
    const object = program.graphicSpec.objects[id];
    if (object.type === "canvas") { for (const child of object.children ?? []) collect(child); return; }
    const b = resolveConcreteGraphicBounds(program.graphicSpec, id, program.materializationConfigs.textMetrics);
    if (b) bounds.push(b);
  };
  for (const id of program.graphicSpec.order) collect(id);
  const content = { left: Math.min(...bounds.map(b=>b.left),plot.x), right: Math.max(...bounds.map(b=>b.right),plot.x+plot.width),
    top: Math.min(...bounds.map(b=>b.top),plot.y), bottom: Math.max(...bounds.map(b=>b.bottom),plot.y+plot.height) };
  return { left: Math.max(0,plot.x-content.left), right: Math.max(0,content.right-plot.x-plot.width),
    top: Math.max(0,plot.y-content.top), bottom: Math.max(0,content.bottom-plot.y-plot.height) };
}

function fitExactPlot(program, policy) {
  const config = program.materializationConfigs.canvas, plot = resolveGraphicBounds(program);
  const floor = config.requestedMargin ?? config.margin;
  const reach = contentReach(program);
  const required = Object.fromEntries(SIDES.map(side => [side, reach[side] + policy.padding]));
  const margin = Object.fromEntries(SIDES.map(side=>[side,Math.max(floor[side],required[side])]));
  if (policy.align === "center") for (const [first,second] of [["left","right"],["top","bottom"]]) {
    const slack = margin[first]+margin[second]-required[first]-required[second];
    margin[first]=required[first]+slack/2; margin[second]=required[second]+slack/2;
  }
  let next = sameMargin(margin, config.margin) ? program : program.editCanvas({ plot: config.plot, margin });
  next = next._withCanvasConfig({ ...next.materializationConfigs.canvas, requestedMargin: floor });
  const issues = [];
  if (plot.width < policy.minPlotWidth) issues.push(`plot width ${plot.width} is smaller than minPlotWidth ${policy.minPlotWidth}`);
  if (plot.height < policy.minPlotHeight) issues.push(`plot height ${plot.height} is smaller than minPlotHeight ${policy.minPlotHeight}`);
  if (issues.length && policy.overflow === "error") throw new Error(`fitCanvas overflow: ${issues.join("; ")}.`);
  return next._withMaterializationConfig(["fitting"], { policy, result: {
    status: issues.length ? "overflow" : "fit", margin: next.materializationConfigs.canvas.margin,
    plot: { width: plot.width, height: plot.height }, iterations: 1, issues,
    signature: layoutSignature(next)
  } });
}

// Full binds its route continuation check: a probe never absorbs a prepared
// route continuation, its mismatch, or its quota, deadline or abort.
const continuationChecks = new WeakMap();
export function registerFitContinuationCheck(ProgramClass, check) {
  if (typeof ProgramClass !== "function" || typeof check !== "function" || continuationChecks.has(ProgramClass)) throw new TypeError("Fit continuation check requires one exact constructor binding.");
  continuationChecks.set(ProgramClass, check);
}

// A fitting probe asks whether these exact margins hold every guide, so it
// never lets the Canvas adopt measured layout to make them hold.
function probe(program, margin) {
  try {
    const next = (program.context.strictGuideLayout === true ? program
      : program._withContext({ strictGuideLayout: true })).editCanvas({ margin });
    for (const owner of cartesianAxisOwners(next).filter(owner => owner.channel === "y")) {
    const title = owner.config?.title;
    if (title?.inferredOffset && Math.abs(Math.cos(title.rotation)) < 1e-10) {
      const bounds = resolveConcreteGraphicBounds(next.graphicSpec, axisGraphicIds("y", owner.id)[3], next.materializationConfigs.textMetrics);
      const edge = title.position === "right" ? "right" : "left";
      const reserve = title.fontSize / 4 * (edge === "right" ? 1 : -1);
      if (!textBoundsFitCanvas({...bounds, [edge]: bounds[edge] + reserve}, findCanvasGraphic(next).properties)) {
        return {ok:false, message:"Fitting retains inferred axis-title ink clearance."};
      }
    }
    }
    return { ok: true, program: next };
  } catch (error) {
    continuationChecks.get(program.constructor)?.(error);
    // A probe asks one thing: do these margins hold every guide. A refusal
    // the layout gave is that answer, with its reason. An error of another
    // kind says nothing about margins and is the caller's to see.
    if (!(error instanceof Error) || error instanceof TypeError || error instanceof ReferenceError || error instanceof SyntaxError) throw error;
    const { reason, canvasOverflow: overflow } = getErrorDetails(error) ?? {};
    return { ok: false, message: error.message, ...(reason === undefined ? {} : { reason }), ...(overflow === undefined ? {} : { overflow }) };
  }
}

function marginWith(margin, side, value) {
  return { ...margin, [side]: value };
}

function minimizeSide(program, margin, side, policy) {
  const current = margin[side];
  const floor = Math.ceil(policy.padding * UNITS_PER_PIXEL) /
    UNITS_PER_PIXEL;
  if (floor > current) {
    const expanded = marginWith(margin, side, floor);
    const result = probe(program, expanded);
    return result.ok
      ? { program: result.program, margin: expanded, iterations: 1, issues: [] }
      : {
          program,
          margin,
          iterations: 1,
          issues: [`${side} padding: ${result.message}`]
        };
  }

  let low = Math.ceil(policy.padding * UNITS_PER_PIXEL);
  let high = Math.floor(current * UNITS_PER_PIXEL);
  if (low > high) {
    return { program, margin, iterations: 0, issues: [] };
  }

  const cache = new Map();
  const test = units => {
    if (cache.has(units)) return cache.get(units);
    const result = probe(
      program,
      marginWith(margin, side, units / UNITS_PER_PIXEL)
    );
    cache.set(units, result);
    return result;
  };
  let iterations = 0;
  const upper = test(high);
  iterations += 1;
  // The margin the Canvas has does not hold the guides exactly: this side is
  // left as it is, and the fit says so instead of reporting a fit.
  if (!upper.ok) {
    return { program, margin, iterations, issues: [], unfitted: [{ side, message: upper.message,
      ...(upper.reason === undefined ? {} : { reason: upper.reason }) }] };
  }
  // Ask the floor first: measured layout takes guide room from the plot, so a
  // side usually fits there. A refusal that says how far the guides run past
  // the Canvas on this side names the margin to ask next, and one step below
  // it settles the answer; the search that follows covers what is left.
  if (low < high) {
    let asked = low, answer = test(asked);
    iterations += 1;
    if (answer.ok) high = low;
    else {
      low = asked + 1;
      for (let jump = 0; jump < 2 && low < high; jump += 1) {
        const over = answer.overflow?.[side];
        if (!(over > 0)) break;
        asked += Math.ceil(over * UNITS_PER_PIXEL);
        if (asked < low || asked >= high) break;
        answer = test(asked);
        iterations += 1;
        if (!answer.ok) { low = asked + 1; continue; }
        high = asked;
        if (asked > low) {
          iterations += 1;
          if (test(asked - 1).ok) high = asked - 1;
          else low = asked;
        }
        break;
      }
    }
  }

  while (low < high && iterations < policy.iterationLimit) {
    const middle = Math.floor((low + high) / 2);
    const result = test(middle);
    iterations += 1;
    if (result.ok) high = middle;
    else low = middle + 1;
  }
  const best = test(high);
  const fittedMargin = marginWith(
    margin,
    side,
    high / UNITS_PER_PIXEL
  );
  return {
    program: best.program,
    margin: fittedMargin,
    iterations,
    issues: low === high
      ? []
      : [`${side} fitting reached iterationLimit ${policy.iterationLimit}`]
  };
}

function fitMargins(program, policy) {
  let probeProgram = program;
  let margin = { ...program.materializationConfigs.canvas.margin };
  let iterations = 0;
  const issues = [], unfitted = [];
  // Every side at its floor is the least a fit can give: when the guides hold
  // there, there is nothing left to search.
  const floor = Math.ceil(policy.padding * UNITS_PER_PIXEL) / UNITS_PER_PIXEL;
  if (SIDES.every(side => margin[side] >= floor) && SIDES.some(side => margin[side] > floor)) {
    const least = probe(program, Object.fromEntries(SIDES.map(side => [side, floor])));
    iterations += 1;
    if (least.ok) return { margin: least.program.materializationConfigs.canvas.margin, iterations, issues, unfitted };
  }
  for (const side of SIDES) {
    const result = minimizeSide(probeProgram, margin, side, policy);
    probeProgram = result.program;
    margin = result.margin;
    iterations += result.iterations;
    issues.push(...result.issues);
    unfitted.push(...result.unfitted ?? []);
  }
  return { margin, iterations, issues, unfitted };
}

function sameMargin(first, second) {
  return SIDES.every(side => first[side] === second[side]);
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

export const fitCanvas = /* @__PURE__ */ action(
  {
    op: "fitCanvas",
    description: "Fit Canvas margins around existing layout resources."
  },
  function (args = {}) {
    const policy = normalizeOptions(args, defaultMinimumPlot(this));
    const canvas = findCanvasGraphic(this);
    if (canvas?.type !== "canvas" ||
        this.materializationConfigs.canvas?.margin === undefined) {
      throw new Error("fitCanvas requires an existing Canvas.");
    }
    const previous = this.materializationConfigs.fitting;
    if (samePolicy(previous?.policy, policy) &&
        previous?.result?.signature === layoutSignature(this)) {
      return this;
    }
    if (this.materializationConfigs.canvas.plot !== undefined) return fitExactPlot(this, policy);
    const sourceMargin = this.materializationConfigs.canvas.margin;
    const fitted = fitMargins(this, policy);
    // Centred, the plot stands in the middle of the Canvas: opposite margins
    // are equal, each the larger of the two the guides need.
    if (policy.align === "center") {
      const across = Math.max(fitted.margin.left, fitted.margin.right), down = Math.max(fitted.margin.top, fitted.margin.bottom);
      const centred = { top: down, right: across, bottom: down, left: across };
      if (!sameMargin(centred, fitted.margin)) {
        const held = probe(this, centred);
        fitted.iterations += 1;
        if (held.ok) fitted.margin = centred;
        else fitted.unfitted.push({ side: "center", message: held.message, ...(held.reason === undefined ? {} : { reason: held.reason }) });
      }
    }
    let next = sameMargin(sourceMargin, fitted.margin)
      ? this
      : this.editCanvas({ margin: fitted.margin });
    const plot = resolveGraphicBounds(next);
    if (plot.width < policy.minPlotWidth) {
      fitted.issues.push(
        `plot width ${plot.width} is smaller than minPlotWidth ${policy.minPlotWidth}`
      );
    }
    if (plot.height < policy.minPlotHeight) {
      fitted.issues.push(
        `plot height ${plot.height} is smaller than minPlotHeight ${policy.minPlotHeight}`
      );
    }
    if (fitted.issues.length > 0 && policy.overflow === "error") {
      throw new Error(`fitCanvas overflow: ${fitted.issues.join("; ")}.`);
    }
    next = next._withMaterializationConfig(["fitting"], {
      policy,
      result: {
        // "unfitted": no side overflows, but a side was left as it is because
        // its margin does not hold the guides exactly; `unfitted` says which and why.
        status: fitted.issues.length > 0 ? "overflow" : fitted.unfitted.length > 0 ? "unfitted" : "fit",
        margin: fitted.margin,
        plot: { width: plot.width, height: plot.height },
        iterations: fitted.iterations,
        issues: fitted.issues,
        ...(fitted.unfitted.length === 0 ? {} : { unfitted: fitted.unfitted }),
        signature: layoutSignature(next)
      }
    });
    return next;
  }
);
