import { currentDataId } from "../../selectors/datasets.js";
import { annotateError } from "../../core/diagnostics.js";
import { retainedHistogramBoundaries, restoreHistogramBin, preserveHistogramBin, histogramBin } from "./filterGeometry.js";
import { findNativeMarkFilterDataset, findMarkVisibilityDataset, isEmptyMarkFilteredView, observationDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import { ownedClosure, plotOwner, chartOwnedDatasets } from "../../selectors/markOwners.js";
import { findTransformPolicy } from "../../grammar/transforms.js";
import { reviseDerivedData } from "./edit.js";
import { preserveMarkVisibility } from "./visibility.js";
import { MARK_SELECTOR_KEYS } from "../../grammar/markSelection.js";
import { FILTER_CONDITION_WORDS, SELECTOR_CONDITION_WORDS, filterConditionWords, selectorConditionWords } from "../../grammar/conditionWords.js";
import { resolveFilterEnvironment } from "../../materialization/expressionInputs.js";
import { activeGraphFilter } from "../../selectors/graphFilters.js";
import { isSourceOwnedText } from "../../grammar/text.js";
import { markFilterSourceIndices } from "../../materialization/selection/rows.js";
import { assertIndependentOverlayGeometry } from "../../grammar/overlay.js";
import { findRaincloudParent, raincloudOwnedBy } from "../../selectors/raincloud.js";
import { filterRaincloud, materializeRaincloudFilter, removeRaincloudFilter } from "./raincloudFilter.js";
import { closedAction } from "../../core/action.js";
import { validateUserId } from "../../core/identifiers.js";

import { withPreviewDatasetValues } from
  "../primitives/semanticAction.js";
import {
  deriveFilteredRows,
  normalizeFilterTransform
} from "../../grammar/filter.js";
import {
  deriveMarkFilteredRows,
  deriveObservationRows,
  markFilterSelectors,
  normalizeMarkFilterTransform,
  restateMarkFilter
} from "../../grammar/markFilter.js";
import { itemsCarry, resolveMarkFilterSelection, resolveMarkVisibilitySelection } from "../../materialization/selection/filter.js";
import { synchronizeBoxFilter } from "../boxPlots/components.js";
import { synchronizeEndpointFilter } from "./filterCompanions.js";
import { findSelectionPolicy } from
  "../../materialization/selection/policies/index.js";
import {
  applyLayerDataRematerialization,
  applyLayerEmptyDataView
} from "../../materialization/dependencies.js";
import {
  nextGeneratedDatasetId,
  findDataset,
  resolveDatasetReference,
  requireLayer,
  resolveEligibleLayer
} from "../../selectors/index.js";
import { MATERIALIZE_OPTIONS, requireDerivedDataset } from "./shared.js";
import {
  assertFieldsAvailable,
  deriveTransformSchema,
  transformInputFields
} from "../../grammar/datasetSchema.js";

// Conditions are read in the one vocabulary of conditionWords.js: a row
// filter takes selector words, and a mark filter takes row-filter words.
const OPTIONS = Object.freeze([
  "id", "source", "target", "field", "oneOf", "noneOf", "predicate", "range", "nulls", "where", ...SELECTOR_CONDITION_WORDS
]);
const MARK_OPTIONS = Object.freeze(["target", "mode", "recompute", ...MARK_SELECTOR_KEYS, ...FILTER_CONDITION_WORDS]);
const REMOVE_MARK_FILTER_OPTIONS = Object.freeze(["target"]);
const EMPTY_MARK_OPTIONS = Object.freeze(["id"]);


export const materializeFilteredData = /* @__PURE__ */ closedAction(
  { op: "materializeFilteredData", description: "Materialize one filtered derived dataset." }, MATERIALIZE_OPTIONS,
  function (args = {}) {
    const { id, source, transform } = requireDerivedDataset(
      this,
      args.id,
      "filter"
    );
    assertFieldsAvailable(source.schema, transformInputFields(transform), {
      data: source.id,
      operation: "materializeFilteredData"
    });
    const values = deriveFilteredRows(source.values, transform, resolveFilterEnvironment(this, source, transform));
    const schema = deriveTransformSchema(source.schema, transform, values, {
      sourceId: source.id,
      ownerId: id
    });
    return this.editSemantic({ property: `dataset[${id}].values`, value: values });
  }
);

export const filterData = /* @__PURE__ */ closedAction(
  { op: "filterData", description: "Create a named dataset from one field filter." }, OPTIONS,
  function (args = {}) {
    args = filterConditionWords(args);
    const { target: _target, ...transformArgs } = args;
    const requestedSource = validateUserId(
      args.source ?? currentDataId(this),
      "Source dataset id"
    );
    const source = resolveDatasetReference(
      this,
      requestedSource,
      "Filter source dataset"
    ).id;
    // A filter needs no name of its own: it is named from the rows it keeps.
    const id = args.id === undefined ? nextGeneratedDatasetId(this, `${source}Filtered`) : validateUserId(args.id, "Filtered dataset id");
    // A condition reads one column: without `field` the refusal names them.
    if (transformArgs.where === undefined && (typeof transformArgs.field !== "string" || transformArgs.field.length === 0) &&
      ["oneOf", "noneOf", "predicate", "range"].some(key => Object.hasOwn(transformArgs, key))) {
      const rows = findDataset(this, source)?.values ?? [];
      const columns = [...new Set(rows.flatMap(row => row !== null && typeof row === "object" ? Object.keys(row) : []))];
      throw annotateError(new Error(`Filter field must be a non-empty field string: the field its condition reads; "${source}" has ${columns.map(name => `"${name}"`).join(", ")}.`),
        { code: "invalid-value", reason: "bad-value", optionPath: "field", candidates: columns });
    }
    const transform = normalizeFilterTransform(transformArgs);
    let next = this
      .createDerivedData({
        id,
        source,
        transform: [transform]
      })
      .materializeFilteredData({ id });
    if (this.actionStack.length !== 1) return next;
    next = next._withMaterializationConfig(["data", "filter", id], { current: id });
    // A filtered dataset is also how a subset is made for labels or a layer,
    // so it filters what a plot draws only when the plot is named: `target`
    // is drawn from the filtered rows (editPlot({ data }) as one step).
    if (args.target === undefined) return next;
    const readers = sourceReaders(this, source);
    if (!readers.includes(args.target)) {
      throw annotateError(new Error(`filterData target "${args.target}" is not a plot drawn from "${source}".`),
        { code: "missing-resource", reason: "missing-resource", optionPath: "target", candidates: readers });
    }
    return next.editPlot({ target: args.target, data: id })._withContext({ currentData: id });
  }
);

// The plots whose marks are drawn from `source`: directly, or through rows
// the plot derived for itself (a summary, a profile, a density).
function sourceReaders(program, source) {
  const owned = chartOwnedDatasets(program), owners = new Set();
  for (const layer of program.semanticSpec.layers) {
    const seen = new Set();
    for (let id = layer.data; typeof id === "string" && !seen.has(id); id = findDataset(program, id)?.source) {
      seen.add(id);
      if (id === source) { owners.add(plotOwner(program, layer.id)); break; }
      // Rows another author-named dataset keeps are that dataset's to filter.
      if (!owned.has(id)) break;
    }
  }
  return [...owners].filter(owner => program.materializationConfigs.plots?.[owner] !== undefined);
}

export const materializeMarkFilteredData = /* @__PURE__ */ closedAction(
  {
    op: "materializeMarkFilteredData",
    description: "Materialize member rows retained by one final-item mark selection."
  }, MATERIALIZE_OPTIONS,
  function (args = {}) {
    const { id, dataset, source, transform } = requireDerivedDataset(
      this,
      args.id,
      "markFilter"
    );
    const raincloud = findRaincloudParent(this, transform.target);
    if (raincloud !== undefined) return materializeRaincloudFilter(this, { id, source, transform }, raincloud);
    const layer = requireLayer(this, transform.target);
    if (layer.data !== dataset.source) {
      // Beneath the mark's own summary: the summary reads these rows.
      const values = deriveObservationRows(source.values, markFilterSelectors(transform), "removeMarkFilter");
      return this.editSemantic({ property: `dataset[${id}].values`, value: values })
        ._withMaterializationConfig(["rowProvenance", id], { indices: markFilterSourceIndices(source.values, values) })
        ._withMarkConfig(layer.id, { ...this.markConfigs[layer.id], markFilter: { ...this.markConfigs[layer.id]?.markFilter,
          dataset: id, source: dataset.source, empty: values.length === 0 } });
    }
    let preview = this;
    let currentRows = source.values;
    const selectors = transform.visibility === undefined ? markFilterSelectors(transform) : [];
    if (transform.visibility !== undefined) {
      const resolved = resolveMarkVisibilitySelection(preview, transform.target, transform.visibility);
      currentRows = deriveMarkFilteredRows(source.values, resolved.items, resolved.keys, layer);
    }
    for (const [index, selector] of selectors.entries()) {
      const resolved = resolveMarkFilterSelection(
        preview,
        transform.target,
        selector
      );
      currentRows = deriveMarkFilteredRows(
        currentRows,
        resolved.items,
        resolved.keys,
        layer
      );
      if (index < selectors.length - 1) {
        preview = withPreviewDatasetValues(preview, {
          id,
          values: currentRows,
          target: transform.target
        });
        preview = synchronizeEndpointFilter(synchronizeBoxFilter(preview, transform.target, id), transform.target, id);
        preview = currentRows.length === 0
          ? applyLayerEmptyDataView(preview, transform.target)
          : applyLayerDataRematerialization(preview, transform.target);
        currentRows = findDataset(preview, id).values;
      }
    }
    if (selectors.length > 1) {
      preview = withPreviewDatasetValues(preview, {
        id,
        omitValues: true
      });
    }
    let next = preview.editSemantic({
      property: `dataset[${id}].values`,
      value: currentRows
    })._withMaterializationConfig(["rowProvenance", id], { indices: markFilterSourceIndices(source.values, currentRows) });
    if (requireLayer(next, transform.target).data !== id) {
      next = next.editSemantic({
        property: `layer[${transform.target}].data`,
        value: id
      });
    }
    const ownerKey = transform.visibility === undefined ? "markFilter" : "visibilityFilter";
    next = next._withMarkConfig(transform.target, {
      ...next.markConfigs[transform.target],
      [ownerKey]: {
        ...next.markConfigs[transform.target][ownerKey],
        dataset: id, source: dataset.source,
        empty: currentRows.length === 0
      }
    });
    next = synchronizeEndpointFilter(synchronizeBoxFilter(next, transform.target, id), transform.target, id);
    return currentRows.length === 0
      ? next.materializeEmptyMark({ id: transform.target })
      : applyLayerDataRematerialization(next, transform.target);
  }
);

export const materializeEmptyMark = /* @__PURE__ */ closedAction(
  {
    op: "materializeEmptyMark",
    description: "Clear one active empty-filter mark without changing its domains."
  }, EMPTY_MARK_OPTIONS,
  function (args = {}) {
    const id = validateUserId(args.id, "Empty mark id");
    const layer = requireLayer(this, id);
    if (!isEmptyMarkFilteredView(this, layer)) {
      throw new Error(`Mark "${id}" does not own an active empty filter.`);
    }
    return applyLayerEmptyDataView(this, id);
  }
);

function activeMarkFilter(program, layer) {
  const configured = program.markConfigs[layer.id]?.markFilter;
  const beneath = configured?.selectors === undefined ? undefined : findDataset(program, configured.dataset);
  const dataset = findNativeMarkFilterDataset(program, layer) ??
    (beneath?.transform?.[0]?.target === layer.id && beneath.transform[0].type === "markFilter" ? beneath : undefined);
  if (dataset === undefined) return undefined;
  const transform = dataset.transform[0];
  return {
    dataset: dataset.id,
    source: dataset.source,
    beneath: dataset.id !== layer.data,
    selectors: markFilterSelectors(transform),
    ...(configured?.originalBin === undefined
      ? {}
      : { originalBin: configured.originalBin })
  };
}

function withoutMarkFilterConfig(program, id) {
  const config = program.markConfigs[id] ?? {};
  const { markFilter: unused, ...remaining } = config;
  void unused;
  return program._withMarkConfig(id, remaining);
}


// The datasets of a mark and the marks it owns that read `rows` directly: a
// summary, a box plot's outliers, a density.
function rowReaders(program, ownerId, rows) {
  const readers = new Set();
  for (const id of ownedClosure(program, ownerId)) {
    for (let dataset = findDataset(program, findLayer(program, id)?.data); dataset?.source !== undefined;
      dataset = findDataset(program, dataset.source)) if (dataset.source === rows) { readers.add(dataset.id); break; }
  }
  return [...readers];
}

// The mark's own summaries read `to` in place of `from`, recomputed.
function readRows(program, ownerId, from, to) {
  let next = program;
  for (const id of rowReaders(program, ownerId, from)) {
    const dataset = findDataset(next, id), transform = dataset.transform[0];
    next = reviseDerivedData(next, { resolved: { current: id, dataset }, dependents: "recompute", source: to,
      definition: findTransformPolicy(transform.type).replayTransform?.(transform) ?? transform });
  }
  return next;
}

function removeActiveMarkFilter(program, layer, owner) {
  if (owner.beneath) {
    return readRows(withoutMarkFilterConfig(program, layer.id), layer.id, owner.dataset, owner.source)
      .releaseDerivedData({ id: owner.dataset });
  }
  let next = synchronizeEndpointFilter(synchronizeBoxFilter(program, layer.id), layer.id).editSemantic({
    property: `layer[${layer.id}].data`,
    value: owner.source
  });
  if (owner.originalBin !== undefined) {
    next = restoreHistogramBin(next, requireLayer(next, layer.id), owner.originalBin);
  }
  next = withoutMarkFilterConfig(next, layer.id)
    .releaseDerivedData({ id: owner.dataset })
    ._withContext({ currentData: owner.source });
  return applyLayerDataRematerialization(next, layer.id);
}

function sameSelector(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

export const removeMarkFilter = /* @__PURE__ */ closedAction(
  {
    op: "removeMarkFilter",
    description: "Remove one active final-item filter and restore its source."
  }, REMOVE_MARK_FILTER_OPTIONS,
  function (args = {}) {
    const target = args.target === undefined
      ? undefined
      : validateUserId(args.target, "Mark filter target id");
    const raincloud = findRaincloudParent(this, target);
    if (raincloud !== undefined) return removeRaincloudFilter(this, raincloud);
    const layer = resolveEligibleLayer(this, {
      target,
      label: "mark filter",
      predicate: candidate => activeMarkFilter(this, candidate) !== undefined || activeGraphFilter(this, candidate) !== undefined ||
        (target === undefined && raincloudOwnedBy(this, candidate.id)?.sourceFilter !== undefined),
      current: null
    });
    // Named by no target, the filter is the plot's own, as filterMarks set it.
    const implicit = target === undefined ? raincloudOwnedBy(this, layer.id) : undefined;
    if (implicit !== undefined) return removeRaincloudFilter(this, implicit);
    if (findMarkVisibilityDataset(this, layer)) {
      return preserveMarkVisibility(this, layer.id, next => next.removeMarkFilter({ target: layer.id }));
    }
    if (activeGraphFilter(this, layer) !== undefined) return this.restoreGraphPlotView({ target: layer.id });
    return removeActiveMarkFilter(this, layer, activeMarkFilter(this, layer));
  }
);

export const filterMarks = /* @__PURE__ */ closedAction(
  {
    op: "filterMarks",
    description: "Retain selected final mark items through immutable derived data."
  }, MARK_OPTIONS,
  function (args = {}) {
    args = selectorConditionWords(args);
    if (Object.hasOwn(args, "recompute") && typeof args.recompute !== "boolean") throw new TypeError("filterMarks recompute must be boolean.");
    if (args.mode !== undefined && !["replace", "compose"].includes(args.mode)) {
      throw new Error(`Unknown mark filter mode "${args.mode}".`);
    }
    const target = args.target === undefined
      ? undefined
      : validateUserId(args.target, "Filter mark target id");
    const eligible = candidate =>
      (candidate.data !== undefined || candidate.mark?.type === "graph") && (target !== undefined || !isSourceOwnedText(candidate)) &&
      findSelectionPolicy(candidate.mark?.type) !== undefined;
    // A request that names no mark filters the plot the implicit mark belongs
    // to: the whole raincloud, as `target: <raincloud id>` does.
    const raincloud = findRaincloudParent(this, target) ?? (target === undefined
      ? raincloudOwnedBy(this, resolveEligibleLayer(this, { label: "filter mark", predicate: eligible }).id) : undefined);
    if (raincloud !== undefined) {
      if (args.recompute === true) throw new TypeError("filterMarks recompute requires an inferred graph.");
      const selector = Object.fromEntries(MARK_SELECTOR_KEYS.flatMap(key => Object.hasOwn(args, key) ? [[key, args[key]]] : []));
      return filterRaincloud(this, args, raincloud, selector);
    }
    const layer = resolveEligibleLayer(this, { target, label: "filter mark", predicate: eligible });
    if (findMarkVisibilityDataset(this, layer)) {
      return preserveMarkVisibility(this, layer.id, next => next.filterMarks({ ...args, target: layer.id }));
    }
    assertIndependentOverlayGeometry(layer, "filterMarks");
    if (this.markConfigs[layer.id]?.itemFilterable === false) {
      throw annotateError(new Error(
        `filterMarks does not support composite mark "${layer.id}"; filter its source dataset first (filterData). ` +
        `filterData({ target: "${plotOwner(this, layer.id)}", field, oneOf }) filters the rows it is drawn from.`
      ), { code: "incompatible-resource", reason: "step-required", target: plotOwner(this, layer.id), use: "filterData", resourceId: layer.id });
    }
    const owner = activeMarkFilter(this, layer);
    const selector = Object.fromEntries(
      MARK_SELECTOR_KEYS.flatMap(key =>
        Object.hasOwn(args, key) ? [[key, args[key]]] : []
      )
    );
    if (layer.mark.type === "graph") return this.filterGraphPlotView({ target: layer.id, selector,
      ...(args.mode === undefined ? {} : { mode: args.mode }), ...(args.recompute === undefined ? {} : { recompute: args.recompute }) });
    if (args.recompute === true) throw new TypeError("filterMarks recompute requires an inferred graph.");
    const resolved = resolveMarkFilterSelection(this, layer.id, selector);
    const previousSelector = owner?.selectors.at(-1);
    if (previousSelector !== undefined && sameSelector(previousSelector, resolved.selector)) {
      return this;
    }
    const selectors = restateMarkFilter(owner?.selectors, resolved.selector, args.mode);
    let next = owner === undefined
      ? this
      : removeActiveMarkFilter(this, layer, owner);
    const baseLayer = requireLayer(next, layer.id);
    const first = resolveMarkFilterSelection(next, layer.id, selectors[0]);
    const transform = normalizeMarkFilterTransform(layer.id, selectors);
    const boundaries = retainedHistogramBoundaries(baseLayer, first.items);
    const originalBin = histogramBin(baseLayer);
    const derivedId = nextGeneratedDatasetId(next, `${layer.id}FilteredData`);
    // Rows a summary of the mark is computed from are filtered before it, when
    // a field the summarized marks do not each carry names them.
    const rows = observationDataset(next, findDataset(next, baseLayer.data));
    if (rows.id !== baseLayer.data && selectors.some(stated => stated.field !== undefined && !itemsCarry(next, layer.id, stated.field))) {
      next = next.createDerivedData({ id: derivedId, source: rows.id, transform: [transform] });
      next = next._withMarkConfig(layer.id, { ...next.markConfigs[layer.id],
        markFilter: { dataset: derivedId, source: rows.id, selectors, empty: false } });
      return readRows(next.materializeMarkFilteredData({ id: derivedId }), layer.id, rows.id, derivedId);
    }
    next = next
      .createDerivedData({
        id: derivedId,
        source: baseLayer.data,
        transform: [transform]
      });
    next = preserveHistogramBin(next, baseLayer, boundaries);
    next = next._withMarkConfig(baseLayer.id, {
      ...next.markConfigs[baseLayer.id],
      markFilter: {
        dataset: derivedId,
        source: baseLayer.data,
        selectors,
        empty: false,
        ...(originalBin === undefined ? {} : { originalBin })
      }
    });
    return next.materializeMarkFilteredData({ id: derivedId });
  }
);
