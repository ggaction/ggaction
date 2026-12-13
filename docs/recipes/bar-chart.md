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
  .createCanvas({ margin: { right: 140 } })
  .createData({ values })
  .createBarPlot({
    x: { field: "Cylinders", fieldType: "ordinal", scale: { domain: [4, 6, 8] } },
    y: { field: "Miles_per_Gallon", aggregate: "mean" },
    color: { field: "Origin", layout: "group" },
    width: { band: 0.72 }
  });

render(program, document.querySelector("#chart").getContext("2d"));
```

The `margin` passed to `createCanvas` is optional: without it, the default layout makes room for the guides this chart draws.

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

## Continue

[Bar chart tutorial](../tutorials/grouped-bar.md) ·
[Basic Charts](../api/basic-charts.md#createbarplot) ·
[Ordinal bar positions](../api/position/ordinal-bars.md) ·
[Ordinal offsets](../api/position/offsets.md)
