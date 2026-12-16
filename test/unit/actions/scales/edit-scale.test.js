import test from "node:test";
import assert from "node:assert/strict";
import { chart } from "../../../../src/index.js";
import { chart as basicChart } from "../../../../src/basic.js";
import { assertAtomicFailures, assertStateUnchanged, requireTestScale, stateSnapshot } from "../../../support/program-state.js";
import { hasAction } from "../../../../src/core/programActions.js";

const rows = Object.freeze([
  Object.freeze({ x: -5, y: 1, group: "a" }),
  Object.freeze({ x: 5, y: 2, group: "b" }),
  Object.freeze({ x: 15, y: 3, group: "a" })
]);

function pointProgram() {
  return chart()
    .createCanvas({
      width: 300,
      height: 200,
      margin: { top: 10, right: 20, bottom: 30, left: 40 }
    })
    .createData({ id: "rows", values: rows })
    .createPointMark({ id: "points" })
    .encodeX({
      field: "x",
      scale: { domain: [0, 10] }
    })
    .encodeY({ field: "y" })
    .encodeColor({ field: "group" })
    .encodeRadius({ value: 3 });
}

test("edits a scale immutably and reverses its final concrete range", () => {
  const original = pointProgram();
  const before = original.graphicSpec.objects.points.items.map(
    child => child.properties.x
  );
  const edited = original.editScale({ id: "x", reverse: true });
  const after = edited.graphicSpec.objects.points.items.map(
    child => child.properties.x
  );

  assert.deepEqual(requireTestScale(original, "x"), {
    id: "x",
    type: "linear",
    domain: [0, 10],
    range: "auto"
  });
  assert.equal(requireTestScale(edited, "x").reverse, true);
  assert.deepEqual(edited.resolvedScales.x.range, [280, 40]);
  assert.deepEqual(after, before.map(value => 320 - value));
  assert.notStrictEqual(edited.semanticSpec, original.semanticSpec);
  assert.notStrictEqual(edited.graphicSpec, original.graphicSpec);
});

test("applies clamp to out-of-domain continuous values", () => {
  const unclamped = pointProgram();
  const clamped = unclamped.editScale({ id: "x", clamp: true });
  const values = clamped.graphicSpec.objects.points.items.map(
    child => child.properties.x
  );

  assert.deepEqual(values, [40, 160, 280]);
  assert.equal(clamped.resolvedScales.x.clamp, true);
});

test("resets auto domain and range while preserving omitted policies", () => {
  const explicitRange = [80, 220];
  const edited = pointProgram().editScale({
    id: "x",
    domain: "auto",
    range: explicitRange,
    nice: true,
    zero: false
  });
  explicitRange[0] = -100;

  assert.deepEqual(requireTestScale(edited, "x"), {
    id: "x",
    type: "linear",
    domain: "auto",
    range: [80, 220],
    nice: true,
    zero: false
  });
  assert.deepEqual(edited.resolvedScales.x.domain, [-5, 15]);
  assert.deepEqual(edited.resolvedScales.x.range, [80, 220]);
});

test("edits the empty-domain policy and enforces it on later data revisions", () => {
  const edited = pointProgram().editScale({
    id: "x",
    emptyDomain: "require-explicit"
  });
  const autoDomain = chart()
    .createCanvas({ width: 300, height: 200, margin: 20 })
    .createData({
      id: "rows",
      values: [{ x: -5 }, { x: 5 }, { x: 15 }],
      schema: { fields: [{ name: "x", storageType: "number" }] }
    })
    .createPointMark({ id: "points" })
    .encodeX({ field: "x" });

  assert.equal(requireTestScale(edited, "x").emptyDomain, "require-explicit");
  assert.throws(
    () => autoDomain
      .editScale({ id: "x", emptyDomain: "require-explicit" })
      .reviseData({ source: "rows", id: "empty", values: [] }),
    /explicit domain/
  );
  assert.deepEqual(autoDomain
    .editScale({ id: "x", emptyDomain: "preserve" })
    .reviseData({ source: "rows", id: "empty", values: [] })
    .resolvedScales.x.domain, [-5, 15]);
});

test("infers one existing scale and records meaningful nested actions", () => {
  const base = chart()
    .createCanvas({ width: 100, height: 100, margin: 10 })
    .createData({ id: "rows", values: [{ x: 1 }] })
    .createPointMark({ id: "points" })
    .encodeX({ field: "x" });
  const edited = base.editScale({ reverse: true });
  const node = edited.trace.children.at(-1);

  assert.equal(node.op, "editScale");
  assert.deepEqual(
    node.children.map(child => child.op),
    ["editSemantic", "rematerializeScale"]
  );
});

test("edits a color palette through the top-level palette alias", () => {
  const base = pointProgram();
  const edited = base.editScale({ id: "color", palette: "set2" });
  const fills = edited.graphicSpec.objects.points.items.map(
    item => item.properties.fill
  );

  assert.deepEqual(requireTestScale(edited, "color").range, {
    palette: "set2"
  });
  assert.deepEqual(fills, ["#66c2a5", "#fc8d62", "#66c2a5"]);
  assert.deepEqual(requireTestScale(base, "color").range, "auto");
  assert.throws(
    () => base.editScale({ id: "color", palette: "set2", range: ["red"] }),
    /both palette and range/
  );
  assert.throws(
    () => base.editScale({ id: "x", palette: "set2" }),
    /requires a color scale/
  );
  assert.throws(
    () => base.editScale({ id: "color", palette: "unknown-palette" }),
    /Unknown palette/
  );
  assert.throws(
    () => base.editScale({ id: "color", palette: undefined }),
    /Palette/
  );
});

test("rejects invalid, empty, unknown, incompatible, and ambiguous edits atomically", () => {
  const base = pointProgram();
  const ambiguous = base._clone({ context: {} });
  const invalidOptions = { id: "x", reverse: "yes" };
  assert.deepEqual(base.editScale({ id: "x" }).semanticSpec.scales, base.semanticSpec.scales,
    "an edit that states nothing changes nothing");
  assertAtomicFailures(base, [
    {
      operation: () => base.editScale({ id: "missing", reverse: true }),
      error: /Unknown scale/
    },
    {
      operation: () => base.editScale(invalidOptions),
      error: /must be a boolean/,
      inputs: [invalidOptions]
    },
    {
      operation: () => base.editScale({ id: "color", clamp: true }),
      error: /does not support clamp/
    },
    {
      operation: () => base.editScale({ id: "x", type: "time" }),
      error: /consumer incompatible with type "time"/
    }
  ]);
  assertAtomicFailures(ambiguous, [{
    operation: () => ambiguous.editScale({ reverse: true }),
    error: /requires id/
  }]);
});

test("unbound ordinal editing uses the same palette range validation as creation", () => {
  const initial={palette:{name:"viridis",count:5,extent:[0.1,0.9]}};
  const revised={palette:{name:"magma",count:7,extent:[0.08,0.92]}};
  const original=chart().createScale({id:"unbound",type:"ordinal",domain:[1,"1",true],range:initial});
  const before=stateSnapshot(original.semanticSpec);
  const input=stateSnapshot(revised);
  const edited=original.editScale({id:"unbound",range:revised});
  assert.deepEqual(requireTestScale(edited,"unbound").range,revised);
  assert.deepEqual(requireTestScale(edited,"unbound").domain,[1,"1",true]);
  assertStateUnchanged(original.semanticSpec, before);
  assertStateUnchanged(revised, input);
  assert.deepEqual(requireTestScale(original,"unbound").range,initial);
  assertAtomicFailures(original,[
    {operation:()=>original.editScale({id:"unbound",range:{palette:{name:"viridis",count:0}}}),error:/positive|count/i},
    {operation:()=>original.editScale({id:"unbound",range:{palette:{name:"viridis",extent:[-0.1,0.8]}}}),error:/extent/i},
    {operation:()=>original.editScale({id:"unbound",range:{palette:"viridis",extra:true}}),error:/only|palette/i}
  ]);
});

test("position-bound discrete scales still reject palette ranges atomically", () => {
  const program=chart().createCanvas({width:400,height:300,margin:40})
    .createData({values:[{group:"a",value:1},{group:"b",value:2}]})
    .createPointMark({id:"positions"})
    .encodeX({field:"group",fieldType:"nominal",scale:{id:"position",type:"point"}})
    .encodeY({field:"value"});
  assertAtomicFailures(program,[{operation:()=>program.editScale({id:"position",range:{palette:{name:"viridis",count:5}}}),error:/two finite numbers|range/i}]);
});

test("Basic keeps palette range creation and the Full-only generic edit boundary", () => {
  const original=basicChart().createScale({id:"color",type:"ordinal",domain:[1,"1",true],
    range:{palette:{name:"viridis",count:5,extent:[0.1,0.9]}}});
  assert.equal(hasAction(original, "editScale"), false);
  const attached=original.createCanvas({width:400,height:300,margin:40})
    .createData({values:[{x:0,y:1,group:1},{x:1,y:2,group:"1"},{x:2,y:3,group:true}]})
    .createPointMark({id:"points"}).encodeX({field:"x"}).encodeY({field:"y"})
    .encodeColor({field:"group",fieldType:"nominal",scale:{id:"color"}});
  assert.equal(attached.graphicSpec.objects.points.items.length,3);
  assert.deepEqual(requireTestScale(attached,"color").domain,[1,"1",true]);
  assert.equal(requireTestScale(original,"color").range.palette.name,"viridis");
});
