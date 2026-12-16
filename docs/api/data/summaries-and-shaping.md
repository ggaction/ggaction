---
layout: default
title: Summaries, Bins, and Data Shaping
---

# Summaries, Bins, and Data Shaping

Summarize rows by group (counts, sums, means), bin values, and reshape tables between wide and long form.

{% include chart-example.html id="histogram" lead=true %}

[Family overview](./source-and-derived.md) · [Exact action lookup](./../../reference/actions.md)

## `createSummaryData({ id, source?, groupBy?, aggregates, members?, weight? })` {#createsummarydata-id-source-groupby-aggregates-members}

This heading shows common options. For the full callable contract and all branches, see [`createSummaryData`](../../reference/actions/statistics.md#createsummarydata) and the [exact declarations](../../reference/types.md).

Create reusable aggregate rows without tying the calculation to a chart type:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `source: "sales"`.

<!-- snippet-context:end -->

```javascript
const totals = program.createSummaryData({
  id: "regionalTotals",
  source: "sales",
  groupBy: "region",
  aggregates: [
    { op: "sum", field: "sales", as: "total" },
    { op: "count", as: "records" }
  ],
  members: "sourceRows"
});
```

Groups follow first source appearance. `aggregates` accepts the shared
`AggregateOperation` vocabulary, including quantile and ordered first/last
objects. `count` counts rows and omits `field`; every other operation requires
one. Output aliases, group fields, and the optional `members` alias must be
distinct. The result contains concrete values and can be used immediately by
marks or `bindMarkData`.

The result supports at most 30,000 observed groups, including exactly 30,000.
The limit counts distinct typed grouping keys, rather than input rows. A result
of 30,001 groups fails atomically. Graphic item, path command, and work limits
remain independent; a large summary does not increase those capacities.

An ungrouped empty input produces one aggregate row, so a row count is `0`.
A grouped empty input produces no observed groups. The action does not synthesize
unobserved categorical combinations.

A group can lack a statistic: a standard deviation or a confidence bound of one
value is undefined. By default the group keeps its row and the output field is
left without a value, which a table shows as blank. `empty` says otherwise:
`"null"` writes an explicit `null`, `"identity"` writes `0` for a sum, and
`"omit"` leaves the group out of the result, so a mark that needs a number in
every row (a point, a line, an area) draws the groups the statistic defines.
With `empty: "omit"`, a statistic no group defines is rejected with reason
`statistic-undefined`. `editSummaryData({ target, empty: "omit" })` sets the
same policy on an existing summary; a mark that cannot read a summary because
of such rows is refused with that call in `use`. The summaries a plot makes for
itself (`createAreaPlot`, `createRadarPlot` and `createHeatmap` with
`{ field, aggregate }`, a summarized plot redrawn as points) omit those groups.

Set `weight` to `{ field, kind: "frequency" | "reliability" }` for weighted
count, sum, mean, variance, standard deviation, standard error, median, q1/q3,
or quantile. Frequency weights act like virtual repeated rows without allocating
them; reliability weights use effective sample size for sample statistics. The
action validates every requested value and weight before grouping. Zero-weight
rows remain in the source but are omitted from statistical membership.

### Bootstrap mean confidence intervals

{% include chart-example.html id="bootstrap-mean-ci" %}

For nonweighted summary `ciLower` and `ciUpper`, use
`method: { type: "bootstrap", seed, samples? }`. The seed is required and must be
an integer from 1 through 2,147,483,646. Samples defaults to 1,000 and accepts
integers from 1 through 10,000. Confidence level retains its default of 0.95 and
must lie strictly between zero and one. `editSummaryData` accepts the same definition.

Each group draws its original valid observation count with replacement for each
sample, computes the sample mean, sorts the means, and takes R7 linearly
interpolated percentile endpoints. This is a percentile interval, not a normal,
Student-t or BCa approximation. Numeric strings are not converted. Existing
missing/empty policies remain in effect; a singleton returns its own value.

For reproducibility, JavaScript Number arithmetic advances the state as
`state = (1103515245 * state + 12345) % 2147483647`; each index is
`Math.floor(state / 2147483647 * n)`. A unique field/sample-count/seed combination
owns one stream per action. Groups and observations retain first source appearance
and row order. Lower/upper and multiple levels reuse the same sorted means;
reordering output definitions or adding a mean does not change their results.
Different fields, seeds or sample counts have independent streams. A singleton
consumes its samples; an empty group consumes none. Changing group or row order
can change later results.

Before resampling, the action sums `samples * valid observations` once per unique
field/sample-count/seed and rejects more than 50,000,000 draws atomically. The
existing 30,000-group and 64-output limits remain. Raw data is preserved, normalized
method provenance is stored, and private random state is not persisted.

`createIntervalData` and `editIntervalData` accept the same method object for
`center: "mean", extent: "ci"`. Bootstrap centers and endpoints preserve full finite
JavaScript Number precision, exactly as summary outputs do. Other interval methods
retain their existing decimal output boundary.
Weighted CI, regression bootstrap, median/IQR bootstrap, the `"bootstrap"` string,
unknown method keys and implicit seeds are rejected. Other statistical facade
options retain their existing method vocabulary. Basic does not expose summary
or interval data creation; use the Full facade.

## `createBinData({ id, source?, field, ...binOptions })` {#createbindata-id-source-field-binoptions}

Materialize one-dimensional bin bounds and counts for reuse by ranged marks,
labels, or several charts:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `source: "people"`.

<!-- snippet-context:end -->

```javascript
const bins = program.createBinData({
  id: "ageBins",
  source: "people",
  field: "age",
  boundaries: [0, 18, 35, 65, 100],
  members: true,
  as: { lower: "age0", upper: "age1", count: "people", members: "rows" }
});
```

Choose one of `maxBins`, `step`, or `boundaries`. The defaults are
`maxBins: 10`, `extent: "auto"`, `nice: true`, `zero: false`, and
`includeEmpty: true`. Bins include their lower endpoint and exclude the upper
endpoint, except that the final bin includes its upper endpoint. Explicit
extent or boundaries must contain every source value.

The normalized transform stores resolved boundaries, so consumers share the
same bin decisions. Set `includeEmpty: false` to omit zero-count bins and
`members: true` to retain each bin's original source rows.

`weight: { field, kind }` changes each count to weighted mass. Automatic extent
and members use positive-weight rows, while zero-weight rows are still validated.
Frequency weights require non-negative safe integers; reliability weights require
non-negative finite numbers.

## Group categories into columns {#createpivotdata}

Use `createPivotData` from the Full entry when each group needs one numeric
column per category. For the exact contract, see
[`createPivotData`](../../reference/actions/statistics.md#createpivotdata) and
[`editPivotData`](../../reference/actions/statistics.md#editpivotdata).

<!-- snippet-context:start -->

> **Runnable complete example.** The complete snippet imports chart and declares its input rows.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const wide = chart()
  .createData({ id: "sales", values: [
    { store: "A", product: "apples", amount: 2 },
    { store: "A", product: "apples", amount: 3 },
    { store: "B", product: "pears", amount: 4 }
  ] })
  .createPivotData({
    id: "wide", groupBy: "store", field: "product", value: "amount", op: "sum"
  });
// [{ store: "A", apples: 5, pears: null },
//  { store: "B", apples: null, pears: 4 }]

const counts = wide.editPivotData({ target: "wide", op: "count", fill: 0 });
// [{ store: "A", apples: 2, pears: 0 },
//  { store: "B", apples: 0, pears: 1 }]

const plot = counts.createCanvas()
  .createBarPlot({ x: "store", y: "apples", guides: false });
```

The default `op: "none"` accepts one row per group and category; duplicates are
errors. Choose `sum`, `mean`, `min`, `max`, or `count` explicitly to aggregate.
Count omits `value`; the other operations require a numeric or null value field.
Only absent cells use `fill` (default null). An observed null remains null with
`none`; all-null numeric cells yield zero for sum and null for mean/min/max.

Nonempty string categories infer column names once in first appearance order.
For numeric, boolean, null, renamed, unobserved, or empty-input categories,
provide `columns: [{ value, as }]`. Typed keys stay distinct and aliases must be
unique and different from grouping fields. Empty input also needs a declared
source schema for its referenced fields. It produces no rows and retains the
declared output columns. At most 64 columns and 10,000 output groups are allowed.

Source revisions preserve the stored columns and reject new categories until
you explicitly edit the columns. Edits retain omitted options and replace a
provided columns array. Renaming an alias for the same typed category updates
direct visual consumers. Downstream datasets are recomputed unless you pass
`dependents: "reject"`. Facets recompute their partition; repeat does not accept pivot data.
Basic does not expose pivot creation or editing.

## `createFoldData({ id, source?, fields, as? })` {#createfolddata-id-source-fields-as}

Turn selected fields in a wide dataset into reusable key/value rows:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `source: "fruitWide"`.

<!-- snippet-context:end -->

```javascript
const long = program.createFoldData({
  id: "fruitLong",
  source: "fruitWide",
  fields: ["apples", "pears"],
  as: { key: "fruit", value: "amount" }
});
```

Output follows source row order and then the exact `fields` order. Every row
retains all source cells and adds the selected field name and value, so its
grain is `source row × selected field`. The default output names are `key` and
`value`.

Selected fields must contain one common primitive type: finite numbers,
strings, or booleans. Missing cells and mixed types are rejected. Output names
must be distinct and cannot overwrite a source field. The action accepts at
most 64 selected fields and materializes at most 10,000 rows.

## `createStackData({ id?, source?, category, group, value, mode?, as? })` {#createstackdata-id-source-category-group-value-mode-as}

Omit `id` for the deterministic `"stacked"` dataset role. Existing datasets or
owners with that ID are rejected; provide a fresh explicit ID for another stack.
The source still uses the current materialized dataset when omitted.
The minimal declaration needs only `category`, `group`, and `value`.

Materialize stack geometry once and reuse it across ranged marks and labels:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `source: "sales"`.

<!-- snippet-context:end -->

```javascript
const stacked = program.createStackData({
  id: "stackedSales",
  source: "sales",
  category: "quarter",
  group: "region",
  value: "sales",
  mode: "fill"
});
```

`stack`, `fill`, `center`, and `diverging` call the same shared stack math used
by Bar and Area series layout. Category and group order follow first source
appearance. Every category/group pair must have at most one row; missing cells
are not synthesized. Output preserves each source row and adds lower/upper
endpoints, the raw value, and its absolute-magnitude share in the category.

The default fields are `<value>_start`, `<value>_end`, `<value>_value`, and
`<value>_share`; use `as` to rename all four roles. Stack, fill, and center
require non-negative values. Diverging accumulates positive and negative values
separately from zero. Zero cells remain as zero-thickness rows with share 0.

## `createFlattenData({ id, source?, fields, as? })` {#createflattendata-id-source-fields-as}

Expand parallel array fields by matching index. Each source row produces as many rows as its
longest selected array, preserving source-row order followed by array-index order. Shorter
arrays pad with `null`; this is not a Cartesian product. Raw ancestor records remain unchanged.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const records = [
  { amounts: [1, 2], labels: ["A", "B"], group: "alpha" },
  { amounts: [3, 4, 5], labels: ["C", "D"], group: "beta" }
];
const program = chart()
  .createCanvas()
  .createData({ values: records })
  .createFlattenData({ id: "expanded", fields: ["amounts", "labels"], as: ["amount", "label"] })
  .createScatterPlot({ x: "amount", y: "amount", guides: false });
```

The derived data has five rows, ending with `amount: 5, label: null`. Every row also keeps
its original `amounts`, `labels` and `group` cells. The same creation chain works with
`chart` imported from `ggaction/basic`.

`fields` contains 1–64 unique names available in the source schema. Per-row null or missing
arrays behave as empty arrays; other non-array values reject. If every selected array in a
row is empty, that row produces no output. Elements retain their existing JSON values.

`as` defaults to `fields`. Explicit aliases must be unique and match the number of fields.
Default aliases replace the selected arrays only in derived records, preserving the raw
ancestor. Aliases cannot overwrite an unrelated source column. Output is limited to 10,000
rows; invalid input and overflow leave the earlier program unchanged.

The Full entry point supports `editFlattenData({target?, fields?, as?, dependents?})` and the
same normalized `flatten` definition through `editDerivedData`. See
[data revisions](./revisions-and-removal.md#editing-derived-data) for atomic dependent replay.

## Named table lookup

{% include chart-example.html id="lookup-data" %}

Keep two tables separate and copy selected reference fields using a typed key:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It refers to `data: "people"`.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const program = chart()
  .createCanvas({ width: 400, height: 280, margin: 50 })
  .createData({ id: "people", values: [
    { name: "A", age: 25 }, { name: "B", age: 39 }, { name: "C", age: 56 }
  ] })
  .createData({ id: "groups", values: [
    { person: "A", group: "First" }, { person: "B", group: "First" },
    { person: "C", group: "Second" }
  ] })
  .createLookupData({ id: "ages", field: "person", lookup: {
    data: "people", key: "name", fields: ["age"]
  } })
  .createBarPlot({ x: "group", y: { field: "age", aggregate: "mean" } });
```

The bars show means 32 and 56. Both raw tables stay unchanged. The same creation chain
works with `chart` imported from `ggaction/basic`. Use `source` only when the primary
input is not the current table; `lookup.data` is always explicit.

`fields` must be nonempty and unique. `as` optionally supplies equally many unique output
names; the default names are the selected fields. Output names cannot replace primary
columns. Keys are strings, finite numbers or booleans: number `1` and string `"1"` differ.
Null or missing keys never match. Unmatched rows and missing selected cells produce null.
Duplicate non-null reference keys reject; no row is silently chosen. Copied cells retain
their existing JSON types, so numeric strings require an explicit conversion before
strict numeric operations.

The result preserves primary row count and order, including nested cells and raw ancestors.
Lookup work is bounded by `reference rows + primary rows × (selected fields + 1)`, up to
10,000,000 operations, with the existing input-data limits. Invalid options, fields, keys,
aliases or excessive work leave the earlier program unchanged.

In Full, use `editLookupData({ target?, field?, lookup?, dependents? })`. A supplied `lookup`
replaces the whole object. Revisions of either table update dependent charts, and
downstream derived data is recomputed unless you pass `dependents: "reject"`. Generic `editDerivedData` accepts
the same complete normalized lookup definition. See [data revisions](./revisions-and-removal.md#editing-derived-data).
