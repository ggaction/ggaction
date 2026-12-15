---
layout: default
title: Bar Chart Tutorial
---

# Bar Chart Tutorial

This tutorial uses a grouped bar chart as one concrete bar-chart layout. It
aggregates job percentages by year and places the mean for men and women side
by side. The complete module uses the public npm package. The repository also contains a
[runnable browser example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/jobs-grouped-bar)
and its [complete program](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/jobs-grouped-bar/program.js).

Start with the Vite project from [Getting Started](../getting-started.md), then
place the tutorial dataset in Vite's public directory:

```bash
mkdir -p public
curl --fail --location https://raw.githubusercontent.com/ggaction/ggaction/{{ site.data.provenance.exampleSourceRef }}/data/jobs.json --output public/jobs.json
```

## Example with real data

<!-- showcase-program:cars-mpg-bars:start -->

{% include chart-example.html id="cars-mpg-bars" %}

`createCarsMpgBars` builds this chart from real data. It receives the rows of `data/cars.json` (1970–1982 car models).
Draw the returned program with `render` in a browser or `renderToPNG` in Node.

```javascript
import { chart } from "ggaction";

// Average fuel economy of 1970–1982 cars by cylinder count and region of origin.
export function createCarsMpgBars(cars) {
  const common = cars.filter(car =>
    Number.isFinite(car.Miles_per_Gallon) && [4, 6, 8].includes(car.Cylinders))
    .map(car => ({ cylinders: `${car.Cylinders} cylinders`, origin: car.Origin, mpg: car.Miles_per_Gallon }));

  return chart()
    .createCanvas({ width: 760, height: 440, margin: { top: 80, right: 140, bottom: 60, left: 70 } })
    .createData({ id: "cars", values: common })
    .createBarPlot({
      id: "bars",
      x: { field: "cylinders", fieldType: "ordinal", scale: { domain: ["4 cylinders", "6 cylinders", "8 cylinders"] } },
      y: { field: "mpg", aggregate: "mean", scale: { domain: [0, 35] } },
      color: { field: "origin", layout: "group", scale: { domain: ["USA", "Japan", "Europe"], range: ["#2563eb", "#dc2626", "#f97316"] } },
      guides: {
        axes: { x: { title: false }, y: { title: { text: "Average miles per gallon" } } },
        legend: { title: "Origin" },
        grid: { horizontal: true, vertical: false }
      }
    })
    .createTitle({
      text: "Fewer cylinders, more miles per gallon",
      subtitle: "Average fuel economy of 1970–1982 car models · no European or Japanese 8-cylinder cars"
    });
}
```

This program is copied from its example as written, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- showcase-program:cars-mpg-bars:end -->

## Complete program

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser module setup with a canvas whose id is chart.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const response = await fetch("/jobs.json");
if (!response.ok) throw new Error(`Failed to load jobs: ${response.status}`);
const jobs = await response.json();

const rows = jobs.filter(
  row =>
    Number.isFinite(row.year) &&
    Number.isFinite(row.perc) &&
    typeof row.sex === "string" &&
    row.sex.length > 0
);

const program = chart()
  .createCanvas({ width: 720, height: 460 })
  .createData({ id: "jobs", values: rows })
  .createBarPlot({
    id: "bars",
    x: { field: "year", fieldType: "ordinal" },
    y: {
      field: "perc",
      aggregate: "mean",
      scale: { nice: true, zero: false }
    },
    color: {
      field: "sex",
      layout: "group",
      scale: { palette: "tableau10" }
    },
    width: { band: 0.72 }
  });

render(program, document.querySelector("#chart").getContext("2d"));
```

The default layout makes room for the axes and the legend by itself.

## What the actions establish

| Stage | Semantic result | Graphical result |
| --- | --- | --- |
| `createBarPlot` | Bar layer, ordinal/aggregate positions, grouped color and guides | Concrete grouped rectangles plus ordinal/linear axes, grid, and legend |

`layout: "group"` is the atomic grouping choice. It keeps y unstacked and
invokes the advanced xOffset encoding for the same field. `encodeBarWidth`
then has enough stored information to materialize one concrete rectangle for
each observed year/sex cell. Missing cells are omitted.

## Width, spacing, and reassignment

Use exactly one width mode. Band width follows a resized Canvas; logical pixels
stay fixed and are independent of PNG output density.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const fixedWidth = program.encodeBarWidth({ pixels: 14 });
```

Advanced offset padding changes slot bandwidth while retaining each year band:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const spaced = program.encodeXOffset({
  field: "sex",
  paddingInner: 0.2,
  paddingOuter: 0.1
});
```

To change the layout, call color once. Switching to `layout: "stack"` replaces
color and xOffset together, stacks the two bars of each year, and refreshes the
existing legend:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const stacked = program.encodeColor({ field: "sex", layout: "stack" });
```

## Sort and redraw

Later requests are calls appended to `program`. Sorting keeps the grouping and
the legend; redrawing keeps the order, the mean, and the two series:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const sorted = program.orderCategories({
  by: { field: "perc", aggregate: "mean" },
  direction: "descending"
});
const asDots = sorted.switchMark({ to: "dot" });
```

[Editing a Chart](../editing-charts.md) lists the call for every other change,
and [Revise a Chart by Appending Calls](../revise-by-appending.md) walks through
a sequence of them.

## Key action trace

Grouped color owns the matching offset encoding. Completed positions and
group offsets can materialize rectangles with the default width. This example
uses `encodeBarWidth` to record its explicit band width before guide creation.

```text
program
└─ createBarPlot
   ├─ createBarMark
   ├─ encodeX
   ├─ encodeY
   ├─ encodeColor
   │  ├─ encodeXOffset
   │  └─ rematerializeBarMark
   ├─ encodeBarWidth
   │  └─ rematerializeBarMark
   └─ createGuides
      ├─ createAxes
      ├─ createGrid
      └─ createLegend
```

## Run and continue

- Run the complete program in the [Getting Started](../getting-started.md) project, or clone the repository, serve its root, and open `examples/jobs-grouped-bar/`.
- View the [complete chart program](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/jobs-grouped-bar/program.js).
- Continue with [Position encodings](../api/position-encodings.md),
  [Series encodings](../api/series-encodings.md), and
  [Constant appearance](../api/appearance.md), or review the
  [Basic Chart contract](../api/basic-charts.md#createbarplot).
