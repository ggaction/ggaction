---
layout: default
title: Box Plot Recipe
---

# Box Plot Recipe

{% include chart-example.html id="box" lead=true %}

## Minimal flow

{% include runnable-recipe-note.html %}

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser project with a canvas whose id is chart, and serve cars.json from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const cars = await fetch("/cars.json").then(response => response.json());
const values = cars.filter(car =>
  Number.isFinite(car.Miles_per_Gallon));

const program = chart()
  .createCanvas()
  .createData({ values })
  .createBoxPlot({
    x: { field: "Origin", fieldType: "nominal" },
    y: { field: "Miles_per_Gallon" },
    guides: { legend: false }
  });

render(program, document.querySelector("#chart").getContext("2d"));
```

## You must decide

- One categorical field and one quantitative field
- Whether the categorical field belongs on x or y

## The library infers

- The current dataset and Cartesian coordinate
- Vertical or horizontal orientation from the complete field pair
- Linearly interpolated quartiles: for `[1, 2, 3, 4]`, Q1/median/Q3 are `1.75 / 2.5 / 3.25`
- Tukey `1.5 × IQR` fences, with whiskers at the most extreme observed values within the fences
- A ranged-bar body, median rule, whiskers, caps, and optional outlier points
- Compatible scales, axes, and the perpendicular grid

Use `whisker: { type: "minmax" }` for observed minimum and maximum whiskers
without an outlier layer. Use `editBoxPlot` to revise statistics, width, or
component appearance through the stable box-plot owner.

## Continue

[Box-plot API](../api/box-plots.md) ·
[Bar marks](../api/marks/bar.md) ·
[Error bars](../api/error-bars.md)

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
