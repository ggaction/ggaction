---
layout: default
title: Choose a Chart
---

# Choose a Chart

Start with the chart that expresses the data's meaning, then edit its parts through
lower-level actions. Every complete-chart action in the current declared catalog
appears below, including composition and deferred-construction entries.

{% include chart-example.html id="hierarchical-authoring" lead=true %}

Prepare a Canvas and explicit or unambiguous materialized data before a unit chart
facade. Repetition consumes a complete program. Box and Gradient constructors
can defer roles, so merely calling them does not necessarily produce a complete chart.

<!-- chart-picker:start -->

## Relationships and trends

| Task / input | Chart action | Package entry | Direct editor |
| --- | --- | --- | --- |
| One row per observation; x and y fields | [`createScatterPlot`](../reference/actions/charts-data.md#createscatterplot) | default, basic | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Ordered positions and measures; explicit aggregation when needed | [`createLinePlot`](../reference/actions/charts-data.md#createlineplot) | default, basic | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Ordered values and a baseline, or paired interval bounds | [`createAreaPlot`](../reference/actions/charts-data.md#createareaplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Finite quantitative observations for a fit and optional uncertainty | [`createRegressionPlot`](../reference/actions/charts-data.md#createregressionplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Angular and radial fields per observation | [`createPolarScatterPlot`](../reference/actions/charts-data.md#createpolarscatterplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Ordered angular/radial observations per path | [`createPolarLinePlot`](../reference/actions/charts-data.md#createpolarlineplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Long category/value rows or explicitly selected wide fields | [`createRadarPlot`](../reference/actions/charts-data.md#createradarplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`removeMark`](../reference/actions/marks.md#removemark) · [`editRadarPlot`](../reference/actions/charts-data.md#editradarplot) |
| Rows with two or more quantitative or ordinal dimensions | [`createParallelCoordinates`](../reference/actions/charts-data.md#createparallelcoordinates) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Positioned text from x/y fields and row content | [`createTextPlot`](../reference/actions/charts-data.md#createtextplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`removeMark`](../reference/actions/marks.md#removemark) |

## Comparisons and intervals

| Task / input | Chart action | Package entry | Direct editor |
| --- | --- | --- | --- |
| Categorical/measure roles, explicit summary, or ranged endpoints | [`createBarPlot`](../reference/actions/charts-data.md#createbarplot) | default, basic | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Category and measure per raw row, or an explicit summary | [`createDotPlot`](../reference/actions/charts-data.md#createdotplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) · [`editEndpointPlot`](../reference/actions/charts-data.md#editendpointplot) |
| Category, measure, and a finite baseline | [`createLollipopPlot`](../reference/actions/charts-data.md#createlollipopplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) · [`editEndpointPlot`](../reference/actions/charts-data.md#editendpointplot) |
| Category plus named start and end measurements | [`createDumbbellPlot`](../reference/actions/charts-data.md#createdumbbellplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`removeMark`](../reference/actions/marks.md#removemark) · [`editEndpointPlot`](../reference/actions/charts-data.md#editendpointplot) |
| Center and interval measurements or a statistical interval definition | [`createIntervalPlot`](../reference/actions/charts-data.md#createintervalplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`removeMark`](../reference/actions/marks.md#removemark) |

## Distributions

| Task / input | Chart action | Package entry | Direct editor |
| --- | --- | --- | --- |
| Quantitative observations; one bin policy; optional weights | [`createHistogram`](../reference/actions/charts-data.md#createhistogram) | default, basic | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Finite numeric observations and KDE decisions | [`createDensityPlot`](../reference/actions/statistics.md#createdensityplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) · [`editDensity`](../reference/actions/encodings.md#editdensity) · [`editAreaMark`](../reference/actions/marks.md#editareamark) |
| Numeric support observations; optional group and weight field | [`createECDFPlot`](../reference/actions/charts-data.md#createecdfplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) · [`editECDFPlot`](../reference/actions/charts-data.md#editecdfplot) |
| One categorical and one quantitative role; constructor may defer roles | [`createBoxPlot`](../reference/actions/statistics.md#createboxplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) · [`editBoxPlot`](../reference/actions/statistics.md#editboxplot) |
| Category and quantitative profile roles; constructor may defer roles | [`createGradientPlot`](../reference/actions/statistics.md#creategradientplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) · [`editGradientPlot`](../reference/actions/statistics.md#editgradientplot) |
| Category and quantitative measure; optional two-value split | [`createViolinPlot`](../reference/actions/statistics.md#createviolinplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) · [`editViolinPlot`](../reference/actions/statistics.md#editviolinplot) |
| One quantitative or temporal measure | [`createRugPlot`](../reference/actions/charts-data.md#createrugplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`removeMark`](../reference/actions/marks.md#removemark) |
| One measure, optionally with a categorical slot | [`createStripPlot`](../reference/actions/charts-data.md#createstripplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Category and measure for glyph-aware deterministic packing | [`createBeeswarmPlot`](../reference/actions/charts-data.md#createbeeswarmplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Shared category/measure rows for density, summary, and observations | [`createRaincloudPlot`](../reference/actions/charts-data.md#createraincloudplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) · [`editRaincloudPlot`](../reference/actions/charts-data.md#editraincloudplot) |

## Parts, radial values, and dense samples

| Task / input | Chart action | Package entry | Direct editor |
| --- | --- | --- | --- |
| Category counts or category sums for proportional sector angles | [`createPiePlot`](../reference/actions/charts-data.md#createpieplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Category counts or sums represented by sector area | [`createRosePlot`](../reference/actions/charts-data.md#createroseplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Category counts or sums represented by radial length | [`createRadialBarPlot`](../reference/actions/charts-data.md#createradialbarplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Pre-gridded cells or two raw quantitative fields for rectangular bins | [`createHeatmap`](../reference/actions/charts-data.md#createheatmap) | default, basic | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`switchMark`](../reference/actions/charts-data.md#switchmark) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Ordered quantitative/temporal x and foldable quantitative y | [`createHorizonPlot`](../reference/actions/statistics.md#createhorizonplot) | default | [`editPlot`](../reference/actions/charts-data.md#editplot) · [`removeMark`](../reference/actions/marks.md#removemark) · [`editHorizon`](../reference/actions/encodings.md#edithorizon) · [`editAreaMark`](../reference/actions/marks.md#editareamark) |

## Multiple views

| Task / input | Chart action | Package entry | Direct editor |
| --- | --- | --- | --- |
| One complete chart and an eligible shared ancestor field | [`facet`](../reference/actions/charts-data.md#facet) | default | [`editFacetSource`](../reference/actions/charts-data.md#editfacetsource) · [`editFacetHeaders`](../reference/actions/charts-data.md#editfacetheaders) · [`editFacetScales`](../reference/actions/charts-data.md#editfacetscales) · [`editFacetGuides`](../reference/actions/charts-data.md#editfacetguides) · [`editCompositionLayout`](../reference/actions/charts-data.md#editcompositionlayout) · [`removeFacet`](../reference/actions/charts-data.md#removefacet) |
| One complete chart plus row and column fields | [`facetGrid`](../reference/actions/charts-data.md#facetgrid) | default | [`editFacetSource`](../reference/actions/charts-data.md#editfacetsource) · [`editFacetHeaders`](../reference/actions/charts-data.md#editfacetheaders) · [`editFacetScales`](../reference/actions/charts-data.md#editfacetscales) · [`editFacetGuides`](../reference/actions/charts-data.md#editfacetguides) · [`editCompositionLayout`](../reference/actions/charts-data.md#editcompositionlayout) · [`removeFacet`](../reference/actions/charts-data.md#removefacet) |
| One eligible mark role and an ordered field list | [`repeatCharts`](../reference/actions/charts-data.md#repeatcharts) | default | [`editFacetSource`](../reference/actions/charts-data.md#editfacetsource) · [`editFacetHeaders`](../reference/actions/charts-data.md#editfacetheaders) · [`editFacetScales`](../reference/actions/charts-data.md#editfacetscales) · [`editFacetGuides`](../reference/actions/charts-data.md#editfacetguides) · [`editCompositionLayout`](../reference/actions/charts-data.md#editcompositionlayout) · [`removeFacet`](../reference/actions/charts-data.md#removefacet) |
| One complete chart plus a new independent chart; explicit shared scales and aligned plot frames | [`createAdjacentPlot`](../reference/actions/charts-data.md#createadjacentplot) | default | [`editCompositionLayout`](../reference/actions/charts-data.md#editcompositionlayout) · [`editCompositionScales`](../reference/actions/charts-data.md#editcompositionscales) · [`replaceCompositionChild`](../reference/actions/charts-data.md#replacecompositionchild) |
| Independent native plot on compatible existing coordinates and measurement units | [`createLayerPlot`](../reference/actions/charts-data.md#createlayerplot) | default | [`encodeColor`](../reference/actions/encodings.md#encodecolor) · [`encodeOpacity`](../reference/actions/encodings.md#encodeopacity) · [`removeMark`](../reference/actions/marks.md#removemark) |

## Hierarchies and networks

| Task / input | Chart action | Package entry | Direct editor |
| --- | --- | --- | --- |
| Typed hierarchy and an explicit tree layout | [`createTreePlot`](../reference/actions/charts-data.md#createtreeplot) | default | [`editTreePlot`](../reference/actions/charts-data.md#edittreeplot) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Typed hierarchy and an explicit rectangular layout | [`createTreemapPlot`](../reference/actions/charts-data.md#createtreemapplot) | default | [`editTreemapPlot`](../reference/actions/charts-data.md#edittreemapplot) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Explicit node and edge tables with a stored graph layout | [`createGraphPlot`](../reference/actions/charts-data.md#creategraphplot) | default | [`editGraphPlot`](../reference/actions/charts-data.md#editgraphplot) · [`removeMark`](../reference/actions/marks.md#removemark) |
| Typed hierarchy and a partition layout projected as rectangles or sectors | [`createPartitionPlot`](../reference/actions/charts-data.md#createpartitionplot) | default | [`editPartitionPlot`](../reference/actions/charts-data.md#editpartitionplot) · [`removeMark`](../reference/actions/marks.md#removemark) |

<!-- chart-picker:end -->

## Specialized chart families

These families own their own layout or resource and are edited with their paired
`edit*` action. They are available from `ggaction`, not `ggaction/basic`.

| Task / input | Start with | Guide |
| --- | --- | --- |
| Civil-day aggregates in week/weekday cells | `createCalendarLayout` → `createCalendarPlot` | [Calendar](./calendar.md) |
| Scalar grid or 2D point density as levels or bands | `createContourData` / `createDensityContourData` → `createContourMark` | [Contours](./contours.md) |
| Open/high/low/close per row | `createOHLCPlot` | [OHLC](./ohlc.md) |
| Ordered stages as trapezoids | `createPyramidPlot` | [Pyramid](./pyramid.md) |
| Formatted rows with in-cell bars and sparklines | `createTablePlot` | [Table](./table.md) |
| Ribbon whose pixel width varies per sample | `createTrailPlot` | [Trail](./trail.md) |
| Signed contributions, subtotals and totals | `createWaterfallPlot` | [Waterfall](./waterfall.md) |
| Explicit node and edge tables with conserved quantities | `createFlowData` → `layoutFlow` → `createFlowLinks` + `createFlowNodes` | [Flows and Sankey](./flows.md) |
| Parent/child rows, nested children or grouped paths | `createHierarchyData` → `layoutHierarchy` → `createTreePlot` / `createTreemapPlot` / `createPartitionPlot` | [Hierarchy](./hierarchy.md), [Partition](./partition.md) |
| Nodes and edges, observed or inferred | `createGraphData` → `layoutGraph` → `createGraphPlot` | [Graphs](./graphs.md), [Edge routes](./edge-routes.md) |
| GeoJSON or TopoJSON features | `createGeometryData` → `createProjection` → `createGeoShapeMark` | [Geometry and maps](./geometry.md) |

## Compose or refine

`hconcat` and `vconcat` are exported functions for arranging independent complete
programs; they are not methods in the direct action catalog. Facet and repeat methods
retain a source recipe. Use the [composition overview](./composition.md) to choose.

The [five basic Cartesian facades](./basic-charts.md) are a compact starting subset.
For intervals added to existing layers, use [Error Bar](./error-bars.md) or
[Error Band](./error-bands.md), which add interval layers to a chart.
See [hierarchical authoring](../tutorials/hierarchical-authoring.md)
for one chart authored and edited at several levels.

The table's H0–H4 values are [catalog role tags](../tutorials/hierarchical-authoring.md#catalog-role-tags),
separate from the relative action hierarchy and from package exposure.

## Three independent choices

**H0–H4 catalog role tags** group related authoring tasks; the actual hierarchy
comes from the smaller actions an action composes. **API layer** describes
user-facing, advanced, or primitive exposure. **Package entry** describes availability
from the full or basic import. A higher-level action is not automatically part of the
smaller package, and a low-level domain action is not automatically an extension primitive.

## Related

[Authoring conventions](../concepts/authoring-conventions.md) · [Data grain](./data/policies.md) ·
[All chart examples](../gallery/all.md)
