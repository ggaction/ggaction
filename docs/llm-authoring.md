---
layout: default
title: LLM Chart Authoring Contract
description: "A bounded public contract for writing and revising ggaction programs: exact Canvas and data bootstrap, append-only editing and recovery, common histogram and regression tasks, renderers, canonical limitation IDs, and open decisions."
---

# LLM Chart Authoring Contract

Use this bounded page when a language model needs enough public information
for its two jobs: write one complete ggaction program, and revise the program
it is given by appending one call. For narrower option details, continue to
the linked API family or the [complete action reference](./reference/actions.md).

**One request, one appended call.** Use `changeAggregate` for the statistic,
`changeOrientation` for the direction, and `editPlot` for a field, a series, or
several plot options together. Use `switchMark` to redraw the plot as another
kind, a `remove*` action to take a part away, and an `edit*` or `create*` action
for a guide or a style. Never rebuild the chart. The request-to-call table is
[Editing a Chart](./editing-charts.md).

## Complete program bootstrap

Import the root factory, initialize one immutable program, create its Canvas,
and store caller-owned rows before chart-specific actions:

```javascript
import { chart } from "ggaction";

export function buildChart(rows) {
  let program = chart()
  program = program.createCanvas({ width: 800, height: 600 })
  program = program.createData({ values: rows })
  return program
}
```

The exact setup signatures are:

```typescript
createCanvas(options?: CanvasOptions): ChartProgram;
createData<Row extends object>(options: {
  id?: string;
  values: readonly Row[];
  schema?: {
    fields: readonly {
      name: string;
      storageType: "number" | "string" | "boolean" | "array" | "object";
      nullable?: boolean;
      optional?: boolean;
    }[];
  };
}): ChartProgram;
```

`values` is the caller-owned array; `createData({ rows })` is not a public call.
Provide `schema` when an empty source still needs known fields. Without it, an empty
source has unknown field completeness and field-driven actions cannot infer those fields.
Every action returns a new `ChartProgram`, so retain each reassignment or use a
fluent chain. See [Canvas](./api/canvas.md), [Data](./api/data.md), and the
[ChartProgram type](./reference/types.md) for their normative contracts.

## Editing an existing program

To change a chart, append one call to the program you were given. Do not
rewrite or reorder its earlier calls, and do not remove and recreate a plot.
This fragment needs the caller's `program`; here that is a bar chart of
`revenue` by `country` whose rows also have `region`. Each line is one request:

```javascript
program = program.changeOrientation({ to: "horizontal" })
program = program.changeAggregate({ to: "mean" })
program = program.orderCategories({ by: { field: "revenue", aggregate: "mean" }, direction: "descending" })
program = program.encodeColor({ field: "region" })
program = program.editTitle({ text: "Mean revenue by country" })
```

Choose the call by what the request changes:

| Request changes | Appended call |
| --- | --- |
| Only the statistic or direction | `changeAggregate({ to: "mean" })` or `changeOrientation({ to: "horizontal" })` |
| A field or several plot options together | `editPlot({ ... })` with an option of the action that created the plot, or a role word: `orientation`, `category`, `value`, `aggregate`, `summary`, `color`, `groupBy`, `x`, `y`, `theta`, `radius`, `data`. Every `create*Plot` action reads the same words, so a plot can be created in them too |
| The chart kind | `switchMark({ to: "line" })` |
| The order of categories | `orderCategories({ by: { field, aggregate }, direction })`, `orderCategories({ by: "category" })`, or `orderCategories({ values: [...] })` |
| Color, size, or shape by a field | `encodeColor({ field })`; on a scatter plot also `encodeSize({ field })` and `encodeShape({ field })` |
| Which marks show or stand out | `filterMarks({ field, op, value })`, `highlightMarks({ select: { field, op, value } })` |
| Labels and reference lines | `createMarkLabels()`, `createReferenceLine({ y: 50 })` |
| Title, legend, axes, grid | `editTitle`, `editLegend`, `editXAxisTitle`, `editYAxisLabels`, `removeGrid`, and the other `edit*` and `remove*` guide actions |
| Canvas size | `editCanvas({ width, height })`, `fitCanvas()` |
| The rows | `reviseData({ values })` |

An appended call can rely on these rules:

- Earlier decisions survive later edits. A category order stays across a
  change of statistic or measure.
- Make one change per call: `changeOrientation` for the direction and
  `changeAggregate` for the statistic.
- `target` is optional while one mark can be meant. On a chart with several
  marks the call uses the mark made last or asks for a target, and an unknown
  target is refused with the valid IDs in `candidates`.
- A title, an axis, and a grid are singular: `edit*` creates the guide when
  the chart has none, `create*` revises the one that exists, and `remove*` of
  a missing one is a no-op. A legend can be made once a field is encoded on
  the mark. `editCanvas` creates the Canvas when the chart has none.
- A second `create*` with the ID of an existing mark or dataset is refused.
  When the details carry `code: "duplicate-id"`, `use` names the action that
  revises the resource, such as `editPlot` or `reviseData`.
- Do not set margins to make room for a guide. The Canvas keeps the size you
  gave while its guides fit, with the plot giving up the room, grows by what is
  missing when they do not, and returns to your size when they fit again. Pass
  `layout: "strict"` to `createCanvas` only when exact margins are required; a
  guide that does not fit is then refused with `reason: "canvas-overflow"`.
- A unit call appended to a facet edits every cell. A call appended to a
  composition made with `hconcat` or `vconcat` lands on every view that
  accepts it; `target: { childPath: ["<view id>"] }` names one view.

[Editing a Chart](./editing-charts.md) has the request-to-call table for
people and the recovery table.

## Recovering from a refused call

A refused call throws and leaves the program you had unchanged. Read the
structured details instead of parsing the message: `code` and `reason` say
what was refused, `use` names the action to call instead, `optionPath` names
the option to add or correct, and `candidates` lists the IDs, fields, or
values to choose from. `describeAction` with `execute: true` runs the same
call without keeping its result: `applicability: "supported"` means the call
is accepted, and a refusal puts its `reason`, `use`, and `candidates` in
`findings`.

```javascript
import { getErrorDetails } from "ggaction/diagnostics";
import { describeAction } from "ggaction/inspection";

// Append one call. Returns the revised program, or the program unchanged with
// the structured reason the call was refused.
export function appendCall(program, action, options) {
  try {
    const call = program[action]
    return { program: call.call(program, options) }
  } catch (error) {
    const { code, reason, use, optionPath, candidates } = getErrorDetails(error) ?? {}
    return { program, refused: { code, reason, use, optionPath, candidates } }
  }
}

// Preflight: run the same call and keep nothing.
export function preflight(program, action, options) {
  const { applicability, checks, findings } = describeAction(program, { action, options, execute: true })
  const ran = checks.find(check => check.name === "execution")?.status !== "not_run"
  return { accepted: applicability === "supported", ran, findings }
}
```

Only `"supported"` says the call is accepted. When `ran` is `false`, preflight
stopped at a static check before running the call; append the call with
`appendCall` for the answer.

For example, a bar chart of mean revenue refuses `switchMark({ to: "pie" })`
with `reason: "not-a-total"`, `optionPath: "aggregate"`, and
`candidates: ["sum", "count"]`; `switchMark({ to: "pie", aggregate: "sum" })`
is accepted. See [Errors and Recovery](./errors-and-recovery.md) for every
code and reason and [Inspection](./inspection.md#preflight-an-action) for the
preflight result.

## Common task families

Choose one independent flow after Canvas and data setup. These are alternatives
from `buildChart(rows)`, not sequential layers sharing one x scale.

```javascript
// Binned one-dimensional distribution with axes.
const histogram = buildChart(rows).createHistogram({ field: "value", guides: {} })
```

Here `rows` contains finite numeric `value`. For the separate regression task,
provide finite `x` and `y`, at least three observations, and distinct x values:

```javascript

// Point layer with a fitted line and confidence band.
const regression = buildChart(rows)
  .createPointMark({})
  .encodeX({ field: "x" })
  .encodeY({ field: "y" })
  .createRegression({})
  .createAxes({})
```

Use [Basic Charts](./api/basic-charts.md) for histogram, scatter, line, bar, and
heatmap facades. Use [Regression](./api/regression.md) for fitted lines and
uncertainty bands. These examples name ordinary fields; replace them with the
actual dataset fields rather than inventing new data.

## Renderer selection

Choose one supported output route:

```javascript
// Browser Canvas
import { render } from "ggaction";
render(program, context)

// Browser-safe SVG string
import { renderToSVG } from "ggaction/svg";
const svg = renderToSVG(program)

// Node file or bytes
import { renderToPNG } from "ggaction/png";
import { renderToPDF } from "ggaction/pdf";
```

The supported renderer capability IDs are `renderer.canvas`, `renderer.svg`,
`renderer.png`, and `renderer.pdf`. See [Rendering](./api/rendering.md) for the
exact PNG and PDF output options.

## Terminal limitations and open decisions

These canonical capability IDs are terminal for the static-chart task resolver:

- `unsupported.geo` — geographic maps; the resolver does not plan them. Build them in
  Full with `createGeometryData`, `createProjection`, `createCoordinate({ type: "geo" })`
  and the Geo marks; see [Geometry and projections](./api/geometry.md).
- `unsupported.animation` — animated transitions; the resolver does not plan them. Use
  [`ggaction/animation`](./api/animation.md) or [`ggaction/live`](./api/live.md).
- `unsupported.interaction` — interactive runtime behavior; the resolver does not plan it.
  Use [`ggaction/live`](./api/live.md) or [`ggaction/interaction`](./api/interaction.md).
- `unsupported.3d` — three-dimensional charts
- `unsupported.jpg` — JPEG output
- `unsupported.areaStrokeDash` — field-driven dash encoding on an area mark

Do not invent an action or silently substitute another capability. A request
can still preserve supported parts—for example, PDF plus JPEG retains
`renderer.pdf` and reports `unsupported.jpg`.

An open decision is different. `chart.type`, `renderer.format`,
`composition.children`, `encoding.position`, `guide.legend.channel`, and
conflicting `layout.legend.*` constraints require clarification or a bounded
documentation read before authoring can continue. A compact task packet lists
those decisions under `unresolved` and attaches the exact
`ggaction://docs/...` resource URI. Terminal limitations appear under
`unsupported` and require no mandatory read.

## Compact knowledge route

When the local MCP server is available, call `search_ggaction` once with only
the complete user request. Follow `authoring.prerequisites` and
`authoring.steps` in order. Explicit Canvas or data actions occur in the steps
and are omitted from prerequisites so they execute only once. A request to
change an existing chart returns no prerequisites and a `program` placeholder:
append its steps to the program you were given instead of starting from
`chart()`. The packet closes
deterministic target, field-type, scale, and derived-data dependencies; missing
semantic choices remain unresolved. Confirm every `placeholderBindings` entry,
apply or clarify every `unmatchedRequirements` entry, and never treat template
field names as inferred dataset facts. Read documentation only for URIs
explicitly listed in `unresolved[].resources`. See [Local MCP](./mcp.md) for
installation and the packet contract.
