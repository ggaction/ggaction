import assert from "node:assert/strict";
import test from "node:test";

import {
  action, registerActionRecovery, registerActionResultPolicy, registerActionRoute, registerRequestInvariant,
  registerRequestRecovery, stagedAction
} from "../../../src/core/action.js";
import { ChartProgram } from "../../../src/core/ChartProgram.js";

class TestProgram extends ChartProgram {}

const set = (program, key, value) => program._clone({ context: { ...program.context, [key]: value } });
const define = (op, implementation) => {
  TestProgram.prototype[op] = action({ op, description: `Test action ${op}.` }, implementation);
};

define("plain", function ({ value } = {}) { return set(this, "value", value); });
define("inner", function ({ value } = {}) { return set(this, "inner", value); });
define("outer", function ({ value } = {}) { return this.inner({ value }); });
define("judged", function ({ value } = {}) { return set(this, "judged", value); });
define("misjudged", function () { return set(this, "misjudged", true); });
define("routed", function () { return set(this, "routed", "implementation"); });
define("refusing", function () { throw new Error("refusing cannot do that."); });
define("delegating", function () { return this.refusing(); });
define("cramped", function () {
  if (this.context.room !== true) throw new Error("cramped needs room.");
  return set(this, "cramped", "placed");
});
define("furnishing", function ({ value } = {}) { return set(this.cramped(), "furnished", value); });
define("housing", function ({ value } = {}) { return this.furnishing({ value }); });
TestProgram.prototype.stagedFurnishing = stagedAction({ op: "stagedFurnishing", description: "Test staged action." },
  function* ({ value } = {}) { return set(this.cramped(), "furnished", value); });

// Rules stay registered for the life of the process, so each one in this file
// acts only on the programs that ask for it.
const switches = { invariant: undefined, recovery: undefined, request: undefined };
const marks = result => set(result, "checked", (result.context.checked ?? 0) + 1);
const invariant = (result, request) => switches.invariant?.(result, request) ?? result;
const recovery = (program, args, error, operation) => switches.recovery?.(program, args, error, operation);
const requestRecovery = (program, error, replay) => switches.request?.(program, error, replay);

test("a result policy needs an operation name and a function", () => {
  assert.throws(() => registerActionResultPolicy(undefined, () => {}), /requires an operation name and a function/);
  assert.throws(() => registerActionResultPolicy("judged", "not a function"), TypeError);
});

test("a result policy completes its action's result inside that action", () => {
  const policy = (result, { source, operation, args }) => {
    assert.equal(operation, "judged");
    assert.equal(source.context.judged, undefined);
    return set(result, "policy", args.value * 2);
  };
  registerActionResultPolicy("judged", policy);
  registerActionResultPolicy("judged", policy);
  assert.throws(() => registerActionResultPolicy("judged", result => result), /already has a result policy/);
  const result = new TestProgram().judged({ value: 4 });
  assert.equal(result.context.policy, 8);
  assert.equal(result.trace.children.length, 1, "what the policy adds belongs to the action's own entry");
});

test("a result policy that does not return a program is refused", () => {
  registerActionResultPolicy("misjudged", () => "not a program");
  assert.throws(() => new TestProgram().misjudged(), /misjudged result policy must return a ChartProgram/);
});

test("a route needs an operation name and a function", () => {
  assert.throws(() => registerActionRoute(42, () => {}), /requires an operation name and a function/);
  assert.throws(() => registerActionRoute("routed", null), TypeError);
});

test("a route answers the request an author wrote, and only that one", () => {
  const route = (program, args) => args.elsewhere ? program.plain({ value: "elsewhere" }) : undefined;
  registerActionRoute("routed", route);
  registerActionRoute("routed", route);
  assert.throws(() => registerActionRoute("routed", () => undefined), /already has a route/);
  assert.equal(new TestProgram().routed().context.routed, "implementation");
  const answered = new TestProgram().routed({ elsewhere: true });
  assert.equal(answered.context.value, "elsewhere");
  assert.equal(answered.context.routed, undefined);
  assert.deepEqual(answered.trace.children.map(node => node.op), ["routed"]);
  assert.deepEqual(answered.trace.children[0].children.map(node => node.op), ["plain"]);
});

test("a route is not offered the calls an action makes itself", () => {
  let offered = 0;
  registerActionRoute("inner", () => { offered += 1; return undefined; });
  new TestProgram().outer({ value: 1 });
  assert.equal(offered, 0);
  new TestProgram().inner({ value: 1 });
  assert.equal(offered, 1);
});

test("a request invariant must be a function and is registered once", () => {
  assert.throws(() => registerRequestInvariant("always"), /request invariant must be a function/);
  registerRequestInvariant(invariant);
  registerRequestInvariant(invariant);
  switches.invariant = marks;
  try {
    assert.equal(new TestProgram().plain({ value: 1 }).context.checked, 1, "registered twice, run once");
    assert.equal(new TestProgram().outer({ value: 1 }).context.checked, 1, "once per request, not per child action");
  } finally { switches.invariant = undefined; }
});

test("a request invariant sees the request and must return a program", () => {
  const seen = [];
  switches.invariant = (result, { source, operation, args }) => { seen.push([operation, args.value, source.context.value]); return result; };
  try {
    new TestProgram().plain({ value: 7 });
    assert.deepEqual(seen, [["plain", 7, undefined]]);
    switches.invariant = () => 42;
    assert.throws(() => new TestProgram().plain({ value: 1 }), /request invariant must return a ChartProgram \(after plain\)/);
  } finally { switches.invariant = undefined; }
});

test("a recovery must be a function and answers only the failing action's own refusal", () => {
  assert.throws(() => registerActionRecovery({}), /action recovery must be a function/);
  registerActionRecovery(recovery);
  registerActionRecovery(recovery);
  const offered = [];
  switches.recovery = (program, args, error, operation) => {
    offered.push(operation);
    return operation === "refusing" && args.rescue ? program.plain({ value: "rescued" }) : undefined;
  };
  try {
    assert.equal(new TestProgram().refusing({ rescue: true }).context.value, "rescued");
    assert.throws(() => new TestProgram().refusing(), /refusing cannot do that/, "an unanswered refusal stands");
    offered.length = 0;
    assert.throws(() => new TestProgram().delegating(), /refusing cannot do that/);
    assert.deepEqual(offered, ["refusing"], "the outer action is not offered its child's error");
  } finally { switches.recovery = undefined; }
});

test("a request recovery must be a function and replays the request an author wrote", () => {
  assert.throws(() => registerRequestRecovery("no"), /request recovery must be a function/);
  registerRequestRecovery(requestRecovery);
  registerRequestRecovery(requestRecovery);
  const offered = [];
  switches.request = (program, error, replay) => {
    offered.push(error.message);
    return program.context.rescue ? replay(set(program, "room", true)) : undefined;
  };
  try {
    const rescued = set(new TestProgram(), "rescue", true);
    const result = rescued.furnishing({ value: "chair" });
    assert.deepEqual([result.context.cramped, result.context.furnished], ["placed", "chair"]);
    assert.deepEqual(result.trace.children.map(node => node.op), ["furnishing"], "the replay stays inside the request's entry");
    assert.deepEqual(offered, ["cramped needs room."], "the error an inner action raised reaches the request once");
    assert.equal(rescued.stagedFurnishing({ value: "lamp" }).context.furnished, "lamp", "a staged request replays its stages");
    offered.length = 0;
    assert.equal(rescued.housing({ value: "desk" }).context.furnished, "desk");
    assert.deepEqual(offered, ["cramped needs room."], "only the outermost request is offered the error");
    assert.throws(() => new TestProgram().furnishing({ value: "chair" }), /cramped needs room/, "an unanswered refusal stands");
  } finally { switches.request = undefined; }
});
