---
layout: default
title: Editing a Chart
---

# Editing a Chart

A chart is a `ChartProgram` value and every action returns a new one. To change
a chart, append one call to the program you already have. You do not need to
read, repeat, or rewrite the calls that built it.

```javascript
const next = program.editTitle({ text: "Sales by country" });
```

**One request, one appended call.** Use `changeAggregate` for the statistic,
`changeOrientation` for the direction, and `editPlot` for a field, a series, or
several plot options together. Use `switchMark` to redraw the plot as another
kind, a `remove*` action to take a part away, and an `edit*` or `create*` action
for a guide or a style. Never rebuild the chart.

This page lists what an appended call can rely on, the call for each common
request, and what to do when a call is rejected. For a worked sequence of six requests on one
bar chart, see [Revise a Chart by Appending Calls](./revise-by-appending.md).

## What an appended call can rely on

1. **Earlier decisions stay.** A category order, a constant style, a field
   bound to color, size, shape or another appearance channel with its palette
   and legend, labels, highlights, filters (a raincloud's filtered
   observations included), point jitter and packing, listed axis ticks, and
   guide styling set by earlier calls survive later edits, including edits
   that rebuild the plot such as changing its statistic or its measure. What
   the edit itself states wins: `editPlot({ bar: { fill } })` after
   `editBarMark({ fill })` draws the new fill.
2. **A call without `target` edits the chart's mark.** Labels, annotations,
   and reference lines added earlier do not change what the call means. A
   plot appended without `data` reads the data you created, not a table a
   plot made for its own marks, such as a dot plot's summary.
3. **Editing something that is not there creates it.** `editTitle`,
   `editCanvas`, the axis editors, and the grid editors create the title,
   Canvas, axis part, or grid from the same options when the chart has none.
   `editLegend` creates the legend of a field shown by color, stroke, shape,
   or size when the chart has no legend for it; a chart that encodes no such
   field has nothing for a legend to show, and the call is refused with
   `use: "encodeColor"`.
4. **A call that asks for nothing returns the program unchanged.** Removing
   something that is not there, restating what the chart already says, and an
   `edit*` call that names a target and states no change are not errors.
5. **The later statement decides.** Saying something again replaces what was
   said before for that one thing: a constant after a field encoding, a field
   after a constant, a filter on a field that is already filtered, a legend
   for channels that already have one. See
   [Saying something again](#saying-something-again).
6. **Guides get the room they need.** A longer title, larger labels, or a
   legend on another side fits inside the same Canvas size; the plot gives up
   the space.
7. **A faceted chart is edited like its unit.** A call appended to a facet,
   facet grid, or repeat edits the unit chart and every cell follows. The
   unit's Canvas size stays the size of the whole figure, and `removeFacet()`
   returns to the one chart.
8. **A rejected call changes nothing and names the next call.** The program you
   called it on stays valid.

## One request, one line

Each line works on a bar, line, scatter, histogram, dot, lollipop, box,
violin, ECDF, or pie chart unless the note says otherwise.

| Request | Call |
| --- | --- |
| Set or change the title | `editTitle({ text })` |
| Set or change an axis title | `editXAxisTitle({ text })`, `editYAxisTitle({ text })` |
| Give every mark one color | `encodeColor({ value })` |
| Color by a field | `encodeColor({ field })` (a pie colors by its category; another field is refused) |
| Change opacity | `encodeOpacity({ value })` |
| Order categories by what the plot shows | `orderCategories({ direction: "descending" })` |
| Order categories by another measure | `orderCategories({ by: { field, aggregate }, direction })` |
| Change the statistic (aggregate) of the same field | `changeAggregate({ to: "mean" })` (or `encodeY({ aggregate: "mean" })` for the y channel) |
| Change or switch the chart type, such as to a line or dot chart | `switchMark({ to: "line" })` (a histogram or ECDF names the category to lay the marks along: `switchMark({ to: "line", x: "country" })`) |
| Show only some marks | `filterMarks({ field, op, value })`; undo with `removeMarkFilter()` |
| Add data labels | `createMarkLabels()` (any plot; a box, gradient or raincloud plot labels its centre line) |
| Add a reference line | `createReferenceLine({ y })` or `({ x })` (on an ECDF, `y` is a share from 0 to 1) |
| Add or take off a trend line (scatter plot) | `createRegression()`, `removeRegression()` |
| Facet by another field, or return to one chart | `facet({ field })` on the facet, `removeFacet()` |
| Add a note | `createAnnotation({ text, space: "screen", x, y })` |
| Move or create the legend | `editLegend({ position })` (the chart needs a field on color, stroke, shape, or size; without one the refusal names `encodeColor`) |
| Style axis labels | `editXAxisLabels({ fontSize, color })`, `editYAxisLabels(...)` |
| Style the grid | `editHorizontalGrid({ color })`, `editVerticalGrid({ color })` |
| Resize | `editCanvas({ width, height })` |
| Tighten margins to the content | `fitCanvas()` |
| Change the theme | `applyTheme({ theme: "dark" })` |
| Replace the rows | `reviseData({ values })` |
| Remove a guide | `removeTitle()`, `removeLegend()`, `removeGrid()`, `removeXAxis()` |

Axis and grid calls apply to charts with x and y axes. `orderCategories`
applies to charts with a category axis or sectors. Without `by` it orders by
the plot's own measure, such as the height of each bar or the size of each
sector; a plot that draws every row, such as a scatter plot, has no single
value for a category and the call says which `by` to pass. With `by`,
`aggregate` is one of `sum`, `mean`, `median`, `min`, or `max` and is computed
from the rows behind the mark, so the same call orders a box plot and a bar
chart. `channel` is needed only when both axes hold categories.

## Saying something again

A request that repeats an earlier one is a correction, not a conflict. You do
not remove the earlier decision first.

| Earlier | Appended call | Result |
| --- | --- | --- |
| `encodeColor({ field })` | `editBarMark({ fill })`, or any mark editor with a constant `fill`, `stroke`, `opacity`, or `shape` | Every mark takes the constant; the field encoding and its legend go away |
| `encodeSize({ field })` | `encodePointRadius({ value })` | One radius; the size encoding and its legend go away |
| A constant color | `encodeColor({ field })` | The field colors the marks and brings its legend |
| `encodeX({ field: "price" })` | `encodeX({ field: "region" })` | The axis follows the new field; a text field gets a category axis |
| `encodeY({ field, aggregate: "sum" })` | `encodeY({ aggregate: "mean" })` | Same field, new statistic |
| `filterMarks` on a field | `filterMarks` on the same field | The new condition replaces the old one |
| `filterMarks` on a field | `filterMarks` on another field | Both conditions apply |
| `createLegend()` for color | `createLegend({ channels: ["color", "shape"] })` | One legend for both; it keeps the position and title you gave the earlier one |
| A Canvas created with `plot: { width, height }` | `editCanvas({ width, height })` | The Canvas has that outer size; the plot size is derived |

One color for a line or area chart that was split into series by its color
field keeps the series: the field moves to `group` and every series takes the
same color.

Three things are not replaced silently, because something else still depends
on them. Each refusal names the call to make first:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues a `program` whose mark `"bars"` is colored by a field and laid out with `layoutSeries({ mode: "group" })`.

<!-- snippet-context:end -->

```javascript
import { getErrorDetails } from "ggaction/diagnostics";

try {
  program = program.removeEncoding({ target: "bars", channel: "group" });
} catch (error) {
  const details = getErrorDetails(error);
  // { code: "incompatible-resource", reason: "series-layout", use: "layoutSeries", resourceId: "bars", ... }
  if (details?.reason === "series-layout") {
    program = program
      .layoutSeries({ target: "bars", mode: "overlay" })
      .removeEncoding({ target: "bars", channel: "group" });
  }
}
```

The other two are `selection-reference`, when a stored selection reads the
encoding being removed or replaced (call `removeMarkSelection` with the id in
`resourceId` first), and `shared-scale`, when a re-encoding would change the
type of a scale that other marks read (repeat the call with
`scale: { id: "<new id>" }`).

## Revise or redraw any plot

Use `changeAggregate` and `changeOrientation` for individual changes. A
horizontal bar and a vertical bar accept the same request for a mean.
Use `editPlot` to change several options in one call. The plot keeps the
decisions you made after creation whenever they still apply.

| Request | Call |
| --- | --- |
| Show another statistic | `changeAggregate({ to: "mean" })` |
| Measure another field | `editPlot({ value: field })` |
| Measure another field another way | `editPlot({ value: { field, aggregate: "mean" } })` |
| Group by another category | `editPlot({ category: field })` |
| Split into series | `editPlot({ color: field })` |
| Turn the plot | `changeOrientation({ to: "horizontal" })` |
| Draw it as another kind | `switchMark({ to: "line" })` |

`category`, `value`, and `aggregate` name the same three things on every kind
of plot, so these lines do not depend on how the plot was created: on a bar
plot `value` is its `y` (or its `x` when the bars are horizontal), and on a dot
plot `aggregate` is its `summary`. A `value` given as a field alone keeps the
statistic the plot already shows, and `value: { aggregate }` without a field
changes only the statistic. A statistic is an operation such as `"mean"`, a
parameter object such as `{ op: "quantile", probability: 0.9 }` on a bar or
line plot (`p` is read as the same `probability`), or `false` where the kind
can draw its values unsummarized (a line or dot plot). Each kind draws one list
of statistics, checked the same way when the plot is created, edited or
switched to: a dot, lollipop or dumbbell plot draws mean, median, sum, min and
max. A statistic the kind cannot draw is rejected with reason
`statistic-unsupported` and the statistics it does draw in `candidates`; a
plot that draws one mark per row, such as a scatter plot or a histogram, has
no statistic to change and says so (`no-such-role`), whatever else the call
changes.

A statistic can be undefined for some groups: a standard deviation or a
confidence bound needs two values, so `changeAggregate({ to: "ciLower" })` on a
chart where one category has a single row has nothing to draw for that
category. Every kind answers the same way: the category is left out of the
marks, the axis and the legend, and the rest of the chart is drawn. (An area
created with `missing: "break"` keeps the category and breaks there.) If no
category defines the statistic, the call is rejected with reason
`statistic-undefined` and names a call that draws, such as
`editPlot({ aggregate: "mean" })`.

An order set with `orderCategories` without `by` follows what the plot draws:
after `changeAggregate({ to: "mean" })` the categories are ordered by their
means. An order that names its statistic, as in the example below, keeps it.
An order given as a list of `values` belongs to the category field it lists:
`editPlot({ category })` to another field draws the new categories in their
default order, and the listed order comes back when the field does, whether
the field returns through `editPlot`, `switchMark` or `encodeX`. A later order
for that field replaces it. In the same way a part you turn off keeps the
paint you gave it (error-bar caps, a gradient plot's centre, a regression
band), a legend title you wrote comes back with its field, and data you bound
to one part of a plot (`bindMarkData({ target: "rcPoints", data })`) stays
bound through the plot's later revisions. `bindMarkData` on the plot itself is
`editPlot({ data })`. Labels on a part the new kind does not have (a box plot's
median) move to the new mark and show its value; labels you created without
naming content show what the new mark stands for. An axis you removed stays
removed for the role it showed, also after the plot turns. Editing one part of
a removed axis, such as `editXAxisTitle`, draws that part only.
An axis title the library inferred follows the field the axis shows; a title
you wrote stays when the field changes, and `inspectProgram(program).findings`
reports it with `reason: "axis-title-kept"` until you write another with
`editXAxisTitle` or `editYAxisTitle` (in `use`). `color: false` also puts down
a series bound after the plot was made with `encodeColor({ field })`. `false`
in any series word (`color`, `groupBy`, `split`) means no series on every kind,
when the plot is created as well as edited; a regression's own
`groupBy: false` still draws one fit across its coloured points.
`color: false` also puts down a colour by the plot's own category or a
constant colour. Whatever colours a plot, however it was said (`encodeColor`,
`removeEncoding`, an earlier `editPlot`), is what the next `editPlot` or
`switchMark` starts from: a constant colour moves to the new mark's own colour
(a line's stroke, a bar's fill) and stays over the colour a pie gives its
sectors, and a legend you moved keeps its place when it is drawn again.
`encodeColor({ value })` over a colour series is one colour for the plot: bars,
dots, lollipops, boxes, violins and strips that the series split are one series
again, as after `editPlot({ color: false })` (for these kinds `groupBy` and
`split` name the same series as `color`), while the lines or areas of a line,
area, density or ECDF plot stay separate paths in that colour.

A role a kind does not have at all, such as `value` on a dumbbell plot (which
measures `start` and `end`), is refused the same way and names the kind that
has it. Every `create*Plot` action reads the same words, so a plot can be made
in them too: `createBarPlot({ category: "region", value: { field: "sales", aggregate: "sum" } })`.
The [role-word table](api/basic-charts.md) lists them for each kind.

`editPlot` also takes any option of the action that created the plot, under
the same name: `y` for a bar plot, `summary` for a dot or lollipop plot, `field`
and `maxBins` for a histogram. An object option keeps the keys you do not
name, so `{ y: { aggregate: "mean" } }` keeps the field; naming another
field drops a `fieldType` stated for the old one, so the new field's type is
inferred unless you state it. A kind's own editor (`editBoxPlot`,
`editViolinPlot`, `editGradientPlot`, `editRadarPlot`, `editEndpointPlot`,
`editECDFPlot`, `editRaincloudPlot`) is `editPlot` under the kind's name: it
takes the options of the kind's create action, makes the same revision and
draws the same chart. A field the data does not have is refused before the plot
changes, with `reason: "field-unavailable"`.

`switchMark` accepts `bar`, `line`, `area`, `point`, `dot`, `lollipop`, `pie`,
`rose`, `radialBar`, `histogram`, `density`, `ecdf`, `box`, `violin`,
`gradient`, `strip`, `beeswarm`, `raincloud`, `regression`, and `heatmap`. The
category, the measured field, its statistic, and the series carry over. Colors,
labels, filters, category order, axis titles, scale settings, reference lines,
overlays, and a regression added with `createRegression` stay with the plot
through both calls. A regression is fitted again to the fields the plot shows,
and one that was given its own fields turns with the plot;
a plot that is no longer a scatter of two quantities cannot hold one, and the
call says to append `removeRegression()` first.

What the chart showed, it keeps showing. Axes and grid lines stay for the plot
that replaces the old one, a legend follows the field it explained with its
position and title, and a grid or legend you removed stays removed, even on a
kind that would draw one by default (a strip switched to a box); turned, a
removed grid direction follows its axis like a removed axis. A reference
line or band follows the axis it was drawn against: turning the plot turns it,
so `createReferenceLine({ y: 100 })` on vertical bars is at `x: 100` once the
bars are horizontal.

Both calls take several statements at once. `editPlot({ orientation:
"horizontal", aggregate: "mean" })` revises the statistic and turns the plot,
and `switchMark({ to: "line", aggregate: "mean" })` redraws it with another
statistic. `switchMark` reads `category`, `value`, and `aggregate` the same way
`editPlot` does, and also takes the options of the new kind's own create
action, such as `maxBins` for a histogram.

A series goes to every kind that can draw one, including a histogram, a density
plot, and an ECDF, which draw one distribution per series, and a box or violin
plot, which stands one box or violin per series value side by side in each
category's band. A kind that has no series, such as a gradient plot or a pie,
does not drop it silently: the call is rejected with reason `series-not-kept`,
and `color: false` in the same call hands the plot over without it.

```javascript
const pie = program.switchMark({ to: "pie", color: false });
```

```javascript
import { chart } from "ggaction";

const sales = [
  { country: "JP", segment: "a", revenue: 10 }, { country: "JP", segment: "b", revenue: 30 },
  { country: "KR", segment: "a", revenue: 40 }, { country: "KR", segment: "b", revenue: 50 },
  { country: "US", segment: "a", revenue: 70 }, { country: "US", segment: "b", revenue: 20 }
];

const revised = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ id: "sales", values: sales })
  .createBarPlot({ id: "revenue", x: "country", y: { field: "revenue", aggregate: "sum" } })
  .orderCategories({ by: { field: "revenue", aggregate: "sum" }, direction: "descending" })
  .editYAxisTitle({ text: "Revenue" })
  .changeAggregate({ to: "mean" })         // mean instead of sum; order and title stay
  .switchMark({ to: "lollipop" })           // the same means as lollipops
  .changeAggregate({ to: "median" })       // now show medians on the lollipop plot
  .changeOrientation({ to: "horizontal" }); // countries down the side
```

When the new kind needs a variable the plot does not have, the call is
rejected with the option to add and the fields that fit. A histogram has one
measured field, so drawing it as bars needs a category:

```javascript
const bars = histogram.switchMark({ to: "bar", x: "country" });
```

A kind whose parts add up to a whole (`pie`, `rose`, `radialBar`) draws sums
and counts only; switching from a mean asks for `aggregate: "sum"` in the same
call. A histogram turns like a bar plot. `changeOrientation({ to: "horizontal" })`
bins along y and counts along x, and a density plot turns its curve onto its
side (`densityChannel: "x"`). A histogram or density assembled from a mark and
its encoder turns the same way, by `changeOrientation({ target, to })` or by
saying the encoder again with the other side
(`encodeHistogram({ orientation: "horizontal" })`,
`editDensity({ densityChannel: "x" })`); the bins, the counts and the curve are
the same, and the scales and guides move with their axes. `orientation` means the same when the plot is
created, edited or switched to: `switchMark({ to: "density", orientation:
"horizontal" })` draws what `createDensityPlot({ field, densityChannel: "x" })`
draws. An ECDF, pie, and heatmap have one orientation. A grid redrawn by a turn
or a switch stays beneath the marks.

## A session of appended requests

The program below builds a dot plot and then applies six requests in the order
they might arrive. No request reads the code above it.

```javascript
import { chart } from "ggaction";
import { renderToSVG } from "ggaction/svg";

const rows = [
  { country: "JP", year: 2023, sales: 120 }, { country: "JP", year: 2024, sales: 180 },
  { country: "KR", year: 2023, sales: 90 },  { country: "KR", year: 2024, sales: 60 },
  { country: "US", year: 2023, sales: 210 }, { country: "US", year: 2024, sales: 150 },
  { country: "DE", year: 2023, sales: 40 },  { country: "DE", year: 2024, sales: 260 }
];

let program = chart()
  .createCanvas()
  .createData({ values: rows })
  .createDotPlot({ category: "country", value: "sales", summary: "sum", orientation: "vertical" });

// "Sort the countries by total sales."
program = program.orderCategories({ by: { field: "sales", aggregate: "sum" }, direction: "descending" });
// "Show the mean instead of the sum." The order above is kept.
program = program.editEndpointPlot({ summary: "mean" });
// "Add a title."
program = program.editTitle({ text: "Average sales by country, 2023 to 2024" });
// "Label the dots."
program = program.createMarkLabels();
// "Make the dots orange." Edits the dots, not the labels added just before.
program = program.encodeColor({ value: "#c2410c" });
// "Mark the target."
program = program.createReferenceLine({ y: 150 });

const svg = renderToSVG(program);
```

## Name a target when the chart has several marks

A chart that layers different marks, such as bars with a line on top, has more
than one mark a call could mean. The call then uses the mark made last, or asks
for a target when that does not decide it. Three rules keep the choice in view:

- A removal is never decided by which mark was made last. `removeMark()`,
  `removeMarkLabels()`, `removeRegression()`, `removeEncoding()`,
  `removeMarkFilter()`, `removeMarkVisibility()`, `removeJitter()`,
  `removePointPacking()`, and `removeCategoryOrder()` without `target` act on
  the one mark that has what they remove; with several they are rejected with
  `code: "ambiguous-resource"` and the ids in `candidates`.
- A call the mark made last cannot take does not move to another mark.
  `editPlot({ aggregate: "mean" })` after a scatter plot is rejected, and
  `candidates` lists the marks that take it.
- `describeAction(program, { action, options, execute: true })` names the mark
  a call without `target` changes in its `target` check: `reason:
  "current-mark"` for the mark made last, `"only-candidate"` for the one mark
  the action applies to.

Name the mark to decide it yourself:

```javascript
const teal = program.encodeColor({ target: "revenue", value: "#0f766e" });
```

The parts attached to a mark are styled through their own editor or by name:

```javascript
const styled = program
  .editTextMark({ fill: "#111827", fontSize: 13 }) // data labels
  .editRuleMark({ strokeDash: "dashed" });          // reference line
```

Read mark IDs from the program with
[`inspectProgram(program).views`](./inspection.md) when you did not write the
earlier calls.

## Faceted charts

A unit call appended to a facet edits the unit and replays the facet. These two
programs draw the same cells:

```javascript
import { chart } from "ggaction";

const rows = [
  { product: "A", region: "North", segment: "retail", sales: 12 },
  { product: "B", region: "North", segment: "online", sales: 18 },
  { product: "A", region: "South", segment: "online", sales: 9 },
  { product: "B", region: "South", segment: "retail", sales: 15 }
];
const unit = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ values: rows })
  .createBarPlot({ x: "product", y: { field: "sales", aggregate: "sum" } });

const titledThenFaceted = unit.editXAxisTitle({ text: "Product" }).facet({ field: "region" });
const facetedThenTitled = unit.facet({ field: "region" }).editXAxisTitle({ text: "Product" });
```

A legend call is the same. On a facet whose panels each draw the unit's legend,
`editLegend({ position: "bottom" })` moves it in every panel and `removeLegend()`
removes it from every panel; on a facet with a shared parent legend it edits
that one.

The unit's Canvas size is the size of the whole figure: the panels share it,
and later titles, legends, headers and layout edits take their room from the
panels. `editCanvas({ width, height })` on the facet asks for a new whole size.
A unit of any size can be faceted. When a panel's share has no room for its
header, the panels gain the room they need and the figure takes the closest
size that draws them. A facet title wider than the facet wraps to it.

Faceting is an edit like any other. `facet` on a facet changes the partition
and keeps the other facet decisions; `removeFacet()` returns to the chart with
everything appended after the facet:

```javascript
import { chart } from "ggaction";

const rows = [
  { product: "A", region: "North", segment: "retail", sales: 12 },
  { product: "B", region: "North", segment: "online", sales: 18 },
  { product: "A", region: "South", segment: "online", sales: 9 },
  { product: "B", region: "South", segment: "retail", sales: 15 }
];
const unit = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ values: rows })
  .createBarPlot({ x: "product", y: { field: "sales", aggregate: "sum" } });

const refaceted = unit.facet({ field: "region" }).facet({ field: "segment" });
const bySegment = unit.facet({ field: "segment" }); // draws the same as refaceted

const unfaceted = unit.facet({ field: "region" }).encodeColor({ field: "segment" }).removeFacet();
const colored = unit.encodeColor({ field: "segment" }); // draws the same as unfaceted
```

## Compositions of charts

A composition of different charts (`hconcat`, `vconcat`) is several views drawn
together. A call appended to it, with no view named, is said to each view and
lands on every view that accepts it:

```javascript
// Alternatives: each is appended to the same dashboard.
const colored = dashboard.encodeColor({ target: "bars", field: "country" }); // the view that holds "bars"
const crimson = dashboard.editBarMark({ fill: "crimson" });                   // every view that draws bars
const gridless = dashboard.removeGrid();                                      // every view
const revised = dashboard.reviseData({ values: rows });                       // every view that reads that data
```

So a call that names a mark, a field or a dataset finds the views that hold
it. A facet inside the composition is one view and replays the call on its
unit. When no view accepts the call it is rejected: with the one reason when
the views agree, otherwise with each view's reason after its name.

The Canvas of a composition is the composed one. `editCanvas({ width, height })`
gives the whole composition that size, and later edits keep it: the room the
composition adds around its views stays, and the views share the rest in the
proportions they have. A facet shares it among its columns and rows. Everything else asked of the
Canvas (`background`, `margin`, `layout`) and `fitCanvas()` are asked of each
view. `createTitle` and `editTitle` title the composition itself.

To edit one view only, name it:

```javascript
const relabeled = dashboard.editXAxisTitle({ target: { childPath: ["left"] }, text: "Revenue" });
```

## Field encodings on a finished plot

`encodeColor({ field })`, `encodeShape`, `encodeSize`, `encodeOpacity`,
`encodeStroke` and `encodeStrokeDash` appended to a plot draw what the plot's
create action draws when it is given that option:

```javascript
import { chart } from "ggaction";

const base = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ values: [
    { region: "North", channel: "retail", sales: 12 }, { region: "North", channel: "online", sales: 18 },
    { region: "South", channel: "online", sales: 9 }, { region: "South", channel: "retail", sales: 15 }
  ] });

// The same chart, built two ways.
const atCreation = base.createBarPlot({ x: "region", y: { field: "sales", aggregate: "sum" }, color: "channel" });
const appended = base.createBarPlot({ x: "region", y: { field: "sales", aggregate: "sum" } })
  .encodeColor({ field: "channel" });
```

- **The legend follows.** The first field encoding a legend can explain brings
  that legend, and so does a later one while the plot's legends are shown. A
  plot created with `guides: false` or `legend: false` keeps none, and a legend
  you removed is not made again: not by a later encoding, nor by `editPlot` or
  `switchMark`, until you create one with `createLegend`. A legend that went
  with its encoding (`removeEncoding`) was not removed by you, so the next field
  brings one. The legend a new encoding brings joins the plot's legends where
  you placed them (an edge, or a group's `at`) when it fits there.
- **Summarized plots are split.** A dot, lollipop, box, density, ECDF or violin
  plot draws one mark for many rows, so its marks do not carry the other
  columns. Coloring one by another column of its data redraws the plot with
  that column as its series: one point per region becomes one point per region
  and channel, one box per region becomes one box per region and channel side
  by side. `createDotPlot`, `createLollipopPlot`, `createBoxPlot` and
  `createViolinPlot` take the same request as `color`. Removing that color with
  `removeEncoding({ target, channel: "color" })` draws the plot without the
  series again, on every kind (a bar's stacked segments included), as
  `editPlot({ color: false })` does.
- **An inferred type follows the field.** `encodeX({ field })` and the other
  position encoders infer the type of a new field, as `editPlot` does: after
  `encodeX({ field: "country" })`, `encodeX({ field: "units" })` draws units
  as quantitative. A `fieldType` you stated stays for the next field until you
  state another. Labels made without naming their content
  (`createMarkLabels()`) show what the mark stands for after the encoding
  changes, through either door.
- **A kind without a series says so.** A gradient or raincloud plot is refused
  with `reason: "no-series"`; a column that exists nowhere is refused with
  `reason: "field-unavailable"` and the columns there are.

## Layout on a fixed Canvas

`createCanvas({ width, height })` keeps the outer size you give. When a guide
does not fit the margins, the plot gives up space and the guide is placed with
a small gap to the Canvas edge; long titles wrap and crowded axis labels wrap,
rotate, or thin out. The margins you set act as minimums.

Pass `layout: "strict"` to keep exact margins and receive an error instead:

```javascript
const strict = chart().createCanvas({ width: 640, height: 400, layout: "strict" });
```

When the Canvas cannot hold its guides and a readable plot at the size you
gave, a legend wraps first and then the Canvas grows by what is missing.
It returns to your size when the guides fit again: the size is worked out from
what the chart holds now and the size you gave, so removing a legend or a title
gives its room back. No edit is refused for space unless you asked for
`layout: "strict"`.

With exact `plot: { width, height }` the plot keeps its size and the margins
grow around it, and shrink again when a guide is removed. Labels and titles
adapt as on the default layout. Only what must fit inside the plot, such as an
in-plot legend or a table, is refused; the message names a plot that holds it,
or `editCanvas({ plot: false })`.

Every decision the layout makes for you is listed by
`inspectProgram(program).findings`: `canvas-grown`, `labels-adapted` (labels
wrapped, turned, or thinned), `title-wrapped`, and `legend-wrapped`. Read them
after an edit to see what changed beyond what you wrote.

## One word per option

An option that means one thing has one name, one value set and one reset word
on every action. A neighbouring word is read from one table
(`src/core/optionAliases.js`) and the call runs in the action's own word, so its
trace and its refusals are that call's. Saying both words at once is refused
with `reason: "option-renamed"`.

| You write | The action takes | Where |
| --- | --- | --- |
| `id` / `target` | the other | an edit or removal (a create never reads `target` as the id it makes) |
| `data` / `source` | the other | a plot, a data edit |
| `color` | `fill`, or a line's `stroke` | a mark's fixed paint; a guide's `stroke` is its `color` |
| `lineWidth` / `strokeWidth` | the other | everywhere |
| `title` / `text` | the other | a guide's words; `text: false` removes the title |
| `direction: "ascending"`, `values: [...]` | `order` | category and legend order |
| `bin: { maxBins }`, `predicate: { op, value }` | the members written flat, or the group | histograms, filters |
| `yScale: {...}` | `y: { field, scale: {...} }` | every plot, density plots included |
| `minPlotSize` | `minPlotWidth` and `minPlotHeight` | `fitCanvas` |
| `"middle"`, `"start"`, `"end"` | `"center"`, `"left"`, `"right"` | every `align` |
| `"skip"`, `"drop"`, `"omit"`, `"break"`, `"drop-row"` | the one the action takes | every `missing` |

The same reading applies inside option objects (`plotBorder: { color }`,
`bar: { fill }`, `bin: { binStep }`). `null` is the reset marker: it is read as
`"auto"`, the default of any option that has one, so `editCanvas({ margin:
"auto" })` and `editCanvas({ margin: null })` both return the margin to its
default (also per side: `margin: { top: "auto" }`).

A value format is the same everywhere a format is taken: numeric
`[$][,][.precision][f|%|e]` (`"$,.0f"`, `".1%"`, `".2e"`) or a UTC pattern
(`"%Y-%m-%d"`). Declare a field's title and format once with its data, in the
schema (`schema: { fields: [{ name: "v", storageType: "number", title:
"Revenue", format: "$,.0f" }] }`): axis and legend titles, `"auto"` value labels
and tooltips read them where nothing is authored.

A composition slot is named by the plot it holds: `sales.hconcat(trend)` has
the slots `"sales"` and `"trend"`, and `insertCompositionChild({ program })`
without an id takes its plot's id. A treemap is drawn from rows like any other
plot: `createTreemapPlot({ category: ["region", "country"], value: "sales" })`.

## When a call is rejected

A rejected call leaves the program unchanged. Read the structured details to
choose the next call without reading earlier code:

```javascript
import { getErrorDetails } from "ggaction/diagnostics";

try {
  program.createLegend();
} catch (error) {
  const details = getErrorDetails(error);
  // On a chart whose marks have no color field:
  // { code: "missing-resource", reason: "missing-resource", use: "encodeColor", resource: "legend", action: "createLegend", ... }
  if (details?.reason === "missing-resource") program = program.encodeColor({ field: "segment" });
}
```

A `create*` call for a guide the chart already has is not rejected: it revises
that guide with what the call says, and changes nothing when it says nothing
new. `createTitle({ text })` on a titled chart is `editTitle({ text })`, and
`createAxes()` or `createLegend()` on a complete chart return it unchanged.
The Canvas is the same: `createCanvas({ width: 800 })` on a chart that has one
is `editCanvas({ width: 800 })`. So is a regression, because points carry one:
`createRegression({ method: "loess" })` on points that have a regression is
`editRegression({ method: "loess" })`.

A mark or a dataset has an id, so a second `create*` with that id could mean
"change it" or "add another". It is rejected, and the message gives both ways
on: `Mark "main" already exists. Use editPlot({ target: "main", ... }) to
change it, or give the new one another id.`

| `reason` | Meaning | Next call |
| --- | --- | --- |
| `duplicate-resource` | A `create*` named another scale or mark than the guide that is there follows | The action in `use`, usually the matching `edit*` |
| `duplicate-id` | A `create*` named the id of a mark or dataset the chart already has, or left out `id` while its default id is taken | The action in `use` (`editPlot`, `edit<Type>Mark`, `reviseData`, `editDerivedData`) with the id in `target`, or another id to add one |
| `chart-owned` | A data call named a table a plot made for its own marks; `target` is the plot | The plot's editor in `use`, such as `editPlot({ target })`, or `removeMark({ target })` |
| `owned-mark` | `removeMark` named a part of a plot, such as a box plot's whisker | `removeMark({ target })` with the plot in `target` (in `use`) |
| `legend-not-kept` | A color re-encoding needs another kind of legend, and the legend has settings that kind cannot keep | `removeLegend({ target })` (in `use`), then repeat the call |
| `data-order` | `orderCategories` on a waterfall or OHLC plot, which draws its categories in row order | Order the rows, or `editXScale({ target, domain })` (in `use`) |
| `field-unavailable` | The field is a column of no data the mark can read | One of the columns in `candidates` |
| `no-series` | A gradient or raincloud plot was asked to split its marks by another field | A kind that has a series: `switchMark({ to: "box" })` or `"violin"`, or color by the plot's own category |
| `split-unavailable` | The plot cannot be split by that field; the message carries why | A field the kind can split by, or another kind |
| `missing-resource` | Nothing to edit and nothing it could be made from | Add what the message names, such as a color field for a legend |
| `mark-type` | The named target is another kind of mark | A call for that mark type, or `encodeColor({ value })` |
| `encoded-property` | A wrapped call set a constant where a field encoding holds the property; a call you append replaces the encoding instead | The action in `use` (`encodeColor` or `encodeStroke` with `value`) |
| `series-layout` | `removeEncoding({ channel: "group" })` while a series layout reads the group | `layoutSeries({ target, mode: "overlay" })`, then repeat the call |
| `selection-reference` | A removal or replacement of an encoding a stored selection reads | `removeMarkSelection({ selection })` with the id in `resourceId`, then repeat the call |
| `shared-scale` | A re-encoding would change the type of a scale other marks read | The same call with `scale: { id: "<new id>" }` |
| `discrete-axis` | A tick count was requested on a category axis | `values` on that axis, or the count on the other axis |
| `selection-grain` | A selection names a field the drawn marks do not keep | Filter the data instead of the marks |
| `composition` | No view of a composition accepts the call; the message carries each view's reason | A call one of the views accepts, or `target: { childPath: [...] }` to name the view |
| `guide-space` | Strict layout, an exact plot that cannot hold an in-plot guide or table, or a facet or composition child whose guides do not fit | A larger Canvas; for an exact plot the call in `use` (`editCanvas` with `requiredPlot`, or `plot: false`); or the default layout |
| `outside-domain` | A reference value beyond a fixed scale domain | A value inside the domain, or `editScale({ id, domain })` first |
| `channel` | `orderCategories` named a channel without categories | Omit `channel`, or use one from `candidates` |

To check a call before appending it, use
[`describeAction`](./inspection.md#preflight-an-action) with `execute: true`.
