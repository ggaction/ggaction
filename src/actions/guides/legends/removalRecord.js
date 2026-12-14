import { registerRequestInvariant } from "../../../core/action.js";
import { ownership } from "../../../selectors/markOwners.js";
import { plotRecord, rootOf, withPlotRecord } from "../../charts/plotRecord.js";
import { plotKindOfAction, shownGuides } from "../../charts/plotKinds.js";

// A plot's legends taken away stay away (`guides.legend: false`) until one is created.
function shownOwners(program) {
  const owners = ownership(program);
  return new Set(Object.values(program.guideConfigs.legend ?? {}).map(config => rootOf(owners, config?.target)));
}

export function keepLegendDecision(result, { source, operation }) {
  const records = Object.entries(result.materializationConfigs.plots ?? {});
  if (records.length === 0 || source.guideConfigs.legend === result.guideConfigs.legend) return result;
  const before = shownOwners(source), after = shownOwners(result);
  let next = result;
  for (const [owner, record] of records) {
    if (before.has(owner) === after.has(owner) || !plotRecord(source, owner)) continue;
    const { guides: old, ...options } = record.options;
    let guides = shownGuides(plotKindOfAction(record.action), old);
    if (before.has(owner) && operation === "removeLegend" && guides !== false && guides?.legend !== false) {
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
