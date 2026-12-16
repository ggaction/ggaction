import { chart } from "../../src/index.js";

// Each change to the chart is one call appended to the program; no earlier
// call is read or rewritten.
export function createEditedSales(rows) {
  const bars = chart()
    .createCanvas({ width: 640, height: 400 })
    .createData({ id: "sales", values: rows })
    .createBarPlot({ category: "region", value: { field: "revenue", aggregate: "sum" } })
    .createTitle({ text: "Revenue by region" });

  const horizontal = bars.editPlot({ orientation: "horizontal" });
  const averaged = horizontal.editPlot({ value: { field: "revenue", aggregate: "mean" } });
  const dots = averaged.switchMark({ to: "point" });
  const retitled = dots.editTitle({ text: "Mean revenue by region" });
  return { bars, horizontal, averaged, dots, retitled };
}
