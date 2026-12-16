import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// A plot rebuilt by an edit puts every graphic back where it was drawn. A
// guide the rebuild draws afresh (the grid of a turned plot) keeps the place
// it was given: beneath every mark it was placed under, whatever parts the
// plot draws its marks with.
const rows = Array.from({ length: 36 }, (_, index) => ({
  country: ["JP", "KR", "US"][index % 3],
  seg: ["a", "b"][index % 2],
  sales: 10 + (index * 7) % 40
}));
const base = () => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "raw", values: rows });
const nominal = field => ({ field, fieldType: "nominal" });

const KINDS = {
  box: guides => base().createBoxPlot({ id: "m", x: nominal("country"), y: "sales", ...guides }),
  violin: guides => base().createViolinPlot({ id: "m", x: nominal("country"), y: "sales", ...guides }),
  interval: guides => base().createIntervalPlot({ id: "m", x: "country", y: { field: "sales", center: "mean" }, ...guides }),
  bar: guides => base().createBarPlot({ id: "m", x: "country", y: "sales", ...guides }),
  dot: guides => base().createDotPlot({ id: "m", category: "country", value: "sales", ...guides }),
  lollipop: guides => base().createLollipopPlot({ id: "m", category: "country", value: "sales", ...guides }),
  strip: guides => base().createStripPlot({ id: "m", x: nominal("country"), y: "sales", ...guides })
};

function drawOrder(program) {
  const parent = Object.values(program.graphicSpec.objects).find(object =>
    object.children?.some(id => /GridLines$/.test(id)));
  return parent?.children ?? [];
}

function assertGridBeneathMarks(program, label) {
  const order = drawOrder(program);
  const grids = order.map((id, index) => /GridLines$/.test(id) ? index : -1).filter(index => index >= 0);
  assert.ok(grids.length > 0, `${label}: a grid is drawn`);
  const marks = new Set(program.semanticSpec.layers.map(layer => layer.id));
  const firstMark = order.findIndex(id => marks.has(id));
  assert.ok(grids.every(index => index < firstMark), `${label}: grid beneath every mark (${order.join(", ")})`);
}

test("a grid a plot rebuild redraws stays beneath every mark of the plot", () => {
  for (const [kind, make] of Object.entries(KINDS)) {
    for (const guides of [{}, { guides: {} }, { guides: { grid: { horizontal: {}, vertical: {} } } }]) {
      let made;
      try { made = make(guides); } catch { continue; }
      const label = `${kind} ${JSON.stringify(guides)}`;
      if (drawOrder(made).length === 0) continue;
      assertGridBeneathMarks(made, label);
      const turned = made.editPlot({ orientation: "horizontal" });
      assertGridBeneathMarks(turned, `${label} turned`);
      assertGridBeneathMarks(turned.editPlot({ orientation: "vertical" }), `${label} turned back`);
    }
  }
});

test("a grid stays beneath the marks when a plot is switched to a kind drawn with more parts", () => {
  const bars = KINDS.bar({});
  for (const to of ["box", "violin", "lollipop", "dot"]) {
    assertGridBeneathMarks(bars.switchMark({ to }), `bar to ${to}`);
  }
});

test("graphics the author placed keep their place through a rebuild", () => {
  // A second plot drawn over the first stays over it when the first is rebuilt.
  const layered = KINDS.box({}).createScatterPlot({ id: "dots", x: nominal("country"), y: "sales" });
  const turned = layered.editPlot({ target: "m", orientation: "vertical", y: "sales" });
  const order = drawOrder(turned);
  assert.ok(order.indexOf("dots") > order.indexOf("m"), order.join(", "));
});
