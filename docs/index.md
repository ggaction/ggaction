---
layout: default
title: ggaction
toc: false
---

# ggaction

<p class="docs-hero-tagline">A grammar for how charts are made.</p>

Most visualization grammars describe a finished chart. **ggaction** represents
chart authoring itself as an immutable, traceable sequence of graphical actions.

Build, inspect, select, and revise charts one meaningful action at a time.

Start with a complete example, then use the API pages when you need to customize
one part. Every package entry includes TypeScript declarations.

<p class="docs-release-status"><strong>Experimental {{ site.version }}</strong> · APIs may change before 1.0.0. Review the <a href="https://github.com/ggaction/ggaction/blob/main/CHANGELOG.md">changelog</a> when upgrading.</p>

## Start here

New here? [Build your first chart](./getting-started.md), then
[make it interactive](./tutorials/interactive-chart.md) or
[choose from every chart family](./api/chart-picker.md).

To change a chart, append one call to it. You do not go back to earlier code:

```javascript
import { chart } from "ggaction";

const sales = [
  { region: "North", revenue: 120 }, { region: "South", revenue: 80 },
  { region: "East", revenue: 95 }, { region: "West", revenue: 60 }
];

const program = chart()
  .createCanvas()
  .createData({ values: sales })
  .createBarPlot({ x: "region", y: "revenue" });

// Each request is one appended call on the program you have.
const titled = program.editTitle({ text: "Revenue by region" });
const sorted = titled.orderCategories({ by: { field: "revenue", aggregate: "sum" }, direction: "descending" });
const asDots = sorted.switchMark({ to: "dot" });
```

[Editing a Chart](./editing-charts.md) lists the call for each kind of change,
and [Revise a Chart by Appending Calls](./tutorials/revise-by-appending.md) walks
through six of them.

<div class="docs-entry-grid">
  <a href="./getting-started/">
    <strong>Build your first chart</strong>
    <span>Install the package, render a complete chart, and understand the action chain.</span>
  </a>
  <a href="./recipes/">
    <strong>Start from a chart type</strong>
    <span>Copy the shortest supported scatterplot, line, bar, or area flow.</span>
  </a>
  <a href="./reference/actions/">
    <strong>Find an action</strong>
    <span>Look up exact signatures, defaults, inference, and related guides.</span>
  </a>
  <a href="./tutorials/interactive-chart/">
    <strong>Make a chart interactive</strong>
    <span>Add tooltips, brushing, legend toggles, and animated data updates in a web page.</span>
  </a>
  <a href="./api/geometry/">
    <strong>Draw a map</strong>
    <span>Project GeoJSON countries, color them by a value, and place points by longitude and latitude.</span>
  </a>
  <a href="./editing-charts/">
    <strong>Change a chart you have</strong>
    <span>Append one call per request: sort, recolor, change the statistic, redraw, facet.</span>
  </a>
</div>

## Common chart types

Start with common Cartesian charts for relationships, comparisons, trends,
and distributions.

<div class="docs-chart-gallery">
  {% assign essential_charts = site.data.chart_examples | where: "home_group", "essentials" | where: "featured", true | sort: "home_order" %}
  {% for example in essential_charts %}
    {% include chart-gallery-card.html example=example eager=forloop.first %}
  {% endfor %}
</div>

## Maps, networks, and flows

Draw geographic data, hierarchies, networks, flows, calendars, and financial
series with the same immutable action chain.

<div class="docs-chart-gallery docs-chart-gallery--secondary">
  {% assign domain_charts = site.data.chart_examples | where: "home_group", "domains" | where: "featured", true | sort: "home_order" %}
  {% for example in domain_charts %}
    {% include chart-gallery-card.html example=example %}
  {% endfor %}
</div>

## Statistics and uncertainty

Compose ordinary marks and derived data into higher-level statistical views.

<div class="docs-chart-gallery docs-chart-gallery--secondary">
  {% assign statistical_charts = site.data.chart_examples | where: "home_group", "statistical" | where: "featured", true | sort: "home_order" %}
  {% for example in statistical_charts %}
    {% include chart-gallery-card.html example=example %}
  {% endfor %}
</div>

## Alternative coordinates

Use parallel axes or angle and radial distance when Cartesian x and y are not
the clearest structure for the comparison.

<div class="docs-chart-gallery docs-chart-gallery--secondary">
  {% assign coordinate_charts = site.data.chart_examples | where: "home_group", "coordinates" | where: "featured", true | sort: "home_order" %}
  {% for example in coordinate_charts %}
    {% include chart-gallery-card.html example=example %}
  {% endfor %}
</div>

<p class="docs-gallery-link"><a href="./gallery/">Browse the curated chart gallery →</a></p>

## Go deeper

Understand [immutable ChartProgram state](./concepts/chart-program.md),
[semantic and graphical state](./concepts/semantic-and-graphics.md), and
[action trace trees](./concepts/actions-and-trace.md). Extension authors can
continue with [action authoring](./extension/action-authoring.md) and the
[primitive API](./extension/primitives.md). For boundaries and failures, see
[supported features](./supported-features.md) and
[troubleshooting](./troubleshooting.md). Language models can use the concise
[documentation index](./llms.txt), the local read-only [MCP server](./mcp.md), or the generated
[full-text bundle](./llms-full.txt).

Source, issues, and development history are available on
[GitHub](https://github.com/ggaction/ggaction).
