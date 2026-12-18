import { assertClose } from "../../support/numeric-assertions.js";
import test from "node:test";
import assert from "node:assert/strict";
import { chart } from "../../../src/index.js";
import { planTransition, sampleTransition, serializeAnimation, deserializeAnimation } from "../../../src/animation.js";
import { renderToSVG } from "../../../src/renderers/svg.js";

const plan = (from, to) => planTransition({ from, to, options: { durationMs: 100, easing: "linear" } });
const base = values => chart().createCanvas().createData({ id: "data", values });
const rows = [1, 2, 3, 4].map(x => ({ x, y: x + 1, high: x + 3 }));
const revise = (p, values) => p.reviseData({ source: "data", id: "next", values });

function checkMotion(from, to, kind = "semantic-cartesian") {
  const p = plan(from, to);
  assert.equal(p.tracks[0]?.kind, kind);
  const mid = sampleTransition(p, 50);
  assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(p)).plan, 50), mid);
  const reverse = plan(mid, from);
  assert.equal(reverse.tracks[0]?.kind, kind);
  assert.equal(sampleTransition(reverse, 0), mid);
  assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(reverse)).plan, 50), sampleTransition(reverse, 50));
  return mid;
}

for (const family of ["line", "area"]) {
  test(family + " follows independent values across replacement, missing observations and interruption", () => {
    const p = base(rows);
    const from = family === "line" ? p.createLineMark().encodeX({ field: "x" }).encodeY({ field: "y" })
      : p.createAreaMark().encodeX({ field: "x" }).encodeYRange({ lower: "y", upper: "high" });
    for (const omit of [0, 1, 2, 4]) {
      const to = revise(from, rows.filter(r => r.x !== omit).map(r => ({ ...r, y: r.y + 2, high: r.high + 2 })));
      for (const [a, b] of [[from, to], [to, from]]) {
        const mid = checkMotion(a, b);
        assert.equal(mid.decisions.filter(d => d.kernel === "cartesian-geometry").length, 1);
        assert.equal(renderToSVG(mid).match(/<path /g)?.length, 1);
      }
    }
  });
}

test("closed polar lines follow stable angles on new observations", () => {
  const from = base(rows).createLineMark({ closed: true }).encodeTheta({ field: "x", scale: { domain: [0, 5] } })
    .encodeR({ field: "y", scale: { domain: [0, 10] } });
  const to = revise(from, rows.map(r => ({ ...r, y: r.y + 2 })));
  const mid = checkMotion(from, to, "semantic-polar");
  assert.equal(renderToSVG(mid).match(/<path /g)?.length, 1);
});

test("aggregate statistic changes move the same measured cells", () => {
  const from = base(rows.map(r => ({ ...r, group: r.x < 3 ? "a" : "b" })))
    .createBarPlot({ x: "group", y: { field: "y", aggregate: "mean", scale: { domain: [0, 10] } }, guides: false });
  const to = from.changeAggregate({ to: "max" });
  const mid = checkMotion(from, to);
  assert.equal(mid.decisions.filter(d => d.kernel === "cartesian-geometry").length, 2);
  const heights = ms => sampleTransition(plan(from, to), ms).scene.nodes.filter(n => n.type === "rect").map(n => n.properties.height);
  const a = heights(0), b = heights(100);
  assertClose(heights(50), a.map((value, i) => (value + b[i]) / 2), { tolerance: 1e-8 });
});

test("unique filtered slots move together, ambiguous and explicitly keyed rows stay independent", () => {
  const values = rows.map(r => ({ ...r, group: r.x % 2 ? "A" : "B", period: r.x < 3 ? 1 : 2 }));
  for (const mode of ["unique", "ambiguous", "keyed"]) {
    const from = chart().createCanvas().createData({ id: "data", values: mode === "ambiguous" ? [...values, ...values] : values,
      ...(mode === "keyed" ? { keyField: "x" } : {}) })
      .filterData({ id: "selected", field: "period", oneOf: [1] })
      .createPointMark().encodeX({ field: "group" }).encodeY({ field: "y", scale: { domain: [0, 10] } });
    const to = from.editFilteredData({ target: "selected", field: "period", oneOf: [2] });
    if (mode === "unique") checkMotion(from, to);
    else assert.equal(plan(from, to).tracks.length, 0);
  }
});

test("derived interval points and spans stay together when the statistic changes", () => {
  const values = rows.flatMap(r => [r, { ...r, y: r.high }, { ...r, y: r.y + 5 }]);
  const from = base(values).createIntervalPlot({ id: "stats",
    x: { field: "x", fieldType: "quantitative", scale: { type: "linear", domain: [0, 5] } },
    y: { field: "y", extent: "ci", scale: { domain: [-5, 15] } }, guides: false });
  const to = from.editErrorBar({ target: "statsInterval", statistics: { center: "median", extent: "iqr" } });
  const p = plan(from, to);
  assert.equal(p.tracks.filter(t => t.kind === "semantic-point").length, 4);
  assert.equal(p.tracks.filter(t => t.kind === "semantic-cartesian").length, 12);
  assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(p)).plan, 50), sampleTransition(p, 50));
});

test("rounded bars retain their native path throughout a value change", () => {
  const values = rows.map(r => ({ ...r, category: String(r.x) }));
  const from = base(values).createBarPlot({ id: "bars", x: "category", y: { field: "y", aggregate: "sum" }, guides: false })
    .editBarMark({ target: "bars", cornerRadiusTopLeft: 4, cornerRadiusTopRight: 4 });
  const to = revise(from, values.map(r => ({ ...r, y: 8 - r.y })));
  const mid = checkMotion(from, to);
  assert.equal(mid.scene.nodes.filter(n => n.type === "path").length, 4);
  assert.equal(mid.decisions.filter(d => d.kernel === "cartesian-geometry").length, 4);
});

test("gradient profiles keep a single native band when only density changes", () => {
  const values = rows.flatMap(r => ["A", "B"].map(group => ({ ...r, group })));
  const from = base(values).createGradientPlot({ id: "profile", x: { field: "group", fieldType: "nominal" },
    y: { field: "y" }, density: { bandwidth: "auto", steps: 64 }, width: { band: .7 }, guides: false });
  const to = from.editGradientPlot({ target: "profile", density: { bandwidth: 1.5, steps: 64 } });
  const p = plan(from, to), mid = checkMotion(from, to);
  const bands = frame => frame.scene.nodes.filter(n => n.properties.fill?.type === "linear-gradient").map(n => n.properties);
  const first = bands(sampleTransition(p, 0)), last = bands(sampleTransition(p, 100));
  const moving = bands(mid);
  assert.equal(moving.length, 2);
  moving.forEach((v, i) => {
    assert.equal(v.width, first[i].width);
    assert.equal(v.x, first[i].x);
    assert.equal(v.fill.stops.length, 64);
    assert.notDeepEqual(v.fill, first[i].fill);
    assert.notDeepEqual(v.fill, last[i].fill);
  });
});

test("nested histogram intervals split and merge without fading or duplicated bars", () => {
  const scale = { nice: false, zero: false };
  const coarse = base([1, 3, 7, 9, 12, 16, 18].map(x => ({ x }))).createBarMark({ id: "bars" })
    .encodeHistogram({ field: "x", binStep: 10, xScale: scale });
  const fine = coarse.encodeHistogram({ target: "bars", field: "x", binStep: 5, xScale: scale });
  for (const [a, b] of [[coarse, fine], [fine, coarse]]) {
    const p = plan(a, b), restored = deserializeAnimation(serializeAnimation(p)).plan;
    const heights = [25, 75].map(t => {
      const frame = sampleTransition(p, t);
      assert.deepEqual(sampleTransition(restored, t), frame);
      const bars = frame.scene.nodes.slice(1).filter(node => node.type === "rect");
      assert.equal(bars.length, 4);
      assert.ok(bars.every(({ properties: v }) => (v.opacity ?? 1) === 1 && v.width > 0));
      const reverse = plan(frame, a);
      assert.equal(sampleTransition(reverse, 0), frame);
      assert.doesNotThrow(() => sampleTransition(reverse, 50));
      return bars.map(node => node.properties.height);
    });
    assert.notDeepEqual(heights[0], heights[1]);
  }
});

test("partly overlapping step series expand both grids at shared observations", () => {
  const values = [1, 2, 4, 6, 8, 2, 3, 5, 6, 7].map((x, i) => ({ x, sex: i < 5 ? "a" : "b" }));
  const a = base(values).filterData({ id: "group", field: "sex", oneOf: ["a"] })
    .createECDFPlot({ data: "group", field: "x", guides: false });
  const b = a.editFilteredData({ target: "group", field: "sex", oneOf: ["b"] });
  for (const [from, to] of [[a, b], [b, a]]) {
    const p = plan(from, to);
    assert.equal(p.tracks[0].kind, "semantic-cartesian");
    const mid = sampleTransition(p, 50);
    assert.equal(renderToSVG(mid).match(/<path /g)?.length, 1);
    assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(p)).plan, 50), mid);
  }
});

test("curve edits move one shared path through interrupted and restored frames", () => {
  const from = base(rows).createLineMark({ id: "series" }).encodeX({ field: "x" }).encodeY({ field: "y" });
  const step = from.editLineMark({ target: "series", curve: "step" });
  const smooth = from.editLineMark({ target: "series", curve: "monotone" });
  for (const [a, b] of [[from, step], [step, smooth], [smooth, from]]) {
    const p = plan(a, b), mid = sampleTransition(p, 50);
    const [left, right] = mid.scene.nodes[1].properties.sources;
    assert.deepEqual(left.properties.commands, right.properties.commands);
    assert.equal(left.properties.commands.length,
      Math.max(p.from.scene.nodes[1].properties.commands.length, p.to.scene.nodes[1].properties.commands.length));
    assert.deepEqual(sampleTransition(deserializeAnimation(serializeAnimation(p)).plan, 50), mid);
    const next = sampleTransition(plan(mid, a), 25).scene.nodes[1].properties.sources;
    assert.ok(next.every(s => JSON.stringify(s.properties.commands) === JSON.stringify(next[0].properties.commands)));
  }
});

test("parallel axis reversal moves the same lines without a filter per row", () => {
  const values = Array.from({ length: 133 }, (_, i) => ({ a: i, b: i % 7, c: 132 - i, key: String(i) }));
  const from = base(values).createParallelCoordinates({ id: "lines", dimensions: ["a", "b", "c"], key: "key", guides: false });
  const to = from.editParallelScale({ target: "lines", dimension: "b", reverse: true });
  const p = plan(from, to), mid = sampleTransition(p, 50);
  const [a, b] = mid.scene.nodes[1].properties.sources;
  assert.deepEqual(a.properties.commands, b.properties.commands);
  const y = scene => scene.nodes[1].properties.commands[1].y;
  assert.notEqual(y(p.from.scene), y(p.to.scene));
  assert.equal(a.properties.commands[1].y, (y(p.from.scene) + y(p.to.scene)) / 2);
  assert.doesNotMatch(renderToSVG(mid), /feComposite/);
});

test("moving cells keep their viewport around the label while sorting", () => {
  const from = base(rows).createTablePlot({ id: "list", rowHeight: 34, columns: [{field:"x",width:94},{field:"y",width:94}] });
  const to = from.editTablePlot({ target: "list", sortBy: [{ field: "x", order: "descending" }] });
  const p = plan(from, to);
  for (const ms of [20, 50, 80]) {
    const mid = sampleTransition(p, ms);
    const labels = mid.scene.nodes.filter(n => n.properties.sources?.[0].type === "text");
    assert.equal(labels.length, 10);
    const reverse = sampleTransition(plan(mid, from), 60);
    assert.doesNotMatch(renderToSVG(reverse), /feComposite/);
    for (const node of labels) for (const s of node.properties.sources) {
      for (const r of [s.clip, ...s.clips]) assert.ok(s.properties.y >= r.y && s.properties.y <= r.y + r.height);
    }
    assert.doesNotMatch(renderToSVG(mid), /feComposite/);
  }
});

test("discretized legend items stay present once through unrelated point edits", () => {
  const from = base(rows).createPointMark({id:"dots"}).encodeX({field:"x"}).encodeY({field:"y"})
    .encodeColor({field:"x",fieldType:"quantitative",scale:{type:"threshold",domain:[2,3],range:["red","green","blue"]}})
    .createLegend({target:"dots",channels:["color"],title:"Intervals"});
  const to = from.editPointMark({ target:"dots", strokeWidth: 3, stroke:"black" });
  const p = plan(from, to);
  const mid = sampleTransition(deserializeAnimation(serializeAnimation(p)).plan, 50);
  assert.equal(mid.decisions.filter(d => d.guideKey).length, 7);
  assert.equal(mid.decisions.filter(d => ["enter", "exit"].includes(d.kind)).length, 0);
  assert.equal(renderToSVG(mid).split("Intervals").length, 2);
});

test("adding and removing a point outline keeps its fill, position and item correspondence", () => {
  const values = base(rows);
  const point = style => values.createPointMark({id:"dots", fill:"#285f98", ...style})
    .encodeX({field:"x"}).encodeY({field:"y"});
  const a = point({ stroke: "#fff", strokeWidth: .6 }), b = point({});
  for (const [from, to] of [[a,b], [b,a]]) {
    const mid = sampleTransition(plan(from, to), 50);
    const dots = mid.scene.nodes.filter(n => n.type === "circle");
    assert.equal(dots.length, rows.length);
    for (const dot of dots) assert.equal(dot.properties.strokeWidth, .3);
    assert.doesNotMatch(renderToSVG(mid), /feComposite/);
  }
});

test("complete 2D bin grids split and merge along shared edges across interruptions", () => {
  const scale = { domain: [0, 6], nice: false, zero: false };
  const a = base(rows).createBin2DData({ id: "cells", x: "x", y: "y", bins: { x: 2, y: 2 },
    extent: { x: [0, 6], y: [0, 6] }, includeEmpty: true,
    as: { x0: "left", x1: "right", y0: "bottom", y1: "top", count: "n" } })
    .createRectMark({ stroke: "#fff", strokeWidth: 1 })
    .encodeXRange({ lower: "left", upper: "right", fieldType: "quantitative", scale })
    .encodeYRange({ lower: "bottom", upper: "top", fieldType: "quantitative", scale })
    .encodeColor({ field: "n", fieldType: "quantitative", scale: { type: "sequential", range: ["#eee", "#123456"] } });
  const b = a.editBin2DData({ target: "cells", bins: { x: 3, y: 5 } });
  function check(frame) {
    const cells = frame.scene.nodes.filter(n => n.properties.stroke === "#fff").map(n => n.properties);
    assert.equal(cells.length, 15);
    assert.ok(cells.every(v => (v.opacity ?? 1) === 1 && v.width > 0 && v.height > 0));
    const area = cells.reduce((sum, v) => sum + v.width * v.height, 0);
    const extent = (k, size) => Math.max(...cells.map(v => v[k] + v[size])) - Math.min(...cells.map(v => v[k]));
    assertClose(area, extent("x", "width") * extent("y", "height"), { tolerance: 1e-6 });
    return cells;
  }
  for (const [from, to] of [[a,b], [b,a]]) {
    const p = plan(from, to), mid = sampleTransition(p, 50);
    assert.deepEqual(mid, sampleTransition(deserializeAnimation(serializeAnimation(p)).plan, 50));
    const first = check(sampleTransition(p, 25)), last = check(sampleTransition(p, 75));
    assert.notDeepEqual(first.map(v => v.width), last.map(v => v.width));
    assert.notDeepEqual(first.map(v => v.fill), last.map(v => v.fill));
    const reverse = plan(mid, from);
    assert.equal(sampleTransition(reverse, 0), mid);
    check(sampleTransition(reverse, 50));
  }
});

test("a solid line and an area on the same observations share a continuous ribbon", () => {
  const p = base(rows), spec = { id: "series", x: { field: "x", scale: { zero: false } },
    y: { field: "y", scale: { zero: true } }, guides: false };
  const area = p.createAreaPlot({ ...spec, area: { fill: "#34826a", opacity: .8 } });
  const line = p.createLinePlot({ ...spec, line: { stroke: "#8a4b85", strokeWidth: 3 } });
  for (const [a,b] of [[area,line],[line,area]]) {
    checkMotion(a,b);
    const transition = plan(a,b);
    for (const t of [10,50,90]) {
      const frame = sampleTransition(transition,t);
      const [path] = frame.scene.nodes.filter(n => n.type === "path");
      assert.equal(path.properties.commands.length, rows.length * 2 + 1);
      assert.equal(path.properties.commands.at(-1).op, "Z");
      assert.ok(path.properties.opacity > .8 && path.properties.opacity < 1);
      assert.equal(renderToSVG(frame).match(/<path /g)?.length, 1);
    }
  }
  const stepped = p.createLinePlot({ ...spec, line: { stroke: "red", curve: "step-before" } });
  assert.equal(plan(area,stepped).tracks[0].kind, "crossfade");
});

test("identical anonymous decorations keep their original ink without creating an identity", () => {
  const dots = fill => chart().createCanvas().createGraphics({ id: "raw", type: "circle", length: 2 })
    .editGraphics({ target: "raw", property: "items", value: ["blue",fill].map((color,i) => ({
      type: "circle", properties: { x: 10 + 20*i, y: 10, radius: 2, fill: color }
    })) });
  const p = plan(dots("red"), dots("green"));
  assert.equal(p.tracks.length,0);
  const mid = sampleTransition(p,50).scene.nodes.filter(n => n.type === "circle");
  assert.deepEqual(mid.filter(n => n.properties.fill === "blue").map(n => n.properties.opacity ?? 1), [1]);
  assert.deepEqual(mid.filter(n => n.properties.fill !== "blue").map(n => n.properties.opacity), [.5,.5]);
});

test("derived interval bars retain the leading bin and grow new bins from zero", () => {
  for (const axis of ["x","y"]) {
    const p = base([1,3,7,9,16,18].map(x => ({ x })))
      .createBinData({ id:"bins",field:"x",step:10,extent:[0,20],nice:false,
        as:{lower:"lo",upper:"hi",count:"n"} })
      .createRectMark({fill:"#365f89"});
    const bounds = {lower:"lo",upper:"hi",fieldType:"quantitative",scale:{domain:[0,20],nice:false}};
    const height = {lower:{datum:0},upper:"n",fieldType:"quantitative",scale:{zero:true}};
    const coarse = p.encodeXRange(axis === "x" ? bounds : height).encodeYRange(axis === "x" ? height : bounds);
    const fine = coarse.editBinData({target:"bins",step:5});
    for (const [a,b] of [[coarse,fine],[fine,coarse]]) {
      const track = plan(a,b);
      const sample = t => sampleTransition(track,t).scene.nodes.slice(1).map(n => n.properties);
      const early = sample(10), late = sample(90);
      assert.equal(early.length,3);
      assert.equal(late.length,3);
      for (const bar of [...early,...late]) {
        assert.equal(bar.opacity ?? 1,1);
        assert.ok(bar.width>0 && bar.height>0);
      }
      const size = axis === "x" ? "height" : "width";
      assert.equal(early[1][size] < late[1][size],a === coarse);
      const reverse = plan(sampleTransition(track,50),a);
      const frame = sampleTransition(reverse,50);
      assert.deepEqual(frame,sampleTransition(deserializeAnimation(serializeAnimation(reverse)).plan,50));
      assert.ok(frame.scene.nodes.slice(1).every(n => (n.properties.opacity ?? 1) === 1));
    }
  }
});
