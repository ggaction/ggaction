# Switch the mark on a grouped summary

The full program includes this action. For aggregate bars, the point
plot manages its own summary and releases it on the return to bars.
A summary created explicitly remains available in both views.
`program.js` holds the same calls. Run the following from this directory using Node in ES module mode.

```js
import { chart } from "ggaction";

const raw = chart().createCanvas()
  .createData({
    values: [{ team: "A", score: 3 }, { team: "A", score: 7 }, { team: "B", score: 8 }]
  })
  .createBarPlot({ x: "team", y: { field: "score", aggregate: "mean" }, guides: false })
  .orderCategories({ channel: "x", by: { field: "score", aggregate: "sum" } });
const dots = raw.switchCategoryMark({ to: "point" });
const restored = dots.switchCategoryMark({ to: "bar" });
console.log(dots.resolvedScales.x.domain, restored.semanticSpec.datasets.length);

const bars = chart().createCanvas()
  .createData({
    id: "raw",
    values: [{ team: "A", score: 3 }, { team: "A", score: 7 }, { team: "B", score: 8 }]
  })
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
console.log(points.resolvedScales.x.domain, back.resolvedScales.x.domain);
```

The first chart displays means and keeps team B first by total score.
Only the original dataset remains after the switch back to bars.

In the second chart, the ascending order changes from B, A to A, B because team A's total is
10 and its mean is 5. Both charts use the same group key. The action
rebuilds the mark with default styling, optionally applying a supplied
fill or point radius. It expects one layer with a nominal x
group, a linear y summary, and no other encoded channel; axes and grid stay. Use this example on plots with default
position settings. Custom styles, annotations and other plot options
are outside its scope.

See `test/unit/actions/charts/switch-category-mark.test.js` for repeated switches
across a filter revision and checks of the materialized graphics.
