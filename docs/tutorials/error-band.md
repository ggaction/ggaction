---
layout: default
title: Error Band Chart Tutorial
---

# Error Band Chart Tutorial

![Mean life expectancy by cluster with bounded confidence bands](../assets/images/gapminder-error-band.png){: loading="eager" fetchpriority="high" width="1520" height="960" }

This chart summarizes life expectancy over time for each Gapminder cluster.
`createErrorBand` derives one mean and two-sided 95% Student-t confidence
interval per year and cluster, then creates one closed area path plus explicit
lower and upper boundary paths per cluster.
The repository contains a
[runnable browser example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/gapminder-error-band)
and its [complete program](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/gapminder-error-band/program.js).

Start with the Vite project from [Getting Started](../getting-started.md), then
place the tutorial dataset in Vite's public directory:

```bash
mkdir -p public
curl --fail --location https://raw.githubusercontent.com/ggaction/ggaction/{{ site.data.provenance.exampleSourceRef }}/data/gapminder.json --output public/gapminder.json
```

## Complete program

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser module setup with a canvas whose id is chart.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const response = await fetch("/gapminder.json");
if (!response.ok) throw new Error(`Failed to load gapminder data: ${response.status}`);
const gapminder = await response.json();

const program = chart()
  .createCanvas({ width: 760, height: 480 })
  .createData({ values: gapminder })
  .createErrorBand({
    x: { field: "year", fieldType: "temporal" },
    y: { field: "life_expect" },
    groupBy: "cluster",
    curve: "cardinal",
    boundaries: {
      stroke: "#25364d",
      strokeWidth: 1.4,
      strokeDash: [6, 3],
      opacity: 0.8
    }
  })
  .encodeColor({
    target: "errorBand",
    field: "cluster",
    fieldType: "nominal",
    scale: { palette: "tableau10" }
  })
  .createGuides()
  .createTitle({
    text: "Life Expectancy by Cluster",
    subtitle: "Mean and 95% confidence interval"
  });

render(program, document.querySelector("#chart").getContext("2d"));
```

The default layout makes room for the guides this chart draws.

## What the actions establish

| Stage | What the chart records | What it draws |
| --- | --- | --- |
| `createErrorBand` | Immutable year × cluster interval rows, one area layer, and boundary layers | Six closed bands with explicit lower and upper paths |
| `encodeColor` | Shared nominal cluster scale | One fill per cluster |
| `createGuides` | Temporal x, quantitative y, axes, horizontal grid, legend | Grid behind bands and guides above them |
| `createTitle` | Title and subtitle | Plot-aligned text above the chart |

The dataset ID, error-band ID, coordinate, scales, center, extent, and
confidence level are inferred. The x field, y field, and grouping field are the
only chart-specific decisions in this flow.

## Horizontal bands and boundaries

Place the interval definition on x and the independent position on y to create
a horizontal band. Pass `boundaries: {}` to add lower and upper line paths, or
provide shared stroke, width, dash, opacity, and curve options:

This variant reuses the `gapminder` rows loaded above:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const horizontal = chart()
  .createCanvas({ width: 640, height: 420 })
  .createData({ values: gapminder })
  .createErrorBand({
    x: { field: "life_expect", extent: "ci" },
    y: { field: "year" },
    curve: "cardinal",
    boundaries: {
      stroke: "#25364d",
      strokeWidth: 1.4,
      strokeDash: [6, 3],
      opacity: 0.8
    }
  });
```

## Key action trace

```text
program
├─ createErrorBand
│  ├─ createIntervalData
│  ├─ createAreaMark
│  ├─ encodeX
│  ├─ encodeYRange
│  └─ encodeGroup
├─ encodeColor
├─ createGuides
└─ createTitle
```

## Run and continue

- Run the complete program in the [Getting Started](../getting-started.md) project, or clone the repository, serve its root, and open `examples/gapminder-error-band/`.
- Read the exact [error-band options](../api/error-bands.md).
- Use [Data](../api/data.md) when interval rows are needed independently.

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
