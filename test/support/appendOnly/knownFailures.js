// Failures the library still has, found by the generated append-only property
// test (test/contracts/append-only-properties.test.js). Each entry names what
// it is, the shape of the failure it tolerates (sessions.js matchesKnown), and
// the shortest sequence that shows it (`repro`: a base, the Canvas it starts
// on, and `[request key, options]` steps; see pool.js makeStep). A tolerated
// failure stops checking what it is about for the rest of that sequence. The
// test fails when a repro passes, so an entry is removed together with its fix.

export const KNOWN_FAILURES = Object.freeze([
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
  }
]);
