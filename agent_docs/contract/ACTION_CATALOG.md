# Action Contract and Coverage Catalog

This compact index is generated from `ACTION_INDEX.json`. Edit the manifest and linked domain contract together, then run `npm run contracts:catalog`.

Contract conventions live in [`README.md`](README.md); shared formal notation lives in [`FORMAL_TYPES.md`](FORMAL_TYPES.md).

## Current direct actions

| Layer | Action | Domain | Lifecycle | Audit | Coverage (contract/effects/tests) |
| --- | --- | --- | --- | --- | --- |
| user-facing | [`createCanvas`](current/CORE.md#createcanvas) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editCanvas`](current/CORE.md#editcanvas) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`fitCanvas`](current/CORE.md#fitcanvas) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`applyTextMetrics`](current/CORE.md#applytextmetrics) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeTextMetrics`](current/CORE.md#removetextmetrics) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`applyTheme`](current/CORE.md#applytheme) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeTheme`](current/CORE.md#removetheme) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createData`](current/CORE.md#createdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`applyDataUpdate`](current/CORE.md#applydataupdate) | core | Immutable create-only | Complete | ✅ / ✅ / ✅ |
| user-facing | [`reviseData`](current/CORE.md#revisedata) | core | Immutable create-only | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeData`](current/CORE.md#removedata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeScale`](current/CORE.md#removescale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeCoordinate`](current/CORE.md#removecoordinate) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`bindMarkData`](current/CORE.md#bindmarkdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`filterData`](current/CORE.md#filterdata) | core | Mutable resource | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createSummaryData`](current/CORE.md#createsummarydata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createBinData`](current/CORE.md#createbindata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createLookupData`](current/CORE.md#createlookupdata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createFlattenData`](current/CORE.md#createflattendata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createFoldData`](current/CORE.md#createfolddata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createPivotData`](current/CORE.md#createpivotdata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGraphData`](current/GRAPHS.md#creategraphdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGraphData`](current/GRAPHS.md#editgraphdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editInferredGraphData`](current/GRAPHS.md#editinferredgraphdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createInferredGraphData`](current/GRAPHS.md#createinferredgraphdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createParameter`](current/CORE.md#createparameter) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editParameter`](current/CORE.md#editparameter) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeParameter`](current/CORE.md#removeparameter) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createComputedData`](current/CORE.md#createcomputeddata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createNormalizedData`](current/CORE.md#createnormalizeddata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createSortedData`](current/CORE.md#createsorteddata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createCompleteData`](current/CORE.md#createcompletedata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createImputedData`](current/CORE.md#createimputeddata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createStackData`](current/CORE.md#createstackdata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createDensityData`](current/CORE.md#createdensitydata) | core | Mutable resource | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createRegressionData`](current/CORE.md#createregressiondata) | core | Mutable resource | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createRegressionStatisticsData`](current/CORE.md#createregressionstatisticsdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createWindowData`](current/CORE.md#createwindowdata) | core | Mutable resource | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createTimeUnitData`](current/CORE.md#createtimeunitdata) | core | Mutable resource | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createBin2DData`](current/CORE.md#createbin2ddata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editBin2DData`](current/CORE.md#editbin2ddata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editDerivedData`](current/CORE.md#editderiveddata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editComputedData`](current/CORE.md#editcomputeddata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editFilteredData`](current/CORE.md#editfiltereddata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editLookupData`](current/CORE.md#editlookupdata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editFlattenData`](current/CORE.md#editflattendata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editFoldData`](current/CORE.md#editfolddata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editPivotData`](current/CORE.md#editpivotdata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editSummaryData`](current/CORE.md#editsummarydata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editBinData`](current/CORE.md#editbindata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editTimeUnitData`](current/CORE.md#edittimeunitdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editWindowData`](current/CORE.md#editwindowdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editDensityData`](current/CORE.md#editdensitydata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editStackData`](current/CORE.md#editstackdata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRegressionData`](current/CORE.md#editregressiondata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRegressionStatisticsData`](current/CORE.md#editregressionstatisticsdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editIntervalData`](current/CORE.md#editintervaldata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editECDFData`](current/CORE.md#editecdfdata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editNormalizedData`](current/CORE.md#editnormalizeddata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editSortedData`](current/CORE.md#editsorteddata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editCompleteData`](current/CORE.md#editcompletedata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editImputedData`](current/CORE.md#editimputeddata) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createIntervalData`](current/STATISTICS.md#createintervaldata) | statistics | Mutable resource | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createECDFData`](current/STATISTICS.md#createecdfdata) | statistics | Mutable resource | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createPointMark`](current/MARKS.md#createpointmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createTickMark`](current/MARKS.md#createtickmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createStatisticalReference`](current/MARKS.md#createstatisticalreference) | marks | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createReferenceLine`](current/MARKS.md#createreferenceline) | marks | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createReferenceBand`](current/MARKS.md#createreferenceband) | marks | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createMarkLabels`](current/MARKS.md#createmarklabels) | marks | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`editMarkLabelSelection`](current/MARKS.md#editmarklabelselection) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editMarkLabelPlacement`](current/MARKS.md#editmarklabelplacement) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeMarkLabels`](current/MARKS.md#removemarklabels) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createAnnotation`](current/MARKS.md#createannotation) | marks | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`editAnnotation`](current/MARKS.md#editannotation) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createTextMark`](current/MARKS.md#createtextmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editTextMark`](current/MARKS.md#edittextmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`layoutLabels`](current/MARKS.md#layoutlabels) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeLabelLayout`](current/MARKS.md#removelabellayout) | marks | Assignment | Implemented | ✅ / ✅ / ✅ |
| user-facing | [`editPointMark`](current/MARKS.md#editpointmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editTickMark`](current/MARKS.md#edittickmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`jitterPoints`](current/MARKS.md#jitterpoints) | marks | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`removeJitter`](current/MARKS.md#removejitter) | marks | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`packPoints`](current/MARKS.md#packpoints) | marks | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`removePointPacking`](current/MARKS.md#removepointpacking) | marks | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`removeMark`](current/MARKS.md#removemark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeReferenceLine`](current/MARKS.md#removereferenceline) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeReferenceBand`](current/MARKS.md#removereferenceband) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeStatisticalReference`](current/MARKS.md#removestatisticalreference) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeAnnotation`](current/MARKS.md#removeannotation) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createLineMark`](current/MARKS.md#createlinemark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editLineMark`](current/MARKS.md#editlinemark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createBarMark`](current/MARKS.md#createbarmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editBarMark`](current/MARKS.md#editbarmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createAreaMark`](current/MARKS.md#createareamark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createRuleMark`](current/MARKS.md#createrulemark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRuleMark`](current/MARKS.md#editrulemark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editAreaMark`](current/MARKS.md#editareamark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`encodeX`](current/ENCODINGS.md#encodex) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeY`](current/ENCODINGS.md#encodey) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| advanced | [`encodeChannels`](current/ENCODINGS.md#encodechannels) | encodings | Assignment | Final-state reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeX2`](current/ENCODINGS.md#encodex2) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeColor`](current/ENCODINGS.md#encodecolor) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeStrokeDash`](current/ENCODINGS.md#encodestrokedash) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeStroke`](current/ENCODINGS.md#encodestroke) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeStrokeWidth`](current/ENCODINGS.md#encodestrokewidth) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeSize`](current/ENCODINGS.md#encodesize) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeShape`](current/ENCODINGS.md#encodeshape) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeAngle`](current/ENCODINGS.md#encodeangle) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeOpacity`](current/ENCODINGS.md#encodeopacity) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeRadius`](current/ENCODINGS.md#encoderadius) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeTheta`](current/ENCODINGS.md#encodetheta) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeR`](current/ENCODINGS.md#encoder) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodePointRadius`](current/ENCODINGS.md#encodepointradius) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`removePointRadius`](current/ENCODINGS.md#removepointradius) | encodings | Assignment | Removal — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeXOffset`](current/ENCODINGS.md#encodexoffset) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeYOffset`](current/ENCODINGS.md#encodeyoffset) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeY2`](current/ENCODINGS.md#encodey2) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeYRange`](current/ENCODINGS.md#encodeyrange) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeXRange`](current/ENCODINGS.md#encodexrange) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeGroup`](current/ENCODINGS.md#encodegroup) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodePathOrder`](current/ENCODINGS.md#encodepathorder) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeParallelCoordinates`](current/ENCODINGS.md#encodeparallelcoordinates) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`removePathOrder`](current/ENCODINGS.md#removepathorder) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`orderCategories`](current/ENCODINGS.md#ordercategories) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`removeCategoryOrder`](current/ENCODINGS.md#removecategoryorder) | encodings | Assignment | Removal — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`removeEncoding`](current/ENCODINGS.md#removeencoding) | encodings | Assignment | Removal — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeText`](current/ENCODINGS.md#encodetext) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeDx`](current/ENCODINGS.md#encodedx) | encodings | Assignment | Reassignment and removal fallback - Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeDy`](current/ENCODINGS.md#encodedy) | encodings | Assignment | Reassignment and removal fallback - Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeHistogram`](current/ENCODINGS.md#encodehistogram) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`encodeDensity`](current/ENCODINGS.md#encodedensity) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`editDensity`](current/ENCODINGS.md#editdensity) | encodings | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`encodeHorizon`](current/ENCODINGS.md#encodehorizon) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`editHorizon`](current/ENCODINGS.md#edithorizon) | encodings | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`encodeBarWidth`](current/ENCODINGS.md#encodebarwidth) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`createRegression`](current/STATISTICS.md#createregression) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRegression`](current/STATISTICS.md#editregression) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeRegression`](current/STATISTICS.md#removeregression) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createErrorBar`](current/STATISTICS.md#createerrorbar) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editErrorBar`](current/STATISTICS.md#editerrorbar) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createErrorBand`](current/STATISTICS.md#createerrorband) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editErrorBand`](current/STATISTICS.md#editerrorband) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editErrorBandBoundary`](current/STATISTICS.md#editerrorbandboundary) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createBoxPlot`](current/COMPOSITE_MARKS.md#createboxplot) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editBoxPlot`](current/COMPOSITE_MARKS.md#editboxplot) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGradientPlot`](current/GRADIENT_PLOTS.md#creategradientplot) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGradientPlot`](current/GRADIENT_PLOTS.md#editgradientplot) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createViolinPlot`](current/VIOLIN_PLOTS.md#createviolinplot) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editViolinPlot`](current/VIOLIN_PLOTS.md#editviolinplot) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createParallelAxes`](current/AXES.md#createparallelaxes) | axes | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createParallelAxis`](current/AXES.md#createparallelaxis) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editParallelAxis`](current/AXES.md#editparallelaxis) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeParallelAxis`](current/AXES.md#removeparallelaxis) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeParallelAxes`](current/AXES.md#removeparallelaxes) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createAxes`](current/AXES.md#createaxes) | axes | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createXAxis`](current/AXES.md#createxaxis) | axes | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createYAxis`](current/AXES.md#createyaxis) | axes | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createXAxisLine`](current/AXES.md#createxaxisline) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createYAxisLine`](current/AXES.md#createyaxisline) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editXAxisLine`](current/AXES.md#editxaxisline) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editYAxisLine`](current/AXES.md#edityaxisline) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createXAxisTicks`](current/AXES.md#createxaxisticks) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createYAxisTicks`](current/AXES.md#createyaxisticks) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editXAxisTicks`](current/AXES.md#editxaxisticks) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editYAxisTicks`](current/AXES.md#edityaxisticks) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createXAxisLabels`](current/AXES.md#createxaxislabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createYAxisLabels`](current/AXES.md#createyaxislabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editXAxisLabels`](current/AXES.md#editxaxislabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editYAxisLabels`](current/AXES.md#edityaxislabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createXAxisTicksAndLabels`](current/AXES.md#createxaxisticksandlabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createYAxisTicksAndLabels`](current/AXES.md#createyaxisticksandlabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editXAxisTicksAndLabels`](current/AXES.md#editxaxisticksandlabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editYAxisTicksAndLabels`](current/AXES.md#edityaxisticksandlabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createXAxisTitle`](current/AXES.md#createxaxistitle) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createYAxisTitle`](current/AXES.md#createyaxistitle) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editXAxisTitle`](current/AXES.md#editxaxistitle) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editYAxisTitle`](current/AXES.md#edityaxistitle) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editAxes`](current/AXES.md#editaxes) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editXAxis`](current/AXES.md#editxaxis) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editYAxis`](current/AXES.md#edityaxis) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeXAxis`](current/AXES.md#removexaxis) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeYAxis`](current/AXES.md#removeyaxis) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGrid`](current/GRID.md#creategrid) | grid | Aggregate create-only | Intentional; directional child actions own edits and removal | ✅ / ✅ / ✅ |
| user-facing | [`createHorizontalGrid`](current/GRID.md#createhorizontalgrid) | grid | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createVerticalGrid`](current/GRID.md#createverticalgrid) | grid | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editHorizontalGrid`](current/GRID.md#edithorizontalgrid) | grid | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editVerticalGrid`](current/GRID.md#editverticalgrid) | grid | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGrid`](current/GRID.md#editgrid) | grid | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeGrid`](current/GRID.md#removegrid) | grid | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createLegend`](current/LEGEND_AND_TITLE.md#createlegend) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editLegend`](current/LEGEND_AND_TITLE.md#editlegend) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editLegendBlock`](current/LEGEND_AND_TITLE.md#editlegendblock) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editLegendLayout`](current/LEGEND_AND_TITLE.md#editlegendlayout) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editLegendLabels`](current/LEGEND_AND_TITLE.md#editlegendlabels) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editLegendTitle`](current/LEGEND_AND_TITLE.md#editlegendtitle) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editLegendSymbols`](current/LEGEND_AND_TITLE.md#editlegendsymbols) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editLegendBorder`](current/LEGEND_AND_TITLE.md#editlegendborder) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGuides`](current/LEGEND_AND_TITLE.md#createguides) | legend_and_title | Aggregate create-only | Intentional; guide child actions own edits and removal | ✅ / ✅ / ✅ |
| user-facing | [`removeAxes`](current/LEGEND_AND_TITLE.md#removeaxes) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeGuides`](current/LEGEND_AND_TITLE.md#removeguides) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeLegend`](current/LEGEND_AND_TITLE.md#removelegend) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createTitle`](current/LEGEND_AND_TITLE.md#createtitle) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editTitle`](current/LEGEND_AND_TITLE.md#edittitle) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeTitle`](current/LEGEND_AND_TITLE.md#removetitle) | legend_and_title | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createCoordinate`](current/CORE.md#createcoordinate) | core | Mutable resource | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`editCoordinate`](current/CORE.md#editcoordinate) | core | Mutable resource | Coordinate aspect and Polar frame — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`createScale`](current/CORE.md#createscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editScale`](current/CORE.md#editscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editXScale`](current/CORE.md#editxscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editYScale`](current/CORE.md#edityscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editXOffsetScale`](current/CORE.md#editxoffsetscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editYOffsetScale`](current/CORE.md#edityoffsetscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editParallelScale`](current/CORE.md#editparallelscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editThetaScale`](current/CORE.md#editthetascale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRScale`](current/CORE.md#editrscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editColorScale`](current/CORE.md#editcolorscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editStrokeScale`](current/CORE.md#editstrokescale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editSizeScale`](current/CORE.md#editsizescale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editOpacityScale`](current/CORE.md#editopacityscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editShapeScale`](current/CORE.md#editshapescale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editStrokeWidthScale`](current/CORE.md#editstrokewidthscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editStrokeDashScale`](current/CORE.md#editstrokedashscale) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createDerivedData`](current/CORE.md#createderiveddata) | core | Immutable create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createRegressionBand`](current/STATISTICS.md#createregressionband) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRegressionBand`](current/STATISTICS.md#editregressionband) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createRegressionLine`](current/STATISTICS.md#createregressionline) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRegressionLine`](current/STATISTICS.md#editregressionline) | statistics | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`filterMarks`](current/MARK_SELECTION.md#filtermarks) | mark-selection | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeMarkFilter`](current/MARK_SELECTION.md#removemarkfilter) | mark-selection | Mutable resource | Complete | ✅ / ✅ / ✅ |
| advanced | [`setMarkVisibility`](current/MARK_SELECTION.md#setmarkvisibility) | mark-selection | Mutable resource | Complete | ✅ / ✅ / ✅ |
| advanced | [`removeMarkVisibility`](current/MARK_SELECTION.md#removemarkvisibility) | mark-selection | Mutable resource | Complete | ✅ / ✅ / ✅ |
| advanced | [`selectMarks`](current/MARK_SELECTION.md#selectmarks) | mark-selection | Stable create-only | Complete | ✅ / ✅ / ✅ |
| advanced | [`editMarkSelection`](current/MARK_SELECTION.md#editmarkselection) | mark-selection | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeMarkHighlight`](current/MARK_SELECTION.md#removemarkhighlight) | mark-selection | Mutable resource | Complete | ✅ / ✅ / ✅ |
| advanced | [`removeMarkSelection`](current/MARK_SELECTION.md#removemarkselection) | mark-selection | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`highlightMarks`](current/MARK_SELECTION.md#highlightmarks) | mark-selection | Mutable resource | Complete | ✅ / ✅ / ✅ |
| primitive | [`editSemantic`](current/PRIMITIVES.md#editsemantic) | primitives | Primitive | Complete | ✅ / ✅ / ✅ |
| primitive | [`createGraphics`](current/PRIMITIVES.md#creategraphics) | primitives | Primitive | Complete | ✅ / ✅ / ✅ |
| primitive | [`editGraphics`](current/PRIMITIVES.md#editgraphics) | primitives | Primitive | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createArcMark`](current/MARKS.md#createarcmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editArcMark`](current/MARKS.md#editarcmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createThetaAxis`](current/AXES.md#createThetaAxis) | axes | Aggregate create-only | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createRadialAxis`](current/AXES.md#createRadialAxis) | axes | Aggregate create-only | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editThetaAxis`](current/AXES.md#editThetaAxis) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRadialAxis`](current/AXES.md#editRadialAxis) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeThetaAxis`](current/AXES.md#removeThetaAxis) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeRadialAxis`](current/AXES.md#removeRadialAxis) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createThetaAxisLine`](current/AXES.md#createThetaAxisLine) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editThetaAxisLine`](current/AXES.md#editThetaAxisLine) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createRadialAxisLine`](current/AXES.md#createRadialAxisLine) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRadialAxisLine`](current/AXES.md#editRadialAxisLine) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createThetaAxisTicks`](current/AXES.md#createThetaAxisTicks) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editThetaAxisTicks`](current/AXES.md#editThetaAxisTicks) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createRadialAxisTicks`](current/AXES.md#createRadialAxisTicks) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRadialAxisTicks`](current/AXES.md#editRadialAxisTicks) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createThetaAxisLabels`](current/AXES.md#createThetaAxisLabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editThetaAxisLabels`](current/AXES.md#editThetaAxisLabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createRadialAxisLabels`](current/AXES.md#createRadialAxisLabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRadialAxisLabels`](current/AXES.md#editRadialAxisLabels) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createThetaAxisTitle`](current/AXES.md#createThetaAxisTitle) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editThetaAxisTitle`](current/AXES.md#editThetaAxisTitle) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createRadialAxisTitle`](current/AXES.md#createRadialAxisTitle) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRadialAxisTitle`](current/AXES.md#editRadialAxisTitle) | axes | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createThetaGrid`](current/GRID.md#createThetaGrid) | grid | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createRadialGrid`](current/GRID.md#createRadialGrid) | grid | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editThetaGrid`](current/GRID.md#editThetaGrid) | grid | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRadialGrid`](current/GRID.md#editRadialGrid) | grid | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editCompositionLayout`](current/COMPOSITION.md#editCompositionLayout) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`replaceCompositionChild`](current/COMPOSITION.md#replaceCompositionChild) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`insertCompositionChild`](current/COMPOSITION.md#insertcompositionchild) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeCompositionChild`](current/COMPOSITION.md#removecompositionchild) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`reorderCompositionChildren`](current/COMPOSITION.md#reordercompositionchildren) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`facet`](current/COMPOSITION.md#facet) | composition | Aggregate create-only | Complete | ✅ / ✅ / ✅ |
| user-facing | [`facetGrid`](current/COMPOSITION.md#facetgrid) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`repeatCharts`](current/COMPOSITION.md#repeatcharts) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editFacetSource`](current/COMPOSITION.md#editfacetsource) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeFacet`](current/COMPOSITION.md#removefacet) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editFacetHeaders`](current/COMPOSITION.md#editFacetHeaders) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editFacetScales`](current/COMPOSITION.md#editfacetscales) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editFacetGuides`](current/COMPOSITION.md#editfacetguides) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createScatterPlot`](current/BASIC_CHARTS.md#createscatterplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createTextPlot`](current/BASIC_CHARTS.md#createtextplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createDotPlot`](current/COMPLETE_CHARTS.md#createdotplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createLollipopPlot`](current/COMPLETE_CHARTS.md#createlollipopplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createDumbbellPlot`](current/COMPLETE_CHARTS.md#createdumbbellplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editEndpointPlot`](current/COMPLETE_CHARTS.md#editendpointplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createECDFPlot`](current/COMPLETE_CHARTS.md#createecdfplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editECDFPlot`](current/COMPLETE_CHARTS.md#editecdfplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createIntervalPlot`](current/COMPLETE_CHARTS.md#createintervalplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createRegressionPlot`](current/COMPLETE_CHARTS.md#createregressionplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createLinePlot`](current/BASIC_CHARTS.md#createlineplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createPolarScatterPlot`](current/COMPLETE_CHARTS.md#createpolarscatterplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createPolarLinePlot`](current/COMPLETE_CHARTS.md#createpolarlineplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createRadarPlot`](current/COMPLETE_CHARTS.md#createradarplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`editRadarPlot`](current/COMPLETE_CHARTS.md#editradarplot) | charts | Mutable resource | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createRugPlot`](current/COMPLETE_CHARTS.md#createrugplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createStripPlot`](current/COMPLETE_CHARTS.md#createstripplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createBeeswarmPlot`](current/COMPLETE_CHARTS.md#createbeeswarmplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createRaincloudPlot`](current/COMPLETE_CHARTS.md#createraincloudplot) | charts | Mutable resource | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`editRaincloudPlot`](current/COMPLETE_CHARTS.md#editraincloudplot) | charts | Mutable resource | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`switchCategoryMark`](current/BASIC_CHARTS.md#switchcategorymark) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editPlot`](current/COMPLETE_CHARTS.md#editplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`changeAggregate`](current/COMPLETE_CHARTS.md#changeaggregate) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`changeOrientation`](current/COMPLETE_CHARTS.md#changeorientation) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`switchMark`](current/COMPLETE_CHARTS.md#switchmark) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createBarPlot`](current/BASIC_CHARTS.md#createbarplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createHistogram`](current/BASIC_CHARTS.md#createhistogram) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createHeatmap`](current/BASIC_CHARTS.md#createheatmap) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createParallelCoordinates`](current/BASIC_CHARTS.md#createparallelcoordinates) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createRectMark`](current/MARKS.md#createrectmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editRectMark`](current/MARKS.md#editrectmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createPiePlot`](current/COMPLETE_CHARTS.md#createpieplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createRosePlot`](current/COMPLETE_CHARTS.md#createroseplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createRadialBarPlot`](current/COMPLETE_CHARTS.md#createradialbarplot) | charts | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createDensityPlot`](current/COMPLETE_CHARTS.md#createdensityplot) | statistics | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createHorizonPlot`](current/COMPLETE_CHARTS.md#createhorizonplot) | statistics | Aggregate create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createAreaPlot`](current/COMPLETE_CHARTS.md#createareaplot) | charts | Aggregate create-only | Complete | ✅ / ✅ / ✅ |
| user-facing | [`layoutSeries`](current/ENCODINGS.md#layoutseries) | encodings | Assignment | Reassignment — Implemented | ✅ / ✅ / ✅ |
| user-facing | [`createOverlay`](current/OVERLAYS.md#createoverlay) | marks | Stable create-only | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editOverlay`](current/OVERLAYS.md#editoverlay) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createLayerPlot`](current/COMPOSITION.md#createlayerplot) | composition | Structural create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`createAdjacentPlot`](current/COMPOSITION.md#createadjacentplot) | composition | Structural create-only | Intentional | ✅ / ✅ / ✅ |
| user-facing | [`editCompositionScales`](current/COMPOSITION.md#editcompositionscales) | composition | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createImageResource`](current/CORE.md#createimageresource) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`replaceImageResource`](current/CORE.md#replaceimageresource) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createImageMark`](current/MARKS.md#createimagemark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editImageMark`](current/MARKS.md#editimagemark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`removeResource`](current/CORE.md#removeresource) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createHierarchyData`](current/HIERARCHY.md#createhierarchydata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editHierarchyData`](current/HIERARCHY.md#edithierarchydata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`layoutHierarchy`](current/HIERARCHY.md#layouthierarchy) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editLayout`](current/LAYOUTS.md#editlayout) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createTreePlot`](current/HIERARCHY.md#createtreeplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editTreePlot`](current/HIERARCHY.md#edittreeplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createTreemapPlot`](current/HIERARCHY.md#createtreemapplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editTreemapPlot`](current/HIERARCHY.md#edittreemapplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`layoutGraph`](current/GRAPHS.md#layoutgraph) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGraphPlot`](current/GRAPHS.md#creategraphplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGraphPlot`](current/GRAPHS.md#editgraphplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createFontResource`](current/CORE.md#createfontresource) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`replaceFontResource`](current/CORE.md#replacefontresource) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createPartitionPlot`](current/PARTITION.md#createpartitionplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editPartitionPlot`](current/PARTITION.md#editpartitionplot) | charts | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createFlowData`](current/FLOWS.md#createflowdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editFlowData`](current/FLOWS.md#editflowdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`layoutFlow`](current/FLOWS.md#layoutflow) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createFlowNodes`](current/FLOWS.md#createflownodes) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editFlowNodes`](current/FLOWS.md#editflownodes) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createFlowLinks`](current/FLOWS.md#createflowlinks) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editFlowLinks`](current/FLOWS.md#editflowlinks) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createContourData`](current/CONTOURS.md#createcontourdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createDensityContourData`](current/CONTOURS.md#createdensitycontourdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editContourData`](current/CONTOURS.md#editcontourdata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createContourMark`](current/CONTOURS.md#createcontourmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editContourMark`](current/CONTOURS.md#editcontourmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createCalendarLayout`](current/CALENDAR.md#createcalendarlayout) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createCalendarPlot`](current/CALENDAR.md#createcalendarplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editCalendarPlot`](current/CALENDAR.md#editcalendarplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`bundleGraphEdges`](current/EDGE_ROUTES.md#bundlegraphedges) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editEdgeRoute`](current/EDGE_ROUTES.md#editedgeroute) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`applyGraphEdgeRoutesUpdate`](current/EDGE_ROUTES.md#applygraphedgeroutesupdate) | core | Immutable create-only | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGeometryData`](current/GEOMETRY.md#creategeometrydata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGeometryData`](current/GEOMETRY.md#editgeometrydata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGeoJoinData`](current/GEOMETRY.md#creategeojoindata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGeoJoinData`](current/GEOMETRY.md#editgeojoindata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGeoRouteData`](current/GEOMETRY.md#creategeoroutedata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGeoRouteData`](current/GEOMETRY.md#editgeoroutedata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGeoLODData`](current/GEOMETRY.md#creategeoloddata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGeoLODData`](current/GEOMETRY.md#editgeoloddata) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createProjection`](current/GEOMETRY.md#createprojection) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editProjection`](current/GEOMETRY.md#editprojection) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`navigateProjection`](current/GEOMETRY.md#navigateprojection) | core | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGeoShapeMark`](current/GEOMETRY.md#creategeoshapemark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGeoShapeMark`](current/GEOMETRY.md#editgeoshapemark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGeoPointMark`](current/GEOMETRY.md#creategeopointmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGeoPointMark`](current/GEOMETRY.md#editgeopointmark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGeoLineMark`](current/GEOMETRY.md#creategeolinemark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGeoLineMark`](current/GEOMETRY.md#editgeolinemark) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGeoAnnotation`](current/GEOMETRY.md#creategeoannotation) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGeoAnnotation`](current/GEOMETRY.md#editgeoannotation) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createGraticule`](current/GEOMETRY.md#creategraticule) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editGraticule`](current/GEOMETRY.md#editgraticule) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createPyramidPlot`](current/PYRAMID.md#createpyramidplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editPyramidPlot`](current/PYRAMID.md#editpyramidplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createOHLCPlot`](current/OHLC.md#createohlcplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editOHLCPlot`](current/OHLC.md#editohlcplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createWaterfallPlot`](current/WATERFALL.md#createwaterfallplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editWaterfallPlot`](current/WATERFALL.md#editwaterfallplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createTrailPlot`](current/TRAIL.md#createtrailplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editTrailPlot`](current/TRAIL.md#edittrailplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`createTablePlot`](current/TABLE.md#createtableplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |
| user-facing | [`editTablePlot`](current/TABLE.md#edittableplot) | marks | Mutable resource | Complete | ✅ / ✅ / ✅ |

## Planned direct actions

| Action | Readiness | Contract |
| --- | --- | --- |

## Planned capabilities

| Kind | Capability | Readiness | Contract |
| --- | --- | --- | --- |

## Internal inventories

- [Materialization and guide-component wrapped actions](internal/ACTIONS.md)

Internal wrapped actions are trace-visible implementation details and are not direct public actions or primitives.
