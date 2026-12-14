import { compileTypeScript } from "../support/typescript.js";
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../../", import.meta.url));
test("area endpoint declarations accept mixed bounds and reject ambiguous constant pairs", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "ggaction-area-types-"));
  try {
    const file = path.join(directory, "area.mts");
    await writeFile(file, `
import type { ChartProgram, FillPaint } from ${JSON.stringify(path.join(root, "types/program.js"))};
import type { BasicChartProgram } from ${JSON.stringify(path.join(root, "types/basic.js"))};
declare const program: ChartProgram;
declare const basic: BasicChartProgram;
program.createAreaPlot({ x: "time", y: "value" }).layoutSeries({ mode: "center" });
program.createAreaPlot({ x: { field: "value", scale: { type: "log" } }, y: "time", valueChannel: "x", baseline: 1 });
program.createAreaPlot({ x: "time", y: { lower: { datum: 0 }, upper: "value" }, missing: "break" });
program.createAreaPlot({ x: "time", y: "value", groupBy: "group", layout: "wiggle" });
program.createAreaPlot({ x: {field:"time",fieldType:"temporal",temporalUnit:"timestamp"}, y: {lower:"value",upper:{datum:0}}, layout:"wiggle" });
program.encodeColor({field:"group",layout:"wiggle"});
// @ts-expect-error wiggle is vertical only
program.createAreaPlot({x:"value",y:"time",valueChannel:"x",layout:"wiggle"});
// @ts-expect-error wiggle needs numerical independent positions
program.createAreaPlot({x:{field:"category",fieldType:"nominal"},y:"value",layout:"wiggle"});
// @ts-expect-error wiggle uses zero baseline thickness
program.createAreaPlot({x:"time",y:"value",baseline:1,layout:"wiggle"});
// @ts-expect-error wiggle baseline includes zero
program.createAreaPlot({x:"time",y:{field:"value",scale:{type:"log"}},layout:"wiggle"});
// @ts-expect-error wiggle cannot use two independent endpoints
program.createAreaPlot({x:"time",y:{lower:"lo",upper:"hi"},layout:"wiggle"});
// @ts-expect-error wiggle is not a bar mode
basic.layoutSeries({mode:"wiggle"});
// @ts-expect-error histogram does not support wiggle
program.createHistogram({field:"value",color:{field:"group",layout:"wiggle"}});
basic.encodeGroup({ fields: ["series", "region"] }).layoutSeries({ mode: "stack" });
// @ts-expect-error Area belongs to the full entry
basic.createAreaPlot({ x: "time", y: "value" });
// @ts-expect-error Bar does not support center
basic.layoutSeries({ mode: "center" });
// @ts-expect-error layout mode is required
program.layoutSeries({});
// @ts-expect-error no encodeLayout alias
program.encodeLayout({ mode: "stack" });
// @ts-expect-error Area does not support group placement
program.createAreaPlot({ x: "time", y: "value", layout: "group" });
// @ts-expect-error both endpoints cannot be constants
program.createAreaPlot({ x: "time", y: { lower: { datum: 0 }, upper: { datum: 1 } } });
// @ts-expect-error range and baseline cannot both own the endpoints
program.createAreaPlot({ x: "time", y: { lower: "lo", upper: "hi" }, baseline: 0 });
program.createAreaPlot({ x: { field: "time", fieldType: "nominal" }, y: "value" });
// @ts-expect-error quantitative independent positions cannot use temporal scales
program.createAreaPlot({ x: { field: "time", fieldType: "quantitative", scale: { type: "time" } }, y: "value" });
// @ts-expect-error temporal units require a temporal field role
program.createAreaPlot({ x: { field: "time", temporalUnit: "seconds" }, y: "value" });
// A summarized value is drawn from its rows summarized first.
program.createAreaPlot({ x: "time", y: { field: "value", aggregate: "sum" } });
program.createAreaPlot({ x: "value", y: { field: "category", fieldType: "ordinal", scale: { type: "point" } }, valueChannel: "x" });
// @ts-expect-error categorical positions cannot use quantitative scales
program.createAreaPlot({ x: { field: "category", fieldType: "nominal", scale: { type: "log" } }, y: "value" });
const fill: FillPaint = { type: "linear-gradient", from: { x: 0, y: 1 }, to: { x: 0, y: 0 }, stops: [{ offset: 0, color: "white" }, { offset: 1, color: "orange" }] };
program.createAreaMark({ fill });
program.editAreaMark({ fill });
program.createAreaPlot({ x: "time", y: "value", area: { fill } });
program.createDensityPlot({ field: "value", area: { fill } });
program.createViolinPlot({ x: "group", y: "value", area: { fill } });
program.createErrorBand({ x: { field: "time" }, y: { field: "value" }, fill });
program.editErrorBand({ fill });
program.editErrorBand({ fill: false });
// @ts-expect-error Stroke is still a solid string, not FillPaint
program.editAreaMark({ stroke: fill });
// Filled Arc marks share the same public FillPaint contract.
program.editArcMark({ fill });
program.createAreaMark({ missing: "break" });
program.editAreaMark({ missing: "error" });
program.encodeYRange({ lower: "value", upper: { datum: 0 } });
program.encodeXRange({ lower: { datum: 1 }, upper: "value", scale: { type: "log" } });
program.encodeX2({ datum: 1 });
program.encodeY2({ datum: 0 });
// Shared range encoders also serve Rect/Rule; Area's minimum field is runtime-checked.
program.encodeYRange({ lower: { datum: 1 }, upper: { datum: 2 } });
// @ts-expect-error constants are quantitative
program.encodeXRange({ lower: { datum: 1 }, upper: "value", fieldType: "temporal" });
// @ts-expect-error datum must be numeric
program.encodeYRange({ lower: "value", upper: { datum: "zero" } });
// @ts-expect-error closed missing vocabulary
program.editAreaMark({ missing: "zero" });
// @ts-expect-error unsupported missing-value field shorthand
program.createAreaMark({ missing: false });
`);
    const result = compileTypeScript(["--noEmit", "--strict", "--skipLibCheck",
      "--target", "ES2022", "--module", "NodeNext", "--moduleResolution", "NodeNext", file], { encoding: "utf8", cwd: root });
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
