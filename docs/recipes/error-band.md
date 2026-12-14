---
layout: default
title: Error Band Recipe
---

# Error Band Recipe

{% include chart-example.html id="error-band" lead=true %}

## Minimal flow

{% include runnable-recipe-note.html %}

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser project with a canvas whose id is chart, and serve gapminder.json from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const gapminder = await fetch("/gapminder.json").then(response => response.json());
const values = gapminder.map(row => ({ ...row, cluster: `Cluster ${row.cluster}` }));

const program = chart()
  .createCanvas()
  .createData({ values })
  .createErrorBand({
    x: { field: "year" },
    y: { field: "life_expect" },
    groupBy: "cluster"
  })
  .encodeColor({ target: "errorBand", field: "cluster" })
  .createGuides();

render(program, document.querySelector("#chart").getContext("2d"));
```

## You must decide

`values` contains ISO date strings in `time`, finite numbers in `value`, and
non-empty `series` names. Supply at least two observations per time/series
cell for the default sample confidence interval, and several times per series
for a path. The default layout makes room for the series legend and the axis
titles.

- Quantitative or temporal independent-position field
- Quantitative interval field
- Optional grouping field

## The library infers

- Current dataset and Cartesian coordinate
- Mean with a two-sided 95% Student-t confidence interval
- One immutable summary row per independent-position and group cell
- Vertical y/y2 or horizontal x/x2 area orientation
- Linear area paths, translucent fill, scales, axes, and applicable grid

When one compatible layer is already encoded, omitted data, coordinate,
position fields, scales, and explicit grouping are reused when the interval
axis is unambiguous.

## Continue

[Error-band tutorial](../tutorials/error-band.md) ·
[Error-band API](../api/error-bands.md)

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
