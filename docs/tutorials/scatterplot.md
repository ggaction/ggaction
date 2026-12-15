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

| Stage | Semantic result | Graphical result |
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

The same encoding actions can replace compatible bindings. For a field-sized
variant, use the following alternative. If your own variant explicitly sets a constant `encodeRadius`, omit that conflicting graphical constant first:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const reassigned = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ id: "cars", values: cars })
  .createPointMark({ id: "points", missing: "skip" })
  .encodeX({ field: "Horsepower" })
  .encodeY({ field: "Miles_per_Gallon" })
  .encodeColor({ field: "Origin" })
  .createGuides({ axes: { x: {}, y: {} }, legend: false })
  .encodeX({ field: "Displacement" })
  .encodeY({ field: "Acceleration" })
  .encodeColor({ field: "Cylinders" })
  .encodeSize({ field: "Weight_in_lbs" })
  .encodeShape({ field: "Origin" });
```

The calls reuse the current channel scales, recompute every concrete point and
connected guide, update inferred titles, and preserve explicit guide styling.
`encodeSize` remains incompatible with a stored constant radius; it does not
silently delete that graphical choice.

## Continuous appearance variants

Use a quantitative field type to map point color continuously, then request its
gradient legend:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const continuousColor = chart()
  .createCanvas({ width: 760, height: 400 })
  .createData({ id: "cars", values: cars })
  .createPointMark({ id: "points", missing: "skip" })
  .encodeX({ field: "Horsepower" })
  .encodeY({ field: "Miles_per_Gallon" })
  .encodeColor({ field: "Acceleration", fieldType: "quantitative" })
  .encodePointRadius({ value: 3 })
  .createGuides({ legend: { channels: ["color"] } });
```

Field opacity uses the same assignment style and automatically maps its domain
to `[0.2, 1]`:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const fieldOpacity = chart()
  .createCanvas({ width: 760, height: 400 })
  .createData({ id: "cars", values: cars })
  .createPointMark({ id: "points", missing: "skip" })
  .encodeX({ field: "Horsepower" })
  .encodeY({ field: "Miles_per_Gallon" })
  .encodePointRadius({ value: 4 })
  .encodeOpacity({ field: "Acceleration" })
  .createGuides({ legend: { channels: ["opacity"] } });
```

Both guides materialize concrete graphics and update after compatible scale or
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
