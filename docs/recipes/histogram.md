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
  .createCanvas()
  .createData({ values })
  .createHistogram({ field: "Displacement" });

render(program, document.querySelector("#chart").getContext("2d"));
```

The default layout makes room for the guides this chart draws.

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
`guides: { legend: { position: "bottom" } }` to place the legend below the
x-axis title, as the tutorial does; the plot gives up the room.

## Continue

[Histogram tutorial](../tutorials/histogram.md) ·
[Basic Charts](../api/basic-charts.md#createhistogram) ·
[Histogram positions](../api/position/histogram.md) ·
[Scale options](../api/scales.md)

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
