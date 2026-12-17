---
layout: default
title: Attached Mark Labels
---

# Attached Mark Labels

Write a label beside each bar, point, line end, or sector, from a field or a fixed text.

{% include chart-example.html id="edit-selected-labels" lead=true %}

[Family overview](./text.md) · [Exact action lookup](./../../reference/actions.md)

## `createMarkLabels(options?)`

Start with `createMarkLabels()` to show the values represented by the marks.
To position a fixed note independently, use [an annotation](./text.md#createannotationoptions).

| What to change | Options |
| --- | --- |
| Which marks get labels | Name the mark with `source`. Use `select` for a condition or `selection` for a saved selection. Omit both to label every item. |
| What each label says | Choose one of `field`, `value` or `content`. Use `format` for numbers and `normalizeBy` for the denominator of a share. |
| Where the label sits | Use `placement` to follow a mark boundary, `dx` and `dy` for pixel offsets, or `layout: {}` to avoid collisions. |
| How the label looks | Set `fill` or inherit the source color with `inheritColor`. Set `fontSize`, `fontWeight` and `rotation` for readability. |
| How multiple lines align | Set `lineHeight` for spacing and `blockAlign` to anchor the first line or center the block. |

For example, show each sector's share, then make the labels bold.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It refers to `target: "piePlot-labels"`.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const labeled = chart()
  .createCanvas({ width: 480, height: 360, margin: 50 })
  .createData({ values: [{ category: "A", value: 2 }, { category: "B", value: 6 }] })
  .createPiePlot({ category: "category", value: "value", aggregate: "sum", guides: false })
  .createMarkLabels({ content: "share", format: ".0%", fontSize: 20 });
// Labels: 25%, 75%; the created layer is "piePlot-labels".
const refined = labeled.editTextMark({ target: "piePlot-labels", fontWeight: "bold" });
```

The current compatible mark, then one unique compatible mark, supplies the source.
Use `source` to choose explicitly. The default ID is `<source>-labels`; additional
label layers on the same source require explicit IDs. Each label uses the source's
final visual item, so aggregated marks do not get duplicate labels for input rows.

`createMarkLabels()` with no `field`, `value`, or `content` works on every plot.
The label shows what the mark is there to show:

| Source | Default label |
| --- | --- |
| Bar, Arc | `content: "value"`, the drawn quantity |
| Line, Trail, Area with a series | the series name, at the end of each series |
| Line, Trail, Area without a series | the plotted quantity where the path ends |
| Point, Rule, Tick | the plotted quantity (`y`, else `x`) |
| Rect (heatmap cell) | the quantity the cell is shaded by |

A plot that draws a range around a centre line (box, gradient, raincloud) is labelled
at that line, so the labels read the medians. A plot whose other marks sit beside its
owner (a regression line over points) is labelled at the owner. Name `source` to label
another member of the plot instead.

Use `content: "category"` or `"share"` for other semantic content, `field` for a field
of the source, or `value` for a constant. These choices are exclusive. A path source
creates one label at the final coordinate of each series. A field the path summarizes
(`y: { field, aggregate }`) reads the summary at that end; any other field reads the
final ordered row. An Area label sits at the measured edge of an overlaid band and in
the middle of a stacked or ranged one.

Format defaults to `"auto"`: a number prints as written when that is short and
otherwise keeps four significant digits (`24.33`, not `24.333333333333332`). Shares
need an explicit percent format to display percentages.

Text is centered horizontally and vertically at the existing source anchor. Use
`baseline: "bottom", dy: -4` to place labels above an endpoint, or other ordinary
text style options. Use `placement` when the offset should follow a mark boundary,
sign, stack segment, or Polar frame. `layout: {}` enables collision avoidance, and a layout object
accepts `layoutLabels` options except `target`. Omission or `false` preserves source
anchors without collision layout. An incomplete explicit source is supported when
layout is disabled; call `layoutLabels` after completing it.

The result is an ordinary text layer: edit it with `encodeText`, `editTextMark`,
`layoutLabels`, or `removeLabelLayout`. Source changes replay the labels. Remove one
attached label with `removeMarkLabels({ target: "piePlot-labels" })`, or remove every
label on a source with `removeMarkLabels({ source: "piePlot" })`. Removing the source
with `removeMark` still removes all labels it owns.

To label a subset, pass an inline `MarkSelector` with `select`, or a reusable stored
selection ID with `selection`:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It refers to `source: "bars"`.

<!-- snippet-context:end -->

```javascript
const selectedLabels = chart()
  .createCanvas()
  .createData({ values: [
    { category: "A", value: 1 },
    { category: "B", value: 5 },
    { category: "C", value: 3 }
  ] })
  .createBarPlot({
    id: "bars",
    x: "category",
    y: { field: "value", aggregate: "sum" },
    guides: false
  })
  .createMarkLabels({
    source: "bars",
    field: "value",
    select: { field: "value", op: "max", count: 2 }
  });
// Labels: 5, 3. All three bars remain.
```

The selector evaluates the source's current final items after mark filtering.
Rank selection uses the existing `count`, `groupBy`, and `ties` rules, then keeps
labels in source item order. A selector that matches nothing creates a valid empty
label collection. `select` and `selection` are exclusive; a named selection must
target the same source mark. Stored label state contains the selector request, not
resolved row numbers or item indices. Semantic values are resolved over the complete
final source before membership filtering. For example, selecting the largest pie
slice preserves its share of the complete pie instead of renormalizing the one
visible label to 100%.

## `editMarkLabelSelection(options)`

Replace the complete membership request for an existing attached label layer:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `labeled` from that setup. It refers to `target: "piePlot-labels"`; `selection: "focus"`.

<!-- snippet-context:end -->

```javascript
const inline = labeled.editMarkLabelSelection({
  target: "piePlot-labels",
  select: { field: "value", op: "max", count: 3 }
});
const named = inline.editMarkLabelSelection({
  target: "piePlot-labels",
  selection: "focus"
});
const all = named.editMarkLabelSelection({
  target: "piePlot-labels",
  all: true
});
```

Exactly one of `select`, `selection`, or `all:true` is required, and `target` is
always explicit. Editing a named selection automatically reevaluates dependent
labels. Removing that selection is rejected while a label refers to it; switch the
label to `all:true` or an inline selector, or remove the label first. Source edits,
mark filters, category ordering, Canvas changes, and themes reevaluate membership
without turning resolved item indices into persistent state.

## `editMarkLabelPlacement(options)`

Attach the label position to the meaning of the source geometry:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `labeled` from that setup. It refers to `target: "piePlot-labels"`.

<!-- snippet-context:end -->

```javascript
const outside = labeled.editMarkLabelPlacement({
  target: "piePlot-labels",
  placement: {
    anchor: "outsideEnd",
    gap: 4,
    overflow: "outside",
    leader: { stroke: "#64748b", strokeWidth: 1 }
  }
});

const restored = outside.editMarkLabelPlacement({
  target: "piePlot-labels",
  placement: "auto"
});
```

The same placement object is accepted by `createMarkLabels`. `anchor` is one of
`center`, `insideStart`, `insideEnd`, `outsideStart`, or `outsideEnd`. `gap`
defaults to 4 logical pixels and measures from the mark boundary to the nearest
edge of the measured text box. `overflow` defaults to `hide`; use `outside` for
one fallback beyond the corresponding boundary or `allow` to keep an inside
label that does not fit. `leader` defaults to `false`.

Bar start/end positions follow each final segment, including negative, stacked,
ranged, and reversed bars. Arc start/end positions mean the inner and outer
radius on the sector midpoint ray. An `outsideStart` label that would pass through
the Polar center is hidden unless `overflow: "allow"` is explicit. A directed Rect
interval supports the same anchors. Cartesian Point supports `center`; Polar Point also supports
`outsideEnd`. Line keeps its existing series-endpoint label behavior and rejects
this placement object. Rule labels reject it as well.

Text size, source data and encodings, scale reversal, Canvas size, Polar frame,
selection membership, and collision layout all recompute the final position.
Hidden labels have no leader. A placement leader and a `layoutLabels` leader are
exclusive, while placement leaders can follow collision movement when the
collision layout itself has no leader. `placement: "auto"` removes only this
semantic override and restores the legacy source anchor.

## `removeMarkLabels(options)`

Use exactly one explicit selector:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `labeled` from that setup. It refers to `target: "piePlot-labels"`; `source: "piePlot"`.

<!-- snippet-context:end -->

```javascript
const oneRemoved = labeled.removeMarkLabels({ target: "piePlot-labels" });
const allRemoved = labeled.removeMarkLabels({ source: "piePlot" });
```

`target` must identify source-owned Text; independent Text and `createAnnotation`
results use `removeMark`. `source` removes all attached label layers owned by that
Point, Line, Bar, Rule, Rect, or Arc mark while preserving the source itself. Calling
the source form when that source has no labels succeeds without changing chart
resources.

Removal also clears the selected labels' layout settings, generated leader lines,
and label-target selection/highlight state. Source-target interaction remains. If
another retained resource refers to a requested label, the complete operation fails
before any label is removed. Later source encoding/style, scale, Canvas, and theme
edits do not recreate removed labels.

## Geographic sources

In Full, `createMarkLabels` and `createTextMark({ source })` accept geographic
shape, point, line and graticule marks. Pass an explicit `field` or `value`. One
label follows each currently visible feature's projected centroid, even when
the feature has several concrete parts. Null geometry and clipped centroids
have no visible label. Graticules expose `axis` and numeric `value` fields.

Use the existing `select` or named `selection` options to choose source items.
Geometry, joined table values, detail level and projection edits update the
labels while preserving original feature keys and actual joined rows. A coarser
LOD label retains aliases for the original keys; its hit target remains the
current visible label. Native styles, prepared fonts, dx/dy and collision layout
work as usual. Center is the supported semantic placement anchor. Other
boundary anchors and generic Cartesian Text clipping do not apply. For color,
use constant fill or `inheritColor` from the source, as with other attached labels.

The [geographic tutorial](../../tutorials/geographic-marks.md#label-feature-fields-and-graticules)
uses the shared executable feature and graticule examples. A fixed geographic
annotation continues to identify one explicit position or original feature.

The standalone geographic example uses the same action for feature names and
generated longitude values:

<!-- snippet-context:start -->

> **Runnable complete example.** Copy the linked geographic-marks example program and fixture into a geographic-marks folder beside this module.

<!-- snippet-context:end -->

```js
import { createGeographicMarks } from "./geographic-marks/program.js";
const featureLabels = createGeographicMarks("labels");
const gridLabels = createGeographicMarks("grid-labels");
```
