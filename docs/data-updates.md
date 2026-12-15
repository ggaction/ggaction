---
layout: default
title: Data Updates and Live Refresh
---

# Data Updates and Live Refresh

Source dataset values are immutable after creation. `createData` copies and freezes
caller-owned rows. To change what a chart shows, append
`reviseData({ values })`: it adds a fresh source snapshot and updates the chart
that reads it. The chart does not have to be rebuilt from its first call.

## Choose an update path

| Change | Action or workflow | Prerequisite |
| --- | --- | --- |
| CSV/JSON, named, or URL data | `prepareDataUpdate` then `applyDataUpdate` | Explicit host loader and current request token |
| New rows with compatible fields | `reviseData({ values })` | The chart reads one source, or `source` names it; dependent transforms remain valid |
| Large compatible row refresh | `reviseDataInSlices(program, options, { sliceMs?, signal? })` | Same as `reviseData`; await the promise |
| Scalar input change | `editParameter({ target, value })`, or a prepared parameter request for URL sources | Existing parameter |
| Attached live chart | `setData(rows)` from [`ggaction/live`](./api/live.md) | Runs `reviseData` and animates the change |
| New rows carry another field to show | `reviseData({ values })`, then `editPlot({ value: field })` or an `encode*` call | The rows still have every field the chart reads |
| Field names change | `createData({ id, values })`, then `editPlot({ data: id, category, value })` naming the new fields | A new dataset `id`; `reviseData` rejects rows that lack a field the chart reads |
| The chart should be another kind | `switchMark({ to })` | A plot made by a `create*Plot` action; see [Editing a Chart](./editing-charts.md#revise-or-redraw-any-plot) |
| Transform parameters change | The owning `edit*Data` action | Existing logical transform ID and valid options |
| One mark should use independent data | `createData` then the mark's data editor | Explicit target and a compatible replacement schema |

## The common case: replace the rows

Most updates replace the rows of a chart with new rows that have the same
fields:

- On a page with an attached [live chart](./api/live.md), call
  `chart.setData(rows)`. It finds the current data for you and animates the
  change.
- With an immutable program, call `program.reviseData({ values: rows })` and
  render the returned program. Every later update is the same call: it revises
  the data the chart reads now, whatever updates came before it.

Give the rows a `keyField` in `createData` when the marks should move between
updates. Without keys, an animated update fades the old marks out and the new
ones in. Use the prepared path below only when the data arrives as CSV or JSON
text, comes from a URL, or must be loaded and checked before it is applied.

## Prepare and apply source data {#prepare-and-apply-source-data}

This complete ES module prepares inline CSV, builds a chart, and refreshes its
source. The host supplies text explicitly; the same callback boundary can load
application-owned files or network responses.

```javascript
import { chart, prepareDataUpdate } from "ggaction";

let program = chart();
let currentToken = "initial";
const initial = await prepareDataUpdate(program, {
  kind: "create", id: "sales", keyField: "quarter",
  source: {
    kind: "named", name: "sales-table", format: "csv",
    parse: { revenue: { type: "number" } }
  }
}, {
  requestToken: currentToken,
  resolveNamed: () => ({ text: "quarter,revenue\nQ1,12", mimeType: "text/csv", encoding: "utf-8" })
});
program = program.applyDataUpdate({ prepared: initial, requestToken: currentToken })
  .createCanvas()
  .createBarPlot({ data: "sales", x: "quarter", y: "revenue", guides: false });

async function refreshSales(text, token, snapshotId) {
  currentToken = token;
  const prepared = await prepareDataUpdate(program, {
    kind: "revise", target: "sales", id: snapshotId
  }, {
    requestToken: token,
    resolveNamed: () => ({ text, mimeType: "text/csv", encoding: "utf-8" })
  });
  program = program.applyDataUpdate({ prepared, requestToken: currentToken });
}

await refreshSales("quarter,revenue\nQ1,15\nQ2,20", "refresh-1", "salesUpdated");
```

Each request uses a fresh application token and snapshot ID. The final line of
`refreshSales` reads the current variables after awaiting. If another request
or chart action has advanced them, the older result fails instead of replacing
the latest chart. Catch that failure in the host when stale requests are expected.

Full supports source refresh and parameter requests; Basic supports creation.
A parameter request has `{ kind: "parameter", target, value }` and refreshes
all URL sources that use it together with their computed consumers. The host
must supply `load` for URL data and `resolveNamed` for named data. URL response
bytes are never fetched implicitly. See the
[prepared data reference](./api/data/source-and-derived.md#prepared-data-updates)
for parsing, callback payloads, keys, abort and scope rules.

## Revise a source and its dependent chart

`reviseData({ values })` is a Full-entry action. It revises the data the chart
is drawn from, so a call does not need to know which revision is current:

- `source` names the data. Omit it when the chart's marks read one source.
  The ID of an earlier revision means its current revision, so
  `reviseData({ source: "sales", values })` keeps working after earlier updates.
  A chart that reads several sources needs `source`; the error lists them in
  `candidates`.
- `id` names the new revision. Omit it and the revision is named after the
  source's first ID (`sales`, then `sales2`, `sales3`). A given `id` must be
  fresh.

The action retains the original rows and creates an immutable revision. Derived transforms, marks, scales, guides, labels, selections, and
highlights follow the new source while stable chart IDs and explicit styles remain.

```javascript
import { chart } from "ggaction";

const before = chart()
  .createCanvas()
  .createData({ id: "sales", values: [{ quarter: "Q1", revenue: 12 }] })
  .createBarPlot({ x: "quarter", y: "revenue", guides: false });
const after = before.reviseData({
  values: [{ quarter: "Q1", revenue: 15 }, { quarter: "Q2", revenue: 20 }]
});
// The same revision with both IDs spelled out:
// before.reviseData({ source: "sales", id: "sales2", values: [...] });
```

Invalid rows, missing fields, incompatible selections, or failed materialization
reject the whole revision; `before` remains usable. Old source snapshots are not
deleted automatically. Standalone derived-data definitions keep their existing logical
editor targets.

`reviseDataInSlices(program, options, { sliceMs?, signal? })` from `ggaction`
returns the same revision, or rejects with the same error, as
`program.reviseData(options)`. Large revisions run in synchronous slices and
yield to the host between them; `sliceMs` is an integer from 1 to 1000 (default
40). Aborting `signal` rejects with its reason and leaves `program` unchanged.
Unit charts revise their rows, derived data, scales and point marks in batches
of 1,024 rows. Other mark families and facet revisions each run as one step, so
their pause grows with the row count. A slice ends at the first batch boundary
after `sliceMs`, so a pause can exceed `sliceMs` by one batch plus host garbage
collection. Plain data options, rows included, are copied and frozen before the
call returns, so later changes to them do not affect the pending revision. The
copy counts toward the first slice, which can therefore exceed `sliceMs` for
very large inputs. See [Performance](./performance.md#keep-large-updates-responsive)
for measured limits.

```javascript
import { chart, reviseDataInSlices } from "ggaction";

const program = chart()
  .createCanvas()
  .createData({ id: "sales", values: [{ quarter: "Q1", revenue: 12 }] })
  .createBarPlot({ x: "quarter", y: "revenue", guides: false });
const revised = await reviseDataInSlices(program, {
  source: "sales",
  id: "salesUpdated",
  values: [{ quarter: "Q1", revenue: 15 }, { quarter: "Q2", revenue: 20 }]
}, { sliceMs: 10 });
```

Retained-source facets, facet grids, and repeats rederive their cells using the
existing recipe, including its selected values and fields. They do not add new
facet categories automatically. On a concat parent, `reviseData({ values })`
with no view named revises every child view that accepts the rows, as other
appended calls do (see
[Compositions of charts](./editing-charts.md#compositions-of-charts)). To put a
separately built program in a child's place, pass it to
`replaceCompositionChild({ target, program })`.

An unused source dataset can be removed with
[`removeData`](./api/data/revisions-and-removal.md#removedata-id); removing the resource does
not mutate its values in an earlier snapshot.

## Rebuild from source rows

No row update requires a rebuild: `reviseData({ values })` and the calls in the
table above are appended to the program you have. Building the whole chart in
one function is still a reasonable host pattern when that function is the only
place the chart is defined, for example when every refresh also passes a new
logical width.

In this integration example, `loadSales()` and the 2D `context` are supplied
by the host application; `chart`, `render`, and the immutable program are the
ggaction boundary. The explicit `margin` is optional; the default layout makes
room for the legend without it.

```javascript
import { chart, render } from "ggaction";

function buildSalesChart(values, width = 720) {
  return chart()
    .createCanvas({
      width,
      height: 420,
      margin: { top: 35, right: 130, bottom: 60, left: 70 }
    })
    .createData({ values })
    .createLinePlot({
      x: { field: "date", fieldType: "temporal" },
      y: "sales",
      color: "region"
    });
}

let rows = await loadSales();
let program = buildSalesChart(rows);
render(program, context);

async function refresh() {
  const nextRows = await loadSales();
  const nextProgram = buildSalesChart(nextRows);
  rows = nextRows;
  program = nextProgram;
  render(program, context);
}
```

This makes update ownership explicit. If loading or construction fails, the
previous `rows` and `program` remain valid and can stay on screen.

## What can be revised in place

“In place” still means a new immutable `ChartProgram`. Actions such as
`editCanvas`, encoding edits, scale edits, guide edits, `editBin2DData`,
`editRegression`, `editHorizon`, and other documented lifecycle operations can
revise existing semantic resources and rematerialize their consumers. They do
not replace the rows of a source dataset.

`bindMarkData({ target, data })` can move one independent mark to another
existing materialized dataset. It preflights the mark's fields, scales, guides,
labels, selections, and highlights before returning the revised program.
Composite charts keep their source changes in the corresponding aggregate edit
action so all owned layers change together.

Use `reviseData` when the new rows still have the fields the chart reads. When
they do not, `reviseData` is rejected and the earlier program stays valid: add
the rows with `createData({ id, values })` and append
`editPlot({ data: id, ... })` with the new field names. When the chart itself
should change, append `editPlot` or `switchMark`.

## Async update policy

- Give each refresh a monotonically increasing request ID or abort signal so a
  slow older response cannot overwrite a newer program.
- Validate rows before committing the new snapshot. A failed action leaves the
  previous program untouched.
- Debounce high-frequency feeds according to the product's acceptable
  staleness. Each update produces a new immutable snapshot; even
  [`ggaction/live`](./api/live.md) and interaction sessions commit whole
  revisions rather than streaming individual rows. For an attached browser
  chart, `setData(rows)` revises and animates the change; use
  [`planTransition`](./api/animation.md) to animate between two revisions yourself.
- Only `reviseDataInSlices` and `loadProgramInSlices` yield during work.
  `applyDataUpdate`, parameter and derived-data edits, and `ggaction/live`
  `setData`/`load` run synchronously.
- Revise once for a batch, with one `reviseData({ values })` that carries all
  rows. Do not call `createData` once per row or grow a trace as an event log.
- Keep the current logical size in host state so data refresh and responsive
  layout use the same build function.

## Derived data

Derived datasets record one normalized transform and source provenance.
Higher-level materializers create concrete derived values. For compatible source updates, `reviseData` replays dependent transforms and rematerializes consumers in a new snapshot. Rows that lack a field a transform or encoding reads are rejected; add them as a new dataset and point the plot at it with `editPlot({ data, ... })`. Use a focused transform editor to change its configuration, or `bindMarkData` to attach an independent dataset. Earlier snapshots remain immutable.

## Save and restore snapshots

Use `getDatasetSchema`, `describeAction`, `comparePrograms`, and
`inspectProgram` from `ggaction/inspection` to inspect data contracts, discover
action metadata, compare immutable revisions, and calculate bounded chart
summaries without reaching into private state. Inspection never mutates the
program and reports unsupported or malformed structures explicitly.

The browser-safe `ggaction/persistence` entry stores either an editable program
or its concrete graphics. This standalone example needs no filesystem or DOM:

```javascript
import { chart } from "ggaction";
import {
  serializeProgram, deserializeProgram, serializeGraphic, deserializeGraphic
} from "ggaction/persistence";
import { renderToSVG } from "ggaction/svg";

const original = chart()
  .createCanvas()
  .createData({ values: [{ x: 1, y: 2 }, { x: 2, y: 5 }] })
  .createScatterPlot({ x: "x", y: "y" });
const saved = serializeProgram(original);
const restored = deserializeProgram(saved);
const edited = restored.editPointMark({ fill: "red" });
const renderOnly = deserializeGraphic(serializeGraphic(edited));
const svg = renderToSVG(renderOnly);
```

`serializeProgram(program): string` accepts a built-in Full or Basic program.
`deserializeProgram(text)` returns an immutable program of the entry that saved
it: a Basic program's snapshot records `"entry": "basic"` and loads as a Basic
program again, and every other snapshot loads as a Full program. To continue a
restored Basic program with every action, pass it to `chart(program)` from
`ggaction`. It preserves semantic state, concrete
graphics, resolved scales, materialization settings, context, trace, retained
children, and composition state. It does not replay actions or recalculate the
chart. Subsequent edits use the restored settings and leave the saved snapshot
unchanged. Partial authoring states can be saved; restoring one does not supply
missing Canvas dimensions or other prerequisites.

`loadProgramInSlices(text, { sliceMs?, signal? }): Promise<ChartProgram>`
restores the same editable snapshot in short synchronous slices so a large
chart does not block the page. It returns the same program, and rejects with
the same error, as `deserializeProgram`. Validation and restoration run in
batches of 1,024 rows; a slice ends at the first batch boundary after `sliceMs`
(an integer from 1 to 1000, default 40) and then yields to the host before
continuing. Host garbage-collection pauses are included, so at 100,000 rows
expect occasional pauses above 50 ms (see [Performance](./performance.md#known-limits)). Aborting `signal` rejects with its reason and returns
no program. The snapshot text is a string and cannot change during the load.

```javascript
import { chart } from "ggaction";
import { serializeProgram, loadProgramInSlices } from "ggaction/persistence";

const saved = serializeProgram(chart().createCanvas()
  .createData({ values: [{ x: 1, y: 2 }, { x: 2, y: 5 }] })
  .createScatterPlot({ x: "x", y: "y" }));
const program = await loadProgramInSlices(saved, { sliceMs: 20 });
```

`serializeGraphic(program): string` accepts an object with `graphicSpec`.
`deserializeGraphic(text): Readonly<Pick<ChartProgram, "graphicSpec">>` returns
only the immutable graphics wrapper accepted by Canvas, SVG, PNG, and PDF
renderers. It has no authoring methods or source data. Concrete property and
tree validation applies to both formats; normal renderer requirements still
apply to unfinished graphics.

The host owns storage and transport of the returned strings. Both restore
functions validate the envelope, and editable restoration additionally checks
resource references, owner identities, trace structure, and registered
extensions. Import required extension packages before restoring their programs.
Unknown extensions, unregistered custom subclasses or trace operations, and
open action stacks are rejected; a trace operation this version does not have
is `unsupported-format` with `reason: "unknown-action"`. A program keeps only
its current resources between calls (`currentData`, `currentMark`,
`currentCoordinate`, `currentScale`, `currentGuide`, `currentSelection`,
`currentResources`, and a composition's `compositionCollectedLegends`); any
other `context` key is rejected with `reason: "unknown-context"`, so a flag an
action sets for its own steps never changes what a restored program does. The format cannot load code, import packages,
or execute saved trace arguments. Custom subclass restoration adapters are not
available.

### Snapshot formats

Each JSON envelope has exactly these keys:

```text
{ schemaVersion: 4, kind: "editable", packageVersion: string,
  extensions: string[], payload: EncodedValue }
{ schemaVersion: 1, kind: "graphic", packageVersion: string,
  extensions: string[], payload: EncodedValue }
```

Editable snapshots use schema version 4 to preserve row identities, shared lineage
and typed selection resources. Versions 1, 2 and 3 remain readable. The reader
validates each historical format before migration; version 1 additionally infers
or derives missing dataset schemas. Derived values and saved provenance must
agree with their inputs. Ambiguous or malformed correspondence is rejected.
Historical namespaces are deterministic from the original envelope and child path;
no row field is silently treated as a key. Saved graphics are preserved, and
migration does not replay actions or redraw a chart. Graphic snapshots remain
version 1 and may carry optional concrete item identity metadata.
Compound paths, explicit fill rules and path owner clips round-trip unchanged in
current editable and graphic snapshots. Legacy editable versions 1–3 retain
their historical single-subpath grammar and reject these newer features.
Older runtimes are not forward-compatible with the extended concrete grammar.
Parameter resources and version 2 expressions also require editable schema 4.
Restoration checks their scalar types, expression fields, and exact parameter
revision vectors without evaluating expressions or making resource requests.
Malformed, missing, duplicate, extra, and stale parameter inputs reject; legacy
versions 1–3 cannot carry these newer parameter or expression payloads.
`packageVersion` records the producer version; `schemaVersion` determines the
format. Other schema versions are rejected. `extensions` contains the exact
registered extension names required by the editable action traces, including
children; graphic snapshots use an empty array. The editable payload uses the
canonical keys `semanticSpec`, `graphicSpec`, `resolvedScales`,
`materializationConfigs`, `children`, `compositionSpec`, `context`, `trace`, and
`actionStack`. Children recursively use the same state shape. The stack must be
empty; aliases and private action counters are not persisted. The graphic
payload is `graphicSpec` itself.

Editable versions 3 and 4 wrap encoded values as `["shared", arrays, root]`.
Arrays with at least 32 entries are interned by their exact tagged contents;
`["reference", index]` reuses an earlier array. Array definitions may refer only
to previously defined arrays, so cycles and forward references are invalid.
Restoration retains immutable shared arrays across children; editing one child
still leaves its siblings and earlier programs unchanged. No rows are discarded
and no statistical operation is rerun to reduce storage.

The tagged value codec preserves values that plain JSON would lose:

| Value | Encoded representation |
| --- | --- |
| String, boolean, null, finite number except negative zero | Unchanged |
| Array | `["array", EncodedValue[]]` |
| Plain object | `["object", [string, EncodedValue][]]` |
| Undefined | `["undefined"]` |
| Bigint | `["bigint", decimalString]` |
| NaN, positive/negative infinity, negative zero | `["number", "NaN" \| "Infinity" \| "-Infinity" \| "-0"]` |
| A hole in a nested sparse array | `["hole"]`, only inside an array payload |

Dataset row arrays must still be dense arrays of plain rows. Nested cell arrays
can preserve holes. Tag-like user arrays remain ordinary encoded arrays, so
user data cannot collide with the codec. Object keys, including `__proto__`, are
restored as own properties. Duplicate keys, invalid tuples/tags, and malformed
bigint literals are rejected. Symbols, functions, class instances, cycles,
non-enumerable object properties, and named array properties cannot be saved;
codec errors identify their location. Shared subobjects are stored by value,
not as an object-identity graph.

## Related

[Source and derived data](./api/data/source-and-derived.md) ·
[ChartProgram and immutability](./concepts/chart-program.md) ·
[Responsive charts](./responsive-charts.md) · [Errors and recovery](./errors-and-recovery.md) ·
[Live charts](./api/live.md) · [Animation](./api/animation.md)

Full row contributions add storage proportional to the actual lineage. Shared
arrays avoid duplicating complete source tables across facets. The regression
fixture with 31,800 rows and 106 area panels remains below 22 MB as an editable
snapshot, including all row lineage and concrete identity references.
