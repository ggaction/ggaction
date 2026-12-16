import { serializeProgram, deserializeProgram } from "../../src/persistence.js";
import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../src/ChartProgram.js";
import { hconcat } from "../../src/composition.js";
import {
  comparePrograms,
  describeAction,
  inspectProgram
} from "../../src/inspection.js";

function pointProgram() {
  return chart()
    .createCanvas({ width: 300, height: 200 })
    .createData({ id: "source", values: [{ x: 1, y: 2 }, { x: 2, y: 3 }] })
    .createPointMark({ id: "points" })
    .encodeX({ field: "x" })
    .encodeY({ field: "y" });
}

test("literal filter and selection values are not interpreted as field names", () => {
  const program = chart().createCanvas().createData({ values: [{ x: 1, y: 2, group: "A" }, { x: 2, y: 3, group: "B" }] })
    .createScatterPlot({ id: "points", x: "x", y: "y" });
  for (const action of ["filterMarks", "selectMarks"]) {
    const options = { target: "points", field: "group", op: "eq", value: "A" };
    const descriptor = describeAction(program, { action, target: { kind: "mark", id: "points" }, options });
    assert.equal(descriptor.applicability, "supported");
    assert.notEqual(descriptor.parameterDefinitions.find(p => p.path === "value").kind, "field");
    assert.doesNotThrow(() => program[action](options));
    assert.equal(describeAction(program, { action, target: { kind: "mark", id: "points" }, options: { ...options, field: "missing" } }).applicability, "incompatible");
  }
  assert.equal(describeAction(program, { action: "createStackData" }).parameterDefinitions.find(p => p.path === "value").kind, "field");
});

test("describeAction reports supported and incompatible checks by running the call", () => {
  const program = pointProgram();
  const supported = describeAction(program, {
    action: "encodeShape",
    target: { kind: "mark", id: "points" },
    options: { field: "x" }
  });
  const missing = describeAction(program, {
    action: "encodeShape",
    target: { kind: "mark", id: "points" },
    options: { field: "missing" }
  });
  const canvas = describeAction(program, { action: "createCanvas" });

  assert.equal(supported.applicability, "supported");
  assert.equal(supported.checks.find(check => check.name === "execution").status, "passed");
  const staticOnly = describeAction(program, { action: "encodeShape", target: { kind: "mark", id: "points" },
    options: { field: "x" }, execute: false });
  assert.equal(staticOnly.applicability, "unverified");
  assert.equal(staticOnly.checks.find(check => check.name === "execution").status, "not_run");
  assert.equal(missing.applicability, "incompatible");
  assert.equal(missing.findings[0].reason, "field-unavailable");
  assert.equal(canvas.applicability, "supported");
  assert.ok(canvas.parameterDefinitions.some(definition => definition.path === "width"));
  assert.equal(program.trace.children.at(-1).op, "encodeY");
});

test("describeAction rejects unsupported mark combinations and unknown actions", () => {
  const line = chart()
    .createCanvas()
    .createData({ id: "source", values: [{ x: 1, y: 2 }, { x: 2, y: 3 }] })
    .createLineMark({ id: "line" })
    .encodeX({ field: "x" })
    .encodeY({ field: "y" });

  assert.equal(describeAction(line, {
    action: "encodeShape",
    target: { kind: "mark", id: "line" },
    options: { field: "x" }
  }).applicability, "unsupported");
  assert.equal(describeAction(line, { action: "doesNotExist" }).applicability, "unsupported");
});

test("comparePrograms ignores trace-only identity and reports binding roles", () => {
  const before = pointProgram();
  const same = before._withContext({ currentMark: "points" });
  const after = before.encodeY({ target: "points", field: "x" });

  assert.equal(comparePrograms(before, same).equivalence, "equal");
  const comparison = comparePrograms(before, after);
  const mark = comparison.changes.find(change => change.resource.kind === "mark" && change.resource.id === "points");
  assert.equal(comparison.equivalence, "different");
  assert.equal(mark.effect, "binding");
  assert.deepEqual(mark.roles, ["y"]);
});

test("comparison preserves exact scalar values, sparse arrays and changed immutable branches", () => {
  const make = value => chart().createCanvas().createData({ id: "source", values: [{ value }] });
  for (const value of [NaN, Infinity, -Infinity, -0, undefined, null, 1, "1"]) {
    const before = make(value);
    assert.equal(comparePrograms(before, deserializeProgram(serializeProgram(before))).equivalence, "equal");
    // The same calls make the same chart: what differs between two runs
    // (when each was made) is no part of what is compared.
    assert.equal(comparePrograms(before, make(value)).equivalence, "equal");
    assert.equal(comparePrograms(before, make(value === 1 ? 2 : 1)).equivalence, "different");
    assert.equal(comparePrograms(before, before._withContext({ note: "unchanged" })).equivalence, "equal");
  }
  assert.equal(comparePrograms(make(-0), make(0)).equivalence, "different");
  assert.equal(comparePrograms(make(undefined), make(null)).equivalence, "different");
  assert.equal(comparePrograms(make(NaN), make(Infinity)).equivalence, "different");
  assert.equal(comparePrograms(make(new Array(2)), make([undefined, undefined])).equivalence, "different");
  const before = pointProgram();
  const after = before.encodeSize({ target: "points", value: 60 });
  const expected = comparePrograms(before, after);
  for (let i = 0; i < 4; i++) assert.deepEqual(comparePrograms(before, after), expected);
  assert.equal(comparePrograms(after, before).equivalence, "different");
});

test("comparePrograms includes composition intent and changed consumers in target scope", () => {
  const child = pointProgram();
  const before = hconcat({ programs: [
    { id: "left", program: child },
    { id: "right", program: child }
  ] });
  const after = before.editCompositionLayout({ gap: 32 });
  assert.ok(comparePrograms(before, after).changes.some(change =>
    change.resource.kind === "composition" && change.effect === "structure"
  ));

  const rebound = child.encodeY({ target: "points", field: "x" });
  const scoped = comparePrograms(child, rebound, {
    target: { kind: "data", id: "source" }
  });
  assert.ok(scoped.changes.some(change =>
    change.resource.kind === "mark" && change.resource.id === "points"
  ));
  assert.equal(scoped.completeProgramComparison, false);
});

test("inspectProgram reports concrete item visibility and target relationships", () => {
  const program = pointProgram().editPointMark({ target: "points", opacity: 0 });
  const inspection = inspectProgram(program);
  const view = inspection.views[0];

  assert.equal(view.rawRows, 2);
  assert.equal(view.logicalDataItems, 2);
  assert.equal(view.visibleCandidates, 0);
  assert.equal(view.flags.find(flag => flag.reason === "opacity-zero").count, 2);
  assert.equal(inspection.checks[0].status, "not_run");
  assert.equal(inspectProgram(program, { target: { kind: "data", id: "source" } }).views.length, 1);
});

test("inspection resolves stable logical dataset owners after focused edits", () => {
  const before = chart()
    .createCanvas({ width: 300, height: 200 })
    .createData({ id: "source", values: [{ x: 1, y: 2 }, { x: 2, y: 3 }] })
    .filterData({ id: "selection", source: "source", field: "x", range: { min: 1 } })
    .createPointMark({ id: "points" })
    .encodeX({ field: "x" })
    .encodeY({ field: "y" });
  const after = before.editFilteredData({
    target: "selection",
    range: { min: 2 },
    dependents: "recompute"
  });

  assert.equal(inspectProgram(after, {
    target: { kind: "data", id: "selection" }
  }).views.length, 1);
  assert.equal(comparePrograms(before, after, {
    target: { kind: "data", id: "selection" }
  }).equivalence, "different");
});

test("inspectProgram keeps guide items separate from data-mark counts", () => {
  const program = pointProgram().createAxes();
  const report = inspectProgram(program);
  const point = report.views.find(view => view.owner.id === "points");
  const axes = report.views.find(view => view.owner.kind === "guide" && view.owner.id === "axis");
  assert.equal(point.logicalDataItems, 2);
  assert.ok(axes.logicalDataItems > 0);
  const targeted = inspectProgram(program, {
    target: { kind: "guide", id: "axis" }
  });
  assert.deepEqual(targeted.views.map(view => view.owner.id), ["axis"]);
});


test("comparePrograms detects title layout and typography changes without changing title text", () => {
  const before = chart().createCanvas({ width: 900, height: 700, margin: 200 }).createTitle({ text: "Same title" });
  for (const options of [{ titleStyle: { fontSize: 30 } }, { position: "bottom", offset: 80 }, { align: "right" }]) {
    const after = before.editTitle(options);
    assert.deepEqual(after.semanticSpec.title, before.semanticSpec.title);
    const comparison = comparePrograms(before, after);
    assert.equal(comparison.equivalence, "different");
    assert.ok(comparison.changes.some(change => change.resource.id === "title" && change.effect === "guide"));
  }
  assert.equal(comparePrograms(before, before.editTitle({ titleStyle: { fontSize: 22 } })).equivalence, "equal");
});

test('plot field inspection follows source roles and explicit replacement data, including composed children', () => {
  const program = chart().createCanvas().createData({ id: 'source', values: [{ x: 1, other: 4 }, { x: 2, other: 7 }] })
    .createData({ id: 'replacement', values: [{ fresh: 3 }, { fresh: 6 }] })
    .createECDFPlot({ id: 'curve', data: 'source', field: 'x', guides: false });
  const before = program.trace.children.length;
  for (const options of [{ field: 'other' }, { data: 'replacement', field: 'fresh' }]) {
    const result = describeAction(program, { action: 'editECDFPlot', target: { kind: 'mark', id: 'curve' }, options });
    assert.equal(result.applicability, 'supported');
    assert.doesNotThrow(() => program.editECDFPlot({ target: 'curve', ...options }));
  }
  const missing = describeAction(program, { action: 'editECDFPlot', target: { kind: 'mark', id: 'curve' }, options: { field: 'missing' } });
  assert.equal(missing.applicability, 'incompatible');
  assert.equal(missing.findings[0].resource.id, 'source');
  const wrongSource = describeAction(program, { action: 'editECDFPlot', target: { kind: 'mark', id: 'curve' }, options: { data: 'replacement', field: 'other' } });
  assert.equal(wrongSource.applicability, 'incompatible');
  assert.equal(wrongSource.findings[0].resource.id, 'replacement');
  assert.equal(describeAction(program, { action: 'encodeX', target: { kind: 'mark', id: 'curve' }, options: { field: 'other' } }).applicability, 'incompatible');
  const composed = hconcat({ programs: [{ id: 'left', program }, { id: 'right', program: pointProgram() }] });
  assert.equal(describeAction(composed, { action: 'editECDFPlot', target: { kind: 'mark', id: 'curve', childPath: ['left'] }, options: { field: 'other' } }).applicability, 'supported');
  assert.equal(program.trace.children.length, before);
});

test("inspectProgram says when a Canvas grew from the size its author requested", () => {
  const rows = Array.from({ length: 12 }, (_, index) => ({ name: `Row ${index}`, value: index }));
  const fits = chart().createCanvas({ width: 640, height: 400 }).createData({ values: rows }).createTablePlot({ columns: ["name", "value"] });
  assert.deepEqual(inspectProgram(fits).findings, []);
  const grown = chart().createCanvas({ width: 640, height: 300 }).createData({ values: rows }).createTablePlot({ columns: ["name", "value"] });
  const { width, height } = grown.graphicSpec.objects.canvas.properties;
  const [finding, ...others] = inspectProgram(grown).findings;
  assert.deepEqual(others, []);
  assert.deepEqual({ severity: finding.severity, code: finding.code, reason: finding.reason },
    { severity: "info", code: "canvas-grown", reason: "guide-space" });
  assert.ok(finding.message.startsWith(`The Canvas grew from the requested 640×300 to ${width}×${height} `));
  assert.match(finding.message, /editCanvas\(\{ layout: "strict" \}\)/);
  // Inside a composition the finding names the child, and a target elsewhere leaves it out.
  const composed = hconcat({ programs: [grown, fits] });
  const [nested] = inspectProgram(composed).findings;
  assert.match(nested.message, /^The Canvas of child "view-1" grew from the requested 640×300 /);
  assert.deepEqual(inspectProgram(composed, { target: { kind: "mark", id: "table", childPath: ["view-2"] } }).findings
    .filter(item => item.code === "canvas-grown"), []);
});
