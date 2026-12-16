import { findDataset, nextGeneratedDatasetId } from "../../selectors/datasets.js";
import { markFilterSourceIndices } from "../../materialization/selection/rows.js";
import { findRaincloudParent } from "../../selectors/raincloud.js";
import { normalizeMarkSelector } from "../../grammar/markSelection.js";
import { deriveObservationRows, normalizeMarkFilterTransform, restateMarkFilter } from "../../grammar/markFilter.js";

export function materializeRaincloudFilter(program, { id, source, transform }, owner) {
  const values = deriveObservationRows(source.values, transform.selectors);
  let next = program.editSemantic({ property: `dataset[${id}].values`, value: values })
    ._withMaterializationConfig(["rowProvenance", id], { indices: markFilterSourceIndices(source.values, values) });
  next = next.editRaincloudPlot({ target: owner.id, data: id });
  const revised = findRaincloudParent(next, owner.id);
  return next._withMarkConfig(revised.ownerId, {
    ...next.markConfigs[revised.ownerId], raincloudPlot: { ...revised,
      sourceFilter: { dataset: id, source: source.id, selectors: transform.selectors } }
  });
}

export function filterRaincloud(program, args, owner, selectorOptions) {
  const selector = normalizeMarkSelector(selectorOptions);
  const previous = owner.sourceFilter;
  if (previous !== undefined && JSON.stringify(previous.selectors.at(-1)) === JSON.stringify(selector)) return program;
  const selectors = restateMarkFilter(previous?.selectors, selector, args.mode);
  const source = previous?.source ?? owner.source;
  // Validate against observations before changing any owner or resource.
  deriveObservationRows(findDataset(program, source).values, selectors);
  const id = nextGeneratedDatasetId(program, `${owner.id}FilteredData`);
  let next = program.createDerivedData({ id, source,
    transform: [normalizeMarkFilterTransform(owner.id, selectors)] })
    .materializeMarkFilteredData({ id });
  if (previous !== undefined) next = next.releaseDerivedData({ id: previous.dataset });
  return next;
}

export function removeRaincloudFilter(program, owner) {
  if (owner.sourceFilter === undefined) throw new Error(`Raincloud plot "${owner.id}" has no active mark filter.`);
  return program.editRaincloudPlot({ target: owner.id, data: owner.sourceFilter.source })
    .releaseDerivedData({ id: owner.sourceFilter.dataset });
}
