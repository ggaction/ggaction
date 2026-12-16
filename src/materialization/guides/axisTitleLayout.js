import { annotateError } from "../../core/diagnostics.js";
import { resolveAxisTitleAlong, resolveAxisTitleGeometry } from "../../grammar/axisGeometry.js";
import { axisTitleTextLines } from "../../grammar/axisTextPlacement.js";
import { resolveTextBounds, textBoundsRow, titleMeetsLabelRow } from "../../core/textMetrics.js";

// Read-only native title placement. The action owns resource lookup, inferred
// defaults, intent and writes; prepared consumers provide the current label ink.
export function axisTitleBounds(geometry, config, text, profile) {
  return resolveTextBounds({
    ...geometry,
    text,
    lines: axisTitleTextLines(text, config),
    fontSize: config.fontSize,
    fontFamily: config.fontFamily,
    fontWeight: config.fontWeight,
    textAlign: config.align ?? "center",
    textBaseline: config.baseline ?? "middle",
    rotation: config.rotation
  }, profile);
}

export function resolveInferredAxisTitleOffset({ channel, config, text, profile, frame, canvas,
  labels, labelBounds, preferred, scale, unclamped }) {
  if (!frame || !canvas || !labels) return preferred;
  const horizontal = channel === "x";
  const positive = config.position === (horizontal ? "bottom" : "right");
  const near = horizontal ? "top" : "left";
  const far = horizontal ? "bottom" : "right";
  const bounds = axisTitleBounds(resolveAxisTitleGeometry({
    bounds: frame, channel, position: config.position, along: 0, offset: preferred
  }), config, text, profile);
  const needed = positive ? labels[far] + 4 - bounds[near] : bounds[far] - labels[near] + 4;
  const available = positive ? canvas[horizontal ? "height" : "width"] - bounds[far] : bounds[near];
  // Preserve the native optional ink reserve for rotated middle-baseline Y
  // titles, without introducing a collision with the current label rows.
  const inkClearance = channel === "y" && Math.abs(Math.cos(config.rotation)) < 1e-10 ? config.fontSize / 4 : 0;
  if (unclamped) return preferred + Math.max(0, needed);
  const legacyAdjustment = Math.min(available, Math.max(0, needed));
  if (inkClearance === 0) return preferred + legacyAdjustment;
  const adjustment = Math.min(available - inkClearance, Math.max(0, needed));
  const candidateBounds = axisTitleBounds(resolveAxisTitleGeometry({
    bounds: frame, channel, position: config.position,
    along: resolveAxisTitleAlong(scale, config), offset: preferred + adjustment
  }), config, text, profile);
  // The reserve may not carry the title into its labels' row: the row, not
  // each label alone, is what every layout reads as a collision. The title
  // gives up only as much of the reserve as it overlaps the row by, so its
  // ink keeps what room the row leaves before the Canvas edge.
  if (!titleMeetsLabelRow(candidateBounds, labelBounds)) return preferred + adjustment;
  const row = textBoundsRow(labelBounds);
  const overlap = positive ? row[far] - candidateBounds[near] : candidateBounds[far] - row[near];
  return preferred + Math.min(legacyAdjustment, adjustment + overlap);
}

/**
 * The refusal for an axis title printed in its labels' row. Only an exact
 * layout keeps an authored offset as written; every other layout raises it
 * past the labels, so the room a strict Canvas lacks is what the action
 * boundary names a way to (`editCanvas`), tried on the chart.
 */
export function axisTitleLabelCollision(channel, { labels = false } = {}) {
  return annotateError(new Error((labels ? `The ${channel}-axis labels overlap the axis title` : `The ${channel}-axis title overlaps the axis labels`) +
    ": they print in one row, and an exact layout keeps the title offset as written."), { reason: "guide-collision" });
}

export function assertLabelRelativeTitleSide(position, labelPosition) {
  if (labelPosition !== position) throw new Error("Label-relative title offset requires labels on the same axis side.");
}

export function resolveLabelRelativeAxisTitleOffset({ channel, config, text, profile, frame, along,
  labelPosition, labelBounds }) {
  assertLabelRelativeTitleSide(config.position, labelPosition);
  if (labelBounds.length === 0) throw new Error("Label-relative title offset requires nonempty axis labels.");
  const near = channel === "x" ? "top" : "left", far = channel === "x" ? "bottom" : "right";
  const positive = config.position === (channel === "x" ? "bottom" : "right");
  const zero = axisTitleBounds(resolveAxisTitleGeometry({ bounds: frame, channel,
    position: config.position, along, offset: 0 }), config, text, profile);
  const offset = positive
    ? Math.max(...labelBounds.map(bound => bound[far])) + config.offset.gap - zero[near]
    : zero[far] - Math.min(...labelBounds.map(bound => bound[near])) + config.offset.gap;
  if (!Number.isFinite(offset)) throw new RangeError("Label-relative title offset must resolve to a finite distance.");
  return offset;
}
