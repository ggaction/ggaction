import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// A decision authored earlier must not make an unrelated later edit fail.
// Each case authors one decision, then appends an ordinary edit.

const COUNTRIES = ["JP", "KR", "US", "DE"];
const YEARS = [2021, 2022, 2023, 2024];

const rows = COUNTRIES.flatMap((country, c) => YEARS.flatMap((year, y) => [0, 1, 2].map(rep => ({
  country,
  segment: rep === 0 ? "a" : "b",
  year,
  sales: 100 + c * 40 + y * 300 + rep * 15,
  price: 2 + c + y + rep
}))));

// Two observations far above the rest, both in 2024, so narrowing the years
// removes every box outlier.
const withOutliers = [
  ...rows,
  { country: "KR", segment: "a", year: 2024, sales: 9000, price: 3 },
  { country: "US", segment: "b", year: 2024, sales: 9500, price: 4 }
];

function base(values = rows) {
  return chart()
    .createCanvas({ plot: { width: 480, height: 280 } })
    .createData({ id: "raw", values })
    .filterData({ id: "selected", source: "raw", field: "year", range: { min: 2021, max: 2024 } });
}

function bars(values) {
  return base(values).createBarPlot({
    id: "main", data: "selected", x: "country", y: { field: "sales", aggregate: "sum" }
  });
}

function narrowYears(program, max = 2021) {
  return program.editFilteredData({
    target: "selected", field: "year", range: { min: 2021, max }, dependents: "recompute"
  });
}

function itemCount(program, id) {
  return program.graphicSpec.objects[id].items.length;
}

function layer(program, id = "main") {
  return program.semanticSpec.layers.find(candidate => candidate.id === id);
}

test("a listed tick sample stays valid when the data narrows the domain", () => {
  const sampled = bars()
    .editYAxisTicksAndLabels({ values: [0, 2000, 4000] })
    .editGrid({ horizontal: { values: [0, 2000, 4000] } });
  assert.equal(itemCount(sampled, "yAxisTicks"), 3);

  const narrowed = narrowYears(sampled);
  const [, high] = narrowed.resolvedScales.y.domain;
  assert.ok(high < 2000);
  // One listed value is all the domain still covers, which would leave the
  // axis unreadable: it shows its own samples, as many as were listed, and the
  // decision is kept.
  for (const id of ["yAxisTicks", "yAxisLabels", "horizontalGridLines"]) {
    assert.ok(itemCount(narrowed, id) >= 2, id);
  }
  assert.equal(itemCount(narrowed, "yAxisTicks"), itemCount(narrowed, "yAxisLabels"));
  assert.equal(itemCount(narrowed, "yAxisTicks"), itemCount(narrowed, "horizontalGridLines"));
  assert.deepEqual(narrowed.guideConfigs.axis.y.ticks.values, [0, 2000, 4000]);

  // Widening the data again brings the full sample back.
  const widened = narrowYears(narrowed, 2024);
  for (const id of ["yAxisTicks", "yAxisLabels", "horizontalGridLines"]) {
    assert.equal(itemCount(widened, id), 3, id);
  }
});

test("a listed tick sample stays valid when the measure changes", () => {
  const sampled = bars().editYAxisTicksAndLabels({ values: [0, 2000, 4000] });
  const repriced = sampled.encodeY({ target: "main", field: "price", aggregate: "mean" });
  assert.ok(itemCount(repriced, "yAxisTicks") >= 2);
  assert.equal(itemCount(repriced, "yAxisLabels"), itemCount(repriced, "yAxisTicks"));
  assert.deepEqual(repriced.guideConfigs.axis.y.ticks.values, [0, 2000, 4000]);
});

test("listed values the domain still covers are the ones drawn", () => {
  const sampled = bars().editYAxisTicksAndLabels({ values: [0, 500, 1000, 4000] });
  const narrowed = narrowYears(sampled);
  const [, high] = narrowed.resolvedScales.y.domain;
  const covered = [0, 500, 1000, 4000].filter(value => value <= high);
  assert.ok(covered.length >= 2 && covered.length < 4);
  assert.equal(itemCount(narrowed, "yAxisTicks"), covered.length);
});

test("a category list that names nothing the axis shows gives way to its categories", () => {
  const listed = bars().editXAxisTicksAndLabels({ values: [bars().resolvedScales.x.domain[0]] });
  assert.equal(itemCount(listed, "xAxisLabels"), 1);
  const edited = listed.editPlot({ x: "segment" });
  assert.equal(itemCount(edited, "xAxisLabels"), edited.resolvedScales[layer(edited).encoding.x.scale].domain.length);
});

test("a listed value outside the current domain is still rejected when it is authored", () => {
  assert.throws(() => bars().editYAxisTicks({ values: [0, 999999] }), /Tick values must be inside the scale domain/);
  assert.throws(() => bars().editYAxisLabels({ values: [0, 999999] }), /values must be inside the scale domain/);
  assert.throws(() => bars().editGrid({ horizontal: { values: [0, 999999] } }), /Grid values must be inside the scale domain/);
  assert.throws(() => bars().editXAxisTicks({ values: ["KR", "ZZ"] }), /Tick values must be inside the scale domain/);
});

test("ticks and labels edited one at a time keep one shared sample", () => {
  const ticksFirst = bars().editYAxisTicks({ count: 3 });
  assert.equal(itemCount(ticksFirst, "yAxisTicks"), itemCount(ticksFirst, "yAxisLabels"));
  assert.equal(ticksFirst.guideConfigs.axis.y.labels.count, 3);

  const labelsFirst = bars().editYAxisLabels({ values: [0, 2000] });
  assert.equal(itemCount(labelsFirst, "yAxisTicks"), 2);
  assert.deepEqual(labelsFirst.guideConfigs.axis.y.ticks.values, [0, 2000]);

  // The next unrelated guide edit is accepted on either route.
  for (const program of [ticksFirst, labelsFirst]) {
    assert.doesNotThrow(() => program.editYAxisTitle({ text: "Sales" }).editGrid({ horizontal: { color: "#cbd5e1" } }));
  }
});

test("a listed category order follows re-encoding and narrower data", () => {
  const ordered = bars().orderCategories({ target: "main", values: ["US", "KR"] });
  assert.deepEqual(ordered.resolvedScales.x.domain, ["US", "KR", "JP", "DE"]);

  // A different categorical field has none of the listed values: no failure.
  const segments = ordered.encodeX({ target: "main", field: "segment" });
  assert.deepEqual(segments.resolvedScales.x.domain, ["a", "b"]);

  // Returning to the field restores the listed sequence.
  const back = segments.encodeX({ target: "main", field: "country" });
  assert.deepEqual(back.resolvedScales.x.domain, ["US", "KR", "JP", "DE"]);

  const fewer = ordered.filterData({ id: "few", source: "selected", field: "country", oneOf: ["KR", "JP"] })
    .editSemantic({ property: "layer[main].data", value: "few" })
    .rematerializeBarMark({ id: "main" });
  assert.deepEqual(fewer.resolvedScales.x.domain, ["KR", "JP"]);
});

test("a category order and an explicit scale domain do not exclude each other", () => {
  const reversed = ["DE", "US", "KR", "JP"];
  const ordered = bars().orderCategories({ target: "main", values: ["US", "KR"] });

  // A listed domain states its own sequence and replaces the order rule.
  const explicit = ordered.editScale({ id: "x", domain: reversed });
  assert.deepEqual(explicit.resolvedScales.x.domain, reversed);
  assert.equal(layer(explicit).encoding.x.categoryOrder, undefined);

  // A later order rule sequences the categories the explicit domain holds.
  const resorted = explicit.orderCategories({ target: "main", by: "category", direction: "ascending" });
  assert.deepEqual(resorted.resolvedScales.x.domain, ["DE", "JP", "KR", "US"]);
});

test("orderCategories infers the channel when one position is categorical", () => {
  const vertical = bars().orderCategories({ target: "main", by: "category", direction: "descending" });
  assert.deepEqual(vertical.resolvedScales.x.domain, ["US", "KR", "JP", "DE"]);
  assert.deepEqual(vertical.removeCategoryOrder().resolvedScales.x.domain, COUNTRIES);

  const horizontal = base().createBarPlot({
    id: "main", data: "selected", y: "country", x: { field: "sales", aggregate: "sum" }
  }).orderCategories({ by: "category", direction: "descending" });
  assert.deepEqual(horizontal.resolvedScales.y.domain, ["US", "KR", "JP", "DE"]);

  assert.throws(() => bars().orderCategories({ target: "main", values: ["ZZ"] }), /Unknown category order value "ZZ"/);
});

test("a mark filter admits a later upstream data revision", () => {
  const cases = {
    line: program => program.createLinePlot({
      id: "main", data: "selected", x: "year", y: { field: "sales", aggregate: "mean" }, color: "country"
    }),
    bar: program => program.createBarPlot({
      id: "main", data: "selected", x: "country", y: { field: "sales", aggregate: "sum" }
    }),
    box: program => program.createBoxPlot({
      id: "main", data: "selected", x: { field: "country", fieldType: "nominal" }, y: { field: "sales" }
    })
  };
  for (const [name, create] of Object.entries(cases)) {
    const filtered = create(base(withOutliers)).filterMarks({
      target: "main", field: "country", op: "oneOf", values: ["KR", "US"]
    });
    const narrowed = narrowYears(filtered, 2022);
    assert.ok(narrowed.markConfigs.main.markFilter !== undefined, name);
    assert.deepEqual(
      [...new Set(narrowed.semanticSpec.datasets.find(d => d.id === layer(narrowed).data).values.map(row => row.country))].sort(),
      ["KR", "US"],
      name
    );
  }
});

test("a box plot keeps its mark filter when a revision leaves no outliers", () => {
  const filtered = base(withOutliers)
    .createBoxPlot({ id: "main", data: "selected", x: { field: "country", fieldType: "nominal" }, y: { field: "sales" } })
    .filterMarks({ target: "main", field: "country", op: "oneOf", values: ["KR", "US"] });
  assert.ok(itemCount(filtered, "mainOutliers") > 0);

  const narrowed = narrowYears(filtered, 2022);
  assert.equal(itemCount(narrowed, "mainOutliers"), 0);
  assert.ok(narrowed.markConfigs.main.markFilter !== undefined);

  const widened = narrowYears(narrowed, 2024);
  assert.ok(itemCount(widened, "mainOutliers") > 0);
});

test("a mark filter admits a later edit of the statistic it filters", () => {
  const keep = { target: "main", field: "country", op: "oneOf", values: ["KR", "US"] };
  const cases = {
    density: [
      program => program.createDensityPlot({ id: "main", data: "selected", field: "sales", groupBy: "country", color: "country" }),
      program => program.editDensity({ target: "main", bandwidth: 60 })
    ],
    violin: [
      program => program.createViolinPlot({
        id: "main", data: "selected", x: { field: "country", fieldType: "nominal" }, y: { field: "sales", fieldType: "quantitative" }
      }),
      program => program.editViolinPlot({ target: "main", density: { bandwidth: 60 } })
    ],
    box: [
      program => program.createBoxPlot({ id: "main", data: "selected", x: { field: "country", fieldType: "nominal" }, y: { field: "sales" } }),
      program => program.editBoxPlot({ target: "main", whisker: { factor: 3 } })
    ]
  };
  for (const [name, [create, edit]] of Object.entries(cases)) {
    const filtered = create(base(withOutliers)).filterMarks(keep);
    const edited = edit(filtered);
    assert.deepEqual(edited.markConfigs.main.markFilter.selectors, filtered.markConfigs.main.markFilter.selectors, name);
    assert.equal(layer(edited).data, layer(filtered).data, name);
    // The filter can still be released afterwards.
    assert.equal(edited.removeMarkFilter({ target: "main" }).markConfigs.main.markFilter, undefined, name);
  }
});

test("a literal reference never adds a category to its source axis", () => {
  const program = bars();
  assert.throws(
    () => program.createReferenceLine({ id: "ref", source: "main", x: 3 }),
    /x value 3 is not a category of scale "x".*space: "plot"/s
  );
  assert.throws(
    () => program.createReferenceLine({ id: "ref", source: "main", x: "ZZ" }),
    /x value "ZZ" is not a category of scale "x"/
  );
  const marked = program.createReferenceLine({ id: "ref", source: "main", x: "KR" });
  assert.deepEqual(marked.resolvedScales.x.domain, COUNTRIES);
  const measured = program.createReferenceLine({ id: "ref", source: "main", y: 1000 });
  assert.deepEqual(measured.resolvedScales.x.domain, COUNTRIES);
});
