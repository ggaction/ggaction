// Failures the library still has, found by the generated append-only property
// test (test/contracts/append-only-properties.test.js). Each entry names what
// it is, the shape of the failure it tolerates (sessions.js matchesKnown), and
// the shortest sequence that shows it (`repro`: a base, the Canvas it starts
// on, and `[request key, options]` steps; see pool.js makeStep). A tolerated
// failure stops checking what it is about for the rest of that sequence. The
// test fails when a repro passes, so an entry is removed together with its fix.

// Seeds on which a run once found a failure that was not yet recorded. The
// default run and the daily CI run always include them, so a failure found
// once on any seed is checked by every later run, not only on the day its seed
// came round. A seed stays after its failure is fixed: it then guards the fix.
// `steps` is the sequence length the failure was found with (a seed generates
// a different sequence for another length).
export const FOUND_SEEDS = Object.freeze([
  { seed: 301, steps: 12 }, { seed: 326, steps: 12 }, { seed: 333, steps: 12 }, { seed: 354, steps: 12 },
  { seed: 240663, steps: 8 }, { seed: 240780, steps: 8 }, { seed: 240834, steps: 8 },
  { seed: 240938, steps: 8 }, { seed: 241107, steps: 8 }, { seed: 241112, steps: 8 }
].map(Object.freeze));

export const KNOWN_FAILURES = Object.freeze([
  {
    finding: "fixed-layout-outside-canvas",
    description: "on a strict Canvas a treemap or graph layout keeps its own extent on a smaller Canvas and is drawn past its edges (reported as a drawn-outside finding; the default Canvas makes the room)",
    match: { invariant: "layout", property: "outside-canvas", base: ["gapminder-treemap", "cars-graph"] },
    repro: { base: "gapminder-treemap", canvas: "wide", steps: [["editCanvas.layout", { layout: "strict" }], ["editCanvas.size", { width: 360, height: 260 }]] }
  },
  {
    finding: "strict-composition-margins-untyped",
    description: "editCanvas({ layout: \"strict\" }) on a small composed Canvas is refused (\"Canvas horizontal margins must be smaller than width\") where the figure could be drawn",
    match: { invariant: "refused", property: "bad-value", key: "editCanvas.layout" },
    repro: { base: "gapminder-pie", canvas: "tall", steps: [
      ["createAdjacentPlot", { id: "side", source: "main", position: "right", plot: { action: "createBarPlot", options: { x: "year", y: { field: "fertility", aggregate: "mean" } } } }],
      ["editCanvas.size", { width: 360, height: 260 }],
      ["editCanvas.layout", { layout: "strict" }],
      ["editCanvas.layout", { layout: "auto" }],
      ["editCanvas.layout", { layout: "strict" }]
    ] }
  },
  {
    finding: "composed-resize-alignment-untyped",
    description: "resizing (or revising the value of) a faceted plot with an adjacent plot is refused (\"Plot alignment requires equal cross-axis plot sizes after normalization\") where the figure could be resized",
    match: { invariant: "refused", property: "unsupported-request", key: ["editCanvas.size", "editPlot.value"], after: "createAdjacentPlot" },
    repro: { base: "cars-gradient", canvas: "small", steps: [
      ["facet", { field: "cylinders" }],
      ["editCanvas.size", { width: 900, height: 360 }],
      ["createAdjacentPlot", { id: "side", source: "main", position: "bottom", plot: { action: "createBarPlot", options: { x: "cylinders", y: { field: "mpg", aggregate: "mean" } } } }],
      ["editCanvas.size", { width: 360, height: 260 }]
    ] }
  },
  {
    finding: "composed-canvas-shrinks-on-revision",
    description: "revising a plot that has an adjacent plot draws the composed figure smaller than the Canvas size asked for (900x360 drawn 877x330)",
    match: { invariant: "decision-lost", property: "probe:canvas", key: "editPlot.colorOff", after: "createAdjacentPlot" },
    repro: { base: "cars-scatter", canvas: "small", steps: [
      ["createAdjacentPlot", { id: "side", source: "main", position: "bottom", plot: { action: "createBarPlot", options: { x: "origin", y: { field: "mpg", aggregate: "mean" } } } }],
      ["editCanvas.size", { width: 900, height: 360 }],
      ["editPlot.colorOff", { color: false }]
    ] }
  },
  {
    finding: "facet-header-legend-overlap",
    description: "faceting a pie plot whose legend stands on top draws the legend over the facet headers",
    match: { invariant: "layout", property: "guide-overlap", key: "facet", base: "gapminder-pie" },
    repro: { base: "gapminder-pie", steps: [["editLegend", { position: "top" }], ["facet", { field: "year" }]] }
  },
  {
    finding: "appended-legend-stack-order",
    description: "a side legend an appended encoding brings is stacked after the legends already drawn, where editPlot, which rebuilds the plot, stacks the legends in the order the plot creates them",
    match: { invariant: "door-differs", property: "encodeColor/editPlot", key: ["encodeColor.measure", "encodeColor.field"] },
    repro: { base: "styles-scatter", steps: [
      ["encodeShape.field", { field: "group" }],
      ["encodeColor.measure", { field: "x", fieldType: "quantitative" }]
    ] }
  },
  {
    finding: "layered-plot-turn-shared-scale",
    description: "turning a plot that has a second plot layered on it is refused (shared-scale: the layer reads the scales the turn would leave) where the layer could turn with it; the refusal names removeMark for the layer, after which the turn runs (seeds 301, 240780)",
    match: { invariant: "refused", property: "shared-scale", key: "editPlot.orientation", after: "createLayerPlot" },
    repro: { base: "sales-bar", steps: [
      ["createLayerPlot", { id: "second", source: "main", plot: { action: "createDotPlot" } }],
      ["editPlot.orientation", { target: "main", orientation: "horizontal" }]
    ] }
  },
  {
    finding: "layer-over-filtered-plot",
    description: "a layer on a plot whose mark filter shapes the frame they share (its categories, its bins) is refused, because the layer reads the rows the filter leaves out; the refusal names removeMarkFilter, after which the layer is drawn (seeds 354, 240663)",
    match: { invariant: "refused", property: "unsupported-request", key: "createLayerPlot", after: "filterMarks" },
    repro: { base: "cars-dot", canvas: "small", steps: [
      ["filterMarks", { field: "cylinders", op: "oneOf", values: ["4 cyl", "6 cyl"] }],
      ["editPlot.category", { category: "cylinders" }],
      ["createLayerPlot", { id: "second", source: "main", plot: { action: "createLinePlot" } }]
    ] }
  },
  {
    finding: "layer-over-filtered-plot-widens-frame",
    description: "a layer drawn from a plot with a mark filter reads the rows the filter leaves out; where the request draws, the frame the two share shows every category again, so the filtered plot's categories are no longer the only ones on its axis (the layer does not take its source's mark filter)",
    match: { invariant: "decision-lost", property: "order", key: "createLayerPlot", after: "filterMarks" },
    repro: { base: "gapminder-pie", canvas: "tall", steps: [
      ["switchMark", { to: "strip", orientation: "vertical" }],
      ["orderCategories", { values: ["Sub-Saharan Africa", "South Asia", "East Asia & Pacific", "America", "Europe & Central Asia", "Middle East & North Africa"] }],
      ["filterMarks", { field: "region", op: "oneOf", values: ["America", "East Asia & Pacific", "Sub-Saharan Africa"] }],
      ["createLayerPlot", { id: "second", source: "main", plot: { action: "createDotPlot" } }]
    ] }
  },
  {
    finding: "layer-over-faceted-histogram",
    description: "a layer on a faceted histogram is refused: the layer's positions would need the one bin definition every facet cell shares, and the refusal names no next step",
    match: { invariant: "refused", property: "unsupported-request", key: "createLayerPlot", after: "facet", base: "cars-histogram" },
    repro: { base: "cars-histogram", canvas: "small", steps: [
      ["facet", { field: "cylinders" }],
      ["createLayerPlot", { id: "second", source: "main", plot: { action: "createLinePlot" } }]
    ] }
  }
]);
