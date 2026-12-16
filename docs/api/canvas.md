---
layout: default
title: Canvas
---

# Canvas

The Canvas is the drawing surface: its size, background, margins, and how the layout makes room for guides. Every chart starts with one; `editCanvas` resizes or restyles it later.

{% include chart-example.html id="scatterplot" lead=true %}

## At a glance

| Action | Shortest call | Inference/defaults | Result |
| --- | --- | --- | --- |
| `createCanvas` | `createCanvas()` | Default size, background, and margin | Concrete Canvas and plot bounds |
| `editCanvas` | `editCanvas({ width: 800 })` | Unspecified properties remain unchanged | Updated Canvas and affected consumers |
| `fitCanvas` | `fitCanvas()` | Current Full-unit layout | Fit margins or reclaim outer reservations |

## `createCanvas(options?)`

Creates the program's single canvas and establishes bounds for later position
encodings.

| Option | Type | Default |
| --- | --- | --- |
| `width` | positive finite number | `640` |
| `height` | positive finite number | `400` |
| `plot` | `{ width, height }` or `false` | Fixed outer dimensions |
| `plotBorder` | `false` or `{ color?, lineWidth?, underlay? }` | `false` |
| `background` | non-empty string | `"white"` |
| `margin` | non-negative number or side object | `{ top: 30, right: 30, bottom: 60, left: 70 }` |
| `layout` | `"auto"` or `"strict"` | `"auto"` |

With `layout: "auto"`, a guide that does not fit the margins never rejects a
call on a fixed-size Canvas: the outer size stays, the plot gives up the room,
long titles wrap, legends wrap into rows or columns, and crowded axis labels
rotate or thin. The margins are then a starting point, not a promise. When the
guides and a readable plot still do not fit, the Canvas grows by what is
missing, keeps the size you gave in `materializationConfigs.canvas.requestedSize`,
and returns to it as soon as a later edit fits. Use `layout: "strict"` when the
margins and the size must hold exactly; a guide that does not fit them is
rejected with `reason: "guide-space"`, as in earlier releases.
`editCanvas({ layout })` switches an existing Canvas.

`createCanvas` on a chart that already has a Canvas revises it:
`createCanvas({ width: 800 })` is then `editCanvas({ width: 800 })`.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const program = chart().createCanvas({
  width: 640,
  height: 400,
  background: "white",
  margin: { top: 30, right: 30, bottom: 60, left: 70 }
});
```

### When the Canvas grows

On the default layout no call is refused for space. The order is always the
same: the margins you wrote, then a measured layout that releases them, then
growth. A long title on a small Canvas grows it, and removing the title gives the
room back:

<!-- snippet-context:start -->

> **Runnable complete example.** Run this standalone ES module; all data and imports are included.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const small = chart()
  .createCanvas({ width: 320, height: 240 })
  .createData({ values: [{ country: "JP", sales: 10 }, { country: "KR", sales: 20 }] })
  .createBarPlot({ x: "country", y: "sales" });

const titled = small.editTitle({
  text: "A long title that needs more room than a small Canvas has to give, so it wraps over several lines",
  subtitle: "and a subtitle"
}); // taller than 320 × 240
const untitled = titled.removeTitle(); // 320 × 240 again
```

- Marks ask for room the same way guides do. A table with more rows than its
  viewport holds, points that cannot be packed without overlapping, a pyramid
  label, and a legend placed in a plot corner that is larger than the plot all
  grow the Canvas instead of failing.
- Growth is by the measured shortfall and only on the side that is short: a
  table that needs more rows gets taller, not wider.
- A lopsided result is checked against the shape you asked for. When one side
  has grown more than twice as much as the other, the Canvas is also tried at
  your aspect ratio, first with no more area and then a quarter larger at a
  time, and the smallest such Canvas that holds the content is used while its
  longer side stays below the lopsided one and its area within twice the
  lopsided one's. A legend with sixty entries under a
  160 by 120 chart wraps into columns (beside the plot or in a plot corner) or
  rows (above or below it) on a 4:3 Canvas between about 570 by 430 and 800 by
  600, depending on its labels and position, instead of running down one 160 by
  2650 column; a long table still grows only taller, because its rows do not
  re-wrap, and a title moved far along its side grows only the side it is
  moved along.
- A chart drawn as a view of a figure (a facet cell, or a view of a composition
  asked for a whole size) follows the figure instead: it keeps its share while
  its guides and a plot of at least 16 × 12 pixels fit, and otherwise grows
  only on the side its share is short on. The shape rule above is for a chart
  that stands alone
  ([Facets](./composition/facets.md#the-canvas-size-is-the-whole-figure)).
- Legends wrap before the Canvas grows: a legend beside the plot wraps into
  columns down the Canvas, a legend in a plot corner into columns down the
  plot, and a legend above or below the plot into rows. A `columns` you write is
  kept as written.
- The size you wrote stays in
  `program.materializationConfigs.canvas.requestedSize`, and the Canvas returns
  to it as soon as a later edit fits.
- `inspectProgram(program).findings` reports every grown Canvas as
  `{ severity: "info", code: "canvas-grown", reason: "guide-space", message }`.
  The message names both sizes. Every other decision the layout made for you is
  reported the same way, with the guide in `resource`: `labels-adapted`
  (`reason: "label-overlap"`; axis labels that were wrapped, turned, or thinned,
  and how many are drawn), `title-wrapped` (a chart title, subtitle, or axis
  title drawn on more lines than you wrote, when you gave no `maxWidth`), and
  `legend-wrapped` (a legend wrapped into columns or rows you did not write).
- Outer sizes are whole pixels. With exact inner `plot` dimensions the plot keeps
  the size you gave and a fraction of a pixel is added to the right or bottom
  margin.
- A side never grows beyond 16384 pixels. Content that needs more is rejected,
  and the message ends with `Growing the Canvas to <width>×<height> (at most
  16384 pixels a side) did not make the room.`

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";
import { inspectProgram } from "ggaction/inspection";

const rows = Array.from({ length: 12 }, (_, index) => ({
  name: `Row ${index + 1}`,
  value: index * 3
}));
const program = chart()
  .createCanvas({ width: 320, height: 240 })
  .createData({ values: rows })
  .createTablePlot({ columns: ["name", "value"] });

console.log(program.graphicSpec.objects.canvas.properties.height); // 384
console.log(program.materializationConfigs.canvas.requestedSize); // { width: 320, height: 240 }
console.log(inspectProgram(program).findings[0].code); // "canvas-grown"
```

`layout: "strict"` never grows the Canvas, releases a margin, or moves what you
placed. The same table is then rejected with `reason: "guide-space"` and
`plotShortfall: { width: 0, height: 214 }`, the plot size that is missing. An
exact size you wrote is also kept on the default layout. With exact
`plot: { width, height }`, the plot is never shrunk: what must fit inside it,
such as an in-plot legend that does not fit even in columns, a table, or packed
points, is rejected with `reason: "guide-space"` and `use: "editCanvas"`. When
the layout measured the plot it needs, `requiredPlot` gives that size and the
message names `editCanvas({ plot: { width, height } })` with it; it also names
`editCanvas({ plot: false })`, which keeps the outer size as the size you asked
for and lets the Canvas grow. A legend group whose `at` or `offset` puts it
outside the Canvas is rejected as well, and so is a table column whose written
`width` cannot hold its truncation mark.

### Exact inner dimensions

Use `createCanvas({ plot: { width: 30, height: 30 } })` to fix the data region
while guide authoring measures and expands the outer Canvas. Both Full and Basic
support this mode. Numeric margins provide initial space; insufficient sides grow
on a quarter-pixel grid and return to the margins you wrote when the guide that
needed them is removed or shrinks. Rotated axis labels use their measured outer
edge and remain outside the plot. Chart titles are placed beyond the existing
guides.

Do not combine `plot` with outer `width` or `height`. On Full, use
`editCanvas({ plot: { width: 60, height: 45 } })` to resize the data region, or
`editCanvas({ plot: false })` to return to fixed outer dimensions. Font-metric
updates rerun the same measured layout. Explicit scale ranges retain their usual
fixed-coordinate behavior. Crowded axis labels wrap, turn, or thin, and long
chart and axis titles wrap to the plot and its margins, as on the default
layout, and each such decision is reported by `inspectProgram`. With
`layout: "strict"` the labels and titles are kept as written and an overlap is
rejected instead.

**Plot outline.**

Set `plotBorder: {}` to draw an outline around the data region in Full or Basic.
The default style is `color: "#ddd"` and `lineWidth: 1`. The stroke sits entirely
inside the plot: its outer painted edge matches the plot bounds. It draws above
ordinary marks and below axes by default. Set `underlay: true` to paint it before
ordinary marks, without changing mark positions, scale ranges,
plot size, margins, or clipping.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const bordered = chart().createCanvas({ plotBorder: {} });
const recolored = bordered.editCanvas({ plotBorder: { color: "#888" } });
const unbordered = recolored.editCanvas({ plotBorder: false });
```

On Full, omitting `plotBorder` from `editCanvas` preserves its setting. An object
replaces the complete border style: omitted `color` or `lineWidth` returns to its
default, rather than keeping an earlier value. Omitting `underlay` from a new
border object also restores the default overlay; include `underlay: true` to retain
that choice. See [compositing marks over guides](./axes/complete.md#composite-marks-over-guides).
`false` removes the outline.
Colors must be non-empty strings. Line width must be positive and finite, and
strictly smaller than both resolved plot dimensions. Resizing, scale or data
edits, and facet replay preserve the border setting and update its bounds.

## `editCanvas(options)`

Changes the Canvas: its size, layout, margins, background, or plot border.
Omitted values are preserved. A numeric margin applies to every side; a partial
object updates only named sides. The `plotBorder` object replaces its complete
style as described above.

Resizing preserves the single-Y rule for each Cartesian plot region. A change
that makes independent frames overlap is rejected. Separate facet or concat
panels, plot-space annotations and normalized Rug/Strip anchors retain their
existing resize behavior.

On a chart without a Canvas, `editCanvas` creates one with the options given,
as `createCanvas` revises an existing one. On a Canvas made with
`plot: { width, height }`, an outer `width` and `height` replace the stored plot
size; stating `plot` and an outer size in one call is rejected.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const resized = program.editCanvas({
  width: 800,
  margin: { left: 80 }
});
```

Width, height, or margin changes explicitly rematerialize connected automatic
position scales, line marks, axes, legends, and chart titles. Background-only
edits do not.

Margin is immutable materialization configuration used with the concrete Canvas
dimensions to derive plot bounds. It is neither a drawable node in
`graphicSpec` nor transient authoring context.

## `fitCanvas(options?)`

After marks, guides, and titles exist, a Full chart can shrink its margins while
keeping a fixed Canvas size unchanged. With exact-inner `plot` sizing, it instead
keeps the plot dimensions unchanged and reclaims unused automatic guide margins.
With the default `align: "preserve"`, authored margins remain per-edge minimums.
Use `align: "center"` in this mode to redistribute that outer-space budget around
the visible chart and guides. Required ink clearance is preserved, while the
spare space is divided equally between opposite edges. On a Canvas of a fixed
size `align: "center"` centres the plot: opposite margins are made equal, each
the larger of the two its guides need:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const fitted = program.fitCanvas({
  padding: 4,
  minPlotWidth: 160,
  minPlotHeight: 120
});
```

The fit is solved from measured extents, not searched for. It first asks every
edge at its floor (`padding`), the least a fit can give; measured layout holds
its guides there and the fit is settled in one probe. Otherwise it asks the
margins the chart as it stands measures it needs, growing any side a refused
probe says the guides run past, then measures the probe that holds once more
(which ink moves with the plot and which is drawn at a place on the Canvas, such
as an axis title at its edge) and keeps the tighter margins when they hold. A fit
takes two or three probes whatever margins the Canvas had, and returns the
layout its last probe made. Only a refusal that measures nothing (two guides
placed onto each other) falls back to a search on a 0.25-pixel grid, edge by
edge. Every probe uses the same rematerialization and collision checks as
`editCanvas`, and the fitted margins hold everything drawn, marks included. A
probe answers only whether those margins hold the guides: only a layout's typed
refusal for room is that answer, and any other error is thrown. It preserves
semantic state, scale domains, explicit scale ranges, Canvas width, and Canvas
height. Automatic ranges follow the fitted plot bounds.

| Option | Type | Default |
| --- | --- | --- |
| `padding` | non-negative finite number | `0` |
| `minPlotWidth` | positive finite number | `160`, or half the Canvas width when that is smaller |
| `minPlotHeight` | positive finite number | `120`, or half the Canvas height when that is smaller |
| `iterationLimit` | integer from 1 through 64: probes of the fit (per edge in the fallback search) | `32` |
| `overflow` | `"error"` or `"report"` | `"error"` |
| `align` | `"preserve"` or `"center"` | `"preserve"` |

The default minimum is the one the rest of the layout holds the Canvas to, so
`fitCanvas()` works on a small Canvas too; with an exact inner plot the default
never exceeds the plot you gave. A minimum you pass is kept exactly.

The default policy rejects an unsatisfied fit without changing the source
program, with `code: "incompatible-resource"`, `optionPath` naming the minimum,
`plotShortfall`, and `use: "editCanvas"` (a larger Canvas holds the minimum). `overflow: "report"` applies the last valid margins and stores the
normalized policy, status, issues, fitted plot size, probe count, and layout
signature under `materializationConfigs.fitting`. The status is `"fit"`,
`"overflow"`, or `"unfitted"`: an edge whose present margin does not hold the
guides exactly is left as it is and listed in `result.unfitted` with the
layout's message and `reason`, instead of being reported as fitted. Calling `fitCanvas` again with
the same layout and policy converges exactly. It runs only when explicitly
called; later edits are fitted by another explicit call.

## Errors and limitations

Only one Canvas can exist in a program. Dimensions must remain positive and
margins must leave positive plot bounds. On the default layout a Canvas that
would have to grow past 16384 pixels on a side is rejected; see
[When the Canvas grows](#when-the-canvas-grows). `fitCanvas` is a Full unit action;
Basic does not expose it and compositions reject it.
An enabled plot border must fit strictly inside both plot dimensions, including
after Canvas edits. `plotBorder: true` and unknown border style keys are rejected.

## Keep the outer Canvas fixed

Set `responsive: {}` on `createCanvas` to reserve space for guides inside the
chosen width and height. Authored margins remain unchanged; the available plot
can become smaller. `minPlotSize` defaults to `{ width: 160, height: 120 }` and
accepts a complete pair of positive finite dimensions. This mode is available
in Full and Basic and cannot be combined with exact inner `plot` dimensions.

Full `editCanvas` preserves the policy when omitted. `responsive: false` removes
it and returns to native margin layout. Background-only edits preserve the
settled layout. Resizing, scale or source changes, and text measurement updates
recompute the affected geometry. Exact font profiles must contain the required
queries; missing measurements are preparation errors, never estimated widths.

A solve uses at most four measured passes and requires every plot, occupied and
guide boundary to change by at most 0.1 logical pixel. Insufficient space,
oscillation or failure to converge rejects the action without changing the
original program. It never enlarges the Canvas or reduces the font size.
`inspectProgram(program).layouts` reports the settled plot and chosen label
fallbacks. Enable [responsive Cartesian labels](axes/complete.md#responsive-labels)
separately to allow wrapping, skipping and rotation.

See the [fixed Canvas tutorial](../tutorials/responsive-guides.md) for a complete
program and an immutable resize.

## Related

[Rendering](./rendering.md) · [Coordinates](./coordinates.md) ·
[Scale options](./scales.md)
