import { assertEquivalentMeaning } from "../support/identity-equivalence.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { PUBLIC_CHARTS } from "../../examples/registry.js";
import { chart, hconcat } from "../../src/index.js";
import { chart as basicChart } from "../../src/basic.js";
import { loadDataset } from "../support/data.js";
import { assertStateUnchanged, stateSnapshot } from "../support/program-state.js";

const root = fileURLToPath(new URL("../..", import.meta.url));

function read(relative) {
  return readFileSync(path.join(root, relative), "utf8");
}

function chartData(definition) {
  if (definition === undefined) return undefined;
  if (typeof definition === "string") return loadDataset(definition);
  return Object.fromEntries(
    Object.entries(definition).map(([key, dataset]) => [
      key,
      loadDataset(dataset)
    ])
  );
}

test("publishes program theme lifecycle in runtime, types, and the Current catalog", () => {
  const index = JSON.parse(read("agent_docs/contract/ACTION_INDEX.json"));
  for (const name of ["applyTheme", "removeTheme"]) {
    const entry = index.actions.filter(action => action.name === name);
    assert.equal(entry.length, 1, name);
    assert.equal(entry[0].contract.file, "agent_docs/contract/current/CORE.md");
    assert.equal(typeof chart()[name], "function");
    assert.equal(typeof basicChart()[name], "function");
  }

  const program = read("types/program.d.ts");
  const basic = read("types/basic.d.ts");
  const rootTypes = read("types/index.d.ts");
  assert.match(program, /^export type ThemeName = "light" \| "dark";$/m);
  assert.match(program, /^export interface ThemeTokens \{$/m);
  assert.match(program, /^  fontSize\?: number;$/m);
  assert.match(program, /^  fontWeight\?: string \| number;$/m);
  assert.match(program, /^export type ThemeDefinition =$/m);
  assert.match(program, /^export interface ApplyThemeOptions \{$/m);
  assert.match(program, /^  applyTheme\(options: TargetedOptions<ApplyThemeOptions>\): ChartProgram;$/m);
  // It takes no options of its own; a scoped `target` names the views it applies to.
  assert.match(program, /^  removeTheme\(options\?: ScopedTargetOptions\): ChartProgram;$/m);
  for (const source of [basic, rootTypes]) {
    assert.match(source, /^  ThemeName,?$/m);
    assert.match(source, /^  ThemeDefinition,?$/m);
    assert.match(source, /^  ThemeTokens,?$/m);
    assert.match(source, /^  ApplyThemeOptions,?$/m);
  }
});

function unit(fill) {
  return chart()
    .createCanvas({ width: 200, height: 140, margin: 30 })
    .createData({ values: [{ x: 1, y: 2 }] })
    .createPointMark(fill === undefined ? {} : { fill })
    .encodeX({ field: "x" })
    .encodeY({ field: "y" });
}

test("publishes custom tokens and composition theme scope as current behavior", () => {
  const left = unit();
  const right = unit("#0000ff");
  const source = hconcat({
    id: "pair",
    programs: [{ id: "left", program: left }, { id: "right", program: right }]
  });
  const options = {
    theme: {
      base: "light",
      tokens: { mark: "#ff0000", background: "#ffeeee" }
    },
    scope: "descendants"
  };
  const snapshot = JSON.stringify(options);
  const themed = source.applyTheme(options);
  const removed = themed.removeTheme();

  assert.equal(themed.graphicSpec.objects.canvas.properties.background, "#ffeeee");
  assert.equal(
    themed.children.left.graphicSpec.objects.point.items[0].properties.fill,
    "#ff0000"
  );
  assert.equal(
    themed.children.right.graphicSpec.objects.point.items[0].properties.fill,
    "#0000ff"
  );
  assert.deepEqual(themed.materializationConfigs.theme.descendantFrames.map(
    frame => frame.owner
  ), ["composition:pair"]);
  assert.equal(removed.materializationConfigs.theme, undefined);
  assertStateUnchanged(options, snapshot);
  assertEquivalentMeaning(left, unit());
});

test("rejects malformed custom theme definitions before changing state", () => {
  const source = unit();
  const snapshot = stateSnapshot(source);
  for (const request of [
    { theme: { base: "light" } },
    { theme: { base: "light", tokens: {}, extra: true } },
    { theme: { base: "light", tokens: { unknown: "red" } } },
    { theme: { base: "light", tokens: { mark: 42 } } },
    { theme: { base: "light", tokens: { fontFamily: "" } } },
    { theme: "light", scope: "tree" }
  ]) {
    assert.throws(() => source.applyTheme(request));
    assertStateUnchanged(source, snapshot);
  }
});

test("keeps theme reconciliation nested under the authoring action trace", () => {
  const program = chart()
    .createCanvas()
    .createData({ values: [{ x: 1, y: 2 }] })
    .createPointMark()
    .encodeX({ field: "x" })
    .encodeY({ field: "y" })
    .applyTheme({ theme: "dark" });
  const node = program.trace.children.at(-1);
  assert.equal(node.op, "applyTheme");
  assert.equal(node.args.theme, "dark");
  assert.equal(node.children.some(child => child.op === "editGraphics"), true);
  assert.equal(program.trace.children.some(child => child.op === "editGraphics"), false);
});

test("applies the dark theme to every public unit chart without semantic drift", () => {
  let unitCount = 0;
  for (const definition of PUBLIC_CHARTS) {
    const program = definition.createProgram(chartData(definition.data));
    if (Object.keys(program.children).length > 0) continue;
    unitCount += 1;
    const semantic = JSON.stringify(program.semanticSpec);
    const scales = JSON.stringify(program.resolvedScales);
    const order = JSON.stringify(program.graphicSpec.order);
    const themed = program.applyTheme({ theme: "dark" });

    assert.equal(JSON.stringify(themed.semanticSpec), semantic, definition.id);
    assert.equal(JSON.stringify(themed.resolvedScales), scales, definition.id);
    assert.equal(JSON.stringify(themed.graphicSpec.order), order, definition.id);
    if (!(program.materializationConfigs.theme?.frames?.length > 0)) {
      assert.deepEqual(themed.removeTheme().graphicSpec, program.graphicSpec, definition.id);
    }
  }
  assert.equal(unitCount > 0, true);
});


test("Basic applies global typography to its existing native axis owners", () => {
  const base = basicChart().createCanvas({ width: 350, height: 280, margin: 80 })
    .createData({ values: [{ x: 1, y: 2 }] }).createPointMark()
    .encodeX({ field: "x" }).encodeY({ field: "y" }).createXAxis();
  const themed = base.applyTheme({ theme: { base: "light", tokens: { fontSize: 18, fontWeight: 700 } } });
  assert.equal(themed.guideConfigs.axis.x.labels.fontSize, 18);
  assert.equal(themed.graphicSpec.objects.xAxisTitle.properties.fontWeight, 700);
  assert.equal(themed.removeTheme().graphicSpec.objects.xAxisTitle.properties.fontSize, 13);
  assert.equal(themed.removeTheme().guideConfigs.axis.x.labels.fontSize, 12);
});
