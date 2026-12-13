import { findDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";

// A final-item filter on an endpoint plot keeps complete items: the stem of a
// lollipop and the start and connector of a dumbbell follow the filtered
// endpoint. Members reading the endpoint's rows are rebound with it; without
// `filteredData` they return to the unfiltered rows.
export function synchronizeEndpointFilter(program, target, filteredData) {
  const roles = program.markConfigs[target]?.endpointPlot?.roles;
  if (roles === undefined) return program;
  const filter = program.markConfigs[target]?.markFilter;
  const unfiltered = filteredData === undefined
    ? filter?.source
    : findDataset(program, filteredData)?.source;
  if (unfiltered === undefined) return program;
  const from = filteredData === undefined ? filter.dataset : unfiltered;
  const to = filteredData ?? unfiltered;
  let next = program;
  for (const id of [roles.stemId, roles.startId, roles.connectorId]) {
    const member = id === undefined || id === target ? undefined : findLayer(next, id);
    if (member === undefined || (member.data !== from && member.data !== to)) continue;
    next = next.editSemantic({ property: `layer[${id}].data`, value: to });
    const { markFilter: _previous, ...config } = next.markConfigs[id] ?? {};
    next = next._withMarkConfig(id, filteredData === undefined ? config : {
      ...config,
      markFilter: { owner: target, dataset: to, empty: findDataset(next, to).values.length === 0 }
    });
  }
  return next;
}
