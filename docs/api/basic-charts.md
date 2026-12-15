---
layout: default
title: Basic Charts
---

# Basic Charts

{% include chart-example.html id="scatterplot" lead=true %}

Basic chart actions create a complete mark, its encodings, and applicable
guides in one traceable call. Create a Canvas and dataset first, then provide
only the fields that define the chart.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const program = chart()
  .createCanvas()
  .createData({ values })
  .createScatterPlot({ x: "horsepower", y: "mpg", color: "origin" });
```

These actions are conveniences over the regular mark, encoding, and guide
actions. They call those wrapped actions as trace children; they do not add a
second chart specification or compile semantics during rendering.

Their existing nested mark styles accept the same shape details as direct
marks: Point, Line, Area, Arc, Rule, and Tick styles accept `lineCap`,
`lineJoin`, and `miterLimit`; Bar and Rect styles also accept `cornerRadius`.
See [Mark Style](./appearance/mark-style.md#stroke-caps-joins-and-rounded-rectangles).

This page covers six common Cartesian facades. Use [Choose a Chart](./chart-picker.md)
for all H0 chart families and their package and editing paths.

## Missing values

Every plot kind that reads a value takes `missing`: `"skip"` (`"drop"` is the
same word) leaves out a row with a missing value and draws the rest, and
`inspectProgram` reports a `missing-skipped` finding with the count; `"error"`
refuses the row instead. A plot that states no policy skips when its rows miss
a mapped value (a line breaks there where its positions allow it), and over
complete rows stores no policy. Raincloud and endpoint plots use the same complete observations for
all their children, retain the original source for later role edits, and replay
the policy when data is revised. Other statistical requirements still apply:
for example, a density estimate needs enough varying observations per group.

## Example with real data

<!-- showcase-program:global-temperature-heatmap:start -->

{% include chart-example.html id="global-temperature-heatmap" %}

`createGlobalTemperatureHeatmap` builds this chart from real data. It receives the rows of `data/showcase/global-temperatures.csv` (NASA GISTEMP, public domain) with numeric fields parsed.
Draw the returned program with `render` in a browser or `renderToPNG` in Node.

```javascript
import { chart } from "ggaction";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// NASA GISTEMP global monthly anomalies relative to 1951–1980.
export function createGlobalTemperatureHeatmap(temperatures) {
  const cells = temperatures.flatMap(row => MONTHS.map(month => ({
    year: row.Year,
    month,
    anomaly: row[month]
  }))).filter(cell => Number.isFinite(cell.anomaly));

  return chart()
    .createCanvas({
      width: 960,
      height: 360,
      margin: { top: 80, right: 140, bottom: 50, left: 60 }
    })
    .createData({ id: "temperatures", values: cells })
    .createHeatmap({
      id: "anomalies",
      x: { field: "year", fieldType: "ordinal" },
      y: { field: "month", fieldType: "ordinal", scale: { domain: MONTHS } },
      color: {
        field: "anomaly",
        fieldType: "quantitative",
        // A symmetric domain keeps zero anomaly at the white center.
        scale: { type: "sequential", domain: [-1.4, 1.4], range: ["#2166ac", "#f7f7f7", "#b2182b"] }
      },
      guides: {
        axes: {
          x: {
            title: { text: "Year" },
            ticksAndLabels: { values: [1880, 1900, 1920, 1940, 1960, 1980, 2000, 2020] }
          },
          y: { title: false }
        },
        legend: { title: "Anomaly (°C)" }
      }
    })
    .createTitle({
      text: "Global surface temperature, 1880–2023",
      subtitle: "Monthly anomaly from the 1951–1980 mean · NASA GISTEMP"
    });
}
```

This program is copied from its example as written, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- showcase-program:global-temperature-heatmap:end -->

## Choose a facade

| Facade | Shortest complete decision | Guides when omitted |
| --- | --- | --- |
| `createScatterPlot` | `{ x, y }` | applicable guides |
| `createTextPlot` (Full only) | `{ x, y, text }` | applicable guides |
| `createLinePlot` | `{ x, y }` | applicable guides |
| `createBarPlot` | `{ x, y }` | applicable guides |
| `createHistogram` | `{ field }` | applicable guides |
| `createHeatmap` | `{ x, y }`, or `{ x, y, bin: {} }` | applicable guides |

These facades create a complete common Cartesian chart from fields. After
creation, revise the plot by appending a call: `editPlot` restates any option
of the facade, and `switchMark` redraws the plot as another kind (see
[Revise or redraw a plot](#revise-or-redraw-a-plot)). The actions that own one
decision, such as `encodeY`, `editScale`, `editBarMark`, or `editLegend`, remain
available for that decision.

### The Basic package entry

`ggaction/basic` keeps its smaller creation API. Its available field encodings
can be called again to replace settings on an existing scale of the same type;
all dependent marks and guides are validated and updated together. It does not
expose the Full `editScale`, focused scale editors, or legend editors. Use Full
for scale-type transitions, or create a new scale ID in Basic. See
[Encoding reassignment](./encodings.md#reassign-an-existing-encoding).
Basic also supports `createParameter` and `createComputedData`, including explicit
version 2 expressions. Parameter editing/removal and derived-data editing remain
Full actions. [Expressions and parameters](./data/expressions-and-normalization.md)

What a Basic program can change after creation is its Canvas (`editCanvas`, and
`createCanvas` again), its marks (`editPointMark`, `editLineMark`,
`editBarMark`, `editRectMark`), and its axes (`editAxes` and the axis line,
tick, label, and title editors). `editTitle`, `editPlot`, `switchMark`,
`reviseData`, and the remove actions are Full actions: build the chart from
`ggaction`, or continue the Basic program with `chart(program)` from `ggaction`,
to append them. Called on a Basic program, a Full action is refused with
`reason: "entry-action"` and a message naming that way on. A Basic refusal names in `use` only a call the Basic
program has; when the next step is a Full action, the message says so.

## Revise or redraw a plot

A plot made by one of these facades, or by any other `create*Plot` action, is
revised by appending a call to the program. You do not go back to the `create`
call or rebuild the chart. Both actions are part of the Full `ggaction` entry;
`ggaction/basic` does not include them.

```text
editPlot(options: EditPlotOptions): ChartProgram
switchMark(options: SwitchMarkOptions): ChartProgram
```

| Action | Options | Result |
| --- | --- | --- |
| `editPlot` | `{ target?, ...options }`: any option of the plot's create action, or a role word | The same kind of plot with those options restated; every option the call does not name stays |
| `switchMark` | `{ target?, to, ...options }`: `to` names the new kind; other options are passed to that kind | The same data, roles, and guides drawn as another kind |

`target` is the plot's `id`. Omit it when the chart has one plot. `to` is one
of `bar`, `line`, `area`, `point`, `dot`, `lollipop`, `pie`, `rose`,
`radialBar`, `histogram`, `density`, `ecdf`, `box`, `violin`, `gradient`,
`strip`, `beeswarm`, `raincloud`, `regression`, or `heatmap`. The chart title,
the axes, and the legend are kept. To change a statistic as well as the kind,
append `editPlot` after `switchMark`.

Role words name what an option does rather than where it is drawn, so the same
word works whether the plot is vertical or horizontal and whatever kind it is.
Every complete-plot action reads them when it creates a plot, also as the
`plot.options` of `createLayerPlot` and `createAdjacentPlot`, and `editPlot`
reads them when it restates one:

| Role word | Means | Shapes | Example |
| --- | --- | --- | --- |
| `category` | The discrete field whose values lay out the marks; a field of another type is read as its values | `"field"`, `{ field }` | `createBarPlot({ category: "region", value: "sales" })` |
| `value` | The measured field | `"field"`, `{ field }`, and `{ field, aggregate }` on a kind that summarizes | `createDotPlot({ category: "region", value: { field: "sales", aggregate: "mean" } })` |
| `aggregate` or `summary` | How rows are summarized into one mark, beside the value | an aggregate operation | `editPlot({ aggregate: "mean" })` |
| `color`, `groupBy` or `split` | The field that separates the marks into series | `"field"`, `{ field }`; `false` in a word the kind does not have means no series, and in its own word keeps the kind's meaning | `createHistogram({ value: "sales", groupBy: "region" })` |
| `x`, `y` | A position on a Cartesian kind; on a kind named by category and value, the position each stands on | as the kind's position | `createDotPlot({ x: "region", y: "sales" })` |
| `theta`, `radius` | A position on a polar kind | as the kind's position | `createPiePlot({ category: "region", theta: "sales" })` |
| `orientation` | `"vertical"` (the category runs along x, the value up y) or `"horizontal"`; a one-field kind is vertical when its field runs along x | `"vertical"`, `"horizontal"` | `createBoxPlot({ category: "region", value: "sales", orientation: "horizontal" })` |
| `data` | The dataset the plot reads | a dataset id | `createAreaPlot({ data: "monthly", x: "month", y: "sales" })` |

A kind's own words stay its words and mean the same request: a histogram's
`field`, a pyramid's `stage`, an area's `valueChannel`, a density plot's
`densityChannel`, a dumbbell's `start` and `end`, a rug's `edge`. The plot
records the request in its own words, so `editPlot` and `switchMark` read it the
same whichever words made it. A summarized value on a kind whose marks each draw
one row (an area, a heatmap, a radar) is drawn from the rows summarized first,
into the plot's own `<id>SummaryData` dataset.

A role word the plot's kind does not have is rejected, not ignored, when the
plot is created as when it is edited. A scatter plot draws one mark per row, so
`aggregate` (or a position stated with `aggregate`) is rejected with
`reason: "no-such-role"`, `candidates` lists the roles the kind has, and `use`
names a sibling action that has the role (`createDotPlot` here). A histogram or
a pie has one orientation, so `orientation` is rejected with
`reason: "single-orientation"`. A role stated twice with two different values,
such as `category` beside the position it names, is rejected with
`reason: "role-conflict"`; two different statistics, such as
`value: { field, aggregate: "mean" }` beside `aggregate: "sum"`, with
`reason: "statistic-stated-twice"`. A new kind that needs a position the
plot does not have, such as a category for a histogram redrawn as bars, is
rejected with `reason: "role-missing"`, and the fields to choose from are in
`candidates`. See [Errors and Recovery](../errors-and-recovery.md#reasons).

| Kind | Category | Value | Summary | Series | Turns with `orientation` |
| --- | --- | --- | --- | --- | --- |
| bar, line | `category` or the position it stands on | `value`, `{ field, aggregate }` | `aggregate`, `summary` | `color` (`groupBy`, `split`; a line also takes `groupBy` itself) | yes |
| area | as bar | as bar; summarized first | as bar | `color`, `groupBy` (`split`) | yes (`valueChannel`) |
| scatter, text, strip, beeswarm, box, violin, gradient | `category` (not on a scatter's two measures) | `value` | no | `color` (`groupBy`, `split`; a violin also takes `split` itself) | yes |
| interval | `category` | `value`; `{ field, aggregate: "mean" \| "median" }` is its center | `aggregate`, `summary` | `color`, `groupBy` | yes |
| regression | no (`x` is continuous) | `value` | no | `color`, `groupBy` | yes |
| horizon, trail | no for horizon | `value` | no | horizon: `groupBy` (`split`); trail: `color`, `groupBy` | no |
| dot, lollipop | `category`, or `x`/`y` | `value`, or `x`/`y` | `summary`, `aggregate` | `color` | yes |
| dumbbell | `category`, or `x`/`y` | `start`, `end` (no single `value`; `createDotPlot` has one) | `summary`, `aggregate` | no | yes |
| raincloud | `category`, or `x`/`y` | `value`, or `x`/`y` | no | `color` | yes |
| pie | `category` | `value` or `theta` | `aggregate`, `summary` | `color` | no |
| rose, radial bar | `category` or `theta` | `value` or `radius` | `aggregate`, `summary` | `color` | no |
| radar | `category` or `theta` | `value` or `radius`; summarized first | `aggregate`, `summary` | `color`, `groupBy` | no |
| polar scatter, polar line | `category` or `theta` | `value` or `radius` | no | `color` (polar line also `groupBy`) | no |
| histogram | (`category` names the series) | `value` or `x` (`field`); `y` stands it horizontal | no | `color` (`groupBy`, `split`, `category`) | yes (its own `orientation`) |
| density, ECDF | (`category` names the series) | `value` or `x`; a density also `y` (`field`) | no | `color`, `groupBy` (`split`, `category`) | density: yes (`densityChannel`) |
| rug | no | `value` (`x` or `y`) | no | no | yes (`edge` follows) |
| heatmap | `category` (`x`) beside `y` | `value` (`color`); summarized first | `aggregate`, `summary` | no | no |
| pyramid | `category` (`stage`) | `value` | no | `color` | its own `orientation` |
| waterfall, OHLC | `category` (`x`) | waterfall: `value` or `y`; OHLC: `low`, `high`, `open`, `close` | no | no | no |
| parallel coordinates, table, tree, treemap, partition, graph, calendar | no | no | no | parallel coordinates and table: `color` | no |

The two examples continue from `program`, a bar plot of total sales per region
made with `createBarPlot({ x: "region", y: { field: "sales", aggregate: "sum" } })`
over rows that have `region`, `sales`, and `profit`.

Show mean profit instead of total sales:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const byProfit = program.editPlot({ value: "profit", aggregate: "mean" });
```

Draw the same totals as a line:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const asLine = program.switchMark({ to: "line" });
```

[Editing a Chart](../editing-charts.md#revise-or-redraw-any-plot) is the guide
to these two actions: what each kind keeps, how a session of appended requests
reads, and how compositions and facets take the same calls.

## Shared behavior

- `data` is optional when there is a current dataset or exactly one dataset.
  With several datasets, a facade that names none reads the data stated last
  when it has the fields the request names; when it does not and exactly one
  dataset does, that one is read. When several others have them the call is
  rejected (`code: "ambiguous-resource"`, the datasets in `candidates`): name
  one with `data`. `inspectProgram` reports each call that read data without
  naming it while the chart had more than one dataset
  (`code: "resolved-target"`).
- `id` is optional for the first chart of each family. A stable default role is
  used; a conflicting role requires an explicit ID.
- A field may be a string or an encoding option object. Use the object form for
  field types, scales, aggregates, and other channel-specific options.
- A second plot on the same frame shares it. A position that names no scale
  reads the scale the frame already uses for that channel when that scale can
  read the field (a category on a band or point scale, a measure on a
  continuous one), whichever facade is called and in whichever order; a mark
  that stands on bands turns a point scale into its bands. The guides that
  agree are shared: the same scale keeps its axis and grid, and a channel on
  the same field and scale keeps its legend. The guides that differ are added:
  an x scale of its own gets its own axis on the opposite side, and a legend of
  a kind the chart does not have yet gets its own block. When the block a
  legend would take already shows something else, the plot is drawn without a
  legend of its own. Existing titles and styles are retained.
- `guides` is optional. Omission or `{}` asks for those defaults. A request
  that states something an existing guide shows differently (another title, a
  removed line, another symbol) is rejected with `reason: "guide-conflict"`
  and the guide's editor in `use` (`editXAxis`, `editYAxis`, `editLegend`,
  `editGrid`); `guides: false` adds the plot without stating it.
- A plot whose positions the frame's axes cannot read (a category where the
  frame measures, a second y scale) is rejected with
  `reason: "incompatible-frame"` and `use: "createAdjacentPlot"`; the message
  writes the `createAdjacentPlot({ plot: { action, options } })` call that draws
  it in a frame of its own beside the chart. Guides never decide this: the
  same pair is drawn or rejected with and without `guides: false`.
- `guides: false` and nested `false` skip this call's requests; they do not delete
  existing guides. Automatic `createGuides()` also keeps existing collections and
  creates missing applicable collections. An explicit collection object retains
  its child action's strict create contract; use the owning editor to revise it.
  See [guide creation and reuse](./guides.md#createguidesoptions).
- Facade guides describe the facade's own layer and coordinate. Cartesian facades
  accept Cartesian axes and grids. Line and Parallel legends accept line symbols
  or explicit symbol layers; Histogram and Violin legends are categorical. Box
  plots have no owned appearance legend. Use the lower guide actions to describe
  another layer. Heatmap interval-color legends are currently unsupported.
- A facade validates its complete option object before changing the program.
- To revise the result, append `editPlot` with the facade options to change, or
  `switchMark` to redraw the plot as another kind; see
  [Revise or redraw a plot](#revise-or-redraw-a-plot). A resource action that
  owns one decision, such as `encodeX`, `editScale`, `editPointMark`, or
  `editLegend`, changes that decision alone. There is no separate
  `editScatterPlot`-style action per facade: `editPlot` serves every plot.

Canvas and source data remain separate authoring decisions. Basic chart
actions never create either one or silently choose among ambiguous resources.

## `createScatterPlot`

```typescript
createScatterPlot(options: CreateScatterPlotOptions): ChartProgram
```

Required options are `x` and `y`. Optional `color`, `stroke`, `size`, and `shape` values
create field encodings; `point` controls constant point appearance.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const scatter = chart()
  .createCanvas()
  .createData({ values: cars })
  .createScatterPlot({
    x: "Horsepower",
    y: "Miles_per_Gallon",
    color: "Origin",
    point: { opacity: 0.7 },
    guides: {
      axes: {
        x: { title: { text: "Horsepower" } },
        y: { title: { text: "Miles per gallon" } }
      }
    }
  });
```

The stable default mark ID is `scatterPlot`. Omitted size materializes the
default point radius of `3`. `point.radius` accepts a non-negative finite logical
radius, including zero, and conflicts with `size`. It delegates to
`encodePointRadius` → `encodeRadius` in default and Basic entries. Constant fill,
shape, opacity, stroke, and stroke width belong in `point`; field-driven color,
stroke, size, and shape remain top-level.

Use `stroke: "Origin"` to encode a field as the point outline; its object form
accepts field-driven `encodeStroke` options. It conflicts with `point.stroke`.
A requested `point.strokeWidth` is applied after the stroke encoding. Categorical,
continuous, and discretized stroke legends use the existing guide policy in both
default and Basic entries; select `guides.legend.channels` when authoring multiple
appearance channels. Basic supports this through the facade, without exposing
a standalone `encodeStroke` method.

## `createLinePlot`

```typescript
createLinePlot(options: CreateLinePlotOptions): ChartProgram
```

Required options are `x` and `y`. `groupBy` accepts a field name or a non-empty
unique tuple such as `["country", "scenario"]`. Explicit groups define identity;
`color` and `strokeDash` can use other fields with one value per series. Without
`groupBy`, color/dash retain their shared-field grouping. Use `line` for constant
appearance. See [independent series identity](./series-encodings.md).

For a direct quantitative/temporal line, `line: { missing: "break" }` preserves
null/absent observations as gaps. The default remains strict. See
[gaps in direct lines](./marks/line-area.md#gaps) for supported
positions, ordering, domains and segment ownership.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const line = chart()
  .createCanvas({ margin: { right: 140 } })
  .createData({ values: rows })
  .createLinePlot({
    x: { field: "date", fieldType: "temporal" },
    y: { field: "value", aggregate: "mean" },
    color: "group",
    strokeDash: { field: "group" },
    line: { curve: "monotone", strokeWidth: 3 }
  });
```

The stable default mark ID is `linePlot`. A plain `strokeDash` string is not
accepted because it could mean either a field or a named dash style; use
`{ field }` or `{ value }`. This facade creates Cartesian lines. Use the
explicit Polar mark and encoding actions for closed Polar paths. A field
materialized by `createWindowData` can be used directly as the quantitative y
position without applying another aggregate.

An explicit aggregate also works at exact numeric positions: numeric years,
distances, or other repeated X values produce one vertex per observed value
and series, sorted numerically. Binning happens only when `x.bin` is supplied.
For a horizontal aggregate line, put the aggregate on X and the independent
numeric, temporal, or categorical positions on Y. An Area layer's compatible
aggregate and positional scales are inherited when adding a Line layer.

Line y positions use quantitative or temporal scales, so
`guides.grid.horizontal` does not accept `bandPosition`. A categorical x with
`scale: { type: "band" }` can use `guides.grid.vertical.bandPosition` set to
`"center"` or `"boundary"`. Facade grids belong to the line's own position
scales; an unrelated band scale cannot replace its y scale.

For named x categories, set `fieldType: "ordinal"` or `"nominal"` and optionally
provide `scale.domain` for their order. Point/band centers align with companion
marks. See [ordered categories](marks/line-area.md#ordered-categories) for
duplicates, observed gaps, grouping, and raw versus aggregate values.

## `createBarPlot`

```typescript
createBarPlot(options: CreateBarPlotOptions): ChartProgram
```

Required options are `x` and `y`. Position option objects select vertical,
horizontal, aggregate, or ranged geometry. `color.layout` owns grouped,
stacked, normalized-fill, overlay, and diverging arrangements.

To show one point per group, call `program.switchCategoryMark({ to: "point" })`
on a single layer with a nominal X group, a linear Y measure, and no other
encoded channel; its axes and grid stay.
The action carries over the bar's aggregate or reuses a supplied summary.
Call `switchCategoryMark({ to: "bar" })` on the result to switch back.
The [working example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/switch-category-mark)
shows how the category order follows a later change of measure.
This action requires the full program. Any other plot (colored or horizontal
bars, a dot plot), and any other `to`, is redrawn as `switchMark` redraws it,
with `"point"` read as `"dot"`: `switchMark({ to: "dot" })` draws one point per
category from the same aggregate and keeps the axes and title.

Use `{ lower, upper }` on one axis for raw interval bars. The opposite axis
may be categorical, temporal, or numeric. Bounds remain per-row values: no mean, sum,
or stacking is introduced. Do not combine a range with `field`, `aggregate`,
or `stack` in the same channel, or specify ranges on both axes.

Two raw numeric fields create one bar per row at the actual numeric center.
Use `createBarPlot({ x: "position", y: "value", width: { pixels: 20 } })`
for vertical bars, or add `orientation: "horizontal"` for horizontal bars.
Width defaults to 5 pixels. Numeric ranges infer orientation from their measure
channel. Numeric bars preserve repeated centers and allow overlay layout only.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";
const program = chart().createCanvas({ width: 400, height: 300, margin: 60 })
  .createData({ values: [{ item: "A", low: 2, high: 6 }, { item: "B", low: 4, high: 8 }] })
  .createBarPlot({ x: { lower: "low", upper: "high" }, y: "item", width: { pixels: 18 } });
```

A range channel also accepts `fieldType: "quantitative"` and an explicit `scale`,
using the existing bar scale types (`linear`, `pow`, `sqrt`, or `symlog`).
Swap x and y for vertical bars. Repeated categories remain separate rectangles.
Layered interval bars can share a compatible value scale with a raw line;
use explicit scale IDs when the plot contains several scales.

Field strings use data-driven shorthand: finite numeric fields infer
quantitative positions and other supported scalar fields infer nominal
positions. Use an option object with `fieldType` when a numeric field is an
ordinal category or when a field is temporal.

Both `{ x: "product", y: "units_sold" }` and the horizontal
`{ x: "units_sold", y: "product" }` infer the measure's mean per category.
Set `aggregate` explicitly for another statistic. Temporal categories work
on either axis and accept temporal scale options.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const bars = chart()
  .createCanvas()
  .createData({ values: rows })
  .createBarPlot({ x: "product", y: "units_sold" });
```

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const bars = chart()
  .createCanvas({ margin: { right: 140 } })
  .createData({ values: rows })
  .createBarPlot({
    x: { field: "year", fieldType: "ordinal" },
    y: { field: "value", aggregate: "mean" },
    color: { field: "group", layout: "group" },
    width: { band: 0.72 }
  });
```

The stable default mark ID is `barPlot`. `width` accepts the same band or
logical-pixel options as `encodeBarWidth`; `bar` controls constant fill,
opacity, stroke, and stroke width.

For interval-width bars with a separate Y measure, use `createBarPlot` with `x.bin` and `y.aggregate` (or `y.bin` and `x.aggregate` for horizontal bars); see [bins with a separate measure](position/histogram.md#bins-with-a-separate-measure).

### Bar chart from real data

<!-- showcase-program:cars-mpg-bars:start -->

{% include chart-example.html id="cars-mpg-bars" %}

`createCarsMpgBars` builds this chart from real data. It receives the rows of `data/cars.json` (1970–1982 car models).
Draw the returned program with `render` in a browser or `renderToPNG` in Node.

```javascript
import { chart } from "ggaction";

// Average fuel economy of 1970–1982 cars by cylinder count and region of origin.
export function createCarsMpgBars(cars) {
  const common = cars.filter(car =>
    Number.isFinite(car.Miles_per_Gallon) && [4, 6, 8].includes(car.Cylinders))
    .map(car => ({ cylinders: `${car.Cylinders} cylinders`, origin: car.Origin, mpg: car.Miles_per_Gallon }));

  return chart()
    .createCanvas({ width: 760, height: 440, margin: { top: 80, right: 140, bottom: 60, left: 70 } })
    .createData({ id: "cars", values: common })
    .createBarPlot({
      id: "bars",
      x: { field: "cylinders", fieldType: "ordinal", scale: { domain: ["4 cylinders", "6 cylinders", "8 cylinders"] } },
      y: { field: "mpg", aggregate: "mean", scale: { domain: [0, 35] } },
      color: { field: "origin", layout: "group", scale: { domain: ["USA", "Japan", "Europe"], range: ["#2563eb", "#dc2626", "#f97316"] } },
      guides: {
        axes: { x: { title: false }, y: { title: { text: "Average miles per gallon" } } },
        legend: { title: "Origin" },
        grid: { horizontal: true, vertical: false }
      }
    })
    .createTitle({
      text: "Fewer cylinders, more miles per gallon",
      subtitle: "Average fuel economy of 1970–1982 car models · no European or Japanese 8-cylinder cars"
    });
}
```

This program is copied from its example as written, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- showcase-program:cars-mpg-bars:end -->

## `createHistogram`

```typescript
createHistogram(options: CreateHistogramOptions): ChartProgram
```

`field` is required. The action atomically creates binned x and count y
encodings because those meanings depend on each other.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const histogram = chart()
  .createCanvas({ margin: { right: 140 } })
  .createData({ values })
  .createHistogram({
    field: "value",
    maxBins: 10,
    color: { field: "group", layout: "stack" }
  });
```

The stable default mark ID is `histogram`. The default is `maxBins: 10`.
Choose exactly one of `maxBins`, `binStep`, or `binBoundaries`. Optional
`xScale`, `yScale`, `stack`, `color`, and `bar` values use the corresponding
histogram, color, and bar contracts.
Both histogram position axes use continuous scales: x represents bin extents and
y represents count or stacked mass. `orientation: "horizontal"` trades them: bins
lie along y and counts along x, and the chart is the vertical one transposed.
`xScale` and `yScale` still name their channels. `editPlot({ orientation })` turns
a histogram either way and keeps its series, filters, styles, and titles. Grid `count` and explicit `values` remain
available; categorical `bandPosition` is unavailable in both directions.

## `createHeatmap`

```typescript
createHeatmap(options: CreateHeatmapOptions): ChartProgram
```

`createHeatmap` supports two explicit modes. Without `bin`, `x` and `y` describe pre-gridded rows and the action creates
one cell for each valid observed row. `color` is optional; omit it to declare the
cell layout first, then assign a field with `encodeColor`. With `bin`, raw quantitative `x` and `y` fields are divided into a
rectangular grid and cell color represents the generated count.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const heatmap = chart()
  .createCanvas({ margin: { right: 120 } })
  .createData({ values: cells })
  .createHeatmap({
    x: { field: "year", fieldType: "ordinal" },
    y: { field: "country", fieldType: "nominal" },
    color: {
      field: "life_expectancy",
      fieldType: "quantitative",
      scale: { type: "sequential", palette: "viridis" }
    },
    rect: { stroke: "white", strokeWidth: 1 }
  });
```

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const binnedHeatmap = chart()
  .createCanvas({
    width: 700,
    height: 500,
    margin: { top: 70, right: 140, bottom: 75, left: 85 }
  })
  .createData({ values: cars })
  .createHeatmap({
    x: "Weight_in_lbs",
    y: "Miles_per_Gallon",
    bin: {
      bins: { x: 10, y: 8 },
      extent: { x: [1500, 5200], y: [8, 48] }
    },
    color: { scale: { palette: "blues" } },
    rect: { stroke: "white", strokeWidth: 1 }
  });
```

The binned mode uses `10 × 10` bins by default. Its `includeEmpty` default is
`true`, so the complete rectangular grid is visible; set it to `false` to emit
only occupied cells. An omitted per-axis extent is inferred from finite x/y
values. Explicit extents must contain every eligible value. Position scale
domains default to the resolved bin extents, while an explicit position scale
option takes precedence. `color` is optional in binned mode and may configure
the generated quantitative count scale, but cannot supply another field.

Binned `bin.assignment` accepts `"edges"` (default) or `"step"`; the
[2D-bin assignment contract](./data/bin2d.md) defines their boundary behavior.
The high-level and explicit data-action paths store the same policy.

The stable default mark ID is `heatmap`. Binned mode owns a namespaced derived
dataset and records `createBin2DData` as a wrapped child action. Default guide
titles use the original x/y field names and `Count`, never generated field
names. Automatic chart grid lines are disabled because the ranged cells already
form a grid; pass an explicit `guides.grid` option to enable them.

In both modes, the color encoding is the sole cell fill owner, so `rect.fill`
is rejected; `rect` accepts opacity and outline options. Text is not automatic.
Add it afterward with
`createTextMark().encodeText()` when the rows contain display values.

For direct control over the derived rows, use
[`createBin2DData`](./data/bin2d.md) before authoring the ranged rect layer.

## Other complete chart facades

- [Parallel coordinates](./parallel-coordinates.md) creates row-wise paths
  across independently scaled dimensions.
- [Box plots](./box-plots.md), [gradient plots](./gradient-plots.md), and
  [violin plots](./violin-plots.md) summarize category distributions.
- [Regression](./regression.md), [error bars](./error-bars.md), and
  [error bands](./error-bands.md) add statistical or interval layers.

## Advanced authoring

Use individual [mark](./marks.md), [encoding](./encodings.md),
[coordinate](./coordinates.md), and [guide](./guides.md) actions when the chart
needs custom layering, Polar geometry, a partially constructed state, or
control between the wrapped steps. Both authoring styles produce the same
immutable semantic and graphical resources.

## `createTextPlot`

Create one independent text mark per data row, without aggregation:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const textChart = chart().createCanvas().createData({ values: [
  { x: 1, y: 2, label: "First" }, { x: 2, y: 3, label: "Second" }
] }).createTextPlot({ x: "x", y: "y", text: "label" });
```

The full entry exposes this facade; `ggaction/basic` does not. Its stable default
ID is `textPlot`. Positions accept field strings or field/datum encodings with
quantitative, temporal or categorical scales. Aggregation, binning and stacking
are rejected. `text` accepts a field string, `{ field, format? }`, or `{ value }`.
Newlines retain multiline text behavior.

Optional `color` uses a field encoding and its legend. Constant fill and font,
alignment, rotation, offsets, line spacing and missing-value policy belong in
`style`. Source appearance inheritance is not applicable to independent text.
Use `createMarkLabels` for labels attached to marks and `createAnnotation` for
annotations. Explicit fill and field color retain the child action's conflict
rules. Positions and content remain editable with encoding actions; appearance
uses `editTextMark`.

`data`, `coordinate`, and `guides` follow shared facade behavior. Compatible
existing guides are reused; `guides: false` skips guide creation. Existing marks
do not become an implicit source: the facade always selects a dataset.
