import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// One rule for a statistic a group does not define (a deviation or a
// confidence bound of one value): the group has no item. No mark is drawn for
// it and it is absent from the automatic axis and legend, whatever the plot
// kind and whichever request led there (create, editPlot, switchMark, a
// filter). Only an area that says `missing: "break"` keeps the group as a gap.
// When no group defines the statistic the request is refused as
// `statistic-undefined`, and the call the refusal names draws.
const rows = [
  { g: "a", s: "p", v: 3, w: 1 }, { g: "a", s: "p", v: 5, w: 2 }, { g: "a", s: "q", v: 9, w: 3 },
  { g: "b", s: "p", v: 4, w: 5 },
  { g: "c", s: "q", v: 2, w: 1 }, { g: "c", s: "q", v: 8, w: 4 }
];
// Group "b" has two rows until a filter on `w` leaves it one.
const filterable = [...rows, { g: "b", s: "q", v: 6, w: 9 }];
// No group has two rows.
const single = [{ g: "a", s: "p", v: 1, w: 1 }, { g: "b", s: "p", v: 2, w: 1 }, { g: "c", s: "q", v: 3, w: 1 }];
const base = (values = rows) => chart().createCanvas({ width: 420, height: 320 }).createData({ id: "d", values });
const X = { field: "g", fieldType: "nominal" };
const STATISTICS = ["ciLower", "ciUpper", "stdev", "variance", "stderr", { op: "ciLower", level: 0.9 }];
const nameOf = statistic => typeof statistic === "string" ? statistic : statistic.op;

// `category`: the scale the categories sit on. `items`: how many items the
// mark has when "a" and "c" are drawn and "b" is not.
const KINDS = {
  bar: { create: (program, aggregate) => program.createBarPlot({ data: "d", x: X, y: { field: "v", aggregate } }),
    id: "barPlot", category: "x", items: 2 },
  line: { create: (program, aggregate) => program.createLinePlot({ data: "d", x: X, y: { field: "v", aggregate } }),
    id: "linePlot", category: "x", items: 1 },
  area: { create: (program, aggregate) => program.createAreaPlot({ data: "d", x: X, y: { field: "v", aggregate } }),
    id: "areaPlot", category: "x", items: 1 },
  radar: { create: (program, aggregate) => program.createRadarPlot({ data: "d", category: { field: "g" }, value: { field: "v", aggregate } }),
    id: "radarPlot", category: "theta", items: 1, fixedSpokes: true },
  heatmap: { create: (program, aggregate) => program.createHeatmap({ data: "d", x: X, y: X, color: { field: "v", aggregate } }),
    id: "heatmap", category: "x", items: 2 },
  // A scatter plot draws one mark per row: its statistic is a summary the
  // plot owns, made when a summarized plot is redrawn as points.
  point: { create: (program, aggregate) => program.createBarPlot({ data: "d", x: X, y: { field: "v", aggregate: "mean" } })
    .switchMark({ to: "point", aggregate }), id: "barPlot", category: "x", items: 2, switched: true }
};

const details = action => {
  try { action(); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; }
  return assert.fail("expected the call to be refused");
};
const domain = (program, scale) => program.resolvedScales[scale].domain;
const items = (program, id) => program.graphicSpec.objects[id].items;
const axisLabels = (program, id) => program.graphicSpec.objects[id]?.items.map(item => item.properties.text);

function assertOmitted(program, kind, label, categories = ["a", "c"]) {
  assert.deepEqual(domain(program, kind.category), categories, `${label}: categories on the ${kind.category} scale`);
  assert.equal(items(program, kind.id).length, kind.items, `${label}: items drawn`);
  assert.ok(!JSON.stringify(program.graphicSpec.objects[kind.id]).includes("NaN"), `${label}: no undefined coordinate`);
  if (kind.category === "x") assert.deepEqual(axisLabels(program, "xAxisLabels"), categories, `${label}: axis labels`);
}

test("a plot made with a statistic one group does not define leaves that group out, for every kind and statistic", () => {
  for (const [name, kind] of Object.entries(KINDS)) {
    for (const statistic of STATISTICS) {
      assertOmitted(kind.create(base(), statistic), kind, `${name} ${JSON.stringify(statistic)}`);
    }
  }
});

test("a plot drawn with a mean takes the appended statistic and leaves the undefined group out", () => {
  for (const [name, kind] of Object.entries(KINDS)) {
    if (kind.switched) continue;
    for (const statistic of STATISTICS) {
      const drawn = kind.create(base(), "mean");
      assert.deepEqual(domain(drawn, kind.category), ["a", "b", "c"]);
      assertOmitted(drawn.editPlot({ aggregate: statistic }), kind, `${name} editPlot aggregate ${nameOf(statistic)}`);
      assertOmitted(drawn.editPlot({ value: { aggregate: statistic } }), kind, `${name} editPlot value ${nameOf(statistic)}`);
    }
  }
});

test("a summarized plot redrawn as another kind keeps leaving the undefined group out", () => {
  const SWITCHES = { bar: ["line", "area", "point"], line: ["bar", "area", "point"], area: ["bar", "line", "point"] };
  for (const [from, targets] of Object.entries(SWITCHES)) {
    for (const to of targets) {
      for (const statistic of STATISTICS) {
        const expected = { ...KINDS[to], id: KINDS[from].id };
        // The statistic was stated before the switch, or is stated with it.
        assertOmitted(KINDS[from].create(base(), statistic).switchMark({ to }), expected, `${from}(${nameOf(statistic)}) -> ${to}`);
        assertOmitted(KINDS[from].create(base(), "mean").switchMark({ to, aggregate: statistic }), expected,
          `${from}(mean) -> ${to} ${nameOf(statistic)}`);
      }
    }
  }
});

test("a filter that leaves a group one row leaves that group out", () => {
  for (const [name, kind] of Object.entries(KINDS)) {
    for (const statistic of ["ciLower", "stdev"]) {
      const made = name === "point"
        ? base(filterable).createBarPlot({ data: "d", x: X, y: { field: "v", aggregate: statistic } }).switchMark({ to: "point" })
        : kind.create(base(filterable), statistic);
      assert.deepEqual(domain(made, kind.category), ["a", "b", "c"], `${name}: every group drawn before the filter`);
      const filtered = made.filterMarks({ field: "w", op: "lt", value: 5 });
      // A radar keeps the spokes it was made with under a filter: its spoke
      // order is a stated domain, and a filter does not restate it.
      assertOmitted(filtered, kind, `${name} ${statistic} filtered`, kind.fixedSpokes ? ["a", "b", "c"] : ["a", "c"]);
    }
  }
});

test("a radar keeps its spokes for a group a filter empties, whether the rows or the statistic went missing", () => {
  const withMean = KINDS.radar.create(base(filterable), "mean").filterMarks({ field: "g", op: "neq", value: "b" });
  const withBound = KINDS.radar.create(base(filterable), "ciLower").filterMarks({ field: "w", op: "lt", value: 5 });
  assert.deepEqual(domain(withMean, "theta"), ["a", "b", "c"]);
  assert.deepEqual(domain(withBound, "theta"), domain(withMean, "theta"));
  assert.equal(items(withBound, "radarPlot").length, items(withMean, "radarPlot").length);
});

test("an area that breaks at missing values keeps the undefined group on the axis as a gap", () => {
  const five = ["a", "b", "c", "d", "e"].flatMap(g => g === "c" ? [{ g, v: 4 }] : [{ g, v: 2 }, { g, v: 6 }]);
  const joined = base(five).createAreaPlot({ data: "d", x: X, y: { field: "v", aggregate: "stdev" } });
  const broken = base(five).createAreaPlot({ data: "d", x: X, y: { field: "v", aggregate: "stdev" }, missing: "break" });
  assert.deepEqual(domain(joined, "x"), ["a", "b", "d", "e"]);
  assert.equal(items(joined, "areaPlot").length, 1);
  assert.deepEqual(domain(broken, "x"), ["a", "b", "c", "d", "e"]);
  assert.equal(items(broken, "areaPlot").length, 2);
  // Appended to an area drawn with a mean, the same statistic breaks the same way.
  const appended = base(five).createAreaPlot({ data: "d", x: X, y: { field: "v", aggregate: "mean" }, missing: "break" })
    .editPlot({ aggregate: "stdev" });
  assert.deepEqual(domain(appended, "x"), ["a", "b", "c", "d", "e"]);
  assert.equal(items(appended, "areaPlot").length, 2);
});

test("a series whose every group is undefined has no legend entry in any kind", () => {
  const values = [{ g: "a", s: "p", v: 1 }, { g: "a", s: "p", v: 3 }, { g: "b", s: "p", v: 2 }, { g: "b", s: "p", v: 5 },
    { g: "a", s: "q", v: 4 }, { g: "b", s: "q", v: 6 }];
  const y = { field: "v", aggregate: "ciLower" };
  const coloured = {
    bar: program => program.createBarPlot({ data: "d", x: X, y, color: "s" }),
    line: program => program.createLinePlot({ data: "d", x: X, y, color: "s" }),
    area: program => program.createAreaPlot({ data: "d", x: X, y, color: "s" }),
    point: program => program.createBarPlot({ data: "d", x: X, y: { field: "v", aggregate: "mean" }, color: "s" })
      .switchMark({ to: "point", aggregate: "ciLower" })
  };
  for (const [name, create] of Object.entries(coloured)) {
    const program = create(base(values));
    assert.deepEqual(domain(program, "color"), ["p"], `${name}: colour domain`);
    assert.deepEqual(domain(program, "x"), ["a", "b"], `${name}: categories`);
    const legend = Object.entries(program.graphicSpec.objects).find(([id]) => /LegendLabels$/.test(id));
    assert.deepEqual(legend[1].items.map(item => item.properties.text), ["p"], `${name}: legend labels`);
  }
  // Grouped bars give the series that is drawn the whole band.
  const bars = coloured.bar(base(values));
  assert.deepEqual(domain(bars, "xOffset"), ["p"]);
  // A heatmap's second category is an axis: the row of cells is left out of it.
  const heatmap = base(values).createHeatmap({ data: "d", x: X, y: { field: "s", fieldType: "nominal" }, color: y });
  assert.deepEqual(domain(heatmap, "y"), ["p"]);
});

test("a statistic no group defines is refused by name, and the call the refusal names draws", () => {
  for (const [name, kind] of Object.entries(KINDS)) {
    if (kind.switched) continue;
    for (const statistic of STATISTICS) {
      const made = details(() => kind.create(base(single), statistic));
      const label = `${name} ${nameOf(statistic)}`;
      assert.equal(made.code, "invalid-value", label);
      assert.equal(made.reason, "statistic-undefined", label);
      assert.equal(nameOf(made.statistic), nameOf(statistic), label);
      assert.equal(made.field, "v", label);
      assert.deepEqual(made.candidates, ["mean", "median", "sum", "min", "max"], label);
      assert.equal(made.use, kind.create(base(single), "mean").materializationConfigs.plots[kind.id].action, label);
      assert.match(made.message, new RegExp(`The statistic ${nameOf(statistic)}\\(v\\) is undefined for every one of the \\d groups`), label);
      assert.match(made.message, /aggregate: "mean"/, label);
      assert.doesNotMatch(made.message, /at row \d/, `${label}: speaks of groups, not rows of an internal table`);

      // The append-only case: the chart drew with a mean.
      const drawn = kind.create(base(single), "mean");
      const edited = details(() => drawn.editPlot({ aggregate: statistic }));
      assert.equal(edited.reason, "statistic-undefined", `${label} editPlot`);
      assert.equal(edited.use, "editPlot", `${label} editPlot`);
      assert.match(edited.message, /editPlot\(\{ aggregate: "mean" \}\)/, `${label} editPlot`);
      assert.equal(domain(drawn.editPlot({ aggregate: "median" }), kind.category).length, 3);
    }
  }
});

test("a filter that leaves no group with the statistic is refused with the statistic change that lets it through", () => {
  const filter = { field: "w", op: "lt", value: 2 };
  for (const [name, kind] of Object.entries(KINDS)) {
    const made = name === "point"
      ? base(filterable).createBarPlot({ data: "d", x: X, y: { field: "v", aggregate: "ciLower" } }).switchMark({ to: "point" })
      : kind.create(base(filterable), "ciLower");
    const refused = details(() => made.filterMarks(filter));
    assert.equal(refused.code, "invalid-value", name);
    assert.equal(refused.reason, "statistic-undefined", name);
    assert.equal(refused.target, kind.id, name);
    if (name === "point") {
      assert.equal(refused.use, "switchMark");
      assert.match(refused.message, /switchMark\(\{ target: "barPlot", to: "point", aggregate: "mean" \}\)/);
      assert.equal(items(made.switchMark({ target: kind.id, to: "point", aggregate: "mean" }).filterMarks(filter), kind.id).length, 2);
    } else {
      assert.equal(refused.use, "editPlot", name);
      assert.match(refused.message, new RegExp(`editPlot\\(\\{ target: "${kind.id}", aggregate: "mean" \\}\\)`), name);
      const filtered = made.editPlot({ target: kind.id, aggregate: "mean" }).filterMarks(filter);
      assert.ok(items(filtered, kind.id).length >= 1, name);
    }
    assert.equal(made.filterMarks({ field: "w", op: "lt", value: 5 }).semanticSpec.layers.length, made.semanticSpec.layers.length);
  }
});

test("a mark given the statistic by its encoder is refused the same way", () => {
  const bar = base(single).createBarMark({ id: "m", data: "d" }).encodeX({ field: "g", fieldType: "nominal" });
  const refused = details(() => bar.encodeY({ field: "v", aggregate: "stdev" }));
  assert.equal(refused.reason, "statistic-undefined");
  assert.equal(refused.use, "encodeY");
  assert.match(refused.message, /^Bar mark "m" has no complete aggregate values\. The statistic stdev\(v\) is undefined for every one of the 3 groups/);
  assert.equal(items(bar.encodeY({ field: "v", aggregate: "mean" }), "m").length, 3);

  const line = base(single).createLineMark({ id: "m", data: "d" }).encodeX({ field: "g", fieldType: "nominal" });
  const lineRefused = details(() => line.encodeY({ field: "v", aggregate: "stdev" }));
  assert.equal(lineRefused.reason, "statistic-undefined");
  assert.equal(lineRefused.use, "encodeY");
  assert.equal(items(line.encodeY({ field: "v", aggregate: "mean" }), "m").length, 1);

  // Bars binned along a position and measured by a statistic: bins without
  // it draw nothing, and when that is every bin the mark says so.
  const binned = base(single).createBarMark({ id: "m", data: "d" }).encodeX({ field: "v", bin: { maxBins: 5 } });
  const binRefused = details(() => binned.encodeY({ field: "w", aggregate: "stdev" }));
  assert.equal(binRefused.reason, "statistic-undefined");
  assert.equal(binRefused.use, "encodeY");
  assert.equal(items(binned.encodeY({ field: "w", aggregate: "mean" }), "m").length, 3);
});

test("a radar that would lose a spoke in one series says which groups lack the statistic", () => {
  const values = [];
  for (const s of ["p", "q"]) for (const g of ["a", "b", "c"]) for (const i of [1, 2]) {
    if (!(s === "p" && g === "b" && i === 2)) values.push({ g, s, v: i * 3 + g.charCodeAt(0) % 5 });
  }
  const options = aggregate => ({ data: "d", category: { field: "g" }, value: { field: "v", aggregate }, color: "s" });
  const drawn = base(values).createRadarPlot(options("mean"));
  for (const refused of [
    details(() => base(values).createRadarPlot(options("ciLower"))),
    details(() => drawn.editPlot({ aggregate: "ciLower" }))
  ]) {
    assert.equal(refused.code, "invalid-value");
    assert.equal(refused.reason, "statistic-undefined");
    assert.match(refused.message, /g "b", s "p"/);
    assert.doesNotMatch(refused.message, /at row \d/);
  }
  assert.equal(details(() => drawn.editPlot({ aggregate: "ciLower" })).use, "editPlot");
  assert.equal(items(drawn.editPlot({ aggregate: "median" }), "radarPlot").length, 2);
});

test("an interval about a mean leaves a group of one value out, and is refused when no group has two", () => {
  const drawn = base().createIntervalPlot({ data: "d", x: X, y: { field: "v" } });
  assert.deepEqual(domain(drawn, "intervalPlotX"), ["a", "c"]);
  assert.equal(items(drawn, "intervalPlotInterval").length, 2);
  assert.equal(items(drawn, "intervalPlot").length, 2);

  const refused = details(() => base(single).createIntervalPlot({ data: "d", x: X, y: { field: "v" } }));
  assert.equal(refused.code, "invalid-value");
  assert.equal(refused.reason, "statistic-undefined");
  assert.deepEqual(refused.candidates, ["iqr"]);
  assert.equal(refused.use, "createIntervalPlot");
  assert.match(refused.message, /createIntervalPlot\(\{ y: \{ center: "median", extent: "iqr" \} \}\)/);
  const median = base(single).createIntervalPlot({ data: "d", x: X, y: { field: "v", center: "median", extent: "iqr" } });
  assert.equal(items(median, "intervalPlotInterval").length, 3);

  // An error bar added to bars: the bar of one value has no interval, and
  // bars of one value each have none to add.
  const bars = values => base(values).createBarPlot({ data: "d", x: X, y: { field: "v", aggregate: "mean" } });
  const some = bars(rows).createErrorBar({});
  assert.equal(items(some, "barPlot").length, 3);
  assert.equal(items(some, "errorBar").length, 2);
  const none = details(() => bars(single).createErrorBar({}));
  assert.equal(none.reason, "statistic-undefined");
  assert.equal(none.use, "createErrorBar");
  assert.match(none.message, /createErrorBar\(\{ y: \{ center: "median", extent: "iqr" \} \}\)/);
  assert.equal(items(bars(single).createErrorBar({ y: { center: "median", extent: "iqr" } }), "errorBar").length, 3);
});

test("kinds that draw a fixed list of statistics refuse the others by that list, never as an unexplained failure", () => {
  const requests = {
    dot: statistic => base().createDotPlot({ data: "d", category: "g", value: "v", summary: statistic }),
    lollipop: statistic => base().createLollipopPlot({ data: "d", category: "g", value: "v", summary: statistic }),
    pie: statistic => base().createPiePlot({ data: "d", category: "g", value: "v", aggregate: statistic }),
    rose: statistic => base().createRosePlot({ data: "d", category: "g", value: "v", aggregate: statistic }),
    radialBar: statistic => base().createRadialBarPlot({ data: "d", category: "g", value: "v", aggregate: statistic }),
    dotEdited: statistic => base().createDotPlot({ data: "d", category: "g", value: "v", summary: "mean" }).editPlot({ aggregate: statistic }),
    pieEdited: statistic => base().createPiePlot({ data: "d", category: "g", value: "v" }).editPlot({ aggregate: statistic }),
    pieSwitched: statistic => KINDS.bar.create(base(), statistic).switchMark({ to: "pie" }),
    dotSwitched: statistic => KINDS.bar.create(base(), statistic).switchMark({ to: "dot" })
  };
  for (const [name, request] of Object.entries(requests)) {
    for (const statistic of ["ciLower", "stdev", "variance"]) {
      const refused = details(() => request(statistic));
      assert.notEqual(refused.code, "action-failed", `${name} ${statistic}: ${refused.message}`);
      assert.equal(typeof refused.reason, "string", `${name} ${statistic}: ${refused.message}`);
    }
  }
});
