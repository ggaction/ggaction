import { createWorldGdpMap } from "./world-gdp-map/program.js";
import { createWorldEarthquakesMap } from "./world-earthquakes-map/program.js";
import { createGlobalTemperatureHeatmap } from "./global-temperature-heatmap/program.js";
import { createUsBirthsCalendar } from "./us-births-calendar/program.js";
import { createPenguinDensityContours } from "./penguin-density-contours/program.js";
import { createPenguinSankey } from "./penguin-sankey/program.js";
import { createCountrySimilarityNetwork } from "./country-similarity-network/program.js";
import { createWorldPopulationTreemap, createWorldPopulationSunburst } from "./world-population-treemap/program.js";
import { createFlareRadialTree } from "./flare-radial-tree/program.js";
import { createIbmCandlesticks } from "./ibm-candlesticks/program.js";
import { createTemperatureWaterfall } from "./temperature-waterfall/program.js";
import { createGapminderLifeTrails } from "./gapminder-life-trails/program.js";
import { createGapminderCountryTable } from "./gapminder-country-table/program.js";
import { createPenguinMassRaincloud } from "./penguin-mass-raincloud/program.js";
import { createPenguinFlipperBeeswarm } from "./penguin-flipper-beeswarm/program.js";
import { createCarsMpgEcdf } from "./cars-mpg-ecdf/program.js";
import { createLifeExpectancyDumbbell } from "./life-expectancy-dumbbell/program.js";
import { createFertilityLollipop } from "./fertility-lollipop/program.js";
import { createGapminderBubbles } from "./gapminder-bubbles/program.js";
import { createCarsMpgBars } from "./cars-mpg-bars/program.js";
import { createMarginal } from "./marginal/program.js";
import { createBullet } from "./bullet/program.js";
import { createGeographicMarks } from "./geographic-marks/program.js";
import { createTable } from "./table/program.js";
import { createTrail } from "./trail/program.js";
import { variants as trailVariants } from "./trail/fixture.js";
import { createWaterfall } from "./waterfall/program.js";
import { variants as waterfallVariants } from "./waterfall/fixture.js";
import { createOHLC } from "./ohlc/program.js";
import { variants as ohlcVariants } from "./ohlc/fixture.js";
import { createNestedResponsive } from "./nested-responsive/program.js";
import { createPyramid } from "./pyramid/program.js";
import { variants as pyramidVariants } from "./pyramid/fixture.js";
import { createCalendar } from "./calendar/program.js";
import { createResponsiveGuides } from "./responsive-guides/program.js";
import { createContours } from "./contours/program.js";
import { createInspectionChart } from "./inspect-chart/program.js";
import { createGraph } from "./graph-plots/program.js";
import { createEdgeRoutes } from "./edge-routes/program.js";
import { createTextShadowExample } from "./text-shadows/program.js";
import { createMarkShadowExample } from "./mark-shadows/program.js";
import { createMarkOutlineExample } from "./mark-outlines/program.js";
import { createFlow } from "./flow-layouts/program.js";
import { createStructuredPaintExample } from "./structured-paints/program.js";
import { createImageExample } from "./image-assets/program.js";
import { createFontExample } from "./font-assets/program.js";
import { createPartition } from "./partition-layouts/program.js";
import { createTree } from "./tree-layouts/program.js";
import { createTreemap } from "./treemap-layouts/program.js";
import { createCompoundPathExample } from "./compound-path/program.js";
import { createSharedAdjacent } from "./shared-adjacent/program.js";
import { createLinkedOverlay } from "./linked-overlay/program.js";
import { createBootstrapMeanCI } from "./bootstrap-mean-ci/program.js";
import { createContinuousAreaColor } from "./continuous-area-color/program.js";
import { createNamedShapes } from "./named-shapes/program.js";
import { createAxisOwners } from "./axis-owners/program.js";
import { createSharedFacetOwner } from "./shared-facet-owner/program.js";
import { createColorControls } from "./color-controls/program.js";
import { createWhitePointComparison } from "./color-white-point/program.js";

import { createBlendProgram } from "./bar-compositing/program.js";

import {createCombinedLegendsProgram} from './combined-legends/program.js';
import {createLegendAppearanceProgram} from "./legend-appearance/program.js";
import {createLegendContentSpacingProgram} from "./legend-content-spacing/program.js";
import {createPlotUnderlayProgram} from "./plot-guide-underlays/program.js";
import {createFacetSharedTopLaneProgram} from "./facet-shared-top-lane/program.js";
import {createGradientBlockProgram} from "./legend-layout/program.js";
import {createRecipeOpacityProgram} from "./legend-recipe-opacity/program.js";
import {createSymbolWindowProgram} from "./symbol-window/program.js";
import { createHierarchicalAuthoring } from "./hierarchical-authoring/program.js";
import { createResourceRemovalWorkflow } from "./remove-dependent-resources/program.js";
import { createFacetSourceWorkflow } from "./edit-facet-source/program.js";
import { createCustomThemeWorkflow } from "./apply-custom-theme/program.js";
import { createSelectedLabelsWorkflow } from "./edit-selected-labels/program.js";
import { createScaleGuidesWorkflow } from "./edit-scales-and-guides/program.js";
import { createEncodingModesWorkflow } from "./switch-encoding-modes/program.js";
import { createWeightedDistributionsWorkflow } from "./compare-weighted-distributions/program.js";
import { createMissingObservationsWorkflow } from "./repair-missing-observations/program.js";
import { createCarsWeightedRules } from "./cars-weighted-rules/program.js";
import { createCarsOriginHistogramFacet } from "./cars-origin-histogram-facet/program.js";
import { createBarTransition } from "./color-transitions/program.js";
import { createMidpoint } from "./color-midpoint/program.js";
import { createRoseHole } from "./radial-sectors/program.js";
import { createLinkedThetaLegend } from "./theta-legend-order/program.js";
import { createStreamgraph } from "./streamgraph/program.js";
import { createAreaSimple } from "./area-layout/program.js";
import { createDotPlotExample } from "./dot-plot/program.js";
import { createLollipopPlotExample } from "./lollipop-plot/program.js";
import { createDumbbellPlotExample } from "./dumbbell-plot/program.js";
import { createECDFExample } from "./ecdf-plot/program.js";
import { createBeeswarmExample } from "./beeswarm-plot/program.js";
import { createRaincloudExample } from "./raincloud-plot/program.js";
import { createHorizonExample } from "./horizon-plot/program.js";
import { createDensityExample } from "./density-plot/program.js";
import { createPieExample } from "./pie-plot/program.js";
import { createTemporalInput } from "./temporal-input/program.js";
import { createCarsBoxPlot } from "./cars-box-plot/program.js";
import { createSeriesIdentity } from "./series-identity/program.js";
import { createCarsGradientPlot } from "./cars-gradient-plot/program.js";
import { createCarsOriginDonut } from "./cars-origin-donut/program.js";
import { createCarsDensityArea } from "./cars-density-area/program.js";
import { createCarsAccelerationViolins } from
  "./cars-acceleration-violins/program.js";
import { createCarsErrorBarOverlay } from "./cars-error-bar/program.js";
import { createCarsHistogram } from "./cars-histogram/program.js";
import { createCarsLineChart } from "./cars-line-chart/program.js";
import { createCarsTemporalBarLine } from
  "./cars-temporal-bar-line/program.js";
import { createCarsRegressionScatterplot } from
  "./cars-regression-scatterplot/program.js";
import { createCarsMultiLegendLayout } from
  "./cars-multi-legend-layout/program.js";
import { createCarsScatterplot } from "./cars-scatterplot/program.js";
import { createCarsParallelCoordinates } from
  "./cars-parallel-coordinates/program.js";
import { createCarsBinnedHeatmap } from "./cars-binned-heatmap/program.js";
import { createCarsWindowRankScatterplot } from
  "./cars-window-rank-scatterplot/program.js";
import { createTimeUnitComparison } from "./time-unit-data/program.js";
import { createAirlinePassengerMovingWindows } from
  "./airline-passenger-moving-windows/program.js";
import { createDirectionalTickPointComparison } from
  "./directional-tick-plot/program.js";
import { createOrderedCategoryBarComparison } from
  "./ordered-category-bar/program.js";
import { createCenteredAreaStream } from
  "./centered-area-stream/program.js";
import {
  createCarsOriginJitter,
  createGapminderClusterJitter
} from "./point-jitter/program.js";
import { createAnnotatedImdbScatterplot } from
  "./annotated-imdb-scatterplot/program.js";
import { createDarkThemeScatterplot } from
  "./dark-theme-scatterplot/program.js";
import { createFittedLongLabels } from
  "./fitted-long-labels/program.js";
import { createGapminderLifeExpectancyHeatmap } from
  "./gapminder-life-expectancy-heatmap/program.js";
import { createCarsOriginScatterplotFacet } from
  "./cars-origin-scatterplot-facet/program.js";
import { createMatchingPopulationColorBars } from
  "./gapminder-continuous-color-bars/program.js";
import { createGapminderQuantizeColorScale } from
  "./gapminder-discretized-color-scales/program.js";
import { createGapminderCurvedBoundaryErrorBand } from
  "./gapminder-error-band/program.js";
import { createGapminderHorizon } from "./gapminder-horizon/program.js";
import { createGapminderRadialBars } from
  "./gapminder-radial-bars/program.js";
import { createGapminderPopulationDonut } from
  "./gapminder-population-donut/program.js";
import { createGapminderBandPointChart } from
  "./gapminder-temporal-discrete-scales/program.js";
import { createGapminderTransformedScaleScatterplot } from
  "./gapminder-transformed-scales/program.js";
import { createGapminderDevelopmentTrajectories } from
  "./gapminder-development-trajectories/program.js";
import { createGapminderCountryLabels } from
  "./gapminder-country-labels/program.js";
import { createCarsPolarScatterplot } from "./polar-points/program.js";
import { createCarsPolarGuides } from "./polar-guides/program.js";
import { createGapminderPolarTrends } from
  "./gapminder-polar-trends/program.js";
import { createJobsRadarChart } from "./jobs-radar-chart/program.js";
import { createJobsGroupedBar } from "./jobs-grouped-bar/program.js";
import { createJobsHorizontalGroupedBar } from
  "./jobs-horizontal-grouped-bar/program.js";
import { createNightingaleRoseChart } from
  "./nightingale-rose-chart/program.js";
import { createCrossFeatureDashboard } from
  "./cross-feature-dashboard/program.js";
import { createProgramCompositionExample } from
  "./program-composition/program.js";
import { createFacetGridExample } from "./facet-grid/program.js";
import { createLookupExample } from "./lookup-data/program.js";
import { createFacetFieldTitles } from "./facet-field-titles/program.js";
import { createLinearNiceCount } from "./linear-nice-count/program.js";
import { createLinearNearestTicks } from "./linear-nearest-ticks/program.js";
import { createFacetHeaderRotation } from "./facet-header-rotation/program.js";
import { createRepeatChartsExample } from "./repeat-charts/program.js";
import {
  createGroupedMaximumPointHighlight,
  createJapanLineSeriesHighlight,
  createTallestHistogramStackHighlight
} from "./mark-selection/program.js";

function example({ id, data, width, height, createProgram, ...options }) {
  return Object.freeze({
    id,
    data: data && typeof data === "object" ? Object.freeze({ ...data }) : data,
    width,
    height,
    createProgram,
    programFile: new URL(`./${options.programDirectory ?? id}/program.js`, import.meta.url),
    testDirectory: options.testDirectory ?? id,
    docsGroup: options.docsGroup,
    workflow: options.workflow ?? false,
    browser: options.browser && Object.freeze(options.browser)
  });
}

export const DOCUMENTATION_ONLY_PROGRAMS = Object.freeze({
  "readme-rose-sequence": "Paper Nightingale sequence used by the generated README animation, with progressive intermediate states.",
  "getting-started": "Program for the Getting Started guide over the repository cars dataset.",
  "readme-authoring-sequence": "Stepwise animation for the repository README.",
  "edit-by-appending": "Walkthrough that revises one bar chart by appending changeOrientation, changeAggregate, switchMark and editTitle. Tested by test/docs/edit-by-appending.test.js.",
  "switch-category-mark": "Walkthrough that switches a grouped summary between bars and dots with switchCategoryMark; tested by test/docs/edit-by-appending.test.js."
});

// Ordered authoring lessons reuse the chart families below. Their exact displayed
// programs are checked by the documentation and installed-consumer suites.
export const DOCUMENTATION_WORKFLOWS = Object.freeze([
  example({ id: "inspect-chart", data: {}, width: 420, height: 300, createProgram: createInspectionChart, workflow: true, browser: { path: "inspect-chart/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "inspect-chart", width: 420, height: 300 } } } }),
  example({ id: "hierarchical-authoring", data: {}, width: 1240, height: 300, createProgram: createHierarchicalAuthoring, workflow: true, browser: { path: "hierarchical-authoring/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "hierarchical-authoring", width: 1240, height: 300 } } } }),
  example({ id: "remove-dependent-resources", data: {}, width: 740, height: 280, createProgram: createResourceRemovalWorkflow, workflow: true, browser: { path: "remove-dependent-resources/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "remove-dependent-resources", width: 740, height: 280 } } } }),
  example({ id: "edit-facet-source", data: {}, width: 640, height: 300, createProgram: createFacetSourceWorkflow, workflow: true, browser: { path: "edit-facet-source/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "edit-facet-source", width: 640, height: 300 } } } }),
  example({ id: "apply-custom-theme", data: {}, width: 1112, height: 280, createProgram: createCustomThemeWorkflow, workflow: true, browser: { path: "apply-custom-theme/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "apply-custom-theme", width: 1112, height: 280 } } } }),
  example({ id: "edit-selected-labels", data: {}, width: 860, height: 320, createProgram: createSelectedLabelsWorkflow, workflow: true, browser: { path: "edit-selected-labels/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "edit-selected-labels", width: 860, height: 320 } } } }),
  example({ id: "edit-scales-and-guides", data: {}, width: 900, height: 320, createProgram: createScaleGuidesWorkflow, workflow: true, browser: { path: "edit-scales-and-guides/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "edit-scales-and-guides", width: 900, height: 320 } } } }),
  example({ id: "switch-encoding-modes", data: {}, width: 1112, height: 280, createProgram: createEncodingModesWorkflow, workflow: true, browser: { path: "switch-encoding-modes/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "switch-encoding-modes", width: 1112, height: 280 } } } }),
  example({ id: "compare-weighted-distributions", data: {}, width: 1120, height: 300, createProgram: createWeightedDistributionsWorkflow, workflow: true, browser: { path: "compare-weighted-distributions/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "compare-weighted-distributions", width: 1120, height: 300 } } } }),
  example({ id: "repair-missing-observations", data: {}, width: 860, height: 300, createProgram: createMissingObservationsWorkflow, workflow: true, browser: { path: "repair-missing-observations/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "repair-missing-observations", width: 860, height: 300 } } } }),
]);

// Chart-family examples retain their independent primitive/public baselines.
export const PUBLIC_CHARTS = Object.freeze([
  example({ id: "font-assets", data: {}, width: 440, height: 220, docsGroup: "tutorials", createProgram: createFontExample,
    browser: { path: "font-assets/", canvas: "canvas" } }),
  example({ id: "mark-outlines", data: {}, width: 280, height: 200, docsGroup: "tutorials", createProgram: () => createMarkOutlineExample(),
    browser: { path: "mark-outlines/", canvas: "#chart" } }),
  example({ id: "text-shadows", testDirectory: "mark-shadows", data: {}, width: 220, height: 160, docsGroup: "tutorials", createProgram: () => createTextShadowExample(),
    browser: { path: "text-shadows/", canvas: "#chart" } }),
  example({ id: "mark-shadows", data: {}, width: 260, height: 200, docsGroup: "tutorials", createProgram: () => createMarkShadowExample(),
    browser: { path: "mark-shadows/", canvas: "#chart" } }),
  example({ id: "structured-paints", data: {}, width: 260, height: 180, docsGroup: "tutorials", createProgram: () => createStructuredPaintExample(),
    browser: { path: "structured-paints/", canvas: "#chart" } }),
  example({ id: "image-assets", data: {}, width: 200, height: 210, docsGroup: "tutorials", createProgram: () => createImageExample(),
    browser: { path: "image-assets/", canvas: "#contain-center" } }),
  example({ id:"compound-path",data:{},width:400,height:304,docsGroup:"tutorials",createProgram:()=>createCompoundPathExample(),
    browser:{path:"compound-path/",canvas:"#chart",state:{global:"__ggactionExample",expected:{id:"compound-path",width:400,height:304}}}}),
  example({ id: "bootstrap-mean-ci", data: {}, width: 320, height: 220, docsGroup: "tutorials", createProgram: createBootstrapMeanCI,
    browser: { path: "bootstrap-mean-ci/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "bootstrap-mean-ci", width: 320, height: 220 } } } }),
  example({ id: "continuous-area-color", data: {}, width: 320, height: 220, docsGroup: "tutorials", createProgram: createContinuousAreaColor,
    browser: { path: "continuous-area-color/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "continuous-area-color", width: 320, height: 220 } } } }),
  example({ id: "shared-adjacent", testDirectory: "linked-composition", data: {}, width: 840, height: 350, docsGroup: "tutorials", createProgram: createSharedAdjacent,
    browser: { path: "shared-adjacent/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "shared-adjacent", width: 840, height: 350 } } } }),
  example({ id: "linked-overlay", testDirectory: "linked-composition", data: {}, width: 410, height: 350, docsGroup: "tutorials", createProgram: createLinkedOverlay,
    browser: { path: "linked-overlay/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "linked-overlay", width: 410, height: 350 } } } }),
  example({ id: "named-shapes", data: {}, width: 480, height: 270, docsGroup: "tutorials", createProgram: createNamedShapes,
    browser: { path: "named-shapes/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "named-shapes", width: 480, height: 270 } } } }),
  example({ id: "axis-owners", data: {}, width: 470, height: 270, docsGroup: "tutorials", createProgram: () => createAxisOwners(),
    browser: { path: "axis-owners/", canvas: "#chart" } }),
  example({ id: "shared-facet-owner", data: {}, width: 445, height: 220, docsGroup: "tutorials", createProgram: () => createSharedFacetOwner(),
    browser: { path: "shared-facet-owner/", canvas: "#chart" } }),
  example({ id: "color-controls", data: {}, width: 480, height: 270, docsGroup: "tutorials", testDirectory: "color-controls", createProgram: createColorControls,
    browser: { path: "color-controls/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "color-controls", width: 480, height: 270 } } } }),
  example({ id: "color-white-point", data: {}, width: 480, height: 270, docsGroup: "tutorials", testDirectory: "color-controls", createProgram: createWhitePointComparison,
    browser: { path: "color-white-point/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "color-white-point", width: 480, height: 270 } } } }),


  example({ id: "bar-compositing", data: {}, width: 200, height: 200, docsGroup: "tutorials", createProgram: () => createBlendProgram(),
    browser: { path: "bar-compositing/", canvas: "#chart" } }),
  example({ id: "cars-origin-histogram-facet", data: "cars", width: 756, height: 578, createProgram: createCarsOriginHistogramFacet, testDirectory: "cars-origin-scatterplot-facet", browser: { path: "browser-host/?chart=cars-origin-histogram-facet", canvas: "#chart" } }),
  example({ id: "cars-weighted-rules", data: "cars", width: 520, height: 320, createProgram: createCarsWeightedRules, testDirectory: "cars-error-bar", browser: { path: "browser-host/?chart=cars-weighted-rules", canvas: "#chart" } }),
  example({
    id: "raincloud-plot", data: {}, width: 680, height: 420,
    createProgram: () => createRaincloudExample(), testDirectory: "raincloud-plot",
    docsGroup: "tutorials",
    browser: { path: "raincloud-plot/", canvas: "#chart" }
  }),
  example({
    id: "beeswarm-plot", data: {}, width: 520, height: 340,
    createProgram: () => createBeeswarmExample(), testDirectory: "beeswarm-plot",
    docsGroup: "tutorials",
    browser: { path: "beeswarm-plot/", canvas: "#chart" }
  }),
  example({
    id: "dot-plot", data: {}, width: 480, height: 320,
    createProgram: () => createDotPlotExample(), testDirectory: "endpoint-plots",
    browser: { path: "dot-plot/", canvas: "#chart" }
  }),
  example({
    id: "lollipop-plot", data: {}, width: 480, height: 320,
    createProgram: () => createLollipopPlotExample(), testDirectory: "endpoint-plots",
    browser: { path: "lollipop-plot/", canvas: "#chart" }
  }),
  example({
    id: "dumbbell-plot", data: {}, width: 480, height: 320,
    createProgram: () => createDumbbellPlotExample(), testDirectory: "endpoint-plots",
    browser: { path: "dumbbell-plot/", canvas: "#chart" }
  }),
  example({
    id: "ecdf-plot", data: {}, width: 520, height: 340,
    createProgram: () => createECDFExample(), testDirectory: "ecdf-plot", docsGroup: "tutorials",
    browser: { path: "ecdf-plot/", canvas: "#chart" }
  }),
  example({
    id: "color-transitions", data: {}, width: 1000, height: 700, docsGroup: "tutorials",
    createProgram: () => createBarTransition(),
    browser: { path: "color-transitions/", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "color-transitions", width: 1000, height: 700 } } }
  }),
  example({
    id: "color-midpoint", data: {}, width: 1000, height: 700, docsGroup: "tutorials",
    createProgram: () => createMidpoint(),
    browser: { path: "color-midpoint/", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "color-midpoint", width: 1000, height: 700 } } }
  }),
  example({
    id: "radial-sectors", data: {}, width: 1000, height: 700, docsGroup: "tutorials",
    createProgram: () => createRoseHole(),
    browser: { path: "radial-sectors/", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "radial-sectors", width: 1000, height: 700 } } }
  }),
  example({
    id: "theta-legend-order", data: {}, width: 1000, height: 700,
    createProgram: () => createLinkedThetaLegend(),
    browser: { path: "browser-host/?chart=theta-legend-order", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "theta-legend-order", width: 1000, height: 700 } } }
  }),
  example({id:"combined-legends",data:{},width:1224,height:300,docsGroup:"tutorials",createProgram:createCombinedLegendsProgram,
    browser:{path:"combined-legends/",canvas:"#chart",state:{global:"__ggactionExample",expected:{id:"combined-legends",width:1224,height:300}}}}),
  example({id:"legend-layout",data:{},width:480,height:270,docsGroup:"tutorials",testDirectory:"legend-appearance",createProgram:createGradientBlockProgram,
    browser:{path:"legend-layout/",canvas:"#chart",state:{global:"__ggactionExample",expected:{id:"legend-layout",width:480,height:270}}}}),
  example({id:"legend-recipe-opacity",data:{},width:480,height:270,docsGroup:"tutorials",testDirectory:"legend-appearance",createProgram:()=>createRecipeOpacityProgram(.7),
    browser:{path:"legend-recipe-opacity/",canvas:"#chart",state:{global:"__ggactionExample",expected:{id:"legend-recipe-opacity",width:480,height:270}}}}),
  example({id:"legend-appearance",data:{},width:400,height:240,docsGroup:"tutorials",createProgram:createLegendAppearanceProgram,
    browser:{path:"legend-appearance/",canvas:"#chart",state:{global:"__ggactionExample",expected:{id:"legend-appearance",width:400,height:240}}}}),
  example({id:"legend-content-spacing",data:{},width:320,height:240,docsGroup:"tutorials",createProgram:createLegendContentSpacingProgram,
    browser:{path:"legend-content-spacing/",canvas:"#chart",state:{global:"__ggactionExample",expected:{id:"legend-content-spacing",width:320,height:240}}}}),
  example({id:"plot-guide-underlays",data:{},width:240,height:180,docsGroup:"tutorials",createProgram:createPlotUnderlayProgram,
    browser:{path:"plot-guide-underlays/",canvas:"#chart",state:{global:"__ggactionExample",expected:{id:"plot-guide-underlays",width:240,height:180}}}}),
  example({id:"facet-shared-top-lane",data:{},width:508,height:262,docsGroup:"tutorials",createProgram:createFacetSharedTopLaneProgram,
    browser:{path:"facet-shared-top-lane/",canvas:"#chart",state:{global:"__ggactionExample",expected:{id:"facet-shared-top-lane",width:508,height:262}}}}),
  example({id:"symbol-window",data:{},width:400,height:200,docsGroup:"tutorials",createProgram:createSymbolWindowProgram,
    browser:{path:"symbol-window/",canvas:"#chart",state:{global:"__ggactionExample",expected:{id:"symbol-window",width:400,height:200}}}}),
  example({
    id: "area-layout", data: {}, width: 1000, height: 700, docsGroup: "tutorials",
    createProgram: () => createAreaSimple(),
    browser: { path: "area-layout/", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "area-layout", width: 1000, height: 700 } } }
  }),
  example({ id: "streamgraph", data: {}, width: 380, height: 280, docsGroup: "tutorials", createProgram: createStreamgraph,
    browser: { path: "streamgraph/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "streamgraph", width: 380, height: 280 } } }
  }),
  example({ id: "marginal", data: {}, width: 472, height: 400, docsGroup: "tutorials", createProgram: () => createMarginal(),
    browser: { path: "marginal/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "marginal", width: 472, height: 400 } } } }),
  example({ id: "bullet", data: {}, width: 360, height: 160, docsGroup: "tutorials", createProgram: () => createBullet(),
    browser: { path: "bullet/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "bullet", width: 360, height: 160 } } } }),
  example({ id: "table", data: {}, width: 360, height: 220, docsGroup: "tutorials", createProgram: createTable,
    browser: { path: "table/", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "table", width: 360, height: 220 } } }
  }),
  ...trailVariants.map(variant => example({ id: variant.chart, programDirectory: "trail", testDirectory: "trail", data: {}, width: 420, height: 240, docsGroup: "tutorials",
    createProgram: () => createTrail(variant.id),
    browser: { path: `browser-host/?chart=${variant.chart}`, canvas: "#chart", state: { global: "__ggactionExample", expected: { id: variant.chart, width: 420, height: 240 } } }
  })),
  ...waterfallVariants.map(variant => example({ id: variant.chart, programDirectory: "waterfall", testDirectory: "waterfall", data: {}, width: 500, height: 320, docsGroup: "tutorials",
    createProgram: () => createWaterfall(variant.id),
    browser: { path: `browser-host/?chart=${variant.chart}`, canvas: "#chart", state: { global: "__ggactionExample", expected: { id: variant.chart, width: 500, height: 320 } } }
  })),
  ...ohlcVariants.map(variant => example({ id: variant.chart, programDirectory: "ohlc", testDirectory: "ohlc", data: {}, width: 420, height: 320, docsGroup: "tutorials",
    createProgram: () => createOHLC(variant.id),
    browser: { path: `browser-host/?chart=${variant.chart}`, canvas: "#chart", state: { global: "__ggactionExample", expected: { id: variant.chart, width: 420, height: 320 } } }
  })),
  ...pyramidVariants.map(variant => example({ id: variant.chart, programDirectory: "pyramid", testDirectory: "pyramid", data: {}, width: 420, height: 360, docsGroup: "tutorials",
    createProgram: () => createPyramid(variant.id),
    browser: { path: `browser-host/?chart=${variant.chart}`, canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: variant.chart, width: 420, height: 360 } } }
  })),
  example({ id: "calendar", programDirectory: "calendar", testDirectory: "calendar", data: {}, width: 1080, height: 360, docsGroup: "tutorials",
    createProgram: () => createCalendar("year"),
    browser: { path: "browser-host/?chart=calendar", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "calendar", width: 1080, height: 360 } } }
  }),
  example({ id: "calendar-monday", programDirectory: "calendar", testDirectory: "calendar", data: {}, width: 1080, height: 360, docsGroup: "tutorials",
    createProgram: () => createCalendar("monday"),
    browser: { path: "browser-host/?chart=calendar-monday", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "calendar-monday", width: 1080, height: 360 } } }
  }),
  example({ id: "calendar-omitted", programDirectory: "calendar", testDirectory: "calendar", data: {}, width: 1080, height: 360, docsGroup: "tutorials",
    createProgram: () => createCalendar("omitted"),
    browser: { path: "browser-host/?chart=calendar-omitted", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "calendar-omitted", width: 1080, height: 360 } } }
  }),
  example({ id: "nested-responsive", data: {}, width: 1047, height: 942, docsGroup: "tutorials", createProgram: createNestedResponsive,
    browser: { path: "nested-responsive/", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "nested-responsive", width: 1047, height: 942 } } }
  }),
  example({ id: "responsive-guides", data: {}, width: 400, height: 320, docsGroup: "tutorials", createProgram: () => createResponsiveGuides(),
    browser: { path: "responsive-guides/", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "responsive-guides", width: 400, height: 320 } } }
  }),
  example({ id: "geographic-fields", programDirectory: "geographic-marks", testDirectory: "geographic-marks", data: {}, width: 640, height: 480, docsGroup: "tutorials",
    createProgram: () => createGeographicMarks("fields"), browser: { path: "browser-host/?chart=geographic-fields", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "geographic-fields", width: 640, height: 480 } } } }),
  example({ id: "geographic-annotations", programDirectory: "geographic-marks", testDirectory: "geographic-marks", data: {}, width: 640, height: 480, docsGroup: "tutorials",
    createProgram: () => createGeographicMarks("annotations"), browser: { path: "browser-host/?chart=geographic-annotations", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "geographic-annotations", width: 640, height: 480 } } } }),
  example({ id: "geographic-marks", programDirectory: "geographic-marks", testDirectory: "geographic-marks", data: {}, width: 640, height: 480, docsGroup: "tutorials",
    createProgram: () => createGeographicMarks("planar"), browser: { path: "browser-host/?chart=geographic-marks", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "geographic-marks", width: 640, height: 480 } } } }),
  example({ id: "geographic-grid", programDirectory: "geographic-marks", testDirectory: "geographic-marks", data: {}, width: 640, height: 480, docsGroup: "tutorials",
    createProgram: () => createGeographicMarks("graticule"), browser: { path: "browser-host/?chart=geographic-grid", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "geographic-grid", width: 640, height: 480 } } } }),
  example({ id: "contours", programDirectory: "contours", testDirectory: "contours", data: {}, width: 640, height: 480, docsGroup: "tutorials",
    createProgram: () => createContours("line"),
    browser: { path: "browser-host/?chart=contours", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "contours", width: 640, height: 480 } } }
  }),
  example({ id: "contour-bands", programDirectory: "contours", testDirectory: "contours", data: {}, width: 640, height: 480, docsGroup: "tutorials",
    createProgram: () => createContours("filled"),
    browser: { path: "browser-host/?chart=contour-bands", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "contour-bands", width: 640, height: 480 } } }
  }),
  example({ id: "contour-holes", programDirectory: "contours", testDirectory: "contours", data: {}, width: 640, height: 480, docsGroup: "tutorials",
    createProgram: () => createContours("holes"),
    browser: { path: "browser-host/?chart=contour-holes", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "contour-holes", width: 640, height: 480 } } }
  }),
  example({ id: "contour-histogram", programDirectory: "contours", testDirectory: "contours", data: {}, width: 640, height: 480, docsGroup: "tutorials",
    createProgram: () => createContours("histogram"),
    browser: { path: "browser-host/?chart=contour-histogram", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "contour-histogram", width: 640, height: 480 } } }
  }),
  example({ id: "contour-density", programDirectory: "contours", testDirectory: "contours", data: {}, width: 640, height: 480, docsGroup: "tutorials",
    createProgram: () => createContours("kde"),
    browser: { path: "browser-host/?chart=contour-density", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "contour-density", width: 640, height: 480 } } }
  }),
  example({ id: "edge-routes", programDirectory: "edge-routes", testDirectory: "edge-routes", data: {}, width: 320, height: 240, docsGroup: "tutorials",
    createProgram: () => createEdgeRoutes(),
    browser: { path: "browser-host/?chart=edge-routes", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "edge-routes", width: 320, height: 240 } } }
  }),
  example({ id: "graph-plots", programDirectory: "graph-plots", testDirectory: "graph-plots", data: {}, width: 300, height: 240, docsGroup: "tutorials",
    createProgram: () => createGraph("directed"),
    browser: { path: "browser-host/?chart=graph-plots", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "graph-plots", width: 300, height: 240 } } }
  }),
  example({ id: "graph-parallel", programDirectory: "graph-plots", testDirectory: "graph-plots", data: {}, width: 300, height: 240, docsGroup: "tutorials",
    createProgram: () => createGraph("parallel"),
    browser: { path: "browser-host/?chart=graph-parallel", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "graph-parallel", width: 300, height: 240 } } }
  }),
  example({ id: "graph-self-loop", programDirectory: "graph-plots", testDirectory: "graph-plots", data: {}, width: 300, height: 240, docsGroup: "tutorials",
    createProgram: () => createGraph("self-loop"),
    browser: { path: "browser-host/?chart=graph-self-loop", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "graph-self-loop", width: 300, height: 240 } } }
  }),
  example({ id: "flow-layouts", programDirectory: "flow-layouts", testDirectory: "flow-layouts", data: {}, width: 640, height: 500, docsGroup: "tutorials",
    createProgram: () => createFlow("dag"),
    browser: { path: "browser-host/?chart=flow-layouts", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "flow-layouts", width: 640, height: 500 } } }
  }),
  example({ id: "flow-vertical", programDirectory: "flow-layouts", testDirectory: "flow-layouts", data: {}, width: 640, height: 500, docsGroup: "tutorials",
    createProgram: () => createFlow("vertical"),
    browser: { path: "browser-host/?chart=flow-vertical", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "flow-vertical", width: 640, height: 500 } } }
  }),
  example({ id: "flow-cyclic", programDirectory: "flow-layouts", testDirectory: "flow-layouts", data: {}, width: 640, height: 500, docsGroup: "tutorials",
    createProgram: () => createFlow("cyclic"),
    browser: { path: "browser-host/?chart=flow-cyclic", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "flow-cyclic", width: 640, height: 500 } } }
  }),
  example({ id: "flow-cyclic-vertical", programDirectory: "flow-layouts", testDirectory: "flow-layouts", data: {}, width: 640, height: 500, docsGroup: "tutorials",
    createProgram: () => createFlow("cyclic-vertical"),
    browser: { path: "browser-host/?chart=flow-cyclic-vertical", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "flow-cyclic-vertical", width: 640, height: 500 } } }
  }),
  example({ id: "tree-layouts", programDirectory: "tree-layouts", testDirectory: "tree-layouts", data: {}, width: 640, height: 500, docsGroup: "tutorials",
    createProgram: () => createTree("vertical"),
    browser: { path: "browser-host/?chart=tree-layouts", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "tree-layouts", width: 640, height: 500 } } }
  }),
  example({ id: "tree-horizontal", programDirectory: "tree-layouts", testDirectory: "tree-layouts", data: {}, width: 640, height: 500, docsGroup: "tutorials",
    createProgram: () => createTree("horizontal"),
    browser: { path: "browser-host/?chart=tree-horizontal", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "tree-horizontal", width: 640, height: 500 } } }
  }),
  example({ id: "tree-radial", programDirectory: "tree-layouts", testDirectory: "tree-layouts", data: {}, width: 640, height: 500, docsGroup: "tutorials",
    createProgram: () => createTree("radial"),
    browser: { path: "browser-host/?chart=tree-radial", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "tree-radial", width: 640, height: 500 } } }
  }),
  example({ id: "partition-layouts", programDirectory: "partition-layouts", testDirectory: "partition-layouts", data: {}, width: 480, height: 360, docsGroup: "tutorials",
    createProgram: () => createPartition("icicle"),
    browser: { path: "browser-host/?chart=partition-layouts", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "partition-layouts", width: 480, height: 360 } } }
  }),
  example({ id: "partition-sunburst", programDirectory: "partition-layouts", testDirectory: "partition-layouts", data: {}, width: 480, height: 360, docsGroup: "tutorials",
    createProgram: () => createPartition("sunburst"),
    browser: { path: "browser-host/?chart=partition-sunburst", canvas: "#chart", state: { global: "__ggactionExample", expected: { id: "partition-sunburst", width: 480, height: 360 } } }
  }),
  example({ id: "treemap-layouts", programDirectory: "treemap-layouts", testDirectory: "treemap-layouts", data: {}, width: 640, height: 500, docsGroup: "tutorials",
    createProgram: () => createTreemap("slice-dice"),
    browser: { path: "browser-host/?chart=treemap-layouts", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "treemap-layouts", width: 640, height: 500 } } }
  }),
  example({ id: "treemap-squarify", programDirectory: "treemap-layouts", testDirectory: "treemap-layouts", data: {}, width: 640, height: 500, docsGroup: "tutorials",
    createProgram: () => createTreemap("squarify"),
    browser: { path: "browser-host/?chart=treemap-squarify", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "treemap-squarify", width: 640, height: 500 } } }
  }),
  example({
    id: "horizon-plot", data: {}, width: 1000, height: 700, docsGroup: "tutorials",
    createProgram: () => createHorizonExample(),
    browser: { path: "horizon-plot/", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "horizon-plot", width: 1000, height: 700 } } }
  }),
  example({
    id: "density-plot", data: {}, width: 1000, height: 700, docsGroup: "tutorials",
    createProgram: () => createDensityExample(),
    browser: { path: "density-plot/", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "density-plot", width: 1000, height: 700 } } }
  }),
  example({
    id: "pie-plot", data: {}, width: 1000, height: 700, docsGroup: "tutorials",
    createProgram: () => createPieExample(),
    browser: { path: "pie-plot/", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "pie-plot", width: 1000, height: 700 } } }
  }),
  example({
    id: "temporal-input", data: {}, width: 760, height: 420,
    createProgram: () => createTemporalInput(),
    browser: { path: "browser-host/?chart=temporal-input", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "temporal-input", width: 760, height: 420 } } }
  }),
  example({
    id: "series-identity", data: {}, width: 760, height: 460,
    createProgram: () => createSeriesIdentity(),
    browser: { path: "browser-host/?chart=series-identity", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "series-identity", width: 760, height: 460 } } }
  }),
  example({
    id: "centered-area-stream",
    data: "jobs",
    width: 690,
    height: 420,
    createProgram: createCenteredAreaStream,
    docsGroup: "charts",
    browser: {
      path: "browser-host/?chart=centered-area-stream",
      canvas: "#chart",
      state: {
        global: "__ggactionExample",
        expected: { id: "centered-area-stream", width: 690, height: 420 }
      }
    }
  }),
  example({
    id: "directional-tick-plot",
    data: {},
    width: 1072,
    height: 372,
    createProgram: () => createDirectionalTickPointComparison(),
    browser: {
      path: "browser-host/?chart=directional-tick-plot",
      canvas: "#chart",
      state: {
        global: "__ggactionExample",
        expected: { id: "directional-tick-plot", width: 1072, height: 372 }
      }
    }
  }),
  example({
    id: "cars-binned-heatmap",
    data: "cars",
    width: 700,
    height: 500,
    createProgram: createCarsBinnedHeatmap,
    browser: {
      path: "cars-binned-heatmap/",
      canvas: "#chart",
      state: {
        global: "__carsBinnedHeatmap",
        expected: { width: 700, height: 500, cells: 80 }
      }
    }
  }),
  example({
    id: "time-unit-data",
    data: {},
    width: 928,
    height: 384,
    createProgram: () => createTimeUnitComparison(),
    browser: {
      path: "browser-host/?chart=time-unit-data",
      canvas: "#chart",
      state: {
        global: "__ggactionExample",
        expected: { id: "time-unit-data", width: 928, height: 384 }
      }
    }
  }),
  example({
    id: "airline-passenger-moving-windows",
    data: {},
    width: 1192,
    height: 372,
    createProgram: () => createAirlinePassengerMovingWindows(),
    browser: {
      path: "browser-host/?chart=airline-passenger-moving-windows",
      canvas: "#chart",
      state: {
        global: "__ggactionExample",
        expected: {
          id: "airline-passenger-moving-windows",
          width: 1192,
          height: 372
        }
      }
    }
  }),
  example({
    id: "ordered-category-bar",
    data: {},
    width: 936,
    height: 332,
    createProgram: () => createOrderedCategoryBarComparison(),
    docsGroup: "charts",
    browser: {
      path: "browser-host/?chart=ordered-category-bar",
      canvas: "#chart",
      state: {
        global: "__ggactionExample",
        expected: { id: "ordered-category-bar", width: 936, height: 332 }
      }
    }
  }),
  example({
    id: "cars-window-rank-scatterplot",
    data: "cars",
    width: 760,
    height: 500,
    createProgram: createCarsWindowRankScatterplot,
    browser: {
      path: "cars-window-rank-scatterplot/",
      canvas: "#chart",
      state: {
        global: "__carsWindowRankScatterplot",
        expected: { width: 760, height: 500, points: 47 }
      }
    }
  }),
  example({
    id: "cross-feature-dashboard",
    data: {
      cars: "cars",
      nightingale: "nightingaleRose",
      fashionRows: "fashionTsne"
    },
    width: 1220,
    height: 866,
    createProgram: createCrossFeatureDashboard,
    testDirectory: "cross-feature-integration",
    browser: {
      path: "browser-host/?chart=cross-feature-dashboard",
      canvas: "#chart",
      state: {
        global: "__ggactionExample",
        expected: { id: "cross-feature-dashboard", width: 1220, height: 866 }
      }
    }
  }),
  example({
    id: "program-composition",
    data: "cars",
    width: 588,
    height: 244,
    createProgram: createProgramCompositionExample,
    docsGroup: "charts",
    browser: { path: "program-composition/", canvas: "#chart" }
  }),
  example({
    id: "facet-grid",
    data: {},
    width: 504,
    height: 272,
    createProgram: () => createFacetGridExample(),
    docsGroup: "charts",
    browser: { path: "facet-grid/", canvas: "#chart" }
  }),
  example({
    id: "lookup-data", data: {}, width: 400, height: 280,
    createProgram: () => createLookupExample(), docsGroup: "charts",
    browser: { path: "lookup-data/", canvas: "#chart" }
  }),
  example({
    id: "linear-nice-count", data: {}, width: 260, height: 170,
    createProgram: () => createLinearNiceCount(), docsGroup: "charts",
    browser: { path: "linear-nice-count/", canvas: "#chart" }
  }),
  example({
    id: "linear-nearest-ticks", data: {}, width: 260, height: 170,
    createProgram: () => createLinearNearestTicks(), docsGroup: "charts",
    browser: { path: "linear-nearest-ticks/", canvas: "#chart" }
  }),
  example({
    id: "facet-field-titles", data: {}, width: 215, height: 195,
    createProgram: () => createFacetFieldTitles(), docsGroup: "charts",
    browser: { path: "facet-field-titles/", canvas: "#chart" }
  }),
  example({
    id: "facet-header-rotation",
    data: {},
    width: 185,
    height: 195,
    createProgram: () => createFacetHeaderRotation(),
    docsGroup: "charts",
    browser: { path: "facet-header-rotation/", canvas: "#chart" }
  }),
  example({
    id: "repeat-charts",
    data: {},
    width: 688,
    height: 150,
    createProgram: () => createRepeatChartsExample(),
    docsGroup: "charts",
    browser: { path: "repeat-charts/", canvas: "#chart" }
  }),
  example({
    id: "cars-origin-scatterplot-facet",
    data: "cars",
    width: 932,
    height: 282,
    createProgram: createCarsOriginScatterplotFacet,
    docsGroup: "charts",
    browser: {
      path: "browser-host/?chart=cars-origin-scatterplot-facet",
      canvas: "#chart"
    }
  }),
  example({
    id: "cars-scatterplot",
    data: "cars",
    width: 640,
    height: 400,
    createProgram: createCarsScatterplot,
    docsGroup: "charts",
    browser: { path: "cars-scatterplot/", canvas: "#chart" }
  }),
  example({
    id: "cars-parallel-coordinates",
    data: "cars",
    width: 860,
    height: 500,
    createProgram: createCarsParallelCoordinates,
    docsGroup: "charts",
    browser: {
      path: "cars-parallel-coordinates/",
      canvas: "#chart",
      state: {
        global: "__carsParallelCoordinates",
        expected: { width: 860, height: 500, paths: 35, axes: 4 }
      }
    }
  }),
  example({
    id: "cars-origin-jitter",
    data: "cars",
    width: 640,
    height: 440,
    createProgram: createCarsOriginJitter,
    programDirectory: "point-jitter",
    testDirectory: "point-jitter",
    browser: { path: "point-jitter/", canvas: "#chart" }
  }),
  example({
    id: "gapminder-cluster-jitter",
    data: "gapminder",
    width: 680,
    height: 460,
    createProgram: createGapminderClusterJitter,
    programDirectory: "point-jitter",
    testDirectory: "point-jitter",
    browser: {
      path: "browser-host/?chart=gapminder-cluster-jitter",
      canvas: "#chart"
    }
  }),
  example({
    id: "annotated-imdb-scatterplot",
    data: "imdbSelected",
    width: 720,
    height: 460,
    createProgram: createAnnotatedImdbScatterplot,
    docsGroup: "charts",
    browser: { path: "annotated-imdb-scatterplot/", canvas: "#chart" }
  }),
  example({
    id: "dark-theme-scatterplot",
    data: {},
    width: 640,
    height: 400,
    createProgram: () => createDarkThemeScatterplot(),
    browser: {
      path: "browser-host/?chart=dark-theme-scatterplot",
      canvas: "#chart",
      state: {
        global: "__ggactionExample",
        expected: { id: "dark-theme-scatterplot", width: 640, height: 400 }
      }
    }
  }),
  example({
    id: "fitted-long-labels",
    data: {},
    width: 680,
    height: 420,
    createProgram: () => createFittedLongLabels(),
    docsGroup: "charts",
    browser: {
      path: "fitted-long-labels/",
      canvas: "#chart",
      state: {
        global: "__ggactionExample",
        expected: { id: "fitted-long-labels", width: 680, height: 420 }
      }
    }
  }),
  example({
    id: "gapminder-life-expectancy-heatmap",
    data: "gapminder",
    width: 760,
    height: 440,
    createProgram: createGapminderLifeExpectancyHeatmap,
    docsGroup: "charts",
    browser: {
      path: "gapminder-life-expectancy-heatmap/",
      canvas: "#chart"
    }
  }),
  example({
    id: "gapminder-development-trajectories",
    data: "gapminder",
    width: 760,
    height: 500,
    createProgram: createGapminderDevelopmentTrajectories,
    docsGroup: "charts",
    browser: {
      path: "gapminder-development-trajectories/",
      canvas: "#chart",
      state: {
        global: "__gapminderDevelopmentTrajectories",
        expected: { width: 760, height: 500, paths: 3 }
      }
    }
  }),
  example({
    id: "gapminder-country-labels",
    data: "gapminder",
    width: 760,
    height: 520,
    createProgram: createGapminderCountryLabels,
    browser: {
      path: "browser-host/?chart=gapminder-country-labels",
      canvas: "#chart"
    }
  }),
  example({
    id: "cars-polar-scatterplot",
    data: "cars",
    width: 520,
    height: 520,
    createProgram: createCarsPolarScatterplot,
    programDirectory: "polar-points",
    testDirectory: "polar-points",
    docsGroup: "charts",
    browser: { path: "polar-points/", canvas: "#chart" }
  }),
  example({
    id: "cars-polar-guides",
    data: "cars",
    width: 620,
    height: 620,
    createProgram: createCarsPolarGuides,
    programDirectory: "polar-guides",
    testDirectory: "polar-guides",
    docsGroup: "charts",
    browser: {
      path: "polar-guides/",
      canvas: "#chart",
      state: {
        global: "__polarGuides",
        expected: { width: 620, height: 620, points: 400, thetaLabels: 6, radialLabels: 5 }
      }
    }
  }),
  example({
    id: "gapminder-polar-trends",
    data: "gapminder",
    width: 760,
    height: 620,
    createProgram: createGapminderPolarTrends,
    testDirectory: "polar-line-radar",
    docsGroup: "charts",
    browser: {
      path: "gapminder-polar-trends/",
      canvas: "#chart",
      state: {
        global: "__gapminderPolarTrends",
        expected: { width: 760, height: 620, paths: 3, closed: false }
      }
    }
  }),
  example({
    id: "jobs-radar-chart",
    data: "jobs",
    width: 820,
    height: 650,
    createProgram: createJobsRadarChart,
    testDirectory: "polar-line-radar",
    docsGroup: "charts",
    browser: {
      path: "jobs-radar-chart/",
      canvas: "#chart",
      state: {
        global: "__jobsRadarChart",
        expected: { width: 820, height: 650, paths: 2, closed: true }
      }
    }
  }),
  example({
    id: "cars-origin-donut",
    data: "cars",
    width: 640,
    height: 500,
    createProgram: createCarsOriginDonut,
    testDirectory: "polar-arcs",
    docsGroup: "charts",
    browser: {
      path: "cars-origin-donut/",
      canvas: "#chart",
      state: {
        global: "__carsOriginDonut",
        expected: { width: 640, height: 500, paths: 3 }
      }
    }
  }),
  example({
    id: "gapminder-population-donut",
    data: "gapminder",
    width: 680,
    height: 520,
    createProgram: createGapminderPopulationDonut,
    testDirectory: "polar-arcs",
    docsGroup: "charts",
    browser: {
      path: "gapminder-population-donut/",
      canvas: "#chart",
      state: {
        global: "__gapminderPopulationDonut",
        expected: { width: 680, height: 520, paths: 6, rows: 62 }
      }
    }
  }),
  example({
    id: "nightingale-rose-chart",
    data: "nightingaleRose",
    width: 780,
    height: 640,
    createProgram: createNightingaleRoseChart,
    testDirectory: "polar-arcs",
    docsGroup: "charts",
    browser: {
      path: "nightingale-rose-chart/",
      canvas: "#chart",
      state: {
        global: "__nightingaleRoseChart",
        expected: { width: 780, height: 640, paths: 32 }
      }
    }
  }),
  example({
    id: "gapminder-radial-bars",
    data: "gapminder",
    width: 780,
    height: 640,
    createProgram: createGapminderRadialBars,
    testDirectory: "polar-arcs",
    docsGroup: "charts",
    browser: {
      path: "gapminder-radial-bars/",
      canvas: "#chart",
      state: {
        global: "__gapminderRadialBars",
        expected: { width: 780, height: 640, paths: 12 }
      }
    }
  }),
  example({
    id: "cars-line-chart",
    data: "cars",
    width: 720,
    height: 460,
    createProgram: createCarsLineChart,
    docsGroup: "charts",
    browser: { path: "cars-line-chart/", canvas: "#chart" }
  }),
  example({
    id: "cars-temporal-bar-line",
    data: "cars",
    width: 720,
    height: 440,
    createProgram: createCarsTemporalBarLine,
    docsGroup: "charts",
    browser: { path: "cars-temporal-bar-line/", canvas: "#chart" }
  }),
  example({
    id: "cars-histogram",
    data: "cars",
    width: 432,
    height: 460,
    createProgram: createCarsHistogram,
    docsGroup: "charts",
    browser: { path: "cars-histogram/", canvas: "#chart" }
  }),
  example({
    id: "jobs-grouped-bar",
    data: "jobs",
    width: 720,
    height: 460,
    createProgram: createJobsGroupedBar,
    docsGroup: "charts",
    browser: { path: "jobs-grouped-bar/", canvas: "#chart" }
  }),
  example({
    id: "jobs-horizontal-grouped-bar",
    data: "jobs",
    width: 760,
    height: 640,
    createProgram: createJobsHorizontalGroupedBar,
    docsGroup: "charts",
    browser: { path: "jobs-horizontal-grouped-bar/", canvas: "#chart" }
  }),
  example({
    id: "cars-regression-scatterplot",
    data: "cars",
    width: 760,
    height: 480,
    createProgram: createCarsRegressionScatterplot,
    docsGroup: "charts",
    browser: { path: "cars-regression-scatterplot/", canvas: "#chart" }
  }),
  example({
    id: "cars-multi-legend-layout",
    data: "cars",
    width: 760,
    height: 620,
    createProgram: createCarsMultiLegendLayout,
    docsGroup: "charts",
    browser: { path: "cars-multi-legend-layout/", canvas: "#chart" }
  }),
  example({
    id: "cars-density-area",
    data: "cars",
    width: 720,
    height: 500,
    createProgram: createCarsDensityArea,
    docsGroup: "charts",
    browser: { path: "cars-density-area/", canvas: "#chart" }
  }),
  example({
    id: "gapminder-horizon",
    data: "gapminder",
    width: 760,
    height: 300,
    createProgram: createGapminderHorizon,
    docsGroup: "charts",
    browser: { path: "gapminder-horizon/", canvas: "#chart" }
  }),
  example({
    id: "cars-acceleration-violins",
    data: "cars",
    width: 720,
    height: 520,
    createProgram: createCarsAccelerationViolins,
    docsGroup: "charts",
    browser: { path: "cars-acceleration-violins/", canvas: "#chart" }
  }),
  example({
    id: "cars-error-bar",
    data: "cars",
    width: 720,
    height: 460,
    createProgram: createCarsErrorBarOverlay,
    docsGroup: "charts",
    browser: { path: "cars-error-bar/", canvas: "#chart" }
  }),
  example({
    id: "cars-gradient-plot",
    data: "cars",
    width: 620,
    height: 460,
    createProgram: createCarsGradientPlot,
    docsGroup: "charts",
    browser: { path: "cars-gradient-plot/", canvas: "#chart" }
  }),
  example({
    id: "cars-box-plot",
    data: "cars",
    width: 360,
    height: 460,
    createProgram: createCarsBoxPlot,
    docsGroup: "charts",
    browser: { path: "cars-box-plot/", canvas: "#chart" }
  }),
  example({
    id: "gapminder-error-band",
    data: "gapminder",
    width: 760,
    height: 480,
    createProgram: createGapminderCurvedBoundaryErrorBand,
    docsGroup: "charts",
    browser: { path: "gapminder-error-band/", canvas: "#chart" }
  }),
  example({
    id: "gapminder-continuous-color-bars",
    data: "gapminder",
    width: 680,
    height: 380,
    createProgram: createMatchingPopulationColorBars,
    browser: {
      path: "browser-host/?chart=gapminder-continuous-color-bars",
      canvas: "#chart"
    }
  }),
  example({
    id: "gapminder-discretized-color-scales",
    data: "gapminder",
    width: 480,
    height: 312,
    createProgram: createGapminderQuantizeColorScale,
    browser: {
      path: "browser-host/?chart=gapminder-discretized-color-scales",
      canvas: "#chart"
    }
  }),
  example({
    id: "gapminder-temporal-discrete-scales",
    data: "gapminder",
    width: 456,
    height: 312,
    createProgram: createGapminderBandPointChart,
    browser: {
      path: "browser-host/?chart=gapminder-temporal-discrete-scales",
      canvas: "#chart"
    }
  }),
  example({
    id: "gapminder-transformed-scales",
    data: "gapminder",
    width: 456,
    height: 312,
    createProgram: createGapminderTransformedScaleScatterplot,
    browser: {
      path: "browser-host/?chart=gapminder-transformed-scales",
      canvas: "#chart"
    }
  }),
  example({
    id: "mark-selection-points",
    data: "cars",
    width: 760,
    height: 440,
    createProgram: createGroupedMaximumPointHighlight,
    programDirectory: "mark-selection",
    testDirectory: "mark-selection-points",
    docsGroup: "tutorials",
    browser: { path: "mark-selection/", canvas: "#points-chart" }
  }),
  example({
    id: "mark-selection-bars",
    data: "cars",
    width: 432,
    height: 460,
    createProgram: createTallestHistogramStackHighlight,
    programDirectory: "mark-selection",
    testDirectory: "mark-selection-bars",
    docsGroup: "tutorials",
    browser: { path: "mark-selection/", canvas: "#bars-chart" }
  }),
  example({
    id: "mark-selection-lines",
    data: "cars",
    width: 720,
    height: 460,
    createProgram: createJapanLineSeriesHighlight,
    programDirectory: "mark-selection",
    testDirectory: "mark-selection-lines",
    docsGroup: "tutorials",
    browser: { path: "mark-selection/", canvas: "#lines-chart" }
  })
]);

export function publicCharts(options = {}) {
  return PUBLIC_CHARTS.filter(chart =>
    (options.docsGroup === undefined || chart.docsGroup === options.docsGroup) &&
    (options.browser === undefined || Boolean(chart.browser) === options.browser)
  );
}


// Real-data documentation showcase. Each program composes already-qualified
// public chart families over a pinned dataset from data/ or data/showcase/.
export const SHOWCASE_CHARTS = Object.freeze([
  example({ id: "cars-mpg-bars", data: "cars", width: 760, height: 440, docsGroup: "showcase", createProgram: createCarsMpgBars,
    browser: { path: "browser-host/?chart=cars-mpg-bars", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "cars-mpg-bars", width: 760, height: 440 } } } }),
  example({ id: "gapminder-bubbles", data: "gapminder", width: 820, height: 500, docsGroup: "showcase", createProgram: createGapminderBubbles,
    browser: { path: "browser-host/?chart=gapminder-bubbles", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "gapminder-bubbles", width: 820, height: 500 } } } }),
  example({ id: "world-gdp-map", data: "worldCountries", width: 960, height: 540, docsGroup: "showcase", createProgram: createWorldGdpMap,
    browser: { path: "browser-host/?chart=world-gdp-map", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "world-gdp-map", width: 960, height: 540 } } } }),
  example({ id: "world-earthquakes-map", data: { countries: "worldCountries", earthquakes: "earthquakes" }, width: 960, height: 540, docsGroup: "showcase", createProgram: createWorldEarthquakesMap,
    browser: { path: "browser-host/?chart=world-earthquakes-map", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "world-earthquakes-map", width: 960, height: 540 } } } }),
  example({ id: "global-temperature-heatmap", data: "globalTemperatures", width: 960, height: 360, docsGroup: "showcase", createProgram: createGlobalTemperatureHeatmap,
    browser: { path: "browser-host/?chart=global-temperature-heatmap", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "global-temperature-heatmap", width: 960, height: 360 } } } }),
  example({ id: "us-births-calendar", data: "usBirths", width: 960, height: 250, docsGroup: "showcase", createProgram: createUsBirthsCalendar,
    browser: { path: "browser-host/?chart=us-births-calendar", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "us-births-calendar", width: 960, height: 250 } } } }),
  example({ id: "penguin-density-contours", data: "penguins", width: 760, height: 520, docsGroup: "showcase", createProgram: createPenguinDensityContours,
    browser: { path: "browser-host/?chart=penguin-density-contours", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "penguin-density-contours", width: 760, height: 520 } } } }),
  example({ id: "penguin-sankey", data: "penguins", width: 900, height: 520, docsGroup: "showcase", createProgram: createPenguinSankey,
    browser: { path: "browser-host/?chart=penguin-sankey", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "penguin-sankey", width: 900, height: 520 } } } }),
  example({ id: "country-similarity-network", data: "gapminder", width: 900, height: 640, docsGroup: "showcase", createProgram: createCountrySimilarityNetwork,
    browser: { path: "browser-host/?chart=country-similarity-network", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "country-similarity-network", width: 900, height: 640 } } } }),
  example({ id: "world-population-treemap", data: "gapminder", width: 960, height: 600, docsGroup: "showcase", createProgram: createWorldPopulationTreemap,
    browser: { path: "browser-host/?chart=world-population-treemap", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "world-population-treemap", width: 960, height: 600 } } } }),
  example({ id: "world-population-sunburst", programDirectory: "world-population-treemap", data: "gapminder", width: 760, height: 640, docsGroup: "showcase", createProgram: createWorldPopulationSunburst,
    browser: { path: "browser-host/?chart=world-population-sunburst", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "world-population-sunburst", width: 760, height: 640 } } } }),
  example({ id: "flare-radial-tree", data: "flare", width: 760, height: 760, docsGroup: "showcase", createProgram: createFlareRadialTree,
    browser: { path: "browser-host/?chart=flare-radial-tree", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "flare-radial-tree", width: 760, height: 760 } } } }),
  example({ id: "ibm-candlesticks", data: "ibmDaily", width: 960, height: 560, docsGroup: "showcase", createProgram: createIbmCandlesticks,
    browser: { path: "browser-host/?chart=ibm-candlesticks", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "ibm-candlesticks", width: 960, height: 560 } } } }),
  example({ id: "temperature-waterfall", data: "globalTemperatures", width: 900, height: 460, docsGroup: "showcase", createProgram: createTemperatureWaterfall,
    browser: { path: "browser-host/?chart=temperature-waterfall", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "temperature-waterfall", width: 900, height: 460 } } } }),
  example({ id: "gapminder-life-trails", data: "gapminder", width: 900, height: 520, docsGroup: "showcase", createProgram: createGapminderLifeTrails,
    browser: { path: "browser-host/?chart=gapminder-life-trails", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "gapminder-life-trails", width: 900, height: 520 } } } }),
  example({ id: "gapminder-country-table", data: "gapminder", width: 960, height: 700, docsGroup: "showcase", createProgram: createGapminderCountryTable,
    browser: { path: "browser-host/?chart=gapminder-country-table", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "gapminder-country-table", width: 960, height: 700 } } } }),
  example({ id: "penguin-mass-raincloud", data: "penguins", width: 900, height: 460, docsGroup: "showcase", createProgram: createPenguinMassRaincloud,
    browser: { path: "browser-host/?chart=penguin-mass-raincloud", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "penguin-mass-raincloud", width: 900, height: 460 } } } }),
  example({ id: "penguin-flipper-beeswarm", data: "penguins", width: 900, height: 460, docsGroup: "showcase", createProgram: createPenguinFlipperBeeswarm,
    browser: { path: "browser-host/?chart=penguin-flipper-beeswarm", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "penguin-flipper-beeswarm", width: 900, height: 460 } } } }),
  example({ id: "cars-mpg-ecdf", data: "cars", width: 900, height: 460, docsGroup: "showcase", createProgram: createCarsMpgEcdf,
    browser: { path: "browser-host/?chart=cars-mpg-ecdf", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "cars-mpg-ecdf", width: 900, height: 460 } } } }),
  example({ id: "life-expectancy-dumbbell", data: "gapminder", width: 900, height: 620, docsGroup: "showcase", createProgram: createLifeExpectancyDumbbell,
    browser: { path: "browser-host/?chart=life-expectancy-dumbbell", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "life-expectancy-dumbbell", width: 900, height: 620 } } } }),
  example({ id: "fertility-lollipop", data: "gapminder", width: 900, height: 520, docsGroup: "showcase", createProgram: createFertilityLollipop,
    browser: { path: "browser-host/?chart=fertility-lollipop", canvas: "#chart",
      state: { global: "__ggactionExample", expected: { id: "fertility-lollipop", width: 900, height: 520 } } } })
]);

export function publicChart(id) {
  const chart = PUBLIC_CHARTS.find(candidate => candidate.id === id);
  if (!chart) throw new Error(`Unknown public chart "${id}".`);
  return chart;
}

export function publicExamples(options = {}) {
  return [...SHOWCASE_CHARTS, ...PUBLIC_CHARTS, ...DOCUMENTATION_WORKFLOWS].filter(example =>
    (options.docsGroup === undefined || example.docsGroup === options.docsGroup) &&
    (options.browser === undefined || Boolean(example.browser) === options.browser)
  );
}
