---
layout: default
title: Errors and Recovery
---

# Errors and Recovery

ggaction rejects ambiguous state, invalid options, incompatible resources, and
renderer allocation failures instead of guessing. Actions are immutable: when
an action throws, the input program remains usable. Async file renderers also
return rejected promises for validation or filesystem failures.

To choose the next call after a rejection, see the recovery table in
[Editing a Chart](./editing-charts.md#when-a-call-is-rejected).

Not every call that finds nothing to do is an error. A `remove*` call that
finds nothing to remove, and an `edit*` call that states no change, return the
chart unchanged (the call is still recorded). A call that names an id the chart
does not have is rejected with code `missing-resource` and that id in
`resourceId`.

## Error categories

| Category | Typical meaning | Response |
| --- | --- | --- |
| `TypeError` | Wrong value shape, unknown closed option, or invalid primitive type | Correct the caller contract before retrying |
| `RangeError` | A numeric value or output allocation is outside an accepted range | Reduce or clamp only according to product intent |
| `Error` | Missing/ambiguous resource, incompatible chart state, unsupported combination, or named lookup failure | Add an explicit ID or revise the authoring sequence |
| Rejected renderer promise | Invalid renderer options or filesystem/native output failure | Keep the program, inspect the environment, and retry output separately |

## Structured diagnostics

Import `getErrorDetails` from the browser-safe `ggaction/diagnostics` entry.
`getErrorDetails(error)` returns frozen metadata for classified ggaction failures
and `undefined` for an unrelated error or non-error value. Error classes and
identity are preserved, including extension errors that are already frozen.

The stable `code` values are `invalid-option`, `invalid-value`,
`missing-resource`, `ambiguous-resource`, `incompatible-resource`,
`resource-in-use`, `resource-limit`, `unsupported-format`, `action-failed`,
`duplicate-id`, `ambiguous-identity`, `cyclic-dependency`, `stale-result`, and
`prepared-data-required` (a parameter used by a URL source changed; use
`prepareDataUpdate` with a `parameter` request).
Every refusal a built-in action gives its caller has a specific `code` and a
`reason` listed under [Reasons](#reasons), and a way on: an action in `use`
that runs on the same program, `candidates` to choose from, or, for a value
from an open domain, `expected` saying what the option takes. At the action
boundary the request is read against the options the action declares: an
option whose value its declared type does not take is `bad-value` with that
`optionPath`, and a request that leaves out an option the action requires is
`required-option`. A failure that neither a validator nor that reading typed is
given the reason of its family (`bad-value` when its validator threw a
`TypeError` or `RangeError`, `unsupported-request` otherwise), never by reading
its message. An edit that finds nothing to edit names in `use` the action that
makes it, tried on the program before it is offered. `action-failed` remains only
on refusals of extension actions registered with `action()`. Standalone
renderer errors carry details where their option or resource-limit validator
supplies them; native/filesystem failures can return `undefined`.

Optional fields are `action`, `operation`, `reason`, `use`, `target`, `optionPath`, `resourceId`, `candidates`,
`limit`, `actual`, `ownerId`, `expected`, `dependencies`, `role`, `channel`, `field` (the field a role or channel named), `statistic` (the statistic a summary could not compute), and `diagnostics` (the key counts of an ambiguous identity join); layout failures add the fields under
[Layout details](#layout-details). `action` is the action you called and `operation` identifies the innermost wrapped action that
observed the error (or an explicitly named renderer); they differ when a chart-level action fails inside one of its steps.
`reason` narrows the code; every value is listed under [Reasons](#reasons). `use` names the action to call instead when the library knows it: a
`createHorizontalGrid` that names another scale than the grid already follows reports `use: "editHorizontalGrid"`. `target` is the
resource that call addresses; pass it as the call's `target` (`source` for `reviseData`, `id` for `removeData`). `use` only names an
action the program has: on a `ggaction/basic` program a call only the full `ggaction` entry has is said in the message instead, with `chart(program)` from `ggaction` to continue the same program there. A `use`
is the call that works when appended to the same program: where only some calls would, it is named only when one does. `optionPath` is
the path of the supplied key in the request, such as `margin.top` or `overflow.summary` (a measured quantity of a `resource-limit`
refusal keeps its name). `candidates` lists resource
IDs. `ownerId` identifies a failed dependency owner; `dependencies` lists its
blocking resources. `expected` is a string or number describing the required
identity or revision. `actual` and `limit` are numeric measurements or bounds. For a
`spacing: "plot"` facet of `layout: "strict"` panels whose `gap` is smaller than its headers, `optionPath: "gap"` reports the requested gap in `actual`
and the minimum header clearance in `limit`. Retry with that clearance and
validate again: other retained guides can require additional space. On the default layout the gap is a minimum and widens by itself. No row values or complete program
state are included. Use codes and available fields for recovery, and retain
the message for human diagnosis. Do not parse complete message text.

## Reasons

`getErrorDetails(error).reason` says why the call was rejected, and the last
column says what to append next. A rejected call leaves the program unchanged,
so the next call is appended to the same program. To learn the answer without
catching an error, run the call on a copy with
[`describeAction(program, { action, options, execute: true })`](./inspection.md#preflight-an-action).

Every refusal of a built-in action that no narrower reason below describes has
the reason of its family:

| `reason` | The call was rejected because | Next call |
| --- | --- | --- |
| `unknown-option` | The call was given an option it does not take (`code: "invalid-option"`); `optionPath` is the path of the option, such as `margin.tpo`, and `candidates` lists the options it takes | The call with one of `candidates` |
| `bad-option` | Two options were given that cannot be read together, such as `plot` beside `width` on a Canvas, or a call that takes exactly one of a few options was given none or several (`createReferenceLine` without `x` or `y`) (`code: "invalid-option"`); `candidates` lists them | The call with one of them |
| `required-option` | The call left out an option it requires (`code: "invalid-option"`), such as `editTitle` without `text` on an untitled chart; `optionPath` names the first and `candidates` lists every one left out | The call with those options |
| `bad-value` | An option has a value of the wrong kind or out of its range (`code: "invalid-value"`); `optionPath` names it, and `candidates` lists the values where there is a closed set, or `expected` says what it takes (`"number or object"`, `"non-negative finite number"`) | The call with a value the message names, one of `candidates`, or one `expected` describes |
| `unsupported-request` | The chart as it stands cannot take the request, and no narrower reason applies (`code: "incompatible-resource"`) | What the message names |
| `step-required` | Another call must come first, such as removing an encoding before another takes its channel, or placing a label-relative axis title from the axis before removing its labels (`code: "incompatible-resource"`) | The call in `use` (or the one the message names), then the call again |
| `ambiguous-target` | Several resources could be meant (`code: "ambiguous-resource"`); `candidates` lists them | The call with `target` set to one of `candidates` |
| `resource-in-use`, `resource-limit`, `duplicate-id`, `cyclic-dependency`, `stale-result`, `unsupported-format`, `prepared-data-required` | The reason of a refusal whose code says it all is that code | See [Error categories](#error-categories) |
| `metrics-unprepared` | Prepared text metrics do not cover the text an animated frame lays out (`code: "stale-result"`) | Prepare the metrics again for the frames |
| `entry-action` | A `ggaction/basic` program was asked for an action only the full `ggaction` entry has, such as `editTitle` or `editPlot` (`code: "incompatible-resource"`); `action` names it and `expected` is `"ggaction"` | `chart(program)` from `ggaction`, then the same call on the program it returns |

Resources and data:

| `reason` | Message begins with | The call was rejected because | Next call |
| --- | --- | --- | --- |
| `duplicate-resource` | `<action> … Use <editor> to change it.`; `createCanvas requires a program without a canvas.` | A `create*` action named another scale or mark than the guide that exists follows | The action in `use`, such as `editHorizontalGrid` |
| `duplicate-id` | `<action> requires an explicit <id> because its default is ambiguous.`; `… makes "<id>" for its own marks …` | A `create*` action named the `id` of a mark or dataset the chart already has, or left out `id` while its default id is taken (`createData()` after a dataset, a second `createReferenceLine()`). Also when a plot names one of its parts after its `id` (`<id>Stem`, `<id>Bin2DData`) and the chart has a resource of that name it did not make that way | The action in `use` with `target` (`editPlot` for a plot, `editRuleMark` for a reference line, `reviseData` for a source dataset, `editDerivedData` for a derived one), or another `id` to add a second one. For a taken part name, another `id` for the plot |
| `chart-owned` | `Dataset "<id>" is chart-owned`; `Derived dataset "<id>" is chart-owned; use its owning chart editor.` | A data action (`editSummaryData`, `editDerivedData`, `removeData`) named a dataset a plot made for its own marks, such as a dot plot's summary, or `bindMarkData` named a part of a plot whose data the plot makes (a box's whiskers); `resourceId` is the dataset or part and `target` the plot | The plot's editor in `use` with the plot in `target` (`editPlot({ target, data })`, or `removeMark` to remove it with its data) |
| `owned-mark` | `Mark "<id>" is owned by "<plot>"` | `removeMark` named a part of a plot, such as a box plot's whisker or a lollipop's stem | `removeMark({ target })` (in `use`) with the plot in `target`; for labels, `removeMarkLabels` |
| `stale-revision` | `Derived dataset revision "<id>" is stale.` | A data action named an earlier revision of a dataset; `target` is the current revision | The same call with the id in `target` |
| `source-dataset` | `Dataset "<id>" is a source dataset and cannot be edited.` | A derived-data editor named a source dataset | `reviseData({ source })` (in `use`) |
| `transform-type` | `Derived dataset "<id>" is <kind>, not <kind>.` | A focused data editor named a dataset of another kind; `expected` is the kind it edits | The editor for that kind |
| `guide-conflict` | `Facade guide conflict:` | A complete-plot action states something about a guide (a title, a removed part, a symbol) that the guide the chart already has shows differently. A plot that states nothing shares the guides that agree and adds the ones that differ | The guide's editor (in `use`: `editXAxis`, `editYAxis`, `editLegend`, `editGrid`), or `guides: false` |
| `incompatible-frame` | ends `createAdjacentPlot({ plot: { action: "<action>", options: { ... } } }) draws the plot in a frame of its own beside the chart.` | A complete-plot action adds its marks to the frame the chart has, and its positions cannot be read on that frame's axes (a category where the frame measures, a second y scale) | `createAdjacentPlot` (in `use`) with the call the message writes; it is offered only when it draws |
| `rotation-unit` | `<option> <n> is a bare number, which is read as radians, and is more than one full turn.` | A `rotation` was written as a bare number larger than a full turn; bare numbers are radians in every rotation option | `{ value: <n>, unit: "degrees" }` (in `expected`) |
| `page-size` | `PDF page dimensions must be positive and no larger than <n>; the Canvas is <w>×<h>.` | The Canvas is larger than a PDF page can be. A fractional Canvas size is not an error: it is drawn on the smallest whole page that holds it | `editCanvas({ width, height })` (in `use`) |
| `legend-not-kept` | `color legend transition …` (the channel comes first), ending `Use removeLegend() first, then the call again.` | Re-encoding color with a field of another kind needs another kind of legend, and a legend block override (a block title, a label map, symbols on a gradient) cannot be carried to it. Settings of the old kind alone (a symbol, item gap, columns, row padding, a gradient's length) do not refuse, whether the channel takes a new field or its scale another type: the new legend is laid out as its kind is, where you placed it, as `editPlot` draws it, and those settings wait (`legend-setting-waiting`) until the channel's legend is of their kind again | `removeLegend({ target })` (in `use`), then the call again |
| `data-order` | `orderCategories cannot order the categories of "<id>"` | `orderCategories` named a waterfall or OHLC plot, which draws its categories in the order of its rows | Order the rows, or set the positions with `editXScale({ target, domain })` (in `use`) |
| `option-renamed` | The refused option's own message, then `<action> names it "<word>", and "<word>" is given too:` | A call wrote both an option's neighbouring word and the word the action takes, such as `removeMark({ id, target })`. A neighbouring word alone is read as the action's own (`id` as an edit's `target`, `source` as a plot's `data`, `bars` as `bar`, `layout`/`stack` as `layoutSeries`); `optionPath` is the neighbouring word and `candidates` the action's word | The action in `use` with the word in `candidates` only |
| `missing-resource` | `createLegend found no mark with a color or stroke encoding to describe.`; `<action> requires an existing legend: this chart has none.`; ends `<action>(...) makes it.` | There is nothing to edit and nothing to make it from: a legend for a mark with no field encoding, a plot editor (`editECDFPlot`, `editRaincloudPlot`) or `editRegression` on a chart without that plot, a mark editor (`editBarMark`) on a chart whose mark is of another type (`use` is the editor of that mark, with it in `target`, when that editor takes the request), or an edit of a resource the chart has none of (a hierarchy, a composition, a theta encoding). `use` names the action that makes it, tried on the program first (`createMarkLabels` for `editTextMark`, `createHierarchyData` for a treemap, `facet` for `editFacetHeaders`). A named resource among others gives `candidates` instead | Add what the message names, such as `encodeColor({ field })` or the create action in `use` (`createECDFPlot`) |
| `mark-type` | `Unknown <mark type> mark target "<id>". "<id>" is a <type> mark.` | The named target is another type of mark than the action edits | The editor for that mark type, or `editPlot` |
| `field-unavailable` | `Field "<field>" is not a column of the data this mark reads.`; `Dataset "<id>" does not contain field "<field>".` | The field is not a column of the data the mark reads, or no row has a value for it; `candidates` lists the columns of your data, never of a table a plot derived from it | One of `candidates` |
| `domain-required` | `Scale "<id>" requires an explicit domain` | A scale has no rows to infer its domain from | Rows, or an explicit scale `domain` |
| `no-selection` | `Selection resolution requires an existing selection.` | The action needs a selection and the chart has none, such as `highlightMarks` without `select` | `selectMarks` (in `use`), or pass `select` to the action |

Saving and loading a program (`serializeProgram`, `deserializeProgram`), code `unsupported-format`:

| `reason` | The call was rejected because | Next call |
| --- | --- | --- |
| `unknown-context` | The snapshot's `context` has a key a program does not keep between calls (a flag an action sets for its own steps, or a key this version does not know); `optionPath` names it and `candidates` lists the keys a program keeps | Save the program again with this version, or remove the key from the snapshot |
| `unknown-action` | The snapshot's history names an action this version does not have; `resourceId` is its name | Load it with the version that saved it, or register the extension that defines the action |

Creating a plot with a `create*Plot` action, and revising or redrawing it with `editPlot` and `switchMark`:

| `reason` | Message begins with | The call was rejected because | Next call |
| --- | --- | --- | --- |
| `no-such-role` | `Unknown <action> option "<role>". <kind> has no <role> role`; `<action> cannot state <role> on "<id>"` | A `create*Plot` action or `editPlot` was given a role the plot kind does not have, such as `aggregate` on a scatter plot (which draws one mark per row), `value` on a dumbbell (which measures `start` and `end`), or `color` on a horizon plot; `candidates` lists the roles the kind has. `false` in a series word (`color`, `groupBy`, `split`) is never refused this way: it asks for no series | Leave the role out, or the sibling action in `use`, which has the role (`createDotPlot` for a summary or a single value) |
| `single-orientation` | `<action> cannot turn "<id>": <kind> has one orientation.` | `orientation` was given, when creating, editing or switching to a plot, to a kind that has one orientation, such as a pie, an ECDF or a heatmap. Create, `editPlot` and `switchMark` read one table, so a density or histogram plot turns with `orientation` in all three | Leave `orientation` out |
| `role-conflict` | `<action> states the orientation twice`; `<action> states its probability twice` | One role was stated twice with two different values, such as `category` beside the position it names, `orientation` beside positions that stand the other way, or a quantile's `probability` beside a different `p` | State the role once |
| `field-type` | `<action> <role> field "<field>" holds words, and the <role> of "<id>" reads numbers` (or the reverse) | A role was given a field whose values are not of the type that role reads; nothing was taken apart. `candidates` lists fields of the right type, each of which the same call accepts | The call with one of `candidates`, which `use` names |
| `role-missing` | `<action> cannot draw "<id>" as <kind>: it needs <role>`; `<action> cannot tell its category from its value` | The new kind needs a position the current plot cannot supply, such as a category for a histogram redrawn as bars; `optionPath` names the option and `candidates` lists the fields. Also an option that needs another in the same call: axis label `wrap` without `maxWidth`, a legend `alongOffset` without `position`, or a statistical reference on a mark that measures along both axes without `axis` | The same call with both positions named, such as `switchMark({ to: "bar", x: "country", y: "revenue" })`, or with the option `optionPath` names |
| `summary-required` | `<action> requires one row per series and category, and "<value>" has several.` | A radar plot has several rows for one series and category, and no summary that makes them one; `candidates` lists the summaries | The same call with `aggregate` (one of `candidates`), or a `groupBy` that tells the rows apart |
| `series-unaligned` | `Area layout requires unique group/position rows`; `Area layout requires an aligned row for every group and position` | An area band or stack needs every series at the same positions, or one row per series and position, and the rows do not give that | Complete the rows (`createCompleteData`), summarize them, or draw the series overlaid |
| `not-a-total` | `<action> cannot draw "<id>" as <kind>: its sectors add up to a whole` | A part-of-whole kind was requested for a summary that does not add up, such as a mean; `candidates` lists the totals | The same call with a total, such as `switchMark({ to: "pie", aggregate: "sum" })` |
| `not-a-part-of-whole` | `<action> requires count without value or sum with value.` | A pie, rose, or radial bar plot was asked for a summary that is not a count or a sum; `candidates` lists both | `aggregate: "sum"` or `"count"`. For a mean, append `switchMark({ to: "bar" })` and then `editPlot({ aggregate: "mean" })` |
| `statistic-unsupported` | `<action> cannot draw "<id>" with <statistic>`; `<action> cannot draw <statistic> as its statistic` | The statistic given to a `create*Plot` action, `editPlot` or `switchMark` is one the plot kind cannot draw, such as `aggregate: false` on a bar plot, `q1` or a quantile on a dot, lollipop or dumbbell plot, an unknown operation, `null`, or a wide radar `wide.summary` other than `false`, `"mean"` or `"median"`. Each summarizing kind draws one list, the same at create, edit and switch; `candidates` lists it (`false` among them where it draws values unsummarized) | The action in `use` with one of `candidates`, such as `editPlot({ aggregate: "mean" })` or `createDotPlot({ category, value, summary: "median" })` |
| `statistic-stated-twice` | `<action> states the statistic of "<id>" twice` | One call states two different statistics, such as `value: { field, aggregate: "max" }` beside `summary: "sum"`; `optionPath` names the second | The call with the statistic stated once, such as `editPlot({ aggregate: "max" })` |
| `statistic-undefined` | `The statistic <statistic>(<field>) is undefined for every one of the <n> groups:` | The statistic is undefined for every group the request would draw: a sample variance, standard deviation, standard error or confidence bound needs two finite values in a group, and any numeric statistic needs one. (A statistic that only some groups lack is not an error: those groups are left out of the marks, the axis and the legend.) `statistic` and `field` name it, `candidates` lists statistics one value defines (`["iqr"]` for an interval about a mean), and the message counts your groups, not rows of an internal table. A radar plot whose series would lose a spoke says which groups lack the statistic. A mark that needs a number in every row and reads a `createSummaryData` dataset with such groups gets the same reason with `resourceId` naming the summary | The call in `use`, tried before it is offered: the same call with a defined statistic, such as `createBarPlot({ y: { aggregate: "mean" } })` or `editPlot({ aggregate: "mean" })`; before a request that states no statistic (a `filterMarks`), `editPlot({ target, aggregate: "mean" })` (`switchMark({ target, to: "point", aggregate: "mean" })` for a scatter plot); for an interval, `{ center: "median", extent: "iqr" }`; for a summary dataset, `editSummaryData({ target, empty: "omit" })` |
| `series-incomplete` | `<action> requires every category in every series.` | A long-form radar plot was given rows in which a series has no value for one of the categories | Rows with every category in every series, or `wide` columns |
| `orientation-turn` | `encodeHistogram cannot turn the histogram "<id>", which is binned along <channel>:` | `encodeHistogram` was asked for the other `orientation` of a histogram already drawn, on a program without `editPlot` (the Basic entry) | On the full `ggaction` entry the same call turns the histogram, as `editPlot({ target, orientation })` does |
| `no-shared-roles` | `switchMark cannot redraw "<id>": a <kind> plot has no category, value and series` | The plot kind has no category, value, and series to hand to another kind (parallel coordinates, text, table); `candidates` lists the kinds that do switch | Create the other plot from the data |
| `not-a-plot-request` | `<action> cannot read "<id>" as a plot: its positions were bound directly.` | A role word was given for a mark built with `create*Mark` and encoders rather than a `create*Plot` action | The encoder in `use`, such as `encodeX` |
| `category-order-not-kept` | `<action> cannot keep the category order of "<id>":` | The edit cannot keep the order set by `orderCategories` | `removeCategoryOrder` (in `use`) or a new `orderCategories`, then the edit again |
| `labels-not-kept` | `<action> cannot keep the mark labels of "<id>":` | The new kind cannot draw the plot's mark labels | `removeMarkLabels({ target })` (in `use`) with the label id the message names, then the edit again |
| `encoding-not-kept` | `<action> cannot keep the <channel> encoding of "<id>":` | The new kind cannot draw one of the plot's field encodings | `removeEncoding` (in `use`), then the edit again |
| `series-not-kept` | `switchMark cannot keep the series "<field>" of "<id>":` | The new kind has no series, such as a box plot or a pie, or separates its marks by a field of exactly two values, such as a split violin; the plot is colored by another field. Also a pie, rose, or radial bar plot asked (by `create*Plot`, `editPlot`, `encodeColor`, or `switchMark`) to color its slices by another field than its category, which would split each slice into series it does not draw; `field` is that field. On a pie, `color` without `category` names the category | The same call with `color: false`, as the message shows: `switchMark({ to: "box", color: false })`. For a part-of-whole plot, the call in `use`: `switchMark({ target, to: "bar", color })`, which draws the series as bars, or, at creation, `createBarPlot` with the same roles |
| `reference-not-kept` | `<action> cannot keep "<id>", drawn against scale "<scale>":` | A reference line, band, or statistic was drawn against an axis the new kind does not have, such as a value axis on a pie | `removeMark({ target })` (in `use`) with the mark the message names, then the call again |
| `overlay-not-kept` | `<action> cannot keep the overlay "<id>":` | The new kind cannot carry an overlay drawn on the plot | `removeMark({ target })` (in `use`) with the overlay id the message names, then the call again |
| `mark-filter-not-kept` | `<action> cannot keep the mark filter of "<id>":` | A filter set with `filterMarks` cannot be applied to the revised plot, for example because it tests a channel or drawn property the new marks do not have, or a raincloud's observations were filtered and the plot is redrawn as another kind | `removeMarkFilter({ target })` (in `use`), then the call again |
| `point-placement-not-kept` | `<action> cannot keep the jitter (or packing) of "<id>":` | Jitter or packing set with `jitterPoints` or `packPoints` cannot be applied to the revised points | `removeJitter({ target })` or `removePointPacking({ target })` (in `use`), then the call again |
| `selection-not-kept` | `<action> cannot keep the selection "<id>":` | A selection made with `selectMarks` no longer matches marks of the revised plot | `removeMarkSelection({ selection })` (in `use`) or `editMarkSelection`, then the call again |
| `statistic-not-kept` | `<action> cannot keep the <kind> settings of "<id>" (<keys>):` | Settings stated on the plot's statistic, such as a bandwidth, do not fit the revised plot | The call without them, then `editPlot` (in `use`) to state them again |
| `regression-not-kept` | `<action> cannot keep the regression of "<id>":` | A regression was fitted to the plot's points, and the revised plot is not a point mark with two quantitative positions, such as a line or bar plot or a scatter with a category on x. Also raised by `encodeX`, `encodeY`, and `removeEncoding` on such points, and by `editPlot` on a plot made by `createRegressionPlot` | `removeRegression({ target })` (in `use`) with the id of the points in `target`, then the call again |
| `regression-source` | `A regression cannot be fitted to "<id>":`; `Following regression source "<id>" requires quantitative x/y fields and data.` | `createRegression({ target })` names a mark that cannot hold a regression: it is not a point mark, or one of its positions is not quantitative (also `editRegression({ sourceBinding: "follow" })` on such points) | A point mark with two quantitative positions in `target`, or a quantitative `encodeX`/`encodeY` first |
| `regression-group-not-kept` | `<action> cannot keep the regression of "<id>" in step with the series of its points:` | A regression that takes its grouping from its points cannot tell which series to follow: color and shape name different fields (`candidates` lists them). Series that are too small to fit each give one fit for all points instead | `editRegression({ target, groupBy: false })` (in `use`) or a `groupBy` field, then the call again |

Encodings, selections, and axes:

| `reason` | Message begins with | The call was rejected because | Next call |
| --- | --- | --- | --- |
| `encoded-property` | The wrapped action's message; `use` names the encoder | A wrapped call set a constant on a property that a field encoding holds. A call you append is not rejected for this: the constant replaces the encoding | The encoder in `use` with `value`, such as `encodeColor({ value })` |
| `series-layout` | `Remove active series layout before removing its group.` | `removeEncoding({ channel: "group" })` named a group that an active series layout reads; `resourceId` is the mark | `layoutSeries({ target, mode: "overlay" })` (in `use`), then the call again |
| `position-required` | `removeEncoding cannot remove the <channel> position of mark "<id>":` | `removeEncoding` named a position (`x`, `y`, `x2`, `y2`, `theta` or `radius`) that the drawn mark needs; without it the mark would draw nothing. `resourceId` is the mark | The call in `use` that replaces the position: `editPlot({ target, <role>: field })` for a plot, the encoder (such as `encodeY` or `encodeR`) for a mark, `encodeHistogram`, `editDensity`, or `editHorizon` for a derived position. To take the whole mark away, `removeMark({ target })`. An offset is never refused: removing `xOffset` or `yOffset` from grouped series stacks them, as `layoutSeries({ target, mode: "stack" })` does |
| `position-missing` | `… It has no <channel> position yet: encode one before rendering` | A renderer was given a point mark that never had both positions. A point mark keeps its items, with their appearance, while it waits for its positions, and cannot be drawn until it has them (a line, bar, area, text, tick, or rect mark without positions has no items and renders nothing). Code `incompatible-resource`; `resourceId` is the item, `optionPath` the missing position. A path glyph (diamond, triangle, custom shape) keeps no position of its own, so `optionPath` and `use` are left out and the message names both pairs | The encoder in `use` (`encodeX` or `encodeY`), or `encodeTheta` and `encodeRadius` on a polar mark, then render again |
| `selection-reference` | The message ends `Call removeMarkSelection({ selection: "<id>" }) first, then repeat this call.` | The call would remove or replace an encoding that a stored selection reads; `resourceId` is the selection | `removeMarkSelection({ selection })` (in `use`), then the call again |
| `shared-scale` | `Scale "<id>" cannot change type from "<type>" to "<type>".` | Re-encoding a position with a field of another kind would change the type of a scale that other marks read; `resourceId` is the scale | The same call with `scale: { id: "<new id>" }` |
| `no-change` | Not seen by an appended call | Not seen by an appended call: a request that restates the chart returns it unchanged. A wrapped call receives the refusal | Nothing to do |
| `no-series` | `<action> cannot read "<field>" on "<id>": each mark of this <kind> plot stands for several rows` | A plot kind without a series, such as a gradient or raincloud plot, was asked (by `editPlot`, an encoder, or its create action) to split its marks by another field; `field` is that field | The call in `use`, `switchMark({ target, to: "box", color })`, which draws a series per field value, or the plot's own category |
| `split-unavailable` | `<action> needs "<field>" on the marks of "<id>", each of which stands for several rows` | A summarized plot cannot be split by that field; the message says why | A field the kind can split by, or another kind |
| `ambiguous-field` | `Graph node field "<field>" names both the graph's <field> and a node attribute.` | A graph plot's selection names a field that is both the graph's own metadata (`kind`, `key`, `degree`, `origin`, ...) and a node attribute with a different value; `candidates` lists both spellings | Name the attribute as `attribute:<field>` (the first of `candidates`), or the metadata by its name |
| `selection-grain` | `Selection field "<field>" is not uniquely defined at the target <grain> grain.`; `A filter on the rows a summary is computed from requires …` | A selection names a field the drawn marks do not keep, because each mark stands for several rows; `candidates` lists the fields they do keep | Select by one of `candidates`; to keep only the rows with a value, `filterMarks` on that field (it filters rows before they are summarized) or `filterData`. `filterMarks` refuses with this reason only when a channel or property filter is joined to such a rows filter, with `removeMarkFilter` in `use` |
| `channel` | `Unknown categorical position mark target "<id>" on channel "<channel>".`; `orderCategories channel must be x, y, or theta.` | `orderCategories` named a channel that has no categories, or one it does not order (`color`, `stroke`, `shape`, `strokeDash`, whose categories follow the scale's `domain`); `candidates` lists the channels it orders | Omit `channel`, use one of `candidates`, or for a color order `editColorScale({ domain: [...] })` |
| `discrete-axis` | `Discrete axis ticks require explicit or inferred values, not count.` | A tick `count` was requested on a category axis | `values` on that axis, or `count` on the other axis |
| `fixed-placement` | `… Leave <option> out, or place the legend above or below the plot` | A legend beside the plot or in a plot corner was given an `align`, `direction`, `titlePosition`, or (item legends) `columns` it cannot take; `optionPath` names the option | The option left out, or the call in `use` with `position: "bottom"`, as the message shows: `editLegend({ position: "bottom", align: "left" })` |
| `group-placement` | `Selected legend blocks do not accept whole-group blockLayout or at.` | `editLegend` named one block with `channel` and gave it `at` or `blockLayout`, which place a target's whole legend group; `optionPath` names the option | The same call without `channel` (in `use`), which places the whole legend, or `position` with the block's own edge or corner: `editLegend({ target, channel, position: "top-left" })` |
| `block-option` | `Legend representation requires continuous color.`; `Combined and categorical legends require a channel block selector for exact values.` | A legend edit gave an option the block does not have, such as `gradient` or `count` on a categorical legend, `representation` without continuous color, or `values` on a target with several blocks; `optionPath` names the option | The option left out, or `editLegendBlock({ target, channel, values })` (in `use`) to name the sampled block |
| `ambiguous-legend-block` | `editLegend requires channels when a target owns multiple categorical legend blocks.` | `editLegend` gave an option to a target whose legend has several categorical blocks without naming one in `channels` | The same call with `channels`, such as `editLegend({ target, channels: ["color"], … })` |
| `outside-domain` | `<channel> value <value> is outside the fixed domain […] of scale "<id>".` | A reference value lies beyond a fixed scale domain | A value inside the domain, or the action in `use` (`editScale({ id, domain })`) first |

Compositions and facets:

| `reason` | Message begins with | The call was rejected because | Next call |
| --- | --- | --- | --- |
| `composition` | `<action> is not available on a composition ChartProgram` | No view of a composition accepts the call; the message carries each view's own reason and `candidates` lists the view ids. When every view refuses for the same reason, that reason is reported instead | A call one view accepts, or `target: { childPath: [...] }` to name the view |
| `facet-header-space` | `Facet headers require sufficient non-overlapping space above every child plot.`; `Facet role headers require sufficient non-overlapping reserved space.` | Facet headers do not fit where they were placed: headers that cross each other or leave the facet sideways, or any header that does not fit `layout: "strict"` panels. On the default layout a header above a panel that is too large for the panel margin moves the panel down, a turned header beside a panel wraps to the panel, a header whose lane an axis title needs moves out past it, and a call appended to a facet whose panels' share of the figure has no room for its headers gives the panels that room | Shorter or smaller header text, a larger panel, or headers above the panels |

Layout. On a Canvas made with `createCanvas()` or `createCanvas({ width,
height })`, a title, legend, axis label, or tick that needs more room is not an
error: the plot gives up space and the Canvas grows when that is not enough
(see [Layout on a fixed Canvas](./editing-charts.md#layout-on-a-fixed-canvas)).
The same holds for marks that need a larger plot: a table, packed points, a
pyramid label, a legend in a plot corner. The first four reasons below are
raised when the author asked for an exact layout, or when the Canvas would have
to grow past 16384 pixels a side:

| `reason` | Message begins with | The call was rejected because | Next call |
| --- | --- | --- | --- |
| `guide-space` | `Chart title requires more <side>-margin space.`; `Table fixed column widths exceed the available width.`; `Point packing for "<id>" …` | `layout: "strict"`: the chart title needs more margin on its edge than the Canvas has, or a mark or in-plot legend needs a larger plot (`plotShortfall` says by how much). Exact `plot: { width, height }`: an in-plot legend, table, or packed points do not fit the plot you gave; `use` is `"editCanvas"`, `requiredPlot` gives the plot that holds them when it was measured, and the message names `editCanvas({ plot: { width, height } })` and `editCanvas({ plot: false })`. Default layout: the content needs a Canvas larger than 16384 pixels a side; the message ends with `Growing the Canvas to <width>×<height> (at most 16384 pixels a side) did not make the room.` A facet's parent legend placed inside the plots by a later edit does not fit the plot union (`Facet parent legend does not fit the final plot union.`) | `editCanvas({ width, height })` with `canvas` enlarged by `plotShortfall`, `editCanvas({ plot: requiredPlot })` or `editCanvas({ plot: false })` on an exact plot, less content (`rowLimit`, legend `columns`, shorter text), or `editCanvas({ layout: "auto" })` |
| `canvas-overflow` | A guide past the Canvas is short of room only when there is a Canvas and its extent resolved: with no Canvas of positive finite size the same message is refused as `missing-resource` (`resourceId: "canvas"`), and with bounds that are not finite numbers as `bad-value`; neither is a layout refusal, so `fitCanvas` and the default layout do not grow for them. `Legend layout requires more <side>-margin or Canvas space.`; `Legend lane requires more …`; `Combined legend requires more …`; `Composition title places text outside the Canvas.` | `layout: "strict"`: an axis, legend, or polar label extends past the Canvas; `canvasOverflow` gives the distance on each side, and the message says it (`It reaches 5px past the left; editCanvas({ margin: { left: 75 } }) holds it`: a wider margin past the top or left, a larger `width` or `height` past the right or bottom). Exact `plot: { width, height }`: a legend group placed with `at` or an explicit `offset` extends past the Canvas (`requiresExplicitCanvas: true`). Any layout: a negative chart title `offset` moves a title placed from the Canvas edge (`layout: "strict"`, top or left) past that edge (`code: "invalid-value"`, `optionPath: "offset"`, `use: "editTitle"`). Composition of `layout: "strict"` views: a facet or concatenation title is painted past the Canvas (`Composition title places text outside the Canvas.`, `use: "editCanvas"`), or its negative `offset` moves it past the edge (`optionPath: "offset"`, `use: "editTitle"`, `requiresExplicitCanvas: true`); on the default layout the composition grows to hold the title and is refused only past 16384 pixels a side (`use: "editTitle"`, `requiresExplicitCanvas: true`) | A `margin` or Canvas larger by `canvasOverflow`, the default layout, or an anchor inside the Canvas; for a title, `editTitle({ offset })` with the offset the message names; for a composition title, `editCanvas({ layout: "auto" })` on the views, or a smaller `maxWidth` or `alongOffset` |
| `guide-collision` | `The <x>-axis title overlaps the axis labels.`; `The <guide> and <guide> overlap; guides require more margin space or different offsets.` | `layout: "strict"`: two guides overlap on one edge, such as an axis title on its own labels or a legend on an axis. Any layout: a negative chart title `offset` moves the title over the plot, which no margin cures (`code: "invalid-value"`, `optionPath: "offset"`, `use: "editTitle"`, `requiresExplicitCanvas: true`). Composition of `layout: "strict"` views: the `offset` given to a legend that a facet or concatenation draws once puts it on a retained axis, label or header (`code: "invalid-value"`, `optionPath: "offset"`, `actual` the offset, `limit` the offset that clears it, `use: "editCanvas"`); on the default layout the legend moves clear instead. Any layout: a facet's parent legend placed inside the plots overlaps a retained axis or header, or its blocks overlap each other | A larger `margin`, another `offset`, or the default layout; for a title, `editTitle({ offset })` with the offset the message names; for a shared legend, `editCanvas({ layout: "auto" })` on the views or the offset in `limit` |
| `label-overlap` | `The <x>-axis labels overlap each other.`; `<labels> require sufficient non-overlapping Canvas space.` | `layout: "strict"` (also with an exact `plot`): axis labels overlap each other. Default layout and exact `plot`: they still overlap after wrapping, turning, and thinning, which a `responsive` label policy you wrote can cause | Fewer or shorter labels, `labels: { overlap: "allow" }` at creation, or the default layout without a label policy |
| `layout-unsatisfied` | `Responsive layout is unsatisfied (<reason>).`; `Responsive <x>-axis labels cannot satisfy the declared fallback policy.`; ends `The margins around the plot grew 16 times and the guides still reach past the Canvas (<sides>): each growth moved them again.` | `responsive.minPlotSize` asks for a larger plot than the Canvas can give. Around an exact `plot`, margins that grew as far as the guides asked sixteen times without holding them; `canvasOverflow` gives what is still outside | A smaller `minPlotSize`, or a larger Canvas |
| `label-lines` | `Responsive label exceeds maxLines.`; `Adopted label fallback would break a word.` | A responsive axis-label policy you wrote allows fewer lines than a label needs, or its fallback would break a word | A larger `maxLines`, shorter labels, or the default layout without a label policy |
| `label-size` | `Responsive label exceeds Canvas dimensions.` | A responsive axis label is larger than the Canvas | Shorter labels or a larger Canvas |

### Layout details

A layout failure can carry these fields in addition to the ones above. All
lengths are logical pixels.

| Field | Value | Use it to |
| --- | --- | --- |
| `plotShortfall` | `{ width, height }`: how much wider and taller the plot must be | Enlarge the Canvas by that much |
| `requiredCanvas` | `{ left, right, top, bottom }`: the bounds the measured layout needed | Set the Canvas to at least `right - left` by `bottom - top` |
| `canvasOverflow` | `{ top, right, bottom, left }`: how far content extends past each Canvas edge, `0` on a side that fits | Add that much margin or Canvas on each side |
| `requiresExplicitCanvas` | `true` when a placement you wrote is the cause, not the room: a legend group placed with `at` or `offset` that leaves a Canvas with exact `plot` dimensions, or a negative title `offset`. The library does not move it, grow the margins, or grow the Canvas for it | Change the placement, or set the margin yourself |
| `requiredPlot` | `{ width, height }`: on a Canvas with exact `plot` dimensions, the whole-pixel plot that holds what did not fit | `editCanvas({ plot: requiredPlot })` |
| `canvas` | `{ width, height }`: the size you asked for | Compare with what is needed |
| `minPlotSize` | `{ width, height }`: the smallest plot the layout keeps | See why the guides did not fit beside it |
| `measuredLayout` | `{ status, reason }` of the measured layout, or its message | Tell a layout that ran out of space (`insufficient-space`) from one that did not settle |
| `layout` | The complete result of a `responsive` Canvas solve, with `reason: "layout-unsatisfied"` | Read `requiredBounds` and `requiredPlotSize` |

```javascript
import { getErrorDetails } from "ggaction/diagnostics";

let table;
try {
  table = strictChart.createTablePlot({ columns: ["name", "value"] });
} catch (error) {
  const details = getErrorDetails(error);
  if (details?.reason !== "guide-space" || !details.plotShortfall) throw error;
  const { width, height } = strictChart.graphicSpec.objects.canvas.properties;
  table = strictChart
    .editCanvas({
      width: width + details.plotShortfall.width,
      height: height + details.plotShortfall.height
    })
    .createTablePlot({ columns: ["name", "value"] });
}
```

### Reasons that are not errors

The same `reason` field also appears in results that are not thrown. They are
listed here so that every reason the library reports has one place to look.

[`describeAction`](./inspection.md#preflight-an-action) findings, reported
before a call runs, and [`inspectProgram`](./inspection.md) findings:

| `reason` | Where | What it says |
| --- | --- | --- |
| `target-unavailable` | `describeAction` | The named target does not exist; pass an id from `inspectProgram(program).views` |
| `target-mismatch` | `describeAction` | The inspection target and `options.target` name different resources |
| `entry-point` | `describeAction` | A scoped target needs an action of the full `ggaction` entry |
| `descriptor-unavailable` | `describeAction` | The action is registered but has no static option descriptor; run it with `execute: true` |
| `extension-unverified` | `describeAction` | An extension action whose options the library cannot check in advance |
| `internal-action` | `describeAction` | A step the library's own actions take (`rebindLayerData`, `materialize…`), not a call to write; `listResources(program)` names the call that edits each part |
| `unknown-option` | `describeAction` | An option the action does not take; `optionPath` names it |
| `required-option` | `describeAction` | An option the action needs is missing; `optionPath` names it |
| `layer-compatibility` | `describeAction` for `createLayerPlot` | The layers cannot share one plot; the message says why |
| `adjacent-source` | `describeAction` for `createAdjacentPlot` | The named source cannot be placed beside the chart |
| `composition-scope` | `describeAction` for `editCompositionScales` | The program is not a concatenation |
| `share-policy` | `describeAction` for `editCompositionScales` | `share` states no shared channel, or an invalid one |
| `overlay-source` | `describeAction` for `createOverlay`, `editOverlay` | The mark cannot carry an overlay, or carries none to edit |
| `facet-partition` | `describeAction` for `facet`, `facetGrid` | The field cannot partition the chart; the message says why |
| `axis-title-kept` | `inspectProgram(program).findings` (`authored-state-kept`) | An axis title you wrote was kept although the field it names changed |
| `order-waiting`, `legend-title-waiting`, `legend-setting-waiting`, `part-paint-waiting`, `binding-waiting` | `inspectProgram(program).findings` (`authored-state-kept`) | A category order, legend title, legend setting of one family (a categorical legend's symbol or columns, a gradient's size), part paint or part data you wrote waits for the field, legend family or part an edit took away; `use` names the call that brings it back |
| `outside-clip` | `inspectProgram(program).findings` (`clipped-items`) | Items of a mark fall outside the plot and are not drawn; `use` is `editScale` |
| `no-items` | `inspectProgram(program).findings` (`empty-mark`) | A mark draws nothing: its data has no rows, or no row makes an item |
| `image-preparation`, `font-preparation`, `shadow-preparation` | `inspectProgram(program).findings` (`preparation-required`) | `render` (and, for shadows, the SVG renderer) draws these graphics only after the `prepare…Rendering` call that `use` names |
| `missing-node` | `inspectProgram(program).findings` (`orphan-style`) | A style names a graph or hierarchy node that the data no longer has |
| `opacity-zero`, `zero-size`, `outside-clip`, `missing-skipped` | `inspectProgram(program).views[].flags` | How many items of a mark are invisible, empty, clipped away, or skipped for a missing value |
| `unplaced-mark` | `inspectProgram(program).findings`, code `unused-resource` | A mark with rows has no position encoding, so it draws nothing; `use` names `encodeX` | Encode its positions, or make it with a plot action that places it |
| `unread-data` | `inspectProgram(program).findings`, code `unused-resource` | A dataset derived from another that no mark reads, so it changes nothing drawn; the message names `data:` and `removeData` |
| `orphan-style`, `synthetic-node`, `zero-value` | `inspectProgram(program).views[].flags` | Graph and hierarchy items with a style for no node, nodes added to complete a tree, and items of value zero |

Animation plans (`ggaction/animation`) report why a part cross-fades instead of
moving; nothing needs to change:

| `reason` | Why the part cross-fades or enters and exits |
| --- | --- |
| `appearance`, `canvas-background` | Its appearance or the Canvas background changed in a way that has no in-between |
| `anonymous`, `sampled-concrete` | The item has no key to match, or its geometry was sampled from concrete graphics |
| `geometry-policy`, `series-grid` | The two states draw a different kind of geometry or a different number of series |
| `guide-ambiguity`, `guide-edited`, `guide-layout`, `guide-policy`, `guide-unavailable` | A guide could not be matched one to one, was edited by hand, moved to another layout, changed kind, or exists in one state only |
| `edited-geo-graphics`, `geo-feature-geometry`, `geo-feature-topology` | A map feature's graphics were edited, or its geometry or topology changed |
| `edited-graph-geometry`, `graph-edge-topology` | A graph's geometry was edited, or its edges connect other nodes |
| `partition-collapsed-cell`, `partition-edited-geometry`, `primitive-role`, `visibility` | A partition cell collapsed, was edited, is not a body or label, or changes visibility |

Graph, hierarchy, interaction, and layout results:

| `reason` | Where | What it says |
| --- | --- | --- |
| `missing-group`, `missing-order`, `missing-value` | Graph data preparation, omitted rows | A row was left out because its group, order, or a needed value is missing |
| `zero-length` | Graph edge routes | The edge joins two points at the same place and draws no length |
| `handedness` | Partition layout compatibility | Two partition layouts turn in opposite directions and cannot be interpolated |
| `stale-frame` | Interaction hit frames | A hit frame older than the current one was ignored |
| `insufficient-space` | `getErrorDetails(error).layout.reason` under `layout-unsatisfied` | The responsive layout ran out of room, as opposed to not settling |

## Recover without losing the previous chart

```javascript
let current = buildChart(rows);

function applyRevision(revise) {
  try {
    const candidate = revise(current);
    render(candidate, context);
    current = candidate;
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      name: error instanceof Error ? error.name : "UnknownError",
      message: error instanceof Error ? error.message : String(error)
    };
  }
}

const result = applyRevision(program =>
  program.editCanvas({ width: 840, height: 480 })
);
```

Commit the candidate only after authoring and rendering succeed. This preserves the previous program reference on output failure; Canvas pixels can still be partially drawn. If atomic visual replacement is required, render to a separate surface and replace the visible output only after success. Preserve the
request, action name, explicit resource IDs, and package version in diagnostic
logs; do not log sensitive row contents by default.

## Common failures

- **Ambiguous dataset or mark:** provide the documented `data`, `target`,
  `scale`, or coordinate ID. The library does not invent numeric suffixes.
- **Missing field or incompatible field type:** inspect the input schema and
  choose the intended field; do not substitute the first numeric column.
- **A guide or mark needs more room:** on the default layout this is not a failure.
  The plot gives up space, long titles and legends wrap, crowded axis labels
  turn and thin, and the Canvas grows when needed; the size you asked for stays
  in `program.materializationConfigs.canvas.requestedSize` and
  `inspectProgram(program).findings` reports `canvas-grown`. On a facet or
  composition the whole figure keeps its size (the unit's Canvas on a facet, or
  the size asked of the composition) and the views give up the space first.
  `createCanvas({ layout: "strict" })` rejects the call (`guide-space`,
  `canvas-overflow`, `guide-collision`, `label-overlap`); there, increase the
  margin or the Canvas by the reported `plotShortfall` or `canvasOverflow`, or
  return to the default layout. Strict measures text with the chart's prepared
  text metrics (`applyTextMetrics`); without them text widths are estimated, and
  a refusal that a width decides (past the left or right edge, or text on text)
  says so in its message. An exact placement you wrote (a legend `at`, a
  negative title `offset`) is rejected on either layout, and so is an in-plot
  legend or table that does not fit an exact `plot`; that refusal names a plot
  that holds it and `editCanvas({ plot: false })`. CSS overflow does not fix graphic
  bounds.
- **A guide is missing or already there:** `edit*` actions for the title, a
  mark's legend, an axis part, or a grid create it when it is missing,
  `remove*` actions change nothing when it is missing, and `create*` actions
  revise it when it exists. See [Editing a Chart](./editing-charts.md).
- **Scale has no consumer:** attach the named scale to a compatible encoding.
- **Raster allocation rejected:** reduce logical size or `pixelRatio` before
  retrying Canvas or PNG output.
- **Unsupported static capability:** static renderers do not add tooltips,
  animation or event handling; use [`ggaction/live`](./api/live.md),
  [`ggaction/animation`](./api/animation.md) or
  [`ggaction/interaction`](./api/interaction.md) explicitly. Geographic maps use
  [Geometry and projections](./api/geometry.md). 3D charts and JPEG rendering are
  not supported.

## Diagnosis order

1. Reduce the failure to the shortest complete program with fixed rows.
2. Confirm the exact installed version and public TypeScript signature.
3. Identify the first throwing action; later immutable calls did not run.
4. Inspect the relevant semantic resource and explicit IDs, then the concrete
   `graphicSpec` only if materialization had already succeeded.
5. Test rendering independently from authoring when the program is complete.

## Related

[Troubleshooting](./troubleshooting.md) · [Versioning](./versioning.md) ·
[Action reference](./reference/actions.md) · [Supported features](./supported-features.md)
