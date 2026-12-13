---
layout: default
title: Histogram Recipe
---

# Histogram Recipe

{% include chart-example.html id="histogram" lead=true %}

## Minimal flow

{% include runnable-recipe-note.html %}

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser project with a canvas whose id is chart, and serve cars.json from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const cars = await fetch("/cars.json").then(response => response.json());
const values = cars.filter(car =>
  Number.isFinite(car.Displacement));

const program = chart()
  .createCanvas({ margin: { right: 140 } })
  .createData({ values })
  .createHistogram({ field: "Displacement" });

render(program, document.querySelector("#chart").getContext("2d"));
```

The `margin` passed to `createCanvas` is optional: without it, the default layout makes room for the guides this chart draws.

## You must decide

- Quantitative field to bin
- Optional `maxBins`
- Optional nominal color field and series layout

Add `color: { field: "group", layout: "stack" }` to the `createHistogram`
options.

Choose `fill`, `group`, `overlay`, or `diverging` when their partition meaning
matches the chart.

## The library infers

- Nice bin boundaries and binned x scale
- Count y encoding, zero stack, and y scale
- Concrete non-empty bin rectangles
- Bin-aligned axes, horizontal grid, and categorical legend when applicable

Legends default to the right. Pass
`guides: { legend: { position: "bottom", layout: "legacy-bottom" } }` for the horizontal layout used by
the public tutorial.

## Continue

[Histogram tutorial](../tutorials/histogram.md) ·
[Basic Charts](../api/basic-charts.md#createhistogram) ·
[Histogram positions](../api/position/histogram.md) ·
[Scale options](../api/scales.md)
