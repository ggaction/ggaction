---
layout: default
title: Program and Rendering Functions
description: Create, compose, render, and inspect programs without confusing package functions with chainable actions.
---

# Program and Rendering Functions

## Program functions

Package-level functions create, compose, or render programs. They are not
chainable methods. `hconcat` and `vconcat` create a new composition program and
record their wrapped composition action and children in its trace. They leave
input programs unchanged. `chart` starts an empty trace; rendering reads the
concrete graphics without recording an authoring action.

<!-- BEGIN GENERATED RUNTIME SIGNATURES -->
### Exact TypeScript signatures

These blocks are generated from the declaration file owned by each package entry.

#### `ggaction`

[Complete declaration and relative dependencies](../types/index.d.ts)

```typescript
export type { CreateGeoRouteDataOptions, EditGeoRouteDataOptions, GeoRouteResource } from "./program.js";
export type { GeoCameraOperation, NavigateProjectionOptions, ProjectionViewport } from "./program.js";
export type { GeoAnnotationAnchor, GeoAnnotationOptions, EditGeoAnnotationOptions, GeoAnnotationBinding } from "./program.js";
export type { GeoMarkCapacity, GeoMarkStyleOptions, GeoSourceMarkOptions, GeoShapeMarkOptions, GeoPointMarkOptions, GeoLineMarkOptions, GraticuleOptions, EditGeoShapeMarkOptions, EditGeoPointMarkOptions, EditGeoLineMarkOptions, EditGraticuleOptions, GeoMarkBinding, SemanticNativeCoordinate, SemanticGeoCoordinate, CreateNativeCoordinateOptions } from "./program.js";
export type { TableCellPaint, TableLabelPaint, TableBandPaint, TableSparklinePaint, TableFooterOptions, TableSparklineCell, TableColumn, CreateTablePlotOptions, EditTablePlotOptions } from "./program.js";
export type { TrailBodyPaint, TrailPosition, TrailPlotOptions, CreateTrailPlotOptions, EditTrailPlotOptions } from "./program.js";
export type { WaterfallBarPaint, WaterfallConnectorPaint, WaterfallLabelPaint, WaterfallX, WaterfallColor, WaterfallWidth, CreateWaterfallPlotOptions, EditWaterfallPlotOptions } from "./program.js";
export type { OHLCBodyPaint, OHLCStemPaint, OHLCLabelPaint, OHLCX, OHLCColor, OHLCWidth, CreateOHLCPlotOptions, EditOHLCPlotOptions } from "./program.js";
export type { GeometryJSONValue, GeometryPosition, GeographicGeometry, GeometryFeature, GeoJSONInput, TopologyGeometry, TopoJSONInput, GeometryLimits, GeometryFeatureKey, CreateGeometryDataOptions, EditGeometryDataOptions, GeometrySourceResource } from "./program.js";
export type { ProjectionType, ProjectionPlaneParameters, ProjectionSphereParameters, ProjectionParameters, ProjectionFitOptions, CreateProjectionOptions, EditProjectionOptions, ProjectionResource } from "./program.js";
export type { PyramidStagePaint, PyramidLabelPaint, PyramidColor, PyramidLayoutOptions, CreatePyramidPlotOptions, EditPyramidPlotOptions } from "./program.js";
export type { CalendarDayOptions, CalendarDefinition, CreateCalendarLayoutOptions, CalendarLayoutPatch, CalendarCell, CalendarLayoutResult, CalendarLayoutResource, CalendarCellPaint, CalendarBoundaryPaint, CalendarLabelPaint, CalendarLabelRole, CalendarPlotOptions, EditCalendarPlotOptions } from "./program.js";
export type { ContourGridFrame, ContourGrid, ContourDensityDefinition, CreateContourDataOptions, CreateDensityContourDataOptions, EditContourDataOptions, ContourPolygon, ContourResult, ContourResource, ContourMarkOptions, EditContourMarkOptions } from "./program.js";
export type { FlowDefinition, CreateFlowDataOptions, EditFlowDataOptions, FlowNodeTotals, FlowResource, FlowLayoutOptions, LayoutFlowOptions, FlowLayoutNode, FlowLayoutEdge, FlowLayoutResource, FlowBodyPaint, FlowLabelPaint, FlowLabelsOptions, FlowNodesOptions, FlowLinksOptions, EditFlowNodesOptions, EditFlowLinksOptions } from "./program.js";
export type { ImageResourceSource, CreateImageResourceRequest, ReplaceImageResourceRequest, ImageResourceRequest, ImageResourceHost,
  PreparedImageResource, ApplyImageResourceOptions, ImageRef, ImageResource, ImageMarkOptions, CreateImageMarkOptions, EditImageMarkOptions } from "./program.js";
import type { CreateImageResourceRequest, ReplaceImageResourceRequest, ImageResourceRequest, ImageResourceHost, PreparedImageResource } from "./program.js";
import type { AnyCanvasTransitionScene } from "./scene.js";
export type { ConcreteImage, ImageMimeType, PreparedImageRendering, ImageRenderingHost, CanvasRenderOptions } from "./program.js";
import type { PreparedImageRendering, ImageRenderingHost, CanvasRenderOptions } from "./program.js";
export type { PartitionPlotOptions, EditPartitionPlotOptions, PartitionViewState } from "./program.js";
export type { HierarchyValueMode, HierarchySource, CreateHierarchyDataOptions, EditHierarchyDataOptions, HierarchyOrder, HierarchyTreeOptions, HierarchyTreemapOptions, LayoutHierarchyOptions, EditLayoutOptions, RemoveStoredResourceOptions, HierarchyNode, HierarchyModel, HierarchyResource, HierarchyRectangle, HierarchyTreeResult, HierarchyPartitionResult, HierarchyTreemapResult, HierarchyLayoutResource, HierarchyNodeTarget, HierarchyBodyPaint, HierarchyNodePaint, HierarchyLabelPaint, HierarchyLabelsOptions, TreePlotOptions, EditTreePlotOptions, TreemapPlotOptions, EditTreemapPlotOptions } from "./program.js";
export type { ConditionalEncodingOptions } from "./program.js";
export type { GraphKeyField, ObservedGraphDefinition, CreateGraphDataOptions, EditGraphDataOptions, GraphNode, GraphEdge, GraphModel, GraphResource } from "./program.js";
export type { GraphPosition, GraphPin, GraphLayoutLimits, GraphFixedOptions, GraphCircularOptions, GraphForceOptions, LayoutGraphOptions, GraphLayoutResource } from "./program.js";
export type { GraphNodePaint, GraphEdgePaint, GraphLabelPaint, GraphLabelsOptions, GraphPlotOptions, EditGraphPlotOptions } from "./program.js";
export type { EdgeRouteMethod, EdgeRouteLimits, EdgeRouteCommonOptions, HierarchicalEdgeRouteOptions, ForceDirectedEdgeRouteOptions, EdgePathRouteOptions, EdgeRouteDefinition, BundleGraphEdgesOptions, EditEdgeRouteOptions, PreparedGraphEdgeRoutes, ApplyGraphEdgeRoutesOptions, PreparedGraphEdgeRoutesUpdate, ApplyGraphEdgeRoutesUpdateOptions, EdgeRoutePoint, EdgeRouteVector, EdgeRouteResult, EdgeRouteResource, EdgeRouteResourceV2, EdgeRouteExecution } from "./program.js";
export type { ParameterType, ParameterValue, ParameterRef, ParameterResource, CreateParameterOptions, EditParameterOptions, RemoveParameterOptions, ComputedExpressionV1, ComputedExpressionV2, ExpressionNode, ExpressionCall } from "./program.js";
export type { RowKeyScalar, RowKey, DataKeyOptions, DataKeySpec, InputRowRef, RowLineage, InputRef, StoredResourceKind, PersistentSelectionResource, GraphicIdentity, GraphicLineageRef } from "./program.js";
export type { DataSourceValue, DataParseDirective, DataParse, DataSource, CreateDataUpdateRequest,
  ReviseDataUpdateRequest, ParameterDataUpdateRequest, DataUpdateRequest, DataSourceResponse,
  DataUpdateHost, PreparedDataUpdate, ApplyDataUpdateOptions, DataSourceProvenance,
  DataSourceReceipt, DataSourceResource } from "./program.js";
import type { ChartProgram, CompositionOptions, DataUpdateRequest, CreateDataUpdateRequest,
  ReviseDataUpdateRequest, ParameterDataUpdateRequest, DataUpdateHost, PreparedDataUpdate } from "./program.js";

export type {
  CreateOverlayOptions,
  EditOverlayOptions,
  OverlayLineAppearance,
  OverlayPointAppearance,
  LinearNiceCountOptions,
  AxisTickRounding,
  ArcInnerRadius,
  PieRadiusChannel,
  TextMetricFontWeight,
  TextMeasurement,
  TextMetricsProfile,
  ApplyTextMetricsOptions,
  ReviseDataOptions,
  ActionOptions,
  AxisFormat,
  AxisFormatString,
  RotationInput,
  RotationUnit,
  GuideOffsetReset,
  NumericFormatString,
  UtcFormatString,
  ValueFormat,
  AxisLabelOptions,
  AxisLabelLayoutOptions,
  AxisLabelStyleOptions,
  AxisLineStyleOptions,
  AxisTickOptions,
  CartesianGuideDashMap,
  AxisTicksAndLabelsOptions,
  AxisTickStyleOptions,
  AxisTitleOptions,
  AxisTitleOffset,
  AxisValue,
  DisplayLabelMap,
  DisplayLabelOptions,
  BarWidthOptions,
  BoxPlotOptions,
  CreateBoxPlotOptions,
  BoxPlotSummaryFields,
  BinnedHeatmapColorOptions,
  BinnedHeatmapOptions,
  BinnedHeatmapPositionChannel,
  Bin2DAssignment,
  Bin2DCounts,
  Bin2DDataOptions,
  Bin2DExtent,
  Bin2DOutputFields,
  BinDataOptions,
  BinDataOutputFields,
  BindMarkDataOptions,
  RemoveResourceOptions,
  CanvasOptions,
  ResponsiveCanvasOptions,
  ResponsiveLabelOptions,
  FitCanvasOptions,
  PivotColumn,
  PivotNumericOperation,
  PivotDataOptions,
  DatasetPivotTransform,
  EditPivotDataOptions,
  FoldDataOptions,
  FoldDataOutputFields,
  CategoricalEncodingOptions,
  CategoryOrder,
  CategoryOrderSummary,
  CategoryValue,
  ColorLayout,
  SeriesLayoutOptions,
  BasicSeriesLayoutOptions,
  StrokeStyleDetails,
  RectStyleDetails,
  CreateAreaPlotOptions,
  AreaPlotIndependentChannel,
  AreaPlotMeasureChannel,
  ColorEncodingOptions,
  StrokeEncodingOptions,
  EncodeChannelsOptions,
  EncodingChannelAssignments,
  SizeEncodingOptions,
  ShapeEncodingOptions,
  AngleEncodingOptions,
  CompleteAxisOptions,
  NamedCompleteAxis,
  ConcatCompositionSpec,
  CompositionAlign,
  CompositionShares,
  ScopedActionTarget,
  ActionTargetList,
  TargetedOptions,
  EditCompositionScalesOptions,
  AdjacentPlotSpecification,
  CreateAdjacentPlotOptions,
  CompositionOptions,
  EditFacetSourceOptions,
  RemoveFacetOptions,
  FacetHeaderRole,
  FacetHeaderSide,
  FacetHeaderAlign,
  CompositionPadding,
  CompositionProgramEntry,
  CompositionSpec,
  ComputedDataOptions,
  ComputedExpression,
  CompleteDataOptions,
  CalendarDayDomain,
  ImputedDataOptions,
  NormalizedDataOptions,
  NormalizeBaseline,
  NormalizeMethod,
  NormalizeZeroDenominator,
  ChartProgram,
  ConcretePathCommand,
  CurveInterpolation,
  CreateDerivedDataOptions,
  CreateAxesOptions,
  PolarAxisTickSelection,
  ParallelAxisTickSelection,
  ParallelAxisTicksOptions,
  ParallelAxisLabelsOptions,
  ParallelAxisTitleOptions,
  ParallelAxisComponentsOptions,
  CreateParallelAxisOptions,
  EditParallelAxisOptions,
  ParallelAxesOptions,
  RemoveParallelAxisOptions,
  CreateThetaAxisLineOptions,
  CreateRadialAxisLineOptions,
  CreateThetaAxisTicksOptions,
  CreateRadialAxisTicksOptions,
  CreateThetaAxisLabelsOptions,
  ThetaAxisLabelOptions,
  ThetaTicksAndLabelsOptions,
  CompleteThetaAxisOptions,
  EditThetaAxisOptions,
  CreateRadialAxisLabelsOptions,
  CreateThetaAxisTitleOptions,
  CreateRadialAxisTitleOptions,
  CreateCoordinateOptions,
  CoordinateAspect,
  CoordinateAspectAlign,
  PolarFrameCenter,
  PolarFrameRadius,
  PolarFrameOptions,
  EditCoordinateOptions,
  CreateGuidesOptions,
  CreateGridOptions,
  CreateBarPlotOptions,
  SwitchCategoryMarkOptions,
  EditPlotOptions,
  SwitchMarkOptions,
  PlotKind,
  BarRangePositionChannel,
  CreateHeatmapOptions,
  CreateHistogramOptions,
  CreatePiePlotOptions,
  CreateRosePlotOptions,
  CreateRadialBarPlotOptions,
  MeasuredRadialGuideOptions,
  MeasuredRadiusScaleOptions,
  RadialMapping,
  RadialEncodingOptions,
  RadiusScaleOptions,
  CreateDensityPlotOptions,
  CreateHorizonPlotOptions,
  HorizonPlotGuideOptions,
  DensityPlotGuideOptions,
  DensityPlotLegendOptions,
  PieCategory,
  PieColor,
  PieLegendOptions,
  CreateRegressionBandOptions,
  CreateRegressionLineOptions,
  CreateLinePlotOptions,
  CreatePolarLinePlotOptions,
  CreatePolarScatterPlotOptions,
  CreateRadarPlotOptions,
  CreateRugPlotOptions,
  CreateStripPlotOptions,
  CreateBeeswarmPlotOptions,
  RaincloudDensityOptions,
  RaincloudBoxSummaryOptions,
  RaincloudIntervalSummaryOptions,
  RaincloudSummaryOptions,
  RaincloudPointAppearanceOptions,
  RaincloudPointsOptions,
  CreateRaincloudPlotOptions,
  EditRaincloudPlotOptions,
  BeeswarmPackingOptions,
  RadarCategoryChannel,
  RadarCategoryScaleOptions,
  RadarCategoryValue,
  RadarWideOptions,
  RugGuideOptions,
  RugMeasureChannel,
  RugTickOptions,
  StripCategoryChannel,
  StripBandJitterOptions,
  StripJitterOptions,
  StripPixelJitterOptions,
  CreateParallelCoordinatesOptions,
  CreateScatterPlotOptions,
  CreateTextPlotOptions,
  CreateIntervalPlotOptions,
  CreateRegressionPlotOptions,
  CreateDotPlotOptions,
  CreateLollipopPlotOptions,
  CreateDumbbellPlotOptions,
  EditEndpointPlotOptions,
  CreateECDFPlotOptions,
  EditECDFPlotOptions,
  EndpointCategoryChannel,
  EndpointSeriesChannel,
  PartOfWholeMeasure,
  EndpointValueChannel,
  EndpointPlotSummary,
  EndpointLabelOptions,
  IntervalPlotErrorBarOptions,
  RegressionPlotPositionChannel,
  CreateScaleOptions,
  DashPattern,
  DashScaleOptions,
  DashStyle,
  DatasetDensityTransform,
  DatasetECDFResolvedGroup,
  DatasetECDFTransform,
  ECDFOutputFields,
  ECDFDataOptions,
  DatasetComputedTransform,
  DatasetCompleteTransform,
  DatasetImputedTransform,
  DatasetNormalizedTransform,
  DatasetHorizonTransform,
  DensityPlacement,
  BaselineDensityPlacement,
  CategoryDensityPlacement,
  DensityPlacementSide,
  DensityPlacementSeries,
  DensityPlacementSplit,
  DensityPlacementWidth,
  DensityWidthResolution,
  DatasetBin2DOutputFields,
  DatasetBin2DTransform,
  DatasetFilterTransform,
  DatasetFoldTransform,
  DatasetIntervalOutputFields,
  DatasetIntervalTransform,
  DatasetTimeUnitTransform,
  DatasetWindowOperation,
  DatasetWindowSort,
  DatasetWindowTransform,
  DurationWindowFrame,
  DurationWindowUnit,
  DatasetRegressionTransform,
  DatasetRegressionStatisticsTransform,
  DatasetScalar,
  StatisticalWeight,
  DatasetStackTransform,
  DatasetTransform,
  RequestedDatasetTransform,
  DerivedDataDependents,
  EditDerivedDataOptions,
  EditGraphicsOptions,
  EditBin2DDataOptions,
  EditComputedDataOptions,
  EditFilteredDataOptions,
  EditFoldDataOptions,
  EditSummaryDataOptions,
  EditBinDataOptions,
  EditTimeUnitDataOptions,
  EditWindowDataOptions,
  EditDensityDataOptions,
  EditStackDataOptions,
  EditRegressionDataOptions,
  EditRegressionStatisticsDataOptions,
  EditIntervalDataOptions,
  EditECDFDataOptions,
  EditNormalizedDataOptions,
  EditCompleteDataOptions,
  EditImputedDataOptions,
  EditHorizonOptions,
  EditCompositionLayoutOptions,
  EditFacetHeadersOptions,
  FacetHeadersOptions,
  FacetHeaderTitleOptions,
  EditAxesOptions,
  EditAxisOptions,
  EditGradientPlotOptions,
  EditViolinPlotOptions,
  EditGridDirectionsOptions,
  EditGridOptions,
  EditErrorBandBoundaryOptions,
  EditErrorBandOptions,
  EditErrorBarOptions,
  RuleStyleOptions,
  EditBoxPlotOptions,
  EditLegendBorderOptions,
  EditLegendLabelsOptions,
  EditLegendLayoutOptions,
  EditLegendSymbolsOptions,
  EditLegendTitleOptions,
  EditScaleOptions,
  EditXScaleOptions,
  EditYScaleOptions,
  EditParallelScaleOptions,
  EditThetaScaleOptions,
  EditRScaleOptions,
  EditColorScaleOptions,
  EditStrokeScaleOptions,
  EditSizeScaleOptions,
  EditOpacityScaleOptions,
  EditShapeScaleOptions,
  EditStrokeWidthScaleOptions,
  EditStrokeDashScaleOptions,
  EditSemanticOptions,
  FieldType,
  FillPaint, MarkOutline, MarkShadow, BlendMode,
  PatternPaint,
  RadialGradientPaint,
  FacetCompositionSpec,
  FacetGap,
  FacetGuideOptions,
  FacetOptions,
  FacetTopLaneMode,
  FacetGridOptions,
  FacetGridRole,
  FacetScaleResolution,
  FacetScaleResolutions,
  GraphicClipRect,
  GraphicClipPath,
  GraphicClip,
  PathFillRule,
  GraphicObject,
  GraphicSpec,
  GraphicType,
  GraphicCircleAppearance,
  GraphicCircleBatchProperties,
  GraphicPathAppearance,
  GraphicPathBatchProperties,
  GraphicBlendSource,
  GraphicWeightedBlendProperties,
  GroupEncodingOptions,
  GradientPlotAppearanceOptions,
  GradientPlotCenterOptions,
  GradientPlotDensityOptions,
  GradientPlotOptions,
  CreateGradientPlotOptions,
  GradientPlotPositionChannel,
  ViolinPlotAreaOptions,
  ViolinPlotColorOptions,
  ViolinPlotDensityOptions,
  ViolinPlotOptions,
  CreateViolinPlotOptions,
  ViolinPlotPositionChannel,
  ViolinPlotSplitOptions,
  LinearGradientPaint,
  LinearGradientPoint,
  LinearGradientStop,
  GridDirectionOptions,
  HeatmapBaseOptions,
  HeatmapBinOptions,
  HistogramEncodingOptions,
  HorizonEncodingOptions,
  HorizonMissingPolicy,
  HorizonOutputFields,
  HorizonOverflowPolicy,
  HorizonPaletteOptions,
  HorizonResolution,
  HorizonXEncoding,
  HorizonYEncoding,
  HighlightMarksOptions,
  JitterMaxOffset,
  JitterPointsOptions,
  PointPackingMaxOffset,
  PackPointsOptions,
  RemovePointPackingOptions,
  LabelLayoutAxis,
  LabelLayoutBounds,
  LabelLayoutOptions,
  LabelLeaderOptions,
  LegendOptions,
  LegendChannel,
  LegendBlockTextPatch,
  LegendBlockSymbolPatch,
  EditLegendBlockOptions,
  EditLegendOptions,
  ContinuousColorInterpolation,
  ContinuousColorScaleOptions,
  OpacityEncodingOptions,
  OpacityScaleOptions,
  OrderCategoriesOptions,
  OffsetScaleOptions,
  OffsetScaleEditPatch,
  EditXOffsetScaleOptions,
  EditYOffsetScaleOptions,
  PathOrderEncodingOptions,
  ParallelCoordinatesEncodingOptions,
  ParallelDimension,
  ParallelMissingPolicy,
  PointShape,
  PointPolygonShape,
  PreGriddedHeatmapOptions,
  MarkSelector,
  MarkGraphicProperty,
  Palette,
  PaletteName,
  NonPointQuantitativePositionScaleOptions,
  PositionEncodingOptions,
  YPositionEncodingOptions,
  RulePositionEncodingOptions,
  SecondaryPositionEncodingOptions,
  RegressionBandOptions,
  RegressionDataOptions,
  RegressionStatisticsDataOptions,
  RegressionInterval,
  RegressionMethod,
  RegressionOptions,
  RectMarkOptions,
  ReplaceCompositionChildOptions,
  InsertCompositionChildOptions,
  DensityAxisScale,
  RemoveCompositionChildOptions,
  ReorderCompositionChildrenOptions,
  RepeatChartsOptions,
  EditRegressionOptions,
  EditRectMarkOptions,
  RemoveAxisOptions,
  RemoveCategoryOrderOptions,
  RemoveGridOptions,
  RemoveJitterOptions,
  RemoveLabelLayoutOptions,
  RemoveLegendOptions,
  RemoveMarkOptions,
  RemoveChartNoteOptions,
  RemoveGuidesOptions,
  MissingPolicy,
  PathMissingPolicy,
  RemovePathOrderOptions,
  RemoveRegressionOptions,
  ScaleRange,
  ScaleOptions,
  ScaleType,
  ShapeScaleOptions,
  SizeScaleOptions,
  CategoricalSizeScaleOptions,
  StackMode,
  StackDataMode,
  StackDataOptions,
  StackDataOutputFields,
  BootstrapMeanIntervalMethod,
  MeanConfidenceIntervalMethod,
  SummaryAggregateOptions,
  SummaryDataOptions,
  YStackMode,
  SemanticCoordinate,
  SemanticDataset,
  SemanticLayer,
  SemanticScale,
  SemanticSpec,
  SelectMarksOptions,
  MarkSelectionSelector,
  SelectionRegionAxis,
  SelectionRegion,
  StrokeDashEncodingOptions,
  StrokeWidthEncodingOptions,
  StrokeWidthScaleOptions,
  ThetaEncodingOptions,
  ThetaScaleOptions,
  TimeUnit,
  TimeUnitDataOptions,
  RowWindowFrame,
  TemporalInputUnit,
  ThemeDefinition,
  ThemeName,
  ThemeTokens,
  ApplyThemeOptions,
  TraceNode,
  PlotRecord,
  PlotRecordRoles,
  MaterializationConfigs,
  TitleOptions,
  EditTitleOptions,
  EditTextMarkOptions,
  TitleTextStyleOptions,
  TextEncodingOptions,
  TextFormat,
  TextMarkOptions,
  DatumPositionEncodingOptions,
  CreateMarkLabelsOptions,
  EditMarkLabelPlacementOptions,
  EditMarkLabelSelectionOptions,
  MarkLabelAnchor,
  MarkLabelPlacement,
  MarkLabelPlacementLeaderOptions,
  MarkLabelSelectionOptions,
  RemoveMarkLabelsOptions,
  CreateAnnotationOptions,
  EditAnnotationOptions,
  ReferenceStatistic,
  CreateStatisticalReferenceOptions,
  CreateReferenceLineOptions,
  CreateReferenceBandOptions,
  XAxisPosition,
  YAxisPosition,
  WindowDataOptions,
  WindowFrame,
  WindowOperation,
  WindowSort,
  WindowSortOrder,
  XOffsetEncodingOptions
} from "./program.js";

// Every type program.d.ts exports is part of the package surface (test/contracts/type-reexports.test.js).
export type {
  AggregateOperation,
  ApplyInferredGraphOptions,
  BandPositionScaleOptions,
  BasicShapeChannel,
  BasicSizeChannel,
  BasicStrokeDashChannel,
  BoxPlotCategoryChannel,
  BoxPlotMeasureChannel,
  BoxPlotPositionChannel,
  BoxPlotWhisker,
  CartesianAxisLabelColorMap,
  CartesianAxisLabelStyleOptions,
  CartesianAxisTickStyleOptions,
  CategoricalColorScaleOptions,
  CategoricalPositionScaleOptions,
  CategoryValueRoleWords,
  CompletePolarAxisOptions,
  CompleteRadialAxisOptions,
  ConfidenceIntervalMethod,
  CreateAreaPlotOwnOptions,
  CreateBarPlotOwnOptions,
  CreateBeeswarmPlotOwnOptions,
  CreateDataOptions,
  CreateDensityPlotOwnOptions,
  CreateDotPlotOwnOptions,
  CreateDumbbellPlotOwnOptions,
  CreateECDFPlotOwnOptions,
  CreateHeatmapOwnOptions,
  CreateHistogramOwnOptions,
  CreateHorizonPlotOwnOptions,
  CreateIntervalPlotOwnOptions,
  CreateLayerPlotOptions,
  CreateLinePlotOwnOptions,
  CreateLollipopPlotOwnOptions,
  CreateOHLCPlotOwnOptions,
  CreatePiePlotOwnOptions,
  CreatePolarLinePlotOwnOptions,
  CreatePolarScatterPlotOwnOptions,
  CreatePyramidPlotOwnOptions,
  CreateRadarPlotOwnOptions,
  CreateRaincloudPlotOwnOptions,
  CreateRegressionPlotOwnOptions,
  CreateRosePlotOwnOptions,
  CreateRugPlotOwnOptions,
  CreateScatterPlotOwnOptions,
  CreateStripPlotOwnOptions,
  CreateTextPlotOwnOptions,
  CreateTrailPlotOwnOptions,
  CreateWaterfallPlotOwnOptions,
  DatasetBinTransform,
  DatasetFieldLineage,
  DatasetFlattenTransform,
  DatasetLookupTransform,
  DatasetSchema,
  DatasetSchemaField,
  DatasetSortTransform,
  DatasetStorageType,
  DatasetSummaryTransform,
  DensityDataOptions,
  DensityEncodingOptions,
  DensityKernel,
  DensityNormalization,
  DiscoveredNativeRouteAction,
  DiscretizedColorScaleOptions,
  EditDensityOptions,
  EditFlattenDataOptions,
  EditLookupDataOptions,
  EditMarkSelectionOptions,
  EditPolarAxisOptions,
  EditPolarGridOptions,
  EditRadarPlotOptions,
  EditRadialAxisOptions,
  EditSortedDataOptions,
  EndpointPositionRole,
  ErrorBandExplicitIntervalChannel,
  ErrorBandIntervalChannel,
  ErrorBandOptions,
  ErrorBandPositionChannel,
  ErrorBandStatisticalIntervalChannel,
  ErrorBarExplicitIntervalChannel,
  ErrorBarIntervalChannel,
  ErrorBarOffsetChannel,
  ErrorBarOptions,
  ErrorBarPositionChannel,
  ErrorBarStatisticalIntervalChannel,
  ExpressionFilterOptions,
  FilterComparison,
  FilterDataOptions,
  FilterMarksOptions,
  FilterModeOptions,
  FilterRange,
  FilterRangePatch,
  FlattenDataOptions,
  GraphInferenceExecution,
  GraphicItem,
  GuideVisibilityOptions,
  HeatmapCategoryPositionChannel,
  HorizonYScaleOptions,
  IntervalCenter,
  IntervalDataOptions,
  IntervalExtent,
  IntervalOutputFields,
  LayerPlotSpecification,
  LegendBorderOptions,
  LegendLabelEditStyle,
  LegendOrder,
  LegendSymbolLayer,
  LegendSymbolRecipe,
  LegendTextOptions,
  LegendTitleEditStyle,
  LegendTitleStyleEditOptions,
  LegendTitleStyleOptions,
  LookupDataOptions,
  MarkVisibilityOptions,
  NonPointBandPositionScaleOptions,
  NonPointCategoricalColorScaleOptions,
  NonPointCategoricalPositionScaleOptions,
  NonPointContinuousColorScaleOptions,
  NonPointDiscretizedColorScaleOptions,
  NonPointPointPositionScaleOptions,
  NonPointQuantileColorScaleOptions,
  NonPointQuantizeColorScaleOptions,
  NonPointTemporalPositionScaleOptions,
  NonPointThresholdColorScaleOptions,
  NonPointZeroSupportingPositionScaleOptions,
  OffsetEncodingOptions,
  ParameterizedAggregateOperation,
  ParseTimeFormat,
  PlotCategoryRole,
  PlotMeasureRole,
  PlotOrientationRole,
  PlotSeriesRole,
  PlotSeriesRoleWords,
  PlotSummarizedMeasureRole,
  PlotSummaryRoleWords,
  PointPositionScaleOptions,
  PolarChartGuideOptions,
  PolarGridOptions,
  PolarGuideResourceOptions,
  PolarLabelOptions,
  PolarPathGuideOptions,
  PolarPointGuideOptions,
  PolarRadiusChannel,
  PolarThetaChannel,
  PolarTickOptions,
  PolarTicksAndLabelsOptions,
  PolarTitleOptions,
  PreparedInferredGraphData,
  QuantileColorScaleOptions,
  QuantitativePositionScaleOptions,
  QuantitativePositionScaleType,
  QuantizeColorScaleOptions,
  RadarGuideOptions,
  RadialTitleOptions,
  RaincloudCategoryChannel,
  RaincloudColorChannel,
  RaincloudPositionRole,
  RaincloudValueChannel,
  RegressionPredictOptions,
  RemoveMarkFilterOptions,
  RemoveMarkSelectionOptions,
  RemoveMarkVisibilityOptions,
  ResolvedNativeRouteAction,
  ScalarAggregateOperation,
  SortKey,
  SortedDataOptions,
  SourceSchemaField,
  SourceSchemaInput,
  TemporalPositionScaleOptions,
  TextOffsetEncodingOptions,
  TextOverride,
  ThresholdColorScaleOptions,
  VisibleGuide,
  VisibleTickGroup,
  WithRoleWords,
  YOffsetEncodingOptions,
  ZeroSupportingPositionScaleType
} from "./program.js";

/** Start a program, or continue one made by any entry (a `ggaction/basic` program included) with every action of this one. */
export function chart(program?: Pick<ChartProgram, "semanticSpec" | "graphicSpec">): ChartProgram;
export function prepareDataUpdate(program: ChartProgram, request: CreateDataUpdateRequest, host: DataUpdateHost): Promise<PreparedDataUpdate<"create">>;
export function prepareDataUpdate(program: ChartProgram, request: ReviseDataUpdateRequest, host: DataUpdateHost): Promise<PreparedDataUpdate<"revise">>;
export function prepareDataUpdate(program: ChartProgram, request: ParameterDataUpdateRequest, host: DataUpdateHost): Promise<PreparedDataUpdate<"parameter">>;
export function prepareDataUpdate(program: ChartProgram, request: DataUpdateRequest, host: DataUpdateHost): Promise<PreparedDataUpdate>;
/** The same revision as program.reviseData(options), run in bounded host turns (sliceMs 1..1000, default 40). */
export function reviseDataInSlices<Row extends object>(program: ChartProgram,
  options: import("./program.js").TargetedOptions<import("./program.js").ReviseDataOptions<Row>>,
  slices?: { readonly sliceMs?: number; readonly signal?: AbortSignal }): Promise<ChartProgram>;
export function hconcat(options: CompositionOptions): ChartProgram;
export function vconcat(options: CompositionOptions): ChartProgram;
export function render(
  program: Pick<ChartProgram, "graphicSpec">,
  context: CanvasRenderingContext2D,
  options?: CanvasRenderOptions
): void;

export function prepareImageRendering(program: Pick<ChartProgram, "graphicSpec">, host: ImageRenderingHost): Promise<PreparedImageRendering>;
export function prepareImageRendering(scene: AnyCanvasTransitionScene, host: ImageRenderingHost): Promise<PreparedImageRendering>;

export function prepareImageResource(program: ChartProgram, request: CreateImageResourceRequest, host: ImageResourceHost): Promise<PreparedImageResource<"create">>;
export function prepareImageResource(program: ChartProgram, request: ReplaceImageResourceRequest, host: ImageResourceHost): Promise<PreparedImageResource<"replace">>;
export function prepareImageResource(program: ChartProgram, request: ImageResourceRequest, host: ImageResourceHost): Promise<PreparedImageResource>;
export type { FontIdentity, FontMimeType, ConcreteFont, FontRef, FontMetricsProfile, FontResourceSource, CreateFontResourceRequest,
  ReplaceFontResourceRequest, FontResourceRequest, FontMeasurementHost, TextMetricsHost, FontResourceHost,
  PreparedFontResource, ApplyFontResourceOptions, PreparedTextMetrics, TextMetricsRequest, FontResource,
  PreparedFontRendering, FontRenderingHost } from "./program.js";
import type { CreateFontResourceRequest, ReplaceFontResourceRequest, FontResourceRequest, FontResourceHost, PreparedFontResource,
  PreparedTextMetrics, TextMetricsRequest, TextMetricsHost, PreparedFontRendering, FontRenderingHost } from "./program.js";
export function prepareFontResource(program: ChartProgram, request: CreateFontResourceRequest, host: FontResourceHost): Promise<PreparedFontResource<"create">>;
export function prepareFontResource(program: ChartProgram, request: ReplaceFontResourceRequest, host: FontResourceHost): Promise<PreparedFontResource<"replace">>;
export function prepareFontResource(program: ChartProgram, request: FontResourceRequest, host: FontResourceHost): Promise<PreparedFontResource>;
export function prepareTextMetrics(program: ChartProgram, request: TextMetricsRequest, host: TextMetricsHost): Promise<PreparedTextMetrics>;
export function prepareFontRendering(program: Pick<ChartProgram, "graphicSpec">, host: FontRenderingHost): Promise<PreparedFontRendering>;
export function prepareFontRendering(scene: AnyCanvasTransitionScene, host: FontRenderingHost): Promise<PreparedFontRendering>;

export type { GraphMetric, GraphFeatures, GraphSearchOptions, GraphFeaturePolicy, InferredGraphSource, GraphMetricDefinition, GraphNeighborDefinition, GraphMetricMstDefinition, GraphCandidateMstDefinition, GraphStructuralDefinition, InferredGraphDefinition, CreateInferredGraphDataOptions, EditInferredGraphDataOptions, GraphInferenceDiagnostics, ObservedGraphResource, InferredGraphResource } from "./program.js";
export type { PreparedShadowRendering, ShadowRenderingHost } from "./program.js";
import type { PreparedShadowRendering, ShadowRenderingHost } from "./program.js";
export function prepareShadowRendering(program: Pick<ChartProgram, "graphicSpec">, host: ShadowRenderingHost): Promise<PreparedShadowRendering>;
export function prepareShadowRendering(scene: AnyCanvasTransitionScene, host: ShadowRenderingHost): Promise<PreparedShadowRendering>;
export type { GeoJoinKeyOptions, CreateGeoJoinDataOptions, EditGeoJoinDataOptions, GeoJoinResource } from "./program.js";

export type { GeoLODBaseLevel, GeoLODChildLevel, GeoLODLevels, CreateGeoLODDataOptions, EditGeoLODDataOptions, GeoLODResource } from "./program.js";
export type { QuantitativeRangePositionEncodingOptions, RangePositionEncodingOptions, ScopedTargetOptions } from "./program.js";
```

#### `ggaction/basic`

[Complete declaration and relative dependencies](../types/basic.d.ts)

```typescript
export type { GraphicBlendSource, GraphicWeightedBlendProperties } from "./program.js";
export type { FillPaint, MarkOutline, MarkShadow, BlendMode, LinearGradientPaint, PatternPaint, RadialGradientPaint, LinearGradientStop } from "./program.js";
import type { AnyCanvasTransitionScene } from "./scene.js";
export type { ConcreteImage, ImageMimeType, PreparedImageRendering, ImageRenderingHost, CanvasRenderOptions } from "./program.js";
import type { PreparedImageRendering, ImageRenderingHost, CanvasRenderOptions } from "./program.js";
export type { ConditionalEncodingOptions } from "./program.js";
export type { ParameterType, ParameterValue, ParameterRef, ParameterResource, CreateParameterOptions, EditParameterOptions, RemoveParameterOptions, ComputedExpressionV1, ComputedExpressionV2, ExpressionNode, ExpressionCall } from "./program.js";
export type { RowKeyScalar, RowKey, DataKeyOptions, DataKeySpec } from "./program.js";
export type { DataSourceValue, DataParseDirective, DataParse, DataSource, CreateDataUpdateRequest,
  DataSourceResponse, DataUpdateHost, PreparedDataUpdate, ApplyDataUpdateOptions,
  DataSourceProvenance, DataSourceReceipt, DataSourceResource } from "./program.js";
import type { CreateNativeCoordinateOptions, ChartProgram, BasicSeriesLayoutOptions, CreateDataOptions, ScopedActionTarget,
  CreateDataUpdateRequest, DataUpdateHost, PreparedDataUpdate, ApplyDataUpdateOptions } from "./program.js";

export type {
  LinearNiceCountOptions,
  PointPolygonShape,
  AxisTickRounding,
  AxisLabelOptions,
  AxisLineStyleOptions,
  AxisTickOptions,
  CartesianGuideDashMap,
  AxisTicksAndLabelsOptions,
  AxisTitleOptions,
  AxisTitleOffset,
  DisplayLabelMap,
  DisplayLabelOptions,
  ApplyThemeOptions,
  BarWidthOptions,
  BasicSeriesLayoutOptions,
  Bin2DAssignment,
  Bin2DDataOptions,
  CanvasOptions,
  ResponsiveCanvasOptions,
  ResponsiveLabelOptions,
  ColorEncodingOptions,
  CompleteAxisOptions,
  NamedCompleteAxis,
  CreateAxesOptions,
  CreateBarPlotOptions,
  BarRangePositionChannel,
  CreateDataOptions,
  FlattenDataOptions,
  LookupDataOptions,
  CreateGridOptions,
  CreateGuidesOptions,
  CreateHeatmapOptions,
  CreateHistogramOptions,
  CreateLinePlotOptions,
  CreateScatterPlotOptions,
  CreateScaleOptions,
  GraphicSpec,
  GroupEncodingOptions,
  GridDirectionOptions,
  HistogramEncodingOptions,
  LegendOptions,
  PositionEncodingOptions,
  RectMarkOptions,
  RectStyleDetails,
  ScaleOptions,
  SecondaryPositionEncodingOptions,
  SemanticSpec,
  StrokeDashEncodingOptions,
  StrokeStyleDetails,
  TemporalInputUnit,
  ThemeDefinition,
  ThemeName,
  ThemeTokens,
  TraceNode,
  XAxisPosition,
  XOffsetEncodingOptions,
  YAxisPosition
} from "./program.js";

type BasicStateKey =
  | "semanticSpec"
  | "graphicSpec"
  | "resolvedScales"
  | "materializationConfigs"
  | "markConfigs"
  | "guideConfigs"
  | "titleConfig"
  | "context"
  | "trace"
  | "actionStack";

type BasicMethodKey =
  | "createCanvas"
  | "applyTheme"
  | "removeTheme"
  | "createData"
  | "createParameter"
  | "createComputedData"
  | "createFlattenData"
  | "createLookupData"
  | "createPointMark"
  | "createLineMark"
  | "createBarMark"
  | "createRectMark"
  | "encodeX"
  | "encodeY"
  | "encodeX2"
  | "encodeY2"
  | "encodeGroup"
  | "encodePointRadius"
  | "encodeColor"
  | "encodeStrokeDash"
  | "encodeSize"
  | "encodeShape"
  | "encodeXOffset"
  | "encodeYOffset"
  | "encodeHistogram"
  | "encodeBarWidth"
  | "createCoordinate"
  | "createScale"
  | "createScatterPlot"
  | "createLinePlot"
  | "createBarPlot"
  | "createHistogram"
  | "createHeatmap"
  | "createAxes"
  | "createXAxis"
  | "createYAxis"
  | "createXAxisLine"
  | "createYAxisLine"
  | "createXAxisTicks"
  | "createYAxisTicks"
  | "createXAxisLabels"
  | "createYAxisLabels"
  | "createXAxisTicksAndLabels"
  | "createYAxisTicksAndLabels"
  | "createXAxisTitle"
  | "createYAxisTitle"
  | "createGrid"
  | "createHorizontalGrid"
  | "createVerticalGrid"
  | "createLegend"
  | "createGuides"
  | "editCanvas"
  | "editPointMark"
  | "editLineMark"
  | "editBarMark"
  | "editRectMark"
  | "editAxes"
  | "editXAxisLine"
  | "editYAxisLine"
  | "editXAxisTicks"
  | "editYAxisTicks"
  | "editXAxisLabels"
  | "editYAxisLabels"
  | "editXAxisTicksAndLabels"
  | "editYAxisTicksAndLabels"
  | "editXAxisTitle"
  | "editYAxisTitle"
  | "editSemantic"
  | "editGraphics";

type RebindMethod<T> = T extends (...args: infer Args) => ChartProgram
  ? (...args: { [K in keyof Args]: Exclude<Args[K], { target: ScopedActionTarget | readonly unknown[] }> }) => BasicChartProgram
  : never;

export type BasicChartProgram =
  Pick<ChartProgram, BasicStateKey> &
  { readonly [Key in Exclude<BasicMethodKey, "createData" | "createCoordinate">]: RebindMethod<ChartProgram[Key]> } &
  { createCoordinate(options?: CreateNativeCoordinateOptions): BasicChartProgram } &
  { createData<Row extends object>(options: CreateDataOptions<Row>): BasicChartProgram } &
  { applyDataUpdate(options: ApplyDataUpdateOptions<"create">): BasicChartProgram } &
  { readonly layoutSeries: (options: BasicSeriesLayoutOptions) => BasicChartProgram };

export function chart(): BasicChartProgram;
export function prepareDataUpdate(
  program: BasicChartProgram, request: CreateDataUpdateRequest, host: DataUpdateHost
): Promise<PreparedDataUpdate<"create">>;
export function render(
  program: Pick<BasicChartProgram, "graphicSpec">,
  context: CanvasRenderingContext2D,
  options?: CanvasRenderOptions
): void;

export function prepareImageRendering(program: Pick<BasicChartProgram, "graphicSpec">, host: ImageRenderingHost): Promise<PreparedImageRendering>;
export function prepareImageRendering(scene: AnyCanvasTransitionScene, host: ImageRenderingHost): Promise<PreparedImageRendering>;
export type { FontIdentity, FontMimeType, ConcreteFont, PreparedFontRendering, FontRenderingHost } from "./program.js";
import type { PreparedFontRendering, FontRenderingHost } from "./program.js";
export function prepareFontRendering(program: Pick<BasicChartProgram, "graphicSpec">, host: FontRenderingHost): Promise<PreparedFontRendering>;
export function prepareFontRendering(scene: AnyCanvasTransitionScene, host: FontRenderingHost): Promise<PreparedFontRendering>;

export type { PreparedShadowRendering, ShadowRenderingHost } from "./program.js";
import type { PreparedShadowRendering, ShadowRenderingHost } from "./program.js";
export function prepareShadowRendering(program: Pick<BasicChartProgram, "graphicSpec">, host: ShadowRenderingHost): Promise<PreparedShadowRendering>;
export function prepareShadowRendering(scene: AnyCanvasTransitionScene, host: ShadowRenderingHost): Promise<PreparedShadowRendering>;
```

#### `ggaction/extension`

[Complete declaration and relative dependencies](../types/extension.d.ts)

```typescript
import type { ActionOptions } from "./program.js";
import { ChartProgram } from "./program.js";

export { ChartProgram };
export type {
  InputRef, InputRowRef, RowLineage, GraphicIdentity, GraphicLineageRef, PersistentSelectionResource,
  FillPaint, MarkOutline, MarkShadow, GraphicBlendSource, GraphicWeightedBlendProperties,
  PatternPaint,
  RadialGradientPaint,
  LinearGradientPaint,
  LinearGradientPoint,
  LinearGradientStop
} from "./program.js";

/** An option an extension action takes, as `describeAction` reports it. */
export interface ActionOptionDescription {
  path: string;
  kind?: "field" | "enum" | "number" | "string" | "boolean" | "range" | "array" | "object" | "resource";
  required?: boolean;
  choices?: readonly (string | number | boolean | null)[];
}

export interface ActionMetadata {
  op: string;
  description: string;
  scope?: "unit" | "composition" | "any";
  /** The options the action takes: names, or descriptions that give `describeAction` their kind and choices. */
  options?: readonly (string | ActionOptionDescription)[];
}

export interface RegisteredExtensionActions {}

export type RegisteredExtensionAction = (
  this: ChartProgram,
  ...args: any[]
) => ChartProgram;

export interface ExtensionDefinition<
  TActions extends Readonly<Record<string, RegisteredExtensionAction>> =
    Readonly<Record<string, RegisteredExtensionAction>>
> {
  name: string;
  actions: TActions;
}

export function action<TOptions extends ActionOptions = ActionOptions>(
  metadata: ActionMetadata,
  implementation: (this: ChartProgram, options: TOptions) => ChartProgram
): <TProgram extends ChartProgram>(
  this: TProgram,
  options?: TOptions
) => TProgram;

export function registerExtension<
  TActions extends Readonly<Record<string, RegisteredExtensionAction>>
>(definition: ExtensionDefinition<TActions>): void;
export type { GraphKeyField, ObservedGraphDefinition, CreateGraphDataOptions, EditGraphDataOptions, GraphNode, GraphEdge, GraphModel, GraphResource } from "./program.js";
```

#### `ggaction/png`

[Complete declaration and relative dependencies](../types/png.d.ts)

```typescript
export interface PNGRenderResult {
  readonly output: string;
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  readonly bytes: number;
}

export function renderToPNG(
  program: Pick<ChartProgram, "graphicSpec">,
  options: { output: string; pixelRatio?: number }
): Promise<PNGRenderResult>;

export interface PNGBufferResult extends Omit<PNGRenderResult, "output"> {
  readonly buffer: Uint8Array;
}

export function renderToPNGBuffer(
  program: Pick<ChartProgram, "graphicSpec">,
  options?: { pixelRatio?: number }
): Promise<PNGBufferResult>;
```

#### `ggaction/pdf`

[Complete declaration and relative dependencies](../types/pdf.d.ts)

```typescript
export interface PDFMetadata {
  readonly title?: string;
  readonly author?: string;
  readonly subject?: string;
  readonly keywords?: readonly string[];
}

export interface PDFRenderOptions {
  readonly output: string;
  readonly metadata?: PDFMetadata;
}

export interface PDFRenderResult {
  readonly output: string;
  readonly width: number;
  readonly height: number;
  readonly pages: 1;
  readonly bytes: number;
}

export function renderToPDF(
  program: Pick<ChartProgram, "graphicSpec">,
  options: PDFRenderOptions
): Promise<PDFRenderResult>;

export interface PDFBufferResult extends Omit<PDFRenderResult, "output"> {
  readonly buffer: Uint8Array;
}

export function renderToPDFBuffer(
  program: Pick<ChartProgram, "graphicSpec">,
  options?: { metadata?: PDFMetadata }
): Promise<PDFBufferResult>;
```

#### `ggaction/svg`

[Complete declaration and relative dependencies](../types/svg.d.ts)

```typescript
export interface SVGRenderOptions {
  readonly shadows?: PreparedShadowRendering;
  readonly title?: string;
  readonly description?: string;
  readonly resourceNamespace?: string;
}

export function renderToSVG(
  program: Pick<ChartProgram, "graphicSpec">,
  options?: SVGRenderOptions
): string;
```

#### `ggaction/diagnostics`

[Complete declaration and relative dependencies](../types/diagnostics.d.ts)

```typescript
export type ErrorCode = "invalid-option" | "invalid-value" | "missing-resource" |
  "ambiguous-resource" | "incompatible-resource" | "resource-in-use" |
  "resource-limit" | "unsupported-format" | "action-failed" | "duplicate-id" | "ambiguous-identity" | "cyclic-dependency" | "stale-result" | "prepared-data-required";

export interface ErrorDetails {
  readonly code: ErrorCode;
  readonly operation?: string;
  readonly optionPath?: string;
  readonly resourceId?: string;
  readonly ownerId?: string;
  readonly expected?: number | string;
  readonly dependencies?: readonly string[];
  readonly candidates?: readonly string[];
  readonly limit?: number;
  readonly actual?: number;
  /** The public action that was called when the error was raised. */
  readonly action?: string;
  /**
   * A stable, more specific cause within `code`, such as "role-missing" or
   * "guide-space". A plot edit that cannot carry an earlier decision reports
   * "<decision>-not-kept" ("encoding-not-kept", "mark-filter-not-kept",
   * "category-order-not-kept", "labels-not-kept", "selection-not-kept",
   * "overlay-not-kept", "statistic-not-kept", "legend-not-kept") and names the releasing action in `use`.
   * A resource a plot made for itself is changed through the plot: "chart-owned"
   * (a dataset) and "owned-mark" (a part) name the plot in `target` and its
   * editor in `use`.
   * A request the chart cannot take as it stands names what stands in the way:
   * "encoded-property" (a constant over a field encoding), "series-layout",
   * "selection-reference", "shared-scale", "data-order" (category order on a
   * plot that draws its rows in order), each with the next call in `use`.
   * Every other refusal of a built-in action has the reason of its family:
   * "unknown-option", "bad-option", "bad-value", "unsupported-request",
   * "step-required" (another call comes first, in `use` when one does it),
   * "ambiguous-target", "missing-resource", or the code itself.
   * "no-change" marks a request that restates the chart; like a removal with
   * nothing to remove ("missing-resource") or an edit that states nothing
   * ("invalid-option"), it is answered with the chart unchanged when it is the
   * called action's own refusal.
   */
  readonly reason?: string;
  /** The action to call instead of, or before, the rejected one. Only an action the program has. */
  readonly use?: string;
  /**
   * The resource the `use` call addresses, or the mark or plot the rejected call
   * addressed: pass it as that call's `target` (`source` for `reviseData`, `id`
   * for `removeData`).
   */
  readonly target?: string;
  /** The role a plot kind lacks ("along", "value" or "series") when `reason` is "role-missing". */
  readonly role?: string;
  /**
   * The statistic no group defines when `reason` is "statistic-undefined" (a
   * deviation or a confidence bound of one value, any statistic of no finite
   * value): the operation name, or the statistic object the request stated.
   * `candidates` lists statistics one value defines.
   */
  readonly statistic?: string | { readonly op: string; readonly [key: string]: unknown };
  /** The row of the data a mark reads at which a value could not be read. */
  readonly row?: number;
  /** The encoding channel a rejected decision belongs to. */
  readonly channel?: string;
  /** The data field a refusal is about: one a role or channel named, a column the data lacks, or a series a kind cannot draw. */
  readonly field?: string;
  /** The counts an ambiguous identity join measured (duplicate geometry and data keys). */
  readonly diagnostics?: Readonly<Record<string, number>>;
  /** How much larger the plot would have to be, in pixels, for the refused content to fit. */
  readonly plotShortfall?: { readonly width: number; readonly height: number };
  /** The space the refused content needs on each side of the plot, in pixels. */
  readonly requiredCanvas?: { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
  /** How far the refused content reaches past each Canvas edge, in pixels. */
  readonly canvasOverflow?: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** True when a placement the author wrote (a legend `at` or `offset`, a negative title `offset`) is the cause, not the room: no margin or larger Canvas is made for it. */
  readonly requiresExplicitCanvas?: boolean;
  /** On a Canvas with exact `plot` dimensions: the whole-pixel plot that holds the refused content, for `editCanvas({ plot })`. */
  readonly requiredPlot?: { readonly width: number; readonly height: number };
  /** The Canvas size the refusal was measured against. */
  readonly canvas?: { readonly width: number; readonly height: number };
  /** The smallest plot the layout keeps. */
  readonly minPlotSize?: { readonly width: number; readonly height: number };
  /** The measured layout the refusal came from. */
  readonly measuredLayout?: string | { readonly status: string; readonly reason: string };
  /** The layout constraint that could not be satisfied. */
  readonly layout?: { readonly status: "unsatisfied"; readonly reason: string; readonly [key: string]: unknown };
}

export function getErrorDetails(error: unknown): ErrorDetails | undefined;
```

#### `ggaction/persistence`

[Complete declaration and relative dependencies](../types/persistence.d.ts)

```typescript
import type { ChartProgram } from "./program.js";
import type { BasicChartProgram } from "./basic.js";

/**
 * The text of a saved program. It is a string, and its type remembers the
 * entry of the program it was saved from, so loading what was just saved
 * returns a program of the same entry.
 */
export type ProgramSnapshot<P extends ChartProgram | BasicChartProgram = ChartProgram | BasicChartProgram> =
  string & { readonly __savedFrom?: P };
export function serializeProgram<P extends ChartProgram | BasicChartProgram>(program: P): ProgramSnapshot<P>;
/**
 * Loads an editable snapshot as a program of the entry that saved it: a
 * snapshot of a `ggaction/basic` program records `entry: "basic"` and loads
 * as a Basic program; any other loads as a program of the full entry.
 * `chart(program)` from `ggaction` continues a Basic program with every action.
 * A text whose origin the type does not know (a plain `string`) loads as
 * either.
 */
export function deserializeProgram<P extends ChartProgram | BasicChartProgram>(text: ProgramSnapshot<P>): P;
export function deserializeProgram(text: string): ChartProgram | BasicChartProgram;
export interface SliceOptions {
  /** Longest intended synchronous slice in milliseconds, 1..1000 (default 40). */
  readonly sliceMs?: number;
  /** Aborting rejects with the signal's reason; no program is returned. */
  readonly signal?: AbortSignal;
}
/** Same result and errors as deserializeProgram, run in bounded host turns. */
export function loadProgramInSlices<P extends ChartProgram | BasicChartProgram>(text: ProgramSnapshot<P>, options?: SliceOptions): Promise<P>;
export function loadProgramInSlices(text: string, options?: SliceOptions): Promise<ChartProgram | BasicChartProgram>;
export function serializeGraphic(program: Pick<ChartProgram, "graphicSpec">): string;
export function deserializeGraphic(text: string): Readonly<Pick<ChartProgram, "graphicSpec">>;
/** One call a program was written with: its action and, when replayable, the options as written. */
export type RecordedCall =
  | { readonly action: string; readonly options: Readonly<Record<string, unknown>> }
  | { readonly action: string; readonly replayable: false; readonly summary: Readonly<Record<string, unknown>> };
/**
 * The calls the program was written with, in order. Calling each replayable
 * one on a new `chart()` draws the same chart (`sameChart`). A call whose
 * options were not plain data of bounded size (more than 4096 values, a
 * program, a function) is `replayable: false` with its bounded summary.
 */
export function recordedCalls(program: ChartProgram | BasicChartProgram): readonly RecordedCall[];
```

#### `ggaction/accessibility`

[Complete declaration and relative dependencies](../types/accessibility.d.ts)

```typescript
import type { ChartProgram } from "./program.js";
import type { BasicChartProgram } from "./basic.js";

export interface AccessibleColumn {
  readonly key: string;
  readonly role: string;
  readonly component: string;
  readonly field?: string;
  readonly aggregate?: string;
  readonly unit?: "utc-milliseconds";
}
export interface AccessibleRow {
  readonly component: string;
  readonly series: Readonly<Record<string, unknown>>;
  readonly values: Readonly<Record<string, unknown>>;
}
export interface AccessibleOwnerView {
  readonly ownerId: string;
  readonly markType: string;
  readonly columns: readonly AccessibleColumn[];
  readonly rows: readonly AccessibleRow[];
  readonly units: Readonly<Record<string, "utc-milliseconds">>;
}
export interface AccessibleChildView {
  readonly ownerId: string;
  readonly kind: "composition-child";
  readonly title: string | null;
  readonly facet?: Readonly<Record<string, unknown>>;
  readonly views: readonly AccessibleView[];
}
export type AccessibleView = AccessibleOwnerView | AccessibleChildView;
export interface AccessibleData {
  readonly schemaVersion: 1;
  readonly title: string | null;
  readonly views: readonly AccessibleView[];
}

/** One final native logical item. Visibility does not infer opacity or clipping. */
export interface AccessibleItem {
  readonly key: string;
  readonly component: string;
  readonly markType: string;
  readonly role?: string;
  readonly fields: Readonly<Record<string, unknown>>;
  readonly channels: Readonly<Record<string, unknown>>;
  readonly selectedBy: readonly string[];
  readonly visible: boolean;
  readonly representationKeys?: readonly string[];
  /** Native hierarchy node keys, local to this view's childPath and component. */
  readonly navigation?: Readonly<Record<"key" | "parent" | "firstChild" | "previousSibling" | "nextSibling" | "root", string | null>>;
}
export interface AccessibleItemView {
  readonly kind: "items";
  readonly ownerId: string;
  readonly markType: string;
  readonly childPath: readonly string[];
  readonly items: readonly AccessibleItem[];
}
export interface AccessibleItemData {
  readonly schemaVersion: 1;
  readonly format: "items";
  readonly title: string | null;
  readonly views: readonly AccessibleItemView[];
}
export function exportAccessibleData(program: ChartProgram | BasicChartProgram, options: { readonly format: "items"; readonly target?: string }): AccessibleItemData;
export function exportAccessibleData(program: ChartProgram | BasicChartProgram, options?: { readonly format?: "table"; readonly target?: string }): AccessibleData;
export function exportAccessibleData(program: ChartProgram | BasicChartProgram, options: { readonly format?: "table" | "items"; readonly target?: string }): AccessibleData | AccessibleItemData;
```

#### `ggaction/inspection`

[Complete declaration and relative dependencies](../types/inspection.d.ts)

```typescript
import type { BasicChartProgram } from "./basic.js";
import type { ErrorCode } from "./diagnostics.js";
import type { ChartProgram, DatasetSchema, PlotRecord, InputRowRef, StoredResourceKind, PartitionViewState, ProjectionParameters, ProjectionViewport } from "./program.js";
export type ProgramInput = ChartProgram | BasicChartProgram;
export interface ResourceRef { readonly kind: "data" | "mark" | "scale" | "coordinate" | "guide" | "canvas" | "composition" | StoredResourceKind; readonly id: string; readonly childPath?: readonly string[]; }
export interface InspectionTarget { readonly kind: "data" | "mark" | "scale" | "coordinate" | "guide" | StoredResourceKind; readonly id: string; readonly childPath?: readonly string[]; }
/** What an inspection finding is about: a refusal's code, or one of the findings inspection itself reports. */
export type InspectionCode = "authored-state-kept" | "canvas-grown" | "clipped-items" | "empty-mark" | "execution-failed" | "missing-input" |
  "orphan-style" | "preparation-required" | "resolved-target" | "unsupported-combination" | "unused-resource";
export interface Finding { readonly severity: "error" | "warning" | "info"; readonly code: ErrorCode | InspectionCode; readonly reason: string; readonly message: string; readonly resource?: ResourceRef; readonly optionPath?: string; /** Set on a failed execution: the innermost action that failed. */ readonly operation?: string; /** Set when the failure names the action or call to use instead. */ readonly use?: string; readonly candidates?: readonly string[]; }
export interface CheckResult { readonly name: string; readonly status: "not_run" | "passed" | "failed" | "not_applicable"; readonly evidencePaths: readonly string[]; readonly findings: readonly Finding[]; }
export interface ParameterDefinition { readonly path: string; readonly kind: "field" | "enum" | "number" | "string" | "boolean" | "range" | "array" | "object" | "resource"; readonly required: boolean; readonly active: boolean; readonly choices?: readonly (string | number | boolean | null)[]; readonly minimum?: number; readonly maximum?: number; readonly unit?: string; readonly fieldRole?: string; /** An option an ordinary request never states (a prepared hand-over, a dependents policy); given only when the call states it. */ readonly advanced?: true; /** For a plot editor: the value the target plot's request holds now. */ readonly current?: unknown; }
export interface ActionDescription { readonly version: 1; readonly action: string; readonly applicability: "supported" | "needs-input" | "incompatible" | "unsupported" | "unverified"; /** The card layer of a built-in action ("user-facing", "advanced", "primitive"), or "internal" for a step other actions take. */ readonly layer?: "user-facing" | "advanced" | "primitive" | "internal"; /** The advanced options the action also takes, by name; each is described when the call states it. */ readonly advancedOptions?: readonly string[]; readonly parameterDefinitions: readonly ParameterDefinition[]; readonly requirements: readonly { readonly reason: string; readonly optionPath?: string }[]; /** Static descriptions: the actions that change or remove what this action makes. */ readonly editableVia?: readonly string[]; readonly checks: readonly CheckResult[]; readonly findings: readonly Finding[]; }
/** One changed path inside a resource (`config.barAppearance.fill`, `semantic.domain`); `before`/`after` are absent where the path had no value. An array longer than 16 items is shown as `{ length }`. */
export interface ValueDifference { readonly path: string; readonly before?: unknown; readonly after?: unknown; }
export interface Change { readonly resource: ResourceRef; readonly operation: "add" | "remove" | "modify"; readonly effect: "data" | "binding" | "structure" | "scale" | "guide" | "style"; readonly roles: readonly string[];
  /** On `modify`: each changed path with its value before and after (a mark's drawn items only when nothing else changed). */
  readonly differences?: readonly ValueDifference[];
  /** Set when more than 24 paths changed and only the first 24 are listed. */
  readonly truncated?: true; }
export interface ProgramComparison { readonly version: 1; readonly equivalence: "equal" | "different" | "unknown"; readonly completeProgramComparison: boolean; readonly changes: readonly Change[]; readonly affected: readonly ResourceRef[]; readonly findings: readonly Finding[]; }
export interface PartitionInspection {
  readonly focusKey: string | null; readonly breadcrumbKeys: readonly string[]; readonly levels: number;
  readonly diagnostics: Readonly<{emptyHierarchy:boolean;emptyValue:boolean;emptyChildrenView:boolean}>;
  readonly recovery?: PartitionViewState["recovery"];
}
export interface PartitionNavigation {
  readonly key: string; readonly parent: string | null; readonly firstChild: string | null;
  readonly previousSibling: string | null; readonly nextSibling: string | null; readonly root: string | null;
}
export type AppearanceSource =
  | { readonly kind: "defaults" | "family"; readonly action?: string }
  | { readonly kind: "theme"; readonly owner: string; readonly name: "light" | "dark"; readonly token: keyof import("./program.js").ThemeTokens }
  | { readonly kind: "style"; readonly action?: string; readonly key?: string }
  | { readonly kind: "explicit"; readonly action: string; readonly channel?: string }
  | { readonly kind: "interaction"; readonly selection: string; readonly token?: "highlight"; readonly complement?: true }
  | { readonly kind: "unknown" };
export interface AppearanceProvenance {
  readonly owner: ResourceRef; readonly itemKey?: string; readonly component: string;
  readonly primitive?: number; readonly property: string; readonly value: unknown; readonly source: AppearanceSource;
}
export interface OwnerInspection { readonly appearance: readonly AppearanceProvenance[]; readonly partition?: PartitionInspection; readonly owner: ResourceRef; /** A mark that is part of a plot: the plot's id. */ readonly plot?: string; /** A mark: the action that revises it (its plot's editor for a part). */ readonly edit?: string; readonly grain: "item" | "series" | "composite" | "unknown"; readonly rawRows: number | null; readonly logicalDataItems: number | null; readonly drawablePrimitives: number | null; readonly visibleCandidates: number | null; readonly flags: readonly { readonly reason: "opacity-zero" | "zero-size" | "outside-clip" | "missing-skipped"; readonly count: number | null }[]; readonly bounds: Readonly<{x:number;y:number;width:number;height:number}> | null; readonly sourceRefs: readonly ResourceRef[]; readonly checks: readonly CheckResult[]; }
export interface ResponsiveLayoutInspection {
  readonly childPath: readonly string[];
  readonly policy: Readonly<{ minPlotSize: Readonly<{ width: number; height: number }> }>;
  readonly result: Readonly<{
    status: "satisfied"; reason: "converged"; iterations: number; change: number;
    requiredBounds: ResponsiveBounds;
    requiredPlotSize: Readonly<{ width: number; height: number }>;
    snapshot: Readonly<{ plot: ResponsiveBounds; occupied: ResponsiveBounds;
      lanes: readonly Readonly<{ id: string; bounds: ResponsiveBounds }>[] }>;
  }>;
  readonly labels: readonly Readonly<{ id: string;
    policy: Readonly<{ sequence: readonly ["wrap", "skip", "rotate"]; maxLines: number; skipStride: number; rotationCandidates: readonly number[] }>;
    result: Readonly<{ stage: "native" | "wrap" | "skip" | "rotate";
      reason: "native-fit" | "label-overlap" | "label-lines" | "label-size";
      indices: readonly number[]; rotation: number; maxWidth?: number; wrap?: "word" | "character" }>;
  }>[];
}
export interface ResponsiveBounds { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number; }
export interface ProgramInspection { readonly version: 1; readonly layouts?: readonly ResponsiveLayoutInspection[]; readonly views: readonly OwnerInspection[]; readonly calculations: readonly unknown[]; readonly checks: readonly CheckResult[]; readonly findings: readonly Finding[]; readonly coverage: Readonly<{partial:boolean;unsupported:readonly ResourceRef[]}>; }
export function getDatasetSchema(program: ProgramInput, options: {readonly data:string;readonly childPath?:readonly string[]}): Readonly<{data:string;/** A dataset a plot made: that plot's id. */owner?:string;/** The action that revises it (the plot's editor). */edit?:string;schema:DatasetSchema}>;
/**
 * Describe whether an action applies. The call is run on the immutable program (unless
 * `execute: false`), so `applicability` reports what the call would do and a failure carries
 * the error message, its reason and, when known, the action to `use`. With `execute: false`
 * only the static checks run, and a call that passes them is `unverified`, never `supported`.
 */
export function describeAction(program: ProgramInput, options: {readonly action:string;readonly target?:InspectionTarget;readonly options?:Readonly<Record<string,unknown>>;readonly execute?:boolean}): ActionDescription;
export function comparePrograms(before: ProgramInput, after: ProgramInput, options?: {readonly target?:InspectionTarget}): ProgramComparison;
export function inspectProgram(program: ProgramInput, options?: {readonly target?:InspectionTarget}): ProgramInspection;
/** What a program says and draws, without the identity it allocated (dataset lineage, generated row keys, the graphic IDs derived from them). */
export interface ProgramMeaning {
  readonly semanticSpec: unknown;
  readonly graphicSpec: unknown;
  readonly compositionSpec?: unknown;
  readonly children?: Readonly<Record<string, ProgramMeaning>>;
}
export function programMeaning(program: ProgramInput): ProgramMeaning;
/** True when two programs say and draw the same chart; allocated identity is ignored. */
export function sameChart(first: ProgramInput, second: ProgramInput): boolean;

export interface PlotCompositionChannel {
  readonly field?: string;
  readonly fields?: readonly string[];
  readonly fieldType: string;
  readonly scale: string;
  readonly data: string;
  readonly measurement: Readonly<{ unit: string; operations: readonly string[]; parameters?: Readonly<Record<string, unknown>> }>;
  readonly bin?: Readonly<Record<string, unknown>>;
  readonly temporalUnit?: string;
  /**
   * Where the channel's statistic is computed: in a dataset the chart made for
   * the plot (`owner: "chart"`, revised with `editPlot`) or in one the author
   * made (`owner: "user"`, revised with `editSummaryData({ target: data })`).
   */
  readonly summary?: Readonly<{ data: string; owner: "chart" | "user"; use: "editPlot" | "editSummaryData" }>;
}
/** The role words every plot answers to, each naming the field (or setting) that plays it. */
export interface PlotRoleFields {
  /** The discrete field the marks stand on. */
  readonly category?: string;
  /** The continuous field the marks run along, on the axis it runs along. */
  readonly x?: string;
  readonly y?: string;
  readonly value?: string;
  readonly aggregate?: unknown;
  /** The field that separates the marks into series. */
  readonly color?: string;
  readonly orientation?: "vertical" | "horizontal";
}
/** One plot as the program records it, with the calls that revise it. */
export interface PlotView {
  readonly id: string;
  /** The plot kind (`switchMark` `to` word) when the plot reads as one. */
  readonly kind?: string;
  readonly mark: string;
  /** Whether a complete-plot action recorded its request (`false` for a mark built with encoders). */
  readonly recorded: boolean;
  /** The create action the plot is built with now. */
  readonly action?: string;
  /** The request it was created with, every revision merged in: what the author decided. */
  readonly request?: PlotRecord["options"];
  readonly reencoded?: true;
  readonly roles: PlotRoleFields;
  /** Every mark the plot owns, by the role it plays; `of` names the part a part belongs to. */
  readonly parts: readonly Readonly<{ role: string; id: string; of?: string }>[];
  /** The dataset the author gave the plot. */
  readonly data: string;
  /** Datasets the chart derived for the plot (its own summary, fit, filter). */
  readonly ownedData: readonly string[];
  readonly scales: readonly string[];
  /** Legend kinds that describe the plot's marks. */
  readonly legends?: readonly string[];
  readonly graphics?: readonly string[];
  /** The calls that revise (`plot`), redraw as another kind (`switch`) and remove (`remove`) it, with `target: id`. */
  readonly edit: Readonly<{ plot?: string; switch?: "switchMark"; remove?: "removeMark" }>;
  /** The composed view the plot is drawn in, from the program `listPlots` was given: name it with `target: { childPath, id }`. */
  readonly childPath?: readonly string[];
}
/**
 * One resource of a program, by the id the author wrote, with the call that
 * edits it (`edit`), the call that removes it (`remove`), and the options
 * that name it in those calls (`address`; `removeOptions` when removal names
 * it otherwise). A part of a plot is addressed through its plot.
 */
export interface ResourceEntry {
  readonly kind: "plot" | "mark" | "data" | "scale" | "coordinate" | "guide" | StoredResourceKind;
  readonly id: string;
  readonly edit?: string;
  readonly remove?: string;
  readonly address: Readonly<Record<string, unknown>>;
  readonly removeOptions?: Readonly<Record<string, unknown>>;
  /** For a plot: the call that redraws it as another kind. */
  readonly switch?: "switchMark";
  /** For a plot: its kind (`switchMark` `to` word). */
  readonly plotKind?: string;
  readonly mark?: string;
  /** For a mark that is a part, and a legend: the plot it belongs to. */
  readonly plot?: string;
  readonly overlayOf?: string;
  /** For a dataset the chart derived for a plot: that plot. */
  readonly owner?: string;
  readonly source?: string;
  readonly type?: string;
  /** For a guide: `axis`, `grid`, `legend` or `title`. */
  readonly guide?: "axis" | "grid" | "legend" | "title";
  readonly scale?: string;
  readonly channel?: string;
  readonly title?: unknown;
  /** What still reads the resource: its removal is refused until nothing does. */
  readonly usedBy?: readonly string[];
  readonly childPath?: readonly string[];
}
export interface PlotComposition {
  readonly version: 1;
  readonly owner: string;
  readonly ownedMarks: readonly string[];
  readonly data: string;
  /** Datasets the chart derived for this plot. */
  readonly ownedData?: readonly string[];
  /** The plot as the program records it. */
  readonly plot?: PlotView;
  readonly coordinate?: Readonly<{ id: string; type: string }>;
  readonly mark: string;
  readonly channels: Readonly<Record<string, PlotCompositionChannel>>;
  readonly dimensions?: readonly PlotCompositionChannel[];
  readonly role?: string;
  readonly groupBy?: string | readonly string[];
}
/** The plots of a program (or of the view at `childPath`), in layer order, then those of the views it composes with their `childPath`. */
export function listPlots(program: ProgramInput, options?: { readonly childPath?: readonly string[] }): readonly PlotView[];
/** Every resource of a program (or of the view at `childPath`) with the calls that edit and remove it; composed views follow with their `childPath`. */
/** One built-in action as its card states it; `layer: "internal"` is a step the library's own actions take. */
export interface ActionListEntry { readonly name: string; readonly layer: "user-facing" | "advanced" | "primitive" | "internal"; readonly entryPoints: readonly string[]; readonly wraps: readonly string[]; readonly lifecycle?: string; readonly editableVia: readonly string[]; readonly advancedOptions: readonly string[]; }
/** Every built-in action with its layer, entries, wrapped actions, lifecycle, editors and advanced options. */
export function listActions(): readonly ActionListEntry[];
export function listResources(program: ProgramInput, options?: { readonly childPath?: readonly string[] }): readonly ResourceEntry[];
export function getPlotComposition(program: ProgramInput, options?: { readonly target?: string | { readonly childPath: readonly string[]; readonly id: string }; readonly childPath?: readonly string[] }): PlotComposition;

export interface MarkItemInspection {
  /** Original logical keys represented by this current geographic detail item. The hit key remains key. */
  readonly representationKeys?: readonly string[];
  readonly appearance: readonly AppearanceProvenance[];
  readonly visible?: boolean; readonly navigation?: PartitionNavigation;
  readonly key: string; readonly target: string; readonly markType: string; readonly grain: "item" | "stack";
  readonly fields: Readonly<Record<string, unknown>>; readonly channels: Readonly<Record<string, unknown>>;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly geometry: readonly {readonly type: string; readonly properties: Readonly<Record<string, unknown>>}[];
  readonly rows: readonly (InputRowRef & { readonly index: number })[];
  readonly bounds: Readonly<{left:number;top:number;right:number;bottom:number}> | null;
}
export function getMarkItems(program: ProgramInput, options?: {target?: string | {childPath?:readonly string[];id:string};grain?:"item"|"stack"}): readonly MarkItemInspection[];
export interface ExpressionFunctionDescriptor {
  readonly name: import("./program.js").ExpressionCall["name"];
  readonly min: number;
  readonly max: number;
  readonly inputs: readonly ("number" | "string" | "boolean" | "array")[];
  readonly output: "number" | "string" | "boolean" | "unknown";
  readonly options?: "angle" | "parse" | "part" | "floor";
  readonly lazy?: true;
}
export function getExpressionFunctions(options?: { readonly registry?: "standard@1" }): readonly ExpressionFunctionDescriptor[];

/** Immutable native view; Canvas-free resource programs report viewport:null. */
export interface ProjectionView {
  readonly projection: { readonly kind: "projection"; readonly id: string; readonly revision: number };
  readonly parameters: ProjectionParameters & { readonly scalePx: number; readonly translatePx: readonly [number, number] };
  readonly viewport: ProjectionViewport | null;
}
export function getProjectionView(program: ProgramInput, options?: { readonly target?: string; readonly childPath?: readonly string[] }): ProjectionView;
```

#### `ggaction/scene`

[Complete declaration and relative dependencies](../types/scene.d.ts)

```typescript
import type { TransitionDecision } from './animation.js';
import type { ChartProgram, GraphicObject, GraphicClipPath, GraphicCircleBatchProperties, GraphicPathBatchProperties, CanvasRenderOptions, PreparedShadowRendering } from './program.js';
export interface TransitionNode {
  readonly key: string;
  readonly type: string;
  readonly topology: string;
  readonly svg: string;
  readonly offset: readonly [number, number];
  readonly clip: readonly [number, number, number, number];
}
export interface TransitionScene {
  readonly version: 1;
  readonly width: number;
  readonly height: number;
  readonly definitions: string;
  readonly nodes: readonly TransitionNode[];
}
export interface CanvasTransitionNode {
  readonly key: string;
  readonly type: 'circle' | 'rect' | 'line' | 'path' | 'text' | 'image' | 'weighted-blend';
  readonly topology: string;
  readonly properties: Readonly<NonNullable<GraphicObject['properties']>>;
  /** Explicit outer-to-inner global clip frames; the root physical viewport is implicit. */
  readonly clips?: readonly (readonly [number, number, number, number] | GraphicClipPath)[];
  readonly offset: readonly [number, number];
  readonly clip: readonly [number, number, number, number];
}
export interface CanvasTransitionScene {
  readonly version: 2;
  readonly width: number;
  readonly height: number;
  readonly nodes: readonly CanvasTransitionNode[];
}
export declare function createTransitionScene(program: ChartProgram, options?: {format?: 'svg'; shadows?: PreparedShadowRendering}): TransitionScene;
export declare function createTransitionScene(program: ChartProgram, options: {format: 'canvas'}): CanvasTransitionScene;
export declare function renderTransitionScene(scene: AnyCanvasTransitionScene, context: CanvasRenderingContext2D, options?: CanvasRenderOptions): void;

/** Materialized numeric columns, in adjacent drawing order. */
export type SampleEntry =
  | { readonly kind: 'single'; readonly node: CanvasTransitionNode; readonly decision: TransitionDecision | null }
  | { readonly kind: 'circle-run'; readonly keys: readonly string[]; readonly topology: string;
      readonly offset: readonly [number, number]; readonly clip: readonly [number, number, number, number];
      readonly clips: readonly (readonly [number, number, number, number] | GraphicClipPath)[];
      readonly properties: GraphicCircleBatchProperties;
      readonly decisions: null | { readonly kind: 'semantic-kernel'; readonly kernel: 'cartesian-point'; readonly ownerKey: string; readonly role: string;
        readonly sourceIndices: readonly number[]; readonly targetIndices: readonly number[]; readonly itemKeys: readonly string[] } }
  | { readonly kind: 'path-run'; readonly keys: readonly string[]; readonly topology: string;
      readonly offset: readonly [number, number]; readonly clip: readonly [number, number, number, number];
      readonly clips: readonly (readonly [number, number, number, number] | GraphicClipPath)[];
      readonly properties: GraphicPathBatchProperties;
      readonly decisions: null | { readonly kind: 'semantic-kernel'; readonly kernel: 'partition'; readonly ownerKey: string; readonly role: string;
        readonly sourceIndices: readonly number[]; readonly targetIndices: readonly number[]; readonly itemKeys: readonly string[] } };
export interface BatchedTransitionScene { readonly version: 3; readonly width: number; readonly height: number; readonly entries: readonly SampleEntry[]; }
export type AnyCanvasTransitionScene = CanvasTransitionScene | BatchedTransitionScene;
```

#### `ggaction/interaction`

[Complete declaration and relative dependencies](../types/interaction.d.ts)

```typescript
import type { ChartProgram, InputRef, MarkSelector, MarkSelectionSelector, CategoryOrder, LegendChannel, HierarchyNodeTarget, ProjectionSphereParameters, ProjectionParameters, GeoCameraOperation, GraphPosition, EditAnnotationOptions, EditGeoAnnotationOptions, ScopedActionTarget } from './program.js';
import type { BasicChartProgram } from './basic.js';
export type InteractionProgram = ChartProgram | BasicChartProgram;
import type { AnyCanvasTransitionScene } from './scene.js';
import type { AnyTransitionFrame } from './animation.js';
import type { PreparedImageRendering, PreparedFontRendering, PreparedShadowRendering } from './program.js';
export interface InteractionAssets {
  readonly images?: PreparedImageRendering;
  readonly fonts?: PreparedFontRendering;
  readonly shadows?: PreparedShadowRendering;
}
/** Host owns partially prepared assets; the session disposes each returned lease once. */
export interface InteractionAssetLease extends InteractionAssets { dispose(): void; }
export interface InteractionPreparation {
  /** Present only while preparing an authentic animation frame. */
  readonly frameVersion?: number;
  readonly sessionGeneration: number;
  readonly transactionId: string;
  readonly baseRevision: number;
  readonly resourceRevisionVector: readonly (InputRef & { readonly childPath: readonly string[] })[];
}
export interface InteractionUpdateRequest extends InteractionPreparation {
  readonly program: InteractionProgram;
  readonly signal: AbortSignal;
}
export interface InteractionAssetRequest extends InteractionUpdateRequest {
  /** Prepare this exact renderer-ready frame instead of program when present. */
  readonly frame?: AnyTransitionFrame;
}
export interface InteractionSettlement {
  readonly status: 'settled' | 'cancelled' | 'error';
  readonly preparation?: InteractionPreparation;
}
export interface InteractionPoint { readonly x: number; readonly y: number; }
/** Explicit local-to-CSS affine matrix [a,b,c,d,e,f]; no device pixel ratio. */
export type InteractionTransform = readonly [number, number, number, number, number, number];
export interface HitCandidate {
  readonly itemKey: string;
  readonly ownerId: string;
  readonly role: string;
  readonly childPath: readonly string[];
  readonly rowKeys: readonly string[];
  readonly resourceRefs: readonly InputRef[];
  readonly screenPoint: InteractionPoint;
  readonly localPoint: InteractionPoint;
  readonly distance: number;
  readonly zIndex: number;
}
export interface InteractionHit {
  readonly target: HitCandidate | null;
  readonly candidates: readonly HitCandidate[];
  readonly diagnostics: readonly { readonly code: string; readonly transformIndex?: number; readonly itemKey?: string }[];
  readonly statistics: { readonly visited: number; readonly tested: number; readonly work: number };
  readonly frameVersion: number;
}
export interface InspectBinding {
  readonly type: 'inspect';
  readonly events?: readonly ('pointermove' | 'click')[];
  readonly slop?: number;
  readonly hitInvisible?: boolean;
}
/** Host-owned context UI receives current-frame semantic candidates through subscribe. */
export interface ContextMenuBinding {
  readonly type: 'contextMenu';
  readonly slop?: number;
  readonly hitInvisible?: boolean;
}
/** Host supplies a focusable surface and safe accessible descriptions. Targets are leaf marks. */
export interface KeyboardBinding {
  readonly type: 'keyboard';
  readonly targets: readonly {
    readonly target: InteractionTarget;
    readonly activation?: { readonly type: 'select'; readonly selection: string; readonly mode?: 'replace' | 'toggle' }
      | { readonly type: 'focusHierarchy' };
  }[];
}
/** Runtime-only focus. Null keys designate the configured owner container. */
export interface InteractionFocus {
  readonly target: Readonly<ScopedActionTarget> & { readonly id: string };
  /** Stable authored scoped key, preserved when one current item represents it. */
  readonly itemKey: string | null;
  readonly currentItemKey: string | null;
  readonly screenPoint: InteractionPoint | null;
  readonly role: string | null;
}
export type InteractionFocusCommand = { readonly type: 'focus'; readonly target: InteractionTarget; readonly itemKey: string | null; readonly move?: never }
  | { readonly type: 'focus'; readonly move: 'next' | 'previous' | 'first' | 'last' | 'parent' | 'firstChild' | 'previousSibling' | 'nextSibling' | 'root' | 'nextCandidate' | 'previousCandidate'; readonly target?: never; readonly itemKey?: never };
/** Temporarily show one painted GraphPlot edge without changing native routes or history. */
export interface InteractionEdgePresentationCommand {
  readonly type: 'unbundleEdge';
  readonly target: InteractionTarget;
  /** Current scoped logical edge key. Null restores the accepted baseline. */
  readonly itemKey: string | null;
}
/** Pointer arbitration uses explicit modifier conjunctions and bounded integer priorities. */
export interface GestureBindingOptions {
  readonly priority?: number;
  readonly modifiers?: { readonly alt?: boolean; readonly ctrl?: boolean; readonly meta?: boolean; readonly shift?: boolean };
}
export interface ClickSelectionBinding extends GestureBindingOptions {
  readonly type: 'select';
  /** Existing authored selection on an explicit root or concat mark owner. */
  readonly target: InteractionTarget;
  readonly selection: string;
  readonly mode?: 'replace' | 'toggle';
  readonly onMiss?: 'clear' | 'ignore';
  readonly slop?: number;
  readonly hitInvisible?: boolean;
}
/** Activate a categorical legend block using its public channel and existing selection. */
export interface LegendSelectionBinding extends GestureBindingOptions {
  readonly type: 'legend';
  readonly effect: 'selection';
  readonly target: InteractionTarget;
  readonly channel: LegendChannel;
  readonly selection: string;
  /** toggle applies native symmetric difference to each category member. Defaults to toggle. */
  readonly mode?: 'replace' | 'toggle';
  readonly slop?: number;
}
/** Toggle actual category membership; the control legend remains available to restore it. */
export interface LegendVisibilityBinding extends GestureBindingOptions {
  readonly type: 'legend';
  readonly effect: 'visibility';
  readonly target: InteractionTarget;
  readonly channel: LegendChannel;
  readonly scaleDomain: 'visible-data' | 'all-data';
  readonly slop?: number;
}
interface RegionSelectionBindingOptions extends GestureBindingOptions {
  readonly target: InteractionTarget;
  readonly selection: string;
  readonly mode?: 'replace' | 'add' | 'toggle' | 'subtract' | 'intersect';
}
export type BrushSelectionBinding = RegionSelectionBindingOptions & { readonly type: 'brush' } & (
  { readonly axis?: 'xy'; readonly channels?: { readonly x?: 'x' | 'x2'; readonly y?: 'y' | 'y2' } }
  | { readonly axis: 'x'; readonly channels?: { readonly x?: 'x' | 'x2'; readonly y?: never } }
  | { readonly axis: 'y'; readonly channels?: { readonly y?: 'y' | 'y2'; readonly x?: never } }
  | { readonly axis: 'theta'; readonly channels?: { readonly theta?: 'theta'; readonly x?: never; readonly y?: never } }
);
export interface LassoSelectionBinding extends RegionSelectionBindingOptions {
  readonly type: 'lasso';
}
/** Resize an existing persisted region. Idle handle drawing and keyboard controls belong to the host. */
export type SelectionResizeBinding = GestureBindingOptions & {
  readonly type: 'resize'; readonly target: InteractionTarget; readonly selection: string; readonly slop?: number;
} & (
  { readonly axis: 'xy'; readonly channels?: { readonly x?: 'x' | 'x2'; readonly y?: 'y' | 'y2' } }
  | { readonly axis: 'x'; readonly channels?: { readonly x?: 'x' | 'x2'; readonly y?: never } }
  | { readonly axis: 'y'; readonly channels?: { readonly y?: 'y' | 'y2'; readonly x?: never } }
  | { readonly axis: 'theta'; readonly channels?: { readonly theta?: 'theta'; readonly x?: never; readonly y?: never } }
);
/** Drag a painted native categorical axis tick or label to reorder its existing categories. */
export interface CategoryReorderBinding extends GestureBindingOptions {
  readonly type: 'reorder'; readonly target: InteractionTarget; readonly channel: 'x' | 'y' | 'theta'; readonly slop?: number;
}
export type SelectionHandle = {
  readonly target: Readonly<ScopedActionTarget> & { readonly id: string };
  readonly selection: string;
  /** CSS-local coordinates, with child placement and the mounted rootTransform already applied. */
  readonly point: InteractionPoint;
} & (
  { readonly axis: 'x'; readonly handle: 'x-min' | 'x-max' }
  | { readonly axis: 'y'; readonly handle: 'y-min' | 'y-max' }
  | { readonly axis: 'xy'; readonly handle: 'x-min' | 'x-max' | 'y-min' | 'y-max' | 'x-min-y-min' | 'x-min-y-max' | 'x-max-y-min' | 'x-max-y-max' }
  | { readonly axis: 'theta'; readonly handle: 'theta-start' | 'theta-end' }
);
export interface SelectionHandlesView {
  /** Existing accepted scene version; this query adds no counter or persisted state. */
  readonly frameVersion: number;
  readonly handles: readonly SelectionHandle[];
}
/** Drag one current graph node; target must have an explicit plot origin and fixed or force layout. */
export interface NodeMovementBinding extends GestureBindingOptions { readonly type: 'moveNode'; readonly target: InteractionTarget; }
/** Drag the target annotation layer by native pixel offsets, preserving its semantic anchor. */
export interface AnnotationMovementBinding extends GestureBindingOptions { readonly type: 'annotate'; readonly target: InteractionTarget; }
/** Native projection navigation. The host supplies focus and touch-action: none. */
export type NavigationBinding = GestureBindingOptions & {
  readonly type: 'navigate';
  readonly target: InteractionTarget;
  readonly scaleExtent: readonly [number, number];
  /** Explicit reset parameters; their type must match the target projection. */
  readonly initial: ProjectionParameters;
} & ({ readonly mode: 'pan'; readonly rotationStepDeg?: never }
  | { readonly mode: 'rotate'; readonly rotationStepDeg: number });
export type SelectionProjection = {
  readonly type: 'rows';
  readonly sourceData: string;
  readonly targetData: string;
} | {
  readonly type: 'fields';
  readonly sourceFields: readonly string[];
  readonly targetFields: readonly string[];
};
export interface LinkedSelectionSource {
  readonly target: InteractionTarget;
  readonly selection: string;
  readonly projection: SelectionProjection;
}
export interface LinkedSelectionBinding {
  readonly type: 'linkSelection';
  readonly id: string;
  readonly sources: readonly LinkedSelectionSource[];
  readonly target: InteractionTarget;
  readonly selection: string;
  /** global requires exactly one source owner. */
  readonly resolve: 'union' | 'intersection' | 'global';
}
/** Exclusively controls the target's native filter after source transactions.
 * Existing filters are retained at initialization and replaced on propagation. */
export interface LinkedFilterBinding extends Omit<LinkedSelectionBinding, 'type'> {
  readonly type: 'linkFilter';
}
export type SelectionPolicy = 'keep-hidden' | 'drop';
export interface SelectionChange {
  readonly target: Readonly<ScopedActionTarget> & { readonly id: string };
  readonly selection: string;
  readonly policy: SelectionPolicy;
  readonly ownerMissing: boolean;
  /** Authored logical keys, including selections represented by another visible geographic detail item. */
  readonly hiddenKeys: readonly string[];
  readonly restoredKeys: readonly string[];
  readonly droppedKeys: readonly string[];
}
export interface LinkedSelectionState {
  readonly effect?: 'filter';
  readonly id: string;
  readonly target: Readonly<ScopedActionTarget> & { readonly id: string };
  readonly selection: string;
  readonly resolve: 'union' | 'intersection' | 'global';
  readonly targetAvailable: boolean;
  readonly sources: readonly {
    readonly available: boolean;
    readonly target: Readonly<ScopedActionTarget> & { readonly id: string };
    readonly selection: string;
    /** Logical keys projected into the target owner, with its child namespace. */
    readonly keys: readonly string[];
  }[];
  readonly keys: readonly string[];
}
export interface InteractionState {
  readonly program: InteractionProgram;
  /** Separate transient editing result. Null outside an active preview. */
  readonly previewProgram: InteractionProgram | null;
  /** Authentic graph drag or temporary edge presentation; separate from the accepted animation baseline. */
  readonly previewFrame: AnyTransitionFrame | null;
  /** Exact accepted sampled frame; null for committed programs and plain scenes. */
  readonly animationFrame: AnyTransitionFrame | null;
  readonly scene: AnyCanvasTransitionScene;
  readonly frameVersion: number;
  readonly generation: number;
  /** Session-local committed program revision; inspection and frames do not increment it. */
  readonly revision: number;
  readonly hit: InteractionHit | null;
  readonly focus: InteractionFocus | null;
  readonly linkedSelections: readonly LinkedSelectionState[];
  /** Bounded immutable snapshots. Preview and cancelled edits are never recorded. */
  readonly history: { readonly undoCount: number; readonly redoCount: number; readonly limit: number };
  /** Prepared handles for this exact committed program; host passes them to its renderer. */
  readonly assets: Readonly<InteractionAssets> | null;
  /** Transient handles for the exact previewFrame or previewProgram; never reuse baseline assets. */
  readonly previewAssets: Readonly<InteractionAssets> | null;
  /** Transient handles bound to animationFrame, separately from committed assets. */
  readonly frameAssets: Readonly<InteractionAssets> | null;
  /** Pending candidate identity. Program and history remain committed until ready. */
  readonly preparation: InteractionPreparation | null;
  readonly mounted: boolean;
  readonly destroyed: boolean;
}
export interface InteractionLifecycleEvent {
  readonly type: 'inspect' | 'contextMenu' | 'leave' | 'frame' | 'mount' | 'unmount' | 'destroy' | 'focus';
  readonly state: InteractionState;
}
export interface InteractionEdgePresentationEvent {
  readonly type: 'unbundleEdge';
  readonly target: Readonly<ScopedActionTarget> & { readonly id: string };
  readonly itemKey: string | null;
  readonly state: InteractionState;
}
/** One explicit owner; a facet edit addresses its retained source, never a generated cell. */
export type InteractionTarget = string | (Readonly<ScopedActionTarget> & { readonly id: string });
export interface InteractionTransaction {
  readonly transactionId?: string;
  readonly origin?: 'user' | 'programmatic' | 'replay' | 'linked';
  readonly causeTransactionId?: string;
}
export type NearestSelection = {
  readonly space: 'screen';
  /** CSS-local point in the current accepted frame. */
  readonly point: InteractionPoint;
  readonly maxDistance: number;
  readonly hitInvisible?: boolean;
} | {
  readonly space: 'data';
  readonly fields: readonly string[];
  readonly values: readonly number[];
  readonly metric: 'euclidean' | 'manhattan';
  readonly maxDistance: number;
};
export type InteractionSelectionPayload = {
  readonly id: string;
  /** Creation requires replace; other modes require an existing selection. */
  readonly mode?: 'replace' | 'add' | 'toggle' | 'subtract' | 'intersect';
} & ({ readonly select: MarkSelectionSelector; readonly nearest?: never }
  | { readonly nearest: NearestSelection; readonly select?: never });
export type InteractionFilterPayload = {
  readonly select: MarkSelector;
  readonly mode?: 'replace' | 'compose';
  readonly recompute?: boolean;
  readonly clear?: never;
} | { readonly clear: true; readonly select?: never; readonly mode?: never; readonly recompute?: never };
export type InteractionVisibilityPayload = {
  readonly channel: LegendChannel;
  readonly values: readonly (string | number | boolean)[];
  readonly visible: boolean;
  readonly scaleDomain: 'visible-data' | 'all-data';
  readonly clear?: never;
} | { readonly clear: true; readonly channel?: never; readonly values?: never; readonly visible?: never; readonly scaleDomain?: never };
export type InteractionReorderPayload = { readonly channel: 'x' | 'y' | 'theta' } & (
  (CategoryOrder & { readonly clear?: never })
  | { readonly clear: true; readonly values?: never; readonly by?: never; readonly direction?: never }
);
/** Absolute transform patch or one native camera operation, exclusively. Full-only. */
export type InteractionViewportPayload = (Pick<ProjectionSphereParameters, 'scalePx' | 'translatePx' | 'centerDeg' | 'rotateDeg'> & { readonly operation?: never })
  | { readonly operation: GeoCameraOperation; readonly scalePx?: never; readonly translatePx?: never; readonly centerDeg?: never; readonly rotateDeg?: never };
/** Nonempty native Text/label or geographic annotation patch; target kind selects its editor. Full-only. */
export type InteractionAnnotationPayload = Omit<EditAnnotationOptions, 'target'> | Omit<EditGeoAnnotationOptions, 'target'>;
export type InteractionEditCommand = InteractionTransaction & ({
  readonly type: 'annotate';
  readonly target: InteractionTarget;
  readonly payload: InteractionAnnotationPayload;
} | {
  readonly type: 'select';
  readonly target: InteractionTarget;
  readonly payload: InteractionSelectionPayload;
} | {
  readonly type: 'clearSelection';
  readonly target: InteractionTarget;
  readonly payload: { readonly id: string };
} | {
  readonly type: 'setParameter';
  readonly target: InteractionTarget;
  readonly payload: { readonly value: number | string | boolean | null };
} | {
  readonly type: 'filter';
  readonly target: InteractionTarget;
  readonly payload: InteractionFilterPayload;
} | {
  readonly type: 'focusHierarchy';
  readonly target: InteractionTarget;
  readonly payload: { readonly focus: HierarchyNodeTarget | null };
} | {
  readonly type: 'moveNode';
  readonly target: InteractionTarget;
  readonly payload: GraphPosition;
} | {
  readonly type: 'setViewport';
  readonly target: InteractionTarget;
  readonly payload: InteractionViewportPayload;
} | {
  readonly type: 'setVisibility';
  readonly target: InteractionTarget;
  readonly payload: InteractionVisibilityPayload;
} | {
  readonly type: 'reorder';
  readonly target: InteractionTarget;
  readonly payload: InteractionReorderPayload;
});
/** Whole-session restore, without a target or editing payload. */
export type InteractionHistoryCommand = InteractionTransaction & { readonly type: 'undo' | 'redo' | 'reset' };
export interface InteractionTransactionEvent {
  readonly type: 'select' | 'clearSelection' | 'setParameter' | 'filter' | 'reorder' | 'setVisibility' | 'focusHierarchy' | 'setViewport' | 'moveNode' | 'annotate' | 'undo' | 'redo' | 'reset';
  readonly transactionId: string;
  readonly origin: 'user' | 'programmatic' | 'replay' | 'linked';
  readonly causeTransactionId?: string;
  readonly phase: 'preview' | 'commit' | 'settled' | 'cancel' | 'error';
  readonly revision: number;
  readonly affectedOwners: readonly (Readonly<ScopedActionTarget> & { readonly id: string })[];
  readonly previous: InteractionProgram;
  readonly current: InteractionProgram;
  readonly diagnostics: readonly { readonly code: string; readonly message: string }[];
  readonly selectionChanges: readonly SelectionChange[];
  readonly state: InteractionState;
}
export interface InteractionProgramEvent {
  readonly type: 'program';
  readonly origin: 'user' | 'programmatic' | 'replay' | 'linked';
  readonly history: 'reset' | 'record';
  readonly state: InteractionState;
  readonly selectionChanges: readonly SelectionChange[];
}
/** Initial and external replacement preparation; native edits retain their transaction event. */
export interface InteractionAssetEvent {
  readonly type: 'assets';
  readonly status: 'settled' | 'cancelled' | 'error';
  readonly preparation: InteractionPreparation;
  readonly diagnostics: readonly { readonly code: string; readonly message: string }[];
  readonly state: InteractionState;
}
export interface InteractionResizeEvent {
  readonly type: 'resize';
  /** Content-box CSS pixels; zero is allowed for a hidden or collapsed surface. */
  readonly size: { readonly width: number; readonly height: number };
  readonly state: InteractionState;
}
export interface InteractionUpdateEvent extends Omit<InteractionAssetEvent, 'type'> {
  readonly type: 'update';
  readonly transactionId: string;
  readonly origin: 'user' | 'programmatic' | 'replay' | 'linked';
  readonly causeTransactionId?: string;
}
export type InteractionEvent = InteractionLifecycleEvent | InteractionEdgePresentationEvent | InteractionProgramEvent | InteractionTransactionEvent | InteractionAssetEvent | InteractionUpdateEvent | InteractionResizeEvent;
export type InteractionCommand = InteractionEditCommand | InteractionHistoryCommand | InteractionFocusCommand | InteractionEdgePresentationCommand | { readonly type: 'activate' } | {
  readonly type: 'inspect' | 'contextMenu';
  /** CSS-local point, after subtracting the host client rectangle. */
  readonly point: InteractionPoint;
  readonly pointerType?: 'mouse' | 'pen' | 'touch';
  readonly slop?: number;
  readonly hitInvisible?: boolean;
} | { readonly type: 'leave' } | ({
  readonly type: 'frame';
  readonly version: number;
  readonly generation: number;
} & ({
  /** Scene containing only current program node keys and unchanged topology. */
  readonly scene: AnyCanvasTransitionScene;
  readonly frame?: never;
} | {
  /** Authentic sample with the exact current native program in its displayed or direct endpoint owners.
   * Painted geographic source parts and attached Text labels may focus/activate only within the same current native owner,
   * child scope, resource identity and logical feature membership. Endpoint revisions remain distinct. */
  readonly frame: AnyTransitionFrame;
  readonly scene?: never;
}));
export interface InteractionDispatchResult { readonly status: 'applied' | 'queued' | 'stale' | 'unchanged'; }
export interface InteractionSession {
  mount(element: Element, options?: { readonly rootTransform?: InteractionTransform; readonly observeResize?: boolean }): () => boolean;
  /** External replacement cancels previews. Default clears history; record retains the previous snapshot. */
  updateProgram(program: InteractionProgram, options?: { readonly history?: 'reset' | 'record'; readonly origin?: 'user' | 'programmatic' | 'replay' | 'linked' }): InteractionDispatchResult;
  /** Prepare native async work from the exact committed base; stale results never replace newer state. */
  updateProgram(prepare: (request: InteractionUpdateRequest) => InteractionProgram | Promise<InteractionProgram>, options?: InteractionTransaction & { readonly history?: 'reset' | 'record' }): InteractionDispatchResult;
  dispatch(command: InteractionCommand): InteractionDispatchResult;
  subscribe(listener: (event: InteractionEvent) => void): () => boolean;
  getState(): InteractionState;
  /** Read currently eligible resize handles; throws after destruction. */
  getSelectionHandles(): SelectionHandlesView;
  /** Observe the job current at this call. Subscriber/disposer exceptions reject this promise. */
  whenSettled(): Promise<InteractionSettlement>;
  destroy(): boolean;
}
export declare function createInteractionSession(options: {
  readonly program: InteractionProgram;
  /** Session-local preparation only. Omitted/undefined fields retain the defaults.
   * Entry, query, snapshot, selection and animation limits are unchanged. */
  readonly hitPreparation?: {
    /** Safe integer 1..200000. Default 100000, including background and nested nodes. */
    readonly maxSceneNodes?: number;
    /** Safe integer 1..128000000. Default 10000000, independently for binding and indexing. */
    readonly maxWork?: number;
    /** Explicit indexed preparation only for paths with their own maxCommands declaration.
     * Omission preserves the existing path/clip/primitive preparation and query behavior. */
    readonly pathGeometry?: {
      /** Safe integer 1..400000. Default 30000 stroke parts per path. */
      readonly maxParts?: number;
      /** Safe integer 1..2000000. Default 1000000 independently for stroke and geometry work. */
      readonly maxWork?: number;
      /** Safe integer 1..16000000. Default 10000000 additional index build work per path. */
      readonly maxIndexWork?: number;
    };
  };
  /** Explicit host preparation. Candidate state commits only after this lease is ready. */
  readonly assetResolver?: (request: InteractionAssetRequest) => InteractionAssetLease | Promise<InteractionAssetLease>;
  /** Integer 0..10000, default 100. Zero disables undo/redo, but preserves the initial reset baseline. */
  readonly historyLimit?: number;
  /** Removed final items remain selected by default; drop snapshots surviving membership. */
  readonly selectionPolicy?: SelectionPolicy;
  /** Omission enables pointermove and click inspection; [] enables headless dispatch only. */
  readonly bindings?: readonly (InspectBinding | ContextMenuBinding | KeyboardBinding | ClickSelectionBinding | LegendSelectionBinding | LegendVisibilityBinding | BrushSelectionBinding | LassoSelectionBinding | SelectionResizeBinding | CategoryReorderBinding | NodeMovementBinding | AnnotationMovementBinding | NavigationBinding | LinkedSelectionBinding | LinkedFilterBinding)[];
}): InteractionSession;
```

#### `ggaction/graph`

[Complete declaration and relative dependencies](../types/graph.d.ts)

```typescript
import type { ChartProgram, BundleGraphEdgesOptions, EditEdgeRouteOptions, PreparedGraphEdgeRoutes, PreparedGraphEdgeRoutesUpdate, EditLayoutOptions, EditGraphDataOptions, EditFlowDataOptions, EditHierarchyDataOptions, ApplyInferredGraphOptions, ReviseDataOptions, EditDerivedDataOptions, EditParameterOptions, CanvasOptions, FitCanvasOptions, NavigateProjectionOptions, ApplyDataUpdateOptions, FilterMarksOptions, RemoveMarkFilterOptions, EditComputedDataOptions, EditFilteredDataOptions, EditFlattenDataOptions, EditLookupDataOptions, EditFoldDataOptions, EditSummaryDataOptions, EditBinDataOptions, EditTimeUnitDataOptions, EditWindowDataOptions, EditDensityDataOptions, EditStackDataOptions, EditRegressionDataOptions, EditSortedDataOptions, EditIntervalDataOptions, EditECDFDataOptions, EditNormalizedDataOptions, EditCompleteDataOptions, EditPivotDataOptions, EditImputedDataOptions, EditBin2DDataOptions, EditRegressionStatisticsDataOptions, DiscoveredNativeRouteAction, EdgeRouteResult, InputRef } from "./program.js";
export type { PreparedGraphEdgeRoutes, PreparedGraphEdgeRoutesUpdate } from "./program.js";

declare const graphRouteJob: unique symbol;
/** Immutable structured-clone job supplied to the worker by prepareGraphEdgeRoutes. */
export interface GraphRouteJob {
  readonly [graphRouteJob]: true; readonly schemaVersion: 1; readonly algorithmVersion: string;
  readonly inputHash: string; readonly inputs: readonly InputRef[];
}
export interface GraphRouteCompletion {
  readonly inputHash: string; readonly resultHash: string;
  readonly result: EdgeRouteResult & { readonly options: Readonly<Record<string, unknown>> };
}
export interface GraphRouteJobV2 extends Omit<GraphRouteJob, "schemaVersion"> {
  readonly schemaVersion: 2;
}
export interface GraphRouteCompletionV2 extends GraphRouteCompletion {
  readonly schemaVersion: 2;
  readonly result: GraphRouteCompletion["result"] & { readonly diagnostics: EdgeRouteResult["diagnostics"] & { readonly peakBufferBytes: number } };
}
/** A browser Worker satisfies this protocol. One request owns one worker until completion, error or cancellation. */
export interface GraphRouteWorker {
  postMessage(message: { readonly job: GraphRouteJob | GraphRouteJobV2 }): void;
  addEventListener(type: "message", listener: (event: { readonly data: unknown }) => void): void;
  addEventListener(type: "error", listener: (event: { readonly error: unknown }) => void): void;
  removeEventListener(type: "message", listener: (event: { readonly data: unknown }) => void): void;
  removeEventListener(type: "error", listener: (event: { readonly error: unknown }) => void): void;
  terminate(): void;
}
export interface GraphRouteExecutor {
  compute(job: GraphRouteJob, options?: { readonly signal?: AbortSignal }): Promise<GraphRouteCompletion>;
  compute(job: GraphRouteJobV2, options: { readonly signal?: AbortSignal; readonly deadlineMs: number }): Promise<GraphRouteCompletionV2>;
  evict(inputHash?: string): void;
  dispose(): void;
}
export type GraphEdgeRoutesAuthoringRequest = ({ readonly kind: "create" } & BundleGraphEdgesOptions)
  | ({ readonly kind: "edit" } & EditEdgeRouteOptions);
export interface GraphEdgeRoutesUpdateRequest {
  readonly kind: "update";
  readonly edit: { readonly action: "editLayout"; readonly args: EditLayoutOptions }
    | { readonly action: "editGraphData"; readonly args: EditGraphDataOptions }
    | { readonly action: "editFlowData"; readonly args: EditFlowDataOptions }
    | { readonly action: "editHierarchyData"; readonly args: EditHierarchyDataOptions }
    | { readonly action: "editInferredGraphData"; readonly args: EditInferredGraphDataOptions | ApplyInferredGraphOptions }
    | { readonly action: "reviseData"; readonly args: ReviseDataOptions<Record<string, unknown>> }
    | { readonly action: "editDerivedData"; readonly args: EditDerivedDataOptions }
    | { readonly action: "editParameter"; readonly args: EditParameterOptions }
    | { readonly action: "editCanvas"; readonly args: CanvasOptions }
    | { readonly action: "fitCanvas"; readonly args: FitCanvasOptions }
    | { readonly action: "navigateProjection"; readonly args: NavigateProjectionOptions }
    | { readonly action: "applyDataUpdate"; readonly args: ApplyDataUpdateOptions }
    | { readonly action: "filterMarks"; readonly args: FilterMarksOptions & { readonly target: string } }
    | { readonly action: "removeMarkFilter"; readonly args: RemoveMarkFilterOptions & { readonly target: string } }
    | { readonly action: "editComputedData"; readonly args: EditComputedDataOptions }
    | { readonly action: "editFilteredData"; readonly args: EditFilteredDataOptions }
    | { readonly action: "editFlattenData"; readonly args: EditFlattenDataOptions }
    | { readonly action: "editLookupData"; readonly args: EditLookupDataOptions }
    | { readonly action: "editFoldData"; readonly args: EditFoldDataOptions }
    | { readonly action: "editSummaryData"; readonly args: EditSummaryDataOptions }
    | { readonly action: "editBinData"; readonly args: EditBinDataOptions }
    | { readonly action: "editTimeUnitData"; readonly args: EditTimeUnitDataOptions }
    | { readonly action: "editWindowData"; readonly args: EditWindowDataOptions }
    | { readonly action: "editDensityData"; readonly args: EditDensityDataOptions }
    | { readonly action: "editStackData"; readonly args: EditStackDataOptions }
    | { readonly action: "editRegressionData"; readonly args: EditRegressionDataOptions }
    | { readonly action: "editSortedData"; readonly args: EditSortedDataOptions }
    | { readonly action: "editIntervalData"; readonly args: EditIntervalDataOptions }
    | { readonly action: "editECDFData"; readonly args: EditECDFDataOptions }
    | { readonly action: "editNormalizedData"; readonly args: EditNormalizedDataOptions }
    | { readonly action: "editCompleteData"; readonly args: EditCompleteDataOptions }
    | { readonly action: "editPivotData"; readonly args: EditPivotDataOptions }
    | { readonly action: "editImputedData"; readonly args: EditImputedDataOptions }
    | { readonly action: "editBin2DData"; readonly args: EditBin2DDataOptions }
    | { readonly action: "editRegressionStatisticsData"; readonly args: EditRegressionStatisticsDataOptions }
    | { [A in DiscoveredNativeRouteAction]: { readonly action: A; readonly args: Parameters<ChartProgram[A]> extends [] ? Readonly<Record<string, never>> : Exclude<Parameters<ChartProgram[A]>[0], undefined> } }[DiscoveredNativeRouteAction];
}
export type GraphEdgeRoutesRequest = GraphEdgeRoutesAuthoringRequest | GraphEdgeRoutesUpdateRequest;
export type GraphEdgeRoutesHost = { readonly requestToken: string; readonly signal?: AbortSignal } & (
  { readonly executor?: GraphRouteExecutor; readonly deadlineMs?: never }
  | { readonly executor: GraphRouteExecutor; readonly deadlineMs: number }
);
export function createGraphRouteExecutor(options?: { readonly createWorker?: () => GraphRouteWorker }): GraphRouteExecutor;
export function computeGraphEdgeRoutes(job: GraphRouteJob, signal?: AbortSignal): GraphRouteCompletion;
export function computeGraphEdgeRoutesAsync(job: GraphRouteJobV2, signal?: AbortSignal): Promise<GraphRouteCompletionV2>;
export function prepareGraphEdgeRoutes(program: ChartProgram, request: GraphEdgeRoutesAuthoringRequest, host: GraphEdgeRoutesHost): Promise<PreparedGraphEdgeRoutes>;
export function prepareGraphEdgeRoutes(program: ChartProgram, request: GraphEdgeRoutesUpdateRequest, host: { readonly requestToken: string; readonly signal?: AbortSignal; readonly executor: GraphRouteExecutor; readonly deadlineMs: number }): Promise<PreparedGraphEdgeRoutesUpdate>;

import type { CreateInferredGraphDataOptions, EditInferredGraphDataOptions, PreparedInferredGraphData, GraphModel, GraphInferenceDiagnostics } from "./program.js";
export type { PreparedInferredGraphData } from "./program.js";
declare const graphInferenceJob: unique symbol;
/** Deep-owned job supplied by preparation; send it to the trusted inference worker unchanged. */
export interface GraphInferenceJob {
  readonly [graphInferenceJob]: true; readonly schemaVersion: 1; readonly algorithmVersion: "1";
  readonly inputHash: string; readonly inputs: readonly InputRef[];
}
export interface GraphInferenceCompletion {
  readonly schemaVersion: 1; readonly complete: true; readonly inputHash: string; readonly resultHash: string;
  readonly result: { readonly model: GraphModel<"inferred">; readonly diagnostics: GraphInferenceDiagnostics };
}
/** Each request owns a fresh worker. No cache or implicit queue is retained. */
export interface GraphInferenceWorker {
  postMessage(message: { readonly job: GraphInferenceJob }): void;
  addEventListener(type: "message", listener: (event: { readonly data: unknown }) => void): void;
  addEventListener(type: "error", listener: (event: { readonly error: unknown }) => void): void;
  removeEventListener(type: "message", listener: (event: { readonly data: unknown }) => void): void;
  removeEventListener(type: "error", listener: (event: { readonly error: unknown }) => void): void;
  terminate(): void;
}
export interface GraphInferenceExecutor {
  compute(job: GraphInferenceJob, options?: { readonly signal?: AbortSignal }): Promise<GraphInferenceCompletion>;
  dispose(): void;
}
export type InferredGraphRequest = ({ readonly kind: "create" } & CreateInferredGraphDataOptions)
  | ({ readonly kind: "edit" } & EditInferredGraphDataOptions);
export interface InferredGraphHost {
  readonly executor: GraphInferenceExecutor; readonly requestToken: string; readonly signal?: AbortSignal;
}
export function createGraphInferenceExecutor(options: { readonly createWorker: () => GraphInferenceWorker }): GraphInferenceExecutor;
export function computeGraphInference(job: GraphInferenceJob, signal?: AbortSignal): GraphInferenceCompletion;
export function prepareInferredGraphData(program: ChartProgram, request: InferredGraphRequest, host: InferredGraphHost): Promise<PreparedInferredGraphData>;
```

#### `ggaction/animation`

[Complete declaration and relative dependencies](../types/animation.d.ts)

```typescript
import type { ChartProgram } from './program.js';
import type { BasicChartProgram } from './basic.js';
import type { CanvasTransitionScene, BatchedTransitionScene } from './scene.js';

declare const transitionPlan: unique symbol;
declare const transitionFrame: unique symbol;
export type AnimationProgram = ChartProgram | BasicChartProgram;
export type AnimationEasing = 'linear' | 'cubic-in-out';
export interface AnimationKeyframe<Value> {
  readonly timeMs: number;
  readonly value: Value;
  readonly easingToNext?: AnimationEasing;
}
export type AnimationStyleTarget =
  | { readonly itemKey: string; readonly role?: string; readonly guideKey?: never }
  | { readonly guideKey: string; readonly itemKey?: never; readonly role?: never };
export type AnimationTrack =
  | { readonly target: { readonly ownerKey: string }; readonly property: 'geometry'; readonly kernel: 'native-progress';
      readonly keyframes: readonly AnimationKeyframe<number>[]; readonly priority?: number }
  | { readonly target: AnimationStyleTarget; readonly property: 'fill' | 'stroke'; readonly kernel: 'color';
      readonly keyframes: readonly AnimationKeyframe<string>[]; readonly priority?: number }
  | { readonly target: AnimationStyleTarget; readonly property: 'opacity' | 'strokeWidth'; readonly kernel: 'number' | 'positive-scale';
      readonly keyframes: readonly AnimationKeyframe<number>[]; readonly priority?: number };
export interface AnimationMarker { readonly id: string; readonly timeMs: number; }
export interface TransitionOptions {
  readonly durationMs: number;
  /** Explicit lossless numeric transport and native geographic capacity. */
  readonly formatVersion?: 5 | 6;
  readonly easing?: AnimationEasing;
  readonly tracks?: readonly AnimationTrack[];
  readonly markers?: readonly AnimationMarker[];
  readonly composite?: 'reject' | 'priority';
  /** Explicit endpoint sum; safe integer 1..200002. Omission keeps 10000. */
  readonly maxEndpointNodes?: number;
  /** Explicit endpoint/sample count; safe integer 1..100001. Omission keeps 10000. */
  readonly maxOutputNodes?: number;
}
/** Created only by planTransition or deserializeAnimation. */
export interface TransitionPlan {
  readonly [transitionPlan]: true;
  readonly kind: 'transition-plan';
  readonly version: 3 | 4 | 5;
  readonly durationMs: number;
  readonly easing: AnimationEasing;
}
export interface BatchedTransitionPlan extends Omit<TransitionPlan, 'version'> { readonly version: 6; }
export type AnyTransitionPlan = TransitionPlan | BatchedTransitionPlan;
/** Semantic kernels report cartesian-point, cartesian-geometry, polar-geometry, guide-geometry, partition, or completed-graph.
 * Guide geometry includes explicit native titles, band boundaries, field-keyed Parallel axes,
 * single-edge gradient and continuous-size legends with exact raw samples, categorical native symbols with
 * typed category/recipe roles and explicit offsets, explicit native legend groups with
 * row/column/wrap packing, implicit edge lanes using current measured bounds and exact current
 * Cartesian axis ink at its own timeline progress, and fixed
 * Cartesian label flush/rotation/edge layout with retained exact text measurements.
 * Cartesian geometry includes selected conditional values, native offsets/spans/category slots,
 * completed density samples, and compatible source-follow overlays.
 * Geo Text content/layout expressions follow the current native camera.
 * Native Cartesian maxWidth/responsive labels emit current raw-value/line identities,
 * including newly visible lines without fabricated endpoint indices.
 * Inferred and label-relative Cartesian titles replay the same current fixed or dynamic native label ink dependency.
 * Dynamic dependencies retain exact axis owners, current clips and prepared font metrics.
 * Unsupported policies retain an explicit crossfade reason. */
export type TransitionDecision =
  | { readonly kind: 'guide'; readonly kernel: 'native-axis-label'; readonly ownerKey: string;
      readonly guideKey: string; readonly role: 'guide-labels' }
  | { readonly kind: 'geographic'; readonly kernel: 'native-geo' | 'native-geo-text'; readonly ownerKey: string;
      readonly itemKey: string; readonly role: string }
  | { readonly kind: 'enter'; readonly targetIndex: number; readonly ownerKey?: string; readonly reason?: 'guide-ambiguity' }
  | { readonly kind: 'exit'; readonly sourceIndex: number; readonly ownerKey?: string; readonly reason?: 'guide-ambiguity' }
  | { readonly kind: 'exact' | 'semantic-kernel' | 'crossfade'; readonly sourceIndex: number;
      readonly targetIndex: number; readonly itemKey?: string; readonly guideKey?: string; readonly owner?: string; readonly ownerKey?: string;
      readonly role: string; readonly kernel?: string; readonly reason?: string };
/** An authentic immutable sample, directly accepted by all four renderers. */
export interface TransitionFrame extends Readonly<Pick<ChartProgram, 'graphicSpec'>> {
  readonly [transitionFrame]: true;
  readonly scene: CanvasTransitionScene;
  readonly progress: number;
  readonly decisions: readonly TransitionDecision[];
}
export interface BatchedTransitionFrame extends Omit<TransitionFrame, 'scene' | 'decisions'> { readonly scene: BatchedTransitionScene; }
export type AnyTransitionFrame = TransitionFrame | BatchedTransitionFrame;
export interface ExportedAnimationFrame extends TransitionFrame { readonly timeMs: number; }
export interface ExportedBatchedAnimationFrame extends BatchedTransitionFrame { readonly timeMs: number; }
export type AnyExportedAnimationFrame = ExportedAnimationFrame | ExportedBatchedAnimationFrame;
export interface PlaybackOptions {
  readonly rate?: number;
  /** Additional repetitions; Infinity repeats until cancelled. */
  readonly repeat?: number;
  readonly reducedMotion?: boolean;
}
export interface AnimationPlayback {
  readonly rate: number;
  readonly repeat: number;
  readonly reducedMotion: boolean;
}
export interface RestoredAnimation {
  readonly plan: AnyTransitionPlan;
  readonly playback: AnimationPlayback;
}
export type AnimationFrameOptions =
  | { readonly timesMs: readonly number[]; readonly fps?: never }
  | { readonly fps: number; readonly timesMs?: never };
export type LegacyTransitionOptions = Omit<TransitionOptions, 'formatVersion'> & { readonly formatVersion?: 5 };
export type BatchedTransitionOptions = Omit<TransitionOptions, 'formatVersion'> & { readonly formatVersion: 6 };
type LegacyEndpoint = AnimationProgram | TransitionFrame;
type AnyEndpoint = LegacyEndpoint | BatchedTransitionFrame;
type TransitionRequest<Options, Endpoint = LegacyEndpoint> = { readonly from: Endpoint; readonly to: Endpoint; readonly options: Options };
export declare function planTransition(input: TransitionRequest<BatchedTransitionOptions, AnyEndpoint>): BatchedTransitionPlan;
export declare function planTransition(input: TransitionRequest<LegacyTransitionOptions & {
  readonly formatVersion?: never; readonly maxEndpointNodes?: never; readonly maxOutputNodes?: never;
}>): TransitionPlan & { readonly version: 3 };
export declare function planTransition(input: TransitionRequest<LegacyTransitionOptions & { readonly formatVersion?: never } & (
  { readonly maxEndpointNodes: number } | { readonly maxOutputNodes: number }
)>): TransitionPlan & { readonly version: 4 };
export declare function planTransition(input: TransitionRequest<LegacyTransitionOptions & { readonly formatVersion: 5 }>): TransitionPlan & { readonly version: 5 };
export declare function planTransition(input: TransitionRequest<LegacyTransitionOptions>): TransitionPlan;
export declare function planTransition(input: TransitionRequest<TransitionOptions> | TransitionRequest<BatchedTransitionOptions, AnyEndpoint>): AnyTransitionPlan;
export declare function sampleTransition(plan: BatchedTransitionPlan, timeMs: number): BatchedTransitionFrame;
export declare function sampleTransition(plan: TransitionPlan, timeMs: number): TransitionFrame;
export declare function sampleTransition(plan: AnyTransitionPlan, timeMs: number): AnyTransitionFrame;
export declare function serializeAnimation(plan: AnyTransitionPlan, playback?: PlaybackOptions): string;
export declare function deserializeAnimation(text: string): RestoredAnimation;
export declare function exportAnimationFrames(plan: BatchedTransitionPlan, options: AnimationFrameOptions): readonly ExportedBatchedAnimationFrame[];
export declare function exportAnimationFrames(plan: TransitionPlan, options: AnimationFrameOptions): readonly ExportedAnimationFrame[];
export declare function exportAnimationFrames(plan: AnyTransitionPlan, options: AnimationFrameOptions): readonly AnyExportedAnimationFrame[];

export interface AnimationClock<Handle = number> {
  now(): number;
  requestFrame(callback: () => void): Handle;
  cancelFrame(handle: Handle): void;
}
export interface AnimationPlayerState {
  readonly status: 'idle' | 'playing' | 'paused' | 'finished' | 'cancelled' | 'disposed';
  readonly timeMs: number;
  readonly durationMs: number;
  readonly rate: number;
  readonly iteration: number;
  readonly repeat: number;
}
export interface AnimationSettlement {
  readonly reason: 'completed' | 'cancelled' | 'disposed' | 'interrupted';
  readonly timeMs: number;
  readonly iteration: number;
}
export interface AnimationMarkerEvent<Frame = TransitionFrame> extends AnimationMarker {
  readonly iteration: number;
  readonly frame: Frame;
}
export interface AnimationPlayer<Frame = TransitionFrame, Options = LegacyTransitionOptions, Endpoint = LegacyEndpoint> {
  play(): AnimationPlayer<Frame, Options, Endpoint>;
  pause(): AnimationPlayer<Frame, Options, Endpoint>;
  seek(timeMs: number, options?: { readonly emit?: boolean }): AnimationPlayer<Frame, Options, Endpoint>;
  reverse(): AnimationPlayer<Frame, Options, Endpoint>;
  setRate(rate: number): AnimationPlayer<Frame, Options, Endpoint>;
  setRepeat(repeat: number): AnimationPlayer<Frame, Options, Endpoint>;
  cancel(): AnimationPlayer<Frame, Options, Endpoint>;
  interrupt(input: PlaybackOptions & { readonly to: Endpoint; readonly options: Options }): AnimationPlayer<Frame, Options, Endpoint>;
  dispose(): void;
  getState(): AnimationPlayerState;
  getFrame(): Frame | undefined;
  readonly finished: Promise<AnimationSettlement>;
}
type AnimationPlayerInput<Plan, Frame, Handle> = PlaybackOptions & {
  readonly plan: Plan;
  readonly clock: AnimationClock<Handle>;
  readonly render: (frame: Frame) => void;
  readonly commit?: (frame: Frame) => void;
  readonly onMarker?: (event: AnimationMarkerEvent<Frame>) => void;
};
export declare function createAnimationPlayer<Handle>(input: AnimationPlayerInput<BatchedTransitionPlan, BatchedTransitionFrame, Handle>): AnimationPlayer<BatchedTransitionFrame, BatchedTransitionOptions, AnyEndpoint>;
export declare function createAnimationPlayer<Handle>(input: AnimationPlayerInput<TransitionPlan, TransitionFrame, Handle>): AnimationPlayer;
export declare function createAnimationPlayer<Handle>(input: AnimationPlayerInput<AnyTransitionPlan, AnyTransitionFrame, Handle>): AnimationPlayer<AnyTransitionFrame, TransitionOptions, AnyEndpoint>;
```

#### `ggaction/live`

[Complete declaration and relative dependencies](../types/live.d.ts)

```typescript
import type { ChartProgram, ThemeDefinition } from './program.js';
import type { AnimationEasing } from './animation.js';

/** Every authoring action of a program, returning the same live chart. */
type LiveProgramActions = {
  [K in keyof ChartProgram as ChartProgram[K] extends (...args: never[]) => ChartProgram ? K : never]:
    ChartProgram[K] extends (...args: infer A) => ChartProgram ? (...args: A) => LiveChart : never
};

export type LiveScreen = HTMLCanvasElement | SVGSVGElement | HTMLElement;
export type LiveSelectionMode = 'replace' | 'add' | 'toggle' | 'subtract' | 'intersect';
export interface LiveAnimationOptions { readonly duration?: number; readonly easing?: AnimationEasing; }
export interface LiveTimeline { readonly finished: Promise<void>; pause(): void; play(): void; stop(): Promise<void>; }
export type LiveFields = Readonly<Record<string, unknown>>;
export interface LiveHoverEvent { readonly item: { readonly key: string; readonly fields: LiveFields } | null; readonly hit: unknown; }
export interface LiveSelectEvent { readonly program: ChartProgram; readonly selected: Readonly<Record<string, readonly LiveFields[]>>; }
export interface LiveChangeEvent { readonly program: ChartProgram; readonly previous: ChartProgram; }
export interface LiveEvents { select: LiveSelectEvent; hover: LiveHoverEvent; change: LiveChangeEvent; error: unknown; }

/**
 * A stateful chart over the immutable engine. After `addCanvas`, every call
 * redraws immediately. A failing call throws and leaves the chart unchanged.
 */
export declare class LiveChart {
  private constructor();
  /** The current immutable program. */
  readonly program: ChartProgram;
  /** Why the current authoring state cannot be drawn or made interactive yet, if so. */
  readonly pendingError: unknown;

  addCanvas(element: LiveScreen, options?: { readonly pixelRatio?: number }): this;
  autoResize(options?: { readonly height?: number }): this;
  setTheme(theme: ThemeDefinition): this;
  /** PDF needs the Node.js renderer: use renderToPDFBuffer(chart.program) from 'ggaction/pdf'. */
  download(format?: 'png' | 'svg', filename?: string): Promise<Blob>;
  dispose(): void;

  addTooltip(options?: { readonly fields?: readonly string[]; readonly format?: (fields: LiveFields) => string; readonly target?: string }): this;
  addHover(options?: { readonly target?: string; readonly color?: string }): this;
  addClickSelect(options?: { readonly target?: string; readonly mode?: 'replace' | 'toggle'; readonly color?: string }): this;
  addBrush(options?: { readonly target?: string; readonly axis?: 'x' | 'y' | 'xy' | 'theta'; readonly mode?: LiveSelectionMode; readonly color?: string }): this;
  addLasso(options?: { readonly target?: string; readonly mode?: LiveSelectionMode; readonly color?: string }): this;
  addZoom(options?: { readonly target?: string; readonly factor?: number; readonly scaleExtent?: readonly [number, number] }): this;
  addPan(options?: { readonly target?: string; readonly scaleExtent?: readonly [number, number] }): this;
  addLegendToggle(options?: { readonly effect?: 'visibility' | 'selection'; readonly target?: string; readonly channel?: string }): this;
  addDragNodes(options?: { readonly target?: string }): this;
  on<E extends keyof LiveEvents>(event: E, handler: (event: LiveEvents[E]) => void): () => boolean;

  setData(rows: readonly LiveFields[], options?: LiveAnimationOptions & { readonly source?: string; readonly animate?: boolean }): Promise<this>;
  animateTo(next: LiveChart | ChartProgram | ((program: ChartProgram) => LiveChart | ChartProgram), options?: LiveAnimationOptions): Promise<this>;
  playOver(field: string, options?: { readonly duration?: number; readonly loop?: boolean; readonly source?: string }): LiveTimeline;
  addSlider(parameter: string, options?: { readonly container?: Element; readonly min?: number; readonly max?: number; readonly step?: number; readonly label?: string }): this;
  addDropdown(parameter: string, options: { readonly container?: Element; readonly options: readonly (string | number | boolean)[]; readonly label?: string }): this;
  linkTo(other: LiveChart, options: { readonly by: string }): this;
  undo(): this;
  redo(): this;
  reset(): this;
  /** Apply any immutable-program update; it becomes the baseline for reset. */
  edit(update: (program: ChartProgram) => ChartProgram): this;
  save(): string;
  static load(text: string, element?: LiveScreen): LiveChart;
}
export interface LiveChart extends LiveProgramActions {}

export declare function chart(): LiveChart;
export declare function playAnimation(from: LiveChart | ChartProgram, to: LiveChart | ChartProgram, element: HTMLCanvasElement,
  options?: LiveAnimationOptions & { readonly pixelRatio?: number }): Promise<void>;
```

<!-- END GENERATED RUNTIME SIGNATURES -->

## Rendering functions

Use [Program composition](../api/composition.md) for sizing, nesting, layout
editing, and stable child replacement. Use [Rendering](../api/rendering.md) for
complete Browser Canvas, SVG, Node PNG, and vector PDF examples.


Shared mark fill options follow [Pattern and gradient fills](../api/appearance/mark-style.md#pattern-and-gradient-fills). Point, Rect, Bar, Area, Arc, and Text constructors and editors accept the complete FillPaint union; strokes remain solid colors.

The `blend` option on Point, Bar, Rect, Area, Arc, Text, Line, Rule, and Tick mark
creation/editing accepts normal, multiply, screen, or difference. It applies once
per final glyph and is preserved through rematerialization. See
[Mark Style](../api/appearance/mark-style.md#blending-each-mark-item) for ordering and output behavior.


The `shadow` option on Point, Bar, Rect, Area, Arc, Text, Line, Rule and Tick create/edit actions adds
`{color, offsetX?, offsetY?, blurRadius?}`; edit with `shadow: false` to remove it. Defaults are zero offsets
and zero blur. [Mark Style](../api/appearance/mark-style.md#shadows) explains source opacity and selection;
[Rendering](../api/rendering.md#prepared-shadows) specifies explicit Canvas/SVG preparation and automatic
native PNG/PDF preparation. Text requires exact prepared embedded fonts.

## Internal trace operations

High-level actions call additional wrapped operations for data, scale, mark,
guide, title, and layout materialization. Names such as
`materializeCompleteData`, `materializeDensityData`, `materializeImputedData`,
`materializeWindowData`, `materializeBin2DData`, `rematerializeScale`, `rematerializePointMark`,
`createCategoricalLegend`, `createSizeLegend`, `rematerializeSizeLegend`,
`createLegendSymbols`, and `createTitleText` may appear in
`program.trace`. They are deliberately absent from the public TypeScript
declaration and this direct-call reference. Their arguments and decomposition
may change as implementation details while the parent public action remains
stable.

Use the [Actions and trace trees](../concepts/actions-and-trace.md) page to
inspect these nodes. Extension actions should compose the declared extension
and advanced actions instead of calling an undeclared runtime method.
