---
layout: default
title: Facet Recipe
---

# Facet Recipe

{% include chart-example.html id="facet" lead=true %}

## Minimal flow

{% include runnable-recipe-note.html %}

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser project with a canvas whose id is chart, and serve cars.json from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const cars = await fetch("/cars.json").then(response => response.json());

const program = chart()
  .createCanvas({ width: 250, height: 230 })
  .createData({ values: cars })
  .createScatterPlot({
    x: "Horsepower",
    y: "Miles_per_Gallon",
    color: "Cylinders"
  })
  .facet({
    field: "Origin",
    columns: 3,
    guides: { legend: "shared" }
  });

render(program, document.querySelector("#chart").getContext("2d"));
```

`cars` is an array of plain row objects containing the encoded fields and
`Origin`. Facet values retain source first-appearance order. Rows without a value for x or y are left out of the marks by default, and `inspectProgram` reports how many as a `missing-input` finding (reason `missing-skipped`); `missing: "error"` on the plot refuses such rows instead.

## You must decide

- The direct-source field that partitions rows
- Optional wrapping column count
- Shared or independent scales and shared/omitted legends

## The library infers

- One filtered immutable child program per observed value
- Shared scale domains unless a channel is declared independent
- Parent dimensions from child Canvases, gap, and padding

Use `editFacetHeaders` for repeated header appearance and
`editCompositionLayout` for the parent gap, alignment, or padding.

## Change or remove the facet

The facet is one decision on the chart: a later `facet` call replaces it, calls
appended after it reach every panel, and `removeFacet` returns to one panel
with those calls kept. See [Editing a Chart](../editing-charts.md) for the
other requests. This module runs in Node.js or a browser and includes its rows.

<!-- snippet-context:start -->

> **Runnable complete example.** Run this standalone ES module; all data and imports are included.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const rows = [
  { month: 1, sales: 3, region: "North" }, { month: 2, sales: 5, region: "North" },
  { month: 1, sales: 4, region: "South" }, { month: 2, sales: 2, region: "South" }
];

const lines = chart()
  .createCanvas({ width: 640, height: 320 })
  .createData({ values: rows })
  .createLinePlot({ x: "month", y: "sales", color: "region" });

const faceted = lines.facet({ field: "region" });
const onePanel = faceted.removeFacet(); // draws exactly what lines draws
```

## Continue

[Facet and composition API](../api/composition.md#repeat-the-current-chart-by-a-field) ·
[Scatterplot recipe](./scatterplot.md)
