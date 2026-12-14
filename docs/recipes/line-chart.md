---
layout: default
title: Line Chart Recipe
---

# Line Chart Recipe

{% include chart-example.html id="line" lead=true %}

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
  .createLinePlot({
    x: { field: "Year", fieldType: "temporal" },
    y: { field: "Acceleration", aggregate: "mean" },
    color: "Origin"
  });

render(program, document.querySelector("#chart").getContext("2d"));
```

## You must decide

- Temporal x field
- Quantitative y field
- Whether the line is one series or grouped by a nominal field

For multiple series, add `color: "group"`, `groupBy: "group"`, or
`strokeDash: { field: "group" }` to the facade call.

## The library infers

- UTC time x and linear y scales
- Mean aggregation at each x/series group
- Sorted concrete `M/L` path commands
- Linear interpolation unless `line: { curve }` selects another curve
- Axes, horizontal grid, and a right-side categorical legend when applicable

A series with a single point keeps its place and draws no segment. The default
layout makes room for the right-side legend. To move the
legend below the plot, append `editLegend({ position: "bottom" })`; it is
placed under the x-axis title without an offset or a larger bottom margin.

Use `line: { curve: "step" }` during creation for midpoint steps, or edit an existing
line without changing its encodings:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const smooth = program.editLineMark({
  curve: "monotone",
  strokeWidth: 4
});
```

To overlay a trend on compatible aggregate bars, add the line after the bar
encodings. The line infers the shared fields, scales, and aggregate, so no
second `encodeY` call is needed:

<!-- snippet-context:start -->

> **Runnable complete example.** Import chart from ggaction and supply the cars, rows, intervalRows, or values fixture described by this section. Each chain owns its Canvas.

<!-- snippet-context:end -->

```javascript
const layered = chart().createCanvas()
  .createData({ values })
  .createBarMark({ id: "bars" })
  .encodeX({ field: "date", fieldType: "temporal" })
  .encodeY({ field: "value", aggregate: "mean" })
  .createLineMark({ id: "trend", strokeWidth: 3 });
```

The accepted curve vocabulary is `linear`, `step`, `step-before`, `step-after`,
`basis`, `cardinal`, `monotone`, and `natural`. The renderer receives only final
`M/L/C` commands and never interprets these names.

## Continue

[Line chart tutorial](../tutorials/line-chart.md) ·
[Basic Charts](../api/basic-charts.md#createlineplot) ·
[Temporal line positions](../api/position/temporal.md) ·
[Series encodings](../api/series-encodings.md)

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
