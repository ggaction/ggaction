import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { chart } from "../../../src/index.js";
import { describeAction } from "../../../src/inspection.js";
import { BUILTIN_ACTION_DESCRIPTOR_RECORDS } from "../../../src/inspectionDescriptors.js";

const cards = JSON.parse(readFileSync(new URL("../../../knowledge/action-cards.json", import.meta.url), "utf8")).cards;
const index = JSON.parse(readFileSync(new URL("../../../agent_docs/contract/ACTION_INDEX.json", import.meta.url), "utf8"));
const bars = () => chart().createCanvas().createData({ id: "d", values: [{ c: "a", v: 1 }, { c: "b", v: 2 }] })
  .createBarPlot({ id: "b", x: "c", y: "v" });

test("a step the library's own actions take is described as unsupported and never run", () => {
  const program = bars();
  for (const action of ["rebindLayerData", "materializeBoxPlot", "useProgram"]) {
    const description = describeAction(program, { action, options: { target: "b" } });
    assert.equal(description.applicability, "unsupported", action);
    assert.equal(description.layer, "internal", action);
    assert.equal(description.findings[0].reason, "internal-action", action);
  }
  // A public extension primitive is a call to write: it is described as one.
  const primitive = describeAction(program, { action: "editSemantic", options: {} });
  assert.equal(primitive.layer, "primitive");
  assert.equal(primitive.applicability, "needs-input");
});

test("every internal record is an action name; the document that lists them is none", () => {
  const internal = BUILTIN_ACTION_DESCRIPTOR_RECORDS.filter(record => record[4].includes("internal")).map(record => record[0]);
  assert.ok(internal.length > 100);
  assert.ok(internal.every(name => /^[a-z][A-Za-z0-9]*$/.test(name)));
  assert.equal(internal.includes(index.internal.contract), false);
  // One record per line, so a change to one action is a one-line change.
  for (const file of ["../../../src/inspectionDescriptors.js", "../../../src/core/actionContract.js",
    "../../../src/core/defaultActionMethods.js", "../../../src/core/vocabulary.js"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.ok(source.split("\n").every(line => line.length < 3000), file);
  }
});

test("advanced options are marked on the cards and described only when a call states them", () => {
  const advanced = ["prepared", "requestToken", "dependents", "sourceBinding", "population", "scaleDomain"];
  for (const card of cards) {
    for (const option of card.options) {
      assert.equal(option.advanced === true, advanced.includes(option.name), `${card.name}.${option.name}`);
    }
  }
  const program = bars();
  const plain = describeAction(program, { action: "createRegression", options: {}, execute: false });
  assert.deepEqual(plain.advancedOptions, ["sourceBinding"]);
  assert.equal(plain.parameterDefinitions.some(definition => definition.path === "sourceBinding"), false);
  const stated = describeAction(program, { action: "createRegression", options: { sourceBinding: "fixed" }, execute: false });
  assert.equal(stated.parameterDefinitions.find(definition => definition.path === "sourceBinding").advanced, true);
  assert.equal(stated.findings.some(finding => finding.reason === "unknown-option"), false);
});

test("a user-facing card needs an advanced option only as a prepared hand-over", () => {
  for (const card of cards.filter(entry => entry.layer === "user-facing")) {
    const required = card.options.filter(option => option.advanced && option.required).map(option => option.name);
    assert.ok(required.every(name => ["prepared", "requestToken"].includes(name)), `${card.name}: ${required}`);
  }
});

test("option kinds come from the declared types and the card's resource options, not from option names", () => {
  const kinds = new Map(BUILTIN_ACTION_DESCRIPTOR_RECORDS.map(record => [record[0], new Map(record[1].map(option => [option[0], option[2]]))]));
  // A word list is an enum even when its name says domain.
  assert.equal(kinds.get("createScale").get("emptyDomain"), "enum");
  assert.equal(kinds.get("setMarkVisibility").get("scaleDomain"), "enum");
  // A number is a number even when its name says extent.
  assert.equal(kinds.get("createHorizonPlot").get("extent"), "number");
  // An option the card declares as naming a resource finds one.
  assert.equal(kinds.get("createContourMark").get("geometry"), "resource");
  assert.equal(kinds.get("bundleGraphEdges").get("graph"), "resource");
});

test("listActions reads every built-in action with its layer, wraps and lifecycle at run time", async () => {
  const { listActions } = await import("../../../src/inspection.js");
  const actions = listActions();
  const byName = new Map(actions.map(entry => [entry.name, entry]));
  for (const card of cards) {
    const entry = byName.get(card.name);
    assert.equal(entry.layer, card.layer, card.name);
    assert.deepEqual(entry.wraps, card.wraps, card.name);
    assert.deepEqual(entry.editableVia, card.editableVia, card.name);
  }
  assert.equal(byName.get("rebindLayerData").layer, "internal");
  assert.deepEqual(byName.get("createRegression").advancedOptions, ["sourceBinding"]);
});
