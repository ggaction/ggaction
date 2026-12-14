import { localLegendPlacement, retainsLegendSlot } from "../../grammar/legendGroups.js";
import { PLOT_LEGEND_POSITIONS } from "../../core/vocabulary.js";
import { resolveLegendGroupPlacement } from "../../layout/legendGroup.js";
import { textBoundsIntersect } from "../../core/textMetrics.js";
import { clearLegendOffset, legendCollision } from "../../layout/compositionLegend.js";
import { annotateError } from "../../core/diagnostics.js";
import { asksStrictLayout } from "../guides/adoptedLayout.js";

const shift = (bounds, x, y) => ({ left: bounds.left + x, right: bounds.right + x,
  top: bounds.top + y, bottom: bounds.bottom + y });

function nativeGroup(blocks) {
  const config = blocks[0].config;
  const positions = new Set(blocks.map(block => block.config.position));
  if (positions.size > 1) throw new Error("Parent legend inherited blocks require one common anchor.");
  const placement = { position: config.position ?? "right", align: config.align ?? "center",
    offset: Math.max(...blocks.map(block => block.config.offset ?? 0)) };
  return { placement, blockLayout: "wrap", inferredOffset: blocks.every(block => block.config.inferredOffset === true) };
}

// How far a legend drawn inside the plots reaches into the axes and headers
// between them: plots larger by that much, along the direction in which it is
// least, leave the legend short of them.
function reachInto(bounds, guides) {
  const met = guides.filter(bound => textBoundsIntersect(bounds, bound));
  const width = Math.max(...met.map(bound => Math.min(bounds.right, bound.right) - Math.max(bounds.left, bound.left)));
  const height = Math.max(...met.map(bound => Math.min(bounds.bottom, bound.bottom) - Math.max(bounds.top, bound.top)));
  return height <= width ? { width: 0, height } : { width, height: 0 };
}

export function resolveAuthoredFacetLegendLayout(program, { layout, plot, title, prepared, guides }) {
  const partitions = [];
  const targets = [...new Set(prepared.blocks.map(block => block.config.target))];
  for (const target of targets) {
    const owned = prepared.blocks.filter(block => block.config.target === target);
    const retainedGroup = prepared.source.guideConfigs.legendGroups?.[target];
    const anchor = retainedGroup ? retainedGroup.placement.position ?? null : undefined;
    const inherited = owned.filter(block => localLegendPlacement(block.config) === undefined || retainsLegendSlot(block.config, anchor));
    if (inherited.length) partitions.push({ blocks: inherited, inherited: true,
      group: prepared.source.guideConfigs.legendGroups?.[target] ?? nativeGroup(inherited) });
    for (const block of owned) {
      const placement = localLegendPlacement(block.config);
      if (placement !== undefined) partitions.push({ blocks: [block],
        group: { placement, blockLayout: "column", inferredOffset: placement.inferredOffset } });
    }
  }
  const placements = [];
  const hidden = program.context.compositionCollectedLegends ?? [];
  for (const { blocks, group, inherited } of partitions) {
    const position = group.placement.position;
    const inside = group.placement.at !== undefined || PLOT_LEGEND_POSITIONS.includes(position);
    const planned = effective => resolveLegendGroupPlacement({ blocks: blocks.map(block => ({ id: block.kind, bounds: block.bounds })),
      group: effective, plot, canvas: layout, deferCanvasFit: true }).flatMap(plan => {
      const block = blocks.find(block => block.kind === plan.id);
      // Keep a fine-positioned block in packing only; its local partition below
      // paints it once at its explicit anchor.
      return localLegendPlacement(block.config) !== undefined && inherited && retainsLegendSlot(block.config, group.placement.position)
        ? [] : [{ block, plan, bounds: shift(block.bounds, plan.dx, plan.dy) }];
    });
    const at = offset => ({ ...group, placement: { ...group.placement, offset } });
    let effective = group;
    if (!inside) {
      const base = group.placement.offset ?? 0;
      const distances = guides.map(bound => position === "right" ? bound.right - plot.x - plot.width
        : position === "left" ? plot.x - bound.left : position === "top" ? plot.y - bound.top
        : bound.bottom - plot.y - plot.height);
      if (group.inferredOffset === true) {
        effective = at(Math.max(base, ...distances.map(value => value + base)));
      } else {
        // An offset the author gave is the least distance (see `clearLegendOffset`).
        const clear = clearLegendOffset(base, distances, guides, distance => planned(at(distance))
          .filter(item => !hidden.includes(item.block.kind)).map(item => item.bounds));
        if (clear > base) {
          if (asksStrictLayout(program)) throw legendCollision("Facet parent legend overlaps retained axes or headers.", base, clear);
          effective = at(clear);
        }
      }
    }
    for (const { block, plan, bounds } of planned(effective)) {
      if (inside && (bounds.left < plot.x || bounds.right > plot.x + plot.width ||
          bounds.top < plot.y || bounds.bottom > plot.y + plot.height)) {
        throw annotateError(new Error("Facet parent legend does not fit the final plot union."), { reason: "guide-space" });
      }
      if (!hidden.includes(block.kind) && guides.some(bound => textBoundsIntersect(bounds, bound))) {
        throw annotateError(new Error("Facet parent legend overlaps retained axes or headers."),
          { reason: "guide-collision", ...(inside ? { plotShortfall: reachInto(bounds, guides) } : {}) });
      }
      if (!hidden.includes(block.kind) && placements.some(other => !hidden.includes(other.kind) && textBoundsIntersect(bounds, other.bounds))) {
        throw annotateError(new Error("Facet parent legend blocks overlap."), { reason: "guide-collision" });
      }
      placements.push({ kind: block.kind, dx: plan.dx, dy: plan.dy, bounds, inside });
    }
  }
  const dx = Math.max(0, ...placements.map(item => layout.padding.left - item.bounds.left));
  const dy = Math.max(0, ...placements.map(item => title.height + layout.padding.top - item.bounds.top));
  const moved = placements.map(item => ({ ...item, dx: item.dx + dx, dy: item.dy + dy,
    bounds: shift(item.bounds, dx, dy) }));
  return { plot: { ...plot, x: plot.x + dx, y: plot.y + dy },
    layout: { ...layout, children: layout.children.map(cell => ({ ...cell, x: cell.x + dx, y: cell.y + dy })),
      width: Math.ceil(Math.max(layout.width + dx, ...moved.map(item => item.bounds.right + layout.padding.right))),
      height: Math.ceil(Math.max(layout.height + dy, ...moved.map(item => item.bounds.bottom + layout.padding.bottom))),
      parentLegendPlacements: moved } };
}
