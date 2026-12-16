import { annotateError } from "../core/diagnostics.js";


export function findDataset(program, id) {
  return program.semanticSpec.datasets.find(dataset => dataset.id === id);
}


// How a field is shown: the `title` and `format` its data declared. A field a
// derived dataset passes through unchanged is the field of its source; a field
// a transform computes (a sum, a density) is a new field with its own name.
export function fieldDisplay(program, data, field) {
  const seen = new Set();
  let dataset = typeof data === "string" ? findDataset(program, data) : data;
  while (dataset !== undefined && !seen.has(dataset.id)) {
    seen.add(dataset.id);
    const declared = dataset.schema?.fields?.find(candidate => candidate.name === field);
    if (declared?.title !== undefined || declared?.format !== undefined) {
      return { ...(declared.title === undefined ? {} : { title: declared.title }), ...(declared.format === undefined ? {} : { format: declared.format }) };
    }
    if (declared?.lineage !== undefined || typeof dataset.source !== "string") return {};
    dataset = findDataset(program, dataset.source);
  }
  return {};
}

/** The title a field is shown with: its declared title, or its name. */
export function fieldTitle(program, data, field) {
  return field === undefined ? undefined : fieldDisplay(program, data, field).title ?? field;
}

/** Labels whose format is not authored take the format the field's data declared; others are unchanged. */
export function shownLabels(program, data, field, labels) {
  const format = labels?.format;
  if (format !== undefined && format !== "auto") return labels;
  const declared = field === undefined ? undefined : fieldDisplay(program, data, field).format;
  return declared === undefined ? labels : { ...labels, format: declared };
}

/** The format the fields drawn on a scale declared, when they declare one and the same. */
export function scaleFieldFormat(program, scaleId) {
  const formats = new Set();
  for (const layer of program.semanticSpec.layers) {
    for (const encoding of Object.values(layer.encoding ?? {})) {
      if (encoding?.scale !== scaleId || typeof encoding.field !== "string" || encoding.aggregate === "count") continue;
      formats.add(fieldDisplay(program, layer.data, encoding.field).format);
    }
  }
  return formats.size === 1 ? [...formats][0] : undefined;
}

function hasColumn(dataset, field) {
  const schema = dataset.schema;
  if (schema?.completeness === "known" && Array.isArray(schema.fields)) {
    return schema.fields.some(candidate => candidate.name === field);
  }
  return dataset.values?.some(row => row !== null && typeof row === "object" && Object.hasOwn(row, field)) ?? false;
}

// A mark may display a derived view of its observations: a final-item filter,
// or the one-row-per-category summary a chart facade owns. A rule that ranks
// by an observation field, or counts observations, keeps reading the nearest
// input that still carries them; a rule that names a displayed field ranks the
// displayed rows. Callers limit the result to the categories the mark shows.
const SUMMARIZED_ROWS = new Set(["markFilter", "summary", "boxSummary", "boxOutlier", "density", "ecdf"]);

// The dataset whose rows a statistical summary, or a chain of them, was computed from.
export function observationDataset(program, dataset) {
  let current = dataset;
  while (current?.source !== undefined && SUMMARIZED_ROWS.has(current.transform?.[0]?.type)) {
    current = resolveDatasetReference(program, current.source);
  }
  return current;
}

export function categoryOrderDataset(program, layer, dataset, order) {
  if (order.by === undefined || order.by === "category") return dataset;
  const field = order.by === "count" ? undefined : order.by.field;
  const ownedSummary = program.markConfigs[layer.id]?.endpointPlot?.summary
    ? program.markConfigs[layer.id].endpointPlot.data : undefined;
  let current = dataset;
  while (current.source !== undefined) {
    const type = current.transform?.[0]?.type;
    // A statistical summary (dot, box, violin, ECDF) stands for the rows it
    // was computed from: the order is summarized from those observations.
    const observations = field === undefined
      ? !SUMMARIZED_ROWS.has(type) && current.id !== ownedSummary
      : hasColumn(current, field);
    if (observations) break;
    if (!SUMMARIZED_ROWS.has(type)) break;
    current = resolveDatasetReference(program, current.source);
  }
  return current;
}

const isOriginalDataset = dataset => dataset.source === undefined && Array.isArray(dataset.values);

// A source keeps one logical identity through its revisions. A request names
// the data, not a snapshot of it: an earlier revision stands for the latest.
export function currentSourceRevision(program, dataset) {
  let latest = dataset;
  if (dataset.logicalId === undefined) return latest;
  for (const candidate of program.semanticSpec.datasets) {
    if (isOriginalDataset(candidate) && candidate.logicalId === dataset.logicalId && candidate.revision > latest.revision) latest = candidate;
  }
  return latest;
}

export function firstSourceRevision(program, dataset) {
  if (dataset.logicalId === undefined) return dataset;
  return program.semanticSpec.datasets.find(candidate =>
    isOriginalDataset(candidate) && candidate.logicalId === dataset.logicalId && candidate.revision === 0) ?? dataset;
}

// The ids of the original datasets the chart is drawn from: the ones its marks
// read, directly or through derived data, or failing any mark every source
// there is. Each is named by its current revision.
export function chartSourceDatasets(program) {
  const datasets = new Map(program.semanticSpec.datasets.map(dataset => [dataset.id, dataset]));
  const read = new Set();
  for (const layer of program.semanticSpec.layers) {
    let current = datasets.get(layer.data);
    const seen = new Set();
    while (current !== undefined && !seen.has(current.id)) {
      seen.add(current.id);
      if (current.source === undefined) {
        if (isOriginalDataset(current)) read.add(currentSourceRevision(program, current).id);
        break;
      }
      current = datasets.get(current.source);
    }
  }
  if (read.size > 0) return [...read];
  return [...new Set(program.semanticSpec.datasets.filter(isOriginalDataset)
    .map(dataset => currentSourceRevision(program, dataset).id))];
}

function currentOwnerMatches(program, id) {
  const families = program.materializationConfigs.data ?? {};
  return Object.entries(families).flatMap(([family, owners]) =>
    Object.entries(owners ?? {}).flatMap(([owner, config]) =>
      owner === id && typeof config?.current === "string"
        ? [{ family, owner, current: config.current }]
        : []
    )
  );
}

// A derived dataset keeps one logical name, its owner's, through its
// revisions; each revision is a physical dataset named after it. State a later
// call reads (the current data, inspection, refusals) names data by the
// owner, and a reader of that state resolves the owner to its current revision.
function ownerRevisionRecords(program) {
  return Object.values(program?.materializationConfigs?.data ?? {}).flatMap(owners =>
    Object.entries(owners ?? {}).filter(([, config]) => typeof config?.current === "string"));
}

/** The name a request gives the dataset `id`: its owner when `id` is that owner's current revision. */
export function datasetName(program, id) {
  if (typeof id !== "string") return id;
  const owned = ownerRevisionRecords(program).find(([owner, config]) => config.current === id && owner !== id);
  return owned === undefined ? id : owned[0];
}

/** The dataset the current data names now: an owner's current revision. */
export function currentDataId(program) {
  const id = program?.context?.currentData;
  if (typeof id !== "string") return id;
  const matches = ownerRevisionRecords(program).filter(([owner]) => owner === id);
  return matches.length === 1 ? matches[0][1].current : id;
}

export function hasDatasetOwner(program, id) {
  return currentOwnerMatches(program, id).length > 0;
}

// A logical owner keeps its name when its original snapshot is retired.
// A batch planner may supply the same occupied namespace and pending IDs.
export function nextGeneratedDatasetId(program, base, { numbered = false, occupied, reserved, start = 1 } = {}) {
  let index = start;
  let id = numbered ? base + index : base;
  while (reserved?.has(id) ||
    (occupied ? occupied.has(id) : hasDataset(program, id) || hasDatasetOwner(program, id))) {
    index += 1;
    id = base + index;
  }
  return id;
}

const escaped = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The id of the next revision of dataset `current`: `${base}${role}Revision${n}`.
 * A revision of a revision is named after the same base with the next number,
 * never after the revision's own name, so ids do not grow with each revision.
 * `base` is the stable name when the caller knows one (a logical owner);
 * otherwise it is read back from `current` as one of `roles` named it.
 */
// One rule names every revision and reads it back. A name that already ends
// in a role word ("mSummaryData", "fFilteredData") is numbered as it is
// ("mSummaryDataRevision1"); any other name takes the role first
// ("fFilteredDataRevision1"). A role is never written twice.
const endsWithRole = (name, roles) => roles.some(role => name.endsWith(role) && name !== role);

/** The name a revision id numbers and its number (0 for a name that is no revision). */
export function revisionIdParts(id, roles) {
  const match = /^(.+)Revision(\d+)$/u.exec(id);
  return match !== null && endsWithRole(match[1], roles) ? { name: match[1], number: Number(match[2]) } : { name: id, number: 0 };
}

/** The name an owner's revisions in this role number. */
export function revisionStem(owner, role, roles = []) {
  return endsWithRole(owner, [...new Set([role, ...roles])]) ? owner : `${owner}${role}`;
}

export function nextRevisionDatasetId(program, current, role, { base, roles = [], reserved, occupied } = {}) {
  const all = [...new Set([role, ...roles])];
  const { name, number } = revisionIdParts(current, all);
  const stem = base !== undefined ? revisionStem(base, role, all) : endsWithRole(name, all) ? name : `${name}${role}`;
  return nextGeneratedDatasetId(program, `${stem}Revision`, { numbered: true, reserved, occupied, start: name === stem ? number + 1 : 1 });
}

export function resolveDatasetReference(program, id, label = "Dataset") {
  const matches = currentOwnerMatches(program, id);
  if (matches.length > 1) {
    throw annotateError(new Error(`${label} logical owner "${id}" is ambiguous.`), { code: "ambiguous-resource", resourceId: id, candidates: matches.map(match => match.current) });
  }
  const resolved = matches.length === 1 ? matches[0].current : id;
  const dataset = findDataset(program, resolved);
  if (dataset === undefined) {
    const kind = label.toLowerCase().includes("source")
      ? "source dataset"
      : "dataset";
    throw missingDataset(program, id, `Unknown ${kind} "${id}" does not exist.`);
  }
  return dataset;
}

// The datasets a request can name, as the author named them.
function datasetCandidates(program) {
  return [...new Set((program.semanticSpec?.datasets ?? []).map(dataset => datasetName(program, dataset.id)))];
}

export function hasDataset(program, id) {
  return findDataset(program, id) !== undefined;
}

// The active final-item filter is identified by its canonical derived dataset.
export function findMarkFilterDataset(program, layer) {
  const dataset = findDataset(program, layer.data), transform = dataset?.transform?.[0];
  return dataset?.source !== undefined && transform?.type === "markFilter" && transform.target === layer.id ? dataset : undefined;
}

export function findMarkVisibilityDataset(program, layer) {
  const dataset = findMarkFilterDataset(program, layer);
  return dataset?.transform[0].visibility === undefined ? undefined : dataset;
}

// User filtering and visibility are separate, ordered final-item views.
export function findNativeMarkFilterDataset(program, layer) {
  const outer = findMarkFilterDataset(program, layer);
  return outer?.transform[0].visibility === undefined ? outer
    : findMarkFilterDataset(program, { ...layer, data: outer.source });
}

// Authored category order validates against the original filter source while
// realized domains project onto the current view. Reject malformed cycles.
export function unfilteredMarkDataset(program, layer) {
  const seen = new Set();
  let current = layer, dataset = findDataset(program, layer.data);
  while (findMarkFilterDataset(program, current)) {
    if (seen.has(dataset.id)) throw new Error("Cyclic mark-filter source.");
    seen.add(dataset.id);
    dataset = requireDataset(program, dataset.source);
    current = { ...layer, data: dataset.id };
  }
  // A filter beneath the mark's own summary: the rows under it are the plot's.
  const below = SUMMARIZED_ROWS.has(dataset.transform?.[0]?.type) ? findDataset(program, dataset.source) : undefined;
  const filter = below?.transform?.[0];
  return filter?.type === "markFilter" && filter.target === layer.id && below.source !== undefined
    ? requireDataset(program, below.source) : dataset;
}

export function isEmptyMarkFilteredView(program, layer) {
  return findMarkFilterDataset(program, layer)?.values?.length === 0;
}

export function findDatasetConsumer(program, source) {
  return program.semanticSpec.datasets.find(dataset => dataset.source === source);
}

// A dataset a request names that the chart does not have: the datasets it
// has are the ones to name instead.
export function missingDataset(program, id, message = `Dataset "${id}" does not exist.`) {
  // Named as the author named them (a revised dataset by its first name).
  const candidates = datasetCandidates(program).filter(name => typeof name === "string" && !name.startsWith("__"));
  return annotateError(new Error(message + (candidates.length === 0 ? "" : ` This chart has ${candidates.map(name => `"${name}"`).join(", ")}.`)), {
    code: "missing-resource", reason: "missing-resource", resourceId: id, candidates
  });
}

export function requireDataset(program, id, label = `Dataset "${id}"`) {
  const dataset = findDataset(program, id);
  if (dataset === undefined) throw missingDataset(program, id, `${label} does not exist.`);
  return dataset;
}

export function requireMaterializedDataset(program, id) {
  const dataset = resolveDatasetReference(program, id, "Dataset");
  if (dataset === undefined) throw missingDataset(program, id, `Unknown dataset "${id}".`);
  if (!Array.isArray(dataset.values)) {
    throw annotateError(new Error(
      `Dataset "${id}" requires materialized values. ` +
      "createDerivedData stores a definition only; use the corresponding " +
      "value-producing data action before creating a chart or mark."
    ), { code: "incompatible-resource", resourceId: id });
  }
  return dataset;
}

export function resolveMaterializedDataset(program, requested, label = "Data") {
  const id = requested ?? currentDataId(program);
  if (id !== undefined) return requireMaterializedDataset(program, id);
  const candidates = program.semanticSpec.datasets.filter(dataset => Array.isArray(dataset.values));
  if (candidates.length !== 1) throw annotateError(new Error(`${label} must be explicit unless one materialized dataset exists.`), {
    code: candidates.length ? "ambiguous-resource" : "missing-resource"
  });
  return candidates[0];
}
