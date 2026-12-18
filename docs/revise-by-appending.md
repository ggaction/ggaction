---
layout: default
title: Revise a Chart by Appending Calls
description: Start from a bar chart and sort, recolor, change the statistic, redraw, facet, and unfacet it, one appended call per request.
---

# Revise a Chart by Appending Calls

A chart changes the way it was built: one call appended at the end for each
request. You never reopen the calls above it. This tutorial starts from a bar
chart and answers six requests in a row. Each step is one call on the program the
step before returned, and every program along the way stays valid.

<div class="docs-concept-flow" role="img" aria-label="A bar chart is sorted, colored by segment, switched to means, redrawn as lines, faceted by region, and returned to one panel, one appended call per step">
  <span>createBarPlot<strong>start</strong></span><b aria-hidden="true">→</b>
  <span>orderCategories<strong>sort</strong></span><b aria-hidden="true">→</b>
  <span>editPlot<strong>color</strong></span><b aria-hidden="true">→</b>
  <span>changeAggregate<strong>statistic</strong></span><b aria-hidden="true">→</b>
  <span>switchMark<strong>redraw</strong></span><b aria-hidden="true">→</b>
  <span>facet / removeFacet<strong>panels</strong></span>
</div>

## Prerequisites

Install ggaction as in [Getting Started](./getting-started.md). The program
below runs as a Node.js or browser module; it includes its rows.

## Complete program

```javascript
import { chart } from "ggaction";

const sales = [
  { country: "Japan", region: "Asia", segment: "Retail", revenue: 120 },
  { country: "Japan", region: "Asia", segment: "Online", revenue: 80 },
  { country: "Korea", region: "Asia", segment: "Retail", revenue: 60 },
  { country: "Korea", region: "Asia", segment: "Online", revenue: 95 },
  { country: "France", region: "Europe", segment: "Retail", revenue: 70 },
  { country: "France", region: "Europe", segment: "Online", revenue: 40 },
  { country: "Spain", region: "Europe", segment: "Retail", revenue: 55 },
  { country: "Spain", region: "Europe", segment: "Online", revenue: 65 }
];

// The chart you start from: total revenue per country.
const bars = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ id: "sales", values: sales })
  .createBarPlot({ id: "revenue", x: "country", y: { field: "revenue", aggregate: "sum" } });

// 1. "Sort the countries by revenue."
const sorted = bars.orderCategories({ by: { field: "revenue", aggregate: "sum" }, direction: "descending" });
// 2. "Split each bar by sales channel."
const bySegment = sorted.editPlot({ color: "segment" });
// 3. "Show the mean instead of the total."
const means = bySegment.changeAggregate({ to: "mean" });
// 4. "Draw it as lines."
const lines = means.switchMark({ to: "line" });
// 5. "One panel per region."
const faceted = lines.facet({ field: "region" });
// 6. "Back to one panel."
const unfaceted = faceted.removeFacet();
```

## What each call keeps

1. `orderCategories` sorts the bars by their total. The order is a decision of
   its own: later calls keep it.
2. `editPlot({ color: "segment" })` names a field for the plot's series. The bars
   split by segment, a legend appears, and the order stays.
3. `changeAggregate({ to: "mean" })` changes the statistic. The series, the
   order, and the legend stay; the axis title follows the new statistic.
4. `switchMark({ to: "line" })` redraws the same category, value, statistic, and
   series as lines, one per segment.
5. `facet({ field: "region" })` repeats the chart in one panel per region.
6. `removeFacet()` returns to one panel with everything appended after the
   facet. `unfaceted` draws exactly what `lines` draws.

When a request cannot be kept, the call is rejected with a `reason` and a `use`
that names the call to append first, and the program you had stays valid. See
[Errors and Recovery](./errors-and-recovery.md#reasons).

## Next

[Editing a Chart](./editing-charts.md) lists the call for every request, chart
kind by chart kind. [Bar Chart Recipe](./recipes/bar-chart.md) shows the
shortest code for sorting and redrawing a bar chart.
