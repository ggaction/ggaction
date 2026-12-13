import { graphicDrawOrder } from "../../support/graphic-tree.js";
import assert from "node:assert/strict";
import test from "node:test";

import { createCarsRegressionScatterplotValues } from
  "./reference-values.js";
import { loadCars } from "../../support/data.js";
import {
  createMockCanvasContext,
  findCanvasCalls
} from "../../support/canvas.js";
import {
  createCarsRegressionScatterplotPrimitives,
  renderCarsRegressionScatterplotPrimitives
} from "./primitive.program.js";
import { linearPathCommands } from "../../support/path.js";

const cars = loadCars();

test("authors and renders the complete primitive regression scatterplot", () => {
  const values = createCarsRegressionScatterplotValues(cars);
  const program = createCarsRegressionScatterplotPrimitives(cars);
  const context = createMockCanvasContext();

  renderCarsRegressionScatterplotPrimitives(program, context);

  assert.deepEqual(
    program.semanticSpec.datasets.map(dataset => ({
      id: dataset.id,
      source: dataset.source,
      transform: dataset.transform,
      valueCount: dataset.values.length
    })),
    [
      { id: "cars", source: undefined, transform: undefined, valueCount: 406 },
      {
        id: "pointsFilteredData",
        source: "cars",
        transform: [{
          type: "markFilter",
          target: "points",
          selectors: [{
            grain: "item",
            field: "Origin",
            op: "oneOf",
            values: ["Japan", "USA"]
          }]
        }],
        valueCount: 333
      },
      {
        id: "pointsRegressionData",
        source: "pointsFilteredData",
        transform: [{
          type: "regression",
          method: "linear",
          x: "Displacement",
          y: "Acceleration",
          groupBy: "Origin",
          confidenceMethod: "student-t",
          level: 0.95,
          interval: "mean"
        }],
        valueCount: 73
      }
    ]
  );
  assert.deepEqual(program.semanticSpec.layers, [
    {
      id: "points",
      mark: { type: "point" },
      data: "pointsFilteredData",
      coordinate: "main",
      encoding: {
        x: { field: "Displacement", fieldType: "quantitative", scale: "x" },
        y: { field: "Acceleration", fieldType: "quantitative", scale: "y" },
        color: { field: "Origin", fieldType: "nominal", scale: "color" },
        size: { field: "Acceleration", fieldType: "quantitative", scale: "size" },
        shape: { field: "Origin", fieldType: "nominal", scale: "shape" }
      },
      // The regression reads its fields from these points and follows them.
      derivedBindings: { regression: { mode: "follow", roles: ["data", "x", "y"] } }
    },
    {
      id: "pointsRegressionBands",
      mark: { type: "area" },
      data: "pointsRegressionData",
      coordinate: "main",
      encoding: {
        x: { field: "Displacement", fieldType: "quantitative", scale: "x" },
        y: {
          field: "__regression_ci_lower",
          fieldType: "quantitative",
          scale: "y"
        },
        y2: {
          field: "__regression_ci_upper",
          fieldType: "quantitative",
          scale: "y"
        },
        group: { field: "Origin", fieldType: "nominal" }
      }
    },
    {
      id: "pointsRegressionLines",
      mark: { type: "line" },
      data: "pointsRegressionData",
      coordinate: "main",
      encoding: {
        x: { field: "Displacement", fieldType: "quantitative", scale: "x" },
        y: { field: "Acceleration", fieldType: "quantitative", scale: "y" },
        color: { field: "Origin", fieldType: "nominal", scale: "color" },
        group: { field: "Origin", fieldType: "nominal" }
      }
    }
  ]);
  assert.deepEqual(program.semanticSpec.scales, [
    { id: "x", type: "linear", domain: "auto", range: "auto", nice: true, zero: false },
    { id: "y", type: "linear", domain: "auto", range: "auto", nice: true, zero: false },
    { id: "color", type: "ordinal", domain: "auto", range: { palette: "tableau10" } },
    { id: "size", type: "linear", domain: "auto", range: "auto" },
    { id: "shape", type: "ordinal", domain: "auto", range: "auto" }
  ]);
  assert.deepEqual(program.semanticSpec.guides, {
    axis: {
      x: { scale: "x", coordinate: "main", title: "Displacement" },
      y: { scale: "y", coordinate: "main", title: "Acceleration" }
    },
    grid: { horizontal: { scale: "y", coordinate: "main" } },
    legend: {
      series: {
        channels: ["color", "shape"],
        scales: ["color", "shape"],
        title: "Origin"
      },
      size: { scale: "size", title: "Acceleration" }
    }
  });

  const points = program.graphicSpec.objects.points;
  assert.equal(points.type, "collection");
  assert.equal(points.items.length, 333);
  assert.deepEqual(
    points.items.map(child => child.type).reduce(
      (counts, type) => ({ ...counts, [type]: (counts[type] ?? 0) + 1 }),
      {}
    ),
    { circle: 254, rect: 79 }
  );
  assert.deepEqual(
    points.items.map(({ type, properties }) => ({ type, properties })),
    values.pointChildren.map(({ type, properties }) => ({ type, properties }))
  );
  assert.deepEqual(
    program.graphicSpec.objects.pointsRegressionBands.items.map(
      child => child.properties
    ),
    values.regressionBands.map(band => ({
      commands: linearPathCommands(band.points, { close: true }),
      fill: "#111111",
      opacity: 0.18
    }))
  );
  assert.deepEqual(
    program.graphicSpec.objects.pointsRegressionLines.items.map(
      child => child.properties
    ),
    values.regressionLines.map(line => ({
      commands: linearPathCommands(line.points),
      stroke: line.stroke,
      strokeWidth: 3,
      strokeDash: []
    }))
  );
  assert.deepEqual(graphicDrawOrder(program), [
    "canvas",
    "horizontalGridLines",
    "pointsRegressionBands",
    "points",
    "pointsRegressionLines",
    "xAxisLine",
    "xAxisTicks",
    "xAxisLabels",
    "xAxisTitle",
    "yAxisLine",
    "yAxisTicks",
    "yAxisLabels",
    "yAxisTitle",
    "seriesLegendSymbolLines",
    "seriesLegendSymbolPoints",
    "seriesLegendLabels",
    "seriesLegendTitle",
    "sizeLegendSymbols",
    "sizeLegendLabels",
    "sizeLegendTitle"
  ]);

  assert.equal(findCanvasCalls(context, "arc").length, 260);
  assert.equal(findCanvasCalls(context, "fillRect").length, 81);
  assert.equal(findCanvasCalls(context, "closePath").length, 2);
  assert.equal(findCanvasCalls(context, "fillText").length, 20);
  // Eighty rects and one circle have width zero and deliberately produce no stroke.
  // Keep the eighteen authored positive-width grid/axis/legend/regression strokes.
  assert.equal(findCanvasCalls(context, "stroke").length, 18);

  const topLevelOps = new Set(program.trace.children.map(node => node.op));
  assert.deepEqual([...topLevelOps], [
    "createCanvas",
    "createGraphics",
    "createData",
    "editSemantic",
    "editGraphics"
  ]);
  assert.equal(
    program.trace.children.some(node => [
      "filterData",
      "encodeSize",
      "encodeShape",
      "createRegression",
      "createGuides"
    ].includes(node.op)),
    false
  );
  assert.equal(Object.isFrozen(points.items[0].properties), true);
  assert.equal(Object.isFrozen(program.semanticSpec.datasets[1].transform), true);
  assert.deepEqual(program.actionStack, []);
});

test("owns primitive input and renders from graphicSpec alone", () => {
  const input = loadCars();
  const before = structuredClone(input);
  const program = createCarsRegressionScatterplotPrimitives(input);

  input[0].Displacement = -999;
  assert.deepEqual(program.semanticSpec.datasets[0].values, before);

  const context = createMockCanvasContext();
  renderCarsRegressionScatterplotPrimitives(
    { graphicSpec: program.graphicSpec },
    context
  );
  assert.equal(findCanvasCalls(context, "arc").length, 260);
  assert.equal(findCanvasCalls(context, "closePath").length, 2);
});
