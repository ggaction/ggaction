---
layout: default
title: Mark Selection and Highlighting Tutorial
---

# Mark Selection and Highlighting Tutorial

Select final visual items by data field, semantic channel, or concrete graphic
property, then filter, reuse, or highlight that selection. The repository
contains a [runnable browser example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/mark-selection)
and the [program source](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/mark-selection/program.js)
that draws the figures below.

## Complete program

Follow [Getting Started](../getting-started.md) to create a browser module and
`<canvas id="chart"></canvas>`. Save the Cars data under `public/cars.json`:

```bash
curl --fail --location https://raw.githubusercontent.com/ggaction/ggaction/{{ site.data.provenance.exampleSourceRef }}/data/cars.json --output public/cars.json
```

This complete point workflow draws the image above. The histogram and line
sections below start from their own bar or line chart instead of this one.

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser module setup with a canvas whose id is chart. This program is copied from its example as written, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const response = await fetch("/cars.json");
if (!response.ok) throw new Error(`Failed to load data: ${response.status}`);
const cars = await response.json();

function validCars(cars) {
  return cars.filter(row =>
    Number.isFinite(row.Horsepower) &&
    Number.isFinite(row.Miles_per_Gallon) &&
    typeof row.Origin === "string" &&
    row.Origin.length > 0
  );
}

function createGroupedMaximumPointHighlight(cars) {
  const rows = validCars(cars);
  return chart()
    .createCanvas({
      width: 760,
      height: 440,
      margin: { top: 90, right: 170, bottom: 60, left: 70 }
    })
    .createData({ id: "cars", values: rows })
    .createPointMark({ id: "points" })
    .encodeX({ field: "Horsepower" })
    .encodeY({ field: "Miles_per_Gallon" })
    .encodeColor({ field: "Origin" })
    .encodePointRadius({ value: 3 })
    .createGuides({
      axes: {
        x: { title: { text: "Horsepower" } },
        y: { title: { text: "Miles per Gallon" } }
      },
      legend: { channels: ["color"] }
    })
    .createTitle({
      text: "Highest-Horsepower Car in Each Origin",
      subtitle: "Selected points are enlarged, offset, and drawn in front"
    })
    .highlightMarks({
      target: "points",
      select: {
        field: "Horsepower",
        op: "max",
        groupBy: "Origin"
      },
      color: "#dc2626",
      opacity: 1,
      stroke: "#ffffff",
      strokeWidth: 1.5,
      shape: "diamond",
      size: 5.5,
      offset: { x: 7, y: -7 },
      dimOthers: { opacity: 0.18 },
      bringToFront: true
    });
}

const program = createGroupedMaximumPointHighlight(cars);
render(program, document.querySelector("#chart").getContext("2d"));
```

The `margin` passed to `createCanvas` is optional: without it, the default layout makes room for the guides this chart draws.

## Highlight grouped maximum points

![Maximum-horsepower point in each Origin highlighted as a red diamond](../assets/images/mark-selection-points.png){: loading="eager" fetchpriority="high" width="1520" height="880" }

The selector runs at point-item grain. `groupBy: "Origin"` chooses one maximum
Horsepower row per Origin; styling happens only after the three semantic items
have been selected.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `target: "points"`.

<!-- snippet-context:end -->

```javascript
const updated = program.highlightMarks({
  target: "points",
  select: {
    field: "Horsepower",
    op: "max",
    groupBy: "Origin"
  },
  color: "#dc2626",
  shape: "diamond",
  size: 5.5,
  offset: { x: 7, y: -7 },
  dimOthers: { opacity: 0.18 }
});
```

`size` is an area multiplier and `offset` uses logical Canvas pixels. The
selected points are placed last by default, while their x/y semantic values
remain unchanged.

## Select a complete histogram stack

![Tallest complete histogram stack highlighted in gold](../assets/images/mark-selection-bars.png){: loading="lazy" fetchpriority="auto" width="864" height="920" }

For bars, semantic endpoints and concrete dimensions are intentionally
separate. `channel: "y2"` compares the upper semantic endpoint. With
`grain: "stack"`, every colored rectangle attached to the tallest bin is one
selected item.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `target: "bars"`.

<!-- snippet-context:end -->

```javascript
const updated = program.highlightMarks({
  target: "bars",
  select: {
    grain: "stack",
    channel: "y2",
    op: "max"
  },
  fill: "#facc15",
  stroke: "#713f12",
  strokeWidth: 2.5
});
```

Use `{ property: "height", op: "max" }` only when the intended comparison is
the rendered pixel height. The default item grain would select only the
topmost matching rectangle rather than the complete stack.

## Highlight one line series

![Japan line series highlighted with a red dashed stroke](../assets/images/mark-selection-lines.png){: loading="lazy" fetchpriority="auto" width="1440" height="920" }

A multi-row line is one series item. The selected field must therefore have
one unique value over the complete path.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `target: "trends"`.

<!-- snippet-context:end -->

```javascript
const updated = program.highlightMarks({
  target: "trends",
  select: { field: "Origin", op: "eq", value: "Japan" },
  stroke: "#dc2626",
  strokeWidth: 5,
  strokeDash: "dashed",
  dimOthers: { opacity: 0.16 }
});
```

When the selector matches complete categories in the line's categorical
legend, legend symbols receive the same emphasis and dimming. Legend text
remains fully readable.

## Choose filtering, reusable selection, or highlighting

| Action | Stored result | Graphical result |
| --- | --- | --- |
| `filterMarks` | Immutable member-row dataset and explicit mark rebind | Scales, mark, axes, grids, and legend rematerialize |
| `selectMarks` | Reusable normalized selector intent | None until another action uses the selection |
| `highlightMarks` | Selection plus mark-specific appearance assignment | Selected style, optional complement dimming, selected-last order |

Create a reusable selection when more than one later action should refer to the
same items:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `target: "trends"`; `selection: "japanSeries"`.

<!-- snippet-context:end -->

```javascript
const selected = program.selectMarks({
  id: "japanSeries",
  target: "trends",
  field: "Origin",
  op: "eq",
  value: "Japan"
});

const highlighted = selected.highlightMarks({
  selection: "japanSeries",
  stroke: "#dc2626"
});
```

Selection intent is reevaluated after compatible Canvas, scale, encoding, and
data-cardinality changes. It does not store stale item IDs.

## Run and continue

- Run the complete program in the [Getting Started](../getting-started.md) project, or clone the repository, serve its root, and open `examples/mark-selection/`.
- Read the complete [selector and appearance tables](../api/appearance/selection-and-highlighting.md#mark-selection-and-highlighting).
- Use [`filterMarks`](../api/data/filtering.md#filter-marks) when matching items should replace the target mark's data.
- Use [`editBarMark`](../api/marks/bar.md#edit-bar-mark) for whole-bar appearance rather than selected items.

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
