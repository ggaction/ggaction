---
layout: default
title: Path Ordering Recipe
---

# Path Ordering Recipe

{% include chart-example.html id="development-trajectories" lead=true %}

## Minimal flow

{% include runnable-recipe-note.html %}

<!-- snippet-context:start -->

> **Runnable complete example.** Use the Getting Started browser project with a canvas whose id is chart, and serve gapminder.json from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";

const gapminder = await fetch("/gapminder.json").then(response => response.json());
const values = gapminder.filter(row => ["China", "South Africa", "United States"].includes(row.country));

const program = chart()
  .createCanvas()
  .createData({ values })
  .createLineMark()
  .encodeX({ field: "fertility" })
  .encodeY({ field: "life_expect" })
  .encodeColor({ field: "country" })
  .encodePathOrder({ field: "year", order: "ascending" })
  .createGuides();

render(program, document.querySelector("#chart").getContext("2d"));
```

`observations` is an array of plain row objects. Source rows may be shuffled;
the order field controls vertices independently inside each color/group series.
Each row has finite `fertility`, `life_expect`, and `year`, plus a non-empty
`country`. Provide several years per country. The default layout makes room
for the country legend.

## You must decide

- The quantitative order field
- Ascending or descending order
- A color or group field when rows form multiple paths

## The library infers

- The current compatible Cartesian line
- Stable source order as the tie breaker
- No extra scale or guide for the topology-only field

Use `removePathOrder()` to return to the line's automatic topology.

## Continue

[Series Encodings](../api/series-encodings.md#explicit-path-topology) ·
[Line-chart recipe](./line-chart.md)

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
