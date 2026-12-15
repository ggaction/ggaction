import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { inspectProgram } from "ggaction/inspection";

// A mark with rows and no position to draw them at draws nothing: the
// inspection says so, with the encoder that places it (FLOW-19).

const rows = Array.from({ length: 12 }, (_, i) => ({ country: ["KR", "US", "JP"][i % 3], units: i % 5 + 1, sales: 10 + i * 3 }));
const base = () => chart().createCanvas().createData({ id: "d", values: rows });

test("a second mark made with data and no positions is reported, and encoding it settles the finding", () => {
  const program = base().createBarPlot({ id: "m", x: "country", y: { field: "sales", aggregate: "sum" } })
    .createLineMark({ id: "ln", data: "d" });
  const findings = inspectProgram(program).findings.filter(finding => finding.reason === "unplaced-mark");
  assert.equal(findings.length, 1);
  assert.equal(findings[0].code, "unused-resource");
  assert.equal(findings[0].resource.id, "ln");
  assert.equal(findings[0].use, "encodeX");
  const placed = program[findings[0].use]({ target: "ln", field: "country" }).encodeY({ target: "ln", field: "sales", aggregate: "sum" });
  assert.equal(inspectProgram(placed).findings.filter(finding => finding.reason === "unplaced-mark").length, 0);
  assert.ok(placed.graphicSpec.objects.ln.items.length > 0);
});

test("a mark that inherits the positions of the mark beside it is not reported", () => {
  const program = base().createScatterPlot({ id: "m", x: "units", y: "sales" }).createLineMark({ id: "ln" });
  assert.equal(inspectProgram(program).findings.filter(finding => finding.reason === "unplaced-mark").length, 0);
});

test("a mark its own layout places (a table) is not reported", () => {
  const program = base().createTablePlot({ columns: ["country", "sales"] });
  assert.equal(inspectProgram(program).findings.filter(finding => finding.reason === "unplaced-mark").length, 0);
});
