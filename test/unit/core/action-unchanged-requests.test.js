import assert from "node:assert/strict";
import test from "node:test";

import { action } from "../../../src/core/action.js";
import { ChartProgram } from "../../../src/core/ChartProgram.js";
import { annotateError, getErrorDetails, noChange, nothingStated, nothingThere } from "../../../src/core/diagnostics.js";

// A request that asks for nothing is answered with the program as it is:
// removing what is not there, restating what already holds, or an edit that
// states no change. Anything else an action refuses stays refused.

class TestProgram extends ChartProgram {}

const define = (op, implementation) => {
  TestProgram.prototype[op] = action({ op, description: `Test action ${op}.` }, implementation);
};
const refuse = (details, message = "refused.") => function () {
  throw details === undefined ? new Error(message) : annotateError(new Error(message), details);
};

define("removeAbsent", function () { throw nothingThere("nothing of the kind is there."); });
define("removeUnguided", refuse({ reason: "missing-resource" }));
define("removeFromOtherMark", refuse({ code: "incompatible-resource", resourceId: "main", reason: "mark-type" }));
define("removeUnknownName", refuse({ code: "missing-resource", resourceId: "absent" }));
define("removeBlocked", refuse(undefined, "remove the dependent first."));
define("removeInUse", refuse({ code: "resource-in-use" }));
define("bindSame", function () { throw noChange("already bound."); });
define("createAbsent", refuse({ code: "missing-resource" }));
define("editNothing", function () { throw nothingStated(new Error("editNothing requires at least one change.")); });
define("editUntyped", refuse(undefined, "the rebuilt layout does not fit."));
define("editUnknownOption", refuse({ code: "invalid-option", optionPath: "nope" }));
define("editUnknownName", refuse({ code: "invalid-option", resourceId: "absent" }));
define("editNarrowed", refuse({ code: "invalid-option", reason: "channel" }));
define("editMissing", refuse({ code: "missing-resource" }));
define("editGraphics", function () { throw nothingStated(new Error("editGraphics requires a property.")); });
define("restyle", function () { return this.editNothing({}); });
define("touch", function () { return this; });
define("removeHalfway", function () { this.touch(); throw nothingThere("a later step found nothing."); });

function unchanged(run, operation) {
  const before = new TestProgram();
  const after = run(before);
  assert.ok(after instanceof TestProgram);
  assert.equal(after.semanticSpec, before.semanticSpec);
  assert.equal(after.graphicSpec, before.graphicSpec);
  assert.deepEqual(after.trace.children.map(node => node.op), [operation], "the request is still recorded");
}

test("a removal that finds nothing to remove returns the program unchanged", () => {
  unchanged(program => program.removeAbsent(), "removeAbsent");
  unchanged(program => program.removeUnguided(), "removeUnguided");
  unchanged(program => program.removeFromOtherMark({ target: "main" }), "removeFromOtherMark");
});

test("a removal of a name that does not exist, or one refused for another cause, stays refused", () => {
  assert.throws(() => new TestProgram().removeUnknownName(), /refused/);
  assert.throws(() => new TestProgram().removeBlocked(), /remove the dependent first/);
  assert.throws(() => new TestProgram().removeInUse(), /refused/);
  assert.throws(() => new TestProgram().createAbsent(),
    error => getErrorDetails(error).code === "missing-resource",
    "only a removal treats an absent resource as nothing to do");
});

test("a request that restates what already holds returns the program unchanged", () => {
  unchanged(program => program.bindSame({ target: "main", data: "rows" }), "bindSame");
});

test("an edit an author writes with no change returns the program unchanged", () => {
  unchanged(program => program.editNothing(), "editNothing");
  unchanged(program => program.editNothing({}), "editNothing");
  unchanged(program => program.editNothing({ target: "main", id: "main" }), "editNothing");
});

test("an edit that states a change, or is refused for any other cause, stays refused", () => {
  assert.throws(() => new TestProgram().editNothing({ fill: "red" }), /requires at least one change/);
  assert.throws(() => new TestProgram().editUntyped({}), /does not fit/);
  assert.throws(() => new TestProgram().editUnknownOption({}), /refused/);
  assert.throws(() => new TestProgram().editUnknownName({ target: "absent" }), /refused/);
  assert.throws(() => new TestProgram().editNarrowed({}), /refused/);
  assert.throws(() => new TestProgram().editMissing({}), /refused/);
});

test("a removal that fails after it has called another action is a failure, not a request for nothing", () => {
  assert.throws(() => new TestProgram().removeHalfway(), /a later step found nothing/);
});

test("an empty edit one action makes of another, or of a primitive, keeps its refusal", () => {
  assert.throws(() => new TestProgram().restyle(), /requires at least one change/);
  assert.throws(() => new TestProgram().editGraphics({}), /requires a property/);
});
