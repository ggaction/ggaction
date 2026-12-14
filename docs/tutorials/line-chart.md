---
layout: default
title: Cars Line Chart Tutorial
---

# Cars Line Chart Tutorial

![Mean acceleration by year, grouped by origin](../assets/images/cars-line-chart.png){: loading="eager" fetchpriority="high" width="1440" height="920" }

This chart shows mean acceleration over time for each origin. The complete
module below uses the public npm package. The repository also contains a
[runnable browser example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/cars-line-chart)
and its [complete program](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/cars-line-chart/program.js).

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

const rows = cars.filter(
  car =>
    typeof car.Year === "string" &&
    Number.isFinite(Date.parse(car.Year)) &&
    Number.isFinite(car.Acceleration) &&
    typeof car.Origin === "string" &&
    car.Origin.length > 0
);

const program = chart()
  .createCanvas({ width: 720, height: 460 })
  .createData({ id: "cars", values: rows })
  .createLinePlot({
    id: "trends",
    x: {
      field: "Year",
      fieldType: "temporal",
      scale: { nice: true }
    },
    y: {
      field: "Acceleration",
      aggregate: "mean",
      scale: { nice: true, zero: false }
    },
    color: { field: "Origin", scale: { palette: "tableau10" } },
    strokeDash: { field: "Origin" },
    guides: { axes: { y: { ticksAndLabels: { count: 6 } } } }
  })
  .createTitle({
    text: "The trend of acceleration by year",
    subtitle: "from 1970 to 1982"
  });

render(program, document.querySelector("#chart").getContext("2d"));
```

The default layout makes room for the guides this chart draws.

## What the actions establish

| Stage | Semantic result | Graphical result |
| --- | --- | --- |
| `createLinePlot` | Line layer, temporal/aggregate positions, series appearance, scales, and guides | Sorted concrete series paths plus axes, grid, and combined legend |
| `createTitle` | Chart title and subtitle text | Plot-aligned text graphics |

The source rows remain immutable. Aggregation creates derived series values;
it does not replace the dataset. Because color and stroke dash encode the same
field and ordered domain, `createGuides` combines them into one legend.

## Change the curve

Curve is line appearance rather than a semantic field encoding. It can be set
inside the facade:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
.createLinePlot({
  id: "trends",
  x: { field: "Year", fieldType: "temporal" },
  y: { field: "Acceleration", aggregate: "mean" },
  line: { curve: "step" }
})
```

or edited after the complete chart exists:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const smooth = program.editLineMark({
  curve: "monotone",
  strokeWidth: 4
});
```

Both forms regenerate backend-neutral path commands. The stored x/y fields,
mean aggregation, grouping, scales, axes, and legend remain unchanged.

## Change the dash assignment

Use named styles in a field scale when each series needs its own pattern:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const named = program.encodeStrokeDash({
  field: "Origin",
  scale: { range: ["solid", "dashed", "dotted"] }
});
```

Or replace the field mapping with one constant pattern:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `named` from that setup.

<!-- snippet-context:end -->

```javascript
const dotted = named.encodeStrokeDash({ value: "dotted" });
```

The second call removes stroke dash from the categorical legend while keeping
any remaining color component. It also preserves the old named scale as an
immutable semantic resource.

## Key action trace

Aggregate and series actions explicitly rematerialize the path; the renderer
does not infer those relationships later.

```text
program
├─ createLinePlot
│  ├─ createLineMark
│  ├─ encodeX
│  ├─ encodeY
│  │  └─ rematerializeLineMark
│  ├─ encodeColor
│  │  └─ rematerializeLineMark
│  ├─ encodeStrokeDash
│  │  └─ rematerializeLineMark
│  └─ createGuides
│     ├─ createAxes
│     ├─ createGrid
│     └─ createLegend
└─ createTitle
```

## Run and continue

- Run the complete program in the [Getting Started](../getting-started.md) project, or clone the repository, serve its root, and open `examples/cars-line-chart/`.
- View the [complete chart program](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/cars-line-chart/program.js).
- Continue with [Encodings](../api/encodings.md),
  [Guides](../api/guides.md), [Titles](../api/titles.md), and the
  [Basic Chart contract](../api/basic-charts.md#createlineplot).

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
