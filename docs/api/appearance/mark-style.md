---
layout: default
title: Mark Style
---

# Mark Style

Give marks a stroke, a dash pattern, or a pattern or gradient fill. These options style every mark of a layer the same way, or follow a field.

{% include chart-example.html id="bar" lead=true %}

## Canonical stroke compatibility

<!-- action-capabilities:stroke:start -->

| Mode | Supported marks | Field types | Scale and grain constraints |
| --- | --- | --- | --- |
| Constant | point, line, area, bar, rect, arc, rule, tick | point/line/area/bar/rect/arc/rule/tick: constant color or supported reset | Independent from fill/color; no scale; field-to-constant removes the stroke legend |
| Categorical | point, line, area, bar, rect, arc, rule, tick | point/line/area/bar/rect/arc/rule/tick: nominal, ordinal | ordinal scale; one unambiguous value per final item; Line/Area values must be constant within each series |
| Continuous | point, line, area, bar, rect, arc, rule, tick | point/line/area/bar/rect/arc/rule/tick: quantitative, temporal | sequential scale; no aggregate option; unknown fallback is row-owned Point only; series and final-item uniqueness still apply |
| Discretized continuous | point, line, area, bar, rect, arc, rule, tick | point/line/area/bar/rect/arc/rule/tick: quantitative | quantize, quantile, threshold; same final-item and series constraints |

<!-- action-capabilities:stroke:end -->

## Pattern and gradient fills

{% include chart-example.html id="structured-paints" %}

Point, Rect, Bar, Area, Arc, and Text marks accept `FillPaint` in their create and
edit options. The same fill reaches their chart facades and attached labels.
A new fill replaces the complete previous paint; omitted edit options preserve it.

```ts
type PatternPaint = {
  type: "pattern";
  style?: "solid" | "diagonal" | "antidiagonal" | "horizontal"
    | "vertical" | "cross" | "dots";
  pitch?: number;
  strokeWidth?: number;
  phase?: readonly [number, number];
  foreground?: string;
  background?: string;
  coordinateSpace?: "plot" | "object";
};
type RadialGradientPaint = {
  type: "radial-gradient";
  center: { x: number; y: number };
  focal?: { x: number; y: number };
  radius: number;
  stops: readonly [GradientStop, GradientStop, ...GradientStop[]];
};
type GradientStop = { offset: number; color: string };
type FillPaint = string | LinearGradientPaint | PatternPaint | RadialGradientPaint;
```

Pattern defaults are `style:"solid"`, `pitch:8`, `strokeWidth:1`, `phase:[0,0]`,
`foreground:"#000000"`, `background:"transparent"`, and `coordinateSpace:"plot"`.
Pitch is positive; stroke width is non-negative. Dots use half the stroke width
as their radius. Phase wraps modulo pitch. Plot coordinates align neighboring
marks to the plot's top-left corner; object coordinates start at each glyph's
fill bounds. Geometry and frame edits recalculate these origins.

Radial center and focal coordinates lie between 0 and 1. Radius is positive,
and focal defaults to center and must lie inside or on the end circle. Stops
use nondecreasing offsets from 0 to 1; equal offsets create a hard edge. A radial
paint stretches with the glyph bounds: radius `.5` in a 220 × 140 rectangle
produces an ellipse with horizontal radius 110 and vertical radius 70.

Pattern colors and radial stops accept standard named colors, `transparent`,
hex colors, and comma-based `rgb()`, `rgba()`, `hsl()`, and `hsla()` values.
`currentColor`, CSS variables, and `none` are not accepted in these new paints.
Existing solid and linear-gradient color syntax is unchanged. Strokes remain
solid colors. Existing field-color precedence and replacement rules still apply.

Text uses the same stored paint bounds across outputs and retains its actual
letters, whitespace, multiline positions, and rotation. SVG text remains vector.
Canvas, PNG, and PDF text use a bounded paint texture through the native glyph;
PDF text may therefore contain an image texture. Pattern fills with mark opacity
below 1 use the existing isolated glyph path, so their background and foreground
receive opacity together; PDF can contain a glyph image in this case. Closed-shape radial fills retain
native PDF vector shading. PNG `pixelRatio` controls texture resolution as well
as output pixels. Excessively dense patterns or large cumulative texture work
fail before drawing under the shared output limits.

## Outlines and text halos

{% include chart-example.html id="mark-outlines" %}

Point, Bar, Rect, Area, Arc, and Text create/edit options accept
`outline: { color, width }`. White produces a halo. The outline follows the shape
or actual letters and is painted before the fill. Attached labels and annotations
accept the same Text option.

<!-- snippet-context:start -->

> **Runnable complete example.** Run this complete ES module with ggaction installed; the inline row supplies the position and label fields.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";
const program = chart()
  .createCanvas({ width: 320, height: 200, margin: 40 })
  .createData({ values: [{ x: 1, y: 2, label: "North" }] })
  .createTextMark({ outline: { color: "white", width: 8 }, fontSize: 24 })
  .encodeX({ field: "x" })
  .encodeY({ field: "y" })
  .encodeText({ field: "label" });
const withoutHalo = program.editTextMark({ outline: false });
```

Both color and width are required. Width is a finite non-negative number in logical
pixels; zero keeps the option but draws no edge. Colors use the pattern/radial color
syntax above. An outline object replaces the complete previous outline. Omitted edit
options preserve it; `false` removes it. Null and partial objects are errors.

An active outline controls the visible edge. Removing it restores any previously
authored or encoded stroke. Supplying both an active outline and an explicit stroke
color in one call is an error. `lineCap`, `lineJoin`, and `miterLimit` control the same
contour, including Text outlines. Temporary selection stroke highlights override
outlines until the highlight is removed. Automatic fill/shape legend samples follow
the mark outline.

Opacity applies once to the combined outline and fill. Canvas, PNG, and PDF may
isolate a partly transparent glyph as an image; opaque outlines and SVG Text retain
vector output. Text requires native `strokeText` support. Outline bounds participate
in spacing and Point packing, while selection still addresses the original data item.

## Stroke caps, joins, and rounded rectangles

Every strokable mark style accepts `lineCap`, `lineJoin`, and `miterLimit`:

| Option | Accepted values | Effective default |
| --- | --- | --- |
| `lineCap` | `"butt"`, `"round"`, or `"square"` | `"butt"` |
| `lineJoin` | `"miter"`, `"round"`, or `"bevel"` | `"miter"` |
| `miterLimit` | finite number greater than `0` | `10` |

Bar and Rect styles also accept a non-negative finite `cornerRadius`, which
defaults to `0`. The requested radius is measured in logical Canvas pixels and
is clamped separately for each item to half its smaller side:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const rounded = chart()
  .createCanvas({ width: 640, height: 360, margin: 50 })
  .createData({ values: rows })
  .createBarMark({
    cornerRadius: 8,
    stroke: "#0f172a",
    strokeWidth: 1.5,
    lineCap: "round",
    lineJoin: "round",
    miterLimit: 4
  })
  .encodeX({ field: "category", fieldType: "nominal" })
  .encodeY({ field: "value", aggregate: "sum" });
```

A positive global radius rounds all four corners. Override individual corners with
`cornerRadiusTopLeft`, `cornerRadiusTopRight`, `cornerRadiusBottomRight`, or
`cornerRadiusBottomLeft`. Each accepts a finite non-negative value and clamps to
half the smaller item side. Explicit zero keeps that corner square. For example,
`{ cornerRadius: 16, cornerRadiusTopRight: 0, cornerRadiusBottomLeft: 0 }`
rounds only the top-left and bottom-right corners. Unspecified corners use the
global radius or zero. Edits retain unspecified overrides; all effective radii
must be zero to restore square rectangles. Resizing, re-encoding, data and scale edits, selection highlights,
automatic legends, themes, and facet source replay preserve the requested
style and recalculate geometry. An explicit legend-block symbol color still
wins over the inherited source color.

Point, Line, Area, Arc, Rule, and Tick accept the three stroke-detail options.
Bar and Rect also accept the global and per-corner radius options. Text does not accept them, and `cornerRadius` is
rejected by every non-rectangular family. The same options pass through existing
high-level nested styles such as `point`, `line`, `area`, `arc`, `tick`, `bar`,
`rect`, `box`, `stem`, `errorBar`, `boundaries`, and reference styles.

Defaults are applied without adding omitted properties to serialized graphics.
Explicit values remain stored even while a stroke is disabled, so restoring the
stroke restores the authored cap, join, and miter limit.

## Stroke color and Line/Rule appearance

`encodeStroke({ value, target? })` assigns a required non-empty constant outline
color to a Point, Line, Area, Bar, Rect, Arc, Rule, or Tick. The field form maps
categorical, quantitative, or temporal data through an independent stroke scale:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program
  .encodeColor({ field: "group" })
  .encodeStroke({ field: "status" })
  .createLegend({ channels: ["color"] })
  .createLegend({ channels: ["stroke"] });
```

Line and Area strokes are resolved once per final series, so every contributing
row must have the same raw field value. Aggregate/histogram bars and Arc sectors
apply the same rule within each final cell or sector. Point, ranged Bar, Rect,
Rule, and Tick map final items directly. Text is not supported. Categorical,
sequential, quantize, quantile, and threshold stroke scales use the same color
mapping rules as fill while keeping a separate `stroke` scale by default.
`editStrokeScale({ target, ...patch })` requires the mark target and refreshes
its stroke legend and every compatible shared color/stroke consumer.

Calling `encodeStroke({ value })` removes the field binding and its stroke
legend; calling the field form removes the constant override. Neither mode
changes fill. Existing selections bound to stroke must be removed before this
replacement. Legend samples preserve the actual fill, stroke, and stroke width,
including an explicit width of `0`.

`encodeStrokeWidth({ value, target? })` supports point, bar, area, arc, tick, line, rule, and rect marks. It assigns a
non-negative finite logical Canvas width to the target mark, preserving its stroke color. An absent or disabled outline is enabled in black.
Constant stroke and width modes create no scale or legend.

`encodeStrokeWidth({ field, target?, fieldType?, scale? })` instead creates an
independent quantitative width scale for a line, rule, or rect. Rules receive one
width per source row. Lines receive one width per complete series, so all rows
in one series must contain the same field value. No implicit mean, sum, or
representative row is selected. The default concrete width range is `[1, 8]`.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program
  .encodeStrokeWidth({
    field: "weight",
    scale: { domain: [0, 100], range: [1, 8] }
  })
  .createLegend({ channels: ["strokeWidth"] });
```

Field values, domains, and ranges must be finite and non-negative. `value` and
`field` are mutually exclusive. `editScale` rematerializes both marks and an
active sampled stroke-width legend. Calling `{ value }` removes the field binding
and only its own width legend; calling `{ field }` clears the constant override.
Selections referring to the replaced channel must be removed first.

Lines also support `encodeOpacity({ field: "quality" })` with one value per series,
a default linear range of `[0.2, 1]`, and `createLegend({ channels: ["opacity"] })`.
Use `{ value: 0.5 }` to return to constant opacity. Constant mode rejects
`fieldType` and `scale`. Line field opacity has no missing-value fallback.
A scalar width or opacity given to `editLineMark` while the same field encoding
is active replaces that encoding, as the corresponding encoder's explicit value
assignment does.

Rules also reuse `encodeStrokeDash` in constant or nominal/ordinal-field mode and
`encodeOpacity` in constant or quantitative-field mode. Field modes produce
one concrete value per rule line; constant modes remain scale-free. Recalling
an owning action replaces that appearance assignment immutably.

`createRuleMark` and `editRuleMark` accept scalar stroke, strokeWidth, strokeDash
and opacity. Both delegate requested styles to these four encoding owners after
full validation. A scalar style said after an active field appearance replaces
it; an edit that states no style returns the program unchanged. Endpoints and statistical component ownership remain separate.

## `encodeBarWidth({ band?, pixels?, target? })`

This heading shows common options. For the full callable contract and all branches, see [`encodeBarWidth`](../../reference/actions/encodings.md#encodebarwidth) and the [exact declarations](../../reference/types.md).

Override the fraction of each resolved category band—or directional offset slot for group
layout—used by an aggregate or ranged bar and rematerialize its rectangles.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program.encodeBarWidth({ band: 0.72 });
```

| Option | Type | Default |
| --- | --- | --- |
| `band` | finite number greater than `0` and at most `1` | first assignment: `0.72` |
| `pixels` | positive finite logical Canvas pixels | none |
| `target` | bar mark ID, including an incomplete bar | current mark |

`band` and `pixels` are mutually exclusive. Before this action is called,
complete aggregate and ranged bars already use the same implicit `0.72` band
default. A first empty call stores that default; a later empty call retains the
current mode and value. Band widths respond to Canvas resizing; pixel widths
remain fixed in logical coordinates and do not change with PNG `pixelRatio`.
An explicit pixel width may be wider than its slot, allowing intentional overlap.

Before positions are complete, the action saves the width without creating items.
A later position assignment applies it to the completed aggregate or ranged bar.
Removing a required position clears items and retains the width for reauthoring.
Histogram bins do not accept category-slot width; completing a histogram with a
saved width fails. Group layout requires matching color and directional
offset semantics. Thickness is the category bandwidth times `band` for stack, fill,
overlay, diverging, and ranged bars, or offset bandwidth times `band` for
group. Each bar is centered in its slot; missing cells are omitted.

A deferred Box plot keeps its dedicated `createBoxPlot({ width })` option.
Its lower `encodeBarWidth` override requires the Box's range to be complete.

`band` is graphical layout rather than chart meaning, so it is not added to
`semanticSpec`. The action stores immutable materialization config and writes
fully concrete `x`, `y`, `width`, `height`, and `fill` values to `graphicSpec`.
Canvas geometry changes explicitly rematerialize the scales and rectangles.

## Blending each mark item

Point, Bar, Rect, Area, Arc, Text, Line, Rule, and Tick create/edit options accept
`blend: "normal" | "multiply" | "screen" | "difference"`. Create omission means
normal painting; edit omission preserves the mode. `blend: "normal"` restores it.
The option also reaches attached labels, annotations, reference marks, Lollipop
stems, and Dumbbell connectors through their existing style objects. Text plot
styles and Dot, Lollipop, Dumbbell, and ECDF labels accept it as well.

For each non-normal item, the renderer combines its fill and stroke or outline,
applies opacity once, and blends that source over earlier content. Normal restores
the existing ordinary paint behavior. A Line or Area path
is one item; a Text item keeps its actual letters and multiline layout. Other
items remain separate sources, so their drawing order matters. The mode survives
data changes, layout changes, highlights, composition, and save/load.

Canvas, SVG, PNG, and PDF support the same four modes. Canvas and native exports
use bounded glyph surfaces; PDF may embed those glyphs as images. SVG keeps vector
geometry and an isolated root. Native edge quantization can differ by one byte
from an ideal straight-alpha calculation. Basic accepts blend on its existing
Point, Bar, Rect, and Line creation methods.

A complete runnable example:

<!-- snippet-context:start -->

> **Runnable complete example.** Run this complete ES module with ggaction installed; the inline rows supply both position fields.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";
const program = chart()
  .createCanvas({ width: 320, height: 240, background: "#336699" })
  .createData({ values: [{ x: 1, y: 2 }, { x: 2, y: 3 }] })
  .createPointMark({ blend: "screen", fill: "red", opacity: .6 })
  .encodeX({ field: "x" })
  .encodeY({ field: "y" });
```

## Shadows

{% include chart-example.html id="mark-shadows" %}

{% include chart-example.html id="text-shadows" %}

Use `shadow` on Point, Bar, Rect, Area, Arc, Text, Line, Rule or Tick create/edit actions. The color is required;
`offsetX`, `offsetY` and `blurRadius` default to zero. A supplied object replaces the complete effect.
Offsets must be finite, and blur must be finite and non-negative. Remove it with `shadow: false`.

For an existing Bar layer named `bars`, use
`program.editBarMark({ target: "bars", shadow: { color: "rgba(30,60,90,.5)", offsetX: 8, offsetY: 6, blurRadius: 4 } })`.

Shadow alpha comes from the actual fill, stroke or outline. Overall opacity applies once to the combined glyph,
followed by clipping and blending. Source identity, row selection and hit geometry stay unchanged. Layout and
automatic legend samples include the effect. Labels and annotations use the same Text option; Text shadows
require embedded font preparation and actual glyph ink metrics.

> **A chart with shadows needs a prepared handle in Canvas and SVG.** Plain
> `render(program, context)` throws *Shadow graphics require
> prepareShadowRendering before rendering*, and `renderToSVG(program)` throws
> *Graphic "…" requires a prepared shadow glyph*, until you prepare the shadows
> with `prepareShadowRendering` and pass the handle. `renderToPNG` and
> `renderToPDF` prepare them for you. `ggaction/live` cannot draw shadows.
> Images and embedded fonts follow the same rule.

See [prepared shadows](../rendering.md#prepared-shadows) for the complete output lifecycle and limits.


## Related

[Appearance overview](../appearance.md) · [Rule marks](../marks/rule.md) · [Bar marks](../marks/bar.md)
