---
layout: default
title: Error Bar Chart Tutorial
---

# Error Bar Chart Tutorial

![Car observations with grouped mean confidence intervals](../assets/images/cars-error-bar.png){: loading="eager" fetchpriority="high" width="1440" height="920" }

This chart keeps individual car observations visible while summarizing
acceleration by Origin. `createErrorBar()` infers the encoded point layer,
derives one mean and two-sided 95% Student-t confidence interval per group,
then creates concrete vertical rules and fixed-width caps. The source rows remain immutable.
The repository contains a
[runnable browser example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/cars-error-bar)
and its [complete program](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/cars-error-bar/program.js).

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
  .createCanvas({ width: 720, height: 460 })
  .createData({ values: cars })
  .createPointMark()
  .encodeX({ field: "Origin", fieldType: "ordinal" })
  .encodeY({ field: "Acceleration" })
  .encodeColor({ field: "Origin" })
  .encodePointRadius({ value: 3 })
  .encodeOpacity({ value: 0.18 })
  .createErrorBar()
  .createGuides({ legend: false })
  .createTitle({
    text: "Acceleration by Origin",
    subtitle: "Observations and 95% mean confidence intervals"
  });

render(program, document.querySelector("#chart").getContext("2d"));
```

The default layout makes room for the guides this chart draws.

## What the actions establish

| Stage | What the chart records | What it draws |
| --- | --- | --- |
| Point encodings | One observation layer grouped by Origin | Translucent colored observations |
| `createErrorBar` | Immutable grouped interval rows and three rule layers | Main intervals and two 8px caps per Origin |
| `createGuides` | Ordinal x, quantitative y, axes, horizontal grid | Grid behind rules and axes above them |
| `createTitle` | Title and subtitle | Plot-aligned text above the chart |

The first dataset ID, error-bar ID, source, coordinate, grouping, statistic,
and interval appearance are inferred from the encoded point layer.
`createGuides({ legend: false })` leaves out the colour legend the Origin
colour would bring, because the x axis already names each Origin.

## Add intervals to an existing layer

If a compatible layer already has x and y encodings, the shortest call is
`createErrorBar()`:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const overlay = chart()
  .createCanvas()
  .createData({ values: cars })
  .createPointMark()
  .encodeX({ field: "Origin", fieldType: "ordinal" })
  .encodeY({ field: "Acceleration" })
  .createErrorBar();
```

The interval reuses that layer's data, coordinate, and position scales. This
works by encoded-layer capability rather than by a point-specific rule.

## Key action trace

```text
program
├─ createErrorBar
│  ├─ createIntervalData
│  ├─ createRuleMark
│  ├─ encodeX / encodeY / encodeY2
│  ├─ appearance encodings
│  ├─ createErrorBarCap
│  └─ createErrorBarCap
├─ createGuides
└─ createTitle
```

## Run and continue

- Run the complete program in the [Getting Started](../getting-started.md) project, or clone the repository, serve its root, and open `examples/cars-error-bar/`.
- Read the exact [error-bar options](../api/error-bars.md).
- Use [Data](../api/data.md) when interval rows are needed independently.

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
