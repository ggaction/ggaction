import { annotateError } from "../core/diagnostics.js";
import { resolveConcreteGraphicBounds } from "../grammar/schemas/graphicBounds.js";
import { resolveCanvasOverflow } from "../layout/canvas.js";
import { MINIMUM_WRAPPED_TITLE_WIDTH, alignedTextAnchor, alignedTitleAnchor, buildTitleReadingBlock, paintedTitleComponent,
  resolveTitleComponentBounds, titleTextProperties } from "../layout/title.js";
import { MAXIMUM_GROWN_SIDE, asksStrictLayout } from "./guides/adoptedLayout.js";
const TITLE_IDS = ["chartTitle", "chartSubtitle"];
const TITLE_INSET = 8;
// A composition title stands this far from the Canvas edge it is placed from, plus its `offset`.
const TITLE_LEAD = 8;
const SIDES = Object.freeze(["top", "right", "bottom", "left"]);

// The length a title has along the composition, from the edge or centre of the
// plot region it is aligned to: across for a top or bottom title, down for a
// left or right one. A title is never wrapped narrower than a chart's own
// title is (`MINIMUM_WRAPPED_TITLE_WIDTH`): where the composition leaves less,
// the Canvas grows by the rest (`holdCompositionTitle`). An exact layout does
// not grow, so there the title wraps to whatever room there is.
export function compositionTitleRoom(program, layout, plot, config) {
  if (config === undefined || plot === undefined) return undefined;
  const least = asksStrictLayout(program) ? 1 : MINIMUM_WRAPPED_TITLE_WIDTH;
  const [start, length, extent] = ["top", "bottom"].includes(config.position)
    ? [plot.x, plot.width, layout.width] : [plot.y, plot.height, layout.height];
  const along = config.alongOffset ?? 0, near = start + along, far = start + length + along;
  const room = config.align === "center" ? Math.min(near + far, 2 * extent - near - far)
    : config.align === "right" ? far : extent - near;
  return Math.max(least, room - (config.align === "center" ? 2 : 1) * TITLE_INSET);
}

/** Whether two title layouts break their text into the same lines. */
export function sameTitleLines(a, b) {
  const lines = title => JSON.stringify([title.block?.titleLines, title.block?.subtitleLines]);
  return lines(a) === lines(b);
}

// `room` is the width the composition has for the title once its children are
// placed: a title the author gave no `maxWidth` wraps to it.
export function compositionTitleLayout(program, room) {
  if (program.semanticSpec.title.text === undefined) {
    return { height: 0 };
  }
  const authored = program.titleConfig;
  if (authored === undefined) {
    throw new Error("Composition title requires chart title configuration.");
  }
  const config = authored.maxWidth === undefined && Number.isFinite(room) ? { ...authored, maxWidth: room } : authored;
  const block = buildTitleReadingBlock({
    text: program.semanticSpec.title.text,
    subtitle: program.semanticSpec.title.subtitle
  }, config, program.materializationConfigs.textMetrics);
  // The title is placed from the Canvas edge, so no larger Canvas brings back
  // one its offset moves past that edge: it stays at the edge, and an exact
  // layout refuses with the offset that keeps it inside.
  const written = TITLE_LEAD + config.offset;
  if (written < 0 && asksStrictLayout(program)) {
    throw annotateError(new Error("Composition title offset places text outside the Canvas. " +
      `Its offset ${config.offset} moves it ${-written} px past the ${config.position} edge of the Canvas. ` +
      `Use editTitle({ offset: ${-TITLE_LEAD} }) or a larger offset, or editCanvas({ layout: "auto" }) so the title stays at the edge.`), {
      code: "invalid-value", reason: "canvas-overflow", optionPath: "offset", use: "editTitle", requiresExplicitCanvas: true,
      canvasOverflow: { top: 0, right: 0, bottom: 0, left: 0, [config.position]: -written }
    });
  }
  const top = Math.max(0, written);
  const reservation = Math.ceil(top + block.height);
  return { config, block, top, reservation, height: config.position === "top" ? reservation : 0 };
}

function titleParts({ config, block }) {
  return [[TITLE_IDS[0], block.titleLines, block.titleCenters, config.titleStyle],
    [TITLE_IDS[1], block.subtitleLines, block.subtitleCenters, config.subtitleStyle]].filter(([, lines]) => lines.length > 0);
}

// Where one part of the title is painted on a Canvas of this size.
function placedTitleComponent(canvas, plot, { config, block, top }, lines, centers) {
  const horizontal = ["top", "bottom"].includes(config.position);
  return paintedTitleComponent(horizontal ? {
    x: alignedTextAnchor(plot.x, plot.width, config.align) + (config.alongOffset ?? 0),
    y: centers.map(center => (config.position === "top" ? top : canvas.height - top - block.height) + center),
    lines, textAlign: config.align,
    ...(config.position === "bottom" ? { rotation: 0, explicitRotation: true } : {})
  } : {
    x: centers.map(center => config.position === "left" ? top + center : canvas.width - top - center),
    y: alignedTitleAnchor(plot.y, plot.height, block.width, config.align) + (config.alongOffset ?? 0),
    lines, textAlign: "center", rotation: config.position === "left" ? -Math.PI / 2 : Math.PI / 2,
    explicitRotation: true
  });
}

function titleOverflow(program, canvas, plot, title) {
  const profile = program.materializationConfigs.textMetrics;
  return resolveCanvasOverflow(titleParts(title).map(([, lines, centers, style]) =>
    resolveTitleComponentBounds(placedTitleComponent(canvas, plot, title, lines, centers), style, profile)), canvas);
}

// How many times the composition is laid out again around a title that
// reaches past it. Room added on a side moves the title with it, so one pass
// holds the title; the others settle what moved with it (a legend, a lane).
const TITLE_GROWTH_PASSES = 4;

// A composition is as large as its views, and a title can reach past that: a
// width its author gave it, an `alongOffset`, or views narrower than the least
// width a title wraps to. A chart's own Canvas grows to hold such a title, and
// so does a composed one: the side the title passes gains what it passes by
// (`title.room`, added to the inferred padding only), up to the size a Canvas
// grows to. An exact layout keeps its size, and the title is refused where it
// is painted.
//
// `placed` is `{ layout, title, plot? }`, `around(title)` lays the composition
// out again and `plotOf(placed)` gives the plot region the title is aligned to.
export function holdCompositionTitle(program, placed, around, plotOf = current => current.plot) {
  if (placed.title.config === undefined || asksStrictLayout(program)) return placed;
  for (let pass = 0; pass < TITLE_GROWTH_PASSES; pass += 1) {
    const overflow = titleOverflow(program, placed.layout, plotOf(placed), placed.title);
    if (overflow === undefined) break;
    const room = { top: 0, right: 0, bottom: 0, left: 0, ...placed.title.room }, added = { ...room };
    for (const side of SIDES) {
      if (overflow[side] > 1e-9) room[side] += Math.ceil(overflow[side]) + TITLE_INSET;
      added[side] = room[side] - added[side];
    }
    if (placed.layout.width + added.left + added.right > MAXIMUM_GROWN_SIDE ||
        placed.layout.height + added.top + added.bottom > MAXIMUM_GROWN_SIDE) break;
    placed = around({ ...placed.title, room });
  }
  return placed;
}

// The refusal of a title painted past the Canvas: an exact layout does not
// grow, and no Canvas grows past the size renderers draw.
function titleOutside(program, overflow) {
  const strict = asksStrictLayout(program);
  return annotateError(new Error("Composition title places text outside the Canvas. " + (strict
    ? "Its views ask for layout: \"strict\", so the Canvas does not grow to hold it. " +
      "Use editCanvas({ layout: \"auto\" }) so it does, or give the title a smaller maxWidth or alongOffset."
    : `Holding it takes a Canvas of more than ${MAXIMUM_GROWN_SIDE} pixels a side. ` +
      "Use editTitle({ maxWidth }) with a smaller width, or a smaller alongOffset.")), {
    reason: "canvas-overflow", canvasOverflow: overflow, use: strict ? "editCanvas" : "editTitle",
    ...(strict ? {} : { requiresExplicitCanvas: true })
  });
}

function materializeTitleComponent(program, id, component, style) {
  const count = component.lines.length;
  let next = program.createGraphics({
    id,
    type: "text",
    ...(count > 1 ? { length: count } : {}),
    parent: "canvas"
  });
  for (const [property, value] of Object.entries({ ...titleTextProperties(component, style),
    ...(component.explicitRotation ? { rotation: component.rotation } : {})
  })) {
    next = next.editGraphics({ target: id, property, value });
  }
  return next;
}

export function materializeCompositionTitle(program, plot, title) {
  if (title.config.position === "top" && program.compositionSpec.topLane !== "shared") {
    // Child Canvas margins already reserve space above visible chart content.
    // Anchor against the retained ink instead of adding that empty space to
    // the title gap. Keep child placements, authored margins and the explicit
    // shared top-lane contract intact.
    let edge = plot.y;
    for (const [id, object] of Object.entries(program.graphicSpec.objects)) {
      if (TITLE_IDS.includes(id) || object.type === "canvas" || object.children?.length ||
          object.properties?.opacity === 0) continue;
      const bounds = resolveConcreteGraphicBounds(program.graphicSpec, id, program.materializationConfigs.textMetrics);
      if (bounds) edge = Math.min(edge, bounds.top);
    }
    title = { ...title, top: Math.max(title.top, edge - 16 - title.block.height) };
  }
  const canvas = program.graphicSpec.objects.canvas.properties;
  const overflow = titleOverflow(program, canvas, plot, title);
  if (overflow !== undefined) throw titleOutside(program, overflow);
  let next = program;
  for (const [id, lines, centers, style] of titleParts(title)) {
    next = materializeTitleComponent(next, id, placedTitleComponent(canvas, plot, title, lines, centers), style);
  }
  return next;
}
