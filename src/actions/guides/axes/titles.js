import { annotateError } from "../../../core/diagnostics.js";
import { resolveAxisTitleAlong, resolveAxisTitleGeometry } from "../../../grammar/axisGeometry.js";
import { assertAxisFrame, previewAxisFrame } from "./frame.js";
import { positionGuideLayers } from "../../../materialization/positionGuides.js";
import { compositionChannel } from "../../../selectors/plotComposition.js";
import { selectCartesianAxis, axisTargetArgs } from "../../../selectors/axes.js";
import { axisGraphicIds } from "../../../materialization/guides/resources.js";
import { materializeTextLines } from "../../../materialization/textLines.js";
import { axisTitleTextLines as titleLines, validateAxisTextPlacement, axisTitleAllowsLabelOverlap,
  isLabelRelativeTitleOffset, axisLabelHasText, inferredTitleRequest } from "../../../grammar/axisTextPlacement.js";
import { axisThemeTypography, axisThemeOffset } from "../../theme/state.js";
import { canvasOverflowError } from "../../../layout/canvas.js";
import { isSourceOwnedText } from "../../../grammar/text.js";
import { withGuideLayoutValidation } from "../../../materialization/guides/layout.js";
import { keepsAuthoredGuideOffsets } from "../../../materialization/guides/adoptedLayout.js";
import { guideTextFrame } from "../../../materialization/guides/canvas.js";
import { wrapText } from "../../../layout/text.js";
import { action } from "../../../core/action.js";
import { duplicateGuide, guideBinding } from "../singular.js";
import { validateUserId } from "../../../core/identifiers.js";
import {
  validateKeys,
  validateNonEmptyString
} from "../../../core/validation.js";
import { axisScaleBindings, resolveCartesianAxisFrameBounds } from "../../../materialization/coordinateBounds.js";
import {
  isTransformedScaleType
} from "../../../grammar/scales/index.js";
import { AXIS_TITLE_FONT_WEIGHT, AXIS_TITLE_FONT_SIZE, DEFAULT_COLORS, DEFAULT_FONT_FAMILY } from
  "../../../theme/defaults.js";
import { fieldTitle, findDataset } from "../../../selectors/datasets.js";
import { findUpstreamTransform } from "../../../materialization/dataProvenance.js";
import { formatAggregateTitle } from "../../../grammar/aggregate.js";
import { defaultAxisPosition, defaultAxisTitleRotation, validateAxisPosition } from "./policy.js";
import { findCanvasGraphic, resolvePlotGraphicPlacement } from
  "../../../materialization/graphicHierarchy.js";
import {
  measureTextWidth,
  textBoundsFitCanvas
} from "../../../core/textMetrics.js";
import { axisTitleLabelCollision } from "../../../materialization/guides/axisTitleLayout.js";
import { resolveConcreteGraphicBounds } from
  "../../../grammar/schemas/graphicBounds.js";
import { validateAxisTextStyle } from "./labels.js";
import { forgetWrittenAxisTitle, recordWrittenAxisTitle } from "./writtenTitle.js";
import { titleMeetsLabelRow } from "../../../core/textMetrics.js";
import { resolveRotation } from "../../../grammar/rotation.js";
import { axisTitleBounds as titleBounds, resolveInferredAxisTitleOffset,
  resolveLabelRelativeAxisTitleOffset } from "../../../materialization/guides/axisTitleLayout.js";

function axisLabelBounds(program, channel, axisId = channel) {
  const id = axisGraphicIds(channel, axisId)[2], labels = program.graphicSpec.objects[id];
  const bounds = target => resolveConcreteGraphicBounds(
    program.graphicSpec, target, program.materializationConfigs.textMetrics
  );
  return labels?.items?.map(item => bounds(item.id)) ?? (labels ? [bounds(id)] : []);
}

// A layout that sizes its own guides wraps a title longer than the Canvas side
// it runs along to that side; around an exact plot that side is the plot and
// the margins its author gave. The semantic title keeps its single line, so a
// larger Canvas shows it whole again.
const TITLE_EDGE_CLEARANCE = 16;
function displayedTitle(program, config, text) {
  const frame = guideTextFrame(program);
  if (frame === undefined || text === "" || /[\r\n]/u.test(text)) return text;
  const along = Math.abs(Math.cos(config.rotation)) * frame.width + Math.abs(Math.sin(config.rotation)) * frame.height;
  const style = { fontSize: config.fontSize, fontFamily: config.fontFamily, fontWeight: config.fontWeight };
  const profile = program.materializationConfigs.textMetrics;
  // A title that fits stays one line. Measured text widths are estimates, so a
  // wrapped line keeps a small reserve.
  if (measureTextWidth(text, style, profile) <= along - TITLE_EDGE_CLEARANCE) return text;
  const room = (along - TITLE_EDGE_CLEARANCE) * 0.88;
  if (!(room > config.fontSize * 4)) return text;
  return wrapText(text, { maxWidth: room, mode: "word", style, profile }).join("\n");
}
const semanticTitle = (program, axisId) => program.semanticSpec.guides.axis?.[axisId]?.title ?? "";

// An authored offset outside the axis, on its labels' side, is a minimum:
// labels that grew into its row move the title outward, as they move an
// inferred one, and the layout makes the room it then needs. A title clear of
// its labels' row, or written inside the plot, stays where written. An exact layout
// keeps the offset as written and refuses a title placed onto its labels.
function placedTitleOffset(program, channel, config, axisId, frame, along) {
  if (config.inferredOffset === true || axisTitleAllowsLabelOverlap(config) || keepsAuthoredGuideOffsets(program) ||
    !(config.offset >= 0) || program.guideConfigs.axis?.[axisId]?.labels?.position !== config.position) return config.offset;
  const written = titleBounds(resolveAxisTitleGeometry({ bounds: frame, channel, position: config.position, along, offset: config.offset }),
    config, displayedTitle(program, config, semanticTitle(program, axisId)), program.materializationConfigs.textMetrics);
  // The label row, not only each label: a title between two labels is still
  // printed in their row.
  if (!titleMeetsLabelRow(written, axisLabelBounds(program, channel, axisId))) return config.offset;
  return inferredTitleOffset(program, channel, config, axisId, config.offset, true);
}

function inferredTitleOffset(program, channel, config, axisId = channel, authored, minimum = false) {
  const frame = resolveCartesianAxisFrameBounds(program, channel, config.position, config.scale, axisId);
  const canvas = findCanvasGraphic(program)?.properties;
  const labels = program.graphicSpec.objects[axisGraphicIds(channel, axisId)[2]]
    ? resolveConcreteGraphicBounds(program.graphicSpec, axisGraphicIds(channel, axisId)[2], program.materializationConfigs.textMetrics)
    : undefined;
  const preferred = authored ?? axisThemeOffset(program.materializationConfigs.theme, "title") ?? (channel === "x" ? 42 : 52);
  return resolveInferredAxisTitleOffset({ channel, config, frame, canvas, labels, preferred,
    text: displayedTitle(program, config, semanticTitle(program, axisId)), profile: program.materializationConfigs.textMetrics,
    scale: program.resolvedScales[config.scale], labelBounds: axisLabelBounds(program, channel, axisId),
    unclamped: minimum || program.materializationConfigs.canvas?.plot !== undefined || program.materializationConfigs.canvas?.responsive !== undefined });
}

// A title measured from its labels is measured from the label ink on its own
// side of the axis. Where that side shows none (the labels are removed, all
// empty, or drawn on the other side) it is measured from what the axis still
// draws there: the end of its ticks, or its line. The request is kept, so
// labels that return are measured from again.
function axisRelativeTitleOffset(program, channel, config, axisId, frame, along) {
  const tickConfig = program.guideConfigs.axis?.[axisId]?.ticks;
  const ticks = program.graphicSpec.objects[axisGraphicIds(channel, axisId)[1]] === undefined ||
    tickConfig?.position !== config.position ? 0 : tickConfig.length ?? 0;
  const { x, y } = resolveAxisTitleGeometry({ bounds: frame, channel, position: config.position, along, offset: 0 });
  const outward = ["bottom", "right"].includes(config.position) ? ticks : -ticks;
  const edge = channel === "x"
    ? { left: x, right: x, top: Math.min(y, y + outward), bottom: Math.max(y, y + outward) }
    : { top: y, bottom: y, left: Math.min(x, x + outward), right: Math.max(x, x + outward) };
  return resolveLabelRelativeAxisTitleOffset({ channel, config, frame, along, labelPosition: config.position, labelBounds: [edge],
    text: displayedTitle(program, config, semanticTitle(program, axisId)), profile: program.materializationConfigs.textMetrics });
}

function labelRelativeTitleOffset(program, channel, config, axisId, frame, along) {
  const labels = program.graphicSpec.objects[axisGraphicIds(channel, axisId)[2]];
  const labelPosition = program.guideConfigs.axis?.[axisId]?.labels?.position;
  const items = labels === undefined || labelPosition !== config.position ? [] : labels.items ?? [labels];
  const labelBounds = items.filter(item => axisLabelHasText(item.properties)).map(item =>
    resolveConcreteGraphicBounds(program.graphicSpec, item.id, program.materializationConfigs.textMetrics));
  if (labelBounds.length === 0) return axisRelativeTitleOffset(program, channel, config, axisId, frame, along);
  return resolveLabelRelativeAxisTitleOffset({ channel, config, frame, along, labelPosition, labelBounds,
    text: displayedTitle(program, config, semanticTitle(program, axisId)), profile: program.materializationConfigs.textMetrics });
}

// The offsets a request gives back to the layout, and the request without them.
function resetOffsets(args) {
  const offset = args.offset === "auto", alongOffset = args.alongOffset === "auto";
  if (!offset && !alongOffset) return { args, offset, alongOffset };
  const { offset: statedOffset, alongOffset: statedAlong, ...rest } = args;
  return { offset, alongOffset, args: { ...rest,
    ...(offset || statedOffset === undefined ? {} : { offset: statedOffset }),
    ...(alongOffset || statedAlong === undefined ? {} : { alongOffset: statedAlong }) } };
}

const CREATE_OPTIONS = ["target",
  "text", "scale", "position", "at", "offset", "rotation", "color",
  "fontSize", "fontFamily", "fontWeight", "alongOffset", "align", "baseline", "overlap"
];
const EDIT_OPTIONS = CREATE_OPTIONS.filter(key => key !== "scale");
const DEFAULTS = Object.freeze({
  color: DEFAULT_COLORS.text,
  fontSize: AXIS_TITLE_FONT_SIZE,
  fontFamily: DEFAULT_FONT_FAMILY,
  fontWeight: AXIS_TITLE_FONT_WEIGHT
});
export { DEFAULTS as CARTESIAN_AXIS_TITLE_DEFAULTS };

function validateText(text) {
  return validateNonEmptyString(text, "Axis title text");
}

function validateConfig(channel, config) {
  validateAxisPosition(channel, config.position);
  if (!["start", "center", "end"].includes(config.at) && !Number.isFinite(config.at)) throw new TypeError("Axis title at must be start, center, end, or a finite number.");
  validateAxisTextPlacement(config, { title: true });
  if (!Number.isFinite(config.rotation)) throw new TypeError("Axis title rotation must be finite radians.");
  validateAxisTextStyle(config, "Axis title");
}

// The title the axis infers now, which an authored title is written for.
function writtenFor(program, channel, scale) {
  try { return inferAxisTitleText(program, channel, scale); } catch { return undefined; }
}

export function inferAxisTitleText(program, channel, scaleId, displayed) {
  const titles = new Set();
  const primaryTitles = new Set();
  for (const layer of positionGuideLayers(program, [channel])) {
    if (isSourceOwnedText(layer)) continue;
    // Linked overlays consume the source's resolved positions, not a second axis meaning.
    if (layer.derivedBindings?.overlay) continue;
    // Reference statistics reuse the source axis title.
    if (program.markConfigs[layer.id]?.statisticalReference !== undefined) continue;
    const primary = layer.encoding?.[channel];
    const encoding = layer.mark?.type === "area" && Object.hasOwn(primary ?? {}, "datum")
      ? layer.encoding?.[`${channel}2`] : primary;
    if (channel === "radius" && layer.mark?.type === "arc" &&
      encoding?.scale === scaleId && encoding.aggregate === "count" && encoding.field === undefined) {
      titles.add(encoding.title ?? "count");
      continue;
    }
    if (
      encoding?.scale === scaleId &&
      typeof encoding.field === "string" &&
      encoding.field.length
    ) {
      const dataset = findDataset(program, layer.data);
      const transform = findUpstreamTransform(program, dataset,
        ["density", "ecdf", "interval", "boxSummary", "gradientProfile", "summary"]);
      let derivedTitle;
      if (transform?.type === "density") {
        derivedTitle = encoding.field === transform.as?.[0]
          ? transform.field
          : encoding.field === transform.as?.[1]
            ? "Density"
            : undefined;
      } else if (transform?.type === "ecdf") {
        derivedTitle = encoding.field === transform.as.value ? transform.field
          : encoding.field === transform.as.probability ? "Cumulative probability"
            : encoding.field === transform.as.cumulative ? "Cumulative count" : undefined;
      } else if (transform?.type === "interval" &&
        Object.values(transform.as).includes(encoding.field)) {
        derivedTitle = `${transform.center}(${transform.field})`;
      } else if (transform?.type === "boxSummary" &&
        Object.values(transform.as).includes(encoding.field)) {
        derivedTitle = transform.field;
      } else if (transform?.type === "gradientProfile" &&
        [transform.as.lower, transform.as.upper, transform.as.center].includes(encoding.field)) {
        // Profile bounds and the optional center share one source measure.
        derivedTitle = transform.field;
      } else if (transform?.type === "summary") {
        const aggregate = transform.aggregates.find(value => value.as === encoding.field);
        if (aggregate) derivedTitle = formatAggregateTitle(aggregate.op, aggregate.field);
      }
      // A field is shown by the title its data declared (fieldDisplay), or its name.
      const shown = fieldTitle(program, layer.data, encoding.field);
      const title = encoding.title ?? derivedTitle ?? (encoding.aggregate === undefined
        ? shown
        : formatAggregateTitle(encoding.aggregate, shown));
      titles.add(title);
      if (layer.mark?.type === "point") primaryTitles.add(title);
    }
  }
  if (primaryTitles.size === 1) return [...primaryTitles][0];
  if (titles.size === 0 && axisScaleBindings(program, scaleId).some(binding => binding.channel === channel)) return scaleId;
  if (titles.size > 1) {
    const meanings = positionGuideLayers(program, [channel]).filter(l => l.encoding?.[channel]?.scale === scaleId)
      .map(l => compositionChannel(program, l.encoding[channel], l.data)).filter(Boolean);
    const names = new Set(meanings.map(m => JSON.stringify([m.field ?? m.fields, m.measurement.unit])));
    if (meanings.length && names.size === 1) return meanings[0].field ?? (meanings[0].measurement.unit === 'dimensions' ? 'Dimension' : 'Value');
    // Explicit multi-measure compositions (e.g. a second endpoint) share one
    // axis. Name every original measure instead of choosing a consumer or
    // exposing generated summary aliases while its compound is being built.
    if (meanings.length && meanings.every(meaning=>meaning.field && meaning.measurement.unit==='value') &&
        !positionGuideLayers(program, [channel]).some(layer=>layer.encoding?.[channel]?.scale===scaleId &&
          layer.encoding[channel].title!==undefined &&
          layer.encoding[channel].title!==compositionChannel(program,layer.encoding[channel],layer.data)?.field))
      return [...new Set(meanings.map(meaning=>meaning.field))].join(' / ');
  }
  // Constant-only consumers (a literal reference line) name no field. The axis
  // keeps the title it already displays until a field-bearing consumer returns.
  if (titles.size === 0 && displayed !== undefined) return displayed;
  if (titles.size === 0) throw new Error(`Axis title text cannot be inferred for scale "${scaleId}".`);
  // Marks that share an axis and measure different things are each named: a
  // second plot must not fail because the first one titled the axis.
  return [...titles].join(" / ");
}

function resolveGeometry(program, channel, config, axisId = channel) {
  const scale = program.resolvedScales[config.scale];
  const bounds = resolveCartesianAxisFrameBounds(program, channel, config.position, config.scale, axisId);
  if ((
    !["linear", "time", "ordinal", "band", "point"].includes(scale?.type) &&
    !isTransformedScaleType(scale?.type)
  ) || !bounds) {
    // A chart without that position has no such axis to title.
    throw annotateError(new Error("Axis title requires a supported resolved scale and Canvas bounds." +
      (scale === undefined ? ` The chart has no ${channel} axis: its marks have no ${channel} position.` : "")),
    scale === undefined ? { code: "missing-resource", reason: "missing-resource", channel }
      : { code: "incompatible-resource", reason: "unsupported-request", channel });
  }
  const along = resolveAxisTitleAlong(scale, config);
  const geometry = resolveAxisTitleGeometry({
    bounds,
    channel,
    position: config.position,
    along,
    offset: isLabelRelativeTitleOffset(config.offset)
      ? labelRelativeTitleOffset(program, channel, config, axisId, bounds, along)
      : placedTitleOffset(program, channel, config, axisId, bounds, along)
  });
  const resolvedBounds = titleBounds(
    geometry,
    config,
    displayedTitle(program, config, semanticTitle(program, axisId))
  , program.materializationConfigs.textMetrics);
  const canvas = findCanvasGraphic(program)?.properties;
  if (!canvas || program.context.responsiveMeasuring !== true && !textBoundsFitCanvas(resolvedBounds, canvas)) {
    if (isLabelRelativeTitleOffset(config.offset)) {
      throw canvasOverflowError(`The ${channel}-axis label-relative title does not fit the Canvas margin.`, [resolvedBounds], canvas);
    }
    throw canvasOverflowError(`The ${channel}-axis title does not fit the Canvas margin.`, [resolvedBounds], canvas);
  }
  const labelBounds = axisLabelBounds(program, channel, axisId);
  if (!axisTitleAllowsLabelOverlap(config) && titleMeetsLabelRow(resolvedBounds, labelBounds)) {
    throw axisTitleLabelCollision(channel);
  }
  return geometry;
}

function names(channel) {
  const prefix = channel === "x" ? "X" : "Y";
  return { create: `create${prefix}AxisTitle`, edit: `edit${prefix}AxisTitle` };
}

function makeEdit(channel) {
  const operation = names(channel);
  return action({ op: operation.edit, description: `Edit the ${channel}-axis title.` }, withGuideLayoutValidation(function (args = {}) {
      validateKeys(args, EDIT_OPTIONS, operation.edit);
    const requested = args;
    const selected = selectCartesianAxis(this, channel, args, { create: false });
    const axisId = selected.id; args = selected.options;
    const graphic = axisGraphicIds(channel, axisId)[3];
    validateAxisTextPlacement(args, { title: true });
    if (this.graphicSpec.objects[graphic]?.type !== "text") return this[operation.create](requested);
    const previous = this.guideConfigs.axis?.[axisId]?.title;
    if (!previous) throw new Error(`${operation.edit} requires title configuration.`);
    // "auto" gives an offset back to the layout: the title is measured from
    // its labels again, as it was before an offset was stated.
    const reset = resetOffsets(args);
    const auto = inferredTitleRequest(reset.args);
    args = auto.args;
    const { text, rotation: requestedRotation, ...appearance } = args;
    const explicitText = Object.hasOwn(args, "text");
    const explicitRotation = Object.hasOwn(args, "rotation");
    const position = appearance.position ?? previous.position;
    const inferredRotation = explicitRotation
      ? false
      : previous.inferredRotation === true;
    const config = {
      ...previous,
      ...appearance,
      position,
      rotation: inferredRotation
        ? defaultAxisTitleRotation(channel, position)
        : explicitRotation
          ? resolveRotation(requestedRotation, "Axis title rotation")
          : previous.rotation,
      inferredRotation,
      inferredOffset: reset.offset ? true : Object.hasOwn(args, "offset")
        ? false
        : previous.inferredOffset === true,
      ...(explicitText ? { inferredText: false } : auto.inferred ? { inferredText: true } : {})
    };
    if (reset.alongOffset) delete config.alongOffset;
    validateConfig(channel, config);
    let next = this;
    const resolvedTitle = explicitText
      ? validateText(text)
      : config.inferredText === true
        ? inferAxisTitleText(this, channel, config.scale, this.semanticSpec.guides.axis?.[axisId]?.title)
        : this.semanticSpec.guides.axis?.[axisId]?.title;
    if (resolvedTitle !== this.semanticSpec.guides.axis?.[axisId]?.title) {
      next = next.editSemantic({
        property: `guide.axis.${axisId}.title`,
        value: validateText(resolvedTitle)
      });
    }
    next = config.inferredText === false ? recordWrittenAxisTitle(next, axisId, channel, resolvedTitle,
      writtenFor(this, channel, config.scale)) : forgetWrittenAxisTitle(next, axisId);
    const resolvedText = displayedTitle(next, config, validateText(next.semanticSpec.guides.axis?.[axisId]?.title));
    if (config.inferredOffset) {
      config.offset = inferredTitleOffset(next, channel, config, axisId);
    }
    const geometry = resolveGeometry(next, channel, config, axisId);
    next = next._withGuideConfig(axisId, "title", config);
    const properties = {
      x: geometry.x, y: geometry.y, text: resolvedText, fill: config.color,
      fontSize: config.fontSize, fontFamily: config.fontFamily,
      fontWeight: config.fontWeight, textAlign: config.align ?? "center", textBaseline: config.baseline ?? "middle",
      rotation: config.rotation
    };
    for (const [property, value] of Object.entries(properties)) next = next.editGraphics({ target: graphic, property, value });
    return materializeTextLines(next, graphic, titleLines(resolvedText, config));
  }));
}

const editXAxisTitle = /* @__PURE__ */ makeEdit("x");
const editYAxisTitle = /* @__PURE__ */ makeEdit("y");

function makeCreate(channel) {
  const operation = names(channel);
  return action({ op: operation.create, description: `Create the ${channel}-axis title.` }, withGuideLayoutValidation(function (args = {}) {
      validateKeys(args, CREATE_OPTIONS, operation.create);
    const selected = selectCartesianAxis(this, channel, args, { create: true });
    const axisId = selected.id; args = selected.options;
    const graphic = axisGraphicIds(channel, axisId)[3];
    validateAxisTextPlacement(args, { title: true });
    args = inferredTitleRequest(resetOffsets(args).args).args;
    const {
      text: requestedText,
      scale: requestedScale,
      position: requestedPosition,
      rotation: requestedRotation,
      ...appearance
    } = args;
    const scale = validateUserId(requestedScale ?? channel, "Scale id");
    const guideScale = this.semanticSpec.guides.axis?.[axisId]?.scale;
    if (guideScale && guideScale !== scale) throw new Error(`${operation.create} conflicts with the existing axis scale.`);
    if (this.graphicSpec.objects[graphic]) throw duplicateGuide(`${operation.create} requires a missing axis title.`, operation.edit, guideBinding(this, "axis", axisId, "title"));
    const inferredText = !Object.hasOwn(args, "text");
    const text = validateText(
      requestedText ?? inferAxisTitleText(this, channel, scale)
    );
    const position = requestedPosition ?? defaultAxisPosition(channel);
    const inferredRotation = !Object.hasOwn(args, "rotation");
    const inferredOffset = !Object.hasOwn(args, "offset");
    const config = {
      scale,
      inferredText,
      position,
      at: "center",
      offset: channel === "x" ? 42 : 52,
      rotation: inferredRotation
        ? defaultAxisTitleRotation(channel, position)
        : resolveRotation(requestedRotation, "Axis title rotation"),
      inferredRotation,
      inferredOffset,
      color: DEFAULTS.color,
      fontSize: DEFAULTS.fontSize,
      fontFamily: DEFAULTS.fontFamily,
      fontWeight: DEFAULTS.fontWeight,
      ...axisThemeTypography(this.materializationConfigs.theme, "title"),
      ...appearance
    };
    assertAxisFrame(previewAxisFrame(this, channel, axisId, { scale }, { title: true }));
    let next = this
      .editSemantic({ property: `guide.axis.${axisId}.scale`, value: scale })
      .editSemantic({ property: `guide.axis.${axisId}.title`, value: text });
    if (inferredOffset) config.offset = inferredTitleOffset(next, channel, config, axisId);
    validateConfig(channel, config);
    resolveGeometry(next, channel, config, axisId);
    return next
      .createGraphics({
        id: graphic,
        type: "text",
        ...resolvePlotGraphicPlacement(this)
      })
      ._withGuideConfig(axisId, "title", config)[operation.edit](axisId === channel ? undefined : axisTargetArgs(axisId, channel));
  }));
}

const createXAxisTitle = /* @__PURE__ */ makeCreate("x");
const createYAxisTitle = /* @__PURE__ */ makeCreate("y");

export function registerAxisTitleActions(Class) {
  Class.prototype.createXAxisTitle = createXAxisTitle;
  Class.prototype.createYAxisTitle = createYAxisTitle;
  Class.prototype.editXAxisTitle = editXAxisTitle;
  Class.prototype.editYAxisTitle = editYAxisTitle;
}
