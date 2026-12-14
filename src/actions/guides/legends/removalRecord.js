import { registerRequestInvariant } from "../../../core/action.js";
import { isPlainObject } from "../../../core/immutable.js";
import { ownership } from "../../../selectors/markOwners.js";
import { plotRecord, withPlotRecord } from "../../charts/plotRecord.js";
import { plotKindOfAction, shownGuides } from "../../charts/plotKinds.js";

// Taking a plot's legends away is a decision of the author, kept with the
// plot's request as `guides: { legend: false }`: a later field encoding does
// not bring a legend back, and a plot rebuilt from its request (editPlot,
// switchMark) is drawn without one, whatever field it then shows. Creating a
// legend for the plot again withdraws the decision.

function rootOf(owners, id) {
  const seen = new Set();
  let root = id;
  while (owners.has(root) && !seen.has(root)) { seen.add(root); root = owners.get(root); }
  return root;
}

function shownOwners(program) {
  const owners = ownership(program);
  return new Set(Object.values(program.guideConfigs.legend ?? {})
    .filter(config => typeof config?.target === "string").map(config => rootOf(owners, config.target)));
}

function withGuides(options, guides) {
  const { guides: _old, ...rest } = options;
  return guides === undefined ? rest : { ...rest, guides };
}

export function keepLegendDecision(result, { source, operation }) {
  const records = Object.entries(result.materializationConfigs.plots ?? {});
  if (records.length === 0) return result;
  const before = shownOwners(source), after = shownOwners(result);
  let next = result;
  for (const [owner, record] of records) {
    if (before.has(owner) === after.has(owner) || plotRecord(source, owner) === undefined) continue;
    const guides = record.options?.guides;
    if (before.has(owner) && operation === "removeLegend") {
      const shown = shownGuides(plotKindOfAction(record.action), guides);
      if (!isPlainObject(shown) && shown !== undefined || shown?.legend === false) continue;
      next = withPlotRecord(next, owner, { ...record, options: withGuides(record.options, { ...(shown ?? {}), legend: false }) });
    } else if (after.has(owner) && guides?.legend === false) {
      const { legend: _legend, ...rest } = guides;
      next = withPlotRecord(next, owner, { ...record,
        options: withGuides(record.options, Object.keys(rest).length === 0 ? undefined : rest) });
    }
  }
  return next;
}

registerRequestInvariant(keepLegendDecision);
