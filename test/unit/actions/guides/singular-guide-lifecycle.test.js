import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

// A chart has at most one title, one legend per mark, and one line, tick set,
// label set, title and grid per axis. A request about one of them is the same
// request whether or not an earlier step already made it.

const rows = ["North", "South", "East", "West"].flatMap((region, r) =>
  ["Retail", "Online"].map((channel, c) => ({ region, channel, sales: 20 + r * 7 + c * 5 })));

const plot = guides => chart()
  .createCanvas({ width: 640, height: 420 })
  .createData({ values: rows })
  .createBarPlot({ x: "region", y: { field: "sales", aggregate: "sum" }, color: "channel", guides });

// One source per shape: two builds differ in their generated data identity.
const bare = plot(false);
const complete = plot(undefined);

const state = program => ({
  semantic: program.semanticSpec,
  graphics: program.graphicSpec,
  guides: program.guideConfigs,
  title: program.titleConfig
});

const EDITS = [
  ["editTitle", { text: "Sales by region" }, "createTitle"],
  ["editXAxisTitle", { text: "Region" }, "createXAxisTitle"],
  ["editYAxisTitle", { text: "Sales" }, "createYAxisTitle"],
  ["editXAxisLabels", { fontSize: 12 }, "createXAxisLabels"],
  ["editYAxisLabels", { fontSize: 12 }, "createYAxisLabels"],
  ["editXAxisTicks", { length: 8 }, "createXAxisTicks"],
  ["editYAxisTicks", { length: 8 }, "createYAxisTicks"],
  ["editXAxisLine", { color: "#111827" }, "createXAxisLine"],
  ["editYAxisLine", { color: "#111827" }, "createYAxisLine"],
  ["editHorizontalGrid", { color: "#d1d5db" }, "createHorizontalGrid"],
  ["editVerticalGrid", { color: "#d1d5db" }, "createVerticalGrid"]
];

test("an edit of a missing singular guide makes it with those options", () => {
  for (const [edit, options, create] of EDITS) {
    const edited = bare[edit](options);
    assert.deepEqual(state(edited), state(bare[create](options)), edit);
    // The same request again is an ordinary edit that changes nothing.
    assert.deepEqual(state(edited[edit](options)), state(edited), `${edit} twice`);
  }
});

test("an edit of an existing singular guide still only patches it", () => {
  const before = complete;
  const after = before.editYAxisTitle({ fontSize: 15 });
  assert.equal(after.semanticSpec.guides.axis.y.title, before.semanticSpec.guides.axis.y.title);
  assert.equal(after.guideConfigs.axis.y.title.fontSize, 15);
  assert.equal(after.guideConfigs.axis.y.title.color, before.guideConfigs.axis.y.title.color);
});

test("aggregate axis edits make the components they name", () => {
  const edited = bare.editXAxis({ title: { text: "Region" }, labels: { fontSize: 12 } });
  assert.equal(edited.semanticSpec.guides.axis.x.title, "Region");
  assert.equal(edited.guideConfigs.axis.x.labels.fontSize, 12);
  assert.equal(edited.graphicSpec.objects.xAxisLine, undefined);
  assert.deepEqual(state(bare.editXAxis({ title: false, labels: false })), state(bare));
});

test("a legend edit makes the legend its mark can have", () => {
  const edited = bare.editLegend({ position: "bottom" });
  assert.deepEqual(state(edited), state(bare.createLegend({ position: "bottom" })));
  assert.deepEqual(state(edited.editLegend({ position: "bottom" })), state(edited));

  const plain = chart().createCanvas({ width: 640, height: 420 }).createData({ values: rows })
    .createBarPlot({ x: "region", y: { field: "sales", aggregate: "sum" }, guides: false });
  assert.throws(() => plain.editLegend({ position: "bottom" }), error => {
    assert.match(error.message, /no legend to edit .* no mark with a color or stroke encoding/);
    assert.equal(getErrorDetails(error).reason, "missing-resource");
    return true;
  });
});

test("a title edit that cannot name the title says what is missing", () => {
  assert.throws(() => bare.editTitle({ fontSize: 20 }), error => {
    assert.match(error.message, /editTitle\(\{ text \}\)/);
    // editTitle makes the title it edits; what it lacks is the text.
    assert.equal(getErrorDetails(error).reason, "required-option");
    assert.deepEqual(getErrorDetails(error).candidates, ["text"]);
    return true;
  });
  const titled = bare.editTitle({ text: "Sales", subtitle: "By region" });
  assert.equal(titled.semanticSpec.title.subtitle, "By region");
});

test("removing a guide that is not there changes nothing", () => {
  const REMOVALS = [
    ["removeTitle", {}], ["removeLegend", {}], ["removeXAxis", {}], ["removeYAxis", {}],
    ["removeGrid", {}], ["removeGrid", { horizontal: true }], ["removeGrid", { vertical: true }]
  ];
  for (const [remove, options] of REMOVALS) {
    assert.deepEqual(state(bare[remove](options)), state(bare), remove);
    // Removing twice is removing once.
    const once = complete.editTitle({ text: "Sales" })[remove](options);
    assert.deepEqual(state(once[remove](options)), state(once), `${remove} twice`);
  }
});

test("creating a guide that is there revises it, and only a different binding is rejected", () => {
  const CREATES = [
    ["createTitle", { text: "Sales" }, { text: "Profit" }, "editTitle"],
    ["createXAxisTitle", { text: "Region" }, { text: "Area" }, "editXAxisTitle"],
    ["createHorizontalGrid", {}, { color: "#d1d5db" }, "editHorizontalGrid"]
  ];
  for (const [create, options, revision, edit] of CREATES) {
    const source = bare[create](options);
    // The same request again says nothing new.
    assert.deepEqual(state(source[create](options)), state(source), `${create} twice`);
    // A request that says something new is that edit.
    assert.deepEqual(state(source[create](revision)), state(source[edit](revision)), `${create} revises`);
  }
  // Aggregates complete what is missing and keep what is there.
  for (const create of ["createAxes", "createGrid", "createLegend", "createGuides"]) {
    assert.deepEqual(state(complete[create]()), state(complete), `${create} on a complete chart`);
  }
  const lined = bare.createXAxisLine();
  assert.deepEqual(lined.createAxes().graphicSpec.objects.xAxisLine, lined.graphicSpec.objects.xAxisLine);
  // A guide cannot be made a second time for another scale: that is not the guide that is there.
  const grid = bare.createHorizontalGrid();
  assert.throws(() => grid.createHorizontalGrid({ scale: "x" }), error => {
    assert.equal(getErrorDetails(error).reason, "duplicate-resource");
    assert.equal(getErrorDetails(error).use, "editHorizontalGrid");
    return true;
  });
});

test("the order of guide requests does not decide whether they succeed", () => {
  const steps = [
    program => program.editTitle({ text: "Sales by region" }),
    program => program.editLegend({ position: "bottom" }),
    program => program.editXAxisTitle({ text: "Region" }),
    program => program.editHorizontalGrid({ color: "#d1d5db" }),
    program => program.removeGrid({ vertical: true })
  ];
  const orders = [[0, 1, 2, 3, 4], [4, 3, 2, 1, 0], [2, 0, 4, 1, 3], [1, 3, 0, 4, 2]];
  const results = orders.map(order => order.reduce((program, index) => steps[index](program), bare));
  for (const result of results.slice(1)) {
    assert.deepEqual(result.semanticSpec.guides, results[0].semanticSpec.guides);
    assert.deepEqual(result.semanticSpec.title, results[0].semanticSpec.title);
  }
});

test("polar axes and grids follow the same lifecycle", () => {
  const pie = chart().createCanvas({ width: 520, height: 520 })
    .createData({ values: rows })
    .createPiePlot({ category: "region", value: "sales" });
  assert.equal(pie.graphicSpec.objects.thetaAxisLabels, undefined);

  for (const [edit, options, create] of [
    ["editThetaAxisLabels", { fontSize: 12 }, "createThetaAxisLabels"],
    ["editThetaAxisLine", { color: "#111827" }, "createThetaAxisLine"],
    ["editThetaAxisTicks", { length: 8 }, "createThetaAxisTicks"],
    ["editThetaGrid", { color: "#d1d5db" }, "createThetaGrid"]
  ]) {
    const made = pie[edit](options);
    assert.deepEqual(state(made), state(pie[create](options)), edit);
    assert.deepEqual(state(made[edit](options)), state(made), `${edit} twice`);
    assert.deepEqual(state(made[create](options)), state(made), `${create} on an existing guide`);
  }

  // The aggregate editor makes the components it names and skips removals of
  // the ones that are not there.
  const labelled = pie.editThetaAxis({ labels: { fontSize: 12 } });
  assert.ok(labelled.graphicSpec.objects.thetaAxisLabels);
  assert.equal(labelled.graphicSpec.objects.thetaAxisLine, undefined);
  assert.deepEqual(state(pie.editThetaAxis({ labels: false, line: false })), state(pie));
  assert.deepEqual(state(pie.removeThetaAxis()), state(pie));
  assert.deepEqual(state(labelled.removeThetaAxis().removeThetaAxis()), state(pie));

  // What cannot be made says what it needs.
  assert.throws(() => pie.editRadialGrid({ color: "#d1d5db" }), /requires a stored radius encoding/);
});

test("a font-size edit carries a stored line height that it would outgrow", () => {
  const wrapped = complete.editXAxisLabels({ maxWidth: 72, wrap: "word", lineHeight: 14 });
  assert.equal(wrapped.guideConfigs.axis.x.labels.fontSize, 12);

  const larger = wrapped.editXAxisLabels({ fontSize: 18 });
  assert.equal(larger.guideConfigs.axis.x.labels.lineHeight, 21);
  // A line height that still covers the text is the author's and stays.
  assert.equal(wrapped.editXAxisLabels({ fontSize: 9 }).guideConfigs.axis.x.labels.lineHeight, 14);
  // Naming a line height that cannot cover the text is still a contradiction.
  assert.throws(() => wrapped.editXAxisLabels({ fontSize: 18, lineHeight: 14 }), /lineHeight must cover fontSize/);

  const titled = complete.createTitle({ text: "Sales by region and channel", maxWidth: 200, lineHeight: 33 });
  assert.equal(titled.titleConfig.titleStyle.fontSize, 22);
  assert.equal(titled.editTitle({ titleStyle: { fontSize: 44 } }).titleConfig.lineHeight, 66);
  assert.equal(titled.editTitle({ titleStyle: { fontSize: 16 } }).titleConfig.lineHeight, 33);
});
