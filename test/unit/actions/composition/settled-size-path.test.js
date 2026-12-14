import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { deserializeProgram, serializeProgram } from "../../../../src/persistence.js";

// The settled size of a composed figure is a function of what is asked (the
// whole size, the views' own sizes and how they were given) and of what is
// drawn, never of the requests that led there. A facet, grid or repeat built
// once, rebuilt from the same chart, given the same rows, removed and made
// again, edited and edited back, or saved and loaded before any of those,
// draws at the same size.

const rows = [];
for (let f = 0; f < 5; f += 1) {
  for (let c = 0; c < 4; c += 1) {
    for (let i = 0; i < 3; i += 1) rows.push({ facet: `f${f}`, category: `c${c}`, x: i + c, y: i * f + 1 });
  }
}

const unit = (canvas, { title, color }) => {
  let program = chart().createCanvas(canvas).createData({ id: "rows", values: rows })
    .createPointMark({ id: "p" })
    .encodeX({ target: "p", field: "x", scale: { zero: false } })
    .encodeY({ target: "p", field: "y", scale: { zero: false } });
  if (color) program = program.encodeColor({ target: "p", field: "category" });
  if (title) program = program.createTitle({ text: "Row and column comparison" });
  return program;
};

const size = program => {
  const { width, height } = program.graphicSpec.objects.canvas.properties;
  return `${width}x${height}`;
};

let revision = 0;
const sameRows = program => program.reviseData({ source: "rows", id: `rows${revision += 1}`, values: rows });

const figures = [
  {
    name: "a facet at a stated size with a shared legend and a title",
    source: unit({ width: 480, height: 320 }, { title: true, color: true }),
    make: source => source.facet({ id: "f", field: "facet", columns: 3 })
  },
  {
    name: "a grid at the default size with no legend and a title",
    source: unit({}, { title: true, color: true }),
    make: source => source.facetGrid({ id: "g", rows: { field: "facet" }, columns: { field: "category" },
      guides: { legend: false } })
  },
  {
    name: "a grid at a stated size with a shared legend and a title",
    source: unit({ width: 480, height: 320 }, { title: true, color: true }),
    make: source => source.facetGrid({ id: "g", rows: { field: "facet" }, columns: { field: "category" } })
  },
  {
    name: "a repeat at a size its cells cannot fit, with a shared legend",
    source: unit({ width: 180, height: 120 }, { title: false, color: true }),
    make: source => source.repeatCharts({ id: "r", channel: "y", fields: ["y", "x"] })
  },
  {
    name: "a facet at a size its cells cannot fit, with neither legend nor title",
    source: unit({ width: 200, height: 140 }, { title: false, color: false }),
    make: source => source.facet({ id: "f", field: "facet" })
  }
];

for (const { name, source, make } of figures) {
  const colored = source.semanticSpec.layers.some(layer => layer.encoding?.color !== undefined);
  test(`the settled size does not depend on the path that built ${name}`, () => {
    const built = make(source), expected = size(built);
    const { axes, legend } = built.compositionSpec.facet.guides;
    // A repeat draws different fields, so its axes stay on each cell.
    const repeat = built.compositionSpec.facet.repeat !== undefined;
    const paths = {
      "the same chart as its source": built.editFacetSource({ program: source }),
      "the same rows": sameRows(built),
      "the same rows after the same source": sameRows(built.editFacetSource({ program: source })),
      "the facet removed and made again": make(built.removeFacet()),
      ...(repeat ? {} : {
        "axes edited and edited back": built.editFacetGuides({ axes: axes === "outer" ? "each" : "outer" })
          .editFacetGuides({ axes })
      }),
      ...(colored ? {
        "the legend edited and edited back": built.editFacetGuides({ legend: legend === false ? "shared" : false })
          .editFacetGuides({ legend })
      } : {}),
      "a title created and removed": built.semanticSpec.title.text === undefined
        ? built.createTitle({ text: "A passing title" }).removeTitle()
        : built.removeTitle().createTitle({ ...built.titleConfig, ...built.semanticSpec.title }),
      "a save and load, then the same rows": sameRows(deserializeProgram(serializeProgram(built))),
      "a save and load, then the same source": deserializeProgram(serializeProgram(built)).editFacetSource({ program: source })
    };
    for (const [path, program] of Object.entries(paths)) assert.equal(size(program), expected, path);
  });
}
