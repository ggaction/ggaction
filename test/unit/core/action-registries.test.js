import assert from "node:assert/strict";
import test from "node:test";

import {
  action, actionSource, recordedRequest, registerActionArgumentReader, registerActionRecovery, registerActionResultPolicy,
  registerActionRoute, registerRequestInvariant, registerRequestRecovery, registerRequestRefusal, registerRequestTargetReader,
  stagedAction, withActionArgumentSummary
} from "../../../src/core/action.js";
import { ChartProgram } from "../../../src/core/ChartProgram.js";
import { annotateError } from "../../../src/core/diagnostics.js";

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
define("worded", function ({ value } = {}) { return set(this, "worded", value); });
define("noted", function () { return set(this, "noted", true); });
define("escaping", function () { return actionSource(this); });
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
const switches = { invariant: undefined, recovery: undefined, request: undefined, refusal: undefined };
const marks = result => set(result, "checked", (result.context.checked ?? 0) + 1);
const invariant = (result, request) => switches.invariant?.(result, request) ?? result;
const recovery = (program, args, error, operation) => switches.recovery?.(program, args, error, operation);
const requestRecovery = (program, error, replay) => switches.request?.(program, error, replay);
const refusal = (source, args, error, operation) => switches.refusal?.(source, args, error, operation);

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

test("a request target reader and a request refusal must be functions", () => {
  assert.throws(() => registerRequestTargetReader("the chart"), /request target reader must be a function/);
  assert.throws(() => registerRequestRefusal(undefined), /request refusal must be a function/);
});

test("a request refusal restates what an author's request was refused for, and only that request", () => {
  registerRequestRefusal(refusal);
  registerRequestRefusal(refusal);
  const offered = [];
  switches.refusal = (source, args, error, operation) => {
    offered.push(operation);
    return args.restate ? new Error(`You asked for ${operation}; ${error.message}`) : undefined;
  };
  try {
    assert.throws(() => new TestProgram().refusing({ restate: true }), /^Error: You asked for refusing; refusing cannot do that\.$/);
    offered.length = 0;
    assert.throws(() => new TestProgram().delegating({ restate: false }), /^Error: refusing cannot do that\.$/, "undefined lets the refusal stand");
    assert.deepEqual(offered, ["delegating"], "registered twice, offered once, and only to the request the author wrote");
  } finally { switches.refusal = undefined; }
});

test("an argument reader needs an operation name and a function, and one per operation", () => {
  assert.throws(() => registerActionArgumentReader(undefined, () => ({})), /requires an operation name and a function/);
  assert.throws(() => registerActionArgumentReader("worded", {}), TypeError);
  const reader = (program, { colour, ...rest }) => colour === undefined ? rest : { ...rest, value: colour };
  registerActionArgumentReader("worded", reader);
  registerActionArgumentReader("worded", reader);
  assert.throws(() => registerActionArgumentReader("worded", args => args), /Action "worded" already has an argument reader/);
});

test("an argument reader restates a request in its action's words, and the trace keeps what was written", () => {
  const result = new TestProgram().worded({ colour: "teal" });
  assert.equal(result.context.worded, "teal");
  assert.deepEqual(result.trace.children[0].args, { colour: "teal" });
  // A getter is never run by the reader; the action's own validation refuses it.
  let read = 0;
  const args = Object.defineProperty({}, "colour", { enumerable: true, get() { read += 1; return "red"; } });
  assert.throws(() => new TestProgram().worded(args), TypeError);
  assert.equal(read, 0);
});

test("an action that answers with a program outside its own entry is refused", () => {
  const empty = new TestProgram();
  assert.throws(() => empty.escaping(), /Cannot exit an action when the action stack is empty/);
  const earlier = empty.plain({ value: 1 });
  assert.throws(() => earlier.escaping(), /Cannot exit an action when the action stack is empty/);
  assert.equal(earlier.context.value, 1);
});

test("a request is recorded as written when it is bounded plain data", () => {
  const written = { text: "T", size: 2, shown: true, none: null, rows: [{ a: 1 }], skipped: undefined };
  Object.defineProperty(written, "hidden", { value: "h", enumerable: false });
  const recorded = recordedRequest(written);
  assert.deepEqual(recorded, { text: "T", size: 2, shown: true, none: null, rows: [{ a: 1 }] });
  assert.ok(Object.isFrozen(recorded) && Object.isFrozen(recorded.rows[0]));
  assert.notEqual(recorded.rows, written.rows, "the record is a copy");
});

test("a request that is not bounded plain data has no record", () => {
  let read = 0;
  const accessor = Object.defineProperty({}, "text", { enumerable: true, get() { read += 1; return "T"; } });
  for (const written of [undefined, null, ["text"], new Date(0), new TestProgram(),
    { rows: new Array(5000).fill(0) }, { size: Number.NaN }, { size: Infinity }, { nested: accessor },
    { at: new Date(0) }, { run: () => 1 }, { rows: [undefined] }, { id: Symbol("id") }]) {
    assert.equal(recordedRequest(written), undefined);
  }
  assert.equal(read, 0, "an accessor is never read");
  assert.equal(recordedRequest({ rows: new Array(4000).fill(0) }).rows.length, 4000, "a request within the bound is kept");
});

test("a request node keeps what was written only where its summary differs", () => {
  const node = program => program.trace.children.at(-1);
  const plain = new TestProgram().plain({ value: { size: 2 } });
  assert.equal(Object.hasOwn(node(plain), "request"), false, "a summary that is the request is not kept twice");
  assert.deepEqual(node(new TestProgram().plain({ value: [1, 2] })).request, { value: [1, 2] });
  assert.deepEqual(node(new TestProgram().plain({ value: { size: [1, 2] } })).request, { value: { size: [1, 2] } });
  assert.equal(node(new TestProgram().noted({ value: () => 1 })).request, null, "a request that is not data cannot be replayed");
  // A summary given for the arguments differs from them in kind: the request is kept.
  const summarized = withActionArgumentSummary({ value: [1, 2] }, { value: { count: 2 } }, args => new TestProgram().plain(args));
  assert.deepEqual(node(summarized).args, { value: { count: 2 } });
  assert.deepEqual(node(summarized).request, { value: [1, 2] });
  const rows = withActionArgumentSummary({ value: { count: 2 } }, { value: { count: 2, kind: "rows" } }, args => new TestProgram().plain(args));
  assert.deepEqual(node(rows).request, { value: { count: 2 } });
  const swapped = withActionArgumentSummary({ value: { count: 2 } }, { value: { size: 2 } }, args => new TestProgram().plain(args));
  assert.deepEqual(node(swapped).request, { value: { count: 2 } });
  const typed = withActionArgumentSummary({ value: { count: 2 } }, { value: { count: "2" } }, args => new TestProgram().plain(args));
  assert.deepEqual(node(typed).request, { value: { count: 2 } });
});

// `false` written for a part's words removes the part: an extension's
// edit*Title that refuses `false` is answered by its owner's edit or the
// part's own remover.
const probe = (program, key, value) => set(program, key, value);
define("editProbe", function ({ target, title } = {}) { return probe(this, "probe", { target: target ?? null, title }); });
define("editProbeTitle", function ({ text, size } = {}) {
  if (text === false) throw new Error("editProbeTitle text must be words.");
  return probe(this, "probeSize", size);
});
define("editNamed", function ({ target, title } = {}) { return probe(this, "named", { target: target ?? null, title }); });
define("editNamedTitle", function ({ text, size } = {}) {
  if (text === false) throw annotateError(new Error("editNamedTitle text must be words."), { code: "invalid-value", optionPath: "text" });
  return probe(this, "namedSize", size);
});
define("editLoneTitle", function ({ text } = {}) {
  if (text === false) throw new Error("editLoneTitle text must be words.");
  return probe(this, "lone", text);
});
define("removeLoneTitle", function (args = {}) { return probe(this, "loneRemoved", Object.keys(args)); });

test("false written for a part's words removes the part through its owner's edit, at the target written", () => {
  const source = new TestProgram();
  const removed = source.editProbeTitle({ text: false });
  assert.deepEqual(removed.context.probe, { target: null, title: false });
  assert.deepEqual(source.editProbeTitle({ target: "a", text: false }).context.probe, { target: "a", title: false });
  assert.equal(source.context.probe, undefined);
});

test("false beside other options removes the part only when the refusal names its words", () => {
  const source = new TestProgram();
  const named = source.editNamedTitle({ target: "a", text: false, size: 3 });
  assert.equal(named.context.namedSize, 3, "the other options are applied first");
  assert.deepEqual(named.context.named, { target: "a", title: false });
  const untargeted = source.editNamedTitle({ text: false, size: 4 });
  assert.equal(untargeted.context.namedSize, 4);
  assert.deepEqual(untargeted.context.named, { target: null, title: false });
  // A refusal that does not name the words may be about another option: it stands.
  assert.throws(() => source.editProbeTitle({ text: false, size: 3 }), /editProbeTitle text must be words/);
});

test("false written for a part with no owner edit removes it by its own remover", () => {
  const removed = new TestProgram().editLoneTitle({ target: "a", text: false });
  assert.deepEqual(removed.context.loneRemoved, [], "a remover is not given the target an edit takes");
  assert.equal(removed.context.lone, undefined);
});
