---
layout: default
title: Regression Scatterplot Recipe
---

# Regression Scatterplot Recipe

{% include chart-example.html id="regression" lead=true %}

Use this pattern to layer grouped linear fits and mean-response confidence
bands over a point chart.

## Minimal flow

{% include runnable-recipe-note.html %}

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser project with a canvas whose id is chart, and serve cars.json from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const cars = await fetch("/cars.json").then(response => response.json());
const values = cars.filter(car => ["Horsepower", "Miles_per_Gallon", "Weight_in_lbs", "Acceleration", "Displacement", "Cylinders"]
  .every(field => Number.isFinite(car[field])));

const program = chart()
  .createCanvas({ width: 760, height: 480 })
  .createData({ values })
  .createPointMark()
  .encodeX({ field: "Displacement", scale: { nice: true, zero: false } })
  .encodeY({ field: "Acceleration", scale: { nice: true, zero: false } })
  .encodeColor({ field: "Origin", scale: { palette: "tableau10" } })
  .encodeSize({ field: "Acceleration" })
  .encodeShape({ field: "Origin" })
  .encodeOpacity({ value: 0.27 })
  .filterMarks({
    field: "Origin",
    op: "oneOf",
    values: ["Japan", "USA"]
  })
  .createRegression()
  .createGuides();

render(program, document.querySelector("#chart").getContext("2d"));
```

The default layout makes room for the axes and both legends by itself.

## You must decide

- Point x and y fields
- Optional nominal color or shape grouping field
- Optional source filter

## The library infers

- The current eligible point layer
- Quantitative x/y fields and their shared coordinate and scales
- One grouping field when color and shape agree
- Immutable OLS rows, one 95% mean-response confidence band, and one line per group
- Shared axes, grid, categorical legend, and quantitative size legend

Pass `target`, `x`, `y`, or `groupBy` only when inference is ambiguous.

## Start from one call, then revise it

`createRegressionPlot` draws the points, the fit, its band, and the guides in
one call. Later requests are appended calls: `editPlot` changes the method or
adds a series, and `removeRegression` takes the fit away and keeps the points.
See [Editing a Chart](../editing-charts.md) for the other requests. This module runs in Node.js or a browser and includes its rows.

<!-- snippet-context:start -->

> **Runnable complete example.** Run this standalone ES module; all data and imports are included.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const cars = [
  { hp: 95, mpg: 24, origin: "Japan" }, { hp: 110, mpg: 22, origin: "Japan" },
  { hp: 70, mpg: 31, origin: "Japan" }, { hp: 150, mpg: 16, origin: "USA" },
  { hp: 190, mpg: 13, origin: "USA" }, { hp: 130, mpg: 18, origin: "USA" },
  { hp: 88, mpg: 27, origin: "Europe" }, { hp: 115, mpg: 21, origin: "Europe" },
  { hp: 76, mpg: 29, origin: "Europe" }
];

const fitted = chart()
  .createCanvas({ width: 560, height: 360 })
  .createData({ values: cars })
  .createRegressionPlot({ x: "hp", y: "mpg" });

const smooth = fitted.editPlot({ method: "loess" });   // another fit, same points
const byOrigin = fitted.editPlot({ color: "origin" });  // one fit per origin
const pointsOnly = fitted.removeRegression();           // the points stay
```

## Continue

[Regression scatterplot tutorial](../tutorials/regression-scatterplot.md) ·
[Regression API](../api/regression.md) ·
[Appearance encodings](../api/appearance.md)
