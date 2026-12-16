---
layout: default
title: Annotation Recipe
---

# Annotation Recipe

{% include chart-example.html id="annotation" lead=true %}

## Minimal flow

{% include runnable-recipe-note.html %}

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser project with a canvas whose id is chart, and serve imdb_selected.json from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const films = await fetch("/imdb_selected.json").then(response => response.json());
const values = films.map(film => ({ ...film, Released_Year: Number(film.Released_Year) }));

const program = chart()
  .createCanvas()
  .createData({ values })
  .createScatterPlot({ x: "Released_Year", y: "IMDB_Rating" })
  .createTextMark({ dx: 7, dy: -6, align: "left", baseline: "bottom" })
  .encodeText({ field: "Series_Title" })
  .layoutLabels({
    padding: 3,
    maxDisplacement: 48,
    leader: { stroke: "#94a3b8", opacity: 0.8 }
  });

render(program, document.querySelector("#chart").getContext("2d"));
```

`films` is an array of plain row objects containing the two position fields and
the label field. The text layer reuses the preceding point layer's data and
resolved Cartesian anchors.

## You must decide

- The field or constant text to display
- Label offset, alignment, and typography
- Whether labels should keep explicit offsets or use bounded collision-aware layout

## The library infers

- The current compatible source layer and dataset
- One text item per final point, bar, rect, or rule item
- Updated anchors after Canvas or scale revisions
- Stable collision-aware positions when `layoutLabels()` is present

`layoutLabels()` reduces label-to-label overlap within the requested plot or
Canvas bounds. It is bounded best effort: dense impossible layouts store a
warning summary instead of expanding margins or changing typography. Filter
rows when every label still cannot fit.

## Reference lines, bands, and notes

Each reference is one call appended to the chart. A constant line or band
takes a data value; a statistical reference computes its value from a mark's
rows and follows later data revisions; an annotation places one note at a data
position. This module runs in Node.js or a browser and includes its rows.

<!-- snippet-context:start -->

> **Runnable complete example.** Run this standalone ES module; all data and imports are included.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const scores = [
  { day: 1, score: 4 }, { day: 2, score: 7 }, { day: 3, score: 5 },
  { day: 4, score: 9 }, { day: 5, score: 6 }
];

const points = chart()
  .createCanvas({ width: 560, height: 360 })
  .createData({ values: scores })
  .createScatterPlot({ id: "points", x: "day", y: "score" });

const withTarget = points.createReferenceLine({ y: 8 });
const withWindow = withTarget.createReferenceBand({ x: [2, 4] });
const withMean = withWindow.createStatisticalReference({ source: "points", axis: "y" });
const withNote = withMean.createAnnotation({ text: "Best day", x: 4, y: 9, dx: 8, dy: -8 });
```

[Reference lines and bands](../api/marks/rule.md#reference-lines-and-bands) lists the statistics and the
plot-space form. Remove any of them with `removeMark({ target })`.

## Continue

[Text marks](../api/marks/text.md) ·
[Data filtering](../api/data/filtering.md)

For host-measured text widths, see [Measured text layout](../api/rendering.md#measured-text-layout).

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
