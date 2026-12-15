---
layout: default
title: Partition Plots
description: Draw, focus and revise icicles and sunbursts from one typed hierarchy.
---

# Partition Plots

Partition plots show a hierarchy as nested arcs (a sunburst) or nested rectangles, sized by a value.

{% include chart-example.html id="partition-layouts" %}

## Example with real data

<!-- showcase-program:world-population-sunburst:start -->

{% include chart-example.html id="world-population-sunburst" %}

`createWorldPopulationSunburst` builds this chart from real data. It receives the rows of `data/gapminder.json` (Gapminder).
Draw the returned program with `render` in a browser or `renderToPNG` in Node.

```javascript
import { chart } from "ggaction";

export const REGIONS = Object.freeze([
  "South Asia",
  "Europe & Central Asia",
  "Sub-Saharan Africa",
  "Americas",
  "East Asia & Pacific",
  "Middle East & North Africa"
]);
const COLORS = ["#f59e0b", "#3b82f6", "#10b981", "#ef4444", "#8b5cf6", "#ec4899"];

// Gapminder 2005 populations grouped by the dataset's six regional clusters.
export function populationRows(gapminder) {
  return gapminder
    .filter(row => row.year === 2005)
    .map(row => ({ region: REGIONS[row.cluster], country: row.country, population: row.pop }));
}

// Region cells are pale, country cells strong; labels name places, not raw counts.
function paint(rows, regionOpacity, countryOpacity) {
  return REGIONS.flatMap((region, index) => [
    { path: [region], fill: COLORS[index], opacity: regionOpacity },
    ...rows.filter(row => row.region === region)
      .map(row => ({ path: [region, row.country], fill: COLORS[index], opacity: countryOpacity }))
  ]);
}

function names(rows, minimumPopulation) {
  return [
    ...REGIONS.map(region => ({ path: [region], text: region })),
    ...rows.map(row => ({
      path: [row.region, row.country],
      text: row.population >= minimumPopulation ? row.country : ""
    }))
  ];
}

export function createWorldPopulationTreemap(gapminder) {
  const rows = populationRows(gapminder);
  return chart()
    .createCanvas({ width: 960, height: 600, margin: { top: 80, right: 20, bottom: 20, left: 20 } })
    .createData({ id: "population", values: rows })
    .createHierarchyData({ id: "regions", data: "population", groupFields: ["region", "country"], value: "population" })
    .layoutHierarchy({ id: "treemap", method: "treemap", options: { size: [920, 500], padding: 18, method: "squarify" } })
    .createTreemapPlot({
      cells: { stroke: "#ffffff", strokeWidth: 1.5, overrides: paint(rows, 0.2, 0.85) },
      labels: { fontSize: 11, fill: "#0f172a", overrides: names(rows, 40e6) }
    })
    .createTitle({
      text: "Where the world's people lived in 2005",
      subtitle: "62 Gapminder countries · rectangle area is population · grouped by region"
    });
}

export function createWorldPopulationSunburst(gapminder) {
  const rows = populationRows(gapminder);
  return chart()
    .createCanvas({ width: 760, height: 640, margin: { top: 80, right: 20, bottom: 20, left: 20 } })
    .createData({ id: "population", values: rows })
    .createHierarchyData({ id: "regions", data: "population", groupFields: ["region", "country"], value: "population" })
    .layoutHierarchy({ id: "partition", method: "partition" })
    .createCoordinate({ id: "rings", type: "polar" })
    .createPartitionPlot({
      layout: "partition",
      coordinate: "rings",
      rootVisible: false,
      innerRadius: 60,
      outerRadius: 260,
      padding: [1, 1],
      cells: { stroke: "#ffffff", strokeWidth: 1, overrides: paint(rows, 0.95, 0.6) },
      labels: { fontSize: 10, minArcLength: 30, overrides: names(rows, 60e6) }
    })
    .createTitle({
      text: "World population by region and country, 2005",
      subtitle: "Inner ring: region · outer ring: country · angle is population"
    });
}
```

This program is copied from its example as written, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- showcase-program:world-population-sunburst:end -->

## Shared contract

The Full entry point draws stored `layoutHierarchy({method:"partition"})` intervals as Cartesian rectangles or polar sectors. The hierarchy and layout contracts, typed key/path targets, label content, exact resource refs, source revision closure, facets and removal rules are owned by [Hierarchy resources and plots](hierarchy.md). These actions require the Full entry point. Renderers consume the same concrete rect/path/text output; restore validates stored intervals, view and mapping without running a layout algorithm.

A view changes projection, never hierarchy values or layout order. Focus is `null` (the current root), `{key:scalar}` for flat/nested input or `{path:scalar[]}` for grouped input. Focus must exist. `rootVisible:true` and `prunedSelection:"keep-hidden"` are defaults. A hidden root consumes no depth band. A synthetic forest root remains non-drawable. Zero totals retain node metadata and empty-value diagnostics; no equal-share area is invented. Inclusive residuals remain blank tails, not synthetic leaves.

All real nodes retain stable logical keys, original source lineage, fields and navigation metadata. `getMarkItems` reports visible geometry and `navigation` (parent, firstChild, sibling keys and root). Inspection reports focus, breadcrumb keys and diagnostics. Nonvisible nodes have no graphic or hit candidate. Label thresholds hide ink but retain the accessible name. Existing selection predicates remain active with keep-hidden; node-key/field predicates therefore retain selected hidden nodes and reappear on zoom-out. Property and aggregate selection predicates retain their existing reevaluation semantics. Explicit `drop` intersects the previous membership with visible node keys and stores the result through `editMarkSelection`; a later zoom-out does not resurrect those members.

A source revision which deletes explicit focus recovers the nearest surviving ancestor using the prior parent chain. If none survives, focus becomes the new root, or empty for an empty model. Inspection records the previous key and `ancestor`, `root` or `empty` reason. Explicit focus editing clears that diagnostic. Every dependent plot is preflighted before revision; a failure preserves the input program and trace.

Cartesian orientation is horizontal (value along x, depth along y) or vertical (value along y, depth along x). `reverseU` and `reverseV` reverse value/depth directions. Polar mapping uses degrees clockwise from 12 o'clock by default, `startAngle:0`, `sweep:360`, `direction:"clockwise"`, `innerRadius:0`, `outerRadius:"auto"`, `radiusPolicy:"equal-depth"`. Counterclockwise and equal-depth-area bands are explicit alternatives. Mapping follows the bound coordinate's effective frame and polarFrame; radii must fit the resolved available radius. Mapping fields remain stored when switching coordinate family. Coordinate/Canvas edits rematerialize that intent.

`padding` defaults to `[0,0]`; a scalar applies to both sibling and depth gaps. Values are nonnegative screen pixels. Cartesian gaps inset each side by half a gap; polar angular gaps use the local band mid-radius and radial gaps use pixels. Oversized gaps yield no ink, never negative geometry. `clip:false` is default. Cells and labels use the hierarchy style owner, including solid, linear gradient, pattern and radial gradient fills. Labels default to false; enabling `{}` uses total values. `minWidth:0` and `minArcLength:0` are nonnegative pixel thresholds. Cell overrides and label text use exact typed node targets.

Positions come from the stored layout, so `encodeColor`, `encodeX` and other encoding or legend actions reject partition layers as unknown mark targets. Use `cells` and `labels` styles and typed overrides for paint, shared highlights for emphasis, and separately composed marks for axes or legends.

For animated focus changes on large partitions, sample with [`formatVersion: 6`](animation.md#sample-materialized-batches): body cells with equal paint and placement become `path-run` scene rows, which all four renderers draw identically to per-cell paths.


## createPartitionPlot

```typescript
createPartitionPlot(options?: TargetedOptions<PartitionPlotOptions>): ChartProgram
```

Chart authoring. Draw an icicle or sunburst from stored partition intervals. The first omitted ID is `partitionPlot`; another plot requires an explicit ID. Layout and coordinate use current eligible context, then a unique candidate; ambiguous state requires an explicit ID. With no coordinate, a Cartesian `main` coordinate is created. The complete proposed output is checked before changes.

## editPartitionPlot

```typescript
editPartitionPlot(options: TargetedOptions<EditPartitionPlotOptions>): ChartProgram
```

Chart authoring. Edit focus, mapping, cells, labels or a partition layout binding. Target uses current eligible context, then a unique partition plot. A nonempty patch is required. Omission preserves intent; `focus:null` returns to the root, `outerRadius:"auto"` follows the coordinate, and `labels:false` removes labels. A new layout must contain any retained explicit focus. Invalid edits leave the earlier chart unchanged.

{% include chart-example.html id="partition-sunburst" %}

See the [partition tutorial](../tutorials/partition.md) for the maintained executable flow.

## Outlines and shadows

Body and label styles accept `outline:{color,width}|false` and `shadow:{color,offsetX?,offsetY?,blurRadius?}|false`, including per-item overrides. Omission preserves an effect during edits; false removes it, including an inherited role effect. Effects reuse the [mark appearance contract](appearance/mark-style.md). An authored outline and stroke in the same style patch conflict; an existing stroke is retained underneath the outline and returns when it is removed. Each effect preserves its original item identity and source geometry. Style edits, resize, highlight replay and offline restore do not rerun the stored layout.
