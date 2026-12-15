---
layout: default
title: Area and Series Layout
---

# Area and Series Layout

An area measures the space between a value and a baseline, or between two explicit bounds.
Start with a complete chart, then edit its endpoints, grouping, placement, and appearance separately.

{% include chart-example.html id="area-layout" lead=true %}

## Start with a zero baseline

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser module setup with a canvas whose id is chart. This program is copied from its example, a pixel-comparison fixture, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- snippet-context:end -->

```javascript
import { chart, render } from 'ggaction';
const program = chart()
  .createCanvas({ width: 1000, height: 700, margin: 150 })
  .createData({ id: 'data', values: [
    { time: 1, value: 2, low: 1, high: 3 },
    { time: 2, value: 4, low: 2, high: 6 },
    { time: 3, value: 3, low: 1, high: 5 }
  ] })
  .createAreaPlot({ id: 'm', x: 'time', y: 'value' });
render(program, document.querySelector('#chart').getContext('2d'));
```

The value stays on y; y2 stores a constant zero. Both endpoints contribute to the automatic domain.
The default opacity is 0.2. The [canonical executable example](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/area-layout/program.js)
uses the same action flow and includes independent variants for the remaining cases.

## Choose bounds and orientation

Given a prepared program with `low`, `high`, `time`, and `value` fields, these are alternative creation calls:

<!-- snippet-context:start -->

> **Alternative.** Not a complete program: it continues the setup described in this section. It uses `base` from that setup.

<!-- snippet-context:end -->

```javascript
// Fragments: each starts from a prepared Canvas and dataset.
const band = base.createAreaPlot({ x: 'time', y: { lower: 'low', upper: 'high' } });
const fromOne = base.createAreaPlot({ x: 'time', y: 'value', baseline: 1 });
const horizontalLog = base.createAreaPlot({ x: { field: 'value', scale: { type: 'log' } },
  y: 'time', valueChannel: 'x', baseline: 1 });
```

Lower and upper identify the two path boundaries; crossing values are preserved. A logarithmic value
scale needs a positive baseline. Edit an existing baseline with `encodeY2({datum:1})`, or replace both
bounds in one call with `encodeYRange`.

## Separate series identity, placement, and color

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `base` from that setup.

<!-- snippet-context:end -->

```javascript
// Fragment: rows have aligned time samples, nonnegative value, series, and region fields.
const stacked = base.createAreaPlot({ x: 'time', y: 'value', groupBy: 'series',
  layout: 'stack', color: 'region' });
const shares = stacked.layoutSeries({ mode: 'fill' });
const overlay = shares.layoutSeries({ mode: 'overlay' });
```

`groupBy` determines which observations form a series. `layoutSeries` determines where that series is
placed. Color may use another field when its value is constant within each series. Fill normalizes each
position to one; diverging accumulates positive and negative values separately; center places the total
symmetrically around zero. Stack, fill, center and wiggle require nonnegative values. Series use source appearance
order, independently of color-domain or legend order.

Bar charts use the same separation. After `createBarPlot`, assign `encodeGroup({field:'series'})` and
`layoutSeries({mode:'group'})` or `layoutSeries({mode:'stack'})`. Color is optional. Group → stack → group
rebuilds the offsets from the current group. Removing color preserves the grouped or stacked geometry.

## Keep gaps explicit

Use `missing:'break'` for null or undefined measure endpoints. The chart closes separate segments on either
side of a gap, retaining only segments with at least two valid samples. Accumulated series break together
at a missing position. Missing rows are not created, and misaligned group grids are errors. Invalid independent
positions, NaN and infinity remain errors.

For the exact options and limits, see [`createAreaPlot`](../reference/actions/charts-data.md#createareaplot)
and [`layoutSeries`](../reference/actions/encodings.md#layoutseries).


## Use a moving streamgraph baseline

{% include chart-example.html id="streamgraph" %}

<!-- snippet-context:start -->

> **Runnable complete example.** Run this complete ES module with its inline aligned observations. The three immutable programs preserve each series thickness while changing their shared baseline.

<!-- snippet-context:end -->

```javascript
import { chart } from 'ggaction';
const base = chart().createCanvas({ width: 600, height: 360 })
  .createData({ values: [
    { series: 'A', time: 0, value: 1 }, { series: 'A', time: 1, value: 2 },
    { series: 'A', time: 2, value: 1 }, { series: 'B', time: 0, value: 3 },
    { series: 'B', time: 1, value: 2 }, { series: 'B', time: 2, value: 1 }
  ] });
const stream = base.createAreaPlot({ x: 'time', y: 'value', groupBy: 'series',
  layout: 'wiggle', color: 'series' });
const centered = stream.layoutSeries({ mode: 'center' });
const zeroBased = centered.layoutSeries({ mode: 'stack' });
```

Wiggle moves the shared baseline to reduce thickness-weighted movement of the layer centers.
It preserves every sample's thickness and series order. Each connected run begins at zero;
an all-zero sample keeps the previous baseline. Numeric or temporal x positions must be aligned,
with no custom path order. Use `missing:'break'` to break all layers together at a null measure.
The [canonical rendered program](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/streamgraph/program.js)
fixes a small two-series example, including a layer that ends at zero thickness.

The wiggle value scale must support zero; logarithmic value scales are rejected.

### Shared layout policies

Two area plots can share the same value scale when both use the same stack, fill, center, or wiggle policy.
`createAreaPlot` checks the complete group, layout and endpoint proposal before creating a mark. Incompatible
policies, a misaligned group grid, or an explicit domain that excludes resolved bounds fail without creating
child actions. Direct `layoutSeries` still requires complete positions.

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
