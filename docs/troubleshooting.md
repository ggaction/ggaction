---
layout: default
title: Troubleshooting
---

# Troubleshooting

ggaction reports an error when stored state does not determine one safe action.
It does not silently select the first mark, scale, dataset, or coordinate. Use
the cases below to make the missing decision explicit. To change a chart you
already have, start with [Editing a Chart](./editing-charts.md).

## Start from the error

A rejected call leaves the program unchanged. Pass the error to
`getErrorDetails`: `reason` names the row in
[Errors and Recovery](./errors-and-recovery.md#reasons) that explains it, `use`
names the call to append instead, and `candidates` lists the values that work.
You can also paste the message into the search box: it finds that row.

```javascript
import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

const program = chart()
  .createCanvas()
  .createData({ values: [{ country: "JP", sales: 120 }, { country: "KR", sales: 90 }, { country: "US", sales: 210 }] })
  .createBarPlot({ x: "country", y: { field: "sales", aggregate: "mean" } });

let pie;
try {
  pie = program.switchMark({ to: "pie" });
} catch (error) {
  const details = getErrorDetails(error);
  // details.reason is "not-a-total": a pie needs a total, and candidates lists "sum" and "count".
  if (details?.reason !== "not-a-total") throw error;
  pie = program.switchMark({ to: "pie", aggregate: details.candidates[0] });
}
```

Without catching, `describeAction(program, { action, options, execute: true })`
from `ggaction/inspection` reports the same `reason` and `use` for a call before
you append it ([Preflight an action](./inspection.md#preflight-an-action)).

## A guide does not fit the margins

On a Canvas with a fixed `width` and `height`, a guide that does not fit the
margins takes the room it needs from the plot: a legend moved to another side,
a longer title, or larger axis labels keep the outer size and stay inside it.
Nothing needs to be reserved first:

```javascript
const updated = program.editLegend({ position: "bottom" });
```

To give the plot a fixed size instead and let the Canvas grow around it, use
`createCanvas({ plot: { width, height } })`. To keep exact margins and receive
an error when a guide does not fit them, use `layout: "strict"`:

```javascript
const exact = chart().createCanvas({
  width: 720,
  height: 460,
  layout: "strict",
  margin: { top: 40, right: 140, bottom: 70, left: 80 }
});
```

A legend along an edge wraps before anything else gives way: a top or bottom
legend becomes several rows, and a long side legend several columns. Pass
`columns` to choose the grid yourself.

An axis with more labels than it has room for keeps the Canvas too. Category
names are turned first; if they still collide, labels are left out evenly
(every 2nd, 4th, 6th, ...) until the rest fit. Every bar or point is still
drawn. To show every name, give the chart the room with
`editCanvas({ width })`, or write your own policy with the `responsive` label
option.

When the Canvas still cannot hold its guides and a readable plot, it grows by
what is missing, so the chart is always drawn whole. The size you gave stays the
intent: the Canvas returns to it as soon as the guides fit again, and
`editCanvas({ width, height })` edits that size, not the grown one. Read it from
`program.materializationConfigs.canvas.requestedSize`; the entry is absent on a
Canvas that did not grow.

```javascript
const small = chart().createCanvas({ width: 320, height: 240 });
// ... a long title makes this Canvas taller than 240
// ... removing the title brings it back to 320 by 240
```

Marks take the same road. A table with more rows than fit, points that cannot
be packed without overlapping, a legend in a plot corner that is larger than
the plot, and radar or rose labels that do not fit around the circle grow the
Canvas instead of failing. In a facet, the gap of `spacing: "plot"` widens to
hold the headers and axes between the plots, and a header too large for the
panel margin moves the panel down.

`layout: "strict"` refuses a chart for space. So does an exact size or
placement you wrote yourself: an in-plot legend, a table, or a legend group
placed with `at` or `offset` that does not fit a Canvas with exact
`plot: { width, height }` (the message names a plot that holds it, and
`editCanvas({ plot: false })`); a negative title `offset` that moves the title
over the plot or past the Canvas edge (the message names the offset that fits);
`align` or `titlePosition` written on a side legend (`reason: "fixed-placement"`;
the message names the option and `editLegend({ position: "bottom", ... })`); a table column whose written `width` cannot hold its truncation mark;
facet headers in `topLane: "shared"`; and a `responsive` Canvas policy. See
[Errors and Recovery](./errors-and-recovery.md#reasons) for the error details.

## The chart is larger than the size I asked for

The Canvas grew because the content did not fit the size you gave.
`inspectProgram(program).findings` says so with `code: "canvas-grown"`, and the
message names both sizes:

```javascript
import { inspectProgram } from "ggaction/inspection";

const grown = inspectProgram(program).findings
  .filter(finding => finding.code === "canvas-grown");
```

Growth is by what was measured to be missing, on the short side only, and never
beyond 16384 pixels a side. When that would make one side grow more than twice
as much as the other, the Canvas keeps the shape you asked for instead, at the
smallest size of that shape that holds the content, while its longer side stays
below the lopsided one. To get the size back, give the content less to
hold: shorten titles and labels, pass legend `columns`, set a table `rowLimit`,
or use a seeded strip instead of a packed beeswarm. The Canvas returns to the
size you asked for as soon as the content fits. To receive an error instead of
a larger chart, use `editCanvas({ layout: "strict" })`.

## Labels are missing or a title has more lines than I wrote

Crowded axis labels are wrapped, turned, or thinned, and long titles wrap,
before the Canvas grows. Each such decision is a finding with the guide in
`resource`: `labels-adapted` says how many labels are drawn and how they are
turned, `title-wrapped` how many lines a title takes, and `legend-wrapped` how
many columns or rows a legend takes. Give fewer or shorter labels, a title
`maxWidth`, or legend `columns` to decide it yourself.

```javascript
import { inspectProgram } from "ggaction/inspection";

const adapted = inspectProgram(program).findings
  .filter(finding => ["labels-adapted", "title-wrapped", "legend-wrapped"].includes(finding.code));
```

## A target cannot be inferred

A call without `target` edits the chart's mark. Labels, annotations, and
reference lines added to that mark do not change this. When a chart layers
several different marks, the call uses the mark made last, and asks for a
target when that does not decide it:

```javascript
const updated = program.encodeColor({
  target: "points",
  field: "group"
});
```

The error lists the eligible mark IDs in its `candidates` detail. Check the
corresponding `data`, `scale.id`, or `coordinate` selector contract as well:
inference is action-specific, and some actions always require an explicit ID.
See [Editing a Chart](./editing-charts.md) for the calls that need no target.

## A mark is not ready to materialize

Some actions intentionally leave empty graphics until the semantic relationship
is complete:

- A direct Cartesian line needs quantitative or temporal x and quantitative y;
  aggregation is optional and belongs to the chosen line recipe.
- A histogram needs one binned position (x, or y when horizontal) and a
  count/zero-stack measure on the other; prefer `encodeHistogram`.
- A grouped bar needs a discrete category, a quantitative measure, grouping,
  and a matching directional offset. The default band width is available without a
  separate `encodeBarWidth`; call that action to choose another width.
- Points need concrete x/y. A default radius is supplied; an explicit radius
  or size encoding changes it and is not a prerequisite for materialization.

Keep the documented action order or use the atomic action when one is provided.

## A scale cannot be shared

The default scale ID is the channel name. Sharing is valid only between
compatible consumers of that same channel and policy. Give an independent
consumer a different ID:

```javascript
const updated = program.encodeY({
  field: "value",
  scale: { id: "detailY" }
});
```

Do not share one ID across x and y, different measured fields or units, or incompatible
aggregate/stack policies. Binned and raw quantitative positions may share a scale
when they measure the same field and units; binned consumers must agree on one
bin definition. The common domain includes raw observations while each binned
mark retains its own bin assignments.

## An explicit domain omits data

Explicit ordinal domains define both membership and order. Include every
observed category needed by the connected mark:

```javascript
const updated = program.encodeColor({
  field: "Origin",
  scale: { domain: ["USA", "Europe", "Japan"] }
});
```

Unknown categories are rejected rather than appended silently. Missing
category combinations are different: grouped bars omit unobserved cells by
default instead of synthesizing zero values.

## `createGuides()` selects nothing

`createGuides()` needs at least one supported encoded axis, grid, or legend.
Create the relevant encodings first. A nominal point color encoding can create
a categorical legend; field-driven shape and quantitative size may be combined
with that legend when their resolved scales are compatible.

## `createData()` rejects the dataset

`values` must be an array of plain row objects:

```javascript
const updated = program.createData({
  values: [
    { category: "A", value: 12 },
    { category: "B", value: 18 }
  ]
});
```

Dataset IDs are optional when the generated role is unused. The dataset is
immutable after creation: use `filterData`, a derived-data action, or create a
new program revision rather than mutating the caller-owned array.

## Temporal values cannot be parsed

Temporal fields accept finite timestamps, four-digit numeric or string years,
and valid date strings. Four-digit values are interpreted as UTC years.

```javascript
const updated = program.encodeX({ field: "year", fieldType: "temporal" });
```

Use one consistent representation per field. Invalid or mixed ambiguous values
fail before a time scale or partial graphic is created.

Date text such as `"2024-03-01"` is read as temporal without `fieldType` on a
line, area or point. State `fieldType: "temporal"` for four-digit years and
timestamps, which are numbers and would otherwise be measured.

## A field "must contain a finite number"

The field holds numbers and something else, or a type was stated that its values
do not have. A field named without `fieldType` takes the type of its values —
numbers measure, text names categories, date text lies on a time axis — so this
error means the values disagree. The message names the first row that does not
fit: clean that value, or state the type you mean, for example
`fieldType: "nominal"` to treat every value as a category.

## A filter produces an empty mark

`filterData` creates a derived dataset and leaves the source unchanged. An empty
result is valid, so confirm the exact field spelling, value type, and predicate:

```javascript
const filtered = program.filterData({
  id: "selectedOrigins",
  field: "Origin",
  oneOf: ["Japan", "USA"]
});
```

Then inspect the derived dataset row count and the final graphic item count.
This continuation assumes `program` has one current source dataset containing
`Origin`. Pass `source` when selecting another dataset. An empty derived dataset
is valid; a subsequent chart that needs an automatic domain can still require
explicit bounds or a non-empty input.
Filtering a numeric field with string values—or a date string with a `Date`
object—does not coerce the comparison silently.

## An encoding is incompatible with the mark

Position and appearance channels are not universally interchangeable. For
example, point marks support field-driven shape and size, while line paths use
stroke width and stroke dash. Ranged intervals require a compatible primary and
secondary position pair.

Start with the generated [mark/channel matrix](./api/encodings.md#supported-markchannel-matrix),
then open the focused family page for accepted field types and ordering rules.
The action fails before storing partial state when the combination is unsupported.

## A facet or composition cannot share a resource

Composition snapshots complete child programs and never merges their resource
namespaces. Facet sharing is narrower: every represented child scale and guide
recipe must be concretely compatible.

Use independent facet scales when panels need different policies:

```javascript
const updated = program.facet({
  field: "group",
  scales: { y: "independent" },
  guides: { legend: false }
});
```

Polar and Parallel sources can be faceted, but their axes stay local to each
panel. Use `theta` and public `r` for Polar scale policies, or
`parallelDimensions` for all Parallel dimension scales. Requesting
`guides: { axes: "outer" }` for either coordinate family fails before partial
composition state is stored.

## Browser Canvas renders nothing

Call the browser entry point with a real Canvas element and wait until the
program is complete:

```javascript
import { render } from "ggaction";

const context = document.querySelector("#chart").getContext("2d");
render(program, context);
```

If rendering succeeds but the result is blank, inspect
`program.graphicSpec.objects[markId].items` (the items a mark draws) before
changing the renderer. The renderer does not infer missing mark
positions, sizes, or paths from `semanticSpec`.

## Node PNG or PDF export is unavailable in the browser

The PNG and PDF adapters are Node-only package entries:

```javascript
import { renderToPNG } from "ggaction/png";
import { renderToPDF } from "ggaction/pdf";

await renderToPNG(program, { output: "chart.png", pixelRatio: 2 });
await renderToPDF(program, { output: "chart.pdf" });
```

Use `render` from `ggaction` or `renderToSVG` from `ggaction/svg` in the browser.
Importing `ggaction/png` or `ggaction/pdf` into a browser bundle is unsupported
because they depend on Node output adapters.

## Images, fonts, or routes are missing or rejected

Canvas rendering of image marks, embedded fonts and mark shadows requires
`prepareImageRendering`, `prepareFontRendering` or `prepareShadowRendering` for the
current program; a preparation made for an earlier revision is rejected. A chart
with version 2 edge routes rejects direct edits that recompute those routes,
including `fitCanvas`; prepare the edit with `prepareGraphEdgeRoutes({ kind: "update" })`
and apply it with [`applyGraphEdgeRoutesUpdate`](./api/edge-routes.md#applygraphedgeroutesupdate).
A `resource-limit` error that names a graphic count needs fewer items or an explicit
`maxItems`; see [Generated-work limits](./performance.md#generated-work-limits).

## A map is blank, cut off, or one solid shape

Most first maps fail in one of four ways; each has a one-line fix in
[common map pitfalls](api/geometry.md#common-map-pitfalls):

- *Geographic mark point count must not exceed 10000.* Raise the mark's
  `capacity`.
- The map overlaps the title or only its corner shows. Projection pixels are
  Canvas pixels: fit the projection to the whole Canvas with `padding`.
- One color fills the whole globe. Declare `polygonWinding: "left-hand"` for
  clockwise sources such as Natural Earth.
- The map is small inside a huge frame. Filter out features you do not draw,
  such as Antarctica, before fitting.

## Clicking or brushing a chart does nothing

An [interaction session](api/interaction.md#start-here) never draws. Render
`event.current` when `event.phase === "commit"`, and pass a `rootTransform`
when CSS scales the element. With [`ggaction/live`](api/live.md) the chart
redraws for you, but drag tools after the first need a modifier key: Shift,
then Alt, then Ctrl.

## Data changes do not move the marks

Animated updates match rows by key. Add `keyField` to `createData`; without it,
old items fade out and new ones fade in. Chained `reviseData` calls always
move the marks to the newest rows; `source` can be left out. See [animation](api/animation.md#animate-a-data-change-in-a-browser).

## Inspect the program

`inspectProgram` from `ggaction/inspection` lists every mark and guide the chart
draws, with its id, its source rows, its drawn items, and flags for items that
are invisible (zero opacity, zero size, outside the Canvas, or skipped for a
missing value). Read mark ids from it when you did not write the earlier calls:

```javascript
import { chart } from "ggaction";
import { inspectProgram } from "ggaction/inspection";

const program = chart()
  .createCanvas()
  .createData({ values: [{ country: "JP", sales: 120 }, { country: "KR", sales: 90 }] })
  .createBarPlot({ id: "bars", x: "country", y: "sales" });

const report = inspectProgram(program, { target: { kind: "mark", id: "bars" } });
const [bars] = report.views; // bars.flags counts items that draw nothing
const findings = inspectProgram(program).findings; // decisions the layout made for you
```

See [Inspection](./inspection.md#inspect-concrete-results) for every field.
