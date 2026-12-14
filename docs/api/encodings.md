---
layout: default
title: Encodings
---

# Encodings

{% include chart-example.html id="regression" lead=true %}

An encoding connects a data field, or a constant, to a visual channel such as
x, y, color, or size. You name the field; ggaction picks the mark, the scale,
and the field type when only one choice makes sense. To change an encoding
later, call the same encoder again: the appended call replaces the earlier one.

Full [geographic marks](geometry.md#map-feature-fields-to-color-and-size) share ordinary color and point-area encodings. Feature properties, joined table fields and active LOD levels use the same scales and legends.

## Reassign an existing encoding

Calling an encoder again replaces what the earlier call said for that channel:
append it, and the chart draws as if the new value had been there from the
start. Calling an available field encoding again can also replace settings on its bound
scale. In `ggaction/basic`, same-type reassignment uses the same validation and
mark, axis, grid, and legend updates as Full. Every shared consumer must remain
valid; failure preserves the earlier program and caller data.

In Full, changing color between categorical and continuous fields updates the
matching legend family together with the mark, including when a new scale ID is
provided. Compatible label/title styles and placement are retained. A legend
that carries settings only its own family has, such as `columns` or `itemGap`
on a categorical legend or `count` on a gradient, cannot follow the change: the
encoding call is rejected with `reason: "legend-not-kept"` (`color legend
transition cannot discard custom family settings`) and the earlier program stays
valid. Append `removeLegend()`, then the encoding, then `createLegend()` with the
settings for the new family:

<!-- snippet-context:start -->

> **Runnable complete example.** Run this standalone ES module; all data and imports are included.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";

const rows = [
  { country: "JP", segment: "retail", sales: 10, growth: 0.1 },
  { country: "JP", segment: "online", sales: 30, growth: 0.4 },
  { country: "KR", segment: "retail", sales: 20, growth: 0.2 },
  { country: "KR", segment: "online", sales: 25, growth: 0.3 }
];
const base = chart().createCanvas({ width: 640, height: 400 }).createData({ values: rows });

// The appended call replaces the statistic: sumBars draws what sumFromStart draws.
const meanBars = base.createBarPlot({ x: "country", y: { field: "sales", aggregate: "mean" } });
const sumBars = meanBars.encodeY({ field: "sales", aggregate: "sum" });
const sumFromStart = base.createBarPlot({ x: "country", y: { field: "sales", aggregate: "sum" } });

// A two-column legend cannot become a gradient: remove it, encode, create the new one.
const points = base
  .createScatterPlot({ x: "sales", y: "growth", color: "segment" })
  .editLegend({ columns: 2 });
let recolored;
try {
  recolored = points.encodeColor({ field: "growth", fieldType: "quantitative" });
} catch (error) {
  if (getErrorDetails(error)?.reason !== "legend-not-kept") throw error;
  recolored = points
    .removeLegend()
    .encodeColor({ field: "growth", fieldType: "quantitative" })
    .createLegend({ channels: ["color"], count: 4 });
}
```

Basic still has no public `editScale`, focused scale editors, or legend editors.
Scale-type transitions require Full, or a new scale ID in Basic. Saving a Basic
program preserves its internal actions; restoring it returns the existing
editable Full program. See [Saved programs](../data-updates.md#save-and-restore-snapshots).

## Choose appearance with conditions

`encodeColor`, `encodeStroke`, `encodeSize`, `encodeShape`, `encodeOpacity`,
`encodeStrokeWidth`, `encodeStrokeDash`, `encodeAngle`, the position encoders,
`encodeText`, `encodeDx`, `encodeDy`, and `encodePointRadius`/`encodeRadius` accept ordered
`conditions` and a required `otherwise`. Each branch contains the corresponding
encoder's usual payload without `target`. The first true predicate wins; opacity
`0` remains fully transparent. Every branch is validated, including inactive ones.

<!-- snippet-context:start -->

> **Runnable complete example.** The displayed program imports chart and supplies its inline data and parameter.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const initial = chart().createCanvas({ width: 360, height: 240, margin: 40 })
  .createData({ values: [{ x: 1, y: 2 }, { x: 2, y: 4 }, { x: 3, y: 3 }] })
  .createParameter({ id: "minimum", value: 2 })
  .createScatterPlot({ id: "points", x: "x", y: "y", guides: false })
  .encodeOpacity({
    conditions: [{
      when: { version: 2, registry: "standard@1", root: {
        type: "binary", op: "gte",
        left: { type: "field", name: "x" },
        right: { type: "parameter", id: "minimum" }
      } },
      value: { value: 1 }
    }],
    otherwise: { value: 0 }
  });
const updated = initial.editParameter({ target: "minimum", value: 3 });
```

A predicate is a boolean expression or an explicit `{ selection: "selectionId" }`
created with `selectMarks`. Parameter and selection edits refresh the affected
marks and their dependent output. A selection cannot depend on the same
conditional output that reads it. Referenced parameters, selections, and branch
scales stay live until the encoding is replaced or removed.

Field branches contribute their complete final-item populations to automatic
scale domains. Conditions select values without filtering the input population. Use a
[parameterized data filter](data/filtering.md#filter-with-a-parameter) to change statistical input.
Categorical color, stroke, shape and dash domains retain their source appearance
order, including when aggregation changes the order of the displayed items.
Appearance on paths and aggregate marks requires one branch value and one predicate result per
final item; provide the existing grouping or aggregate when needed. Branches
cannot introduce different grouping, stacking, or layout policies.

Position conditions preserve the existing row, vertex, category, or bin membership.
Each branch uses its own scale, subject to the existing coupled endpoint and
proportional Arc rules. Axes and grids require one unique branch binding.
Grouping, path order, stacking, and layout stay explicit ordinary authoring steps.

Text branches choose the usual field, value, or semantic source content and format.
Share labels retain the full source denominator. Independent Text offsets choose
finite pixel values or fields without a scale; removal restores the constant mark
style. Conditional point radius is measured in pixels and is separate from Polar
radial position. It uses the existing equal-area shape geometry and excludes size.
Use `removePointRadius` to restore the default glyph radius.

A legend can use a conditional channel when its field branches share one exact
field/type/scale binding. Different bindings are ambiguous: remove the affected
legend before assigning them, and use a unique binding before creating a legend.
Constants do not create legend entries. Existing empty-domain rules apply,
including explicit `emptyDomain: "preserve"`; there is no implicit domain fallback.

Replace a conditional with the same encoder, or use `removeEncoding` to remove
it (use `removePointRadius` for pixel radius). Full and Basic support conditional
authoring on their existing methods; editing parameters or selections
after authoring uses Full, including a restored Basic program.

## Choose a family

<div class="docs-entry-grid docs-entry-grid--two">
  <a href="{{ '/api/position-encodings/' | relative_url }}"><strong>Position</strong><span>x/y, ranges, offsets, Polar theta/radius, rules, and Parallel dimensions.</span></a>
  <a href="{{ '/api/series-encodings/' | relative_url }}"><strong>Series</strong><span>Color, stroke dash, grouping, stroke width, and explicit path order.</span></a>
  <a href="{{ '/api/appearance/' | relative_url }}"><strong>Appearance</strong><span>Point size, shape, opacity, radius, and constant mark style.</span></a>
  <a href="{{ '/api/marks/text/' | relative_url }}"><strong>Text</strong><span>Field-driven or constant annotation content and formatting.</span></a>
  <a href="{{ '/api/scales/' | relative_url }}"><strong>Scales</strong><span>Domains, ranges, types, palettes, missing values, and precedence.</span></a>
  <a href="{{ '/reference/actions/encodings/' | relative_url }}"><strong>Exact action contracts</strong><span>Complete generated signatures, options, defaults, and errors.</span></a>
</div>

## Supported mark/channel matrix

<!-- action-capabilities:summary:start -->

The tables below are generated from the same reviewed capability registry used by the focused API pages.

### Position channels

| Action | Supported marks | Field types | Important modes |
| --- | --- | --- | --- |
| `encodeX` | point, line, area, bar, rect, rule, tick, text | point/line/area/bar/rect/rule/tick/text: quantitative, temporal, ordinal, nominal | field; rule, area, rect, and independent text also accept datum; bar accepts aggregate or bin |
| `encodeY` | point, line, area, bar, rect, rule, tick, text | point/line/area/bar/rect/rule/tick/text: quantitative, temporal, ordinal, nominal | field; rule, area, rect, and independent text also accept datum; bar accepts aggregate, count or bin |
| `encodeX2` / `encodeY2` | area, ranged bar, rect, rule | area/ranged bar/rect/rule: matching primary | secondary field; rule, area, and rect also accept datum |
| `encodeTheta` | point, line, arc | point/line: quantitative, temporal, ordinal, nominal; arc: quantitative, ordinal, nominal | arc maps direct quantitative values, category counts, or category-weighted sums to proportional sectors |
| `encodeR` | point, line, arc | point/line/arc: quantitative | radial position; arc combines it with a categorical theta band |
| `encodeParallelCoordinates` | line | line: quantitative, ordinal | atomic ordered dimensions; one namespaced scale and axis per dimension |
| `encodeDx` / `encodeDy` | text | text: quantitative | independent Text only; finite field or constant logical-pixel offsets, no scale or guide; field offsets establish row grain |

### Color channels

| Mode | Supported marks | Field types | Important options |
| --- | --- | --- | --- |
| Categorical | point, line, area, bar, rect, arc, text | point/line/area/bar/rect/arc/text: nominal, ordinal | bar/area layout; arc overlay; palette and ordinal scale; explicit-domain row-owned Cartesian line color supports unknown paint |
| Continuous | point, aggregate bar, rect, text, area, tick | point/rect/text/tick: quantitative, temporal; aggregate bar/area: quantitative | sequential scale; aggregate required for a different bar measure; area requires one finite value per existing series; tick paints its centered segment and rejects simultaneous stroke |
| Discretized continuous | point, aggregate bar, rect, text, area, tick | point/aggregate bar/rect/text/area/tick: quantitative | quantize, quantile, or threshold scale; area requires one finite value per existing series; tick maps colors per row |

A field named with no `fieldType` takes the type its values have, as a
position field does: on a mark that draws one item per row (point, rect,
text, tick, geo) a numeric field is quantitative and gets a sequential scale,
and any other field is nominal. On a mark whose items gather rows into series
(bar, line, area, arc, trail) a color or stroke field names those series, so it
is nominal whatever its values. Size, opacity and stroke width read a text field
as nominal where they take one. State `fieldType` to choose otherwise.

### Independent stroke channel

| Mode | Supported marks | Field types | Scale and grain constraints |
| --- | --- | --- | --- |
| Constant | point, line, area, bar, rect, arc, rule, tick | point/line/area/bar/rect/arc/rule/tick: constant color or supported reset | Independent from fill/color; no scale; field-to-constant removes the stroke legend |
| Categorical | point, line, area, bar, rect, arc, rule, tick | point/line/area/bar/rect/arc/rule/tick: nominal, ordinal | ordinal scale; one unambiguous value per final item; Line/Area values must be constant within each series |
| Continuous | point, line, area, bar, rect, arc, rule, tick | point/line/area/bar/rect/arc/rule/tick: quantitative, temporal | sequential scale; no aggregate option; unknown fallback is row-owned Point only; series and final-item uniqueness still apply |
| Discretized continuous | point, line, area, bar, rect, arc, rule, tick | point/line/area/bar/rect/arc/rule/tick: quantitative | quantize, quantile, threshold; same final-item and series constraints |

### Other appearance channels

| Action | Marks | Field types | Scale family | Item grain and units |
| --- | --- | --- | --- | --- |
| `encodeSize` | point | quantitative, nominal, ordinal | linear, log, sqrt, pow, quantize, quantile, threshold; ordinal for categories | row-owned point; range values are areas; replaces a constant radius |
| `encodeShape` | point | nominal | ordinal | row-owned point; replaces a constant shape |
| `encodeOpacity` | point, line, area, rule, bar, rect | quantitative or constant | linear for field; none for constant | point/rule/rect item, complete Line/Area series, or final bar cell; values within one series/cell must agree |
| `encodeStrokeWidth` | line, rule | quantitative or constant | linear, log, sqrt, pow, symlog for field; none for constant | complete line series or rule item; width in logical pixels |
| `encodeStrokeDash` | line, rule | nominal or constant | ordinal for field; none for constant | complete line series or rule item; series values must agree |
| `encodeAngle` | point, tick | quantitative or constant | none | item; clockwise degrees; circles retain the angle as a visual no-op |
| `encodePointRadius` / `encodeRadius` | point | constant | none | glyph radius in logical pixels; independent from Polar position r |
| `encodeBarWidth` | bar | constant band fraction, pixels, or UTC calendar interval | parent category band, temporal interval, or quantitative slot | aggregate or ranged bar; histogram bins own their width |

### Selection and guides

| Action | Supported marks | Grain | Result |
| --- | --- | --- | --- |
| `selectMarks` / `highlightMarks` | point, bar, line, area, rect, arc, rule, tick | item; stacked bars also support stack | selection intent and mark-specific durable emphasis |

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

| Axis family | Create | Edit | Editable components |
| --- | --- | --- | --- |
| Cartesian complete axis | `createXAxis` / `createYAxis` / `createAxes` | `editXAxis` / `editYAxis` | line, ticks, labels, ticksAndLabels, title, position |
| Polar complete axis | `createThetaAxis` / `createRadialAxis` / `createAxes` | `editThetaAxis` / `editRadialAxis` | line, ticks, labels, ticksAndLabels, title, radial angle and radial title position |
| Parallel dimension axes | `createAxes` / `createParallelAxes` / `createParallelAxis` | `editParallelAxis` / `removeParallelAxis` / `removeParallelAxes` | line, ticks, labels, title from each stored dimension |

<!-- action-capabilities:summary:end -->

## Fixed or variable appearance

Use the same action for either a constant `value` or a data `field`. These are
mutually exclusive. Constants have no scale or legend; field mappings use the
existing scale options and final-item grain constraints. Switching to a constant
removes that channel's legend participation, preserving other guides and styles.
Switching back to a field removes its constant override. Color supports point,
line, bar, area, arc, rect and text; size supports point marks.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```js
import { chart } from "ggaction";
const data = [{ x: 1, y: 2, group: "A" }, { x: 2, y: 4, group: "B" }];
const fixed = chart().createCanvas().createData({ values: data })
  .createScatterPlot({ x: "x", y: "y", guides: false })
  .encodeColor({ value: "#4c78a8" })
  .encodeSize({ value: 64 }) // Equal graphical area, in square pixels.
  .encodeOpacity({ value: 0.7 });
const variable = fixed.encodeColor({ field: "group" })
  .encodeSize({ field: "y", scale: { range: [20, 240] } })
  .encodeOpacity({ field: "y", scale: { range: [0.25, 1] } });
```

`encodeStroke` likewise accepts constant colors or field mappings. Field-driven
Line/Area appearance must still be unambiguous within each series; fixed values
work without requiring a suitable field. `encodeRadius` remains a direct radius
assignment; said after an active size mapping it replaces that mapping and its
legend. Use `encodeSize({ value })` to state a constant area instead.


For an aggregate bar with no existing group or layout, coloring the same
nominal/ordinal field used on the category axis preserves bar positions, widths,
and heights. This applies to both vertical and horizontal bars. A different color
field retains the default grouped layout. Explicit or previously stored layouts
and independent series groups take precedence.

## Direction

`encodeAngle` rotates point and Tick glyphs with finite direct degrees. It
accepts either one constant `value` or one quantitative `field`; it does not
create a scale or legend. `0` points up and positive values rotate clockwise.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It refers to `target: "ticks"`.

<!-- snippet-context:end -->

```javascript
const directional = chart()
  .createCanvas({ width: 640, height: 360 })
  .createData({ values: directions })
  .createTickMark({ id: "ticks", length: 14 })
  .encodeX({ target: "ticks", field: "x" })
  .encodeY({ target: "ticks", field: "y" })
  .encodeAngle({ target: "ticks", field: "direction" });
```

Calling `encodeAngle` again replaces the complete constant/field assignment.
Use `removeEncoding({ target: "ticks", channel: "angle" })` to restore the
unrotated vertical baseline. Tick length and point area remain unchanged.

## Atomic relationships

Some relationships require several channels to change together. Prefer their
atomic action unless you intentionally need the lower-level steps.

| Relationship | Shortest action | What changes together | Complete example |
| --- | --- | --- | --- |
| One mark, several encodings | `encodeChannels({ target: "points", channels: { x: { field: "b" }, y: { field: "a" } } })` | The final channel set, shared scales, marks, dependent labels, and legends | [Encoding action reference](../reference/actions/encodings.md#encodechannels) |
| Histogram | `encodeHistogram({ field: "value" })` | Bin x, count y, stack policy, and both scales | [Histogram recipe](../recipes/histogram.md) |
| Density | `encodeDensity({ field: "value" })` | Immutable density data, value/density positions, grouping, and area paths | [Density tutorial](../tutorials/density-area.md) |
| Horizon | `encodeHorizon({ x: "time", y: "value" })` | Signed bands, folded positions, color, and source-facing x guide | [Horizon recipe](../recipes/horizon.md) |
| Parallel coordinates | `encodeParallelCoordinates({ dimensions: ["a", "b"] })` | Ordered local scales, row paths, and dimension axes | [Parallel recipe](../recipes/parallel-coordinates.md) |

`encodeChannels` is the Full-only advanced action for a final-state change on
one explicit mark. Its `channels` object accepts x/y and secondary positions,
Polar theta/r, offsets, grouping and path order, appearance, angle, and text.
Each nested payload is the corresponding focused action payload without
`target` or `coordinate`. Use `scale.id` inside a payload to share a named
scale. The request is atomic: one invalid field or incompatible shared-scale
definition leaves the earlier program unchanged, and omitted channels remain
unchanged. A Cartesian axis rebound across categorical and continuous scale
families keeps its style and title while its coupled default ticks and labels
switch to final-domain values or count mode. An incompatible explicit guide or
grid rejects the whole request without changing the earlier program.

### Atomic density {#atomic-density}

`encodeDensity` derives immutable kernel-density rows and authors the value and
density positions together. It infers a Gaussian kernel, automatic bandwidth
and extent, 100 samples, and vertical density placement. `groupBy`, `kernel`,
`normalization`, categorical placement, side, two-value split, and a per-series
placement (`placement.series`) remain available through its exact action contract.
`steps` is at most 10,000, the complete grouped output is at most 10,000 rows,
and density work is limited to 10,000,000 source-row/sample units.

### Atomic Horizon {#atomic-horizon}

`encodeHorizon` derives signed bands around an inferred or explicit baseline.
It accepts existing compatible x/y encodings or explicit `x` and `y`, then
owns the folded y/y2 positions and positive/negative palettes as one action.
Horizon charts intentionally keep only the source-facing x guide.

An explicit color legend shows the original measure and band intervals.
Different independent extents use relative band labels. `editHorizon` refreshes
inferred labels while retaining authored titles and label maps.
`bands` is at most 10,000 and the complete run-by-band output is limited to
10,000 rows; unrepresentable signed deviations or fold extents are rejected.

`editDensity` and `editHorizon` create immutable derived-data revisions and
rematerialize their connected scales, paths, and guides. Density edits can
also replace `source`, `field`, or `groupBy`; `groupBy: false` removes grouping
while retaining output field names, density channel, coordinate, and position
scale IDs. The exact option and error contracts live in the
[Encoding Action Reference](../reference/actions/encodings.md).

## Removing an encoding

Use `removeEncoding({ channel, target? })` to remove one active assignment
without deleting its named scale, source dataset, or coordinate:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `encodedPoints` from that setup.

<!-- snippet-context:end -->

```javascript
const plainPoints = encodedPoints
  .removeEncoding({ channel: "size" })
  .removeEncoding({ channel: "color" });
```

The closed channel list is `x`, `y`, `x2`, `y2`, `xOffset`, `yOffset`,
`theta`, `radius`, `color`, `stroke`, `strokeDash`, `strokeWidth`, `size`, `shape`,
`angle`, `group`, `opacity`, and `text`. Primary x/y removal also clears its same-mark
secondary endpoint and offset. Grouped-bar color removal clears its generated
offset, and matching legends, axes, or grids are removed only when they no
longer have a valid consumer.
Removing `color` from a mark coloured by a constant (`encodeColor({ value })`)
draws it in its default colour again.

The action rebuilds complete marks from an empty concrete baseline. An
incomplete mark remains empty and can be completed later by the ordinary
encoding action using the retained scale. If a stored selection directly reads
the removed semantic channel, removal fails before changing state; compatible
highlights are replayed on the rebuilt items. The error has reason
`selection-reference` and names `removeMarkSelection` in `use`. Use `removePathOrder()` for path
topology and the Parallel aggregate action for ordered dimensions.

Removing a channel the mark does not encode returns the program unchanged, so
the call is safe to append without checking first; an unknown `target` is
still an error. `channel: "radius"` also removes a point's constant radius
when no mark encodes a Polar radius. A `group` that an active series layout
reads is not removed: the error has reason `series-layout` and tells you to
call `layoutSeries({ target, mode: "overlay" })` first.

A position that a drawn mark needs is never removed, in any coordinate system:
without it the mark would draw nothing. Removing the y of a scatter plot, the
theta of a pie, the radius of a polar scatter, the y2 of an area or the offset
of grouped bars fails before changing state with reason `position-required`.
The message and `use` name the call that replaces the position instead:
`editPlot` for a plot, the channel's encoder for a mark built from encoders,
`encodeHistogram`, `editDensity` or `editHorizon` for a derived position, and
`layoutSeries({ target, mode: "stack" })` for an offset. To take the whole mark
away, use `removeMark`. A mark that is not drawn yet, or one that still draws
without the position (a rule keeps its x), loses it as before.

Calling a field encoder again without `field` keeps the field it already
encodes: `encodeColor({ palette: "set2" })` recolors the same field, and the
same holds for `encodeStroke`, `encodeSize`, `encodeShape`, `encodeOpacity`,
`encodeStrokeWidth`, `encodeStrokeDash`, `encodeAngle`, `encodeText` and
`encodeGroup`. Calling `encodeDensity` or `encodeHorizon` again on a mark that
already draws one revises it like `editDensity` or `editHorizon`.

## Shared inference and ordering

- `target` uses the current compatible mark, then one unique compatible mark.
- A missing Cartesian, Polar, or Parallel coordinate is created only when the
  channel family determines it unambiguously.
- Scale IDs default to the channel name; explicit IDs create independent
  resources.
- Position calls may arrive before or after a compatible mark. Incomplete
  semantic state remains invisible until the required relationship is complete.
- Layered marks reuse compatible position encodings when omitted instead of
  requiring duplicate x/y calls.
- Ambiguity produces an error instead of selecting the first resource.

## Errors and limitations

Unsupported mark/channel/field combinations fail before partial state is
authored. Removing a missing channel, an ambiguous owner, or a channel directly
referenced by a stored selection also fails atomically. Use the generated compatibility matrix above, then open the focused
family page for inference and ordering rules. If a valid action still selects
nothing, see [Troubleshooting](../troubleshooting.md#a-target-cannot-be-inferred).

## Explicit grouping and time inputs

`createRegression`, `encodeDensity` and `encodeHorizon` accept `groupBy: false`
for a JSON-safe ungrouped result. Regression omission infers one color/shape
field; Density omission stays ungrouped; Horizon omission infers stored group.
Their editors preserve omitted grouping, reject explicit undefined and clear it
with false. `"auto"` remains a literal field name.

Temporal bindings accept `temporalUnit: "auto" | "year" | "timestamp"`; see
[temporal inputs](./position/temporal.md#explicit-input-units). The option changes
input interpretation without modifying raw rows or the existing mean Bar and
nominal numeric color defaults.

## Calendar interval bar widths

After a temporal bar facade, use `.encodeBarWidth({ interval: { unit: "year", insetStart: 1 } })` to fill each UTC calendar year with a one-pixel gap at its beginning. This contextual fragment requires an existing ungrouped aggregate bar, UTC interval-start category values, and an explicit temporal domain covering every interval end. It preserves leap-year and varying-month spans without modifying source data. `unit` accepts year, quarter, month, day, hour, minute or second; optional `insetStart` and `insetEnd` are non-negative logical pixels and default to zero. Insets follow calendar edge identity when the scale reverses. Interval, band and pixel modes are mutually exclusive. This mode rejects grouped, ranged, numeric-center and histogram bars, mixed interval/centered temporal Bar consumers, non-boundary category values and insets leaving no positive width.

## Related

[Position Encodings](./position-encodings.md) ·
[Series Encodings](./series-encodings.md) ·
[Appearance](./appearance.md) · [Scale Options](./scales.md)
