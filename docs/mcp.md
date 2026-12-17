---
layout: default
title: Local MCP for LLM Chart Authoring
---

# Local MCP for LLM Chart Authoring

The `ggaction` package includes a local, read-only MCP server that helps a
language model choose current actions and syntax-valid call templates without
preloading the complete documentation. It answers both jobs a model has: a
request for a new chart returns the calls that create it, and a request to
change the chart the caller already has returns the calls to append to that
program. It runs over standard input/output on the user's
machine. It does not require a hosted server, account, or authentication.

The server does not execute chart code, render output, read request-selected
files, make network requests, or collect telemetry.

## Measured impact

A fixed 576-run evaluation compared public-documentation browsing with
MCP-first authoring plus bounded fallback across Terra, Luna, and Nano. Each
model-condition cell contains 48 observations from the same 24 tasks and two
repetitions. The experiment completed on 2026-08-10 using `gpt-5.6-terra`,
`gpt-5.6-luna`, and `gpt-5.4-nano`, with four knowledge conditions and product
candidate `4e211ba418cd437d7c66c4fb986fcc714cf579ea`. It is a historical measurement,
not a rerun of the current documentation version.

![Strict success, tokens, and model calls for Docs only and MCP with fallback across Terra, Luna, and Nano](./assets/images/readme-mcp-benefits.svg)

Across all three models, MCP with bounded fallback raised strict task success
from 19.4% to 85.4%, reduced tokens per task from 13,200 to 6,052, and reduced
model calls per task from 4.49 to 2.63. Provider failures remain failures in
these totals rather than being removed after the run.

These results describe one fixed task set and its model and provider conditions;
they are evidence for the authoring route, not a performance guarantee for every
request. See the
[compact benchmark record](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.sourceRef }}/benchmarks/llm-authoring-v1)
for the reviewable aggregate data and the
[complete evaluation record](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.sourceRef }}/agent_docs/impl/roadmap5.4/phase6/ATTEMPT11.md)
for the condition definitions, paired comparisons, cost boundaries, provider
failure analysis, and limitations.

## Install and launch

Install `ggaction` in the project where the MCP client will run:

```bash
npm install ggaction @modelcontextprotocol/sdk
```

Launch the installed executable from that project:

```bash
npx --no-install ggaction-mcp
```

For an MCP client configuration, prefer the absolute path to the project-local
executable so the selected `ggaction` version is reproducible:

```json
{
  "mcpServers": {
    "ggaction": {
      "command": "/absolute/path/to/project/node_modules/.bin/ggaction-mcp"
    }
  }
}
```

The exact configuration container varies by MCP client, but the command always
starts the same local stdio process. Node.js 20 or later is required.

## Packet v5 contract

Check `schemaVersion === 5` before consuming a task packet. `requiredOptions`
contains unconditional requirements and requirements of the selected method
branch, not every option in a sample. For example, `editXScale` has no named
mandatory option (it still needs a meaningful edit); `createImputedData` with
`method: "linear"` requires `sortBy`, while `groupBy` remains optional. Read
`exactCalls` and `appliedOptions` for proposed values. Version 4 consumers must
update their schema and stop treating this list as the set of configured options.

Concrete point colors, axis label rotations with explicit units, and
logarithmic x/y scales can be combined with supported chart requests. Every
unparsed meaningful clause is retained in `unmatchedRequirements`; unresolved
requests are partial proposals and must not be presented as completed charts.
The deterministic parser may ask for an exact action or clearer wording for
phrases it does not recognize.

## One-tool workflow

The server exposes exactly one model-visible tool:

```text
search_ggaction({ query })
```

Send only the exact user request in one query, including chart or mark type,
transforms, encodings, guides, layout, and output format when they matter. Do
not append dataset contents, code scaffolding, or evaluator instructions:

```text
scatter plot with a color legend at bottom as svg
```

A request to change an existing chart is sent the same way, in the user's
words:

```text
make it horizontal and sort the bars by revenue descending
```

With it, `program` may carry the chart's editable snapshot
(`serializeProgram` from `ggaction/persistence`). The packet then has a
`chart` entry with the chart's plots and resources by id, and `chart.steps`:
each planned action step tried on that chart in order, with its
`applicability`, the `target` it acts on, and for a refused step its `reason`,
`message` and the `use` the refusal names. A refused step is also listed in
`unresolved` (constraint `chart.step<N>`), so a plan is never handed over as
if it ran when the chart refuses it.

Requests are read in English, and an exact action name is read in any
language. A request in another script that names nothing the resolver reads
gets `unresolved` constraint `query.language`, which names the two ways that
are read. A plan larger than the packet's 6144-byte budget is cut from its
end and lists the cut steps under `packet.budget`.

A request to take something away ("remove the regression line", "do not show
the legend") plans the remove action of the thing it names, read from each
action card's `editableVia`. A change that acts on one plot binds the optional
`target` placeholder: with more than one plot, pass the id of one from
`listPlots(program)` in `ggaction/inspection`.

The versioned result is a bounded JSON task packet with:

- `schemaVersion` and `packageVersion` — the packet shape and installed
  package contract that produced it
- `matchedConstraints` — recognized parts of the request
- `actionPlan` — actions and runtime operations in execution order
- `exactCalls` — syntax-valid calls with current option names; template field
  names are not claims about the caller's dataset
- `appliedOptions` — query text that was parsed into a concrete action or
  renderer option
- `placeholderBindings` — required rows, fields, host objects, child programs,
  text, existing resources, or the program being revised, which the caller
  must supply or confirm
- `unmatchedRequirements` — request details retained because they could not be
  applied safely
- `authoring` — exact package imports, `chart()` initialization, reusable
  non-duplicated Canvas/data prerequisites, immutable reassignment steps with
  closed target and derived-data handoffs, and the selected renderer call
- `unsupported` — terminal requirements outside the current contract
- `unresolved` — conflicting or underspecified decisions, each with the exact
  bounded documentation resource needed to continue
- `candidates` — at most three exact resource identities

The MCP response and the deterministic direct adapter use the same serialized
task packet. A packet is never silently truncated: a plan that would exceed
the 6,144-byte ceiling is cut from its end, and `unresolved` entry
`packet.budget` names every step that was cut.

`authoring.prerequisites` gives the exact signatures and calls for the common
Canvas and data setup that is not already present in `actionPlan`. Supply every
name listed in a prerequisite's `bindings` array—currently the caller-owned
`values` array. If the request explicitly asks to create Canvas or data, the
corresponding call appears once in `authoring.steps` and is omitted from
`authoring.prerequisites`. Keep every returned
`program = ...` assignment because each action returns a new immutable
`ChartProgram`. Run `authoring.steps` in order after those prerequisites:

```javascript
import { chart } from "ggaction";
import { renderToSVG } from "ggaction/svg";

let program = chart()
program = program.createCanvas({ width: 800, height: 600 })
program = program.createData({ values })
program = program.createScatterPlot({
  x: { field: "x", fieldType: "quantitative" },
  y: { field: "y", fieldType: "quantitative" },
  color: "category",
  guides: { legend: { position: "bottom" } }
})
const output = renderToSVG(program)
```

This is the packet for the scatter request above. `values` is a required
caller binding and `x`, `y`, and `category` are reported field placeholders.
Replace or confirm every
`placeholderBindings` entry before treating the template as a completed user
program. If `unmatchedRequirements` or `unresolved` is non-empty, do not claim
that the request is fully implemented.

A plan states the Canvas size only. It carries no margins and no guide
offsets: the Canvas makes room for the axes, title, and legend a plan adds, so
do not add margins to a returned call.

## Revision requests

A request that changes a chart instead of naming a new one returns a revision
packet. Its steps are appended to the program the caller already has:

- `authoring.prerequisites` is empty. The Canvas and data are already in the
  program.
- `placeholderBindings` has a `program` entry of kind `program`. Bind it to the
  current `ChartProgram` and do not run `authoring.initialize`.
- `authoring.steps` has one appended call for each change the request states,
  in an order that runs: a change of chart kind first, then orientation,
  statistic, category order, encodings, filters and highlights, labels and
  reference lines, guides, Canvas, and data.
- A field the request names is used as written. A field it only implies, as in
  `sort by value`, is a reported field placeholder.

For the revision request above, the steps are this fragment. It needs the
caller's `program`; here that is a bar chart of `revenue` by category:

```javascript
program = program.changeOrientation({ to: "horizontal" })
program = program.orderCategories({
  by: { field: "revenue", aggregate: "sum" },
  direction: "descending"
})
```

| Request | Appended call |
| --- | --- |
| `make it horizontal` | `changeOrientation({ to: "horizontal" })` |
| `show the average instead` | `changeAggregate({ to: "mean" })` |
| `set the value to cost` | `editPlot({ value: "cost" })` |
| `switch to a line chart` | `switchMark({ to: "line" })` |
| `sort by revenue descending` | `orderCategories({ by: { field: "revenue", aggregate: "sum" }, direction: "descending" })` |
| `colour by region` | `encodeColor({ field: "region" })` |
| `only show rows where revenue > 20` | `filterMarks({ field: "revenue", op: "gt", value: 20 })` |
| `highlight the bars where revenue is above 20` | `highlightMarks({ select: { field: "revenue", op: "gt", value: 20 } })` |
| `add data labels` | `createMarkLabels({})` |
| `add a horizontal reference line at 50` | `createReferenceLine({ y: 50 })` |
| `change the title to Sales by country` | `editTitle({ text: "Sales by country" })` |
| `rename the x axis to Country` | `editXAxisTitle({ text: "Country" })` |
| `move the legend to the bottom` | `editLegend({ position: "bottom" })` |
| `remove the grid` | `removeGrid({})` |
| `make it 900 wide` | `editCanvas({ width: 900 })` |
| `update the data` | `reviseData({ values })` with `values` as a caller binding |

The resolver sees the request, not the chart. A sort that names no statistic
is planned with `sum`; set it to the statistic the chart shows. A change the
request does not determine stays open instead of being guessed: `flip the axes`
reports `request.orientation`, and a reference line with no axis reports
`request.referenceLine.axis`. A request that names a chart to build, such as
`bar chart sorted by value`, is planned as a new chart.

The bounded parser does not interpret negation or exclusion clauses such as
`no legend`, `without axes`, or `do not add regression`. These requests return
`request.negation` in `unresolved`, retain the request in
`unmatchedRequirements`, and provide no authoring steps. Interpret the
restriction explicitly before selecting action options; chart defaults can
otherwise reintroduce an excluded feature. Quoted field names such as
`color by "without"` remain literal field names.

The resolver closes only deterministic runtime dependencies. It can add a
required mark owner for density or a named Horizon/polar chart family, pass a
derived dataset to its consumer, bind a unique compatible scale, or name a
stable mark target. It does not invent a missing chart, label positions,
legend channel, or composition children; those
remain explicit `unresolved` decisions.

Generic `area chart` and `strip plot` requests resolve to `createAreaPlot` and
`createStripPlot`. Raw `area mark` and
`tick mark` requests remain lower-level mark operations.

Specific phrases such as `radial bar chart` and `polar area chart` take
precedence over their overlapping `bar chart` and `area chart` words. A
separately requested chart, as in `radial bar chart and bar chart`, remains a
separate requirement.

Unsupported output and a missing supported renderer are separate decisions.
For example, `render JPEG` reports terminal `unsupported.jpg` and open
`renderer.format`, but recommends only the bounded renderer-choice section.
The unsupported entry itself requires no documentation read. If the same
request already names SVG, PNG, PDF, or Browser Canvas, it reports only the
terminal `unsupported.jpg` decision.

## Read-only resources

MCP resource discovery provides a small overview, bounded task recipes, and
templates for one exact action card. These resources are for selective reads,
not a replacement full-documentation preload.

Documentation fallback is stricter. A docs section is readable only when its
exact URI appears in an `unresolved[].resources` list from the latest
`search_ggaction` result. `unsupported` entries do not unlock documentation. A
later result without that URI removes access again. This keeps the default flow
compact:

```text
complete request
  → search_ggaction
  → use the task packet when resolved
  → read only the recommended bounded section when unresolved
  → clarify and search again
```

The public machine-readable copies are the typed
[`actions.json`](./actions.json) collection and its
[`item`](./schemas/action-card.schema.json) and
[`collection`](./schemas/action-cards.schema.json) schemas, the
[`intent-taxonomy.json`](./intent-taxonomy.json) resolver vocabulary with its
[`schema`](./schemas/intent-taxonomy.schema.json), the
[`mcp-resources.json`](./mcp-resources.json) bounded resource catalog with its
[`schema`](./schemas/mcp-resources.schema.json), and the
[`task-packet.schema.json`](./schemas/task-packet.schema.json) result contract.
Each schema v3 action card keeps exposure separate from H0–H4 catalog role tags
and records direct child actions, lifecycle editors, entry-point support,
units, inference, and completion requirements. `deferred` completion identifies
owners such as Box and Gradient plots that still need compatible position roles
before geometry exists.
The complete LLM bundle also publishes a
[`manifest`](./llms-manifest.json) and
[`manifest schema`](./schemas/llms-manifest.schema.json). Use the [selective artifact identity manifest](./llm/index.json) to match the
contract fingerprint and file hashes. `packageVersion` alone cannot distinguish
branches; the local installed files remain authoritative for an installed MCP process.

## What the server does not provide

- Hosted or HTTP transport
- Authentication, accounts, or telemetry
- Chart execution or renderer tools
- Arbitrary filesystem, network, shell, or code access
- A generic tool that returns the complete documentation bundle

Use the [complete action reference](./reference/actions.md) manually when a
human needs the full contract. For normal model-assisted authoring, start with
the one search call and add documentation only for explicit gaps.

## Long requests and execution recovery

Each query is limited to 500 characters. Preserve the full user request in the host, split longer requests into bounded tasks, and track every requirement across packets. Never drop requirements to fit the query limit.

A resolved packet is not an execution guarantee: the resolver sees neither the
caller's data nor, for a revision, the chart. Run each step and keep the
program you had; a refused call leaves it unchanged. When a step throws, read
`getErrorDetails(error)` from `ggaction/diagnostics`:

- `code` and `reason` say what was refused.
- `use` names the action to call instead.
- `optionPath` names the option to add or correct.
- `candidates` lists the IDs, fields, or values to choose from.

To check a step before running it, call
`describeAction(program, { action, options, execute: true })` from
`ggaction/inspection`. It runs the same call and keeps nothing:
`applicability: "supported"` means the call is accepted, and a refusal puts
its `reason`, `use`, and `candidates` in `findings`.
[LLM Chart Authoring Contract](./llm-authoring.md#recovering-from-a-refused-call)
has the loop as code and [Errors and Recovery](./errors-and-recovery.md) has
the full table. The MCP fallback URI allowlist still applies; external
public-documentation access is a separate host capability.

## Related

[Getting Started](./getting-started.md) ·
[Chart Recipes](./recipes/index.md) ·
[Rendering](./api/rendering.md) ·
[Supported Features](./supported-features.md)
