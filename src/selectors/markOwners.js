import { currentDataId } from "./datasets.js";
import { hasAction } from "./programActions.js";
const hasLayerId = (program, id) => program.semanticSpec.layers.some(layer => layer.id === id);

// The parts a mark's config says it made for itself, each under the word its
// config names it by (`stemId` is the stem). One table: ownership, removal and
// inspection all read it.
const CONFIG_PARTS = Object.freeze([
  ["errorBar", "lowerCapId"], ["errorBar", "upperCapId"],
  ["errorBand", "lowerBoundaryId"], ["errorBand", "upperBoundaryId"],
  ["regression", "bandId", "regressionBand"], ["regression", "lineId", "regressionLine"],
  ["boxPlot", "whiskerId"], ["boxPlot", "medianId"], ["boxPlot", "outlierId"],
  ["gradientPlot", "centerId"], ["intervalPlot", "intervalId"],
  ["endpointPlot", "roles.stemId"], ["endpointPlot", "roles.startId"], ["endpointPlot", "roles.connectorId"]
]);

/**
 * The marks mark `id` owns, each with the role word it plays: the parts its
 * config names, the marks drawn from it (`labels` for text, else the mark
 * type) and the statistical references read from it (`reference`).
 */
export function ownedParts(program, id) {
  const config = program.markConfigs[id] ?? {};
  const parts = [];
  for (const [kind, path, word] of CONFIG_PARTS) {
    const child = path.split(".").reduce((value, key) => value?.[key], config[kind]);
    if (child !== undefined) parts.push({ role: word ?? path.split(".").at(-1).replace(/Id$/, ""), id: child });
  }
  const typeOf = child => program.semanticSpec.layers.find(layer => layer.id === child)?.mark?.type;
  for (const child of config.raincloudPlot?.ownedChildIds ?? []) parts.push({ role: typeOf(child) ?? "part", id: child });
  for (const layer of program.semanticSpec.layers) {
    if (layer.source === id) parts.push({ role: layer.mark?.type === "text" ? "labels" : layer.mark?.type ?? "part", id: layer.id });
  }
  for (const layer of program.semanticSpec.layers) {
    if (program.markConfigs[layer.id]?.statisticalReference?.source === id) parts.push({ role: "reference", id: layer.id });
  }
  const seen = new Set();
  return parts.filter(part => part.id !== id && !seen.has(part.id) && seen.add(part.id) && hasLayerId(program, part.id));
}

/**
 * The record that made part `id`: the mark whose config names it and the
 * config entry that does (`["pts", "regression"]` for a regression's band).
 */
export function partRecord(program, id) {
  for (const [owner, config] of Object.entries(program.markConfigs ?? {})) {
    for (const [kind, path] of CONFIG_PARTS) {
      if (path.split(".").reduce((value, key) => value?.[key], config?.[kind]) === id) return [owner, kind];
    }
  }
  return undefined;
}

export function ownedChildren(program, id) {
  return ownedParts(program, id).map(part => part.id);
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


/**
 * The action that changes mark `id`, called with `target: id`: the plot's
 * editor when a plot action made it, an annotation's editor, else its mark
 * type's. A part a plot made for itself (its labels, a stem) is changed by
 * its own mark editor: the plot's editor takes the plot's options. Only an
 * action the program has is named.
 */
// Whether editPlot reads the mark `id` as a plot: the plot domain registers
// the reader (selectors import no actions), so a mark built with encoders that
// editPlot revises is named with editPlot, as a recorded plot is.
let plotReader;
export function registerPlotReader(reader) {
  if (typeof reader !== "function") throw new TypeError("A plot reader must be a function.");
  plotReader = reader;
}

export function markEditAction(program, id) {
  const has = name => hasAction(program, name) ? name : undefined;
  const layer = program.semanticSpec.layers.find(candidate => candidate.id === id);
  if (layer?.annotationAnchor !== undefined && has("editAnnotation")) return "editAnnotation";
  const root = plotOwner(program, id);
  const part = root !== id && layer?.source !== undefined;
  if (!part && has("editPlot") && (program.materializationConfigs?.plots?.[root] !== undefined ||
    (root === id && plotReader?.(program, root) !== undefined))) return "editPlot";
  const type = layer?.mark?.type;
  return typeof type === "string" ? has(`edit${type[0].toUpperCase()}${type.slice(1)}Mark`) : undefined;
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

const datasetById = (program, id) => program.semanticSpec.datasets.find(dataset => dataset.id === id);

/**
 * The datasets a chart action derived for mark `id` alone: the ones its config
 * names (a box summary, a regression fit, a statistical reference), its
 * final-item filter and, for a recorded plot, every dataset its creator derived
 * between its source and its marks (counted at creation, so a data revision
 * cannot hide them). `leaves` are the complete-case chains and owned lists,
 * released after the rest.
 */
export function markOwnedDatasets(program, id) {
  const layer = program.semanticSpec.layers.find(candidate => candidate.id === id);
  const config = program.markConfigs[id] ?? {};
  const derived = [
    config.errorBar?.data,
    config.errorBand?.data,
    config.regression?.dataId,
    config.boxPlot?.summaryId,
    config.boxPlot?.outlierDataId,
    config.gradientPlot?.profileId,
    config.violinPlot?.materialized === true ? layer?.data : undefined,
    config.ecdfPlot?.data,
    // An unsummarized endpoint plot draws its source itself: that is the author's.
    config.endpointPlot?.data === config.endpointPlot?.source ? undefined : config.endpointPlot?.data,
    program.materializationConfigs.plots?.[id]?.summaryId,
    config.statisticalReference?.dataId
  ].filter(candidate => candidate !== undefined);
  const dataset = datasetById(program, layer?.data);
  if (dataset?.transform?.[0]?.type === "markFilter") derived.push(dataset.id);
  let remaining = program.materializationConfigs.plots?.[id]?.depth ?? 0;
  const seen = new Set();
  for (let current = dataset; current !== undefined && remaining > 0 && !seen.has(current.id);
    current = datasetById(program, current.source)) {
    seen.add(current.id);
    if (current.transform?.[0]?.type === "markFilter") continue;
    derived.push(current.id);
    remaining -= 1;
  }
  // A filter beneath the mark's own summary, released after the summary.
  if (config.markFilter?.selectors !== undefined) derived.push(config.markFilter.dataset);
  const leaves = [
    ...(config.alignedPositionData ?? []),
    ...(config.raincloudPlot?.ownedData ?? config.endpointPlot?.ownedData ?? []),
    ...[...(config.radarPlot?.ownedData ?? [])].reverse()
  ];
  return { derived, leaves };
}

/**
 * Every dataset a chart action derived for its marks, with the plot that owns
 * it. The author named none of them, so no data action edits or removes them
 * and no later request reads one as "the current data": the owner's editor
 * changes them.
 */
export function chartOwnedDatasets(program) {
  const owners = new Map();
  for (const layer of program.semanticSpec.layers) {
    const { derived, leaves } = markOwnedDatasets(program, layer.id);
    for (const id of [...derived, ...leaves]) if (!owners.has(id)) owners.set(id, plotOwner(program, layer.id));
  }
  return owners;
}

/** The dataset an author's data `id` stands for: itself, or the first one above it no chart action owns. */
export function authoredDataset(program, id) {
  const owned = chartOwnedDatasets(program);
  const seen = new Set();
  let current = id;
  while (owned.has(current) && !seen.has(current)) {
    seen.add(current);
    current = datasetById(program, current)?.source;
  }
  return current;
}

/** The author's datasets a request without `data` could read: every dataset no chart action made for its own marks. */
export function authoredDatasets(program) {
  const owned = chartOwnedDatasets(program);
  return program.semanticSpec.datasets.filter(dataset => !owned.has(dataset.id)).map(dataset => dataset.id);
}

/** The data stated last, read as the author's dataset it stands for. */
export function currentAuthoredData(program) {
  const current = currentDataId(program);
  return current === undefined ? undefined : authoredDataset(program, current);
}

/**
 * What already holds the role a create action's default id names: the mark
 * with that id, else the one mark of the same role (`sameRole`), with the
 * action that changes it; `candidates` when several hold it.
 */
export function defaultIdHolder(program, defaultId, sameRole = []) {
  const ids = sameRole.map(layer => layer.id);
  const existing = program.semanticSpec.layers.some(layer => layer.id === defaultId) ? defaultId
    : ids.length === 1 ? ids[0] : undefined;
  return {
    ...(existing === undefined ? {} : { existing, use: markEditAction(program, existing) }),
    ...(existing === undefined && ids.length > 1 ? { candidates: ids } : {})
  };
}

/**
 * The call that changes the dataset `id` names: the editor of the plot that
 * owns it, `editDerivedData` for a derived dataset, `reviseData` for a source
 * (named by its first revision). Only an action the program has is named.
 */
export function datasetEditor(program, id) {
  const owner = chartOwnedDatasets(program).get(id);
  const dataset = datasetById(program, id);
  const source = dataset === undefined || dataset.source !== undefined ? undefined
    : program.semanticSpec.datasets.find(candidate => dataset.logicalId !== undefined &&
      candidate.source === undefined && candidate.logicalId === dataset.logicalId && candidate.revision === 0)?.id ?? id;
  const [use, call, address] = owner !== undefined
    ? [markEditAction(program, owner), `({ target: "${owner}", ... })`, { target: owner }]
    : dataset === undefined ? []
    : dataset.source !== undefined ? ["editDerivedData", `({ target: "${id}", definition })`, { target: id }]
    : ["reviseData", `({ source: "${source}", ... })`, { source }];
  return use === undefined || !hasAction(program, use) ? {}
    : { use, call: `${use}${call}`, address, ...(owner === undefined ? {} : { target: owner }) };
}

