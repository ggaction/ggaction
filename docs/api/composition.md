---
layout: default
title: Program Composition
---

# Program Composition

{% include chart-example.html id="composition" lead=true %}

Combine already-authored chart programs without merging their datasets, marks,
scales, or guides. The result is another immutable `ChartProgram` whose parent
Canvas contains concrete snapshots of its named children.

## Arrange complete programs

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { hconcat, vconcat } from "ggaction";

const row = hconcat({
  id: "overview",
  programs: [
    { id: "main", program: scatterplot },
    { id: "detail", program: barChart }
  ],
  gap: 20,
  align: "center",
  padding: 16
});

const dashboard = vconcat({
  programs: [row, trendChart],
  gap: 18
});
```

This is a composition fragment: `scatterplot`, `barChart`, and `trendChart`
must each be a complete program with one materialized Canvas.

A program composes from itself too: `scatterplot.hconcat(barChart, { gap: 20 })`
is `hconcat({ programs: [scatterplot, barChart], gap: 20 })`, and so is the
standalone `hconcat(scatterplot, barChart, { gap: 20 })`; `vconcat` reads the
same way. The other programs are arguments, entries such as
`{ id: "detail", program: barChart }` included, and a trailing object without
`program` carries the composition options. See the
[runnable repository example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/program-composition)
for complete child construction and Browser Canvas rendering.

The representative output deliberately keeps two different final grammars:
the `main` slot contains a titled point chart on a blue panel, while the
`detail` slot contains the titled orange bar chart installed by
`replaceCompositionChild`. Distinct child backgrounds and the visible parent
gap make the retained slot, replacement slot, and parent layout observable in
the full image and its gallery thumbnail.

Both functions initially require at least two programs. A direct `ChartProgram` receives
the deterministic slot name `view-1`, `view-2`, and so on. Use
`{ id, program }` when later code must replace a stable slot.

| Option | Default | Effect |
| --- | --- | --- |
| `id` | `"composition"` | Names the composition for deterministic graphic namespaces |
| `programs` | required | Ordered complete child programs or `{ id?, program }` entries |
| `gap` | `16` | Non-negative distance between adjacent children |
| `align` | `"center"` | `"start"`, `"center"`, or `"end"` cross-axis placement |
| `padding` | `0` on every side | Non-negative scalar or partial four-side object |

## Automatic and explicit child sizes

A Canvas size is the size of the whole figure. A concatenation draws several
charts, so its parent Canvas size is inferred from child dimensions, gap, and
padding. A facet, grid or repeat draws one chart several times, so that chart's
Canvas size (stated or the default 640 × 400) is the whole figure and the cells
share it; an exact `plot` size states each cell instead
([Facets](./composition/facets.md#the-canvas-size-is-the-whole-figure)).
`editCanvas({ width, height })` on any composition asks for the composed size:
the room the composition adds stays and the views share the rest in
the proportions they have (a facet shares it among its columns and rows). The
asked size is kept, so a later title, legend, header or layout edit takes its
room from the views instead of growing the figure. A view keeps its share
while it can be drawn in it: its plot gives way to its guides, down to
16 × 12 pixels, before the figure grows. When the views cannot be drawn in
that size the composition grows only on the side they are short on, by the
least whole pixels that draw them, and the side it can hold stays as asked;
`inspectProgram` reports a `canvas-grown` finding. The figure never settles
under the asked size on a side: a title, or anything else the composition
adds, that reaches past the views adds only what it passes them by, and the
side it does not reach past stays as asked. A view of a concatenation
that cannot be drawn any smaller keeps its size and the other views share what
is left. That size depends only on what is asked and what is drawn, never on
how the figure was reached: rebuilding the same chart, revising it with the
same rows, removing a facet and making it again, an edit followed by its
inverse, or asking for any smaller size draws the figure at the same size.
For `hconcat`, children whose height was omitted in `createCanvas` expand to the
largest child height. For `vconcat`, children whose width was omitted expand to
the largest child width. A unit child rematerializes against that resolved size.
A nested composition keeps its intrinsic child layout and `align` places its
complete snapshot inside the larger cross-axis slot; the outer composition does
not stretch inner facet cells, gaps, or guide geometry. An explicitly authored
child width or height is never overwritten.

When all child Canvas backgrounds match, that color also fills the parent gaps,
padding, and reserved guide lanes. Mixed child backgrounds retain the existing
parent surface (initially white). Child backgrounds remain independently editable,
and nested compositions keep independent clipping and coordinate scopes.

Use `createTitle` without a target on the composed program to add one overall
title. See [Titles](./titles.md) for parent and individual-view title editing.

## Compose Cartesian, Polar, and Parallel charts

A complete Cartesian, Polar, or Parallel chart can be a direct or nested concat child.
The composition does not reinterpret theta, radius, x, y, scales, guides, or
selections. It snapshots each finished child into one namespaced concrete
graphic tree, so Canvas, SVG, PNG, and PDF renderers use the same result.

When a nested child changes, replace it in each ancestor explicitly:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `polarRow`, `dashboard` from that setup. It refers to `target: "detail"`; `target: "polarRow"`.

<!-- snippet-context:end -->

```javascript
const revisedPolarRow = polarRow.replaceCompositionChild({
  target: "detail",
  program: revisedPolarChart
});

const revisedDashboard = dashboard.replaceCompositionChild({
  target: "polarRow",
  program: revisedPolarRow
});
```

This preserves immutable earlier programs and makes the affected ancestor
layout visible in the action trace. See the
[cross-feature dashboard source](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/cross-feature-dashboard)
for a nested Polar replacement next to a Cartesian facet.

## Repeat the current chart by a field

See [Facets and Field Repetition](./composition/facets.md#repeat-the-current-chart-by-a-field) for this contract and its examples.

## Build a row and column facet grid

See [Facets and Field Repetition](./composition/facets.md#build-a-row-and-column-facet-grid) for this contract and its examples.

## Repeat a positional encoding across fields

See [Facets and Field Repetition](./composition/facets.md#repeat-a-positional-encoding-across-fields) for this contract and its examples.

## Edit the layout

See [Editing Compositions](./composition/editing.md#edit-the-layout) for this contract and its examples.

## Edit facet scale and guide policies

See [Editing Compositions](./composition/editing.md#edit-facet-scale-and-guide-policies) for this contract and its examples.

## Replace the repeated source recipe

See [Editing Compositions](./composition/editing.md#replace-the-repeated-source-recipe) for this contract and its examples.

## Replace one stable slot

See [Editing Compositions](./composition/editing.md#replace-one-stable-slot) for this contract and its examples.

## Insert, remove, and reorder named concat children

See [Editing Compositions](./composition/editing.md#insert-remove-and-reorder-named-concat-children) for this contract and its examples.

## State, trace, and action scope

`children` maps stable slot IDs to retained immutable programs.
`compositionSpec` stores concat direction or facet intent together with order,
gap, alignment, and padding. Grid state additionally records both ordered
domains, cell coordinates, scalar pairs, and blank status; repeat state records
the target, channel, and ordered fields. The
parent `graphicSpec` stores the fully materialized, namespaced child Canvas
tree; renderers read only that concrete state.

`hconcat`, `vconcat`, `facet`, `facetGrid`, and `repeatCharts` trace retained
child use and concrete materialization. Named structural edits rematerialize
from retained concat children. Layout edits and replacement rematerialize from
the retained child programs. Facet source, scale, and guide edits rederive stable-ID children
from the parent-retained unit state before replacing the parent snapshot.
Ordinary data, mark, encoding, scale, and guide
actions edit unit programs. Called on a facet they edit its unit; called on an
`hconcat` or `vconcat` with no view named they are said to each view and land
on every view that accepts them, so `dashboard.encodeColor({ target: "bars",
field: "country" })` edits the view that holds `bars` and
`dashboard.removeGrid()` edits every view. When no view accepts the call it is
rejected with the views' reasons. Facet
titles, facet-header edits and existing shared-legend editors/removal are explicit parent-owned exceptions.
The trace records the call with the views it landed on, so a replay does not
infer them again. See
[Compositions of charts](../editing-charts.md#compositions-of-charts).

Full programs also accept [explicit child targets](./composition/editing.md#target-one-view-one-mark-or-several-marks)
for ordinary actions, to edit one view only. The [resource comparison recipe](../recipes/composition.md#pair-a-resource-view-with-an-analytical-chart)
uses them to edit an analytical sibling's fields, scales and guides, then revise
both child sources in one atomic action while retaining their separate identities.


## Path layer color

When adding an independent path layer with `createLayerPlot`, omitted color is
inherited only when it describes a whole series. A continuous point color that
varies along a new Line or Polar Line defaults to a single color; it is not
averaged or used to split the path into artificial series. Categorical colors
and compatible per-series continuous colors are retained. Set the native
constructor's `plot.options.color` and `groupBy` to choose another valid mapping,
or `plot.inherit.color: false` for a single-color layer. Explicit incompatible
color mappings are rejected. Area constructor color is categorical.

## Shared color legends

With `share: { color: true }`, compatible color-only legends are collected into
one legend at the right of the entire composition. The first visible color guide
in composition order supplies its presentation; all use the shared scale domain.
Child guide definitions remain intact, so disabling color sharing restores their
local legends. Combined legends that also explain unshared channels (such as
shape or size) remain local. Nested shared color guides are collected once.
Legend reservation and parent titles are included in the final Canvas bounds. A top or bottom parent title wider than the composition wraps to it and the composition grows taller; a left or right parent title wraps to the composition height. Pass `maxWidth` to choose the width yourself. The composed width and height are whole pixels, rounded up.

A parent title is never refused because it does not fit. A width you give with
`maxWidth` is kept: when the title is then wider than the composition, or an
`alongOffset` moves it past an edge, the Canvas grows on that side by what is
missing and returns to its size once the title fits again, for example after
`removeTitle()` or `editTitle({ alongOffset: 0 })`. A title is not wrapped
narrower than 96 pixels; the Canvas grows instead. A negative `offset` larger
than the gap to the Canvas edge keeps the title at that edge. The size depends
only on the request, not on the edits that led to it.

When every view is to keep its exact layout (`createCanvas({ layout: "strict" })`
on the charts the composition is built from), the composition does not grow
and the title is rejected instead. `getErrorDetails(error)` then reports
`reason: "canvas-overflow"` with the pixels past each edge in `canvasOverflow`,
and `use: "editCanvas"` (`editCanvas({ layout: "auto" })` lets the Canvas grow)
or, for an `offset` past the edge, `optionPath: "offset"` and `use: "editTitle"`.

## Nested responsive panels

A facet inside a named concatenation keeps its resolved shared or independent
scale domains when responsive guides, descendant themes or prepared font metrics
change the child plot ranges. Full-grid empty cells retain their shared scales
without producing marks. Content spacing reserves rotated headers, visible
strokes, shared legends and a common trailing footer across ragged rows.

Resize the retained unit with `editCanvas({ target: { childPath: ["panels"],
facetSource: true }, width: 420 })`; the complete child and every ancestor
snapshot refreshes. `editCanvas({ width, height })` on the composition itself
sizes the whole composition and shares that size among its views.
Unknown measurements and unsatisfied layout fail atomically. See the
[nested panel tutorial](../tutorials/nested-responsive.md) for the complete flow.

Resource-only inferred graphs attached to the facet's native-mark source are
projected into each cell along with their dependent candidate graphs and layouts.
Their input references use that cell's exact derived dataset identity. This does
not add GraphPlot facet support.
