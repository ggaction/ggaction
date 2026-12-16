import { isPlainObject } from "../../core/immutable.js";
import { composedSizeShare, editComposedCanvas } from "../composition/canvas.js";
import { assertProgramSingleY } from "../../materialization/frameState.js";
import { action } from "../../core/action.js";
import { annotateError } from "../../core/diagnostics.js";
import { hasPlotUnderlays } from "../../materialization/plotDrawOrder.js";
import { findLayer } from "../../selectors/layers.js";
import { prepareCanvasResourceRevisionStages, applyCanvasResourceRevision, finishCanvasStages } from "../../materialization/canvasResourceRevision.js";
import {
  DEFAULT_CANVAS,
  createGraphicBounds,
  exactPlotCanvas,
  DEFAULT_MARGIN,
  normalizeMargin,
  normalizePlotBorder,
  resolveCanvasPlot,
  validateCanvasState
} from "../../layout/canvas.js";
import { cloneAndFreeze } from "../../core/immutable.js";
import { validateOptionObject, validatePositiveFinite } from "../../core/validation.js";
import { LEAST_SHARED_PLOT, normalizeResponsiveCanvas } from "../../grammar/responsiveCanvas.js";
import { adoptedResponsivePolicy, leastSharedPolicy, onShareSteps, shareSteps } from "../../materialization/guides/adoptedLayout.js";
import { withGuideLayoutTransaction, withGuideLayoutTransactionStages } from "../../materialization/guides/layout.js";
import {
  applyMaterializationPlan,
  planCanvasRematerialization
} from "../../materialization/dependencies.js";
import {
  assertCanvasHierarchyAvailable,
  CANVAS_GRAPHIC_ID,
  findCanvasGraphic,
  PLOT_GRAPHIC_ID
} from "../../materialization/graphicHierarchy.js";

const CANVAS_OPTIONS = Object.freeze([
  "width",
  "height",
  "background",
  "margin",
  "plot",
  "plotBorder",
  "responsive",
  "layout"
]);
const LAYOUTS = Object.freeze(["auto", "strict"]);
const LAYOUT_OPTIONS = Object.freeze(["width", "height", "margin", "plot", "responsive", "layout"]);

function validateOptions(args, operation, { allowEmpty = false } = {}) {
  validateOptionObject(args, CANVAS_OPTIONS, operation, { allowEmpty });
}

function requireCanvas(program) {
  const canvas = findCanvasGraphic(program);

  if (canvas?.type !== "canvas") {
    throw new Error("editCanvas requires an existing canvas.");
  }

  return canvas;
}

function resolveCanvasState(properties, args, config = {}) {
  // Margins grown around an exact plot are not the author's: the Canvas is laid
  // out again from the margins its author gave.
  const baseMargin = (config.plot === undefined ? undefined : config.requestedMargin) ?? config.margin ?? DEFAULT_MARGIN;
  const baseSize = config.size ?? { width: "explicit", height: "explicit" };
  // A Canvas that grew to hold its guides is laid out again from the size its
  // author gave; an edit that changes no layout leaves it as it stands.
  const relays = LAYOUT_OPTIONS.some(key => Object.hasOwn(args, key));
  const authored = relays ? config.requestedSize ?? properties : properties;
  const state = {
    width: authored.width, height: authored.height, background: properties.background,
    ...(relays || config.requestedSize === undefined ? {} : { requestedSize: config.requestedSize }),
    ...args,
    margin: Object.hasOwn(args, "margin") ? normalizeMargin(args.margin, baseMargin) : baseMargin,
    requestedMargin: Object.hasOwn(args, "margin") ? normalizeMargin(args.margin, config.requestedMargin ?? baseMargin) : config.requestedMargin ?? baseMargin,
    // A partial border revises the one the author set; `false` removes it.
    plotBorder: normalizePlotBorder(!Object.hasOwn(args, "plotBorder") ? (config.plotBorder ?? false)
      : isPlainObject(args.plotBorder) && isPlainObject(config.plotBorder) ? { ...config.plotBorder, ...args.plotBorder }
        : args.plotBorder),
    size: {
      width: Object.hasOwn(args, "width") ? "explicit" : baseSize.width,
      height: Object.hasOwn(args, "height") ? "explicit" : baseSize.height
    }
  };
  delete state.plot;
  delete state.responsive;
  delete state.layout;
  // A size a composition asks of a view is the view's share of the figure; a
  // size its author states is its own again.
  const sized = ["width", "height", "plot"].some(key => Object.hasOwn(args, key));
  const sharing = sized ? composedSizeShare() : undefined;
  if (sharing !== undefined) state.shared = shareSteps(sharing.step, config.shared);
  else if (!sized && config.shared !== undefined) state.shared = config.shared;
  // An unstated layout (undefined) is the default one, "auto".
  if (Object.hasOwn(args, "layout") && args.layout !== undefined && !LAYOUTS.includes(args.layout)) {
    throw annotateError(new Error('Canvas layout must be "auto" or "strict".'),
      { code: "invalid-value", reason: "bad-value", optionPath: "layout", candidates: [...LAYOUTS] });
  }
  const layout = Object.hasOwn(args, "layout") ? args.layout ?? "auto" : config.layout ?? "auto";
  if (layout === "strict") state.layout = "strict";
  // The two sizing modes exclude each other. Naming both in one call is a
  // conflict; naming one replaces the other the Canvas had before.
  const asksPlot = Object.hasOwn(args, "plot") && args.plot !== false;
  const asksResponsive = Object.hasOwn(args, "responsive") && args.responsive !== false;
  if (asksPlot && asksResponsive) {
    throw annotateError(new Error("Canvas responsive cannot be combined with exact inner plot dimensions: give the plot " +
      "size (plot) or a responsive layout (responsive), not both."),
    { code: "invalid-option", reason: "bad-option", optionPath: "responsive", candidates: ["plot", "responsive"] });
  }
  // So does an outer size: said in an edit, it replaces the exact plot the
  // Canvas had, and the plot becomes what the margins leave.
  const asksOuter = !Object.hasOwn(args, "plot") && ["width", "height"].some(key => Object.hasOwn(args, key));
  const plot = asksResponsive ? undefined : resolveCanvasPlot(args, asksOuter ? undefined : config.plot);
  if (plot === undefined) {
    validatePositiveFinite(state.width, "Canvas width");
    validatePositiveFinite(state.height, "Canvas height");
  }
  // Measured layout the engine adopted is not an authored decision: an exact
  // plot, strict margins or an explicit responsive option replaces it.
  const keepsAdopted = config.adoptedLayout === true && !Object.hasOwn(args, "responsive") &&
    plot === undefined && layout !== "strict";
  if (keepsAdopted) state.adoptedLayout = true;
  // The adopted minimum plot follows the Canvas size it was derived from; an
  // edit that lays nothing out keeps the one the layout was solved with.
  const responsive = Object.hasOwn(args, "responsive") ? normalizeResponsiveCanvas(args.responsive)
    : keepsAdopted ? relays || config.responsive === undefined ? adoptedResponsivePolicy(state.requestedSize ?? state) : config.responsive
    : config.adoptedLayout === true || asksPlot ? undefined : config.responsive;
  if (responsive !== undefined) {
    state.responsive = responsive;
    if (config.responsiveResult !== undefined) state.responsiveResult = config.responsiveResult;
  }
  if (plot !== undefined) {
    state.plot = plot;
    Object.assign(state, exactPlotCanvas(plot, state.margin));
    state.size = { width: "explicit", height: "explicit" };
  }
  // Margins that leave no plot are a size the Canvas cannot be drawn at. Unless
  // the author asked for exact layout, it starts grown to hold them and the
  // layout that follows fits it from the size they gave.
  const cramped = state.margin.left + state.margin.right >= state.width || state.margin.top + state.margin.bottom >= state.height;
  const authoredResponsive = Object.hasOwn(args, "responsive") || config.responsive !== undefined && config.adoptedLayout !== true;
  if (cramped && plot === undefined && layout !== "strict" && !authoredResponsive) {
    const across = state.margin.left + state.margin.right, down = state.margin.top + state.margin.bottom;
    // A share keeps the least plot a view of a figure is drawn with, whatever
    // share it was asked for, and grows by the steps of its share.
    const shared = state.shared !== undefined && plot === undefined;
    const policy = shared ? leastSharedPolicy({ width: across + LEAST_SHARED_PLOT.width, height: down + LEAST_SHARED_PLOT.height })
      : adoptedResponsivePolicy(state);
    const minimum = policy.minPlotSize;
    state.requestedSize = { width: state.width, height: state.height };
    state.width = shared ? onShareSteps(state.width, across + minimum.width, state.shared.width)
      : Math.max(state.width, across + minimum.width);
    state.height = shared ? onShareSteps(state.height, down + minimum.height, state.shared.height)
      : Math.max(state.height, down + minimum.height);
    state.adoptedLayout = true;
    state.responsive = policy;
  }
  validateCanvasState(state);
  return cloneAndFreeze(state);
}

function applyCanvasState(program, args, state) {
  let next = program;
  const regrows = program.materializationConfigs.canvas?.requestedSize !== undefined && state.requestedSize === undefined;
  for (const property of ["width", "height", "background"]) {
    if (Object.hasOwn(args, property) || (state.plot !== undefined || regrows) && property !== "background") {
      next = next.editGraphics({ target: CANVAS_GRAPHIC_ID, property, value: state[property] });
    }
  }
  return next._withCanvasConfig(canvasConfig(state));
}

function canvasConfig(state) {
  return { margin: state.margin, size: state.size,
    ...(state.responsive === undefined ? {} : { responsive: state.responsive,
      ...(state.responsiveResult === undefined ? {} : { responsiveResult: state.responsiveResult }) }),
    ...(state.plot === undefined ? {} : { plot: state.plot, requestedMargin: state.requestedMargin }),
    ...(state.layout === undefined ? {} : { layout: state.layout }),
    ...(state.adoptedLayout === true && state.responsive !== undefined ? { adoptedLayout: true } : {}),
    ...(state.shared === undefined || state.plot !== undefined ? {} : { shared: state.shared }),
    ...(state.requestedSize === undefined || state.adoptedLayout !== true ? {} : { requestedSize: state.requestedSize }),
    ...(state.plotBorder === false ? {} : { plotBorder: state.plotBorder }) };
}

function previewCanvasState(program, state) {
  const canvas = program.graphicSpec.objects[CANVAS_GRAPHIC_ID];
  return { ...program, constructor: program.constructor, graphicSpec: { ...program.graphicSpec, objects: { ...program.graphicSpec.objects,
    [CANVAS_GRAPHIC_ID]: { ...canvas, properties: { ...canvas.properties, width: state.width, height: state.height, background: state.background } } } },
    materializationConfigs: { ...program.materializationConfigs, canvas: canvasConfig(state) } };
}

function assertBorderAvailable(program, state) {
  if (state.plotBorder !== false && program.materializationConfigs.canvas?.plotBorder === undefined &&
      (program.graphicSpec.objects.plotBorder !== undefined || findLayer(program, "plotBorder") !== undefined)) {
    throw new Error('Canvas plotBorder requires the reserved graphic id "plotBorder".');
  }
}

function createHierarchy(program) {
  return program.createGraphics({ id: CANVAS_GRAPHIC_ID, type: "canvas" })
    .createGraphics({ id: PLOT_GRAPHIC_ID, type: "collection", parent: CANVAS_GRAPHIC_ID });
}

function initialSize(args) {
  return Object.fromEntries(["width", "height"].map(key =>
    [key, args.plot || Object.hasOwn(args, key) ? "explicit" : "auto"]));
}

export const editCanvas = /* @__PURE__ */ action(
  {
    op: "editCanvas",
    description: "Edit canvas properties and authoring bounds.",
    scope: "any"
  },
  function (args = {}) {
    if (this.compositionSpec !== undefined) {
      validateOptions(args, "editCanvas");
      return editComposedCanvas(this, args, editCanvas);
    }
    // A chart with no Canvas yet gets the one the request describes.
    if (findCanvasGraphic(this)?.type !== "canvas") {
      validateOptions(args, "editCanvas");
      return this.createCanvas(args);
    }
    return finishCanvasStages(editCanvasStages(this, args));
  }
);

// The Basic entry has no compositions: its editCanvas is the single-chart one.
export const editBasicCanvas = /* @__PURE__ */ action(
  {
    op: "editCanvas",
    description: "Edit canvas properties and authoring bounds.",
    scope: "any"
  },
  function (args = {}) {
    if (findCanvasGraphic(this)?.type !== "canvas") {
      validateOptions(args, "editCanvas");
      return this.createCanvas(args);
    }
    return finishCanvasStages(editCanvasStages(this, args));
  }
);

export function* editCanvasStages(program, args = {}, scope) {
  validateOptions(args, "editCanvas");
  const state = resolveCanvasState(requireCanvas(program).properties, args, program.materializationConfigs.canvas);
  assertBorderAvailable(program, state);
  const changesLayout = LAYOUT_OPTIONS.some(key => Object.hasOwn(args, key));
  const preview = previewCanvasState(program, state);
  if (changesLayout) {
    const plot = state.responsive === undefined ? undefined : createGraphicBounds(state);
    const prospective = plot === undefined ? preview : { ...preview,
      context: { ...preview.context, responsivePlot: { left: plot.x, right: plot.x + plot.width,
        top: plot.y, bottom: plot.y + plot.height } } };
    assertProgramSingleY(prospective, { materialized: true, allowIncomplete: true });
  }
  const resources = changesLayout && state.responsive === undefined
    ? yield* prepareCanvasResourceRevisionStages(preview, scope) : undefined;
  let next = program;
  if (state.plotBorder === false && program.materializationConfigs.canvas?.plotBorder !== undefined) {
    next = next.editGraphics({ target: "plotBorder", remove: true });
  }
  next = applyCanvasState(next, args, state);
  next = applyCanvasResourceRevision(next, resources);

  if (
    changesLayout
  ) {
    next = yield* withGuideLayoutTransactionStages(next, function* (candidate) {
      return candidate.materializationConfigs.canvas?.responsive === undefined
        ? applyMaterializationPlan(candidate, planCanvasRematerialization(candidate)) : candidate;
    }, { validateCandidate: candidate => assertProgramSingleY(candidate, { materialized: true, allowIncomplete: true }) }, scope);
  } else if (state.plotBorder !== false && Object.hasOwn(args, "plotBorder")) {
    next = next.rematerializePlotBorder();
  }

  return hasPlotUnderlays(program) || hasPlotUnderlays(next) ? next.rematerializePlotDrawOrder() : next;
}

export const createCanvas = /* @__PURE__ */ action(
  {
    op: "createCanvas",
    description: "Create and configure the chart canvas.",
    scope: "any"
  },
  function (args = {}) {
    validateOptions(args, "createCanvas", { allowEmpty: true });

    assertCanvasHierarchyAvailable(this);

    const plot = resolveCanvasPlot(args);
    const options = { ...DEFAULT_CANVAS, ...args };
    if (plot !== undefined) {
      delete options.width;
      delete options.height;
    }
    const next = createHierarchy(this).editCanvas(options);
    return next._withCanvasConfig({ ...next.materializationConfigs.canvas, size: initialSize(args) });
  }
);

export const createBasicCanvas = /* @__PURE__ */ action(
  {
    op: "createCanvas",
    description: "Create and configure the chart canvas.",
    scope: "any"
  },
  function (args = {}) {
    validateOptions(args, "createCanvas", { allowEmpty: true });
    assertCanvasHierarchyAvailable(this);
    const state = resolveCanvasState(DEFAULT_CANVAS, args, { size: initialSize(args) });
    assertBorderAvailable(this, state);
    const next = applyCanvasState(createHierarchy(this), state, state);
    const configured = state.plotBorder === false ? next : next.rematerializePlotBorder();
    return state.responsive === undefined ? configured
      : withGuideLayoutTransaction(configured, candidate => candidate);
  }
);
