---
layout: default
title: Titles
---

# Titles

Give a chart a title and a subtitle, and move or restyle them.

{% include chart-example.html id="line" lead=true %}

## At a glance

| Action | Shortest call | Inference/defaults | Result |
| --- | --- | --- | --- |
| `createTitle` | `createTitle({ text: "Title" })` | Top, plot-left alignment, default styles | Semantic text and concrete title graphics; revises the title when the chart has one |
| `editTitle` | `editTitle({ text: "Title" })` | Preserves omitted text, layout, wrapping, and style; creates the title from `text` when the chart has none | Rematerialized title graphics |
| `removeTitle` | `removeTitle()` | The chart title, if any | Title and subtitle resource removed; no change when there is none |

A chart has one title with an optional subtitle, on any Canvas edge. The three
actions can be appended in any order without checking what is there. See
[Editing a Chart](../editing-charts.md) for the same rule on legends, axes,
and grids.

## `createTitle(options)`

Creates one chart title and an optional subtitle on any Canvas edge. On a chart
that already has a title, the call revises it: the options you pass replace the
stored ones, and the subtitle, position, and styles you do not pass stay.

Facet and concat parents support the same four edges. Their inferred Canvas reserves an outer
lane for the title and subtitle, outside retained axes, headers and shared legends.
Alignment follows the union of the child plots; left and right titles rotate with
their subtitle. Editing the title or composition layout recomputes that lane.

Top titles use the nearest retained chart content, including axis text, facet
headers, and shared legends, rather than leaving an extra gap for empty child
Canvas margins. When the reserved lane has spare space, the title/subtitle block
moves toward that content to leave 16 logical pixels. Already tighter lanes,
child sizes and margins, and explicit facet `topLane: "shared"` layouts are
preserved.

On a concat parent, omit `target` to create or edit one overall title. Use
`target: { childPath: ["main"] }` to title only the named child view. Parent and
child titles are independent; removing the parent title preserves child titles.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program.createTitle({
  text: "The trend of acceleration by year",
  subtitle: "from 1970 to 1982"
});
```

| Option | Type | Default |
| --- | --- | --- |
| `text` | non-empty string | required |
| `subtitle` | non-empty string | omitted |
| `position` | `"top"`, `"bottom"`, `"left"`, or `"right"` | `"top"` |
| `align` | `"left"`, `"center"`, or `"right"` | `"left"` |
| `offset` | finite number | `0` |
| `gap` | non-negative number | `8` |
| `maxWidth` | positive number | omitted; no wrapping |
| `wrap` | `"word"` or `"character"` | `"word"` when `maxWidth` is set |
| `lineHeight` | positive number | each font size × `1.2` |
| `subtitleLineHeight` | finite number ≥ subtitle font size | shared `lineHeight`, or subtitle font size × `1.2` |
| `titleStyle` | text style object | default title style |
| `subtitleStyle` | text style object | default subtitle style |

Both style objects accept `color`, `fontSize`, `fontFamily`, `fontWeight`, and
`fontStyle: "normal" | "italic"` (normal by default). Title and subtitle styles
are independent; for italic credits, pass `subtitleStyle: { fontStyle: "italic" }`.
Style edits preserve omitted fields. Measured wrapping distinguishes normal and italic fonts.
Numeric weights follow the shared [Canvas font-weight policy](./marks/text.md#font-weights).
The defaults are:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
{
  titleStyle: {
    color: "#0f172a",
    fontSize: 22,
    fontFamily: "sans-serif",
    fontWeight: 600
  },
  subtitleStyle: {
    color: "#64748b",
    fontSize: 14,
    fontFamily: "sans-serif",
    fontWeight: "normal"
  }
}
```

## Position, alignment, and wrapping

Alignment uses the plot bounds rather than the full Canvas: left aligns with
the plot's left edge, center with its midpoint, and right with its right edge.
For a facet, the alignment span is the union of the translated child plot
bounds. Child margins, axis labels and titles, facet padding, and shared
legends do not pull the title away from the visual center of the plots.
For a left or right title, the same values mean the top, center, and bottom of
the plot edge. Left titles rotate counter-clockwise and right titles rotate
clockwise; top and bottom titles remain horizontal.

Set `maxWidth` to wrap text before edge rotation. On the default layout a left
or right title without `maxWidth` wraps to the height of the Canvas it runs
along before the Canvas grows. Word wrapping prefers
whitespace and falls back to Unicode-safe character wrapping for an oversized
word. Both modes preserve whole Unicode grapheme clusters, including combining
marks, Hangul syllable sequences, and emoji sequences. A single cluster wider
than `maxWidth` stays intact on its own line. Layout uses `Intl.Segmenter`
grapheme boundaries and deterministic text metrics; Unicode boundary rules
follow the runtime's Unicode version. Renderers draw the concrete lines already in
`graphicSpec`; they do not wrap text again. Title and subtitle strings accept
explicit newline characters. Each hard line wraps independently when `maxWidth`
is set. Leading, interior, and trailing blank lines reserve vertical spacing
without creating empty painted text. Each title or subtitle must contain at
least one non-empty hard line. Font-family and color values remain single-line
strings.

Set `subtitleLineHeight` to control only the subtitle's line spacing. For example,
`subtitleStyle: { fontSize: 8 }, subtitleLineHeight: 10` keeps a larger heading
unchanged while spacing credit lines by 10 logical pixels. This option supports
explicit line breaks without `maxWidth`, and overrides shared `lineHeight` only
for the subtitle. Omitted edits retain it, including while `subtitle: false`
hides the subtitle. Its value must cover the stored subtitle font size even
while hidden; increasing that font size requires a compatible spacing in the
same edit. Removing the complete title removes the setting as well.

With `createCanvas({ plot: { width, height } })`, the title and subtitle sit
16 pixels beyond the occupied guides on the requested edge, plus `offset`.
The measured space includes Cartesian axes, parallel-coordinate dimension
titles and tick labels, polar axis text, and outside legends. Editing those
guides or resizing the Canvas recalculates the clearance; it does not accumulate
extra spacing. The plot dimensions stay fixed while insufficient outer margins
grow to contain the title.

With a fixed outer `width` and `height`, or with `createCanvas()`, the margins
are minimums and a title is not refused for space. The plot gives up the room
the title needs, and the title is placed clear of an axis or legend on the same
edge. A top or bottom title wider than the plot wraps to the plot width when
`maxWidth` is not set. When the Canvas still cannot hold the title and a
readable plot, the Canvas grows by what is missing and returns to the size you
gave once the title fits again, for example after `removeTitle()` or a shorter
`editTitle({ text })`. See [Canvas](./canvas.md#createcanvasoptions).

Only `createCanvas({ layout: "strict" })` keeps the margins exact. There a
title that does not fit is rejected and the earlier program stays valid. Read
the cause from `getErrorDetails(error).reason`:

| `reason` | The title |
| --- | --- |
| `guide-space` | needs more margin on its edge than the Canvas has |
| `canvas-overflow` | extends past the Canvas, for example a long line without `maxWidth` |
| `guide-collision` | overlaps an axis part or a legend on the same edge |

## `editTitle(options)`

Edits the chart title. On a chart with no title, `editTitle({ text })` creates
it with the other options you pass, exactly as `createTitle` does. Without
`text` there is nothing to create, and the call is rejected with
`reason: "missing-resource"`. On a titled chart a call with no option returns
the program unchanged.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const edited = program.editTitle({
  position: "bottom",
  align: "center",
  maxWidth: 280,
  titleStyle: { fontSize: 20 }
});
```

Omitted properties remain unchanged, and style objects merge only the supplied
leaves. `text` and string `subtitle` replace semantic text. Use
`subtitle: false` to remove the subtitle; a later string recreates it.
Wrapping and layout changes rebuild the concrete text lines without changing
unrelated chart state.

## `removeTitle()`

Remove the complete chart title resource, including subtitle text, concrete
graphics, and stored layout settings:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const untitled = program.removeTitle();
```

The action accepts no options. On a chart with no title it returns the program
unchanged, so it can be appended without checking first.

## Stored result

The title and subtitle strings are stored in `semanticSpec`. Alignment,
spacing, wrapping configuration, and text appearance are graphical state.
Resolved line breaks, coordinates, and rotations are concrete text graphics.
Canvas size and margin changes explicitly rematerialize their positions.

## Errors and limitations

The library supports one title and one optional subtitle. `wrap` and
`lineHeight` require `maxWidth`; explicit `lineHeight` must cover every visible
font size.

Missing margin space and same-edge guide collisions are errors only with
`createCanvas({ layout: "strict" })`; the default layout makes room instead
(see [Position, alignment, and wrapping](#position-alignment-and-wrapping)).
The strict collision check includes Cartesian axis components and every legend
family, including borders and combined categorical/size groups. Creating the
title first or last follows the same rule. Canvas and scale updates check the
final positions of dependent guides; rejected changes leave the earlier program
unchanged.

## Shift a title along its edge

Use `alongOffset` in `createTitle` or `editTitle` to move the complete title/subtitle block along its selected edge. The signed finite logical-pixel value defaults to zero: positive moves top/bottom titles right and left/right titles down. It is independent of the existing outward `offset`. On facet parents, the horizontal shift uses the translated child-plot union and remains through facet layout, guide, and scale edits. On a unit chart with the default layout, a shift that moves the title past the Canvas edge grows the Canvas. On a facet or concat parent, a title wider than the composition wraps to it, but a shift that places text outside the composed Canvas is rejected. The shift remains through Canvas edits. With `layout: "strict"`, all occupied-bounds and guide-collision checks still apply. Set it to zero to restore the normal alignment anchor.


## Related

[Canvas](./canvas.md) · [Guides](./guides.md) ·
[Semantic and graphical state](../concepts/semantic-and-graphics.md)

Component styles also accept `align: "left" | "center" | "right"`. For example,
`editTitle({titleStyle: {align: "center"}, subtitleStyle: {align: "right"}})`
aligns each component inside the measured block while the top-level `align`
continues positioning that block relative to the plot. Omission keeps the
existing component alignment, including on rotated left/right titles.
