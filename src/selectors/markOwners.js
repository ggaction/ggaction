const hasLayerId = (program, id) => program.semanticSpec.layers.some(layer => layer.id === id);

export function ownedChildren(program, id) {
  const config = program.markConfigs[id] ?? {};
  return [
    config.errorBar?.lowerCapId,
    config.errorBar?.upperCapId,
    config.errorBand?.lowerBoundaryId,
    config.errorBand?.upperBoundaryId,
    config.regression?.bandId,
    config.regression?.lineId,
    config.boxPlot?.whiskerId,
    config.boxPlot?.medianId,
    config.boxPlot?.outlierId,
    config.gradientPlot?.centerId,
    config.intervalPlot?.intervalId,
    config.endpointPlot?.roles?.stemId,
    config.endpointPlot?.roles?.startId,
    config.endpointPlot?.roles?.connectorId,
    ...(config.raincloudPlot?.ownedChildIds ?? [])
  ].concat(
    program.semanticSpec.layers
      .filter(layer => layer.source === id)
      .map(layer => layer.id)
  ).concat(
    program.semanticSpec.layers
      .filter(layer =>
        program.markConfigs[layer.id]?.statisticalReference?.source === id
      )
      .map(layer => layer.id)
  ).filter(child => child !== undefined && child !== id && hasLayerId(program, child));
}

// Children first, then the owner: the order removal and replacement both need.
export function ownedClosure(program, root) {
  const result = [];
  const visit = id => {
    for (const child of ownedChildren(program, id)) visit(child);
    if (!result.includes(id)) result.push(id);
  };
  visit(root);
  return result;
}

export function ownership(program) {
  const ownerByChild = new Map();
  for (const layer of program.semanticSpec.layers) {
    for (const child of ownedChildren(program, layer.id)) {
      if (program.markConfigs[child]?.statisticalReference !== undefined) {
        continue;
      }
      ownerByChild.set(child, layer.id);
    }
  }
  return ownerByChild;
}


/** The action that changes mark `id`: its plot's editor when a plot action made it, else its mark type's. */
export function markEditAction(program, id) {
  if (program.materializationConfigs.plots?.[plotOwner(program, id)] !== undefined) return "editPlot";
  const type = program.semanticSpec.layers.find(layer => layer.id === id)?.mark?.type;
  const name = typeof type === "string" ? `edit${type[0].toUpperCase()}${type.slice(1)}Mark` : undefined;
  return typeof program[name] === "function" ? name : undefined;
}

/** The mark that owns the plot `id` is part of: `id` itself when nothing owns it. */
export function plotOwner(program, id) {
  const owners = ownership(program);
  const seen = new Set();
  let root = id;
  while (owners.has(root) && !seen.has(root)) { seen.add(root); root = owners.get(root); }
  return root;
}

// The axis a mark draws a range along: the one it has a field at both ends of.
function rangeAxis(layer) {
  const axes = ["x", "y"].filter(axis =>
    typeof layer.encoding?.[axis]?.field === "string" && typeof layer.encoding?.[`${axis}2`]?.field === "string");
  return axes.length === 1 ? axes[0] : undefined;
}

/**
 * The mark a plot's labels are read from when their author names neither a
 * mark nor a content. A plot that draws a range per category (a box, a
 * gradient band, the summary inside a raincloud) stands for the quantity at
 * its centre: the one point or rule among its marks that draws a single
 * quantity on the same data and is not an end of any range. Every other plot
 * is labelled at the mark that owns it.
 */
export function plotLabelAnchor(program, id) {
  const root = plotOwner(program, id);
  const members = ownedClosure(program, root)
    .map(member => program.semanticSpec.layers.find(layer => layer.id === member))
    .filter(layer => layer !== undefined && layer.mark?.type !== "text");
  const ranges = members.filter(layer => rangeAxis(layer) !== undefined);
  if (ranges.length === 0) return root;
  const axis = rangeAxis(ranges[0]);
  const ends = new Set(ranges.flatMap(layer => [layer.encoding[axis]?.field, layer.encoding[`${axis}2`]?.field]));
  const data = new Set(ranges.map(layer => layer.data));
  const centres = members.filter(layer =>
    ["rule", "point"].includes(layer.mark?.type) && data.has(layer.data) && rangeAxis(layer) === undefined &&
    typeof layer.encoding?.[axis]?.field === "string" && !ends.has(layer.encoding[axis].field));
  return centres.length === 1 ? centres[0].id : root;
}
