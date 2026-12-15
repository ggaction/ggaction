---
layout: default
title: Compare Ordered Stages
---

# Compare Ordered Stages

These three observations count visits, trials and returns. The order expresses
the process. Pyramid keeps it even if a later count exceeds an earlier one.

{% include chart-example.html id="pyramid" %}

<!-- snippet-context:start -->

> **Runnable complete example.** Import the Full ggaction package; this example declares its ordered stage observations. This program is copied from its example, a pixel-comparison fixture, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const program = chart()
  .createCanvas({ width: 420, height: 360,
    margin: { left: 60, right: 60, top: 60, bottom: 30 }, background: "#ffffff" })
  .createData({ id: "stages", keyField: "id", values: [
    { id: "visit", stage: "Visited", value: 100 },
    { id: "trial", stage: "Tried", value: 60 },
    { id: "return", stage: "Returned", value: 20 }
  ] })
  .createPyramidPlot({ stage: "stage", value: "value",
    stages: { fill: "#c7d2fe", stroke: "#4338ca", strokeWidth: 1 },
    labels: { fontSize: 14 } });
```

The default width profile connects each stage to the width of the next. Its
last stage stays flat. To compare areas directly, use `encoding: "area"` and
`taperRatio: 0.8`; the three areas then have the same 100:60:20 ratio as the data.

{% include chart-example.html id="pyramid-area" %}

Directions are explicit. `orientation: "up"`, `"right"` or `"left"` changes
the direction of progress; it does not sort the source rows. A pointed ending
is an explicit `lastStage: "point"` choice for width mode.

The [shared example source](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/pyramid/program.js)
draws the figures on this page.
See [Pyramid plots](../api/pyramid.md) for labels, percentages, color, selection
and editing options.

## Key action trace

`createPyramidPlot` records which fields are the stages and values, then draws
the stages. `editPyramidPlot` checks the whole edited chart before redrawing it.

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
