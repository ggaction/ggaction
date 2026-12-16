import { currentFacadeOptionWitnesses } from "./current-facade-option-witnesses.js";
import { appendFacadeLegendCombinations } from "./realistic-facade-legend-combinations.js";
import { realisticColorControls, realisticPaletteRange, appendRealisticColorControls } from "./realistic-color-controls.js";
const POSITION_TYPES = Object.freeze(["linear", "log", "pow", "sqrt", "symlog"]);
const THETA_TYPES = Object.freeze(["linear", "time", "band", "point"]);
const TEMPORAL_UNITS = Object.freeze(["auto", "year", "timestamp"]);
const CURVES = Object.freeze([
  "linear", "basis", "cardinal", "monotone", "natural", "step",
  "step-after", "step-before", "monotone-steffen"
]);
const DASHES = Object.freeze(["solid", "dashed", "dotted", "dashdot"]);
const POINT_SHAPES = Object.freeze([
  "circle", "cross", "diamond", "hexagon", "plus", "square", "star",
  "triangle-down", "triangle-left", "triangle-right", "triangle-up", "wye", "wedge", "arrow"
]);
const FORMATS = Object.freeze(["auto", ".0f", ".1f", ".2f"]);
const PALETTES = Object.freeze([
  "tableau10", "set2", { name: "tableau20", count: 6 },
  { name: "viridis", extent: [0.08, 0.92] }
]);
const INTERPOLATIONS = Object.freeze([
  "rgb", "hsl", "hsl-long", "lab", "hcl", "hcl-long", "cubehelix",
  "cubehelix-long"
]);
const LINE_CAPS = Object.freeze(["butt", "round", "square"]);
const LINE_JOINS = Object.freeze(["miter", "round", "bevel"]);

export const REALISTIC_HIERARCHICAL_FACADE_ACTIONS = Object.freeze([
  "createAreaPlot", "createDensityPlot", "createHorizonPlot", "createPiePlot",
  "createPolarLinePlot", "createPolarScatterPlot", "createRadarPlot",
  "createRadialBarPlot", "createRosePlot", "createRugPlot", "createStripPlot",
  "createBeeswarmPlot", "createRaincloudPlot"
]);

export const REALISTIC_HIERARCHICAL_FACADE_PROFILE_COUNT = 33;

function clean(value) {
  return Object.fromEntries(Object.entries(value).filter(([, child]) => child !== undefined));
}

function strokeDetails(index) {
  return {
    lineCap: LINE_CAPS[index % LINE_CAPS.length],
    lineJoin: LINE_JOINS[index % LINE_JOINS.length],
    miterLimit: 2 + index % 5
  };
}

function rectDetails(index) {
  return {
    ...strokeDetails(index),
    cornerRadius: [0, 4, 10][index % 3],
    cornerRadiusTopLeft: index % 5,
    cornerRadiusTopRight: (index + 1) % 5,
    cornerRadiusBottomRight: (index + 2) % 5,
    cornerRadiusBottomLeft: (index + 3) % 5
  };
}

function numericScale(id, index, { horizon = false, measured = false } = {}) {
  if (horizon) {
    return {
      id, type: "linear", domain: [0, 1], range: "auto",
      clamp: index % 2 === 0, reverse: index % 3 === 0
    };
  }
  if (measured) {
    return {
      id, type: "linear", domain: "auto", range: "auto", zero: true,
      nice: false, clamp: index % 2 === 0, reverse: false
    };
  }
  const type = POSITION_TYPES[index % POSITION_TYPES.length];
  return clean({
    id, type, domain: "auto", range: "auto",
    nice: index % 2 === 0,
    zero: type === "log" ? undefined : index % 3 === 0,
    clamp: index % 2 === 1,
    reverse: index % 4 === 0,
    base: type === "log" ? 2 : undefined,
    exponent: type === "pow" ? 2 : undefined,
    constant: type === "symlog" ? 1 : undefined
  });
}

function densityScale(id, index) {
  const type = ["linear", "pow", "sqrt", "symlog"][index % 4];
  return clean({
    id, type, domain: "auto", range: "auto", nice: index % 2 === 0,
    zero: true, clamp: index % 2 === 1, reverse: index % 4 === 0,
    exponent: type === "pow" ? 2 : undefined,
    constant: type === "symlog" ? 1 : undefined
  });
}

function temporalScale(id, index) {
  return {
    id, type: "time", domain: "auto", range: "auto",
    nice: index % 2 === 0, clamp: index % 2 === 1, reverse: index % 3 === 0
  };
}

function temporalField(unit) {
  if (unit === "year") return "calendarYear";
  return unit === "timestamp" ? "timeTimestamp" : "timeUnique";
}

function categoryScale(id, index, requestedType) {
  const type = requestedType ?? (index % 2 === 0 ? "band" : "point");
  return type === "band"
    ? {
        id, type, domain: "auto", range: "auto", reverse: index % 2 === 1,
        paddingInner: 0.16, paddingOuter: 0.08, align: [0, 0.5, 1][index % 3]
      }
    : {
        id, type, domain: "auto", range: "auto", reverse: index % 2 === 1,
        padding: 0.24, align: [0, 0.5, 1][index % 3]
      };
}

function pieCategoryScale(id, index) {
  return {
    id, type: "band", domain: "auto", range: "auto",
    reverse: index % 2 === 1
  };
}

function thetaChannel(id, index) {
  const type = THETA_TYPES[index % THETA_TYPES.length];
  if (type === "time") {
    const temporalUnit = TEMPORAL_UNITS[Math.floor(index / THETA_TYPES.length) % 3];
    return {
      field: temporalField(temporalUnit), fieldType: "temporal", temporalUnit,
      scale: temporalScale(id, index)
    };
  }
  if (type === "band" || type === "point") {
    return {
      field: "bucket", fieldType: index % 2 === 0 ? "nominal" : "ordinal",
      scale: categoryScale(id, index, type)
    };
  }
  return {
    field: "positiveX", fieldType: "quantitative",
    scale: {
      id, type: "linear", domain: "auto", range: "auto",
      nice: index % 2 === 0, zero: index % 3 === 0,
      clamp: index % 2 === 1, reverse: index % 4 === 0
    }
  };
}

function radiusChannel(id, index) {
  return {
    field: "positiveY", fieldType: "quantitative", scale: numericScale(id, index)
  };
}

function measureChannel(id, index, { temporal = false, temporalUnit: requestedTemporalUnit } = {}) {
  if (temporal) {
    const temporalUnit = requestedTemporalUnit ?? TEMPORAL_UNITS[index % TEMPORAL_UNITS.length];
    return {
      field: temporalField(temporalUnit), fieldType: "temporal", temporalUnit,
      scale: temporalScale(id, index)
    };
  }
  return {
    field: index % 2 === 0 ? "positiveX" : "positiveY",
    fieldType: "quantitative",
    scale: numericScale(id, index)
  };
}

function areaMeasureChannel(id, index) {
  return {
    field: index % 2 === 0 ? "positiveX" : "positiveY",
    scale: numericScale(id, index)
  };
}

function areaBaseline(index) {
  return POSITION_TYPES[index % POSITION_TYPES.length] === "log" ? 1 : 0;
}

function colorScale(id, index, categorical = false) {
  if (index === 34 || index === 35) return { id, type: categorical ? "ordinal" : "sequential",
    domain: "auto", range: { palette: index === 34 ? "viridis" : "magma" } };
  if (categorical || index < 8) {
    if ([7,16,25].includes(index)) return {id,type:"ordinal",domain:"auto",range:realisticPaletteRange(Math.floor(index/9))};
    if (index === 4) return { id, type: "ordinal", domain: "auto",
      range: { palette: { name: "viridis", count: 6, extent: [0.08, 0.92] } } };
    const palette = PALETTES[index % PALETTES.length];
    if (index % 3 === 0) return { id, type: "ordinal", domain: "auto", range: "auto" };
    if (index % 3 === 1) return { id, type: "ordinal", domain: "auto", palette };
    return { id, type: "ordinal", domain: "auto" };
  }
  if (index < 16) {
    const scale = {
      id, type: "sequential", domain: "auto", range: "auto", midpoint: "auto",
      interpolate: INTERPOLATIONS[index % INTERPOLATIONS.length],
      clamp: index % 2 === 0, reverse: index % 3 === 0, unknown: "#94a3b8"
    };
    if (index % 2 === 1) {
      delete scale.range;
      scale.palette = { name: "magma", extent: [0.1, 0.9] };
    }
    return scale;
  }
  if (index === 16) {
    return {
      id, type: "log", domain: "auto", range: "auto", base: 10,
      interpolate: "hcl", clamp: true, reverse: false, unknown: "#94a3b8"
    };
  }
  if (index === 19) {
    return { id, type: "sqrt", domain: "auto",
      range: { palette: { name: "viridis", count: 6, extent: [0.08, 0.92] } },
      interpolate: "lab", clamp: true, reverse: false, unknown: "#94a3b8" };
  }
  if (index === 20) {
    return {
      id, type: "symlog", domain: "auto", range: "auto", constant: 1,
      interpolate: "hcl-long", clamp: true, reverse: true, unknown: "#94a3b8"
    };
  }
  const type = ["quantize", "quantile", "threshold"][index % 3];
  const scale = clean({
    id, type,
    domain: type === "threshold" ? [2, 4, 8] : "auto",
    range: index % 2 === 0 ? "auto" : undefined,
    palette: index % 2 === 1
      ? { name: ["blues", "reds", "greens"][index % 3], count: type === "threshold" ? 4 : 5 }
      : undefined,
    clamp: type === "quantize" ? true : undefined,
    reverse: index % 2 === 0,
    unknown: "#94a3b8"
  });
  return scale;
}

function colorChannel(id, index, { categorical = false, layout = false, temporal = false } = {}) {
  const temporalUnit = temporal ? TEMPORAL_UNITS[[12, 13, 15].indexOf(index)] : undefined;
  const scale = colorScale(id, index, categorical);
  if (temporal && index === 12) {
    delete scale.range;
    delete scale.palette;
  }
  if (temporal && index === 12) scale.interpolate = "lab";
  if (temporal && index === 13) scale.interpolate = "cubehelix";
  Object.assign(scale, realisticColorControls(scale.interpolate, index));
  return {
    field: temporal ? temporalField(temporalUnit) : categorical || index < 8 ? "group" : "positiveY",
    fieldType: temporal ? "temporal" : categorical || index < 8
      ? index % 2 === 0 ? "nominal" : "ordinal"
      : "quantitative",
    ...(temporal ? { temporalUnit } : {}),
    scale,
    ...(layout ? { layout: "overlay" } : {}),
    ...(temporal && index === 12
      ? { palette: { name: "viridis", extent: [0.08, 0.92] } }
      : index < 34 && (categorical || index < 8) && index % 3 === 2
      ? { palette: PALETTES[index % PALETTES.length] }
      : {})
  };
}

function sizeChannel(id, index) {
  if (index === 22 || index === 23) {
    return {
      field: index === 22 ? "group" : "bucket",
      fieldType: index === 22 ? "nominal" : "ordinal",
      scale: {
        id, type: "ordinal", domain: "auto", range: [4, 16, 36],
        reverse: index === 23, unknown: 4
      }
    };
  }
  const type = [
    "linear", "log", "pow", "sqrt", "quantize", "quantile", "threshold"
  ][index % 7];
  const common = { id, type, unknown: 4, reverse: index % 3 === 0 };
  let scale;
  if (type === "quantize" || type === "quantile") {
    scale = { ...common, domain: "auto", range: [4, 16, 36] };
  } else if (type === "threshold") {
    scale = { ...common, domain: [12, 36], range: [4, 16, 36] };
  } else {
    scale = {
      ...common,
      domain: "auto",
      range: "auto",
      clamp: index % 2 === 0,
      ...(type === "log" ? { base: 2 } : {}),
      ...(type === "pow" ? { exponent: 2 } : {})
    };
  }
  return {
    field: "size", fieldType: "quantitative",
    scale
  };
}

function shapeChannel(id, index) {
  return {
    field: "group", fieldType: "nominal",
    scale: {
      id, type: "ordinal", domain: "auto", range: "auto",
      unknown: POINT_SHAPES[index % POINT_SHAPES.length]
    }
  };
}

function horizonPalette(index, bands, negative = false) {
  const name = negative ? "reds" : "blues";
  if (index % 3 === 0) {
    return index % 6 === 0 ? name : negative ? "magma" : "viridis";
  }
  if (index % 3 === 1) return { name, count: bands };
  return { name: negative ? "magma" : "viridis", extent: [0.08, 0.92] };
}

function gradientPaint(index = 0) {
  return {
    type: "linear-gradient",
    from: { x: 0, y: 1 }, to: { x: index % 2, y: 0 },
    stops: [{ offset: 0, color: "#eff6ff" }, { offset: 1, color: "#2563eb" }]
  };
}

function paintWitness(index) {
  const styles = ["solid", "diagonal", "antidiagonal", "horizontal", "vertical", "cross", "dots"];
  if (index < styles.length) return { type: "pattern", style: styles[index],
    pitch: 64, strokeWidth: 8, phase: [4, 12], foreground: "#2563eb", background: "#dbeafe",
    coordinateSpace: index % 2 ? "object" : "plot" };
  if (index === styles.length) return { type: "radial-gradient", center: { x: 0.5, y: 0.5 },
    focal: { x: 0.4, y: 0.5 }, radius: 0.7,
    stops: [{ offset: 0, color: "#93c5fd" }, { offset: 1, color: "#2563eb" }] };
  return gradientPaint(index);
}

function labelStyle(index) {
  return {
    offset: 10,
    align: ["left", "center", "right"][index % 3],
    alongOffset: index % 2 === 0 ? 1 : -1,
    colorMap: index % 2 === 0 ? "auto" : [{ value: 1, color: "#1d4ed8" }],
    labelMap: "auto",
    flush: index % 2 === 0,
    format: "auto",
    color: "#334155",
    fontSize: 11,
    fontFamily: "sans-serif",
    fontWeight: index % 2 === 0 ? 500 : "bold",
    rotation: { value: 0, unit: index % 2 === 0 ? "degrees" : "radians" },
    maxWidth: index % 3 === 0 ? false : 160,
    ...(index % 3 === 0 ? {} : { wrap: index % 2 === 0 ? "word" : "character", lineHeight: 16 }),
    overlap: index % 2 === 0 ? "allow" : "error"
  };
}

function axisTitle(text, index, radial = false) {
  return {
    text,
    at: ["start", "center", "end"][index % 3],
    offset: 160,
    alongOffset: index % 2 ? -2 : 2,
    align: ["left", "center", "right"][index % 3],
    baseline: ["top", "hanging", "middle", "alphabetic", "ideographic", "bottom"][index % 6],
    rotation: { value: 0, unit: index % 2 === 0 ? "degrees" : "radians" },
    color: "#0f172a",
    fontSize: 13,
    fontFamily: "sans-serif",
    fontWeight: 700,
    ...(radial ? { position: index % 2 === 0 ? "inside" : "outside" } : {})
  };
}

function polarTitle(text, index, radial = false) {
  return {
    text,
    offset: 54,
    align: ["left", "center", "right"][index % 3],
    color: "#0f172a",
    fontSize: 13,
    fontFamily: "sans-serif",
    fontWeight: 700,
    ...(radial ? { position: index % 2 === 0 ? "inside" : "outside" } : {})
  };
}

function ticksAndLabels(index, { polar = false } = {}) {
  return {
    count: 2,
    ticks: { length: 7, color: "#64748b", lineWidth: 1,
      ...(polar ? {} : { alongOffset: index % 2 === 0 ? 1 : -1,
        strokeDash: [2, 2], strokeDashMap: index % 2 ? "auto" : [{ value: 0, strokeDash: [] }] }) },
    labels: polar
      ? {
          offset: 10, format: "auto", color: "#334155",
          align: ["left", "center", "right"][index % 3],
          fontSize: 11, fontFamily: "sans-serif", fontWeight: 500
        }
      : labelStyle(index)
  };
}

function polarTicksAndLabels(index, discrete) {
  const options = ticksAndLabels(index, { polar: true });
  if (!discrete) {
    return {
      ...options,
      labels: { ...options.labels, format: index % 4 === 0 ? ".1f" : "auto" }
    };
  }
  const { count, ...rest } = options;
  return {
    ...rest,
    values: [1, 2, 3],
    labels: { ...rest.labels, labelMap: "auto" }
  };
}

function cartesianTicksAndLabels(index, discrete, format = "auto") {
  const options = ticksAndLabels(index);
  if (!discrete) {
    return {
      ...options,
      labels: { ...options.labels, format }
    };
  }
  const { count, ...rest } = options;
  return { ...rest, values: [1, 2, 3] };
}

function ticksAndLabelsWithValues(index, values, polar = false, format = "auto") {
  const { count, ...rest } = ticksAndLabels(index, { polar });
  return {
    ...rest,
    values,
    labels: { ...rest.labels, format }
  };
}

function axis(scaleId, coordinate, index, channel, discrete = false, values, format = "auto") {
  const position = channel === "x"
    ? (index % 2 === 0 ? "bottom" : "top")
    : index % 8 === 0 ? "right" : "left";
  const ticksAndLabels = index % 13 === 0
    ? false
    : values === undefined
      ? cartesianTicksAndLabels(index, discrete, format)
      : ticksAndLabelsWithValues(index, values, false, format);
  if (discrete && ticksAndLabels !== false) {
    ticksAndLabels.labels = { ...ticksAndLabels.labels, labelMap: "auto" };
  }
  return {
    id: channel,
    offset: 4,
    scale: scaleId,
    coordinate,
    position,
    line: index % 11 === 0 ? false : { color: "#475569", lineWidth: 1.2 },
    ticksAndLabels,
    title: index % 17 === 0 ? false : axisTitle(`${channel.toUpperCase()} value`, index)
  };
}

function legendSymbol(index, kind) {
  switch (index % 5) {
    case 0: return "auto";
    case 1:
      if (kind === "filled") {
        return { width: 18, height: 12, stroke: "#ffffff", strokeWidth: 0.8 };
      }
      if (kind === "path") return { length: 28, lineWidth: 2.2 };
      return { layers: [
        { type: "point", size: 6, fill: "#2563eb", stroke: "#ffffff", strokeWidth: 0.8 }
      ] };
    case 2: return { layers: [
      { type: "line", length: 28, lineWidth: 2.2 }
    ] };
    case 3: return { layers: [
      { type: "point", size: 6, fill: "#2563eb", stroke: "#ffffff", strokeWidth: 0.8 }
    ] };
    default:
      return { layers: [
        { type: "line", length: 24, lineWidth: 2 },
        { type: "point", shape: "circle", size: 5, fill: "#2563eb", stroke: "#ffffff", strokeWidth: 0.7 },
        { type: "swatch", width: 16, height: 11, stroke: "#ffffff", strokeWidth: 0.7 }
      ] };
  }
}

function baseLegend(target, index, {
  orderChannel, orderValues, continuous = false, kind = "filled", temporal = false,
  sampledValues
} = {}) {
  const legacy = index === 14;
  const position = legacy
    ? "bottom"
    : index === 23
      ? "bottom"
    : index % 20 === 5
      ? "left"
      : index % 20 === 10
        ? "top"
        : index % 20 === 15 ? "bottom" : "right";
  const side = position === "right" || position === "left";
  if (index >= 24 && index <= 27 && !continuous && sampledValues === undefined) {
    return {
      target,
      channels: ["color"],
      position: ["top-left", "top-right", "bottom-left", "bottom-right"][index - 24],
      overflow: { maxItems: 3, summary: "ellipsis-count", ...(index === 24 ? {summarySymbol:"first-hidden"} : {}) },
      title: "Source group",
      symbol: index === 24 ? {layers:[{type:"line",length:24,lineWidth:2}]} : legendSymbol(index, kind),
      labels: { format: "auto" }
    };
  }
  if (index === 28 && !continuous && sampledValues === undefined) {
    return {
      target, channels: ["color"], position: "bottom", overflow: false,
      title: false, symbol: legendSymbol(index, kind), labels: { format: "auto" }
    };
  }
  if (sampledValues !== undefined) {
    return {
      target,
      channels: ["size"],
      layout: "edge",
      position,
      align: side ? "center" : "left",
      direction: side ? "vertical" : "horizontal",
      columns: side ? 1 : 3,
      offset: 28,
      titlePosition: side ? "top" : "left",
      title: "Measured size",
      values: sampledValues,
      itemGap: 20,
      labels: {
        offset: 8,
        format: ".1f",
        color: "#334155",
        fontSize: 11,
        fontFamily: "sans-serif",
        fontWeight: 500
      },
      titleStyle: {
        color: "#0f172a", fontSize: 12, fontFamily: "sans-serif", fontWeight: 700
      },
      border: { color: "#cbd5e1", lineWidth: 1, padding: 8, background: "#ffffff" }
    };
  }
  if (continuous === "interval") {
    return {
      target,
      channels: ["color"],
      layout: "edge",
      position,
      align: side ? "center" : "left",
      direction: side ? "vertical" : "horizontal",
      columns: side ? 1 : 3,
      offset: 28,
      titlePosition: side ? "top" : "left",
      title: "Measured intervals",
      symbol: { width: 18, height: 12, stroke: "#ffffff", strokeWidth: 0.8 },
      itemGap: 20,
      labels: {
        offset: 8, format: temporal ? (index % 2 === 0 ? "%Y" : "%Y-%m") : FORMATS[index % FORMATS.length], color: "#334155",
        fontSize: 11, fontFamily: "sans-serif", fontWeight: 500
      },
      titleStyle: {
        color: "#0f172a", fontSize: 12, fontFamily: "sans-serif", fontWeight: 700
      },
      border: index % 2 === 0 ? false : true
    };
  }
  if (continuous === "gradient") {
    return {
      target,
      channels: ["color"],
      position,
      align: side ? "center" : ["left", "center", "right"][index % 3],
      offset: 28,
      titlePosition: "top",
      title: "Measured color",
      count: 5,
      gradient: { length: 140, thickness: 14 },
      labels: {
        offset: 8, format: temporal ? (index % 2 === 0 ? "%Y" : "%Y-%m") : FORMATS[index % FORMATS.length], color: "#334155",
        fontSize: 11, fontFamily: "sans-serif", fontWeight: 500
      },
      titleStyle: {
        color: "#0f172a", fontSize: 12, fontFamily: "sans-serif", fontWeight: 700
      },
      border: index % 3 === 0
        ? true
        : index % 3 === 1
          ? false
          : { color: "#cbd5e1", lineWidth: 1, padding: 8, background: "#ffffff" }
    };
  }
  const order = orderChannel !== undefined && index % 3 === 2
    ? { channel: orderChannel }
    : orderValues !== undefined && index % 2 === 1
      ? { values: orderValues }
      : "scale";
  if (legacy) {
    return {
      target,
      channels: ["color"],
      layout: "legacy-bottom",
      order,
      position: "bottom",
      align: ["left", "center", "right"][index % 3],
      title: "Source group",
      symbol: legendSymbol(index, kind),
      itemGap: 20,
      labels: {
        offset: 8, format: "auto", color: "#334155", fontSize: 11,
        fontFamily: "sans-serif", fontWeight: 500
      },
      titleStyle: {
        color: "#0f172a", fontSize: 12, fontFamily: "sans-serif", fontWeight: 700
      },
      border: index % 3 === 0
        ? true
        : index % 3 === 1
          ? false
          : { color: "#cbd5e1", lineWidth: 1, padding: 8, background: "#ffffff" }
    };
  }
  return {
    target,
    channels: ["color"],
    layout: "edge",
    order,
    position,
    align: side ? "center" : index % 20 === 10 ? "right" : "left",
    direction: side ? "vertical" : index % 2 === 0 ? "horizontal" : "vertical",
    columns: side ? 1 : 3,
    offset: 28,
    titlePosition: side ? "top" : index % 2 === 0 ? "top" : "left",
    title: "Source group",
    symbol: legendSymbol(index, kind),
    itemGap: 20,
    labels: {
      offset: 8, format: "auto",
      color: "#334155", fontSize: 11, fontFamily: "sans-serif", fontWeight: 500
    },
    titleStyle: {
      color: "#0f172a", fontSize: 12, fontFamily: "sans-serif", fontWeight: 700
    },
    border: index % 3 === 0
      ? true
      : index % 3 === 1
        ? false
        : { color: "#cbd5e1", lineWidth: 1, padding: 8, background: "#ffffff" }
  };
}

function legend(target, index, options = {}) {
  const result = baseLegend(target, index, options);
  result.combine = "separate";
  if (result.layout !== "legacy-bottom" && index !== 28) result.alongOffset = index % 2 ? -3 : 3;
  if (result.labels && options.continuous !== "gradient") result.labels.align = ["left", "center", "right"][index % 3];
  if (result.border && typeof result.border === "object") result.border.strokeDash = [4,2,6,1];
  if (index !== 14) {
    result.blockLayout = ["row", "column", "wrap"][index % 3];
  }
  if (index === 28) {
    delete result.position;
    delete result.align;
    delete result.offset;
    result.at = { x: 24, y: 24 };
  }
  if (result.titleStyle !== undefined && result.titlePosition !== "left") {
    result.titleStyle.align = ["left", "center", "right"][index % 3];
  }
  if (options.continuous === "gradient" && options.sampledValues === undefined) {
    result.representation = index === 16 ? "symbols" : "gradient";
    if (result.representation === "symbols") {
      delete result.gradient;
      result.symbol = { type: "point", radius: 5 };
    } else { result.gradient.opacity = 0.7; result.titlePosition = "bottom"; }
  }
  if (result.symbol?.layers?.some(layer => layer.type === "point")) {
    result.clipHeight=8;
    result.symbol={layers:result.symbol.layers.map(layer=>({...layer,opacity:[0,0.7,1][index%3]}))};
  }
  return result;
}

function cartesianGuides({
  id, coordinate, xScale, yScale, index, hasColor = true, horizon = false,
  rug = false, xDiscrete = false, yDiscrete = false, xBand = false, yBand = false, continuousColor = false,
  legendKind = "filled", legendOrderValues, legendOrderChannel,
  legendTemporal = false, legendSampleValues,
  xValues, yValues, xFormat = "auto", yFormat = "auto"
}) {
  if (index === 0) return false;
  if (index === 1) return { axes: false, grid: false, legend: false };
  if (horizon) {
    return {
      axes: index % 5 === 0 ? false : {
        coordinate: { id: coordinate, type: index % 2 === 0 ? "cartesian" : "auto" },
        x: index % 7 === 0 ? false : axis(xScale, coordinate, index, "x", false, xValues, xFormat),
        y: false
      },
      grid: index % 5 === 1 ? false : {
        horizontal: false,
        vertical: index === 9 ? false : index % 6 === 0 ? true : {
          scale: xScale, coordinate,
          ...(xValues === undefined ? { count: 4 } : { values: xValues }),
          color: "#dbeafe",
          lineWidth: 0.8, strokeDash: [2, 3], strokeDashMap: index % 2 ? "auto" : [{ value: 0, strokeDash: [] }], alongOffset: 1, zIndex: -1
        }
      },
      legend: false
    };
  }
  return {
    axes: index % 5 === 0 ? false : {
      coordinate: { id: coordinate, type: index % 2 === 0 ? "cartesian" : "auto" },
      x: index % 7 === 0 ? false : axis(xScale, coordinate, index, "x", xDiscrete, xValues, xFormat),
      y: index % 7 === 1 ? false : axis(yScale, coordinate, index + 1, "y", yDiscrete, yValues, yFormat)
    },
    grid: index % 5 === 1 && !xBand && !yBand ? false : {
      vertical: index === 8 ? false : xBand ? {
        scale: xScale, coordinate,
        bandPosition: Math.floor(index / 8) % 2 === 0 ? "boundary" : "center",
        alongOffset: 0, zIndex: -1, color: "#dbeafe", lineWidth: 0.8, strokeDash: [2, 3], strokeDashMap: index % 2 ? "auto" : [{ value: 0, strokeDash: [] }]
      } : xDiscrete || index === 8 ? false : index === 4 || xValues === undefined && index % 6 === 0 ? true : {
        scale: xScale, coordinate,
        ...(xValues === undefined ? { count: 4 } : { values: xValues }),
        color: "#dbeafe",
        lineWidth: 0.8, strokeDash: [2, 3], strokeDashMap: index % 2 ? "auto" : [{ value: 0, strokeDash: [] }], alongOffset: 1, zIndex: -1
      },
      horizontal: index === 9 ? false : yBand ? {
        scale: yScale, coordinate,
        bandPosition: Math.floor(index / 8) % 2 === 0 ? "boundary" : "center",
        alongOffset: 0, zIndex: 1, color: "#e2e8f0", lineWidth: 0.8, strokeDash: [3, 2], strokeDashMap: index % 2 ? "auto" : [{ value: 0, strokeDash: [] }]
      } : yDiscrete || index === 9 ? false : yValues === undefined && index % 6 === 1 ? true : {
        scale: yScale, coordinate,
        ...(yValues === undefined ? { count: 4 } : { values: yValues }),
        color: "#e2e8f0",
        lineWidth: 0.8, strokeDash: [3, 2], strokeDashMap: index % 2 ? "auto" : [{ value: 0, strokeDash: [] }], alongOffset: -1, zIndex: 1
      }
    },
    legend: rug || !hasColor || index >= 29 || index % 5 === 2 && index !== 27
      ? false
      : legend(id, index, {
          continuous: continuousColor,
          kind: legendKind,
          orderValues: legendOrderValues,
          orderChannel: legendOrderChannel,
          temporal: legendTemporal,
          sampledValues: legendSampleValues
        })
  };
}

function polarAxis(scaleId, coordinate, index, radial = false, discrete = false, values) {
  const temporalTheta = !radial && !discrete &&
    THETA_TYPES[index % THETA_TYPES.length] === "time";
  return {
    scale: scaleId,
    coordinate,
    ...(radial ? { angle: index % 2 === 0 ? 0 : 45 } : {}),
    line: index % 11 === 0 ? false : { color: "#475569", lineWidth: 1.2 },
    ticksAndLabels: index % 13 === 0 || temporalTheta
      ? false
      : radial
        ? index % 4 === 0
          ? ticksAndLabelsWithValues(index, values, true, ".1f")
          : { ...polarTicksAndLabels(index, false), count: 2 }
        : polarTicksAndLabels(index, discrete),
    title: index % 17 === 0 ? false : polarTitle(radial ? "Radius" : "Angle", index, radial)
  };
}

function polarGuides({
  id, coordinate, thetaScale, radiusScale, index, hasColor = true,
  discreteTheta: requestedDiscreteTheta, continuousColor = false,
  legendKind = "filled", legendOrderChannel, legendOrderValues,
  legendTemporal = false, legendSampleValues, radiusValues
}) {
  if (index === 0) return false;
  if (index === 1) return { axes: false, grid: false, legend: false };
  const discreteTheta = requestedDiscreteTheta ??
    ["band", "point"].includes(THETA_TYPES[index % THETA_TYPES.length]);
  const guides = {
    axes: index % 5 === 0 ? false : {
      coordinate: { id: coordinate, type: index % 2 === 0 ? "polar" : "auto" },
      theta: index % 7 === 0 ? false : polarAxis(thetaScale, coordinate, index, false, discreteTheta),
      radius: index % 7 === 1
        ? false
        : polarAxis(radiusScale, coordinate, index + 1, true, false, radiusValues)
    },
    grid: index % 5 === 1 ? false : {
      theta: index === 8 ? false : index % 6 === 0 ? true : {
        scale: thetaScale, coordinate,
        ...(discreteTheta ? { values: [1, 2, 3] } : { count: 4 }),
        color: "#dbeafe",
        lineWidth: 0.8, strokeDash: [2, 3]
      },
      radial: index === 9 ? false : index % 6 === 1 ? true : {
        scale: radiusScale, coordinate,
        ...(index % 4 === 0 ? { values: radiusValues } : { count: 4 }),
        color: "#e2e8f0",
        lineWidth: 0.8, strokeDash: [3, 2]
      }
    },
    legend: !hasColor || index >= 29 || index % 5 === 2 && index !== 27
      ? false
      : legend(id, index, {
          orderChannel: legendOrderChannel,
          orderValues: legendOrderValues,
          continuous: continuousColor,
          kind: legendKind,
          temporal: legendTemporal,
          sampledValues: legendSampleValues
        })
  };
  // Keep bottom legends below the theta-axis text on every Polar facade.
  if (guides.legend?.position === "bottom" && guides.legend.layout === "edge") guides.legend.offset = 80;
  return guides;
}

function rugGuides({ coordinate, scale, horizontal, index, edge, values, format }) {
  if (index === 0) return false;
  if (index === 1) return { axes: false, grid: false, legend: false };
  return {
    axes: index % 5 === 0 ? false : {
      coordinate: { id: coordinate, type: index % 2 === 0 ? "cartesian" : "auto" },
      x: horizontal ? { ...axis(scale, coordinate, index, "x", false, values, format), position: edge } : false,
      y: horizontal ? false : { ...axis(scale, coordinate, index, "y", false, values, format), position: edge }
    },
    grid: index % 5 === 1 ? false : {
      vertical: horizontal ? index === 2 ? true : {
        scale, coordinate, ...(values === undefined ? { count: 4 } : { values }), color: "#dbeafe",
        lineWidth: 0.8, strokeDash: [2, 3], strokeDashMap: Math.floor(index / 2) % 2 ? "auto" : [{ value: 0, strokeDash: [] }], alongOffset: 1, zIndex: -1
      } : false,
      horizontal: horizontal ? false : index === 3 ? true : {
        scale, coordinate, ...(values === undefined ? { count: 4 } : { values }), color: "#e2e8f0",
        lineWidth: 0.8, strokeDash: [3, 2], strokeDashMap: Math.floor(index / 2) % 2 ? "auto" : [{ value: 0, strokeDash: [] }], alongOffset: -1, zIndex: 1
      }
    },
    legend: false
  };
}

function pieGuides(id, index, hasColor) {
  if (index === 0) return false;
  return {
    axes: false,
    grid: false,
    legend: !hasColor
      ? false
      : legend(id, index, {
          orderChannel: index % 3 === 2 ? "theta" : undefined,
          orderValues: [1, 2, 3]
        })
  };
}

function removeWitness(program, id) {
  return program.removeMark({ target: id });
}

function categoryValues(program, data, field) {
  const rows = program.semanticSpec.datasets.find(dataset => dataset.id === data)?.values ?? [];
  return [...new Set(rows.map(row => row[field]))];
}

function numericFieldValue(program, data, field) {
  const rows = program.semanticSpec.datasets.find(dataset => dataset.id === data)?.values ?? [];
  return rows.map(row => row[field]).find(Number.isFinite);
}

function numericFieldExtent(program, data, field) {
  const rows = program.semanticSpec.datasets.find(dataset => dataset.id === data)?.values ?? [];
  const values = rows.map(row => row[field]).filter(value => Number.isFinite(value) && value > 0);
  const low = Math.min(...values);
  const high = Math.max(...values);
  return low === high ? [low, low + 1] : [low, high];
}

function horizonMagnitudeExtent(program, data, field, baseline) {
  const rows = program.semanticSpec.datasets.find(dataset => dataset.id === data)?.values ?? [];
  let extent = 0;
  for (const row of rows) {
    const value = row[field];
    if (Number.isFinite(value)) extent = Math.max(extent, Math.abs(value - baseline));
  }
  return extent > 0 ? extent : 1;
}

function numericLegendValues(program, data, field) {
  const [low, high] = numericFieldExtent(program, data, field);
  return [low, low + (high - low) / 2, high];
}

function everyGroupVaries(program, data, groupField, valueField) {
  const rows = program.semanticSpec.datasets.find(dataset => dataset.id === data)?.values ?? [];
  const groups = new Map();
  for (const row of rows) {
    if (!Number.isFinite(row[valueField])) continue;
    const values = groups.get(row[groupField]) ?? [];
    values.push(row[valueField]);
    groups.set(row[groupField], values);
  }
  return groups.size > 0 && [...groups.values()].every(values =>
    values.length > 1 && new Set(values).size > 1
  );
}

function fieldValue(program, data, field) {
  const rows = program.semanticSpec.datasets.find(dataset => dataset.id === data)?.values ?? [];
  return rows.find(row => row[field] !== undefined)?.[field];
}

function radialAggregateValue(program, weighted) {
  const rows = program.semanticSpec.datasets.find(dataset => dataset.id === "analysisRows")?.values ?? [];
  const bucket = rows[0]?.bucket;
  const group = rows.filter(row => row.bucket === bucket);
  return weighted
    ? group.reduce((sum, row) => sum + row.positiveY, 0)
    : group.length;
}

function radialAggregateMaximum(program, weighted) {
  const rows = program.semanticSpec.datasets.find(dataset => dataset.id === "analysisRows")?.values ?? [];
  const aggregates = new Map();
  for (const row of rows) {
    const value = weighted ? row.positiveY : 1;
    if (!Number.isFinite(value)) continue;
    aggregates.set(row.bucket, (aggregates.get(row.bucket) ?? 0) + value);
  }
  return Math.max(1, ...aggregates.values());
}

function appendPolarScatter(program, index) {
  const suffix = `matrix-polar-scatter-${index}`;
  const hasColor = index % 11 !== 0;
  const hasSize = index % 6 !== 0;
  const options = {
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    theta: thetaChannel(`${suffix}-theta`, index),
    radius: radiusChannel(`${suffix}-radius`, index),
    ...(hasColor ? {
      color: index === 14 || index >= 24 && index <= 28
        ? {
            ...colorChannel(`${suffix}-color`, index, { categorical: true }),
            field: "bucket", fieldType: "ordinal",
            ...(index === 14 ? { palette: "tableau10" } : {})
          }
        : colorChannel(`${suffix}-color`, index, { temporal: [12, 13, 15].includes(index) })
    } : {}),
    ...(hasSize ? { size: sizeChannel(`${suffix}-size`, index) } : {}),
    shape: shapeChannel(`${suffix}-shape`, index),
    point: {
      ...strokeDetails(index),
      ...(hasSize ? {} : { radius: 3 + index % 3 }),
      shape: POINT_SHAPES[index % POINT_SHAPES.length],
      ...(hasColor ? {} : { fill: "#2563eb" }),
      opacity: 0.55 + index / 100,
      stroke: index % 2 === 0 ? false : "#ffffff",
      ...(index % 2 === 0 ? {} : { strokeWidth: 0.8 })
    }
  };
  options.guides = polarGuides({
    id: suffix, coordinate: `${suffix}-coordinate`,
    thetaScale: `${suffix}-theta`, radiusScale: `${suffix}-radius`, index, hasColor,
    continuousColor: hasColor && [16, 19, 20].includes(index)
      ? "gradient"
      : hasColor && index !== 14 && !(index >= 24 && index <= 28) && index >= 16
      ? "interval"
      : hasColor && index !== 14 && !(index >= 24 && index <= 28) && index >= 8
        ? "gradient"
        : false,
    legendKind: "point",
    legendTemporal: [12, 13, 15].includes(index),
    legendOrderChannel: index === 14 ? "theta" : undefined,
    legendOrderValues: categoryValues(
      program,
      "analysisRows",
      index === 14 ? "bucket" : "group"
    ),
    legendSampleValues: hasSize && index === 3
      ? numericLegendValues(program, "analysisRows", "size")
      : undefined,
    radiusValues: [numericFieldValue(program, "analysisRows", "positiveY")]
  });
  return removeWitness(program.createPolarScatterPlot(currentFacadeOptionWitnesses(options,{action:"createPolarScatterPlot",index,program:program})), suffix);
}

function appendPolarLine(program, index) {
  const suffix = `matrix-polar-line-${index}`;
  const hasColor = index % 11 !== 0;
  const options = {
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    theta: thetaChannel(`${suffix}-theta`, index),
    radius: radiusChannel(`${suffix}-radius`, index),
    groupBy: index === 14 || index % 2 === 1 ? ["group", "bucket"] : "group",
    ...(hasColor ? {
      color: {
        ...colorChannel(`${suffix}-color`, index, { categorical: true }),
        ...(index === 14 ? { field: "bucket", fieldType: "ordinal" } : {})
      }
    } : {}),
    strokeDash: index % 5 === 4
      ? { field: "group", fieldType: "nominal", scale: { id: `${suffix}-dash`, type: "ordinal", domain: "auto", range: "auto" } }
      : { value: DASHES[index % DASHES.length] },
    line: {
      ...strokeDetails(index),
      strokeWidth: 1.5 + index % 3 * 0.25,
      curve: "linear",
      ...(hasColor ? {} : { stroke: "#475569" }),
      opacity: 0.5 + index / 100,
      closed: index % 2 === 0
    }
  };
  options.guides = polarGuides({
    id: suffix, coordinate: `${suffix}-coordinate`,
    thetaScale: `${suffix}-theta`, radiusScale: `${suffix}-radius`, index, hasColor,
    legendKind: "path",
    legendOrderChannel: index === 14 ? "theta" : undefined,
    legendOrderValues: categoryValues(
      program,
      "analysisRows",
      index === 14 ? "bucket" : "group"
    ),
    radiusValues: [numericFieldValue(program, "analysisRows", "positiveY")]
  });
  return removeWitness(program.createPolarLinePlot(currentFacadeOptionWitnesses(options,{action:"createPolarLinePlot",index,program:program})), suffix);
}

function appendRadar(program, index) {
  const suffix = `matrix-radar-${index}`;
  const source = `${suffix}-data`;
  const long = ![3, 7, 11, 19].includes(index);
  const hasColor = index % 11 !== 0;
  const aggregates = [
    { op: "mean", field: "positiveX", as: "positiveX" },
    { op: "mean", field: "positiveY", as: "positiveY" },
    { op: "mean", field: "size", as: "size" }
  ];
  const next = long
    ? program.createSummaryData({
        id: `${source}-summary`,
        source: "analysisRows",
        groupBy: "bucket",
        aggregates
      }).createComputedData({
        id: source,
        source: `${source}-summary`,
        as: "group",
        expression: { constant: "All observations" }
      })
    : program.createSummaryData({
        id: source,
        source: "analysisRows",
        groupBy: "group",
        aggregates
      });
  const options = {
    id: suffix,
    data: source,
    coordinate: `${suffix}-coordinate`,
    groupBy: index % 2 === 0 ? "group" : ["group"],
    // The axes listed, or sorted by a direction word.
    order: !long ? ["positiveX", "positiveY", "size"]
      : index % 6 === 1 ? "ascending" : index % 6 === 5 ? "descending" : [1, 2, 3],
    ...(hasColor ? { color: colorChannel(`${suffix}-color`, index, { categorical: true }) } : {}),
    strokeDash: index % 5 === 4
      ? { field: "group", fieldType: "nominal", scale: { id: `${suffix}-dash`, type: "ordinal", domain: "auto", range: "auto" } }
      : { value: DASHES[index % DASHES.length] },
    line: {
      ...strokeDetails(index),
      strokeWidth: 1.5, curve: "linear",
      ...(hasColor ? {} : { stroke: "#475569" }), opacity: 0.58, closed: true
    },
    ...(long
      ? {
          category: {
            field: "bucket", fieldType: index % 2 === 0 ? "nominal" : "ordinal",
            scale: categoryScale(`${suffix}-theta`, index)
          },
          value: radiusChannel(`${suffix}-radius`, index)
        }
      : {
          wide: {
            fields: ["positiveX", "positiveY", "size"],
            summary: index === 11 ? false : index === 7 ? "median" : "mean",
            normalize: index === 7 || index === 19 ? "minmax" : false,
            as: { key: "radarMeasure", value: "radarValue" }
          }
        })
  };
  // Summary witnesses operate on the original repeated groups, not an already
  // aggregated mean table. The explicit false case retains one row per group.
  if (options.wide?.summary) options.data = "analysisRows";
  options.guides = long ? polarGuides({
    id: suffix, coordinate: `${suffix}-coordinate`,
    thetaScale: `${suffix}-theta`, radiusScale: `${suffix}-radius`, index, hasColor,
    discreteTheta: true,
    legendKind: "path",
    legendOrderValues: categoryValues(next, source, "group"),
    radiusValues: [numericFieldValue(next, source, "positiveY")]
  }) : false;
  let removed = removeWitness(next.createRadarPlot(currentFacadeOptionWitnesses(options,{action:"createRadarPlot",index,program:next})), suffix);
  if (!long) {
    // Wide Radar owns default position scales; release these between profiles
    // so raw and normalized domains cannot borrow an earlier witness's scale.
    for (const id of ["theta", "radius"]) {
      if (!next.semanticSpec.scales.some(scale => scale.id === id)) removed = removed.removeScale({ id });
    }
  }
  return removed;
}

function appendRug(program, index) {
  const suffix = `matrix-rug-${index}`;
  const horizontal = index % 2 === 0;
  const temporal = index >= 12 && index < 36;
  const temporalUnit = temporal
    ? TEMPORAL_UNITS[Math.floor((index - 12) / 2) % TEMPORAL_UNITS.length]
    : undefined;
  const measure = measureChannel(`${suffix}-${horizontal ? "x" : "y"}`, index, {
    temporal,
    temporalUnit
  });
  if (index >= 36) {
    measure.scale.type="linear";
    for(const property of ["base","exponent","constant"])delete measure.scale[property];
  }
  if (index === 12) Object.assign(measure.scale, { nice: false, clamp: true });
  if (index === 13) Object.assign(measure.scale, { nice: true, clamp: false, reverse: true });
  const edge = horizontal
    ? index % 4 === 0 ? "bottom" : "top"
    : index % 4 === 1 ? "left" : "right";
  const options = {
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    ...(horizontal
      ? { x: measure, edge }
      : { y: measure, edge }),
    tick: {
      ...strokeDetails(index),
      length: 10 + index % 4,
      stroke: "#334155",
      strokeWidth: 1 + index % 2 * 0.25,
      opacity: 0.55 + index / 100
    }
  };
  const coordinate = `${suffix}-coordinate`;
  const scale = `${suffix}-${horizontal ? "x" : "y"}`;
  const values = index === 4 || index === 7
    ? [fieldValue(program, "analysisRows", measure.field)]
    : undefined;
  options.guides = rugGuides({
    coordinate, scale, horizontal, index, edge, values,
    format: !temporal && [3, 4].includes(index) ? ".1f" : "auto"
  });
  if (options.guides !== false && options.guides.axes !== false) {
    const guide = horizontal ? options.guides.axes.x : options.guides.axes.y;
    // Orientation alternates with parity: use a separate cycle for each side.
    if (guide.title !== false) guide.title.baseline =
      ["top", "hanging", "middle", "alphabetic", "ideographic", "bottom"][Math.floor(index / 2) % 6];
    if (guide.ticksAndLabels !== false) guide.ticksAndLabels.ticks.strokeDashMap =
      Math.floor(index / 2) % 2 ? "auto" : [{ value: 0, strokeDash: [] }];
    if (index === 4 && guide.ticksAndLabels !== false) guide.ticksAndLabels.labels.flush = false;
    if (index === 3 && guide.ticksAndLabels !== false) Object.assign(guide.ticksAndLabels.labels, {
      flush: true, colorMap: "auto"
    });
    if (horizontal && index === 12) guide.ticksAndLabels = false;
    if (horizontal && index === 14) guide.title = false;
    if (horizontal && index === 18 && guide.ticksAndLabels !== false) {
      Object.assign(guide.ticksAndLabels.labels, {
        overlap: "error", wrap: "character", maxWidth: 160, lineHeight: 16
      });
    }
    if (!horizontal && index === 21 && guide.ticksAndLabels !== false) {
      Object.assign(guide.ticksAndLabels.labels, {
        overlap: "allow", wrap: "word", maxWidth: 160, lineHeight: 16
      });
    }
  }
  const stated = currentFacadeOptionWitnesses(options,{action:"createRugPlot",index,program:program});
  // A rug's title unit follows its side; these profiles state the other unit
  // of each side, long and short, after the shared profile has spoken.
  const unit = { 18: "radians", 26: "rad", 21: "degrees", 29: "deg" }[index];
  const title = stated.guides?.axes?.[horizontal ? "x" : "y"]?.title;
  if (unit !== undefined && title && typeof title === "object") title.rotation = { ...title.rotation, unit };
  return removeWitness(program.createRugPlot(stated), suffix);
}

function appendStrip(program, index) {
  const suffix = `matrix-strip-${index}`;
  const hasColor = index % 11 !== 0;
  const hasSize = index % 6 !== 0;
  const mode = [16, 17, 20, 21].includes(index) ? 2 : index % 4;
  let positions;
  let jitter;
  if (mode === 0) {
    positions = { x: measureChannel(`${suffix}-x`, index) };
    jitter = { maxOffset: { pixels: 7 + index % 3 }, seed: index, key: "id" };
  } else if (mode === 1) {
    positions = {
      x: measureChannel(`${suffix}-x`, index),
      y: { field: "bucket", fieldType: "nominal", scale: categoryScale(`${suffix}-y`, index, "band") }
    };
    jitter = { maxOffset: { band: 0.28 }, seed: `strip-${index}`, key: "id" };
  } else if (mode === 2) {
    const temporalUnit = index === 10 ? "auto" : index === 18 ? "year" : index === 22 ? "timestamp" : undefined;
    positions = {
      x: {
        field: "bucket",
        fieldType: index === 6 ? "nominal" : "ordinal",
        scale: categoryScale(`${suffix}-x`, index, index % 8 === 6 ? "band" : "point")
      },
      y: measureChannel(`${suffix}-y`, index, {
        temporal: temporalUnit !== undefined,
        temporalUnit
      })
    };
    if (index === 6) positions.x.scale.unknown = 0;
    if (index === 14) positions.y.scale.unknown = 0;
    if (index === 17) {
      positions.y.scale.type = "sqrt";
      positions.y.scale.zero = true;
      delete positions.y.scale.exponent;
    }
    jitter = { maxOffset: { band: 0.24 }, seed: index, key: "id" };
  } else {
    positions = {
      x: measureChannel(`${suffix}-x`, index, { temporal: true }),
      y: { field: "bucket", fieldType: "ordinal", scale: categoryScale(`${suffix}-y`, index) }
    };
    jitter = false;
  }
  const options = {
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    ...positions,
    jitter,
    ...(hasColor ? {
      color: [5, 14].includes(index) || index >= 24 && index <= 28
        ? {
            ...colorChannel(`${suffix}-color`, index, { categorical: true }),
            field: "bucket", fieldType: "ordinal",
            ...(index === 14 ? { palette: "tableau10" } : {})
          }
        : colorChannel(`${suffix}-color`, index, { temporal: [12, 13, 15].includes(index) })
    } : {}),
    ...(hasSize ? { size: sizeChannel(`${suffix}-size`, index) } : {}),
    shape: shapeChannel(`${suffix}-shape`, index),
    point: {
      ...strokeDetails(index),
      ...(hasSize ? {} : { radius: 3 + index % 3 }),
      shape: POINT_SHAPES[index % POINT_SHAPES.length],
      ...(hasColor ? {} : { fill: "#2563eb" }),
      opacity: 0.55 + index / 100,
      stroke: index % 2 === 0 ? false : "#ffffff",
      ...(index % 2 === 0 ? {} : { strokeWidth: 0.8 })
    }
  };
  options.guides = cartesianGuides({
    id: suffix, coordinate: `${suffix}-coordinate`, xScale: `${suffix}-x`, yScale: `${suffix}-y`, index,
    hasColor,
    continuousColor: hasColor && [16, 19, 20].includes(index)
      ? "gradient"
      : hasColor && ![5, 14].includes(index) && !(index >= 24 && index <= 28) && index >= 16
      ? "interval"
      : hasColor && ![5, 14].includes(index) && !(index >= 24 && index <= 28) && index >= 8
        ? "gradient"
        : false,
    xBand: options.x?.scale?.type === "band",
    yBand: options.y?.scale?.type === "band",
    xDiscrete: mode === 2,
    yDiscrete: mode === 1 || mode === 3,
    legendKind: "point",
    legendTemporal: [12, 13, 15].includes(index),
    legendOrderValues: categoryValues(
      program,
      "analysisRows",
      [5, 14].includes(index) ? "bucket" : "group"
    ),
    legendOrderChannel: index === 5 ? "y" : index === 14 ? "x" : undefined,
    legendSampleValues: hasSize && index === 8
      ? numericLegendValues(program, "analysisRows", "size")
      : undefined,
    xValues: index === 12
      ? [numericFieldValue(program, "analysisRows", "positiveX")]
      : undefined,
    yValues: index === 14
      ? [numericFieldValue(program, "analysisRows", "positiveX")]
      : undefined,
    xFormat: index === 4 ? ".1f" : "auto",
    yFormat: index === 14 ? ".1f" : "auto"
  });
  if (index === 3 && options.guides !== false && options.guides.axes !== false &&
      options.guides.axes.y !== false && options.guides.axes.y.title !== false) {
    options.guides.axes.y.title.baseline = "bottom";
  }
  if (mode === 0 && options.guides !== false) {
    if (options.guides.axes !== false) options.guides.axes.y = false;
    if (options.guides.grid !== false) options.guides.grid.horizontal = false;
  }
  if (index === 18 && options.guides !== false) {
    if (options.guides.axes !== false && options.guides.axes.y !== false) {
      options.guides.axes.y.ticksAndLabels = false;
      options.guides.axes.y.title = false;
    }
    if (options.guides.grid !== false) options.guides.grid.horizontal = true;
  }
  return removeWitness(program.createStripPlot(currentFacadeOptionWitnesses(options,{action:"createStripPlot",index,program:program})), suffix);
}

function appendBeeswarm(program, index) {
  const suffix = `matrix-beeswarm-${index}`;
  const hasColor = index % 11 !== 0;
  const hasSize = index % 6 !== 0;
  const mode = [16, 17, 20, 21].includes(index) ? 2 : index % 4;
  let positions;
  if (mode === 0 || mode === 1) {
    positions = {
      x: measureChannel(`${suffix}-x`, index),
      y: {
        field: "bucket",
        fieldType: mode === 0 ? "ordinal" : "nominal",
        scale: categoryScale(`${suffix}-y`, index, mode === 1 ? "band" : "point")
      }
    };
  } else if (mode === 2) {
    const temporalUnit = index === 10
      ? "auto"
      : index === 18
        ? "year"
        : index === 22
          ? "timestamp"
          : undefined;
    positions = {
      x: {
        field: "bucket",
        fieldType: index === 6 ? "nominal" : "ordinal",
        scale: categoryScale(`${suffix}-x`, index, index % 8 === 6 ? "band" : "point")
      },
      y: measureChannel(`${suffix}-y`, index, {
        temporal: temporalUnit !== undefined,
        temporalUnit
      })
    };
    if (index === 6) positions.x.scale.unknown = 0;
    if (index === 14) positions.y.scale.unknown = 0;
    if (index === 17) {
      positions.y.scale.type = "sqrt";
      positions.y.scale.zero = true;
      delete positions.y.scale.exponent;
    }
  } else {
    positions = {
      x: measureChannel(`${suffix}-x`, index, { temporal: true }),
      y: {
        field: "bucket", fieldType: "ordinal",
        scale: categoryScale(`${suffix}-y`, index)
      }
    };
  }
  const packing = index === 3
    ? false
    : {
        maxOffset: index % 2 === 0
          ? { pixels: 8 + index % 3 }
          : { band: 0.4 },
        padding: index % 3,
        key: "id",
        overflow: index === 0 ? "error" : "overlap"
      };
  const options = {
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    ...positions,
    ...(hasColor ? {
      color: [5, 14].includes(index) || index >= 24 && index <= 28
        ? {
            ...colorChannel(`${suffix}-color`, index, { categorical: true }),
            field: "bucket", fieldType: "ordinal",
            ...(index === 14 ? { palette: "tableau10" } : {})
          }
        : colorChannel(`${suffix}-color`, index, {
            temporal: [12, 13, 15].includes(index)
          })
    } : {}),
    ...(hasSize ? { size: sizeChannel(`${suffix}-size`, index) } : {}),
    shape: shapeChannel(`${suffix}-shape`, index),
    point: {
      ...strokeDetails(index),
      ...(hasSize ? {} : { radius: 3 + index % 3 }),
      shape: POINT_SHAPES[index % POINT_SHAPES.length],
      ...(hasColor ? {} : { fill: "#2563eb" }),
      opacity: 0.55 + index / 100,
      stroke: index % 2 === 0 ? false : "#ffffff",
      ...(index % 2 === 0 ? {} : { strokeWidth: 0.8 })
    },
    packing
  };
  options.guides = cartesianGuides({
    id: suffix,
    coordinate: `${suffix}-coordinate`,
    xScale: `${suffix}-x`,
    yScale: `${suffix}-y`,
    index,
    hasColor,
    continuousColor: hasColor && [16, 19, 20].includes(index)
      ? "gradient"
      : hasColor && ![5, 14].includes(index) && !(index >= 24 && index <= 28) && index >= 16
        ? "interval"
        : hasColor && ![5, 14].includes(index) && !(index >= 24 && index <= 28) && index >= 8
          ? "gradient"
          : false,
    xBand: options.x?.scale?.type === "band",
    yBand: options.y?.scale?.type === "band",
    xDiscrete: mode === 2,
    yDiscrete: mode !== 2,
    legendKind: "point",
    legendTemporal: [12, 13, 15].includes(index),
    legendOrderValues: categoryValues(
      program,
      "analysisRows",
      [5, 14].includes(index) ? "bucket" : "group"
    ),
    legendOrderChannel: index === 5 ? "y" : index === 14 ? "x" : undefined,
    legendSampleValues: hasSize && index === 8
      ? numericLegendValues(program, "analysisRows", "size")
      : undefined,
    xValues: index === 12
      ? [numericFieldValue(program, "analysisRows", "positiveX")]
      : undefined,
    yValues: index === 14
      ? [numericFieldValue(program, "analysisRows", "positiveX")]
      : undefined,
    xFormat: index === 4 ? ".1f" : "auto",
    yFormat: index === 14 ? ".1f" : "auto"
  });
  if (index === 18 && options.guides !== false) {
    if (options.guides.axes !== false && options.guides.axes.y !== false) {
      options.guides.axes.y.ticksAndLabels = false;
      options.guides.axes.y.title = false;
    }
    if (options.guides.grid !== false) options.guides.grid.horizontal = true;
  }
  return removeWitness(program.createBeeswarmPlot(currentFacadeOptionWitnesses(options,{action:"createBeeswarmPlot",index,program:program})), suffix);
}

function appendRaincloud(program, index, paintIndex) {
  const suffix = `matrix-raincloud-${index}${paintIndex === undefined ? "" : `-paint-${paintIndex}`}`;
  const orientation = index % 2 === 0 ? "vertical" : "horizontal";
  const categoryScaleId = `${suffix}-category`;
  const valueScaleId = `${suffix}-value`;
  const hasColor = ![1, 2, 3].includes(index);
  const valueExtent = numericFieldExtent(program, "analysisRows", "positiveY");
  const groupedValuesVary = everyGroupVaries(
    program,
    "analysisRows",
    "group",
    "positiveY"
  );
  const automaticBandwidth = index % 5 === 0 && groupedValuesVary;
  const intervalExtent = ["stderr", "stdev", "ci", "iqr"][Math.floor(index / 2) % 4];
  const valueScale = numericScale(valueScaleId, index);
  if (index % 2 === 1 && valueScale.type === "log") {
    valueScale.type = "linear";
    delete valueScale.base;
  }
  const density = index === 0
    ? false
    : {
        bandwidth: automaticBandwidth
          ? "auto"
          : Math.max((valueExtent[1] - valueExtent[0]) / 10, Number.EPSILON),
        extent: index % 4 === 0
          ? "auto"
          : valueExtent,
        steps: 24 + index,
        kernel: ["gaussian", "epanechnikov", "uniform", "triangular"][index % 4],
        normalization: index % 2 === 0 ? "unit" : "count",
        width: {
          band: 0.55 + (index % 3) * 0.1,
          resolve: index % 2 === 0 || index % 5 === 0 || !groupedValuesVary
            ? "shared"
            : "independent"
        },
        area: {
          ...strokeDetails(index),
          ...(hasColor ? {} : { fill: paintIndex === undefined ? gradientPaint(index) : paintWitness(paintIndex) }),
          opacity: 0.45 + index / 100,
          stroke: "#1d4ed8",
          strokeWidth: 0.8 + index % 3 * 0.2,
          curve: CURVES[index % CURVES.length]
        }
      };
  const summary = index === 1
    ? false
    : index % 2 === 0
      ? {
          type: "box",
          whisker: {
            type: index % 4 === 0 ? "tukey" : "minmax",
            ...(index % 4 === 0 ? { factor: 1.25 + index / 20 } : {}),
            caps: index % 4 === 0,
            capSize: 6 + index % 4,
            ...strokeDetails(index),
            stroke: "#1e3a8a",
            strokeWidth: 1 + index % 3 * 0.2,
            strokeDash: DASHES[Math.floor(index / 2) % DASHES.length],
            opacity: 0.8
          },
          width: { band: 0.18 + index % 3 * 0.03 },
          outliers: index % 4 === 0,
          box: {
            ...rectDetails(index),
            ...(hasColor ? {} : { fill: "#eff6ff" }),
            opacity: 0.75, stroke: "#1e40af", strokeWidth: 1
          },
          median: {
            ...strokeDetails(index),
            width: index % 4 === 0 ? "auto" : { pixels: 16 + index },
            stroke: "#172554", strokeWidth: 1.5
          },
          outlier: {
            ...strokeDetails(index),
            shape: POINT_SHAPES[index % POINT_SHAPES.length],
            radius: 2.5 + index % 3,
            opacity: 0.6
          }
        }
      : {
          type: "interval",
          center: intervalExtent === "iqr" ? "median" : "mean",
          extent: intervalExtent,
          ...(intervalExtent === "ci" ? {
            method: index === 5 ? "normal" : "student-t",
            level: 0.9 + index % 2 * 0.05
          } : {}),
          point: {
            ...strokeDetails(index),
            radius: 3 + index % 3,
            shape: POINT_SHAPES[index % POINT_SHAPES.length],
            ...(hasColor ? {} : { fill: "#1d4ed8" }), opacity: 0.85,
            stroke: index % 3 === 0 ? false : "#ffffff",
            ...(index % 3 === 0 ? {} : { strokeWidth: 0.8 })
          },
          errorBar: {
            ...strokeDetails(index),
            caps: index % 3 !== 0,
            capSize: 7 + index % 3,
            stroke: "#1e3a8a", strokeWidth: 1.2,
            strokeDash: DASHES[Math.floor(index / 2) % DASHES.length], opacity: 0.85
          }
        };
  let points = index === 2
    ? false
    : index % 2 === 1
      ? {
          type: "strip",
          jitter: index === 3
            ? false
            : { maxOffset: { band: 0.08 + index % 3 * 0.01 }, seed: index, key: "id" },
          size: sizeChannel(`${suffix}-size`, index),
          shape: shapeChannel(`${suffix}-shape`, index),
          point: {
            ...strokeDetails(index),
            shape: POINT_SHAPES[index % POINT_SHAPES.length],
            opacity: 0.55 + index / 100,
            ...(hasColor ? {} : { fill: "#2563eb" }),
            stroke: index % 3 === 0 ? false : "#ffffff",
            ...(index % 3 === 0 ? {} : { strokeWidth: 0.8 })
          }
        }
      : {
          type: "beeswarm",
          packing: index === 4
            ? false
            : {
                maxOffset: index === 0
                  ? { band: 0.5 }
                  : index % 4 === 0 ? { pixels: 6 } : { band: 0.1 },
                padding: index % 3,
                key: "id",
                overflow: "overlap"
              },
          ...(index === 0 ? {} : { size: sizeChannel(`${suffix}-size`, index) }),
          shape: shapeChannel(`${suffix}-shape`, index),
          point: {
            ...strokeDetails(index),
            ...(index === 0 ? { radius: 0.5 } : {}),
            shape: POINT_SHAPES[index % POINT_SHAPES.length],
            opacity: 0.55 + index / 100,
            ...(hasColor ? {} : { fill: "#2563eb" }),
            stroke: index % 3 === 0 ? false : "#ffffff",
            ...(index % 3 === 0 ? {} : { strokeWidth: 0.8 })
          }
        };
  if (density === false && summary === false && points === false) {
    points = { type: "beeswarm", packing: { overflow: "overlap" } };
  }
  const options = {
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    category: {
      field: "group",
      fieldType: index % 2 === 0 ? "nominal" : "ordinal",
      scale: categoryScale(categoryScaleId, index, "band")
    },
    value: {
      field: "positiveY",
      fieldType: "quantitative",
      scale: valueScale
    },
    orientation,
    side: index % 4 < 2 ? "before" : "after",
    density,
    summary,
    points,
    ...(hasColor ? { color: colorChannel(`${suffix}-color`, index, { categorical: true }) } : {})
  };
  const guideTarget = `${suffix}Points`;
  options.guides = cartesianGuides({
    id: guideTarget,
    coordinate: `${suffix}-coordinate`,
    xScale: orientation === "vertical" ? categoryScaleId : valueScaleId,
    yScale: orientation === "vertical" ? valueScaleId : categoryScaleId,
    index,
    hasColor,
    xBand: orientation === "vertical",
    yBand: orientation === "horizontal",
    xDiscrete: orientation === "vertical",
    yDiscrete: orientation === "horizontal",
    legendKind: index % 3 === 0 ? "filled" : "point",
    legendOrderValues: categoryValues(program, "analysisRows", "group"),
    legendOrderChannel: index === 5 ? "y" : index === 8 ? "x" : undefined,
    xValues: orientation === "vertical"
      ? categoryValues(program, "analysisRows", "group")
      : [5, 12].includes(index)
        ? [numericFieldValue(program, "analysisRows", "positiveY")]
        : undefined,
    yValues: orientation === "horizontal"
      ? categoryValues(program, "analysisRows", "group")
      : index === 14 ? [numericFieldValue(program, "analysisRows", "positiveY")] : undefined,
    xFormat: index === 3 ? ".1f" : "auto",
    yFormat: index === 14 ? ".1f" : "auto"
  });
  if (options.guides !== false && options.guides.grid !== false) {
    if (index === 3) options.guides.grid.vertical = true;
    if (index === 4) options.guides.grid.horizontal = true;
  }
  const bestEffort = program.createRaincloudPlot(currentFacadeOptionWitnesses(options,{action:"createRaincloudPlot",index,program:program}));
  const unresolved = bestEffort.materializationConfigs.pointPacking?.[guideTarget]
    ?.resolved?.unresolvedItemCount;
  const created = index === 0 && unresolved === 0
    ? program.createRaincloudPlot(currentFacadeOptionWitnesses({
        ...options,
        points: {
          ...options.points,
          packing: { ...options.points.packing, overflow: "error" }
        }
      },{action:"createRaincloudPlot",index,program}))
    : bestEffort;
  const owner = Object.keys(created.markConfigs).find(id =>
    created.markConfigs[id].raincloudPlot?.id === suffix);
  return removeWitness(created, owner);
}

function appendArea(program, index, paintIndex) {
  const suffix = `matrix-area-${index}${paintIndex === undefined ? "" : `-paint-${paintIndex}`}`;
  const branch = index % 6;
  const layout = index === 42 ? "wiggle" : index >= 29 && index <= 32
    ? "overlay"
    : [0, 1, 4].includes(branch)
    ? "overlay"
    : branch === 5
      ? index === 11 ? "overlay" : ["diverging", "fill", "overlay", "stack"][index % 4]
      : ["center", "diverging", "fill", "overlay", "stack"][index % 5];
  const source = `${suffix}-data`;
  // Aggregate authentic observations into stable three-bucket positions. Numeric
  // magnitudes and timestamp anchors come from the selected source dataset.
  const summary = `${suffix}-summary`;
  let next = program.createSummaryData({
    id: summary, source: "analysisRows", groupBy: "bucket",
    aggregates: [
      { op: "min", field: "rowOrdinal", as: "positiveX" },
      { op: "mean", field: "positiveY", as: "positiveY" },
      { op: "min", field: "lower", as: "lower" },
      { op: "max", field: "upper", as: "upper" },
      { op: "min", field: "timeTimestamp", as: "timeTimestamp" },
      { op: "min", field: "timeTimestamp", as: "timeUnique" }
    ]
  }).createComputedData({
    id: `${suffix}-grouped`, source: summary, as: "group", expression: { constant: "All observations" }
  }).createComputedData({
    id: source, source: `${suffix}-grouped`, as: "calendarYear",
    expression: { op: "add", left: { constant: 2000 }, right: { field: "bucket" } }
  });
  const xScale = `${suffix}-x`;
  const yScale = `${suffix}-y`;
  let positions;
  if (index === 42) {
    positions = {
      x: { field: "positiveX", fieldType: "quantitative", scale: numericScale(xScale, 0) },
      y: { field: "positiveY", scale: numericScale(yScale, 0) }, baseline: 0
    };
  } else if (index === 29 || index === 30) {
    positions = {
      valueChannel: "y",
      x: {
        field: "bucket", fieldType: index === 29 ? "nominal" : "ordinal",
        scale: categoryScale(xScale, index, index === 29 ? "band" : "point")
      },
      y: areaMeasureChannel(yScale, index),
      baseline: areaBaseline(index)
    };
  } else if (index === 31 || index === 32) {
    positions = {
      valueChannel: "x",
      x: areaMeasureChannel(xScale, index),
      y: {
        field: "bucket", fieldType: index === 31 ? "nominal" : "ordinal",
        scale: categoryScale(yScale, index, index === 31 ? "band" : "point")
      },
      baseline: areaBaseline(index)
    };
  } else if (branch === 0) {
    positions = {
      valueChannel: "y",
      x: measureChannel(xScale, index),
      y: areaMeasureChannel(yScale, index + 1),
      baseline: areaBaseline(index + 1)
    };
  } else if (branch === 1) {
    const temporalUnit = TEMPORAL_UNITS[Math.floor(index / 6) % TEMPORAL_UNITS.length];
    positions = {
      x: measureChannel(xScale, index, { temporal: true, temporalUnit }),
      y: areaMeasureChannel(yScale, index), baseline: areaBaseline(index)
    };
  } else if (branch === 2) {
    positions = {
      x: { field: "positiveX", fieldType: "quantitative", scale: numericScale(xScale, index) },
      y: { lower: "lower", upper: { datum: 0 }, scale: numericScale(yScale, 0) }
    };
  } else if (branch === 3) {
    positions = {
      x: { field: "positiveX", fieldType: "quantitative", scale: numericScale(xScale, index) },
      y: { lower: { datum: 0 }, upper: "upper", scale: numericScale(yScale, 0) }
    };
  } else if (branch === 4) {
    positions = {
      valueChannel: "x",
      x: areaMeasureChannel(xScale, index),
      y: measureChannel(yScale, index + 1),
      baseline: areaBaseline(index)
    };
  } else {
    const temporalUnit = TEMPORAL_UNITS[Math.floor(index / 6) % TEMPORAL_UNITS.length];
    positions = {
      valueChannel: "x",
      x: index === 11
        ? { lower: "lower", upper: { datum: 10 }, scale: numericScale(xScale, 0) }
        : { lower: { datum: 0 }, upper: "upper", scale: numericScale(xScale, 0) },
      y: measureChannel(yScale, index, { temporal: true, temporalUnit })
    };
  }
  const options = {
    id: suffix,
    data: source,
    coordinate: `${suffix}-coordinate`,
    ...positions,
    groupBy: index % 2 === 0 ? "group" : ["group"],
    layout,
    // Every word of a path policy: "skip" and "drop" leave the row out as "break" does.
    missing: index % 2 === 0 ? ["break", "skip", "drop"][Math.floor(index / 2) % 3] : "error",
    color: colorChannel(`${suffix}-color`, index, { categorical: true }),
    area: {
      ...strokeDetails(index),
      fill: paintIndex === undefined ? index % 11 === 0 ? gradientPaint(index) : undefined : paintWitness(paintIndex),
      opacity: 0.2 + index / 100,
      stroke: "#2563eb",
      strokeWidth: 1,
      curve: CURVES[index % CURVES.length]
    }
  };
  if (options.area.fill !== undefined) delete options.color;
  options.guides = cartesianGuides({
    id: suffix, coordinate: `${suffix}-coordinate`, xScale, yScale, index,
    hasColor: options.color !== undefined,
    xBand: options.x?.scale?.type === "band",
    yBand: options.y?.scale?.type === "band",
    xDiscrete: ["nominal", "ordinal"].includes(options.x.fieldType),
    yDiscrete: ["nominal", "ordinal"].includes(options.y.fieldType),
    legendOrderValues: ["All observations"],
    xValues: [12, 18].includes(index)
      ? [numericFieldValue(next, source, options.x.field)] : undefined,
    yValues: [12, 18].includes(index)
      ? [numericFieldValue(next, source, options.y.field)] : undefined,
    xFormat: index === 4 ? ".1f" : "auto",
    yFormat: index === 3 ? ".1f" : "auto"
  });
  next = removeWitness(next.createAreaPlot(currentFacadeOptionWitnesses(options,{action:"createAreaPlot",index,program:next})), suffix);
  if (index === 29 || index === 31) {
    const direction = index === 29 ? "vertical" : "horizontal";
    const grid = options.guides.grid[direction];
    const alternate = { ...options, guides: { ...options.guides, grid: {
      ...options.guides.grid, [direction]: { ...grid,
        bandPosition: grid.bandPosition === "center" ? "boundary" : "center" }
    } } };
    next = removeWitness(next.createAreaPlot(currentFacadeOptionWitnesses(alternate,{action:"createAreaPlot",index,program:next})), suffix);
  }
  return next;
}

// One statistic of the authentic measure per bucket, summarized by the plot
// itself. Two plain statistics, a quantile, both ordered picks and both
// confidence bounds state every way a statistic is written.
const SUMMARY_STATISTICS = Object.freeze([
  "mean",
  "median",
  { op: "quantile", probability: 0.9 },
  { op: "first", orderBy: "rowOrdinal", order: "ascending" },
  { op: "last", orderBy: "timeTimestamp", order: "descending" },
  { op: "ciLower", method: "normal", level: 0.9 },
  { op: "ciUpper", method: "student-t", level: 0.95 }
]);

// Every bucket holds several observations, so each statistic is defined at
// each position. The value runs along y for the first seven and along x after.
function appendAreaSummary(program, ordinal) {
  const suffix = `matrix-area-summary-${ordinal}`;
  const index = ordinal + 2;
  const valueChannel = ordinal < SUMMARY_STATISTICS.length ? "y" : "x";
  const positionChannel = valueChannel === "y" ? "x" : "y";
  const scales = { x: `${suffix}-x`, y: `${suffix}-y` };
  const band = ordinal % 2 === 0;
  const options = {
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    valueChannel,
    [positionChannel]: {
      field: "bucket", fieldType: band ? "nominal" : "ordinal",
      scale: categoryScale(scales[positionChannel], ordinal, band ? "band" : "point")
    },
    [valueChannel]: {
      field: "positiveY",
      aggregate: SUMMARY_STATISTICS[ordinal % SUMMARY_STATISTICS.length],
      scale: numericScale(scales[valueChannel], 15)
    },
    baseline: 0,
    layout: "overlay",
    missing: "error",
    area: { fill: "#bfdbfe", opacity: 0.6, stroke: "#2563eb", strokeWidth: 1, curve: "linear" }
  };
  options.guides = cartesianGuides({
    id: suffix, coordinate: `${suffix}-coordinate`, xScale: scales.x, yScale: scales.y, index,
    hasColor: false,
    xBand: positionChannel === "x" && band,
    yBand: positionChannel === "y" && band,
    xDiscrete: positionChannel === "x",
    yDiscrete: positionChannel === "y"
  });
  return removeWitness(program.createAreaPlot(currentFacadeOptionWitnesses(options,{action:"createAreaPlot",index,program})), suffix);
}

function appendRadarSummary(program, ordinal) {
  const suffix = `matrix-radar-summary-${ordinal}`;
  const index = ordinal + 2;
  const options = {
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    order: [1, 2, 3],
    category: {
      field: "bucket", fieldType: index % 2 === 0 ? "nominal" : "ordinal",
      scale: categoryScale(`${suffix}-theta`, index)
    },
    value: {
      field: "positiveY",
      aggregate: SUMMARY_STATISTICS[ordinal],
      scale: numericScale(`${suffix}-radius`, 15)
    },
    line: { strokeWidth: 1.5, curve: "linear", stroke: "#475569", opacity: 0.58, closed: true }
  };
  options.guides = polarGuides({
    id: suffix, coordinate: `${suffix}-coordinate`,
    thetaScale: `${suffix}-theta`, radiusScale: `${suffix}-radius`, index,
    hasColor: false, discreteTheta: true, legendKind: "path",
    // The radius starts at zero whatever the statistic.
    radiusValues: [0]
  });
  return removeWitness(program.createRadarPlot(currentFacadeOptionWitnesses(options,{action:"createRadarPlot",index,program})), suffix);
}

// The same statistic per bucket and group cell, as a heatmap's colour. A cell
// of one observation has no confidence bound and stays undrawn.
function appendHeatmapSummary(program, ordinal) {
  const suffix = `matrix-heatmap-summary-${ordinal}`;
  return removeWitness(program.createHeatmap({
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    x: {
      field: "bucket", fieldType: "ordinal",
      scale: categoryScale(`${suffix}-x`, ordinal, "band")
    },
    y: {
      field: "group", fieldType: "nominal",
      scale: categoryScale(`${suffix}-y`, ordinal + 1, "band")
    },
    color: {
      field: "positiveY", fieldType: "quantitative",
      aggregate: SUMMARY_STATISTICS[ordinal],
      scale: { id: `${suffix}-color`, type: "sequential", domain: "auto" }
    },
    rect: { stroke: "#ffffff", strokeWidth: 0.6 },
    guides: false
  }), suffix);
}

function appendSummaryStatisticCoverage(program) {
  let next = program;
  for (let ordinal = 0; ordinal < SUMMARY_STATISTICS.length * 2; ordinal += 1) {
    try { next = appendAreaSummary(next, ordinal); } catch (error) {
      error.message = `Summarized area ${ordinal}: ${error.message}`;
      throw error;
    }
  }
  for (let ordinal = 0; ordinal < SUMMARY_STATISTICS.length; ordinal += 1) {
    try { next = appendRadarSummary(next, ordinal); } catch (error) {
      error.message = `Summarized radar ${ordinal}: ${error.message}`;
      throw error;
    }
  }
  for (let ordinal = 0; ordinal < SUMMARY_STATISTICS.length; ordinal += 1) {
    try { next = appendHeatmapSummary(next, ordinal); } catch (error) {
      error.message = `Summarized heatmap ${ordinal}: ${error.message}`;
      throw error;
    }
  }
  return next;
}

function appendDensity(program, index, paintIndex) {
  const suffix = `matrix-density-${index}${paintIndex === undefined ? "" : `-paint-${paintIndex}`}`;
  const grouped = index !== 0;
  const automaticBandwidth = index % 2 === 0 && (!grouped ||
    everyGroupVaries(program, "analysisRows", "group", "positiveY"));
  const options = {
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    field: "positiveY",
    groupBy: grouped ? "group" : false,
    bandwidth: automaticBandwidth ? "auto" : 0.8,
    extent: index % 3 === 0
      ? "auto"
      : [POSITION_TYPES[index % POSITION_TYPES.length] === "log" ? 1 : 0, 1000000],
    steps: 32 + index,
    kernel: ["epanechnikov", "gaussian", "triangular", "uniform"][index % 4],
    normalization: index % 2 === 0 ? "unit" : "count",
    weight: index % 2 === 0
      ? { field: "rowOrdinal", kind: "frequency" }
      : { field: "size", kind: "reliability" },
    // Output fields as a list, or by role in every fourth profile.
    as: index % 4 === 1
      ? { value: "densityValue", density: "densityEstimate" }
      : ["densityValue", "densityEstimate"],
    densityChannel: index % 2 === 0 ? "x" : "y",
    valueScale: numericScale(`${suffix}-value`, index),
    densityScale: index === 13
      ? { ...densityScale(`${suffix}-density`, index + 1), domain: [0, 1], zero: false }
      : densityScale(`${suffix}-density`, index + 1),
    ...(grouped ? { color: colorChannel(`${suffix}-color`, index, { categorical: true, layout: true }) } : {}),
    area: {
      ...strokeDetails(index),
      fill: paintIndex === undefined ? grouped ? undefined : gradientPaint(index) : paintWitness(paintIndex),
      opacity: 0.28,
      stroke: "#2563eb",
      strokeWidth: 1,
      curve: CURVES[index % CURVES.length]
    }
  };
  const xScale = index % 2 === 0 ? `${suffix}-density` : `${suffix}-value`;
  const yScale = index % 2 === 0 ? `${suffix}-value` : `${suffix}-density`;
  options.guides = cartesianGuides({
    id: suffix, coordinate: `${suffix}-coordinate`, xScale, yScale, index,
    hasColor: grouped,
    legendOrderValues: grouped
      ? categoryValues(program, "analysisRows", options.groupBy)
      : undefined,
    xValues: [12, 18].includes(index) ? [0] : undefined,
    yValues: [12, 18].includes(index)
      ? [numericFieldValue(program, "analysisRows", "positiveY")]
      : undefined,
    xFormat: index === 4 ? ".1f" : "auto",
    yFormat: index === 3 ? ".1f" : "auto"
  });
  const stated = currentFacadeOptionWitnesses(options,{action:"createDensityPlot",index,program:program});
  // Every other triple of profiles states the same two scales in every plot's
  // words: x and y, the density scale on the density channel. The channel
  // follows the profile's parity, so the later ones also turn the scales'
  // boolean policies, and each axis word meets both values of each.
  if (Math.floor(index / 3) % 2 === 1) {
    const { valueScale: value, densityScale: stated2, ...rest } = stated;
    const turned = scale => index < 16 ? scale : { ...scale, clamp: !scale.clamp, reverse: !scale.reverse,
      ...(typeof scale.nice === "boolean" ? { nice: !scale.nice } : {}) };
    const valueScale = turned(value), density = turned(stated2);
    const densityAlongX = stated.densityChannel === "x";
    return removeWitness(program.createDensityPlot({ ...rest,
      xScale: densityAlongX ? density : valueScale,
      yScale: densityAlongX ? valueScale : density }), suffix);
  }
  return removeWitness(program.createDensityPlot(stated), suffix);
}

function appendHorizon(program, index, horizonGroup = "group") {
  const suffix = `matrix-horizon-${index}`;
  const temporalUnit = TEMPORAL_UNITS[index % 3];
  const bands = 2 + index % 3;
  const baseline = index % 2 === 0 ? 0 : 1;
  const options = {
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    x: {
      field: index % 4 === 0 ? "positiveX" : temporalField(temporalUnit),
      fieldType: index % 4 === 0 ? "quantitative" : "temporal",
      ...(index % 4 === 0 ? {} : { temporalUnit }),
      scale: index % 4 === 0
        ? numericScale(`${suffix}-x`, index)
        : temporalScale(`${suffix}-x`, index)
    },
    y: {
      field: "positiveY", fieldType: "quantitative",
      scale: numericScale(`${suffix}-y`, index, { horizon: true })
    },
    groupBy: index % 5 === 0 ? false : horizonGroup,
    bands,
    baseline,
    extent: index % 3 === 0
      ? "auto"
      : horizonMagnitudeExtent(program, "analysisRows", "positiveY", baseline),
    resolve: index % 2 === 0 ? "shared" : "independent",
    missing: index % 2 === 0 ? "break" : "error",
    overflow: index % 2 === 0 ? "clip" : "error",
    palette: {
      positive: horizonPalette(index, bands),
      negative: horizonPalette(index, bands, true)
    },
    area: {
      ...strokeDetails(index),
      opacity: 0.45,
      stroke: "#475569",
      strokeWidth: 0.8,
      curve: CURVES[index % CURVES.length]
    }
  };
  options.guides = cartesianGuides({
    id: suffix, coordinate: `${suffix}-coordinate`,
    xScale: `${suffix}-x`, yScale: `${suffix}-y`, index,
    hasColor: false, horizon: true,
    xFormat: index === 4 ? ".1f" : "auto",
    xValues: index === 4
      ? [numericFieldValue(program, "analysisRows", "positiveX")]
      : undefined
  });
  return removeWitness(program.createHorizonPlot(currentFacadeOptionWitnesses(options,{action:"createHorizonPlot",index,program:program})), suffix);
}

function radialOptions(program, action, index, paintIndex, roleWords = false) {
  const suffix = `matrix-${action.replace("create", "").replace("Plot", "").toLowerCase()}-${index}${paintIndex === undefined ? "" : `-paint-${paintIndex}`}${roleWords ? "-roles" : ""}`;
  const weighted = index % 2 === 0;
  const hasColor = index % 11 !== 0;
  const measured = action !== "createPiePlot";
  const options = {
    id: suffix,
    data: "analysisRows",
    coordinate: `${suffix}-coordinate`,
    category: {
      field: "bucket", fieldType: index % 2 === 0 ? "nominal" : "ordinal",
      scale: pieCategoryScale(`${suffix}-theta`, index)
    },
    // A measure also reads as `{ field, aggregate }`, the way a position channel states it;
    // every other profile keeps the action's own spelling.
    ...(weighted
      ? index % 4 === 0 ? { value: { field: "positiveY", aggregate: "sum" } } : { value: "positiveY", aggregate: "sum" }
      : index % 4 === 1 ? { value: { aggregate: "count" } } : { aggregate: "count" }),
    color: hasColor
      ? {
          ...colorChannel(`${suffix}-color`, index, { categorical: true }),
          field: "bucket",
          fieldType: index % 2 === 0 ? "nominal" : "ordinal"
        }
      : false,
    ...(measured ? { radiusScale: numericScale(`${suffix}-radius`, index, { measured: true }) } : {}),
    ...(action === "createPiePlot" && index !== 23 ? {
      radius: {
        aggregate: weighted ? "sum" : "count",
        ...(weighted ? { field: "positiveY" } : {}),
        scale: index === 0
          ? {
              ...numericScale(`${suffix}-radius`, index),
              domain: [0, radialAggregateMaximum(program, weighted)],
              range: "auto",
              reverse: false
            }
          : { ...numericScale(`${suffix}-radius`, index), range: [0.2, 1] }
      }
    } : {}),
    arc: {
      ...strokeDetails(index),
      innerRadius: action === "createPiePlot" && index !== 23
        ? 0
        : index === 23 ? { value: 24, unit: "px" } : index % 3 * 0.15,
      padAngle: measured ? 0 : index % 3,
      ...(hasColor ? {} : { fill: paintIndex === undefined ? "#60a5fa" : paintWitness(paintIndex) }),
      opacity: 0.55 + index / 100,
      stroke: "#ffffff",
      strokeWidth: 0.8
    }
  };
  options.guides = measured
    ? polarGuides({
        id: suffix, coordinate: `${suffix}-coordinate`,
        thetaScale: `${suffix}-theta`, radiusScale: `${suffix}-radius`, index,
        hasColor, discreteTheta: true,
        legendKind: "filled", legendOrderValues: [1, 2, 3],
        legendOrderChannel: "theta",
        radiusValues: [radialAggregateValue(program, weighted)]
      })
    : pieGuides(suffix, index, hasColor);
  if (roleWords) {
    // The same chart in the shared role words: the category is the angle, the
    // measure is the radius and the statistic is the summary.
    const statistic = options.aggregate ?? options.value.aggregate;
    const field = typeof options.value === "string" ? options.value : options.value?.field;
    options.theta = options.category;
    if (field !== undefined) {
      options.radius = index % 4 === 0 ? { field, aggregate: statistic } : field;
    }
    if (options.radius?.aggregate === undefined) options.summary = statistic;
    for (const own of ["category", "value", "aggregate"]) delete options[own];
  }
  return { suffix, options };
}

function appendRadial(program, action, index, paintIndex, roleWords) {
  const { suffix, options } = radialOptions(program, action, index, paintIndex, roleWords);
  return removeWitness(program[action](currentFacadeOptionWitnesses(options,{action,index,program})), suffix);
}

export function appendHierarchicalFacadeCoverage(program, { horizonGroup = "group" } = {}) {
  let next = appendRealisticColorControls(program);
  for (let index = 0; index < REALISTIC_HIERARCHICAL_FACADE_PROFILE_COUNT; index += 1) {
    const steps = hierarchicalSteps();
    for (const [action, append] of steps) {
      try {
        next = action === "createHorizonPlot"
          ? append(next, index, horizonGroup)
          : append(next, index);
      } catch (error) {
        error.message = `Hierarchical facade profile ${index} ${action}: ${error.message}`;
        throw error;
      }
    }
  }
  next = appendArea(next, 42);
  // Add current structured-fill branches without replacing any established profile.
  for (let paintIndex = 0; paintIndex < 9; paintIndex += 1) {
    next = appendArea(next, 0, paintIndex);
    next = appendDensity(next, 0, paintIndex);
    next = appendRaincloud(next, 1, paintIndex);
    for (const action of ["createPiePlot", "createRadialBarPlot", "createRosePlot"]) {
      next = appendRadial(next, action, 0, paintIndex);
    }
  }
  for(const index of [36,37,38,39,41,43])next=appendRug(next,index);
  next = appendPaletteRangeProfiles(next, [34, 35]);
  next = appendSummaryStatisticCoverage(next);
  // A radial bar plot is declared through the rose plot's options, so its role
  // words are witnessed where its own words are: a summed radius, a counted
  // summary and a summed summary beside a plain radius.
  for (const index of [4, 5, 6]) next = appendRadial(next, "createRadialBarPlot", index, undefined, true);
  for (const action of ["createPolarScatterPlot", "createStripPlot", "createBeeswarmPlot", "createRaincloudPlot"]) {
    next = appendFacadeLegendCombinations(next, {action,xField:"positiveX",yField:"positiveY",categoryField:"group",numberField:"rowOrdinal",
      modes: action === "createPolarScatterPlot" || action === "createRaincloudPlot" ? ["size-shape"] : ["size-shape","color-size","color-size-shape"]});
  }
  next=appendFacadeLegendCombinations(next,{action:"createRegressionPlot",xField:"positiveX",yField:"positiveY",numberField:"rowOrdinal",categoryField:"group",modes:["color-size-shape"]});
  return next;
}

function hierarchicalSteps() {
  return [
      ["createAreaPlot", appendArea],
      ["createDensityPlot", appendDensity],
      ["createHorizonPlot", appendHorizon],
      ["createPiePlot", (current, profile) => appendRadial(current, "createPiePlot", profile)],
      ["createPolarLinePlot", appendPolarLine],
      ["createPolarScatterPlot", appendPolarScatter],
      ["createRadarPlot", appendRadar],
      ["createRadialBarPlot", (current, profile) => appendRadial(current, "createRadialBarPlot", profile)],
      ["createRosePlot", (current, profile) => appendRadial(current, "createRosePlot", profile)],
      ["createRugPlot", appendRug],
      ["createStripPlot", appendStrip],
      ["createBeeswarmPlot", appendBeeswarm],
      ["createRaincloudPlot", appendRaincloud]
    ];
}

export function appendHierarchicalPaletteRangeCoverage(program) {
  return appendPaletteRangeProfiles(program, [7, 16, 25, 34, 35]);
}

function appendPaletteRangeProfiles(program, indexes) {
  let next=program;
  for(const index of indexes) {
    for(const [action,append] of hierarchicalSteps().filter(([action])=>!["createHorizonPlot","createRugPlot"].includes(action))) {
      try {next=append(next,index);} catch(error) {error.message=`Palette range ${index} ${action}: ${error.message}`;throw error;}
    }
  }
  return next;
}
