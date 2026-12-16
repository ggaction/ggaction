---
layout: default
title: Program Inspection
---

# Program Inspection

Inspection answers "what does this chart contain?" without changing it: which
datasets, marks, scales, and guides it has, how many items each mark draws, and
what a call would do before you append it. Import it from `ggaction/inspection`;
it works in the browser and in Node.js.

Inspection never changes the program, its trace, or its drawn graphics.
`describeAction` runs the call it describes by default, on the immutable
program, so the run changes nothing; `execute: false` skips the run. Every returned object is immutable and carries `version: 1`
where its shape may change. Comparing two programs reuses the parts they share,
so repeated comparisons stay fast and exact.

```javascript
import {
  getDatasetSchema,
  describeAction,
  comparePrograms,
  inspectProgram,
  listPlots,
  getPlotComposition
} from "ggaction/inspection";
```

## Complete inspection workflow

Run as a Node.js ES module or in a browser bundler. No rendering context is needed.

```javascript
import { chart } from "ggaction";
import { comparePrograms, getDatasetSchema, inspectProgram } from "ggaction/inspection";
const before = chart().createCanvas()
  .createData({ id: "sales", values: [{ x: 1, y: 2 }, { x: 2, y: 3 }] })
  .createScatterPlot({ id: "points", x: "x", y: "y" });
const after = before.editPointMark({ target: "points", opacity: 0.35 });
const schema = getDatasetSchema(after, { data: "sales" });
const comparison = comparePrograms(before, after);
const report = inspectProgram(after, { target: { kind: "mark", id: "points" } });
console.log(schema, comparison, report);
console.log(before === after); // false: both revisions remain available
console.log(after.graphicSpec.objects.points.items.every(item => item.properties.opacity === 0.35)); // true
```

The dataset still has two rows and the same x/y fields; the comparison reports a
style change, and inspection reports the concrete point items. Inspect the returned
coverage flags before making claims about pixel visibility.

## List the plots of a program

```javascript
import { chart } from "ggaction";
import { getPlotComposition, listPlots } from "ggaction/inspection";
const program = chart().createCanvas()
  .createData({ id: "sales", values: [{ region: "A", sales: 3 }, { region: "B", sales: 5 }] })
  .createDotPlot({ id: "dots", category: "region", value: "sales", summary: "mean" });
const [plot] = listPlots(program);
console.log(plot.kind, plot.roles); // "dot" { category: "region", value: "sales", aggregate: "mean", orientation: "horizontal" }
console.log(plot.edit); // { plot: "editPlot", switch: "switchMark", remove: "removeMark" }
const composition = getPlotComposition(program, { target: "dots" });
console.log(composition.ownedData); // ["dotsSummaryData"]
```

`listPlots(program, { childPath? })` returns one entry for each plot of the
program, read from the record its create action left
(`materializationConfigs.plots`, typed as `PlotRecord`). Parts a plot draws
(whiskers, caps, regression lines, labels), overlays and chart notes are
listed under their plot, never as plots of their own. Each entry has:

- `id`, `kind` and `mark` — the plot, its kind (`bar`, `dot`, `box`, …) and its
  mark type. `recorded: false` marks a mark built with encoders, which has no
  record; `editPlot` revises it as it revises a recorded plot, so its
  `edit.plot` is `editPlot` too.
- `action` and `request` — the create action and the request it holds now,
  after every `editPlot` and `switchMark`.
- `roles` — one role map for every kind: `category` (or `x`/`y` for a
  continuous position), `value`, `aggregate`, `color` and `orientation`.
- `parts` — `{ role, id, of? }` for each owned mark, and `data`, `ownedData`
  and `scales` — the dataset it reads, the datasets it made, and its scales.
- `edit` — the actions that revise it: `plot`, `switch` and `remove`.
- `childPath` — on a composition (`hconcat`, `vconcat`), the plots of every
  view are listed after the program's own, each with the path of its view.
  Name such a plot with `target: { childPath, id }`. A facet draws its source
  in every cell, so its plots are the source's.

`getPlotComposition(program, { target })` returns the same entry as `plot`,
the datasets the plot made as `ownedData`, and, on a channel read from a
summary, `summary: { data, owner, use }`. `owner: "chart"` means the plot made
the summary; change it with `editPlot`. `owner: "user"` means you made it with
`createSummaryData`; change it with `editSummaryData`.

## List every resource with its editor

```javascript
import { chart } from "ggaction";
import { listResources } from "ggaction/inspection";
const program = chart().createCanvas()
  .createData({ id: "sales", values: [{ region: "A", sales: 3 }, { region: "B", sales: 5 }] })
  .createBarPlot({ id: "bars", x: "region", y: "sales" });
const scale = listResources(program).find(entry => entry.kind === "scale" && entry.id === "y");
console.log(scale.edit, scale.address); // "editScale" { target: "y" }
const next = program[scale.edit]({ ...scale.address, domain: [0, 10] });
```

`listResources(program, { childPath? })` lists everything the program draws
from, by the id you wrote: plots (`kind: "plot"`, with `plotKind` and
`switch`), marks that are no plot of their own (parts with the `plot` they
belong to, overlays, notes), datasets (`owner` names the plot that derived
one), scales, coordinates, guides (`axis.x`, `grid.horizontal`,
`legend.color`, `title`) and stored resources. Each entry names the call that
edits it (`edit`), the call that removes it (`remove`) and the options that
name it in those calls (`address`; `removeOptions` when removal names it
otherwise, as `removeLegend({ channels })` does). A part is edited and removed
through its plot. `usedBy` lists what still reads a dataset, scale or
coordinate: its removal is refused until nothing does. A composition lists
each view's resources with their `childPath`.

## Read a dataset contract

```javascript
const { data, schema } = getDatasetSchema(program, { data: "sales" });
```

The explicit dataset ID can be a logical derived-data owner or its current
physical revision. The result reports the resolved ID and normalized schema.
`completeness: "unknown"` means the library cannot prove field availability;
it is different from a known schema whose `fields` array is empty. Use
`childPath` to address a dataset inside a composition. Without `data` the call
throws a `TypeError` with code `invalid-option`, `optionPath: "data"`, and the
dataset ids as `candidates`.

## Read a projection view

`getProjectionView(program, { target?, childPath? })` returns a frozen snapshot:
`{projection:{kind:"projection",id,revision},parameters,viewport}`. Target inference follows the
current or unique named projection. `childPath` addresses an explicit composition child. The
parameters include resolved scale and translation for a fitted projection. The viewport is the
current plot rectangle in logical CSS pixels, or `null` if no Canvas exists yet.

Import the query from `ggaction/inspection`. Save its `parameters` and supply them as the explicit
`initial` value of [navigateProjection reset](./api/geometry.md#navigateprojection). The snapshot
adds no action or persistent camera state and does not restore an old live fit dependency.

## Expression functions

`getExpressionFunctions({ registry? })` reads the immutable closed expression
registry without a program or evaluator. The default and only supported registry
is `standard@1`. Each descriptor provides `name`, minimum/maximum argument counts
(`min`/`max`), input and output types, and any option family. Unknown registry names,
unknown options, and an explicitly undefined registry reject.

Import `getExpressionFunctions` from `ggaction/inspection`, then call
`getExpressionFunctions().find(item => item.name === "sqrt")`. The descriptor
has `min: 1`, `max: 1`, `inputs: ["number"]`, and `output: "number"`.

[Version 2 expressions](./api/data/expressions-and-normalization.md#version-2-expressions)
use these names. Computed calculation reports include their registry, evaluated and
missing row counts, numeric failure counts, and exact parameter input revisions.

## Preflight an action

```javascript
const description = describeAction(program, {
  action: "encodeShape",
  target: { kind: "mark", id: "points" },
  options: { field: "category" }
});
```

`parameterDefinitions` comes from the same generated action-card and type
contract as the public reference. Required options, unknown options, an
explicit target mismatch, known missing fields, and supported mark-family
constraints use the same appearance-channel policy as the actual encoding actions
(including Rect opacity and stroke width) and appear in `requirements`, `checks`, and structured `findings`.
`applicability: "supported"` means the call runs on this program: static checks
cannot see what layout, data and earlier steps decide, so `describeAction` also
runs the call. A program is immutable, so the run changes nothing either way.
`execute: false` asks for the static checks alone; a call that passes them then
reads `unverified`, never `supported`, since it was not run. Registered extension
actions with no built-in descriptor return `unverified`.

Each definition's `kind` follows the option's declared type: a field name
(`field`), an id of a resource the chart has (`resource`; the `id` a create
action takes is a `string`), or `object` when the type takes values of several
kinds (`margin: number | { top, … }`, `responsive: false | { … }`), with the
literal values it takes as `choices`. For a plot's editors (`editPlot`,
`switchMark`, `editEndpointPlot`, `editBoxPlot`, …) the options follow the
action that made the target plot: `active: false` marks an option that plot
does not take (`start` and `end` on a dot plot), and `current` is the value
its request holds now. An extension states its options in
`action({ op, description, options })` by name or as
`{ path, kind, required, choices }`, and `describeAction` reports them so.
`editableVia` names the actions that change or remove what a built-in action
makes (`["editRegression", "removeRegression"]` for `createRegression`).
`layer` says what kind of call it is (`"user-facing"`, `"advanced"`,
`"primitive"`), and a step the library's own actions take (`rebindLayerData`,
`materializeBoxPlot`) is `unsupported` with `reason: "internal-action"`.
Options an ordinary request never states (`prepared`, `requestToken`,
`dependents`, `sourceBinding`, `population`, `scaleDomain`) are listed by name
in `advancedOptions` and described only when the call states one; their cards
mark them `advanced: true`. `listActions()` lists every built-in action the
same way, with `layer`, `entryPoints`, `wraps`, `lifecycle`, `editableVia` and
`advancedOptions`; a step the library's own actions take has
`layer: "internal"`.

```javascript
const check = describeAction(program, {
  action: "editXAxisTicks",
  options: { count: 3 },
  execute: true
});
// On a chart whose x axis shows categories:
// check.applicability === "incompatible"
// check.checks.find(item => item.name === "execution").findings[0]
//   -> { reason: "discrete-axis", message: "... pass values to choose which, or set count on the y axis." }
```

A passing run reports the `execution` check as `passed`; a failing one carries
the error message, its `code` and `reason`, the failing `operation` and, when
the library knows it, the action to `use` instead and its `candidates`. A
passing call that names no `target` adds a `target` check naming each mark it
changed (`code: "resolved-target"`, the mark in `resource`): `reason:
"current-mark"` when that is the mark made last, `"only-candidate"` when it is
the one mark the action applies to; on a chart with several plots
`candidates` lists them. With `execute: false` only the static
checks run, and the `execution` check stays `not_run`.

Literal comparison values in `filterMarks`, `selectMarks`, and `editMarkSelection`
are not field references. Their `field` option selects the column; a string
`value` such as a category name is checked as a literal.

## Compare immutable revisions

```javascript
const comparison = comparePrograms(before, after);
const dataScoped = comparePrograms(before, after, {
  target: { kind: "data", id: "sales" }
});
```

The full comparison includes datasets and values, layer order and bindings,
scales, coordinates, guides, Canvas settings, composition intent, and
user-authored appearance. Title position, alignment, and typography are included
even when the title text is unchanged. It ignores trace-only IDs, current selection context,
and cache identity. Changes are classified as `data`, `binding`, `structure`,
`scale`, `guide`, or `style`. A targeted comparison also includes changed
downstream consumers and sets `completeProgramComparison: false`.

Each modified resource lists `differences`: every changed path with its value
`before` and `after` (`{ path: "config.barAppearance.fill", after: "red" }`
for `editBarMark({ fill: "red" })`). A mark's drawn items are listed only when
nothing else about it changed; an array longer than 16 items is shown as
`{ length }`, and `truncated: true` says more than 24 paths changed.

Each call you wrote is kept on the program's trace with the options as you wrote
them, when they are plain data of no more than 4096 values. `recordedCalls(program)`
from `ggaction/persistence` returns them in order as `{ action, options }`;
calling each on a new `chart()` gives a chart that `sameChart` finds equal. A
call that took a large dataset, a program or a function is
`{ action, replayable: false, summary }`, with the bounded summary the trace
keeps for it.

## Compare chart meaning

Two programs built by the same calls, a replayed program, or a saved program
loaded again allocate their own dataset lineage, generated row keys and the
graphic IDs derived from them. `sameChart` ignores that identity and compares
what the programs say and draw.

```javascript
import { chart } from "ggaction";
import { programMeaning, sameChart } from "ggaction/inspection";

const rows = [{ month: "Jan", sales: 12 }, { month: "Feb", sales: 18 }];
const build = () => chart()
  .createCanvas({ width: 480, height: 300 })
  .createData({ values: rows })
  .createBarPlot({ x: "month", y: "sales" });

const first = build();
const second = build();
const same = sameChart(first, second);
const titled = sameChart(first, second.createTitle({ text: "Sales" }));
const meaning = programMeaning(first);
```

`same` is `true` and `titled` is `false`. `programMeaning` returns the frozen
`semanticSpec`, `graphicSpec`, `compositionSpec` and `children` with allocated
identity removed; trace, current selection context, settings and caches are not
part of it.

## Inspect concrete results

```javascript
const report = inspectProgram(program, {
  target: { kind: "mark", id: "points" }
});
```

Each owner view separates source rows, logical items, concrete primitives, and
statically visible candidates. Flags distinguish zero opacity, zero size,
outside-Canvas bounds, and rows removed by `missing: "skip"`. Line and Area
counts use series grain. Guides have separate views so axis or legend items do
not inflate data-mark counts. Stored statistical calculation reports appear in
`calculations`.

The inspection checks concrete structure and finite geometry where the graphic
contract supports it. It does not claim raster-pixel visibility, occlusion, or
exact font ink bounds; those checks remain `not_run` and make
`coverage.partial` true. A malformed graphic hierarchy is rejected rather than
reported as a valid partial result.

`findings` also reports decisions the chart kept that you may want to revisit:
`canvas-grown` when the Canvas grew past the size you asked for, and the
`authored-state-kept` findings. Reason `axis-title-kept` is an axis title you
wrote that stayed through a plot edit that changed the variable the axis
shows; its `use` names `editXAxisTitle` or `editYAxisTitle`. A decision about
something an edit took away for now waits and applies again when that thing
is back: `order-waiting` (a category order whose field no position shows),
`legend-title-waiting` (a legend title whose field is no longer encoded),
`part-paint-waiting` (paint of a part turned off or drawn as another mark
type) and `binding-waiting` (data bound to a part). Each names the plot in
`resource` and the call that brings the decision back in `use`.

Before anything is rendered, `findings` says what will not draw as asked:
`empty-mark` (reason `no-items`) for a mark that draws nothing,
`clipped-items` (reason `outside-clip`) for items outside the plot, with
`use: "editScale"`, `missing-input` (reason `missing-skipped`) for rows left
out for a missing value, `unused-resource` (reason `unread-data`) for derived
data no mark reads, the layout findings below for labels thinned, turned or
wrapped, and `preparation-required` (reasons `image-preparation`,
`font-preparation`, `shadow-preparation`) for graphics that `render`, and for
shadows the SVG renderer, draw only after the `prepare…Rendering` call that
`use` names. The PNG and PDF renderers prepare them themselves.

It also reports each choice a call made for you (`code: "resolved-target"`,
severity `info`). A call that named no `target` while the chart had more than
one plot reports the mark it changed (`reason: "current-mark"` or
`"only-candidate"`, the mark in `resource`, the plots in `candidates`). A plot
made without `data` while the chart had more than one dataset reports the
dataset it read (`reason: "current-data"` or `"only-candidate"`, the dataset
in `resource`, the datasets in `candidates`). A chart with one plot and one
dataset reports none.

Targets use `{ kind, id, childPath? }`, where `kind` is `data`, `mark`, `scale`,
`coordinate`, `guide`, or a `StoredResourceKind` such as `image` or `parameter`.
Stored resources participate in comparison even before a mark consumes them. Image
resource targets include their bound marks, and image mark views expose the named
resource in `sourceRefs`. IDs from different resource kinds never alias, and
`childPath` is resolved from the outer program inward.

## Appearance provenance

`getMarkItems(program, { target })` and `inspectProgram(program).views` include an immutable `appearance` array. Each entry identifies its semantic owner, item key or guide component, property and resolved value. Its `source.kind` is `defaults`, `family`, `theme`, `style`, `explicit`, `interaction` or `unknown`.

A plot's own defaults report `family` with the plot's create action, read from
the plot record, so they keep that source through `editPlot`, `switchMark` and
the plot editors; an authored value keeps `explicit` with the action that
wrote it. Theme sources include the frame owner, theme name and token. Authored options include their action; named overlays identify their selection. A value deliberately set equal to a default remains authored. Guide offsets and item gaps report the resolved stored setting, including automatic title placement adjustments. These reads preserve the program, resources and trace.

Legacy state without authoring evidence, extension replacement of complete graphic items, or a property selection whose pre-highlight baseline cannot be proven reports `unknown`. The inspection does not infer a source from a matching color alone or claim pixel visibility.

A facet parent retains source semantics, while its drawable marks belong to the
child panels. The parent's retained mark template reports concrete structure as
`not_applicable`; inspection still checks each actual child graphic.

Facet preflight also checks partition ancestry and supported transform replay
using the same pure dependency planner as facet creation. Aggregate output fields
that are not valid partition ancestors return a `facet-partition` finding before
any chart action executes.

## Responsive layout decisions

Responsive unit charts additionally expose `layouts`: a read-only array with
each child's `childPath`, Canvas policy, settled plot/occupied/guide bounds,
iteration count, and chosen Cartesian label fallbacks. A label result records
its stage (`native`, `wrap`, `skip`, or `rotate`), reason, raw retained indices,
angle, and optional wrap width. Programs without an active responsive Canvas
omit this field. Inspection does not run another layout pass.

Every decision the layout made that you did not write is also an `info`
finding, with the guide or Canvas in `resource` and `childPath` for a facet
cell or composition view:

| `code` | `reason` | Reported when |
| --- | --- | --- |
| `canvas-grown` | `guide-space` | The Canvas is larger than the size you gave; the message names both sizes |
| `labels-adapted` | `label-overlap` | Axis labels are wrapped, turned, or thinned; the message says how many are drawn and the angle |
| `title-wrapped` | `guide-space` | A chart title, subtitle, or axis title without a written `maxWidth` takes more lines than written |
| `offset-raised` | `guide-collision` | An axis title is drawn farther out than its authored numeric offset because its labels reach into it (the message says how far), or a legend is drawn past the axis lane its authored offset would put it in; the message names `editXAxisTitle({ offset: "auto" })` or `editLegend({ offset: "auto" })` |
| `drawn-outside` | `canvas-overflow` | Something the chart draws (a mark, a mark label, a guide) reaches past the Canvas edge and is cut off; the message says by how much on each side and `editCanvas({ margin })` gives it room. The layout makes room for guides only: marks and their labels are drawn where their data, scales and margins put them, on any layout |
| `legend-wrapped` | `guide-space` | A legend without written `columns` is wrapped into several columns or rows |

A chart that needed none of these reports no finding.

## Related

[Data updates and snapshots](./data-updates.md) ·
[ChartProgram and immutability](./concepts/chart-program.md) ·
[Interaction sessions](./api/interaction.md) for hit candidates under a pointer ·
[Errors and recovery](./errors-and-recovery.md)
