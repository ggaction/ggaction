import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { assertAtomicFailures } from "../../../support/program-state.js";

// A drawn mark is never left without a position it needs: in every coordinate
// system and for every mark, removing one is refused before anything changes,
// and the refusal names a call that replaces it.

const rows = [];
let n = 0;
for (const c of ["a", "b", "c", "d", "e"]) {
  for (const s of ["p", "q", "r"]) {
    n += 1;
    rows.push({ c, s, v: 10 + (n * 7) % 23, u: 1 + (n * 3) % 11, w: 1 + (n % 4), t: 15 + n * 0.5 });
  }
}
const base = () => chart().createCanvas({ width: 420, height: 320 }).createData({ id: "d", values: rows });
const items = (program, id) => program.graphicSpec.objects[id]?.items?.length ?? 0;

// kind -> [build, { channel: replacement field }]
const KINDS = {
  scatter: [b => b.createScatterPlot({ id: "p", x: "u", y: "v" }), { x: "t", y: "w" }],
  bar: [b => b.createBarPlot({ id: "p", x: "c", y: { field: "v", aggregate: "sum" } }), { x: "s", y: "u" }],
  line: [b => b.createLinePlot({ id: "p", x: "t", y: "v" }), { x: "u", y: "w" }],
  area: [b => b.createAreaPlot({ id: "p", x: "t", y: "v" }), { x: "u", y: "w" }],
  dot: [b => b.createDotPlot({ id: "p", category: "c", value: "v" }), { x: "u", y: "s" }],
  strip: [b => b.createStripPlot({ id: "p", x: "c", y: "v" }), { x: "s", y: "u" }],
  histogram: [b => b.createHistogram({ id: "p", field: "v" }), { x: "u" }],
  box: [b => b.createBoxPlot({ id: "p", x: "c", y: "v" }), { x: "s", y: "u" }],
  heatmap: [b => b.createHeatmap({ id: "p", x: "c", y: "s", color: "v" }), { x: "w", y: "c" }],
  pie: [b => b.createPiePlot({ id: "p", category: "c", value: "v" }), { theta: "u" }],
  polarScatter: [b => b.createPolarScatterPlot({ id: "p", theta: "u", radius: "v" }), { theta: "t", radius: "w" }],
  rose: [b => b.createRosePlot({ id: "p", category: "c", value: "v" }), { radius: "u" }],
  pointMark: [b => b.createPointMark({ id: "p" }).encodeX({ field: "u" }).encodeY({ field: "v" }), { x: "t", y: "w" }],
  polarPointMark: [b => b.createPointMark({ id: "p" }).encodeTheta({ field: "u" }).encodeR({ field: "v" }), { theta: "t", radius: "w" }],
  arcMark: [b => b.createArcMark({ id: "p" }).encodeTheta({ field: "v" }), { theta: "u" }],
  textMark: [b => b.createTextMark({ id: "p" }).encodeX({ field: "u" }).encodeY({ field: "v" }).encodeText({ field: "c" }), { x: "t", y: "w" }],
  tickMark: [b => b.createTickMark({ id: "p" }).encodeX({ field: "c" }).encodeY({ field: "v" }), { y: "u" }],
  rectMark: [b => b.createRectMark({ id: "p" }).encodeX({ field: "u" }).encodeX2({ field: "w" }).encodeY({ field: "v" }).encodeY2({ field: "t" }), { x2: "t" }],
  densityArea: [b => b.createAreaMark({ id: "p" }).encodeDensity({ field: "v", groupBy: "c", placement: { type: "category" } }), { x: "s", y: "u" }],
  histogramMark: [b => b.createBarMark({ id: "p" }).encodeHistogram({ field: "v" }), { x: "u", y: "u" }]
};

// The refusal says "Replace it with <call>({ target: "<id>", <option>: field })";
// the call it names must draw the mark again with the replacement field.
function namedCall(message) {
  const match = message.match(/with (\w+)\(\{ target: "(\w+)", (?:(\w+): )?field \}\)/);
  assert.ok(match, message);
  return { method: match[1], target: match[2], option: match[3] ?? "field" };
}

for (const [kind, [build, replacements]] of Object.entries(KINDS)) {
  test(`${kind}: removing a needed position is refused and the named call replaces it`, () => {
    const program = build(base());
    assert.ok(items(program, "p") > 0, `${kind} draws before the request`);
    for (const [channel, field] of Object.entries(replacements)) {
      let caught;
      assertAtomicFailures(program, [{
        operation: () => program.removeEncoding({ target: "p", channel }),
        error: error => { caught = error; return true; }
      }]);
      const details = getErrorDetails(caught);
      assert.match(caught.message, new RegExp(`^removeEncoding cannot remove the ${channel} position of mark "p"`));
      assert.equal(details.code, "incompatible-resource", `${kind} ${channel}`);
      assert.equal(details.reason, "position-required", `${kind} ${channel}`);
      assert.equal(details.optionPath, "channel");
      assert.equal(details.resourceId, "p");
      const call = namedCall(caught.message);
      assert.equal(details.use, call.method);
      const replaced = program[call.method]({ target: call.target, [call.option]: field });
      assert.ok(items(replaced, "p") > 0, `${kind}: ${call.method} draws the mark after replacing ${channel}`);
    }
  });
}

test("a series offset a grouped layout needs is refused for every orientation and the named layout drops it", () => {
  const vertical = b => b.createBarPlot({ id: "p", x: "c", y: { field: "v", aggregate: "sum" }, color: { field: "s", layout: "group" } });
  const horizontal = b => b.createBarPlot({ id: "p", y: "c", x: { field: "v", aggregate: "sum" }, color: { field: "s", layout: "group" } });
  const mark = b => b.createBarMark({ id: "p" }).encodeX({ field: "c" }).encodeY({ field: "v", aggregate: "sum" })
    .encodeColor({ field: "s", layout: "group" });
  for (const [build, channel] of [[vertical, "xOffset"], [horizontal, "yOffset"], [mark, "xOffset"]]) {
    const program = build(base());
    assert.throws(() => program.removeEncoding({ channel }), error =>
      getErrorDetails(error)?.reason === "position-required" && getErrorDetails(error)?.use === "layoutSeries" &&
      /layoutSeries\(\{ target: "p", mode: "stack" \}\)/.test(error.message));
    const stacked = program.layoutSeries({ target: "p", mode: "stack" });
    assert.equal(stacked.semanticSpec.layers[0].encoding[channel], undefined);
    assert.ok(items(stacked, "p") > 0);
  }
});

test("a position the mark can do without is removed, and an incomplete mark can still lose a position", () => {
  const rule = base().createRuleMark({ id: "p" }).encodeX({ field: "u" }).encodeY({ field: "v" });
  const vertical = rule.removeEncoding({ channel: "y" });
  assert.equal(vertical.semanticSpec.layers[0].encoding.y, undefined);
  assert.ok(items(vertical, "p") > 0);

  const incomplete = base().createPointMark({ id: "p" }).encodeX({ field: "u" });
  const emptied = incomplete.removeEncoding({ channel: "x" });
  assert.equal(emptied.semanticSpec.layers[0].encoding?.x, undefined);
  assert.equal(items(emptied, "p"), 0);

  const grouped = base().createBarPlot({ id: "p", x: "c", y: { field: "v", aggregate: "sum" }, color: { field: "s", layout: "group" } });
  const plain = grouped.removeEncoding({ channel: "color" });
  assert.equal(plain.semanticSpec.layers[0].encoding.color, undefined);
  assert.ok(items(plain, "p") > 0);
});

test("radius on a point that states its own radius removes that radius in every coordinate system", () => {
  for (const build of [
    b => b.createPolarScatterPlot({ id: "p", theta: "u", radius: "v" }),
    b => b.createScatterPlot({ id: "p", x: "u", y: "v" })
  ]) {
    const sized = build(base()).encodeRadius({ value: 9 });
    const removed = sized.removeEncoding({ channel: "radius" });
    assert.equal(items(removed, "p"), rows.length);
    assert.equal(removed.markConfigs.p?.radius, undefined);
    assert.notDeepEqual(removed.graphicSpec.objects.p.items[0].properties,
      sized.graphicSpec.objects.p.items[0].properties);
  }
});

test("an unknown removable channel is a typed option error that lists the channels", () => {
  const program = KINDS.scatter[0](base());
  assert.throws(() => program.removeEncoding({ channel: "r" }), error => {
    const details = getErrorDetails(error);
    return details.code === "invalid-option" && details.optionPath === "channel" &&
      details.candidates.includes("radius") && details.candidates.includes("x");
  });
});
