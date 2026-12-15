---
layout: default
title: Combo Chart Recipe
---

# Combo Chart Recipe

{% include chart-example.html id="linked-overlay" lead=true %}

Use `createOverlay` when a line should follow the endpoints of existing bars.
The bars and line share the same meaning, scale and final positions. This is a
composition of public actions, with no dedicated Combo constructor.

## Prerequisites

Use the [Getting Started browser module setup](../getting-started.md) with a
`<canvas id="chart"></canvas>` element.

## Complete program

The program below is the canonical [linked-overlay example](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/linked-overlay/program.js), written out.

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser module setup with a canvas whose id is chart; all input rows are included. This program is copied from its example, a pixel-comparison fixture, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const rows = [
  { month: "Jan", sales: 20 }, { month: "Feb", sales: 45 },
  { month: "Mar", sales: 30 }, { month: "Apr", sales: 65 }
];

const program = chart()
  .createCanvas({ plot: { width: 320, height: 240 },
    margin: { top: 55, right: 25, bottom: 55, left: 65 } })
  .createData({ id: "data", values: rows })
  .createBarMark({ id: "bars", data: "data" })
  .encodeX({ target: "bars", field: "month", fieldType: "nominal" })
  .encodeY({ target: "bars", field: "sales", aggregate: "sum", scale: { domain: [0, 80], nice: false } })
  .encodeColor({ target: "bars", value: "#9dbbd6" })
  .createGuides()
  .createOverlay({ id: "trend", source: "bars" })
  .encodeColor({ target: "trend", value: "#1d344c" })
  .createTitle({ text: "Line follows the bar endpoints" });

render(program, document.querySelector("#chart").getContext("2d"));
```

The example creates a Bar mark, encodes `month` and aggregated `sales`, and
creates its guides. `createOverlay({id:"trend",source:"bars"})` follows the final
bar endpoints. `encodeColor` gives the line its own appearance while preserving
the source positions.

## Keep one quantitative Y scale

The line shares the bars' Y scale and guide. It does not add a second vertical
axis. A series measured in a different unit belongs in a separate panel with
an explicit scale, rather than an overlapping second Y scale. A mirrored or
hidden axis does not make different units comparable.

## Revise and inspect

`reviseData` on the source recomputes both the bars and their linked line.
`editCanvas` recomputes both against the same plot range. Select and highlight
the bars by their source rows; the line retains its declared aggregate path
identity. Use `getMarkItems` to inspect those actual logical items.

Canvas, SVG, PNG and PDF read the same finished chart. Editable snapshots retain
the source relation, and graphic snapshots preserve the final line and bars for
offline output.

[Composition operations](composition.md) · [Bar chart](bar-chart.md) ·
[Marginal panels](marginal.md) · [Bullet comparison](bullet.md)

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
