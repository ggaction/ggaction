---
layout: default
title: Box Plots
---

# Box Plots

{% include chart-example.html id="box" lead=true %}

`createBoxPlot` creates vertical or horizontal box plots from one categorical
field and one quantitative field. It derives immutable summary data and
composes ordinary ranged-bar, error-bar, rule, and optional point actions.

## At a glance

| Action | Shortest call | Result |
| --- | --- | --- |
| `createBoxPlot` | `createBoxPlot()` after one eligible encoded layer | Quartile boxes, medians, whiskers, caps, and optional outliers |
| `editBoxPlot` | `editBoxPlot({ width: { band: 0.5 } })` | Stable owner and current summary retained unless statistics change |

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const program = chart()
  .createCanvas({
    width: 360,
    height: 460,
    margin: { top: 140, right: 40, bottom: 70, left: 80 }
  })
  .createData({ values: cars })
  .createBoxPlot({
    x: { field: "Origin", fieldType: "nominal" },
    y: { field: "Miles_per_Gallon" },
    guides: { legend: false }
  });
```

## `createBoxPlot`

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
createBoxPlot({
  id?, target?, data?, x?, y?, coordinate?, color?, summary?, whisker?, width?, outliers?,
  box?, median?, outlier?, guides?
} = {})
```

| Option | Meaning | Default or inference |
| --- | --- | --- |
| `id` | box-body owner ID | first instance uses `"boxPlot"` |
| `target` | compatible encoded source layer | current, then unique eligible layer |
| `data` | source dataset | explicit value, source layer, current dataset, then unique dataset |
| `x` | categorical or quantitative field and optional scale | inferred from `target` when omitted |
| `y` | categorical or quantitative field and optional scale | inferred from `target` when omitted |
| `color` | categorical field name/scale encoding, or `{ value }` body fill; a field other than the category splits each category by it | omitted: existing body style |
| `coordinate` | Cartesian coordinate ID | source coordinate, then `"main"` |
| `summary` | `{ min, q1, median, q3, max }` source field names | omitted: compute from raw observations |
| `whisker` | statistical policy plus `caps`, `capSize`, stroke, opacity and stroke details | Tukey with factor `1.5`; precomputed summaries use minmax |
| `width` | `{ band }`, where `0 < band < 1`, or positive `{ pixels }` | `{ band: 0.7 }` |
| `outliers` | create Tukey outlier resources | `true` for raw data; `false` for precomputed summaries |
| `box` | `fill`, `opacity`, `stroke`, `strokeWidth`, `cornerRadius`, and stroke details | blue, opaque, `1.5` stroke, square corners |
| `median` | `stroke`, `strokeWidth`, stroke details, and `width: { pixels }` | dark stroke with width `1.5`; span follows box body |
| `outlier` | `fill`, `shape`, `radius`, `opacity`, and stroke details | black (`#111111`) diamond, radius `3`, opacity `0.75` |
| `guides` | `false` or applicable axis/grid/legend options | omitted or `{}`: applicable axes, grid, and a legend for a color field; `false`: none |

`createBoxPlot()` may also establish an incomplete owner first. Compatible
`encodeX` and `encodeY` calls can follow later; the completed semantic and
graphical state is the same as supplying both channels at creation time.
Stored guide options, or the default guides when `guides` is omitted, are
applied when those deferred positions become complete; `guides: false` draws
none, as on every other create facade.
Completion reuses compatible guides, preserves their titles and styles, and
creates only missing components. Creating the deferred owner alone does not
produce a finished chart.

`color` is the same request as a later `encodeColor` call on the box owner,
including explicit color scales. It runs after position completion and before
guides, and supports deferred positions. Choose either `color` or an explicit
`box.fill` when creating the plot. On an existing plot the later statement
decides: `editBoxPlot({ box: { fill } })` after a color encoding gives every box
that fill and removes the encoding and its legend.

A `color` field that is the category, or a constant `{ value }`, only paints the
boxes. Any other field is the plot's series, as `fill` is in a grammar of
graphics: each category gets one box per series value, standing side by side
in the category band, and the series gets its legend when the plot shows
guides. Quartiles, whiskers and outliers are computed per category and series.
The body, whisker, caps and outliers of a box share one slot of the band, so a
box takes its `width` fraction of that slot rather than of the whole band.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program.createBoxPlot({
  x: { field: "Origin", fieldType: "nominal" },
  y: { field: "Miles_per_Gallon" },
  color: { field: "Cylinders", fieldType: "ordinal" },
  guides: {}
});
```

The same split is made later by `encodeColor({ target, field })` on the box
owner or by `editPlot({ target, color })`. `removeEncoding({ target, channel:
"color" })` returns to one box per category. Category order, part styles such
as `outlier.fill`, filters and statistic edits are kept, and
`editPlot({ orientation: "horizontal" })` moves the series offsets to the
vertical category axis.

The category/measure pairing determines orientation. This horizontal min–max
example creates no outlier resources:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program.createBoxPlot({
  x: { field: "Horsepower" },
  y: { field: "Origin", fieldType: "nominal" },
  whisker: { type: "minmax" }
});
```

Tukey factor and component appearance can be changed together without exposing
the child marks:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program.createBoxPlot({
  x: { field: "Origin", fieldType: "nominal" },
  y: { field: "Miles_per_Gallon" },
  whisker: { type: "tukey", factor: 1 },
  width: { band: 0.5 },
  box: { fill: "#f28e2b", opacity: 0.82, stroke: "#9a3412", strokeWidth: 2 },
  median: { stroke: "#431407", strokeWidth: 3 },
  outlier: { shape: "diamond", radius: 4, opacity: 0.9 }
});
```

Set `outliers: false` to keep the Tukey summary and whiskers without creating
an outlier dataset, layer, or graphic.
The shape-detail vocabulary and lifecycle follow
[Mark Style](./appearance/mark-style.md#stroke-caps-joins-and-rounded-rectangles).

## Editing a box plot

Edit the stable box owner instead of generated whisker, cap, median, or
outlier IDs:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `target: "boxPlot"`.

<!-- snippet-context:end -->

```javascript
const styled = program.editBoxPlot({
  target: "boxPlot",
  whisker: { type: "tukey", factor: 1 },
  width: { band: 0.5 },
  box: { fill: "#f28e2b", opacity: 0.82, stroke: "#9a3412", strokeWidth: 2 },
  median: { stroke: "#431407", strokeWidth: 3 },
  outlier: { shape: "diamond", radius: 4, opacity: 0.9 }
});
```

Revise the raw source or replace either complete positional role without
recreating the plot:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `styled` from that setup. It refers to `data: "observations"`.

<!-- snippet-context:end -->

```javascript
const horizontal = styled.editBoxPlot({
  data: "observations",
  x: { field: "value", fieldType: "quantitative" },
  y: { field: "group", fieldType: "nominal" }
});
```

Omitted `data`, `x`, and `y` retain the current source and role. The complete
result must contain exactly one categorical and one quantitative position.
Switching those roles changes orientation while retaining the stable box,
whisker, cap, median, and applicable outlier IDs. Position axes and the
continuous grid move to the new channels; incompatible shared-scale or stored
selection state rejects the whole edit.

Whisker or outlier-presence changes create an immutable summary revision and
rebind the body, whiskers, caps, median, and optional outliers together. Width
or appearance-only edits keep the current derived datasets. `outliers: false`
removes the optional outlier resources; a later `true` recreates them only when
the revised Tukey result actually contains outlier rows.

## Current statistical and visual defaults

- Quartiles use linear interpolation at `(n - 1) × p`.
- Whiskers use the most extreme observed values inside `1.5 × IQR` fences.
- `{ type: "minmax" }` instead uses each category's observed minimum and
  maximum and never creates an outlier dataset, layer, or graphic.
- Missing category or measure rows are omitted; non-missing non-finite measures
  are errors.
- Category order follows first valid source appearance.
- Box width is `0.7` of the category band and box opacity is `1`.
- Box borders, medians, whiskers, and caps use `1.5` logical pixels.
- Outliers are black diamonds with radius-equivalent size `3` and opacity
  `0.75`. No outlier resource is created when no outlier row exists.

The summary and optional outlier datasets, child layers, and graphics use
deterministic IDs derived from the owner. Canvas or shared-scale changes
explicitly rematerialize boxes, medians, whiskers, caps, and outliers.

## Current limitations

Notches and variable-width boxes are not implemented. Swapping `x` and `y`
through `editBoxPlot` currently fails while the plot shows a color legend; turn
such a plot with `editPlot({ orientation })` instead.

## Precomputed summaries

Supply one row per box when the five summary values are already known:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const summaryChart = chart().createCanvas().createData({ values: [
  { group: "A", min: 3.07, q1: 13.3475, median: 17.795, q3: 24.1275, max: 50.81 }
] }).createBoxPlot({
  x: { field: "group", fieldType: "nominal" },
  summary: { min: "min", q1: "q1", median: "median", q3: "q3", max: "max" },
  width: { pixels: 30 },
  median: { width: { pixels: 18 } },
  whisker: { caps: false, stroke: "black" }
});
```

The omitted quantitative position is inferred from `summary.median` when the
other position is supplied. An explicit quantitative position must name that
same field. Use categorical `y` for horizontal boxes. Values are copied exactly;
quartiles, fences and sample counts are not estimated. Each row must have
finite values satisfying `min <= q1 <= median <= q3 <= max`.
Missing categories are omitted. Repeated categories retain separate boxes at the
same category position; facets can partition them by another field. Missing
summary values are errors. Precomputed mode rejects Tukey policy and `outliers: true`.

Pixel box and median widths remain fixed on resize. Omitted median width follows
the body; `editBoxPlot({ median: { width: "auto" } })` restores that behavior.
Whisker cap and stroke settings use the same options as error bars. Appearance
edits preserve summary data, while source, field mapping or statistical edits
create an immutable derived revision. `editBoxPlot({ summary: false })` returns
to computing summaries from the current measure field; supply `data` and a new
measure position together when switching to raw observations.

## Related

[Marks](./marks.md) · [Encodings](./encodings.md) ·
[Error bars](./error-bars.md) · [Guides](./guides.md)
