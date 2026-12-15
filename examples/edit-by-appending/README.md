# Edit a chart by appending calls

Each change is one call appended to the chart: turn the bars, change the statistic, switch the mark, and retitle, without reading or rewriting the calls that built it. Run the following from this directory using Node in ES module mode.

```js
import { chart } from "ggaction";

const rows = [
  { region: "North", revenue: 120 }, { region: "North", revenue: 80 },
  { region: "South", revenue: 60 }, { region: "East", revenue: 150 }, { region: "West", revenue: 90 }
];
const bars = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ id: "sales", values: rows })
  .createBarPlot({ category: "region", value: { field: "revenue", aggregate: "sum" } })
  .createTitle({ text: "Revenue by region" });

const horizontal = bars.editPlot({ orientation: "horizontal" });
const averaged = horizontal.editPlot({ value: { field: "revenue", aggregate: "mean" } });
const dots = averaged.switchMark({ to: "point" });
const retitled = dots.editTitle({ text: "Mean revenue by region" });
console.log(retitled.semanticSpec.layers[0].mark.type); // "point"
```

`program.js` holds the same calls; `test/docs/edit-by-appending.test.js` checks that each appended call draws what building the chart that way from the start draws.
