import { compileTypeScript } from "../support/typescript.js";
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));

test("declares the shared role words on every complete-plot create action", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "ggaction-role-word-types-"));
  try {
    const file = path.join(directory, "role-words.mts");
    await writeFile(file, `
import type { ChartProgram, CreateBarPlotOptions, CreateHistogramOptions } from ${JSON.stringify(path.join(root, "types/program.js"))};
declare const p: ChartProgram;
const bar: CreateBarPlotOptions = { category: "c", value: { field: "v", aggregate: "sum" } };
const histogram: CreateHistogramOptions = { value: "v", groupBy: "s" };
p.createBarPlot(bar).createHistogram(histogram);
p.createBarPlot({ category: "c", value: { field: "v", aggregate: "sum" } });
p.createBarPlot({ category: "c", value: "v", aggregate: "mean", orientation: "horizontal", groupBy: "s" });
p.createBarPlot({ x: "c", y: "v" });
p.createLinePlot({ category: "c", value: "v", split: "s" });
p.createAreaPlot({ x: "c", y: { field: "v", aggregate: "sum" } });
p.createAreaPlot({ category: "c", value: "v", orientation: "horizontal" });
p.createScatterPlot({ x: "u", value: "v" });
p.createStripPlot({ category: "c", value: "v" });
p.createBoxPlot({ category: "c", value: "v", orientation: "horizontal" });
p.createViolinPlot({ category: "c", value: "v" });
p.createGradientPlot({ category: "c", value: "v" });
p.createIntervalPlot({ category: "c", value: { field: "v", aggregate: "median" } });
p.createRegressionPlot({ x: "u", value: "v" });
p.createHorizonPlot({ x: "t", value: "v", split: "s" });
p.createDotPlot({ x: "c", y: { field: "v", aggregate: "mean" } });
p.createDotPlot({ category: "c", value: "v", aggregate: "mean" });
p.createDumbbellPlot({ y: "c", start: "lo", end: "hi", aggregate: "mean" });
p.createRaincloudPlot({ x: "c", y: "v" });
p.createPiePlot({ category: "c", theta: "v" });
p.createRosePlot({ theta: "c", radius: { field: "v", aggregate: "sum" } });
p.createRadialBarPlot({ theta: "c", radius: "v" });
p.createRadarPlot({ theta: "c", radius: "v", aggregate: "mean", color: "s" });
p.createRadarPlot({ category: "c", value: { field: "v", aggregate: "mean" } });
p.createPyramidPlot({ category: "c", value: "v" });
p.createHistogram({ value: "v", category: "s" });
p.createHistogram({ x: { field: "v" } });
p.createDensityPlot({ y: "v", category: "s" });
p.createECDFPlot({ value: "v", split: "s" });
p.createRugPlot({ value: "v", orientation: "horizontal" });
p.createHeatmap({ category: "c", y: "s", value: { field: "v", aggregate: "mean" } });
p.createHeatmap({ x: "c", y: "s", color: { field: "v", aggregate: "mean" } });
p.createPolarScatterPlot({ category: "c", value: "v" });
p.createPolarLinePlot({ theta: "t", value: "v", groupBy: "s" });
p.createWaterfallPlot({ category: "c", y: "v", role: "r" });
p.createOHLCPlot({ category: "t", low: "lo", high: "hi", open: "lo", close: "hi" });
p.createTrailPlot({ x: "t", value: "v", width: "w" });
p.createTextPlot({ category: "c", value: "v", text: "label" });
p.createLinePlot({ x: "t", y: "v", strokeDash: { field: "s" } });
// @ts-expect-error a value needs a category on a bar
p.createBarPlot({ value: "v" });
// @ts-expect-error a histogram takes no summary
p.createHistogram({ value: { field: "v", aggregate: "mean" } });
// @ts-expect-error a dot position names a field
p.createDotPlot({ x: 1, y: "v" });
`);
    const result = compileTypeScript(["--noEmit", "--strict", "--skipLibCheck", "--target", "ES2022",
      "--module", "NodeNext", "--moduleResolution", "NodeNext", file
    ], { encoding: "utf8", cwd: root });
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
