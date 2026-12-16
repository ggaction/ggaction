import { chart } from "../../src/index.js";

export const DISPLACEMENT_BIN_BOUNDARIES = Object.freeze([
  50, 106.25, 162.5, 218.75, 275, 331.25, 387.5, 443.75, 500
]);

function completeHistogramRows(rows) {
  return rows.filter(row =>
    Number.isFinite(row.Displacement) &&
    Number.isFinite(row.Cylinders) &&
    typeof row.Origin === "string" &&
    row.Origin.length > 0
  );
}

export function createCarsOriginHistogramFacet(rows) {
  return chart()
    .createCanvas({
      width: 280,
      height: 240,
      margin: { top: 34, right: 18, bottom: 50, left: 52 }
    })
    .createData({ values: completeHistogramRows(rows) })
    .createBarMark()
    .encodeHistogram({
      field: "Displacement",
      binBoundaries: DISPLACEMENT_BIN_BOUNDARIES,
      xScale: { nice: true, zero: false }
    })
    .encodeColor({
      field: "Cylinders",
      fieldType: "ordinal",
      scale: { palette: "reds" }
    })
    .createGuides({
      axes: {
        x: {
          ticksAndLabels: { values: [50, 162.5, 275, 387.5, 500] },
          title: { text: "Displacement" }
        },
        y: { title: { text: "Count" } }
      },
      legend: false,
      grid: { horizontal: true, vertical: false }
    })
    .facet({
      field: "Origin",
      columns: 2,
      gap: 18,
      padding: 14,
      guides: { legend: "shared" }
    })
    // Each panel is 280 by 240: a size said to the facet source is the size
    // of each cell, and the figure grows with its cells.
    .editCanvas({ width: 280, height: 240, target: { childPath: [], facetSource: true } })
    .createTitle({
      text: "Displacement Distribution",
      subtitle: "Faceted by Origin",
      align: "center"
    });
}
