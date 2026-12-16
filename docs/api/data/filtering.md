---
layout: default
title: Data and Mark Filtering
---

# Data and Mark Filtering

Keep only the rows or marks you want to show: filter a dataset into a new one, or filter the marks a chart draws.

{% include chart-example.html id="selection" lead=true %}

{% include chart-example.html id="regression" %}

## `filterData({ id, source?, field, oneOf | noneOf | predicate | range, nulls? })`

Create a named derived dataset without replacing or mutating its source.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const selected = chart()
  .createData({ id: "cars", values: cars })
  .filterData({
    id: "selectedCars",
    field: "Origin",
    oneOf: ["Japan", "USA"]
  });
```

| Option | Type | Required |
| --- | --- | --- |
| `id` | dataset ID | yes |
| `source` | existing dataset ID | no; defaults to current dataset |
| `field` | non-empty string | yes |
| `oneOf` | non-empty scalar array | one filter mode required |
| `noneOf` | non-empty scalar array | one filter mode required |
| `predicate` | `{ op, value }` | one filter mode required |
| `range` | `{ min?, max?, minInclusive?, maxInclusive? }` | one filter mode required |
| `nulls` | `"include"` or `"exclude"` | `"exclude"` |

The derived dataset stores its source ID, filter transform, and immutable
materialized values. Exactly one of `oneOf`, `noneOf`, `predicate`, or `range`
is required.
Rows retain source order, the source remains unchanged, and the new dataset
becomes current data for the next mark.

Comparison operators are `"eq"`, `"neq"`, `"lt"`, `"lte"`, `"gt"`, and
`"gte"`. Equality is strict and never coerces values. Ordered comparisons
require both values to be finite numbers or both to be strings; incompatible or
missing field values are omitted. String order is lexicographic.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
const powerfulCars = chart()
  .createData({ id: "cars", values: cars })
  .filterData({
    id: "powerfulCars",
    field: "Horsepower",
    predicate: { op: "gte", value: 150 }
  });
```

`noneOf` is the complement of `oneOf` for non-null values. `nulls` independently
controls rows whose selected field is `null` or `undefined`; it does not make
ordered comparisons coerce missing values.

A range can have only a lower bound, only an upper bound, or both. Present
endpoints must have compatible ordered types, and `min` cannot exceed `max`.
`minInclusive` and `maxInclusive` each default to `true`. The compatibility
property `inclusive` sets both endpoints together, but cannot be combined with
either endpoint-specific property. An empty result is valid.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `source: "cars"`.

<!-- snippet-context:end -->

```javascript
const updated = program.filterData({
  id: "midDisplacementCars",
  source: "cars",
  field: "Displacement",
  range: { min: 100, max: 300, minInclusive: false, maxInclusive: true }
});
```

`editFilteredData` accepts the same modes. `target` may be omitted when the
chart has one standalone filtered dataset; with several, the error lists them
in `candidates`. Datasets derived from the edited one are recomputed; pass
`dependents: "reject"` to refuse the edit while any dataset depends on it.
Supplying a new mode replaces the
old one atomically. A partial range edit preserves an omitted endpoint and its
existing inclusivity; `min: false` or `max: false` removes that endpoint.

## Filter with a parameter

A `where` predicate uses the same closed boolean expression format as computed
fields. It is exclusive with `field`, `oneOf`, `noneOf`, `predicate`, `range`, and
`nulls`. The predicate must produce a boolean; `0` and empty strings are not
converted to booleans. All branches are checked for missing fields, parameters,
and incompatible types, even when they are inactive.

<!-- snippet-context:start -->

> **Runnable complete example.** Standalone ES module with a Canvas, all observations and imports included. Inspect each immutable filtered dataset.

<!-- snippet-context:end -->

```js
import { chart } from "ggaction";

const program = chart()
  .createCanvas()
  .createData({ id: "observations", values: [{ value: 2 }, { value: 5 }] })
  .createParameter({ id: "minimum", value: 3 })
  .filterData({
    id: "selected",
    source: "observations",
    where: {
      version: 2,
      registry: "standard@1",
      root: {
        type: "binary", op: "gte",
        left: { type: "field", name: "value" },
        right: { type: "parameter", id: "minimum" }
      }
    }
  })
  .createScatterPlot({ id: "points", data: "selected", x: "value", y: "value" });
const revised = program.editParameter({ target: "minimum", value: 1 });
// selected now contains both rows; program still contains only value 5.
```

Parameter edits update dependent filters, statistics, scales, marks, and guides.
`editFilteredData({ target: "selected", where })` replaces the predicate; a
complete field and filter mode switches back to field filtering. Source order,
row identity, and schema are retained. A parameter remains referenced until every
filter or computed dependency using it is removed or changed.

An empty filter does not silently retain an inferred scale domain. Use a fixed
scale `domain`, or explicitly choose `emptyDomain: "preserve"` to reuse the last
domain for the same binding. Otherwise the update fails and the original chart
is unchanged. Comparisons with null or missing values follow the expression
comparison rules and evaluate to false.

## `filterMarks({ target?, mode?, recompute?, ...selector })` {#filter-marks}

Filter existing final mark items without changing the source dataset.
`filterMarks` uses the same selector grammar as `selectMarks`, infers the current
mark when possible, creates a namespaced immutable dataset such as
`pointsFilteredData`, rebinds only that mark, and rematerializes its scales,
graphics, and connected guides. If the generated name is already in use,
the filter tries `pointsFilteredData2`, `pointsFilteredData3`, and so on.
A logical dataset name stays in use even when an edit moves its data to a
[new revision](revisions-and-removal.md).

Graph plots default to an induced view: select node items and retain each original edge
whose two endpoints are visible. The stored graph and layout remain unchanged,
including full-graph degree values and node positions. Node fields, source rows
and pre-highlight body properties are supported; encoding channels and stack grain
do not apply. Replace and compose use the same recipe rules below. Source,
layout, paint and Canvas edits replay the recipe. `removeMarkFilter` restores all
nodes and edges. See [graph plots](../graphs.md) for node and edge fields.

For inferred graphs, `recompute: true` rebuilds relationships and dependent layouts
from the selected node keys. All plots sharing that graph update together; one plot
owns the recompute filter. Replace and compose start from the original source
recipe. Source revisions preserve the selected keys, including keys that disappear
and return; new unselected keys stay excluded. Omission preserves an active filter's
mode, and explicit `recompute: false` switches back to an induced view.
`removeMarkFilter` or removal of the owning mark restores the original source graph.
The source rows and surviving item identities are preserved. Existing inference
constraints still apply, so a subset too small for k or a disconnected MST without
`forest: true` is rejected. Remove the filter before changing its source or node key.
Observed graphs and other mark families reject `recompute: true`.

<!-- snippet-context:start -->

> **Runnable complete example.** Import chart from ggaction and provide Cars rows with finite Displacement and Acceleration.

<!-- snippet-context:end -->

```javascript
const filtered = chart()
  .createCanvas()
  .createData({ id: "cars", values: cars })
  .createPointMark({ id: "points" })
  .encodeX({ field: "Displacement" })
  .encodeY({ field: "Acceleration" })
  .filterMarks({
    field: "Origin",
    op: "oneOf",
    values: ["Japan", "USA"]
  });
```

A `field` filter states which rows to show. Where each mark summarizes several
rows (a dot or lollipop statistic, an aggregate bar, a pie sector, a histogram
bin, a box or a density) and the marks do not each carry one value of the field,
the rows are filtered before they are summarized: a mean, a total or a box is
computed from the kept rows only. The filter stays a statement about rows when
the plot is rebuilt (`editPlot`, `switchMark`) or its data changes
(`reviseData`), and `removeMarkFilter` summarizes every row again.

Choose exactly one selector value source: `field` for a data value of the rows,
`channel` for a pre-scale semantic value, or `property` for a
concrete graphical value. Operators are `eq | neq | gt | gte | lt | lte`,
`oneOf`, `range`, and ranked `min | max` with optional `count`, `groupBy`, and
`ties`. The default `grain: "item"` means a point, final bar rectangle,
line/area series path, arc sector, or rule. Stacked bars additionally support
`grain: "stack"`.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `target: "bars"`.

<!-- snippet-context:end -->

```javascript
const updated = program.filterMarks({
  target: "bars",
  grain: "stack",
  channel: "y2",
  op: "max"
});
```

The first filter records the mark's canonical source and a normalized selector
recipe. Repeating the same selector is idempotent. A different repeated filter
needs no `mode`: a filter on a field, channel, or property that the recipe
already filters replaces that condition in place, and a filter on another one
is added to the recipe, so both apply.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `filtered` from that setup. It refers to `target: "points"`.

<!-- snippet-context:end -->

```javascript
// Another field: both conditions apply.
const strong = filtered.filterMarks({ target: "points", field: "Horsepower", op: "gte", value: 100 });
// The same field again: the new condition replaces the earlier Horsepower one.
const stronger = strong.filterMarks({ target: "points", field: "Horsepower", op: "gte", value: 150 });
```

`mode` states either reading outright, whatever the recipe holds:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `filtered` from that setup. It refers to `target: "points"`.

<!-- snippet-context:end -->

```javascript
const narrower = filtered.filterMarks({
  target: "points",
  mode: "compose",
  field: "Horsepower",
  op: "gte",
  value: 100
});

const japanOnly = narrower.filterMarks({
  target: "points",
  mode: "replace",
  field: "Origin",
  op: "eq",
  value: "Japan"
});
```

`replace` starts again from the canonical source. `compose` evaluates the
ordered recipe one selector at a time at final-item grain. If another derived
dataset references an earlier filtered result, that immutable snapshot remains
available and the active mark advances to the next namespaced revision ID.

The original dataset and earlier program remain unchanged. Apply the filter
before creating a derived statistical layer when that statistic should use the
filtered rows; existing independent layers are not silently rebound. Histograms
retain their pre-filter bin boundaries while active, so filtering never rebins
the remaining observations. Automatic position domains fit the outer edges of
the surviving bins, preserving interior gaps and any range required by other
marks sharing the scale. Inferred ticks and grids follow that fitted domain;
explicit scale domains and zero inclusion remain in effect. Line/area filters
retain complete series. An empty match is a valid empty view: the preceding scale
domains and connected guide meaning stay fixed while mark items, source labels,
and stale highlight graphics are cleared.

Filtering a Box plot owner retains complete selected categories. Its median,
whiskers, caps, and outliers follow the selected boxes, including empty views,
composed filters, and restoration through `removeMarkFilter`.

## `removeMarkFilter({ target? } = {})`

Remove the active final-item filter and rebind the mark to its canonical source.
The action restores the prior Histogram bin policy, rematerializes the mark,
scales, and guides, and releases the filtered dataset when no downstream dataset
still references that snapshot. Omit `target` for the current or unique active
filter. When no mark is filtered, or the named mark has no filter, the program
is returned unchanged.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `japanOnly` from that setup. It refers to `target: "points"`.

<!-- snippet-context:end -->

```javascript
const restored = japanOnly.removeMarkFilter({ target: "points" });
```

## Hide legend categories {#set-mark-visibility}

`setMarkVisibility({ target?, channel, values, visible, scaleDomain })` hides or restores
categorical legend values on one Full mark, after any user filter. It requires an existing
categorical legend block for that target and channel, and `scaleDomain` has no default:
`"all-data"` keeps the domain of the user-filtered input, while `"visible-data"` fits only the
shown items. `removeMarkVisibility({ target? })` restores every category. Editing or removing
either the filter or the visibility preserves the other, and data revisions keep hidden
categories while showing new ones. To toggle categories by clicking a legend, see
[Interaction sessions](../interaction.md#hide-and-restore-categories-from-a-legend).

 For example,
`program.setMarkVisibility({ target: "points", channel: "color", values: ["A"], visible: false, scaleDomain: "all-data" })`
hides category `A` while keeping the full color domain.

## Related

[Data overview](../data.md) · [Chart API](../index.md) · [Action reference](../../reference/actions.md)
