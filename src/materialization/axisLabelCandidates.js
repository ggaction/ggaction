import { annotateError, getErrorDetails } from "../core/diagnostics.js";
import { validateWorkLimit } from "../core/validation.js";
import { measureTextWidth, resolveTextBounds, textBoundsFitCanvas, textBoundsIntersect, titleMeetsLabelRow } from "../core/textMetrics.js";
import { axisTitleLabelCollision } from "./guides/axisTitleLayout.js";
import { axisLabelTexts } from "./axisLabelText.js";
import { mapContinuousScaleValues, mapOrdinalPositionValues } from "../grammar/scales/index.js";
import { canvasOverflowError } from "../layout/canvas.js";
import { prepareAxisLabelLayout, resolvePreparedAxisLabelLayout } from "./axisLabelLayout.js";
import { labelFallbackPolicy } from "../grammar/responsiveLabels.js";

const RESPONSIVE_FAILURES = new Set(["label-overlap", "label-lines", "label-size"]);

// All resource lookup and authored-option validation stay with the caller.
// This owner consumes resolved native inputs and keeps candidate selection and
// measured placement identical for native actions and prepared frame sampling.
function candidate(input, config, indices) {
  const { channel, canvas, measuring, titleBounds } = input;
  input.accountPreparation?.();
  const prepared = prepareAxisLabelLayout({ ...input, config, indices });
  const layout = resolvePreparedAxisLabelLayout(prepared);
  const { resolved, labelBounds, orderedBounds, requiredBounds, rotatedOverlap } = layout;
  if (!canvas || measuring !== true && !labelBounds.every(item => textBoundsFitCanvas(item, canvas))) {
    throw canvasOverflowError(`The ${channel}-axis labels do not fit the Canvas margin.`, labelBounds, canvas);
  }
  input.accountWork?.(config.overlap === "error" && rotatedOverlap ? orderedBounds.length ** 2 : orderedBounds.length);
  if (config.overlap === "error" && orderedBounds.some((item, index) => rotatedOverlap
    ? orderedBounds.slice(0, index).some(previous => textBoundsIntersect(previous, item))
    : index > 0 && textBoundsIntersect(orderedBounds[index - 1], item))) {
    throw annotateError(new Error(`The ${channel}-axis labels overlap each other.`), { reason: "label-overlap", requiredBounds });
  }
  if (titleBounds && titleMeetsLabelRow(titleBounds, labelBounds)) {
    throw axisTitleLabelCollision(channel, { labels: true });
  }
  return { ...resolved, labelBounds, requiredBounds };
}

function responsiveLabelWidth({ scale, bounds, canvas, responsive, margin, values, channel }, config, indices) {
  if (config.maxWidth !== undefined) return config.maxWidth;
  if (channel === "y") {
    return Math.max(1, canvas.width - responsive.minPlotSize.width -
      (config.position === "left" ? margin.right : margin.left) - config.offset);
  }
  const chosen = indices.map(index => values[index]);
  const positions = (["ordinal", "band", "point"].includes(scale.type)
    ? mapOrdinalPositionValues(chosen, scale) : mapContinuousScaleValues(chosen, scale)).toSorted((a, b) => a - b);
  let width = bounds.width;
  for (let index = 1; index < positions.length; index += 1) width = Math.min(width, positions[index] - positions[index - 1]);
  return Math.max(1, width);
}

// The multiples of `stride` that still leave two labels, each step dropping at
// most half of what the one before kept: 1, 2, 3, 4, 6, 8, 12, 16, 24, ...
function thinningStrides(stride, count) {
  const strides = [];
  for (let power = 1; stride * power < count; power *= 2) {
    strides.push(stride * power);
    if (power >= 2 && stride * power * 1.5 < count) strides.push(stride * power * 1.5);
  }
  return strides.length === 0 ? [stride] : strides;
}

export function resolveAxisLabelCandidates(input) {
  const { config, responsive, values, channel, axisId = channel, canvas, profile, scale } = input;
  const policy = labelFallbackPolicy(config, input.adopted);
  const all = values.map((_, index) => index);
  // A wrap stated without a width wraps each label at the room it has along
  // the axis: its band, or the gap to its neighbour.
  const asStated = config.wrap !== undefined && config.maxWidth === undefined && (config.rotation ?? 0) === 0
    ? { ...config, maxWidth: responsiveLabelWidth({ ...input, responsive: input.responsive ?? {} }, config, all) } : config;
  if (policy === undefined || responsive === undefined) return candidate(input, asStated);
  const adoptedDefault = config.responsive === undefined;
  // Thinning keeps going by multiples of the policy's stride (every 2nd, 4th,
  // 6th, 8th, 12th, ... label) until the labels fit the Canvas the author
  // gave: the marks and ticks stay, and every kept label is still a multiple
  // of the stride the policy names. The adopted default grows the Canvas for
  // labels that do not fit even two at a time.
  // An authored policy names no Canvas growth, so its last step keeps the
  // first label alone rather than refuse the chart.
  const thinning = thinningStrides(policy.skipStride, values.length);
  const strides = adoptedDefault || values.length <= 1 ? thinning
    : [...thinning, policy.skipStride * Math.ceil(values.length / policy.skipStride)].filter((stride, index, all) => all.indexOf(stride) === index);
  const rotations = policy.rotationCandidates.filter(rotation => config.flush !== true || rotation === 0);
  validateWorkLimit(values.length * (2 + 2 * rotations.length) + strides.reduce((sum, stride) =>
    sum + Math.ceil(values.length / stride) * (1 + 2 * rotations.length), 0), "Responsive label candidate work");
  let lastReason = "native-fit";
  let requiredBounds;
  let asAuthored;
  const candidates = [
    { stage: "native", indices: all, options: asStated },
    { stage: "wrap", indices: all, options: { ...config, maxWidth: responsiveLabelWidth(input, config, all), wrap: config.wrap ?? "word" } }
  ];
  const categories = channel === "x" && ["ordinal", "band", "point"].includes(scale?.type);
  // The adopted default never breaks inside a word ("185" / "0"): a label that
  // would need it turns or thins instead.
  const widestWord = !adoptedDefault ? 0 : Math.max(0, ...axisLabelTexts(values, scale, config)
    .flatMap(text => text.split(/\s+/u)).map(word => measureTextWidth(word,
      { fontSize: config.fontSize, fontFamily: config.fontFamily, fontWeight: config.fontWeight }, profile)));
  // Without an authored `maxWidth`, a turned label's lines stack across the
  // axis, so they may run as long as the room away from the axis allows, and
  // the label keeps its longest word whole; the margin it then needs is the
  // Canvas's to make. An authored width is kept, turned or not.
  const turnedOptions = { ...config, maxWidth: config.maxWidth ?? Math.max(1, widestWord,
    canvas === undefined ? 0 : Math.min(canvas.width, canvas.height) / 3), wrap: config.wrap ?? "word" };
  const turned = !(adoptedDefault && categories) ? undefined : turnedOptions;
  // Wrapping a turned label makes it shorter and thicker. When the thicker
  // label no longer fits between its neighbours, it turns on one line.
  const widestLabel = turned === undefined || config.maxWidth !== undefined ? 0 : Math.max(0, ...axisLabelTexts(values, scale, config)
    .map(text => measureTextWidth(text, { fontSize: config.fontSize, fontFamily: config.fontFamily, fontWeight: config.fontWeight }, profile)));
  const straight = widestLabel > turned?.maxWidth ? { ...turned, maxWidth: Math.ceil(widestLabel) + 1 } : undefined;
  // A thinned label also has the along-axis room its neighbours left it.
  const turnings = (indices, along = 0) => [turnedOptions, straight].filter(options => options !== undefined)
    .flatMap(options => rotations.map(rotation => ({ stage: "rotate", indices,
      options: { ...options, maxWidth: config.maxWidth ?? Math.max(options.maxWidth, along), rotation } })));
  // Category names are the data: turn all of them before dropping any.
  if (turned !== undefined) candidates.push(...turnings(all));
  for (const stride of strides) {
    const skipped = all.filter(index => index % stride === 0);
    const skip = { stage: "skip", indices: skipped, options: { ...config, maxWidth: responsiveLabelWidth(input, config, skipped), wrap: config.wrap ?? "word" } };
    candidates.push(skip);
    candidates.push(...turnings(skipped, skip.options.maxWidth));
  }
  for (const current of candidates) {
    try {
      if (current.options.maxWidth !== undefined && current.options.maxWidth < widestWord && config.maxWidth === undefined) {
        throw annotateError(new Error("Adopted label fallback would break a word."), { reason: "label-lines" });
      }
      const resolved = candidate(input, current.options, current.indices);
      requiredBounds = resolved.requiredBounds;
      // Labels that fit as authored stay as authored and leave no record: the
      // fallback's own line limit does not judge an authored wrap.
      if (adoptedDefault && current.stage === "native") return resolved;
      const counts = new Map();
      for (const group of resolved.groups) counts.set(group, (counts.get(group) ?? 0) + 1);
      if ([...counts.values()].some(count => count > policy.maxLines)) {
        throw annotateError(new Error("Responsive label exceeds maxLines."), { reason: "label-lines" });
      }
      if (resolved.text.some(text => {
        const measured = resolveTextBounds({ text, x: 0, y: 0, fontSize: config.fontSize,
          fontFamily: config.fontFamily, fontWeight: config.fontWeight, rotation: current.options.rotation }, profile);
        return measured.right - measured.left > canvas.width || measured.bottom - measured.top > canvas.height;
      })) throw annotateError(new Error("Responsive label exceeds Canvas dimensions."), { reason: "label-size" });
      return { ...resolved, responsiveResult: { stage: current.stage, reason: lastReason,
        indices: resolved.indices, rotation: current.options.rotation,
        ...(current.options.maxWidth === undefined ? {} : { maxWidth: current.options.maxWidth, wrap: current.options.wrap }) } };
    } catch (error) {
      const reason = getErrorDetails(error)?.reason;
      if (!RESPONSIVE_FAILURES.has(reason)) throw error;
      requiredBounds = getErrorDetails(error)?.requiredBounds ?? requiredBounds;
      lastReason = reason;
      asAuthored ??= error;
    }
  }
  const layout = { owner: axisId, reason: lastReason, requiredBounds, requiredPlotSize: responsive.minPlotSize };
  // No policy was declared for the adopted default: when it runs out, the
  // refusal is the one the labels as authored gave.
  if (adoptedDefault) throw annotateError(asAuthored, { layout });
  throw annotateError(new Error(`Responsive ${channel}-axis labels cannot satisfy the declared fallback policy.`), {
    reason: "layout-unsatisfied", layout
  });
}
