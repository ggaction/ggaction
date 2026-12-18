# ggaction
ggaction is a JavaScript chart-authoring library built around immutable,
hierarchical actions. A model using it has two jobs: create a chart, and revise
the chart it is given by appending one call. Use this file as a routing index.
The linked selective HTML routes are canonical; the generated full-text bundle
is available at ./llms-full.txt

## Two jobs

**One request, one appended call.** Use `changeAggregate` for the statistic,
`changeOrientation` for the direction, and `editPlot` for a field, a series, or
several plot options together. Use `switchMark` to redraw the plot as another
kind, a `remove*` action to take a part away, and an `edit*` or `create*` action
for a guide or a style. Never rebuild the chart.

- Create a chart: `chart().createCanvas({ width, height }).createData({ values })`,
  then one plot action such as `createBarPlot({ x, y })`. The plot action adds
  its scales, axes, and grid, and a legend when a field is encoded as color.
  First runnable chart: ./getting-started/
- Revise a chart: append one call to the program you were given, for example
  `program.changeOrientation({ to: "horizontal" })`. Do not rebuild the chain,
  do not read the earlier calls first, and do not hand-tune layout.
  Request-to-call table: ./editing-charts/

## Revising a chart by appending one call

Every action returns a new ChartProgram and leaves the earlier one unchanged, so
a refused call loses nothing. Choose the call by what the request changes:

- The plot itself: `editPlot({ orientation })`, `editPlot({ category })`,
  `editPlot({ value })`, and `editPlot({ aggregate })` revise a plot with role
  words; `editPlot` also takes the options of the action that made the plot.
  State one change per call: `changeOrientation` for the direction and
  `changeAggregate` for the statistic. `switchMark({ to: "line" })` redraws the plot as another kind
  and keeps its mark id.
- Category order: `orderCategories({ by: { field, aggregate }, direction })`,
  `orderCategories({ by: "category" })`, `orderCategories({ by: "count" })`, or
  `orderCategories({ values: [...] })`.
- Field encodings: `encodeColor({ field })`; on a scatter plot also
  `encodeSize({ field })` and `encodeShape({ field })`.
- Marks: `filterMarks({ field, op, value })`,
  `highlightMarks({ select: { field, op, value } })`, `createMarkLabels()`,
  `createReferenceLine({ y })`.
- Guides and Canvas: `editTitle({ text })`, `editLegend({ position })`,
  `editXAxisTitle({ text })`, `editYAxisLabels({ fontSize })`, `removeGrid()`,
  `editCanvas({ width, height })`, `fitCanvas()`.
- Data: `reviseData({ values })` replaces the rows and redraws the chart.

What an appended call can rely on:

- A title, an axis, and the grid exist at most once: `edit*` creates the part
  when it is missing, `create*` revises it when it is present, and `remove*`
  changes nothing when it is already absent. A legend follows the same rule once
  a field is encoded; the Canvas must already exist.
- A second `create*` call with the id of an existing mark or dataset is
  refused. When the error details carry `code: "duplicate-id"`, `use` names the
  action that revises it, such as `editPlot` or `reviseData`.
- `target` is optional while one mark is eligible. With several plots an
  untargeted plot call acts on the one made last; `target: "<mark id>"` names
  another.
- Layout fits by default. Never pass margins to make room for a title, legend,
  or labels: the Canvas makes room and grows when it must.
  `createCanvas({ layout: "strict" })` opts in to a refusal instead.
- On a composition from `hconcat` or `vconcat`, an appended chart call applies
  to every view that accepts it; `target: { childPath: ["<view id>"] }` names
  one view. On a faceted chart it applies to every cell.
- When a call is refused, read `getErrorDetails(error)` from
  `ggaction/diagnostics`: `code`, `reason`, `use`, and `candidates`. Call the
  action named in `use`, or retry with a value from `candidates`.
  Diagnostic fields and recovery order: ./errors-and-recovery/
- Preflight a call without committing it:
  `describeAction(program, { action, options, execute: true })` from
  `ggaction/inspection`. `applicability: "supported"` means the call is
  accepted; a refusal puts its `reason`, `use`, and `candidates` in `findings`.
  Result fields: ./inspection/#preflight-an-action

## Start

- Development/release status and exact source identity: ./version/

- Documentation overview: ./
- Local one-tool MCP for compact chart-authoring knowledge: ./mcp/
- Bounded complete-program bootstrap and canonical capability IDs: ./llm-authoring/
- Chart recipes: ./recipes/
- Interactive chart in a web page (ggaction/live), complete HTML and module: ./tutorials/interactive-chart/#complete-program
- Complete public action reference: ./reference/actions/
- Supported features and limitations: ./supported-features/
- Inference and layout troubleshooting: ./troubleshooting/

## Public API layers

- Basic scatter, line, bar, histogram, and heatmap charts: ./api/basic-charts/
- Chart authoring: ./reference/actions/charts-data/
- Advanced chart actions: ./reference/actions/advanced/
- Extension action authoring: ./extension/action-authoring/
- Primitive extension API: ./extension/primitives/
- Canvas, SVG, PNG, and PDF rendering: ./api/rendering/
- Data and scales: ./api/data/ | ./api/scales/
- Legends and series encodings: ./api/legends/ | ./api/series-encodings/
- Mark appearance, selection, and highlighting: ./api/appearance/
- Vertical and horizontal statistical and explicit error bands: ./api/error-bands/
- Vertical/horizontal Tukey and min–max box plots: ./api/box-plots/
- Vertical/horizontal categorical gradient plots: ./api/gradient-plots/
- Raincloud, beeswarm and strip plots: ./api/distribution-plots/#raincloud-plot
- Live charts, interaction sessions and animation: ./api/live/ | ./api/interaction/ | ./api/animation/
- Hierarchies, graphs, edge routes, flows and maps: ./api/hierarchy/ | ./api/partition/ | ./api/graphs/ | ./api/edge-routes/ | ./api/flows/ | ./api/geometry/
- Specialized plots: ./api/pyramid/ | ./api/ohlc/ | ./api/waterfall/ | ./api/trail/ | ./api/table/ | ./api/calendar/ | ./api/contours/
- Performance and known limits: ./performance/

Only methods declared on the public ChartProgram TypeScript type are supported
direct-call actions. Additional wrapped names may appear in action traces but
are internal operations.

## Chart recipes and tutorials

- Scatterplot: ./recipes/scatterplot/ | ./tutorials/scatterplot/
- Polar point chart: ./tutorials/polar-points/ | ./api/position-encodings/#polar-positions
- Line chart: ./recipes/line-chart/ | ./tutorials/line-chart/
- Histogram: ./recipes/histogram/ | ./tutorials/histogram/
- Bar chart: ./recipes/bar-chart/ | ./tutorials/grouped-bar/
- Heatmap: ./recipes/heatmap/ | ./api/basic-charts/#createheatmap
- Regression scatterplot: ./recipes/regression-scatterplot/ | ./tutorials/regression-scatterplot/
- Density area: ./recipes/density-area/ | ./tutorials/density-area/
- Error bar: ./recipes/error-bar/ | ./tutorials/error-bar/
- Mark selection and highlighting: ./tutorials/mark-selection/ | ./api/appearance/selection-and-highlighting/
- Animate a data change in a browser (keyField and reviseData source rules): ./api/animation/#animate-a-data-change-in-a-browser
- Choose live charts or interaction sessions: ./api/live/#live-charts-or-interaction-sessions
- World map walkthrough: ./api/geometry/#draw-a-world-map
- Map capacity, fit and winding pitfalls: ./api/geometry/#common-map-pitfalls

## Core concepts

- Immutable ChartProgram: ./concepts/chart-program/
- Semantic and graphical state: ./concepts/semantic-and-graphics/
- Hierarchical action traces: ./concepts/actions-and-trace/

## Essential invariants

- Each action takes no argument or one option object, as its exact signature shows, and returns a new ChartProgram.
- Existing programs and caller-owned inputs are never mutated.
- semanticSpec records chart meaning.
- graphicSpec stores fully materialized backend-neutral graphics.
- There is no automatic semantic-to-graphic compiler.
- Domain actions explicitly invoke graphical materialization.
- Renderers read graphicSpec only.
- Omitted values are resolved as explicit option, unique inference, documented
  default, then an error when no safe choice exists.
- The first unnamed source dataset is stored as `"data"`; the first unnamed
  point, line, bar, or area mark uses its type name. Repeated roles require an
  explicit ID rather than receiving an automatic numeric suffix.

## Runtime and support status

- Exact program and renderer signatures: ./reference/runtime/
- Exact ChartProgram action type: ./reference/types/
- Browser Canvas, browser-safe SVG, Node PNG, and vector PDF share one
  backend-neutral graphicSpec contract; `ggaction/animation` frames and
  `ggaction/live` redraw consume the same graphics.
- The package is ESM-only. Node entry points require Node.js 20 or later.


For extension authors, the installed package includes `node_modules/ggaction/knowledge/extension-authoring.md`. Read that file alongside the installed declarations; it is a guide file, not an importable package entry.

## Selective HTTP reading without MCP

Fetch the small selective artifact manifest listed below first, then only the needed
page, action, or type catalog. These catalogs list plaintext pages, one JSON card per action,
and one declaration per named type with its dependencies. Read the task page,
then only the selected action and its named option types. Follow dependencies
until the chosen union branch is understood. The complete declaration graph is
also distributed with the public type files.

Pin one manifest's `contractId` and verify its SHA-256 hashes. Do not combine
same-version artifacts from different branches. MCP packets should be obtained
from the same installed card/resource set; a resolved packet still requires
execution and numerical/layout validation. The MCP query limit is 500 characters:
retain the original request in host context, split by task, and reconcile all
requirements after resolving each part.
