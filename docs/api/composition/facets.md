---
layout: default
title: Facets and Field Repetition
---

# Facets and Field Repetition

Draw one chart once per category (a facet) or once per field (a repetition), so the panels can be compared side by side.

{% include chart-example.html id="facet-grid" lead=true %}

[Family overview](./../composition.md) · [Exact action lookup](./../../reference/actions.md)

## The Canvas size is the whole figure

A facet, grid or field repetition draws one chart several times. The size of
that chart's Canvas, stated or the default 640 × 400, is the size of the whole
figure: the cells share it after the gaps, padding, headers, legends and title.
Every form keeps it, whether the cells stand in one row, wrap into `columns`,
form a row-column grid or repeat fields. Two cells of a default Canvas are each
(640 − 16) / 2 = 312 pixels wide.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const unit = chart()
  .createCanvas({ width: 900, height: 400 })
  .createData({ values: cars })
  .createScatterPlot({ x: "Horsepower", y: "Miles_per_Gallon" });

// 900 × 400 is the whole figure; the three Origin cells share it.
const faceted = unit.facet({ field: "Origin" });

// Later edits take their room from the cells: the figure stays 900 × 400.
const titled = faceted.createTitle({ text: "Cars by origin" });

// A size asked of the facet is the new whole figure.
const wider = titled.editCanvas({ width: 1200 });

// A size said to the chart the facet draws is the size of each cell,
// and the figure grows with its cells.
const perCell = faceted.editCanvas({ width: 300, height: 260, target: { childPath: [], facetSource: true } });
```

An exact `plot` size on the unit also states each cell. A cell keeps its share
of the figure while it can be drawn in it: on the default layout its plot gives
way to its guides, down to 16 × 12 pixels, before the figure grows. When a
share cannot hold a cell, the figure grows only on the side that is short, by
the least whole pixels that draw the cells, and the side it can hold stays as
asked. Eight rows in one column asked for 700 × 420 are 700 wide and as tall as
eight such cells and their gaps and headers need; many columns in a narrow
figure keep the height and grow wider. Asking for any size under that draws the
same figure, and a size at or above it is held as asked. `inspectProgram`
reports the growth as a `canvas-grown` finding; ask for a larger size with
`editCanvas({ width, height })` or use fewer columns or rows. A later edit that
frees room in the cells (removing a legend, a smaller gap, fewer headers)
brings the figure back toward the size asked of it. A concatenation
draws several charts, so each view keeps its own Canvas size, and a size asked
of the concatenation is its whole figure, shared and grown by the same rule.

## Change the partition or return to one chart

Faceting is an edit like any other. A `facet`, `facetGrid` or `repeatCharts`
call on a facet revises it: the new request decides the partition, and the
gap, padding, alignment, spacing, wrapping, guide and scale policies, headers,
parent title and figure size are kept unless the new request restates them.
`removeFacet()` returns to the one chart the facet draws, with every edit
appended after the facet:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `faceted`, `unit` from that setup.

<!-- snippet-context:end -->

```javascript
const byCylinders = faceted.facet({ field: "Cylinders" });
const single = byCylinders.encodeColor({ field: "Origin" }).removeFacet();
// single draws the same chart as unit.encodeColor({ field: "Origin" }).
```

A unit edit appended to a facet edits the chart it draws, as the same edit would
without the facet; a new legend follows a new color encoding, for example. When
the data is revised, a partition you did not choose follows the revised data,
so a new value adds a cell inside the same figure; values you chose stay.

## Use different horizontal and vertical gaps

A facet can set `gap: { x: 32, y: 48 }` to leave more space between rows than
between columns. The existing number form applies the same gap in both directions.
This complete example preserves one plot per panel:

<!-- snippet-context:start -->

> **Runnable complete example.** Import chart from ggaction. This complete program includes all four panel rows and retains the original dataset while creating the facet.

<!-- snippet-context:end -->

```js
import { chart } from "ggaction";

const program = chart()
  .createCanvas({ width: 512, height: 408 })
  .createData({ values: [
    { panel: "A", x: 1, y: 2 }, { panel: "B", x: 2, y: 3 },
    { panel: "C", x: 3, y: 1 }, { panel: "D", x: 4, y: 4 }
  ] })
  .createScatterPlot({ x: "x", y: "y" })
  .facet({ field: "panel", columns: 2, gap: { x: 32, y: 48 } });
```

Both keys are required, even for a single row or column. Values must be finite and
non-negative; partial objects and unknown keys are rejected. The same pair is
supported by field repetition and row-column grids. Existing spacing rules still
apply: canvas gaps separate child canvases, plot gaps separate data regions, and
content gaps separate retained content. A row-column grid still rejects content
spacing. Titles, headers, guides and legends keep their existing ownership and
collision checks. Concat continues to accept only a number.

## Declare a legend for the complete facet

{% include chart-example.html id="shared-facet-owner" %}

Pass a legend object to `guides.legend` to create it against the combined inner plots.
This runnable example keeps each child plot 60 pixels wide while its parent legend uses
the 246-pixel union of four plots and three 2-pixel gaps:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```js
import { chart } from "ggaction";

const program = chart()
  .createCanvas({ plot: { width: 60, height: 275 }, margin: { top: 35, right: 5, bottom: 60, left: 45 } })
  .createData({ values: Array.from({ length: 8 }, (_, i) => ({
    x: i, y: i + 1, group: i % 2 ? "B" : "A", panel: String(i % 4)
  })) })
  .createScatterPlot({ x: "x", y: "y", color: "group", guides: false })
  .facet({ field: "panel", columns: 4, spacing: "plot", gap: 2,
    guides: { axes: "outer", legend: { position: "top-left" } } })
  .editLegendTitle({ fontSize: 11 })
  .editLegendLabels({ fontSize: 10 });
```

The object uses ordinary `LegendOptions` defaults. `target` refers to the source mark;
it is inferred only when unique. Child legend styles are independent. Use `"shared"`
to promote or infer the template legend with its existing behavior, and `false` for
no parent shared guide. Child dimensions and margins stay fixed.

Automatic `"shared"` inference keeps continuous or discretized color and stroke
in separate native legend blocks, each using its own scale. Compatible ordinal
channels keep their combined categorical symbols. A mark with numeric color can
also retain an ordinal shape companion. Existing child legend owners keep
their configured styles when promoted.

Existing legend editors, channel/block selectors and removal work on facet, grid and
repeat parents. A missing parent legend can be declared with
`editFacetGuides({ legend: { position: "top-left" } })`. Removing the final block keeps
it absent during later edits. `"shared"` restores template promotion; an object replaces
the parent declaration. `createLegend` remains an action for unit charts.

Corners and free `at` coordinates use the final plot union. Explicit local block anchors
use the same union. Occupied text, symbols and border must fit and clear retained axes,
headers and the chart title. When `facet`, `facetGrid` or `repeat` creates a legend inside
plots that are too small for it, the cells gain the room it lacks. An outside legend's
`offset` is the least distance from the plots: where the legend would stand on an axis or
a header, it is placed that far beyond it. A layout edit that makes the union too small
for an in-plot legend fails without changing the previous program; read
`getErrorDetails(error).reason` (`guide-space` or `guide-collision`). Parent styles and automatic title/sample/offset policies
survive data, source, scale, theme, text-metric and layout changes and editable persistence.
Shared appearance scales and compatible source mark recipes are required in every child.

Point-bearing parent legend blocks support `clipHeight` just like unit legends.
Each block retains its own window during layout edits and editable import; a
clipped size block can share its owner with an unclipped color gradient.
Use `editLegendBlock({ target: "scatterPlot", channel: "size", clipHeight: "auto" })`
to remove only the selected block window.

A color-size combination also works on a parent: use `combine: "color-size"`
with `channels: ["color", "size"]` for one Cartesian circle-point source whose
color and size encode the same quantitative field with matching domain endpoints.
The two channels select one combined block. Both scale bindings, samples and
`clipHeight` survive saving, loading and layout edits; removing that block leaves
other parent legend blocks intact.

## Rotate panel headers

{% include chart-example.html id="facet-header-rotation" %}

Put a region name beside its panel with the existing header editor:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```js
const updated = program.editFacetHeaders({
  role: "column",
  side: "left",
  rotation: { value: -90, unit: "degrees" }
});
```

This is a fragment for an existing facet program. A one-field facet uses the
`column` header role for each panel, including panels arranged in one column.
Grid facets also provide a `row` role. The [complete example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/facet-header-rotation)
declares the axes and grid before arranging the two region panels.

The same `rotation` option is available in common `headers` and in
`headers.row` or `headers.column` during `facet`, `facetGrid` and `repeatCharts`.
A number means radians; the structured form makes the unit explicit. Omission
preserves the current choice, and `0` restores the unrotated layout.

For role headers, `offset` measures the outward gap to the rotated text block;
`align` positions that block along the plot edge. The layout reserves its rotated
width or height. With plot spacing, an outer rotated header uses existing child
margin space before reserving more; the room it reserves comes out of the panels. A header
beside its panels that is turned to read along them and is longer than they are
tall wraps to their height. `offset` is a minimum: when an axis title or another
guide of the panel reaches the lane a header stands in, the header moves out
past the guide, and a header title moves out with it. Text that still crosses
the Canvas or another header fails clearly, and panels made on a
`layout: "strict"` Canvas keep the written text and offset and fail instead.
Legacy headers inside child canvases retain their existing anchor when rotated.
A header too large for the panel's top margin (large type, rotation, several
lines) moves the panel down by what is missing plus one line of header type;
the panel gives up that height and keeps its margins. Panels made on a `layout: "strict"`
Canvas reject such a header instead. A composed facet, like every composition,
has a whole-pixel width and height.

For an existing facet with plot spacing, the fragment
`program.editFacetHeaders({ anchor: "content" })` moves each header outward when its
marks extend beyond the plot edge. Alignment along the edge still follows the plot.
This uses concrete mark geometry, including strokes and clipping, regardless of
opacity; axes, legends and titles are excluded. The same option works in initial
`headers`, including row and column overrides. Field titles keep their plot anchor.
Omission or `anchor: "plot"` preserves the existing placement. Content anchoring
requires `spacing: "plot"` or `"content"` and sufficient space; the room it takes comes out of the panels, not out of the figure's size.

## Repeat the current chart by a field

{% include chart-example.html id="facet" %}

Call `facet` on one complete unit chart to repeat it for each observed field
value:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const faceted = chart()
  .createCanvas({ width: 250, height: 230 })
  .createData({ values: cars })
  .createPointMark()
  .encodeX({ field: "Horsepower" })
  .encodeY({ field: "Miles_per_Gallon" })
  .encodePointRadius({ value: 2.5 })
  .encodeColor({ field: "Cylinders", fieldType: "ordinal" })
  .facet({
    field: "Origin",
    columns: 3,
    guides: { legend: "shared" }
  })
  .createTitle({ text: "Horsepower and Fuel Economy" });
```

The input rows in this runnable fragment must contain complete values for the
encoded fields. See the
[repository example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/cars-origin-scatterplot-facet)
for the complete data preparation and guide options.

Data-bound Cartesian text layers also repeat: encode x, y, and text before
faceting. Label data must share the partition ancestor; filters replay per cell.
Reuse the point layer's scale IDs to align labels with its positions. A cell with
no matching label rows retains its other marks.

`facet` uses field values in source first-appearance order. It infers one
common row-preserving dataset ancestor, then filters and replays supported
derived data independently inside each cell. Omitted `columns` creates one row;
a positive value wraps cells row-major. A facet uses the shared 10,000 generated-item limit,
and source-row count multiplied by child count must not exceed the shared
10,000,000-unit work budget.

To facet on a key created by `createFoldData`, pass its materialized dataset ID
explicitly as `data`. Every repeated layer must depend on that fold snapshot.
The original wide rows, fold definition and complete folded table remain intact;
each child filters the folded table, then replays only downstream transforms.
Omitting `data` keeps the usual row-preserving inference. Other statistical
transforms do not become valid partition anchors. `facetGrid` accepts the same
explicit fold boundary. Changing a fold definition creates a new snapshot;
select that snapshot explicitly when creating a new composition.

Explicit tick, label, and grid values are intersected with each cell domain; shared scales restore the source selection.

Final-item `filterMarks` recipes are also evaluated within each partition, after
the target mark has been rebound to that partition. Empty matches preserve
shared-scale panels, and `editFacetSource` can add, replace, or remove the filter.

| Option | Default | Effect |
| --- | --- | --- |
| `id` | `"facet"` | Names the parent and deterministic child namespaces |
| `field` | required | Field in the selected partition dataset whose values define cells |
| `data` | unique common ancestor | Selects a common row-preserving ancestor, or an explicit materialized fold snapshot shared by every layer |
| `values` | source first-appearance order | Selects and orders a non-empty set of observed scalar values |
| `columns` | number of values | Sets the grid column count |
| `gap` | `16` | Sets horizontal and vertical cell spacing |
| `spacing` | `"canvas"` | Measures gaps between child canvases or, with `"plot"`, inner plot tracks; `"content"` independently packs full retained bounds |
| `topLane` | `"stacked"` | With plot spacing, `"shared"` places parent title and top headers in the existing top margin |
| `align` | `"center"` | Aligns unequal cells inside grid tracks |
| `padding` | `0` on every side | Adds scalar or four-side parent padding |
| `scales` | every used role `"shared"` | Sets `"shared"` or `"independent"` per `x`, `y`, `xOffset`, `yOffset`, `theta`, public `r`, `color`, `stroke`, `size`, `shape`, `opacity`, `strokeDash`, or all `parallelDimensions` |
| `headers` | default header style | Common text style/map plus optional `row` and `column` overrides; role objects also accept `side` |
| `guides.axes` | `"each"` | `"outer"` keeps occupied-edge Cartesian x/y axes; `{ x: "outer", y: "each" }` shares only X; Polar and Parallel axes remain local and reject `"outer"` |
| `guides.legend` | `false` | `"shared"` promotes one compatible parent-owned categorical, gradient, discretized-color, size, or opacity legend |

Author the legend position on the unit chart, or edit the parent legend after
faceting with `editLegend({ position: "bottom" })`. Promotion
preserves an explicit `left`, `right`, `top`, or `bottom` edge and the
horizontal `align` used by top and bottom legends; there is no separate facet
legend-position option:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const source = chart()
  .createCanvas({
    width: 420,
    height: 300,
    margin: { top: 40, right: 40, bottom: 90, left: 60 }
  })
  .createData({ values: cars })
  .createPointMark()
  .encodeX({ field: "Horsepower" })
  .encodeY({ field: "Miles_per_Gallon" })
  .encodeColor({ field: "Cylinders", fieldType: "ordinal" })
  .createLegend({
    channels: ["color"],
    position: "bottom",
    direction: "horizontal",
    align: "center"
  });

const facetedWithBottomLegend = source.facet({
  field: "Origin",
  columns: 1,
  guides: { legend: "shared" }
});
```

For a promoted top or bottom legend, the parent reserves a horizontal lane out
of the figure's height and keeps the child-grid width unchanged. Left and right legends reserve a vertical
lane instead. If the source has no concrete legend and `facet` infers the
legacy categorical shared legend, the default remains `right`. Subsequent
`editCompositionLayout` calls preserve the promoted edge and alignment.

A legend `offset` you give is the least distance from the plots, as it is for
facet headers. Where that distance would put the legend on a retained axis or
on a header (one wider than its panel, for example), the legend is placed that
far beyond what it would cover, and the figure makes the room. The offset you
gave is kept, so the legend returns to it when the obstacle goes. A unit that
asks for `layout: "strict"` rejects the collision instead:
`getErrorDetails(error)` reports `reason: "guide-collision"`,
`optionPath: "offset"`, the offset that clears it in `limit`, and
`use: "editCanvas"` (`editCanvas({ layout: "auto" })` on the unit lets the
legend move).

Shared auto domains use the full faceted result; independent auto domains are
resolved from each cell. An explicit semantic domain always wins. Regression,
density, interval/error-band, and box-summary/outlier datasets are replayed
after the cell filter, so each panel receives a fresh statistical result rather
than a clipped copy of the full-chart result.

The Cartesian slice supports point, line, area, histogram, aggregate bar,
ranged bar, rule, regression, density, interval/error-band, and box-plot layers.
Polar Point, Line, direct Arc, Pie, Rose, and Radar charts and Parallel-coordinate
charts can also be faceted when their visible layers share one valid
row-preserving partition ancestor and one coordinate family. Public scale
policy `r` addresses the semantic radius role; `radius` is not an alias.
`parallelDimensions` applies one policy independently to every dimension scale,
so unrelated units are never merged into one domain. Shared domains do not
share pixel ranges: every Polar frame and Parallel dimension position is
resolved against its child Canvas.

These are fragments that require already-complete unit programs:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `polarUnit`, `parallelUnit` from that setup.

<!-- snippet-context:end -->

```javascript
const radialPanels = polarUnit.facet({
  field: "region",
  scales: { theta: "shared", r: "independent" }
});

const parallelPanels = parallelUnit.facet({
  field: "region",
  scales: { parallelDimensions: "shared" }
});
```

A shared legend is accepted only when every represented child scale and legend
recipe is concretely compatible; scale resolution alone does not make a guide
shareable. Polar theta/radius axes and Parallel dimension axes remain inside
each panel. Requesting outer axes for either family fails before a composition
is returned.

Create a chart title after `facet` so the title is owned directly by the
parent. A title that already fits the unit Canvas is promoted for authoring
order compatibility rather than repeated in every cell.

A parent title is never refused because it does not fit the figure. Without
`maxWidth` it wraps to the room the figure has. With a `maxWidth` wider than
the figure, or an `alongOffset` that moves it past an edge, the Canvas grows
on that side to hold it, as a single chart's Canvas does, and returns to its
size when the title fits again. Only a unit that asks for `layout: "strict"`
rejects such a title (`reason: "canvas-overflow"`, `use: "editCanvas"`).

The title is part of the whole figure. Adding it or moving it never takes the
figure under the size asked of it, and never changes the side the title does
not reach past: the cells give up the room the title takes while that keeps
the figure at the asked size, and otherwise keep their share of it while the
figure grows only by what the title passes them by. A 200 × 140 figure of two
columns stays 200 × 140 with a title, and with the title moved 10 pixels
either way; moved 100 pixels past the last column it is wider by what the
title needs and still 140 tall.

The parent title aligns to the union of the child plot bounds, excluding cell
margins and the shared legend. Each repeated header is likewise centered on
its own child plot—not on the complete child Canvas—so asymmetric axis space
does not visually offset panel titles.

Edit the repeated header style without addressing generated graphic IDs:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `faceted` from that setup.

<!-- snippet-context:end -->

```javascript
const emphasized = faceted.editFacetHeaders({
  fontSize: 13,
  fontWeight: 700,
  color: "#0f172a",
  offset: 10
});
```

Facet-header weights follow the shared
[Canvas font-weight policy](../marks/text.md#font-weights).

An unqualified edit updates the common header style and keeps the existing
one-header-per-cell layout. A row or column role switches to separate strips:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `matrix` from that setup.

<!-- snippet-context:end -->

```javascript
const labeledMatrix = matrix
  .editFacetHeaders({
    labelMap: [{ value: "Q1", label: "First quarter" }]
  })
  .editFacetHeaders({
    role: "row",
    side: "left",
    align: "center",
    labelMap: [{ value: "North", label: "Northern region" }]
  })
  .editFacetHeaders({
    role: "column",
    side: "bottom",
    align: "start"
  });
```

Row-column grids create one header for each occupied column, followed by one
for each occupied row. One-field facets and `repeatCharts` support the column
role and retain one header per cell. Supported sides depend on the facet topology:

| Facet topology and role | Supported sides |
| --- | --- |
| Row-column grid, row headers | `left`, `right` |
| Row-column grid, column headers | `top`, `bottom` |
| One-field facet or repeat, column headers | `top`, `bottom`, `left`, `right` |

For one-field facets, `editFacetHeaders({ role: "column", side: "right" })`
places each value beside its own panel. Left/right headers reserve measured
width for every physical column, including wrapped grids with zero gap or
padding; that width comes out of the panels. `align` follows the vertical plot
span on the sides and the horizontal plot span at the top/bottom.
Role settings override the common style and map.
`labelMap: "auto"` on a role returns to the common map, while an unqualified
reset returns to the normal visible formatter. Typed raw values remain the
partition identity. Duplicate display text and `""` are allowed; an empty
mapped header keeps its stable item position and reserves no strip space.

Header strips are measured before child placement. Changes to fonts, labels,
sides, composition layout, titles, or shared legends therefore rebuild the
required parent space without moving or rewriting child program identity.

A complete example with a right-side header for each panel:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const panels = chart()
  .createCanvas({ width: 200, height: 160, margin: 35 })
  .createData({ values: [
    { panel: "First", category: "A", value: 2 },
    { panel: "Second", category: "A", value: 5 }
  ] })
  .createBarPlot({ x: "category", y: "value", guides: false })
  .facet({ field: "panel", columns: 2, gap: 0, padding: 0 })
  .editFacetHeaders({ role: "column", side: "right" });
```

## Build a row and column facet grid

{% include chart-example.html id="facet-grid" %}

Use `facetGrid` when two source fields define the comparison:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `unit` from that setup.

<!-- snippet-context:end -->

```javascript
const matrix = unit.facetGrid({
  id: "matrix",
  rows: { field: "region", values: ["North", "South"] },
  columns: { field: "period", values: ["Q1", "Q2", "Q3"] },
  combinations: "full",
  gap: 12
});
```

Omitted row or column `values` use source first-appearance order. `"observed"`
creates children only for pairs present in the source while retaining each
pair's actual grid coordinates. `"full"` creates the Cartesian
product. A missing pair remains a named Canvas with its semantic layers,
coordinate, canonical empty graphics, and header, so neighboring cells never
shift into its position. Shared domains are inferred from populated cells and
allow the empty child to materialize local axes or grids. An independent
automatic domain with no final values is an error; an explicit domain is valid.

The child limit is 100 after applying the combination policy. The same
10,000,000-unit partition-work limit used by `facet` applies. `facetGrid`
supports the same Cartesian, Polar, and Parallel chart families, scale policies,
axis restrictions, and compatible shared legends as `facet`.

See the [runnable grid example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/facet-grid)
for a 2 × 3 full grid with one missing source pair.

## Repeat a positional encoding across fields

{% include chart-example.html id="repeat-charts" %}

`repeatCharts` accepts direct materialized lookup and computed datasets as well as
ordinary source data. It changes the selected encoding field without rewriting
expressions or lookup inputs. A parent `editParameter` rebuilds repeated children
from the retained source when a repeated computed field depends on that parameter.

`repeatCharts` compares several fields without copying the complete unit recipe:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `unit` from that setup. It refers to `target: "product"`.

<!-- snippet-context:end -->

```javascript
const metrics = unit.repeatCharts({
  id: "metrics",
  target: "product",
  channel: "x",
  fields: ["speed", "quality", "cost"],
  columns: 3,
  guides: { legend: "shared" }
});
```

The action accepts `x` or `y` on one direct Cartesian mark, `theta` or public
`r` on eligible Polar Point/Line/direct Arc/Rose roles, and one
`{ parallelDimension: field }` on Parallel coordinates. The Parallel form
replaces exactly one dimension and preserves its position, field type, explicit
title, sibling dimensions, row key, and missing-value policy. `target` may be
omitted only when exactly one primary mark is eligible. Attached labels and
statistical-reference dependents owned by that target replay with it. Child IDs
and headers follow the ordered field list.

This fragment requires a complete Parallel-coordinate unit:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `parallelUnit` from that setup.

<!-- snippet-context:end -->

```javascript
const comparisons = parallelUnit.repeatCharts({
  channel: { parallelDimension: "horsepower" },
  fields: ["horsepower", "weight", "displacement"]
});
```

The repeated role defaults to independent domains; requesting it as shared
produces the union domain. Other used roles default to shared, and one compatible
non-repeated legend may be promoted to the parent.

Every repeated field can describe a different quantity, so outer-axis
promotion is rejected. Pie and Radar raw theta/r repetition, composite roles,
derived target datasets, and unrelated sibling layers also fail atomically.
See the [runnable repeat example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/repeat-charts).

## Space between plots

Use `facet({ field: "group", spacing: "plot", gap: 5 })` when the five-pixel gap
should separate the data regions. The gap is a minimum: headers and axes that
stand between two plots widen it by what they need, and the stored `gap` stays
the value you wrote. Panels made on a `layout: "strict"` Canvas keep the exact
gap and reject a facet whose headers or axes do not fit it. The default `"canvas"` mode includes both
children's margins between those regions. Plot mode retains each data region's
size and reserves child margins once around the outer grid. Panel backgrounds
cover their plots; the parent background covers the surrounding area.

The same option works with `facetGrid`, `repeatCharts`, and facet
`editCompositionLayout`. Headers and retained guides must fit the specified gap;
otherwise the action reports a collision. `guides: { axes: "outer" }` removes
interior axes, but remaining edge labels still need enough space. Increasing the
gap or changing guide/header settings resolves those collisions; the panels
share what remains of the figure.

## Share the existing top margin

{% include chart-example.html id="facet-shared-top-lane" %}

With plot spacing, `topLane: "shared"` lets the parent title and top headers use the
existing child top margin and parent padding. The default `"stacked"` reserves their
height separately. This complete program states each panel's 136 × 262 Canvas
through the facet source and retains seven 40 × 200 plots inside a
508 × 262 Canvas, including the upper Y-axis endpoint:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```js
import { chart } from "ggaction";

export const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
export const rows = days.flatMap(panel => [{panel,group:'a',value:13},{panel,group:'b',value:14}]);

export function createFacetLaneUnit() {
  return chart().createCanvas({width:136,height:262,margin:{left:40,right:56,top:43,bottom:19}})
    .createData({values:rows})
    .createBarPlot({x:'group',y:{field:'value',scale:{domain:[0,50],nice:false}},guides:false})
    .encodeColor({field:'group',layout:'overlay'})
    .createAxes({x:{title:false,ticksAndLabels:{labels:{fontSize:10,color:'black',offset:5.5}}},
      y:{ticksAndLabels:{values:[0,10,20,30,40,50],labels:{fontSize:10,color:'black',alongOffset:.890625}},title:false}})
    .createLegend({title:'group',titleStyle:{fontSize:10},labels:{fontSize:10}});
}

export function createFacetSharedTopLaneProgram() {
  // Each panel is the unit's 136 by 262 Canvas: a size said to the facet
  // source is the size of each cell.
  return createFacetLaneUnit().facet({field:'panel',values:days})
    .editCanvas({width:136,height:262,target:{childPath:[],facetSource:true}})
    .editFacetGuides({axes:'outer',legend:'shared'})
    .editCompositionLayout({spacing:'plot',gap:22})
    .editFacetHeaders({fontSize:10,fontWeight:400,offset:10.609375})
    .createTitle({text:'Grouped Bar Chart',align:'left',offset:-2.953125,
      titleStyle:{fontSize:13,fontWeight:700,color:'black'}})
    .editCompositionLayout({topLane:"shared"});
}

const program = createFacetSharedTopLaneProgram();
```

The same option works at facet, grid and repeat creation or in
`editCompositionLayout`. Text must fit and clear the plots and retained labels;
insufficient space reports a collision. Adjust explicit padding, title or header
settings to make space. The action keeps font sizes; panels whose size was
stated keep it, and panels that share a figure size take the height it frees.

Omitting the option in an edit preserves it. Reset with
`editCompositionLayout({ topLane: "stacked" })`. To switch back to Canvas spacing,
reset both together: `editCompositionLayout({ spacing: "canvas", topLane: "stacked" })`.
Concat compositions reject this option. Shared legend placement keeps its existing
edge, offset and occupied bounds.


## Name the complete facet field

{% include chart-example.html id="facet-field-titles" %}

Panel names identify individual values; a field title names what all panels share.
Use the complete runnable example linked above.
Create a title through `headers.column.title`, or edit a prepared facet with
`editFacetHeaders({ role: "column", title: { text: "Region" } })`. Grids also support
`role: "row"`. Repeats require an explicit title text, just like ordinary facets.

A field title appears once across the union of occupied plots, including wrapped
or sparse layouts. It is independent of `createTitle`. Its font inherits the role
header unless overridden. Initial creation requires nonempty one-line `text`;
later title objects merge their changes. `title: false` removes the role title.
Common headers and `role: "all"` cannot own a title.

Title options are `text`, `fontSize`, `fontFamily`, `fontWeight`, `color`, `offset`,
`align`, `rotation`, and `alongOffset`. Alignment defaults to `"center"`, with
`"start"` and `"end"` also available. Rotation defaults to horizontal on top/bottom,
−90° on the left and +90° on the right; explicit rotations use the usual radians
or `{ value, unit }` form. `alongOffset` shifts along that edge.

The title's `offset` measures the distance to its nearest rotated ink edge from
the plot union with plot spacing, or the occupied child Canvas union with Canvas
spacing. The default clears same-side category headers and retained child margins
by 8 pixels. An explicit offset preserves that requested distance. Existing outer
margin and header space is reused once; only the remaining title lane is reserved.
Titles must fit without overlapping panel headers, plots or retained chart text.
A conflicting edit fails atomically. Omitting all title options preserves existing
charts exactly, and source, layout, theme, font metrics and saved editable programs
retain the field-title owner.


## Independently packed panels

For an existing Cartesian program with axes, this fragment packs complete visible panel
bounds while keeping every Y axis and one common bottom X footer per occupied column:

Use `program.facet({ field: "group", columns: 2, spacing: "content", gap: 16,
headers: { anchor: "view" }, guides: { axes: { x: "outer", y: "each" } } })`.
The program must already contain a `group` field and Cartesian mark encodings.

Logical group order stays fixed and the panels share the figure's size. Different axis labels or mark overflow
can give panels in the same logical row different plot origins. `gap` adds clearance between
measured content bounds. The parent Canvas includes the final footer, title and legend lanes.
The full-body `view` header anchor includes retained guides; `content` continues to measure
marks and the plot only. Both anchors accept plot or content spacing.

Content spacing packs each panel by its view rounded outward to whole pixels, and a `view`
header stands `offset` away from that same rounded edge on whichever side it sits. A tick
label or mark that leaves the plot by a fraction of a pixel therefore never puts one header
a fraction of a pixel off the others: headers differ by whole pixels only, and where the
packing lines panels up by their content (the top headers of the second row, the left headers
of the second column) the headers share one line. The first row and first column share their
plot origins instead. Plot spacing does not round, and the `content` anchor is unchanged.

Use content spacing with wrapped `facet` or `repeatCharts`. Keyed `facetGrid` retains aligned
tracks and rejects it. Shared top lanes require plot spacing. Repeat keeps axes local and
rejects any `outer` channel. Per-channel policies require Cartesian coordinates.
`align` controls slots in canvas/plot spacing; content flow uses independent measured bounds.
