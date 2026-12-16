import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { describeAction } from "ggaction/inspection";
import { getErrorDetails } from "ggaction/diagnostics";

// A request is read in the words its author has: a field by name alone, a
// role by the word every plot answers to, and a turn stated beside either.
// What inspection says about such a request is what running it does.

const COUNTRIES = ["JP", "KR", "US", "DE"];
const rows = Array.from({ length: 48 }, (_, index) => ({
  country: COUNTRIES[index % 4],
  segment: ["a", "b"][index % 2],
  sales: 10 + (index * 7) % 23,
  units: 1 + (index * 5) % 17,
  day: `2024-0${1 + index % 6}-01`,
  year: 2018 + index % 6,
  reading: index === 5 ? "n/a" : index
}));

const base = () => chart().createCanvas().createData({ id: "rows", values: rows });
const bars = () => base().createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" } });
const layer = (program, id = "main") => program.semanticSpec.layers.find(candidate => candidate.id === id);
const position = (program, channel) => {
  const { field, fieldType, aggregate } = layer(program).encoding[channel];
  return { field, fieldType, ...(aggregate === undefined ? {} : { aggregate }) };
};
const details = run => {
  try { run(); } catch (error) { return { message: error.message, ...getErrorDetails(error) }; }
  return assert.fail("Expected the call to be refused.");
};

test("a position named by its field alone takes the type its values have", () => {
  const made = {
    line: (x, y = "sales") => base().createLinePlot({ id: "main", x, y }),
    area: (x, y = "sales") => base().createAreaPlot({ id: "main", x, y }),
    scatter: (x, y = "sales") => base().createScatterPlot({ id: "main", x, y }),
    lineMark: x => base().createLineMark({ id: "main" }).encodeX({ field: x }).encodeY({ field: "sales" }),
    pointMark: x => base().createPointMark({ id: "main" }).encodeX({ field: x }).encodeY({ field: "sales" })
  };
  for (const [name, make] of Object.entries(made)) {
    // Text names categories, dates lie on a time axis, numbers measure.
    const categories = make("country");
    assert.equal(position(categories, "x").fieldType, "nominal", name);
    assert.equal(categories.resolvedScales[layer(categories).encoding.x.scale].type, "point", name);
    const dates = make("day");
    assert.equal(position(dates, "x").fieldType, "temporal", name);
    assert.equal(dates.resolvedScales[layer(dates).encoding.x.scale].type, "time", name);
    assert.equal(position(make("year"), "x").fieldType, "quantitative", name);
  }
  assert.equal(position(base().createScatterPlot({ id: "main", x: "units", y: "country" }), "y").fieldType, "nominal");
  // A mark that stands on a band reads a date as the band it stands on.
  assert.equal(position(base().createBarPlot({ id: "main", x: "day", y: "sales" }), "x").fieldType, "nominal");
  assert.equal(position(base().createBarMark({ id: "main" }).encodeX({ field: "day" }).encodeY({ field: "sales" }), "x")
    .fieldType, "nominal");
});

test("a stated type is kept, and values that do not agree name the row that does not fit", () => {
  const typed = base().createPointMark({ id: "main" })
    .encodeX({ field: "year", fieldType: "nominal" }).encodeY({ field: "sales" });
  assert.equal(position(typed, "x").fieldType, "nominal");
  // A channel keeps the type it has when another field is named on it.
  assert.equal(position(typed.encodeX({ field: "units" }), "x").fieldType, "nominal");
  assert.throws(() => base().createLinePlot({ id: "main", x: "reading", y: "sales" }),
    /Field "reading" must contain a finite number at row 5\./);
  // A field being summarized is a measure whatever it is called.
  assert.deepEqual(position(base().createLinePlot({ id: "main", x: "country", y: { field: "sales", aggregate: "mean" } }), "y"),
    { field: "sales", fieldType: "quantitative", aggregate: "mean" });
});

test("a role restated beside a turn is the plot's role before it turns", () => {
  const turned = (changes, plot = bars()) => plot.editPlot({ orientation: "horizontal", ...changes });
  assert.deepEqual(position(turned({ aggregate: "mean" }), "x"), { field: "sales", fieldType: "quantitative", aggregate: "mean" });
  assert.equal(position(turned({ aggregate: "mean" }), "y").field, "country");
  assert.deepEqual(position(turned({ value: "units" }), "x"), { field: "units", fieldType: "quantitative", aggregate: "sum" });
  assert.deepEqual(position(turned({ value: { field: "units", aggregate: "mean" } }), "x"),
    { field: "units", fieldType: "quantitative", aggregate: "mean" });
  assert.equal(position(turned({ category: "segment" }), "y").field, "segment");
  assert.equal(position(turned({ category: "segment" }), "x").field, "sales");
  // A position stated literally is the position of the plot as it will be.
  assert.deepEqual(position(turned({ x: { field: "units", aggregate: "mean" } }), "x"),
    { field: "units", fieldType: "quantitative", aggregate: "mean" });
  // Turning back, and a turn the plot already has, read the same way.
  const back = turned({}).editPlot({ orientation: "vertical", aggregate: "mean" });
  assert.equal(position(back, "x").field, "country");
  assert.equal(position(back, "y").aggregate, "mean");
  assert.equal(position(bars().editPlot({ orientation: "vertical", aggregate: "mean" }), "y").aggregate, "mean");

  const line = base().createLinePlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" } });
  assert.equal(position(turned({ aggregate: "mean" }, line), "x").aggregate, "mean");
  assert.equal(position(turned({ aggregate: "mean" }, line), "y").field, "country");
  const strip = base().createStripPlot({ id: "main", x: "country", y: "sales" });
  assert.equal(position(turned({ category: "segment" }, strip), "y").field, "segment");
  const box = turned({ value: "units" }, base().createBoxPlot({ id: "main", x: "country", y: "sales" }));
  assert.equal(box.markConfigs.main.boxPlot.orientation, "horizontal");
  assert.equal(layer(box).encoding.y.field, "country");
});

test("a kind laid along a measure tells its two positions apart by the axis named", () => {
  const refused = details(() => bars().switchMark({ to: "regression" }));
  assert.equal(refused.reason, "role-missing");
  assert.equal(refused.optionPath, "x");
  // The fields that measure, and not the one the plot already shows.
  assert.deepEqual(refused.candidates, ["units", "year"]);
  // The call the refusal names is the call that works.
  const drawn = bars().switchMark({ to: "regression", [refused.optionPath]: refused.candidates[0] });
  assert.equal(layer(drawn).encoding.x.field, "units");
  assert.equal(layer(drawn).encoding.y.field, "sales");
  // The other axis is the value: the plot still has nothing to lie along.
  assert.equal(details(() => bars().switchMark({ to: "regression", y: "units" })).reason, "role-missing");
  const scatter = base().createScatterPlot({ id: "main", x: "units", y: "sales" }).switchMark({ to: "regression" });
  assert.equal(layer(scatter).encoding.x.field, "units");
});

test("a date axis handed to a kind that stands on categories is read as its dates", () => {
  const line = base().createLinePlot({ id: "main", x: "day", y: "sales" });
  assert.equal(position(line, "x").fieldType, "temporal");
  for (const to of ["bar", "dot", "box", "strip"]) {
    const switched = line.switchMark({ to });
    const x = layer(switched).encoding.x;
    assert.equal(x.fieldType, "nominal", to);
    assert.equal(switched.resolvedScales[x.scale].domain.length, 6, to);
  }
  // A kind that draws along a time axis keeps it.
  assert.equal(position(line.switchMark({ to: "area" }), "x").fieldType, "temporal");
  assert.equal(position(line.switchMark({ to: "point" }), "x").fieldType, "temporal");
  // A date named beside the new kind is where its marks stand, as when it is made afresh.
  const overTime = bars().switchMark({ to: "line", x: "day" });
  assert.deepEqual(position(overTime, "x"), { field: "day", fieldType: "temporal" });
  assert.equal(position(overTime, "y").field, "sales");
  const named = details(() => base().createHistogram({ id: "main", field: "sales" }).switchMark({ to: "bar" }));
  assert.equal(named.reason, "role-missing");
  assert.ok(named.candidates.includes("day") && named.candidates.includes("country"));
  assert.equal(named.candidates.includes("units"), false);
});

test("inspection reads the options of editPlot and switchMark from the create action they restate", () => {
  const histogram = base().createHistogram({ id: "main", field: "sales" });
  const pie = base().createPiePlot({ id: "main", category: "country", value: "sales" });
  const box = base().createBoxPlot({ id: "main", x: "country", y: "sales" });
  const cases = [
    [bars(), "editPlot", { aggregate: "mean" }],
    [bars(), "editPlot", { y: { field: "units", aggregate: "mean" } }],
    [bars(), "editPlot", { orientation: "horizontal", aggregate: "mean" }],
    [bars(), "editPlot", { nonsense: 1 }],
    [bars(), "editPlot", { maxBins: 5 }],
    [histogram, "editPlot", { maxBins: 5 }],
    [histogram, "editPlot", { field: "units" }],
    [pie, "editPlot", { value: "units" }],
    [box, "editPlot", { y: "units" }],
    [bars(), "switchMark", { to: "line" }],
    [bars(), "switchMark", { to: "line", aggregate: "mean" }],
    [bars(), "switchMark", { to: "pie", aggregate: "sum" }],
    [bars(), "switchMark", { to: "histogram", maxBins: 5 }],
    [bars(), "switchMark", { to: "box", color: false }],
    [bars(), "switchMark", { to: "line", nonsense: 1 }],
    [bars(), "switchMark", { to: "nope" }]
  ];
  for (const [program, action, options] of cases) {
    let runs = true;
    try { program[action](options); } catch { runs = false; }
    const label = `${action} ${JSON.stringify(options)}`;
    const executed = describeAction(program, { action, options, execute: true });
    assert.equal(executed.applicability === "supported", runs, label);
    // A request that runs is never refused for the words it uses.
    if (runs) assert.equal(describeAction(program, { action, options }).applicability, "supported", label);
  }
  // An option of another kind's create action is not a word of this plot.
  const foreign = describeAction(bars(), { action: "editPlot", options: { maxBins: 5 } });
  assert.equal(foreign.applicability, "incompatible");
  assert.equal(foreign.findings[0].reason, "unknown-option");
  // The definitions listed are the ones the request may use.
  const offered = describeAction(bars(), { action: "switchMark", options: { to: "histogram" } })
    .parameterDefinitions.map(definition => definition.path);
  for (const word of ["to", "target", "orientation", "field", "maxBins", "aggregate", "category", "color"]) {
    assert.ok(offered.includes(word), word);
  }
  assert.equal(offered.includes("id"), false);
  assert.equal(describeAction(bars(), { action: "switchMark", options: {} }).applicability, "needs-input");
});
