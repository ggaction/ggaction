---
layout: default
title: Animate and Export Chart Frames
---

# Animate and Export Chart Frames

![Gapminder bubble chart moving year by year from 1955 to 2005](../assets/images/gapminder-bubbles-animation.gif){: loading="eager" width="820" height="500" }

Prepare a transition between two immutable charts, sample it at an explicit time,
and pass the returned frame directly to Canvas, SVG, PNG, or PDF. The
`ggaction/animation` entry is browser-safe. These functions are advanced chart
authoring APIs; they leave both source programs and their action traces unchanged.

Choose the shortest path that fits:

| You want to | Use |
| --- | --- |
| Animate a chart that is already on the page when its data changes | `setData` or `animateTo` from [`ggaction/live`](live.md); see the [interactive chart tutorial](../tutorials/interactive-chart.md) |
| Play one transition between two programs on a `<canvas>` | `playAnimation(from, to, canvas)` from `ggaction/live` |
| Control timing yourself, or export frames | `planTransition`, `createAnimationPlayer`, and `exportAnimationFrames` on this page |

## Animate a data change in a browser

```html
<canvas id="chart" aria-label="Gapminder bubbles moving from 1955 to 2005"></canvas>
```

<!-- snippet-context:start -->

> **Runnable complete example.** Use this section's HTML and JavaScript together with ggaction installed and gapminder.json served from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";
import { createAnimationPlayer, planTransition } from "ggaction/animation";

const rows = await fetch("/gapminder.json").then(response => response.json());
const countries = year => rows.filter(row => row.year === year);

const before = chart()
  .createCanvas({ width: 640, height: 400, margin: { top: 30, right: 30, bottom: 60, left: 70 } })
  .createData({ id: "countries", keyField: "country", values: countries(1955) })
  .createScatterPlot({
    x: { field: "fertility", scale: { domain: [0, 9], nice: false } },
    y: { field: "life_expect", scale: { domain: [20, 85], nice: false } },
    size: { field: "pop", scale: { domain: [0, 1.4e9], range: [8, 1200] } },
    guides: { legend: false }
  });
const after = before.reviseData({ source: "countries", id: "countries-2005", values: countries(2005) });

const context = document.querySelector("#chart").getContext("2d");
render(before, context);
const player = createAnimationPlayer({
  plan: planTransition({ from: before, to: after, options: { durationMs: 1500, easing: "cubic-in-out" } }),
  clock: {
    now: () => performance.now(),
    requestFrame: callback => requestAnimationFrame(callback),
    cancelFrame: handle => cancelAnimationFrame(handle)
  },
  render: frame => render(frame, context)
});
player.play();
const program = after;
```

Three rules make the motion readable:

- Give the rows a `keyField`. Items with the same key move; without keys the
  old items fade out and the new ones fade in.
- Derive the second chart from the first with `reviseData`. Each revision
  appends to the same dataset, so the marks always draw the newest rows, and
  `source` can be left out or name the original id.
- Fix the scale domains when the axes should stay still.

## Prepare, save, and sample

Run this complete ES module in Node.js 20+ after installing `ggaction`:

<!-- snippet-context:start -->

> **Runnable complete example.** Run this complete ES module with ggaction installed; keyed rows, both endpoints and the offline frame schedule are included.

<!-- snippet-context:end -->

```javascript
import { chart } from 'ggaction';
import { planTransition, sampleTransition, serializeAnimation, deserializeAnimation,
  exportAnimationFrames } from 'ggaction/animation';
import { renderToSVG } from 'ggaction/svg';

const from = chart().createCanvas({ width: 300, height: 200, margin: 20 })
  .createData({ id: 'rows', keyField: 'id', values: [{ id: 'a', x: 1, y: 50 }] })
  .createPointMark({ id: 'points', fill: '#e11d48' })
  .encodeX({ field: 'x', scale: { type: 'log', domain: [1, 1000], nice: false } })
  .encodeY({ field: 'y', scale: { domain: [0, 100], nice: false } });
const to = from.reviseData({ source: 'rows', id: 'next',
  values: [{ id: 'a', x: 100, y: 50 }] });
const ordinary = planTransition({ from, to, options: { durationMs: 1000, easing: 'linear' } });
const point = sampleTransition(ordinary, 500).decisions.find(value => value.itemKey);
const plan = planTransition({ from, to, options: {
  durationMs: 1000, easing: 'linear',
  tracks: [{ target: { ownerKey: point.ownerKey }, property: 'geometry', kernel: 'native-progress',
    keyframes: [{ timeMs: 0, value: 0 }, { timeMs: 500, value: 0.25 }, { timeMs: 1000, value: 1 }] }],
  markers: [{ id: 'halfway', timeMs: 500 }]
} });
const saved = serializeAnimation(plan, { rate: 1, repeat: 0, reducedMotion: false });
const restored = deserializeAnimation(saved);
const frames = exportAnimationFrames(restored.plan, { timesMs: [0, 500, 1000] });
console.log(renderToSVG(frames[1]));
```

Item keys retain number/string distinctions and child composition namespaces.
The Cartesian point kernel moves compatible circle points by
interpolating their data values and scale mappings. For example, a logarithmic
axis maps the interpolated data value; it does not average endpoint pixels.
Other geometry or incompatible appearance uses a bounded weighted crossfade,
reported in the sample's `decisions`. Entering and exiting items retain explicit
decisions. This surface does not promise semantic interpolation for every chart family.

## Animate solid color and opacity

Compatible point, Cartesian, polar, guide, graph, partition, and geographic geometry can
change solid `fill`, `stroke`, `opacity`, and explicit `strokeWidth` while moving.
Color interpolation uses premultiplied linear sRGB: halfway from black to white
is approximately RGB(188, 188, 188). A transparent `none` paint gaining red retains
red chroma while its alpha increases. Opacity interpolates separately; an omitted
opacity means one. Stroke width requires explicit values at both endpoints.

Use the existing domain edit actions to set the endpoint styles, then prepare the
same transition. Exact endpoints retain the authored colors. An authentic sampled
frame retains its current color and geometry when you reverse or interrupt it.
Patterns, gradients, unresolved host colors, changed text/fonts, and other changed
static effects use the explicit `appearance` crossfade. An unchanged geographic
pattern continues to use the native geometry and paint materialization rules.

Saved transition plans use version 3 by default, or version 4 when explicit node
limits are requested. Explicit `formatVersion: 5` selects lossless numeric transport,
including native geographic capacity. Explicit `formatVersion: 6` adds materialized
batched frames. All four versions retain the required
`premultiplied-linear-srgb@1` appearance kernel. Earlier development plan versions
and missing or unknown kernels are rejected on restore. The outer animation
envelope remains schema 1.

## Sample materialized batches

Choose `formatVersion: 6` explicitly to return `BatchedTransitionFrame` values.
The frame contains a complete `graphicSpec`, `progress`, and a version 3 `scene`.
Its ordered `entries` contain ordinary single nodes or adjacent `circle-run` columns.
Each run contains at most 10,000 circles with equal appearance, placement and
resolved scales. Partition body cells with equal paint and placement use adjacent
`path-run` columns: each row is one closed cell outline with the same points as
the per-node path. Coordinates, radii, paint, clips and current identities are ready
when sampling returns; all four renderers consume the frame directly. Other
geometry, labels, hidden cells and incompatible paint remain concrete single-entry
fallbacks.

The default continues to return legacy version 2 scenes with `nodes` and a
separate `decisions` vector. A batched frame embeds decisions in each entry:
`decision` for a single node and `decisions` for a run. Exact endpoints use
`null`; intermediate runs hold aligned source indices, target indices and item keys.
Both representations are immutable. Circle batches preserve individual drawing
order and alpha for every circle.

<!-- snippet-context:start -->

> **Runnable complete example.** Run this complete ES module with ggaction installed; both keyed endpoints, format6 sampling, SVG output and offline version narrowing are included.

<!-- snippet-context:end -->

```js
import { chart } from 'ggaction';
import { planTransition, sampleTransition, serializeAnimation, deserializeAnimation } from 'ggaction/animation';
import { renderToSVG } from 'ggaction/svg';

const from = chart().createCanvas({ width: 320, height: 200, margin: 20 })
  .createData({ id: 'rows', keyField: 'id', values: [{ id: 'a', x: 1, y: 2 }, { id: 'b', x: 2, y: 1 }] })
  .createPointMark({ id: 'points' })
  .encodeX({ field: 'x', scale: { id: 'x', domain: [0, 3], nice: false } })
  .encodeY({ field: 'y', scale: { id: 'y', domain: [0, 3], nice: false } });
const to = from.editScale({ id: 'x', domain: [0, 6], nice: false });
const plan = planTransition({ from, to, options: { durationMs: 1000, formatVersion: 6 } });
const frame = sampleTransition(plan, 500);
const svg = renderToSVG(frame);
const restored = deserializeAnimation(serializeAnimation(plan));
if (restored.plan.version === 6) {
  const batched = sampleTransition(restored.plan, 500);
  console.log(batched.scene.entries.length);
} else {
  const legacy = sampleTransition(restored.plan, 500);
  console.log(legacy.decisions.length);
}
```

TypeScript now types `deserializeAnimation(...).plan` as `AnyTransitionPlan`.
Existing consumers that inspect representation-specific fields must narrow
`plan.version === 6` before sampling, as above. A dynamically typed options union
also returns `AnyTransitionPlan`; literal 6 and legacy options retain precise overloads.
Rendering either representation needs no conversion.

Batched endpoints require `formatVersion: 6` for rebase. A player keeps its creation
representation and rejects a cross-representation interrupt before changing its
state. Repeat 6 when interrupting a batch player. Serialization keeps the selected
version and has no implicit downgrade. Choose legacy mode from the original
program endpoints when an application needs legacy frames.

The existing logical row, owner, work and export limits still apply: ten batches
of 10,000 circles count as 100,000 rows. Node limits default to 10,000 and must be
raised explicitly for larger admitted native point owners. Numeric storage preserves
finite values and negative zero; offline restoration grants no native hit authority.
Selecting format 6 does not promise a particular frame rate.

## Preserve geographic capacity in saved animations

Use `formatVersion: 5` when geographic endpoints declare their own capacity.
The option uses lossless numeric storage and carries each native geographic
group's projected point and path command limits through sampling and restoration.

<!-- snippet-context:start -->

> **Runnable complete example.** Run with ggaction installed; geographic source, capacity, both endpoints and offline replay are included.

<!-- snippet-context:end -->

```js
import { chart } from 'ggaction';
import { planTransition, sampleTransition, serializeAnimation,
  deserializeAnimation } from 'ggaction/animation';

const from = chart().createCanvas({ width: 400, height: 300, margin: 0 })
  .createGeometryData({ id: 'world', format: 'geojson', coordinateKind: 'geographic',
    values: { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'coast',
      properties: {}, geometry: { type: 'LineString', coordinates: [[-30, -5], [0, 5], [30, -5]] } }] } })
  .createProjection({ id: 'map', type: 'equirectangular', scalePx: 100,
    translatePx: [200, 150] })
  .createCoordinate({ type: 'geo' })
  .createGeoLineMark({ id: 'coast', stroke: '#2563eb',
    capacity: { maxProjectedPoints: 200000, maxPathCommands: 200000 } });
const to = from.editProjection({ scalePx: 200 });
const numericPlan = planTransition({
  from, to, options: { durationMs: 1000, formatVersion: 5 }
});
const replay = deserializeAnimation(serializeAnimation(numericPlan));
const frame = sampleTransition(replay.plan, 500);
```

Both node limits still default to 10,000; request larger node limits explicitly
when needed. Format 5 preserves exact coordinates, including negative zero, and
keeps the existing byte, work, expansion, and batch limits. It does not promise a
particular animation speed. Default geographic groups retain their aggregate
10,000 projected point limit. Groups with different capacity policies use the
existing binding crossfade.

Repeat `formatVersion: 5` when rebasing or interrupting a capacity animation.
Restored animations keep their exact saved bytes and concrete graphics; they do
not regain native source authority. Existing version 3 and 4 animations remain
readable, with their original behavior and storage. Other explicit format values,
including `3`, `4`, and `undefined`, are rejected.

## Set keyframes and markers

Use a sampled decision's `ownerKey` to control the progress of its native chart or
guide owner. A geometry track uses `property: 'geometry'`, `kernel: 'native-progress'`,
and values from zero to one. Graph nodes and edges, partition cells and labels, and
geographic parts retain their shared owner clock. Existing native geometry calculations
produce the result. The frame's `progress` and Canvas dimensions still use the whole plan's time.

Style tracks address an exact `{itemKey, role?}` or `{guideKey}`. `fill` and `stroke`
use `kernel: 'color'` with CSS color strings. `opacity` and `strokeWidth` use
`'number'` or `'positive-scale'`; positive-scale values must be positive. Opacity
stays within zero to one and stroke widths are nonnegative. Omit `role` only when
one compatible primitive is uniquely identified. Geographic paint follows the whole
feature, including features hidden at both endpoints. Geographic label/body styles
also update their current prepared values; individual leader styles are unsupported.
Specify the label/body role when the group can produce leaders.

Keyframe times are nondecreasing within the duration. A repeated time uses its last
value from that instant. `easingToNext` defaults to the plan's easing. Gaps hold the
latest completed track. Overlap rejects by default; `composite: 'priority'` requires
an explicit integer priority on every track and rejects overlapping ties. The highest
active priority wins. The resolved values at zero and duration must match the actual
native endpoints, preserving their exact graphics and authored color strings.
Exact endpoint admission follows the original time, so floating-point easing cannot
hide a keyframe immediately before the ending time. Interior progress stays strictly
between zero and one even at floating-point underflow or rounding boundaries.
Missing or ambiguous targets, incompatible style targets, and unsupported properties
reject preparation. Raw pixel coordinates are not keyframe properties.

Supply `onMarker(event)` to `createAnimationPlayer` to receive unique marker crossings
after rendering. Events contain `id`, `timeMs`, `iteration`, and the actual current
`frame`; a skipped marker need not have the same time as the displayed frame. Forward
playback emits each marker once per iteration, including zero when starting at zero.
Reverse crossings are silent. `seek(timeMs, {emit: true})` emits forward crossings;
ordinary `seek` is silent after synchronizing any time already played.

Skipped repetitions retain iteration/time order. Marker batches are checked against
10,000 callbacks and 10,000,000 ID-work units before delivery. A failed batch cancels
the run without partial delivery. Reduced motion uses the same bounds; infinite repeat
finishes at iteration zero. Disposal stops remaining callbacks and the completion
commit. A callback error cancels the run. Reentrant controls use the same bounded queue.

Saved timelines retain authored values and `keyframe-schedule@1`, then validate exact
targets and endpoint values again when restored. Callbacks, clocks, and current playback
state are not persisted. Native keyframes and marker timing work with all four renderers.

## Move a completed graph layout

GraphPlot transitions interpolate the completed node coordinates, radii, origin,
and label offsets. Edges and arrows follow their current node anchors using the
same geometry rules as an ordinary graph. Stored world-space and screen-space
routes interpolate along their arc length, retaining the current endpoints and
radius inset. Sampling never runs graph inference, layout, or bundling again.

Stable node and edge keys support reordered, entering, and exiting items, including
composed charts. A sampled graph frame can start or end another transition; its
current layout meaning is retained without reconstructing it from pixels. Identical
routes keep their original corners. The decision kernel is `completed-graph`.

Changed endpoint relationships, parallel-edge order, route kind or coordinate
space, incompatible appearance or clipping, and collapsed or overstretched routes
produce an explicit crossfade reason for the affected item. Compatible nodes keep
moving independently. These rules also apply after offline serialization. Native
current-frame hit testing uses the displayed geometry; restored offline frames can
render and rebase, but cannot bind to a live session without native endpoint metadata.
To hit-test a sampled frame, dispatch it to an
[interaction session](interaction.md#replace-a-program-or-sampled-frame).

## Move Cartesian shapes and series

Compatible rules, range or categorical rectangles, aggregate/ranged/centered bars,
histograms, lines, and areas interpolate their prepared values before mapping them
through their scales. The decision kernel is `cartesian-geometry`. A logarithmic
position maps the interpolated value instead of averaging endpoint pixels.

Preparation retains the native bin totals, stack/fill/center/wiggle endpoints,
ordered sample membership, curve, bar width, and corner policy. Sampling does not
repeat aggregation, binning, or layout. The existing native geometry rules produce
step and smooth lines, closed areas, horizontal and vertical bars, rounded corners,
and explicit band, pixel, or calendar-interval widths. Categorical transitions require
the same typed domain order, item value, and padding policy; their ranges may change.

A solid linear line and an unstacked linear area with the same ordered continuous
observations can change into one another. The line expands into a narrow ribbon
with bounded joins. For filled nonzero contour bands, the outer ring and a single
oppositely wound hole interpolate separately along their respective perimeters.
A missing or ambiguous ring correspondence retains the concrete fallback.
Identical anonymous decorations keep their original opacity through a transition.

For range rectangles drawn from the edges and positive counts of the same
one-dimensional bin dataset, a nested split keeps the leading occupied interval.
The remaining bars grow from zero as the first bar narrows. A merge reverses
this motion. Keys still enter and exit because the underlying intervals change.

Incompatible sample membership, curve/layout/width/corner policy, categorical domain,
scale policy, unsupported style, or structured paint uses an explicit crossfade reason.
Conditional positions use the branch values and scales selected at each endpoint;
the sampler does not rerun expressions. Native ordinal offsets, error-bar caps,
box-plot median spans, and raincloud category slots use the same placement rules
as static charts. Compatible span sizes and slot offsets can change continuously.

Density areas retain their completed sample grid and width normalization. Density
estimation is not repeated per frame. Source-follow point and line overlays follow
the current value-space anchors of compatible point, bar, line, or area items.
Changed source membership or segment topology retains explicit enter/exit or fade
behavior. Jitter, packing, and noncircular point anchors remain concrete fallbacks.
Other coordinate families use their own typed kernels.

Authentic samples retain current values for interruption and offline replay;
unknown kernel versions or inconsistent stored geometry reject the restore.
## Bend an icicle into a sunburst

PartitionPlot transitions use the stored hierarchy cells and their stable parent
relationships. Compatible icicle and sunburst directions interpolate the current
frame, radial hole, cell intervals, and gaps with the native bend geometry. Labels
follow their current cells. Sampling uses the completed hierarchy layout.
The decision kernel is `partition`.

Use the same `planTransition` and `sampleTransition` functions with two programs
created through [PartitionPlot](partition.md). Either endpoint can be an authentic
sampled frame, so reversing or interrupting a bend preserves its current shape.
The original native graphics remain exact at the endpoints, and offline replay
preserves the prepared hierarchy meaning.

Changed parent relationships, visible cells, handedness, radial depth direction,
radius policy, clipping, or appearance use an explicit crossfade reason. Edited
primitive geometry also falls back. A gap that consumes a cell during the bend
produces `partition-collapsed-cell` for its body and label. Current native frames
support hit testing on the displayed paths. Offline frames retain rendering and
rebasing data; live interaction uses separately restored native programs.

## Move native polar shapes

Polar points, ordered lines, and proportional or radial arcs use the `polar-geometry`
kernel. Preparation retains their native angles, radii, frame, and ordered member
keys. Sampling uses the same polar projection, line, and annular-sector builders as
the original chart. Angles take the shortest path across the seam; an exact half
turn chooses the positive direction. Full-circle arcs retain their signed sweep.

This interpolates resolved polar coordinates. It does not interpolate arbitrary
raw values and nonlinear scales together. Changed mapping policies use the explicit
`polar-mapping` crossfade. A Canvas resize with the same relative radial range is
compatible. Line member order and closure, arc direction and padding, and unsupported style
must remain compatible. Conditional positions, non-circular points, and edited
geometry retain explicit fallbacks. Native polar Rule/Rect authoring is not added.
Guide-specific transitions remain outside this kernel.

Current angles stay unwrapped when a frame is reused as an endpoint. Offline replay
stores the actual polar coordinates and membership with a versioned kernel, validates
them against the endpoint geometry, and feeds the same frame to all four renderers.

## Move axes, labels, and grids

Cartesian axis lines, ticks, fixed-layout labels, and grids, plus polar axes,
spokes, and circle grids, retain their raw guide values. Compatible transitions
interpolate the scale and frame before applying the native guide geometry.
Matched decisions report `kernel: 'guide-geometry'` and a separate `guideKey`.
The key preserves the child scope, guide owner, component, typed value, and label
line role. It never matches different values by their array position or text.

For example, this complete Node.js module moves the grid at value 5 through a
changing domain and exports the offline midpoint:

<!-- snippet-context:start -->

> **Runnable complete example.** Run this complete ES module with ggaction installed; both native endpoints and the offline guide sample are included.

<!-- snippet-context:end -->

```javascript
import { chart } from 'ggaction';
import { planTransition, serializeAnimation, deserializeAnimation,
  sampleTransition } from 'ggaction/animation';
import { renderToSVG } from 'ggaction/svg';

const from = chart().createCanvas({ width: 500, height: 400, margin: 80 })
  .createData({ values: [{ x: 0, y: 0 }, { x: 10, y: 10 }] })
  .createPointMark().encodeX({ field: 'x', scale: { domain: [0, 10], nice: false } })
  .encodeY({ field: 'y' }).createVerticalGrid({ values: [5] })
  .createXAxisLabels({ values: [0, 5, 10], flush: true })
  .createXAxisTitle({ text: 'Amount', at: 5, offset: { from: 'labels', gap: 7 } });
const to = from.editScale({ id: 'x', domain: [0, 20] });
const plan = planTransition({ from, to, options: { durationMs: 1000, easing: 'linear' } });
const restored = deserializeAnimation(serializeAnimation(plan));
console.log(renderToSVG(sampleTransition(restored.plan, 500)));
```

New values enter and removed values exit. Duplicated raw values keep separate
enter/exit decisions with `reason: 'guide-ambiguity'`. A changed label string uses
an appearance crossfade. Current sampled guides can be reused as either endpoint.
Offline restore validates their values, geometry, and version before replay.

Titles with explicit numeric offsets retain their native range role or numeric `at`
value. Changing `at` on a log axis maps the interpolated value through the log scale;
it does not interpolate screen coordinates. Polar titles use their native frame and
shortest angular path. Title text or font changes crossfade safely.

Band-boundary grids match the complete set of category edges that share each boundary.
Parallel axes match by field name, component, and raw tick value when fields move,
appear, or disappear. Neither uses array position as identity. If native band edges
split during a transition, that boundary crossfades explicitly.

Fixed Cartesian label rotation, flush alignment, and plot-edge alignment use the native
measured layout. Their raw values, displayed text, hard-break lines, fonts, and alignment
policy must stay compatible. Scale, frame, and numeric offsets can change; exact font
profiles must contain every required measurement. Current layouts support interruption
and offline replay. Inferred and label-relative Cartesian titles reuse those current
measured label bounds. Native theme/default gaps, label-relative gaps, and Canvas fit
rules remain intact as scales or frames change. A title never treats its final offset
as the original meaning. The complete same-axis label dependency is checked during
restoration; editing a label also makes its dependent title fade safely. Text or font
changes and unsafe intermediate placements retain explicit fallbacks.

Cartesian labels using `maxWidth` or a responsive policy can change their line count,
skip selection, and rotation at the current scale and frame. They reuse the native label
layout with the same raw values, text, font, and policy. Newly visible lines report
`kind: 'guide'` and `kernel: 'native-axis-label'`; their `guideKey` identifies the raw
value and current line without inventing an endpoint index. Empty label collections
retain their owner for geometry tracks. A label's per-line paint track affects the
current drawing; reusing a frame with different paint on lines of the same raw value
falls back safely.

For exact font profiles, prepare the required intermediate wrapping queries with
the `axisLabelReflow: true` request option to
[`prepareTextMetrics`](rendering.md#embedded-fonts) and apply that profile
before planning. Prepare again after changing the font. Missing exact queries remain
errors. Inferred and label-relative titles and same-edge implicit legend lanes use
the current dynamic labels and exact font metrics, including their actual scene clips.
Each axis runs on its own geometry clock; a dependent legend does not retime that axis.
Hidden raw values and empty label collections retain their owner identity. Sampling, interruption, and
offline replay preserve native drawing order and current guide hit metadata. Exported
frame batches count native layout work even when no label is painted, and fail before
returning a partial batch if the shared work limit is exceeded.

Continuous color and stroke-gradient legends with explicit `values` and numeric `offset`
use their native single-edge layout. Ticks and labels keep their raw values; the current
scale maps them again as the domain changes. Gradient length, thickness, offset, and frame
move through that same layout. Current legend frames can be interrupted and restored
offline. Text or font changes crossfade; exact font profiles must contain all required
measurements. Automatic samples, symbol legends, and borders retain safe fallbacks.
Inferred axis clearance follows the implicit lane rules below.

Continuous size legends also support exact `values` and explicit numeric `offset` in one
independent edge block. Linear, log, sqrt, and pow size mappings interpolate area before
calculating the symbol radius. The native measured layout preserves multiline labels,
hidden labels, explicit alignment, and spacing. Automatic sampling, ordinal/discrete size,
and clipped or bordered legends retain an explicit layout crossfade.

Categorical color, stroke, shape, and series legends retain typed category values and
native line, point, or swatch roles. With an explicit offset in one independent edge
block, compatible symbol dimensions, spacing, and frame changes use the same measured
layout as the static legend. Hidden and multiline labels remain associated with their
original values. Changed text, fonts, shapes, domain order, or layout policies fade
explicitly; clipped, bordered, or overflow layouts retain their explicit fallbacks.

Explicit `editLegend` groups can combine categorical, size, and color/stroke-gradient
blocks. The current frame uses the same measured block bounds and `row`, `column`, or
`wrap` packing as a static legend, including edge, corner, and plot-relative `at` placement.
A wrap layout can change rows as the available width changes. Each item keeps its raw
value and role through that change, interruption, and offline restoration. Use explicit
offsets and exact continuous `values`; keep block order, text, fonts, and placement policy
compatible. Unsupported siblings, automatic samples, inferred axis clearance, individual
block placement, borders, clips, and overflow retain a complete-group fallback.

Implicit edge lanes also retain native ordering and categorical-plus-size grouping.
At each frame, the current symbol dimensions, size areas, and measured text bounds pass
through the same static lane placement rules. This includes inferred offsets when no
axis on that edge contributes additional clearance. Each block keeps its original target,
raw values, and roles. Removing a block or changing an unsupported policy preserves a
safe fade and valid interrupted offline replay; independent panels retain their own guide
meaning. Inferred edge lanes can also depend on Cartesian axis lines, ticks, fixed labels,
and inferred, label-relative, or fixed-offset titles. Each frame replays the axis at its
own owner progress, applies its current stroke width and scene clips, and measures that
actual ink before native lane placement. A legend can therefore run on a different
geometry clock without overlapping a faster-moving axis. The saved lane retains exact
axis references and gap policy, rather than copied axis layouts or endpoint offsets.
Dynamic wrapping, skip selection, and rotation supply their actual current label ink to
that same placement. Incomplete or edited dependencies fade as a complete lane; changing
the wrapping policy also keeps an explicit fallback. A label-relative title with no
current label cannot invent an anchor. Inferred titles retain the native preferred gap.
Current label, line, and clip work shares the frame-export budget, including frames with
no visible labels. Unsupported sibling and non-Cartesian clearance policies still fade.

<!-- snippet-context:start -->

> **Runnable complete example.** Run this ES module with ggaction installed. A color-and-size group retains its native packing while the Canvas width and size scale change.

<!-- snippet-context:end -->

```js
import { chart } from "ggaction";
import { planTransition, sampleTransition, serializeAnimation,
  deserializeAnimation } from "ggaction/animation";
import { renderToSVG } from "ggaction/svg";

const from = chart().createCanvas({ width: 800, height: 500, margin: 140 })
  .createData({ values: [{ x: 1, value: 1, group: "A" }, { x: 2, value: 4, group: "B" }] })
  .createPointMark({ id: "points" }).encodeX({ field: "x" }).encodeY({ field: "value" })
  .encodeColor({ field: "group" })
  .encodeSize({ field: "value", scale: { range: [20, 80] } })
  .createLegend({ channels: ["color"], title: "Group", offset: 20 })
  .createLegend({ channels: ["size"], title: "Value", values: [1, 4], offset: 20 })
  .editLegend({ target: "points", position: "bottom", blockLayout: "row", offset: 20 });
const to = from.editCanvas({ width: 1000 }).editScale({ id: "size", range: [80, 320] });
const transition = planTransition({ from, to, options: { durationMs: 100, easing: "linear" } });
const restored = deserializeAnimation(serializeAnimation(transition));
console.log(renderToSVG(sampleTransition(restored.plan, 50)));
```

<!-- snippet-context:start -->

> **Runnable complete example.** Run this complete ES module with ggaction installed; both native categorical legends and their offline midpoint are included.

<!-- snippet-context:end -->

```js
import { chart } from "ggaction";
import { planTransition, sampleTransition, serializeAnimation,
  deserializeAnimation } from "ggaction/animation";
import { renderToSVG } from "ggaction/svg";

const from = chart().createCanvas({ width: 600, height: 400, margin: 100 })
  .createData({ values: [{ x: 1, y: 2, group: "A" }, { x: 2, y: 3, group: "B" }] })
  .createPointMark().encodeX({ field: "x" }).encodeY({ field: "y" })
  .encodeColor({ field: "group" })
  .createLegend({ channels: ["color"], offset: 20,
    symbol: { layers: [{ type: "point", size: 4 }] } });
const to = from.editLegend({ symbol: { layers: [{ type: "point", size: 8 }] } });
const plan = planTransition({ from, to, options: { durationMs: 100, easing: "linear" } });
const restored = deserializeAnimation(serializeAnimation(plan));
console.log(renderToSVG(sampleTransition(restored.plan, 50)));
```

<!-- snippet-context:start -->

> **Runnable complete example.** Run this complete ES module with ggaction installed; both exact-value size legends and the sampled SVG output are included.

<!-- snippet-context:end -->

```js
import { chart } from "ggaction";
import { planTransition, sampleTransition } from "ggaction/animation";
import { renderToSVG } from "ggaction/svg";

const from = chart().createCanvas({ width: 600, height: 400, margin: 100 })
  .createData({ values: [{ x: 0, amount: 0 }, { x: 10, amount: 10 }] })
  .createPointMark().encodeX({ field: "x" }).encodeY({ field: "amount" })
  .encodeSize({ field: "amount", scale: { domain: [0, 10], range: [0, 100] } })
  .createLegend({ channels: ["size"], values: [5, 10], offset: 20 });
const to = from.editScale({ id: "size", range: [0, 400] });
const plan = planTransition({ from, to, options: { durationMs: 100, easing: "linear" } });
const svg = renderToSVG(sampleTransition(plan, 50));
console.log(svg);
```

<!-- snippet-context:start -->

> **Runnable complete example.** Run this complete ES module with ggaction installed; both exact-value gradient legends and the sampled SVG output are included.

<!-- snippet-context:end -->

```js
import { chart } from 'ggaction';
import { planTransition, sampleTransition } from 'ggaction/animation';
import { renderToSVG } from 'ggaction/svg';

const from = chart().createCanvas({ width: 500, height: 300,
    margin: { top: 50, bottom: 50, left: 50, right: 150 } })
  .createData({ values: [{ x: 1, y: 1 }, { x: 100, y: 2 }] })
  .createPointMark().encodeX({ field: 'x' }).encodeY({ field: 'y' })
  .encodeColor({ field: 'x', fieldType: 'quantitative',
    scale: { type: 'log', domain: [1, 100], range: ['red', 'blue'] } })
  .createLegend({ channels: ['color'], values: [1, 10, 100], offset: 20, title: false });
const to = from.editScale({ id: 'color', domain: [1, 10000] })
  .editLegend({ gradient: { length: 160, thickness: 20 } });
const plan = planTransition({ from, to, options: { durationMs: 1000, easing: 'linear' } });
console.log(renderToSVG(sampleTransition(plan, 500)));
```

## Move geographic cameras

A point can persist across two detail levels of the same logical resource when
its original typed feature key and coordinates agree. During reprojection it
takes the destination level’s key. A coincident point alone is insufficient.

Native Geo shape, point, line, and graticule items use their original geometry and
resolved camera parameters. Sampling applies quaternion rotation, logarithmic positive
scale, and translation through the same projection stream as native Geo marks.
For Equirectangular, Equal Earth, Natural Earth and Mercator, a change to
`centerDeg` also pans the camera. Longitude and latitude interpolate in degrees
when the normalized longitudes differ by less than 180° and neither Mercator
center is at a pole. Other center changes use a crossfade.
Horizon clips and seams may change the number of current parts. A source feature can
be visible midway even when both endpoint scenes hide it. Every frame reprojects every
source vertex; see [Geographic camera cost](../performance.md#geographic-camera-cost)
for sizes that exceed an interactive frame budget.

These current parts report a `geographic` decision with `kernel: 'native-geo'`,
`ownerKey`, `itemKey`, and `role`. They have no fabricated endpoint indices. Exact
endpoints preserve the original scene and graphics; current frames remain directly
renderable, interruptible, and serializable with their actual source geometry.

A keyed Geo line can change its source `LineString` while the camera moves.
For equal counts of two-dimensional vertices in traversal order, each vertex
travels along the shortest spherical arc or a straight planar segment. The map
projects and clips the resulting route at each frame. Ambiguous antipodal
motions and incompatible vertex layouts retain separate paths.

Incompatible projection policies, source geometry, winding, or appearance retain an
explicit crossfade reason. Other compatible features of the same owner still move
through the native camera. Current native hit testing uses each actual feature and
resource lineage. Offline replay preserves pixels and semantic camera state without
creating authority to interact with a native program. Native sessions can click or
keyboard-activate a feature painted only midway when the same source key exists in
the current program. Each source revision is checked independently; selection intent
is retained even if the current native projection hides its highlight.

Geo source labels and geographic annotations use their native centroid or geographic
anchor at the current camera. Their `geographic` decisions use `kernel: 'native-geo-text'`.
This includes labels visible only midway, collision leaders, graticule labels, and
inset projections. Native Text content, resolved styles, explicit offsets, prepared
fonts, collection clips, and drawing order are retained. A label painted only midway
can be clicked or keyboard-selected when its exact source key still exists in the
current native program. Compatible solid color and
opacity changes use the same appearance interpolation as other typed frames.

When text, fonts, static styles, or layout change with a compatible camera, both
expressions are placed at the current native anchor before their pixels are blended.
Collision leaders follow the same layout, including leaders present at only one
endpoint. Missing formatted labels remain absent; explicit empty Text retains its
native primitive. Membership, geometry, incompatible camera, and clip changes keep
their explicit fallback. Different backdrop blend modes cannot be combined.

Rebasing retains the current camera and at most 64 flat expressions, each with its
actual font profile. Current hit geometry includes the visible expressions while raw
lineage remains the target source. The largest weight determines the representative
drawn Text; ties choose the later expression. Static accessibility and native item
formatters still read the native program's text, not this displayed representative.
Timeline style tracks apply to every expression and require an unambiguous endpoint
value. A body appearance fallback does not stop a compatible label's camera motion.
Current labels and annotations can be rebased or replayed offline. Stored sampled
anchors are checked for internal consistency; their digest does not certify historical
source data. General Text anchor interpolation remains outside this camera kernel.

## Functions

| Function | Result and behavior |
| --- | --- |
| `planTransition({from, to, options:{durationMs, easing?, tracks?, markers?, composite?, maxEndpointNodes?, maxOutputNodes?, formatVersion?}})` | An opaque immutable plan. Duration is finite and nonnegative; easing is `linear` or default `cubic-in-out`. Full and Basic programs are accepted. Either endpoint can also be an authentic sampled frame. |
| `sampleTransition(plan, timeMs)` | Immutable legacy `{graphicSpec, scene, progress, decisions}` or format6 `{graphicSpec, scene, progress}` with embedded entry decisions. Finite time is clamped to the plan's duration. For zero duration, time zero selects the target. |
| `serializeAnimation(plan, playback?)` | A JSON string containing the prepared endpoint payloads, kernel versions, and playback preferences. |
| `deserializeAnimation(text)` | Immutable `{plan, playback}`. It validates the complete stored values before returning an authentic plan. |
| `exportAnimationFrames(plan, {timesMs})` | Frames with `timeMs`, using a nonempty strictly increasing array within the duration. |
| `exportAnimationFrames(plan, {fps})` | Frames at `index / fps * 1000` milliseconds through the duration; fps must be positive and finite. |
| `createAnimationPlayer({plan, clock, render, commit?, onMarker?, rate?, repeat?, reducedMotion?})` | A transient controller driven by an explicit clock; see [Play with an explicit clock](#play-with-an-explicit-clock). |

When an authentic sample is reused in the same representation, sampling that endpoint returns
the original frame, including its original progress and decisions. Exported
`timeMs` belongs to the new plan and does not rewrite the endpoint progress.

A temporary unbundled graph frame also retains its original sampling decisions.
When reused as an endpoint, its edited edge uses a concrete fallback. Saving and
restoring that plan preserves the preview and fallback; restored frames still
cannot authorize native interaction.

A frame-rate grid does not add an off-grid ending frame. Use `timesMs` when an
exact endpoint is required. A zero-duration plan exports one frame at zero.
Requests are limited to 10,000 frames and 10,000,000 cumulative endpoint-node
visits before sampling. Returned arrays and frames are immutable.

## Request larger node limits

Use explicit limits when the prepared endpoints or sampled output exceed the default
10,000 nodes. Run this complete ES module, replacing the example rows with your data:

<!-- snippet-context:start -->

> **Runnable complete example.** Run with ggaction installed; both endpoints and explicit rebase limits are included.

<!-- snippet-context:end -->

```javascript
import { chart } from 'ggaction';
import { planTransition, sampleTransition } from 'ggaction/animation';

const from = chart().createCanvas({ width: 300, height: 200, margin: 20 })
  .createData({ id: 'rows', keyField: 'id', values: [{ id: 'a', x: 1, y: 2 }] })
  .createPointMark({ id: 'points', maxItems: 100000 })
  .encodeX({ field: 'x' }).encodeY({ field: 'y' });
const to = from.reviseData({ source: 'rows', id: 'next',
  values: [{ id: 'a', x: 2, y: 3 }] });
const largerPlan = planTransition({ from, to, options: {
  durationMs: 1000,
  maxEndpointNodes: 200002,
  maxOutputNodes: 100001
} });
const currentFrame = sampleTransition(largerPlan, 500);
const rebasedPlan = planTransition({ from: currentFrame, to, options: {
  durationMs: 1000,
  maxEndpointNodes: 200002,
  maxOutputNodes: 100001
} });
```

`maxEndpointNodes` counts both endpoint scenes together; it accepts safe integers
from 1 to 200002. `maxOutputNodes` counts each endpoint and every sampled scene;
it accepts 1 to 100001. Each omitted value stays 10000. Explicit `undefined` is
invalid. Backgrounds, guides, labels, and weighted concrete output count too.
Point marks still need their own `maxItems` for more than 50,000 raw or materialized
items; its maximum is 100,000. Other native collection owners retain their existing
10,000-item limits. These options do not grant a primitive a native owner.

Without `formatVersion`, either explicit node option selects version 4, including
for smaller limits. With all three omitted, version 3 and its existing limits remain. Repeat the required limits when
rebasing or calling `player.interrupt`; they are never inherited from an earlier plan.
Preparation and strict restoration retain the exact concrete values and validate
all owners, identities, styles, and semantic mappings. A larger node limit does not
promise a frame time or bypass frame-export, geometry, or playback work limits.

## Render the same frame

This Node fragment follows the first example. Install the optional backend with
`npm install @napi-rs/canvas`:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { createCanvas } from '@napi-rs/canvas';
import { render } from 'ggaction';
import { renderToPNGBuffer } from 'ggaction/png';
import { renderToPDFBuffer } from 'ggaction/pdf';

const frame = frames[1];
const canvas = createCanvas(1, 1);
render(frame, canvas.getContext('2d'));
const png = await renderToPNGBuffer(frame);
const pdf = await renderToPDFBuffer(frame);
console.log(png.width, png.height, pdf.width, pdf.height);
```

In a browser, pass the frame to `render` with your Canvas context or insert the
string from `renderToSVG`. Embedded images and fonts keep their actual bytes.
Canvas uses the existing explicit [image and font preparation](rendering.md);
PNG and PDF prepare their native bytes internally. The animation entry itself
does not load a Node renderer, fetch assets, or write files.

## Play with an explicit clock

This browser fragment follows the first example and assumes a Canvas element
whose id is `chart`. It uses the browser's animation clock explicitly:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `performance` from that setup.

<!-- snippet-context:end -->

```javascript
import { render } from 'ggaction';
import { createAnimationPlayer } from 'ggaction/animation';

const context = document.querySelector('#chart').getContext('2d');
const player = createAnimationPlayer({
  plan: restored.plan,
  ...restored.playback,
  clock: {
    now: () => performance.now(),
    requestFrame: callback => requestAnimationFrame(callback),
    cancelFrame: handle => cancelAnimationFrame(handle)
  },
  render: frame => render(frame, context)
});
player.play();
await player.finished;
player.dispose();
```

The player supports `play`, `pause`, `seek(timeMs)`, `reverse`, `setRate(rate)`,
`setRepeat(repeat)`, `cancel`, `dispose`, `getState`, and `getFrame`. `dispose()` is
idempotent; other methods throw after disposal.
`interrupt({to, options, rate?, repeat?, reducedMotion?})` takes the same `options`
as `planTransition`, accepts a program or authentic sample, and continues from the
current frame.
A negative rate puts the captured frame at the new plan's ending time and plays
back toward the target. Invalid interruption targets leave
the active run intact. Repeated interruption of compatible geometry does not accumulate
a chain of earlier plans. Weighted crossfades still respect their concrete source
and clipping limits. An optional `commit(frame)` callback runs on completion.
`finished` settles with `reason`, `timeMs`, and `iteration`; reasons are
`completed`, `cancelled`, `interrupted`, and `disposed`.

Playback defaults are `rate:1`, `repeat:0`, and `reducedMotion:false`. Rate may be
negative or zero. Repeat counts additional traversals; `Infinity` continues
until cancellation. Reduced motion selects the endpoint in the playback direction
and follows the same render and completion callbacks.

## Offline replay and limits

Saved animation contains the endpoint graphics, actual embedded image/font bytes,
prepared semantic positions, graph routes, normalized hierarchy cells, and versioned kernels. It preserves playback
preferences, including infinite repeat. It omits clocks, callbacks, DOM objects,
runtime handles, promises, and the current playback position.

Restoration performs no network requests or semantic data inference. Unknown
schemas or kernels, missing asset bytes, invalid identities, inconsistent
prepared positions, and corrupted payloads reject the entire restore. The JSON
limit is 64 MiB, decoded nesting is at most 128 levels, and encoded/decoded values
are each bounded to 1,000,000 occurrences. Default version 3 also retains its
10,000-node endpoint limit and 10,000,000-unit preparation work limit. Explicit
version 4 stores the same actual endpoint and timeline values compactly, with a
140,000,000-unit preparation bound, 12,000,000 expanded values, and separate
16,000,000 descriptor/cell validation bounds. Payloads can still exceed these
bounds through long strings, complex styles, or repeated expansion; restoration
rejects the entire payload. Other geometry, timeline, sample, and batch limits
remain unchanged. Existing version 3 animations remain readable.

Version 4 encoding is lossless, but newly prepared plans with the same values can
use different compact representations. A restored version 4 plan retains its
stored representation for subsequent serialization.

The same time and stored algorithm versions reproduce the same canonical scene.
This does not assert identical font rasterization across operating systems.
