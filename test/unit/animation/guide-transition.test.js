import test from "node:test";
import assert from "node:assert/strict";
import { chart, hconcat } from "../../../src/index.js";
import { chart as basicChart } from "../../../src/basic.js";
import { planTransition, sampleTransition, serializeAnimation, deserializeAnimation, exportAnimationFrames } from "../../../src/animation.js";
import { exportTransitionPlan, restoreTransitionPlan } from "../../../src/animation/planner.js";
import { animationFrameProvenance } from "../../../src/animation/frameProvenance.js";
import { within } from "../../support/numeric-assertions.js";

const base = () => chart().createCanvas({ width: 500, height: 400, margin: 80 })
  .createData({ id: "d", values: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 10, y: 10 }], keyField: "id" })
  .createPointMark({ id: "points", data: "d" }).encodeX({ field: "x" }).encodeY({ field: "y" });
const axis = (values = [0, 5, 10]) => base().createXAxis({ ticksAndLabels: { values }, title: false });
const plan = (from, to) => planTransition({ from, to, options: { durationMs: 100, easing: "linear" } });
const near = within(1e-10);
const guides = frame => frame.decisions.flatMap((decision, index) => decision.guideKey === undefined ? []
  : [{ decision, node: frame.scene.nodes[index], key: JSON.parse(decision.guideKey) }]);

test("Basic native guides use the same typed transition and offline owner", () => {
  const base = basicChart().createCanvas().createData({ values: [{ x: 0, y: 0 }, { x: 10, y: 10 }] }).createPointMark();
  const at = max => base.encodeX({ field: "x", scale: { domain: [0, max], nice: false } })
    .encodeY({ field: "y" }).createVerticalGrid({ values: [5] });
  const prepared = plan(at(10), at(20));
  const frame = sampleTransition(prepared, 50);
  assert.equal(guides(frame).length, 1);
  assert.equal(guides(frame)[0].decision.kernel, "guide-geometry");
  assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(prepared)).plan, 50), frame);
});

test("public guide samples interpolate semantic scale before forward mapping and preserve endpoints", () => {
  const from = axis(), to = from.editScale({ id: "x", domain: [0, 20] });
  const prepared = plan(from, to), middle = sampleTransition(prepared, 50);
  assert.strictEqual(sampleTransition(prepared, 0).graphicSpec, from.graphicSpec);
  assert.strictEqual(sampleTransition(prepared, 100).graphicSpec, to.graphicSpec);
  const tick = guides(middle).find(value => value.key[3] === "ticks" && value.key[4] === 5);
  assert.equal(tick.decision.kernel, "guide-geometry");
  near(tick.node.properties.x1, 80 + 340 * 5 / 15);
  assert.notEqual(tick.node.properties.x1, (250 + 165) / 2);
  assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(prepared)).plan, 50), middle);
});

test("new raw tick values enter while same-value label spelling crossfades under one guide key", () => {
  const from = axis([0, 10]);
  const to = from.editXAxis({ ticksAndLabels: { values: [0, 5, 10], labels: { labelMap: [{ value: 10, label: "Maximum" }] } } });
  const middle = sampleTransition(plan(from, to), 50);
  assert.equal(middle.decisions.filter(value => value.kind === "enter").length, 2);
  assert.equal(middle.decisions.filter(value => value.kind === "exit").length, 0);
  const label = guides(middle).find(value => value.key[3] === "labels" && value.key[4] === 10);
  assert.equal(label.decision.kind, "crossfade");
  assert.equal(label.decision.reason, "appearance");
  assert.equal(label.node.type, "weighted-blend");
  assert.equal(label.node.properties.sources.length, 2);
});

test("duplicate raw guide values keep separate enters and exits with explicit ambiguity", () => {
  const from = base().createXAxisTicks({ values: [0, 5, 5] }), to = from.editScale({ id: "x", domain: [0, 20] });
  const middle = sampleTransition(plan(from, to), 50);
  const ambiguous = middle.decisions.filter(value => value.reason === "guide-ambiguity");
  assert.equal(ambiguous.filter(value => value.kind === "enter").length, 2);
  assert.equal(ambiguous.filter(value => value.kind === "exit").length, 2);
  assert.ok(ambiguous.every(value => value.kind === "enter" || value.kind === "exit"));
  assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(plan(from, to))).plan, 50), middle);
});

test("guide meaning survives sampled endpoints, labelled views, repeated rebases and offline restore", () => {
  const from = axis(), to = from.editScale({ id: "x", domain: [0, 20] });
  let frame = sampleTransition(plan(from, to), 25);
  for (let index = 0; index < 30; index++) {
    const next = plan(frame, index % 2 ? from : to);
    assert.strictEqual(sampleTransition(next, 0), frame);
    frame = sampleTransition(next, 50);
    assert.ok(guides(frame).some(value => value.decision.kernel === "guide-geometry"));
    assert.ok(!Object.hasOwn(animationFrameProvenance(frame), "plan"));
  }
  const next = plan(frame, to), labelled = exportAnimationFrames(next, { timesMs: [0, 50, 100] });
  assert.equal(labelled[1].timeMs, 50);
  assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(next)).plan, 50), sampleTransition(next, 50));
  assert.strictEqual(sampleTransition(plan(labelled[0], to), 0), labelled[0]);
  const renamed = from.editXAxisLabels({ labelMap: [{ value: 5, label: "Five" }] });
  const faded = sampleTransition(plan(from, renamed), 50);
  assert.ok(guides(sampleTransition(plan(faded, to), 50)).some(value => value.decision.kind === "crossfade"));
});

test("scoped guides use explicit child namespaces while reordered panels retain each owner", () => {
  const unit = axis([0, 10]);
  const from = hconcat({ id: "panels", programs: [{ id: "left", program: unit }, { id: "right", program: unit }] });
  const to = hconcat({ id: "panels", programs: [{ id: "right", program: unit.editCanvas({ width: 600 }) }, { id: "left", program: unit }] });
  const states = guides(sampleTransition(plan(from, to), 50));
  assert.equal(states.length, 10);
  assert.equal(new Set(states.map(value => value.decision.guideKey)).size, 10);
  assert.deepEqual(new Set(states.map(value => value.key[1][0])), new Set(["panels-left", "panels-right"]));
});

test("polar rules and circles replay native guide values across Canvas resize", () => {
  const from = chart().createCanvas({ width: 500, height: 500, margin: 100 })
    .createData({ values: [{ a: 0, r: 0 }, { a: 10, r: 10 }] }).createPointMark()
    .encodeTheta({ field: "a" }).encodeR({ field: "r" })
    .createThetaAxis({ ticksAndLabels: { values: [0, 5, 10] }, title: false })
    .createRadialAxis({ angle: 90, ticksAndLabels: { values: [0, 5, 10] }, title: false })
    .createGrid({ theta: { values: [0, 5, 10] }, radial: { values: [0, 5, 10] } });
  const prepared = plan(from, from.editCanvas({ width: 600, height: 600 })), middle = sampleTransition(prepared, 50);
  const states = guides(middle);
  assert.equal(states.length, 19);
  assert.ok(states.every(value => value.decision.kernel === "guide-geometry"));
  assert.ok(states.some(value => value.node.type === "path"));
  assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(prepared)).plan, 50), middle);
});

test("changed label policy and edited guide geometry keep explicit fallback through restore", () => {
  const from = axis().editXAxisLabels({ flush: true, maxWidth: 50, wrap: "word" });
  const next = from.editCanvas({ width: 600 }).editXAxisLabels({ wrap: "character" });
  const prepared = plan(from, next), middle = sampleTransition(prepared, 50);
  assert.equal(guides(middle).filter(value => value.decision.reason === "guide-layout").length, 3);
  assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(prepared)).plan, 50), middle);
  const edited = axis().editGraphics({ target: "xAxisTicks", property: "y1", value: 123 });
  assert.equal(guides(sampleTransition(plan(axis(), edited), 50)).filter(value => value.decision.reason === "guide-edited").length, 3);
});

test("strict guide restore rejects unknown versions, wrong cardinality and forged forward mapping", () => {
  const from = axis(), payload = exportTransitionPlan(plan(from, from.editCanvas({ width: 600 })));
  assert.equal(payload.kernels.guide, "native-guide-values@13");
  for (const mutate of [
    value => { value.kernels.guide = "unknown"; },
    value => { value.from.guides.pop(); },
    value => { value.from.guides.find(state => state?.kind === "ticks").mapping.scale.range[1] += 1; },
    value => { value.from.guides[1] = value.from.guides.find(state => state?.kind === "ticks"); }
  ]) {
    const corrupted = structuredClone(payload); mutate(corrupted);
    assert.throws(() => restoreTransitionPlan(corrupted));
  }
  assert.deepEqual(exportTransitionPlan(restoreTransitionPlan(payload)), payload);
});

test("guide color, opacity and stroke width use the shared appearance kernel alongside value mapping", () => {
  const from = axis().editXAxisTicks({ color: "red", lineWidth: 2 }).editGraphics({ target: "xAxisTicks", property: "opacity", value: .25 });
  const to = from.editScale({ id: "x", domain: [0, 20] }).editXAxisTicks({ color: "blue", lineWidth: 6 })
    .editGraphics({ target: "xAxisTicks", property: "opacity", value: .75 });
  const prepared = plan(from, to), frame = sampleTransition(prepared, 50);
  const tick = guides(frame).find(value => value.key[3] === "ticks" && value.key[4] === 5);
  assert.equal(tick.decision.kernel, "guide-geometry");
  near(tick.node.properties.x1, 80 + 340 * 5 / 15);
  near(tick.node.properties.opacity, .5);
  near(tick.node.properties.strokeWidth, 4);
  const channels = tick.node.properties.stroke.match(/[\d.]+/g).map(Number);
  near(channels[0], 187.51603067837462); near(channels[2], 187.51603067837462);
  assert.equal(channels[1], 0); assert.equal(channels[3], 1);
  assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(prepared)).plan, 50), frame);
});

test("sampled guide decisions cannot impersonate anonymous canvas backgrounds or a different raw value", () => {
  const from = axis(), to = from.editScale({ id: "x", domain: [0, 20] });
  const frame = sampleTransition(plan(from, to), 50), payload = exportTransitionPlan(plan(frame, to));
  const index = payload.from.view.decisions.findIndex(value => value.guideKey !== undefined);
  for (const mutate of [
    value => { value.from.view.decisions[index].guideKey += "wrong"; },
    value => { delete value.from.view.decisions[index].guideKey; value.from.view.decisions[index].owner = undefined; value.from.view.decisions[index].role = "canvas-background"; },
    value => { value.from.guides[index] = { identity: value.from.guides[index].identity, reason: "guide-unavailable" }; },
    value => { value.from.guides = value.from.guides.map(() => null); }
  ]) {
    const corrupted = structuredClone(payload); mutate(corrupted);
    assert.throws(() => restoreTransitionPlan(corrupted));
  }
  assert.deepEqual(exportTransitionPlan(restoreTransitionPlan(payload)), payload);
});

test("emphasis changes keep one label, title and grid with measured weights and moving dash gaps", () => {
  const from = base().createXAxis({ ticksAndLabels: { values: [0, 5, 10] }, title: { text: "Time" } })
    .createHorizontalGrid({ values: [5] });
  const to = from.editXAxisLabels({ fontWeight: 700, color: "#332995" })
    .editXAxisTitle({ fontWeight: 700, color: "#332995" }).editHorizontalGrid({ strokeDash: [4, 3] });
  const p = plan(from, to);
  for (const time of [25, 75]) {
    const f = sampleTransition(p, time);
    const entries = guides(f);
    assert.ok(entries.every(({ decision }) => decision.kind !== "crossfade"));
    assert.deepEqual(entries.find(e => e.key[3] === "grid").node.properties.strokeDash, [7 - time * .03, time * .03]);
    const labels = entries.filter(e => e.node.type === "text");
    assert.equal(labels.length, 4);
    assert.ok(labels.every(e => (e.node.properties.fontWeight === 700) === (time > 50)));
    assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(p)).plan, time), f);
    assert.doesNotThrow(() => sampleTransition(plan(f, from), 50));
  }
});

test("reordered panels keep repeated axes and backgrounds at their original screen positions", () => {
  const panel = fill => axis().editPointMark({ fill }).createVerticalGrid({ values: [0,5,10] });
  const a = hconcat({ id: "pair", gap: 20, programs: [
    { id: "left", program: panel("red") }, { id: "right", program: panel("blue") }
  ] });
  const b = a.reorderCompositionChildren({ order: ["right","left"] });
  for (const [from,to] of [[a,b],[b,a]]) {
    const prepared = plan(from,to);
    for (const time of [25,50,75]) {
      const frame = sampleTransition(prepared,time), items = guides(frame);
      assert.ok(items.length >= 12);
      assert.deepEqual([...new Set(items.map(item=>item.node.offset[0]))].sort((a,b)=>a-b), [0,520]);
      for (const { decision,node } of items) {
        assert.equal(decision.kind,"exact");
        assert.deepEqual(node,prepared.to.scene.nodes[decision.targetIndex]);
      }
      assert.ok(frame.decisions.filter(d=>d.role==="canvas-background").every(d=>d.kind==="exact"));
      const lastBackground = frame.decisions.findLastIndex(d=>d.role==="canvas-background");
      assert.ok(lastBackground < frame.decisions.findIndex(d=>d.role==="body"));
      const reverse = plan(frame,from);
      assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(reverse)).plan,50),sampleTransition(reverse,50));
    }
  }
  const expanded = sampleTransition(plan(a,b.editCompositionLayout({gap:70})),50);
  assert.ok(guides(expanded).some(({decision})=>decision.kind!=="exact"));
});

test("fixed headings and text marks render once at full opacity through interruption", () => {
  const a = base().createTextMark({id:"names",data:"d"}).encodeX({field:"x",scale:{id:"x"}})
    .encodeY({field:"y",scale:{id:"y"}}).encodeText({field:"id"}).createTitle({text:"Steady"});
  const b = a.editPointMark({target:"points",fill:"orange"});
  let current = a;
  for (const to of [b,a,b]) {
    const prepared=plan(current,to);
    current=sampleTransition(prepared,50);
    const texts=current.scene.nodes.filter(n=>n.type==="text");
    assert.equal(texts.length,3);
    assert.ok(texts.every(n=>(n.properties.opacity??1)===1));
    assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(prepared)).plan,50),current);
  }
  const changed=sampleTransition(plan(a,b.editTitle({text:"Different"})),50);
  assert.ok(changed.scene.nodes.some(n=>n.properties.text==="Different"&&n.properties.opacity===.5));
});
