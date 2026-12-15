---
layout: default
title: Legends
---

# Legends

A legend explains what color, size, shape, stroke width, or opacity means in the
chart. Plots add one when a channel shows a field; `createLegend` adds one,
`editLegend` moves or restyles it, and `removeLegend` takes it away.

{% include chart-example.html id="density" lead=true %}

<div class="docs-concept-flow" role="img" aria-label="Legend creation reads resolved encodings and scales, chooses a symbol recipe, and writes concrete guide graphics">
  <span><code>encoding + scale</code><strong>Guide meaning</strong></span>
  <b aria-hidden="true">→</b>
  <span><code>symbol recipe</code><strong>Categorical, gradient, or composite</strong></span>
  <b aria-hidden="true">→</b>
  <span><code>rect · line · text</code><strong>Concrete guide graphics</strong></span>
</div>

## At a glance

| Action | Shortest call | Inference/defaults | Result |
| --- | --- | --- | --- |
| `createLegend` | `createLegend()` | Current/unique compatible mark; right position | Categorical, size, stroke-width, gradient, interval, or opacity guide; sampled channels and gradient ticks accept exact `values` |
| `editLegend` | `editLegend({ position: "left" })` | Unique existing legend; omitted properties retained | Rematerialized content, layout, and appearance |
| `editLegendBlock` | `editLegendBlock({ target: "points", channel: "size", title: "Magnitude" })` | Explicit mark and represented channel | Only the selected logical block is rematerialized |
| Focused edits | `editLegendLabels({ fontSize: 11 })` | Same target inference as `editLegend` | One legend component rematerialized |
| `removeLegend` | `removeLegend({ channels: ["size"] })` | Existing legend owner; omitted channels remove all | Selected complete blocks removed |

A legend follows the channels its marks encode. Start with the family that matches
the encoded channel and use the editing page when changing an existing guide.

Right and left legends start at the top of the actual plot, excluding the chart title.
The complete legend includes its visible title, symbols, labels, and optional border.
Multiple blocks share one stack whose top aligns with the plot; blocks retain their spacing.
Shared facet legends align with the top of the translated child plots.
When `offset` is omitted, the native gap follows the actual occupied axis guides on the same edge, including left and right. An explicit `offset` remains anchored to the plot.

Parallel-coordinate dimension labels and titles, and polar theta and radial
labels and titles, also reserve space outside the plot.
Their measured bounds update the default legend clearance after font edits,
Canvas resizing, and snapshot restoration.
Top, bottom, and in-plot corner positions keep their own alignment rules.

## Editing one block

Use the optional singular `channel` on `editLegend` or a focused editor to select one existing block:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```js
// Fragment: program already owns color and opacity legends for one point mark.
const updated = program.editLegendLabels({ channel: "opacity", fontSize: 10 });
```

This changes only the selected block. It preserves sibling typography and sample values. Specify `target`
when more than one mark owns legends. Singular `channel` cannot accompany plural `channels`, which replaces
whole-target content, or whole-group `blockLayout`/`at` controls: these are refused with
`code: "invalid-option"`, `reason: "group-placement"` and `use: "editLegend"`. Leave out `channel` to
place the whole legend, or give the block an edge or corner of its own with `position`.

A layout request without `channel` or `channels` (`position`, `layout`, `align`, `direction`, `columns`,
`offset`, `titlePosition`, `itemGap`, `rowPadding`, `titlePadding`) lays out every block of the target, so
`editLegend({ position: "top" })` moves a colour legend and a separate shape legend together. A size block
that follows its categorical sibling records that placement too, so it stays there when the sibling is
removed. Any other
change on a target with several categorical blocks names its block: it is refused with
`code: "invalid-option"`, `optionPath: "channels"`, the block channels as `candidates` and
`use: "editLegendBlock"`.

## Removing a block

`removeLegend({ channels })`, `removeEncoding` and `editPlot({ color: false })` take a block away, and
the blocks that remain are laid out as if it had never been there: a size block where it would stand
alone, a gradient plot's density legend back beside the plot rather than beyond the removed hue legend.

A whole-plot `removeLegend()` is remembered as the plot's decision: a later
field encoding, `editPlot` or `switchMark` (between polar and Cartesian kinds
too) draws no legend until `createLegend` makes one again. Removing some
blocks with `channels`, or a block that goes with its encoding, decides
nothing about the plot's other legends. A legend that a new field encoding
brings joins the mark's legends on the edge they share, or in a group placed
with `at`, and stands beside the plot as usual when that place cannot hold it.

## Combining existing blocks

`createLegend({ combine })` on a mark whose legend already explains some of the combined channels
changes that legend the way `editLegend({ combine })` does, on the edge the blocks share: `"size-shape"` moves shape out of a
color/shape block and size out of its own block into one fused block, `"color-size"` joins an existing
color legend with size, and `"separate"` splits a combined block. A create never leaves an earlier block
beside a new one that explains the same channel; a block a combined block already explains is revised,
not drawn twice. With `"size-shape"`, `channels` must include `shape` and `size`; other listed channels
keep blocks of their own. Options a block does not have (`gradient` or `count` on a categorical block,
`representation` without continuous color, `values` on a target with several blocks) are refused with
`code: "invalid-option"`, `reason: "block-option"` and the option in `optionPath`.

## Fine positioning

Keep an edge anchor while adjusting its position with `editLegend` or `editLegendLayout`. `offset` sets the perpendicular gap from the plot; `alongOffset` is a signed pixel shift along that edge. Positive values move right on top/bottom and in-plot corners, and down on left/right. Omission preserves the value; `0` resets the shift.

<!-- snippet-context:start -->

> **Runnable complete example.** Import chart from ggaction. This complete example includes two observations, an explicit color legend and sufficient margins. Keep the returned shifted program to render the revised position.

<!-- snippet-context:end -->

```js
import { chart } from "ggaction";

const program = chart()
  .createCanvas({ plot: { width: 240, height: 180 }, margin: 130 })
  .createData({ values: [
    { x: 1, y: 2, group: "A" },
    { x: 3, y: 4, group: "B" }
  ] })
  .createScatterPlot({ id: "plot", x: "x", y: "y", color: "group", guides: false })
  .createLegend({ target: "plot", channels: ["color"] });

const shifted = program.editLegend({
  target: "plot", channel: "color", position: "bottom", offset: 60, alongOffset: -12
});
```

Fine adjustment on the same edge keeps sibling blocks in their existing slots.

This moves the color block 12 logical pixels left of its normal alignment. Omit `channel` to move the target’s legend group together. Selected blocks rejoin the group with `position: "inherit"`, which clears their local shift. Free `at` placement cannot be combined with `alongOffset`; switch back to an explicit edge first. Canvas fit and guide collision checks remain active. These positions persist through data updates, facets, shared concat legends, and saved programs. Shared concat edits validate the visible parent legend against retained content; hidden child copies do not block fine positioning.

To move only the entries while keeping the legend title anchored, use
`program.editLegend({ target: "plot", channel: "color", itemsOffset: { x: 12, y: 6 } })`.

Both coordinates are signed logical Canvas pixels: positive `x` moves right and positive `y` moves down.
Symbols and labels move together; continuous legends move the gradient and its ticks/labels.
A partial `{ x }` or `{ y }` preserves the other coordinate. Omission retains the offset;
`itemsOffset: "auto"` restores automatic body placement. Empty objects, unknown keys, and
non-finite coordinates are rejected. Use `channel: "all"` to apply the edit to all blocks.
Whole-legend moves retain this relative offset. Styles, data/scale edits, facets, scoped
compositions and saved programs preserve it, and fitting uses the shifted concrete bounds.

## Supported legend families

<!-- action-capabilities:legends:start -->

| Legend family | Supported marks | Channels |
| --- | --- | --- |
| Categorical color/shape/dash | point, line, area, bar, rect, arc, text | ordinal color; point shape; line strokeDash; compatible composites follow family constraints |
| Categorical stroke | point, line, area, bar, rect, arc, rule, tick | ordinal stroke; final-item or series identities |
| Continuous color gradient | point, aggregate bar, rect, text, tick | sequential color; gradient swatch, no symbol recipe |
| Continuous stroke gradient | point, line, area, bar, rect, arc, rule, tick | sequential stroke; separate gradient, no symbol recipe |
| Discretized color interval | point, aggregate bar, rect, tick | quantize/quantile/threshold color; rectangle swatches |
| Discretized stroke interval | point, line, area, bar, rect, arc, rule, tick | quantize/quantile/threshold stroke; outline-colored interval symbols |
| Size | point | size; continuous numeric samples or every discrete interval; point glyph symbol |
| Opacity | point, line, area, bar, rect | quantitative opacity samples; representative point symbol even for Line and Area consumers; Rule opacity has no legend |
| Stroke width | line, rule | quantitative strokeWidth samples; line symbol |

<!-- action-capabilities:legends:end -->

## Focused legend families

<div class="docs-entry-grid docs-entry-grid--two">
  <a href="{{ '/api/legends/categorical/' | relative_url }}"><strong>Categorical legends</strong><span>Create categorical, size, and interval guides and control their layout.</span></a>
  <a href="{{ '/api/legends/continuous/' | relative_url }}"><strong>Continuous legends</strong><span>Gradient color and sampled opacity guides.</span></a>
  <a href="{{ '/api/legends/composite/' | relative_url }}"><strong>Composite symbols</strong><span>Layered line, point, and swatch recipes plus optional borders.</span></a>
  <a href="{{ '/api/legends/editing/' | relative_url }}"><strong>Edit and remove</strong><span>Atomic component edits, rematerialization, trace, and removal.</span></a>
</div>

## Errors and limitations

Continuous color legends support point, aggregate-bar, and rect marks. Continuous
stroke legends support every stroke-capable mark at its documented item/series grain. Field
Opacity legends support Point and Line; discretized color legends support Point, aggregate Bar, and Rect. Static rendering adds no legend behavior; to select or hide categories by clicking a legend, use a `legend` binding in [`ggaction/interaction`](interaction.md#hide-and-restore-categories-from-a-legend) or `addLegendToggle` in [live charts](live.md).
Combined point-series and size legends support every edge. Continuous size
blocks sample the domain; discrete size blocks show every interval.
Side positions stack the blocks; horizontal positions place them in rows. A left block must
fit outside any left y-axis guides; omitted offsets reserve this clearance automatically.
Stroke-width legends support all four edges and plot corners through `createLegend` and
`editLegendLayout`. Use `layout: "edge"`, `offset`, `itemGap`, and horizontal
`align`, `direction`, `columns`, and `titlePosition` controls. Title, count,
label/title styles, and border are editable. Side positions require vertical
direction, center alignment, one column, and a top title. Symbol recipes,
gradient, and order are unsupported; edit quantitative mapping through `editScale`.
Continuous size, opacity, stroke-width, color-symbol and color/stroke-gradient legends accept `values` for exact
ascending samples. Exact values must fit the effective domain and cannot be
combined with `count`; use `editLegend({ values: "auto" })` to return to the
remembered automatic sample count. Automatic samples retain exact domain endpoints, so rounding cannot extrapolate opacity beyond its range. The tick labels a gradient picks for itself never run together: on a short or crowded gradient the ones that would collide are left out with their ticks, the two ends first to stay, and evenly on a linear scale. Labels you list with `values` are always drawn. For a gradient tick selection, use
`editLegend({ channel: "color", values: [40, 60, 80] })` on an existing matching
scale. Use `editLegendBlock()` for sampled blocks, order, title, labels, spacing,
and supported symbol appearance when a target has multiple blocks.
Automatic symlog gradient ticks spread across the transformed scale and include
zero when it replaces an interior sample. Automatic log, power, square-root and
symlog gradient labels are reduced when they would overlap; the stored `count`
remains the requested sampling count. A longer gradient or smaller label font can
show more ticks. Explicit `values` always remain exact, including close labels.
Right-side layout requires sufficient right margin; bottom layout requires
sufficient bottom margin; top layout requires enough top margin for its title,
item grid, offset, and optional border. A fixed outer Canvas reports a layout error when there is insufficient space. Use
`createCanvas({ plot: { width, height } })` to retain exact plot dimensions while
measured guide overflow grows the outer margins. Symbol layers are never dropped.

## Space rows by content

Create the complete legend first, then refine its spacing. This fragment requires
an existing item-based legend:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program.editLegendLayout({ rowPadding: 7, titlePadding: 20 });
```

{% include chart-example.html id="legend-content-spacing" %}

`rowPadding` is the empty vertical distance between adjacent rows' occupied
sample and label bounds. It accounts for each row's own symbol size and stroke;
a text-only overflow row reserves only its label. Multi-column grids measure
the union of each row. `itemGap` continues to control horizontal spacing and
supplies the original vertical pitch when `rowPadding` is omitted.

`titlePadding` independently sets the occupied title-to-body distance: vertical
for top or bottom titles, horizontal for an inline left title. Hidden titles
reserve no distance. Text bounds use the library's deterministic font-size and
hard-line-break measurement, rather than browser-specific glyph ink.

Both values accept finite non-negative logical pixels, including zero.
`editLegend` and `editLegendLayout` accept `"auto"` to remove either policy;
omitting a value preserves it. Creation accepts numbers only. The original
layout is unchanged when neither policy is supplied. Gradient strips accept
`titlePadding` only; reset `rowPadding` before switching an item legend to a
gradient. Both options require `layout: "edge"`, rather than `"legacy-bottom"`.
See [editing legends](./legends/editing.md#focused-edits) for block selection.

## Put a compact categorical legend inside the plot

Use a corner position such as `"top-left"` and
`overflow: { maxItems: 29 }` in `createLegend` or `editLegend`. The first 29
categories keep their original symbols; a text-only summary reports the remaining
count. `border: { background: "white" }` provides an opaque panel behind the
legend. The limit changes the displayed guide only, preserving every data row
and color assignment. See the [exact legend contract](../reference/actions/guides.md#createlegend)
for supported anchors and layout restrictions.

For a categorical line-only sample recipe, add
`summarySymbol: "first-hidden"` inside `overflow` to paint one sample beside the
summary. It uses the first hidden category in the final legend order and retains
its mapped stroke, dash pattern, width and opacity. This does not add a category
or reveal another label. Omission keeps the text-only summary; when all entries
fit, no summary or extra sample appears. Other sample recipes and legend families
reject this option.

**Title alignment.**

Use `titleStyle: {align: "left"}` to align a top title inside the measured
legend content block. The same style accepts `"center"` and `"right"` for
categorical, gradient, interval, size, opacity and stroke-width legends. This
text alignment is separate from the complete legend's placement `align`.
Omitting it preserves the native layout's current default.

On an existing legend, `editLegendTitle({align: "right"})` changes only that
choice. `editLegendTitle({align: "auto"})` restores the native default; the
whole edit equivalent is `editLegend({titleStyle: {align: "auto"}})`. These
are fragments requiring an existing legend. A top-to-inline title transition
can reset the choice in the same whole edit; inline `titlePosition: "left"`
rejects an explicit title alignment. Border padding, group anchors, item
positions and spacing retain their existing rules.


When creating a separate size legend, an explicit `position` is honored even if a color or shape legend for the same mark uses another edge. Omit size `position` to inherit the categorical legend edge. Resizing retains that choice.

**Label alignment.** `editLegend({target: "plot", labels: {align: "right"}})`
aligns label text within each measured label column. `left`, `center`, and
`right` are supported for every legend family, including multiline labels.
Symbols, ticks, titles, and the legend's placement stay in their existing slots.
The option is also accepted at creation; omission preserves native defaults.


## Combine interval color, size, and shape

For one Cartesian point layer, `combine: "color-size-shape"` combines interval color (or stroke), interval size, and ordinal shape for the same field. Hue and size must have identical threshold boundaries. Provide one ascending finite representative per interval; the shape scale evaluates that exact value, including its configured fallback. This preserves ordinal shapes without converting them into interval bins.

<!-- snippet-context:start -->

> **Runnable complete example.** Standalone ES module with ggaction installed.

<!-- snippet-context:end -->

```js
import { chart } from "ggaction";

const cuts = [5, 10, 15, 20, 25];
const points = chart()
  .createCanvas({ width: 1000, height: 800, margin: 250 })
  .createData({ values: Array.from({ length: 30 }, (_, value) => ({ value })) })
  .createScatterPlot({
    x: "value", y: "value", point: { fill: "none", strokeWidth: 2 },
    stroke: { field: "value", fieldType: "quantitative", scale: {
      type: "threshold", domain: cuts,
      range: ["red", "orange", "gold", "green", "blue", "purple"]
    } },
    size: { field: "value", scale: {
      type: "threshold", domain: cuts, range: [50, 100, 150, 200, 250, 300]
    } },
    shape: { field: "value", scale: {
      domain: cuts, range: ["circle", "square", "triangle-up", "cross", "diamond"],
      unknown: "circle"
    } },
    guides: false
  });
const program = points.createLegend({
  combine: "color-size-shape",
  channels: ["stroke", "size", "shape"],
  values: [0, 5, 10, 15, 20, 25]
});
```

Any of the three channels selects the same block for editing or removal. Use `editLegend({ combine: "separate" })` to split it. The samples inherit fixed point appearance; optional `symbol` overrides may change opacity, stroke width, or an unmapped fill/stroke, but cannot replace mapped color, size, or shape. Use `editLegendBlock` with a numeric `labelMap` for exact interval wording. Existing two-channel combinations keep their current behavior.

## Related
[Guides](./guides.md) · [Series encodings](./series-encodings.md) ·
[Canvas](./canvas.md) · [Troubleshooting](../troubleshooting.md)
