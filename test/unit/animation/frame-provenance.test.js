import assert from "node:assert/strict";
import test from "node:test";
import { cloneAndFreeze } from "../../../src/core/immutable.js";
import { registerAnimationPlan, animationPlanProvenance, registerAnimationFrame, animationFrameProvenance } from "../../../src/animation/frameProvenance.js";
import { assertStateUnchanged, stateSnapshot } from "../../support/program-state.js";

test("sample provenance keeps native endpoints private and preserves the exact frame", () => {
  const endpoint = { scene: { nodes: [{ type: "circle" }] } };
  const plan = cloneAndFreeze({ durationMs: 1000, from: endpoint, to: endpoint }), from = {}, to = {};
  assert.equal(registerAnimationPlan(plan, { from, to }), plan);
  assert.equal(animationPlanProvenance(plan).from.nodes[0].origin.program, from);
  assert.equal(animationPlanProvenance(plan).to.nodes[0].origin.program, to);
  assert.equal(Object.isFrozen(animationPlanProvenance(plan)), true);
  const frame = cloneAndFreeze({ scene: { nodes: [{ key: "a" }] }, progress: .5 });
  const positions = [{ x: { value: 10, scale: { type: "linear", domain: [0, 20], range: [0, 100] } } }];
  const serialized = stateSnapshot(frame);
  assert.equal(registerAnimationFrame(frame, { plan, timeMs: 500, positions }), frame);
  positions[0].x.value = 99;
  const proof = animationFrameProvenance(frame);
  assert.equal(proof.planIdentity, animationPlanProvenance(plan).identity);
  assert.equal(Object.hasOwn(proof, "plan"), false);
  assert.equal(proof.timeMs, 500);
  assert.equal(proof.positions[0].x.value, 10);
  assert.equal(Object.isFrozen(proof.positions[0].x.scale.domain), true);
  assertStateUnchanged(frame, serialized);
  assert.equal(animationFrameProvenance(structuredClone(frame)), undefined);
  assert.equal(animationPlanProvenance(structuredClone(plan)), undefined);
});

test("provenance rejects duplicate registration, mutable frames and mismatched position order", () => {
  const plan = cloneAndFreeze({ durationMs: 1 }), frame = cloneAndFreeze({ scene: { nodes: [] } });
  assert.throws(() => registerAnimationPlan({}, {}), /owned plan/);
  registerAnimationPlan(plan, {});
  assert.throws(() => registerAnimationPlan(plan, {}), /owned plan/);
  assert.throws(() => registerAnimationFrame({}, { plan, timeMs: 0 }), /owned sampled frame/);
  assert.throws(() => registerAnimationFrame(frame, { plan: {}, timeMs: 0 }), /owned sampled frame/);
  assert.throws(() => registerAnimationFrame(frame, { plan, timeMs: Infinity }), /finite time/);
  assert.throws(() => registerAnimationFrame(frame, { plan, timeMs: 0, positions: [null] }), /node order/);
  assert.equal(animationFrameProvenance(frame), undefined);
  registerAnimationFrame(frame, { plan, timeMs: 0 });
  assert.throws(() => registerAnimationFrame(frame, { plan, timeMs: 0 }), /owned sampled frame/);
});

test("shared graph meaning remains private, immutable and aligned with the frame",()=>{
 const plan=cloneAndFreeze({durationMs:1}),frame=cloneAndFreeze({scene:{nodes:[{key:"a"}]}});
 registerAnimationPlan(plan,{});
 assert.throws(()=>registerAnimationFrame(frame,{plan,timeMs:0,graphs:{groups:[],items:[]}}),/graph items.*node order/);
 assert.equal(animationFrameProvenance(frame),undefined);
 const graphs={groups:[{nodes:[{key:"a",x:10}]}],items:[{group:0,key:"a",role:"body"}]};
 registerAnimationFrame(frame,{plan,timeMs:0,graphs});graphs.groups[0].nodes[0].x=99;
 assert.equal(animationFrameProvenance(frame).graphs.groups[0].nodes[0].x,10);
 assert.equal(Object.hasOwn(frame,"graphs"),false);assert.ok(Object.isFrozen(animationFrameProvenance(frame).graphs.items[0]));
});

test("all typed state vectors reject mismatched frame order before registering authority", () => {
 const plan=cloneAndFreeze({durationMs:1}), frame=cloneAndFreeze({scene:{nodes:[{key:"a"}]}});
 registerAnimationPlan(plan,{});
 for(const kind of ["geos","partitions","graphs"])for(const items of [{},[]]) {
  assert.throws(()=>registerAnimationFrame(frame,{plan,timeMs:0,[kind]:{groups:[],items}}),/node order/);
  assert.equal(animationFrameProvenance(frame),undefined);
 }
 for(const kind of ["cartesian","polars","positions"])for(const values of [{},[]]) {
  assert.throws(()=>registerAnimationFrame(frame,{plan,timeMs:0,[kind]:values}),/node order/);
  assert.equal(animationFrameProvenance(frame),undefined);
 }
});
