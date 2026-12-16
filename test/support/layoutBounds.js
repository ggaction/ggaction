// What a drawn chart occupies, read with the library's own bounds of concrete
// graphics (`resolveConcreteGraphicBounds`, the measure layout and hit testing
// use), and the two layout properties every chart keeps whatever was appended:
//
// 1. Every drawn graphic (marks, mark labels, axes, legends, titles, facet
//    headers) lies inside the Canvas.
// 2. Blocks do not overlap one another: axis labels, axis titles, each
//    legend, the chart title and subtitle and facet headers are guide blocks,
//    and the marks of each plot (every non-text graphic a `plot-*` collection
//    draws, other than its axis lines, ticks and grid lines) are one more
//    block, so a legend or title drawn over the marks counts like a legend
//    drawn over an axis. Two blocks overlap when an item of one covers an
//    item of the other; one plot's marks never count against themselves.
//
// Every issue is reported, not only the first.
//
// The append-only property test, the append-only session test and the scenario
// engine all call `drawnLayoutIssues`, so a guide pushed off the Canvas or onto
// another guide fails each of them the same way.

import { resolveConcreteGraphicBounds } from "../../src/grammar/schemas/graphicBounds.js";

// Half a pixel: anti-aliasing and rounding of text extents, never a real overlap.
const TOLERANCE = 0.5;

// A facet cell or a composed view draws its graphics under a scope prefix.
const SCOPE = /^(g[0-9a-f]+_)(.*)$/;

const GUIDE_ROLES = Object.freeze([
  ["title", /^(chartTitle|chartSubtitle|subtitle|title|compositionTitle)/i],
  ["facet-headers", /^facet-headers?/],
  ["x-axis-labels", /^xAxisLabels$/],
  ["x-axis-title", /^xAxisTitle$/],
  ["y-axis-labels", /^yAxisLabels$/],
  ["y-axis-title", /^yAxisTitle$/]
]);

function splitScope(id) {
  const match = SCOPE.exec(id);
  return match ? { scope: match[1], local: match[2] } : { scope: "", local: id };
}

/** The guide block a graphic belongs to, or undefined for marks and lines. */
export function guideBlockOf(id) {
  const { scope, local } = splitScope(id);
  // Every legend object of one legend shares the name before "Legend".
  const legend = /^(.*?Legend)/.exec(local);
  if (legend) return `${scope}legend:${legend[1]}`;
  for (const [role, pattern] of GUIDE_ROLES) if (pattern.test(local)) return `${scope}${role}`;
  return undefined;
}

// Plot furniture that is not a mark: lines and ticks of an axis, grid lines.
const PLOT_FURNITURE = /(Axis|Grid)/;

/**
 * The mark blocks of a drawn chart: `Map(graphic id -> block name)` for every
 * non-text graphic a plot collection holds that is not an axis or grid part.
 * Each plot (each facet cell and composed view) is its own block.
 */
export function markBlocksOf(graphicSpec) {
  const marks = new Map();
  for (const [id, object] of Object.entries(graphicSpec.objects)) {
    if (object.type !== "collection" || !/^plot-/.test(splitScope(id).local)) continue;
    for (const child of object.children ?? []) {
      const drawn = graphicSpec.objects[child];
      if (drawn === undefined || drawn.type === "text" || drawn.type === "collection") continue;
      if (guideBlockOf(child) !== undefined || PLOT_FURNITURE.test(splitScope(child).local)) continue;
      marks.set(child, `${id}:marks`);
    }
  }
  return marks;
}

function boundsOf(graphicSpec, id) {
  try {
    const bounds = resolveConcreteGraphicBounds(graphicSpec, id, undefined, { includeEffects: false });
    return [bounds.left, bounds.right, bounds.top, bounds.bottom].every(Number.isFinite) ? bounds : undefined;
  } catch {
    // An empty collection has no extent.
    return undefined;
  }
}

// Drawn leaves: graphics with items or a primitive of their own. Canvases and
// collections that only hold other graphics are measured through them.
function leaves(objects) {
  return Object.entries(objects).filter(([, object]) => object.type !== "canvas" &&
    !(object.type === "collection" && (object.items === undefined || object.items.length === 0)));
}

const overlapping = (a, b) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > TOLERANCE &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > TOLERANCE;

function itemBounds(graphicSpec, id) {
  const object = graphicSpec.objects[id];
  if (!Array.isArray(object.items) || object.items.length === 0) {
    const whole = boundsOf(graphicSpec, id);
    return whole ? [{ id, bounds: whole }] : [];
  }
  return object.items.flatMap(item => {
    // Text with nothing to show takes no room.
    if (typeof item.properties?.text === "string" && item.properties.text.trim() === "") return [];
    const bounds = boundsOf(graphicSpec, item.id);
    return bounds ? [{ id: item.id, bounds }] : [];
  });
}

// The first pair of items, one from each block, that overlap. Each list is
// first narrowed to the other block's extent, so a plot of many marks stays cheap.
function firstOverlap(a, first, b, second) {
  const near = second.filter(item => overlapping(item.bounds, a.bounds));
  for (const left of first) {
    if (!overlapping(left.bounds, b.bounds)) continue;
    for (const right of near) if (overlapping(left.bounds, right.bounds)) return [left, right];
  }
  return undefined;
}

const round = value => Math.round(value * 10) / 10;
const box = bounds => `[${round(bounds.left)}, ${round(bounds.top)}, ${round(bounds.right)}, ${round(bounds.bottom)}]`;

/**
 * Every way the drawn chart breaks the two layout properties, as
 * `{ property: "outside-canvas" | "guide-overlap" | "guide-over-marks" | "plot-overlap", ids, message }`:
 * a graphic outside the Canvas, two guide blocks over each other, a guide
 * block over a plot's marks, and two plots' marks over each other.
 */
export function drawnLayoutIssues(program) {
  const { graphicSpec } = program;
  const root = graphicSpec.objects[graphicSpec.order?.[0]];
  if (root?.type !== "canvas") return [];
  const { width, height } = root.properties;
  const issues = [];
  const blocks = new Map();
  const marks = markBlocksOf(graphicSpec);
  for (const [id] of leaves(graphicSpec.objects)) {
    const bounds = boundsOf(graphicSpec, id);
    if (bounds === undefined) continue;
    if (bounds.left < -TOLERANCE || bounds.top < -TOLERANCE ||
        bounds.right > width + TOLERANCE || bounds.bottom > height + TOLERANCE) {
      issues.push({ property: "outside-canvas", ids: [id],
        message: `${id} covers ${box(bounds)}, outside the ${width}x${height} Canvas` });
    }
    const block = guideBlockOf(id) ?? marks.get(id);
    if (block === undefined) continue;
    if (!blocks.has(block)) blocks.set(block, []);
    blocks.get(block).push({ id, bounds });
  }
  const entries = [...blocks].map(([block, parts]) => ({
    block,
    marks: block.endsWith(":marks"),
    bounds: parts.reduce((all, { bounds }) => ({
      left: Math.min(all.left, bounds.left), right: Math.max(all.right, bounds.right),
      top: Math.min(all.top, bounds.top), bottom: Math.max(all.bottom, bounds.bottom)
    }), { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }),
    parts
  }));
  const items = new Map();
  const itemsOf = entry => {
    if (!items.has(entry.block)) items.set(entry.block, entry.parts.flatMap(part => itemBounds(graphicSpec, part.id)));
    return items.get(entry.block);
  };
  for (let left = 0; left < entries.length; left += 1) {
    for (let right = left + 1; right < entries.length; right += 1) {
      const a = entries[left], b = entries[right];
      if (!overlapping(a.bounds, b.bounds)) continue;
      const hit = firstOverlap(a, itemsOf(a), b, itemsOf(b));
      if (hit) {
        const property = a.marks && b.marks ? "plot-overlap" : a.marks || b.marks ? "guide-over-marks" : "guide-overlap";
        issues.push({ property, ids: [hit[0].id, hit[1].id],
          message: `${a.block} ${box(hit[0].bounds)} overlaps ${b.block} ${box(hit[1].bounds)}` });
      }
    }
  }
  return issues;
}
