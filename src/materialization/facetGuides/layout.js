import { cartesianAxisOwners, axisGraphicIds } from "../../selectors/axes.js";
import { resolveAuthoredFacetLegendLayout } from "./ownerLayout.js";
import { clearLegendOffset, legendCollision } from "../../layout/compositionLegend.js";
import { PLOT_LEGEND_POSITIONS } from "../../layout/legend.js";
import { resolveConcreteGraphicBounds } from "../../grammar/schemas/graphicBounds.js";
import { resolveTextBounds, textBoundsIntersect } from "../../core/textMetrics.js";
import { resolveFacetHeaderItems, retainedFacetGuideIds } from "../facetHeaders.js";
import { legacyCategoricalLegendExtent } from "./legacyCategorical.js";
import { asksStrictLayout } from "../guides/adoptedLayout.js";

function translated(bounds, x, y) {
  return { left: bounds.left + x, right: bounds.right + x,
    top: bounds.top + y, bottom: bounds.bottom + y };
}

function retainedGuideBounds(program, layout, plots, headers) {
  const profile = program.materializationConfigs.textMetrics;
  const bounds = [];
  for (const cell of layout.children) {
    const child = program.children[cell.id];
    const footerIds = new Set(cell.footerShift === undefined ? [] : cartesianAxisOwners(child)
      .filter(owner => owner.channel === "x").flatMap(owner =>
        ["line", "ticks", "labels", "title"].flatMap((component, index) =>
          owner.config?.[component]?.position === "bottom" ? [axisGraphicIds(owner.channel, owner.id)[index]] : [])));

    for (const id of retainedFacetGuideIds(program, cell.id)) {
      const value = resolveConcreteGraphicBounds(child.graphicSpec, id, profile);
      if (value !== undefined) bounds.push(translated(value, cell.x, cell.y + (footerIds.has(id) ? cell.footerShift : 0)));
    }
  }
  const { items } = resolveFacetHeaderItems(layout, plots, headers);
  for (const item of items) {
    if (item.properties.text !== "") bounds.push(resolveTextBounds(item.properties, profile));
  }
  return bounds;
}

function placedBounds(bounds, plot, position, align, offset, alongOffset = 0) {
  const width = bounds.right - bounds.left;
  const height = bounds.bottom - bounds.top;
  let left = position === "right" ? plot.x + plot.width + offset
    : position === "left" ? plot.x - offset - width
    : align === "left" ? plot.x : align === "right"
      ? plot.x + plot.width - width : plot.x + (plot.width - width) / 2;
  let top = ["left", "right"].includes(position) ? plot.y
    : position === "top" ? plot.y - offset - height
    : plot.y + plot.height + offset;
  if (["left", "right"].includes(position)) top += alongOffset; else left += alongOffset;
  return { left, right: left + width, top, bottom: top + height };
}

// The lane beside the grid has a fixed width and the height of the grid. A
// legend with longer labels or more rows than that makes the inferred Canvas
// wider and taller, unless the unit asked for exact layout.
function holdingLegacyLegend(program, layout, prepared) {
  if (asksStrictLayout(program)) return layout;
  const extent = legacyCategoricalLegendExtent(prepared, program.materializationConfigs.textMetrics);
  return { ...layout,
    width: Math.max(layout.width, Math.ceil(layout.legend.x + extent.right + layout.padding.right)),
    height: Math.max(layout.height, Math.ceil(layout.legend.y + extent.bottom + layout.padding.bottom)) };
}

// The parent Canvas is inferred. Retain the explicit child snapshots, then fit
// the concrete promoted guide instead of adding a second child-margin lane.
export function resolvePromotedFacetLegendLayout(program, {
  layout, plot, plots, title, preparedHeaders, prepared
}) {
  if (prepared?.mode === "authored") return resolveAuthoredFacetLegendLayout(program, { layout, plot, title, prepared,
    guides: retainedGuideBounds(program, layout, plots, preparedHeaders) });
  if (prepared?.mode === "legacyCategorical") return { plot, layout: holdingLegacyLegend(program, layout, prepared) };
  if (prepared?.mode !== "promoted") return { layout, plot };
  const group = prepared.occupiedGroup;
  if (group?.placement.at !== undefined ||
      PLOT_LEGEND_POSITIONS.includes(group?.placement.position)) return { layout, plot };
  const position = prepared.reservation.position;
  const align = prepared.reservation.align;
  const configs = prepared.kinds.map(kind => prepared.source.guideConfigs.legend[kind]);
  const offset = prepared.reservation.gap;
  const inferred = group === undefined
    ? configs.every(config => config.inferredOffset === true)
    : group.inferredOffset === true;
  const alongOffset = group?.placement.alongOffset ?? 0;
  let occupied = placedBounds(prepared.bounds, plot, position, align, offset, alongOffset);
  const guides = retainedGuideBounds(program, layout, plots, preparedHeaders);
  // Omitted offsets clear the actual retained guide lane. An explicit offset
  // is kept where no retained guide stands and is the least distance where
  // one does; an exact layout refuses the collision instead.
  const laneDistances = guides.map(guide => position === "right" ? guide.right - (plot.x + plot.width)
    : position === "left" ? plot.x - guide.left
    : position === "top" ? plot.y - guide.top
    : guide.bottom - (plot.y + plot.height));
  if (inferred) {
    occupied = placedBounds(prepared.bounds, plot, position, align,
      Math.max(offset, ...laneDistances.map(distance => distance + offset)), alongOffset);
  } else if (!prepared.kinds.every(kind => program.context.compositionCollectedLegends?.includes(kind))) {
    const clear = clearLegendOffset(offset, laneDistances, guides,
      distance => [placedBounds(prepared.bounds, plot, position, align, distance, alongOffset)]);
    if (clear > offset && asksStrictLayout(program)) throw legendCollision("Facet shared legend overlaps retained axes or headers.", offset, clear);
    occupied = placedBounds(prepared.bounds, plot, position, align, clear, alongOffset);
  }
  const dx = Math.max(0, layout.padding.left - occupied.left);
  const dy = Math.max(0, title.height + layout.padding.top - occupied.top);
  const children = layout.children.map(cell => ({ ...cell, x: cell.x + dx, y: cell.y + dy }));
  const nextPlot = { ...plot, x: plot.x + dx, y: plot.y + dy };
  occupied = translated(occupied, dx, dy);
  return {
    plot: nextPlot,
    layout: { ...layout, children,
      width: Math.ceil(Math.max(layout.width + dx, occupied.right + layout.padding.right)),
      height: Math.ceil(Math.max(layout.height + dy, occupied.bottom + layout.padding.bottom)),
      legend: { position, x: occupied.left, y: occupied.top,
        width: occupied.right - occupied.left, height: occupied.bottom - occupied.top,
        translation: { x: occupied.left - prepared.bounds.left, y: occupied.top - prepared.bounds.top } }
    }
  };
}
