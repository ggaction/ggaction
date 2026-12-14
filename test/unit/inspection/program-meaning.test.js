import assert from "node:assert/strict";
import test from "node:test";

import { chart, hconcat } from "../../../src/index.js";
import { chart as basicChart } from "../../../src/basic.js";
import { programMeaning, sameChart } from "../../../src/inspection.js";
import { deserializeProgram, serializeProgram } from "../../../src/persistence.js";

const rows = [{ month: "Jan", sales: 12 }, { month: "Feb", sales: 18 }, { month: "Mar", sales: 9 }];
const bars = (program = chart()) => program
  .createCanvas({ width: 480, height: 300 })
  .createData({ values: rows })
  .createBarPlot({ x: "month", y: "sales" });

test("independently built programs are the same chart although their allocated identity differs", () => {
  const first = bars(), second = bars();
  assert.notDeepEqual(first.semanticSpec.datasets[0].logicalId, second.semanticSpec.datasets[0].logicalId);
  assert.equal(sameChart(first, second), true);
  assert.deepEqual(programMeaning(first), programMeaning(second));
  assert.equal(sameChart(first, deserializeProgram(serializeProgram(first))), true);
});

test("any change to what a program says or draws makes a different chart", () => {
  const first = bars();
  assert.equal(sameChart(first, bars().createTitle({ text: "Sales" })), false);
  assert.equal(sameChart(first, bars().editCanvas({ width: 520 })), false);
  assert.equal(sameChart(first, chart().createCanvas({ width: 480, height: 300 })
    .createData({ values: rows.map(row => ({ ...row, sales: row.sales + 1 })) })
    .createBarPlot({ x: "month", y: "sales" })), false);
  assert.equal(sameChart(first, bars().switchMark({ to: "point" })), false);
});

test("the meaning is frozen, keeps composition children and drops allocated identity only", () => {
  const meaning = programMeaning(bars());
  assert.deepEqual(Object.keys(meaning).sort(), ["graphicSpec", "semanticSpec"]);
  assert.equal(Object.isFrozen(meaning) && Object.isFrozen(meaning.semanticSpec.datasets[0]), true);
  const dataset = meaning.semanticSpec.datasets[0];
  for (const key of ["logicalId", "revision", "allocationId", "rowKeys", "nextGeneratedKey"]) assert.equal(Object.hasOwn(dataset, key), false, key);
  assert.deepEqual(dataset.values, rows);
  const pair = title => hconcat({ programs: [{ id: "left", program: bars() }, { id: "right", program: bars().createTitle({ text: title }) }] });
  const composed = pair("Right");
  assert.deepEqual(Object.keys(programMeaning(composed).children).sort(), ["left", "right"]);
  assert.equal(sameChart(composed, pair("Right")), true);
  assert.equal(sameChart(composed, pair("Left")), false);
});

test("trace and Basic programs: trace is not meaning, and Basic programs compare too", () => {
  const first = bars();
  assert.equal(sameChart(first, bars()), true);
  assert.notDeepEqual(first.trace, undefined);
  assert.equal(sameChart(bars(basicChart()), bars(basicChart())), true);
});

test("only closed programs are accepted", () => {
  assert.throws(() => programMeaning({ semanticSpec: {}, graphicSpec: {} }), TypeError);
  assert.throws(() => sameChart(bars(), {}), /Second program must be a ggaction program/);
});
