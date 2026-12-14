// Failures the library still has, found by the generated append-only property
// test (test/contracts/append-only-properties.test.js). Each entry names what
// it is, the shape of the failure it tolerates (sessions.js matchesKnown), and
// the shortest sequence that shows it (`repro`: a base, the Canvas it starts
// on, and `[request key, options]` steps; see pool.js makeStep). A tolerated
// failure stops checking what it is about for the rest of that sequence. The
// test fails when a repro passes, so an entry is removed together with its fix.

export const KNOWN_FAILURES = Object.freeze([
  {
    finding: "EDIT-twin-axis",
    description: "labels edited on a removed axis are drawn as five counted ticks; a plot rebuild draws the axis's own ticks again",
    match: { invariant: "door-differs", key: "encodeColor.field", after: ["editXAxisLabels", "editYAxisLabels"] },
    repro: {
      base: "cars-histogram",
      steps: [["removeXAxis", {}], ["editXAxisLabels", { color: "#7c3aed" }], ["encodeColor.field", { field: "cylinders" }]]
    }
  },
  {
    finding: "gradient-legend-outside-canvas",
    description: "a gradient plot draws its density legend past the right edge of the default Canvas",
    match: { invariant: "layout", property: "outside-canvas", base: "cars-gradient" },
    repro: { base: "cars-gradient", steps: [] }
  },
  {
    finding: "fixed-layout-outside-canvas",
    description: "a treemap or graph layout keeps its own extent on a smaller Canvas and is drawn past its edges",
    match: { invariant: "layout", property: "outside-canvas", base: ["gapminder-treemap", "cars-graph"] },
    repro: { base: "gapminder-treemap", steps: [["editCanvas.size", { width: 360, height: 260 }]] }
  },
  {
    finding: "facet-refusal-untyped",
    description: "facet refuses a graph or calendar plot with an untyped action-failed error",
    match: { invariant: "untyped-error", key: "facet", kind: ["graph", "calendar"] },
    repro: { base: "cars-graph", steps: [["facet", { field: "cylinders" }]] }
  },
  {
    finding: "layer-refusal-untyped",
    description: "createLayerPlot refuses a layer it cannot draw with the plot (polar under Cartesian, another measured field, no category axis) with an untyped action-failed error",
    match: { invariant: "untyped-error", key: "createLayerPlot" },
    repro: { base: "gapminder-pie", steps: [["createLayerPlot", { id: "second", source: "main", plot: { action: "createLinePlot" } }]] }
  },
  {
    finding: "adjacent-plot-crash",
    description: "createAdjacentPlot beside a pyramid or table plot throws a TypeError (reading 'group') as action-failed",
    match: { invariant: "untyped-error", key: "createAdjacentPlot", kind: ["pyramid", "table"] },
    repro: { base: "funnel-pyramid", steps: [["createAdjacentPlot", { id: "side", source: "main", position: "right",
      plot: { action: "createBarPlot", options: { x: "channel", y: { field: "value", aggregate: "mean" } } } }]] }
  },
  {
    finding: "composite-filter-refusal-untyped",
    description: "filterMarks on a gradient plot refuses with an untyped action-failed error (its message names filterData, but no `use`)",
    match: { invariant: "untyped-error", key: "family.filterMarks", kind: "gradient" },
    repro: { base: "cars-gradient", steps: [["family.filterMarks", { field: "cylinders", op: "oneOf", values: ["8 cyl", "6 cyl"] }]] }
  },
  {
    finding: "strict-composition-margins-untyped",
    description: "editCanvas({ layout: \"strict\" }) on a small composed Canvas fails with the untyped \"Canvas horizontal margins must be smaller than width\"",
    match: { invariant: "untyped-error", key: "editCanvas.layout" },
    repro: { base: "gapminder-pie", canvas: "tall", steps: [
      ["createAdjacentPlot", { id: "side", source: "main", position: "right", plot: { action: "createBarPlot", options: { x: "year", y: { field: "fertility", aggregate: "mean" } } } }],
      ["editCanvas.size", { width: 360, height: 260 }],
      ["editCanvas.layout", { layout: "strict" }],
      ["editCanvas.layout", { layout: "auto" }],
      ["editCanvas.layout", { layout: "strict" }]
    ] }
  },
  {
    finding: "layered-switch-scale-untyped",
    description: "switchMark of a plot drawn with a second mark fails with the untyped \"Scale \\\"y\\\" already exists with a different definition\"",
    match: { invariant: "untyped-error", key: "switchMark", after: "createLayerPlot" },
    repro: { base: "sales-bar", canvas: "wide", steps: [
      ["createLayerPlot", { id: "second", source: "main", plot: { action: "createDotPlot" } }],
      ["switchMark", { target: "main", to: "violin", orientation: "vertical" }]
    ] }
  },
  {
    finding: "layered-filter-domain",
    description: "filterMarks on an ordered plot drawn with a second mark is refused: a category the filter removes is \"outside the discrete domain\"",
    match: { invariant: "refused", property: "invalid-value", key: "filterMarks", after: "createLayerPlot" },
    repro: { base: "unicode-bar", canvas: "tall", steps: [
      ["orderCategories", { direction: "descending" }],
      ["createLayerPlot", { id: "second", source: "main", plot: { action: "createDotPlot" } }],
      ["filterMarks", { target: "main", field: "group", op: "oneOf", values: ["그룹 0", "그룹 2"] }]
    ] }
  },
  {
    finding: "composed-resize-alignment-untyped",
    description: "resizing a faceted plot with an adjacent plot fails with the untyped \"Plot alignment requires equal cross-axis plot sizes after normalization\"",
    match: { invariant: "untyped-error", key: "editCanvas.size", after: "createAdjacentPlot" },
    repro: { base: "cars-gradient", canvas: "small", steps: [
      ["facet", { field: "cylinders" }],
      ["editCanvas.size", { width: 900, height: 360 }],
      ["createAdjacentPlot", { id: "side", source: "main", position: "bottom", plot: { action: "createBarPlot", options: { x: "cylinders", y: { field: "mpg", aggregate: "mean" } } } }],
      ["editCanvas.size", { width: 360, height: 260 }]
    ] }
  },
  {
    finding: "gradient-center-off-does-not-load",
    description: "a gradient plot saved after editGradientPlot({ center: false }) does not load: \"Unknown mark \\\"mainCenter\\\" referenced by markConfig \\\"main\\\"\"",
    match: { invariant: "replay", property: "load", base: "cars-gradient" },
    repro: { base: "cars-gradient", steps: [["family.edit", 0]] }
  },
  {
    finding: "graph-filter-draws-nothing",
    description: "filterMarks on a graph plot by a node attribute draws no node at all",
    match: { property: "mark-empty", base: "cars-graph" },
    repro: { base: "cars-graph", steps: [["family.filterMarks", { field: "origin", op: "oneOf", values: ["USA"] }]] }
  },
  {
    finding: "strict-door-differs",
    description: "on a layout: \"strict\" Canvas encodeColor draws a box plot's colour where editPlot({ color }) for the same field is refused for legend room",
    match: { invariant: "door-differs", key: "encodeColor.field", after: "editCanvas.layout" },
    repro: { base: "cars-box", canvas: "tall", steps: [
      ["editCanvas.layout", { layout: "strict" }],
      ["encodeColor.field", { field: "origin" }]
    ] }
  },
  {
    finding: "mark-labels-no-target",
    description: "createMarkLabels has no `target`: on a chart with a second mark it cannot name the plot (typed invalid-option)",
    match: { invariant: "refused", property: "invalid-option", key: ["createMarkLabels", "removeMarkLabels"] },
    repro: { base: "cars-scatter", steps: [
      ["createLayerPlot", { id: "second", source: "main", plot: { action: "createLinePlot" } }],
      ["createMarkLabels", { target: "main" }]
    ] }
  }
]);
