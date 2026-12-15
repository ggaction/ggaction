---
layout: default
title: Migrating to 0.0.30
---

# Migrating to 0.0.30

This page lists the calls that behave differently in 0.0.30 than in 0.0.29,
and what to write to keep the earlier result. Each row was run against both
releases. Calls that 0.0.29 refused and 0.0.30 draws need no change; they are
listed at the end so that code which caught those refusals can be simplified.

## Calls whose result changes

| Area | 0.0.29 | 0.0.30 | To keep the 0.0.29 result |
| --- | --- | --- | --- |
| Rotation units (breaking) | `editXAxisLabels({ rotation: 45 })` stored `45` as radians | Refused with `reason: "rotation-unit"`: a bare number is radians, and one larger than a full turn is an error | `editXAxisLabels({ rotation: { value: 45, unit: "degrees" } })` (`"deg"` and `"rad"` are accepted too) |
| Canvas size of a facet, grid, or repeat | `createCanvas({ width: 300, height: 200 })` then `facet({ field })` with two values drew a 616×200 figure: each cell was 300×200 | The same calls draw a 300×200 figure: the Canvas size is the whole figure | `editCanvas({ width: 300, height: 200, target: { childPath: [], facetSource: true } })` after `facet` sizes each cell again (616×200) |
| A call without `target` after labels | `createMarkLabels().encodeColor({ value: "#dc2626" })` colored the labels | It colors the bars the labels describe | `createMarkLabels().editTextMark({ fill: "#dc2626" })`, or name the labels as `target` |
| Removing without `target` | `removeMark()` with two plots removed the plot made last | Refused with `reason: "ambiguous-target"` and both ids in `candidates` | `removeMark({ target: "b" })` |
| Field type of an appearance channel | `encodeColor({ field: "units" })` on points read a number field as nominal | It is quantitative, with a gradient legend | `encodeColor({ field: "units", fieldType: "nominal" })` |
| Box plot guides | `createBoxPlot({ x, y })` drew no axes, grid, or legend | It draws them, like every other create action | `createBoxPlot({ x, y, guides: false })` |
| A regression after its points change | `createRegression()` without `x` and `y` stayed on the field it was fitted to | It follows the points: `encodeY({ field: "sales" })` fits the line to `sales` | `createRegression({ sourceBinding: "fixed" })` |
| Mark label numbers | A mean of 1, 2, 2 was labelled `1.6666666666666667` | It is labelled `1.667` (four significant digits when the number is long) | `createMarkLabels({ format: ".6f" })` gives `1.666667`; any `format` is used as written |
| Error codes | A failure inside a built-in action without its own type had `code: "action-failed"` | Every refusal of a built-in action has a specific `code` and a `reason` listed in [Errors and Recovery](./errors-and-recovery.md); only extension actions keep `action-failed` | Read `getErrorDetails(error).reason` instead of testing for `action-failed` |
| `describeAction` | It answered `supported` for `editTitle` on a chart with no title, a call that then failed | It runs the call on the immutable program and answers `supported` only for a call that ran | `describeAction(program, { action, options, execute: false })` runs the static checks alone and answers `unverified` |

## Calls that used to be refused and now draw

Code that caught these refusals can drop the `try`. Where the old refusal is
still wanted, the last column says how to ask for it.

| 0.0.29 refused | 0.0.30 | To be refused as before |
| --- | --- | --- |
| A guide that does not fit the margins, such as a long `editTitle` on a 200×150 Canvas (`requires more top-margin space`) | The plot gives up room and the Canvas grows when that is not enough (300×225) | `createCanvas({ ..., layout: "strict" })` |
| A Canvas smaller than its default margins, such as `createCanvas({ width: 120, height: 90 })` | The Canvas grows to hold its guides (152×137) | `layout: "strict"` keeps the exact size and refuses |
| A row with a missing mapped value (`Field "sales" must contain a finite number`) | The row is left out, and `inspectProgram` reports `missing-skipped` with the count | `createScatterPlot({ ..., missing: "error" })` |
| A second `filterMarks` without `mode` | A filter on the same field replaces the condition; a filter on another field is added | `mode: "compose"` (or `"replace"`) states either reading outright |
| A constant after a field encoding, such as `editPointMark({ fill })` after `color` | The constant replaces the encoding and its legend | Not available: the later call wins |
| A second `createTitle` (or `createLegend`, `createAxes`, `createGrid`) | It revises the guide that is there | Not available: the later call wins |
| A number field on a bar's category position, such as `createBarPlot({ x: "year", y: { field, aggregate: "sum" } })` | One bar per value | Not needed |
| A violin colored by a second field (`color must encode its category or split field`) | One violin per category and color value, side by side | `split: { field }` draws half violins |
| A second chained `reviseData({ values })` (`Source dataset id must contain only letters, numbers, _ or -`) | Revisions are named `sales`, `sales2`, `sales3` and the marks follow the newest | Not needed |

The full list of changes is in the
[changelog](https://github.com/ggaction/ggaction/blob/main/CHANGELOG.md). For
the rules an appended call follows now, see
[Editing a Chart](./editing-charts.md).
