import { currentDataId } from "../../selectors/datasets.js";
import { assertProgramSingleY } from "../../materialization/frameState.js";
import { statisticalReferenceContributions } from "../../materialization/statisticalPopulation.js";
import { hasSemanticScaleReferences } from "../../selectors/scales.js";
import { stagedClosedAction } from "../../core/action.js";
import { drainStages } from "../../core/stages.js";
import {
  cloneAndFreeze, cloneAndFreezeStages,
  freezeOwned,
  isPlainObject,
  removeOwnedPath
} from "../../core/immutable.js";
import { parseSemanticPath } from "../../grammar/schemas/semanticPath.js";
import { deriveTransformSchema, inferDatasetSchema, validateRowsAgainstSchema,datasetSchemaContext } from "../../grammar/datasetSchema.js";
import { preparedDatasetIdentity, sourceIdentityFor, sourceIdentityForStages } from "./datasetIdentity.js";
import { derivedIdentityBase, deriveRowLineage } from "../../grammar/rowLineage.js";
import { findDataset } from "../../selectors/datasets.js";
import { replaceStoredResource, removeStoredResource } from "./resourceState.js";
import { validateDataSourceReceipt } from "../../materialization/dataSourceState.js";


const CONTEXT_KEYS = Object.freeze({
  dataset: "currentData",
  layer: "currentMark",
  scale: "currentScale",
  coordinate: "currentCoordinate",
  guide: "currentGuide"
});

function setNestedProperty(source, path, value) {
  return drainStages(setNestedPropertyStages(source, path, value));
}

function* setNestedPropertyStages(source, path, value) {
  const [key, ...rest] = path;

  if (rest.length === 0) {
    return freezeOwned({ ...source, [key]: yield* cloneAndFreezeStages(value) });
  }

  const child = isPlainObject(source[key]) ? source[key] : {};
  return freezeOwned({
    ...source,
    [key]: yield* setNestedPropertyStages(child, rest, value)
  });
}

function derivedRows(program, dataset, values) {
  const source = findDataset(program, dataset.source), transform = dataset.transform?.[0];
  if (source === undefined || transform === undefined) throw new Error("Derived rows require a source and transform.");
  return deriveRowLineage(source, values, transform, {
    indices: program.materializationConfigs.rowProvenance?.[dataset.id]?.indices,
    lookup: transform.type === "lookup" ? findDataset(program, transform.lookup.data) : undefined,
    reference: program.markConfigs[transform.target]?.statisticalReference,
    referenceRows: transform.type === "statisticalReference" ? statisticalReferenceContributions(program, transform.target) : undefined
  });
}

function* updateEntityStages(program, parsed, value, args) {
  const spec = program.semanticSpec;
  const collection = spec[parsed.collection];
  const index = collection.findIndex(item => item.id === parsed.id);

  if (
    parsed.kind === "dataset" &&
    index !== -1 &&
    Object.hasOwn(collection[index], "values")
  ) {
    throw new Error(`Dataset "${parsed.id}" is immutable after creation.`);
  }

  const current = index === -1 ? { id: parsed.id } : collection[index];
  let updated = yield* setNestedPropertyStages(current, parsed.path, value);
  if (parsed.kind === "dataset" && parsed.path[0] === "values" && current.source === undefined) {
    updated = freezeOwned({ ...updated, ...(yield* sourceIdentityForStages(args, value)) });
  }
  if (parsed.kind === "dataset" && current.source !== undefined) {
    const source = findDataset(program, current.source);
    if (parsed.path[0] === "transform") {
      updated = freezeOwned({ ...updated, ...(preparedDatasetIdentity(args) ??
        (current.logicalId === undefined ? derivedIdentityBase(source, parsed.id) : {})) });
    }
    if (parsed.path[0] === "values") updated = freezeOwned({ ...updated, ...derivedRows(program, current, value) });
  }
  if (
    parsed.kind === "dataset" && parsed.path.length === 1 &&
    parsed.path[0] === "transform" && current.schema === undefined &&
    current.source !== undefined && value.length === 1
  ) {
    const source = collection.find(dataset => dataset.id === current.source);
    if (source?.schema !== undefined) {
      updated = setNestedProperty(updated, ["schema"], deriveTransformSchema(
        source.schema,
        value[0],
        undefined,
        datasetSchemaContext(source,value[0],parsed.id,id=>collection.find(d=>d.id===id))
      ));
    }
  }
  if (
    parsed.kind === "dataset" && parsed.path.length === 1 &&
    parsed.path[0] === "values" &&
    (current.schema === undefined || current.schema.origin === "derived")
  ) {
    const source = current.source === undefined
      ? undefined
      : collection.find(dataset => dataset.id === current.source);
    const schema = source?.schema !== undefined && current.transform?.length === 1
      ? deriveTransformSchema(source.schema, current.transform[0], value,
          datasetSchemaContext(source,current.transform[0],parsed.id,id=>collection.find(d=>d.id===id)))
      : inferDatasetSchema(value);
    yield;
    validateRowsAgainstSchema(value, schema, `Dataset "${parsed.id}"`);
    yield;
    updated = setNestedProperty(updated, ["schema"], schema);
  }
  if (parsed.kind === "dataset" && parsed.path[0] === "values" && updated.sourceReceipt !== undefined) {
    validateDataSourceReceipt(updated.sourceReceipt, updated);
  }
  const nextCollection = [...collection];

  if (index === -1) {
    nextCollection.push(updated);
  } else {
    nextCollection[index] = updated;
  }

  return freezeOwned({
    ...spec,
    [parsed.collection]: freezeOwned(nextCollection)
  });
}

function updateGuides(spec, parsed, value) {
  return freezeOwned({
    ...spec,
    guides: setNestedProperty(spec.guides, parsed.path, value)
  });
}

function updateTitle(spec, parsed, value) {
  return freezeOwned({
    ...spec,
    title: setNestedProperty(spec.title, parsed.path, value)
  });
}

function removeEntity(spec, parsed) {
  const collection = spec[parsed.collection];
  const index = collection.findIndex(item => item.id === parsed.id);
  if (index === -1) return spec;
  if (parsed.kind === "scale" && parsed.path.length === 0) {
    if (hasSemanticScaleReferences(spec, parsed.id)) throw new Error(`Scale "${parsed.id}" is still referenced.`);
  }
  if (["layer", "scale", "coordinate"].includes(parsed.kind) && parsed.path.length === 0) {
    const nextCollection = collection.filter((_, itemIndex) => itemIndex !== index);
    return freezeOwned({
      ...spec,
      [parsed.collection]: freezeOwned(nextCollection)
    });
  }
  if (parsed.kind === "dataset" && parsed.path.length === 0) {
    const referenced = spec.layers.some(layer => layer.data === parsed.id) ||
      spec.datasets.some(candidate => candidate.source === parsed.id);
    if (referenced) {
      throw new Error(`Derived dataset "${parsed.id}" is still referenced.`);
    }
    const nextCollection = collection.filter((_, itemIndex) => itemIndex !== index);
    return freezeOwned({
      ...spec,
      [parsed.collection]: freezeOwned(nextCollection)
    });
  }
  if (parsed.kind === "dataset") {
    throw new Error(`Dataset "${parsed.id}" is immutable after creation.`);
  }
  const removed = removeOwnedPath(collection[index], parsed.path);
  if (!removed.removed) return spec;
  const nextCollection = [...collection];
  nextCollection[index] = removed.value;
  return freezeOwned({
    ...spec,
    [parsed.collection]: freezeOwned(nextCollection)
  });
}

function removeRootProperty(spec, root, path) {
  const removed = removeOwnedPath(spec[root], path);
  return removed.removed
    ? freezeOwned({ ...spec, [root]: removed.value })
    : spec;
}

// Materializers use this only for an immutable speculative branch while they
// replay a multi-step recipe. The public semantic primitive deliberately keeps
// materialized dataset values immutable after creation.
export function withPreviewDatasetValues(program, {
  id,
  values,
  target,
  omitValues = false
}) {
  const semanticSpec = {
    ...program.semanticSpec,
    datasets: program.semanticSpec.datasets.map(dataset => {
      if (dataset.id !== id) return dataset;
      if (omitValues) {
        const { values: unused, rowKeys: unusedKeys, lineage: unusedLineage, ...definition } = dataset;
        void unused;
        void unusedKeys; void unusedLineage;
        return definition;
      }
      return { ...dataset, values, ...(dataset.source === undefined
        ? sourceIdentityFor({}, values, dataset.keySpec?.mode === "field" ? { keyField: dataset.keySpec.field } : {})
        : derivedRows(program, dataset, values)) };
    }),
    layers: target === undefined
      ? program.semanticSpec.layers
      : program.semanticSpec.layers.map(layer =>
          layer.id === target ? { ...layer, data: id } : layer
        )
  };
  return program._clone({ semanticSpec });
}

// Preflight a new immutable derived dataset using the same identity, schema and
// lineage owners as createDerivedData followed by its materializer.
export function withPreviewDerivedDataset(program, { id, source: sourceId, transform, values }) {
  if (findDataset(program, id) !== undefined) throw new Error("Preview derived dataset already exists.");
  const source = findDataset(program, sourceId);
  const dataset = { id, source: sourceId, transform: [transform], values,
    ...derivedIdentityBase(source, id), ...deriveRowLineage(source, values, transform),
    schema: deriveTransformSchema(source.schema, transform, values, datasetSchemaContext(source, transform, id)) };
  validateRowsAgainstSchema(values, dataset.schema, `Derived dataset "${id}"`);
  return program._clone({ semanticSpec: { ...program.semanticSpec, datasets: [...program.semanticSpec.datasets, dataset] } });
}

// Owned materializers may refresh a generated derived dataset at a stable ID.
// Keep that privileged immutable transition inside the semantic primitive
// boundary; public editSemantic still rejects every post-creation dataset edit.
export function withRematerializedDerivedDataset(program, {
  id,
  source,
  transform,
  values,
  schema
}) {
  const previous = findDataset(program, id);
  const identity = derivedIdentityBase(findDataset(program, source), id, previous);
  const rows = derivedRows(program, { ...previous, source, transform: [transform] }, values);
  const semanticSpec = {
    ...program.semanticSpec,
    datasets: program.semanticSpec.datasets.map(dataset =>
      dataset.id === id
        ? { ...dataset, source, transform: [transform], values, ...identity, ...rows, ...(schema === undefined ? {} : { schema }) }
        : dataset
    )
  };
  return program._clone({ semanticSpec });
}

// Final-state planners may need to remove mutually constrained roles before
// replaying their canonical primitive owners. Keep that speculative clone in
// the primitive boundary and preserve the caller's layer for later dependency
// and guide reconciliation.
export function withPreviewLayerEncodings(program, { id, encodings }) {
  return program._clone({ semanticSpec: {
    ...program.semanticSpec,
    layers: program.semanticSpec.layers.map(layer => layer.id === id
      ? { ...layer, encoding: { ...layer.encoding, ...encodings } }
      : layer)
  } });
}

export function withoutPreviewLayerEncodings(program, { id, channels, conditionals = false }) {
  const removed = new Set(channels);
  const semanticSpec = {
    ...program.semanticSpec,
    layers: program.semanticSpec.layers.map(layer => {
      if (layer.id !== id) return layer;
      return {
        ...layer,
        encoding: Object.fromEntries(
          Object.entries(layer.encoding ?? {}).filter(
            ([channel]) => !removed.has(channel)
          )
        ),
        ...(conditionals ? { conditionals: Object.fromEntries(Object.entries(layer.conditionals ?? {})
          .filter(([channel]) => !removed.has(channel))) } : {})
      };
    })
  };
  return program._clone({ semanticSpec });
}

export function withPreviewLayerData(program, { id, data }) {
  return program._clone({ semanticSpec: { ...program.semanticSpec,
    layers: program.semanticSpec.layers.map(layer => layer.id === id ? { ...layer, data } : layer)
  } });
}

// Composition materialization may retain this native combined guide meaning.
// Use the existing semantic primitives on a private unit adapter; this does not
// relax the public composition guard or accept arbitrary semantic paths.
export function synchronizeFacetColorSizeMeaning(program, meaning) {
  if (program.compositionSpec?.type !== "facet") {
    throw new Error("Color-size parent meaning requires a facet composition.");
  }
  if (meaning !== undefined && (!isPlainObject(meaning) ||
      Object.keys(meaning).some(key => !["colorScale", "sizeScale", "shapeScale", "colorChannel", "title"].includes(key)))) {
    throw new Error("Color-size parent meaning requires its native scale bindings and title.");
  }
  let unit = new program.constructor({ semanticSpec: program.semanticSpec, graphicSpec: program.graphicSpec,
    resolvedScales: program.resolvedScales, materializationConfigs: program.materializationConfigs,
    context: program.context, trace: program.trace, actionStack: program.actionStack,
    actionSequence: program._actionSequence });
  if (unit.semanticSpec.guides.legend?.colorSize !== undefined) {
    unit = unit.editSemantic({ property: "guide.legend.colorSize", remove: true });
  }
  if (meaning !== undefined) for (const [property, value] of Object.entries(meaning)) {
    unit = unit.editSemantic({ property: `guide.legend.colorSize.${property}`, value });
  }
  return program._clone({ semanticSpec: unit.semanticSpec, context: unit.context,
    trace: unit.trace, actionStack: unit.actionStack, actionSequence: unit._actionSequence });
}

export function createSemanticPrimitiveAction(validateSemanticValue, planNamedRemoval) {
  return stagedClosedAction(
    {
      op: "editSemantic",
      description: "Create, replace, or remove one semantic property.",
      scope: "any"
    }, ["property", "value", "remove"],
    function* (args = {}) {

      const { property, value, remove = false } = args;
      if (typeof remove !== "boolean") {
        throw new TypeError("editSemantic remove must be a boolean.");
      }
      if (remove && value !== undefined) {
        throw new Error("editSemantic cannot combine value and remove.");
      }
      if (!remove && value === undefined) {
        throw new TypeError("editSemantic requires a value.");
      }

      const parsed = parseSemanticPath(property, { allowContainer: remove });
      if (parsed.kind === "resource") return remove ? removeStoredResource(this, parsed) : replaceStoredResource(this, parsed, value, args);
      const removesNamedResource = remove && parsed.path.length === 0 &&
        ["dataset", "scale", "coordinate"].includes(parsed.kind);
      if (this.compositionSpec !== undefined && !(
        parsed.kind === "title" || (this.compositionSpec.type === "facet" && removesNamedResource)
      )) {
        throw new Error(
          "editSemantic on a composition parent supports only title state and unreferenced named resource removal."
        );
      }
      if (remove) {
        // Source/coordinate removal and facet-parent removal use the same full
        // dependency policy as the domain lifecycle. Existing unit derived-data
        // teardown retains its semantic-only primitive contract; its owning
        // action coordinates configuration and graphics cleanup separately.
        const resource = removesNamedResource
          ? this.semanticSpec[parsed.collection].find(item => item.id === parsed.id)
          : undefined;
        if (resource !== undefined && (
          parsed.kind === "coordinate" || this.compositionSpec?.type === "facet" ||
          (parsed.kind === "dataset" && resource.source === undefined)
        )) {
          if (planNamedRemoval === undefined) {
            throw new Error("Named resource removal requires the full ChartProgram.");
          }
          planNamedRemoval(this, {
            kind: parsed.kind === "dataset" ? "data" : parsed.kind,
            id: parsed.id,
            operation: "editSemantic"
          });
        }
        const semanticSpec = parsed.kind === "guide"
          ? removeRootProperty(this.semanticSpec, "guides", parsed.path)
          : parsed.kind === "title"
            ? removeRootProperty(this.semanticSpec, "title", parsed.path)
            : removeEntity(this.semanticSpec, parsed);
        if (semanticSpec === this.semanticSpec) return this;
        const clearsCurrentData =
          parsed.kind === "dataset" &&
          parsed.path.length === 0 &&
          currentDataId(this) === parsed.id;
        const clearsCurrentMark =
          parsed.kind === "layer" &&
          parsed.path.length === 0 &&
          this.context.currentMark === parsed.id;
        const clearsCurrentCoordinate =
          parsed.kind === "coordinate" &&
          parsed.path.length === 0 &&
          this.context.currentCoordinate === parsed.id;
        const clearsCurrentGuide =
          parsed.kind === "guide" &&
          parsed.path.length === 2 &&
          this.context.currentGuide === parsed.id;
        const removesScale = parsed.kind === "scale" && parsed.path.length === 0;
        const resolvedScales = removesScale ? Object.fromEntries(Object.entries(this.resolvedScales).filter(([id]) => id !== parsed.id)) : this.resolvedScales;
        return this._clone({
          semanticSpec,
          ...(removesScale ? { resolvedScales: freezeOwned(resolvedScales) } : {}),
          ...(clearsCurrentData || clearsCurrentMark || clearsCurrentGuide || clearsCurrentCoordinate ||
              (removesScale && this.context.currentScale === parsed.id)
            ? { context: freezeOwned({
                ...this.context,
                ...(removesScale && this.context.currentScale === parsed.id ? { currentScale: undefined } : {}),
                ...(clearsCurrentData ? { currentData: undefined } : {}),
                ...(clearsCurrentMark ? { currentMark: undefined } : {}),
                ...(clearsCurrentCoordinate ? { currentCoordinate: undefined } : {}),
                ...(clearsCurrentGuide ? { currentGuide: undefined } : {})
              }) }
            : {})
        });
      }
      validateSemanticValue(this, parsed, value);

      const semanticSpec = parsed.kind === "guide"
        ? updateGuides(this.semanticSpec, parsed, value)
        : parsed.kind === "title"
          ? updateTitle(this.semanticSpec, parsed, value)
          : yield* updateEntityStages(this, parsed, value, args);
      if (this.actionStack.length === 1) {
        assertProgramSingleY({ ...this, semanticSpec, guideConfigs: this.guideConfigs }, { geometry: false, allowIncomplete: true });
      }
      const contextKey = CONTEXT_KEYS[parsed.kind];
      const context = contextKey === undefined
        ? this.context
        : freezeOwned({ ...this.context, [contextKey]: parsed.id });

      return this._clone({ semanticSpec, context });
    }
  );
}
