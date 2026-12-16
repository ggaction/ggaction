---
layout: default
title: Marks
---

# Marks

{% include chart-example.html id="scatterplot" lead=true %}

Marks are what a chart draws for its data: points, bars, lines, areas, text, and more. Create a mark first, then connect it
to data through position, grouping, and appearance encodings. The first mark of
each type infers its ID and current dataset when those choices are unambiguous.

## Clip one layer to its plot

Point, Line, Area, Bar, Rect, Rule, Text and Tick create/edit actions accept
`clip: true`. It hides only the part of that mark outside its Cartesian plot.
Raw data, coordinates, scales and glyph sizes remain unchanged; axes, legends
and other layers keep their own placement. Omission preserves an edit's current
setting, and `clip: false` disables it. Polar/Parallel clipping is unsupported.

This complete module first creates a scatterplot, then refines its existing mark:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const program = chart()
  .createCanvas({ width: 480, height: 320, margin: 60 })
  .createData({ values: [{ x: -1, y: 3 }, { x: 2, y: 7 }] })
  .createScatterPlot({ x: { field: "x", scale: { domain: [0, 10] } }, y: "y" })
  .editPointMark({ clip: true });
```

You may also set `point: { clip: true }` in `createScatterPlot`.
Other Cartesian facades forward their declared nested mark styles in the same way.
A source mark's clip is not automatically inherited by attached text labels.
See the [mark action reference](../reference/actions/marks.md) for exact signatures.

## Choose a mark family

<div class="docs-entry-grid docs-entry-grid--two">
  <a href="./point/">
    <strong>Point marks</strong>
    <span>Scatterplots, symbols, field-driven shape, size, and opacity.</span>
  </a>
  <a href="./line-area/">
    <strong>Line and area marks</strong>
    <span>Ordered paths, grouped series, ranged areas, and density geometry.</span>
  </a>
  <a href="./bar/">
    <strong>Bar marks</strong>
    <span>Histograms, aggregate bars, grouped layouts, and observed intervals.</span>
  </a>
  <a href="./rule/">
    <strong>Rule marks</strong>
    <span>Full-span references, bounded intervals, and diagonal endpoints.</span>
  </a>
  <a href="#tick-marks">
    <strong>Tick marks</strong>
    <span>Centered fixed-length glyphs for directional and rug-like displays.</span>
  </a>
  <a href="./text/">
    <strong>Text marks</strong>
    <span>Data labels and annotations attached to points, bars, or rules.</span>
  </a>
  <a href="./rect/">
    <strong>Rect marks</strong>
    <span>Discrete heatmap cells and explicit two-dimensional ranges.</span>
  </a>
  <a href="./line-area/#arc-marks">
    <strong>Arc marks</strong>
    <span>Donuts, rose overlays, and radial bars with Polar positions.</span>
  </a>
</div>

## At a glance

| Family | Create | Edit | Initial graphic |
| --- | --- | --- | --- |
| Point | `createPointMark` | `editPointMark`, `jitterPoints`, `removeJitter` | Point collection |
| Line | `createLineMark` | `editLineMark` | Path collection |
| Area | `createAreaMark` | `editAreaMark` | Closed path collection |
| Arc | `createArcMark` | `editArcMark` | Closed sector path collection |
| Bar | `createBarMark` | `editBarMark` | Rect collection |
| Reference line / band | `createReferenceLine` / `createReferenceBand` | Rule/Rect and position encodings | Line/Rect collection |
| Rule | `createRuleMark` | Encoding actions | Line collection |
| Tick | `createTickMark` | `editTickMark` | Centered line collection |
| Text | `createTextMark` | `editTextMark`, `layoutLabels`, `removeLabelLayout`, `removeMarkLabels` | Text collection |
| Rect | `createRectMark` | `editRectMark` | Rect collection |
| Image | `createImageMark` | `editImageMark` | One image item |

Point, Bar, Rect, Tick, Rule, and row-backed Text marks accept
`missing: "skip" | "error"` in their create and edit actions (`"drop"` is the
same word as `"skip"`). `"skip"` removes a row with a `null` or absent value in
a field-backed active encoding from every scale domain and concrete item
calculation for the mark, so its selections, labels, and inspection counts use
the same eligible set; `inspectProgram` reports a `missing-skipped` finding
naming the mark, the count and the fields. `"error"` rejects the first such
row, and a mark action that states no policy keeps that strict default. A plot
action (`createScatterPlot`, `createBarPlot`, `createHeatmap`, `createLinePlot`
and the statistical plots) that states no policy states `"skip"` for its mark
when its rows miss a value of a field it maps, so a plot draws what it can;
over complete rows it stores no policy, as before. A field read through a scale
with `unknown` keeps its rows: the fallback draws them. Line and Area take
`"skip" | "break" | "error"`; a path leaves the row out and breaks there, so
`"skip"` is stored as `"break"`, and `createLinePlot({ missing })` says the
same as `line.missing`. Arc missing values must be handled by the data or
aggregate policy.

Use `removeMark({ target? })` to remove one complete stable mark owner. It also
removes generated composite children, unreferenced generated datasets, owned
legends, and selection/highlight state. Source data and resources shared by
another mark remain:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `layeredProgram` from that setup. It refers to `target: "points"`.

<!-- snippet-context:end -->

```javascript
const barsOnly = layeredProgram.removeMark({ target: "points" });
```

Generated children such as regression lines cannot be removed directly;
select their stable owner instead.

Each chart note has the remover named after its create action:
`removeReferenceLine`, `removeReferenceBand`, `removeStatisticalReference`
and `removeAnnotation`, each `({ target? })`. Each removes one note of its kind
through `removeMark`; without `target` it removes the note made last, or the
only one. A chart without such a note, or a `target` of another kind, is
returned unchanged.

Creation establishes semantic ownership but may leave an empty collection.
Concrete graphics appear when the required encodings make the mark renderable.
Later Canvas, scale, grouping, or appearance edits explicitly rematerialize
those graphics.

## Image marks

`createImageMark({ id?, image?, viewport?, fit?, align?, opacity?, alt?, clip?, shadow? })`
places one stored [image resource](rendering.md#embedded-images) as one selectable item
(Full only). `image` may be omitted when exactly one image resource exists. `viewport`
defaults to `"auto"` (the current plot); an explicit `{x, y, width, height}` uses plot-local
logical pixels. `fit` is `"contain"` (default), `"cover"` or `"fill"`; `align` is `[x, y]` in
`[0, 1]`, default `[0.5, 0.5]`; `opacity` defaults to 1 and `alt` to `""`. The viewport always
clips; `clip` adds a rectangle or path clip, and `false` removes it. Image marks take no data,
field encodings or scales, and highlighting supports opacity only. `editImageMark` preserves
omitted options; `viewport: "auto"` restores plot-following placement. `removeMark` keeps the
shared image resource. See the [image example](../tutorials/image-assets.md).

## Shared inference

- `data` defaults to the current dataset.
- The first omitted mark ID uses the semantic role: `"point"`, `"line"`,
  `"area"`, `"arc"`, `"bar"`, `"rect"`, `"rule"`, `"tick"`, `"text"`, or `"image"`.
- A second mark of the same type requires an explicit ID.
- A newly layered mark can inherit compatible data, coordinate, x, and y
  encodings from the current layer, or one unique source on the current dataset.
- A grain-preserving aggregate is inherited when both mark recipes support the
  same result. For example, a line added after mean bars inherits that mean.
- Bin, stack, offset, and appearance policies are not copied into a mark recipe
  that does not support the same final item grain.
- Only field-based positions compatible with the new mark and existing scale
  type are inherited. Incompatible channels remain unencoded.
- Passing `data` explicitly starts independent mark assembly and disables
  layered position inheritance.

## Tick marks

`createTickMark({ id?, data?, missing?, length?, stroke?, strokeWidth?, opacity?, lineCap?, lineJoin?, miterLimit? } = {})`
creates a Tick, and
`editTickMark({ target?, length?, stroke?, strokeWidth?, opacity?, lineCap?, lineJoin?, miterLimit? })`
updates it.

`createTickMark` creates a centered fixed-length line glyph for every source
row after both x and y encodings are complete:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `cars` from that setup. It refers to `target: "ticks"`.

<!-- snippet-context:end -->

```javascript
const rug = chart()
  .createCanvas({ width: 800, height: 240 })
  .createData({
    id: "cars",
    values: cars.map(car => ({ ...car, Baseline: 0 }))
  })
  .createTickMark({
    id: "ticks",
    length: 14,
    stroke: "#2563eb",
    strokeWidth: 1.5,
    opacity: 0.3
  })
  .encodeX({ target: "ticks", field: "Horsepower" })
  .encodeY({ target: "ticks", field: "Baseline" });
```

The default length is `14`, stroke width is `2`, opacity is `1`, and stroke
uses the theme mark color. `editTickMark` partially edits those values.
Tick cap/join/miter options follow the shared
[Mark Style](./appearance/mark-style.md#stroke-caps-joins-and-rounded-rectangles)
contract.
Incomplete x or y is retained semantically without fabricated geometry.
Fixed-y rug plots use an explicit y field; x-only plot-edge placement is not
inferred.

Add a direct constant or quantitative-field direction with `encodeAngle`.
Zero degrees is vertical/up and positive values rotate clockwise; Tick length
and center remain fixed. `removeEncoding({ channel: "angle" })` restores the
unrotated baseline.

Point, Bar, and Rect creation and editing accept `stroke: false` to disable the
outline and set its width to zero. Scatter `point.stroke` and Bar/Histogram
`bar.stroke` pass this option through to their mark owners. Restoring a color
with the corresponding edit action enables an outline again.

## Related

[Encodings](./encodings.md) · [Statistical layers](./regression.md) ·
[Complete action reference](../reference/actions.md)
