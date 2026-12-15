import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { chart } from "../../src/index.js";
import { buildPublicOptionInventory } from
  "../support/scenarios/coverage-inventory.js";
import { roleEntry, ROLE_WORDS } from "../../src/actions/charts/roleWords.js";

const actionCards = JSON.parse(readFileSync(
  new URL("../../knowledge/action-cards.json", import.meta.url),
  "utf8"
));
const declarations = readFileSync(
  new URL("../../types/program.d.ts", import.meta.url),
  "utf8"
);
const inventoryPromise = buildPublicOptionInventory(actionCards);
const rows = Object.freeze([
  Object.freeze({
    category: "A", subgroup: "one", x: 1, y: 2, value: 3,
    lower: 2, center: 3, upper: 4, time: "2020-01-01",
    opacity: null, size: 1, weight: 2
  }),
  Object.freeze({
    category: "A", subgroup: "two", x: 2, y: 4, value: 5,
    lower: 4, center: 5, upper: 6, time: "2020-02-01",
    opacity: 0.7, size: 4, weight: 2
  }),
  Object.freeze({
    category: "B", subgroup: "one", x: 4, y: 8, value: 9,
    lower: 7, center: 9, upper: 10, time: "2020-03-01",
    opacity: 0.9, size: 9, weight: 2
  }),
  Object.freeze({
    category: "B", subgroup: "two", x: 8, y: 16, value: 17,
    lower: 15, center: 17, upper: 20, time: "2020-04-01",
    opacity: 0.5, size: 16, weight: 2
  })
]);

// Observe only the public calls made by this test's recipe builder. The actual
// native actions and shared prototype remain unchanged.
let observeRecipe;
function observed(program) {
  if (!observeRecipe) return program;
  return new Proxy(program, { get(target, property) {
    const value = target[property];
    if (typeof value !== "function") return value;
    return (...args) => {
      observeRecipe?.(target, property, args[0]);
      return observed(value.apply(target, args));
    };
  } });
}

function source() {
  return observed(chart())
    .createCanvas({ width: 320, height: 220, margin: 20 })
    .createData({ values: rows });
}

function radarSource() {
  return observed(chart())
    .createCanvas({ width: 320, height: 220, margin: 20 })
    .createData({ values: [
      { category: "A", value: 3, series: "one", colorValue: 1 },
      { category: "B", value: 5, series: "one", colorValue: 1 },
      { category: "C", value: 9, series: "one", colorValue: 1 }
    ] });
}

function positionScale(type) {
  return {
    type,
    ...(type === "log" ? { domain: [1, 20], base: 2 } : {}),
    ...(type === "pow" ? { exponent: 2 } : {}),
    ...(type === "symlog" ? { constant: 2 } : {})
  };
}

function colorScale(type) {
  return {
    type,
    ...(type === "threshold" ? { domain: [8] } : {}),
    ...(["quantize", "quantile", "threshold"].includes(type)
      ? { range: ["#eff6ff", "#1d4ed8"] }
      : {})
  };
}

function sizeScale(type) {
  return {
    type,
    ...(type === "log" ? { domain: [1, 20], base: 2 } : {}),
    ...(type === "pow" ? { exponent: 2 } : {}),
    ...(type === "quantize" ? { domain: [1, 20], range: [4, 16] } : {}),
    ...(type === "quantile" ? { range: [4, 16] } : {}),
    ...(type === "threshold" ? { domain: [4], range: [4, 16] } : {})
  };
}

function positionChannel(type, field = "value") {
  if (type === "time") {
    return { field: "time", fieldType: "temporal", scale: { type } };
  }
  if (type === "band" || type === "point") {
    return { field: "category", fieldType: "nominal", scale: { type } };
  }
  return { field, fieldType: "quantitative", scale: positionScale(type) };
}

function colorChannel(type) {
  return {
    field: type === "ordinal" ? "category" : "value",
    fieldType: type === "ordinal" ? "nominal" : "quantitative",
    scale: colorScale(type)
  };
}

function completePoint() {
  return source()
    .createPointMark()
    .encodeX({ field: "x" })
    .encodeY({ field: "y" });
}

function completeLine() {
  return source()
    .createLineMark()
    .encodeX({ field: "x" })
    .encodeY({ field: "y" });
}

function barPositions(path, type) {
  const aggregate = channelType => ({
    ...positionChannel(channelType),
    ...(["band", "point", "time"].includes(channelType)
      ? {}
      : { aggregate: "sum" })
  });
  const requested = aggregate(type);
  const counterpart = type === "band"
    ? positionChannel("linear")
    : type === "time"
      ? positionChannel("linear")
      : positionChannel("band");
  const aggregatedCounterpart = ["band", "point", "time"].includes(
    counterpart.scale.type
  ) ? counterpart : { ...counterpart, aggregate: "sum" };
  return path.startsWith("x.")
    ? { x: requested, y: aggregatedCounterpart }
    : { x: aggregatedCounterpart, y: requested };
}

function distributionPositions(path, type) {
  const requested = positionChannel(type);
  const counterpart = type === "band"
    ? positionChannel("linear")
    : positionChannel("band");
  return path.startsWith("x.")
    ? { x: requested, y: counterpart }
    : { x: counterpart, y: requested };
}

function distributionColorOptions(type) {
  // Summaries retain their category, not unrelated raw observation fields.
  // Numeric categories exercise continuous hue without inventing a subgroup.
  const field = type === "ordinal" ? "category" : "x";
  return {
    x: { field, fieldType: "nominal", scale: { type: "band" } },
    y: positionChannel("linear"),
    color: {
      field, fieldType: type === "ordinal" ? "nominal" : "quantitative",
      scale: colorScale(type)
    }
  };
}

function raincloudScaleOptions(path, type) {
  const options = {
    category: positionChannel("band"),
    value: positionChannel("linear"),
    density: false,
    summary: false,
    points: { type: "beeswarm", packing: false },
    guides: false
  };
  if (path.startsWith("category.")) options.category = positionChannel(type);
  if (path.startsWith("value.")) options.value = positionChannel(type);
  if (path === "color.scale.type") options.color = colorChannel(type);
  if (path === "points.size.scale.type") {
    options.points = {
      ...options.points,
      size: { field: "size", fieldType: type === "ordinal" ? "nominal" : "quantitative", scale: sizeScale(type) }
    };
  }
  if (path === "points.shape.scale.type") {
    options.points = {
      ...options.points,
      shape: { field: "category", scale: { type } }
    };
  }
  return options;
}

function intervalPositions(path, type) {
  const requested = positionChannel(type);
  const interval = {
    center: "center",
    lower: "lower",
    upper: "upper",
    scale: positionScale("linear")
  };
  return path.startsWith("x.")
    ? { x: requested, y: interval }
    : { x: interval, y: requested };
}

function errorBarPositions(path, type) {
  if (path.startsWith("xOffset.")) {
    return {
      x: positionChannel("point"),
      y: {
        center: "center",
        lower: "lower",
        upper: "upper",
        scale: positionScale("linear")
      },
      xOffset: { field: "subgroup", scale: { type } }
    };
  }
  if (path.startsWith("yOffset.")) {
    return {
      x: {
        center: "center",
        lower: "lower",
        upper: "upper",
        scale: positionScale("linear")
      },
      y: positionChannel("point"),
      yOffset: { field: "subgroup", scale: { type } }
    };
  }
  const isDimension = ["band", "point", "time"].includes(type);
  const requested = isDimension
    ? positionChannel(type)
    : {
        center: "center",
        lower: "lower",
        upper: "upper",
        scale: positionScale(type)
      };
  const counterpart = isDimension
    ? {
        center: "center",
        lower: "lower",
        upper: "upper",
        scale: positionScale("linear")
      }
    : positionChannel("band");
  return path.startsWith("x.")
    ? { x: requested, y: counterpart }
    : { x: counterpart, y: requested };
}

function nestedValue(value, path) {
  return path.split(".").reduce((current, key) => current?.[key], value);
}

function directAction(program, action) {
  for (let index = program.trace.children.length - 1; index >= 0; index -= 1) {
    if (program.trace.children[index].op === action) return program.trace.children[index];
  }
  return undefined;
}

// A shared role word names a role the kind has under its own word, so its scale
// path is witnessed by the own-word recipe restated in the shared word: each own
// word is tried, and the library refuses a word that does not name that role.
function roleWordScaleWitness(action, path, type) {
  const entry = roleEntry(action);
  const [word, ...rest] = path.split(".");
  if (entry === undefined || !ROLE_WORDS.includes(word) || entry.own.includes(word)) return undefined;
  const errors = [];
  for (const own of [...new Set([...entry.own, ...(entry.measures ?? []), "x", "y", "category", "value"])]) {
    if (own === word || !ROLE_WORDS.concat(entry.measures ?? []).includes(own)) continue;
    const previousObserver = observeRecipe;
    let receiver, input;
    observeRecipe = (target, method, args) => {
      previousObserver?.(target, method, args);
      if (method === action) { receiver = target; input = args; }
    };
    try { buildScaleWitness(action, [own, ...rest].join("."), type); }
    catch (error) { errors.push(`${own}: ${error.message}`); continue; }
    finally { observeRecipe = previousObserver; }
    if (input === undefined || !Object.hasOwn(input, own)) continue;
    const { [own]: role, ...others } = input;
    try {
      const restated = { ...others, [word]: role };
      const program = receiver[action](restated);
      if (Object.values(program.resolvedScales).some(scale => scale.type === type)) {
        observeRecipe?.(receiver, action, restated);
        return program;
      }
    } catch (error) { errors.push(`${own} as ${word}: ${error.message}`); }
  }
  throw new Error(`No own-word witness restates ${action}.${path}=${type}: ${errors.join("; ")}`);
}

function densityAxisScale(path, type) {
  // A density plot's xScale or yScale names its value scale or its density
  // scale by densityChannel; the value axis is the one every type reaches.
  const axis = path.slice(0, path.indexOf("."));
  return { densityChannel: axis === "xScale" ? "y" : "x", [axis]: positionScale(type) };
}

function buildScaleWitness(action, path, type) {
  const restated = roleWordScaleWitness(action, path, type);
  if (restated !== undefined) return restated;
  if (path.startsWith("otherwise.")) {
    // Trace arguments summarize arrays; reuse the observed public input so
    // discretized color and size ranges remain actual encoder payloads.
    const previousObserver = observeRecipe;
    let program, input;
    observeRecipe = (receiver, method, args) => {
      previousObserver?.(receiver, method, args);
      if (method === action) input = args;
    };
    try { program = buildScaleWitness(action, path.slice("otherwise.".length), type); }
    finally { observeRecipe = previousObserver; }
    const { target, ...value } = input;
    // A conditional chooses appearance at an existing path grain; author
    // grouping explicitly instead of inheriting ordinary dash's implicit split.
    if (action === "encodeStrokeDash") program = program.encodeGroup({ fields: [value.field] });
    return program[action]({ ...(target === undefined ? {} : { target }),
      conditions: [{ when: { version: 2, registry: "standard@1", root: { type: "literal", value: false } }, value }],
      otherwise: value });
  }
  switch (action) {
    case "encodeX":
      return source().createPointMark().encodeY({ field: "y" })
        .encodeX(positionChannel(type, "x"));
    case "encodeY":
      return source().createPointMark().encodeX({ field: "x" })
        .encodeY(positionChannel(type, "y"));
    case "encodeColor":
      return completePoint().encodeColor(colorChannel(type));
    case "encodeStroke":
      return completePoint().encodeStroke(colorChannel(type));
    case "encodeSize":
      return completePoint().encodeSize({ field: "size", fieldType: type === "ordinal" ? "nominal" : "quantitative", scale: sizeScale(type) });
    case "encodeShape":
      return completePoint().encodeShape({ field: "category", scale: { type } });
    case "encodeOpacity":
      return completePoint().encodeOpacity({
        field: "opacity", scale: { type, unknown: 0.25 }
      });
    case "encodeStrokeDash":
      return completeLine().encodeStrokeDash({ field: "category", scale: { type } });
    case "encodeStrokeWidth":
      return completeLine().encodeStrokeWidth({
        field: "weight", scale: positionScale(type)
      });
    case "encodeR":
      return source().createCoordinate({ id: "polar", type: "polar" })
        .createPointMark()
        .encodeTheta({ field: "category", fieldType: "nominal", coordinate: "polar" })
        .encodeR({ ...positionChannel(type), coordinate: "polar" });
    case "encodeTheta":
      return source().createCoordinate({ id: "polar", type: "polar" })
        .createPointMark()
        .encodeR({ field: "value", coordinate: "polar" })
        .encodeTheta({ ...positionChannel(type), coordinate: "polar" });
    case "encodeXOffset":
      return source().createBarMark().encodeX({ field: "category", fieldType: "nominal" })
        .encodeY({ field: "value" })
        .encodeXOffset({ field: "subgroup", scale: { type } });
    case "encodeYOffset":
      return source().createBarMark().encodeX({ field: "value", aggregate: "sum" })
        .encodeY({ field: "category", fieldType: "nominal" })
        .encodeYOffset({ field: "subgroup", scale: { type } });
    case "encodeXRange":
      if (type === "time") {
        return source().createRectMark()
          .encodeYRange({ lower: "lower", upper: "upper" })
          .encodeXRange({ lower: "time", upper: "time", fieldType: "temporal", scale: { type } });
      }
      return source().createAreaMark().encodeY({ field: "y" }).encodeXRange({
        lower: "lower", upper: "upper", scale: positionScale(type)
      });
    case "encodeYRange":
      if (type === "time") {
        return source().createRectMark()
          .encodeXRange({ lower: "lower", upper: "upper" })
          .encodeYRange({ lower: "time", upper: "time", fieldType: "temporal", scale: { type } });
      }
      return source().createAreaMark().encodeX({ field: "x" }).encodeYRange({
        lower: "lower", upper: "upper", scale: positionScale(type)
      });
    case "encodeHistogram":
      return source().createBarMark().encodeHistogram({
        field: "value",
        ...histogramOrientation(path, type),
        ...(path === "xScale.type"
          ? { xScale: positionScale(type) }
          : { yScale: positionScale(type) })
      });
    case "encodeDensity":
      return source().createAreaMark().encodeDensity({
        field: "value",
        ...(path === "valueScale.type"
          ? { valueScale: positionScale(type) }
          : path === "densityScale.type"
            ? { densityScale: positionScale(type) }
            : /^[xy]Scale\.type$/.test(path) ? densityAxisScale(path, type)
            : {
                groupBy: "category",
                placement: { type: "category", scale: { type } }
              })
      });
    case "editDensity":
      return path === "valueScale.type"
        ? source().createAreaMark().encodeDensity({ field: "value" }).editDensity({
            valueScale: positionScale(type)
          })
        : /^[xy]Scale\.type$/.test(path)
          ? source().createAreaMark().encodeDensity({ field: "value", densityChannel: densityAxisScale(path, type).densityChannel })
            .editDensity(densityAxisScale(path, type))
        : source().createAreaMark().encodeDensity({ field: "value" }).editDensity({
            groupBy: "category",
            placement: { type: "category", scale: { type } }
          });
    case "createHorizonPlot":
      return source().createHorizonPlot({
        x: path.startsWith("x.") ? positionChannel(type, "x") : "x",
        y: { field: "value", scale: { type: path.startsWith("y.") ? type : "linear" } },
        guides: false
      });
    case "encodeHorizon":
      return source().createAreaMark().encodeHorizon({
        x: path.startsWith("x.")
          ? positionChannel(type, "x")
          : positionChannel("linear", "x"),
        y: {
          field: "value",
          scale: { type: path.startsWith("y.") ? type : "linear" }
        },
        bands: 2
      });
    case "editHorizon": {
      const horizon = source().createAreaMark().encodeHorizon({
        x: { field: "x" }, y: { field: "value" }, bands: 2
      });
      return horizon.editHorizon(path.startsWith("x.")
        ? { x: positionChannel(type, "x") }
        : { y: { field: "value", scale: { type } } });
    }
    case "createTextPlot":
      return source().createTextPlot({
        x: path.startsWith("x.") ? positionChannel(type, "x") : "x",
        y: path.startsWith("y.") ? positionChannel(type, "y") : "y",
        text: "category",
        ...(path.startsWith("color.") ? { color: colorChannel(type) } : {}),
        guides: false
      });
    case "createOHLCPlot":
    case "editOHLCPlot": {
      const options = { x: "x", low: "lower", high: "upper", open: "center", close: "value", width: { pixels: 8 }, guides: false };
      const patch = path === "color.scale.type" ? { color: colorChannel(type) }
        : path === "yScale.type" ? { yScale: positionScale(type) }
          : { x: positionChannel(type, "x") };
      return action === "createOHLCPlot"
        ? source().createOHLCPlot({ ...options, ...patch })
        : source().createOHLCPlot(options).editOHLCPlot(patch);
    }
    case "createPyramidPlot":
    case "editPyramidPlot": {
      const options = { stage: "category", value: "value", labels: false };
      const patch = { color: colorChannel(type) };
      return action === "createPyramidPlot"
        ? source().createPyramidPlot({ ...options, ...patch })
        : source().createPyramidPlot(options).editPyramidPlot(patch);
    }
    case "createTablePlot":
    case "editTablePlot": {
      const options = { columns: ["x", "y"] }, patch = { color: colorChannel(type) };
      return action === "createTablePlot" ? source().createTablePlot({ ...options, ...patch }) : source().createTablePlot(options).editTablePlot(patch);
    }
    case "createTrailPlot":
    case "editTrailPlot": {
      const options = { x: "x", y: "y", width: 8, groupBy: "x", guides: false };
      const polar = path.startsWith("theta.") || path.startsWith("radius.");
      const initial = polar ? { theta: "x", radius: "y", width: 8, groupBy: "x", guides: false } : options;
      const patch = path === "color.scale.type" ? { color: colorChannel(type) }
        : { [path.split(".")[0]]: positionChannel(type, path.startsWith("y.") || path.startsWith("radius.") ? "y" : "x") };
      return action === "createTrailPlot" ? source().createTrailPlot({ ...initial, ...patch }) : source().createTrailPlot(initial).editTrailPlot(patch);
    }
    case "createWaterfallPlot":
    case "editWaterfallPlot": {
      const options = { x: "category", value: "value", role: "role", width: { pixels: 8 }, guides: false };
      const patch = path === "color.scale.type" ? { color: colorChannel(type) }
        : path === "yScale.type" ? { yScale: positionScale(type) }
          : { x: positionChannel(type) };
      const base = observed(chart()).createCanvas({ width: 320, height: 220, margin: 20 })
        .createData({ values: rows.map(row => ({ ...row, role: "delta" })) });
      return action === "createWaterfallPlot"
        ? base.createWaterfallPlot({ ...options, ...patch })
        : base.createWaterfallPlot(options).editWaterfallPlot(patch);
    }
    case "createScatterPlot":
      if (path === "stroke.scale.type") {
        return source().createScatterPlot({ x: "x", y: "y", stroke: colorChannel(type), guides: false });
      }
      if (path === "color.scale.type") {
        return source().createScatterPlot({
          x: "x", y: "y", color: colorChannel(type), guides: false
        });
      }
      if (path === "size.scale.type") {
        return source().createScatterPlot({
          x: "x", y: "y", size: { field: "size", fieldType: type === "ordinal" ? "nominal" : "quantitative", scale: sizeScale(type) }, guides: false
        });
      }
      if (path === "shape.scale.type") {
        return source().createScatterPlot({
          x: "x", y: "y", shape: { field: "category", scale: { type } }, guides: false
        });
      }
      return source().createScatterPlot({
        ...(path.startsWith("x.")
          ? { x: positionChannel(type, "x"), y: "y" }
          : { x: "x", y: positionChannel(type, "y") }),
        guides: false
      });
    case "createIntervalPlot":
      if (path === "color.scale.type") {
        return source().createIntervalPlot({
          x: { field: "category", fieldType: "nominal" },
          y: { center: "center", lower: "lower", upper: "upper" },
          color: colorChannel(type),
          guides: false
        });
      }
      return source().createIntervalPlot({
        ...errorBarPositions(path, type),
        guides: false
      });
    case "createRegressionPlot":
      if (path === "color.scale.type") {
        return source().createRegressionPlot({
          x: "x", y: "y", color: colorChannel(type), groupBy: false,
          band: false, guides: false
        });
      }
      if (path === "size.scale.type") {
        return source().createRegressionPlot({
          x: "x", y: "y", size: { field: "size", fieldType: type === "ordinal" ? "nominal" : "quantitative", scale: sizeScale(type) },
          band: false, guides: false
        });
      }
      if (path === "shape.scale.type") {
        return source().createRegressionPlot({
          x: "x", y: "y", shape: { field: "category", scale: { type } },
          groupBy: false, band: false, guides: false
        });
      }
      return source().createRegressionPlot({
        ...(path.startsWith("x.")
          ? { x: positionChannel(type, "x"), y: "y" }
          : { x: "x", y: positionChannel(type, "y") }),
        groupBy: false,
        band: false,
        guides: false
      });
    case "createDotPlot":
    case "createLollipopPlot":
      return source()[action]({
        category: path.startsWith("category.")
          ? positionChannel(type)
          : "category",
        value: path.startsWith("value.")
          ? positionChannel(type)
          : "value",
        ...(action === "createLollipopPlot" && type === "log" ? { baseline: 1 } : {}),
        ...(path.startsWith("color.") ? { color: { field: "category", scale: colorScale(type) } } : {}),
        guides: false
      });
    case "createDumbbellPlot":
      return source().createDumbbellPlot({
        category: path.startsWith("category.")
          ? positionChannel(type)
          : "category",
        start: path.startsWith("start.")
          ? positionChannel(type, "x")
          : "x",
        end: path.startsWith("end.")
          ? positionChannel(type, "y")
          : "y",
        ...(path.startsWith("color.") ? { color: { field: "category", scale: colorScale(type) } } : {}),
        guides: false
      });
    case "editEndpointPlot":
      if (path.startsWith("color.")) {
        return source()
          .createDotPlot({ category: "category", value: "value", guides: false })
          .editEndpointPlot({ color: { field: "category", scale: colorScale(type) } });
      }
      if (path.startsWith("category.") || path.startsWith("value.")) {
        return source()
          .createDotPlot({ category: "category", value: "value", guides: false })
          .editEndpointPlot(path.startsWith("category.")
            ? { category: positionChannel(type) }
            : { value: positionChannel(type) });
      }
      return source()
        .createDumbbellPlot({ category: "category", start: "x", end: "y", guides: false })
        .editEndpointPlot(path.startsWith("start.")
          ? { start: positionChannel(type, "x") }
          : { end: positionChannel(type, "y") });
    case "createECDFPlot":
      return source().createECDFPlot({
        field: "value", groupBy: "category", color: colorChannel(type), guides: false
      });
    case "editECDFPlot":
      return source()
        .createECDFPlot({ field: "value", groupBy: "category", color: "category", guides: false })
        .editECDFPlot({ color: colorChannel(type) });
    case "createLinePlot":
      if (path === "color.scale.type") {
        return source().createLinePlot({
          x: "x", y: "y", color: colorChannel(type), guides: false
        });
      }
      if (path === "strokeDash.scale.type") {
        return source().createLinePlot({
          x: "x", y: "y", strokeDash: { field: "category", scale: { type } },
          guides: false
        });
      }
      return source().createLinePlot({
        ...(path.startsWith("x.")
          ? {
              x: positionChannel(type, "x"),
              y: type === "time" ? { field: "y", aggregate: "mean" } : "y"
            }
          : { x: "x", y: positionChannel(type, "y") }),
        guides: false
      });
    case "createPolarScatterPlot":
      if (path === "color.scale.type") {
        return source().createPolarScatterPlot({
          theta: { field: "category", fieldType: "nominal" },
          radius: "value", color: colorChannel(type), guides: false
        });
      }
      if (path === "size.scale.type") {
        return source().createPolarScatterPlot({
          theta: { field: "category", fieldType: "nominal" }, radius: "value",
          size: { field: "size", fieldType: type === "ordinal" ? "nominal" : "quantitative", scale: sizeScale(type) }, guides: false
        });
      }
      if (path === "shape.scale.type") {
        return source().createPolarScatterPlot({
          theta: { field: "category", fieldType: "nominal" }, radius: "value",
          shape: { field: "category", scale: { type } }, guides: false
        });
      }
      return source().createPolarScatterPlot({
        theta: path.startsWith("theta.")
          ? positionChannel(type)
          : { field: "category", fieldType: "nominal" },
        radius: path.startsWith("radius.") ? positionChannel(type) : "value",
        guides: false
      });
    case "createPolarLinePlot":
      if (path === "color.scale.type") {
        return source().createPolarLinePlot({
          theta: { field: "category", fieldType: "nominal" },
          radius: "value", color: colorChannel(type), guides: false
        });
      }
      if (path === "strokeDash.scale.type") {
        return source().createPolarLinePlot({
          theta: { field: "category", fieldType: "nominal" }, radius: "value",
          strokeDash: { field: "category", scale: { type } }, guides: false
        });
      }
      return source().createPolarLinePlot({
        theta: path.startsWith("theta.")
          ? positionChannel(type)
          : { field: "category", fieldType: "nominal" },
        radius: path.startsWith("radius.") ? positionChannel(type) : "value",
        guides: false
      });
    case "createRadarPlot":
      if (path === "color.scale.type") {
        return radarSource().createRadarPlot({
          category: "category", value: "value",
          color: {
            field: type === "ordinal" ? "series" : "colorValue",
            fieldType: type === "ordinal" ? "nominal" : "quantitative",
            scale: colorScale(type)
          },
          guides: false
        });
      }
      if (path === "strokeDash.scale.type") {
        return radarSource().createRadarPlot({
          category: "category", value: "value",
          strokeDash: { field: "series", scale: { type } }, guides: false
        });
      }
      return radarSource().createRadarPlot({
        category: path.startsWith("category.")
          ? { field: "category", fieldType: "nominal", scale: { type } }
          : "category",
        value: path.startsWith("value.")
          ? { field: "value", fieldType: "quantitative", scale: positionScale(type) }
          : "value",
        guides: false
      });
    case "editRadarPlot": {
      // The radar editor takes createRadarPlot's options: each path is stated on a plain long radar.
      const radar = radarSource().createRadarPlot({ category: "category", value: "value", guides: false });
      if (path === "color.scale.type") {
        return radar.editRadarPlot({ color: {
          field: type === "ordinal" ? "series" : "colorValue",
          fieldType: type === "ordinal" ? "nominal" : "quantitative",
          scale: colorScale(type)
        } });
      }
      if (path === "strokeDash.scale.type") return radar.editRadarPlot({ strokeDash: { field: "series", scale: { type } } });
      return radar.editRadarPlot(path.startsWith("category.")
        ? { category: { field: "category", fieldType: "nominal", scale: { type } } }
        : { value: { field: "value", fieldType: "quantitative", scale: positionScale(type) } });
    }
    case "createRugPlot":
      return path.startsWith("x.")
        ? source().createRugPlot({
            x: positionChannel(type), edge: "bottom", guides: false
          })
        : source().createRugPlot({
            y: positionChannel(type), edge: "left", guides: false
          });
    case "createStripPlot":
      if (path === "color.scale.type") {
        return source().createStripPlot({
          x: "value", color: colorChannel(type), guides: false
        });
      }
      if (path === "size.scale.type") {
        return source().createStripPlot({
          x: "value", size: { field: "size", fieldType: type === "ordinal" ? "nominal" : "quantitative", scale: sizeScale(type) }, guides: false
        });
      }
      if (path === "shape.scale.type") {
        return source().createStripPlot({
          x: "value", shape: { field: "category", scale: { type } }, guides: false
        });
      }
      if (path.startsWith("x.")) {
        return ["band", "point"].includes(type)
          ? source().createStripPlot({
              x: positionChannel(type), y: "value", guides: false
            })
          : source().createStripPlot({
              x: positionChannel(type), y: positionChannel("band"), guides: false
            });
      }
      return ["band", "point"].includes(type)
        ? source().createStripPlot({
            x: "value", y: positionChannel(type), guides: false
          })
        : source().createStripPlot({
            x: positionChannel("band"), y: positionChannel(type), guides: false
          });
    case "createBeeswarmPlot":
      if (path === "color.scale.type") {
        return source().createBeeswarmPlot({
          x: positionChannel("band"), y: "value",
          color: colorChannel(type), packing: false, guides: false
        });
      }
      if (path === "size.scale.type") {
        return source().createBeeswarmPlot({
          x: positionChannel("band"), y: "value",
          size: { field: "size", fieldType: type === "ordinal" ? "nominal" : "quantitative", scale: sizeScale(type) }, packing: false, guides: false
        });
      }
      if (path === "shape.scale.type") {
        return source().createBeeswarmPlot({
          x: positionChannel("band"), y: "value",
          shape: { field: "category", scale: { type } }, packing: false, guides: false
        });
      }
      if (path.startsWith("x.")) {
        return ["band", "point"].includes(type)
          ? source().createBeeswarmPlot({
              x: positionChannel(type), y: "value", packing: false, guides: false
            })
          : source().createBeeswarmPlot({
              x: positionChannel(type), y: positionChannel("band"),
              packing: false, guides: false
            });
      }
      return ["band", "point"].includes(type)
        ? source().createBeeswarmPlot({
            x: "value", y: positionChannel(type), packing: false, guides: false
          })
        : source().createBeeswarmPlot({
            x: positionChannel("band"), y: positionChannel(type),
            packing: false, guides: false
          });
    case "createRaincloudPlot":
      return source().createRaincloudPlot(raincloudScaleOptions(path, type));
    case "editRaincloudPlot": {
      const current = source().createRaincloudPlot({
        category: "category", value: "value",
        density: false, summary: false,
        points: { type: "beeswarm", packing: false }, guides: false
      });
      const options = raincloudScaleOptions(path, type);
      delete options.density;
      delete options.summary;
      delete options.guides;
      if (!path.startsWith("category.")) delete options.category;
      if (!path.startsWith("value.")) delete options.value;
      if (!path.startsWith("points.")) delete options.points;
      return current.editRaincloudPlot(options);
    }
    case "createBarPlot":
      return source().createBarPlot({
        ...(path === "color.scale.type"
          ? {
              x: positionChannel("band"),
              y: positionChannel("linear"),
              color: {
                ...colorChannel(type),
                ...(type === "ordinal" ? {} : { aggregate: "mean" })
              }
            }
          : barPositions(path, type)),
        guides: false
      });
    case "createAreaPlot":
      if (path === "color.scale.type") return source().createAreaPlot({ x: "x", y: "value", groupBy: "category", color: colorChannel(type), guides: false });
      if (["time", "point", "band"].includes(type)) return source().createAreaPlot(path.startsWith("x.")
        ? { x: positionChannel(type), y: "value", guides: false }
        : { x: "value", y: positionChannel(type), valueChannel: "x", guides: false });
      return source().createAreaPlot({
        x: path.startsWith("x.") ? { field: "x", scale: positionScale(type) } : "x",
        y: path.startsWith("y.") ? { field: "value", scale: positionScale(type) } : "value",
        baseline: type === "log" && path.startsWith("y.") ? 1 : 0, guides: false
      });
    case "createDensityPlot":
      return source().createDensityPlot({ field: "value", guides: false,
        ...(path === "color.scale.type" ? { groupBy: "category", color: colorChannel(type) }
          : path === "valueScale.type" ? { valueScale: positionScale(type) }
            : /^[xy]Scale\.type$/.test(path) ? densityAxisScale(path, type)
            : { densityScale: positionScale(type) }) });
    case "createRosePlot":
    case "createRadialBarPlot":
      return source()[action]({
        category: path === "category.scale.type" ? { field: "category", scale: { type } } : "category",
        ...(path === "color.scale.type" ? { color: colorChannel(type) } : {}),
        ...(path === "radiusScale.type" ? { radiusScale: { type } } : {}), guides: false
      });
    case "createPiePlot":
      return source().createPiePlot({
        category: path === "category.scale.type" ? { field: "category", scale: { type } } : "category",
        ...(path === "color.scale.type" ? { color: colorChannel(type) } : {}), ...(path === "radius.scale.type" ? { radius: { aggregate: "count", scale: { ...positionScale(type), range: [20,80] } } } : {}), guides: false
      });
    case "createHistogram":
      return source().createHistogram({
        field: "value",
        ...histogramOrientation(path, type),
        ...(path === "color.scale.type"
          ? { color: colorChannel(type) }
          : path === "xScale.type"
            ? { xScale: positionScale(type) }
            : { yScale: positionScale(type) }),
        guides: false
      });
    case "createHeatmap":
      if (path === "color.scale.type") {
        return source().createHeatmap({
          x: "category", y: "subgroup", color: colorChannel(type), guides: false
        });
      }
      if (type === "band") {
        return source().createHeatmap({
          x: path.startsWith("x.") ? positionChannel(type) : "category",
          y: path.startsWith("y.") ? positionChannel(type) : "subgroup",
          color: colorChannel("sequential"), guides: false
        });
      }
      return source().createHeatmap({
        x: path.startsWith("x.") ? positionChannel(type, "x") : "x",
        y: path.startsWith("y.") ? positionChannel(type, "y") : "y",
        bin: { bins: 3 },
        color: { scale: colorScale("sequential") }, guides: false
      });
    case "createErrorBar":
      return source().createErrorBar({
        ...errorBarPositions(path, type), caps: false
      });
    case "editErrorBar":
      return source()
        .createErrorBar({
          x: positionChannel("point"),
          y: {
            center: "center", lower: "lower", upper: "upper",
            scale: positionScale("linear")
          },
          caps: false
        })
        .editErrorBar(errorBarPositions(path, type));
    case "createErrorBand":
      return source().createErrorBand(intervalPositions(path, type));
    case "editErrorBand":
      return source()
        .createErrorBand({
          x: positionChannel("time"),
          y: {
            center: "center", lower: "lower", upper: "upper",
            scale: positionScale("linear")
          }
        })
        .editErrorBand(intervalPositions(path, type));
    case "createBoxPlot":
      return source().createBoxPlot({
        ...(path === "color.scale.type"
          ? distributionColorOptions(type) : distributionPositions(path, type)),
        guides: false
      });
    case "editBoxPlot": {
      const box = source().createBoxPlot({
        x: positionChannel("band"), y: positionChannel("linear"), guides: false
      });
      // The per-kind editor takes its create action's options, colour included.
      return box.editBoxPlot(path === "color.scale.type" ? distributionColorOptions(type) : distributionPositions(path, type));
    }
    case "createGradientPlot":
      return source().createGradientPlot({
        ...(path === "color.scale.type"
          ? distributionColorOptions(type) : distributionPositions(path, type)),
        guides: false
      });
    case "editGradientPlot": {
      const gradient = source().createGradientPlot({
        x: positionChannel("band"), y: positionChannel("linear"), guides: false
      });
      return gradient.editGradientPlot(path === "color.scale.type" ? distributionColorOptions(type) : distributionPositions(path, type));
    }
    case "createViolinPlot":
      return source().createViolinPlot({
        ...(path === "color.scale.type"
          ? {
              x: positionChannel("band"), y: positionChannel("linear"),
              color: colorChannel(type)
            }
          : distributionPositions(path, type)),
        guides: false
      });
    case "editViolinPlot":
      return source()
        .createViolinPlot({ x: "category", y: "value", guides: false })
        .editViolinPlot(path === "color.scale.type"
          ? { x: positionChannel("band"), y: positionChannel("linear"), color: colorChannel(type) }
          : distributionPositions(path, type));
    case "createParallelCoordinates":
      return source().createParallelCoordinates({
        dimensions: [
          { field: "x", fieldType: "quantitative" },
          { field: "y", fieldType: "quantitative" }
        ],
        ...(path === "color.scale.type"
          ? { color: colorChannel(type) }
          : { strokeDash: { field: "category", scale: { type } } }),
        guides: false
      });
    default:
      throw new Error(`Missing nested-scale witness builder for ${action}.${path}.`);
  }
}

// A histogram counts from zero along one position and bins along the other.
// A y scale type that cannot hold a zero-anchored count is witnessed on the
// binned y of a horizontal histogram.
function histogramOrientation(path, type) {
  return path === "yScale.type" && type === "log" ? { orientation: "horizontal" } : {};
}

function compositionScaleWitness(option, type, inventory) {
  const nestedPath = option.path.replace(/^plot\.options\./, "");
  const constructors = inventory.optionPaths.filter(candidate => !["createAdjacentPlot", "createLayerPlot"].includes(candidate.action) &&
    /^create(?:.*Plot|Histogram|Heatmap|ParallelCoordinates)$/.test(candidate.action) &&
    candidate.path === nestedPath && candidate.values.includes(`string:${type}`));
  let lastError;
  const errors = [];
  for (const candidate of constructors) {
    let captured;
    try {
      observeRecipe = (program, method, args) => { if (method === candidate.action) captured = { program, args }; };
      buildScaleWitness(candidate.action, nestedPath, type);
    } catch (error) { lastError = error; errors.push(`${candidate.action}: ${error.message}`); } finally { observeRecipe = undefined; }
    if (!captured) continue;
    try {
      const { id: _id, data, ...options } = captured.args;
      if (option.action === "createLayerPlot") {
        const base = captured.program[candidate.action]({ ...captured.args, id:"basis", guides:false });
        return base.createLayerPlot({ id:"comparison", source:"basis",
          plot:{ action:candidate.action, options:{ ...options, ...(data ? {data} : {}), guides:false } } });
      }
      // The current data names a derived dataset by its owner; the owner record holds its current revision.
      const named = data ?? captured.program.context.currentData;
      const current = Object.values(captured.program.materializationConfigs.data ?? {})
        .flatMap(owners => Object.entries(owners ?? {})).find(([owner]) => owner === named)?.[1].current ?? named;
      const dataset = captured.program.semanticSpec.datasets.find(dataset => dataset.id === current);
      const base = source().createScatterPlot({ id: "basis", x: "x", y: "y", guides: false })
        .createData({ id: "adjacent-input", values: dataset.values });
      return base.createAdjacentPlot({ id: "comparison", source: "basis", share: {},
        plot: { action: candidate.action, options: { ...options, data: "adjacent-input" } } });
    } catch (error) { lastError = error; errors.push(`${candidate.action}: ${error.message}`); }
  }
  throw new Error(errors.join("; ") || `No compatible native composition constructor for ${option.path}=${type}.`, { cause: lastError });
}

test("derives only role-reachable nested scale type paths", async () => {
  const inventory = await inventoryPromise;
  const options = new Map(inventory.optionPaths.map(option => [option.id, option]));
  const scaleTypes = inventory.optionPaths.filter(option =>
    option.required &&
    /(?:^|\.)(?:xScale|yScale|valueScale|densityScale|radiusScale|scale)\.type$/u.test(option.path)
  );

  const conditional = scaleTypes.filter(option => option.path.startsWith("otherwise."));
  assert.deepEqual(conditional.map(option => option.action).sort(), ["encodeColor", "encodeOpacity", "encodeR", "encodeShape", "encodeSize", "encodeStroke", "encodeStrokeDash", "encodeStrokeWidth", "encodeTheta", "encodeX", "encodeXOffset", "encodeY", "encodeYOffset"].sort());
  for (const option of conditional) assert.deepEqual(option.values, options.get(`option-path:${option.action}.${option.path.slice("otherwise.".length)}`).values);
  // Derived, not pinned: every plain path starts at an option its action's card
  // declares, and a composition reaches exactly the paths its plot constructors have.
  const cards = new Map(actionCards.cards.map(card => [card.name, new Set((card.options ?? []).map(option => option.name))]));
  const plain = scaleTypes.filter(option => !["createAdjacentPlot", "createLayerPlot"].includes(option.action) && !conditional.includes(option));
  assert.ok(plain.length > 0);
  assert.deepEqual(plain.filter(option => !cards.get(option.action)?.has(option.path.split(".")[0])).map(option => option.id), []);
  const constructed = [...new Set(plain.filter(option => /^create(?:.*Plot|Histogram|Heatmap|ParallelCoordinates)$/.test(option.action))
    .map(option => `plot.options.${option.path}`))].sort();
  for (const composition of ["createAdjacentPlot", "createLayerPlot"]) {
    assert.deepEqual(scaleTypes.filter(option => option.action === composition).map(option => option.path).sort(), constructed, composition);
  }
  for (const action of ["createWaterfallPlot", "editWaterfallPlot"]) {
    assert.deepEqual(options.get(`option-path:${action}.yScale.type`).values,
      ["string:linear", "string:pow", "string:sqrt", "string:symlog"]);
  }
  for (const action of ["createOHLCPlot", "editOHLCPlot"]) {
    assert.ok(options.get(`option-path:${action}.yScale.type`).values.includes("string:log"));
  }
  assert.ok(options.get("option-path:createLinePlot.x.scale.type").values.includes("string:band"));
  assert.ok(options.get("option-path:createLinePlot.x.scale.type").values.includes("string:point"));
  // Horizontal lines add the same categorical position roles on Y.
  assert.ok(options.get("option-path:createLinePlot.y.scale.type").values.includes("string:band"));
  assert.ok(options.get("option-path:createLinePlot.y.scale.type").values.includes("string:point"));
  assert.ok(options.get("option-path:encodeColor.scale.type").values.includes("string:log"));
  assert.ok(options.get("option-path:encodeColor.scale.type").values.includes("string:symlog"));
  assert.ok(options.get("option-path:encodeColor.scale.type").values.includes("string:sqrt"));
  assert.ok(options.get("option-path:encodeColor.scale.type").values.includes("string:pow"));
  assert.doesNotMatch(declarations, /scale\?: ScaleOptions/u);
  assert.equal(options.has("option-path:createScatterPlot.x.scale.palette"), false);
  assert.equal(options.has("option-path:createScatterPlot.x.scale.interpolate"), false);
  assert.equal(options.has("option-path:encodeSize.scale.nice"), false);
  assert.equal(options.has("option-path:encodeSize.scale.palette"), false);
  assert.deepEqual(options.get("option-path:encodeSize.scale.type").values, [
    "string:linear", "string:log", "string:ordinal", "string:pow", "string:quantile",
    "string:quantize", "string:sqrt", "string:threshold"
  ]);
  assert.equal(
    options.get("option-path:createBarPlot.y.scale.type").values.includes("string:log"),
    false
  );
  assert.equal(
    options.get("option-path:createBarPlot.y.scale.type").values.includes("string:time"),
    true
  );
  assert.equal(
    options.get("option-path:createBoxPlot.x.scale.type").values.includes("string:time"),
    false
  );
});

test("executes every strict nested scale type path and literal", async () => {
  const inventory = await inventoryPromise;
  const scaleTypes = inventory.optionPaths.filter(option =>
    option.required &&
    /(?:^|\.)(?:xScale|yScale|valueScale|densityScale|radiusScale|scale)\.type$/u.test(option.path)
  );
  let witnesses = 0;
  for (const option of scaleTypes) {
    for (const valueKey of option.values) {
      const type = decodeURIComponent(valueKey.slice("string:".length));
      let program;
      try {
        program = ["createAdjacentPlot", "createLayerPlot"].includes(option.action) ? compositionScaleWitness(option, type, inventory)
          : buildScaleWitness(option.action, option.path, type);
      } catch (error) {
        throw new Error(`${option.id}=${type}: ${error.message}`, { cause: error });
      }
      const direct = directAction(program, option.action);
      assert.ok(direct, option.id);
      assert.equal(nestedValue(direct.args, option.path), type, option.id);
      assert.equal(
        Object.values(option.action === "createAdjacentPlot" ? program.children.comparison.resolvedScales : program.resolvedScales).some(scale => scale.type === type),
        true,
        option.id
      );
      witnesses += 1;
    }
  }
  assert.equal(witnesses, scaleTypes.reduce((sum, option) => sum + option.values.length, 0));
});

test("materializes every role-specific nested scale type vocabulary", () => {
  for (const type of ["linear", "log", "pow", "sqrt", "symlog"]) {
    const program = source()
      .createPointMark()
      .encodeX({ field: "x", scale: positionScale(type) });
    assert.equal(program.resolvedScales.x.type, type);
  }
  for (const type of ["linear", "pow", "sqrt", "symlog"]) {
    const program = source().createBarPlot({
      x: { field: "category", fieldType: "nominal", scale: { type: "band" } },
      y: { field: "value", aggregate: "sum", scale: positionScale(type) },
      guides: false
    });
    assert.equal(program.resolvedScales.y.type, type);
  }

  const discrete = source().createScatterPlot({
    x: { field: "category", fieldType: "nominal", scale: { type: "point" } },
    y: { field: "subgroup", fieldType: "nominal", scale: { type: "band" } },
    guides: false
  });
  assert.equal(discrete.resolvedScales.x.type, "point");
  assert.equal(discrete.resolvedScales.y.type, "band");
  const temporal = source().createLinePlot({
    x: { field: "time", fieldType: "temporal", scale: { type: "time" } },
    y: { field: "value", aggregate: "mean" },
    guides: false
  });
  assert.equal(temporal.resolvedScales.x.type, "time");

  for (const type of ["ordinal", "sequential", "quantize", "quantile", "threshold"]) {
    const categorical = type === "ordinal";
    const program = source()
      .createPointMark()
      .encodeX({ field: "x" })
      .encodeY({ field: "y" })
      .encodeColor({
        field: categorical ? "category" : "value",
        fieldType: categorical ? "nominal" : "quantitative",
        scale: colorScale(type)
      });
    assert.equal(program.resolvedScales.color.type, type);
  }

  for (const type of ["linear", "time", "band", "point"]) {
    const categorical = type === "band" || type === "point";
    const program = source()
      .createPointMark()
      .createCoordinate({ id: "polar", type: "polar" })
      .encodeTheta({
        field: type === "time" ? "time" : categorical ? "category" : "value",
        fieldType: type === "time" ? "temporal" : categorical ? "nominal" : "quantitative",
        coordinate: "polar",
        scale: { type }
      });
    assert.equal(program.resolvedScales.theta.type, type);
  }
});

test("rejects formerly accepted-but-ignored role combinations", () => {
  const base = source();
  assert.throws(
    () => base.createScatterPlot({
      x: { field: "x", scale: { palette: "blues" } },
      y: "y",
      guides: false
    }),
    /Unknown scale option "palette"/
  );
  assert.throws(
    () => base.createScatterPlot({
      x: "x",
      y: "y",
      size: { field: "size", scale: { nice: true } },
      guides: false
    }),
    /Unknown scale option "nice"/
  );
  assert.throws(
    () => base.createBarPlot({
      x: { field: "category", fieldType: "nominal" },
      y: { field: "value", aggregate: "sum", scale: { type: "log" } },
      guides: false
    }),
    /does not support zero baselines/
  );
  assert.throws(
    () => base.createBoxPlot({
      x: { field: "time", fieldType: "temporal", scale: { type: "time" } },
      y: { field: "value" },
      guides: false
    }),
    /one categorical axis and one quantitative axis/
  );
  assert.throws(
    () => base.createGradientPlot({
      x: { field: "time", fieldType: "temporal", scale: { type: "time" } },
      y: { field: "value" },
      guides: false
    }),
    /one categorical axis and one quantitative axis/
  );
  assert.throws(
    () => base.createHeatmap({
      x: { field: "time", fieldType: "temporal" },
      y: "subgroup",
      color: { field: "value", fieldType: "quantitative" },
      guides: false
    }),
    /requires a categorical field/
  );
  assert.throws(
    () => base.createAreaMark().encodeHorizon({
      x: { field: "x", fieldType: "quantitative" },
      y: { field: "value", scale: { nice: true } },
      bands: 2
    }),
    /Unknown Horizon y scale option "nice"/
  );

  const heatmap = base.createHeatmap({
    x: "category",
    y: "subgroup",
    color: { field: "value", fieldType: "quantitative" },
    guides: false
  });
  const box = base.createBoxPlot({
    x: { field: "category", fieldType: "nominal" },
    y: { field: "value", scale: { type: "log" } },
    guides: false
  });
  const horizon = base.createAreaMark().encodeHorizon({
    x: { field: "x", fieldType: "quantitative", scale: { type: "log" } },
    y: { field: "value", scale: { clamp: true } },
    bands: 2
  });
  assert.equal(heatmap.resolvedScales.x.type, "band");
  assert.equal(heatmap.resolvedScales.y.type, "band");
  assert.equal(box.resolvedScales.y.type, "log");
  assert.equal(horizon.resolvedScales.x.type, "log");
});
