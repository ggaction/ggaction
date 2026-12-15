import { chart } from "../../src/index.js";

export const values = Array.from({ length: 9 }, (_, group) => [1, 2, 1].map((value, x) => ({
  series: `band-${group}`, x, value, level: 10 + 1010 * group
}))).flat();
export const colorRange = ["#D9D9F3", "#00BFFF", "#0276FD", "#000080", "#000080", "#0276FD", "#00BFFF", "#D9D9F3"];

export function createContinuousAreaColor() {
  return chart()
    .createCanvas({ width: 320, height: 220, margin: 20 })
    .createData({ values })
    .createAreaPlot({
      x: { field: "x", scale: { domain: [0, 2], nice: false } },
      y: { field: "value", scale: { domain: [0, 20], nice: false } }, guides: false
    })
    .encodeGroup({ fields: ["series"] })
    .encodeColor({ field: "level", fieldType: "quantitative", scale: {
      domain: [10, 8090], range: colorRange, interpolate: "hcl", whitePoint: "d50"
    } })
    .layoutSeries({ mode: "stack" })
    .editAreaMark({ opacity: 0.7 });
}
