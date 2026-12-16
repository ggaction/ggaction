import assert from "node:assert/strict";
import test from "node:test";
import { chart } from "../../../../src/ChartProgram.js";

function program() {
  return chart()
    .createCanvas({ layout: "strict",
      width: 250,
      height: 170,
      margin: { top: 10, right: 10, bottom: 60, left: 60 }
    })
    .createData({ id: "data", values: [{ x: 0, y: 5 }, { x: 10, y: 15 }] })
    .createPointMark({ id: "points" })
    .encodeX({ field: "x" })
    .encodeY({ field: "y" })
    .createXAxisTicks({ values: [0, 5, 10] })
    .createYAxisTicks({ values: [5, 10, 15] });
}

test("creates x/y labels from shared tick configurations", () => {
  const result = program().createXAxisLabels().createYAxisLabels();

  assert.deepEqual(
    result.graphicSpec.objects.xAxisLabels.items.map(child => child.properties.text),
    ["0", "5", "10"]
  );
  assert.deepEqual(
    result.graphicSpec.objects.yAxisLabels.items.map(child => child.properties.y),
    [110, 60, 10]
  );
  assert.equal(result.guideConfigs.axis.x.labels.mode, "values");
  assert.equal(result.graphicSpec.objects.xAxisLabels.items[0].properties.y, 128);
});

test("formats decimals and records nested graphical edits", () => {
  const base = chart()
    .createCanvas({ layout: "strict",
      width: 250,
      height: 170,
      margin: { top: 10, right: 10, bottom: 60, left: 60 }
    })
    .createData({ id: "data", values: [{ x: 0 }, { x: 1 }] })
    .createPointMark({ id: "points" })
    .encodeX({ field: "x" });
  const result = base.createXAxisLabels({ values: [0, 0.5, 1], format: { decimals: 1 } });
  const node = result.trace.children.at(-1);

  assert.deepEqual(
    result.graphicSpec.objects.xAxisLabels.items.map(child => child.properties.text),
    ["0.0", "0.5", "1.0"]
  );
  assert.deepEqual(node.children.map(child => child.op), ["editSemantic", "createGraphics", "editXAxisLabels"]);
});

test("rejects conflicts and rematerializes after Canvas edits", () => {
  assert.throws(() => program().createXAxisLabels({ count: 5 }), /conflicts with axis ticks/);
  const created = program().createXAxisLabels();
  const resized = created.editCanvas({
    width: 350,
    margin: { top: 20, right: 20, bottom: 70, left: 60 }
  });
  assert.equal(resized.graphicSpec.objects.xAxisLabels.items[0].properties.y, 118);
  assert.equal(created.graphicSpec.objects.xAxisLabels.items[0].properties.y, 128);
});

test("creates mirrored labels and edits their position and format immutably", () => {
  const base = chart()
    .createCanvas({ layout: "strict",
      width: 260,
      height: 180,
      margin: { top: 40, right: 60, bottom: 30, left: 60 }
    })
    .createData({ id: "data", values: [{ x: 0, y: 0 }, { x: 1, y: 1 }] })
    .createPointMark({ id: "points" })
    .encodeX({ field: "x" })
    .encodeY({ field: "y" });
  const created = base
    .createXAxisLabels({
      position: "top",
      values: [0, 0.5, 1],
      format: ".1f"
    })
    .createYAxisLabels({
      position: "right",
      values: [0, 0.5, 1],
      format: ".0%"
    });

  assert.equal(created.graphicSpec.objects.xAxisLabels.items[0].properties.y, 22);
  assert.equal(created.graphicSpec.objects.xAxisLabels.items[0].properties.textBaseline, "bottom");
  assert.deepEqual(
    created.graphicSpec.objects.yAxisLabels.items.map(child => child.properties.text),
    ["0%", "50%", "100%"]
  );
  assert.equal(created.graphicSpec.objects.yAxisLabels.items[0].properties.textAlign, "left");

  const edited = created
    .editXAxisLabels({ position: "bottom", format: ".2f" })
    .editYAxisLabels({ position: "left" });
  assert.equal(edited.graphicSpec.objects.xAxisLabels.items[0].properties.y, 168);
  assert.deepEqual(
    edited.graphicSpec.objects.xAxisLabels.items.map(child => child.properties.text),
    ["0.00", "0.50", "1.00"]
  );
  assert.equal(edited.graphicSpec.objects.yAxisLabels.items[0].properties.textAlign, "right");
  assert.equal(created.guideConfigs.axis.x.labels.position, "top");
});

test("switches y-label formats repeatedly and preserves font-weight boundaries", () => {
  const automatic = program().createYAxisLabels({ fontWeight: 100 });
  const percent = automatic.editYAxisLabels({ format: ".0%", fontWeight: 900 });
  const decimal = percent.editYAxisLabels({ format: ".1f" });
  const restored = decimal.editYAxisLabels({ format: "auto" });

  assert.equal(automatic.guideConfigs.axis.y.labels.fontWeight, 100);
  assert.equal(percent.guideConfigs.axis.y.labels.fontWeight, 900);
  assert.equal(percent.guideConfigs.axis.y.labels.format, ".0%");
  assert.equal(decimal.guideConfigs.axis.y.labels.format, ".1f");
  assert.equal(restored.guideConfigs.axis.y.labels.format, "auto");
  assert.equal(restored.graphicSpec.objects.yAxisLabels.items[0].properties.textAlign, "right");
});

test("rejects incompatible formats and insufficient mirrored label margins", () => {
  const temporal = chart()
    .createCanvas({ layout: "strict",
      width: 260,
      height: 140,
      margin: { top: 30, right: 40, bottom: 30, left: 40 }
    })
    .createData({
      id: "data",
      values: [{ date: "2020-01-01" }, { date: "2021-01-01" }]
    })
    .createPointMark({ id: "points" })
    .encodeX({ field: "date", fieldType: "temporal" });

  assert.deepEqual(
    temporal.createXAxisLabels({
      values: [Date.UTC(2020, 0, 1), Date.UTC(2021, 0, 1)],
      format: "%Y-%m-%d"
    }).graphicSpec.objects.xAxisLabels.items.map(child => child.properties.text),
    ["2020-01-01", "2021-01-01"]
  );
  assert.throws(
    () => temporal.createXAxisLabels({ format: ".1f" }),
    /supported time format/
  );
  assert.throws(
    () => program().createXAxisLabels({ position: "top" }),
    /do not fit the Canvas margin/
  );
  assert.throws(
    () => program().createYAxisLabels({ position: "right" }),
    /do not fit the Canvas margin/
  );

  const cramped = program().editCanvas({
    width: 200,
    height: 120,
    margin: 7
  });
  assert.throws(
    () => cramped.createXAxisLabels(),
    /do not fit the Canvas margin/
  );
  assert.throws(
    () => cramped.createYAxisLabels(),
    /do not fit the Canvas margin/
  );
});

test("sub-day temporal labels retain explicit instants through format and Canvas edits", () => {
  const values = ["2023-12-31T23:59:59.999Z", "2024-01-01T00:00:00.001Z"];
  const p = chart().createCanvas({ layout: "strict", width: 600, height: 250, margin: 100 })
    .createData({ values: values.map(date => ({ date })) })
    .createPointMark().encodeX({ field: "date", fieldType: "temporal" })
    .createXAxisLabels({ values: values.map(Date.parse), format: "%H:%M:%S.%L" });
  const labels = program => program.graphicSpec.objects.xAxisLabels.items.map(item => item.properties.text);
  assert.deepEqual(labels(p), ["23:59:59.999", "00:00:00.001"]);
  assert.deepEqual(labels(p.editCanvas({ width: 650 })), labels(p));
  assert.deepEqual(labels(p.editXAxisLabels({ format: ".%L" })), [".999", ".001"]);
});
