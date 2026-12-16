---
layout: default
title: Cars Scatterplot Tutorial
---

# Cars Scatterplot Tutorial

![Horsepower versus miles per gallon](../assets/images/cars-scatterplot.png){: loading="eager" fetchpriority="high" width="1280" height="800" }

This tutorial uses the public npm package. The repository also contains a
[runnable browser example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/cars-scatterplot)
and its [canonical program](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/cars-scatterplot/program.js).

Start with the Vite project from [Getting Started](../getting-started.md), then
place the tutorial dataset in Vite's public directory:

```bash
mkdir -p public
curl --fail --location https://raw.githubusercontent.com/ggaction/ggaction/{{ site.data.provenance.exampleSourceRef }}/data/cars.json --output public/cars.json
```

## Complete program

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser module setup with a canvas whose id is chart.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const response = await fetch("/cars.json");
if (!response.ok) throw new Error(`Failed to load cars: ${response.status}`);
const cars = await response.json();

const program = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ id: "cars", values: cars })
  .createScatterPlot({
    id: "points",
    x: "Horsepower",
    y: "Miles_per_Gallon",
    color: "Origin",
    guides: {
      axes: {
        x: { title: { text: "Horsepower" } },
        y: { title: { text: "Miles per Gallon" } }
      },
      legend: false
    }
  });

const context = document.querySelector("#chart").getContext("2d");
render(program, context);
```

Rows without a value for x or y are left out of the marks by default, and
`inspectProgram` reports how many as a `missing-input` finding (reason
`missing-skipped`); `missing: "error"` on the plot refuses such rows instead. A mark assembled from
`createPointMark` and encoders refuses a missing value unless it is created
with `missing: "skip"`, as the variations below are.

## What each stage establishes

| Stage | What the chart records | What it draws |
| --- | --- | --- |
| `createCanvas` | — | Canvas dimensions and background |
| `createData` | Immutable named rows | — |
| `createScatterPlot` | Point layer, x/y/color encodings, scales, Cartesian coordinate, and guides | Concrete circles plus grid/axis lines, ticks, labels, and titles |

`createScatterPlot` calls `createPointMark`, the requested encoding actions,
and `createGuides` as wrapped children. Position encodings create the default
`main` Cartesian coordinate before guides are requested. The guide children
read that stored relationship; they do not create or repair coordinates.
A colour field brings a colour legend whenever guides are drawn; this chart
passes `legend: false` to keep the plain point picture. Leave it out to show
the Origin legend.

## Reassign encodings

Each variant below appends to `program`, the chart drawn above; no chart is
rebuilt. The same encoding actions replace the fields they show:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const reassigned = program
  .encodeX({ field: "Displacement" })
  .encodeY({ field: "Acceleration" })
  .encodeColor({ field: "Cylinders" })
  .encodeSize({ field: "Weight_in_lbs" })
  .encodeShape({ field: "Origin" })
  .editXAxisTitle({ text: "Displacement" })
  .editYAxisTitle({ text: "Acceleration" });
```

The calls reuse the current channel scales and recompute every point and
connected guide. The axis titles were written by hand above, so they stay
until `editXAxisTitle` and `editYAxisTitle` replace them; an inferred title
follows the new field by itself. `encodeSize` replaces a constant radius set
earlier with `encodePointRadius`.

## Continuous appearance variants

A quantitative field type maps point color continuously; `createLegend` then
draws its gradient legend:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const continuousColor = program
  .encodeColor({ field: "Acceleration", fieldType: "quantitative" })
  .createLegend({ channels: ["color"] });
```

Field opacity is appended the same way and maps its domain to `[0.2, 1]`:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const fieldOpacity = program
  .encodeOpacity({ field: "Acceleration" })
  .createLegend({ channels: ["opacity"] });
```

Both legends are drawn as concrete graphics and follow later scale or
Canvas edits.

## Key action trace

The trace keeps the user flow and meaningful guide decomposition. Primitive
property edits remain available deeper in the same tree.

```text
program
└─ createScatterPlot
   ├─ createPointMark
   ├─ encodeX
   ├─ encodeY
   ├─ encodeColor
   └─ createGuides
      ├─ createAxes
      │  ├─ createXAxis
      │  └─ createYAxis
      └─ createGrid
```

## Run and continue

- Run the complete program in the [Getting Started](../getting-started.md) project, or clone the repository, serve its root, and open `examples/cars-scatterplot/`.
- View the [complete browser source](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/cars-scatterplot/main.js).
- Continue with [Encodings](../api/encodings.md),
  [Guides](../api/guides.md), and the
  [Basic Chart contract](../api/basic-charts.md#createscatterplot).

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
