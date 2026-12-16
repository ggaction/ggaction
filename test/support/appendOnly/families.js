// Plot families with their own editor, for the generated append-only property
// test: gradient, pyramid, OHLC, waterfall, trail, table, calendar, tree,
// treemap, partition and graph plots.
//
// Each base is a realistic small chart on the default Canvas. The requests
// decide what an author decides on any chart (title, filter, category order,
// one colour, new rows) and then call the family's own editor, so a decision
// made before the editor must still show after it. A family request states
// what it decides as a probe: a predicate on the drawn chart that must keep
// holding until a later request replaces the decision.
//
// This module reads nothing from the library and imports nothing from the
// rest of the harness, so corpus.js can list its datasets and bases.

export const FAMILY_MARK = "main";

const freezeRows = rows => Object.freeze(rows.map(row => Object.freeze(row)));

function seeded(seed) {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

function priceRows() {
  const next = seeded(11);
  return Array.from({ length: 24 }, (_, index) => {
    const open = 100 + Math.round(next() * 40);
    const close = open + Math.round(next() * 20 - 10);
    return {
      id: `d${index}`, date: `2024-01-${String(index + 1).padStart(2, "0")}`, desk: index % 2 ? "east" : "west",
      open, close, high: Math.max(open, close) + 3, low: Math.min(open, close) - 3
    };
  });
}

function stepRows() {
  const rows = ["Start", "Sales", "Returns", "Costs", "Tax", "Grants"].map((stage, index) => ({
    id: `s${index}`, stage, unit: index % 2 ? "north" : "south", role: index === 0 ? "total" : "delta",
    value: [120, 45, -12, -30, -8, 14][index]
  }));
  return [...rows, { id: "end", stage: "End", unit: "north", role: "total", value: 0 }];
}

function funnelRows() {
  return [["Visit", 1000], ["Signup", 620], ["Trial", 410], ["Paid", 180], ["Renew", 120], ["Refer", 60]]
    .map(([stage, value], index) => ({ id: `f${index}`, stage, channel: index % 2 ? "web" : "store", value }));
}

function dayRows() {
  return Array.from({ length: 60 }, (_, index) => ({
    id: `c${index}`,
    date: new Date(Date.UTC(2024, 0, 1 + index)).toISOString().slice(0, 10),
    team: index % 3 ? "alpha" : "beta",
    value: 10 + (index * 7) % 13
  }));
}

export const FAMILY_DATASETS = Object.freeze({
  prices: Object.freeze({ rows: freezeRows(priceRows()), nominal: ["desk"], measures: ["open", "close", "high", "low"] }),
  steps: Object.freeze({ rows: freezeRows(stepRows()), nominal: ["unit"], measures: ["value"] }),
  funnel: Object.freeze({ rows: freezeRows(funnelRows()), nominal: ["channel"], measures: ["value"] }),
  days: Object.freeze({ rows: freezeRows(dayRows()), nominal: ["team"], measures: ["value"] })
});

const LAYOUT_OPTIONS = Object.freeze({
  tree: { nodeSize: [1, 1], siblingGap: 1, depthGap: 1, orientation: "vertical" },
  treemap: { size: [560, 300], padding: 4, method: "squarify" }
});

const hierarchy = method => [
  { op: "createHierarchyData", args: { id: "regions", data: "gapminder", groupFields: ["region", "year"], value: "pop" } },
  { op: "layoutHierarchy", args: { id: "regions-layout", method, ...(LAYOUT_OPTIONS[method] ? { options: LAYOUT_OPTIONS[method] } : {}) } }
];

/**
 * A family base: `prelude` are the calls between the data and the plot,
 * `category` the field whose values the plot lays out along an axis, and
 * `order` what `orderCategories` does to it (`ok`, a documented `refuse`, or
 * `may`). `editor` lists the family editor's requests: the call options, and
 * what shows the decision in the drawn plot (`drawn`: a property and value
 * one of its graphics has; `absent`: a part of the plot no longer drawn).
 * Every editor decision is also restated by the plot's own options.
 */
function family(id, dataset, kind, create, { prelude = [], category, editor, order = "may" }) {
  return Object.freeze({
    id, dataset, family: true, order,
    roles: Object.freeze({ kind, category }),
    prelude: Object.freeze(prelude), create: Object.freeze(create), extra: Object.freeze([]),
    editor: Object.freeze(editor.map(entry => Object.freeze(entry)))
  });
}

const M = FAMILY_MARK;

export const FAMILY_BASES = Object.freeze([
  family("cars-gradient", "cars", "gradient",
    { op: "createGradientPlot", args: { id: M, category: "origin", value: "mpg" } },
    { category: "origin", order: "ok", editor: [
      { op: "editGradientPlot", args: { center: false }, absent: `${M}Center` },
      { op: "editGradientPlot", args: { gradient: { opacity: [0.2, 0.9] } } }
    ] }),
  family("funnel-pyramid", "funnel", "pyramid",
    { op: "createPyramidPlot", args: { id: M, stage: "stage", value: "value" } },
    { category: "stage", editor: [
      { op: "editPyramidPlot", args: { stages: { fill: "#0f766e" } }, drawn: ["fill", "#0f766e"] },
      { op: "editPyramidPlot", args: { orientation: "right" } }
    ] }),
  family("prices-ohlc", "prices", "ohlc",
    { op: "createOHLCPlot", args: { id: M, x: { field: "date", fieldType: "ordinal" }, low: "low", high: "high", open: "open", close: "close" } },
    { category: "date", order: "refuse", editor: [
      { op: "editOHLCPlot", args: { body: { upFill: "#0f766e" } }, drawn: ["fill", "#0f766e"] },
      { op: "editOHLCPlot", args: { stem: { stroke: "#7c3aed" } }, drawn: ["stroke", "#7c3aed"] }
    ] }),
  family("steps-waterfall", "steps", "waterfall",
    { op: "createWaterfallPlot", args: { id: M, x: "stage", role: "role", value: "value" } },
    { category: "stage", order: "refuse", editor: [
      { op: "editWaterfallPlot", args: { bars: { positiveFill: "#0f766e" } }, drawn: ["fill", "#0f766e"] },
      { op: "editWaterfallPlot", args: { connectors: false } }
    ] }),
  family("gapminder-trail", "gapminder", "trail",
    { op: "createTrailPlot", args: { id: M, x: "fertility", y: "life_expect", width: "pop", groupBy: "region" } },
    { editor: [
      { op: "editTrailPlot", args: { width: 6 } },
      { op: "editTrailPlot", args: { body: { opacity: 0.55 } } }
    ] }),
  family("cars-table", "cars", "table",
    { op: "createTablePlot", args: { id: M, columns: ["origin", "cylinders", "mpg"], rowLimit: 10 } },
    { editor: [
      { op: "editTablePlot", args: { sortBy: [{ field: "mpg", order: "descending" }] } },
      { op: "editTablePlot", args: { rowHeight: 26 } }
    ] }),
  family("days-calendar", "days", "calendar",
    { op: "createCalendarPlot", args: { id: M } },
    { prelude: [{ op: "createCalendarLayout", args: {
      id: "days-layout", date: "date", value: "value", start: "2024-01-01", end: "2024-02-29",
      timeZone: "UTC", weekStartsOn: 1, aggregate: "sum", missing: "empty" } }],
    editor: [
      { op: "editCalendarPlot", args: { cells: { opacity: 0.5 } }, drawn: ["opacity", 0.5] },
      { op: "editCalendarPlot", args: { monthBoundary: false } }
    ] }),
  family("gapminder-tree", "gapminder", "tree",
    { op: "createTreePlot", args: { id: M } },
    { prelude: hierarchy("tree"), editor: [
      { op: "editTreePlot", args: { nodes: { radius: 7 } }, drawn: ["radius", 7] },
      { op: "editTreePlot", args: { links: { stroke: "#7c3aed" } }, drawn: ["stroke", "#7c3aed"] }
    ] }),
  family("gapminder-treemap", "gapminder", "treemap",
    { op: "createTreemapPlot", args: { id: M } },
    { prelude: hierarchy("treemap"), editor: [
      { op: "editTreemapPlot", args: { cells: { opacity: 0.8 } }, drawn: ["opacity", 0.8] },
      { op: "editTreemapPlot", args: { cells: { stroke: "#be123c" } }, drawn: ["stroke", "#be123c"] }
    ] }),
  family("gapminder-partition", "gapminder", "partition",
    { op: "createPartitionPlot", args: { id: M } },
    { prelude: hierarchy("partition"), editor: [
      { op: "editPartitionPlot", args: { cells: { fill: "#0f766e" } }, drawn: ["fill", "#0f766e"] },
      { op: "editPartitionPlot", args: { cells: { stroke: "#be123c" } }, drawn: ["stroke", "#be123c"] }
    ] }),
  family("cars-graph", "cars", "graph",
    { op: "createGraphPlot", args: { id: M } },
    { prelude: [
      { op: "createInferredGraphData", args: { id: "near", data: "cars", nodeKey: "id", ruleId: "two-nearest", rule: "knn",
        features: ["hp", "mpg"], metric: "euclidean", preprocess: "standardize", attributes: ["origin"], options: { k: 2, symmetrize: "union" } } },
      { op: "layoutGraph", args: { id: "near-layout", graph: "near", method: "force", options: { seed: 7, iterations: 60 } } }
    ], editor: [
      { op: "editGraphPlot", args: { nodes: { radius: 7 } }, drawn: ["radius", 7] },
      { op: "editGraphPlot", args: { edges: { stroke: "#be123c" } }, drawn: ["stroke", "#be123c"] }
    ] })
]);
