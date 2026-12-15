import assert from "node:assert/strict";
import test from "node:test";

import Ajv2020 from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { SEARCH_TOOL_NAME } from "../../src/mcp/adapter.js";
import { createGgactionMcpServer } from "../../src/mcp/server.js";
import { searchGgaction } from "../../knowledge/task-resolver.js";
import { chart } from "../../src/index.js";
import { serializeProgram } from "../../src/persistence.js";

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
  assert.deepEqual(packet.exactCalls, ['program.editPlot({ orientation: "horizontal" })']);
  assert.deepEqual(packet.chart.plots.map(plot => [plot.id, plot.edit.plot]), [["bars", "editPlot"]]);
  assert.ok(packet.chart.resources.some(entry => entry.kind === "scale" && entry.edit === "editScale"));
  // The named call runs on the chart it describes.
  assert.equal(program.editPlot({ target: packet.chart.plots[0].id, orientation: "horizontal" }).semanticSpec !== undefined, true);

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
