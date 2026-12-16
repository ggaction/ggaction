// Base charts for the generated append-only property test.
//
// Each base is one create call on the default Canvas over a small slice of a
// dataset the repository already uses: the example corpus (`data/cars.json`,
// `data/gapminder.json`, the same create calls as the examples named below),
// the scenario data views in `test/support/scenarios`, and the rows of the
// hand-written append-only sessions. A base states its roles (category,
// measured field, statistic, series, orientation) as the author wrote them, so
// the test model starts from the request, never from what the library drew.

import { readFileSync } from "node:fs";

import { chart } from "ggaction";

import { barRows, scatterRows } from "../scenarios/data-views.js";
import { ROWS as SALES_ROWS } from "./requests.js";
import { FAMILY_BASES, FAMILY_DATASETS } from "./families.js";

export const MARK = "main";

const REGIONS = Object.freeze({
  0: "South Asia", 1: "Europe & Central Asia", 2: "Sub-Saharan Africa",
  3: "America", 4: "East Asia & Pacific", 5: "Middle East & North Africa"
});

const readJson = name => JSON.parse(readFileSync(new URL(`../../../data/${name}`, import.meta.url), "utf8"));

function carsRows() {
  return readJson("cars.json")
    .filter(row => [row.Miles_per_Gallon, row.Horsepower, row.Weight_in_lbs].every(Number.isFinite))
    .filter(row => [4, 6, 8].includes(row.Cylinders))
    .filter((_, index) => index % 9 === 0)
    .map((row, index) => ({
      id: `car-${index}`,
      origin: row.Origin,
      cylinders: `${row.Cylinders} cyl`,
      mpg: row.Miles_per_Gallon,
      hp: row.Horsepower,
      weight: row.Weight_in_lbs
    }));
}

function gapminderRows() {
  return readJson("gapminder.json")
    .filter(row => row.year === 2000 || row.year === 2005)
    .filter((_, index) => index % 3 === 0)
    .map(row => ({
      id: `${row.country}-${row.year}`,
      region: REGIONS[row.cluster],
      year: String(row.year),
      fertility: row.fertility,
      life_expect: row.life_expect,
      pop: Math.round(row.pop / 1e5) / 10
    }));
}

function salesRows() {
  return SALES_ROWS.filter((_, index) => index % 3 === 0).map((row, index) => ({
    id: `sale-${index}`,
    country: row.country,
    segment: row.segment,
    year: String(row.year),
    sales: row.sales,
    price: row.price
  }));
}

const freezeRows = rows => Object.freeze(rows.map(row => Object.freeze(row)));

// Fields a request may name: `nominal` fields split, colour and filter;
// `measures` are measured. Every row carries a unique `id` key.
export const DATASETS = Object.freeze({
  sales: Object.freeze({ rows: freezeRows(salesRows()), nominal: ["country", "segment", "year"], measures: ["sales", "price"] }),
  cars: Object.freeze({ rows: freezeRows(carsRows()), nominal: ["origin", "cylinders"], measures: ["mpg", "hp", "weight"] }),
  gapminder: Object.freeze({ rows: freezeRows(gapminderRows()), nominal: ["region", "year"], measures: ["fertility", "life_expect", "pop"] }),
  // Scenario data views: labels in several scripts, and one row per style.
  unicode: Object.freeze({
    rows: freezeRows(barRows("zoo-unicode-labels").map(({ key, ...row }) => ({ id: key, ...row }))),
    nominal: ["category", "group"], measures: ["value"]
  }),
  styles: Object.freeze({
    rows: freezeRows(scatterRows("zoo-multi-encoding-styles").map(({ key, ...row }) => ({ id: key, ...row }))),
    nominal: ["category", "group"], measures: ["x", "y", "size"]
  }),
  // Rows of the plot families with their own editor (families.js).
  ...FAMILY_DATASETS
});

// `roles` is what the create call states; `create` is that call.
function base(id, dataset, roles, create, extra = []) {
  return Object.freeze({ id, dataset, roles: Object.freeze(roles), create: Object.freeze(create), extra: Object.freeze(extra) });
}

const summaryPosition = ({ category, value, aggregate, orientation }) => orientation === "horizontal"
  ? { x: { field: value, aggregate }, y: category }
  : { x: category, y: { field: value, aggregate } };

export const BASES = Object.freeze([
  // examples/ordered-category-bar
  base("sales-bar", "sales", { kind: "bar", category: "country", value: "sales", aggregate: "sum", orientation: "vertical" },
    { op: "createBarPlot", args: { id: MARK, ...summaryPosition({ category: "country", value: "sales", aggregate: "sum", orientation: "vertical" }) } }),
  // examples/jobs-grouped-bar
  base("sales-grouped-bar", "sales", { kind: "bar", category: "country", value: "sales", aggregate: "sum", orientation: "vertical", series: "segment" },
    { op: "createBarPlot", args: { id: MARK, x: "country", y: { field: "sales", aggregate: "sum" }, color: "segment" } }),
  // examples/cars-mpg-bars
  base("cars-hbar", "cars", { kind: "bar", category: "origin", value: "mpg", aggregate: "mean", orientation: "horizontal" },
    { op: "createBarPlot", args: { id: MARK, ...summaryPosition({ category: "origin", value: "mpg", aggregate: "mean", orientation: "horizontal" }) } }),
  // examples/dot-plot
  base("cars-dot", "cars", { kind: "dot", category: "origin", value: "hp", aggregate: "mean", orientation: "vertical" },
    { op: "createDotPlot", args: { id: MARK, category: "origin", value: "hp", summary: "mean", orientation: "vertical" } }),
  // examples/fertility-lollipop
  base("gapminder-lollipop", "gapminder", { kind: "lollipop", category: "region", value: "fertility", aggregate: "mean", orientation: "horizontal" },
    { op: "createLollipopPlot", args: { id: MARK, category: "region", value: "fertility", summary: "mean", orientation: "horizontal" } }),
  // examples/cars-line-chart
  base("sales-line", "sales", { kind: "line", category: "year", value: "sales", aggregate: "mean", orientation: "vertical", series: "country" },
    { op: "createLinePlot", args: { id: MARK, x: "year", y: { field: "sales", aggregate: "mean" }, color: "country" } }),
  // examples/cars-scatterplot
  base("cars-scatter", "cars", { kind: "scatter", x: "hp", y: "mpg", color: "origin" },
    { op: "createScatterPlot", args: { id: MARK, x: "hp", y: "mpg", color: "origin" } }),
  // test/support/scenarios: zoo-multi-encoding-styles
  base("styles-scatter", "styles", { kind: "scatter", x: "x", y: "y" },
    { op: "createScatterPlot", args: { id: MARK, x: "x", y: "y" } }),
  base("cars-strip", "cars", { kind: "strip", category: "origin", value: "mpg", orientation: "vertical" },
    { op: "createStripPlot", args: { id: MARK, x: "origin", y: "mpg" } }),
  // examples/cars-box-plot (a box plot draws no axes until asked)
  base("cars-box", "cars", { kind: "box", category: "origin", value: "mpg", orientation: "vertical" },
    { op: "createBoxPlot", args: { id: MARK, x: { field: "origin", fieldType: "nominal" }, y: { field: "mpg" } } },
    [{ op: "createAxes", args: {} }]),
  // examples/cars-acceleration-violins
  base("gapminder-violin", "gapminder", { kind: "violin", category: "region", value: "life_expect", orientation: "vertical" },
    { op: "createViolinPlot", args: { id: MARK, x: "region", y: "life_expect" } }),
  // examples/gapminder-population-donut
  base("gapminder-pie", "gapminder", { kind: "pie", category: "region", value: "pop", aggregate: "sum" },
    { op: "createPiePlot", args: { id: MARK, category: "region", value: "pop" } }),
  // examples/cars-histogram
  base("cars-histogram", "cars", { kind: "histogram", value: "mpg" },
    { op: "createHistogram", args: { id: MARK, field: "mpg" } }),
  // test/support/scenarios: zoo-unicode-labels
  base("unicode-bar", "unicode", { kind: "bar", category: "category", value: "value", aggregate: "sum", orientation: "vertical" },
    { op: "createBarPlot", args: { id: MARK, x: "category", y: { field: "value", aggregate: "sum" } } }),
  // Gradient, pyramid, OHLC, waterfall, trail, table, calendar, tree,
  // treemap, partition and graph plots, edited through their own editor.
  ...FAMILY_BASES
]);

export function findBase(id) {
  const found = BASES.find(candidate => candidate.id === id);
  if (found === undefined) throw new Error(`Unknown append-only base "${id}".`);
  return found;
}

// The calls that build a base on a Canvas of the given size (pool.js
// CANVAS_SIZES; undefined is the default Canvas), as data: replayed by the
// runner and printed in a repro.
export function baseCalls(definition, canvas) {
  return [
    { op: "createCanvas", args: canvas === undefined ? {} : { ...canvas } },
    { op: "createData", args: { id: definition.dataset, values: DATASETS[definition.dataset].rows, keyField: "id" } },
    ...(definition.prelude ?? []),
    definition.create,
    ...definition.extra
  ];
}

export function buildBase(definition, canvas) {
  return baseCalls(definition, canvas).reduce((program, call) => program[call.op](call.args), chart());
}
