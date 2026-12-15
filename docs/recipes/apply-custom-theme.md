---
layout: default
title: Apply, override, and remove a theme
---

# Apply, override, and remove a theme

Apply reusable defaults, preserve an intentional local override, and remove the active theme.

{% include chart-example.html id="apply-custom-theme" lead=true %}

## Prerequisites

Use the [Getting Started browser module setup](../getting-started.md), install the full
`ggaction` entry, and provide `<canvas id="chart"></canvas>`. This complete example
includes its data and imports.

Decision sequence: scatterplot → theme and mark-style editing.

## Complete program

<!-- workflow-program:start -->

```javascript
import { chart, hconcat, render } from "ggaction";

export function createCustomThemeWorkflow() {
  const base = chart()
    .createCanvas({ width: 360, height: 280, margin: 60 })
    .createData({ values: [{ x: 1, y: 2 }, { x: 3, y: 4 }] })
    .createScatterPlot({ id: "points", x: "x", y: "y" });
  const themed = base.applyTheme({ theme: { base: "light", tokens: {
    background: "#f5f3ff", mark: "#7c3aed", axis: "#5b21b6"
  } } });
  const overridden = themed.editPointMark({ target: "points", fill: "#ea580c" });
  const restored = overridden.removeTheme();
  return hconcat({ programs: [
    themed.createTitle({ text: "Custom theme" }),
    overridden.createTitle({ text: "Orange override" }),
    restored.createTitle({ text: "Theme removed" })
  ], gap: 16 });
}

const program = createCustomThemeWorkflow();
render(program, document.querySelector("#chart").getContext("2d"));
```

This program is copied from its example as written, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- workflow-program:end -->

## Expected result

The first panel uses a lavender background and purple default marks. The second changes those marks to orange. The third restores baseline theme defaults while retaining the explicit orange fill.

## Boundaries and failure behavior

Theme defaults and explicit mark properties have separate precedence. Removing a theme does not undo the user's local override. On a composition, choose the documented `scope` deliberately; this example themes independent child programs before composition. Unknown token names fail without changing the input.

Graph, tree, treemap, partition, and flow plots also follow theme defaults for their bodies, links, and labels. Flow ribbons use the muted text color token; flow nodes use the mark color token. Explicit role styles and per-item overrides stay in place. Removing the final theme restores each plot family's defaults, while the stored layout and item identities remain unchanged. Changing typography also refreshes flow links and nodes with disabled labels when their paint changes.

Axes, grids, and legends also return to their native family colors when the last theme is removed. An explicitly chosen color stays in place even when it equals a default. Nested compositions preserve each child's resolved styles; the parent does not recolor those snapshots a second time. Updating a stroke legend's sample fill keeps its field-driven stroke and existing geometry.

Use `axisStrokeWidth`, `tickStrokeWidth`, `tickSize`, and `gridStrokeWidth` for guide defaults in CSS pixels. These tokens accept finite nonnegative numbers, including zero. Explicit guide options stay in place. Removing a token restores that guide family's native default. The chart keeps its declared Canvas size and margins; a guide that no longer fits causes the change to fail atomically.

Optional `fontSize` and `fontWeight` tokens set text defaults across marks, labels, guides, titles, and facet headers. Axis-specific size tokens override the global size. Authored role styles and named highlights keep priority, including an explicit numeric zero where the original style option accepts it. Removing or replacing a theme restores the native role defaults for omitted tokens. If an exact font profile is active, prepare the required font and measurements before changing typography; missing preparation rejects the whole change.

Use `axisLabelGap` and `axisTitleGap` for the existing axis offsets. Automatic Cartesian titles still adjust their preferred gap to fit labels and the Canvas. Explicit offsets, including zero and label-relative gaps, take priority. `legendItemGap` sets the spacing of item and sampled legends and must be positive; continuous gradient bars keep their existing geometry.

Optional `palette: ["red", "blue"]` changes automatic categorical color and stroke ranges. Explicit ranges and continuous scales keep their settings. `patternPalette` accepts pattern paint objects and cycles them by the typed category domain for filled marks and categorical legend symbols. For example, use `[{ type: "pattern", style: "diagonal" }, { type: "pattern", style: "dots" }]`. Existing pattern origins, alpha and clipping apply; named highlights remain on top.

Read [appearance provenance](../inspection.md#appearance-provenance) to see which theme, option or selection supplied a resolved value.

## Related

[Authoring conventions](../concepts/authoring-conventions.md) · [Data policies](../api/data/policies.md) ·
[Complete action reference](../reference/actions.md)

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
