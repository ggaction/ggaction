import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// One rule for every mark: a field encoding on a channel that has a legend
// recipe gets a legend whenever guides are on, whether the field was given at
// creation or appended later. `guides: { legend: false }` withholds it.

const rows = [];
let n = 0;
for (const c of ["a", "b", "c", "d", "e"]) {
  for (const s of ["p", "q", "r"]) {
    n += 1;
    rows.push({ c, s, k: s === "p" ? "one" : "two", v: 10 + (n * 7) % 23, u: 1 + (n * 3) % 11, t: 15 + n * 0.5 });
  }
}
const base = () => chart().createCanvas({ width: 480, height: 340 }).createData({ id: "d", values: rows });
const legendChannels = program => Object.entries(program.guideConfigs.legend ?? {})
  .filter(([, config]) => config?.target === "p")
  .flatMap(([, config]) => config.channels ?? []).sort();

// kind -> create with a colour field / create without it
const KINDS = {
  scatter: color => b => b.createScatterPlot({ id: "p", x: "u", y: "v", ...color }),
  dot: color => b => b.createDotPlot({ id: "p", category: "c", value: "v", ...color }),
  lollipop: color => b => b.createLollipopPlot({ id: "p", category: "c", value: "v", ...color }),
  strip: color => b => b.createStripPlot({ id: "p", x: "c", y: "v", ...color }),
  polarScatter: color => b => b.createPolarScatterPlot({ id: "p", theta: "u", radius: "v", ...color }),
  line: color => b => b.createLinePlot({ id: "p", x: "t", y: "v", ...color }),
  bar: color => b => b.createBarPlot({ id: "p", x: "c", y: { field: "v", aggregate: "sum" }, ...color }),
  area: color => b => b.createAreaPlot({ id: "p", x: "t", y: "v", ...color }),
  pie: color => b => b.createPiePlot({ id: "p", category: "c", value: "v", ...color }),
  box: color => b => b.createBoxPlot({ id: "p", x: "c", y: "v", ...color }),
  violin: color => b => b.createViolinPlot({ id: "p", x: "c", y: "v", ...color })
};
const field = { pie: "c", box: "c", violin: "c" };

for (const [kind, make] of Object.entries(KINDS)) {
  test(`${kind}: a colour field brings its legend at creation and when appended`, () => {
    const colorField = field[kind] ?? "s";
    const created = make({ color: colorField })(base());
    assert.deepEqual(legendChannels(created), ["color"], `${kind} created with color`);

    const appended = make({})(base()).encodeColor({ target: "p", field: colorField });
    assert.deepEqual(legendChannels(appended), ["color"], `${kind} with color appended`);

    const withheld = make({ color: colorField, guides: { legend: false } })(base());
    assert.deepEqual(legendChannels(withheld), [], `${kind} with guides.legend false`);
  });
}

test("a point mark's categorical colour, stroke and shape each bring a legend like every other mark", () => {
  for (const [channel, encoder] of [["color", "encodeColor"], ["stroke", "encodeStroke"], ["shape", "encodeShape"]]) {
    const program = base().createPointMark({ id: "p" }).encodeX({ field: "u" }).encodeY({ field: "v" })
      [encoder]({ field: "s" }).createGuides();
    assert.deepEqual(legendChannels(program), [channel], channel);
  }
});

test("colour and shape on a point follow the same legend whether created together or appended", () => {
  const same = base().createScatterPlot({ id: "p", x: "u", y: "v", color: "s", shape: "s" });
  const sameAppended = base().createScatterPlot({ id: "p", x: "u", y: "v", color: "s" }).encodeShape({ target: "p", field: "s" });
  const shapeFirst = base().createScatterPlot({ id: "p", x: "u", y: "v", shape: "s" }).encodeColor({ target: "p", field: "s" });
  for (const program of [same, sameAppended, shapeFirst]) {
    assert.deepEqual(Object.keys(program.guideConfigs.legend), ["series"]);
    assert.deepEqual(legendChannels(program), ["color", "shape"]);
  }

  const apart = base().createScatterPlot({ id: "p", x: "u", y: "v", color: "s", shape: "k" });
  const apartAppended = base().createScatterPlot({ id: "p", x: "u", y: "v", color: "s" }).encodeShape({ target: "p", field: "k" });
  assert.deepEqual(Object.keys(apartAppended.guideConfigs.legend).sort(), Object.keys(apart.guideConfigs.legend).sort());
  assert.deepEqual(legendChannels(apartAppended), legendChannels(apart));
});

test("a line's colour and dash on one field share one legend, created or appended", () => {
  const created = base().createLinePlot({ id: "p", x: "t", y: "v", color: "s" }).encodeStrokeDash({ target: "p", field: "s" });
  assert.deepEqual(legendChannels(created), ["color", "strokeDash"]);
});

test("a moved legend keeps its position when an appended channel joins it", () => {
  const moved = base().createScatterPlot({ id: "p", x: "u", y: "v", color: "s" })
    .editLegend({ target: "p", position: "bottom" })
    .encodeShape({ target: "p", field: "s" });
  assert.equal(moved.guideConfigs.legend.series.position, "bottom");
  assert.deepEqual(legendChannels(moved), ["color", "shape"]);
});

test("two marks coloured by one scale share the legend the first of them drew", () => {
  for (const [first, second] of [
    [b => b.createScatterPlot({ id: "p", x: "u", y: "v", color: "s" }), b => b.createLinePlot({ id: "l", x: "u", y: "v", color: "s" })],
    [b => b.createLinePlot({ id: "p", x: "u", y: "v", color: "s" }), b => b.createScatterPlot({ id: "l", x: "u", y: "v", color: "s" })],
    [b => b.createScatterPlot({ id: "p", x: "u", y: "v", color: "s" }), b => b.createScatterPlot({ id: "l", x: "u", y: "t", color: "s" })]
  ]) {
    const program = second(first(base()));
    const legends = Object.values(program.guideConfigs.legend);
    assert.equal(legends.length, 1);
    assert.equal(legends[0].target, "p");
  }
});

// A box or violin reached by switchMark follows the same rule as one created
// directly: its plot keeps the default guides, so an appended colour field
// draws its legend; a plot created with guides: false or legend: false does not.
for (const [from, create] of Object.entries({
  bar: b => b.createBarPlot({ id: "p", x: "c", y: "v" }),
  lollipop: b => b.createLollipopPlot({ id: "p", category: "c", value: "v" }),
  scatter: b => b.createScatterPlot({ id: "p", x: "c", y: "v" }),
  box: b => b.createBoxPlot({ id: "p", x: "c", y: "v" })
})) {
  for (const to of ["box", "violin"]) {
    if (from === to) continue;
    test(`${from} switched to ${to}: an appended colour field draws its legend`, () => {
      const switched = create(base()).switchMark({ target: "p", to });
      assert.deepEqual(legendChannels(switched.encodeColor({ target: "p", field: "c" })), ["color"]);
    });
  }
}

for (const guides of [false, { legend: false }]) {
  for (const kind of ["box", "violin"]) {
    test(`${kind} created with guides ${JSON.stringify(guides)}: an appended colour stays without a legend`, () => {
      const program = base()[kind === "box" ? "createBoxPlot" : "createViolinPlot"]({ id: "p", x: "c", y: "v", guides });
      assert.deepEqual(legendChannels(program.encodeColor({ target: "p", field: "c" })), []);
    });
  }
}
