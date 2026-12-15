import { chart } from "../../src/index.js";

export const values = [[0, 0, 1, 2, 30], [1, 2, 2, 3, 35], [0, 1, 4, 5, 40], [2, 3, 5, 8, 45], [1, 2, 6, 10, 50]]
  .flatMap((observations, x) => observations.map(value => ({ x, value })));
const method = { type: "bootstrap", seed: 1 };

export function createBootstrapMeanCI() {
  return chart()
    .createCanvas({ width: 320, height: 220, margin: 20 })
    .createData({ values })
    .createSummaryData({ id: "intervals", groupBy: "x", aggregates: [
      { field: "value", op: "mean", as: "mean" },
      { field: "value", op: { op: "ciLower", method }, as: "lower" },
      { field: "value", op: { op: "ciUpper", method }, as: "upper" }
    ] })
    .createAreaPlot({ x: { field: "x", scale: { domain: [0, 4], nice: false } },
      y: { lower: "lower", upper: "upper", scale: { domain: [0, 40], nice: false } }, guides: false })
    .editAreaMark({ opacity: 0.3 })
    .createLineMark({ id: "meanLine", stroke: "#4c78a8", strokeWidth: 2 })
    .encodeX({ field: "x", scale: { id: "x" } })
    .encodeY({ field: "mean", scale: { id: "y" } });
}
