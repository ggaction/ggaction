import assert from "node:assert/strict";
import test from "node:test";

import Ajv2020 from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { SEARCH_TOOL_NAME, searchGgactionText } from "../../src/mcp/adapter.js";
import { createGgactionMcpServer } from "../../src/mcp/server.js";
import { searchGgaction } from "../../knowledge/task-resolver.js";
import { chart } from "../../src/index.js";
import { serializeProgram } from "../../src/persistence.js";
import { hconcat } from "../../src/composition.js";

const packetSchema = JSON.parse(readFileSync(new URL("../../knowledge/task-packet.schema.json", import.meta.url), "utf8"));

async function call(args) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "ggaction-contract-test", version: "1.0.0" }, { capabilities: {} });
  const server = createGgactionMcpServer();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    return await client.callTool({ name: SEARCH_TOOL_NAME, arguments: args });
  } finally {
    await client.close();
    await server.close();
  }
}

test("a change request may carry the chart's snapshot; the packet then names its plots and their editors", async () => {
  const program = chart().createCanvas().createData({ id: "d", values: [{ a: "x", b: 1 }, { a: "y", b: 2 }] })
    .createBarPlot({ id: "bars", x: "a", y: "b" });
  const result = await call({ query: "make the chart horizontal", program: serializeProgram(program) });
  assert.notEqual(result.isError, true);
  const packet = JSON.parse(result.content[0].text);
  assert.equal(new Ajv2020({ strict: false }).validate(packetSchema, packet), true);
  assert.deepEqual(packet.exactCalls, ['program.changeOrientation({ to: "horizontal" })']);
  assert.deepEqual(packet.chart.plots.map(plot => [plot.id, plot.edit.plot]), [["bars", "editPlot"]]);
  assert.ok(packet.chart.resources.some(entry => entry.kind === "scale" && entry.edit === "editScale"));
  // The named call runs on the chart it describes.
  assert.equal(program.changeOrientation({ target: packet.chart.plots[0].id, to: "horizontal" }).semanticSpec !== undefined, true);

  const refused = await call({ query: "make the chart horizontal", program: "not a snapshot" });
  assert.equal(refused.isError, true);
  const extra = await call({ query: "make the chart horizontal", code: "process.exit()" });
  assert.equal(extra.isError, true);
});

test("'a plot of A versus B' binds both positions to its operands, never to the word versus", () => {
  assert.deepEqual(searchGgaction("Create a scatter plot of x versus y colored by group").exactCalls,
    ['program.createScatterPlot({ x: "y", y: "x", color: "group" })']);
  assert.deepEqual(searchGgaction("Create a scatter plot of price versus weight").exactCalls,
    ['program.createScatterPlot({ x: "weight", y: "price" })']);
});

test("with a snapshot, every planned step is tried on that chart: a refused step names its reason and way on", async () => {
  const program = chart().createCanvas().createData({ id: "d", values: [{ a: "x", b: 1, c: 2 }, { a: "y", b: 2, c: 3 }] })
    .createScatterPlot({ id: "pts", x: "c", y: "b" });
  const validate = new Ajv2020({ strict: false }).compile(packetSchema);
  const ask = async query => {
    const result = await call({ query, program: serializeProgram(program) });
    assert.notEqual(result.isError, true);
    const packet = JSON.parse(result.content[0].text);
    assert.equal(validate(packet), true, JSON.stringify(validate.errors));
    return packet;
  };
  const red = await ask("make the points red");
  assert.deepEqual(red.exactCalls, ['program.encodeColor({ value: "red" })']);
  assert.deepEqual(red.chart.steps, [{ step: 1, name: "encodeColor", applicability: "supported", target: "pts" }]);
  assert.notEqual(program.encodeColor({ target: "pts", value: "red" }).markConfigs, undefined);

  const mean = await ask("Change the bars to show the mean instead of the sum");
  assert.equal(mean.chart.steps[0].applicability, "incompatible");
  assert.equal(mean.chart.steps[0].reason, "no-such-role");
  assert.equal(mean.chart.steps[0].use, "switchMark");
  assert.ok(mean.unresolved.some(entry => entry.constraint === "chart.step1" && entry.reason.startsWith("changeAggregate is incompatible on this chart; use switchMark")));
  // The named way on runs on this chart.
  assert.equal(program.switchMark({ target: "pts", to: "bar", x: "a", aggregate: "mean" }).semanticSpec.layers.length > 0, true);

  const data = await ask("update the data with the new rows");
  assert.equal(data.chart.steps[0].applicability, "needs-input");
});

test("explicit plot changes keep the requested destination and the named action", () => {
  for (const query of ["changeOrientation to diagonal", "changeAggregate to unknown"]) {
    const packet = searchGgaction(query);
    assert.deepEqual(packet.exactCalls, [], query);
    assert.ok(packet.unresolved.length > 0);
  }
  for (const [query, call] of [
    ["changeAggregate to false", 'program.changeAggregate({ to: false })'],
    ["changeAggregate to stdevP", 'program.changeAggregate({ to: "stdevP" })'],
    ["changeAggregate to median", 'program.changeAggregate({ to: "median" })'],
    ["changeOrientation vertical", 'program.changeOrientation({ to: "vertical" })'],
    ["editPlot orientation vertical", 'program.editPlot({ orientation: "vertical" })'],
    ["show the mean of revenue", 'program.editPlot({ value: { field: "revenue", aggregate: "mean" } })']
  ]) assert.deepEqual(searchGgaction(query).exactCalls, [call], query);
});

test("a request in another script is told the words it is read in; a plan too large is cut, never refused", () => {
  const korean = searchGgaction("막대를 평균으로 바꿔줘");
  assert.deepEqual(korean.exactCalls, []);
  const language = korean.unresolved.find(entry => entry.constraint === "query.language");
  assert.ok(language);
  assert.match(language.reason, /editPlot aggregate mean/);
  assert.deepEqual(searchGgaction("editPlot aggregate mean").exactCalls, ['program.editPlot({ aggregate: "mean" })']);

  const dense = [
    "createCanvas", "createData", "createPointMark", "createTickMark", "createTextMark", "createLineMark",
    "createBarMark", "createAreaMark", "createRuleMark", "createArcMark", "createRectMark", "encodeX",
    "encodeY", "encodeColor", "encodeSize", "encodeShape", "createAxes", "createLegend", "createGrid", "createTitle"
  ].join(" ");
  const cut = searchGgaction(dense);
  assert.ok(Buffer.byteLength(JSON.stringify(cut)) <= 6144);
  assert.ok(cut.actionPlan.length > 0);
  const budget = cut.unresolved.find(entry => entry.constraint === "packet.budget");
  assert.match(budget.reason, /^The plan was cut after step \d+/);
  assert.equal(cut.exactCalls.length, cut.actionPlan.length);
});

test("with a snapshot, each step's call is read as written: quoted words, no options, a step the chart cannot run yet", async () => {
  const program = chart().createCanvas().createData({ id: "d", values: [{ a: "x", b: 1, c: 2 }, { a: "y", b: 2, c: 3 }] })
    .createScatterPlot({ id: "pts", x: "c", y: "b" });
  const ask = query => JSON.parse(searchGgactionText(query, { program: serializeProgram(program) }));

  // Quotes inside the words are part of them.
  const titled = ask('set the title to Say "hi" now');
  assert.deepEqual(titled.exactCalls, ['program.editTitle({ text: "Say \\"hi\\" now" })']);
  assert.deepEqual(titled.chart.steps, [{ step: 1, name: "editTitle", applicability: "supported" }]);
  assert.equal(program.editTitle({ text: 'Say "hi" now' }).graphicSpec.objects.chartTitle.properties.text, 'Say "hi" now');

  // A call written without options is tried with none.
  const unfaceted = ask("remove the facet");
  assert.deepEqual(unfaceted.exactCalls, ["program.removeFacet()"]);
  assert.deepEqual(unfaceted.chart.steps, [{ step: 1, name: "removeFacet", applicability: "supported" }]);

  // A step that names a mark this chart does not have needs that input.
  const overlay = ask("createOverlay");
  assert.deepEqual(overlay.chart.steps, [{ step: 1, name: "createOverlay", applicability: "needs-input", requirements: ["source"] }]);
  assert.ok(overlay.unresolved.some(entry => entry.constraint === "chart.step1" &&
    entry.reason === "createOverlay is needs-input on this chart."));

  // A refused step names the values the chart has; a runtime step is not tried.
  const scatter = ask("scatter plot as svg");
  assert.equal(scatter.chart.steps.length, 1);
  assert.deepEqual(scatter.chart.steps[0].candidates, ["a", "b", "c"]);
  assert.equal(scatter.chart.steps[0].reason, "field-unavailable");
  assert.equal(scatter.chart.steps[0].use, undefined);
  assert.ok(scatter.unresolved.some(entry => entry.constraint === "chart.step1" &&
    entry.reason.startsWith("createScatterPlot is incompatible on this chart: createScatterPlot x field")));
});

test("with a composition's snapshot, each plot and resource is named with the childPath of its view", () => {
  const base = () => chart().createCanvas().createData({ id: "d", values: [{ a: "x", b: 1, c: 2 }, { a: "y", b: 2, c: 3 }] });
  const program = hconcat({ programs: [base().createScatterPlot({ id: "s", x: "c", y: "b" }), base().createBarPlot({ id: "bars", x: "a", y: "b" })] });
  const packet = JSON.parse(searchGgactionText("make the chart horizontal", { program: serializeProgram(program) }));
  assert.deepEqual(packet.chart.plots.map(plot => [plot.id, plot.childPath]), [["s", ["s"]], ["bars", ["bars"]]]);
  const scales = packet.chart.resources.filter(entry => entry.kind === "scale");
  assert.ok(scales.length > 0 && scales.every(entry => Array.isArray(entry.childPath) && entry.edit === "editScale"));
  // The address each names runs on the composition.
  const plot = packet.chart.plots.find(entry => entry.id === "bars");
  assert.equal(program[plot.edit.plot]({ target: { childPath: plot.childPath, id: plot.id }, orientation: "horizontal" })
    .children.bars.semanticSpec.layers.length > 0, true);
});
