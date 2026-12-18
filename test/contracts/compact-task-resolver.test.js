import assert from "node:assert/strict";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

import Ajv2020 from "ajv/dist/2020.js";
import { createCanvas } from "@napi-rs/canvas";

import { chart, render } from "../../src/index.js";
import { renderToSVG } from "../../src/renderers/svg.js";
import {
  searchGgaction,
  taskPacketBytes,
  validateResolverKnowledge
} from "../../knowledge/task-resolver.js";
import { docsFallbackResources } from "../../src/mcp/adapter.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const knowledgeRoot = path.join(root, "knowledge");
const typesRoot = path.join(root, "types");
const tscFile = path.join(root, "node_modules/.bin/tsc");
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const authoringPrerequisites = [
  {
    id: "action.createCanvas",
    signature: "createCanvas(options?: TargetedOptions<CanvasOptions>): ChartProgram;",
    call: "program = program.createCanvas({ width: 800, height: 600 })",
    bindings: []
  },
  {
    id: "action.createData",
    signature: "createData<Row extends object>(options: CreateDataOptions<Row>): ChartProgram;",
    call: "program = program.createData({ values })",
    bindings: ["values"]
  }
];

// A request to change the chart the caller holds, and the calls appended for it.
test("explicit requests still resolve the four original action names", () => {
  for (const name of ["encodeRadius", "editLegendLayout", "editLegendSymbols", "editLegendBorder"]) {
    assert.deepEqual(searchGgaction(name).actionPlan.map(entry => entry.name), [name]);
  }
});

test("new point and legend revisions use the shared public names", () => {
  const points = chart().createCanvas().createData({ values: [{ x: 1, y: 2 }, { x: 2, y: 4 }] })
    .createScatterPlot({ x: "x", y: "y", guides: false });
  const legend = points.encodeSize({ field: "y" }).createLegend({ channels: ["size"] });
  for (const [base, query, call] of [
    [points, "set point radius to 5", "encodePointRadius({ value: 5 })"],
    [legend, "add a legend border", "editLegend({ border: true })"],
    [legend, "set legend sample count to 5", "editLegend({ count: 5 })"],
    [legend, "move the legend to the bottom", 'editLegend({ position: "bottom" })']
  ]) {
    const packet = searchGgaction(query);
    assert.deepEqual(packet.authoring.steps, ["program = program." + call], query);
    assert.deepEqual(packet.unresolved, [], query);
    assert.deepEqual(packet.unmatchedRequirements, [], query);
    assert.match(renderToSVG(appendAuthoringSteps(base, packet)), /^<svg/, query);
  }
  for (const query of ["set legend sample count to 1", "set point radius to -1"]) {
    assert.deepEqual(searchGgaction(query).exactCalls, [], query);
  }
});

const revisionCases = [
  ["make it horizontal", ['program = program.changeOrientation({ to: "horizontal" })']],
  ["switch to a line chart", ['program = program.switchMark({ to: "line" })']],
  ["convert the chart to a horizontal bar chart", ['program = program.switchMark({ to: "bar", orientation: "horizontal" })']],
  ["use an area chart instead", ['program = program.switchMark({ to: "area" })']],
  ["sort by revenue descending", ['program = program.orderCategories({ by: { field: "revenue", aggregate: "sum" }, direction: "descending" })']],
  ["sort alphabetically", ['program = program.orderCategories({ by: "category" })']],
  ["show the average instead", ['program = program.changeAggregate({ to: "mean" })']],
  ["set the value to cost", ['program = program.editPlot({ value: "cost" })']],
  ["colour by segment", ['program = program.encodeColor({ field: "segment" })']],
  ["only show rows where revenue > 20", ['program = program.filterMarks({ field: "revenue", op: "gt", value: 20 })']],
  ["highlight bars where country is JP in orange", ['program = program.highlightMarks({ select: { field: "country", op: "eq", value: "JP" }, color: "orange" })']],
  ["highlight the bars where revenue is above 20", ['program = program.highlightMarks({ select: { field: "revenue", op: "gt", value: 20 } })']],
  ["keep only the bars where cost is at most 14", ['program = program.filterMarks({ field: "cost", op: "lte", value: 14 })']],
  ["add data labels", ["program = program.createMarkLabels({})"]],
  ["add a horizontal reference line at 50", ["program = program.createReferenceLine({ y: 50 })"]],
  ["change the title to Sales by country", ['program = program.editTitle({ text: "Sales by country" })']],
  ["rename the x axis to Country", ['program = program.editXAxisTitle({ text: "Country" })']],
  ["remove the grid", ["program = program.removeGrid({})"]],
  ["colour by segment and move the legend to the bottom", [
    'program = program.encodeColor({ field: "segment" })',
    'program = program.editLegend({ position: "bottom" })'
  ]],
  ["rotate x axis labels by 45 degrees", ['program = program.editXAxisLabels({ rotation: { value: 45, unit: "degrees" } })']],
  ["rotate the x axis labels 30 degrees", ['program = program.editXAxisLabels({ rotation: { value: 30, unit: "degrees" } })']],
  ["resize the canvas to 800 by 500", ["program = program.editCanvas({ width: 800, height: 500 })"]],
  ["make it 900 wide", ["program = program.editCanvas({ width: 900 })"]],
  ["make the chart 900 wide and 500 tall", ["program = program.editCanvas({ width: 900, height: 500 })"]],
  ["fit canvas", ["program = program.fitCanvas({})"]],
  ["update the data", ["program = program.reviseData({ values: values })"]],
  ["use the new rows", ["program = program.reviseData({ values: values })"]],
  ["make it horizontal, show the mean, and add data labels", [
    'program = program.changeOrientation({ to: "horizontal" })',
    'program = program.changeAggregate({ to: "mean" })',
    "program = program.createMarkLabels({})"
  ]]
];

async function json(name) {
  return JSON.parse(await readFile(path.join(knowledgeRoot, name), "utf8"));
}

function appendAuthoringSteps(program, packet, values) {
  return packet.authoring.steps.reduce(
    (current, step) => new Function("program", "values", `${step}; return program;`)(current, values),
    program
  );
}

function runtimeSignature(source, name) {
  const marker = `export function ${name}(`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, name);
  let depth = 0;
  let closed = -1;
  for (let index = start + marker.length - 1; index < source.length; index += 1) {
    if (source[index] === "(") depth += 1;
    if (source[index] === ")") {
      depth -= 1;
      if (depth === 0) {
        closed = index;
        break;
      }
    }
  }
  assert.notEqual(closed, -1, name);
  const finish = source.indexOf(";", closed);
  assert.notEqual(finish, -1, name);
  return source.slice(start + "export function ".length, finish + 1)
    .replace(/\s+/g, " ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .trim();
}

async function executeAuthoring(packet, { rows, renderer }) {
  const canvas = createCanvas(320, 220);
  const context = canvas.getContext("2d");
  const source = [
    packet.authoring.initialize,
    ...packet.authoring.prerequisites.map(entry => entry.call),
    ...packet.authoring.steps,
    renderer === "svg" ? "return { program, output }" : "return { program }"
  ].join(";\n");
  return new AsyncFunction(
    "chart",
    "render",
    "renderToSVG",
    "context",
    "values",
    source
  )(chart, render, renderToSVG, context, rows);
}

test("chart packets either materialize their chart or expose the missing decision", async () => {
  const rows = [
    { x: 1, y: 2, angle: 0, distance: 2, value: 0, category: "A", series: "one" },
    { x: 2, y: 3, angle: 120, distance: 3, value: 3, category: "B", series: "one" },
    { x: 3, y: 4, angle: 240, distance: 4, value: 4, category: "C", series: "one" }
  ];
  for (const [query, kind, count, unresolved] of [
    ["pie chart", "arc", 3, []],
    ["donut chart", "arc", 3, []],
    ["density plot", "area", 1, []],
    ["rose chart", "arc", 3, []],
    ["radial bar chart", "arc", 3, []],
    ["polar scatter plot", "point", 3, []],
    ["polar line chart", "line", 1, []],
    ["radar chart", "line", 1, []],
    ["area chart", "area", 1, []],
    ["rug plot", "tick", 3, []],
    ["strip plot", "point", 3, []]
  ]) {
    const packet = searchGgaction(query);
    assert.deepEqual(packet.unresolved.map(entry => entry.constraint), unresolved, query);
    const { program } = await executeAuthoring(packet, { rows });
    assert.equal(program.semanticSpec.layers.length, 1, query);
    const [layer] = program.semanticSpec.layers;
    assert.equal(layer.mark.type, kind, query);
    const items = program.graphicSpec.objects[layer.id].items;
    assert.equal(items.length, count, query);
    if (unresolved.length > 0) {
      assert.ok(packet.unresolved.every(entry => entry.resources.length > 0), query);
      assert.deepEqual(docsFallbackResources(packet).map(resource => resource.uri), [
        "ggaction://docs/action-reference"
      ], query);
      continue;
    }
    assert.ok(Object.keys(layer.encoding).length >= 2, query);
    assert.ok(items.every(item => Object.keys(item.properties).length > 0), query);
    if (["arc", "line"].includes(kind)) {
      const coordinate = program.semanticSpec.coordinates.find(entry => entry.id === layer.coordinate);
      assert.equal(coordinate.type, "polar", query);
      assert.ok(layer.encoding.theta && (layer.encoding.radius || kind === "arc"), query);
    }
  }
});

test("raw mark requests remain distinct from incomplete chart requests", () => {
  for (const [query, action] of [["area mark", "createAreaMark"], ["tick mark", "createTickMark"]]) {
    const packet = searchGgaction(query);
    assert.deepEqual(packet.unresolved, [], query);
    assert.deepEqual(packet.actionPlan.map(entry => entry.name), [action], query);
  }
  assert.deepEqual(searchGgaction("area chart").actionPlan.map(entry => entry.name), ["createAreaPlot"]);
  assert.deepEqual(searchGgaction("rug plot").actionPlan.map(entry => entry.name), ["createRugPlot"]);
  assert.deepEqual(searchGgaction("strip plot").actionPlan.map(entry => entry.name), ["createStripPlot"]);
});

test("specific polar phrases shadow only overlapping generic chart phrases", async () => {
  for (const query of ["radial bar chart", "polar area chart", "polar scatter plot", "polar line chart"]) {
    const packet = searchGgaction(query);
    const constraint = {
      "radial bar chart": "chart.radialBar",
      "polar area chart": "chart.rose",
      "polar scatter plot": "chart.polarScatter",
      "polar line chart": "chart.polarLine"
    }[query];
    assert.deepEqual(packet.matchedConstraints, [constraint], query);
    assert.equal(packet.actionPlan.some(entry => entry.name === "createBarPlot"), false, query);
    assert.equal(packet.actionPlan.some(entry => entry.name === "createAreaMark"), false, query);
    assert.equal(packet.actionPlan.some(entry => entry.name === "createScatterPlot"), false, query);
    assert.equal(packet.actionPlan.some(entry => entry.name === "createLinePlot"), false, query);
  }
  const separate = searchGgaction("radial bar chart and bar chart");
  assert.ok(separate.matchedConstraints.includes("chart.radialBar"));
  assert.ok(separate.matchedConstraints.includes("chart.bar"));
  const { program } = await executeAuthoring(separate, { rows: [
    { value: 2, category: "A", series: "one" },
    { value: 3, category: "B", series: "one" }
  ] });
  assert.deepEqual(program.semanticSpec.layers.map(layer => layer.mark.type), ["arc", "bar"]);
});

test("polar point, line, and Radar discovery select distinct complete facades", async () => {
  for (const [query, action, mark] of [
    ["polar scatter plot with size encoding", "createPolarScatterPlot", "point"],
    ["polar line chart with a color legend", "createPolarLinePlot", "line"]
  ]) {
    const packet = searchGgaction(query);
    assert.deepEqual(packet.actionPlan.map(entry => entry.name), [action]);
    assert.deepEqual(packet.unresolved, []);
    const { program } = await executeAuthoring(packet, { rows: [
      { angle: 0, distance: 2, value: 1, category: "A" },
      { angle: 120, distance: 3, value: 2, category: "B" },
      { angle: 240, distance: 4, value: 3, category: "A" }
    ] });
    assert.equal(program.semanticSpec.layers[0].mark.type, mark);
    assert.equal(program.semanticSpec.coordinates[0].type, "polar");
  }
  const radar = searchGgaction("radar chart");
  assert.deepEqual(radar.matchedConstraints, ["chart.radar"]);
  assert.deepEqual(radar.actionPlan.map(entry => entry.name), ["createRadarPlot"]);
  assert.deepEqual(radar.unresolved, []);
  const { program } = await executeAuthoring(radar, { rows: [
    { category: "Speed", value: 0.7 },
    { category: "Quality", value: 0.9 },
    { category: "Cost", value: 0.5 }
  ] });
  assert.equal(program.trace.children.at(-1).op, "createRadarPlot");
  assert.equal(program.graphicSpec.objects.radarPlot.items[0].properties.commands.at(-1).op, "Z");
  assert.deepEqual(searchGgaction("polar line chart").matchedConstraints, ["chart.polarLine"]);
});

test("rose and radial bar discovery select distinct complete measurement owners", async () => {
  for (const [query, action, mapping] of [["rose chart", "createRosePlot", "area"], ["radial bar chart", "createRadialBarPlot", "radius-length"]]) {
    const packet = searchGgaction(query);
    assert.deepEqual(packet.actionPlan.map(entry => entry.name), [action]);
    assert.deepEqual(packet.unresolved, []);
    const { program } = await executeAuthoring(packet, { rows: [{ category: "A" }, { category: "A" }, { category: "B" }] });
    assert.equal(program.semanticSpec.layers[0].encoding.radius.aggregate, "count");
    assert.equal(program.resolvedScales.radius.radialMapping, mapping);
    assert.deepEqual(program.resolvedScales.radius.domain, [0, 2]);
    assert.ok(program.guideConfigs.axis.radius);
  }
});

test("intent taxonomy covers every supported constraint with exact owners", async () => {
  const [taxonomy, cards, schema] = await Promise.all([
    json("intent-taxonomy.json"),
    json("action-cards.json"),
    json("intent-taxonomy.schema.json")
  ]);
  const validate = new Ajv2020({ strict: true }).compile(schema);
  assert.equal(validate(taxonomy), true, JSON.stringify(validate.errors));
  assert.deepEqual(validateResolverKnowledge(), {
    cards: cards.count,
    constraints: 110,
    providers: 104,
    supported: 105,
    unsupported: 5
  });
  assert.equal(taxonomy.packageVersion, cards.packageVersion);
  const requiredFamilies = [
    "chart",
    "transform",
    "scale",
    "encoding",
    "guide",
    "layout",
    "selection",
    "renderer"
  ];
  for (const family of requiredFamilies) {
    assert.equal(
      taxonomy.constraints.some(constraint => constraint.id.startsWith(`${family}.`)),
      true,
      family
    );
  }
  assert.equal(cards.count, cards.cards.length);

  const declarationByRuntime = {
    hconcat: "index.d.ts",
    vconcat: "index.d.ts",
    render: "index.d.ts",
    renderToSVG: "svg.d.ts",
    renderToPNG: "png.d.ts",
    renderToPDF: "pdf.d.ts"
  };
  for (const provider of taxonomy.providers.filter(entry => entry.kind === "runtime")) {
    const source = await readFile(path.join(typesRoot, declarationByRuntime[provider.name]), "utf8");
    assert.equal(provider.signature, runtimeSignature(source, provider.name), provider.id);
  }
});

test("completes density axis requests through the facade without creating duplicate guides", async () => {
  const packet = searchGgaction("density plot with x axis");
  assert.deepEqual(packet.exactCalls, ['program.createDensityPlot({ field: "value" })']);
  const { program } = await executeAuthoring(packet, { rows: [{ value: 1 }, { value: 2 }, { value: 4 }] });
  assert.ok(program.semanticSpec.guides.axis.x);
  assert.equal(program.graphicSpec.objects.densityPlot.items.length, 1);
});

test("every exact action name resolves to its compact card without gaps", async () => {
  const cards = await json("action-cards.json");
  for (const card of cards.cards) {
    const first = searchGgaction(card.name);
    const second = searchGgaction(card.name);
    assert.deepEqual(second, first, card.name);
    assert.deepEqual(first.matchedConstraints, [`action.${card.name}`], card.name);
    assert.equal(first.actionPlan.length, 1, card.name);
    assert.equal(first.actionPlan[0].id, `exact.${card.name}`, card.name);
    assert.equal(first.actionPlan[0].signature, card.signature, card.name);
    assert.equal(first.actionPlan[0].route, card.route, card.name);
    for (const option of card.options.filter(entry => entry.required)) {
      assert.equal(first.actionPlan[0].requiredOptions.includes(option.name), true, `${card.name}.${option.name}`);
    }
    assert.deepEqual(first.exactCalls, [card.snippet], card.name);
    assert.equal(first.schemaVersion, 5, card.name);
    assert.equal(first.packageVersion, cards.packageVersion, card.name);
    const prerequisites = authoringPrerequisites.filter(entry =>
      entry.id !== `action.${card.name}`
    );
    assert.deepEqual(first.authoring, {
      imports: ['import { chart } from "ggaction";'],
      initialize: "let program = chart()",
      prerequisites,
      steps: [`program = ${card.snippet}`]
    }, card.name);
    assert.deepEqual(first.appliedOptions, [], card.name);
    assert.equal(Array.isArray(first.placeholderBindings), true, card.name);
    assert.deepEqual(first.unmatchedRequirements, [], card.name);
    assert.deepEqual(first.unsupported, [], card.name);
    assert.deepEqual(first.unresolved, [], card.name);
    assert.equal(first.candidates.length, 1, card.name);
    assert.equal(taskPacketBytes(first) <= 6144, true, card.name);
  }
});

test("selects atomic channel encoding only for an explicit batch intent", async () => {
  const packet = searchGgaction(
    "Create point mark and encode channels together."
  );
  assert.deepEqual(packet.matchedConstraints, [
    "mark.point",
    "encoding.channels"
  ]);
  assert.deepEqual(packet.actionPlan.map(entry => entry.id), [
    "action.createPointMark",
    "action.encodeChannels"
  ]);
  assert.deepEqual(packet.unresolved, []);

  const { program } = await executeAuthoring(packet, {
    rows: [{ x: 1, y: 4 }, { x: 2, y: 3 }]
  });
  assert.equal(program.semanticSpec.layers[0].encoding.x.field, "x");
  assert.equal(program.semanticSpec.layers[0].encoding.y.field, "y");
  assert.equal(program.graphicSpec.objects.point.items.length, 2);

  const ordinary = searchGgaction("Point mark with encode x and encode y.");
  assert.deepEqual(ordinary.actionPlan.map(entry => entry.id), [
    "action.createPointMark",
    "action.encodeX",
    "action.encodeY"
  ]);
});

test("routes equal-unit layout intent through explicit coordinate editing", async () => {
  const packet = searchGgaction("scatter plot with equal axis units");
  assert.deepEqual(packet.matchedConstraints, [
    "chart.scatter",
    "layout.coordinateAspect"
  ]);
  assert.deepEqual(packet.actionPlan.map(entry => entry.id), [
    "action.createScatterPlot",
    "action.editCoordinate"
  ]);
  assert.deepEqual(packet.unresolved, []);

  const { program } = await executeAuthoring(packet, {
    rows: [{ x: 0, y: 0 }, { x: 100, y: 50 }]
  });
  assert.deepEqual(program.semanticSpec.coordinates[0].aspect, {
    mode: "data", ratio: 1, alignX: "center", alignY: "center"
  });
  const x = program.resolvedScales.x;
  const y = program.resolvedScales.y;
  assert.equal(
    Math.abs(x.range[1] - x.range[0]) / Math.abs(x.domain[1] - x.domain[0]),
    Math.abs(y.range[1] - y.range[0]) / Math.abs(y.domain[1] - y.domain[0])
  );
});

test("routes moved Polar-frame intent through the Polar coordinate editor", async () => {
  const packet = searchGgaction(
    "polar scatter plot with an off-center polar plot"
  );
  assert.deepEqual(packet.matchedConstraints, [
    "chart.polarScatter",
    "layout.polarFrame"
  ]);
  assert.deepEqual(packet.actionPlan.map(entry => entry.id), [
    "action.createPolarScatterPlot",
    "action.editPolarFrame"
  ]);
  assert.deepEqual(packet.unresolved, []);

  const { program } = await executeAuthoring(packet, {
    rows: [{ angle: 0, distance: 1 }, { angle: 90, distance: 2 }]
  });
  assert.deepEqual(program.semanticSpec.coordinates[0].polarFrame, {
    center: { x: 0.4, y: 0.5 },
    radius: { unit: "fraction", value: 0.9 }
  });
});

test("routes semantic mark-label placement through its explicit editor", () => {
  const packet = searchGgaction("labels outside bars");
  assert.deepEqual(packet.matchedConstraints, [
    "layout.labels.semanticPlacement"
  ]);
  assert.deepEqual(packet.actionPlan.map(entry => entry.id), [
    "action.editMarkLabelPlacement"
  ]);
  assert.deepEqual(packet.exactCalls, [
    'program.editMarkLabelPlacement({ target: "labels", placement: { anchor: "outsideEnd" } })'
  ]);
  assert.deepEqual(packet.unresolved, []);
});

test("provides exact executable Canvas and SVG authoring bootstraps", async () => {
  const rows = [
    { x: 1, y: 4 },
    { x: 2, y: 7 },
    { x: 3, y: 6 },
    { x: 4, y: 10 }
  ];
  const svgPacket = searchGgaction("scatter plot as svg");
  assert.deepEqual(svgPacket.authoring, {
    imports: [
      'import { chart } from "ggaction";',
      'import { renderToSVG } from "ggaction/svg";'
    ],
    initialize: "let program = chart()",
    prerequisites: authoringPrerequisites,
    steps: [
      'program = program.createScatterPlot({ x: { field: "x", fieldType: "quantitative" }, y: { field: "y", fieldType: "quantitative" } })',
      "const output = renderToSVG(program)"
    ]
  });
  const svgResult = await executeAuthoring(svgPacket, { rows, renderer: "svg" });
  assert.equal(svgResult.output.startsWith("<svg"), true);
  assert.ok(svgResult.program.graphicSpec.objects.scatterPlot.items.length > 0);

  const legendPacket = searchGgaction(
    "scatter plot with a color legend at bottom as svg"
  );
  assert.deepEqual(legendPacket.actionPlan.map(entry => entry.id), [
    "action.createScatterPlot",
    "runtime.renderToSVG"
  ]);
  const legendResult = await executeAuthoring(legendPacket, {
    rows: rows.map((row, index) => ({ ...row, category: index % 2 ? "B" : "A" })),
    renderer: "svg"
  });
  assert.ok(legendResult.program.graphicSpec.objects.colorLegendSymbols.items.length > 0);

  const canvasPacket = searchGgaction("scatter plot as browser canvas");
  assert.deepEqual(canvasPacket.authoring.imports, [
    'import { chart, render } from "ggaction";'
  ]);
  assert.equal(
    canvasPacket.authoring.steps.at(-1),
    "render(program, context)"
  );
  const canvasResult = await executeAuthoring(canvasPacket, { rows, renderer: "canvas" });
  assert.ok(canvasResult.program.graphicSpec.objects.scatterPlot.items.length > 0);

  const multiOutput = searchGgaction("scatter plot export svg and export png");
  assert.deepEqual(multiOutput.authoring.steps.slice(-2), [
    "const svgOutput = renderToSVG(program)",
    'const pngOutput = await renderToPNG(program, { output: "chart.png" })'
  ]);
});

test("prefers the complete reference-line phrase without hiding separate marks", () => {
  assert.deepEqual(
    searchGgaction("Use a reference line mark").matchedConstraints,
    ["mark.rule"]
  );
  assert.deepEqual(
    searchGgaction("Use a line mark and a reference line mark").matchedConstraints,
    ["mark.line", "mark.rule"]
  );
});

test("uses the regression owner for its fitted line and uncertainty ribbon", () => {
  const packet = searchGgaction(
    "Create a scatter plot with a fitted line and an uncertainty ribbon."
  );
  assert.deepEqual(packet.actionPlan.map(entry => entry.id), [
    "action.createScatterPlot",
    "action.createRegression"
  ]);
  assert.deepEqual(packet.actionPlan[1].constraints, [
    "statistics.regression",
    "statistics.errorBand"
  ]);
});

test("routes point-and-whisker language to the error-bar action", () => {
  const packet = searchGgaction("Create a grouped point-and-whisker plot.");
  assert.deepEqual(packet.matchedConstraints, ["statistics.errorBar"]);
  assert.deepEqual(packet.actionPlan.map(entry => entry.id), [
    "action.createErrorBar"
  ]);
});

test("injects an executable point source for an explicit regression-layer request", () => {
  const packet = searchGgaction(
    "Derive regression data, add a path mark with map to x and map to y, " +
    "create a trend line, add an uncertainty ribbon, and axis guides."
  );
  assert.deepEqual(packet.actionPlan.map(entry => entry.id), [
    "action.createPointMark",
    "action.encodeX",
    "action.encodeY",
    "action.createRegression",
    "action.createAxes"
  ]);
  assert.deepEqual(packet.actionPlan[3].constraints, [
    "mark.line",
    "transform.regression",
    "statistics.regression",
    "statistics.errorBand"
  ]);
  assert.deepEqual(packet.exactCalls, [
    "program.createPointMark({})",
    "program.encodeX({ field: \"x\" })",
    "program.encodeY({ field: \"y\" })",
    "program.createRegression({})",
    "program.createAxes({})"
  ]);

  const rows = [
    { x: 1, y: 4 },
    { x: 2, y: 7 },
    { x: 3, y: 6 },
    { x: 4, y: 10 }
  ];
  const program = chart()
    .createCanvas({
      width: 320,
      height: 220,
      margin: { top: 40, right: 40, bottom: 60, left: 60 }
    })
    .createData({ values: rows })
    .createPointMark({})
    .encodeX({ field: "x" })
    .encodeY({ field: "y" })
    .createRegression({})
    .createAxes({});
  const canvas = createCanvas(320, 220);
  render(program, canvas.getContext("2d"));
  assert.ok(program.graphicSpec.objects.point.items.length > 0);
  assert.ok(program.graphicSpec.objects.pointRegressionLines.items.length > 0);
  assert.ok(program.graphicSpec.objects.pointRegressionBands.items.length > 0);
});

test("preserves request order only within one lifecycle priority", () => {
  const packet = searchGgaction(
    "Point mark with encode x, encode y, size encoding, shape encoding, opacity encoding, and axis guides."
  );
  assert.deepEqual(packet.actionPlan.map(entry => entry.id), [
    "action.createPointMark",
    "action.encodeX",
    "action.encodeY",
    "action.encodeSize",
    "action.encodeShape",
    "action.encodeOpacity",
    "action.createAxes"
  ]);

  const reversed = searchGgaction(
    "Use circle marks, map to y, map to x, encode opacity, encode size, then encode shape."
  );
  assert.deepEqual(reversed.actionPlan.map(entry => entry.id), [
    "action.createPointMark",
    "action.encodeY",
    "action.encodeX",
    "action.encodeOpacity",
    "action.encodeSize",
    "action.encodeShape"
  ]);
});

test("orders a positioned point before its inherited text overlay", async () => {
  const packet = searchGgaction(
    "Create circle marks, map to x, map to y, attach data labels with label field, avoid label overlap, and render SVG."
  );
  assert.deepEqual(packet.actionPlan.map(entry => entry.id), [
    "action.createPointMark",
    "action.encodeX",
    "action.encodeY",
    "action.createTextMark",
    "action.encodeText",
    "action.layoutLabels",
    "runtime.renderToSVG"
  ]);

  const { program, output } = await executeAuthoring(packet, {
    rows: [
      { x: 1, y: 2, label: "one" },
      { x: 2, y: 3, label: "two" },
      { x: 3, y: 4, label: "three" }
    ],
    renderer: "svg"
  });
  assert.equal(output.startsWith("<svg"), true);
  assert.equal(program.graphicSpec.objects.point.items.length, 3);
  assert.equal(program.graphicSpec.objects.text.items.length, 3);
});

test("connects a requested color scale to its facade legend owner", async () => {
  const packet = searchGgaction(
    "Use a color scale for a bar chart with an encoding key and axes on Canvas."
  );
  assert.deepEqual(packet.actionPlan.map(entry => entry.id), [
    "action.createColorScale",
    "action.createBarPlot",
    "runtime.render"
  ]);
  assert.match(packet.exactCalls[1], /color: \{ field: "category", scale: \{ id: "color-scale" \} \}/u);

  const { program } = await executeAuthoring(packet, {
    rows: [
      { category: "A", value: 3 },
      { category: "B", value: 5 },
      { category: "A", value: 7 }
    ],
    renderer: "canvas"
  });
  assert.ok(program.graphicSpec.objects.barPlot.items.length > 0);
  assert.ok(program.graphicSpec.objects.colorLegendSymbols.items.length > 0);
});

test("orders a raw bar category before its quantitative measure", async () => {
  const packet = searchGgaction(
    "Create bar mark; encode y, encode x, encode color, add chart grid and category order, using canvas renderer."
  );
  assert.deepEqual(packet.actionPlan.map(entry => entry.id), [
    "action.createBarMark",
    "action.encodeX",
    "action.encodeY",
    "action.encodeColor",
    "action.createGrid",
    "action.orderCategories",
    "runtime.render"
  ]);

  const { program } = await executeAuthoring(packet, {
    rows: [
      { category: "B", value: 5 },
      { category: "A", value: 3 },
      { category: "C", value: 7 }
    ],
    renderer: "canvas"
  });
  assert.equal(program.graphicSpec.objects.bar.items.length, 3);
  assert.ok(program.graphicSpec.objects.horizontalGridLines.items.length > 0);
});

test("keeps incomplete rule endpoints open and preserves requested appearance text", async () => {
  const incomplete = searchGgaction(
    "Create rule mark, encode x, encode y, encode stroke width, add grid lines and title and subtitle, on Canvas."
  );
  assert.deepEqual(incomplete.matchedConstraints, [
    "mark.rule",
    "encoding.x",
    "encoding.y",
    "encoding.strokeWidth",
    "guide.grid",
    "guide.title",
    "guide.subtitle",
    "renderer.canvas"
  ]);
  assert.deepEqual(
    incomplete.unresolved.map(entry => entry.constraint),
    ["encoding.rule.endpoint"]
  );
  assert.match(incomplete.exactCalls.at(-2), /subtitle: "Chart subtitle"/u);

  const complete = searchGgaction(
    "Create rule mark, encode y, encode stroke width, add grid lines and title and subtitle, on Canvas."
  );
  assert.deepEqual(complete.unresolved, []);
  const { program } = await executeAuthoring(complete, {
    rows: [{ y: 2 }, { y: 5 }, { y: 7 }],
    renderer: "canvas"
  });
  assert.equal(program.graphicSpec.objects.rule.items.length, 3);
  assert.ok(program.graphicSpec.objects.horizontalGridLines.items.length > 0);
  assert.equal(program.semanticSpec.title.subtitle, "Chart subtitle");
});

test("keeps terminal unsupported output separate from open renderer decisions", () => {
  const unsupportedOnly = searchGgaction("Build a bar plot and render JPEG.");
  assert.deepEqual(
    unsupportedOnly.unsupported.map(entry => entry.constraint),
    ["unsupported.jpg"]
  );
  assert.deepEqual(
    unsupportedOnly.unresolved.map(entry => entry.constraint),
    ["renderer.format"]
  );
  assert.deepEqual(
    docsFallbackResources(unsupportedOnly).map(resource => resource.uri),
    ["ggaction://docs/choose-renderer"]
  );

  const withSupportedAlternative = searchGgaction(
    "Build a bar plot, export PDF, and also export JPG."
  );
  assert.deepEqual(
    withSupportedAlternative.unsupported.map(entry => entry.constraint),
    ["unsupported.jpg"]
  );
  assert.deepEqual(withSupportedAlternative.unresolved, []);
  assert.deepEqual(
    docsFallbackResources(withSupportedAlternative).map(resource => resource.uri),
    []
  );
});

test("reports concrete options, placeholders, and unsupported requirements without silent partials", () => {
  const horizon = searchGgaction("horizon chart with three bands");
  assert.deepEqual(horizon.actionPlan.map(entry => entry.id), [
    "action.createHorizonPlot"
  ]);
  assert.deepEqual(horizon.appliedOptions, [{
    owner: "createHorizonPlot",
    option: "bands",
    value: "3",
    source: "three bands"
  }]);
  assert.deepEqual(horizon.unmatchedRequirements, []);

  const legend = searchGgaction(
    "line chart with color legend at bottom, 3 columns, horizontal direction as svg"
  );
  assert.match(legend.exactCalls[0], /position: "bottom", columns: 3, direction: "horizontal"/);
  assert.deepEqual(legend.appliedOptions.map(entry => entry.option), ["guides"]);
  assert.deepEqual(legend.unresolved, []);

  const bins = searchGgaction(
    "bin2d with 20 x-bins and 30 y-bins, include empty cells"
  );
  assert.deepEqual(bins.appliedOptions.map(entry => [entry.option, entry.value]), [
    ["bins", "{ x: 20, y: 30 }"],
    ["includeEmpty", "true"]
  ]);
  const oneAxis = searchGgaction("bin2d with 20 x-bins");
  assert.deepEqual(oneAxis.unmatchedRequirements, ["20 x-bins"]);
  assert.deepEqual(oneAxis.unresolved.map(entry => entry.constraint), [
    "transform.bin2d.bins.y"
  ]);
  const heatmapBins = searchGgaction("heatmap with 20 bins and include empty cells");
  assert.equal(
    heatmapBins.exactCalls[0],
    'program.createHeatmap({ x: "x", y: "y", bin: { bins: 20, includeEmpty: true } })'
  );
  const histogramBins = searchGgaction("histogram with 12 bins");
  assert.match(histogramBins.exactCalls[0], /maxBins: 12/);

  const fields = searchGgaction(
    "scatter plot with x field horsepower y field mpg color field origin size field weight"
  );
  assert.deepEqual(fields.appliedOptions.map(entry => [entry.option, entry.value]), [
    ["x", '"horsepower"'],
    ["y", '"mpg"'],
    ["color", '"origin"'],
    ["size", '"weight"']
  ]);
  assert.deepEqual(fields.placeholderBindings.filter(entry => entry.kind === "field")
    .map(entry => entry.name), ["horsepower", "mpg", "origin", "weight"]);
  const terseFields = searchGgaction("scatter plot x horsepower y mpg as svg");
  assert.deepEqual(terseFields.appliedOptions.map(entry => [entry.option, entry.value]), [
    ["x", '"horsepower"'],
    ["y", '"mpg"']
  ]);
  assert.deepEqual(terseFields.placeholderBindings.filter(entry => entry.kind === "field")
    .map(entry => entry.name), ["horsepower", "mpg"]);
  const versusFields = searchGgaction("scatter plot of mpg vs horsepower as svg");
  assert.match(versusFields.exactCalls[0], /x: "horsepower", y: "mpg"/);

  const title = searchGgaction(
    'chart title "Revenue" subtitle "Quarterly" font size 18'
  );
  assert.equal(
    title.exactCalls[0],
    'program.createTitle({ text: "Revenue", subtitle: "Quarterly", titleStyle: { fontSize: 18 } })'
  );
  assert.deepEqual(title.placeholderBindings.map(entry => entry.name), ["values"]);
  const naturalTitle = searchGgaction("scatter plot titled Sales font size 20 as svg");
  assert.equal(
    naturalTitle.exactCalls[1],
    'program.createTitle({ text: "Sales", titleStyle: { fontSize: 20 } })'
  );
  const unscopedFont = searchGgaction("scatter plot with font size 20 as svg");
  assert.deepEqual(unscopedFont.unmatchedRequirements, ["font size 20"]);

  const missingLegendChannel = searchGgaction(
    "scatter plot with horizontal legend at bottom as svg"
  );
  assert.equal(missingLegendChannel.exactCalls[0].includes("legend"), false);
  assert.deepEqual(missingLegendChannel.unmatchedRequirements, ["legend channel",
    "scatter plot with horizontal legend at bottom as svg"]);
  assert.deepEqual(missingLegendChannel.unresolved.map(entry => entry.constraint), [
    "guide.legend",
    "layout.legend.bottom",
    "request.unconsumed"
  ]);
  const unscopedColumns = searchGgaction("bar chart with 3 columns as svg");
  assert.deepEqual(unscopedColumns.unmatchedRequirements, ["3 columns"]);

  const horizontalBar = searchGgaction("horizontal bar chart as svg");
  assert.deepEqual(horizontalBar.exactCalls.slice(0, 3), [
    'program.createBarMark({ id: "bar" })',
    'program.encodeY({ field: "category", fieldType: "nominal" })',
    'program.encodeX({ field: "value", fieldType: "quantitative" })'
  ]);
  const pie = searchGgaction("pie chart");
  assert.deepEqual(pie.exactCalls, ['program.createPiePlot({ category: "category" })']);
  const canvas = searchGgaction("scatter plot as canvas");
  assert.equal(canvas.exactCalls.at(-1), "render(program, context)");
  assert.equal(canvas.placeholderBindings.some(entry => entry.name === "context"), true);

  const pngRatio = searchGgaction("scatter plot as png pixel ratio 2");
  assert.match(pngRatio.exactCalls.at(-1), /pixelRatio: 2/);
  const svgRatio = searchGgaction("scatter plot as svg pixel ratio 2");
  assert.deepEqual(svgRatio.unmatchedRequirements, ["pixel ratio 2"]);
  assert.deepEqual(svgRatio.unresolved.map(entry => entry.constraint), [
    "renderer.pixelRatio"
  ]);

  const accessible = searchGgaction(
    'scatter plot as svg with svg title "Fuel economy" description "MPG by horsepower" accessible'
  );
  assert.deepEqual(accessible.appliedOptions.map(entry => entry.option), [
    "title",
    "description"
  ]);
  assert.deepEqual(accessible.unresolved, []);

  const missingAccessibleText = searchGgaction("accessible scatter plot as svg");
  assert.deepEqual(missingAccessibleText.unmatchedRequirements, ["accessible output"]);
  assert.deepEqual(missingAccessibleText.unresolved.map(entry => entry.constraint), [
    "renderer.svg.accessibleText"
  ]);
  assert.deepEqual(
    docsFallbackResources(missingAccessibleText).map(resource => resource.uri),
    ["ggaction://docs/accessibility"]
  );

  const responsive = searchGgaction("responsive scatter plot");
  assert.deepEqual(responsive.unmatchedRequirements, ["responsive"]);
  assert.deepEqual(responsive.unresolved.map(entry => entry.constraint), [
    "layout.responsive"
  ]);

  const interaction = searchGgaction("scatter plot with tooltip and hover interaction");
  assert.deepEqual(interaction.unsupported.map(entry => entry.constraint), [
    "unsupported.interaction"
  ]);
  const areaDash = searchGgaction("area chart with dashed stroke");
  assert.equal(areaDash.actionPlan.some(entry => entry.name === "encodeStrokeDash"), false);
  assert.deepEqual(areaDash.unsupported.map(entry => entry.constraint), [
    "unsupported.areaStrokeDash"
  ]);
});

test("executes the complete Horizon facade with original field roles, bands and owned x guides", async () => {
  const packet = searchGgaction('horizon chart with x="time", y="value", four bands and x axis');
  assert.deepEqual(packet.actionPlan.map(entry => entry.name), ["createHorizonPlot"]);
  assert.deepEqual(packet.unresolved, []);
  const { program } = await executeAuthoring(packet, { rows: [
    { time: 0, value: -4 }, { time: 1, value: 0 }, { time: 2, value: 4 }
  ] });
  const transform = program.semanticSpec.datasets[1].transform[0];
  assert.equal(transform.x.field, "time");
  assert.equal(transform.y.field, "value");
  assert.equal(transform.bands, 4);
  assert.equal(program.graphicSpec.objects.horizonPlot.items.length, 8);
  assert.deepEqual(Object.keys(program.semanticSpec.guides.axis), ["x"]);
});

test("reports incompatible complete-chart guides and derived color as unresolved without invalid actions", async () => {
  for (const [query, forbidden, decision] of [
    ["pie chart with x axis", "createXAxis", "guide.xAxis"],
    ["donut chart with grid", "createGrid", "guide.grid"],
    ["horizon chart with y axis", "createYAxis", "guide.yAxis"],
    ["horizon chart with color legend", "createLegend", "guide.legend"],
    ["density plot with color encoding", "encodeColor", "encoding.color"],
    ["density plot with color legend", "createLegend", "guide.legend"]
  ]) {
    const packet = searchGgaction(query);
    assert.ok(packet.unresolved.some(entry => entry.constraint === decision), query);
    assert.ok(!packet.actionPlan.some(entry => entry.name === forbidden), query);
    await executeAuthoring(packet, { rows: [
      { x: 0, y: -1, value: 1, category: "A" }, { x: 1, y: 0, value: 2, category: "A" },
      { x: 2, y: 1, value: 4, category: "B" }
    ] });
  }
  const pie = searchGgaction("pie chart with legend");
  assert.deepEqual(pie.unresolved, []);
  assert.deepEqual(pie.actionPlan.map(entry => entry.name), ["createPiePlot"]);
  for (const action of ["createYAxis", "createLegend", "encodeColor"]) {
    const lower = searchGgaction(action);
    assert.ok(lower.actionPlan.some(entry => entry.name === action), action);
  }
});

test("design fixtures prove bounded one-call task closure without silent partials", async () => {
  const [fixtures, schema] = await Promise.all([
    json("task-closure-cases.json"),
    json("task-packet.schema.json")
  ]);
  assert.equal(fixtures.role, "resolver-design-fixtures-not-evaluation-corpus");
  assert.equal(schema.properties.schemaVersion.const, 5);
  assert.deepEqual(schema.properties.authoring.required, [
    "imports",
    "initialize",
    "prerequisites",
    "steps"
  ]);
  assert.equal(schema.properties.authoring.properties.imports.maxItems, 4);
  assert.equal(schema.properties.authoring.properties.prerequisites.minItems, 0);
  assert.equal(schema.properties.authoring.properties.steps.maxItems, 20);
  const validatePacket = new Ajv2020({ strict: true }).compile(schema);
  const sizes = [];
  for (const fixture of fixtures.cases) {
    const packet = searchGgaction(fixture.query);
    assert.equal(
      validatePacket(packet),
      true,
      `${fixture.id}: ${JSON.stringify(validatePacket.errors)}`
    );
    assert.deepEqual(Object.keys(packet).sort(), [...schema.required].sort(), fixture.id);
    assert.deepEqual(packet.matchedConstraints, fixture.constraints, fixture.id);
    assert.deepEqual(
      packet.actionPlan.map(entry => ({
        id: entry.id,
        options: [...entry.requiredOptions].sort()
      })),
      fixture.plan.map(entry => ({
        id: entry.id,
        options: [...entry.options].sort()
      })),
      fixture.id
    );
    assert.deepEqual(
      packet.unresolved.map(entry => entry.constraint),
      fixture.unresolved,
      fixture.id
    );
    assert.deepEqual(
      packet.unsupported.map(entry => entry.constraint),
      fixture.unsupported ?? [],
      fixture.id
    );
    const covered = new Set(packet.actionPlan.flatMap(entry => entry.constraints));
    const unresolved = new Set(packet.unresolved.map(entry => entry.constraint));
    const unsupported = new Set(packet.unsupported.map(entry => entry.constraint));
    for (const constraint of packet.matchedConstraints) {
      assert.equal(
        covered.has(constraint) || unresolved.has(constraint) || unsupported.has(constraint),
        true,
        `${fixture.id}: ${constraint}`
      );
    }
    assert.equal(packet.exactCalls.length, packet.actionPlan.length, fixture.id);
    assert.equal(packet.candidates.length <= 3, true, fixture.id);
    const bytes = taskPacketBytes(packet);
    assert.equal(bytes <= 6144, true, fixture.id);
    sizes.push(bytes);
  }
  sizes.sort((left, right) => left - right);
  assert.equal(Math.max(...sizes) <= 6144, true);
  assert.equal(sizes[Math.floor(sizes.length / 2)] <= 4096, true);
});

test("every supported constraint and design-fixture authoring step type-checks", async () => {
  const [taxonomy, cards, fixtures] = await Promise.all([
    json("intent-taxonomy.json"),
    json("action-cards.json"),
    json("task-closure-cases.json")
  ]);
  const calls = new Set(cards.cards.map(card => searchGgaction(card.name).exactCalls[0]));
  const authoringSteps = new Set(cards.cards.flatMap(card =>
    searchGgaction(card.name).authoring.steps
  ));
  for (const constraint of taxonomy.constraints.filter(entry => entry.unsupported === undefined)) {
    const packet = searchGgaction(constraint.phrases[0]);
    assert.equal(packet.matchedConstraints.includes(constraint.id), true, constraint.id);
    const covered = packet.actionPlan.flatMap(entry => entry.constraints);
    if (
      constraint.id === "guide.legend" ||
      constraint.id.startsWith("layout.legend.")
    ) {
      assert.equal(covered.includes(constraint.id), false, constraint.id);
      assert.equal(packet.unresolved.some(entry => entry.constraint === constraint.id), true);
      continue;
    }
    assert.equal(covered.includes(constraint.id), true, constraint.id);
    assert.equal(packet.unresolved.some(entry => entry.constraint === constraint.id), false, constraint.id);
    for (const call of packet.exactCalls) calls.add(call);
    for (const step of packet.authoring.steps) authoringSteps.add(step);
  }
  for (const fixture of fixtures.cases) {
    const packet = searchGgaction(fixture.query);
    for (const call of packet.exactCalls) calls.add(call);
    for (const step of packet.authoring.steps) authoringSteps.add(step);
  }
  for (const [query] of revisionCases) {
    for (const step of searchGgaction(query).authoring.steps) authoringSteps.add(step);
  }
  const temporary = await mkdtemp(path.join(os.tmpdir(), "ggaction-task-resolver-"));
  try {
    for (const name of ["program.d.ts", "index.d.ts", "svg.d.ts", "png.d.ts", "pdf.d.ts"]) {
      await copyFile(path.join(typesRoot, name), path.join(temporary, name));
    }
    const source = [
      'import type { ChartProgram, PreparedDataUpdate, PreparedImageResource, PreparedFontResource, PreparedGraphEdgeRoutesUpdate } from "./program.js";',
      'import { chart, hconcat, render, vconcat } from "./index.js";',
      'import { renderToSVG } from "./svg.js";',
      'import { renderToPNG } from "./png.js";',
      'import { renderToPDF } from "./pdf.js";',
      "declare let program: ChartProgram;",
      "declare const prepared: PreparedDataUpdate;",
      'declare const preparedImageCreate: PreparedImageResource<"create">;',
      'declare const preparedImageReplace: PreparedImageResource<"replace">;',
      'declare const preparedFontCreate: PreparedFontResource<"create">;',
      'declare const preparedFontReplace: PreparedFontResource<"replace">;',
      "declare const preparedRouteUpdate: PreparedGraphEdgeRoutesUpdate;",
      "declare const currentToken: string;",
      "declare const context: CanvasRenderingContext2D;",
      "declare const values: readonly Record<string, unknown>[];",
      "async function verifyCompactCalls() {",
      ...[...calls].map(call => `  ${call};`),
      ...[...authoringSteps].flatMap(step => [
        "  {",
        "    let program = chart();",
        `    ${step};`,
        "  }"
      ]),
      "}",
      "void verifyCompactCalls;",
      ""
    ].join("\n");
    const sourceFile = path.join(temporary, "resolver-calls.ts");
    await writeFile(sourceFile, source);
    const result = spawnSync(tscFile, [
      "--noEmit",
      "--strict",
      "--skipLibCheck",
      "--target", "ES2022",
      "--module", "NodeNext",
      "--moduleResolution", "NodeNext",
      sourceFile
    ], {
      cwd: root,
      encoding: "utf8"
    });
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("task packets reject ambiguous, unsupported, empty, and oversized input explicitly", () => {
  const conflict = searchGgaction("legend at top and legend at bottom");
  assert.deepEqual(conflict.unresolved.map(entry => entry.constraint), [
    "layout.legend.bottom",
    "layout.legend.top",
    "guide.legend"
  ]);
  assert.equal(conflict.actionPlan.some(entry => ["editLegend", "editLegendLayout"].includes(entry.name)), false);

  const geo = searchGgaction("map chart");
  assert.deepEqual(geo.unsupported.map(entry => entry.constraint), ["unsupported.geo"]);
  assert.deepEqual(geo.unresolved, []);
  assert.throws(() => searchGgaction(""), /non-empty string/);
  assert.throws(() => searchGgaction("x".repeat(501)), /at most 500 characters/);

  const dense = [
    "createCanvas", "createData", "createPointMark", "createTickMark",
    "createTextMark", "createLineMark", "createBarMark", "createAreaMark",
    "createRuleMark", "createArcMark", "createRectMark", "encodeX",
    "encodeY", "encodeColor", "encodeSize", "encodeShape", "createAxes",
    "createLegend", "createGrid", "createTitle"
  ].join(" ");
  assert.equal(dense.length <= 500, true);
  // A plan too large for the packet is cut from its end and says so.
  const cut = searchGgaction(dense);
  assert.equal(taskPacketBytes(cut) <= 6144, true);
  assert.equal(cut.unresolved.some(entry => entry.constraint === "packet.budget"), true);
});


test("area discovery uses the complete facade and preserves requested fields and guides", async () => {
  const packet = searchGgaction('area chart with x="time", y="value" and x axis');
  assert.deepEqual(packet.actionPlan.map(entry => entry.name), ["createAreaPlot"]);
  assert.deepEqual(packet.unresolved, []);
  const { program } = await executeAuthoring(packet, { rows: [{ time: 1, value: 2 }, { time: 2, value: 4 }] });
  assert.equal(program.semanticSpec.layers[0].encoding.y2.datum, 0);
  assert.equal(program.semanticSpec.layers[0].encoding.x.field, "time");
  assert.equal(program.graphicSpec.objects.areaPlot.items.length, 1);
  assert.deepEqual(Object.keys(program.semanticSpec.guides.axis), ["x", "y"]);
});


test("executes point color, explicit axis rotation, and logarithmic scale requirements together", async () => {
  const packet = searchGgaction("Create a scatter plot with red points and rotate the x axis labels by 45 degrees and use a logarithmic y axis");
  assert.deepEqual(packet.unresolved, []);
  assert.deepEqual(packet.unmatchedRequirements, []);
  assert.ok(taskPacketBytes(packet) <= 6144);
  const { program } = await executeAuthoring(packet, { rows: [{ x: 1, y: 1 }, { x: 2, y: 100 }] });
  const layer = program.semanticSpec.layers.find(layer => layer.id === "scatterPlot");
  const scale = program.semanticSpec.scales.find(scale => scale.id === layer.encoding.y.scale);
  assert.equal(scale.type, "log");
  assert.equal(scale.zero, undefined);
  assert.ok(program.graphicSpec.objects.scatterPlot.items.every(item => item.properties.fill === "red"));
  assert.ok(program.graphicSpec.objects.xAxisLabels.items.every(item => item.properties.rotation === Math.PI / 4));
  assert.deepEqual(packet.actionPlan.map(entry => entry.requiredOptions), [["x", "y"], [], []]);
});

test("required options reflect the contract and selected imputation method rather than sample calls", () => {
  assert.deepEqual(searchGgaction("editXScale").actionPlan[0].requiredOptions, []);
  const impute = searchGgaction("createImputedData").actionPlan[0].requiredOptions;
  assert.deepEqual(impute, ["id", "fields", "method", "sortBy"]);
  assert.equal(impute.includes("groupBy"), false);
  // A focused editor finds the chart's one dataset of its kind, so target is not required.
  assert.deepEqual(searchGgaction("editImputedData").actionPlan[0].requiredOptions, []);
});

test("retains unparsed, conflicting, and non-English requirements instead of claiming completion", () => {
  for (const query of [
    "scatter plot with sparkling markers", "scatter plot with 빨간 점",
    "scatter plot with red points and blue points", "scatter plot with red points and a custom unsupported flourish",
    "scatter plot and rotate x axis labels by 45", "scatter plot and logarithmic axis"
  ]) {
    const packet = searchGgaction(query);
    assert.ok(packet.unresolved.length > 0, query);
    assert.ok(packet.unmatchedRequirements.length > 0, query);
    assert.ok(taskPacketBytes(packet) <= 6144);
  }
  const long = `scatter plot with ${"unparsed decoration ".repeat(22)}`;
  assert.equal(searchGgaction(long).unmatchedRequirements.join(""), long.trim());
});

test("revision requests resolve to calls appended to the caller's program", async () => {
  const validatePacket = new Ajv2020({ strict: true }).compile(await json("task-packet.schema.json"));
  const rows = [
    { country: "JP", segment: "a", revenue: 10, cost: 4 },
    { country: "KR", segment: "b", revenue: 40, cost: 14 },
    { country: "US", segment: "a", revenue: 70, cost: 24 }
  ];
  const existing = chart().createCanvas({ width: 640, height: 400 }).createData({ values: rows })
    .createBarPlot({ x: "country", y: { field: "revenue", aggregate: "sum" } });
  const layer = program => program.semanticSpec.layers.find(entry => entry.id === "barPlot");
  const revised = new Map();
  for (const [query, steps] of revisionCases) {
    const packet = searchGgaction(query);
    assert.equal(validatePacket(packet), true, `${query}: ${JSON.stringify(validatePacket.errors)}`);
    assert.deepEqual(packet.authoring.steps, steps, query);
    assert.deepEqual(packet.authoring.prerequisites, [], query);
    assert.deepEqual(packet.unresolved, [], query);
    assert.deepEqual(packet.unmatchedRequirements, [], query);
    assert.equal(packet.exactCalls.length, packet.actionPlan.length, query);
    assert.equal(packet.actionPlan.some(entry => /^create.*(?:Plot|Mark)$/.test(entry.name)), false, query);
    assert.deepEqual(
      packet.placeholderBindings.find(binding => binding.kind === "program"),
      {
        name: "program",
        kind: "program",
        required: true,
        usedBy: [...new Set(packet.actionPlan.map(entry => entry.name))],
        reason: "Bind program to the ChartProgram being revised and append authoring.steps to it; do not run authoring.initialize."
      },
      query
    );
    assert.ok(taskPacketBytes(packet) <= 6144, query);
    const program = appendAuthoringSteps(existing, packet, rows.slice(0, 2));
    assert.notEqual(program, existing, query);
    assert.match(renderToSVG(program), /^<svg/, query);
    revised.set(query, program);
  }
  assert.equal(layer(existing).encoding.x.field, "country");
  assert.equal(layer(revised.get("make it horizontal")).encoding.y.field, "country");
  assert.equal(layer(revised.get("make it horizontal")).encoding.x.aggregate, "sum");
  assert.equal(layer(revised.get("switch to a line chart")).mark.type, "line");
  assert.deepEqual(revised.get("sort by revenue descending").resolvedScales.x.domain, ["US", "KR", "JP"]);
  assert.equal(layer(revised.get("show the average instead")).encoding.y.aggregate, "mean");
  assert.equal(layer(revised.get("colour by segment")).encoding.color.field, "segment");
  assert.equal(revised.get("only show rows where revenue > 20").graphicSpec.objects.barPlot.items.length, 2);
  assert.equal(revised.get("keep only the bars where cost is at most 14").graphicSpec.objects.barPlot.items.length, 2);
  assert.equal(revised.get("change the title to Sales by country").semanticSpec.title.text, "Sales by country");
  assert.equal(revised.get("remove the grid").semanticSpec.guides.grid, undefined);
  assert.equal(revised.get("update the data").graphicSpec.objects.barPlot.items.length, 2);
});

test("a request to take something away plans the remove action of the thing it names", () => {
  const rows = [{ x: 1, y: 2, g: "a" }, { x: 2, y: 3, g: "b" }, { x: 3, y: 5, g: "a" }, { x: 4, y: 4, g: "b" }];
  const existing = chart().createCanvas({ width: 640, height: 400 }).createData({ values: rows })
    .createScatterPlot({ id: "points", x: "x", y: "y", color: "g" })
    .createRegression({ target: "points" })
    .createMarkLabels({ source: "points" })
    .createTitle({ text: "Points" });
  const cases = [
    ["remove the regression line", "removeRegression"],
    ["drop the trend line", "removeRegression"],
    ["do not show the legend", "removeLegend"],
    ["get rid of the mark labels", "removeMarkLabels"],
    ["remove the title", "removeTitle"],
    ["delete the facets", "removeFacet"]
  ];
  for (const [query, name] of cases) {
    const packet = searchGgaction(query);
    assert.deepEqual(packet.actionPlan.map(entry => entry.name), [name], query);
    assert.deepEqual(packet.unresolved, [], query);
    assert.ok(packet.placeholderBindings.some(binding => binding.kind === "program"), query);
    if (name === "removeFacet") continue;
    const program = appendAuthoringSteps(existing, packet, rows);
    assert.notEqual(program, existing, query);
  }
  const removed = appendAuthoringSteps(existing, searchGgaction("remove the regression line"), rows);
  assert.equal(removed.semanticSpec.layers.some(layer => /regression/i.test(layer.id)), false);
  const plotTarget = searchGgaction("make it horizontal").placeholderBindings.find(binding => binding.name === "target");
  assert.equal(plotTarget.required, false);
  assert.match(plotTarget.reason, /listPlots/);
});

test("a revision the request does not determine stays open, and a named chart is still created", () => {
  const flip = searchGgaction("flip the axes");
  assert.deepEqual(flip.authoring.steps, []);
  assert.deepEqual(flip.unresolved.map(entry => entry.constraint), ["request.orientation"]);
  assert.deepEqual(flip.unmatchedRequirements, ["flip the axes"]);

  const reference = searchGgaction("add a reference line at 50");
  assert.deepEqual(reference.authoring.steps, []);
  assert.deepEqual(reference.unresolved.map(entry => entry.constraint), ["request.referenceLine.axis"]);

  const partial = searchGgaction("make it horizontal and sparkly");
  assert.deepEqual(partial.authoring.steps, ['program = program.changeOrientation({ to: "horizontal" })']);
  assert.deepEqual(partial.unresolved.map(entry => entry.constraint), ["request.unconsumed"]);
  assert.deepEqual(partial.unmatchedRequirements, ["and sparkly"]);

  for (const query of ["bar chart sorted by value descending", "scatter plot colored by region"]) {
    const creation = searchGgaction(query);
    assert.deepEqual(creation.authoring.prerequisites, authoringPrerequisites, query);
    assert.equal(creation.actionPlan.length, 1, query);
    assert.match(creation.actionPlan[0].name, /^create(?:Bar|Scatter)Plot$/, query);
    assert.equal(creation.placeholderBindings.some(binding => binding.kind === "program"), false, query);
  }
  assert.match(searchGgaction("scatter plot colored by region").exactCalls[0], /color: "region"/);
});

test("plans leave layout to the Canvas: no margins and no guide offsets", async () => {
  const [fixtures, cards] = await Promise.all([json("task-closure-cases.json"), json("action-cards.json")]);
  const queries = [
    ...fixtures.cases.map(fixture => fixture.query),
    ...cards.cards.map(card => card.name),
    ...revisionCases.map(([query]) => query)
  ];
  for (const query of queries) {
    const { authoring } = searchGgaction(query);
    for (const call of [...authoring.prerequisites.map(entry => entry.call), ...authoring.steps]) {
      assert.doesNotMatch(call, /\bmargin\b|\boffset\s*:/, `${query}: ${call}`);
    }
  }
  const packet = searchGgaction("scatter plot with color legend at bottom and render SVG");
  assert.deepEqual(packet.unresolved, []);
  const { program, output } = await executeAuthoring(packet, {
    rows: [{ x: 1, y: 4, category: "A" }, { x: 2, y: 7, category: "B" }, { x: 3, y: 6, category: "A" }],
    renderer: "svg"
  });
  assert.match(output, /^<svg[^>]* width="800" height="600"/);
  const legendTop = Math.min(...program.graphicSpec.objects.colorLegendSymbols.items.map(item => item.properties.y));
  assert.ok(program.graphicSpec.objects.xAxisTitle.properties.y < legendTop);
});
