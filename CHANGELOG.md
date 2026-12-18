# Changelog

All notable changes to `ggaction` are recorded in this file.

## Unreleased

## [0.0.31] - 2026-12-18

### Plot editing

- `changeAggregate` sets the statistic of the current measure and
  `changeOrientation` sets the plot direction. Use `editPlot` to change
  several options together.
- Switching an interval between the median and mean now replaces the previous
  center and selects a compatible extent.
- New examples and MCP suggestions use `encodePointRadius` for point size and
  `editLegend` for layout, symbols and borders. Existing calls to `encodeRadius`,
  `editLegendLayout`, `editLegendSymbols` and `editLegendBorder` remain supported.
- Polar position errors and radial scale inspection now point to `encodeR`.
- Hiding legend labels now preserves clipped sample symbols and their offsets.
- A box plot keeps its median dash pattern on a round trip through a violin
  plot. Changing the outline before switching plots no longer loses the width.

### Interaction and animation

- A `moveRegion` session binding lets readers drag an existing selection.
  Brush previews reuse the mounted hit geometry and resolve matching item keys.
  Selection commits and animation frames reuse unchanged hit shapes while
  refreshing row identities and respecting the original work limits.
- Compatible lines, areas, contours and geographic paths now move between
  shapes. Guides keep stationary edges in place. Ambiguous correspondences
  still use separate paths.
- Splitting or merging nested histogram bins animates bars from their baseline.

### Layout

- A background edit preserves measured layout when the Canvas settings have
  the same values. Composed figures reuse identical size trials during one
  layout search.

### Editing performance

- Nested actions reuse frozen stack entries and copy fewer trace fields.
  Repeated validation of a fully owned linear gradient reuses the first
  successful check. Mutable input is checked on every call.
- Repeated refusal checks on the same chart reuse the result of testing
  an adjacent plot with the same simple options.

### Documentation and tests

- Context7 no longer indexes `docs/reference/types.md` and
  `docs/reference/actions`, the generated copies of the TypeScript declarations
  the package ships. Context7 had refused the automatic refresh since 0.0.28:
  it stored 1,274,550 tokens at the 0.0.27 refresh, over its 1,000,000-token
  limit. The indexed text drops from 3,506,635 to 2,096,731 bytes (about 860,000
  tokens), and a contract test keeps it under 2,300,000 bytes.

## [0.0.30] - 2026-12-16

This release makes a chart editable by appending one call: the call does not depend on how the earlier calls built the chart. See [Editing a Chart](https://ggaction.github.io/ggaction/editing-charts/). Calls that behave differently from 0.0.29, with what to write instead, are listed in [Migrating to 0.0.30](https://ggaction.github.io/ggaction/migrating-to-0.0.30/).

### New actions

- **`removeFacet`.** `removeFacet()` returns a faceted chart to the one chart it draws, keeping every edit appended after the facet.

- **`removeReferenceLine`, `removeReferenceBand`, `removeStatisticalReference`, `removeAnnotation`, `removeAxes`, `removeGuides`.** Every create action that adds a note or a guide has the action that takes it away; without a target they take the current or only one, and pass over what is not there. `removeGuides({ axes?, grid?, legend? })` removes the kinds named (all of them with no option), and guides removed this way stay removed through `editPlot` and `switchMark`.
- **Options are read in their neighbouring words.** `id` for an edit's `target`, `source` for a plot's `data` (and the reverse on data edits), `value` for `datum`, `lineWidth` for `strokeWidth`, `binStep`, `binBoundaries`, and a part's plural or singular (`bars`, `bar`) are retried as the word the action takes; `layout` and `stack` on a plot run `layoutSeries`. A `create*` action never reads `target` as the id it makes.
- **Every option word is read from one table of neighbours, inside option objects too.** `id`/`target`, `color`/`fill`/`stroke`, `text`/`title`, a group written flat or flat words written as their group (`bin: { … }`), a channel's scale named beside it (`yScale`), `minPlotSize`, `"middle"`/`"start"`/`"end"` for an `align`, and the missing-value words are read as the word the action takes. `null` is read as `"auto"` on an option that knows that word (`editYScale({ domain: null })`, `editCanvas({ margin: null })`); on an option that takes any text, such as an id or a title, `null` is refused as before.
- **`editCanvas({ margin: "auto" })` gives a written margin back to measurement**, whole or per side, and `createCanvas({ margin: "auto" })` says the default. Axis-label `responsive` works on any Canvas (`true` is the default policy).
- **A field says once how it is shown.** A schema field takes `title` and `format`; axis titles, every legend title, `"auto"` axis and legend label formats and live tooltips read them. A `"$,.0f"`-style format is accepted wherever a format is.
- **`createTreemapPlot({ category, value })` draws from rows**: it builds the hierarchy and its layout itself.
- **A composition slot is named after the plot it holds.** `hconcat({ programs })` without ids names each slot by its one plot (`children.sales`), and `view-N` otherwise; `insertCompositionChild` without an id does the same.
- **`createDensityPlot` and `editDensity` take `xScale` and `yScale`.**
- **`listResources(program)`** (`ggaction/inspection`) lists plots, marks, datasets, scales and guides, each with the action that edits it, the action that removes it and the address to pass. `listPlots` and `listResources` reach into `hconcat`/`vconcat` views and give each entry its `childPath`.
- **`recordedCalls(program)`** (`ggaction/persistence`) returns the calls that wrote a program, as they were written, so a chart can be replayed or shown as code.
- **`chart(program)` continues a `ggaction/basic` program** with every action of the full entry: the same state, trace and history. `program.hconcat(...others, options?)` and `program.vconcat(...)` compose from a program.
- **A second complete plot shares the chart's frame.** A `create*Plot` action added to a chart reads the scales the frame already uses, shares the guides that agree and adds the ones that differ (an x scale of its own gets an axis on the opposite side), in any order of calls and with or without `guides`. A request that states something an existing guide shows differently is refused with `guide-conflict` and that guide's editor.
- **`"auto"` resets a guide offset**: axis title, axis labels, ticks, a complete axis, legend, chart title and facet header `offset`/`alongOffset` return to where the chart would put them.
- **One `missing` vocabulary.** `"skip"` (also `"drop"`) or `"error"` on item marks, plus `"break"` on lines and areas. A complete plot whose rows miss a mapped value draws the rest (a line breaks there) instead of refusing; `missing: "error"` refuses. `createLinePlot` and `createHeatmap` take `missing`. Marks built with `create*Mark` and encoders keep their own default.
- **Appearance encoders infer the field type from the data.** A numeric field on colour, stroke, size, opacity or shape is quantitative on points and cells; series marks (bar, line, area, arc) keep a categorical colour.
- **A treemap needs no layout id or pixel size**: `createTreemapPlot` lays the hierarchy out itself, filling the plot area. A `strokeDash` string is a dash style when it names one and a field otherwise; a `weight` is a field name or `{ field, kind? }` wherever a weight is read.
- **`orderCategories({ by: "value" })`** orders by the plot's own measure, and `by.aggregate` takes `count`. A statistical reference without `source` or `axis` reads the current mark and its one measured axis. `switchCategoryMark` with any other plot or `to` redraws as `switchMark` does.
- **`fitCanvas` says what happened.** Status is `fit`, `overflow` or `unfitted` (with the side and the reason); only a typed layout refusal counts as an answer of the fit (`unfitted`, with its reason), and any other error raised while fitting is thrown; `align: "center"` centres on a fixed Canvas. The margins are solved from what the chart measured, in at most three rebuilds whatever margins it started with.
- **A title measured from its labels stays when the labels go**: it is measured from the ticks or the axis line, and from the labels again when they return. Axis label `wrap` without `maxWidth` wraps at the room each label has. A shared facet legend moved into the plots grows the cells.
- **Breaking: a bare `rotation` is radians everywhere, and one larger than a full turn is refused** with the form to write, `rotation: { value: 45, unit: "degrees" }` (`"deg"` and `"rad"` are accepted), so `rotation: 45` is never drawn as 45 radians.
- **Untargeted creates read the dataset that has their fields**: the data stated last when it has them, otherwise the single dataset that does; several candidates are refused with `ambiguous-resource`.

- **Box and violin plots split by a second field.** A `color` field other than the category (or a violin's split) draws one box or violin per category and series value, side by side in the band, with a series legend when the plot shows guides: `createBoxPlot({ color })`, `createViolinPlot({ color })`, `encodeColor({ target, field })` or `editPlot({ color })`. Quartiles, whiskers, outliers and densities are computed per category and series. `encodeDensity` category placement accepts `series: { field }` (`DensityPlacementSeries`), offsets accept a category-placed density area, and ranged bars accept `layoutSeries({ mode: "group" })`.
- **`removeEncoding({ target, channel: "color" })` takes a series back off** a dot, lollipop, box or violin plot: one mark per category again, the same as a freshly made plot.

- **Horizontal histograms.** `createHistogram({ field, orientation: "horizontal" })` and `encodeHistogram({ orientation })` bin along y and count along x; `xScale` and `yScale` keep their channels. `editPlot({ orientation })` turns a histogram, or a bar plot with a binned position, either way and keeps its series, filters, styles, titles and count-axis settings, and `switchMark` from a horizontal plot to a histogram gives a horizontal histogram.
- **A bar can be binned on y.** `encodeY({ field, bin })` with a count or aggregate on x (or `createBarPlot({ y: { field, bin }, x: { aggregate } })`) gives the same bins, counts, stacks, weights, filters, facets, tick values, labels, selections and animations as the x-binned bar, transposed. Binned-bar errors name the channel involved.

- **`editPlot`.** Revises any plot by restating an option of the action that created it: `editPlot({ y: { aggregate: "mean" } })`, `editPlot({ color: "segment" })`, `editPlot({ orientation: "horizontal" })`. It works on every complete-plot action, including the ones that had no editor (bar, line, area, scatter, histogram, heatmap, pie, rose, radial bar, density, strip, beeswarm, regression and others), and on a mark assembled from encoders.
- **`switchMark`.** Redraws a plot as another kind and keeps its fields, statistic and series: `switchMark({ to: "line" })`. It switches among bar, line, area, point, dot, lollipop, pie, rose, radial bar, histogram, density, ECDF, box, violin, gradient, strip, beeswarm, raincloud, regression and heatmap. When the new kind needs a variable the plot lacks, the error names the option and the fields that fit.
- **What the chart showed is what the redrawn plot shows.** `switchMark` and every plot revision keep the axes, grid lines and legend the chart had wherever the new plot still has what they read: a bar chart redrawn as a box plot keeps its axes and grid, a legend moved to the bottom and retitled follows its marks to a line chart's series legend, grid lines given a colour keep it on a histogram, and a guide the author removed is not drawn again under another name.
- **A series goes to every kind that can draw one.** A plot coloured by a second field keeps that separation as a histogram, density, ECDF or two-sided violin plot, with its legend. A plot without a category axis separates its marks by the category it had, and gives the category back when it is redrawn as a bar. A pie, rose or radial bar plot draws a colour that is constant within each sector and refuses one that would split a sector with reason `series-not-kept`; a gradient or raincloud plot refuses a series with `no-series`; a violin plot facing a field of more than two values refuses with `series-not-kept`. Each refusal names the `switchMark` call that draws the series (to bars, or to boxes); `switchMark({ to, color: false })` hands the plot over without the series, and `editPlot({ color: false })` (or `null`) puts a series down.
- **`switchMark` reads the same words as `editPlot`.** `aggregate`, `value` and `category` are understood beside `to` whatever the new kind calls them, and one position named alone is a category when it is discrete and the measure otherwise: `switchMark({ to: "bar", x: "country" })` on a histogram.
- **`editRaincloudPlot` and `editECDFPlot` are `editPlot` under their own names**, as `editEndpointPlot` is: an edited scale domain, a removed grid, authored axis titles and statistical references come through. Words an author wrote for an axis title stay through every revision, a field change included; only an inferred title follows the variable.
- **An axis title can be given as its words.** `editXAxis({ title: "Country" })`, `createAxes({ x: { title: "Country" } })`, a plot's `guides.axes` and the polar axis actions read a string as `{ text }`.
- **An axis edit that says where the axis stands creates the axis.** `editYAxis({ position: "right" })` on a chart without a y-axis draws one on the right.
- **Box and gradient plots read a bare field name** and infer each position's type from its values, as violin plots do: `createBoxPlot({ x: "country", y: "sales" })`, `editBoxPlot({ y: "units" })`.
- **A reference line, band or statistic follows the scale it was drawn against.** Turning the plot turns it (`y: 100` becomes `x: 100` and back), and a kind that names its scales differently is followed by the scale that shows the same measure. A plot with no axis for that measure (a pie) refuses with reason `reference-not-kept` and names the mark to remove.
- **Reference lines and bands on a histogram.** `createReferenceLine({ x })` and `createReferenceBand({ x })` are drawn against the measured axis of a histogram; the axis reaches a value drawn past the bins and the bins stay as they were.
- **A field named without a type takes the type of its values.** `createLinePlot({ x: "country", y: "sales" })`, `createScatterPlot({ x: "day", y: "sales" })` and the encoders behind them (`encodeX({ field })`, `encodeY`, the polar channels) no longer stop at `Field "country" must contain a finite number`: text names categories, dates (`YYYY-MM-DD`) lie on a time axis (or name the band a bar or cell stands on), numbers measure. A stated `fieldType` and the type a channel already has are kept, and a field that mixes numbers with text still names the row that does not fit.
- **A role restated beside a turn.** `editPlot({ orientation: "horizontal", aggregate: "mean" })`, with `value` or `category` too, revises the plot and turns it in one call; it used to fail on the bar's own position check.
- **`switchMark` to a regression converges.** A kind laid along a measure reads a lone `x`/`y` by the axis named, so the call its refusal names (`switchMark({ to: "regression", x: "units" })`) is the call that works. A date axis handed to a kind that stands on categories is read as its dates.
- **`describeAction` knows the words of `editPlot` and `switchMark`.** Their options are those of the create action they restate, read from the chart; a request that runs is no longer reported `incompatible` for `Unknown switchMark option "aggregate"`.
- **A regression stays with its points.** A regression added to a scatter plot with `createRegression` is fitted again when `editPlot` or `switchMark` rebuilds the plot, with its method and parameters, placement, binding, and what was set on its band and line; it used to be dropped without a word. A plot that cannot hold one (a line or bar plot, a category on x) refuses with reason `regression-not-kept` and names `removeRegression`; a series that cannot be fitted group by group refuses with `regression-group-not-kept` and names `editRegression({ groupBy })`. The same refusal answers `encodeX` and `encodeY` that would read a category on points with a regression, in place of a bare scale error.
- **`removeRegression`.** Takes a regression's line, band and fitted data off the chart and leaves the points, their scales and their guides: `removeRegression({ target: "points" })`, or with no target for the current or only regression. On a `createRegressionPlot` plot it leaves a scatter plot. With no regression in the chart it changes nothing. `removeMark` on a regression's band or line names this call.
- Both keep what was authored on the plot after it was created: mark paint, field and conditional encodings, labels, filters, selections, category order, axis, grid and legend edits, scale settings, statistics revised on the plot's own data, reference lines, overlays, and the plot's place among the marks drawn with it. A guide the author removed stays removed.

### Changed behavior

- **Every complete-plot action reads the same role words in the same shapes**: `category`, `value` (`"field"`, `{ field }`, `{ field, aggregate }`), `aggregate`/`summary`, `color`/`groupBy`/`split`, `x`/`y`, `theta`/`radius`, `orientation`, `data`. Kind-specific words (`field`, `stage`, `valueChannel`, `densityChannel`, `start`/`end`, `edge`) stay as synonyms, `createLayerPlot`/`createAdjacentPlot` read them in `plot.options`, and `editPlot` reads a plot the same way whichever words created it.
- `createAreaPlot`, `createHeatmap` and `createRadarPlot` accept `{ field, aggregate }` and draw from `<id>SummaryData`; density plots turn with `orientation`.

- **A Canvas size is now the size of the whole figure for facets, grids and repeats**, and later title, legend, header and data edits keep it, taking their room from the cells. State a per-cell size with an exact `plot` or `editCanvas({ ..., target: { childPath: [], facetSource: true } })`. A responsive Canvas under a facet is met as the whole figure where the cells can be drawn narrower.
- `facet`/`facetGrid`/`repeatCharts` on a facet revise it instead of failing; a data revision lets a partition that followed the data add or drop cells; unit edits appended to a facet reach every cell.

- **One legend rule for every mark**: a field on a colour, stroke, shape or size channel gets a legend whenever guides are on, point colour, stroke and shape included; an appended encoding brings the legend the plot would have been created with, and marks on one scale share it. `createBoxPlot` draws axes, grid and legend by default like the other create facades; violin and gradient hues keep their colour legend.
- A bare `createGuides()` brings back any missing axis, grid or legend; a suppressed legend stays removed. Restating `encodeHistogram`, `encodeDensity`, `encodeHorizon` or a field encoder keeps the options it already had, and an appended categorical colour on an area splits it into series as at creation.
- `editLegend` on a mark with several categorical legends moves every block for layout-only options; any other change names the block (`ambiguous-legend-block`, `use: "editLegendBlock"`).

- **Removals without `target` are never decided by the mark made last**: with several candidates they refuse with `ambiguous-resource` and `candidates`. A targetless request the current mark cannot take is refused, with the marks that take it in `candidates`.
- A plot appended without `data` reads the author's data, never a plot's own summary or fit table. `ggaction/basic` gains `editCanvas`, and its types declare the editors its runtime has.

- **An exact-plot or responsive Canvas is a function of what it holds now**: adding then removing a guide returns the Canvas to its size, and crowded axis labels and long titles on an exact plot wrap, turn or thin as on the default layout instead of being refused.
- In-plot legends wrap into columns down the plot, and lopsided growth keeps the requested shape (see "The Canvas grows by what was measured" below).

- Violins coloured by a two-value field stand side by side instead of splitting into halves; pass `split: { field }` for half violins.

- `reason: "single-orientation"` no longer applies to histograms; density, ECDF, polar kinds and heatmaps still have one orientation. A `role-missing` hint from `switchMark` names the option on the axis the plot currently uses, such as `y` for a horizontal histogram.

- A fixed regression of a plot made by `createRegressionPlot` keeps the fields it was fitted to through `editPlot`; it used to refit to a restated `y`. A regression plot switched to another kind loses its regression whatever its binding.

- An axis label fallback the author wrote (`labels.responsive`) keeps thinning by multiples of its `skipStride` when one step is not enough, and as its last step keeps the first label alone instead of refusing the chart; an authored `maxWidth` holds for turned labels too. Without an authored width, a turned label's lines run as long as the room away from the axis allows (at least a third of the Canvas's shorter side). The lines of a turned label used to be drawn over one another.

- `editBoxPlot`, `editEndpointPlot`, `editECDFPlot` and `editRaincloudPlot` with only a target return the chart unchanged, like every other editor; an unknown target is still refused, now before the empty request is judged.

- `editOverlay` takes `type` (with the matching `line` or `point` appearance) to turn a line overlay into points and back. What was authored on the overlay is carried through the common rebuild path; its own color moves between a line's `stroke` and the points' `fill`. An `editOverlay` with only a target returns the chart unchanged.

- Box plot outliers take a `fill` like every other box part (`createBoxPlot` / `editBoxPlot` `outlier: { fill }`, default `#111111`). An outlier edit that states no fill keeps a color field encoded on the outliers.
- A call that needs a selection on a chart without one now says so with `reason: "no-selection"` and `use: "selectMarks"`; an ambiguous or unknown selection lists the chart's selections as `candidates`.

- **A call that asks for nothing returns the chart unchanged.** Removing something that is not there (`removeMarkFilter()`, `removeCategoryOrder()`, `removeMarkHighlight()`, `removeTheme()`, `removeEncoding({ channel })` for a channel the mark does not encode, untargeted `removeMarkLabels()`), restating what the chart already says (`bindMarkData` to the same dataset, the same `highlightMarks`, the same `layoutSeries`), and an `edit*` call that names a target and states no change (`editBarMark({})`) used to be rejected. A removal that names an id the chart does not have is still rejected.
- **A constant said after a field encoding replaces it.** `editPointMark({ shape })` after `encodeShape({ field })`, a constant `fill`, `stroke` or `opacity` on any mark editor after the matching field encoding, `editErrorBand({ fill })`, `editBoxPlot({ box: { fill } })`, `encodeRadius({ value })` after `encodeSize({ field })` and `encodeStroke({ value })` on a line or tick colored by a field give every mark the constant and remove the encoding with the scale and legend nobody needs any more. They used to fail with "... cannot be combined with a ... encoding". A line or area split into series only by its color field stays split.
- **Layout makes room for guides; marks are drawn where their data puts them.** A mark or mark label that reaches past the Canvas (a point outside an explicit domain, a long tick, a label added after `fitCanvas`) is drawn as written and `inspectProgram` reports `drawn-outside` with the margin that would hold it; it never changes the layout of the chart or refuses it.
- **A written offset is a minimum outside strict layout.** An axis-title or legend offset given as a number moves out when the labels beside it reach it, in either order of the two edits and around an exact plot too; `inspectProgram` reports `offset-raised` and names `offset: "auto"`. `layout: "strict"` keeps the number and refuses an edit that would put the title or legend over the labels, on every axis title and legend offset.
- **A scatter plot with a quantitative colour and a size field shows both legends.** `removeLegend({ channels: ["color"] })` keeps the size legend.
- **Strict layout measures text with the prepared metrics** when the chart has them, and a strict refusal that rests on an estimated text width says so.
- **A strict refusal advises only a Canvas that holds the request.** The `editCanvas({ ... })` call a strict layout refusal writes out was tried on the chart: appending it and the refused call draws. Margins are tried before a larger Canvas, and where no call held the message names none.
- **A gradient plot's density legend takes room like any legend.** On the default Canvas it was drawn past the right edge; the plot now gives up the room. Facet cells hold none, as a facet removes its cells' density legends.
- **A plot's own `guides.axes` accept `"auto"` for every guide offset** (frame, labels, ticks, title), as the axis actions do, and polar axis labels accept `offset: "auto"` in the create and edit actions and in plot guides.
- **The `legacy-bottom` legend layout is no longer a documented option**; it is still accepted when asked for and saved programs that hold it still load; only rows that reach its fixed title are refused, with `use: "editLegend"`.
- **Settling a facet, grid or repeat no longer repeats a layout trial it already ran.** A six-cell facet takes about 94 layout rebuilds where it took 231 (313 without a legend, from 954), and draws the same figure; the count is pinned by a test.
- **A legend setting another legend cannot show waits and comes back.** A custom symbol, columns, direction or item gap set on a categorical colour or stroke legend, and a gradient's own settings, are kept when the field or scale type turns the legend into another family; `inspectProgram` reports `legend-setting-waiting` with the call that brings them back, and they return when the legend does. This holds through encoders, scale edits, `editPlot` and `switchMark`; the old refusal ("cannot discard custom family settings") is gone. A setting both families have whose value the new family refuses (a title position only one of them draws) waits the same way.
- **`encodeColor`, `editPlot` and `switchMark` draw the same chart for the same request**: legend settings, colour series and legend layout match whichever call asked. A partly stated nested option (`plotBorder`, an underlay) patches what was set, and `false` removes it.
- **A role given a field of the wrong type is refused in the request's words** (`reason: "field-type"`, with fields of the right type as `candidates`) when the request left the type out; a refusal that already has its own reason keeps it.
- **Dot and lollipop plots over raw points stand on the axis that already holds their category**; pyramid plots accept `orientation: "vertical" | "horizontal"`.
- **`context.currentData`, `listPlots` and refusal candidates name derived data by the name the author gave it**, not by a revision id.
- **A plot edited later meets the guides it left.** `editPlot` and `switchMark` rebuild a plot from the request it was made with. A guide that still stands once the plot is taken away (another mark reads the same scale) stands as its author left it: `createBoxPlot({ guides })`, then `editXAxis({ ... })`, then `editPlot({ ... })` keeps the axis edit and is no longer refused as a guide conflict; only what the editing request itself states about a standing guide is compared with it. A second plot that states what the guide already resolves to (`colorMap: "auto"`, `labelMap: "auto"`, a rotation written with a unit) agrees with it.
- **A bar stands on the position opposite its summary.** A number field named there without a type is read as categories, one bar a value: `createBarPlot({ x: "year", y: { field: "sales", aggregate: "sum" } })`, `encodeX({ field: "year" })` on a summarized bar and `editPlot({ x: "year" })` draw one bar a year in either order of calls, as `category: "year"` does. A stated `ordinal` or `nominal` type is kept; a stated `quantitative` there is refused through every one of those calls alike, and the refusal says how to write it. A bar with one position waits for the other when that position changes kind instead of failing.
- **Position encoders keep what they are not told.** `encodeX`, `encodeY`, `encodeTheta` and `encodeR` called without `field` or `datum` on an encoded channel keep the encoded field and change only what the call states: `encodeY({ aggregate: "mean" })`, `encodeX({ fieldType: "ordinal" })`, `encodeY({ scale: { domain: [0, 100] } })`. A channel with nothing encoded still needs a field. `encodeY({ aggregate: "count" })` counts the field the channel had, as `editPlot({ aggregate: "count" })` does; a bar binned along the other position counts its bins.
- **A mark's own position scale follows a field of another kind.** `encodeX({ field: "country" })` on a scatter plot whose x was a number gives a category axis, as if the chart had been built that way. A scale other marks read keeps its type, and the refusal (reason `shared-scale`) says to pass `scale: { id }`.
- **A rule reads its field's type from the values**, like every other mark; `fieldType` is needed only when the values state none. A line's categories can be said on y before its measure on x (`createLineMark().encodeY({ field: "country" })`).
- **Marks that share an axis and measure different things are each named on it.** The inferred axis title joins the measures with " / " (`sum(sales) / mean(price)`).
- **`orderCategories` without `values` or `by` orders by the plot's own measure**: `orderCategories({ direction: "descending" })` puts the tallest bar or the largest sector first. A plot that draws every row is rejected with the `by` to pass. `by: { aggregate: "median" }` is accepted.
- **A second `filterMarks` needs no `mode`.** A filter on a field that is already filtered replaces that condition; a filter on another field is added (AND). `mode: "replace"` and `mode: "compose"` still state either reading outright.
- **Focused data editors find their dataset.** `editFilteredData`, `editSummaryData` and the other focused editors may omit `target` when the chart has one standalone dataset of that kind; with several the error lists them in `candidates`.
- **Derived-data edits flow downstream by default.** `dependents` now defaults to `"recompute"` on `editDerivedData`, every focused editor and `editBin2DData`; `dependents: "reject"` is the explicit guard. It used to default to `"reject"`.
- **`editCanvas` creates a missing Canvas**, as `createCanvas` already revised an existing one. `editCanvas({ width, height })` on a Canvas created with `plot: { width, height }` gives it that outer size instead of failing; stating `plot` and an outer size in one call is still rejected.
- **`removeEncoding({ channel: "radius" })` removes a point's constant radius** when no mark encodes a polar radius.
- **`createLegend` for channels that already have a legend replaces that block.** `createLegend({ channels: ["color", "shape"] })` after a color legend, or `createLegend({ combine: "size-shape" })` after a size legend, draws one block that keeps the position, title and styles given to the earlier one. Blocks on one edge are grouped there; blocks on different edges are rejected with `optionPath: "position"`.
- **Three refusals name the next call.** Removing the `group` of a laid-out series (reason `series-layout`, `use: "layoutSeries"`), removing or replacing an encoding a stored selection reads (reason `selection-reference`, `use: "removeMarkSelection"`, `resourceId` the selection) and changing the type of a shared scale (reason `shared-scale`, `resourceId` the scale) carry a typed reason and the exact call in the message.
- **A regression follows the points it reads.** `createRegression()` called without `x` and `y` now defaults to `sourceBinding: "follow"`: re-encoding the points' x or y, revising their data, or filtering them fits the line again, where it used to stay on the old field. A regression that takes its grouping from the points also regroups when their color or shape field changes. Stating `x` or `y` keeps the previous default, `"fixed"`, a stated `groupBy` (including `false`) stays as stated, and `sourceBinding: "fixed"` pins a regression to the fields its points show now. `createRegressionPlot` follows. `editRegression` with `data`, `x` or `y` makes a following regression fixed to what was named. A following regression records one more trace child (`editSemantic`) and its points carry `derivedBindings.regression`.
- **A band colour set on a regression or error band survives a plot revision.** `editRegressionBand({ color })` followed by `editPlot` used to redraw the band in its default colour.
- **Layout on a fixed Canvas.** A guide that does not fit the margins no longer rejects the edit. The Canvas keeps its outer size, the plot gives up the room, long titles wrap, and crowded axis labels wrap, rotate or thin out. Authored margins and legend or axis-title offsets act as minimums, for a legend group of several blocks too. Pass `layout: "strict"` to `createCanvas` or `editCanvas` for the previous behavior.
- **No chart is refused for space.** When the Canvas cannot hold its guides and a readable plot at the size it was given, it grows by what is missing instead of rejecting the edit. The given size stays the intent (`materializationConfigs.canvas.requestedSize`): the Canvas returns to it when the guides fit again, and `editCanvas` edits that size. This covers long titles on small Canvases, many categories, and sizes smaller than the default margins (`createCanvas({ width: 120, height: 90 })`, `editCanvas({ width: 10 })`), which used to fail with a bare `RangeError`. `layout: "strict"` keeps the exact size and still rejects.
- **Legends wrap.** A top or bottom legend whose row is wider than the Canvas wraps into rows, and a side legend taller than the Canvas wraps into columns, before the plot or the Canvas gives way. They used to run off the Canvas and reject the edit. An authored `columns` is kept as written.
- **Marks get room too.** A table with more rows or wider columns than its viewport, a beeswarm whose points cannot be packed without overlapping, a pyramid label, and radar, rose or radial-bar labels that do not fit around the circle grow the Canvas instead of rejecting the call. `layout: "strict"` keeps the refusals, and they now say how much is missing (`plotShortfall`, `canvasOverflow` in the error details).
- **Legends that do not fit where they are placed.** A legend in a plot corner that is larger than the plot grows the Canvas by what the plot lacks. Two legend blocks side by side on top or bottom reach into the margins before the Canvas grows. A `legacy-bottom` legend takes its lane from the plot.
- **Moving a legend resets what does not apply on the new side.** `editLegend({ position: "right" })` on a legend with `align: "left"`, an inline title or the legacy bottom layout no longer fails: those settings return to the side defaults, and columns, spacing and styles are kept. A setting written in the same call is still checked as written.
- **The Canvas grows by what was measured.** Only the side that is short grows, by the measured shortfall, and a legend that wraps differently as the plot settles no longer makes the Canvas overshoot. When that would grow one side more than twice as much as the other, the Canvas keeps the shape that was asked for if the content fits it in no more area: sixty colour-legend entries (labels such as `item-12`) under a 160 by 120 scatter plot give a 4:3 Canvas, about 500 by 380 with the legend on the right and 650 by 490 with it at the bottom, not 160 by 2650. A side never grows past 16384 pixels; content that needs more is rejected and the message says so.
- **Sizes are whole pixels.** Composed charts (`hconcat`, `vconcat`, facets) and Canvases with exact `plot` dimensions round their outer size up. PDF export draws any chart with a fractional size on the next whole page (640.5×400 on 641×400); the result's `width` and `height` are the page's.
- **Axis labels in compositions and on exact plots.** Crowded axis labels wrap, turn and thin in composition children and on a Canvas with exact `plot` dimensions, as they do on a fixed Canvas, instead of rejecting with "The x-axis labels overlap each other."
- **Turned labels of several lines no longer print over each other.** The lines of a wrapped axis label that is turned stand side by side.
- **An inferred axis title beside a tight margin keeps the edge room its labels leave.** A turned y-axis title holds a quarter of its font size clear of the Canvas edge for its ink. Where that would carry it into its labels' row it now gives up only the part that overlaps, instead of all of it, so its ink stays on the Canvas.
- **Facets make room.** The gap of `spacing: "plot"` is a minimum that widens for the headers and axes between plots. A header too large for the panel margin moves the panel down. A shared legend longer or wider than the facet makes the facet larger. A turned header beside its panel wraps to the panel height, and a header `offset` is a minimum: a header whose lane an axis title needs moves out past it. `layout: "strict"` on the unit keeps the refusals.
- **View headers of independently packed panels line up.** Under `spacing: "content"`, a header with `anchor: "view"` stands off the same whole-pixel edge the panel is packed by, on any side. A panel whose tick label or mark left the plot by a fraction of a pixel used to have its header that fraction off the others; headers now differ by whole pixels only and share one line where the packing lines the panels up. Plot origins, plot spacing and the `content` anchor are unchanged.
- **Side titles wrap.** A left or right title on a chart, composition or facet wraps to the side it runs along before the Canvas grows.
- **Collected corner legends no longer overlap.** With `legends: "collect"`, legends that share a plot corner are placed next to each other.
- **`inspectProgram` reports a grown Canvas** as an `info` finding with `code: "canvas-grown"` that names the requested and the grown size.
- **SVG text that XML cannot hold.** `renderToSVG` writes U+FFFD in place of a control character or an unpaired surrogate instead of throwing on a chart that was built.
- **A taken id says what to do.** Creating a mark or dataset whose id is taken
  is still rejected, and the message now names the action that changes what has
  it (`editPlot`, `edit<Type>Mark`, `reviseData`) and that another id adds a
  second one. Error details carry `code: "duplicate-id"`, `resourceId` and `use`.
- **`createCanvas` on a chart that has a Canvas revises it**, as `createTitle`
  and `createLegend` already did for theirs.
- **Facets of any unit size.** `facet` and `facetGrid` no longer refuse a unit
  that is too small for its panel headers: the unit gains the height, and for a
  header wider than its panel the width, that they need. A facet title wider
  than the facet wraps to it. `layout: "strict"` on the unit keeps the refusal.
- **Listed ticks never leave an axis unreadable.** A `values` list on axis
  ticks, labels or grid lines stays the author's decision through later edits.
  When the axis comes to show another variable and the list names nothing on it
  (no category, or fewer than two measured positions), the axis shows its own
  samples, as many as were listed, and the list returns when the axis shows that
  variable again. Rebuilding a plot no longer fails with "Tick values must be
  inside the scale domain".
- **`editEndpointPlot` is `editPlot` for dot, lollipop and dumbbell plots.** It
  validates its own options and then makes the one shared plot revision, so a
  removed grid or axis stays removed, and annotations, overlays, highlights and
  statistical references come through exactly as they do for `editPlot`.
- **Edits appended to a composition find their views.** A unit action called on an `hconcat` or `vconcat` with no view
  named is said to each view and lands on every view that accepts it: `encodeColor({ target: "bars", field })` edits the
  view that holds `bars`, `editBarMark({ fill })` every view that draws bars, `removeGrid()`, `fitCanvas()`,
  `editLegend(...)` and `reviseData({ values })` every view they apply to. It used to be rejected with a request to name
  the child. When no view accepts the call the rejection carries each view's reason.
- **`editCanvas({ width, height })` sizes a whole composition.** The composed Canvas gets the size asked for and the
  views share it: a concatenation keeps its views' proportions, a facet divides it among its columns and rows. On a
  facet this used to size each panel. `target: { childPath, facetSource: true }` still sizes the unit.
- **Titles wrap on every composition.** A top or bottom title wider than an
  `hconcat` or `vconcat` wraps to the row or column it heads, as it does on a
  facet, and the composition takes the height. A `maxWidth` the author gave is
  kept.
- **Crowded axes thin their labels.** An axis with more labels than its Canvas
  can show (80 categories on 640px) keeps the Canvas the author gave and leaves
  labels out, every 2nd, 4th, 6th, 8th, 12th, ... until they fit, after first
  trying to turn all of them. Every mark is still drawn. The Canvas grows only
  for labels that do not fit even two at a time. A `responsive` label policy
  the author wrote still thins by exactly its `skipStride`.
- **`fitCanvas()` on a small Canvas.** With no minimum named, a fit holds the
  plot to what the rest of the layout holds that Canvas to (160x120, or half of
  a smaller Canvas; never more than an exact plot the author gave) instead of
  refusing every Canvas under about 250px. `minPlotWidth` and `minPlotHeight`
  are kept exactly when given.
- **Gradient legend labels never run together.** The tick labels a colour or
  stroke gradient picks for itself keep at least 4px between them on every
  scale, position and Canvas size: labels that would collide are left out with
  their ticks, evenly on a linear scale. Labels listed with `values` are drawn
  as listed.
- **Legend requests on a facet.** `editLegend`, the focused legend editors and
  `removeLegend` on a facet that has no parent legend now edit the legend each
  panel draws, instead of failing with "requires an existing facet parent
  legend".
- **Untargeted calls.** A call without `target` edits the chart's mark even when a label, annotation or reference line was created last. Previously `createMarkLabels().encodeColor(...)` colored the labels; it now colors their source mark. Style labels with `editTextMark` or name them as `target`.
- **Appended field encodings.** `encodeColor({ field })` and the other appearance encoders, appended to a plot, draw what the plot's create action draws with that option. The legend of the encoding follows it onto a plot that shows guides (not onto one created with `guides: false` or `legend: false`, and not after you removed its legends). A dot, lollipop, density, ECDF or violin plot colored by another column of its data is redrawn with that column as its series; a box plot is redrawn with one box per category and series value; a gradient or raincloud plot refuses with `reason: "no-series"` and names `switchMark({ to: "box", color })`. `createDotPlot`, `createLollipopPlot` and `editEndpointPlot` take the series as `color`.
- **Creating a guide that is there.** `createTitle`, `createLegend` and its typed variants, `createAxes`, `createGrid`, `createGuides` and every axis and grid component creator revise the existing guide with what the call says and return the program unchanged when it says nothing new. Only a call that names another scale or mark than the guide follows is still rejected with `reason: "duplicate-resource"`. `createSizeLegend` and `createStrokeWidthLegend` no longer silently replace a legend and its authored offsets.
- **One way to state a measure.** Every chart action reads a measure as `{ field, aggregate }`, the way `createBarPlot` reads `y`: `createDotPlot({ category, value: { field: "sales", aggregate: "mean" } })` is `summary: "mean"`, and `createPiePlot({ category, value: { field: "sales", aggregate: "sum" } })` is the sum it already drew. `editPlot` takes the role words `category`, `value` and `aggregate` (or `summary`) on every kind and writes them in the plot's own options, so `editPlot({ aggregate: "mean" })` reads the same on a bar, line, dot or lollipop plot. A pie, rose or radial bar plot refuses a summary that is not a part of a whole, and names `count` and `sum`.
- **Revising data.** `reviseData({ values })` revises the source the chart's marks read and names the revision itself (`sales`, `sales2`, `sales3`). `source` given as the ID of an earlier revision now means its current revision; it used to revise the retired snapshot and leave the chart unchanged. A chart that reads several sources still needs `source`, and the error lists them.
- **Singular guides.** `editTitle`, `editLegend`, the axis line, tick, label and title editors, and the grid editors (Cartesian and polar) create the guide from the same options when the chart has none. `removeTitle`, `removeLegend`, the axis removers and `removeGrid` return the program unchanged when there is nothing to remove. A strict `create*` on an existing guide names the `edit*` to use.
- **Facets.** A unit action called on a facet, facet grid or repeat edits the retained unit and replays the composition, as `editFacetSource({ action })` does. A unit whose top margin has no room for facet headers gains that room instead of rejecting `facet`.
- **Constant color.** `encodeColor({ value })` on a line or area that was split only by its color field keeps the series as a group, so the lines stay separate in one color.
- **Field encodings through a rebuild.** A field or conditional encoding appended to a dot, lollipop, dumbbell, ECDF, Raincloud or switched category mark (`encodeColor`, `encodeSize`, `encodeShape`, `encodeStroke`, `encodeStrokeDash`, `encodeOpacity`, and every other non-position channel) stays bound when a later `editEndpointPlot`, `editECDFPlot`, `editRaincloudPlot` or `switchCategoryMark` rebuilds the mark. The scale keeps its authored palette, an automatic domain is computed from the regrouped data, and a legend created for the encoding returns in its place. An encoding the owner's own options produce still follows the edit, and one the author removed stays removed. When the revised plot no longer has the field, the edit is refused and names `removeEncoding({ target, channel })`.
- **Category order through a replaced scale.** A category order follows the category a mark shows: `editEndpointPlot({ category: { field, scale: { id } } })` with a new scale id, or with another category field, keeps the order declared by `orderCategories`.
- **Mark labels.** `createMarkLabels()` with no content works on every plot kind. It shows the series name at the end of a line or an area, the plotted quantity above a point, and the shaded quantity in a heatmap cell; bars and sectors still show their value. A plot that draws a range (box, gradient, raincloud) is labelled at its centre line, and a plot with marks beside its owner (regression) at the owner. Area marks are label sources.
- **Label values.** A label on a summarized line (`y: { field, aggregate }`) shows the summary where the line ends; it used to show the last row's raw value. A number with no `format` prints as written when that is short and otherwise keeps four significant digits (`24.33`, not `24.333333333333332`); pass `format` for anything else.
- **Series from color.** `createAreaPlot`, `createDensityPlot`, `createECDFPlot` and `editECDFPlot` take a color field alone as the series, as `createLinePlot` does. They used to reject it unless `groupBy` repeated the field.
- **Highlights on a plot.** A highlight on a box plot stays with the right boxes when the plot is revised (median lines used to follow the draw order), and outliers that are turned back on join it.

- `switchMark` turns a plot with `orientation` the same way create and `editPlot` do; switching to density horizontally draws `densityChannel: "x"`.
- A rug plot turned with `editPlot({ orientation })` keeps its axis, title and edge; an interval plot keeps its gridlines, bounds and offsets.
- `false` in `color`, `groupBy` or `split` means no series on every plot kind, at create, edit and switch. Regression's own `groupBy: false` (one fit) is unchanged.
- Each summarizing kind draws one list of statistics, checked the same way at create, edit and switch; others are refused as `invalid-value` / `statistic-unsupported` with the list in `candidates`. A quantile's probability is `probability`; `p` is read as the same value.
- A bare `createGuides()` restores what each plot's create action draws by default: strip, beeswarm and rug plots get no inferred grid unless they asked for one.

- A facet, grid or repeat never draws a cell with a plot below its minimum (or of zero size). When the whole size can't hold its cells, the figure grows only as much as they need; an authored `responsive.minPlotSize` is never shared away.
- The Canvas size of a faceted, facet-grid, repeated or concatenated chart no longer drifts on the side it can hold. When the whole size cannot hold the views on one side, only that side grows, by the least whole pixels that draw them; asking for any smaller size draws the same figure, whatever edits led there.
- A view drawn as a share of a figure lets its plot give way to its guides (down to 16 x 12) before the figure grows, so several figures that grew before are drawn at the asked size.
- In a concatenation, a view that cannot be drawn smaller keeps its size and the other views share the remaining room; a row-column facet grid shares the whole size among all row and column values.
- A share the cells refuse no longer stops settling: the figure finds the closest size its cells can be drawn at, instead of keeping them at the unit's full size.
- `createLegend({ combine })` combines the blocks a mark already has, like `editLegend({ combine })`, on the edge they share. A size-shape combination accepts other channels as separate blocks, and a list without shape and size is refused with `optionPath: "channels"`.
- **One color ends the color series it replaces.** `encodeColor({ value })` on a bar, dot, lollipop, box, violin or histogram that was split by a color field draws one series in that color, so a later `switchMark({ to: "pie" })` or `editPlot` reads a plot with no series. A line or an area still keeps its lines apart and only changes their color.
- **A regression and a color series agree in either order.** `encodeColor({ field })` on a scatter plot with a regression fits one line per series, as `createRegression` after the color does; a series too small to fit falls back to one line for all points. The first order used to be refused, the second to throw an untyped error.
- **Removing an offset stacks the series.** `removeEncoding({ channel: "xOffset" })` (or `yOffset`) on grouped bars is `layoutSeries({ mode: "stack" })`, the one layout without offsets: the bars stay drawn in their bands. It used to be refused, and before that to leave the mark drawing nothing.
- **A series with a single point bounds no band.** `createHorizonPlot` and `createAreaPlot` on data where some series hold one row draw the series that have two or more and skip the others, instead of throwing "requires at least two points".
- **A title on a faceted or concatenated chart is no longer refused for not fitting.** It wraps to the composition (never narrower than 96 px), and a `maxWidth` or `alongOffset` that carries it past the figure makes the Canvas grow on that side. Charts built from `layout: "strict"` views refuse with `reason: "canvas-overflow"`.
- **A legend drawn once for a facet or concatenation treats an authored `offset` as the least distance** and moves clear of axes, labels and headers; the figure may be larger. Strict views refuse with `reason: "guide-collision"`, `optionPath: "offset"` and the clearing offset in `limit`.
- `facet`, `facetGrid` and `repeat` give cells the room an in-plot parent legend lacks at creation; a facet whose in-plot legend does not fit no longer fails with the internal `Local plot bounds … must fit its placement`, and the refusals that remain are typed.
- A statistic that is undefined for a group (`ciLower`, `ciUpper`, `stdev`, `variance`, `stderr` of one value) leaves that group out of the marks, axis and legend on every plot kind and route; `createAreaPlot`, `createRadarPlot` and summarized scatter plots no longer throw `Field … must contain a finite number at row N`. An area with `missing: "break"` keeps the group and breaks there, and a stated domain is not shortened.
- On aggregated bar and line plots, a series whose every group lacks the statistic no longer keeps a legend entry or offset slot.
- `createSummaryData` and `editSummaryData` accept `empty: "omit"`, which leaves out a group whose statistic is undefined.
- `encodeHistogram` restated with the other `orientation` (with or without `field`) turns the histogram, as `editPlot({ orientation })` does; `editPlot({ target, orientation })` turns histograms and binned statistic bars built from marks and encoders.
- `editDensity` and `encodeDensity` with another `densityChannel` turn a baseline density instead of throwing.
- `editPlot({ orientation })` on a histogram created with `xScale` or `yScale` moves those scales with their axes.
- Adding a title to a faceted, repeated or concatenated chart, or moving it with `alongOffset`, `maxWidth` or `align`, no longer leaves the figure narrower or shorter than the size asked of it, and no longer changes the side the title does not reach past. A title that reaches past the views adds only what it passes them by, and a composed figure that cannot be drawn at the asked size settles at or above it rather than at the closest size.
- A chart that stands alone no longer grows to many times its area to keep its aspect ratio when a title is moved far along its side; only the side the title needs grows.

### Earlier decisions survive later edits

- **Removals leave nothing waiting.** `removeRegression` and the other remove actions take the paint a part waited with along with the part, so the chart is the one it was before the part was added. A paint restated on an owner (`editErrorBar({ stroke })`) replaces the paint its turned-off parts waited with. Removing a scatter plot's colour no longer rebuilds the plot, and a colour legend keeps its spacing when only the scale type changes.
- Plot edits keep a filter on a raincloud's observations, point jitter and packing, a grid styled on a plot without axes, and listed axis ticks.
- **What a plot edit states wins** over the appearance it replaces: fill, legend, grid, axis title, scale domain and palette given to `editPlot` used to be ignored when the plot already had one.
- `editPlot({ color: false })` also puts down a series bound with `encodeColor({ field })`, and a later `switchMark` does not split by it.
- An order set by `orderCategories` without `by` follows the plot's statistic after `editPlot({ aggregate })` or `editEndpointPlot({ summary })`.
- Inferred axis titles follow the field after `editPlot` (violin included); an authored title that stays over another variable is reported by `inspectProgram` as an `authored-state-kept` finding with reason `axis-title-kept`.
- A dot, lollipop or pie created with `value: { field, aggregate }` takes a new statistic; `value: { aggregate }` changes only the statistic. `editRaincloudPlot` takes `guides` and `coordinate`; `editECDFPlot` takes `line`, `labels` and `guides`.

- **A second `createRegression` revises the regression that is there.** Points carry one regression: on points that already have one, the call states its options to it as `editRegression` would, and returns the chart unchanged when it states nothing. It used to fail with `Dataset "…RegressionData" already exists`.
- **A regression given its fields turns with its plot.** After `editPlot({ orientation: "horizontal" })`, a fixed regression explains what is now vertical by what is now horizontal, as a following one does.
- **A regression plot's request and its regression agree.** `editRegression({ y })` no longer moves the plot's points: the field stays the regression's and the request records `sourceBinding: "fixed"`, in either order with `editPlot`. Fit options said to the regression are recorded so the plot rebuilds the regression as it is: `editPlot` no longer fails or brings back a removed band after a change of method, level, interval or prediction grid. `editPlot({ sourceBinding: "follow" })` hands the regression back to the points.
- **`groupBy: true`** hands a named regression grouping back to the points' series (`editRegression`); `createRegression` and `createRegressionPlot` accept it as the same as leaving `groupBy` out. Color and shape that name different fields are refused as `ambiguous-resource` with `optionPath: "groupBy"` and the candidates.
- `editRegression`, `editRegressionLine` and `editRegressionBand` with nothing to change return the chart as it is after checking their target, as the other editors do.
- **No leftover regression color scale.** The scale a regression made for its groups is removed once nothing reads it; lines grouped by the points' color field share the points' palette, whichever was set first.

- Every complete-plot action records its request on the plot it creates (`materializationConfigs.plots`). The plot editors (`editBoxPlot`, `editViolinPlot`, `editDensity`, `editEndpointPlot` and the others) and a top-level `encodeX` or `encodeY` keep that record current, so a later rebuild starts from the plot as it is now.
- `removeMark` on a recorded plot also removes the datasets the plot derived for itself and the graphics it drew on the Canvas (a gradient plot's density legend), and no longer fails with `Scale "…" has no supported consumers` on a rose, radial bar or heatmap whose Canvas adopted a measured layout.

- `editEndpointPlot`, `editECDFPlot`, `editRaincloudPlot` and `switchCategoryMark` rebuild their marks and now carry every decision made after construction: category order, mark paint, guide appearance and authored titles, attached labels, selections and highlights, and mark filters. Changing the statistic of a sorted dot plot keeps the order.
- A stored tick sample, category order, mark filter or reference line no longer makes an unrelated later edit fail. Listed tick, label and grid values and listed category orders are checked when authored; afterwards values the data no longer covers are skipped and return when the data brings them back.
- `orderCategories` infers its channel when the mark has one categorical position, summarizes the rows behind dot, lollipop, box, violin and ECDF plots, and accepts `aggregate: "median"`.
- A font-size edit scales a stored line height it would outgrow instead of failing.
- A filtered box plot keeps its y-axis in step with its data: a later data edit that brings larger values no longer leaves the whiskers and outliers outside the plot or fails with a guide-space error.
- A grid added on the category axis of a lollipop or dot plot is drawn again after `editEndpointPlot`.
- `filterMarks` on a lollipop or dumbbell plot filters the stem, start and connector with the endpoint, and a category order and a mark filter combine in either sequence on endpoint and box plots.
- A reference line added to a filtered plot no longer blocks a later plot edit (`Dataset "…" already exists`).
- `createMarkLabels()` attaches to the chart's mark after a dataset was added, and after a filtered plot's statistic changed.
- `editBoxPlot` keeps an earlier category order and paint given through `encodeColor` or `encodeOpacity` when it changes the measure, and no longer fails on an axis that shows labels without ticks.
- Paint given to a part of a box plot or an error bar through a mark action (the median, a whisker, one cap, the outliers) is kept by every later `editBoxPlot`, `editErrorBar` and `editPlot`. An edit that states a part's paint (`whisker: { stroke }`, `editErrorBar({ stroke })`) states it for all of that part.
- A grid the author removed stays removed when the plot is turned or switched to another kind.
- `editBoxPlot`, `editViolinPlot` and `editGradientPlot` read a restated role from the rows the plot was made from, so `x: "group"` works without a `fieldType`.
- `encodeColor` with a measure (`{ field, aggregate }` or `fieldType: "quantitative"`) on stacked or grouped bars replaces the series color instead of failing: the series stay split and each part is painted by its measure. A color that states an `aggregate` is quantitative without a `fieldType`.
- An overlay through points no longer needs `orderBy`: it runs along the axis that names the points (x through a scatter), and an order that was not stated follows the plot when it is turned.

- A grid redrawn when a plot is rebuilt (turned, edited or switched) stays beneath the marks.

- Removing a legend block lays out the remaining blocks as if it had never been there; a gradient plot's density legend returns beside the plot. A size block that follows its categorical block keeps whole-legend placement when that block is removed.
- An edit to either view's color legend reaches a shared color legend, whichever view is placed first. `createAdjacentPlot({ share: { color: true } })` keeps a legend placed with `editLegend({ at })`; a group placed with `at` keeps its stack when collected, and a collected legend can move to any edge.
- A whole-plot `removeLegend()` stays in force through later encodings, `editPlot` and `switchMark` (polar included) until `createLegend`.
- A legend that a new field encoding brings joins the plot's legends where the author placed them, and a legend that went away with its encoding comes back for the next field.
- A facet, grid or repeat settles at the same size however it was reached: rebuilding the same chart, revising it with the same rows, removing and re-making the facet, an edit followed by its inverse, or a save/load before any of these no longer changes the figure's size. Every settle starts from the cells drawn at the plain share of the asked size, so the settled size depends only on what is asked and what is drawn.
- `filterMarks` on a field the drawn marks do not each carry keeps the matching rows before they are summarized, for dot, lollipop, area, aggregate bar, pie, histogram, box, violin and ECDF plots, instead of drawing nothing or refusing with `selection-grain`.
- A rows filter survives `editPlot`, `switchMark` (including to a pie) and `reviseData`; `removeMarkFilter` summarizes every row again, and removing the plot releases the filtered rows. A filtered histogram no longer throws when its data grows.
- `editPlot({ category })` after `orderCategories({ values })` draws the new field in its default order; an order `by` a rule keeps applying. A stored values list skips values the revised data no longer has.
- A removed axis stays removed for the role it showed when the plot turns or changes kind.
- `switchMark` and `editPlot` keep mark labels: labels on a part that no longer exists (a box's median) move to the new mark, and labels created without content show what the new mark stands for. Labels with explicit content the new mark cannot show are refused with `reason: "labels-not-kept"` and `use: "removeMarkLabels"`.
- `editXAxisTitle`, `editXAxisLabels`, `editXAxisTicks`, `editXAxisLine` (and the Y editors) and `createXAxis`/`createYAxis` after a removal draw that part on the scale the plot uses.
- Line and area series with a single point no longer throw: lines draw a single-point path (aggregate and polar too), areas skip the isolated sample.
- `editPlot`, `switchMark`, `encodeColor` and `removeEncoding` read and write one answer for what colors a plot, so `editPlot({ color })` after `encodeColor` or `removeEncoding` colors by the stated field with its legend, and `switchMark` to a summary plot keeps a color field bound with `encodeColor` instead of refusing it.
- `switchMark` keeps a constant color, moving it to the new mark's color property (a line's stroke, a bar's fill), and keeps it over a pie's own category colors. `removeEncoding({ channel: "color" })` removes a constant color set with `encodeColor({ value })`, and `color: false` also removes a color by the plot's own category and a constant color.
- A rebuilt plot keeps the legend of a field shown by another channel such as shape, and a legend the author moved keeps its position when it is drawn again after `removeEncoding` then `encodeColor`, `switchMark` or `editPlot`.
- **Mark labels on every point glyph.** `createMarkLabels()` anchors on a point drawn with a stated shape, size or stroke as on a default point; a plot whose points were restyled used to get no labels.
- **Category order under a mark filter.** `orderCategories({ values })` and `orderCategories({ by })` on a plot filtered with `filterMarks` check and order against the rows the plot was made from, so an order that names a filtered-out category is accepted and comes back when the filter is removed.
- **A removed grid stays removed.** `removeGrid()` holds through `switchMark`, `editPlot` and every other request that draws the plot again; `createGrid()` brings it back.
- A decision whose field or part goes away is kept and comes back with it: a listed category order, a part's paint (error-bar caps, a gradient's centre, a regression band, a box plot's median through a round trip to a violin), an authored legend title and data bound to a part.
- `editBoxPlot`, `editViolinPlot`, `editGradientPlot`, `editRadarPlot`, `editEndpointPlot`, `editECDFPlot` and `editRaincloudPlot` are `editPlot` under the kind's name: they accept their create action's options, keep what `editPlot` keeps, and refuse a missing field or an option the kind does not take with a typed error before any change. `editViolinPlot({ split: false })` draws the violin unsplit.
- `removeEncoding({ channel: "color" })`, `encodeColor` on a summarizing plot and `bindMarkData` on a plot draw the same chart as the matching `editPlot` request. Binding data to a part whose data the plot makes is refused as `chart-owned` with `use: "editPlot"`.
- Position encoders infer the type again for a new field and keep a type the author stated. `encodeColor` with a field of another kind no longer refuses the old legend kind's own settings (item gap, row padding, gradient length); block overrides still refuse as `legend-not-kept`.
- A constant paint, a constant opacity and a stroke width survive `switchMark` round trips; a `filterMarks` on a raincloud without a target filters the same parts as one with a target.

### Errors and inspection

- Every built-in refusal carries a `reason` and a way on: a `use` (a call that runs on the refused chart, or only asks for options), `candidates`, or `expected` (the kind of value the option takes); the refusal contract test provokes refusals across every public action and runs each `use` it names on the chart that was refused. A value the declared option type does not admit is `bad-value` with `optionPath`; a required option left out is `required-option`; a dataset the chart lacks is refused naming the datasets it has; a strict-layout overflow says by how many pixels and the `editCanvas` call that holds it. A contract test sweeps every public action. A refused request is read again in neighbouring words only when it is plain data: its getters are never run a second time. `inspectProgram` also reports `unplaced-mark`; a graph filter name that matches both a data field and a graph attribute is refused as `ambiguous-field`. Restating `selectMarks` returns the chart unchanged, colour ramps accept CSS named colours, and `removeTheme`, `removeTitle` and `removeTextMetrics` are declared with `ScopedTargetOptions` (a scoped target and nothing else).

- `comparePrograms` returns `differences`: each changed path with its value before and after. `describeAction` gives every option its `kind` (and `choices`), whether it is `active` on this chart, its `current` value, and `editableVia` for a setting another action owns; extension actions describe their options the same way. `inspectProgram` lists the decisions a chart is keeping for later with the call that brings each back, and what can be known before drawing: `empty-mark`, `clipped-items`, `preparation-required`. Each trace node keeps the `request` as it was written. The MCP adapter takes a `program` to describe an action against.

- A role word a kind lacks is refused with `reason: "no-such-role"`, `candidates` and `use` (`switchMark` on edit); a role stated twice with different values is refused with `role-conflict`, a statistic stated twice with `statistic-stated-twice`, and a role word naming a missing column with `field-unavailable` and the columns.

- `removeEncoding` refuses to remove a position a drawn mark needs (`position-required`) and names a call that draws it again; an encoder call with no field, value or source is a typed `invalid-option`.

- **Every refusal from a built-in action carries a specific `code` and a `reason`** listed in Errors and Recovery. A failure no validator typed takes the reason of its JavaScript error class at the action boundary (a `TypeError`, `RangeError` or `SyntaxError` is `bad-value`, any other error `unsupported-request`), never a reason guessed from its message; extension actions registered with `action()` keep `action-failed`. `use` names a call only when that call runs on the same program (the Basic entry drops a `use` it lacks and says `chart(program)` from the full entry has it); `target` is what that call addresses, and `optionPath` is the path of the option in the request (`margin.top`).
- **`describeAction` runs the call by default** and says `supported` only for a call that ran; `execute: false` runs the static checks alone and answers `unverified`.
- An option written in a neighbouring word beside the action's own (`removeMark({ id, target })`) is refused with `reason: "option-renamed"`; a plot that cannot share the chart's frame with `incompatible-frame` and the `createAdjacentPlot` call that draws it; a bare `rotation` beyond one full turn with `rotation-unit`; a Canvas larger than a PDF page with `page-size`.
- `inspectProgram` reports rows a plot left out for a missing value (`missing-skipped`, with the count and fields), derived data no mark reads (`unread-data`), and the dataset an untargeted create chose (`resolved-target`, with `candidates`).
- A table or part a plot made for its own marks is changed through the plot: `chart-owned` and `owned-mark` refusals name the plot and its editor.
- Creating a second resource with a taken default id is refused with `duplicate-id`, naming the holder and its editor; ids are never invented.
- `orderCategories` on waterfall and OHLC plots refuses with `data-order` (`use: "editXScale"`); colour re-encoding that needs another legend kind refuses with `legend-not-kept` (`use: "removeLegend"`). Unknown `removeData`/`removeScale`/`removeCoordinate` ids come with `candidates`.
- `describeAction(..., { execute: true })` reports the mark a targetless call changed.

- Automatic layout decisions are reported as `labels-adapted`, `title-wrapped` and `legend-wrapped` inspection findings.
- An exact plot that cannot hold an in-plot guide names the plot that can (`requiredPlot`, `use: "editCanvas"`); a negative title offset no Canvas cures is refused at once with the offset that fits (`use: "editTitle"`); values a side or corner legend cannot take are typed `fixed-placement` with `use: "editLegend"`.

- `editPlot` and `switchMark` read a statistic as an operation, a parameter object or `false`, and refuse one the kind cannot draw (`statistic-unsupported`, with candidates) or one stated twice (`statistic-stated-twice`) instead of ignoring it.

- A plot made by `createRegressionPlot` revised onto a category (`editPlot({ x: "region" })`) is refused with `reason: "regression-not-kept"`, `target` and `use: "removeRegression"` instead of `Unknown regression point target`. A `createRegression` target that cannot hold a regression is refused with `reason: "regression-source"` and says why.

- A field that is a column of no data the mark reads is reported as that, with the columns there are (`reason: "field-unavailable"`, `candidates`), instead of `must contain a nominal value at row 0`.
- `getErrorDetails(error)` adds `action` (the action you called), `reason` and, when known, `use` (the action to call instead) and `candidates`. Reasons: `duplicate-resource`, `missing-resource`, `mark-type`, `encoded-property`, `discrete-axis`, `selection-grain`, `composition`, `facet-header-space`, `guide-space`, `outside-domain`, `channel`.
- `createMarkLabels()` on a box plot shows each median beside its median line, and `encodeOpacity({ value })` applies to a pie or donut, so both calls work on every chart kind that has items to label or paint.
- A reference line beyond a fixed scale domain (set with `editScale`, or the 0–1 share of an ECDF) is refused with the domain and the way out instead of being drawn off the plot or reported as missing guide space.
- `orderCategories` with a `channel` that has no categories names the channel that has them.
- A target of another mark type, an unknown scale, a tick count on a category axis and a selection on a field the marks do not keep each say what the chart has and what to call.
- `describeAction(program, { action, options })` runs the call on the immutable program and reports the failure a static check cannot see.

- Rendering a point mark that is missing a position is refused as `incompatible-resource` / `position-missing`, with the encoder to call in `use`.
- `editLegend({ channel, at | blockLayout })` is refused with `reason: "group-placement"` and `use: "editLegend"`: placement belongs to the whole legend group.
- Legend options a block does not have (`values`, `gradient`, `count`, `representation`, `clipHeight`) are refused with `reason: "block-option"`. `share` naming an unencoded channel, and a malformed `plot.inherit`, are refused with `invalid-option`.
- Radar `wide.summary` and unknown aggregates on self-summarizing kinds are refused with `statistic-unsupported`, `candidates` and a working `use`.
- When no group defines the requested statistic, the request is refused with `reason: "statistic-undefined"`, naming the statistic, the field and a call that draws; bars binned along a position whose statistic is undefined in every bin are refused the same way instead of drawing nothing. A mark that cannot read an author-made summary because of value-less rows is refused with `editSummaryData({ target, empty: "omit" })` in `use`.
- `listPlots` (from `ggaction/inspection`) lists each plot of a program with its kind, the fields behind its roles, its parts, the data it owns and the calls that edit, redraw and remove it. `getPlotComposition` also returns `plot`, `ownedData` and, for a channel read from a summary, whether the chart or the author owns that summary and which editor to use. `PlotRecord`, `PlotRecordRoles` and `MaterializationConfigs` are declared types.
- `editPlot`, `switchMark` and the plot editors that rebuild a plot from its record add one trace node instead of their rebuild steps; a call written without a target records the target it resolved. Snapshots of edited programs are about 2 to 3.5 times smaller.
- Appearance sources reported by `inspectProgram` stay `family` or `explicit` after `switchMark` and `editPlot` instead of `unknown`.
- Derived-data revisions are numbered (`…Revision2`) instead of nesting their names.
- Loading refuses a snapshot with unknown `context` keys (`reason: "unknown-context"`) or unknown trace actions (`reason: "unknown-action"`). `getDatasetSchema` without `data` is a typed refusal.
- The task resolver plans the remove action of the thing named for removal requests ("remove the regression line" → `removeRegression`); action cards list remove actions in `editableVia`; the MCP server reports the package version.

### Documentation and tests

- CI and the release workflow deal `npm test` over four runners (`npm test -- --shard=<i>/4`), and run the browser tests, the pixel comparisons and the generated editing scenarios in a job beside them (`rendering`, `verify-rendering`). In CI the shards are `test-shards` and `coverage-shards`, and the jobs that join them keep the names `test` and `coverage`, which the rule protecting `main` requires: a matrix job reports as `test (1)`, never as `test`. One runner needed most of the 90 minutes a check may take for the whole suite. Coverage is recorded by four runners too (`npm run test:coverage -- --shard=<i>/4`) and reported by one job from what all of them recorded (`-- --join=4`), which refuses a shard that failed or a test file no shard ran. The refusal contract, the one test file that took a process over 45 minutes there, is registered in six parts that run side by side.
- The append-only editing test applies only target-free requests, including `editPlot` (re-measure, turn, series) and `switchMark`, and after each step checks that the earlier program is unchanged in its specs, scales and configs, that every drawn graphic (marks, labels, guides, titles, legends) lies inside the Canvas, and that no guide block overlaps another.
- A generated property test (`test/contracts/append-only-properties.test.js`) appends seeded sequences of common requests to 14 base charts, compares the drawn chart with an independent model, checks replay and save/load, requires typed refusals, and prints shrunk repros. `GGACTION_APPEND_ONLY_SEQUENCES`, `_STEPS` and `_SEED` run more.
- Bundle, package and search-index ceilings are the last release's measured sizes plus a stated margin, 22% for this release (`scripts/size-ceilings.js`); `scripts/record-release-sizes.js` records new sizes after a release.
- Consumer fixtures write to the temp directory; output files they had left at the repository root were removed.

- New page: Editing a Chart, with the request-to-call table, target rules and the recovery table. Troubleshooting, Errors and Recovery, Program Inspection and the LLM authoring contract describe the new defaults.
- `test/contracts/append-only-editing.test.js` applies seeded sessions of target-free requests to ten chart kinds on the default Canvas and checks every step draws, leaves the earlier program unchanged and keeps earlier decisions.

- Add `switchCategoryMark` to the full program for single-layer, guide-free grouped bars and points. It reuses explicit summaries and manages a temporary summary when switching aggregate bars to dots.
- On summarized dot plots, `orderCategories` now counts source observations and can order by input fields. Ordering by an output field still uses the summarized values.
- Every documentation snippet keeps the program an action returns, and a documentation test rejects a dropped result. The claims on the editing hub, encodings, data-revision, Canvas and troubleshooting pages are executed and checked.
- `docs/errors-and-recovery.md` lists every `reason` with the message it starts with, and a test reads the reasons from the source; search finds the page from a pasted error message; troubleshooting starts from `getErrorDetails`.
- New walkthrough "Revise a Chart by Appending Calls" and recipe sections for `editPlot`, `switchMark`, `removeLegend`, `removeFacet`, `createRegressionPlot`, `removeRegression` and the reference and annotation actions; every tutorial and recipe links the editing hub.
- Hand-written examples on the documentation pages no longer pass margins that only made room for guides; a program copied from an example folder that still sets them says so under it. Generated pages no longer embed commit SHAs; availability names the release that introduced each action; option presence reads Required, Required in some forms, or Optional.
- New page: Migrating to 0.0.30, with each call that behaves differently from 0.0.29, its old and new result, and what to write instead; a test runs the 0.0.30 column.
- Documentation search ranks a page by the task words in its title and the editing-hub requests ("make the chart bigger", "switch to a line chart", "reorder categories", "rename legend title"), and a pasted refusal message finds its row in Errors and Recovery whatever names it carries; the refusal contract test checks that every refusal's message is found that way.
- The README Quick Start uses the full `ggaction` entry, so the program it draws can be edited by the calls below it; `ggaction/basic` is described as the smaller drawing-only entry.
- Tutorials follow the order line, bar, histogram before interactive and polar charts; Errors and Recovery sits next to Troubleshooting; the action reference no longer prints catalog role tags and prints every option type in full; every gallery example is reached by a filter button; the examples index lists every example folder, including walkthroughs and development fixtures.
- Examples, tutorials and the editing hub use `encodePointRadius` for a constant point radius; scatterplot tutorial variants append to the drawn chart instead of rebuilding it.
- The layout oracle (`test/support/layoutBounds.js`) also fails a guide drawn over marks; failures that remain are named in `test/support/appendOnly/knownLayoutFailures.js`. A scheduled workflow (`append-only-search.yml`) runs 300 property sequences that rotate daily, outside the pull-request gate, which runs the fixed seeds and every seed a search has found; CI runs an `installed` suite against the packed tarball, and a `node-spread` job across supported Node versions; Linux runners are pinned to one image.
- The test runner gives each test file 45 minutes (`--test-timeout`, where Node has it): a file whose process never ends is cut and named instead of holding the whole run to its deadline.
- A facet whose headers are wider than its panels is tried wider before it is tried taller, so it is composed far fewer times (about a third of the time for a three-column facet with long headers); the figure it settles on is the same.
- A channel of a combined legend that takes another field (`encodeColor`, `encodeShape`, `encodeStrokeDash`, or `editPlot`) leaves that legend for one of its own instead of being refused; the legend it left keeps its title, place and order over the channels still on its field.
- `programMeaning(program)` and `sameChart(a, b)` in `ggaction/inspection` compare two programs by what they draw and mean, ignoring allocated ids, key order and history.
- The generated append-only test now also facets, composes, layers and resizes the chart, starts on four Canvas sizes, covers eleven more plot families with their own editors, and checks every view of the result; a shared layout check (every drawn graphic inside the Canvas, no guide block over another) runs in it, in the session test and in the scenario engine. The offline generated scenarios run in `npm test`.
- Examples no longer set margins unless a pixel-comparison baseline is drawn from them, and no page or example filters out rows with missing values before plotting; tests check both. A program copied from a fixture example says so above the code.
- New example `examples/edit-by-appending/` revises a bar chart with `editPlot`, `switchMark` and `editTitle`; `examples/switch-category-mark/` is a program. The README demo's annotation uses `createAnnotation`. Examples state their calls once, as a chain; `publicCalls` arrays are gone.
- Getting Started has a no-install page that loads the published package from a CDN. The combo recipe shows its calls instead of an import.
- Each API page opens with what the feature is for, before any rule or refusal; tutorials, recipes, Getting Started and the README avoid internal vocabulary (materialize, semantic, facade, atomic, owner, provenance); tests check both.
- Search finds the Errors and Recovery reason table from a short thrown message with no quoted name (for example "Table requires columns.").
- Pages no longer carry a per-page status line or provenance block; the header chip and the Version page remain. Committed provenance files record `contractId: "development"`; the release computes the fingerprint, so ordinary commits no longer rewrite it.
- `npm run docs:generate` runs every generator in one process; `npm run docs:check` reports every stale artifact in one pass.
- Corrected: `encodeChannels` needs no `target` when the chart has one mark; margin `"auto"` and `null` are implemented; a quantized color legend reports `legend-setting-waiting` instead of the claim that the legend is not kept.
- The documentation header's version link is named by the text it shows ("dev" or the version) before its description, so a voice command that says what is on screen reaches it.
- The cancellation test of the consumer fixtures waits until a pid file holds a whole process id; a file read while still empty was taken for process 0, which is always alive.
- Development dependency `vite` 6.4.5 → 6.4.6, for an advisory against its development server. `vite` is not part of the published package.

## [0.0.29] - 2026-11-08

- Publish the documentation release recorded in the unpublished 0.0.28 candidate below; the runtime is the same as 0.0.27.
- Release verification treats the animated documentation GIF like the PNG figures, whose native Canvas raster bytes vary across operating systems, and a test checks its format, size and frame count.

## [0.0.28] - 2026-11-08

This release changes documentation and examples only; the runtime is the same as 0.0.27.

### Documentation

- The gallery and home page show real-data charts: maps, a Sankey diagram, a treemap and sunburst, a network, a calendar, contours, OHLC, waterfall, trail, table, distribution and bar charts drawn from Natural Earth, USGS, NASA GISTEMP, FiveThirtyEight, Palmer penguins, Gapminder and other pinned datasets. Single-option illustrations stay on the page that explains their option.
- New guides: [Make a Chart Interactive](https://ggaction.github.io/ggaction/tutorials/interactive-chart/) with `ggaction/live`, a browser animation quick start with the `keyField` and `reviseData` source rules, a world-map walkthrough with common map pitfalls, and [Distribution Plots](https://ggaction.github.io/ggaction/api/distribution-plots/) for raincloud, beeswarm and strip plots.
- Getting Started draws a real dataset, edits the chart and saves it as SVG or PNG. Every chart recipe is a complete program over real data, and chart-family tutorials open with their real-data programs.
- The sidebar groups chart types, statistics, and interaction and animation. Supported features list the limits of the newer families, and troubleshooting covers maps, clicks and animated updates.

## [0.0.27] - 2026-11-06

This release adds 82 actions (380 declared in total, up from 298) and four package entries. Unless noted, new actions are available from `ggaction` and not from `ggaction/basic`.

### New package entries

- Add `ggaction/live`: attach a chart to a `<canvas>`, `<svg>` or container with `addCanvas`; every later call redraws immediately. Tooltips, hover, click/brush/lasso selection, zoom and pan, legend toggles, node dragging, data animation, timelines, parameter controls, linked charts, undo/redo, theme, resize, downloads, and save/load each take one call. Browser only.
- Add `ggaction/interaction`: `createInteractionSession` mounts on Canvas or SVG, or answers headless CSS-point queries. It provides hit testing, keyboard focus, accessible tooltips, click/nearest/legend/brush/lasso selection (including Polar theta brushing), region resize and category reorder handles, linked selections and filters, legend visibility, parameter inputs, map navigation (drag, wheel, pinch, keyboard), partition focus, graph node dragging, annotation editing, and bounded undo/redo/reset.
- Add `ggaction/animation`: `planTransition`, `sampleTransition`, `createAnimationPlayer`, `exportAnimationFrames`, `serializeAnimation` and `deserializeAnimation` for immutable transitions between programs, including axes, legends, graph plots, partitions, Polar geometry, geographic cameras and text, with offline frame export and batched (`formatVersion: 6`) scenes.
- Add `ggaction/graph`: worker-side `computeGraphEdgeRoutes`, `computeGraphEdgeRoutesAsync` and `computeGraphInference`, and host-side `prepareGraphEdgeRoutes`, `prepareInferredGraphData`, `createGraphRouteExecutor` and `createGraphInferenceExecutor`, with explicit worker ownership, budgets, deadlines, cancellation and bounded caching.

### New chart families

- Hierarchies: `createHierarchyData`, `editHierarchyData`, `layoutHierarchy`, `editLayout`, `createTreePlot`/`editTreePlot`, `createTreemapPlot`/`editTreemapPlot`, and `createPartitionPlot`/`editPartitionPlot` (icicle and sunburst, with focus and navigation).
- Graphs: `createGraphData`/`editGraphData`; `createInferredGraphData`/`editInferredGraphData` (nearest-neighbor, radius, similarity, spanning, group and sequence relationships); `layoutGraph` (fixed, circular, seeded force); `createGraphPlot`/`editGraphPlot` with arrows, parallel edges, self-loops and `maxItems` up to 100,000; and `bundleGraphEdges`/`editEdgeRoute` (hierarchical, force-directed, density and edge-path bundling).
- Bounded edge routes: `options.execution` stores version 2 routes with explicit work, pair, sample, buffer and packet budgets and a required preparation deadline. `applyGraphEdgeRoutesUpdate` applies any prepared native edit that reaches a version 2 route: layout, graph, flow and hierarchy revisions, source data, parameter, Canvas, fit and filter edits, and any other public action, whose affected routes are the ones its execution reaches. Version 2 preparation checks results and plans consumers in steps between host turns.
- Flows: `createFlowData`/`editFlowData`, `layoutFlow`, `createFlowNodes`/`editFlowNodes` and `createFlowLinks`/`editFlowLinks` for conserved Sankey flows with cyclic feedback.
- Maps: `createGeometryData`/`editGeometryData` (GeoJSON and TopoJSON, explicit polygon winding), `createProjection`/`editProjection` (15 projection types), `navigateProjection` with `getProjectionView`, `createGeoJoinData`/`editGeoJoinData`, `createGeoLODData`/`editGeoLODData` (shared topology simplification and detail hysteresis), `createGeoRouteData`/`editGeoRouteData`, `createGeoShapeMark`/`editGeoShapeMark`, `createGeoPointMark`/`editGeoPointMark`, `createGeoLineMark`/`editGeoLineMark`, `createGraticule`/`editGraticule` and `createGeoAnnotation`/`editGeoAnnotation`. `encodeColor`, `encodeSize`, `createMarkLabels` and `createTextMark` work on geographic features.
- Contours: `createContourData`, `createDensityContourData`, `editContourData`, and `createContourMark`/`editContourMark` for scalar grids, histogram/KDE density, contour lines and filled bands.
- Calendars: `createCalendarLayout` and `createCalendarPlot`/`editCalendarPlot`.
- Specialized plots: `createPyramidPlot`/`editPyramidPlot`, `createOHLCPlot`/`editOHLCPlot`, `createWaterfallPlot`/`editWaterfallPlot`, `createTrailPlot`/`editTrailPlot` and `createTablePlot`/`editTablePlot` (formatted cells, in-cell bars, sparklines, footers).
- Images and fonts: `prepareImageResource`, `createImageResource`, `replaceImageResource`, `removeResource`, `createImageMark`/`editImageMark` and `prepareImageRendering`; `prepareFontResource`, `createFontResource`, `replaceFontResource`, `prepareTextMetrics` and `prepareFontRendering`. Embedded bytes survive offline snapshots and every renderer.

### Data, parameters and expressions

- Add `createParameter`, `editParameter` and `removeParameter` for immutable scalar inputs with atomic dependent updates (`ggaction/basic` supports creation).
- Add `prepareDataUpdate` and `applyDataUpdate` for host-loaded CSV/JSON, URL, named and inline sources (`ggaction/basic` supports creation).
- Add `reviseDataInSlices` (`ggaction`) and `loadProgramInSlices` (`ggaction/persistence`) to run revisions and restores in bounded host turns with optional cancellation. Plain data arguments are copied before the call returns.
- Add `createPivotData` and `editPivotData`.
- Add version 2 computed expressions with a closed function registry and parameter bindings; list functions with `getExpressionFunctions` from `ggaction/inspection`. Version 1 expressions are unchanged.
- Add typed row keys and exact contributing-row lineage across every transform.
- Add local quadratic LOESS with `degree: 2`, and inferred-graph `filterMarks({ recompute: true })`.

### Appearance, selection and layout

- Add conditional appearance encodings: ordered first-match `when` branches over version 2 expressions or named selections, with a required fallback.
- Add `setMarkVisibility`, `removeMarkVisibility` and `editAnnotation`.
- Add mark `outline` halos, pattern and structured fills, per-item `blend` (`multiply`, `screen`, `difference`), weighted crossfade graphics, and prepared mark shadows (`prepareShadowRendering`).
- Add `center` and `wiggle` area stack layouts, fixed-canvas responsive guide layout (`minPlotSize`, wrap/skip/rotate label fallback), and typography theme tokens.
- Support compound `M/L/C/Z` paths with nonzero/evenodd fills and clip paths, and the `circle-batch` and `path-batch` primitives with `circle-run` and `path-run` scene entries.

### Compatibility notes

- Editable snapshots are now written as schema 4. Schemas 1–3 still load, but ggaction 0.0.26 and earlier cannot load schema 4. Render-only snapshots are unchanged.
- `ggaction` now has runtime dependencies, pinned exactly: `d3-array` 3.2.4, `internmap` 2.0.3 and `d3-geo` 3.1.1 (installed as `geographic-math`). Licenses are in `THIRD_PARTY_NOTICES`.
- Browser gzip budgets grew: `ggaction` 495,000 → 804,801 bytes, `ggaction/basic` 255,000 → 430,484, `ggaction/svg` 25,000 → 27,461. New entries: `ggaction/graph` 78,097, `ggaction/interaction` 144,184, `ggaction/animation` 360,125, `ggaction/live` 1,023,988.
- Charts with version 2 edge routes reject direct edits that recompute those routes; prepare them with `prepareGraphEdgeRoutes({ kind: "update" })` and apply them with `applyGraphEdgeRoutesUpdate`.

### Fixes

- Action trace summaries no longer invoke getters; executable computed-expression properties are rejected before evaluation.
- `fitCanvas` reports the prepared-route requirement on charts with version 2 routes instead of a misleading overflow.
- `LiveChart.setData` honors its `easing` option.

### Known limitations

Measured in Chromium (P95 of 30 runs, device pixel ratio 1 / 2). See the [performance guide](https://ggaction.github.io/ggaction/performance/#known-limits).

- 100,000-row data: the longest host pause of `loadProgramInSlices` is about 55 / 58 ms and of `reviseDataInSlices` about 112 / 78 ms against a 50 ms target, because of garbage collection. A 100,000-row revise takes about 2.2 s in total. 1,000 and 10,000 rows meet the target.
- 100,000-vertex geographic camera preview takes about 145 / 148 ms per frame against a 50 ms target; 10,000 vertices take about 13 ms.
- Edge bundling: density bundling takes about 4.5 s at 100 edges and exceeds the 30 s deadline at 1,000; force-directed bundling takes about 2.5 s at 1,000 edges with an explicit work budget (the default budget rejects it) and exceeds the deadline at 10,000. Cancellation can take longer than 100 ms for density bundling at 100 edges (about 125 ms), force-directed bundling at 1,000 edges (up to about 105 ms) and any method at 10,000 edges (several hundred milliseconds). Hierarchical and edge-path bundling meet their time targets at every tested size.

## [0.0.26] - 2026-10-27

- Include the native composition, original-row selection, legend, documentation and test improvements recorded in the unpublished 0.0.25 candidate below.
- Reuse immutable fitting fingerprints and common stroke styles, lazily compute SVG resource namespaces, and avoid repeating empty Canvas isolation preflight while preserving mutation validation and exact rendering.

## [0.0.25] - 2026-10-26

- Reject fixed combined-legend fill overrides in Strip, Beeswarm and Regression declarations, matching their mapped-color runtime behavior; retain Scatter's mapped-stroke support.
- Add original-row selectors, compound and text highlighting, and immutable `getMarkItems` inspection with exact row provenance across derived data, filtering, and saved programs. Validate compound selection ownership and prevent removal of selections still used by labels.
- Reuse immutable graphic-item lookups without caching caller-owned arrays; preserve label anchors through geometry edits.

- Refresh generated API and option inventories, add real-data native-layer and legend lifecycle witnesses, and execute the new public legend example in source and installed-package consumers.
- Update fast-uri, body-parser, zod and their compatible transitive dependencies; the release lockfile audit reports no known vulnerabilities.

- Combine interval color or stroke, interval size, and ordinal shape in one point legend with explicit representatives, original shape fallback, inherited appearance and shared channel editing.

- Add opt-in first-hidden line samples for categorical overflow summaries, preserving source data, scale domains and the default text-only summary.

- Reduce immutable-copy allocations and repeated path validation/bounds work; batch Parallel dimension mapping and reuse immutable geometry across appearance edits. Transition row identities and SVG resource names remain exact while avoiding repeated hashing work.

- Add `editLegend({ itemsOffset: { x, y } })` for independent legend-body movement with anchored titles, partial/reset edits, clipping, shared composition, facet, and persistence support.

- Preserve missing-value policies and original-field lineage through chart edits, numeric position aggregation, independent layers and mixed facet/ordinary scoped targets.
- Add explicit wide Radar summary and normalization controls, and distinguish omitted color inheritance from an explicit uncolored adjacent chart or layer.
- Preserve authored exact-plot margins while reclaiming automatic guide reservations with `fitCanvas({ align: "center" })`; keep edited and newly added legends in separate lanes.
- Batch immutable graphic removal and completed composition snapshot transfer to reduce facet and recommendation preparation cost without reducing displayed data.

- Validate scoped shared-legend positioning against the visible composition instead of hidden child legend copies, preserving local guide checks and editable snapshots.

- Add signed `alongOffset` for precise edge-aligned legend positioning, including selected blocks, facets, shared concat legends, persistence, and focused layout edits.

- Keep shared concat legends next to the actual plot bounds when adding adjacent charts, including faceted and Parallel views; reuse spare child margins and preserve explicit offsets.

- Preserve input tables when adding adjacent summary charts, and resolve completed-key data back to original fields and aggregation before inferring a new chart.

- Reduce nested action-trace allocation and freezing overhead while preserving immutable, lazily materialized child arrays and trace serialization.

- Add `removeLegend({ suppress: true })` to preserve channel-specific deletion through automatic guides, facet/source replay and saved programs; explicit `createLegend` restores the selected channels.

- Add `createLayerPlot` and `getPlotComposition` inspection for independent native layers with original-field provenance, shared compatible scales, compound ownership, and front/back placement.
- Infer adjacent chart inputs through native positional roles across Cartesian, Polar, and Parallel families; keep different statistical measurements on independent axes by default.
- Collect compatible nested shared color/shape legends once, preserve unrelated size guides, and infer deferred binned-count legend titles from their statistical meaning.

- Add `createOverlay` and `editOverlay` for independent line/point layers that follow a source's materialized endpoints, including bins, stacks, groups and facets; support explicit detachment.
- Add `createAdjacentPlot` and `editCompositionScales`, shared concat domains and actual plot-frame alignment across unit, nested and facet views.
- Add explicit child-path selectors and atomic target lists to Full domain actions, preserving Basic and primitive target contracts.

## [0.0.24] - 2026-10-24

- Add independent `subtitleLineHeight` to title creation and editing, preserving shared spacing and omitted defaults through layout replay and saved programs.

- Infer quantitative typing for numeric constant Rule secondary endpoints when `fieldType` is omitted, matching the existing declaration while retaining field-based endpoint validation.

- Fix Canvas replay and complete-axis frame edits comparing new axis labels with a stale numeric sibling title position.
- Preserve strict nested tick/label validation and numeric-map errors in complete-axis edits before replay planning.

- Add Cartesian axis title `offset: { from: "labels", gap }` with same-owner label-aware replay, preserving numeric and omitted defaults.

- Add explicit `assignment: "step"` for rectangular 2D bins and binned heatmaps, preserving the default strict edge policy and immutable replay.

- Add independent horizontal/vertical facet gaps with closed `{ x, y }` input, immutable replay and unchanged numeric/concat spacing.
- Preserve a facet parent title when revising its source data without introducing titles in child charts.

- Add optional Cartesian label `flushThreshold` to align only mapped ticks near range edges, preserving full-containment defaults and editable replay.

## [0.0.23] - 2026-10-23

- Add independent full-content facet packing, view-aware headers and per-channel Cartesian axis policies with unclipped shared footer axes.
- Avoid false title/legend collisions from floating-point roundoff at touching edges.

- Add opt-in `placement: "plot-last"` for regression fits and bands, preserving source attachment by default and retaining placement through edits and restoration.

- Add explicit `monotone-steffen` interpolation for lines, areas and interval boundaries while preserving existing monotone output.

- Preserve null or absent calendar inputs as null buckets with opt-in `missing: "null"`, including immutable edits and saved programs.
- Preserve locally moved legend title alignment and reserve four-edge facet parent title lanes.
- Strengthen test oracles, execution receipts, consumer qualification, source coverage, browser evidence and bounded CI runners.

- Correct documentation examples, recovery ordering, conditional defaults, data-refresh guidance, and action-card prerequisites; execute additional examples and pin contextual exceptions.
- Publish the complete declaration dependency graph, all runtime entry references, and selective LLM page/action/type artifacts with shared identity and hashes.
- Improve task search, navigation affordances, source editing links, and first-run documentation; replace the README animation with the paper's Nightingale rose sequence.

## [0.0.22] - 2026-10-23

- Add opt-in plot clipping to supported Cartesian mark layers, with native/SVG/PNG/PDF parity and immutable owner replay.
- Add validated simple polygon point shapes, retaining area/radius normalization in marks, shape scales, legends and persistence.
- Support explicit fold-produced facet partition keys and rotated facet headers without changing original input rows.
- Allow explicit Cartesian axis-title overlap with labels; preserve strict collision checks when omitted.
- Preserve exact continuous-legend sampling endpoints, avoiding rounded-domain extrapolation.
- Keep opacity/stroke-width `nice` declarations boolean-only and restrict categorical dash fallback declarations to Cartesian consumers, matching the existing runtime role checks.

- Add native Canvas transition scenes and drawing through `ggaction/scene`, preserving explicit owner/nested clips, fractional viewport coverage, immutable scene identity and the existing SVG scene contract.

- Update locked Hono to 4.13.13, Vite to 6.4.5 and ip-address to 10.7.4; preserve native platform metadata and verify the existing browser/MCP consumers.

- Add opt-in facet header `anchor: "content"` for plot spacing, following concrete mark overflow while preserving along-edge plot alignment, clipping, role overrides and editable replay.

- Add explicit axis `format: "ticks"` for per-axis numeric tick precision, including independent facets, while preserving existing automatic formatting.

- Add opt-in `missing: "break"` for direct Cartesian quantitative/temporal lines, preserving raw observations, independent axis domains and curve restarts across gaps, including filtering, immutable edits and saved programs. Strict defaults remain unchanged.

- Add opt-in `nice: { count }` rounding for automatic linear position domains, preserving existing boolean behavior, independent facet ranges, immutable edits and saved programs.
- Add opt-in nearest-step linear Cartesian ticks with matching labels, inferred grids, named owners, independent facets and editable saved programs.
- Fix editable version-1 lookup schema migration while retaining strict references, typed keys, raw rows and final schema validation.

- Add independent role-scoped facet field titles through existing header creation and editing, with rotated placement, immutable partial edits, removal and collision-checked replay.

- Add `createLookupData` / `editLookupData` for typed lookup between named datasets, preserving primary rows and both raw inputs.
- Support immutable lookup edits, revisions from either input, typed lineage, persistence,
  facet/grid composition and encoding repeats over direct lookup results.

- Support finite zero and negative Cubehelix lightness gamma, including explicit zero-position RGB boundaries, shared color/stroke legends and immutable replay.

- Add `encodeDx` and `encodeDy` for direct numeric independent Text offsets, including atomic channel assignment, immutable data replay and saved programs. Basic retains its Text-family exclusion.

- Support quantitative/temporal Tick color mappings and their filled gradient, interval and sampled-color legends, preserving geometry, raw data, existing stroke-only behavior and explicit channel switching.

- Support exact continuous color/stroke gradient tick values through existing legend creation and editing, with mapped positions, explicit reset, retained representation sampling and atomic domain validation.

- Raise the bounded per-path capacity to 30,000 commands, preserving interpolation/area expansion checks, immutable native edits and independent allocation limits.

- Add `createFlattenData` / `editFlattenData` for aligned parallel-array data expansion with null padding, immutable raw ancestors, typed lineage, Full derived editing/replay and Basic creation.

- Inherit fixed line colors in categorical dash legends while preserving mapped colors, explicit sample overrides and independent sample opacity.

- Place inferred external side legends beyond occupied same-edge axes, preserving family gaps, plot-top alignment, explicit offsets and immutable guide replay.

- Fix categorical symbol recipe edits from rounded bar samples to plain swatches, including restoration to automatic samples and facet/data replay.

- Support explicit ordinal stroke-dash fields in existing line/rule, facade and bulk encodings, preserving categorical domain order and immutable rematerialization.

- Add explicit Cartesian-axis and plot-border underlays, with strict existing-container child-order editing.
- Add opt-in facet `topLane: "shared"` with plot spacing, fixed child sizes, collision validation and editable persistence. Render blank mapped text consistently.
- Add opt-in content-aware legend `rowPadding` and independent `titlePadding`, with focused editing, explicit reset and retained replay intent.
- Fix HCL and HCL-long hue handling at exact neutral RGB endpoints for D50 and D65.
- Support finite numeric datum bounds in Rect/Rule range encoders, with final-pair validation and unchanged source data.
- Align continuous color and stroke TypeScript palette descriptors with existing runtime count, extent and nested range forms.
- Reuse validated immutable composition state and namespaced child graphics during layout edits, preserving validation of changed state and caller-owned inputs.
- Report measured minimum facet header spacing through existing structured error diagnostics so clients can retry without repeated gap searches.
- Add `editRadarPlot` to atomically edit the selected dimensions and order of a wide Radar chart while preserving its closed paths, groups, appearance and guides.
- Accept color in Box and Gradient plot creation, support continuous Arc color, and preserve compound-chart color and filtering through edits and facets.
- Compute distribution and endpoint statistical references from their source observations; retain and recompute independently authored reference layers through owner edits.
- Resolve compatible facet color/stroke policies and combined legend domains consistently. Automatic `createGuides` accepts a chart with no applicable guides.
- Reserve Polar and Parallel axis text in facet header and shared-legend placement; inferred outside legends also clear Polar labels after typography changes.
- Apply Histogram missing-value policy consistently to marks, scales, guides, labels and selections, and expose actual bin intervals as category labels.

- Add `createStatisticalReference` for a native mean/median/extreme/quantile line or exact percentile interval, with dark solid line defaults and existing statistical reference replay and ownership.

- Preserve aggregate bar positions and widths when categorical color repeats the category-axis field and no group or layout was already specified.

- Infer left/right legend clearance from occupied axis guides and reflow it after axis edits or removal; exact-inner Canvas sizing also fits inferred edge legend groups.
- Detect chart title position and typography changes in `comparePrograms` when the title text is unchanged.
- Add `editAxes` to edit selected Cartesian, Polar, or Parallel axes through one atomic public action, with existing channel-editor options and explicit named-axis selection.
- Forward native `missing: "error" | "skip"` through `createScatterPlot` and `createBarPlot` without changing source rows.

## [0.0.21] - 2026-10-18

- Fix precision loss and collapsed bounds in bootstrap interval data and charts.

## [0.0.20] - 2026-10-18

- Add explicitly seeded percentile-bootstrap mean confidence intervals to summary and interval data creation/editing, with reproducible shared streams, bounded work and unchanged raw data.

- Support quantitative color on existing Area series through `encodeColor`, including shared scales, continuous/discretized legends and immutable rematerialization. Keep series identity independent and reject varying within-series color values.

## [0.0.19] - 2026-10-17

### Added

- Named independent Cartesian axes retain their own scales, physical sides,
  frame offsets, labels and titles across edits, facets and editable snapshots.
  Complete axes support dashed ticks and per-value dash maps; focused text
  editors support explicit alignment, baselines and along-axis title offsets.
- Facet parents can declare and edit a shared legend against the complete plot
  union without enlarging individual panels. Selected blocks retain independent
  anchors through layout and data replay.
- Added sampled size label maps, explicit categorical size-shape legend
  combinations, channel-selected text editors, dashed legend borders,
  independent gradient directions and bottom titles.
- Compatible same-field quantitative color and point-size encodings can share
  one sampled legend with one label list; both original scale mappings remain
  independent through edits, splitting, replay and editable snapshots.
- Sampled point-bearing legends support a clipping window without shrinking
  encoded areas. Explicit symbol-layer opacity applies once to the complete
  fill and outline, including SVG, Canvas, PNG and glyph-only PDF rasterization.
- Added native wedge and arrow point shapes with consistent area and anchors.
- Continuous color scales support signed-power transforms, cubehelix lightness
  gamma and an explicit D50 white point for Lab/HCL interpolation. Existing
  interpolation defaults and original-value legend labels are preserved.
- Computed expressions support calendar-year extraction and finite floor.
  Exponential regression fits positive responses through existing regression APIs.
- `createRegressionStatisticsData` exposes observation counts, coefficients and
  R-squared from the same linear fit. `editRegressionStatisticsData` replays
  consumers atomically; editable snapshots retain compact fit statistics.
- Point layers preserve up to 50,000 selected observations and summaries retain
  up to 30,000 groups without reducing source data; editing, facets and snapshots
  retain those bounded results.
- Added opt-in difference compositing through `editBarMark`, with one source
  for fill and outline, concrete SVG/Canvas output and glyph-only PDF rasterization.

### Fixed

- Closed Canvas rectangle outlines at all four corners so the first corner
  uses its authored join instead of two open end caps.
- Combining categorical size and shape legends rejects conflicting inherited
  block anchors unless the author explicitly repositions the combined block.
- Binned heatmaps preserve disabled axis titles and named axis arrays through
  the same guide-owner validation used by other Cartesian charts.
- Facet parents restore each legend block's sampling window independently and
  composed child windows preserve valid private graphic identities.
- Overflowing documentation signatures support keyboard scrolling and retain
  accessible focus at mobile widths.
- Unattached ordinal scale edits validate palette ranges like creation, including
  rebuilding Raincloud colors without losing their channel-specific checks.

## [0.0.18] - 2026-10-17

### Added

- Added target-owned legend block layouts and plot-relative placement, sampled
  symbols for continuous color legends, aligned legend titles, and explicit
  gradient-strip opacity.
- Added square-root continuous color scales, field opacity on bars, structured
  gradient fills for bars and areas, categorical grid boundaries, and explicit
  mark draw ranks.
- Added computed scalar `getPath`, `replaceLiteral`, explicit numeric conversion
  and calendar-date parsing; source datasets preserve unnamed columns losslessly.
- Added grouped mean imputation, calendar interval widths for temporal bars,
  collision-checked inferred transform roles, and an optional inset plot border.
- Added compact heatmap and weighted-arc scaffolds. Individual paths now accept
  up to 20,000 commands without reducing observations.
- Box plots accept precomputed five-field summaries, fixed pixel box and median
  widths, and whisker cap/stroke styling through creation and editing.
- Added full-entry `createTextPlot` for independent data text with position,
  content, color, appearance and compatible guides in one composed action.

### Fixed

- Corrected rotated Cartesian label anchors, label containment, typed tick label
  maps and colors, axis offsets, multiline titles, and title/label ink clearance.
- Aligned side legend tops with plot bounds and shared facet legends with panel
  plots. Restored independent legend placement, horizontal-guide clearance,
  combined typography, sampled color guides, and finite size-symbol strokes.
- Reduced default vertical legend spacing while preserving conservative label
  clearance; corrected multiline and empty title/label materialization.
- Preserved explicit temporal bar positions, shared measure scales for overlaid
  bars, repeated observations during key completion, and text field bindings on
  empty datasets with declared schemas.
- Honored facet title offsets and bounds without changing immutable composition
  ownership or renderer responsibilities.
- Inferred Y-axis title ink clearance no longer introduces label collisions in
  tight fixed margins. Automatic fitting retains space for the ink reserve.
- Cartesian axis titles now materialize explicit hard line breaks before bounds
  checks, preserving line order through edits, resizing, facets and snapshots.
- Updated the optional MCP SDK pin to 1.32.1 and refreshed affected transitive
  dependencies to resolve the remaining dependency audit findings.
- Canvas now renders the existing `none` fill/stroke/background keyword as no
  paint instead of retaining a preceding opaque color.
- Canvas skips zero-width outlines and lines instead of reusing the preceding
  positive line width.

## [0.0.17] - 2026-09-15

### Added

- Added declared and inferred dataset schemas, stable derived sorting with
  `createSortedData` and `editSortedData`, explicit statistical missing and empty
  policies, regression prediction grids, and fixed or following regression source
  bindings.
- Added the browser-safe `ggaction/inspection` entry with dataset schema lookup,
  action capability descriptions, program comparison, and owner-aware graphic
  inspection.

### Changed

- Empty scale domains can preserve a compatible prior domain or require an
  explicit domain. Independent item marks can reject or skip rows with missing
  encoded values.
- Editable snapshots now write schema version 2 and restore version 1 snapshots
  through a validated migration.

## [0.0.16] - 2026-09-14

### Added

- Added `reviseData` for immutable original-data revisions that update dependent
  transforms, chart owners, scales, guides, labels, selections, and retained facets.
- Added `applyTextMetrics` and `removeTextMetrics` for host-measured text layout
  with immutable exact-font profiles, deterministic fallback, composition
  propagation, and wrapped typography rematerialization.
- Added browser-safe `ggaction/persistence` with versioned editable-program and
  graphic-only snapshots, tagged value preservation, and strict restoration.
- Added browser-safe `ggaction/accessibility` with immutable final visual data,
  component roles, aggregate/bin/interval values, series, and composition hierarchy.
- Added `ggaction/diagnostics` to read structured error codes and resource details
  while preserving the original Error, TypeError, or RangeError identity.
- Added `renderToPNGBuffer` and `renderToPDFBuffer` for Node memory output.
  PNG encoding is asynchronous; Canvas drawing remains synchronous.
- Added `release:prepare` for reviewable version, changelog, release-contract,
  provenance, and generated-documentation updates without publishing side effects.
- Added reproducible runtime benchmarks, exhaustive direct-action negative-input
  contracts, semantic authoring evaluations, and cross-platform/browser checks.

### Changed

- **Installation:** Node rendering and MCP dependencies are now optional peers.
  Canvas/SVG users can install only `ggaction`. Node PNG/PDF users must also install
  `@napi-rs/canvas`; MCP users must also install `@modelcontextprotocol/sdk`.
  Missing backends report the required install command and never auto-install.
- MCP task packets now use schema version 5. Required options are separate from
  example/configured options, exact calls preserve explicit user choices, and
  unresolved request fragments remain visible. Consumers must check packet versions.
- Reused owned immutable subtrees, avoided unrelated theme traversal, shared
  persistent trace tails, and cached immutable SVG resource hashes. Mutable
  renderer inputs still recompute their hashes.
- Reduced Basic browser bundle size through built-in factory tree shaking and
  shared validation/materialization code. Existing browser gzip limits remain.
- Release verification now distributes one canonical candidate artifact across
  independent source, coverage, package, documentation, platform, browser, and
  weighted realistic-test jobs, then requires a strict successful aggregate.
- Added a strict realistic-test aggregate check and bounded failure evidence for
  test logs, render differences, and browser screenshots. Verification errors
  retain their original failing status.
- Consolidated architecture prose around ownership and state flow, with exact
  action behavior linked to current contracts and shared metadata owners.

### Fixed

- Rejected callable, mutable class-instance, cyclic, and sparse source inputs
  before they could escape immutable ownership or fail during materialization.
  TypeScript source-row declarations now match the runtime data boundary.
- Rejected unknown options consistently in extension primitives and renderers,
  including PNG, and validated axis coordinate/channel assertions before changes.
- Corrected padding units for focused scale editors using one canonical registry.
- Corrected MCP required-option inference, explicit style/scale choices, derived
  owner references, and false-completion reporting for partially understood tasks.
- Preserved nested facet trace closure and prototype-named keys during snapshot
  round trips, and distinguished live dependencies from reserved optional IDs.
- Distinguished data and mark identity when revising statistical-reference inputs.
  Inferred grids now follow explicit tick changes without disrupting orientation
  changes that must rematerialize guides in dependency order.
- Applied the same interval-statistics merge during simultaneous role edits,
  clearing inherited confidence-interval parameters when changing extent.
- Reused the exact release artifact in installed-package consumers instead of
  silently repacking it, and made development npm/TypeScript invocation portable
  across supported operating systems.
- Bounded long CSV description memory in realistic test fixtures and synchronized
  their direct action coverage and coordinate options with current contracts.

## [0.0.15] - 2026-09-14

### Added

- Added independent field-driven stroke color for Point, Line, Area, Bar, Rect,
  Arc, Rule, and Tick marks, including categorical and continuous scales,
  focused scale editing, legends, selections, facets, and renderer parity.
- Added logarithmic, square-root, power, quantize, quantile, and threshold
  point-size scales with equal-area geometry, focused scale editing, complete
  interval legends, source replay, strict types, and installed-package support.

- Added normalization and missing-data workflows with `createNormalizedData`,
  `createCompleteData`, and `createImputedData`. Computed expressions now support
  typed scalar/null results, comparisons, conditions, and short-circuit logic;
  calendar buckets and windows have explicit time and ordering policies.
- Added immutable derived revision editing: `editDerivedData`, `editComputedData`,
  `editFilteredData`, `editFoldData`, `editSummaryData`, `editBinData`,
  `editTimeUnitData`, `editWindowData`, `editDensityData`, `editStackData`,
  `editRegressionData`, `editIntervalData`, `editECDFData`, `editNormalizedData`,
  `editCompleteData`, and `editImputedData`. An existing descendant rejects an
  edit by default; `dependents: "recompute"` rebuilds the full affected closure.
- Added focused scale editing with `editXScale`, `editYScale`, `editThetaScale`,
  `editRScale`, `editColorScale`, `editStrokeScale`, `editSizeScale`,
  `editOpacityScale`, `editShapeScale`, `editStrokeWidthScale`,
  `editStrokeDashScale`, `editXOffsetScale`, `editYOffsetScale`, and
  `editParallelScale`. These select the channel owner and replay its consumers.
- Added `encodeChannels` for atomic multi-channel reassignment; `editCoordinate`
  for Cartesian aspect and Polar frame changes; and `editLegendBlock` for one
  identified block of a composite legend.
- Added `editMarkLabelSelection`, `editMarkLabelPlacement`, and `removeMarkLabels`.
  Label selection now works on final aggregated items; semantic placement follows
  directed boundaries through source, scale, and layout changes.
- Added explicit safe removal with `removeData`, `removeScale`, and
  `removeCoordinate`. A live dependency produces an ownership-path error; remove
  or rebind consumers before removing the resource.
- Added weighted summaries, bins, histogram/KDE authoring and revisions; dynamic
  statistical reference lines/bands; exact sampled legend values; typed display
  label maps; facet-header role/side/alignment controls; custom theme tokens;
  detailed stroke styles, rounded rectangles, and expanded Polar/Parallel facets.

### Changed

- Clarified the action/program grammar, relative action hierarchy, and
  decision-level atomicity. Catalog role tags are distinguished from action
  delegation and package exposure.
- Resource removal actions now record their semantic deletions as `editSemantic`
  children. The full extension primitive accepts whole unused source datasets
  and coordinates while retaining dependency guards and immutable snapshots.
- Point-size ranges represent area across continuous and discrete families.
  Entering a discrete size family requires a destination domain and range;
  repeated field assignments preserve compatible scale settings.
- Axis, legend, and facet display labels preserve raw category identity. Mapping
  `"KR"` to `"South Korea"` changes visible text while grouping, selection, and
  domain lookup still use `"KR"`. Numeric and UTC formats must match field type.
- Custom themes supply defaults while explicit mark styles retain precedence.
  Removing a theme restores baseline defaults and retains explicit overrides.
- Complete guides can be created progressively without duplicating existing
  compatible components. Polar/Parallel repetition retains source recipes and
  rejects unsupported role substitutions explicitly.
- Documentation now distinguishes released API snapshots from later development,
  provides an exact address and declaration for every action, and executes every
  maintained tutorial and recipe against the packaged module. See
  [migration notes](https://ggaction.github.io/ggaction/version/#migration-from-v0013).

### Fixed

- Prevented typing immediately after a failed search-index prefetch from sending
  an implicit retry. Each explicit retry now sends one request even when the
  first failure arrives before the input event.
- Corrected the README's canvas margins for its complete 406-row example and
  documented regression defaults beside the example. The hierarchy tutorial now
  refines its high-level chart and demonstrates a subsequent style revision.
- Corrected default dumbbell axis titles, direct Rose radius refinement, and stale
  current-guide pointers after removal.
- Corrected executable examples, API defaults and compatibility descriptions,
  missing gallery/tutorial entries, exact-action search, initial ArrowUp selection,
  filter/TOC synchronization, search retries, and narrow-screen type references.

## [0.0.13] - 2026-09-07

### Added

- Added complete Pie/Donut, Area, Density, Horizon, Polar scatter and line,
  Radar, Rug, Strip, Beeswarm, Raincloud, Interval, Regression, Dot,
  Lollipop, Dumbbell, ECDF, Rose, and Radial Bar authoring families. Each
  facade composes the same public data, mark, encoding, scale, guide, and
  primitive actions available for lower-level authoring.
- Added reusable summary, bin, fold, computed, stack, interval, and ECDF data
  actions, plus immutable mark-data binding, filter removal, statistical-role
  editing, deterministic point packing, and composite owner revision.
- Added complete Cartesian, Polar, and Parallel component lifecycles; focused
  legend content and layout editing; final-item labels; reference lines and
  bands; annotations; shared formatting and explicit rotation units; program
  themes; and opt-in Canvas fitting.
- Added row-by-column facet grids, field repetition, whole-facet source
  revision, and stable named-child insertion, removal, and reordering for
  compositions.
- Added action-card schema v3 for all 234 direct actions, with H0-H4 authoring
  roles, observed direct-child relationships, direct editors, package entry
  support, units, inference rules, and completion requirements.

### Changed

- Made complete-chart defaults and guide reuse compose predictably with
  existing data, scales, coordinates, and explicitly authored guides while
  retaining atomic errors for incompatible resources.
- Separated series identity from color and other appearance, made temporal
  input units explicit, preserved JSON group opt-outs, and exposed persistent
  source, role, order, layout, theme, and guide recipes for rematerialization.
- Expanded generated discovery, documentation, browser examples, renderer
  evidence, installed-package checks, and the realistic corpus to cover the
  complete 234-action hierarchy and its supported lifecycle combinations.

### Fixed

- Corrected horizontal Bar role inference and temporal declarations,
  definition-only dataset diagnostics, Point and Bar stroke declarations,
  internal action inventory coverage, and false-complete MCP chart results.
- Prevented unrelated scales, guides, coordinates, or ambiguous resources from
  being selected by authoring order, and preserved immutable rollback when a
  data, role, scale, guide, selection, or composition revision is invalid.
- Corrected Polar and radial measurement semantics, categorical and continuous
  legend layout, hidden-title bounds, scale-family transitions, midpoint
  mapping, text ownership, datum spans, numeric formatting, and replay after
  Canvas, data, scale, filter, or theme changes.

## [0.0.12] - 2026-09-03

### Added

- Added direct quantitative theta encodings for Polar arc marks, producing one
  proportional sector per positive row with deterministic order, validation,
  selection, rematerialization, strict types, and executable documentation.
- Added quantitative independent positions for explicit error bars and
  categorical `xOffset`/`yOffset` grouping for points, rules, and complete
  point-and-whisker charts. Inferred intervals now reuse the source offset
  field, scale, padding, and statistical grouping.
- Added Context7 project metadata, ownership verification, bounded indexing
  rules, and manual or release-triggered documentation refresh automation.

### Changed

- Sharded the realistic data corpus across seven CI jobs and removed duplicate
  coverage work from the ordinary test job, while retaining the complete
  release qualification suite.
- Updated the locked `fast-uri` and `qs` dependency lines and retained a clean
  production dependency audit across the supported Node.js package matrix.

### Fixed

- Kept grouped points, whisker rules, and fixed-width caps on the same
  categorical sub-slot after Canvas, scale, offset-scale, and data changes.
- Preserved an explicitly authored shared facet legend at its child
  `left`, `right`, `top`, or `bottom` edge, including horizontal alignment and
  the correct width-versus-height reservation after composition layout edits.

## [0.0.11] - 2026-09-02

### Added

- Added production guidance for accessibility, compatibility, responsive
  layout, performance, data refresh, error recovery, version provenance,
  fonts, and strict TypeScript use.
- Published versioned action cards, task-packet schemas, the exact
  `ChartProgram` declaration, and a hashed LLM section manifest as deployed
  machine-readable documentation artifacts.
- Added binned quantitative line aggregates with shared position-scale reuse,
  stable series grouping, path ordering, selection, and rematerialization
  behavior.
- Added text labels for complete arc sectors, with anchors derived from final
  annular geometry and replay after Canvas, scale, padding, or inner-radius
  changes.
- Added a provenance-verified 50-source TidyTuesday corpus and deterministic
  smoke, deep, and realistic scenario runners for data, mark, encoding, guide,
  scale, lifecycle, facade, and renderer qualification.

### Changed

- Expanded compact action cards with exact option type strings and upgraded
  MCP task packets with package provenance, applied options, explicit
  placeholders, and unmatched-requirement preservation.
- Expanded chart-intent resolution for area, Horizon, pie, donut, rose, radar,
  Polar axes, accessibility, responsive output, common option values, and
  broader unsupported interaction and animation wording.
- Expanded documentation search and the LLM routing index from prose-only
  excerpts to complete canonical-page and technical-symbol coverage.
- Inferred quantitative versus nominal bar positions from field-string
  shorthand, inferred omitted rule datum types from scalar values, and allowed
  compatible datum rules to share grouped or stacked measure scales.
- Hardened transforms, scales, layouts, selections, legends, and Canvas, PNG,
  SVG, and PDF rendering with deterministic finite-value, cardinality,
  geometry, native-backend, and output-size boundaries.
- Updated the Canvas runtime and browser build dependencies while preserving
  explicit package and browser-bundle headroom across supported platforms.

### Fixed

- Rewrote full LLM-bundle links and images against deployed canonical routes,
  preserved links authored with HTML/Liquid, and exposed deterministic section
  hashes and source-status metadata.
- Corrected the one-transform `DatasetTransform` documentation, all eight
  public transform branches, legend placement support, duplicated chart
  figures, generated action anchors, navigation order, and leaked internal
  instruction files.
- Prevented incompatible area stroke-dash steps from appearing as executable
  MCP output and stopped silently dropping recognized numeric, layout,
  accessibility, and interaction requirements.
- Rematerialized every complete mark that consumes a shared automatic position
  scale when a new ranged consumer expands its domain, keeping inherited error
  bands aligned with existing lines.
- Preserved direct quantitative line values at their row grain instead of
  collapsing repeated positions through the aggregate-line path.
- Aligned temporal bar annotations with their final geometry, spanned temporal
  axis baselines across the plot, and composed multi-part UTC tick formats
  without losing date or time components.
- Preserved encoded ranged-bar outlines and the default or encoded radius of
  path-shaped points across materialization and rendering.
- Kept discretized heatmap domains nondegenerate, reserved data-aware facet
  guide space, and made realistic gallery charts readable without weakening
  the diagnostic corpus.

## [0.0.10] - 2026-08-11

### Added

- Added collision-safe import-time extension registration through
  `registerExtension({ name, actions })`, including strict TypeScript module
  augmentation for registered actions on the standard `chart()` program.
- Added installed extension-authoring knowledge that guides LLM agents through
  feature-first design, current ggaction reuse, lifecycle ownership, primitive
  parity, and package-consumer verification.

### Changed

- Updated extension documentation and examples to make installable packages
  compose through registration while retaining `ChartProgram` subclasses for
  deliberately isolated programs.

## [0.0.9] - 2026-08-10

### Added

- Added a package-local, read-only stdio MCP server with one bounded `search_ggaction` tool, selective resources,
  executable authoring steps, and no hosted service, account, telemetry, chart execution, or arbitrary file access.
- Added generated compact knowledge for all 173 current actions, deterministic multi-intent task resolution, explicit
  unsupported and unresolved decisions, and exact Canvas, SVG, PNG, and PDF authoring bootstraps.

### Changed

- Added task-oriented LLM authoring and MCP documentation, installed-package MCP qualification, and a compact,
  provenance-locked 576-run Terra/Luna/Nano benchmark record and benefit chart.
- Kept per-request traces, intermediate checkpoints, aborted experimental generations, and obsolete paid runners out
  of the default branch while retaining aggregate evidence and exact raw-result hashes.

### Fixed

- Treated materialized window-output fields as direct line values when no aggregate is requested, preserving moving
  mean and sum results instead of reinterpreting them through the aggregate-line policy.

## [0.0.8] - 2026-08-04

### Added

- Added immutable UTC time-unit derivation, semantic category ordering and reset, and partitioned moving mean/sum
  windows with matching public actions, strict declarations, examples, and Current contracts.
- Added the Tick mark lifecycle, point/Tick angle encoding, and non-negative centered area stacking with stable
  Canvas, SVG, PNG, and PDF evidence.

### Changed

- Expanded the public example and documentation corpus with actual-data temporal, ordering, directional Tick,
  centered-area, and multi-legend charts, plus installed-package coverage for their supported workflows.

### Fixed

- Replaced independent same-edge legend placement with deterministic shared right/left lanes and left-packed
  top/bottom rows, aligning titles, symbols, and labels while preserving lifecycle convergence and compact margins.

## [0.0.7] - 2026-07-23

### Added

- Added the browser-safe `ggaction/basic` entry for creation-focused scatter, line, bar, histogram, and heatmap
  programs, with matching TypeScript declarations and an enforced 120,000-byte gzip bundle budget.
- Added browser-safe `ggaction/svg` output and Node-only `ggaction/pdf` single-page vector files, with matching
  declarations, metadata/accessibility options, installed-consumer coverage, and Canvas/SVG/PNG/PDF visual evidence.

### Changed

- Applied the documented numeric font-weight normalization consistently across Canvas, SVG, PNG, and PDF rendering.
- Generated the repository example index from the canonical chart catalog and reduced the LLM index to concise,
  non-duplicated routes into exact runtime and support documentation.
- Simplified Getting Started, grouped the support limitations by topic, and clarified the complete documentation
  verification workflow for contributors.

### Fixed

- Corrected the Canvas target in troubleshooting guidance and documented complete, executable Canvas, SVG, PNG, and
  PDF rendering flows with signatures generated from the public TypeScript declarations.

## [0.0.6] - 2026-07-23

### Added

- Added explicit edit and removal lifecycles for encodings, point appearance, selections, highlights, legends, and
  Cartesian axis components while preserving immutable state and meaningful action traces.
- Added revision workflows for 2D bins, interval statistics, regression, density, box plots, gradient plots, and facet
  policies, including deterministic rematerialization after data-role and layout changes.

### Changed

- Expanded installed-package, Browser Canvas, Node PNG, TypeScript, action-contract, and cross-capability coverage for
  the complete authoring lifecycle surface.
- Improved documentation entry points, navigation, chart discovery, gallery filtering, responsive presentation, and
  generated API routing for the completed lifecycle actions.

### Fixed

- Preserved unaffected shared-legend channels when selectively removing an encoding, and prevented removed resources
  from returning after later rematerialization or facet replay.
- Kept documentation search results under the deployed `/ggaction/` base path and improved gallery text contrast.
- Allowed the approved Polar chart ink bounds to absorb the observed 1.5-pixel platform rasterization variance while
  retaining exact primitive/public pixel comparisons and the existing density, color, and region checks.

## [0.0.5] - 2026-07-21

### Added

- Added complete `createScatterPlot`, `createLinePlot`, `createBarPlot`, `createHistogram`, `createHeatmap`, and
  `createParallelCoordinates` facades that reuse ordinary mark, encoding, scale, coordinate, and guide actions.
- Added deterministic point jitter, ordered line paths, collision-aware text labels, field-driven rule widths, and
  weighted Polar sectors with immutable rematerialization across data, scale, Canvas, selection, and facet changes.
- Added window and rectangular 2D-bin data actions, binned heatmaps, categorical density and violin plots, Horizon
  charts, Parallel Coordinates, and density-filled gradient plots with Browser Canvas and Node PNG parity.
- Added backend-neutral item-local gradient paint, expanded public declarations and action contracts, and runnable
  chart examples for every new capability.

### Changed

- Aligned Box Plot with the shared facade inference, ambiguity, public option-type, and opt-in guide contracts while
  preserving its existing omitted-guide behavior.
- Reorganized source, test, documentation, and internal architecture ownership around explicit policies and capability
  registries without changing the renderer's concrete `graphicSpec` boundary.
- Expanded public documentation with task-oriented API routing, generated split action references, improved mobile and
  no-JavaScript navigation, complete facade discovery, and release-scoped deployment checks.

### Fixed

- Materialized the documented default point radius, made direct quantitative line x/y authoring order-independent, and
  made layered datum rules resolve to the expected full-span geometry instead of an empty result.
- Kept sticky documentation deep links below the top bar by sharing one computed fragment offset between CSS and the
  page table of contents.

## [0.0.4] - 2026-07-19

### Changed

- Transferred the canonical repository to the `ggaction` organization and moved public documentation to
  `https://ggaction.github.io/ggaction/`.
- Made public documentation deployment release-scoped so ordinary `main` pushes continue to verify docs without
  changing the published site.
- Refactored source ownership and materialization boundaries while preserving the public API, stored specifications,
  trace hierarchy, and rendered output.

### Fixed

- Normalized numeric Canvas font weights before rendering so valid intermediate values such as `650` retain normal
  text geometry in both Browser Canvas and Node PNG output.
- Applied right categorical legend offsets from the plot boundary consistently during creation and focused layout
  edits, including labels, titles, and optional backgrounds.
- Accepted `count` on sequential palette descriptors as a concrete gradient-stop count, consistently across
  top-level palette shorthands, nested ranges, encodings, direct scales, and scale edits.
- Preserved concrete `ChartProgram` subclasses in the TypeScript signature of wrapped extension actions and added
  a strict NodeNext declaration-merging authoring pattern.
- Routed every selective `llms.txt` target to a deployed HTML page, stabilized action fragments, and made built-site
  checks validate both HTTP targets and DOM IDs.

## [0.0.3] - 2026-07-19

### Added

- Added complete Polar point, line/radar, arc/donut/rose/radial-bar authoring with theta/radius guides, selection,
  highlighting, and Canvas/PNG rendering.
- Added immutable horizontal and vertical program composition, nested child snapshots, layout editing, stable child
  replacement, and Cartesian facets with derived-data replay, scale resolution, outer axes, and shared legends.
- Added text and rect marks, directional offsets, horizontal grouped bars, and compatible shared temporal bar/line
  position inference.

### Changed

- Nested compositions now preserve their intrinsic layout and honor outer cross-axis alignment instead of stretching
  internal cells or leaving unequal snapshots pinned to the start edge.

### Fixed

- Corrected zero-baseline and signed geometry for aggregate bars, and materialized complete ranged or aggregate bars
  with their documented default width.
- Made horizontal error bands compose with color and explicit boundaries in the same supported cases as vertical bands.
- Added standalone point-size legends and interval-aware temporal axis labels without duplicate automatic tick text.
- Published the exact `createDerivedData` transform-array contract and stable `ChartProgram` state-inspection paths in
  TypeScript and user documentation.

## [0.0.2] - 2026-07-17

### Fixed

- Excluded internal repository instruction files from the published npm package.
- Added an executable forbidden-file audit and public-registry consumer verification for release artifacts.

## [0.0.1] - 2026-07-17

### Added

- Immutable, traceable `ChartProgram` authoring with user-facing chart actions.
- Point, line, area, bar, rule, error-bar, error-band, regression, density, and box-plot workflows.
- Position, appearance, scale, axis, grid, legend, title, selection, and highlighting actions.
- Browser Canvas rendering through `ggaction` and Node PNG output through `ggaction/png`.
- Public extension authoring through `ggaction/extension`.
- TypeScript declarations for every public package entry.
- Runnable documentation, chart examples, generated images, and packed-package consumer qualification.

### Known limitations

- This is an experimental pre-1.0 release; public APIs may change in later minor or patch releases.
- Rendering targets Browser Canvas and Node PNG. SVG rendering, animation, facets, and program composition are not yet
  supported.
- A semantic specification is never compiled automatically. Domain actions must materialize the concrete graphics they
  change before rendering.
- Cartesian charts are the complete current path. Polar semantic tokens exist only where explicitly documented and do
  not imply complete polar rendering.

[0.0.13]: https://github.com/ggaction/ggaction/releases/tag/v0.0.13
[0.0.12]: https://github.com/ggaction/ggaction/releases/tag/v0.0.12
[0.0.11]: https://github.com/ggaction/ggaction/releases/tag/v0.0.11
[0.0.10]: https://github.com/ggaction/ggaction/releases/tag/v0.0.10
[0.0.9]: https://github.com/ggaction/ggaction/releases/tag/v0.0.9
[0.0.8]: https://github.com/ggaction/ggaction/releases/tag/v0.0.8
[0.0.7]: https://github.com/ggaction/ggaction/releases/tag/v0.0.7
[0.0.6]: https://github.com/ggaction/ggaction/releases/tag/v0.0.6
[0.0.5]: https://github.com/ggaction/ggaction/releases/tag/v0.0.5
[0.0.4]: https://github.com/ggaction/ggaction/releases/tag/v0.0.4
[0.0.3]: https://github.com/ggaction/ggaction/releases/tag/v0.0.3
[0.0.2]: https://github.com/ggaction/ggaction/releases/tag/v0.0.2
[0.0.1]: https://github.com/ggaction/ggaction/releases/tag/v0.0.1
