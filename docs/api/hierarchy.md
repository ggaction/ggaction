---
layout: default
title: Hierarchy Resources and Plots
description: Build, arrange, revise and inspect trees and treemaps from typed hierarchy data.
---

# Hierarchy Resources and Plots

Create hierarchy data, compute an explicit layout, then draw a tree or treemap. These actions require the Full entry point. The [hierarchy tutorial](../tutorials/hierarchy.md) uses the same public programs as the examples and renderer tests.

{% include chart-example.html id="tree-layouts" %}

## Examples with real data

<!-- showcase-program:world-population-treemap:start -->

{% include chart-example.html id="world-population-treemap" %}

`createWorldPopulationTreemap` builds this chart from real data. It receives the rows of `data/gapminder.json` (Gapminder).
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

<!-- showcase-program:world-population-treemap:end -->

<!-- showcase-program:flare-radial-tree:start -->

{% include chart-example.html id="flare-radial-tree" %}

`createFlareRadialTree` builds this chart from real data. It receives the array in `data/showcase/flare.json` (Flare toolkit class hierarchy, BSD-3-Clause).
Draw the returned program with `render` in a browser or `renderToPNG` in Node.

```javascript
import { chart } from "ggaction";

// Class hierarchy of the Flare visualization toolkit; leaves carry source size in bytes.
export function createFlareRadialTree(flare) {
  const classes = flare.map(row => ({ id: String(row.id), parent: row.parent === undefined ? null : String(row.parent),
    name: row.name, size: row.size ?? 0 }));

  return chart()
    .createCanvas({ width: 760, height: 760, margin: { top: 70, right: 20, bottom: 20, left: 20 } })
    .createData({ id: "classes", keyField: "id", values: classes })
    .createHierarchyData({ id: "flare", data: "classes", key: "id", parent: "parent", value: "size" })
    .layoutHierarchy({
      id: "radial",
      method: "tree",
      options: { nodeSize: [1, 1], siblingGap: 1, depthGap: 1, orientation: "radial", radius: 300, startAngle: 0, sweep: 360 }
    })
    .createTreePlot({
      nodes: { radius: 2.5, fill: "#2563eb" },
      links: { stroke: "#94a3b8", strokeWidth: 0.8 },
      labels: false
    })
    .createTitle({
      text: "Flare toolkit class hierarchy",
      subtitle: "252 packages and classes · radial tree layout"
    });
}
```

This program is copied from its example as written, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- showcase-program:flare-radial-tree:end -->

## createHierarchyData

```typescript
createHierarchyData(options: TargetedOptions<CreateHierarchyDataOptions>): ChartProgram
```

Chart authoring. Create a typed hierarchy from flat parent rows, nested children, or grouped paths.

Exactly one source form is required: `key + parent`, `key + children`, or `groupFields`. Typed keys distinguish numbers, strings and booleans. Values are finite and nonnegative. `leaf-sum` is the default; `inclusive` validates parent totals, and `own-plus-children` adds each own value to its children. Groups support only leaf sums. `forest:false`, `missingCategory:"error"` for groups, and `maxNodes:10000` are the defaults. An enabled forest or grouped source uses a synthetic root with no source contribution. Missing parents, cycles, duplicate keys and invalid values fail. Nested lineage retains the actual source member path.

## editHierarchyData

```typescript
editHierarchyData(options: TargetedOptions<EditHierarchyDataOptions>): ChartProgram
```

Chart authoring. Revise hierarchy input options and refresh every dependent layout and plot atomically.

Omitted options retain stored intent; the source form cannot change. A nonempty patch is required. A new data binding must resolve to a materialized dataset. Every dependent layout receives one new revision; its plots, labels and selections refresh. Raw and computed source revisions update dependent layouts the same way. Input programs and traces remain unchanged when any consumer fails.

## layoutHierarchy

```typescript
layoutHierarchy(options: TargetedOptions<LayoutHierarchyOptions>): ChartProgram
```

Chart authoring. Compute an explicit tree, treemap, or normalized partition layout from a named hierarchy.

`method` is `tree`, `treemap`, or `partition`. Tree requires finite nonnegative `nodeSize:[breadth,depth]`, `siblingGap`, `depthGap` and `orientation:"vertical"|"horizontal"|"radial"`. Radial additionally requires nonnegative `radius`, finite `startAngle` and `sweep` in `(0,360]` degrees. Treemap requires positive finite `size:[width,height]`, nonnegative `padding`, and `method:"slice-dice"|"squarify"`. Every method accepts optional `options.maxNodes`; partition accepts only that. Set top-level `order` to `"input"` (default), `{by:"value"|"key", direction}`, or `{by:"field", field, direction, nulls?, temporalUnit?}`; nulls are first or last and the temporal unit is year or timestamp. Ambiguous grouped sort fields fail. Layout results retain exact hierarchy revisions and numerical geometry.

## editLayout

```typescript
editLayout(options: TargetedOptions<EditLayoutOptions>): ChartProgram
```

Chart authoring. Patch a stored hierarchy, graph, flow or calendar layout and refresh its existing consumers.

The existing layout method remains fixed. `options` is a partial patch of that method. Graph layouts require nonempty `options` or a single `node:{key,x,y}` move (fixed and force layouts only; it cannot be combined with `options` or `order`). Graph and flow layouts reject hierarchy-only `order`; see [graph layouts](data/source-and-derived.md#layoutgraph). Omitted targets select the current layout, then a unique layout, and reject ambiguity across both families. Changing a radial tree to vertical/horizontal removes its radial-only options. The proposed geometry and every plot are checked before state-changing child actions. Layout numeric intent has one owner and is independent of Canvas placement.

## removeResource

```typescript
removeResource(options: RemoveStoredResourceOptions): ChartProgram
```

Chart authoring. Remove a named stored resource after checking exact dependencies.

`kind` identifies a stored resource; data, scale and coordinate use their existing dedicated removers. Restrict is default. `cascade:true` may remove generated dependents; authored dependents and live hierarchy plots still require explicit removal first. `removeMark` releases a plot while retaining its hierarchy/layout for reuse. Basic does not expose this method.

## createTreePlot

```typescript
createTreePlot(options?: TargetedOptions<TreePlotOptions>): ChartProgram
```

Chart authoring. Draw hierarchy nodes and parent links from a stored tree layout.

The omitted first ID is `treePlot`; another tree plot needs an explicit ID. The layout must use method tree. Omitted layout uses current eligible context, then the unique eligible resource; ambiguity fails. Nodes default to radius 6, fill #2563eb, stroke #ffffff, width 1 and opacity 1. Links default to #94a3b8, width 1.5 and opacity 1; false disables them. `origin:"auto"` centers stored bounds in the plot frame; explicit `[x,y]` is plot-local. `clip:false` is default.

## editTreePlot

```typescript
editTreePlot(options: TargetedOptions<EditTreePlotOptions>): ChartProgram
```

Chart authoring. Edit tree nodes, links, labels, placement, or the bound tree layout.

A nonempty patch is required. Omitted values preserve style, meaning and placement; `links:{}` reenables links with stored/default style. New layout bindings require method tree. Unchanged node keys retain selection identity when geometry or order changes.

## createTreemapPlot

```typescript
createTreemapPlot(options?: TargetedOptions<TreemapPlotOptions>): ChartProgram
```

Chart authoring. Draw nested rectangles from a stored treemap layout.

The omitted first ID is `treemapPlot`; another owner needs an explicit ID. The layout must use method treemap. With no layout in the chart, the plot lays out its hierarchy itself as `layoutHierarchy({ id: "<id>Layout", method: "treemap" })`; a treemap layout whose options omit `size`, `padding` or `method` fills the Canvas plot area in pixels, with padding 0 and `"squarify"`, and stores those values. Cells default to fill #3b82f6, stroke #ffffff, width 1 and opacity 1. Origin and clipping match tree plots. Internal labels are hidden when padding leaves no label band; zero-value rectangles retain finite zero-area geometry.

## editTreemapPlot

```typescript
editTreemapPlot(options: TargetedOptions<EditTreemapPlotOptions>): ChartProgram
```

Chart authoring. Edit treemap cells, labels, placement, or the bound treemap layout.

A nonempty patch is required. Omission preserves prior values; a new layout must use method treemap. Cell overrides and label identity follow the exact typed node keys, independently from rectangle order.

## Labels, overrides and retained identity

Labels are disabled by default. `labels:{}` displays each node total in 12px sans-serif; tree labels use offset `[0,14]`, treemap labels `[0,0]`. `labels:false` removes them. Set `content:"value"`, `fill`, `fontSize`, `fontFamily`, `fontWeight`, `offset` and optional `overrides`. Override text with `{key:"A",text:"Branch A"}` or `{path:["Europe","Denmark"],text:"Denmark"}` for grouped data. Body overrides use the same targets and their own paint fields. Arrays replace the prior override array.

Authoring rejects unknown or duplicate targets. When a source revision removes a previously styled node, its override becomes dormant and inspection reports `orphan-style`; the style returns only for the same typed key. String `"1"` and number `1` are different keys. Selection includes the node body and label, while links remain structural.

## Encodings and guides

Positions come from the stored layout, so `encodeColor`, `encodeX` and other encoding or legend actions reject tree and treemap layers as unknown mark targets. Use `nodes`, `links` and `labels` styles and typed overrides for paint, shared highlights for emphasis, and separately composed marks for axes or legends.

## Bounded edge route updates

When a version 2 [edge route](edge-routes.md#explicit-bounded-execution) depends on a hierarchy or its layout, call `editHierarchyData` or `editLayout` through `prepareGraphEdgeRoutes({kind:"update", edit:{action, args}})` and [`applyGraphEdgeRoutesUpdate`](edge-routes.md#applygraphedgeroutesupdate); a direct call fails with "Bounded routes require prepareGraphEdgeRoutes and authentic prepared application."

## Revising and restoring

Source and parameter revisions refresh dependent hierarchy resources, layouts and plots in order. Invalid topology, layout or concrete output leaves the original program unchanged. Concat children retain separate identities. Facets support complete subtree partitions; a partition that separates a child from its parent fails. Repeat positional field changes are not applicable.

Editable serialization retains layout geometry and exact source refs. Restore validates that state without running a layout algorithm. Canvas, SVG, PNG and PDF read the same concrete graphics. Empty sources produce empty models; zero totals produce finite zero-area partitions and an inspection diagnostic.

Body and label `fill` accepts the shared `FillPaint` contract: solid color, linear gradient, pattern or radial gradient. Pattern origins are materialized in object or plot coordinates, and text fills retain concrete glyph bounds. Layout, Canvas and data revisions recompute those bounds while preserving the authored fill. Stroke remains a solid color. Partition cells and labels use the same paint owner.

## Outlines and shadows

Body and label styles accept `outline:{color,width}|false` and `shadow:{color,offsetX?,offsetY?,blurRadius?}|false`, including per-item overrides. Omission preserves an effect during edits; false removes it, including an inherited role effect. Effects reuse the [mark appearance contract](appearance/mark-style.md). An authored outline and stroke in the same style patch conflict; an existing stroke is retained underneath the outline and returns when it is removed. Each effect preserves its original item identity and source geometry. Style edits, resize, highlight replay and offline restore do not rerun the stored layout.

Tree links accept shadow, while their ordinary stroke remains the link appearance.
