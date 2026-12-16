---
layout: default
title: Data Revisions and Removal
---

# Data Revisions and Removal

{% include chart-example.html id="scatterplot" lead=true %}

To change the rows of a chart you already have, append `reviseData({ values })`:
every mark, scale, and guide that reads the dataset follows the new rows, and
the decisions you made after creating the data stay. This page covers that call,
the calls that change a derived table (flatten, lookup, sort, and the others),
and `removeData`.

[Family overview](./source-and-derived.md) · [Exact action lookup](./../../reference/actions.md)

Aligned-array datasets use `editFlattenData({target?, fields?, as?, dependents?})` in the Full entry point.
Basic supports creation without expanding its public editing surface. Alias roles follow the original
input field, so alias changes rebind compatible direct consumers. When changing the number of selected
fields, provide a matching alias array. Generic `editDerivedData` accepts the same `flatten` definition.

Named lookups use `editLookupData({target?, field?, lookup?, dependents?})` in Full.
A supplied `lookup` replaces its whole reference definition. Revisions of either input
update the joined records and their consumers in dependency order. Change the primary
source through `reviseData`; generic transform definitions cannot replace `source`.

## Keeping rows identified across source revisions

`reviseData({source, id, values, schema?, keys?, rowMap?})` creates an immutable
snapshot and refreshes its consumers. `source` and `id` may be omitted when the
chart reads one source: `reviseData({ values })` revises that source and names
the revision itself (`sales2`, then `sales3`, for a source named `sales`), so
every later update is the same appended call. The marks always read the newest
revision, also when `source` names the original id:

<!-- snippet-context:start -->

> **Runnable complete example.** Run this standalone ES module; all data and imports are included.

<!-- snippet-context:end -->

```javascript
import { chart } from "ggaction";

const program = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ id: "sales", values: [{ month: "Jan", units: 4 }, { month: "Feb", units: 6 }] })
  .createBarPlot({ id: "bars", x: "month", y: "units" });

const march = program.reviseData({ values: [
  { month: "Jan", units: 4 }, { month: "Feb", units: 6 }, { month: "Mar", units: 5 }
] }); // revision "sales2"
const april = march.reviseData({ source: "sales", values: [
  { month: "Jan", units: 4 }, { month: "Feb", units: 6 }, { month: "Mar", units: 5 }, { month: "Apr", units: 8 }
] }); // revision "sales3": the bars draw these four rows
```

A source created with `keyField` or
`keyFields` keeps that definition. A source created with separate `keys`
requires a complete new `keys` array. Matching keys retain item identity even
when row order or values change; a removed key can reappear later.

For a source without explicit keys, replacement rows get new identities by
default. Pass `rowMap` to retain known correspondence: each output position
contains its old row index or `null` for a new row. The array must match the new
row count and cannot repeat old indices. Keyed sources reject `rowMap`.
Independent branches allocate distinct identities for new rows. Earlier
programs remain unchanged, and invalid mappings reject the whole revision.
For large sources, `reviseDataInSlices` from `ggaction` performs the same
revision in bounded host turns; see
[Data updates](../../data-updates.md#revise-a-source-and-its-dependent-chart).

For a live source created with `prepareDataUpdate`, use a prepared `revise`
request to reload its URL or name while retaining that binding. A direct
`reviseData` call with application-owned rows detaches the live binding after
consumer validation succeeds. The original snapshot retains its receipt; the
new rows are not recorded as a response from the old URL. An unused live output
can be removed with `removeData`, which also removes its binding.

## Editing derived data {#editing-derived-data}

Every standalone value-producing data action creates a logical dataset owner.
The owner ID remains stable while successful edits create immutable physical
revisions. Use the generic action when an editor must receive a complete
normalized transform definition:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `target: "twice"`.

<!-- snippet-context:end -->

```javascript
const revised = program.editDerivedData({
  target: "twice",
  definition: {
    type: "computed",
    as: "value2",
    expression: {
      op: "multiply",
      left: { field: "value" },
      right: { constant: 3 }
    }
  },
  dependents: "recompute"
});
```

`definition` contains only the requested public transform. It cannot contain a
dataset `id`, `source`, materialized `resolved` values, or a revision pointer.
The Complete transform may still use its own `values` domain because that field
is part of the transform rather than a dataset value envelope. Generic edits
replace the complete transform definition. Source replacement remains exclusive
to the compatibility-preserving `editBin2DData` API.

Focused editors accept partial transform changes and preserve every omitted
top-level decision:

| Transform family | Focused editor |
| --- | --- |
| computed | `editComputedData` |
| filter | `editFilteredData` |
| sort | `editSortedData` |
| fold | `editFoldData` |
| summary | `editSummaryData` |
| one-dimensional bin | `editBinData` |
| time unit | `editTimeUnitData` |
| window | `editWindowData` |
| density | `editDensityData` |
| stack | `editStackData` |
| regression | `editRegressionData` |
| interval | `editIntervalData` |
| ECDF | `editECDFData` |
| normalize | `editNormalizedData` |
| complete | `editCompleteData` |
| impute | `editImputedData` |
| pivot | `editPivotData` |
| lookup | `editLookupData` |
| flatten | `editFlattenData` |
| two-dimensional bin | `editBin2DData` |
| regression statistics | `editRegressionStatisticsData` |

`target` accepts the stable logical owner ID or the owner's current physical
revision ID. A focused action may omit it when the chart has one standalone
dataset of the kind it edits, so `editFilteredData({ oneOf: ["Japan"] })`
edits the chart's one filtered dataset. With none, the call is rejected with
code `missing-resource`; with several, it is rejected with code
`ambiguous-resource` and lists them in `candidates`. `editDerivedData` always
needs `target`. An older physical revision is stale
and rejects with `reason: "stale-revision"` and the current revision in `target`. A dataset produced privately inside a chart facade, such as
a dot plot's summary, is chart-owned and must be changed through that chart's
editor: the rejection carries `reason: "chart-owned"`, the plot in `target`,
and its editor in `use` (`editPlot`). A summary an extension action creates
with `createSummaryData` belongs to its author and is edited directly. At creation time, `source` accepts either an
ordinary physical dataset ID or a logical owner ID; a logical source always
resolves to its current revision at call time. Focused editors do not accept a
new `source` (except the separately documented `editBin2DData` compatibility API).
To replace source rows, append `reviseData({ values })`: it revises the source
and replays every transform derived from it, so the derivation is not rebuilt
by hand. Create a new source and a new derivation, then `bindMarkData` for
eligible independent marks, only when the marks should read a differently
structured pipeline.

`dependents` defaults to `"recompute"`: datasets derived from the edited one
follow the edit, and the entire downstream closure is revised in deterministic
topological order. Pass `dependents: "reject"` to make the edit fail atomically
when a derived dataset reads the target. The editor first
builds and validates a speculative program. Only then does it record the same
revisions in the returned program, rebind all direct marks and known stored data
references, and release obsolete physical revisions in reverse topological
order. A cycle or an unsupported internal transform aborts the operation without
altering the input program.

Output names are tracked by semantic role. Renaming a role updates downstream
field references and visual encodings when the old name has one unambiguous
meaning. A rename rejects if the old output name is shared by several roles or
if a downstream expression contains a field reference that cannot be rewritten
safely. Mode changes clear fields owned by the previous mode before the new
definition is normalized. In focused weighted editors, `weight: false` removes
an existing weight; omission preserves it.

## `editSortedData({ target?, sortBy, dependents? })` {#edit-sorted-data}

Replace the complete sort-key list for an existing sorted-data owner. Omitted
keys are not merged because their precedence is part of the ordering meaning.
The edit creates a new immutable physical revision, preserves the logical owner,
and follows the same stable comparison and null-placement rules as
`createSortedData`. Downstream derived data advances with the new row order
unless you pass `dependents: "reject"`.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `ordered` from that setup. It refers to `target: "orderedSales"`.

<!-- snippet-context:end -->

```javascript
const descending = ordered.editSortedData({
  target: "orderedSales",
  sortBy: [{ field: "revenue", order: "descending" }]
});
```

An edit must change the requested transform or source. A semantic no-op throws
before creating a revision. Successful revisions use deterministic IDs of the
form `<owner><Role>Revision<n>`. Generated IDs skip existing datasets, names
reserved by other revisions in the same edit, and logical names that still
identify a dataset after an edit. Earlier `ChartProgram` values remain unchanged.
The returned program keeps the previous current dataset unless it pointed at the
edited current revision, in which case it moves to the new revision.

The following chain demonstrates rejection by default, downstream replay, and
logical-source reuse:

<!-- snippet-context:start -->

> **Expected error.** Not a complete program: it continues the setup described in this section. It refers to `source: "raw"`; `source: "twice"`; `target: "twice"`.

<!-- snippet-context:end -->

```javascript
const before = chart()
  .createData({ id: "raw", values: [{ x: 1 }, { x: 2 }, { x: 3 }] })
  .createComputedData({
    id: "twice",
    source: "raw",
    as: "scaled",
    expression: {
      op: "multiply",
      left: { field: "x" },
      right: { constant: 2 }
    }
  })
  .createSummaryData({
    id: "average",
    source: "twice",
    aggregates: [{ op: "mean", field: "scaled", as: "mean" }]
  });

// Expected failure: an existing descendant requires an explicit replay policy.
try {
  before.editComputedData({ target: "twice", expression: {
    op: "multiply", left: { field: "x" }, right: { constant: 3 }
  } });
} catch (error) {
  console.log(error.message);
}

const after = before.editComputedData({
  target: "twice",
  expression: {
    op: "multiply",
    left: { field: "x" },
    right: { constant: 3 }
  },
  dependents: "recompute"
});

// before still has mean 4; after has mean 6.
// A later source: "twice" resolves to the new current revision in after.
```

## `removeData({ id })` {#removedata-id}

Full programs can delete one named dataset after its final live consumer has
been removed:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `target: "temporaryPoints"`.

<!-- snippet-context:end -->

```javascript
const cleaned = program
  .removeMark({ target: "temporaryPoints" })
  .removeData({ id: "temporaryRows" });
```

The ID is always explicit. `removeData` does not infer the current dataset and
does not support batches, cascading deletion, or `force`. It rejects a dataset
still used by a mark, another derived dataset, a retained facet recipe, or a
chart-owned statistical resource. The error lists each owner and its exact
reference path, so callers can remove or rebind those consumers first. A
chart-owned dataset itself is removed with its plot: the rejection names
`removeMark` in `use` and the plot in `target`.

A current-data pointer alone does not keep a dataset alive. Successful removal
clears that pointer without selecting a replacement. Historical action traces
also do not keep resources alive. A standalone logical transform can be removed
by its logical ID after its final consumer is gone; its current revision and
owner record are deleted together while its upstream source remains.

Removal changes no graphics, domains, layout, or composition children. It is
available from `ggaction` and absent from `ggaction/basic`. Concat parents do not
offer cross-child removal; call the action in the program that owns the resource.
