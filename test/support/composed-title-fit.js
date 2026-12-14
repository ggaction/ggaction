import assert from "node:assert/strict";
import { chart } from "../../src/index.js";
import { resolveConcreteGraphicBounds } from "../../src/grammar/schemas/graphicBounds.js";

export const TITLE_IDS = Object.freeze(["chartTitle", "chartSubtitle"]);

export const canvasOf = program => program.graphicSpec.objects.canvas.properties;

export function titleLines(program, id = "chartTitle") {
  const graphic = program.graphicSpec.objects[id];
  return graphic === undefined ? [] : (graphic.items ?? [graphic]).map(item => item.properties.text);
}

const packed = text => text.replace(/\s+/g, "");

/** Every painted title part lies inside the Canvas and carries all of its text. */
export function assertTitleHeld(program, { text, subtitle }, label = "") {
  const { width, height } = canvasOf(program);
  for (const [id, expected] of [[TITLE_IDS[0], text], [TITLE_IDS[1], subtitle]]) {
    if (expected === undefined) continue;
    const ink = resolveConcreteGraphicBounds(program.graphicSpec, id, program.materializationConfigs.textMetrics);
    assert.ok(ink.left >= -1e-6 && ink.top >= -1e-6 && ink.right <= width + 1e-6 && ink.bottom <= height + 1e-6,
      `${label} ${id} lies inside the ${width}x${height} Canvas: ${JSON.stringify(ink)}`);
    assert.equal(packed(titleLines(program, id).join(" ")), packed(expected), `${label} ${id} keeps its text`);
  }
}

// A faceted chart of long category labels, the shape of a recorded analysis
// figure: the Canvas stated for the chart is the whole figure, the panels
// need more than their share of it, and the title is asked to be wider than
// the figure ends up.
const CATEGORIES = Object.freeze([
  "Subduction zone / Continental crust (>25 km)", "Rift zone / Oceanic crust (< 15 km)",
  "Intraplate / Continental crust (>25 km)", "Subduction zone / Oceanic crust (< 15 km)",
  "Rift zone / Intermediate crust (15-25 km)"
]);
const PANELS = Object.freeze(["Stratovolcano", "Shield", "Caldera", "Complex"]);
const ROWS = Object.freeze(CATEGORIES.flatMap((category, c) => PANELS.flatMap((subgroup, s) =>
  [0, 1, 2, 3].map(index => ({ category, subgroup, value: 1000 + (((c * 16 + s * 4 + index) * 7919) % 90000) })))));

export const FIGURE_TITLE = Object.freeze({
  text: "How does the population living within one hundred kilometres of a volcano differ across tectonic settings and volcano types",
  subtitle: "Which tectonic settings place the most people within one hundred kilometres of a volcano, and does that ordering hold for every primary volcano type in the catalogue?"
});

const GAP = 16;

/** The unit chart, the facet request and the title request of one figure. */
export function analysisFigure({ columns, scales = "shared", axes = "each", legend = false }) {
  const canvas = { width: 460 + columns * 140, height: 420, margin: { top: 90, right: 100, bottom: 120, left: 340 } };
  const unit = chart().createCanvas(canvas).createData({ id: "analysisRows", values: ROWS })
    .createPointMark({ id: "facetPoints", opacity: 0.8 })
    .encodeX({ target: "facetPoints", field: "value", scale: { zero: false } })
    .encodeY({ target: "facetPoints", field: "category", fieldType: "nominal" })
    .encodeColor({ target: "facetPoints", field: "category" })
    .createGuides({ axes: { x: { ticksAndLabels: { count: 4 }, title: { text: "Population within 100 km" } },
      y: { title: { text: "Tectonic setting", offset: 300 } } }, legend });
  return {
    unit, canvas,
    facet: { field: "subgroup", columns, gap: GAP, padding: 18, scales: { x: scales, y: scales }, guides: { axes, legend } },
    title: { ...FIGURE_TITLE, align: "center", wrap: "word",
      maxWidth: columns * canvas.width + (columns - 1) * GAP - canvas.margin.left - canvas.margin.right }
  };
}

/** Every scale, axis and legend policy of the figure at one column count. */
export function analysisFigureCases(columns) {
  return ["shared", "independent"].flatMap(scales => ["each", "outer"].flatMap(axes => [false, undefined].map(legend => ({
    columns, scales, axes, legend,
    label: `${columns} column${columns === 1 ? "" : "s"}, ${scales} scales, ${axes} axes, legend ${legend === false ? "off" : "on"}`
  }))));
}
