import { packageVersion } from "../../src/version.js";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import Ajv2020 from "ajv/dist/2020.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import {
  docsFallbackResources,
  KnowledgeResourceError,
  listKnowledgeResources,
  listKnowledgeResourceTemplates,
  readKnowledgeResource,
  SEARCH_TOOL_NAME,
  searchGgactionText
} from "../../src/mcp/adapter.js";
import { createGgactionMcpServer } from "../../src/mcp/server.js";

async function connectedPair() {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client(
    { name: "ggaction-contract-test", version: "1.0.0" },
    { capabilities: {} }
  );
  const server = createGgactionMcpServer();
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport)
  ]);
  return {
    client,
    close: async () => {
      await client.close();
      await server.close();
    }
  };
}

test("exposes exactly one read-only search tool with a byte-equal direct payload", async () => {
  const { client, close } = await connectedPair();
  try {
    const listed = await client.listTools();
    assert.deepEqual(listed.tools.map(tool => tool.name), [SEARCH_TOOL_NAME]);
    assert.deepEqual(listed.tools[0].annotations, {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    });
    assert.match(listed.tools[0].description, /exact imports, authoring prerequisites/);
    assert.match(
      listed.tools[0].inputSchema.properties.query.description,
      /Do not append dataset contents, code scaffolding, or evaluator instructions/
    );

    const query = "scatter plot with a color legend at bottom as svg";
    const direct = searchGgactionText(query);
    const called = await client.callTool({
      name: SEARCH_TOOL_NAME,
      arguments: { query }
    });
    assert.equal(called.content.length, 1);
    assert.deepEqual(called.content[0], { type: "text", text: direct });
    assert.equal(Buffer.byteLength(called.content[0].text) <= 6144, true);
    const packet = JSON.parse(called.content[0].text);
    assert.equal(packet.schemaVersion, 5);
    assert.equal(packet.packageVersion, packageVersion);
    assert.deepEqual(packet.authoring.imports, [
      'import { chart } from "ggaction";',
      'import { renderToSVG } from "ggaction/svg";'
    ]);
    assert.deepEqual(packet.authoring.prerequisites.map(entry => entry.id), [
      "action.createCanvas",
      "action.createData"
    ]);
    assert.equal(packet.unsupported.length, 0);
    assert.equal(packet.unresolved.length, 0);
    assert.deepEqual(packet.unmatchedRequirements, []);
    assert.equal(packet.placeholderBindings.some(entry => entry.name === "values"), true);
  } finally {
    await close();
  }
});

test("answers a request to change an existing chart with calls to append", async () => {
  const { client, close } = await connectedPair();
  try {
    const listed = await client.listTools();
    assert.match(listed.tools[0].description, /a change to the chart the caller already has/);
    assert.match(listed.tools[0].inputSchema.properties.query.description, /change requested to an existing chart/);

    const query = "make it horizontal and sort the bars by revenue descending";
    const called = await client.callTool({ name: SEARCH_TOOL_NAME, arguments: { query } });
    assert.deepEqual(called.content, [{ type: "text", text: searchGgactionText(query) }]);
    const packet = JSON.parse(called.content[0].text);
    assert.equal(packet.schemaVersion, 5);
    assert.deepEqual(packet.authoring.prerequisites, []);
    assert.deepEqual(packet.authoring.steps, [
      'program = program.editPlot({ orientation: "horizontal" })',
      'program = program.orderCategories({ by: { field: "revenue", aggregate: "sum" }, direction: "descending" })'
    ]);
    assert.deepEqual(packet.placeholderBindings.map(entry => [entry.name, entry.kind, entry.required]),
      [["program", "program", true], ["target", "resource", false]]);
    assert.equal(packet.unresolved.length, 0);
    assert.deepEqual(packet.unmatchedRequirements, []);
  } finally {
    await close();
  }
});

test("keeps resource discovery bounded and reads exact cards and recipes", async () => {
  const resourcesArtifact = JSON.parse(readFileSync(
    new URL("../../knowledge/mcp-resources.json", import.meta.url),
    "utf8"
  ));
  const resourcesSchema = JSON.parse(readFileSync(
    new URL("../../knowledge/mcp-resources.schema.json", import.meta.url),
    "utf8"
  ));
  const validateResources = new Ajv2020({ strict: true }).compile(resourcesSchema);
  assert.equal(
    validateResources(resourcesArtifact),
    true,
    JSON.stringify(validateResources.errors)
  );
  const resources = listKnowledgeResources();
  const templates = listKnowledgeResourceTemplates();
  assert.equal(resources.length, 11);
  assert.deepEqual(templates.map(template => template.uriTemplate), [
    "ggaction://actions/{name}",
    "ggaction://docs/{section}"
  ]);
  assert.equal(resources.some(resource => resource.uri.startsWith("ggaction://docs/")), false);

  const card = readKnowledgeResource("ggaction://actions/createScatterPlot");
  const overview = readKnowledgeResource("ggaction://overview");
  const recipe = readKnowledgeResource("ggaction://recipes/scatter-svg");
  assert.equal(JSON.parse(card.text).name, "createScatterPlot");
  assert.equal(JSON.parse(overview.text).packageVersion, packageVersion);
  assert.equal(JSON.parse(recipe.text).packageVersion, packageVersion);
  assert.deepEqual(JSON.parse(recipe.text).packet.exactCalls, [
    "program.createScatterPlot({ x: { field: \"x\", fieldType: \"quantitative\" }, y: { field: \"y\", fieldType: \"quantitative\" }, color: \"category\", guides: { legend: { position: \"bottom\" } } })",
    "renderToSVG(program)"
  ]);
  assert.deepEqual(JSON.parse(recipe.text).packet.authoring.steps, [
    'program = program.createScatterPlot({ x: { field: "x", fieldType: "quantitative" }, y: { field: "y", fieldType: "quantitative" }, color: "category", guides: { legend: { position: "bottom" } } })',
    "const output = renderToSVG(program)"
  ]);
  for (const resource of [overview, card, recipe]) {
    assert.ok(Buffer.byteLength(resource.text) <= 6144, resource.uri);
  }
});

test("permits documentation only for the latest unresolved result", async () => {
  const resolved = JSON.parse(searchGgactionText("scatter plot as svg"));
  const unresolved = JSON.parse(searchGgactionText("make a chart"));
  assert.deepEqual(docsFallbackResources(resolved), []);
  assert.deepEqual(
    docsFallbackResources(unresolved).map(resource => resource.uri),
    ["ggaction://docs/choose-chart-type"]
  );

  const { client, close } = await connectedPair();
  try {
    await assert.rejects(
      client.readResource({ uri: "ggaction://docs/choose-chart-type" }),
      /available only when recommended/
    );
    await client.callTool({
      name: SEARCH_TOOL_NAME,
      arguments: { query: "make a chart" }
    });
    const section = await client.readResource({
      uri: "ggaction://docs/choose-chart-type"
    });
    assert.match(section.contents[0].text, /^# Choose a chart or mark type/);
    assert.ok(Buffer.byteLength(section.contents[0].text) <= 2048);

    await client.callTool({
      name: SEARCH_TOOL_NAME,
      arguments: { query: "scatter plot as svg" }
    });
    await assert.rejects(
      client.readResource({ uri: "ggaction://docs/choose-chart-type" }),
      /available only when recommended/
    );
  } finally {
    await close();
  }
});

test("does not require or authorize documentation for a terminal unsupported result", async () => {
  const packet = JSON.parse(searchGgactionText("map chart"));
  assert.deepEqual(packet.unsupported.map(entry => entry.constraint), ["unsupported.geo"]);
  assert.deepEqual(packet.unresolved, []);
  assert.deepEqual(docsFallbackResources(packet), []);

  const { client, close } = await connectedPair();
  try {
    await client.callTool({
      name: SEARCH_TOOL_NAME,
      arguments: { query: "map chart" }
    });
    await assert.rejects(
      client.readResource({ uri: "ggaction://docs/unsupported-capabilities" }),
      /available only when recommended/
    );
  } finally {
    await close();
  }
});

test("routes attached-label removal to its explicit source selector", () => {
  const packet = JSON.parse(searchGgactionText("remove labels from bar"));
  assert.deepEqual(packet.matchedConstraints, ["lifecycle.labels.remove"]);
  assert.deepEqual(packet.actionPlan.map(step => step.name), ["removeMarkLabels"]);
  assert.deepEqual(packet.exactCalls, [
    'program.removeMarkLabels({ source: "bars" })'
  ]);
  assert.deepEqual(packet.unmatchedRequirements, []);
  assert.deepEqual(packet.unresolved, []);
  assert.deepEqual(packet.unsupported, []);
});

test("routes selected-label reset to the exact attached-label editor", () => {
  const packet = JSON.parse(searchGgactionText("show all labels"));
  assert.deepEqual(packet.matchedConstraints, ["selection.labels.membership"]);
  assert.deepEqual(packet.actionPlan.map(step => step.name), ["editMarkLabelSelection"]);
  assert.deepEqual(packet.exactCalls, [
    'program.editMarkLabelSelection({ target: "labels", all: true })'
  ]);
  assert.deepEqual(packet.unmatchedRequirements, []);
  assert.deepEqual(packet.unresolved, []);
  assert.deepEqual(packet.unsupported, []);
});

test("routes semantic label placement to the exact attached-label editor", () => {
  const packet = JSON.parse(searchGgactionText("labels outside bars"));
  assert.deepEqual(packet.matchedConstraints, ["layout.labels.semanticPlacement"]);
  assert.deepEqual(packet.actionPlan.map(step => step.name), ["editMarkLabelPlacement"]);
  assert.deepEqual(packet.exactCalls, [
    'program.editMarkLabelPlacement({ target: "labels", placement: { anchor: "outsideEnd" } })'
  ]);
  assert.deepEqual(packet.unmatchedRequirements, []);
  assert.deepEqual(packet.unresolved, []);
  assert.deepEqual(packet.unsupported, []);
});

test("rejects legacy unresolved entries that omit their explicit resource", () => {
  assert.throws(
    () => docsFallbackResources({
      unresolved: [{ constraint: "renderer.format", reason: "Choose a renderer." }]
    }),
    /has no explicit documentation resource/
  );
});

test("rejects non-knowledge resources and invalid tool arguments without execution", async () => {
  const { client, close } = await connectedPair();
  try {
    const invalid = await client.callTool({
      name: SEARCH_TOOL_NAME,
      arguments: { query: "scatter plot", code: "process.exit()" }
    });
    assert.equal(invalid.isError, true);
    assert.match(invalid.content[0].text, /accepts exactly one argument/);
    await assert.rejects(
      client.readResource({ uri: "file:///etc/passwd" }),
      /Unsupported knowledge resource URI/
    );
    await assert.rejects(
      client.callTool({ name: "render_chart", arguments: {} }),
      /Unknown tool/
    );
  } finally {
    await close();
  }
});

test("keeps the MCP implementation out of chart execution and network surfaces", () => {
  const packageJson = JSON.parse(readFileSync(
    new URL("../../package.json", import.meta.url),
    "utf8"
  ));
  assert.deepEqual(packageJson.bin, {
    "ggaction-mcp": "./src/mcp/cli.js"
  });
  assert.equal(packageJson.peerDependencies["@modelcontextprotocol/sdk"], "^1.32.1");
  assert.equal(Object.keys(packageJson.exports).includes("./mcp"), false);

  const sources = [
    "../../src/mcp/adapter.js",
    "../../src/mcp/server.js",
    "../../src/mcp/cli.js"
  ].map(relative => readFileSync(new URL(relative, import.meta.url), "utf8")).join("\n");
  for (const forbidden of [
    "node:child_process",
    "node:net",
    "node:http",
    "node:https",
    "node:dgram",
    "fetch(",
    "eval(",
    "new Function("
  ]) {
    assert.equal(sources.includes(forbidden), false, forbidden);
  }
  assert.equal(sources.includes("../index.js"), false);
  assert.equal(sources.includes("../renderers/"), false);
});

test("refuses a knowledge resource it does not hold, naming the address read", () => {
  const refusals = [
    ["not a uri", /^Invalid knowledge resource URI: not a uri$/],
    ["ggaction://actions/createScatterPlot#options", /^Unsupported knowledge resource URI/],
    ["ggaction://actions/createScatterPlot/options", /^Unknown knowledge resource URI/],
    ["ggaction://actions/drawEverything", /^Unknown ggaction action: drawEverything$/],
    ["ggaction://recipes/no-such-recipe", /^Unknown ggaction recipe: no-such-recipe$/],
    ["ggaction://charts/scatter", /^Unknown knowledge resource URI: ggaction:\/\/charts\/scatter$/]
  ];
  for (const [uri, message] of refusals) {
    assert.throws(() => readKnowledgeResource(uri), error => error instanceof KnowledgeResourceError && message.test(error.message), uri);
  }
  assert.throws(() => readKnowledgeResource("ggaction://docs/no-such-section", { allowedDocs: ["ggaction://docs/no-such-section"] }),
    /^KnowledgeResourceError: Unknown docs fallback section: no-such-section$/);
});

test("recommends only documentation sections it holds", () => {
  const recommending = resource => ({ unresolved: [{ constraint: "chart.kind", reason: "Choose.", resources: [resource] }] });
  assert.throws(() => docsFallbackResources(recommending("ggaction://actions/createScatterPlot")),
    /^KnowledgeResourceError: Invalid unresolved documentation resource: ggaction:\/\/actions\/createScatterPlot$/);
  assert.throws(() => docsFallbackResources(recommending("ggaction://docs/choose-chart-type/more")), /Invalid unresolved documentation resource/);
  assert.throws(() => docsFallbackResources(recommending("ggaction://docs/no-such-section")),
    /^KnowledgeResourceError: Unknown unresolved documentation resource: ggaction:\/\/docs\/no-such-section$/);
  assert.throws(() => docsFallbackResources({ unresolved: [{ reason: "Choose.", resources: [] }] }),
    /^KnowledgeResourceError: Unresolved constraint unknown has no explicit documentation resource\.$/);
});
