---
layout: default
title: Violin Plot Recipe
---

# Violin Plot Recipe

{% include chart-example.html id="violin" lead=true %}

## Minimal flow

{% include runnable-recipe-note.html %}

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser project with a canvas whose id is chart, and serve cars.json from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const cars = await fetch("/cars.json").then(response => response.json());
const values = cars.filter(car =>
  Number.isFinite(car.Acceleration));

const program = chart()
  .createCanvas()
  .createData({ values })
  .createViolinPlot({ x: "Origin", y: "Acceleration" });

render(program, document.querySelector("#chart").getContext("2d"));
```

## You must decide

- One categorical field and one quantitative field
- Whether the category belongs on x or y
- Whether to compare full profiles or two split halves

## The library infers

- The current dataset and Cartesian coordinate
- Field types when the stored values determine them unambiguously
- Gaussian unit density, automatic bandwidth and extent, and 100 sample steps
- Category band and quantitative value scales
- Shared `0.8` band-relative width, closed paths, axes, and horizontal grid

Add `color: "category"` for category fills. Use `split: { field }` when the
field has exactly two values, or provide an explicit two-value domain when
side assignment must be stable independently of source order.

## Continue

[Violin-plot API](../api/violin-plots.md) ·
[Density encoding](../api/encodings.md#atomic-density) ·
[Scale options](../api/scales.md)

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
