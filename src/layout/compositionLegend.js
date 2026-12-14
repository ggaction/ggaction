import { textBoundsIntersect } from "../core/textMetrics.js";
import { annotateError } from "../core/diagnostics.js";
import { SIDE_LEGEND_BLOCK_GAP, HORIZONTAL_LEGEND_BLOCK_GAP } from "./legendLane.js";
import { resolveLegendGroupPlacement } from "./legendGroup.js";

export function compositionLegendEdgeClearance(plot, retained, position, occupied) {
  const side = position === 'left' || position === 'right';
  const relevant = occupied ? retained.filter(value => side
    ? value.top < occupied.bottom && value.bottom > occupied.top
    : value.left < occupied.right && value.right > occupied.left) : retained;
  return Math.max(0, ...relevant.map(value => position === 'right' ? value.right - plot.x - plot.width
    : position === 'left' ? plot.x - value.left : position === 'top' ? plot.y - value.top
    : value.bottom - plot.y - plot.height));
}

// An offset its author gave a parent legend is the least distance from the
// plots: a legend that would stand on something the composition keeps there
// (an axis label, a header wider than its panel) moves out until it stands
// that far beyond what it would overlap. `placed(distance)` gives the bounds
// of the legend's blocks at a distance; `reach[index]` is how far
// `kept[index]` reaches beyond the plots on the legend's side.
export function clearLegendOffset(offset, reach, kept, placed) {
  let distance = offset;
  for (let pass = 0; pass <= kept.length; pass += 1) {
    const blocks = placed(distance);
    const beyond = kept.flatMap((bounds, index) =>
      blocks.some(block => textBoundsIntersect(block, bounds)) ? [reach[index] + offset] : []);
    if (beyond.length === 0 || !(Math.max(...beyond) > distance)) break;
    distance = Math.max(...beyond);
  }
  return distance;
}

/** An exact layout keeps a legend where its author put it: the collision is refused, with the offset that clears it. */
export function legendCollision(message, offset, clear) {
  const least = Math.ceil(clear);
  return annotateError(new Error(`${message} Its offset ${offset} leaves it on what is drawn there; an offset of ${least} clears it. ` +
    `Use editCanvas({ layout: "auto" }) so the legend moves clear, or give the legend that offset.`), {
    code: "invalid-value", reason: "guide-collision", optionPath: "offset", actual: offset, limit: least, use: "editCanvas"
  });
}

// Collected legends retain the native plot-relative anchor. Reuse available
// child margins; only occupied graphics can require an additional guide lane.
// `exact`: the layout its author asked to keep as written (`layout: "strict"`).
export function layoutCompositionLegend(base, plot, legend, title = {}, retained = [], { exact = false } = {}) {
  if (!legend) return { layout: base };
  const { bounds, placement } = legend;
  const anchorBounds = legend.anchorBounds ?? bounds;
  const width = bounds.right - bounds.left, height = bounds.bottom - bounds.top;
  const { position = 'right', align = 'center', offset = 8, alongOffset = 0, at } = placement;
  const inferred = placement.inferredOffset ?? legend.config.inferredOffset;
  const outside = !at && ['left', 'right', 'top', 'bottom'].includes(position);
  const group = { blockLayout: 'column', inferredOffset: inferred,
    placement: at ? { at } : { position, align, offset, alongOffset } };
  const place = (group, measured = bounds) => {
    const [value] = resolveLegendGroupPlacement({ blocks: [{ id: 'shared', bounds: anchorBounds }],
      group, plot, canvas: base, allowOverflow: true, deferCanvasFit: true });
    return { left: measured.left + value.dx, right: measured.right + value.dx,
      top: measured.top + value.dy, bottom: measured.bottom + value.dy };
  };
  let occupied = place(group);
  if (outside && inferred) {
    const clearance = compositionLegendEdgeClearance(plot, retained, position, place(group, anchorBounds));
    occupied = place({ ...group, placement: { ...group.placement, offset: offset + clearance } });
  } else if (outside) {
    const reach = retained.map(value => compositionLegendEdgeClearance(plot, [value], position));
    const at = distance => place({ ...group, placement: { ...group.placement, offset: distance } });
    const clear = clearLegendOffset(offset, reach, retained, distance => [at(distance)]);
    if (clear > offset) {
      if (exact) throw legendCollision('Shared composition legend overlaps retained chart content. Increase its offset.', offset, clear);
      occupied = at(clear);
    }
  }
  const titleSpace = side => title.config?.position === side ? title.reservation + 8 : 0;
  const dx = Math.max(0, 8 + titleSpace('left') - occupied.left);
  const dy = Math.max(0, 8 + titleSpace('top') - occupied.top);
  const x = occupied.left + dx, y = occupied.top + dy;
  const layout = { ...base,
    width: Math.max(base.width + dx, x + width + 8 + titleSpace('right')),
    height: Math.max(base.height + dy, y + height + 8 + titleSpace('bottom')),
    children: base.children.map(child => ({ ...child, x: child.x + dx, y: child.y + dy })) };
  return { layout, frame: { x, y, width, height } };
}

// Every displayed block uses the same parent frame. Compatible shared color
// explanations are deduplicated upstream; independent blocks remain distinct.
// Blocks that would land on each other are packed: outside blocks along their
// edge, preserving authored gaps, and blocks in one corner of the plot along
// the composition, away from that corner. An exact `at` is kept as written.
export function layoutCompositionLegends(base, plot, legends, title = {}, retained = [], options = {}) {
  let layout = base, currentPlot = plot, occupiedContent = retained;
  const frames = new Map(), placed = [];
  for (const legend of legends) {
    let candidate = legend;
    let result = layoutCompositionLegend(layout, currentPlot, candidate, title, occupiedContent, options);
    const position = legend.placement.position ?? 'right';
    const side = ['left', 'right'].includes(position), outside = side || ['top', 'bottom'].includes(position);
    for (let attempt = 0; attempt < placed.length && !legend.placement.at; attempt++) {
      const dx = result.layout.children[0].x - layout.children[0].x;
      const dy = result.layout.children[0].y - layout.children[0].y;
      const f = result.frame;
      const overlaps = placed.filter(previous => previous.position === position).map(previous => frames.get(previous.id))
        .map(other => ({ left: other.x + dx, right: other.x + dx + other.width, top: other.y + dy, bottom: other.y + dy + other.height }))
        .filter(other => textBoundsIntersect({ left: f.x, right: f.x + f.width, top: f.y, bottom: f.y + f.height }, other));
      if (!overlaps.length) break;
      if (outside) {
        const shift = side ? Math.max(...overlaps.map(other => other.bottom)) + SIDE_LEGEND_BLOCK_GAP - f.y
          : Math.max(...overlaps.map(other => other.right)) + HORIZONTAL_LEGEND_BLOCK_GAP - f.x;
        candidate = { ...candidate, placement: { ...candidate.placement,
          alongOffset: (candidate.placement.alongOffset ?? 0) + shift } };
      } else {
        const across = layout.direction === 'horizontal';
        const forward = across ? position.endsWith('left') : position.startsWith('top');
        const [start, end, from, extent] = across ? ['left', 'right', f.x, f.width] : ['top', 'bottom', f.y, f.height];
        const shift = forward ? Math.max(...overlaps.map(other => other[end])) + SIDE_LEGEND_BLOCK_GAP - from
          : Math.min(...overlaps.map(other => other[start])) - SIDE_LEGEND_BLOCK_GAP - from - extent;
        const anchor = legend.anchorBounds ?? legend.bounds;
        candidate = { ...candidate, placement: { at: {
          x: f.x - dx - (legend.bounds.left - anchor.left) - currentPlot.x + (across ? shift : 0),
          y: f.y - dy - (legend.bounds.top - anchor.top) - currentPlot.y + (across ? 0 : shift) } } };
      }
      result = layoutCompositionLegend(layout, currentPlot, candidate, title, occupiedContent, options);
    }
    const dx = result.layout.children[0].x - layout.children[0].x;
    const dy = result.layout.children[0].y - layout.children[0].y;
    if (dx || dy) {
      for (const [id, frame] of frames) frames.set(id, { ...frame, x: frame.x + dx, y: frame.y + dy });
      occupiedContent = occupiedContent.map(b => ({ left: b.left + dx, right: b.right + dx, top: b.top + dy, bottom: b.bottom + dy }));
      currentPlot = { ...currentPlot, x: currentPlot.x + dx, y: currentPlot.y + dy };
    }
    frames.set(legend.id, result.frame);
    placed.push({ id: legend.id, position });
    layout = result.layout;
  }
  return { layout, frames };
}
