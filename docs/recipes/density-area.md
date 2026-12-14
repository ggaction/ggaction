---
layout: default
title: Density Area Recipe
---

# Density Area Recipe

{% include chart-example.html id="density" lead=true %}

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
  .createAreaMark({ opacity: 0.6 })
  .encodeDensity({ field: "Acceleration", groupBy: "Origin" })
  .encodeColor({ field: "Origin" })
  .createGuides();

render(program, document.querySelector("#chart").getContext("2d"));
```

The default layout makes room for the guides this chart draws.

## You must decide

- Quantitative source field
- Optional nominal `groupBy`
- Optional explicit bandwidth or sampling extent
- Optional kernel and unit/count normalization
- Whether density belongs on y (default) or x

## The library infers

- Immutable derived dataset and deterministic output field names
- Gaussian/unit defaults, automatic bandwidth, and a shared 100-step sample grid
- Value and zero-inclusive density scales
- One baseline-closed command path per group
- Cartesian axes, horizontal grid, and a categorical legend when colored

Use `createGuides({ grid: { horizontal: {}, vertical: {} } })` for both grid
directions. Legends still default to the right; pass explicit top layout
options only when that composition is intentional.

## Continue

[Density area tutorial](../tutorials/density-area.md) ·
[Encodings](../api/encodings.md#atomic-density) ·
[Legends](../api/legends.md)

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
