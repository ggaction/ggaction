import { chart } from "../../src/index.js";

const values = [{ team: "A", score: 3 }, { team: "A", score: 7 }, { team: "B", score: 8 }];

// Switch aggregate bars to points and back: the point plot manages its own
// summary and releases it on the return to bars.
export function switchManagedSummary() {
  const raw = chart().createCanvas()
    .createData({ values })
    .createBarPlot({ x: "team", y: { field: "score", aggregate: "mean" }, guides: false })
    .orderCategories({ channel: "x", by: { field: "score", aggregate: "sum" } });
  const dots = raw.switchCategoryMark({ to: "point" });
  const restored = dots.switchCategoryMark({ to: "bar" });
  return { raw, dots, restored };
}

// A summary created explicitly stays available in both views.
export function switchExplicitSummary() {
  const bars = chart().createCanvas()
    .createData({ id: "raw", values })
    .createSummaryData({
      id: "scores", groupBy: ["team"],
      aggregates: [{ field: "score", op: "sum", as: "value" }]
    })
    .createBarPlot({ id: "teams", x: "team", y: "value", guides: false })
    .orderCategories({
      target: "teams", channel: "x", by: { field: "value", aggregate: "sum" }, direction: "ascending"
    });
  const points = bars.switchCategoryMark({ target: "teams", to: "point", radius: 5 });
  const means = points.editSummaryData({
    target: "scores", aggregates: [{ field: "score", op: "mean", as: "value" }]
  });
  const back = means.switchCategoryMark({ to: "bar" });
  return { bars, points, means, back };
}
