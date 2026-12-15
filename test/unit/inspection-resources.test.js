import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../src/index.js";
import { hconcat } from "../../src/composition.js";
import { comparePrograms, getDatasetSchema, inspectProgram, listPlots, listResources } from "../../src/inspection.js";

const rows = [
  { c: "a", g: "x", v: 1, u: 2 }, { c: "b", g: "y", v: 3, u: 4 }, { c: "a", g: "y", v: 5, u: 1 },
  { c: "b", g: "x", v: 2, u: 7 }, { c: "c", g: "x", v: 9, u: 3 }, { c: "c", g: "y", v: 4, u: 6 }
];
const base = () => chart().createCanvas().createData({ id: "d", values: rows });

// The options naming a listed resource in a call, scoped to its view.
function named(entry, options) {
  if (entry.childPath === undefined) return options;
  const { target, ...rest } = options;
  return { ...rest, target: { childPath: entry.childPath, ...(target === undefined ? {} : { id: target }) } };
}

test("listResources names every resource by its id with the calls that edit and remove it", () => {
  const program = base()
    .filterData({ id: "f", source: "d", field: "v", range: { min: 0 } })
    .createScatterPlot({ id: "s", data: "f", x: "u", y: "v", color: "g" })
    .createRegression({ groupBy: false })
    .createTitle({ text: "T" });
  const resources = listResources(program);
  const find = (kind, id) => resources.find(entry => entry.kind === kind && entry.id === id);
  assert.deepEqual(find("plot", "s"), { kind: "plot", id: "s", plotKind: "point", mark: "point",
    edit: "editPlot", remove: "removeMark", address: { target: "s" }, switch: "switchMark" });
  // A part the plot made is the plot's to revise and remove.
  assert.equal(find("mark", "sRegressionLines").plot, "s");
  assert.deepEqual(find("mark", "sRegressionLines").address, { target: "s" });
  assert.deepEqual(find("data", "d").address, { source: "d" });
  assert.equal(find("data", "d").edit, "reviseData");
  assert.equal(find("data", "f").edit, "editDerivedData");
  assert.equal(find("data", "sRegressionData").owner, "s");
  assert.equal(find("data", "sRegressionData").edit, "editPlot");
  assert.equal(find("scale", "x").edit, "editScale");
  assert.ok(find("scale", "x").usedBy.includes("s"));
  assert.deepEqual(find("guide", "axis.x"), { kind: "guide", id: "axis.x", guide: "axis", scale: "x",
    edit: "editXAxis", remove: "removeXAxis", address: {} });
  assert.deepEqual(find("guide", "legend.color").address, { channel: "color" });
  assert.equal(find("guide", "title").edit, "editTitle");
  // The named calls run.
  program[find("scale", "x").edit]({ ...find("scale", "x").address, domain: [0, 20] });
  program[find("guide", "legend.color").edit]({ ...find("guide", "legend.color").address, title: "Group" });
  program[find("guide", "legend.color").remove](find("guide", "legend.color").removeOptions);
  program[find("guide", "grid.horizontal").remove](find("guide", "grid.horizontal").removeOptions);
  program[find("guide", "axis.x").edit]({ title: "U" });
  program[find("data", "f").edit]({ ...find("data", "f").address, definition: { type: "filter", field: "v", range: { min: 2 } } });
  program[find("mark", "sRegressionLines").edit]({ ...find("mark", "sRegressionLines").address, color: "c" });
  const removed = program[find("plot", "s").remove](find("plot", "s").address);
  assert.equal(listPlots(removed).length, 0);
});

test("listPlots and listResources on a composition list each view's plots with the childPath that names them", () => {
  const program = hconcat({ programs: [
    base().createBoxPlot({ id: "m", x: "c", y: "v" }),
    base().createScatterPlot({ id: "s", x: "u", y: "v" })
  ] });
  assert.deepEqual(listPlots(program).map(plot => [plot.id, plot.childPath]), [["m", ["view-1"]], ["s", ["view-2"]]]);
  assert.deepEqual(listPlots(program, { childPath: ["view-2"] }).map(plot => [plot.id, plot.childPath]), [["s", ["view-2"]]]);
  const plot = listResources(program).find(entry => entry.kind === "plot" && entry.id === "s");
  assert.deepEqual(plot.childPath, ["view-2"]);
  const next = program[plot.edit](named(plot, { ...plot.address, color: "g" }));
  assert.equal(next.children["view-2"].semanticSpec.layers.find(layer => layer.id === "s").encoding.color.field, "g");
});

test("inspectProgram reports each decision that waits with the call that brings it back", () => {
  const program = base()
    .createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "sum" }, color: "g" })
    .editLegendTitle({ title: "Grp!" })
    .removeEncoding({ channel: "color" });
  const [finding] = inspectProgram(program).findings.filter(item => item.reason === "legend-title-waiting");
  assert.equal(finding.code, "authored-state-kept");
  assert.equal(finding.use, "editPlot");
  assert.deepEqual(finding.resource, { kind: "mark", id: "bars" });
  const back = program[finding.use]({ target: "bars", color: "g" });
  assert.equal(back.semanticSpec.guides.legend.color.title, "Grp!");
  assert.equal(inspectProgram(back).findings.some(item => item.reason === "legend-title-waiting"), false);

  const ordered = base().createBarPlot({ id: "bars", x: "c", y: "v" })
    .orderCategories({ channel: "x", values: ["b", "a"] }).editPlot({ x: "g" });
  const [order] = inspectProgram(ordered).findings.filter(item => item.reason === "order-waiting");
  assert.equal(order.use, "editPlot");
  const shown = ordered[order.use]({ target: "bars", x: "c" });
  assert.deepEqual(shown.semanticSpec.layers.find(layer => layer.id === "bars").encoding.x.categoryOrder.values, ["b", "a"]);
  assert.equal(inspectProgram(shown).findings.some(item => item.reason === "order-waiting"), false);
});

test("inspectProgram says before rendering what will not draw as asked", () => {
  const clipped = base().createScatterPlot({ id: "s", x: "u", y: "v" }).editScale({ target: "x", domain: [0, 3] });
  const [clip] = inspectProgram(clipped).findings.filter(item => item.code === "clipped-items");
  assert.equal(clip.reason, "outside-clip");
  assert.deepEqual(clip.resource, { kind: "mark", id: "s" });
  assert.match(clip.message, /^3 items fall outside the plot of mark "s"/);
  assert.equal(inspectProgram(clipped[clip.use]({ target: "x", domain: [0, 10] })).findings.some(item => item.code === "clipped-items"), false);

  const empty = base().filterData({ id: "f", source: "d", field: "v", range: { min: 100 } })
    .createPointMark({ id: "p", data: "f" })
    .encodeX({ field: "u", scale: { domain: [0, 1] } }).encodeY({ field: "v", scale: { domain: [0, 1] } });
  const [nothing] = inspectProgram(empty).findings.filter(item => item.code === "empty-mark");
  assert.equal(nothing.reason, "no-items");
  assert.match(nothing.message, /its data has no rows/);

  assert.deepEqual(inspectProgram(base().createScatterPlot({ id: "s", x: "u", y: "v" })).findings, []);
});

test("inspectProgram names the preparation a renderer needs before it draws", async () => {
  const { render, prepareShadowRendering } = await import("../../src/index.js");
  const shadowed = base().createScatterPlot({ id: "s", x: "u", y: "v" })
    .editPointMark({ shadow: { color: "rgba(20,40,60,.5)", offsetX: 3, offsetY: -2, blurRadius: 4 } });
  const [finding] = inspectProgram(shadowed).findings.filter(item => item.code === "preparation-required");
  assert.equal(finding.reason, "shadow-preparation");
  assert.equal(finding.use, "prepareShadowRendering");
  assert.equal(typeof { render, prepareShadowRendering }[finding.use], "function");
  assert.match(finding.message, /6 shadowed graphics/);
});

test("comparePrograms names each changed path with its value before and after", () => {
  const bar = base().createBarPlot({ id: "m", x: "c", y: { field: "v", aggregate: "sum" } });
  const [fill] = comparePrograms(bar, bar.editBarMark({ fill: "red" })).changes;
  assert.deepEqual(fill.differences, [{ path: "config.barAppearance.fill", after: "red" }]);
  const changes = comparePrograms(bar, bar.editPlot({ aggregate: "mean" })).changes;
  const mark = changes.find(change => change.resource.id === "m");
  assert.deepEqual(mark.differences, [{ path: "semantic.encoding.y.aggregate", before: "sum", after: "mean" }]);
  const scale = comparePrograms(bar, bar.editScale({ target: "y", domain: [0, 10] })).changes
    .find(change => change.resource.kind === "scale");
  assert.deepEqual(scale.differences[0], { path: "semantic.domain", before: "auto", after: [0, 10] });
});

test("inspection names a plot's parts and datasets by the plot and its editor", () => {
  const program = chart().createCanvas().createData({ id: "d", values: [{ c: "a", v: 1 }, { c: "a", v: 3 }, { c: "b", v: 2 }, { c: "b", v: 5 }] })
    .createBoxPlot({ id: "m", x: "c", y: "v" })
    .createPointMark({ id: "e" }).encodeX({ field: "c" }).encodeY({ field: "v" });
  const marks = inspectProgram(program).views.filter(view => view.owner.kind === "mark")
    .map(view => [view.owner.id, view.plot, view.edit]);
  assert.deepEqual(marks.find(([id]) => id === "mWhisker"), ["mWhisker", "m", "editPlot"]);
  assert.deepEqual(marks.find(([id]) => id === "m"), ["m", undefined, "editPlot"]);
  assert.deepEqual(marks.find(([id]) => id === "e"), ["e", undefined, "editPlot"]);
  const dot = chart().createCanvas().createData({ id: "d", values: [{ c: "a", v: 1 }, { c: "b", v: 2 }] })
    .createDotPlot({ id: "m", category: "c", value: "v", summary: "mean" });
  const schema = getDatasetSchema(dot, { data: "mSummaryData" });
  assert.deepEqual([schema.owner, schema.edit], ["m", "editPlot"]);
  assert.ok(dot[schema.edit]({ target: schema.owner, summary: "median" }));
});
