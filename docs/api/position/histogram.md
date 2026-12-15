---
layout: default
title: Histogram Positions
---

# Histogram Positions

Place histogram bars: bin a quantitative field on one axis and count or sum rows on the other.

{% include chart-example.html id="histogram" lead=true %}

## At a glance

| Action | Shortest call | Required state | Result |
| --- | --- | --- | --- |
| `encodeHistogram` | `encodeHistogram({ field: "value" })` | bar mark | Atomic binned x and count/stack y |
| binned `encodeX` | `encodeX({ field: "value", bin: {} })` | bar mark | Bins and x scale |
| count `encodeY` | `encodeY()` | binned bar x | Count y scale and concrete rects |
| binned `encodeY` | `encodeY({ field: "value", bin: {} })` | bar mark | Bins and y scale (horizontal) |
| count `encodeX` | `encodeX({ aggregate: "count" })` | binned bar y | Count x scale and concrete rects |

Prefer the atomic action for ordinary chart authoring:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program.encodeHistogram({ field: "Displacement", maxBins: 10 });
```

It calls the wrapped x and y actions below without duplicating their inference
or validation.

A bar is binned along one position. `encodeHistogram({ field, orientation: "horizontal" })`
bins along y and counts along x; it calls `encodeY` before `encodeX`. Every option below
applies to the binned position whichever channel it is, and the count position takes the
other channel's options. The horizontal chart is the vertical one with x and y traded:
the same bins, counts, stacks, weights, filters, facets, labels, and selections, with the
bin boundaries on the y axis. `xScale` and `yScale` keep naming their channels. Grouped
series share each bin in series order, from top to bottom as grouped horizontal bars do.

Pass a statistical weight when rows represent repeated observations or have
unequal reliability:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program.encodeHistogram({
  field: "Displacement",
  weight: { field: "frequency", kind: "frequency" }
});
```

The weighted mass drives bin heights, stacks, the y scale, value/share labels,
and selection membership. Zero-weight rows are validated but do not extend the
automatic x domain or become members. `kind: "reliability"` accepts any finite
non-negative weight; `kind: "frequency"` requires safe integers.

Calling `encodeHistogram` again on a mark that already draws a histogram changes
only what the call states. The field may be left out, and the orientation, the
weight, the stack and the kind of bins stay as they were: `encodeHistogram({ maxBins: 6 })` rebins
the same weighted field. Stating one of `maxBins`, `binStep` or `binBoundaries`
replaces the other two, and `weight: undefined` removes the weight. A histogram
plot records the same change, so a later `editPlot` draws the same bins.

Stating the other `orientation` turns the histogram that is already drawn,
with or without `field`: `encodeHistogram({ orientation: "horizontal" })` on a
vertical histogram gives the same bins and counts on the other axes, exactly as
`editPlot({ orientation: "horizontal" })` does for a `createHistogram` plot.
The field, the kind of bins, the weight, the stack, the colour and its scale
stay, the scales and the guides move with their axes, and a scale given for the
measured field (such as an `xScale` domain) goes to the other axis with the
field. Other options in the same call apply to the turned histogram. A
histogram built from `createBarMark` and `encodeHistogram` is turned by
`editPlot({ target, orientation })` as well, and so are bars binned along one
position and measured by another field's statistic. On the Basic entry, which has no
`editPlot`, the turn is refused with reason `orientation-turn`.

## Binned bar `encodeX(options)` or `encodeY(options)`

| Option | Type | Default |
| --- | --- | --- |
| `field` | non-empty string | required |
| `target` | bar mark ID | current mark |
| `fieldType` | `"quantitative"` | `"quantitative"` |
| `coordinate` | coordinate ID | layer coordinate, then `"main"` |
| `bin.maxBins` | positive integer | `10` |
| `bin.step` | positive finite number | mutually exclusive |
| `bin.boundaries` | 2–10,001 increasing finite numbers | mutually exclusive |
| `scale.id` | scale ID | the channel, `"x"` or `"y"` |
| `scale.type` | `"linear"` | `"linear"` |
| `scale.domain` | `"auto"` or two ascending finite numbers | `"auto"` |
| `scale.range` | `"auto"` or two finite numbers | `"auto"` |
| `scale.nice` | boolean | `true` |
| `scale.zero` | boolean | `false` |
| `weight` | `{ field, kind: "frequency" | "reliability" }` | unweighted |

Automatic nice bins use `1, 2, 3, 5 × 10ⁿ` steps and never exceed `maxBins`.
Exact-step bins use zero as their grid anchor and expand an automatic domain
to step multiples. Explicit boundaries support irregular interval widths and
own the domain endpoints. All intervals are half-open except the final
interval, which includes its upper endpoint.
Every policy is limited to 10,000 generated bins.
The rect collection remains empty until the other position is encoded.

## Count/stack bar `encodeY(options?)` or `encodeX(options?)`

| Option | Type | Default |
| --- | --- | --- |
| `field` | binned field | inferred from the binned position |
| `target` | bar mark ID | current mark |
| `aggregate` | `"count"` | `"count"` |
| `stack` | `"zero"`, `"normalize"`, or `null` | `"zero"` |
| `scale.id` | scale ID | the channel, `"y"` or `"x"` |
| `scale.type` | `"linear"` | `"linear"` |
| `scale.domain` | `"auto"` or two finite numbers | `"auto"` |
| `scale.range` | `"auto"` or two finite numbers | `"auto"` |
| `scale.nice` | boolean | `true` |
| `scale.zero` | boolean | `true` |

The automatic count domain uses total bin counts for zero stack, individual series
counts for unstacked layouts, and `[0, 1]` for normalize. The action materializes
one concrete rectangle per non-empty bin; a later color encoding can split each
bin according to its layout.

## Bins with a separate measure

For a binned bar whose height is a measure rather than a count, supply a
quantitative Y field and its aggregate (or bin Y and aggregate X for horizontal bars,
which `editPlot({ orientation })` turns either way). Each rectangle spans the complete bin
interval; numeric bin centers do not become fixed-width bars. Empty bins leave
empty intervals. Mean, median, sum, min, max and the other native aggregate
operations use the same per-bin, per-series samples as the measure domain and
mark labels. Non-count bins do not accept statistical weights.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const binned = chart()
  .createCanvas({ width: 600, height: 450, margin: 90 })
  .createData({ values: [
    { X: 1, Y: 2, Group: "A" }, { X: 2, Y: 6, Group: "A" },
    { X: 1, Y: 10, Group: "B" }, { X: 8, Y: 5, Group: "A" }
  ] })
  .createBarPlot({
    x: { field: "X", bin: { boundaries: [0, 5, 10] } },
    y: { field: "Y", aggregate: "mean" },
    color: { field: "Group", layout: "overlay" },
    guides: false
  });
const stacked = binned.layoutSeries({ mode: "stack" });
const normalized = binned.layoutSeries({ mode: "fill" });
const dodged = binned.layoutSeries({ mode: "group" });
```

Non-count bins default to overlay. Stack adds the group aggregates; fill divides
each aggregate by their sum within the bin. Stacked group means therefore do
not represent the pooled mean. Dodge subdivides each bin by series; the other
layouts retain its full width.

## Errors and limitations

Count fields must match the binned field; explicit non-count measures may differ.
A bar is binned along one position: binning both, or binning opposite a categorical
position, is rejected. Lines are binned along x only. `maxBins`, `binStep`, and
`binBoundaries` are mutually exclusive. Step-aligned explicit domains must
contain the data and use zero-anchored step multiples. Explicit boundaries
must contain the complete data extent; a separate domain must match their
first and last values. Empty intervals remain meaningful but do not create
zero-height rectangles. Grouped histograms require categorical color with
`layout: "group"`; the color action creates the matching xOffset companion.

## Related

[Series encodings](../series-encodings.md) · [Scale options](../scales.md) ·
[Histogram tutorial](../../tutorials/histogram.md)
