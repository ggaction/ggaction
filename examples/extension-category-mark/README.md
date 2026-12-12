# Switch the mark on a grouped summary

Import the example module once to install the action on the full program.
Run the following from this directory using Node in ES module mode.

```js
import { chart } from "ggaction";
import "./switch.js";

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

The ascending order changes from B, A to A, B because team A's total is
10 and its mean is 5. Both charts use the same group key. The action
rebuilds the mark with default styling, optionally applying a supplied
fill or point radius. It expects one guide-free layer with a nominal x
group and a linear y summary. Use this example on plots with default
position settings. Custom styles, annotations and other plot options
are outside its scope.

See `test/unit/core/category-mark-extension.test.js` for repeated switches
across a filter revision and checks of the materialized graphics.
