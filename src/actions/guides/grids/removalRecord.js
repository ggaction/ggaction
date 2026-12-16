import { registerRequestInvariant } from "../../../core/action.js";
import { guideKindsRemovedBy } from "../removedKinds.js";
import { withPlotRecord } from "../../charts/plotRecord.js";
import { PLOT_KINDS, plotKindOfAction, shownGuides } from "../../charts/plotKinds.js";

const DIRECTIONS = Object.freeze(["horizontal", "vertical"]);

// A grid the author took away stays away (`guides.grid.<direction>: false` in
// each plot's request), also where none was drawn: whatever rebuilds the plot
// (switchMark, editPlot) asks for none there, whatever the new kind draws by
// default, until a grid is created there again. Turned, the decision follows
// the axis role (carriedGuides), as a removed axis does.
export function keepGridDecision(result, { source, operation, args }) {
  const records = Object.entries(result.materializationConfigs.plots ?? {});
  if (records.length === 0) return result;
  const named = DIRECTIONS.filter(direction => args?.[direction] === true);
  const removed = !guideKindsRemovedBy(operation, args).has("grid") ? []
    : operation !== "removeGrid" || Object.keys(args ?? {}).length === 0 ? DIRECTIONS : named;
  const shown = DIRECTIONS.filter(direction =>
    result.guideConfigs.grid?.[direction] !== undefined && source.guideConfigs.grid?.[direction] === undefined);
  if (removed.length === 0 && shown.length === 0) return result;
  let next = result;
  for (const [owner, record] of records) {
    const kind = plotKindOfAction(record.action);
    const old = shownGuides(kind, record.options.guides);
    if (old === false) continue;
    // A polar kind takes only `grid: false`: the whole grid taken away.
    const polar = PLOT_KINDS[kind]?.polar === true;
    if (polar && removed.length < DIRECTIONS.length) continue;
    const grid = old?.grid === false ? Object.fromEntries(DIRECTIONS.map(direction => [direction, false])) : { ...old?.grid };
    // What the create request asked for in a removed direction is kept aside:
    // an inferred createGuides restores it, and it returns with the grid.
    const asked = { ...record.askedGrid };
    for (const direction of removed) {
      if (grid[direction] !== undefined && grid[direction] !== false) asked[direction] = grid[direction];
      grid[direction] = false;
    }
    for (const direction of shown) {
      if (grid[direction] !== false) continue;
      if (asked[direction] === undefined) delete grid[direction];
      else grid[direction] = asked[direction];
      delete asked[direction];
    }
    const { grid: _grid, ...rest } = old ?? {};
    void _grid;
    const guides = polar ? { ...rest, grid: false } : Object.keys(grid).length === 0 ? rest : { ...rest, grid };
    if (JSON.stringify(guides) === JSON.stringify(old ?? {}) && JSON.stringify(asked) === JSON.stringify(record.askedGrid ?? {})) continue;
    const { guides: _old, ...options } = record.options;
    const { askedGrid: _asked, ...kept } = record;
    void _old; void _asked;
    next = withPlotRecord(next, owner, { ...kept, ...(Object.keys(asked).length === 0 ? {} : { askedGrid: asked }),
      options: Object.keys(guides).length === 0 ? options : { ...options, guides } });
  }
  return next;
}

registerRequestInvariant(keepGridDecision);
