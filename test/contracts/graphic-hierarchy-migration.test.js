import assert from "node:assert/strict";
import test from "node:test";

import { PUBLIC_CHARTS } from "../../examples/registry.js";
import {
  findGraphicParent,
  walkGraphicDrawOrder
} from "../../src/grammar/schemas/graphicTree.js";
import {
  loadCars,
  loadFashionTsne,
  loadGapminder,
  loadImdbSelected,
  loadJobs,
  loadNightingaleRose
} from "../support/data.js";

const LOADERS = Object.freeze({
  cars: loadCars,
  fashionTsne: loadFashionTsne,
  gapminder: loadGapminder,
  jobs: loadJobs,
  nightingaleRose: loadNightingaleRose,
  imdbSelected: loadImdbSelected
});

const EXPECTED_DRAW_ORDER = Object.freeze({
  "marginal": [],
  "bullet": ["canvas", "ranges", "measure", "target", "measure-label", "chartTitle"],
  "streamgraph": ["canvas", "stream"],
  "trail": ["canvas", "trail"],
  "trail-constant-width": ["canvas", "trail"],
  "table": ["canvas", "plot-main", "table"],
  "geographic-fields": ["canvas", "geo-shape", "geo-line", "geo-point"],
  "geographic-annotations": ["canvas", "geo-shape", "geo-line", "geo-point", "west-label", "central-label", "east-label"],
  "waterfall": ["canvas","waterfall"],
  "waterfall-labels": ["canvas","waterfall"],
  "waterfall-no-connectors": ["canvas","waterfall"],
  "ohlc": ["canvas","ohlc"],
  "ohlc-labels": ["canvas","ohlc"],
  "ohlc-no-doji": ["canvas","ohlc"],
  "pyramid": ["canvas","pyramid"],
  "pyramid-area": ["canvas","pyramid"],
  "pyramid-up": ["canvas","pyramid"],
  "pyramid-right": ["canvas","pyramid"],
  "pyramid-left": ["canvas","pyramid"],
  "pyramid-point": ["canvas","pyramid"],
  "geographic-marks": ["canvas","geo-shape","geo-line","geo-point"],
  "geographic-grid": ["canvas","graticule"],
  "nested-responsive": [],
  "responsive-guides": ["canvas", "horizontalGridLines", "barPlot", "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle", "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle"],
  "edge-routes": ["canvas", "routesPlot"],
  "calendar": ["canvas", "calendar", "chartTitle", "chartSubtitle"],
  "calendar-monday": ["canvas", "calendar", "chartTitle", "chartSubtitle"],
  "calendar-omitted": ["canvas", "calendar", "chartTitle", "chartSubtitle"],
  "contours": ["canvas", "contour", "chartTitle", "chartSubtitle"],
  "contour-bands": ["canvas", "contour", "chartTitle", "chartSubtitle"],
  "contour-holes": ["canvas", "contour", "chartTitle", "chartSubtitle"],
  "contour-histogram": ["canvas", "contour", "chartTitle", "chartSubtitle"],
  "contour-density": ["canvas", "contour", "chartTitle", "chartSubtitle"],
  "graph-plots": ["canvas", "networkPlot"],
  "graph-parallel": ["canvas", "networkPlot"],
  "graph-self-loop": ["canvas", "networkPlot"],
  "mark-shadows": ["canvas", "background", "title", "sibling", "shadowed"],
  "text-shadows": ["canvas", "labels"],
  "flow-layouts": ["canvas", "flowLinks", "flowNodes", "chartTitle", "chartSubtitle"],
  "flow-vertical": ["canvas", "flowLinks", "flowNodes", "chartTitle", "chartSubtitle"],
  "flow-cyclic": ["canvas", "flowLinks", "flowNodes", "chartTitle", "chartSubtitle"],
  "flow-cyclic-vertical": ["canvas", "flowLinks", "flowNodes", "chartTitle", "chartSubtitle"],

  "structured-paints": ["canvas", "paint"],
  "mark-outlines": ["canvas", "background", "title", "outlined"],
  "image-assets": ["canvas", "plot-main", "label", "backdrop", "image-image-clip", "image"],
  "font-assets": ["canvas", "plot-main", "chartTitle", "chartSubtitle"],
  "partition-layouts": ["canvas", "partitionPlot", "chartTitle", "chartSubtitle"],
  "partition-sunburst": ["canvas", "partitionPlot", "chartTitle", "chartSubtitle"],
  "tree-layouts": ["canvas", "treePlot", "chartTitle", "chartSubtitle"],
  "tree-horizontal": ["canvas", "treePlot", "chartTitle", "chartSubtitle"],
  "tree-radial": ["canvas", "treePlot", "chartTitle", "chartSubtitle"],
  "treemap-layouts": ["canvas", "treemapPlot", "chartTitle", "chartSubtitle"],
  "treemap-squarify": ["canvas", "treemapPlot", "chartTitle", "chartSubtitle"],
  "compound-path": ["canvas", "underlay", "shape"],
  "shared-adjacent": [],
  "linked-overlay": ["canvas","horizontalGridLines","bars","trend","xAxisLine","xAxisTicks","xAxisLabels","xAxisTitle","yAxisLine","yAxisTicks","yAxisLabels","yAxisTitle","chartTitle"],
  "linear-nice-count": ["canvas", "linePlot"],
  "linear-nearest-ticks": ["canvas", "linePlot", "yAxisLine", "yAxisTicks", "yAxisLabels"],
  "lookup-data": ["canvas", "horizontalGridLines", "barPlot", "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle", "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle"],
  "bootstrap-mean-ci": ["canvas", "areaPlot", "meanLine"],
  "continuous-area-color": ["canvas", "areaPlot"],
  "named-shapes": ["canvas", "scatterPlot", "labels"],
  "combined-legends": [],
  "legend-layout": ["canvas", "scatterPlot", "sizeLegendSymbols", "sizeLegendLabels", "colorGradientBackground", "colorGradientStrips", "colorGradientTicks", "colorGradientLabels", "colorGradientTitle"],
  "legend-recipe-opacity": ["canvas", "scatterPlot", "colorLegendSymbolLines", "colorLegendSymbolPoints", "colorLegendLabels"],
  "legend-content-spacing": ["canvas", "scatterPlot", "sizeLegendSymbols", "sizeLegendLabels", "sizeLegendTitle"],
  "axis-owners": [
    "canvas", "horizontalGridLines", "scatterPlot", "xAxisLine", "xAxisTitle",
    "axis_quantity__Line", "axis_quantity__Ticks", "axis_quantity__Labels", "axis_quantity__Title"
  ],
  "bar-compositing": ["canvas", "barPlot"],
  "plot-guide-underlays": ["canvas", "horizontalGridLines", "plotBorder", "xAxisLine", "barPlot"],
  "legend-appearance": ["canvas", "scatterPlot", "colorLegendSymbolPoints", "colorLegendLabels"],
  "shared-facet-owner": [],
  "facet-shared-top-lane": [],
  "facet-header-rotation": [],
  "facet-field-titles": [],
  "symbol-window": ["canvas", "scatterPlot", "sizeLegendSymbols", "sizeLegendLabels"],
  "color-controls": ["canvas", "gamma1", "gamma22", "power"],
  "color-white-point": ["canvas", "d65", "d50"],
  "cars-origin-histogram-facet": [],
  "cars-weighted-rules": ["canvas", "cars", "strokeWidthLegendSymbols", "strokeWidthLegendLabels", "strokeWidthLegendTitle"],
  "facet-grid": [],
  "repeat-charts": [],
  "beeswarm-plot": [
    "canvas", "horizontalGridLines", "swarm",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle"
  ],
  "raincloud-plot": [
    "canvas", "horizontalGridLines", "distributionCloud",
    "distributionSummaryWhisker", "distributionSummaryWhiskerLowerCap",
    "distributionSummaryWhiskerUpperCap", "distributionSummary",
    "distributionSummaryMedian", "distributionPoints",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle"
  ],
  "dot-plot": ["canvas", "dot"],
  "lollipop-plot": ["canvas", "lollipopStem", "lollipop"],
  "dumbbell-plot": ["canvas", "dumbbellConnector", "dumbbellStart", "dumbbell"],
  "ecdf-plot": ["canvas", "ecdf", "ecdfLabel"],
  "color-transitions": ["canvas","horizontalGridLines","m","xAxisLine","xAxisTicks","xAxisLabels","xAxisTitle","yAxisLine","yAxisTicks","yAxisLabels","yAxisTitle","colorLegendSymbols","colorLegendLabels","colorLegendTitle"],
  "color-midpoint": ["canvas","horizontalGridLines","m","xAxisLine","xAxisTicks","xAxisLabels","xAxisTitle","yAxisLine","yAxisTicks","yAxisLabels","yAxisTitle","colorGradientStrips","colorGradientTicks","colorGradientLabels","colorGradientTitle"],
  "radial-sectors": ["canvas", "radialGridCircles", "thetaGridLines", "sectors", "thetaAxisLine", "thetaAxisTicks", "thetaAxisLabels", "thetaAxisTitle", "radialAxisLine", "radialAxisTicks", "radialAxisLabels", "radialAxisTitle", "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle"],
  "theta-legend-order": ["canvas", "pie", "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle"],
  "area-layout": ["canvas", "horizontalGridLines", "m", "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle"],
  "horizon-plot": ["canvas", "verticalGridLines", "horizon",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle"],
  "density-plot": ["canvas", "horizontalGridLines", "density",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle"],
  "pie-plot": ["canvas", "pie", "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle"],
  "temporal-input": [
    "canvas", "horizontalGridLines", "events",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "chartTitle", "chartSubtitle"
  ],
  "series-identity": [
    "canvas", "horizontalGridLines", "series",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "seriesLegendSymbols", "seriesLegendLabels", "seriesLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "cars-acceleration-violins": [
    "canvas", "horizontalGridLines", "violins",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "chartTitle", "chartSubtitle"
  ],
  "cars-binned-heatmap": [
    "canvas", "heatmap",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorGradientStrips", "colorGradientTicks", "colorGradientLabels",
    "colorGradientTitle", "chartTitle", "chartSubtitle"
  ],
  "cars-window-rank-scatterplot": [
    "canvas", "horizontalGridLines", "rankedCarsPlot",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbolPoints", "colorLegendLabels", "colorLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "cars-origin-jitter": [
    "canvas", "horizontalGridLines", "observations",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle"
  ],
  "gapminder-cluster-jitter": [
    "canvas", "verticalGridLines", "observations",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle"
  ],
  "cars-scatterplot": [
    "canvas", "horizontalGridLines", "points",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle"
  ],
  "annotated-imdb-scatterplot": [
    "canvas", "horizontalGridLines", "point", "text",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "chartTitle"
  ],
  "dark-theme-scatterplot": [
    "canvas", "horizontalGridLines", "point",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "fitted-long-labels": [
    "canvas", "scatterPlot",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "chartTitle", "chartSubtitle"
  ],
  "gapminder-life-expectancy-heatmap": [
    "canvas", "rect", "text",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorGradientStrips", "colorGradientTicks", "colorGradientLabels",
    "colorGradientTitle", "chartTitle"
  ],
  "cars-line-chart": [
    "canvas", "horizontalGridLines", "trends",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "seriesLegendSymbols", "seriesLegendLabels", "seriesLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "cars-multi-legend-layout": [
    "canvas", "horizontalGridLines", "points",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle",
    "opacityLegendSymbols", "opacityLegendLabels", "opacityLegendTitle"
  ],
  "gapminder-development-trajectories": [
    "canvas", "horizontalGridLines", "verticalGridLines",
    "trajectories",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "seriesLegendSymbols", "seriesLegendLabels", "seriesLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "gapminder-country-labels": [
    "canvas", "horizontalGridLines", "verticalGridLines",
    "countryLabels-label-leaders", "countries", "countryLabels",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "chartTitle", "chartSubtitle"
  ],
  "cars-temporal-bar-line": [
    "canvas", "horizontalGridLines", "bars", "trend",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "chartTitle", "chartSubtitle"
  ],
  "cars-polar-scatterplot": [
    "canvas", "point"
  ],
  "cars-polar-guides": [
    "canvas", "radialGridCircles", "thetaGridLines", "point",
    "thetaAxisLine", "thetaAxisTicks", "thetaAxisLabels", "thetaAxisTitle",
    "radialAxisLine", "radialAxisTicks", "radialAxisLabels", "radialAxisTitle"
  ],
  "cars-parallel-coordinates": [
    "canvas", "parallelCoordinates",
    "parallelAxisLines", "parallelAxisTicks", "parallelAxisLabels",
    "parallelAxisTitles", "seriesLegendSymbols", "seriesLegendLabels",
    "seriesLegendTitle", "chartTitle", "chartSubtitle"
  ],
  "gapminder-polar-trends": [
    "canvas", "radialGridCircles", "thetaGridLines", "line",
    "thetaAxisLine", "thetaAxisTicks", "thetaAxisLabels", "thetaAxisTitle",
    "radialAxisLine", "radialAxisTicks", "radialAxisLabels", "radialAxisTitle",
    "seriesLegendSymbols", "seriesLegendLabels", "seriesLegendTitle"
  ],
  "jobs-radar-chart": [
    "canvas", "radialGridCircles", "thetaGridLines", "line",
    "thetaAxisLine", "thetaAxisTicks", "thetaAxisLabels", "thetaAxisTitle",
    "radialAxisLine", "radialAxisTicks", "radialAxisLabels", "radialAxisTitle",
    "seriesLegendSymbols", "seriesLegendLabels", "seriesLegendTitle"
  ],
  "cars-origin-donut": [
    "canvas", "arc",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle"
  ],
  "gapminder-population-donut": [
    "canvas", "arc",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle"
  ],
  "nightingale-rose-chart": [
    "canvas", "radialGridCircles", "arc",
    "thetaAxisLine", "thetaAxisTicks", "thetaAxisLabels",
    "radialAxisLine", "radialAxisTicks", "radialAxisLabels",
    "radialAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle"
  ],
  "gapminder-radial-bars": [
    "canvas", "radialGridCircles", "arc",
    "thetaAxisLine", "thetaAxisTicks", "thetaAxisLabels", "thetaAxisTitle",
    "radialAxisLine", "radialAxisTicks", "radialAxisLabels",
    "radialAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle"
  ],
  "cars-histogram": [
    "canvas", "horizontalGridLines", "bars",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "centered-area-stream": [
    "canvas", "horizontalGridLines", "occupations",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "jobs-grouped-bar": [
    "canvas", "horizontalGridLines", "bars",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle"
  ],
  "jobs-horizontal-grouped-bar": [
    "canvas", "verticalGridLines", "bar",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "cars-regression-scatterplot": [
    "canvas", "horizontalGridLines", "pointsRegressionBands", "points",
    "pointsRegressionLines", "xAxisLine", "xAxisTicks", "xAxisLabels",
    "xAxisTitle", "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "seriesLegendSymbolLines", "seriesLegendSymbolPoints",
    "seriesLegendLabels", "seriesLegendTitle", "sizeLegendSymbols",
    "sizeLegendLabels", "sizeLegendTitle"
  ],
  "cars-density-area": [
    "canvas", "horizontalGridLines", "verticalGridLines", "densities",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "cars-error-bar": [
    "canvas", "horizontalGridLines", "point", "errorBar",
    "errorBarLowerCap", "errorBarUpperCap",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "chartTitle", "chartSubtitle"
  ],
  "cars-box-plot": [
    "canvas", "horizontalGridLines", "boxPlotWhisker",
    "boxPlotWhiskerLowerCap", "boxPlotWhiskerUpperCap", "boxPlot",
    "boxPlotMedian", "boxPlotOutliers",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "chartTitle", "chartSubtitle"
  ],
  "cars-gradient-plot": [
    "canvas", "horizontalGridLines", "gradientPlot", "gradientPlotCenter",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "gradientPlotDensityLegend", "gradientPlotDensityLegendLabels",
    "gradientPlotDensityLegendTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "gapminder-error-band": [
    "canvas", "horizontalGridLines", "errorBand", "errorBandLowerBoundary",
    "errorBandUpperBoundary", "xAxisLine", "xAxisTicks", "xAxisLabels",
    "xAxisTitle", "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "gapminder-horizon": [
    "canvas", "verticalGridLines", "area",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "chartTitle", "chartSubtitle"
  ],
  "gapminder-continuous-color-bars": [
    "canvas", "horizontalGridLines", "bar",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorGradientStrips", "colorGradientTicks", "colorGradientLabels",
    "colorGradientTitle",
    "chartTitle", "chartSubtitle"
  ],
  "gapminder-discretized-color-scales": [
    "canvas", "horizontalGridLines", "verticalGridLines", "point",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "gapminder-temporal-discrete-scales": [
    "canvas", "horizontalGridLines", "bar", "point",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "chartTitle", "chartSubtitle"
  ],
  "gapminder-transformed-scales": [
    "canvas", "horizontalGridLines", "verticalGridLines", "point",
    "xAxisLine", "xAxisTicks", "xAxisLabels",
    "xAxisTitle", "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorGradientStrips", "colorGradientTicks", "colorGradientLabels",
    "colorGradientTitle",
    "chartTitle", "chartSubtitle"
  ],
  "mark-selection-points": [
    "canvas", "horizontalGridLines", "points",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "mark-selection-bars": [
    "canvas", "horizontalGridLines", "bars",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "colorLegendSymbols", "colorLegendLabels", "colorLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "mark-selection-lines": [
    "canvas", "horizontalGridLines", "trends",
    "xAxisLine", "xAxisTicks", "xAxisLabels", "xAxisTitle",
    "yAxisLine", "yAxisTicks", "yAxisLabels", "yAxisTitle",
    "seriesLegendSymbols", "seriesLegendLabels", "seriesLegendTitle",
    "chartTitle", "chartSubtitle"
  ],
  "program-composition": [],
  "directional-tick-plot": [],
  "ordered-category-bar": [],
  "time-unit-data": [],
  "airline-passenger-moving-windows": [],
  "cars-origin-scatterplot-facet": [],
  "cross-feature-dashboard": []
});

const EXPECTED_COMPOSITION_DRAW_LENGTH = Object.freeze({
  "marginal": 11,
  "nested-responsive": 73,
  "shared-adjacent": 27,
  "combined-legends": 13,
  "program-composition": 9,
  "directional-tick-plot": 28,
  "ordered-category-bar": 43,
  "cross-feature-dashboard": 52,
  "time-unit-data": 29,
  "airline-passenger-moving-windows": 45
});

const EXPECTED_COMPOSITION_CHILDREN = Object.freeze({
  "marginal": 2,
  "nested-responsive": 2,
  "shared-adjacent": 2,
  "combined-legends": 2,
  "program-composition": 2,
  "directional-tick-plot": 3,
  "cross-feature-dashboard": 2,
  "time-unit-data": 2,
  "airline-passenger-moving-windows": 3,
  "ordered-category-bar": 3
});

function loadChartData(data) {
  if (typeof data === "string") return LOADERS[data]();
  return Object.fromEntries(Object.entries(data).map(([key, dataset]) => [
    key,
    LOADERS[dataset]()
  ]));
}

function isCanvasOwned(id) {
  return id.includes("Legend") || id.includes("Gradient") ||
    id === "chartTitle" || id === "chartSubtitle";
}

function assertTableHierarchy(program, drawOrder, expected) {
  const { objects } = program.graphicSpec;
  const table = objects.table;
  const dataset = program.semanticSpec.datasets.find(data => data.id === "observations");
  assert.deepEqual(program.graphicSpec.order, ["canvas"]);
  assert.equal(objects.canvas.type, "canvas");
  assert.deepEqual(objects.canvas.children, ["plot-main"]);
  assert.deepEqual(objects["plot-main"].children, ["table"]);
  assert.equal(findGraphicParent(program.graphicSpec, "canvas"), undefined);
  assert.equal(findGraphicParent(program.graphicSpec, "plot-main").id, "canvas");
  assert.equal(findGraphicParent(program.graphicSpec, "table").id, "plot-main");
  assert.equal(table.type, "collection");
  assert.deepEqual(table.items, []);
  assert.deepEqual(table.clip, { x: 20, y: 20, width: 320, height: 180 });
  assert.equal(table.children.length, 12);
  assert.equal(new Set(table.children).size, 12);
  assert.deepEqual(drawOrder, [...expected, ...table.children]);

  // Row-major typed cells, not allocation-dependent private object ID hashes.
  const scalar = value => JSON.stringify(["scalar", [["string", value]]]);
  const fields = ["name", "amount", "trend"];
  const rows = [["header", null], ["body", "a"], ["body", "b"], ["footer", null]];
  const roles = [
    [["rect", "body"], ["text", "label"]],
    [["rect", "body"], ["rect", "bar"], ["text", "label"]],
    [["rect", "body"], ["path", "sparkline:0"]],
    [["rect", "body"]]
  ];
  const keys = new Set();
  for (const [index, id] of table.children.entries()) {
    const row = Math.floor(index / 3), column = index % 3;
    const [role, rowId] = rows[row];
    const field = fields[column], cell = objects[id];
    assert.equal(findGraphicParent(program.graphicSpec, id).id, "table");
    assert.equal(cell.type, "collection");
    assert.deepEqual(cell.children ?? [], []);
    assert.deepEqual(cell.clip, { x: [20, 120, 220][column], y: 20 + row * 28, width: [100, 100, 120][column], height: 28 });
    const childRoles = role === "body" ? roles[column === 0 ? 0 : column]
      : role === "footer" && column !== 1 ? roles[3] : roles[0];
    assert.deepEqual(cell.items.map(item => [item.type, item.identity.role]), childRoles);
    const grain = JSON.stringify(["array", ["table-cell", role, rowId === null ? null : scalar(rowId), scalar(field)]]);
    const key = JSON.stringify([[], "table", "item", [dataset.logicalId, grain]]);
    const rowKeys = rowId !== null ? [scalar(rowId)]
      : role === "footer" && column === 1 ? [scalar("a"), scalar("b")] : [];
    for (const item of cell.items) {
      assert.equal(item.identity.key, key);
      assert.equal(item.identity.topology, "");
      assert.deepEqual(item.identity.lineage, { data: "observations", logicalDataId: dataset.logicalId, revision: 0, rowKeys });
    }
    keys.add(key);
  }
  assert.equal(keys.size, 12);
}

test("locks the complete public graphic hierarchy inventory", () => {
  assert.deepEqual(
    Object.keys(EXPECTED_DRAW_ORDER).sort(),
    PUBLIC_CHARTS.map(chart => chart.id).sort()
  );

  for (const chart of PUBLIC_CHARTS) {
    const program = chart.createProgram(loadChartData(chart.data));
    const drawOrder = [];
    walkGraphicDrawOrder(program.graphicSpec, ({ id }) => drawOrder.push(id));
    const expected = EXPECTED_DRAW_ORDER[chart.id];
    if (program.compositionSpec?.direction) {
      assert.deepEqual(program.graphicSpec.order, ["canvas"]);
      assert.equal(
        program.graphicSpec.objects.canvas.children.length,
        EXPECTED_COMPOSITION_CHILDREN[chart.id]
      );
      for (const childId of program.graphicSpec.objects.canvas.children) {
        assert.equal(program.graphicSpec.objects[childId].type, "canvas");
        assert.equal(findGraphicParent(program.graphicSpec, childId).id, "canvas");
      }
      assert.equal(drawOrder[0], "canvas");
      assert.equal(drawOrder.length, EXPECTED_COMPOSITION_DRAW_LENGTH[chart.id]);
      continue;
    }
    if (program.compositionSpec?.type === "facet") {
      assert.deepEqual(program.graphicSpec.order, ["canvas"]);
      const rootChildren = program.graphicSpec.objects.canvas.children;
      const childCount = program.compositionSpec.children.length;
      assert.equal(rootChildren.slice(0, childCount).every(id =>
        program.graphicSpec.objects[id].type === "canvas"
      ), true);
      const expectedParentChildren = ["facet-header-rotation", "facet-field-titles"].includes(chart.id)
        ? ["facet-headers"]
        : chart.id === "facet-grid"
        ? ["matrix-headers"]
        : chart.id === "repeat-charts"
          ? ["metrics-headers", "metrics-shared-legend"]
          : chart.id === "shared-facet-owner"
            ? ["facet-headers", "facet-shared-legend"]
          : chart.id === "facet-shared-top-lane"
            ? ["facet-headers", "facet-shared-legend", "chartTitle"]
          : ["facet-headers", "facet-legend", "chartTitle", "chartSubtitle"];
      assert.deepEqual(rootChildren.slice(childCount), expectedParentChildren);
      for (const childId of rootChildren) {
        assert.equal(findGraphicParent(program.graphicSpec, childId).id, "canvas");
      }
      assert.equal(drawOrder[0], "canvas");
      const expectedDrawLength = chart.id === "facet-grid"
        ? 20
        : chart.id === "repeat-charts"
          ? 15
          : undefined;
      if (expectedDrawLength === undefined) assert.ok(drawOrder.length > 20);
      else assert.equal(drawOrder.length, expectedDrawLength);
      continue;
    }
    if (chart.id === "table") {
      assertTableHierarchy(program, drawOrder, expected);
      continue;
    }
    if (chart.id === "font-assets") {
      assert.deepEqual(drawOrder, expected);
      assert.deepEqual(program.graphicSpec.objects.canvas.children, ["plot-main", "chartTitle", "chartSubtitle"]);
      assert.deepEqual(program.graphicSpec.objects["plot-main"].items, []);
      continue;
    }
    if (chart.id === "image-assets") {
      assert.deepEqual(drawOrder, expected);
      assert.deepEqual(program.graphicSpec.objects["plot-main"].children, ["label", "backdrop", "image-image-clip"]);
      assert.deepEqual(program.graphicSpec.objects["image-image-clip"].children, ["image"]);
      assert.equal(findGraphicParent(program.graphicSpec, "image").id, "image-image-clip");
      continue;
    }
    if (chart.id === "symbol-window") {
      // The sample stays Canvas-owned; its window and glyph are nested owners.
      const encode = value => "g" + [...value].map(character =>
        character.charCodeAt(0).toString(16).padStart(6, "0")).join("");
      const sample = encode("sizeLegendSymbols:0");
      const window = `${encode("legendSampleClip")}_${sample}_window`;
      const glyph = `${sample}_glyph`;
      const owners = {
        canvas: ["plot-main", "sizeLegendSymbols", "sizeLegendLabels"],
        "plot-main": ["scatterPlot"],
        sizeLegendSymbols: [window],
        [window]: [glyph]
      };
      for (const [parent, children] of Object.entries(owners)) {
        assert.deepEqual(program.graphicSpec.objects[parent].children, children);
        for (const child of children) assert.equal(findGraphicParent(program.graphicSpec, child).id, parent);
      }
      assert.deepEqual(program.graphicSpec.order, ["canvas"]);
      assert.deepEqual(drawOrder, ["canvas", "plot-main", "scatterPlot", "sizeLegendSymbols", window, glyph, "sizeLegendLabels"]);
      continue;
    }
    const descendants = expected.slice(1);
    const canvasChildren = [
      "plot-main",
      ...descendants.filter(isCanvasOwned)
    ];
    const plotChildren = descendants.filter(id => !isCanvasOwned(id));

    assert.deepEqual(program.graphicSpec.order, ["canvas"]);
    assert.deepEqual(program.graphicSpec.objects.canvas.children, canvasChildren);
    assert.deepEqual(program.graphicSpec.objects["plot-main"].children, plotChildren);
    assert.deepEqual(drawOrder, ["canvas", "plot-main", ...descendants]);
    assert.equal(program.graphicSpec.objects.canvas.type, "canvas");
    assert.equal(findGraphicParent(program.graphicSpec, "canvas"), undefined);
    assert.equal(findGraphicParent(program.graphicSpec, "plot-main").id, "canvas");
    for (const id of plotChildren) {
      assert.equal(findGraphicParent(program.graphicSpec, id).id, "plot-main");
    }
    for (const id of canvasChildren.slice(1)) {
      assert.equal(findGraphicParent(program.graphicSpec, id).id, "canvas");
    }
  }
});
