---
layout: default
title: Regression
---

# Regression

{% include chart-example.html id="regression" lead=true %}

`createRegression()` layers grouped linear, polynomial, LOESS, or exponential fits over an
existing quantitative point mark. Linear and polynomial fits can include mean
or prediction interval bands; LOESS is line-only.

Use `createRegression({ placement: "plot-last" })` to paint the band and then the
fit after existing plot marks. The default keeps the band before its source points
and the fit immediately after them. Both policies preserve grid underlays and axis
or frame overlays. `editRegression({ placement: "source" })` restores source
attachment; omission retains the current policy through model/data edits and saved
programs. Later independently authored marks follow ordinary authoring order;
editing a plot-last regression reapplies its placement. `createRegressionPlot`
accepts the same option.

For a complete quadratic example:

<!-- snippet-context:start -->

> **Runnable complete example.** Standalone ES module with ggaction installed; all observations are declared in the sample.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const observations = Array.from({ length: 11 }, (_, x) => ({ x, y: x * x }));
const quadraticFit = chart()
  .createCanvas({ width: 480, height: 320, margin: 50 })
  .createData({ values: observations })
  .createRegressionPlot({
    x: "x", y: "y", method: "loess", degree: 2, span: 1
  });
```

The fitted values match the quadratic observations within floating-point precision.

## At a glance

| Action | Required decision | Inferred or default behavior |
| --- | --- | --- |
| `createRegression(options?)` | Nothing when one eligible point layer exists | Target, x, y, grouping, linear method, 95% mean interval, band and line appearance |
| `editRegression(options)` | At least one model or component option | Current or unique owner; unchanged values and fitted data retained |
| `removeRegression(options?)` | Nothing when one mark has a regression | Current or only regression; the points, their scales and their guides stay |

## `createRegression(options?)`

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `points` from that setup.

<!-- snippet-context:end -->

```javascript
const program = points.createRegression();
```

The shortest call infers the target from the current or only eligible point
mark, x/y from its quantitative positions, and group from the unique nominal
field used by color and/or shape. Dataset, Cartesian coordinate, and x/y scales
come from that point layer. Inference fails rather than choosing among multiple
targets or group fields. Explicit `groupBy: false` requests one model and survives JSON serialization.
Legacy explicit `groupBy: undefined` keeps the same JavaScript behavior.
`groupBy: true` says what leaving it out means: grouped as the points are.

Points carry one regression. `createRegression(options)` on points that
already have one is not rejected and does not fit a second: it revises the
regression that is there with what the call states, exactly as
`editRegression` would, and returns the chart unchanged when it states
nothing. The next example relies on that.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program.createRegression({
  confidenceMethod: "student-t",
  level: 0.95,
  band: {
    color: "#111111",
    opacity: 0.18,
    stroke: "#334155",
    strokeWidth: 1
  },
  line: { strokeWidth: 3, curve: "linear" }
});
```

| Option | Type | Default |
| --- | --- | --- |
| `placement` | `"source"` or `"plot-last"` | `"source"` |
| `target` | eligible point mark ID | inferred |
| `x`, `y` | quantitative field names | target x/y fields |
| `groupBy` | nominal field name, `false`, or `true` (legacy explicit `undefined` also supported) | `true`: the unique color/shape field of the points, read again when they change |
| `method` | `"linear"`, `"polynomial"`, `"loess"`, or `"exp"` | `"linear"` |
| `degree` | polynomial: integer `1..32`; LOESS: `1` or `2` | polynomial: `2`; LOESS: `1` |
| `span` | number greater than `0` and at most `1` for LOESS | `0.75` |
| `robustIterations` | LOESS residual reweighting passes, integer `0..32` | `0` |
| `confidenceMethod` | `"normal"` or `"student-t"` | `"student-t"` |
| `level` | number strictly between `0` and `1` | `0.95` |
| `confidence` | compatibility alias for `level`; must match it when both appear | omitted |
| `interval` | `"mean"`, `"prediction"`, or `false` | `"mean"` |
| `predict` | `{ values }` or `{ domain, steps }` | observed unique x values |
| `missing` | `"error"` or `"drop"` | compatibility behavior when omitted |
| `sourceBinding` | `"fixed"` or `"follow"` | `"follow"` when `x` and `y` are both read from the points; `"fixed"` when either is stated |
| `band` | appearance object or `false` | default band; no band for LOESS |
| `band.color` | color string | `"#111111"` |
| `band.opacity` | number from `0` to `1` | `0.18` |
| `band.stroke` | non-empty color string | no outline |
| `band.strokeWidth` | non-negative finite number | `1` with stroke |
| `band.lineCap`, `band.lineJoin`, `band.miterLimit` | shared stroke-detail values | butt, miter, `10` |
| `line.strokeWidth` | non-negative finite number | `3` |
| `line.curve` | supported curve interpolation | `"linear"` |
| `line.lineCap`, `line.lineJoin`, `line.miterLimit` | shared stroke-detail values | butt, miter, `10` |

Choose another model or interval without coordinating its child layers:

<!-- snippet-context:start -->

> **Alternative.** Not a complete program: it continues the setup described in this section. It uses `points` from that setup.

<!-- snippet-context:end -->

```javascript
// Alternatives: each starts from the same scatterplot.
const quadratic = points.createRegression({ method: "polynomial", degree: 2 });
const loess = points.createRegression({ method: "loess", span: 0.55 });
const robustLoess = points.createRegression({ method: "loess", span: 0.55, robustIterations: 2 });
const exponential = points.createRegression({ method: "exp" });
const prediction = points.createRegression({ interval: "prediction" });
const lineOnly = points.createRegression({ interval: false, band: false });
```

Polynomial degree `1` retains polynomial provenance while producing the same
fit as linear regression. Prediction intervals include residual uncertainty
and are therefore at least as wide as matching mean intervals. LOESS does not
accept `confidenceMethod`, `level`, `confidence`, `interval`, or a band object; its omitted or `false` band
produces only the fitted line. Linear and polynomial bands can also be disabled
with `band: false`.

`method: "exp"` fits `y = amplitude * exp(rate * x)` using response weights
`w = y` on `log(y)`. This differs from ordinary unweighted log regression.
Every eligible response must be strictly positive, and each group needs at
least two observations with varying x. Missing-value policy runs first;
zero and negative responses are errors. Omitted or `false` `interval` gives
point estimates with no band or interval columns. Confidence options, degree,
span, robust iterations, interval objects, and band objects are rejected.
Unrepresentable coefficients or nonpositive/nonfinite predictions fail
atomically. Existing explicit prediction positions remain available.

A regression that reads its fields from the points follows them. Called without
`x` and `y`, `createRegression()` uses `sourceBinding: "follow"`: it is fitted
again whenever a later call changes the data, the x field, or the y field of
its points, including when `reviseData` advances their data. Stating `x` or `y`
makes the regression `"fixed"` to the fields you named, and it stays on them
when the points change. An explicit `sourceBinding` decides either way, so
`createRegression({ sourceBinding: "fixed" })` pins a regression to the fields
the points show now. `createRegressionPlot` follows its points.

The grouping follows the same rule. With `groupBy` left out, the regression
fits one line per series of its points and regroups when their color or shape
field is added, changed, or removed. A stated `groupBy`, a field or `false`,
stays as stated; `editRegression({ groupBy: true })` hands it back to the
points. Only `true` stands for the points' series: every string, `"auto"`
included, names a field. See [Editing the chart after a
regression](#editing-the-chart-after-a-regression).

Lines grouped by the field their points are colored by are drawn in the
points' palette, whichever was set first. Grouped by any other field, the
regression colors them on a scale of its own, which is removed again when
nothing reads it: when the grouping is dropped or changed to the points'
field, or the regression is removed.

Appearance-only edits preserve fitted rows. Statistical, field, or
prediction-grid edits create one new immutable fitted dataset.

LOESS defaults to an ordinary local-linear fit. Set `degree: 2` for local quadratic
fits, or `degree: 1` to restore local-linear fitting. The quadratic fit centers and
scales x at each prediction location; a rank-deficient neighborhood uses its weighted
constant mean without adding more neighbors. A two-row group therefore remains valid.
All groups still need at least two rows and two distinct x values. Omitted degree
and explicit degree 1 retain the existing stored transform; only degree 2 is stored.

Set `robustIterations: 2`
for two residual reweighting passes. Each neighborhood contains
`min(groupRowCount, max(degree + 1, ceil(span * groupRowCount)))` rows; equal distances use source order,
and duplicate x values share one prediction. If all neighbors lie at the
tricube boundary (all distance weights zero), equal weights resolve the tied
sample. Each pass multiplies the tricube distance
weights by bisquare residual weights with cutoff six times the median absolute
residual within the group. Residuals are normalized by the group's largest
absolute response. If the cutoff is at most `64 * Number.EPSILON`, only residuals
within that tolerance keep weight one. Unchanged weights stop iteration early.
A neighborhood with no remaining positive weight uses its ordinary local fit;
the span does not expand. Short spans can therefore retain isolated outliers.
Arbitrary prediction positions use the final residual weights. Confidence bands
remain unavailable. Omitted or zero iterations preserve the ordinary result and
its persisted transform; positive counts are stored in provenance.

Each regression produces at most 10,000 group/x rows. Polynomial and LOESS
inputs whose estimated fitting work exceeds 10,000,000 units throw a
`RangeError` before the expensive fit begins. Quadratic LOESS includes the extra
local solves in that cumulative limit across groups, robust passes, and prediction positions.

The action keeps each fitted dataset, band, and line associated with its target
point mark, so multiple point layers can add independent regressions in one
program. The exact generated IDs are internal and are not required in ordinary
chart-authoring code.

Its trace records `createRegressionData`, optional `createRegressionBand`, and
`createRegressionLine` as meaningful children, followed by one `editSemantic`
child when the regression follows its points. The band child validates
regression provenance and delegates its interval geometry to a nested
`createErrorBand` call. See
[Actions and trace trees](../concepts/actions-and-trace.md) when that
decomposition matters.

## Editing a regression

Use the original point owner, not generated band or line IDs:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `target: "points"`.

<!-- snippet-context:end -->

```javascript
const revised = program.editRegression({
  target: "points",
  method: "polynomial",
  degree: 2,
  band: { color: "#a78bfa", opacity: 0.16 },
  line: { strokeWidth: 4 }
});
```

Create-time data roles can be revised through the same stable owner:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `data: "observations"`.

<!-- snippet-context:end -->

```javascript
const rebound = program.editRegression({
  data: "observations",
  x: "time",
  y: "value",
  groupBy: false
});
```

`method`, `degree`, `span`, `robustIterations`, `confidenceMethod`, `level`, `confidence`, `interval`,
`predict`, `missing`, and `sourceBinding` follow the same
method-specific rules as creation. Naming `data`, `x`, or `y` here states what
the regression explains, so it becomes `"fixed"` to them and no longer follows
its points; add `sourceBinding: "follow"` to the same call to keep following.
Naming `groupBy` likewise stops the grouping from following the points' series,
and `groupBy: true` lets it follow them again; with color and shape on
different fields it is rejected with `ambiguous-resource` and the fields in
`candidates`.
A data-role or statistical change creates
one new immutable fitted-data revision, rebinds every owned regression
component, and releases the old revision when nothing references it.
`groupBy: false` removes line color/group and band grouping. Component IDs,
coordinate, and position scale IDs remain stable. A request containing only
`band` or `line` appearance retains the existing fitted rows.

Set `band: false` or switch to LOESS or exponential regression to remove the owned band. Switching back
to linear or polynomial regression recreates the band by default; a band
object can also restore it explicitly. Target omission uses the regression of
the mark being worked on (its points, its band, or its line, so a call right
after `createRegression` edits the regression just made), then the only
regression in the chart, and fails on ambiguity.

On a plot made by `createRegressionPlot`, how the regression is fitted is part
of the plot's request: `method`, `level`, `groupBy`, `band`, `line`, and the
other fit options said to `editRegression` (or to `createRegression` on those
points) are what `editPlot` and `switchMark({ to: "regression" })` make the
plot with afterwards. The request always makes the regression as it is now:
after `editRegression({ method: "linear" })` on a LOESS fit, a later `editPlot`
does not bring back the LOESS `span`, and a band that a change of interval left
out stays out. The plot's `x` and `y` are where its points sit, and
`editRegression({ x, y, data })` does not move them: the fields stay the
regression's own, the plot's request records `sourceBinding: "fixed"`, and
later revisions of the plot keep both. The two calls give the same chart in
either order. `editPlot({ sourceBinding: "follow" })` hands the regression back
to the points. Switched to another kind with `switchMark`, the plot is that
kind alone, and its regression goes with its request.

## Editing generated components

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const emphasized = program
  .editRegressionBand({
    color: "#475569",
    opacity: 0.12,
    stroke: "#111827",
    strokeWidth: 1.5,
    curve: "cardinal"
  })
  .editRegressionLine({ strokeWidth: 5 });
```

Each action infers the only compatible generated component or accepts an
explicit target. Band edits delegate to `editAreaMark`; line edits delegate to
`editLineMark`. They preserve fitted data, result fields, grouping, coordinates,
and scales. `stroke: false` removes a band outline. Band curves use the same
eight-value interpolation vocabulary as area and line marks.

## Editing the chart after a regression

A regression stays with its points through the calls appended after it.

<!-- snippet-context:start -->

> **Runnable complete example.** Standalone ES module with ggaction installed; all observations are declared in the sample.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const visits = Array.from({ length: 12 }, (_, index) => ({
  week: index + 1,
  signups: 2 * index + 3 + (index % 3),
  churn: 40 - 3 * index + (index % 4),
  plan: index % 2 === 0 ? "free" : "paid"
}));
const trend = chart()
  .createCanvas({ width: 480, height: 320, margin: 50 })
  .createData({ values: visits })
  .createScatterPlot({ id: "points", x: "week", y: "signups" })
  .createRegression();

// The line is fitted to churn, then once per plan.
const byPlan = trend
  .editPlot({ y: "churn" })
  .encodeColor({ target: "points", field: "plan" });

// Asking again revises the regression that is there: still one per plan.
const curved = byPlan.createRegression({ method: "polynomial", degree: 2 });

// A line plot cannot hold a regression: remove it, then redraw.
const withoutTrend = byPlan
  .removeRegression({ target: "points" })
  .switchMark({ to: "line" });
```

| Later call | A following regression | A fixed regression |
| --- | --- | --- |
| `encodeX`, `encodeY`, `reviseData`, `filterMarks` on the points | Fitted again to what the points show | Keeps its fields and data |
| `encodeColor`, `encodeShape`, `removeEncoding` on the points | Regroups, unless `groupBy` was stated | Keeps its grouping |
| `editPlot`, `switchMark({ to: "point" })` | Fitted again on the plot that replaces the points, to its fields and series | Fitted again to its own fields and grouping |
| `editPlot({ orientation })` | Reads the turned points | The fields it was given trade places, as the points' do |
| `switchMark({ to: "regression" })` | Becomes the regression of the regression plot | The same, and keeps the fields it was given |

Through `editPlot` and `switchMark` the regression keeps its method and
parameters, its placement, its binding, whether it has a band, and what was
set on the band and line with `editRegressionBand`, `editRegressionLine`, or
`editRegression`. Labels and legends attached to the fitted line stay, and a
dataset made with `createRegressionStatisticsData` reads the new fit.

A call that would leave the regression without points to explain is rejected,
and the program it was called on is unchanged:

- `reason: "regression-not-kept"`, `use: "removeRegression"`: the points would
  stop being a point mark with two quantitative positions, as after
  `switchMark({ to: "line" })`, `editPlot({ x: "plan" })`, or
  `encodeX({ target: "points", field: "plan", fieldType: "nominal" })`. Append
  `removeRegression({ target })` first, then the call again. A plot made by
  `createRegressionPlot` answers `editPlot({ x: "plan" })` the same way.
- `reason: "regression-group-not-kept"`, `use: "editRegression"`: color and
  shape name different fields, so no one series is the points'. State the
  grouping with `editRegression({ target, groupBy: false })` or a `groupBy`
  field, then the call again.

A regression that takes its grouping from its points (no `groupBy`, or
`groupBy: true`) draws one line per series of a discrete color or shape field,
coloured as its points, whether the color came before or after the
regression. When a series has too few rows to be fitted on its own, it draws
one line for all points instead, and groups again when a later color can be
fitted by series. A continuous color is not a series.

Both carry `target`, the id of the points. See
[Errors and recovery](../errors-and-recovery.md).

## Removing a regression

`removeRegression({ target? })` takes the fitted line, its band, and the fitted
data off the chart and leaves the points, their scales, and their guides as
they were. `target` is the id of the points; the id of the band or the line
names the same regression. Without a target the call removes the regression
of the current mark, or the only regression in the chart, and is rejected with
`ambiguous-resource` when several marks have one and none is current. A color
scale the regression made for its own groups is removed with it.

On a plot made by `createRegressionPlot` the call leaves a scatter plot of the
same points, and later `editPlot` or `switchMark` calls treat it as one. When
no mark has a regression the call changes nothing, like `removeGrid()` and
`removeLegend()`. A `target` that is not a mark of the chart is rejected with
`missing-resource`.

`removeMark` does not remove a band or a line on its own: it names
`removeRegression` (in `use`) with the id of the points.

## Errors and limitations

The action rejects ambiguous point targets, missing quantitative x/y
encodings, incompatible coordinates or scales, ambiguous nominal grouping,
invalid method-specific parameters, and groups that cannot support the chosen
fit. LOESS confidence bands are not supported.
Failed calls leave the earlier immutable program unchanged.

A `target` that cannot hold a regression is rejected with
`reason: "regression-source"` and the mark in `target`: the message says
whether it is not a point mark or which position is not quantitative. A
`target` that is no mark is `missing-resource` with the eligible marks in
`candidates`.

A regression explains the field on the vertical axis by the field on the
horizontal axis. Turning the plot keeps that reading: after
`editPlot({ orientation: "horizontal" })` the fit explains what is now
vertical by what is now horizontal, for a regression that follows its points
and for one that was given its fields. The earlier line is not redrawn
sideways.

`removeEncoding({ channel: "color" })` on the points regroups a following
regression and removes nothing of the points' own: the color scale
`encodeColor` made stays in the program, as it does for any mark.

## Related

[Regression scatterplot tutorial](../tutorials/regression-scatterplot.md) ·
[Data](./data.md) · [Marks](./marks.md) · [Encodings](./encodings.md) ·
[Guides](./guides.md)
