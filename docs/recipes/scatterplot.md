---
layout: default
title: Scatterplot Recipe
---

# Scatterplot Recipe

{% include chart-example.html id="scatterplot" lead=true %}

## Minimal flow

{% include runnable-recipe-note.html %}

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser project with a canvas whose id is chart, and serve cars.json from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const cars = await fetch("/cars.json").then(response => response.json());
const values = cars.filter(car =>
  Number.isFinite(car.Horsepower) && Number.isFinite(car.Miles_per_Gallon));

const program = chart()
  .createCanvas()
  .createData({ values })
  .createScatterPlot({
    x: "Horsepower",
    y: "Miles_per_Gallon",
    color: "Origin",
    guides: { legend: {} }
  });

render(program, document.querySelector("#chart").getContext("2d"));
```

The default layout makes room for the guides this chart draws.

## You must decide

- Dataset values
- Quantitative x and y fields

Add `color`, `size`, or `shape` fields to the same call for field-driven
appearance. The default point radius is `3`.

## The library infers

- Current dataset for the facade and current mark for later actions
- Stable internal role IDs for the first dataset and point mark
- Quantitative linear scales named `x` and `y`
- The `main` Cartesian coordinate
- Plot-bound ranges, axes, and horizontal grid

A legend is created automatically for matching `color` and `shape` fields or
for a `size` field. For `color` alone, request it with `guides: { legend: {} }`,
as above. Multiple compatible marks or scales require explicit `target` or
scale IDs.

## Continue

[Scatterplot tutorial](../tutorials/scatterplot.md) ·
[Basic Charts](../api/basic-charts.md#createscatterplot) ·
[Quantitative positions](../api/position/quantitative.md) ·
[Constant appearance](../api/appearance.md)

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
