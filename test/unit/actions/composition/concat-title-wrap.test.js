import assert from "node:assert/strict";
import test from "node:test";
import { chart, hconcat, vconcat } from "../../../../src/index.js";
import { renderToSVG } from "../../../../src/renderers/svg.js";
import { resolveConcreteGraphicBounds } from "../../../../src/grammar/schemas/graphicBounds.js";

const rows = Array.from({ length: 24 }, (_, index) => ({ c: ["JP", "KR", "US"][index % 3], v: 10 + (index * 7) % 23, w: index }));
const unit = (width, height) => chart().createCanvas({ width, height }).createData({ values: rows });
const pair = (concat, width = 300, height = 220) => concat({ id: "pair", programs: [
  { id: "a", program: unit(width, height).createBarPlot({ id: "bars", x: "c", y: { field: "v", aggregate: "sum" } }) },
  { id: "b", program: unit(width, height).createScatterPlot({ id: "points", x: "w", y: "v" }) }
] });
const LONG = "A very long composition title that goes on and on well past the width of any two small charts placed next to one another";

const canvas = program => program.graphicSpec.objects.canvas.properties;
const lines = (program, id = "chartTitle") => {
  const object = program.graphicSpec.objects[id];
  return (object.items ?? [object]).map(item => item.properties.text);
};
function inside(program, id) {
  const bounds = resolveConcreteGraphicBounds(program.graphicSpec, id, program.materializationConfigs.textMetrics);
  const { width, height } = canvas(program);
  return bounds.left >= -1e-6 && bounds.top >= -1e-6 && bounds.right <= width + 1e-6 && bounds.bottom <= height + 1e-6;
}

for (const [name, concat] of [["hconcat", hconcat], ["vconcat", vconcat]]) {
  for (const [width, height] of [[300, 220], [160, 120]]) {
    for (const position of ["top", "bottom"]) {
      test(`a ${position} title longer than a ${name} of ${width}x${height} charts wraps to it`, () => {
        const base = pair(concat, width, height);
        const titled = base.createTitle({ text: LONG, position });
        assert.ok(lines(titled).length > 1);
        assert.equal(lines(titled).join(" ").replace(/\s+/g, ""), LONG.replace(/\s+/g, ""), "no text is lost");
        assert.ok(inside(titled, "chartTitle"));
        assert.equal(canvas(titled).width, canvas(base).width, "the row keeps its width");
        assert.ok(canvas(titled).height > canvas(base).height, "the title takes height instead");
        assert.match(renderToSVG(titled), /<svg/);
      });
    }
  }

  test(`a ${name} title and subtitle both wrap, and a later edit wraps again`, () => {
    const titled = pair(concat).createTitle({ text: LONG, subtitle: LONG });
    assert.ok(lines(titled).length > 1 && lines(titled, "chartSubtitle").length > 1);
    assert.ok(inside(titled, "chartTitle") && inside(titled, "chartSubtitle"));
    const shorter = titled.editTitle({ text: "Short", subtitle: "Short too" });
    assert.deepEqual(lines(shorter), ["Short"]);
    assert.ok(canvas(shorter).height < canvas(titled).height, "the height follows the lines the title has");
  });

  test(`a ${name} title that fits is placed as before`, () => {
    const titled = pair(concat).createTitle({ text: "Sales" });
    assert.deepEqual(lines(titled), ["Sales"]);
  });

  test(`a width the author gave a ${name} title is kept, and the Canvas grows to hold one wider than the charts`, () => {
    const narrow = pair(concat).createTitle({ text: LONG, maxWidth: 120 });
    assert.ok(lines(narrow).length > lines(pair(concat).createTitle({ text: LONG })).length);
    const base = pair(concat), wide = base.createTitle({ text: LONG, maxWidth: 100000 });
    assert.deepEqual(lines(wide), [LONG], "the title keeps the one line its author asked for");
    assert.ok(inside(wide, "chartTitle"));
    assert.ok(canvas(wide).width > canvas(base).width, "the Canvas grows on the side the title passes");
    assert.deepEqual(wide.removeTitle().graphicSpec, base.graphicSpec, "and returns when the title is gone");
  });
}
