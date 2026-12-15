import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../src/index.js";
import { hconcat } from "../../../src/composition.js";
import { deserializeProgram, recordedCalls, serializeProgram } from "../../../src/persistence.js";
import { sameChart } from "../../../src/inspection.js";

const rows = [{ c: "a", g: "x", v: 1, u: 2 }, { c: "b", g: "y", v: 3, u: 4 }, { c: "c", g: "x", v: 5, u: 1 }];
const authored = () => chart().createCanvas().createData({ id: "d", values: rows })
  .createScatterPlot({ id: "m", x: "u", y: "v" })
  .editScale({ target: "x", domain: [0, 10] })
  .editPointMark({ fill: "red" })
  .editPlot({ color: "g" });

test("each request node keeps the options it was written with, so the trace replays", () => {
  const program = authored();
  const scale = program.trace.children.find(node => node.op === "editScale");
  assert.deepEqual(scale.request.domain, [0, 10]);
  // The bounded summary every node keeps stays beside it.
  assert.equal(scale.args.domainCount, 2);
  const calls = recordedCalls(program);
  assert.deepEqual(calls.map(call => call.action),
    ["createCanvas", "createData", "createScatterPlot", "editScale", "editPointMark", "editPlot"]);
  const replayed = calls.reduce((current, call) => current[call.action](call.options), chart());
  assert.equal(sameChart(replayed, program), true);
  // A saved program keeps them.
  assert.deepEqual(recordedCalls(deserializeProgram(serializeProgram(program))), calls);
});

test("a call scoped to a view keeps its options; one that is not plain data says it cannot replay", () => {
  const view = authored();
  const composed = hconcat({ programs: [view, view] })
    .editPointMark({ target: { childPath: ["view-1"], id: "m" }, fill: "blue" });
  const [concat, scoped] = recordedCalls(composed);
  assert.deepEqual([concat.action, concat.replayable], ["hconcat", false]);
  assert.deepEqual(scoped.options, { target: { childPath: ["view-1"], id: "m" }, fill: "blue" });
  const large = chart().createCanvas().createData({ id: "big", values: Array.from({ length: 2000 }, (_, x) => ({ x, y: x })) });
  const [, data] = recordedCalls(large);
  assert.deepEqual(data, { action: "createData", replayable: false, summary: { id: "big", valuesCount: 2000 } });
});
