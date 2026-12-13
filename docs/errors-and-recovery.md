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
Shared input validation and named-resource selectors assign specific codes.
Wrapped actions attach `action-failed` to other errors without guessing their
category from English message text. Not every individual domain failure has a
more specific code yet. Standalone renderer errors carry details where their
option or resource-limit validator supplies them; native/filesystem failures
can return `undefined`.

Optional fields are `action`, `operation`, `reason`, `use`, `optionPath`, `resourceId`, `candidates`,
`limit`, `actual`, `ownerId`, `expected`, and `dependencies`. `action` is the action you called and `operation` identifies the innermost wrapped action that
observed the error (or an explicitly named renderer); they differ when a chart-level action fails inside one of its steps.
`reason` narrows the code; every value is listed under [Reasons](#reasons). `use` names the action to call instead when the library knows it: a
`createHorizontalGrid` that names another scale than the grid already follows reports `use: "editHorizontalGrid"`. `optionPath` identifies
the supplied key or the validator's named quantity. `candidates` lists resource
IDs. `ownerId` identifies a failed dependency owner; `dependencies` lists its
blocking resources. `expected` is a string or number describing the required
identity or revision. `actual` and `limit` are numeric measurements or bounds. For a
`spacing: "plot"` facet whose `gap` is smaller than its headers, `optionPath: "gap"` reports the requested gap in `actual`
and the minimum header clearance in `limit`. Retry with that clearance and
validate again: other retained guides can require additional space. No row values or complete program
state are included. Use codes and available fields for recovery, and retain
the message for human diagnosis. Do not parse complete message text.

## Reasons

`getErrorDetails(error).reason` says why the call was rejected, and the last
column says what to append next. A rejected call leaves the program unchanged,
so the next call is appended to the same program. To learn the answer without
catching an error, run the call on a copy with
[`describeAction(program, { action, options, execute: true })`](./inspection.md#preflight-an-action).

Resources and data:

| `reason` | The call was rejected because | Next call |
| --- | --- | --- |
| `duplicate-resource` | A `create*` action named another scale or mark than the guide that exists follows | The action in `use`, such as `editHorizontalGrid` |
| `duplicate-id` | A `create*` action named the `id` of a mark or dataset the chart already has | The action in `use` (`editPlot` for a plot, `reviseData` for a dataset), or another `id` to add a second one |
| `missing-resource` | There is nothing to edit and nothing to make it from: a legend for a mark with no field encoding, or `editTitle` without `text` on an untitled chart | Add what the message names, such as `encodeColor({ field })` or `text` |
| `mark-type` | The named target is another type of mark than the action edits | The editor for that mark type, or `editPlot` |
| `field-unavailable` | The field is not a column of the data the mark reads; `candidates` lists the columns | One of `candidates` |
| `domain-required` | A scale has no rows to infer its domain from | Rows, or an explicit scale `domain` |

Revising or redrawing a plot with `editPlot` and `switchMark`:

| `reason` | The call was rejected because | Next call |
| --- | --- | --- |
| `no-such-role` | The plot kind has no such role, such as `aggregate` on a scatter plot, which draws one mark per row | Leave the role out |
| `single-orientation` | `orientation` was given to a kind that has one orientation, such as a histogram or a pie | Leave `orientation` out |
| `role-missing` | The new kind needs a position the current plot cannot supply, such as a category for a histogram redrawn as bars; `optionPath` names the option and `candidates` lists the fields | The same call with both positions named, such as `switchMark({ to: "bar", x: "country", y: "revenue" })` |
| `not-a-total` | A part-of-whole kind was requested for a summary that does not add up, such as a mean; `candidates` lists the totals | The same call with a total, such as `switchMark({ to: "pie", aggregate: "sum" })` |
| `not-a-part-of-whole` | A pie, rose, or radial bar plot was asked for a summary that is not a count or a sum; `candidates` lists both | `aggregate: "sum"` or `"count"`. For a mean, append `switchMark({ to: "bar" })` and then `editPlot({ aggregate: "mean" })` |
| `no-shared-roles` | The plot kind has no category, value, and series to hand to another kind (parallel coordinates, text, table); `candidates` lists the kinds that do switch | Create the other plot from the data |
| `not-a-plot-request` | A role word was given for a mark built with `create*Mark` and encoders rather than a `create*Plot` action | The encoder in `use`, such as `encodeX` |
| `category-order-not-kept` | The edit cannot keep the order set by `orderCategories` | `removeCategoryOrder` (in `use`) or a new `orderCategories`, then the edit again |
| `labels-not-kept` | The new kind cannot draw the plot's mark labels | `removeMarkLabels({ target })` (in `use`) with the label id the message names, then the edit again |
| `encoding-not-kept` | The new kind cannot draw one of the plot's field encodings | `removeEncoding` (in `use`), then the edit again |
| `series-not-kept` | The new kind has no series, such as a box plot or a pie, or separates its marks by a field of exactly two values, such as a split violin; the plot is colored by another field | The same call with `color: false`, as the message shows: `switchMark({ to: "box", color: false })` |
| `reference-not-kept` | A reference line, band, or statistic was drawn against an axis the new kind does not have, such as a value axis on a pie | `removeMark({ target })` (in `use`) with the mark the message names, then the call again |
| `overlay-not-kept` | The new kind cannot carry an overlay drawn on the plot | `removeMark({ target })` (in `use`) with the overlay id the message names, then the call again |
| `mark-filter-not-kept` | A filter set with `filterMarks` cannot be applied to the revised plot, for example because it tests a field the new marks do not keep | `removeMarkFilter({ target })` (in `use`), then the call again |
| `selection-not-kept` | A selection made with `selectMarks` no longer matches marks of the revised plot | `removeMarkSelection({ selection })` (in `use`) or `editMarkSelection`, then the call again |
| `statistic-not-kept` | Settings stated on the plot's statistic, such as a bandwidth, do not fit the revised plot | The call without them, then `editPlot` (in `use`) to state them again |
| `regression-not-kept` | A regression was fitted to the plot's points, and the revised plot is not a point mark with two quantitative positions, such as a line or bar plot or a scatter with a category on x. Also raised by `encodeX`, `encodeY`, and `removeEncoding` on such points | `removeRegression({ target })` (in `use`) with the id of the points in `target`, then the call again |
| `regression-group-not-kept` | A regression that takes its grouping from its points cannot be fitted to their new series: a group has too few rows, or color and shape name different fields (`candidates` lists them) | `editRegression({ target, groupBy: false })` (in `use`) or a `groupBy` field, then the call again |

Encodings, selections, and axes:

| `reason` | The call was rejected because | Next call |
| --- | --- | --- |
| `encoded-property` | A constant was set on a property that a field encoding drives | The action in `use` |
| `no-series` | A plot kind without a series, such as a gradient plot, was asked to split its marks by another field | A kind that has a series, or the plot's own category |
| `split-unavailable` | A summarized plot cannot be split by that field; the message says why | A field the kind can split by, or another kind |
| `selection-grain` | A selection names a field the drawn marks do not keep, because each mark stands for several rows; `candidates` lists the fields they do keep | Select by one of `candidates`, or filter the data instead of the marks |
| `channel` | `orderCategories` named a channel that has no categories; `candidates` lists the channel that does | Omit `channel`, or use one of `candidates` |
| `discrete-axis` | A tick `count` was requested on a category axis | `values` on that axis, or `count` on the other axis |
| `outside-domain` | A reference value lies beyond a fixed scale domain | A value inside the domain, or the action in `use` (`editScale({ id, domain })`) first |

Compositions and facets:

| `reason` | The call was rejected because | Next call |
| --- | --- | --- |
| `composition` | No view of a composition accepts the call; the message carries each view's own reason and `candidates` lists the view ids. When every view refuses for the same reason, that reason is reported instead | A call one view accepts, or `target: { childPath: [...] }` to name the view |
| `facet-header-space` | Facet header text is larger than the space above each panel holds, such as `headers: { fontSize: 24 }` over 240 by 200 panels | Smaller header text |

Layout. On a Canvas made with `createCanvas()` or `createCanvas({ width,
height })`, a title, legend, axis label, or tick that needs more room is not an
error: the plot gives up space and the Canvas grows when that is not enough
(see [Layout on a fixed Canvas](./editing-charts.md#layout-on-a-fixed-canvas)).
The first four reasons below are raised when the author asked for an exact
layout:

| `reason` | The call was rejected because | Next call |
| --- | --- | --- |
| `guide-space` | `layout: "strict"`: the chart title needs more margin on its edge than the Canvas has | A larger `margin`, or `editCanvas({ layout: "auto" })` |
| `canvas-overflow` | `layout: "strict"`: an axis or legend extends past the authored margin. Any layout: `editLegendLayout({ at })` places the legend group outside the Canvas | A larger `margin` or Canvas, the default layout, or an anchor inside the Canvas |
| `guide-collision` | `layout: "strict"`: two guides overlap on one edge, such as an axis title on its own labels or a legend on an axis | A larger `margin`, another `offset`, or the default layout |
| `label-overlap` | `layout: "strict"` or an exact `plot: { width, height }`: axis labels overlap each other | Fewer or shorter labels, `labels: { overlap: "allow" }` at creation, or the default layout |
| `layout-unsatisfied` | `responsive.minPlotSize` asks for a larger plot than the Canvas can give | A smaller `minPlotSize`, or a larger Canvas |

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
- **A guide needs more room:** on the default layout this is not a failure.
  The plot gives up space, long titles and legends wrap, crowded axis labels
  turn and thin, and the Canvas grows when needed; the size you asked for stays
  in `program.materializationConfigs.canvas.requestedSize`. Only
  `createCanvas({ layout: "strict" })` rejects the call (`guide-space`,
  `canvas-overflow`, `guide-collision`, `label-overlap`); there, increase the
  margin or return to the default layout. CSS overflow does not fix graphic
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
