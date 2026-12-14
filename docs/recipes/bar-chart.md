---
layout: default
title: Bar Chart Recipe
---

# Bar Chart Recipe

{% include chart-example.html id="cars-mpg-bars" lead=true %}

This recipe draws average fuel economy for each cylinder count, with one bar
per region of origin. Grouping is a layout choice inside the bar chart, not a
separate chart type: remove `color` for one bar per category, or use
`layout: "stack"` to stack the regions.

## Minimal grouped flow

{% include runnable-recipe-note.html %}

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser project with a canvas whose id is chart, and serve cars.json from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const cars = await fetch("/cars.json").then(response => response.json());
const values = cars.filter(car =>
  Number.isFinite(car.Miles_per_Gallon) && [4, 6, 8].includes(car.Cylinders));

const program = chart()
  .createCanvas()
  .createData({ values })
  .createBarPlot({
    x: { field: "Cylinders", fieldType: "ordinal", scale: { domain: [4, 6, 8] } },
    y: { field: "Miles_per_Gallon", aggregate: "mean" },
    color: { field: "Origin", layout: "group" },
    width: { band: 0.72 }
  });

render(program, document.querySelector("#chart").getContext("2d"));
```

The default layout makes room for the axes and the legend by itself.

## You must decide

- Ordinal x field
- Quantitative y field
- Nominal grouping/color field

## The library infers

- Position type for field-string shorthand: finite numeric values are quantitative and other supported scalar
  values are nominal
- First-appearance x and group order
- Mean y at the final x/group grain
- xOffset slots from grouped color layout
- A `0.72` bar-band fraction
- Ordinal/linear axes, horizontal grid, and right-side legend

Missing x/group combinations are omitted. Change `layout` to `stack`, `fill`,
`overlay`, or `diverging` to use the other supported series arrangements.
Use `encodeBarWidth({ pixels: 14 })` for a resize-stable logical width, or
`encodeXOffset({ field: "group", paddingInner: 0.2, paddingOuter: 0.1 })`
after grouped color to change within-band spacing. Reassign the group field
with one `encodeColor({ field: "nextGroup", layout: "group" })` call.
The current API does not synthesize zero bars. For horizontal bars, put the
quantitative measure on x and the ordinal category on y.

## Sort, change the statistic, and redraw

Each change is one call appended to the chart you have; see
[Editing a Chart](../editing-charts.md) for every other request. This module
runs in Node.js or a browser and includes its rows:

<!-- snippet-context:start -->

> **Runnable complete example.** Run this standalone ES module; all data and imports are included.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const rows = [
  { Cylinders: 4, Origin: "Japan", mpg: 31 }, { Cylinders: 4, Origin: "USA", mpg: 27 },
  { Cylinders: 4, Origin: "Europe", mpg: 28 }, { Cylinders: 6, Origin: "Japan", mpg: 23 },
  { Cylinders: 6, Origin: "USA", mpg: 19 }, { Cylinders: 6, Origin: "Europe", mpg: 21 },
  { Cylinders: 8, Origin: "USA", mpg: 15 }, { Cylinders: 8, Origin: "USA", mpg: 14 }
];

const bars = chart()
  .createCanvas()
  .createData({ values: rows })
  .createBarPlot({
    id: "bars",
    x: { field: "Cylinders", fieldType: "ordinal" },
    y: { field: "mpg", aggregate: "mean" },
    color: { field: "Origin", layout: "group" }
  });

const sorted = bars.orderCategories({ by: { field: "mpg", aggregate: "mean" }, direction: "descending" });
const medians = sorted.editPlot({ aggregate: "median" }); // the order stays
const dots = medians.switchMark({ to: "dot" });            // same medians, drawn as dots
const withoutLegend = dots.removeLegend();
```

Every program keeps its seven groups. `editPlot` changes the statistic without
touching the order or the colors, `switchMark` redraws the same request as
another kind, and `removeLegend` takes the legend away; a later color edit does
not bring it back.

## Continue

[Revise a Chart by Appending Calls](../revise-by-appending.md) ·
[Bar chart tutorial](../tutorials/grouped-bar.md) ·
[Basic Charts](../api/basic-charts.md#createbarplot) ·
[Ordinal bar positions](../api/position/ordinal-bars.md) ·
[Ordinal offsets](../api/position/offsets.md)
