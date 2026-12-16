---
layout: default
title: Category Ordering
---

# Category Ordering

{% include chart-example.html id="ordered-category-bar" lead=true %}

Use `orderCategories` when a nominal or ordinal x/y/theta position should follow an
explicit list or a data-derived order. With no `values` and no `by` it orders
by the measure the plot already draws. The assignment changes the resolved
position domain, mark geometry, axis labels, and final selection-item order
together. It never reorders source rows.

## `orderCategories(options)`

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup. It refers to `target: "bars"`.

<!-- snippet-context:end -->

```javascript
const ordered = program.orderCategories({
  target: "bars",
  channel: "x",
  by: { field: "value", aggregate: "sum" },
  direction: "descending"
});
```

`target` defaults to the current compatible mark, then the unique compatible
mark. `channel` accepts categorical Cartesian `"x"`/`"y"` and Polar `"theta"` on Arc, Point, or Line marks.
It may be omitted when the mark has one categorical position; a mark with two,
such as a heatmap, lists them and asks for one.

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
// The same order as the call above: tallest bar first.
const tallestFirst = program.orderCategories({ direction: "descending" });
```

On a summarized dot plot, `by: "count"` counts the input observations in each
category. A field in the generated summary orders the displayed values.
For other fields, the ordering uses the source rows. This lets a chart
show means and remain sorted by totals when switching between bars and points.

Choose at most one ordering mode:

| Mode | Value | Result |
| --- | --- | --- |
| Own measure | neither `values` nor `by`, or `by: "value"` | The summary the plot draws for each category: the aggregate on the opposite position (`sum`, `mean`, `median`, `min`, `max`, or `count`), or the sector weight of a pie |
| Explicit | `values: readonly (string | number | boolean)[]` | Listed categories first; omitted observed categories appended in first-appearance order |
| Category | `by: "category"` | Numeric, boolean, or code-point lexical category order |
| Frequency | `by: "count"` | Row count per category |
| Summary | `by: { field, aggregate }` | `sum`, `mean`, `median`, `min`, or `max` of a finite quantitative field per category; `aggregate: "count"` is the row count, as `by: "count"` |

Computed modes accept `direction: "ascending" | "descending"`; the default is
`"ascending"`. Ties preserve the categories' source first-appearance order.
Category sorting requires one consistent primitive type. An explicit list must
be non-empty and unique, and every listed value must occur in the target data.

The own-measure mode needs a plot that draws one summary for each category. A
mark that draws every row, such as a scatter plot over categories, is rejected
with `optionPath: "by"`; the message names the field to summarize and
`candidates` lists the aggregates. `values` and `by` together are rejected.

The normalized ordering intent is stored on the target encoding. This means a
later facet replay can apply one shared order or recompute an independent order
from each cell's data. Marks that share the ordered scale must read the same
field from the same dataset. An explicit scale domain says which categories
the scale holds and the order assignment says their order: ordering a scale
with an explicit domain sorts that domain's categories, and a list given
later through `editScale({ domain })` states its own order and replaces the
assignment.

## `removeCategoryOrder({ target?, channel })`

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `ordered` from that setup. It refers to `target: "bars"`.

<!-- snippet-context:end -->

```javascript
const automatic = ordered.removeCategoryOrder({
  target: "bars",
  channel: "x"
});
```

Removal deletes the stored order assignment and restores the automatic
first-appearance domain. The mark and existing connected axis are updated in
place; the dataset, semantic scale definition, mark ID, and guide identity are
preserved. When the mark has no order assignment the program is returned
unchanged.

## Polar categories and legend order

On an existing weighted Pie, these calls put category C first without changing
its weight or color (fragment; `pie` must already encode categories A, B, and C):

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `pie` from that setup.

<!-- snippet-context:end -->

```javascript
const ordered = pie.orderCategories({ channel: "theta", values: ["C", "A"] });
const linked = ordered.editLegend({ order: { channel: "theta" } });
const resetLegend = linked.editLegend({ order: "scale" });
```

The first call leaves the legend in its appearance-scale order. The second links
the legend to the target's theta domain. Resetting the legend leaves sector
positions unchanged. Ordering theta does not assign path vertex or drawing order.

An active mark filter preserves an explicit category order and applies it only to
categories that remain visible. Clearing the filter restores the authored order.
A list orders the categories of the field, so it may name a category the filter
hides now; only a value no row of the plot has is rejected. An order that follows
the plot's own measure works the same with or without a filter.

## Related

[Bar positions](./ordinal-bars.md) · [Position scales](../scales/position.md) ·
[Facets](../../recipes/facet.md) · [Selection and highlighting](../appearance/selection-and-highlighting.md)
