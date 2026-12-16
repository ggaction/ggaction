import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";
import { annotateError } from "../../../../src/core/diagnostics.js";
import { inspectProgram, describeAction } from "../../../../src/inspection.js";

const values = Array.from({ length: 24 }, (_, i) => ({
  x: i % 4, y: (i * 7) % 5 + 1, v: i + 1, c: "abc"[i % 3], f: "uvw"[i % 3]
}));
const scatter = canvas => chart().createCanvas(canvas).createData({ id: "d", values })
  .createScatterPlot({ id: "m", x: "x", y: "y", color: "c" });
const size = program => program.graphicSpec.objects.canvas.properties;

test("a shared legend moved into the plots of a small facet makes the figure grow, and an exact layout refuses", () => {
  const small = scatter({ width: 200, height: 150 }).facet({ field: "f", guides: { legend: "shared" } });
  const inside = small.editLegend({ position: "top-left" });
  assert.ok(size(inside).width > 200 && size(inside).height >= 150, `${size(inside).width}×${size(inside).height}`);
  assert.ok(inspectProgram(inside).findings.some(finding => finding.code === "canvas-grown"));
  // A figure with room is left at the size asked.
  const roomy = scatter({}).facet({ field: "f", guides: { legend: "shared" } }).editLegend({ position: "top-left" });
  assert.deepEqual([size(roomy).width, size(roomy).height], [640, 400]);
  assert.throws(() => scatter({ width: 200, height: 150, layout: "strict" }).facet({ field: "f", guides: { legend: "shared" } })
    .editLegend({ position: "top-left" }), error => typeof getErrorDetails(error)?.reason === "string");
});

test("fitCanvas reports what it did: measured margins, in few probes, centred on request", () => {
  const wide = { margin: { top: 60, right: 160, bottom: 90, left: 110 } };
  const fitted = scatter(wide).fitCanvas();
  const result = fitted.materializationConfigs.fitting.result;
  assert.equal(result.status, "fit");
  assert.equal(result.unfitted, undefined);
  // The margins are solved from measured extents: at most three probes, and
  // the program the last probe laid out is the one returned.
  assert.ok(result.iterations <= 3, String(result.iterations));
  assert.ok(Object.values(result.margin).every((value, index) => value <= Object.values(wide.margin)[index]));
  const exact = scatter({ ...wide, layout: "strict" }).fitCanvas();
  assert.deepEqual(exact.materializationConfigs.fitting.result.margin, result.margin);
  // A side whose ink stands against the Canvas edge is at its least: a quarter pixel less is refused.
  assert.throws(() => exact.editCanvas({ margin: { ...result.margin, right: result.margin.right - 0.25 } }));
  // Measured layout holds every guide at the floor: one probe settles it.
  const floor = scatter({}).fitCanvas().materializationConfigs.fitting.result;
  assert.deepEqual([floor.status, floor.iterations, floor.margin], ["fit", 1, { top: 0, right: 0, bottom: 0, left: 0 }]);
  // Centred on a Canvas of a fixed size: opposite margins are equal, each the larger of the two.
  const centred = scatter(wide).fitCanvas({ align: "center" }).materializationConfigs.fitting.result;
  assert.equal(centred.status, "fit");
  assert.deepEqual(centred.margin, { top: Math.max(result.margin.top, result.margin.bottom), bottom: Math.max(result.margin.top, result.margin.bottom),
    left: Math.max(result.margin.left, result.margin.right), right: Math.max(result.margin.left, result.margin.right) });
  assert.equal(scatter(wide).fitCanvas({ align: "center" }).fitCanvas({ align: "center" }).materializationConfigs.fitting.result.status, "fit");
});

test("a fit probe passes on an error that is not the layout's answer", () => {
  class Observed extends chart().constructor {}
  const program = new Observed({ ...scatter({ margin: 80 }) });
  const editCanvas = Observed.prototype.editCanvas;
  Observed.prototype.editCanvas = function (args) {
    if (this.context.strictGuideLayout === true) throw new TypeError("not a layout answer");
    return editCanvas.call(this, args);
  };
  assert.throws(() => program.fitCanvas(), /not a layout answer/);
  // Only a refusal the layout typed for room is an answer; a plain Error is not.
  Observed.prototype.editCanvas = function (args) {
    if (this.context.strictGuideLayout === true) throw new Error("the guides need more room");
    return editCanvas.call(this, args);
  };
  assert.throws(() => program.fitCanvas(), /the guides need more room/);
  Observed.prototype.editCanvas = function (args) {
    if (this.context.strictGuideLayout === true) throw annotateError(new Error("the guides need more room"), { reason: "guide-space" });
    return editCanvas.call(this, args);
  };
  const kept = program.fitCanvas().materializationConfigs.fitting.result;
  assert.equal(kept.status, "unfitted");
  assert.deepEqual(kept.unfitted.map(entry => [entry.side, entry.message]),
    ["top", "right", "bottom", "left"].map(side => [side, "the guides need more room"]));
  assert.deepEqual(kept.margin, { top: 80, right: 80, bottom: 80, left: 80 });
});

test("calls made without a target or data are reported with what they could have meant", () => {
  const rows = [{ c: "a", v: 1 }, { c: "b", v: 3 }], other = [{ k: "x", w: 5 }];
  const two = chart().createCanvas().createData({ id: "d", values: rows }).createData({ id: "e", values: other })
    .createBarPlot({ id: "bars", x: "c", y: "v" }).createLinePlot({ id: "trend", data: "d", x: "c", y: "v" });
  const edited = two.encodeColor({ value: "#c2410c" }).editBarMark({ fill: "#0f766e" }).encodeOpacity({ target: "bars", value: 0.5 });
  const resolved = inspectProgram(edited).findings.filter(finding => finding.code === "resolved-target");
  assert.deepEqual(resolved.map(finding => [finding.reason, finding.resource.kind, finding.resource.id, finding.candidates]), [
    ["only-candidate", "data", "d", ["d", "e"]],
    ["current-mark", "mark", "trend", ["bars", "trend"]],
    ["only-candidate", "mark", "bars", ["bars", "trend"]]
  ]);
  assert.match(resolved[1].message, /^encodeColor without target acted on the mark made last, "trend", of the 2 plots/);
  // One plot and one dataset leave nothing to report.
  const one = chart().createCanvas().createData({ id: "d", values: rows }).createBarPlot({ id: "bars", x: "c", y: "v" }).encodeColor({ value: "red" });
  assert.deepEqual(inspectProgram(one).findings.filter(finding => finding.code === "resolved-target"), []);
  // Before the call is made, the dry run says the same.
  const dry = describeAction(two, { action: "encodeOpacity", options: { value: 0.5 }, execute: true });
  const finding = dry.checks.find(check => check.name === "target").findings[0];
  assert.deepEqual([finding.reason, finding.resource.id, finding.candidates], ["current-mark", "trend", ["bars", "trend"]]);
  const data = describeAction(two, { action: "createScatterPlot", options: { id: "pts", x: "c", y: "v" }, execute: true });
  assert.deepEqual(data.checks.find(check => check.name === "target").findings.map(found => [found.reason, found.resource.kind, found.resource.id, found.candidates]),
    [["only-candidate", "data", "d", ["d", "e"]]]);
});
