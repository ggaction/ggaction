import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/diagnostics.js";
import { renderToSVG } from "../../../../src/renderers/svg.js";
import { BOX_FIELDS } from "../../../../src/grammar/boxPlot.js";
import { assertClose } from "../../../support/numeric-assertions.js";

// A box or violin plot coloured by a field other than its category is split
// by that field: one distribution per category and series, side by side in
// the category band, as grouped bars stand.

const COUNTRIES = ["JP", "KR", "US"];
const SEGMENTS = ["a", "b", "c"];
const rows = Array.from({ length: 180 }, (_, index) => {
  const segment = SEGMENTS[(index >> 2) % 3];
  return {
    country: COUNTRIES[index % 3],
    segment,
    // Two far values make outliers in two different boxes.
    sales: 10 + (index * 7) % 50 + 15 * SEGMENTS.indexOf(segment) + (index === 5 || index === 13 ? 200 : 0)
  };
});
const source = () => chart().createCanvas({ width: 560, height: 380 }).createData({ id: "raw", values: rows });
const box = (options = {}) => source().createBoxPlot({ id: "main", x: "country", y: "sales", ...options });
const violin = (options = {}) => source().createViolinPlot({ id: "main", x: "country", y: "sales",
  density: { bandwidth: 6, extent: [0, 280] }, ...options });
const layer = (program, id = "main") => program.semanticSpec.layers.find(candidate => candidate.id === id);
const dataset = (program, id) => program.semanticSpec.datasets.find(candidate => candidate.id === id);
const items = (program, id) => program.graphicSpec.objects[id]?.items ?? [];
const legendLabels = program => items(program, "colorLegendLabels").map(item => item.properties.text);
const near = (actual, expected, label) => assertClose(actual, expected, { tolerance: 1e-9, message: `${label}: ${actual} != ${expected}` });
const rejection = operation => {
  try {
    operation();
  } catch (error) {
    return { message: error.message, ...getErrorDetails(error) };
  }
  return assert.fail("Expected the request to be rejected.");
};

// The box statistics, computed here without the library: linear (n - 1) × p
// quartiles, Tukey fences at 1.5 IQR, observed in-fence whiskers.
function quantile(sorted, probability) {
  const position = (sorted.length - 1) * probability;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}
function summarize(values) {
  const sorted = [...values].sort((left, right) => left - right);
  const q1 = quantile(sorted, 0.25), median = quantile(sorted, 0.5), q3 = quantile(sorted, 0.75);
  const low = q1 - 1.5 * (q3 - q1), high = q3 + 1.5 * (q3 - q1);
  const inside = sorted.filter(value => value >= low && value <= high);
  return { q1, median, q3, lowerWhisker: inside[0], upperWhisker: inside.at(-1),
    outliers: values.filter(value => value < low || value > high) };
}
const pairs = () => COUNTRIES.flatMap(country => SEGMENTS.map(segment => ({ country, segment,
  ...summarize(rows.filter(row => row.country === country && row.segment === segment).map(row => row.sales)) })));
const center = item => item.properties.x + item.properties.width / 2;
const pointCenter = item => {
  const xs = item.properties.commands.filter(command => Number.isFinite(command.x)).map(command => command.x);
  return (Math.min(...xs) + Math.max(...xs)) / 2;
};

test("a box plot split by a series summarizes every category and series on its own", () => {
  const program = box({ color: "segment" });
  const summary = dataset(program, "mainSummaryData").values;
  assert.equal(summary.length, COUNTRIES.length * SEGMENTS.length);
  for (const expected of pairs()) {
    const row = summary.find(candidate => candidate.country === expected.country && candidate.segment === expected.segment);
    assert.ok(row, `${expected.country}/${expected.segment}`);
    for (const key of ["q1", "median", "q3", "lowerWhisker", "upperWhisker"]) {
      near(row[BOX_FIELDS[key]], expected[key], `${expected.country}/${expected.segment} ${key}`);
    }
    const outliers = dataset(program, "mainOutlierData").values
      .filter(candidate => candidate.country === expected.country && candidate.segment === expected.segment)
      .map(candidate => candidate.sales);
    assert.deepEqual(outliers, expected.outliers, `${expected.country}/${expected.segment} outliers`);
  }
  assert.equal(program.markConfigs.main.boxPlot.series, "segment");
  // One body, whisker, cap pair and median per category and series.
  for (const id of ["main", "mainWhisker", "mainWhiskerLowerCap", "mainWhiskerUpperCap", "mainMedian"]) {
    assert.equal(items(program, id).length, 9, id);
  }
  assert.equal(items(program, "mainOutliers").length, 2);
});

test("the boxes of a category stand side by side in its band, every part in its box's slot", () => {
  // Without guides, no legend narrows the split plot against the plain one.
  const program = box({ color: "segment", guides: false });
  const plain = box({ guides: false });
  // The ungrouped boxes stand on the category centres; the band is the category step.
  const centres = Object.fromEntries(COUNTRIES.map((country, index) => [country, center(items(plain, "main")[index])]));
  const band = program.resolvedScales[layer(program).encoding.x.scale].bandwidth;
  const summary = dataset(program, "mainSummaryData").values;
  const bodies = items(program, "main");
  for (const country of COUNTRIES) {
    const own = summary.map((row, index) => ({ row, index })).filter(({ row }) => row.country === country)
      .map(({ row, index }) => ({ segment: row.segment, left: bodies[index].properties.x,
        right: bodies[index].properties.x + bodies[index].properties.width, index }))
      .sort((left, right) => left.left - right.left);
    assert.deepEqual(own.map(entry => entry.segment), SEGMENTS, country);
    for (const entry of own) {
      assert.ok(entry.left >= centres[country] - band / 2 - 1e-9 && entry.right <= centres[country] + band / 2 + 1e-9,
        `${country}/${entry.segment} stays in its band`);
    }
    for (let index = 1; index < own.length; index += 1) {
      assert.ok(own[index - 1].right <= own[index].left + 1e-9, `${country} boxes do not overlap`);
    }
    for (const entry of own) {
      const middle = (entry.left + entry.right) / 2;
      near(items(program, "mainWhisker")[entry.index].properties.x1, middle, "whisker on its box");
      const lowerCap = items(program, "mainWhiskerLowerCap")[entry.index].properties;
      near((lowerCap.x1 + lowerCap.x2) / 2, middle, "cap on its box");
      const median = items(program, "mainMedian")[entry.index].properties;
      near(median.x1, entry.left, "median spans its box");
      near(median.x2, entry.right, "median spans its box");
    }
  }
  // Each box takes the band fraction of its slot, not of the whole band.
  near(bodies[0].properties.width, 0.7 * band / SEGMENTS.length, "box width");
  // An outlier stands over the box of its own category and series.
  const outliers = dataset(program, "mainOutlierData").values;
  outliers.forEach((outlier, index) => {
    const owner = summary.findIndex(row => row.country === outlier.country && row.segment === outlier.segment);
    near(pointCenter(items(program, "mainOutliers")[index]), center(bodies[owner]), "outlier over its box");
  });
});

test("the series is said at creation, appended by encodeColor or by editPlot, with its legend", () => {
  const created = box({ color: "segment", guides: {} });
  assert.deepEqual(legendLabels(created), SEGMENTS);
  const appended = box({ guides: {} }).encodeColor({ target: "main", field: "segment" });
  const edited = box({ guides: {} }).editPlot({ target: "main", color: "segment" });
  assert.equal(renderToSVG(appended), renderToSVG(created));
  assert.equal(renderToSVG(edited), renderToSVG(created));
  // Like every create facade, a box plot made without `guides` draws the
  // default guides, and its series brings its legend either way; one made
  // with `guides: false` gains none.
  const unstated = box({ color: "segment" });
  assert.deepEqual(legendLabels(unstated), SEGMENTS);
  assert.equal(renderToSVG(box().encodeColor({ target: "main", field: "segment" })), renderToSVG(unstated));
  const bare = box({ color: "segment", guides: false });
  assert.deepEqual(legendLabels(bare), []);
  assert.equal(renderToSVG(box({ guides: false }).encodeColor({ target: "main", field: "segment" })), renderToSVG(bare));
});

test("turning a split box plot moves its series offsets to the other axis and back", () => {
  const program = box({ color: "segment", guides: false });
  const parts = ["main", "mainWhisker", "mainWhiskerLowerCap", "mainWhiskerUpperCap", "mainOutliers"];
  const turned = program.editPlot({ orientation: "horizontal" });
  for (const id of parts) {
    assert.equal(layer(turned, id).encoding.yOffset?.field, "segment", id);
    assert.equal(layer(turned, id).encoding.xOffset, undefined, id);
  }
  const bodies = items(turned, "main").map(item => item.properties);
  const summary = dataset(turned, "mainSummaryData").values;
  for (const country of COUNTRIES) {
    const own = bodies.filter((_, index) => summary[index].country === country).sort((left, right) => left.y - right.y);
    for (let index = 1; index < own.length; index += 1) {
      assert.ok(own[index - 1].y + own[index - 1].height <= own[index].y + 1e-9, `${country} boxes do not overlap`);
    }
  }
  assert.equal(renderToSVG(turned.editPlot({ orientation: "vertical" })), renderToSVG(program));
});

test("a colour on the category paints one box per category, as before", () => {
  const plain = box({ guides: {} });
  const painted = box({ color: "country", guides: {} });
  for (const candidate of painted.semanticSpec.layers) {
    assert.equal(candidate.encoding?.xOffset, undefined, candidate.id);
    assert.equal(candidate.encoding?.yOffset, undefined, candidate.id);
  }
  assert.equal(painted.markConfigs.main.boxPlot.series, undefined);
  assert.equal(dataset(painted, "mainSummaryData").values.length, COUNTRIES.length);
  assert.deepEqual(dataset(painted, "mainSummaryData").values, dataset(plain, "mainSummaryData").values);
  // Without guides (no legend takes room) the boxes stand exactly where the plain ones do.
  const geometry = program => items(program, "main").map(({ properties: { x, y, width, height } }) => ({ x, y, width, height }));
  assert.deepEqual(geometry(box({ color: "country", guides: false })), geometry(box({ guides: false })));
  assert.equal(new Set(items(painted, "main").map(item => item.properties.fill)).size, COUNTRIES.length);
  assert.deepEqual(legendLabels(painted), COUNTRIES);
  // Appended, the category colour brings its legend as on every mark;
  // a box made with `guides: false` gains none.
  assert.deepEqual(legendLabels(box().encodeColor({ target: "main", field: "country" })), COUNTRIES);
  assert.deepEqual(legendLabels(box({ guides: false }).encodeColor({ target: "main", field: "country" })), []);
});

test("removing the series colour returns the plot to one box per category", () => {
  for (const guides of [undefined, {}]) {
    const options = guides === undefined ? {} : { guides };
    const split = box({ color: "segment", ...options });
    const released = split.removeEncoding({ target: "main", channel: "color" });
    assert.equal(renderToSVG(released), renderToSVG(box(options)), JSON.stringify(options));
    assert.equal(released.semanticSpec.scales.some(scale => scale.id === "mainOffset"), false);
  }
});

test("the author's earlier decisions stay with a split box plot", () => {
  // Category order given before the split.
  const ordered = box().orderCategories({ target: "main", channel: "x", values: ["US", "KR", "JP"] })
    .encodeColor({ target: "main", field: "segment" });
  assert.deepEqual(ordered.resolvedScales[layer(ordered).encoding.x.scale].domain, ["US", "KR", "JP"]);
  assert.equal(items(ordered, "main").length, 9);
  // Part styles given before the split.
  const styled = box().editBoxPlot({ outlier: { fill: "#ff0000" } }).encodeColor({ target: "main", field: "segment" });
  assert.deepEqual(items(styled, "mainOutliers").map(item => item.properties.fill), ["#ff0000", "#ff0000"]);
  // A statistic revised after the split keeps the series.
  const minmax = box({ color: "segment" }).editBoxPlot({ whisker: { type: "minmax" } });
  assert.equal(dataset(minmax, minmax.markConfigs.main.boxPlot.summaryId).values.length, 9);
  assert.equal(layer(minmax).encoding.xOffset.field, "segment");
  const remeasured = box({ color: "segment" }).editBoxPlot({ y: { field: "sales", scale: { zero: true } } });
  assert.equal(items(remeasured, "main").length, 9);
  assert.equal(layer(remeasured, "mainWhisker").encoding.xOffset.field, "segment");
  // A filter keeps the outliers of the boxes it keeps, by category and series.
  const filtered = box({ color: "segment" }).filterMarks({ target: "main", field: "segment", op: "eq", value: "a" });
  assert.equal(items(filtered, "main").length, 3);
  const kept = filtered.semanticSpec.datasets.find(candidate => candidate.id === layer(filtered, "mainOutliers").data);
  assert.deepEqual(kept.values.map(row => [row.country, row.segment]), [["KR", "a"]]);
});

test("a violin plot split by a series takes one density per category and series, side by side", () => {
  const program = violin({ color: "segment", guides: {} });
  const densities = dataset(program, layer(program).data).values;
  // The density of one category and series is the density of its rows alone.
  for (const segment of SEGMENTS) {
    const alone = chart().createCanvas({ width: 560, height: 380 })
      .createData({ id: "raw", values: rows.filter(row => row.segment === segment) })
      .createViolinPlot({ id: "main", x: "country", y: "sales", density: { bandwidth: 6, extent: [0, 280] } });
    const expected = dataset(alone, layer(alone).data).values;
    for (const country of COUNTRIES) {
      const own = densities.filter(row => row.country === country && row.segment === segment)
        .map(({ segment: _segment, ...row }) => row);
      assert.deepEqual(own, expected.filter(row => row.country === country), `${country}/${segment}`);
    }
  }
  const paths = items(program, "main");
  assert.equal(paths.length, 9);
  assert.equal(layer(program).encoding.xOffset.field, "segment");
  assert.deepEqual(legendLabels(program), SEGMENTS);
  const extent = item => {
    const xs = item.properties.commands.filter(command => Number.isFinite(command.x)).map(command => command.x);
    return [Math.min(...xs), Math.max(...xs)];
  };
  const band = program.resolvedScales[layer(program).encoding.x.scale].bandwidth;
  const slot = program.resolvedScales[layer(program).encoding.xOffset.scale].bandwidth;
  near(slot, band / SEGMENTS.length, "slot");
  for (let category = 0; category < COUNTRIES.length; category += 1) {
    const own = paths.slice(category * 3, category * 3 + 3).map(extent).sort((left, right) => left[0] - right[0]);
    for (const [left, right] of own) assert.ok(right - left <= slot + 1e-9, "a violin stays in its slot");
    for (let index = 1; index < own.length; index += 1) assert.ok(own[index - 1][1] <= own[index][0] + 1e-9, "no overlap");
  }
  // Appended, edited and created splits are one picture; turning moves the offset.
  const plain = violin({ guides: {} });
  assert.equal(renderToSVG(plain.encodeColor({ target: "main", field: "segment" })), renderToSVG(program));
  const turned = program.editPlot({ orientation: "horizontal" });
  assert.equal(layer(turned).encoding.yOffset.field, "segment");
  assert.equal(layer(turned).encoding.xOffset, undefined);
  assert.equal(renderToSVG(turned.editPlot({ orientation: "vertical" })), renderToSVG(program));
  // Removing the colour returns one violin per category.
  assert.equal(renderToSVG(program.removeEncoding({ target: "main", channel: "color" })), renderToSVG(plain));
  // A colour on the category or the split still paints without a series.
  const painted = violin({ color: "country" });
  assert.equal(layer(painted).encoding.xOffset, undefined);
  assert.equal(items(painted, "main").length, 3);
  const halves = chart().createCanvas({ width: 560, height: 380 })
    .createData({ id: "raw", values: rows.filter(row => row.segment !== "c") })
    .createViolinPlot({ id: "main", x: "country", y: "sales", split: { field: "segment" }, color: "segment" });
  assert.equal(layer(halves).encoding.xOffset, undefined);
  assert.equal(items(halves, "main").length, 6);
});

test("kinds without a series still say so", () => {
  const typed = { x: { field: "country", fieldType: "nominal" }, y: { field: "sales", fieldType: "quantitative" } };
  const gradient = source().createGradientPlot({ id: "main", ...typed });
  assert.equal(rejection(() => gradient.encodeColor({ target: "main", field: "segment" })).reason, "no-series");
  assert.throws(() => source().createRaincloudPlot({ id: "main", category: "country", value: "sales", color: "segment" }),
    /color must encode its category field/);
});
