import { assertFacadeBindingFrame } from "../charts/frame.js";
import { authoredDataset } from "../../selectors/markOwners.js";
import { annotateError } from "../../core/diagnostics.js";
import { closedAction } from "../../core/action.js";
import { registerPlotAdmission } from "../charts/plots.js";

import { normalizeBoxSummary } from "../../grammar/boxPlot.js";
import { findDataset } from "../../selectors/datasets.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { typedPosition } from "../distributions/fieldTypes.js";
import { normalizeEncoding, resolveFacadeData } from "../charts/shared.js";
import {
  BOX_PLOT_OPTIONS,
  boxEncodingArgs,
  resolveBoxAppearance,
  resolveBoxMedianAppearance,
  resolveBoxOutlierAppearance,
  resolveBoxPosition,
  resolveBoxGuides,
  resolveBoxWhisker,
  resolveBoxWidth
} from "./options.js";
import {
  resolveBoxOrientation,
  resolveBoxPlotId,
  resolveBoxSourceLayer
} from "./resolve.js";

// The box's bars bind its two positions in the chart's frame. A revision is
// admitted the same way against the frame the rebuilt box will meet, before
// the box is taken apart (registered with revisePlot).
function admitBoxFrame(program, { id, data, x, y, coordinate, guides }) {
  assertFacadeBindingFrame(program, { id, data, mark: { type: "bar" }, coordinate,
    bindings: { ...(x === undefined ? {} : { x: boxEncodingArgs(x) }), ...(y === undefined ? {} : { y: boxEncodingArgs(y) }) },
    guides: x !== undefined && y !== undefined ? guides : false });
}

registerPlotAdmission("createBoxPlot", (frame, options) => {
  const rows = findDataset(frame, options.data);
  if (rows === undefined) return;
  const summary = normalizeBoxSummary(options.summary);
  let x = typedPosition(rows, resolveBoxPosition(options.x, "x"), "createBoxPlot x");
  let y = typedPosition(rows, resolveBoxPosition(options.y, "y"), "createBoxPlot y");
  if (summary !== undefined) {
    if (x !== undefined && y === undefined) y = { field: summary.median, fieldType: "quantitative" };
    if (y !== undefined && x === undefined) x = { field: summary.median, fieldType: "quantitative" };
  }
  admitBoxFrame(frame, { id: options.id, data: options.data, x, y, coordinate: options.coordinate, guides: resolveBoxGuides(options.guides) });
});

export const createBoxPlot = /* @__PURE__ */ closedAction(
  {
    op: "createBoxPlot",
    description: "Create a Tukey box plot from categorical and quantitative positions."
  }, BOX_PLOT_OPTIONS,
  function (args = {}) {
    const id = resolveBoxPlotId(this, args.id);
    const source = resolveBoxSourceLayer(this, args.target, {
      requiresInference: args.x === undefined || args.y === undefined
    });
    const data = resolveFacadeData(
      this,
      // The mark a box summarizes may read data its own plot made: the box
      // reads the author's dataset that data was made from.
      args.data ?? (source?.data === undefined ? undefined : authoredDataset(this, source.data) ?? source.data),
      "createBoxPlot"
    );
    const summary = normalizeBoxSummary(args.summary);
    const rows = findDataset(this, data);
    let x = typedPosition(rows, resolveBoxPosition(args.x, "x") ?? source?.encoding?.x, "createBoxPlot x");
    let y = typedPosition(rows, resolveBoxPosition(args.y, "y") ?? source?.encoding?.y, "createBoxPlot y");
    if (summary !== undefined) {
      if (x !== undefined && y === undefined) y = { field: summary.median, fieldType: "quantitative" };
      if (y !== undefined && x === undefined) x = { field: summary.median, fieldType: "quantitative" };
    }
    const whisker = resolveBoxWhisker(args.whisker, "createBoxPlot", summary === undefined ? "tukey" : "minmax");
    if (summary !== undefined && (whisker.type !== "minmax" || args.outliers === true)) {
      throw new Error("Precomputed box summaries require minmax whiskers and do not infer outliers.");
    }
    const width = resolveBoxWidth(args.width);
    if (args.outliers !== undefined && typeof args.outliers !== "boolean") {
      throw new TypeError("createBoxPlot outliers must be a boolean.");
    }
    const box = resolveBoxAppearance(args.box);
    const color = normalizeEncoding(args.color, "createBoxPlot color");
    if (color !== undefined && args.box?.fill !== undefined) {
      throw new Error("createBoxPlot box.fill cannot be combined with color.");
    }
    const median = resolveBoxMedianAppearance(args.median);
    const outlier = resolveBoxOutlierAppearance(args.outlier);
    const guides = resolveBoxGuides(args.guides);
    if (x !== undefined && y !== undefined && resolveBoxOrientation(x, y) === undefined) {
      throw annotateError(new Error(
        "createBoxPlot requires one categorical axis and one quantitative axis."
      ), { code: "invalid-value", candidates: ["x", "y"] });
    }
    const orientation = resolveBoxOrientation(x, y);
    const category = orientation === "vertical" ? x : y;
    const categoryScaleId = typeof category?.scale === "string"
      ? category.scale
      : category?.scale?.id;
    const categoryScale = findSemanticScale(this, categoryScaleId);
    admitBoxFrame(this, { id, data, x, y, coordinate: args.coordinate ?? source?.coordinate, guides });
    let next = categoryScale?.type === "point"
      ? this.editScale({ id: categoryScaleId, type: "band" })
      : this;
    next = next.createBarMark({ id, data })._withMarkConfig(id, {
      boxPlot: {
        whisker,
        width,
        outliers: args.outliers ?? (summary === undefined),
        ...(summary === undefined ? {} : { summary }),
        box,
        median,
        outlier,
        ...(color === undefined ? {} : { color }),
        guides
      }
    });
    if (x !== undefined) {
      next = next.encodeX({
        ...boxEncodingArgs(x),
        target: id,
        coordinate: args.coordinate ?? source?.coordinate
      });
    }
    if (y !== undefined) {
      next = next.encodeY({
        ...boxEncodingArgs(y),
        target: id,
        coordinate: args.coordinate ?? source?.coordinate
      });
    }
    return next.materializeBoxPlot({ id });
  }
);
