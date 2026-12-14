import { registerRequestInvariant } from "../../../core/action.js";
import { ownership } from "../../../selectors/markOwners.js";
import { plotRecord, rootOf, withPlotRecord } from "../../charts/plotRecord.js";
import { guideKindsRemovedBy } from "../removedKinds.js";
import { plotKindOfAction, shownGuides } from "../../charts/plotKinds.js";

// A plot's legends taken away stay away (`guides.legend: false`) until one is created.
function shownOwners(program) {
  const owners = ownership(program);
  return new Set(Object.values(program.guideConfigs.legend ?? {}).map(config => rootOf(owners, config?.target)));
}

// Where the author moved a plot's legend is kept the same way: the legend made
// again later (its encoding bound again, the plot switched) stands there.
function positionOf(program, owners, owner) {
  return Object.values(program.guideConfigs.legend ?? {}).find(config => rootOf(owners, config?.target) === owner)?.position;
}

export function keepLegendDecision(result, { source, operation, args }) {
  const records = Object.entries(result.materializationConfigs.plots ?? {});
  if (records.length === 0 || source.guideConfigs.legend === result.guideConfigs.legend) return result;
  const before = shownOwners(source), after = shownOwners(result);
  const [was, now] = [ownership(source), ownership(result)];
  let next = result;
  for (const [owner, record] of records) {
    const position = positionOf(result, now, owner);
    const legend = record.options.guides?.legend;
    if (before.has(owner) && after.has(owner) && plotRecord(source, owner) && legend !== false &&
      position !== positionOf(source, was, owner) && position !== legend?.position) {
      next = withPlotRecord(next, owner, { ...record, options: { ...record.options,
        guides: { ...record.options.guides, legend: { ...legend, position } } } });
      continue;
    }
    if (before.has(owner) === after.has(owner) || !plotRecord(source, owner)) continue;
    const { guides: old, ...options } = record.options;
    let guides = shownGuides(plotKindOfAction(record.action), old);
    if (before.has(owner) && guideKindsRemovedBy(operation, args).has("legend") && guides !== false && guides?.legend !== false) {
      guides = { ...guides, legend: false };
    } else if (after.has(owner) && old?.legend === false) {
      const { legend: _legend, ...rest } = old;
      guides = Object.keys(rest).length ? rest : undefined;
    } else continue;
    next = withPlotRecord(next, owner, { ...record, options: guides === undefined ? options : { ...options, guides } });
  }
  return next;
}

registerRequestInvariant(keepLegendDecision);
