// Chart kinds and edit requests for append-only editing checks.
//
// A request is one call that reads nothing from the program it extends: the
// same line is appended whatever chart the earlier lines built. `holds` reads
// the result and tells whether the decision is still in effect.

import { chart } from "ggaction";

export const MARK = "main";

const COUNTRIES = ["JP", "KR", "US", "DE", "FR"];
const SEGMENTS = ["Retail", "Online"];

function createRows() {
  const rows = [];
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const country of COUNTRIES) for (const segment of SEGMENTS) {
    for (let year = 2021; year <= 2025; year += 1) for (let repeat = 0; repeat < 3; repeat += 1) {
      rows.push({
        country, segment, year,
        sales: Math.round(40 + next() * 300),
        price: Math.round((5 + next() * 30) * 10) / 10
      });
    }
  }
  return rows;
}

export const ROWS = Object.freeze(createRows().map(Object.freeze));

// Every kind starts on the default Canvas: no margin is prepared for what a
// later request may add.
const start = () => chart().createCanvas().createData({ id: "sales", values: ROWS });
const category = { field: "country", fieldType: "nominal" };

export const CHART_KINDS = Object.freeze({
  bar: () => start().createBarPlot({ id: MARK, x: "country", y: { field: "sales", aggregate: "sum" } }),
  line: () => start().createLinePlot({ id: MARK, x: "year", y: { field: "sales", aggregate: "mean" }, color: "country" }),
  scatter: () => start().createScatterPlot({ id: MARK, x: "price", y: "sales", color: "country" }),
  histogram: () => start().createHistogram({ id: MARK, field: "price" }),
  dot: () => start().createDotPlot({ id: MARK, category: "country", value: "sales", summary: "sum", orientation: "vertical" }),
  lollipop: () => start().createLollipopPlot({ id: MARK, category: "country", value: "sales", summary: "sum", orientation: "vertical" }),
  box: () => start().createBoxPlot({ id: MARK, x: category, y: { field: "sales" } }),
  violin: () => start().createViolinPlot({ id: MARK, x: category, y: { field: "sales", fieldType: "quantitative" } }),
  ecdf: () => start().createECDFPlot({ id: MARK, field: "sales", groupBy: "country", color: "country" }),
  pie: () => start().createPiePlot({ id: MARK, category: "country", value: "sales" })
});

const CATEGORY_AXIS = ["bar", "dot", "lollipop", "box", "violin", "pie"];
const CARTESIAN = Object.keys(CHART_KINDS).filter(kind => kind !== "pie");
const COLORED_BY_FIELD = ["line", "scatter", "ecdf", "pie"];

const layer = program => program.semanticSpec.layers.find(candidate => candidate.id === MARK);
const graphic = (program, id) => program.graphicSpec.objects[id];
const items = (program, id) => graphic(program, id)?.items ?? [];
const paints = program => items(program, MARK).flatMap(item => [item.properties.fill, item.properties.stroke]);

// Changing what a plot measures is the one request that names its plot: these
// editors rebuild marks, which is where an earlier decision is easiest to lose.
const REMEASURE = Object.freeze({
  bar: program => program.encodeY({ target: MARK, field: "price", aggregate: "sum" }),
  line: program => program.encodeY({ target: MARK, field: "price", aggregate: "mean" }),
  histogram: program => program.encodeHistogram({ target: MARK, field: "sales" }),
  dot: program => program.editEndpointPlot({ target: MARK, summary: "mean" }),
  lollipop: program => program.editEndpointPlot({ target: MARK, summary: "mean" }),
  box: program => program.editBoxPlot({ target: MARK, y: { field: "price" } }),
  violin: program => program.editViolinPlot({ target: MARK, y: { field: "price", fieldType: "quantitative" } }),
  ecdf: program => program.editECDFPlot({ target: MARK, field: "price" })
});

export const REQUESTS = Object.freeze([
  {
    name: "remeasure", kinds: Object.keys(REMEASURE),
    run: (program, kind) => REMEASURE[kind](program),
    holds: () => true
  },
  {
    name: "title",
    run: program => program.editTitle({ text: "Regional sales, 2021 to 2025" }),
    holds: program => JSON.stringify(program.graphicSpec.objects).includes("Regional sales, 2021 to 2025")
  },
  {
    name: "xAxisTitle", kinds: CARTESIAN,
    run: program => program.editXAxisTitle({ text: "Custom X title" }),
    holds: program => JSON.stringify(program.graphicSpec.objects).includes("Custom X title")
  },
  {
    name: "yAxisTitle", kinds: CARTESIAN,
    run: program => program.editYAxisTitle({ text: "Custom Y title" }),
    holds: program => JSON.stringify(program.graphicSpec.objects).includes("Custom Y title")
  },
  {
    name: "color", replaces: ["legendPosition"],
    run: program => program.encodeColor({ value: "#c2410c" }),
    holds: program => paints(program).includes("#c2410c")
  },
  {
    name: "opacity",
    run: program => program.encodeOpacity({ value: 0.45 }),
    holds: program => items(program, MARK).every(item => item.properties.opacity === 0.45 ||
      item.properties.fillOpacity === 0.45 || item.properties.strokeOpacity === 0.45)
  },
  {
    name: "wider",
    run: program => program.editCanvas({ width: 760 }),
    holds: program => graphic(program, "canvas").properties.width === 760
  },
  {
    name: "background",
    run: program => program.editCanvas({ background: "#eef2ff" }),
    holds: program => graphic(program, "canvas").properties.fill === "#eef2ff" ||
      JSON.stringify(graphic(program, "canvas").properties).includes("#eef2ff")
  },
  {
    name: "categoryOrder", kinds: CATEGORY_AXIS,
    run: program => program.orderCategories({ by: { field: "sales", aggregate: "sum" }, direction: "descending" }),
    holds: program => Object.values(layer(program).encoding)
      .some(encoding => encoding.categoryOrder?.direction === "descending")
  },
  {
    // An ECDF has a cumulative share on y: 180 is far outside what it draws.
    name: "referenceLine", kinds: CARTESIAN.filter(kind => kind !== "ecdf"),
    run: program => program.createReferenceLine({ id: "target", y: 180 }),
    holds: program => graphic(program, "target") !== undefined
  },
  {
    name: "annotation",
    run: program => program.createAnnotation({ id: "note", text: "Custom note", space: "screen", x: 200, y: 40 }),
    holds: program => JSON.stringify(program.graphicSpec.objects).includes("Custom note")
  },
  {
    // One colour for every mark leaves nothing for a legend to explain.
    name: "legendPosition", kinds: COLORED_BY_FIELD, unlessAfter: ["color"],
    run: program => program.editLegend({ position: "bottom" }),
    holds: program => JSON.stringify(program.guideConfigs).includes("\"bottom\"")
  },
  {
    name: "xLabels", kinds: CARTESIAN,
    run: program => program.editXAxisLabels({ color: "#b91c1c", fontSize: 13 }),
    holds: program => JSON.stringify(program.graphicSpec.objects).includes("#b91c1c")
  },
  {
    name: "yLabels", kinds: CARTESIAN,
    run: program => program.editYAxisLabels({ color: "#1d4ed8", fontSize: 13 }),
    holds: program => JSON.stringify(program.graphicSpec.objects).includes("#1d4ed8")
  },
  {
    name: "grid", kinds: CARTESIAN,
    run: program => program.editHorizontalGrid({ color: "#f59e0b", lineWidth: 2 }),
    holds: program => JSON.stringify(program.graphicSpec.objects).includes("#f59e0b")
  },
  {
    // A violin is one outline per category: it has no item to label.
    name: "labels", kinds: Object.keys(CHART_KINDS).filter(kind => kind !== "violin"),
    run: program => program.createMarkLabels({ id: "labels" }),
    holds: program => items(program, "labels").length > 0
  },
  {
    // A histogram bar stands for a bin of rows, not for one country.
    name: "keepSome", kinds: Object.keys(CHART_KINDS).filter(kind => kind !== "histogram"),
    run: program => program.filterMarks({ field: "country", op: "oneOf", values: ["JP", "KR", "US", "DE"] }),
    holds: program => program.markConfigs[MARK]?.markFilter !== undefined &&
      !JSON.stringify(items(program, MARK).map(item => item.id)).includes("FR")
  },
  {
    name: "highlight", kinds: Object.keys(CHART_KINDS).filter(kind => kind !== "histogram"),
    run: program => program.highlightMarks({ id: "focus", select: { field: "country", op: "eq", value: "KR" }, color: "#dc2626" }),
    holds: program => program.materializationConfigs.highlights?.focus !== undefined && paints(program).includes("#dc2626")
  },
  {
    name: "theme", replaces: ["background", "xLabels", "yLabels", "grid"],
    run: program => program.applyTheme({ theme: "dark" }),
    holds: program => program.materializationConfigs.theme !== undefined
  },
  {
    name: "fit",
    run: program => program.fitCanvas(),
    holds: () => true
  }
]);

export function requestsFor(kind) {
  return REQUESTS.filter(request => request.kinds === undefined || request.kinds.includes(kind));
}

// A small seeded generator keeps every session reproducible from its seed.
export function createSequence(seed) {
  let state = (seed * 2654435761) % 2147483647 || 1;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

export function pickRequests(kind, seed, length) {
  const next = createSequence(seed);
  const pool = [...requestsFor(kind)];
  const picked = [];
  while (picked.length < length && pool.length > 0) {
    const [request] = pool.splice(Math.floor(next() * pool.length), 1);
    if (request.unlessAfter?.some(name => picked.some(earlier => earlier.name === name))) continue;
    picked.push(request);
  }
  return picked;
}

// Applies the requests in order. Each step must succeed, draw, and leave the
// program it extended untouched; at the end every earlier decision that no
// later request replaced must still hold.
export function runSession(kind, requests, render) {
  let program = CHART_KINDS[kind]();
  const applied = [];
  for (const request of requests) {
    const before = program;
    const snapshot = JSON.stringify(before.graphicSpec);
    try {
      program = request.run(before, kind);
      render(program);
    } catch (error) {
      return { ok: false, step: request.name, after: applied.map(done => done.name), reason: `failed: ${error.message}` };
    }
    if (JSON.stringify(before.graphicSpec) !== snapshot) {
      return { ok: false, step: request.name, after: applied.map(done => done.name), reason: "changed the program it extended" };
    }
    applied.push(request);
  }
  for (const [index, request] of applied.entries()) {
    const replaced = applied.slice(index + 1).some(later => later.replaces?.includes(request.name));
    if (!replaced && !request.holds(program)) {
      return { ok: false, step: request.name, after: applied.map(done => done.name), reason: "an earlier decision was lost" };
    }
  }
  return { ok: true, program };
}
