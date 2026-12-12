// Import once to register this application-specific action on the full program.
import { action, registerExtension } from "ggaction/extension";

const switchCategoryMark = action(
  { op: "switchCategoryMark", description: "Switch a grouped summary between bars and points." },
  function ({ target, to, fill, radius, ...extra } = {}) {
    if (Object.keys(extra).length || !["bar", "point"].includes(to) ||
        (radius !== undefined && (to !== "point" || !Number.isFinite(radius) || radius <= 0))) {
      throw new Error("Choose bar or point and supply a positive radius only for points.");
    }
    const { layers, datasets, guides, scales } = this.semanticSpec;
    const [layer] = layers;
    if (layers.length !== 1 || (target !== undefined && target !== layer.id) ||
        Object.keys(guides).length || !["bar", "point"].includes(layer.mark.type) ||
        layer.mark.type === to) {
      throw new Error("Switch one guide-free bar or point layer to the other type.");
    }
    const { x, y, ...other } = layer.encoding;
    const summary = datasets.find(d => d.id === layer.data)?.transform?.[0];
    const vertical = scales.find(scale => scale.id === y?.scale);
    if (Object.keys(other).length || x?.fieldType !== "nominal" || y?.fieldType !== "quantitative" ||
        ![undefined, "sum", "mean", "median", "min", "max"].includes(y.aggregate) ||
        vertical?.type !== "linear" || summary?.type !== "summary" ||
        summary.groupBy?.length !== 1 || summary.groupBy[0] !== x.field ||
        !summary.aggregates.some(aggregate => aggregate.as === y.field)) {
      throw new Error("Use one nominal x group and a linear y field from createSummaryData.");
    }

    const plot = {
      id: layer.id, data: layer.data, coordinate: layer.coordinate, guides: false,
      x: { field: x.field, fieldType: "nominal", scale: { id: x.scale } },
      y: { field: y.field, scale: { id: y.scale } }
    };
    const next = this.removeMark({ target: layer.id })
      .editScale({ id: x.scale, type: to === "bar" ? "band" : "point" })
      .editScale({ id: y.scale, nice: to === "bar" });
    const style = fill === undefined ? {} : { fill };
    const changed = to === "bar"
      ? next.createBarPlot({ ...plot, bar: { ...style, stroke: false } })
      : next.createScatterPlot({ ...plot, point: { ...style, radius: radius ?? 4, opacity: 1 } });
    return x.categoryOrder === undefined ? changed
      : changed.orderCategories({ target: layer.id, channel: "x", ...x.categoryOrder });
  }
);

registerExtension({ name: "category-mark-example", actions: { switchCategoryMark } });
