import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/ChartProgram.js";
import { assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";

function program() {
  return chart()
    .createCanvas({ width: 300, height: 220, margin: 60 })
    .createData({ id: "data", values: [{ x: 0, y: 5 }, { x: 10, y: 15 }] })
    .createPointMark({ id: "points" })
    .encodeX({ field: "x" })
    .encodeY({ field: "y" });
}

test("infers a fieldless row-count summary title and preserves explicit titles", () => {
  const base = chart()
    .createCanvas({ width: 400, height: 300, margin: 65 })
    .createData({ id: "observations", values: [{ weather: "rain" }, { weather: "sun" }, { weather: "rain" }] })
    .createSummaryData({ id: "counts", source: "observations", groupBy: ["weather"], aggregates: [{ op: "count", as: "count" }] })
    .createBarPlot({ id: "plot", data: "counts", x: "weather", y: "count", guides: false });
  const guided = base.createGuides();
  assert.equal(guided.semanticSpec.guides.axis.y.title, "count");
  assert.equal(guided.graphicSpec.objects.yAxisTitle.properties.text, "count");
  assert.equal(guided.editYAxisTitle({ text: "Observations" }).graphicSpec.objects.yAxisTitle.properties.text, "Observations");
  assert.equal(base.semanticSpec.guides.axis, undefined);
});

test("ECDF guides use source-facing titles through measure revisions", () => {
  const original = chart().createCanvas({ width: 600, height: 450, margin: 100 })
    .createData({ values: [{ income: 1, weight: 5 }, { income: 2, weight: 8 }, { income: 3, weight: 10 }] })
    .createECDFPlot({ id: "plot", field: "income" });
  assert.equal(original.graphicSpec.objects.xAxisTitle.properties.text, "income");
  assert.equal(original.graphicSpec.objects.yAxisTitle.properties.text, "Cumulative probability");
  const edited = original.editECDFPlot({ target: "plot", field: "weight" });
  assert.equal(edited.graphicSpec.objects.xAxisTitle.properties.text, "weight");
  assert.equal(original.graphicSpec.objects.xAxisTitle.properties.text, "income");
});

test("gradient bounds and center infer one source title in either orientation", () => {
  for (const horizontal of [false, true]) for (const center of [false, {}]) {
    const category = { field: "group", fieldType: "nominal" };
    const axis = horizontal ? "x" : "y";
    const original = chart().createCanvas({ width: 600, height: 450, margin: 100 })
      .createData({ values: [
        { group: "A", value: 1, other: 4 }, { group: "A", value: 2, other: 8 },
        { group: "B", value: 3, other: 6 }, { group: "B", value: 4, other: 10 }
      ] })
      .createGradientPlot({ id: "plot", x: horizontal ? "value" : category,
        y: horizontal ? category : "value", center, guides: false });
    const guided = original.createGuides();
    assert.equal(guided.semanticSpec.guides.axis[axis].title, "value");
    assert.equal(guided.graphicSpec.objects[`${axis}AxisTitle`].properties.text, "value");
    const edited = guided.editGradientPlot({ target: "plot", [axis]: { field: "other" } });
    assert.equal(edited.graphicSpec.objects[`${axis}AxisTitle`].properties.text, "other");
    assert.equal(guided.graphicSpec.objects[`${axis}AxisTitle`].properties.text, "value");
    const titled = guided[horizontal ? "editXAxisTitle" : "editYAxisTitle"]({ text: "Custom" });
    assert.equal(titled.editGradientPlot({ target: "plot", [axis]: { field: "other" } })
      .graphicSpec.objects[`${axis}AxisTitle`].properties.text, "Custom");
  }
});

test("infers title text and materializes centered x/y titles", () => {
  const before = program();
  const result = before.createXAxisTitle().createYAxisTitle();

  assert.equal(result.semanticSpec.guides.axis.x.title, "x");
  assert.equal(result.semanticSpec.guides.axis.y.title, "y");
  assert.deepEqual(result.graphicSpec.objects.xAxisTitle.properties, {
    x: 150, y: 202, text: "x", fill: "#334155", fontSize: 13,
    fontFamily: "sans-serif", fontWeight: 600, textAlign: "center",
    textBaseline: "middle", rotation: 0
  });
  assert.equal(result.graphicSpec.objects.yAxisTitle.properties.x, 8);
  assert.equal(result.graphicSpec.objects.yAxisTitle.properties.y, 110);
  assert.equal(result.graphicSpec.objects.yAxisTitle.properties.rotation, -Math.PI / 2);
  assert.equal(before.semanticSpec.guides.axis, undefined);
});

test("supports start/end and numeric data-space title locations", () => {
  const result = program()
    .createXAxisTitle({ text: "Start", at: "start" })
    .createYAxisTitle({ text: "Ten", at: 10, rotation: 0, offset: 42 });

  assert.equal(result.graphicSpec.objects.xAxisTitle.properties.x, 60);
  assert.equal(result.graphicSpec.objects.yAxisTitle.properties.y, 110);
  assert.equal(result.graphicSpec.objects.yAxisTitle.properties.rotation, 0);
});

test("centers titles without overflowing a finite same-sign scale range", () => {
  const maximum = Number.MAX_VALUE;
  const result = chart()
    .createCanvas({
      width: maximum,
      height: 200,
      margin: { top: 10, right: 0, bottom: 60, left: maximum / 2 }
    })
    .createData({ values: [{ x: 0 }, { x: 1 }] })
    .createPointMark()
    .encodeX({ field: "x" })
    .createXAxisTitle({ text: "x" });

  assert.equal(
    result.graphicSpec.objects.xAxisTitle.properties.x,
    maximum / 2 + maximum / 4
  );
});

test("edits semantic text and appearance while preserving earlier programs", () => {
  const created = program().createXAxisTitle();
  const edited = created.editXAxisTitle({ text: "Horizontal", at: "end", color: "black" });
  const node = edited.trace.children.at(-1);

  assert.equal(edited.semanticSpec.guides.axis.x.title, "Horizontal");
  assert.equal(edited.graphicSpec.objects.xAxisTitle.properties.x, 240);
  assert.equal(edited.graphicSpec.objects.xAxisTitle.properties.fill, "black");
  assert.equal(created.semanticSpec.guides.axis.x.title, "x");
  assert.equal(node.children[0].op, "editSemantic");
});

test("rematerializes titles and validates invalid at values", () => {
  const created = program().createXAxisTitle({ at: "center" });
  const resized = created.editCanvas({
    width: 400,
    margin: { top: 20, right: 20, bottom: 60, left: 60 }
  });

  assert.equal(resized.graphicSpec.objects.xAxisTitle.properties.x, 220);
  assert.equal(resized.graphicSpec.objects.xAxisTitle.properties.y, 202);
  assert.throws(() => program().createXAxisTitle({ at: 20 }), /inside the scale domain/);
  assert.throws(() => program().createXAxisTitle({ at: "middle" }), /start, center, end/);
});

test("creates mirrored titles and preserves explicit rotation across position edits", () => {
  const base = chart()
    .createCanvas({
      width: 260,
      height: 180,
      margin: { top: 60, right: 70, bottom: 30, left: 70 }
    })
    .createData({ id: "data", values: [{ x: 0, y: 5 }, { x: 10, y: 15 }] })
    .createPointMark({ id: "points" })
    .encodeX({ field: "x" })
    .encodeY({ field: "y" });
  const created = base
    .createXAxisTitle({ position: "top" })
    .createYAxisTitle({ position: "right" });

  assert.equal(created.graphicSpec.objects.xAxisTitle.properties.y, 18);
  assert.equal(created.graphicSpec.objects.yAxisTitle.properties.x, 242);
  assert.equal(created.graphicSpec.objects.yAxisTitle.properties.rotation, Math.PI / 2);

  const inferred = created.editYAxisTitle({ position: "left" });
  assert.equal(inferred.graphicSpec.objects.yAxisTitle.properties.rotation, -Math.PI / 2);
  const explicit = created
    .editYAxisTitle({ rotation: 0 })
    .editYAxisTitle({ position: "left" });
  assert.equal(explicit.graphicSpec.objects.yAxisTitle.properties.rotation, 0);
  assert.equal(created.guideConfigs.axis.y.title.position, "right");
});

test("preserves explicit y-title rotation through repeated data-space locations", () => {
  const created = program().createYAxisTitle({ rotation: 0, at: 5 });
  const moved = created.editYAxisTitle({ at: 15 });
  const rotated = moved.editYAxisTitle({ rotation: Math.PI / 4, at: 10 });
  const final = rotated.editYAxisTitle({ at: "end" });

  assert.equal(moved.graphicSpec.objects.yAxisTitle.properties.rotation, 0);
  assert.equal(rotated.graphicSpec.objects.yAxisTitle.properties.rotation, Math.PI / 4);
  assert.equal(final.graphicSpec.objects.yAxisTitle.properties.rotation, Math.PI / 4);
  assert.equal(created.guideConfigs.axis.y.title.at, 5);
});

test("accepts explicit axis-title rotation units while preserving numeric radians", () => {
  const degrees = program().createYAxisTitle({
    rotation: { value: 90, unit: "degrees" }
  });
  assert.equal(degrees.graphicSpec.objects.yAxisTitle.properties.rotation, Math.PI / 2);
  const edited = degrees.editYAxisTitle({
    rotation: { value: -45, unit: "degrees" }
  });
  assert.equal(edited.graphicSpec.objects.yAxisTitle.properties.rotation, -Math.PI / 4);
  assert.equal(degrees.graphicSpec.objects.yAxisTitle.properties.rotation, Math.PI / 2);
  const radians = program().createYAxisTitle({ rotation: Math.PI / 4 });
  assert.equal(radians.graphicSpec.objects.yAxisTitle.properties.rotation, Math.PI / 4);
  assert.throws(() => program().createYAxisTitle({
    rotation: { value: 90, unit: "turns" }
  }), /radians.*degrees/);
});

test("rejects mirrored titles when the requested margin is too small", () => {
  const cramped = program().editCanvas({
    width: 200,
    height: 120,
    margin: 10,
    layout: "strict"
  });
  assert.throws(
    () => cramped.createXAxisTitle({ position: "top" }),
    /does not fit the Canvas margin/
  );
  assert.throws(
    () => cramped.createYAxisTitle({ position: "right" }),
    /does not fit the Canvas margin/
  );
  assert.throws(
    () => cramped.createXAxisTitle(),
    /does not fit the Canvas margin/
  );
  assert.throws(
    () => cramped.createYAxisTitle(),
    /does not fit the Canvas margin/
  );
});

for (const channel of ["X", "Y"]) {
  test(`accepts a ${channel.toLowerCase()}-axis title in the actual gap between sparse labels`, () => {
    const base = chart()
      .createCanvas({ layout: "strict", width: 400, height: 300, margin: { left: 200, right: 40, top: 40, bottom: 40 } })
      .createData({ values: [{ x: 0, y: 0 }, { x: 10, y: 10 }] })
      .createPointMark()
      .encodeX({ field: "x", scale: { domain: [0, 10] } })
      .encodeY({ field: "y", scale: { domain: [0, 10] } });
    const labels = { values: [0, 10], fontSize: 12, offset: 12 };
    const title = { text: "Gap", fontSize: 12, offset: 14, rotation: 0 };
    const snapshot = stateSnapshot(base.graphicSpec);
    const labelsFirst = base[`create${channel}AxisLabels`](labels)[`create${channel}AxisTitle`](title);
    const titleFirst = base[`create${channel}AxisTitle`](title)[`create${channel}AxisLabels`](labels);
    const prefix = channel.toLowerCase();
    assert.deepEqual(labelsFirst.graphicSpec.objects[`${prefix}AxisTitle`], titleFirst.graphicSpec.objects[`${prefix}AxisTitle`]);
    assert.deepEqual(labelsFirst.graphicSpec.objects[`${prefix}AxisLabels`], titleFirst.graphicSpec.objects[`${prefix}AxisLabels`]);
    assertStateUnchanged(base.graphicSpec, snapshot);
    assert.throws(() => labelsFirst[`edit${channel}AxisTitle`]({ at: 0 }), /overlaps the axis labels/);
    assert.equal(labelsFirst.guideConfigs.axis[prefix].title.at, "center");
  });
}


test("filtered revised box owners retain the source measure title", () => {
  const original = chart().createCanvas({width:600,height:450,margin:90})
    .createData({values:["A","B"].flatMap((category,index)=>[1,2,3,4,20].map(value=>({category,value,width:value/2+index})))})
    .createBoxPlot({id:"plot",x:{field:"category",fieldType:"nominal"},y:{field:"value"},guides:false})
    .editBoxPlot({target:"plot",whisker:{type:"minmax"}})
    .editBoxPlot({target:"plot",y:{field:"width",fieldType:"quantitative"}});
  const filtered=original.filterMarks({target:"plot",channel:"x",op:"eq",value:"A",mode:"replace"}).createGuides();
  assert.equal(filtered.graphicSpec.objects.yAxisTitle.properties.text,"width");
  assert.equal(filtered.graphicSpec.objects.plot.items.length,1);
  assert.equal(filtered.graphicSpec.objects.plotMedian.items.length,1);
  assert.equal(filtered.removeMarkFilter({target:"plot"}).graphicSpec.objects.yAxisTitle.properties.text,"width");
  assert.equal(original.graphicSpec.objects.plot.items.length,2);
});

test("filtered aggregate summaries keep derived titles instead of internal output fields", () => {
  const p=chart().createCanvas({width:500,height:400,margin:70})
    .createData({values:[{category:"A",amount:2},{category:"B",amount:8}]})
    .createSummaryData({id:"totals",groupBy:["category"],aggregates:[{op:"sum",field:"amount",as:"computed_total"}]})
    .createBarPlot({id:"plot",data:"totals",x:"category",y:"computed_total",guides:false})
    .filterMarks({target:"plot",channel:"x",op:"eq",value:"A"}).createGuides();
  assert.equal(p.graphicSpec.objects.yAxisTitle.properties.text,"sum(amount)");
});
