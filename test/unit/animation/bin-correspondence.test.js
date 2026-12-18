import { transitionCartesian } from "../../../src/animation/planner.js";
import { binGrids, splitGrid } from "../../../src/animation/binGrid.js";
import { histogramTransition } from "../../../src/animation/histogramTransition.js";
import { assertClose } from "../../support/numeric-assertions.js";
import test from "node:test";
import assert from "node:assert/strict";
import { chart } from "../../../src/index.js";
import { planTransition, sampleTransition, serializeAnimation, deserializeAnimation } from "../../../src/animation.js";

const plan = (from, to) => planTransition({ from, to, options: { durationMs: 100, easing: "linear" } });
const base = values => chart().createCanvas().createData({ id: "data", values });
const rows = [1, 2, 3, 4].map(x => ({ x, y: x + 1, high: x + 3 }));

function histogramCharts() {
  const scale = { nice: false, zero: false };
  const coarse = base([1, 3, 7, 9, 12, 16, 18].map(x => ({ x }))).createBarMark({ id: "bars" })
    .encodeHistogram({ field: "x", binStep: 10, xScale: scale });
  const fine = coarse.encodeHistogram({ target: "bars", field: "x", binStep: 5, xScale: scale });
  return [coarse, fine];
}

test("nested histogram intervals split and merge without fading or duplicated bars", () => {
  const [coarse, fine] = histogramCharts();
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

function gridCharts() {
  const scale = { domain: [0, 6], nice: false, zero: false };
  const a = base(rows).createBin2DData({ id: "cells", x: "x", y: "y", bins: { x: 2, y: 2 },
    extent: { x: [0, 6], y: [0, 6] }, includeEmpty: true,
    as: { x0: "left", x1: "right", y0: "bottom", y1: "top", count: "n" } })
    .createRectMark({ stroke: "#fff", strokeWidth: 1 })
    .encodeXRange({ lower: "left", upper: "right", fieldType: "quantitative", scale })
    .encodeYRange({ lower: "bottom", upper: "top", fieldType: "quantitative", scale })
    .encodeColor({ field: "n", fieldType: "quantitative", scale: { type: "sequential", range: ["#eee", "#123456"] } });
  const b = a.editBin2DData({ target: "cells", bins: { x: 3, y: 5 } });
  return [a, b];
}

test("complete 2D bin grids split and merge along shared edges across interruptions", () => {
  const [a, b] = gridCharts();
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

function intervalCharts(axis) {
  const p = base([1,3,7,9,16,18].map(x => ({ x })))
    .createBinData({ id:"bins",field:"x",step:10,extent:[0,20],nice:false,
      as:{lower:"lo",upper:"hi",count:"n"} })
    .createRectMark({fill:"#365f89"});
  const bounds = {lower:"lo",upper:"hi",fieldType:"quantitative",scale:{domain:[0,20],nice:false}};
  const height = {lower:{datum:0},upper:"n",fieldType:"quantitative",scale:{zero:true}};
  const coarse = p.encodeXRange(axis === "x" ? bounds : height).encodeYRange(axis === "x" ? height : bounds);
  const fine = coarse.editBinData({target:"bins",step:5});
  return [coarse, fine];
}

test("derived interval bars retain the leading bin and grow new bins from zero", () => {
  for (const axis of ["x","y"]) {
    const [coarse, fine] = intervalCharts(axis);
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

test("only complete, consistent lattices can share an animated bin edge", () => {
  const t = plan(...gridCharts());
  const states = transitionCartesian(t);
  const groups = (side, indices) => [...binGrids(t[side], states[side], indices).values()][0];
  const coarse = groups("from", t.exits), fine = groups("to", t.enters);
  assert.equal(splitGrid(coarse, fine).length, 15);
  assert.equal(splitGrid(fine, coarse), undefined);
  assert.equal(splitGrid(coarse, fine.slice(1)), undefined);
  for (const [reason, change] of [
    ["repeated slot", a => { a[0] = a[1]; }],
    ["reversed bin", a => { a[0].x.reverse(); }],
    ["offset edge", a => { a[0].state.points[0].x.offset = 1; }],
    ["inconsistent shared coordinate", a => { a[0].state.points[1].x.value += 1; }],
    ["non-adjacent bounds", a => { a[0].x[1] = 4; }],
    ["different extent", a => { for (const cell of a) cell.x = cell.x.map(x => x + 1); }],
    ["different axis direction", a => {
      for (const cell of a) for (const point of cell.state.points)
        point.x.scale = { ...point.x.scale, domain: [...point.x.scale.domain].reverse() };
    }],
    ["incompatible clipping", a => { a[0].node.clips.push([0, 0, 3, 3]); }],
    ["different stroke style", a => { a[0].node.properties.strokeDash = [1,2]; }]
  ]) {
    const changed = structuredClone(coarse);
    change(changed);
    assert.equal(splitGrid(changed, fine), undefined, reason);
  }
  assert.equal(splitGrid(coarse, fine).length, 15);
});

test("bin identity requires the source, typed row grain and finite bounds", () => {
  const t = plan(...gridCharts()), i = t.exits[0], states = transitionCartesian(t).from;
  const valid = t.from.identities[i];
  const [scope, owner, kind, [source]] = JSON.parse(valid.key);
  for (const [row, dimension] of [
    ['["bin2d",', 2], ['["bin2d","x","y",1,2,3,null]', 2],
    ['["bin","x",4,2]', 1], ['["bin","x",1,null]', 1]
  ]) {
    const key = JSON.stringify([scope, owner, kind, [source, JSON.stringify(["array", ["row", row]])]]);
    const identities = [...t.from.identities];
    identities[i] = { ...valid, key, lineage: { ...valid.lineage, rowKeys: [row] } };
    assert.equal(binGrids({ ...t.from, identities }, states, [i], dimension).size, 0);
  }
  const identities = [...t.from.identities];
  identities[i] = { ...valid, lineage: { ...valid.lineage, logicalDataId: "derived:other" } };
  assert.equal(binGrids({ ...t.from, identities }, states, [i]).size, 0);
});

test("a histogram subdivision must consume each original row exactly once", () => {
  const [coarse, fine] = histogramCharts();
  const t = plan(coarse, fine), states = transitionCartesian(t);
  assert.equal(histogramTransition(t, states).to.size, 4);
  for (const [reason, change] of [
    ["missing observation", p => { p.enters.pop(); }],
    ["duplicate parent", p => { p.exits.push(p.exits[0]); }],
    ["duplicated child", p => { p.enters.push(p.enters[0]); }],
    ["incompatible appearance", p => { p.to.scene.nodes[p.enters[0]].properties.fill = "#facade"; }],
    ["unrecognized grain", p => {
      const identity = p.to.identities[p.enters[0]], key = JSON.parse(identity.key);
      key[3][1] = "unrecognized";
      identity.key = JSON.stringify(key);
    }],
    ["different primitive", p => { p.to.scene.nodes[p.enters[0]].type = "path"; }],
    ["unrelated owner", p => {
      for (const i of p.enters) {
        const identity = p.to.identities[i], key = JSON.parse(identity.key);
        key[1] = "unrelated";
        identity.key = JSON.stringify(key);
      }
    }]
  ]) {
    const copy = structuredClone(t);
    change(copy);
    const result = histogramTransition(copy, states);
    assert.equal(result.skipFrom.size + result.skipTo.size, 0, reason);
    assert.equal(result.from.size + result.to.size, 0, reason);
  }
});

test("derived interval splits require nested, complete partitions and a common baseline", () => {
  const [coarse, fine] = intervalCharts("x");
  const t = plan(coarse, fine), states = transitionCartesian(t);
  const skipped = (p, s) => {
    const result = histogramTransition(p, s);
    return result.skipFrom.size + result.skipTo.size;
  };
  assert.equal(skipped(t, states), 2);
  const crossing = plan(coarse, coarse.editBinData({ target: "bins", step: 4 }));
  assert.equal(skipped(crossing, transitionCartesian(crossing)), 0);
  for (const [reason, change] of [
    ["overlapping parent intervals", p => { p.exits.push(p.exits[0]); }],
    ["overlapping children", p => { p.enters.push(p.enters[0]); }],
    ["missing trailing child", p => { p.enters.pop(); }],
    ["changed baseline", (p, s) => { s.to[p.enters[0]].points[0].y.value = 1; }],
    ["changed scale", (p, s) => { s.to[p.enters[0]].points[0].x.scale.clamp = true; }]
  ]) {
    const copy = structuredClone(t), changed = structuredClone(states);
    change(copy, changed);
    assert.equal(skipped(copy, changed), 0, reason);
  }
  assert.equal(skipped(t, states), 2);
});
