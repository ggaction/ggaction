import { groupGivesWayToColor } from "./roleWords.js";
import { requireMaterializedDataset } from "../../selectors/datasets.js";
import { validateLineMissing } from '../../grammar/lineMissing.js';
import { plotMissing } from './missing.js';
import { assertFacadePositionFrame } from "./frame.js";
import { action } from "../../core/action.js";
import { normalizeGroupFields } from "../../grammar/pathSeries.js";
import { STROKE_STYLE_PROPERTIES } from "../../grammar/strokeStyle.js";
import {
  applyFacadeGuides,
  normalizeAppearance,
  normalizeEncoding,
  normalizeFieldEncoding,
  normalizeGuides,
  normalizeStrokeDashEncoding,
  positionArgs,
  resolveFacadeData,
  resolveFacadeId,
  targetArgs,
  validateFacadeOptions
} from "./shared.js";

const OPTIONS = Object.freeze([
  "id", "data", "coordinate", "x", "y", "color", "groupBy",
  "strokeDash", "line", "guides", "missing"
]);
const LINE_OPTIONS = Object.freeze([
  "clip", "missing", "strokeWidth", "curve", "tension", "stroke", "opacity", "closed",
  ...STROKE_STYLE_PROPERTIES
]);

export const createLinePlot = /* @__PURE__ */ action(
  {
    op: "createLinePlot",
    description: "Create a Cartesian line plot from existing chart data."
  },
  function (args = {}) {
    validateFacadeOptions(args, OPTIONS, "createLinePlot");
    const id = resolveFacadeId(this, args.id, {
      defaultId: "linePlot",
      operation: "createLinePlot"
    });
    const data = resolveFacadeData(this, args.data, "createLinePlot");
    // `missing` is said of the plot as on every plot kind; `line.missing` says the same of its line.
    const line = { ...normalizeAppearance(
      args.line,
      LINE_OPTIONS,
      "createLinePlot line"
    ), ...(args.missing === undefined ? {} : { missing: args.missing }) };
    if (line.missing !== undefined) line.missing = validateLineMissing(line.missing);
    // A plot over rows that miss a position draws the rest and breaks there, where a break can be drawn.
    if (line.missing === undefined && plotMissing(this, data, args, ["x", "y"]) === "skip") {
      try { return this.createLinePlot({ ...args, missing: "break" }); } catch { /* the plot answers as it states no policy */ }
    }
    if (line.closed === true) {
      throw new Error(
        "createLinePlot is Cartesian; closed lines require Polar line authoring."
      );
    }
    const x = normalizeFieldEncoding(args.x, "createLinePlot x");
    const y = normalizeFieldEncoding(args.y, "createLinePlot y");
    const color = normalizeEncoding(args.color, "createLinePlot color");
    const strokeDash = normalizeStrokeDashEncoding(args.strokeDash);
    // Groups a colour would split give way to it (roleWords groupGivesWayToColor).
    const groupBy = args.groupBy === undefined ||
      groupGivesWayToColor(requireMaterializedDataset(this, data).values, args.groupBy, args.color)
      ? undefined
      : normalizeGroupFields(args.groupBy);
    const guides = normalizeGuides(args.guides, "createLinePlot");

    assertFacadePositionFrame(this, { id, data, mark: { type: "line", ...line }, coordinate: args.coordinate,
      positions: [["x", x], ["y", y]], guides });
    let next = this
      .createLineMark({ id, data, ...line })
      .encodeX(positionArgs(x, { target: id, coordinate: args.coordinate }))
      .encodeY(positionArgs(y, { target: id, coordinate: args.coordinate }));
    if (groupBy !== undefined) {
      next = next.encodeGroup({ fields: groupBy, target: id });
    }
    if (color !== undefined) next = next.encodeColor(targetArgs(color, id));
    if (strokeDash !== undefined) {
      next = next.encodeStrokeDash(targetArgs(strokeDash, id));
    }
    return applyFacadeGuides(next, guides, id);
  }
);
