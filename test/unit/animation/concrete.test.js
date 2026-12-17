import assert from "node:assert/strict";
import test from "node:test";
import { blendAnimationNodes, clipInterpolationCompatible, interpolateNodeFrame, fadeAnimationNode } from "../../../src/animation/concrete.js";
import { prepareConcreteHitShape } from "../../../src/interaction/hitConcrete.js";
import { hitShape } from "../../../src/grammar/hitShapes.js";
import { assertStateUnchanged, stateSnapshot } from "../../support/program-state.js";
import { assertClose } from "../../support/numeric-assertions.js";

const node = (fill, patch = {}) => ({ key: "item", type: "circle", topology: "point", properties: { x: 20, y: 20, radius: 5, fill },
  offset: [0, 0], clip: [0, 0, 100, 100], clips: [], ...patch });
const pathClip = { type: "path", commands: [{ op: "M", x: 0, y: 0 }, { op: "L", x: 100, y: 0 }, { op: "L", x: 0, y: 100 }, { op: "Z" }] };

test("current weighted item sources flatten with composed weights and explicit clips", () => {
  const first = blendAnimationNodes(node("red"), node("blue"), .25, 100, 100);
  const current = { ...first, offset: [4, 6], clips: [pathClip], properties: { ...first.properties, opacity: .5 } };
  const next = blendAnimationNodes(current, node("lime"), .4, 100, 100);
  next.properties.sources.forEach((source, index) => assertClose(source.weight, [.45, .15, .4][index], { tolerance: 1e-15 }));
  assert.deepEqual(next.properties.sources.slice(0, 2).map(s => s.properties.opacity), [.5, .5]);
  assert.deepEqual(next.properties.sources[0].offset, [4, 6]);
  assert.deepEqual(next.properties.sources[0].clips[0], pathClip);
  assert.equal(next.properties.sources.some(s => s.type === "weighted-blend"), false);
  assert.ok(Object.isFrozen(next.properties.sources[0].properties));
  const many = { ...first, properties: { sources: Array.from({ length: 64 }, () => ({ ...first.properties.sources[0], weight: 1 / 64 })) } };
  assert.equal(many.properties.sources.length, 64);
  const before = stateSnapshot(many);
  assert.throws(() => blendAnimationNodes(many, node("red"), .5, 100, 100), /2\.\.64/);
  assertStateUnchanged(many, before);
});

test("rectangular placements interpolate while path clip topology remains explicit", () => {
  const a = node("red", { offset: [2, 4], clip: [0, 0, 100, 100], clips: [[0, 0, 100, 100], pathClip] });
  const b = node("red", { offset: [10, 20], clip: [10, 20, 200, 200], clips: [[10, 20, 200, 200], pathClip] });
  assert.equal(clipInterpolationCompatible(a, b), true);
  assert.deepEqual(interpolateNodeFrame(a, b, .5), { offset: [6, 12], clip: [5, 10, 150, 150], clips: [[5, 10, 150, 150], pathClip] });
  assert.equal(clipInterpolationCompatible(a, node("red")), false);
  assert.equal(clipInterpolationCompatible(a, { ...b, clips: [b.clips[0], { ...pathClip, commands: [...pathClip.commands, { op: "M", x: 10, y: 10 }] }] }), false);
  const zero = fadeAnimationNode(a, 0);
  assert.equal(hitShape(prepareConcreteHitShape(zero), { x: 22, y: 24 }, { slop: 0 }).hit, false);
  const nonnormal = { ...a, properties: { ...a.properties, blend: "multiply" } };
  assert.equal(blendAnimationNodes(nonnormal, nonnormal, .5, 100, 100).properties.blend, "multiply");
  assert.throws(() => blendAnimationNodes(a, nonnormal, .5, 100, 100), /backdrop blend/);
});

test("matching and geometry are independent of the failing semantic kernel", () => {
  const path = commands => node("none", { type: "path", properties: { commands, stroke: "red", strokeWidth: 2 } });
  const a = path([{ op: "M", x: 10, y: 20 }, { op: "L", x: 80, y: 20 }]);
  const b = path([{ op: "M", x: 10, y: 60 }, { op: "L", x: 30, y: 80 }, { op: "L", x: 80, y: 40 }]);
  const sources = (end, why) => blendAnimationNodes(a, end, .5, 100, 100, why).properties.sources;
  for (const reason of ["topology", "edited-position", "appearance", "series-grid"]) {
    const [left, right] = sources(b, reason);
    assert.deepEqual(left.properties.commands, right.properties.commands);
    assert.equal(left.properties.commands[0].y, 40);
    assert.equal(left.properties.commands.at(-1).y, 30);
  }
  for (const reason of ["projection-type", "guide-ambiguity", "clip-topology"]) {
    const [left, right] = sources(b, reason);
    assert.notDeepEqual(left.properties.commands, right.properties.commands);
  }
  const split = path([...b.properties.commands, ...a.properties.commands]);
  assert.deepEqual(sources(split, "topology")[0].properties.commands, a.properties.commands);
});

test("oppositely wound contour rings retain a common boundary through interruptions", () => {
  const ring = points => [...points.map(([x,y],i) => ({ op: i ? "L" : "M", x, y })), { op: "Z" }];
  const outer = ring([[0,0],[90,0],[90,90],[0,90]]);
  const a = [[10,10],[10,70],[70,70],[70,10]], b = [[75,75],[75,15],[15,15],[15,50],[30,75]];
  const path = (commands,strokeWidth) => node("none", { type: "path", properties: {
    commands, fill: "red", fillRule: "nonzero", stroke: "black", strokeWidth } });
  const blend = (x,y) => blendAnimationNodes(x,y,.5,100,100,"topology");
  const start = path([...outer,...ring(a)],1), end = path([...outer,...ring(b)],3);
  const band = blend(start,end), inside = blend(path(ring(a.toReversed()),1),path(ring(b.toReversed()),3));
  const shared = (current,width) => {
    const [first,...rest] = current.properties.sources;
    assert.equal(first.properties.strokeWidth,width);
    for (const source of rest) assert.deepEqual(source.properties,first.properties);
    return first.properties.commands.filter(c => c.op !== "Z").map(c => [c.x,c.y]);
  };
  const [seam,...other] = shared(inside,2);
  assert.deepEqual(shared(band,2).slice(4), [seam,...other.reverse()]);
  shared(blend(band,start),1.5);
  const ambiguous = path([...outer,...ring(b.toReversed())],3);
  assert.deepEqual(blend(start,ambiguous).properties.sources[0].properties.commands, start.properties.commands);
});
