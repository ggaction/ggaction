import { currentDataId } from "../../../selectors/datasets.js";
import { assertConstantsUnencoded } from "../../encodings/encodedProperty.js";
import { nothingStated, annotateError } from "../../../core/diagnostics.js";
import { defaultMarkLabelContent, defaultMarkLabelOffset } from "../../../grammar/markLabels.js";
import { normalizeScreenAnnotationAnchor } from "../../../grammar/screenAnnotation.js";
import { isGeoLabelSource } from "../../../grammar/geo/mark.js";
import { applyMarkBlend } from "../blend.js";
import { validateRequestedMarkBlend } from "../../../grammar/markBlend.js";
import { selectionPredicate } from "../../../materialization/selection/state.js";
import { rematerializeHighlightBaseline } from "../lifecycle.js";
import { materializeMarkOutput } from "../../../materialization/markOutput.js";
import { requestedMarkClip, validateMarkClipCoordinate } from "../../../selectors/markClip.js";
import { TEXT_LABEL_LAYOUT_OPTIONS } from "./layout.js";
import { action } from "../../../core/action.js";
import { validateUserId } from "../../../core/identifiers.js";
import {
  DEFAULT_TEXT_MARK,
  TEXT_MARK_STYLE_OPTIONS,
  isSourceOwnedText,
  normalizeTextMarkConfig
} from "../../../grammar/text.js";
import { findCoordinate } from "../../../selectors/coordinates.js";
import {
  canMaterializeArc,
  canMaterializeRect,
  canMaterializeText,
  canMaterializeTextSource,
  isTextSource
} from "../../../materialization/marks/index.js";
import {
  resolveTextGraphicItems,
  validateSourceMarkLabelPlacement
} from "../../../materialization/text.js";
import { markLabelPlacementLeaderId } from "../../../layout/labels.js";
import { resolveMarkSelection } from
  "../../../materialization/selection/state.js";
import { rematerializeLabelsBeforeHighlights } from
  "../../selection/actions.js";
import { normalizeLabelSelectionCreate } from
  "../../../grammar/markLabelSelection.js";
import { findLayer, resolveEligibleLayer, selectImplicitLayer } from "../../../selectors/layers.js";
import { plotLabelAnchor, plotOwner } from "../../../selectors/markOwners.js";
import {
  applyLayeredMarkInheritance,
  assertMarkAvailable,
  resolveCompatibleEncodings,
  resolveMarkData,
  resolveMarkId,
  validateMarkOptions
} from "../shared.js";
import {
  resolveFacadeData,
  resolveFacadeId
} from "../../charts/shared.js";
import { resolveMarkGraphicPlacement, resolveCanvasGraphicPlacement } from
  "../../../materialization/graphicHierarchy.js";
import { validateItemMissing } from "../../../grammar/itemMissing.js";

const STYLE_OPTIONS = Object.freeze(["blend", "clip", ...TEXT_MARK_STYLE_OPTIONS]);
const CREATE_OPTIONS = Object.freeze(["blend", "id", "data", "source", "text", "missing", ...STYLE_OPTIONS]);
const EDIT_OPTIONS = Object.freeze(["blend", "target", "missing", "textOverrides", ...STYLE_OPTIONS]);
const REMATERIALIZE_OPTIONS = Object.freeze(["id", "replayLayout"]);

function sourceMatchesData(program, layer, requestedData) {
  if (isGeoLabelSource(layer) || requestedData === undefined || layer?.data === requestedData) return true;
  return program.markConfigs[layer.id]?.gradientPlot?.source === requestedData;
}

function eligibleSource(program, layer, requestedData) {
  if (
    !isTextSource(layer) ||
    !sourceMatchesData(program, layer, requestedData)
  ) return false;
  if (isGeoLabelSource(layer)) return canMaterializeTextSource(program, layer);
  if (["x", "y", "theta", "radius"].some(channel => layer.conditionals?.[channel] !== undefined)) return canMaterializeTextSource(program, layer);
  if (layer.mark.type === "trail") return canMaterializeTextSource(program, layer);
  if (layer.mark.type === "arc") return canMaterializeArc(program, layer);
  if (
    layer.mark.type === "point" &&
    findCoordinate(program, layer.coordinate)?.type === "polar"
  ) {
    return layer.encoding?.theta?.scale !== undefined &&
      layer.encoding?.radius?.scale !== undefined;
  }
  if (layer.mark.type === "rect" && (canMaterializeRect(program, layer) ||
    program.markConfigs[layer.id]?.gradientPlot?.materialized === true)) return true;
  const encodings = resolveCompatibleEncodings(program, layer, "text");
  return encodings.x !== undefined && encodings.y !== undefined;
}

function resolveTextInheritance(program, args, { anyData = false } = {}) {
  if (Object.hasOwn(args, "source")) {
    if (Object.hasOwn(args, "data")) {
      throw new Error("createTextMark source and data are mutually exclusive.");
    }
    return textInheritance(program, resolveEligibleLayer(program, {
      target: validateUserId(args.source, "Text source id"),
      predicate: isTextSource,
      label: "text source"
    }));
  }
  if (Object.hasOwn(args, "data")) return undefined;
  const requestedData = anyData ? undefined : currentDataId(program);
  const candidates = program.semanticSpec.layers.filter(layer =>
    eligibleSource(program, layer, requestedData)
  );
  const source = selectImplicitLayer(program, candidates);
  if (source === undefined && candidates.length > 1) {
    throw new Error(
      "Text source inference is ambiguous; provide source, or data and encode its position explicitly."
    );
  }
  if (source === undefined) return undefined;
  return textInheritance(program, source);
}

function textInheritance(program, source) {
  return {
    source: source.id,
    data: source.data,
    coordinate: source.coordinate,
    encoding: isGeoLabelSource(source) || source.mark.type === "trail" || source.mark.type === "arc" ||
      (source.mark.type === "point" &&
        findCoordinate(program, source.coordinate)?.type === "polar")
      ? {}
      : resolveCompatibleEncodings(program, source, "text")
  };
}

function requireTextLayer(program, requested, operation) {
  const id = requested === undefined ? undefined : validateUserId(requested, "Text mark id");
  return resolveEligibleLayer(program, {
    target: id,
    predicate: layer => layer.mark?.type === "text",
    label: `${operation} text mark`
  });
}

function createTextLayer(program, id, data, inherited, args, annotationAnchor) {
  let next = program.editSemantic({ property: `layer[${id}].mark.type`, value: "text" });
  if (data !== undefined) next = next.editSemantic({ property: `layer[${id}].data`, value: data });
  if (annotationAnchor !== undefined) next = next.editSemantic({ property: `layer[${id}].annotationAnchor`, value: annotationAnchor });
  if (Object.hasOwn(args, "missing")) next = next.editSemantic({ property: `layer[${id}].mark.missing`, value: validateItemMissing(args.missing, "Text missing") });
  if (inherited?.source !== undefined) next = next.editSemantic({ property: `layer[${id}].source`, value: inherited.source });
  next = applyMarkBlend(next, id, args);
  return applyLayeredMarkInheritance(next, id, inherited)
    .createGraphics({ id, type: "text", length: 0,
      ...(annotationAnchor === undefined ? resolveMarkGraphicPlacement(next, { data, markType: "text" }) : resolveCanvasGraphicPlacement(next)) })
    ._withMarkConfig(id, { ...DEFAULT_TEXT_MARK, fillExplicit: false });
}

const createTextMark = /* @__PURE__ */ action(
  {
    op: "createTextMark",
    description: "Create a semantic text annotation layer."
  },
  function (args = {}) {
    validateMarkOptions(args, CREATE_OPTIONS, "createTextMark");
    validateRequestedMarkBlend(args, "text");
    requestedMarkClip(args);
    const id = resolveMarkId(this, args.id, {
      defaultId: "text",
      label: "Text mark id",
      markType: "text",
      operation: "createTextMark"
    });
    const inherited = resolveTextInheritance(this, args);
    if (Object.hasOwn(args, "missing") && inherited?.source !== undefined) {
      throw new Error("Text missing policy requires a row-backed text mark, not source-owned labels.");
    }
    const data = inherited?.source !== undefined && inherited.data === undefined ? undefined : resolveMarkData(this, {
      ...args,
      ...(args.data === undefined && inherited?.data !== undefined
        ? { data: inherited.data }
        : {})
    }).data;
    assertMarkAvailable(this, id);

    let next = createTextLayer(this, id, data, inherited, args);

    const style = Object.fromEntries(
      STYLE_OPTIONS.filter(option => Object.hasOwn(args, option))
        .map(option => [option, args[option]])
    );
    if (Object.keys(style).length > 0) {
      next = next.editTextMark({ target: id, ...style });
    }
    return Object.hasOwn(args, "text")
      ? next.encodeText({ target: id, value: args.text })
      : next;
  }
);

const LABEL_OPTIONS = Object.freeze([
  "id", "source", "field", "value", "content", "normalizeBy", "format", "layout",
  "select", "selection", "placement",
  ...STYLE_OPTIONS
]);

const ANNOTATION_OPTIONS = Object.freeze([
  "id", "text", "format", "anchor", "x", "y", "space", "source", "data", "coordinate", "layout",
  "select", "selection",
  ...STYLE_OPTIONS
]);

function annotationLayout(value) {
  const layout = value === undefined || value === false ? undefined : value;
  if (layout !== undefined && Object.hasOwn(layout ?? {}, "target")) {
    throw new Error("createAnnotation layout target is owned by the created text layer.");
  }
  if (layout !== undefined) {
    validateMarkOptions(layout, TEXT_LABEL_LAYOUT_OPTIONS, "createAnnotation layout");
  }
  return layout;
}

function resolveAnnotationBinding(program, args) {
  const hasX = Object.hasOwn(args, "x");
  const hasY = Object.hasOwn(args, "y");
  if (!hasX && !hasY) {
    if (["space", "data", "coordinate"].some(option => Object.hasOwn(args, option))) {
      throw new Error("createAnnotation mark anchor accepts source but not space, data, or coordinate.");
    }
    return { mode: "mark" };
  }
  if (!hasX || !hasY) {
    throw new Error("createAnnotation coordinate anchor requires both x and y.");
  }
  if (Object.hasOwn(args, "select") || Object.hasOwn(args, "selection")) {
    throw new Error("createAnnotation membership requires a source-owned item anchor.");
  }
  const space = args.space ?? "data";
  if (space === "screen") {
    if (["source", "data", "coordinate"].some(key => Object.hasOwn(args, key))) throw new TypeError("Screen annotation cannot bind source, data or coordinate.");
    return { mode: "screen", anchor: normalizeScreenAnnotationAnchor({ space, x: args.x, y: args.y }) };
  }
  if (space !== "data" && space !== "plot") {
    throw new Error("createAnnotation space must be data, plot or screen.");
  }
  if (space === "plot") {
    if (Object.hasOwn(args, "source")) {
      throw new Error("createAnnotation plot anchor does not accept source.");
    }
    if (![args.x, args.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) {
      throw new Error("createAnnotation plot coordinates must be finite numbers in [0, 1].");
    }
    return {
      mode: "plot",
      data: resolveFacadeData(program, args.data, "createAnnotation"),
      coordinate: args.coordinate
    };
  }
  if (Object.hasOwn(args, "data") || Object.hasOwn(args, "coordinate")) {
    throw new Error("createAnnotation data anchor uses source data and coordinate.");
  }
  const source = resolveEligibleLayer(program, {
    target: args.source === undefined
      ? undefined
      : validateUserId(args.source, "createAnnotation source"),
    predicate: layer =>
      !isSourceOwnedText(layer) &&
      layer.data !== undefined &&
      layer.encoding?.x?.scale !== undefined &&
      layer.encoding?.y?.scale !== undefined &&
      findCoordinate(program, layer.coordinate)?.type === "cartesian",
    label: "createAnnotation Cartesian layer",
    targetOption: "source"
  });
  return {
    mode: "data",
    data: source.data,
    coordinate: source.coordinate,
    x: source.encoding.x,
    y: source.encoding.y
  };
}

const createAnnotation = /* @__PURE__ */ action(
  {
    op: "createAnnotation",
    description: "Create text at a final mark, data, or plot anchor."
  },
  function (args = {}) {
    validateMarkOptions(args, ANNOTATION_OPTIONS, "createAnnotation");
    if (Object.hasOwn(args, "anchor")) {
      if (args.anchor !== "plot-center") {
        throw new Error('createAnnotation anchor must be "plot-center".');
      }
      if (["x", "y", "space", "source", "align", "baseline"].some(key => Object.hasOwn(args, key))) {
        throw new Error("createAnnotation plot-center owns x, y, space, align, and baseline and does not accept source.");
      }
      args = { ...args, space: "plot", x: 0.5, y: 0.5, align: "center", baseline: "middle" };
    }
    if (!Object.hasOwn(args, "text")) {
      throw annotateError(new Error("createAnnotation requires text."),
        { code: "invalid-option", reason: "required-option", optionPath: "text", candidates: ["text"] });
    }
    const id = resolveFacadeId(this, args.id, {
      defaultId: "annotation",
      operation: "createAnnotation"
    });
    const binding = resolveAnnotationBinding(this, args);
    const layout = annotationLayout(args.layout);
    const style = Object.fromEntries(STYLE_OPTIONS
      .filter(option => Object.hasOwn(args, option))
      .map(option => [option, args[option]]));
    const text = {
      value: args.text,
      ...(args.format === undefined ? {} : { format: args.format })
    };
    const apply = program => {
      if (binding.mode === "mark") {
        return program.createMarkLabels({
          id,
          ...(args.source === undefined ? {} : { source: args.source }),
          ...(Object.hasOwn(args, "select") ? { select: args.select } : {}),
          ...(Object.hasOwn(args, "selection") ? { selection: args.selection } : {}),
          ...style,
          ...text,
          ...(layout === undefined ? {} : { layout })
        });
      }
      if (binding.mode === "screen") {
        assertMarkAvailable(program, id);
        let next = createTextLayer(program, id, undefined, undefined, style, binding.anchor);
        if (Object.keys(style).length) next = next.editTextMark({ target: id, ...style });
        next = next.encodeText({ target: id, ...text });
        return layout === undefined ? next : next.layoutLabels({ ...layout, target: id });
      }
      const xScale = binding.mode === "plot" ? `${id}-x` : binding.x.scale;
      const yScale = binding.mode === "plot" ? `${id}-y` : binding.y.scale;
      let next = binding.mode === "plot"
        ? program
          .createScale({ id: xScale, type: "linear", domain: [0, 1] })
          .createScale({ id: yScale, type: "linear", domain: [0, 1] })
        : program;
      next = next
        .createTextMark({ id, data: binding.data, ...style })
        .encodeText({ target: id, ...text })
        .encodeX({
          target: id,
          datum: args.x,
          fieldType: binding.mode === "plot" ? "quantitative" : binding.x.fieldType,
          scale: { id: xScale },
          ...(binding.coordinate === undefined ? {} : { coordinate: binding.coordinate }),
          ...(binding.mode === "data" && binding.x.temporalUnit !== undefined
            ? { temporalUnit: binding.x.temporalUnit }
            : {})
        })
        .encodeY({
          target: id,
          datum: args.y,
          fieldType: binding.mode === "plot" ? "quantitative" : binding.y.fieldType,
          scale: { id: yScale },
          ...(binding.coordinate === undefined ? {} : { coordinate: binding.coordinate }),
          ...(binding.mode === "data" && binding.y.temporalUnit !== undefined
            ? { temporalUnit: binding.y.temporalUnit }
            : {})
        });
      return layout === undefined
        ? next
        : next.layoutLabels({ ...layout, target: id });
    };
    // Validate the full lower action chain before committing any child effect.
    apply(this);
    return apply(this);
  }
);

const createMarkLabels = /* @__PURE__ */ action(
  {
    op: "createMarkLabels",
    description: "Create final-item text labels attached to an existing mark."
  },
  function (args = {}) {
    validateMarkOptions(args, LABEL_OPTIONS, "createMarkLabels");
    // Labels always attach to a mark: when no mark reads the data in view
    // (a dataset was added since), they attach to the chart's mark.
    const inherited = resolveTextInheritance(this, args) ??
      (Object.hasOwn(args, "data") ? undefined : resolveTextInheritance(this, args, { anyData: true }));
    if (inherited === undefined) {
      throw annotateError(new Error("createMarkLabels requires an eligible source mark; provide source explicitly."),
        { code: "missing-resource", optionPath: "source" });
    }
    // With no content named, a plot's labels are read from the mark that
    // carries what the plot stands for: its owner, or the centre line of the
    // range it draws. A mark the author names inside a plot is taken as named.
    const inferredContent = !["field", "value", "content"].some(option => Object.hasOwn(args, option));
    if (inferredContent) {
      const plot = plotOwner(this, inherited.source);
      const anchor = plotLabelAnchor(this, plot);
      const named = Object.hasOwn(args, "source") && inherited.source !== plot;
      if (anchor !== inherited.source && !named && isTextSource(findLayer(this, anchor))) {
        return this.createMarkLabels({
          ...args,
          source: anchor,
          id: args.id === undefined ? `${plot}-labels` : args.id
        });
      }
    }
    const id = validateUserId(args.id === undefined ? `${inherited.source}-labels` : args.id, "Text mark id");
    assertMarkAvailable(this, id);
    const selection = normalizeLabelSelectionCreate(args);
    const placement = args.placement === undefined
      ? undefined
      : validateSourceMarkLabelPlacement(this, inherited.source, args.placement);
    if (
      placement?.leader !== undefined && placement.leader !== false &&
      this.graphicSpec.objects[markLabelPlacementLeaderId(id)] !== undefined
    ) {
      throw new Error(
        `Mark label placement leader graphic "${markLabelPlacementLeaderId(id)}" already exists.`
      );
    }
    if (selection.kind === "inline") {
      resolveMarkSelection(this, inherited.source, selection.selector);
    } else if (selection.kind === "named") {
      const definition = this.materializationConfigs.selections?.[selection.id];
      if (definition === undefined) {
        throw new Error(`Unknown label selection "${selection.id}".`);
      }
      if (definition.target !== inherited.source) {
        throw new Error(
          `Label selection "${selection.id}" must target source mark "${inherited.source}".`
        );
      }
      resolveMarkSelection(this, inherited.source, selectionPredicate(this, definition));
    }
    const style = Object.fromEntries(STYLE_OPTIONS
      .filter(option => Object.hasOwn(args, option))
      .map(option => [option, args[option]]));
    normalizeTextMarkConfig(style);
    const encoding = Object.fromEntries(
      ["field", "value", "content", "normalizeBy", "format"]
        .filter(option => Object.hasOwn(args, option))
        .map(option => [option, args[option]])
    );
    // With no content named, the label shows what its mark stands for and is
    // placed clear of it; any placement the author gives replaces that.
    const inferred = !["field", "value", "content"].some(option => Object.hasOwn(args, option));
    const sourceLayer = findLayer(this, inherited.source);
    if (inferred) Object.assign(encoding, defaultMarkLabelContent(sourceLayer));
    const clear = inferred && encoding.content === undefined && placement === undefined &&
      !["align", "baseline", "dx", "dy"].some(option => Object.hasOwn(args, option))
      ? defaultMarkLabelOffset(sourceLayer) : {};
    const layout = args.layout === undefined || args.layout === false ? undefined : args.layout;
    if (layout !== undefined && Object.hasOwn(layout ?? {}, "target")) {
      throw new Error("createMarkLabels layout target is owned by the created label layer.");
    }
    const apply = program => {
      let next = program.createTextMark({
        id, source: inherited.source, align: "center", baseline: "middle", ...clear, ...style
      });
      next = next._withMarkConfig(id, {
        ...next.markConfigs[id],
        labelAuthoring: {
          selection,
          ...(placement === undefined ? {} : { placement }),
          ...(inferred ? { inferred } : {})
        }
      });
      next = next.encodeText({ target: id, ...encoding });
      next = rematerializeLabelsBeforeHighlights(
        next,
        inherited.source,
        [id],
        { skipWithoutHighlights: true }
      );
      return layout === undefined ? next : next.layoutLabels({ ...layout, target: id });
    };
    if (layout !== undefined) {
      // Validate object shape before spreading it into the child action's options.
      validateMarkOptions(layout, TEXT_LABEL_LAYOUT_OPTIONS, "createMarkLabels layout");
    }
    // Validate all child effects on a discarded immutable branch, as scale edits do.
    apply(this);
    return apply(this);
  }
);

const rematerializeTextMark = /* @__PURE__ */ action(
  {
    op: "rematerializeTextMark",
    description: "Recompute concrete text content, anchors, and typography."
  },
  function (args = {}) {
    validateMarkOptions(args, REMATERIALIZE_OPTIONS, "rematerializeTextMark");
    const id = validateUserId(args.id, "Text mark id");
    const replayLayout = args.replayLayout ?? true;
    if (typeof replayLayout !== "boolean") {
      throw new TypeError("rematerializeTextMark replayLayout must be a boolean.");
    }
    const layer = findLayer(this, id);
    const graphic = this.graphicSpec.objects[id];
    if (layer?.mark?.type !== "text") throw new Error(`Unknown text mark "${id}".`);
    if (graphic?.type !== "text" || !Array.isArray(graphic.items)) {
      throw new Error(`Text mark "${id}" requires text collection graphics.`);
    }
    if (!canMaterializeText(this, layer)) {
      const next = graphic.items.length === 0
        ? this
        : this.editGraphics({ target: id, property: "length", value: 0 });
      return replayLayout && next.materializationConfigs.labelLayouts?.[id] !== undefined
        ? next.materializeLabelLayout({ id, rematerializeBase: false })
        : layer.source === undefined
          ? next
          : next.materializeMarkLabelPlacement({ id });
    }
    const highlighted = rematerializeHighlightBaseline(this, { target: id, operation: 'rematerializeTextMark', resetProperty: 'items', resetValue: [] });
    if (highlighted) return highlighted;
    let next = materializeMarkOutput(this.editGraphics({
      target: id,
      property: "items",
      value: resolveTextGraphicItems(
        this,
        layer,
        this.markConfigs[id] ?? DEFAULT_TEXT_MARK
      )
    }), id);
    if (replayLayout && next.materializationConfigs.labelLayouts?.[id] !== undefined) {
      return next.materializeLabelLayout({ id, rematerializeBase: false });
    }
    return layer.source === undefined
      ? next
      : next.materializeMarkLabelPlacement({ id });
  }
);

const editTextMark = /* @__PURE__ */ action(
  {
    op: "editTextMark",
    description: "Edit text typography, alignment, rotation, and offsets."
  },
  function (args = {}) {
    validateMarkOptions(args, EDIT_OPTIONS, "editTextMark");
    validateRequestedMarkBlend(args, "text");
    requestedMarkClip(args);
    if (!["missing", "textOverrides", ...STYLE_OPTIONS].some(option => Object.hasOwn(args, option))) {
      throw nothingStated(new Error("editTextMark requires at least one editable property."));
    }
    const layer = requireTextLayer(this, args.target, "editTextMark");
    if (Object.hasOwn(args, "missing") && layer.source !== undefined) {
      throw new Error("Text missing policy requires a row-backed text mark, not source-owned labels.");
    }
    if (args.inheritColor && layer.source === undefined) {
      throw new Error("Text inheritColor requires a source-owned label.");
    }
    assertConstantsUnencoded("editTextMark", layer, args, { fill: ["color"] });
    validateMarkClipCoordinate(this, layer, args.clip ?? this.markConfigs[layer.id]?.clip);
    let semantic = Object.hasOwn(args, "missing")
      ? this.editSemantic({
          property: `layer[${layer.id}].mark.missing`,
          value: validateItemMissing(args.missing, "Text missing")
        })
      : this;
    semantic = applyMarkBlend(semantic, layer.id, args);
    const next = semantic._withMarkConfig(
      layer.id,
      {
        ...normalizeTextMarkConfig(
          args,
          semantic.markConfigs[layer.id] ?? DEFAULT_TEXT_MARK
        ),
        ...requestedMarkClip(args),
        fillExplicit: Object.hasOwn(args, "fill")
          ? true
          : semantic.markConfigs[layer.id]?.fillExplicit ?? false
      }
    );
    return canMaterializeText(next, layer)
      ? next.rematerializeTextMark({ id: layer.id })
      : next;
  }
);

export function registerTextMarkActions(ProgramClass) {
  Object.assign(ProgramClass.prototype, {
    createTextMark,
    createMarkLabels,
    createAnnotation,
    editTextMark,
    rematerializeTextMark
  });
}
