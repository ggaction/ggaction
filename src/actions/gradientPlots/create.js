import { currentDataId } from "../../selectors/datasets.js";
import { assertFacadeBindingFrame } from "../charts/frame.js";
import { annotateError } from "../../core/diagnostics.js";
import { closedAction } from "../../core/action.js";

import { findDataset } from "../../selectors/datasets.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { typedPosition } from "../distributions/fieldTypes.js";
import { normalizeEncoding } from "../charts/shared.js";
import {
  GRADIENT_PLOT_OPTIONS,
  gradientEncodingArgs,
  resolveGradientAppearance,
  resolveGradientCenter,
  resolveGradientDensity,
  resolveGradientGuides,
  resolveGradientPosition,
  resolveGradientWidth
} from "./options.js";
import {
  normalizeGradientPositionTypes,
  resolveGradientPlotId,
  resolveGradientSourceLayer
} from "./resolve.js";

export const createGradientPlot = /* @__PURE__ */ closedAction(
  {
    op: "createGradientPlot",
    description: "Create a categorical density gradient plot."
  }, GRADIENT_PLOT_OPTIONS,
  function (args = {}) {
    const id = resolveGradientPlotId(this, args.id);
    const source = resolveGradientSourceLayer(this, args.target);
    const data = args.data ?? source?.data ?? currentDataId(this) ??
      (this.semanticSpec.datasets.length === 1
        ? this.semanticSpec.datasets[0].id
        : undefined);
    if (findDataset(this, data) === undefined) {
      throw new Error("createGradientPlot requires data or one inferable dataset.");
    }
    const rows = findDataset(this, data);
    const positions = normalizeGradientPositionTypes(
      typedPosition(rows, resolveGradientPosition(args.x, "x") ?? source?.encoding?.x, "createGradientPlot x"),
      typedPosition(rows, resolveGradientPosition(args.y, "y") ?? source?.encoding?.y, "createGradientPlot y")
    );
    if (
      positions.x !== undefined && positions.y !== undefined &&
      positions.orientation === undefined
    ) {
      throw annotateError(new Error(
        "createGradientPlot requires one categorical axis and one quantitative axis."
      ), { code: "invalid-value", candidates: ["x", "y"] });
    }
    const density = resolveGradientDensity(args.density);
    const width = resolveGradientWidth(args.width);
    const gradient = resolveGradientAppearance(args.gradient);
    const center = resolveGradientCenter(args.center);
    const color = normalizeEncoding(args.color, "createGradientPlot color");
    const guides = resolveGradientGuides(args.guides);
    const category = positions.orientation === "vertical"
      ? positions.x
      : positions.orientation === "horizontal"
        ? positions.y
        : undefined;
    const categoryScaleId = typeof category?.scale === "string"
      ? category.scale
      : category?.scale?.id;
    const categoryScale = findSemanticScale(this, categoryScaleId);
    assertFacadeBindingFrame(this, { id, data, mark: { type: "rect" }, coordinate: args.coordinate ?? source?.coordinate,
      bindings: Object.fromEntries(["x", "y"].filter(channel => positions[channel] !== undefined)
        .map(channel => [channel, gradientEncodingArgs(positions[channel])])),
      guides: positions.x !== undefined && positions.y !== undefined ? guides : false });
    let next = categoryScale?.type === "point"
      ? this.editScale({ id: categoryScaleId, type: "band" })
      : this;
    next = next.createRectMark({ id, data })._withMarkConfig(id, {
      ...this.markConfigs[id],
      gradientPlot: {
        materialized: false,
        density,
        width,
        gradient,
        center,
        ...(color === undefined ? {} : { color }),
        guides
      },
      itemFilterable: false,
      stroke: false
    });
    if (positions.x !== undefined) {
      next = next.encodeX({
        ...gradientEncodingArgs(positions.x),
        target: id,
        coordinate: args.coordinate ?? source?.coordinate
      });
    }
    if (positions.y !== undefined) {
      next = next.encodeY({
        ...gradientEncodingArgs(positions.y),
        target: id,
        coordinate: args.coordinate ?? source?.coordinate
      });
    }
    return next.materializeGradientPlot({ id });
  }
);
