import { authoredStateNotKept } from "../../core/authoredState.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import { ownedClosure } from "../../selectors/markOwners.js";
import { findRaincloudParent } from "../../selectors/raincloud.js";

// A final-item filter narrows what a mark shows; it is not part of what the
// mark is. An editor that revises the mark's data or statistical roles works on
// the unfiltered mark and the filter is applied again to the result, so a
// filter never blocks or silently disappears under a later owner edit.

export function releaseMarkFilters(program, ownerId) {
  let next = program;
  const filters = [];
  for (const id of ownedClosure(program, ownerId)) {
    const filter = next.markConfigs[id]?.markFilter;
    if (filter?.selectors === undefined) continue;
    filters.push({ target: id, selectors: filter.selectors });
    next = next.removeMarkFilter({ target: id });
  }
  return { program: next, filters };
}

// A filter on the observations of a composite plot (a raincloud filtered by its
// facade id) narrows the population every part is computed from. A rebuild
// reads the plot's unfiltered source, so the filter is recorded with the
// owner's other decisions and stated again on the rebuilt plot, by the facade
// id it was given. `source: true` marks it: data named by the revision itself
// replaces the filtered observations, and the filter goes with them.
export function releaseSourceFilter(program, ownerId) {
  const parent = program.markConfigs[ownerId]?.raincloudPlot;
  if (parent?.sourceFilter === undefined) return { program, filters: [] };
  const { sourceFilter, ...rest } = parent;
  return {
    program: program._withMarkConfig(ownerId, { ...program.markConfigs[ownerId], raincloudPlot: rest }),
    filters: [{ target: parent.id, selectors: sourceFilter.selectors, source: true, dataset: sourceFilter.dataset }]
  };
}

export function replayMarkFilters(program, filters, operation, { sourceReplaced = false } = {}) {
  let next = program;
  for (const { target, selectors, source, dataset } of filters) {
    if (source === true) {
      if (sourceReplaced) continue;
      if (findRaincloudParent(next, target) === undefined) {
        throw authoredStateNotKept(operation, {
          what: `the mark filter of "${target}"`, target,
          cause: `the revised plot is no raincloud plot "${target}" whose observations it could narrow.`,
          guidance: `Release it with removeMarkFilter({ target: "${target}" }) before this edit.`,
          reason: "mark-filter-not-kept", use: "removeMarkFilter"
        });
      }
      // The filtered observations the old plot read are nobody's now.
      if (findDataset(next, dataset)?.source !== undefined) next = next.releaseDerivedData({ id: dataset });
    } else if (findLayer(next, target) === undefined) continue;
    selectors.forEach((selector, index) => {
      try {
        next = next.filterMarks({ target, ...selector, ...(index === 0 ? {} : { mode: "compose" }) });
      } catch (error) {
        throw authoredStateNotKept(operation, {
          what: `the mark filter of "${target}"`, cause: error, target,
          guidance: `Release it with removeMarkFilter({ target: "${target}" }) before this edit.`,
          reason: "mark-filter-not-kept", use: "removeMarkFilter"
        });
      }
    });
  }
  return next;
}

/**
 * Run an owner edit beneath the owner's final-item filters. `apply` receives
 * the program without those filters and returns the edited program.
 */
export function editBeneathMarkFilters(program, ownerId, operation, apply) {
  const released = releaseMarkFilters(program, ownerId);
  if (released.filters.length === 0) return undefined;
  const edited = apply(released.program);
  const replayed = replayMarkFilters(edited, released.filters, operation);
  // The edit decides the current mark; the data in view is the filtered data
  // again, as it was before the edit.
  return replayed._withContext({ ...edited.context, currentData: replayed.context.currentData });
}
