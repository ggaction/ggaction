import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../src/index.js";
import { describeAction } from "../../src/inspection.js";
import { action, registerExtension } from "../../src/extension.js";

const rows = [{ c: "a", g: "x", v: 1, u: 2 }, { c: "b", g: "y", v: 3, u: 4 }];
const base = () => chart().createCanvas().createData({ id: "d", values: rows });
const definitions = (program, request) => Object.fromEntries(
  describeAction(program, request).parameterDefinitions.map(definition => [definition.path, definition]));

test("a plot editor's options follow the action that made the target plot", () => {
  const dot = base().createDotPlot({ id: "m", category: "c", value: "v" });
  const endpoint = definitions(dot, { action: "editEndpointPlot", options: {} });
  assert.deepEqual(["start", "end", "baseline"].map(path => endpoint[path].active), [false, false, false]);
  assert.equal(endpoint.category.active, true);
  assert.equal(endpoint.category.current, "c");
  assert.equal(endpoint.value.current, "v");
  const bar = definitions(base().createBarPlot({ id: "m", x: "c", y: "v" }), { action: "editPlot", options: {} });
  assert.equal(Object.values(bar).every(definition => definition.active), true);
  assert.equal(bar.x.current, "c");
});

test("each option kind follows the option's declared type", () => {
  const canvas = definitions(chart(), { action: "createCanvas", options: {}, execute: false });
  // number | per-side record | "auto": several kinds; the side names are no choices, the word is.
  assert.equal(canvas.margin.kind, "object");
  assert.deepEqual(canvas.margin.choices, ["auto"]);
  assert.deepEqual([canvas.responsive.kind, canvas.responsive.choices], ["object", [false]]);
  const line = definitions(base(), { action: "createReferenceLine", options: {}, execute: false });
  assert.equal(line.x.kind, "object");
  const bar = definitions(base(), { action: "createBarPlot", options: {}, execute: false });
  assert.equal(bar.id.kind, "string");
  assert.equal(bar.x.kind, "field");
  const edit = definitions(base().createBarPlot({ id: "m", x: "c", y: "v" }), { action: "editPlot", options: {} });
  assert.deepEqual([edit.guides.kind, edit.guides.choices], ["object", [false]]);
  assert.equal(definitions(base(), { action: "createErrorBar", options: {}, execute: false }).x.kind, "field");
});

test("an extension describes its options with kinds and choices", () => {
  registerExtension({ name: "descriptorKinds", actions: {
    createKindProbe: action({ op: "createKindProbe", description: "Probe option descriptions.",
      options: [{ path: "foo", kind: "field", required: true }, { path: "mode", kind: "enum", choices: ["a", "b"] }, "bar"] },
    function () { return this; })
  } });
  const described = describeAction(base(), { action: "createKindProbe", options: { foo: "u" } });
  assert.deepEqual(described.parameterDefinitions, [
    { path: "foo", kind: "field", required: true, active: true },
    { path: "mode", kind: "enum", required: false, choices: ["a", "b"], active: true },
    { path: "bar", kind: "object", required: false, active: true }
  ]);
  assert.throws(() => action({ op: "bad", description: "Bad.", options: [{ kind: "field" }] }, function () { return this; }),
    /option names or \{ path \} descriptions/);
});

test("a static description names the actions that change or remove what the action makes, and they run", () => {
  assert.deepEqual(describeAction(base(), { action: "createRegression" }).editableVia, ["editRegression", "removeRegression"]);
  assert.deepEqual(describeAction(base(), { action: "createBarPlot" }).editableVia, ["editPlot", "switchMark", "removeMark"]);
  const bars = base().createBarPlot({ id: "bars", x: "c", y: "v" });
  for (const name of describeAction(base(), { action: "createBarPlot" }).editableVia) {
    const options = { editPlot: { color: "g" }, switchMark: { to: "point" }, removeMark: {} }[name];
    assert.ok(bars[name]({ target: "bars", ...options }));
  }
});
