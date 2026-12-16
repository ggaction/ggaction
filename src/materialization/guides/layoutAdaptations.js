import { axisGraphicIds, cartesianAxisOwners } from "../../selectors/axes.js";
import { effectiveLegendOffsetConfig, legendGraphicIds } from "./resources.js";
import { resolveAxisTitleGeometry } from "../../grammar/axisGeometry.js";
import { resolveCartesianAxisFrameBounds } from "../coordinateBounds.js";
import { drawnInkOverflow } from "../responsiveLayout.js";

// What a layout that sizes its own guides drew differently from what was
// written, read back from the finished chart: labels it thinned, turned or
// wrapped, titles it wrapped and legends it wrapped into columns or rows. The
// author's options are unchanged, so each adaptation goes away as soon as the
// content fits as written. Read-only; nothing here runs layout.

const DISCRETE_SCALES = Object.freeze(["band", "point", "ordinal"]);
const lineCount = text => typeof text === "string" ? text.split(/\r\n|\r|\n/u).length : 0;
const drawnLines = object => object === undefined ? 0
  : object.items !== undefined ? object.items.reduce((sum, item) => sum + lineCount(item.properties?.text), 0)
    : lineCount(object.properties?.text);
const ordinal = count => count === 2 ? "2nd" : count === 3 ? "3rd" : `${count}th`;

function axisLabelAdaptations(program) {
  const adaptations = [];
  for (const owner of cartesianAxisOwners(program)) {
    const result = owner.config?.labels?.responsiveResult;
    if (result === undefined || result.stage === "native") continue;
    const changes = [];
    const indices = result.indices ?? [];
    const domain = program.resolvedScales?.[owner.scale]?.domain;
    const total = DISCRETE_SCALES.includes(program.resolvedScales?.[owner.scale]?.type) && Array.isArray(domain) ? domain.length : undefined;
    const stride = indices.length > 1 ? indices[1] - indices[0] : undefined;
    if (stride !== undefined && stride > 1) {
      changes.push(`every ${ordinal(stride)} label is drawn (${indices.length}${total === undefined ? "" : ` of ${total}`})`);
    }
    if (result.stage === "rotate") changes.push(`turned ${Math.round(result.rotation * 180 / Math.PI)}°`);
    else if (result.maxWidth !== undefined && result.stage !== "skip") changes.push(`wrapped at ${Math.round(result.maxWidth)} px`);
    adaptations.push({ code: "labels-adapted", reason: "label-overlap", guide: "axis", id: owner.id, stage: result.stage,
      shown: indices.length, ...(total === undefined ? {} : { total }),
      message: `The ${owner.id}-axis labels do not fit as written: ${changes.join(", ") || result.stage}.` });
  }
  return adaptations;
}

function titleAdaptations(program) {
  const adaptations = [];
  const { text, subtitle } = program.semanticSpec.title ?? {};
  const objects = program.graphicSpec.objects;
  if (program.titleConfig?.maxWidth === undefined) {
    for (const [id, written] of [["chartTitle", text], ["chartSubtitle", subtitle]]) {
      const lines = drawnLines(objects[id]);
      if (written !== undefined && lines > lineCount(written)) {
        adaptations.push({ code: "title-wrapped", reason: "guide-space", guide: "title", id,
          message: `The chart ${id === "chartTitle" ? "title" : "subtitle"} is wider than the Canvas and is drawn on ${lines} lines.` });
      }
    }
  }
  for (const owner of cartesianAxisOwners(program)) {
    const written = owner.semantic?.title;
    const object = objects[axisGraphicIds(owner.channel, owner.id)[3]];
    const lines = drawnLines(object);
    if (typeof written === "string" && written !== "" && lines > lineCount(written)) {
      adaptations.push({ code: "title-wrapped", reason: "guide-space", guide: "axis", id: owner.id,
        message: `The ${owner.id}-axis title is longer than the Canvas side it runs along and is drawn on ${lines} lines.` });
    }
  }
  return adaptations;
}

// An authored axis-title offset is a minimum: a title the layout drew farther
// out, past labels that grew into it, says how far.
/**
 * How many pixels farther out than its authored numeric offset the layout drew
 * a Cartesian axis title (its labels reach onto it), or 0 when it is drawn
 * where written. Read-only.
 */
export function raisedAxisTitleOffset(program, channel, axisId, config) {
  const object = program.graphicSpec.objects[axisGraphicIds(channel, axisId)[3]];
  if ((channel !== "x" && channel !== "y") || typeof config?.offset !== "number" || config.inferredOffset === true ||
    object?.properties === undefined) return 0;
  let written;
  try {
    const frame = resolveCartesianAxisFrameBounds(program, channel, config.position, config.scale, axisId);
    written = resolveAxisTitleGeometry({ bounds: frame, channel, position: config.position, along: 0, offset: config.offset });
  } catch {
    return 0;
  }
  const drawn = object.properties, outward = ["bottom", "right"].includes(config.position) ? 1 : -1;
  const moved = channel === "x" ? (drawn.y - written.y) * outward : (drawn.x - written.x) * outward;
  return moved > 0.5 ? moved : 0;
}

function axisTitleOffsetAdaptations(program) {
  const adaptations = [];
  for (const owner of cartesianAxisOwners(program)) {
    const config = owner.config?.title, moved = raisedAxisTitleOffset(program, owner.channel, owner.id, config);
    if (moved === 0) continue;
    const editor = owner.channel === "x" ? "editXAxisTitle" : "editYAxisTitle";
    adaptations.push({ code: "offset-raised", reason: "guide-collision", guide: "axis", id: owner.id,
      message: `The ${owner.id}-axis title is drawn ${Math.round(moved * 100) / 100} px farther out than its offset ` +
        `${config.offset}: an authored offset is a minimum, and the labels reach past it. ` +
        `Use ${editor}({ offset: "auto" }) to measure the title from the labels.` });
  }
  return adaptations;
}

// A legend whose authored offset would put it into the axis lane on its edge
// is drawn past that lane: the offset is a minimum.
function legendOffsetAdaptations(program) {
  const adaptations = [];
  for (const [kind, config] of Object.entries(program.guideConfigs?.legend ?? {})) {
    if (config?.inferredOffset !== false || typeof config.offset !== "number") continue;
    let effective;
    try { effective = effectiveLegendOffsetConfig(program, kind, config); } catch { continue; }
    if (effective.inferredOffset !== true) continue;
    adaptations.push({ code: "offset-raised", reason: "guide-collision", guide: "legend", id: kind,
      message: `The ${kind} legend is drawn past the ${config.position} axis lane rather than at its offset ${config.offset}: ` +
        "an authored offset is a minimum, and the axis reaches past it. Use editLegend({ offset: \"auto\" }) to place it from the axis." });
  }
  return adaptations;
}

// What is drawn past the Canvas edge is cut off by every renderer. A Canvas
// the layout may grow makes the room; one kept at its size says what it cut.
function outsideCanvasAdaptations(program) {
  let overflow;
  try { overflow = drawnInkOverflow(program); } catch { return []; }
  if (overflow === undefined) return [];
  const sides = Object.entries(overflow).filter(([, value]) => value > 0.5)
    .map(([side, value]) => `${side} ${Math.round(value * 100) / 100} px`).join(", ");
  return [{ code: "drawn-outside", reason: "canvas-overflow", guide: "canvas", id: "canvas", canvasOverflow: overflow,
    message: `What the chart draws reaches past the Canvas edge (${sides}) and is cut off there. ` +
      "Use editCanvas({ margin }) to give it room, or editCanvas({ layout: \"auto\" }) to let the Canvas make it." }];
}

const distinct = values => new Set(values.filter(Number.isFinite).map(value => Math.round(value * 4) / 4)).size;

function legendAdaptations(program) {
  const adaptations = [];
  for (const [kind, config] of Object.entries(program.guideConfigs?.legend ?? {})) {
    if (config === undefined || config.columns !== undefined || config.layout === "legacy-bottom") continue;
    let ids;
    try { ids = legendGraphicIds(kind); } catch { continue; }
    const symbols = program.graphicSpec.objects[ids.find(id => /Symbols$/u.test(id))];
    const items = symbols?.items ?? [];
    if (items.length < 2) continue;
    const across = ["top", "bottom"].includes(config.position);
    const xs = items.map(item => item.properties?.x ?? item.properties?.cx ?? item.properties?.x1);
    const ys = items.map(item => item.properties?.y ?? item.properties?.cy ?? item.properties?.y1);
    const count = across ? distinct(ys) : distinct(xs);
    if (count < 2) continue;
    adaptations.push({ code: "legend-wrapped", reason: "guide-space", guide: "legend", id: kind, [across ? "rows" : "columns"]: count,
      message: `The ${kind} legend is longer than the ${across ? "Canvas width" : "room beside the plot"} and wraps into ${count} ${across ? "rows" : "columns"}. ` +
        "Pass editLegend({ columns }) to choose the arrangement." });
  }
  return adaptations;
}

export function layoutAdaptations(program) {
  if (program.compositionSpec !== undefined || program.graphicSpec?.objects?.canvas?.type !== "canvas") return [];
  return [...axisLabelAdaptations(program), ...titleAdaptations(program), ...axisTitleOffsetAdaptations(program),
    ...legendAdaptations(program), ...legendOffsetAdaptations(program), ...outsideCanvasAdaptations(program)];
}
