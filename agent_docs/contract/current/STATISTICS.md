# Statistical action contracts

Current direct-action contracts for this domain. Shared notation and lifecycle rules live in [`../README.md`](../README.md).

## `createECDFData`

- Signature: `createECDFData({ id, source?, field, groupBy?, weight?, missing?, as? })`.
- `id` is a required new immutable derived-dataset ID. `source` defaults to current data. `field` must contain
  finite quantitative observations. `groupBy` accepts one field or a non-empty unique field array and preserves
  groups by first source appearance.
- The output sorts support within each group and aggregates ties into one jump. It prepends one probability-zero
  row at the minimum support, then emits one row per distinct support with the cumulative count or weight and
  `F(x)=P(X<=x)`. This shape is consumed by a `step-after` line to make the visible function right-continuous.
- `weight` is optional. Omission uses valid sample count; a field uses the sum of finite non-negative weights.
  Zero-weight rows contribute no support. Negative weights and a zero denominator are errors.
- `missing` defaults to `"drop"`; `"error"` rejects the first non-finite value/weight or invalid group value.
  It never changes the negative-weight or zero-denominator errors.
- `as` optionally supplies distinct `{ value, cumulative, probability }` output names. Omission namespaces all
  names from `id`. Stored transform provenance includes the source field, grouping, weight/missing policy,
  outputs, each resolved group denominator and its positive-weight valid-row count.

### Formal values — `createECDFData`

- Implemented: `createECDFData(options: ECDFDataOptions): ChartProgram` (Full only).
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): survival/censoring and uncertainty intervals.

### Value coverage — `createECDFData`

- ✅ Covered: ties, sorting, right-continuous seed row, grouped first-appearance order, weights, missing policy,
  zero/negative weight, zero denominator, custom outputs, provenance, immutability and child trace.
- Evidence: `test/unit/grammar/transforms/ecdf.test.js`, `test/unit/actions/data/ecdf-data.test.js`.

## `createIntervalData`

- Nonweighted mean/CI accepts the same seeded percentile-bootstrap method object and exact RNG/draw
  policy as CORE createSummaryData. Method is normalized in existing interval provenance. Bootstrap
  center and percentile endpoints retain full finite JavaScript Number precision, exactly matching
  the shared summary calculation without decimal rounding. Singleton yields its own center/bounds and consumes samples;
  no eligible observations produces no interval. editIntervalData supports the same method.
  Regression, weighted CI and other statistical facade method options retain their current vocabulary.
  Evidence: `test/unit/actions/data/bootstrap-mean-ci.test.js`,
  `test/unit/actions/data/bootstrap-interval-precision.test.js`, `test/charts/bootstrap-mean-ci/`.


- Signature: `createIntervalData({ id, source?, field, groupBy?, center?, extent?, method?, level?, as? })`.
- `id`: required new immutable derived-dataset ID. `source` defaults to current data.
- `field`: finite quantitative input field. Missing and non-finite rows are omitted.
- `groupBy`: one field, a unique field array, or omission for one ungrouped summary. Group output follows
  source first appearance.
- 구간이 정의되지 않은 group(평균 구간에서 finite 값이 둘 미만)은 row가 없고, 그 group은 구간·중심 mark와
  automatic 축 domain에 없다. Group이 있는데 어느 group도 구간을 정의하지 않으면 `invalid-value`,
  `reason: "statistic-undefined"`, `statistic`(extent), `field`, `candidates: ["iqr"]`로 거부한다.
  `createIntervalPlot`/`createErrorBar` 요청에서는 `use`가 그 action이고 메시지가
  `{ center: "median", extent: "iqr" }`를 말한 같은 호출을 가리킨다(값 하나인 group에도 정의된다).
  Evidence: `test/unit/actions/charts/undefined-statistic.test.js`.
- Defaults: `center: "mean"`, `extent: "ci"`, `method: "student-t"`, `level: 0.95`. Mean supports
  `stderr`, sample `stdev`, and two-sided `ci` with `"normal" | "student-t"`; median supports only `iqr`
  and does not accept `method` or `level`.
- `as`: optional distinct `{ center, lower, upper }` output fields. Omission namespaces all three from `id`.
- Effect: wrapped `createDerivedData` records complete interval provenance and wrapped
  `materializeIntervalData` stores owned concrete rows. Explicit bootstrap mean/CI preserves the full
  finite JavaScript Number center and endpoints. Other methods retain their deterministic 12-decimal
  boundary; values below `1e-12` retain 12 significant digits.
  Center/lower/upper 중 하나라도 finite number로 표현할 수 없으면 atomic `RangeError`다. It creates no
  graphics and never changes source values.

### Formal values — `createIntervalData`

- Implemented: `createIntervalData({ id: UserId; source?: UserId; field: FieldName; groupBy?: FieldName | readonly FieldName[]; center?: "mean" | "median"; extent?: "stderr" | "stdev" | "ci" | "iqr"; method?: MeanConfidenceIntervalMethod; level?: UnitIntervalExclusive; as?: { center: FieldName; lower: FieldName; upper: FieldName } })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createIntervalData`

- ✅ Covered: grouped/ungrouped output, first-appearance order, normal/Student-t, default mean/CI/0.95, stderr, sample stdev,
  IQR, custom output fields, missing values, undersized groups, ownership, trace and invalid combinations.
- ✅ Covered: independent cars Student-t fixtures, interval containment invariants, and sub-picounit ordering.
- Evidence: `test/unit/actions/data/interval-data.test.js`,
  `test/unit/grammar/transforms/interval.test.js`, and
  `test/unit/grammar/transforms/interval-reference.test.js`.

## `createErrorBar`

- Temporal independent position options forward `temporalUnit` to the body and every cap, including later
  cap recreation. The interval itself remains quantitative; input-unit options are invalid on that interval.

- Current signature: `createErrorBar({ id?, target?, data?, x?, y?, xOffset?, yOffset?, groupBy?, coordinate?, caps?, capSize?, stroke?, strokeWidth?, strokeDash?, opacity? } = {})`.
- Exactly one of x/y is an identifiable quantitative interval channel and the other is a quantitative, nominal,
  ordinal, or temporal position channel. Interval options such as `lower`/`upper` disambiguate a quantitative
  position from a quantitative interval. This supports vertical or horizontal orientation without a separate
  orientation flag.
- Statistical intervals accept `{ field, center?, extent?, method?, level?, scale? }` and default to
  mean/Student-t CI/0.95. Explicit intervals accept `{ center, lower, upper, scale? }`, use existing rows,
  and never create derived data.
- With explicit x/y, `data` defaults to current or unique data, `coordinate` to `"main"`, position scales to
  their channel ID, and quantitative interval scales use `nice: true, zero: false`.
- A scale object containing only an existing `id` reuses that stored scale definition exactly; interval defaults
  apply only when the action must create a new scale.
- With an omitted channel, source selection is explicit `target` → current eligible encoded layer → unique
  eligible encoded layer → error. It reuses persisted data, coordinate and compatible x/y scale IDs by
  semantic capability, independently of source mark type.
- The independent position field is always statistical grouping. A persisted `group` encoding adds its field;
  color is appearance and never silently becomes grouping. Two quantitative axes or multiple source layers
  require explicit disambiguation.
- A categorical independent position may add its matching `xOffset` or `yOffset`. The offset accepts
  `{ field?, fieldType?, scale?, paddingInner?, paddingOuter? }`, is inferred from an encoded source when omitted, and
  adds its field to statistical grouping. Main rule and both caps reuse the same ordinal offset scale and padding as the
  source point. The opposite-direction offset and offsets on quantitative/temporal independent positions are rejected.
- Omitted `id` resolves once to `"errorBar"`; child data and rules are namespaced as
  `errorBarIntervalData`, `errorBarLowerCap`, and `errorBarUpperCap`.
- Effect: statistical mode calls wrapped `createIntervalData`; explicit mode uses the source dataset directly.
  The aggregate then calls main `createRuleMark`, endpoint/style assignments and, unless `caps: false`, two
  wrapped `createErrorBarCap` components. Vertical intervals store x/y/y2 and optional xOffset; horizontal intervals
  store y/x/x2 and optional yOffset. Offset center mapping survives Canvas/parent-scale rematerialization and cap
  removal/restoration.
- Appearance defaults are enabled 8-logical-pixel caps, `#4c78a8`, width `1.5`, solid dash and opacity `1`.
  `capSize` is a positive finite graphical span. Stroke width is non-negative, opacity is in `[0, 1]`, and dash
  accepts the shared named styles or an explicit dash pattern. Fixed cap spans survive Canvas/scale
  rematerialization. Statistical provenance restores titles such as `mean(field)`; explicit mode uses its center
  field as the interval-axis title.

### Formal values — `createErrorBar`

- Implemented: `createErrorBar({ id?: UserId; target?: UserId; data?: UserId; x?: PositionChannel | StatisticalIntervalChannel | ExplicitIntervalChannel; y?: PositionChannel | StatisticalIntervalChannel | ExplicitIntervalChannel; xOffset?: OffsetChannel; yOffset?: OffsetChannel; groupBy?: FieldName; coordinate?: UserId; caps?: boolean; capSize?: PositiveFinite; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; strokeDash?: DashStyle | DashPattern; opacity?: UnitInterval } = {})`, where `PositionChannel = { field?: FieldName; fieldType?: "quantitative" | "nominal" | "ordinal" | "temporal"; scale?: PositionScale }`, `OffsetChannel = { field?: FieldName; fieldType?: "nominal" | "ordinal"; scale?: OffsetScale; paddingInner?: UnitIntervalLessThan1; paddingOuter?: NonNegativeFinite }`, `StatisticalIntervalChannel = { field?: FieldName; center?: "mean" | "median"; extent?: "stderr" | "stdev" | "ci" | "iqr"; method?: ConfidenceIntervalMethod; level?: UnitIntervalExclusive; scale?: PositionScale }`, and `ExplicitIntervalChannel = { center: FieldName; lower: FieldName; upper: FieldName; scale?: PositionScale }`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createErrorBar`

- ✅ Covered: explicit canonical call, zero-option current-layer inference, explicit target, unique/ambiguous
  sources, orientation ambiguity rejection, point and line source marks, semantic group reuse and color exclusion.
- ✅ Covered: vertical/horizontal statistical intervals, explicit rows without derivation, caps on/off, cap size,
  stroke/width/dash/opacity, statistical/explicit convergence, deterministic namespacing and complete child trace.
- ✅ Covered: explicit and statistical intervals on a quantitative independent position and shared transformed-scale
  rematerialization of the main rule and both caps.
- ✅ Covered: inferred vertical xOffset and explicit horizontal yOffset, automatic inclusion in statistical grouping,
  shared point/main/cap centers, padding, Canvas resize, cap removal/restoration, orientation and parent-type rejection.
- ✅ Covered: fixed cap span through Canvas and shared-scale rematerialization, six primitive/public
  semantic-graphic-Canvas/pixel pairs, immutable source rows and atomic validation failure.
- ✅ Covered: executable child trace and interval tests cover custom center/extent/level forwarding; visual variants
  remain representative because every statistic shares the same rule/cap materialization branch.
- Evidence: `test/unit/actions/error-bars/create-error-bar.test.js` and
  `test/charts/cars-error-bar/primitive.test.js`, `test/charts/cars-error-bar/public.test.js`.

## `editErrorBar`

- Signature: `editErrorBar({ target?, data?, x?, y?, xOffset?, yOffset?, groupBy?, caps?, capSize?, stroke?, strokeWidth?, strokeDash?, opacity?, statistics? })`.
- `target` selects the stable main error-bar layer; omission uses current/unique eligible owner inference.
- `data`, `x`, and `y` replace source and channel roles in one preflighted owner edit. The edit may change
  orientation or convert statistical `{ field, center?, extent?, method?, level? }` intervals to explicit
  `{ center, lower, upper }` intervals and back. The main rule and enabled caps keep their stable IDs; statistical
  changes create a namespaced immutable interval revision and explicit changes release an unreferenced old revision.
- `xOffset`/`yOffset` follows the categorical independent axis; `false` removes it. A preserved offset moves with
  that axis when orientation changes and remains part of statistical grouping. `groupBy: false` removes explicit
  grouping when the resulting interval roles permit it.
- Omitted appearance leaves the stored value unchanged. `caps: false` removes both owned cap layers and graphics;
  `caps: true` restores missing caps from the owner's stored data, fields, coordinate, position/offset scales and padding.
- `statistics: { center?, extent?, method?, level? }` is valid only for a statistical interval owner. It partially merges with
  stored interval provenance, validates the complete center/extent/method/level combination, creates one namespaced immutable
  interval revision, explicitly rebinds the main rule and enabled caps, rematerializes them, and safely releases the
  old unreferenced dataset. Explicit center/lower/upper owners reject this option rather than changing modes.
- A combined role/statistics edit uses the same partial merge as a statistics-only edit. Inherited `method` and `level`
  survive only a CI-to-CI transition; changing extent discards them unless explicitly supplied, in which case the
  complete combination must validate. Position or grouping edits must not change that merge policy.
- Without data-role options or `statistics`, the edit retains the existing interval dataset. Main and cap
  appearance is reconciled through one wrapped `rematerializeErrorBar` action; generated cap IDs are not public
  parameters. Attached mark labels are rebound with interval revisions, and stored selections/highlights replay.
- A center point owned by `createIntervalPlot` follows the same data, position, orientation and offset revision.
  Its appearance stays unchanged. Independent consumers of the previous interval dataset stay on that dataset.
  Evidence: `test/unit/actions/error-bars/edit-error-bar.test.js`.

### Formal values — `editErrorBar`

- Implemented: `editErrorBar({ target?: UserId; data?: UserId; x?: PositionChannel | StatisticalIntervalChannel | ExplicitIntervalChannel; y?: PositionChannel | StatisticalIntervalChannel | ExplicitIntervalChannel; xOffset?: OffsetChannel | false; yOffset?: OffsetChannel | false; groupBy?: FieldName | false; caps?: boolean; capSize?: PositiveFinite; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; strokeDash?: DashStyle | DashPattern; opacity?: UnitInterval; statistics?: { center?: "mean" | "median"; extent?: "stderr" | "stdev" | "ci" | "iqr"; method?: ConfidenceIntervalMethod; level?: UnitIntervalExclusive } })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editErrorBar`

- ✅ Covered: inferred/explicit target, complete appearance patch, cap removal/restoration, cap-size geometry,
  named/explicit dash, retained data for appearance edits, statistical revision/rebind/release, explicit-owner
  rejection, nested trace, immutability and atomic validation.
- ✅ Covered: source and role replacement, orientation change, statistical/explicit conversion, stable cap IDs,
  offset migration, attached-label rebinding, highlight replay, and invalid combined-role atomic rejection.
- ✅ Covered: approved primitive/public semantic, graphic and pixel parity.
- Evidence: `test/unit/actions/error-bars/edit-error-bar.test.js` and Roadmap 3 focused-editing Gate.

## `createErrorBand`

- Temporal independent position options forward `temporalUnit` to the area and both boundary lines. Stored
  unit survives boundary removal/recreation and interval revision; the quantitative interval rejects input units.

- Current signature: `createErrorBand({ id?, target?, data?, x?, y?, groupBy?, coordinate?, fill?, opacity?, curve?, boundaries? } = {})`.
- Exactly one of x/y is a quantitative statistical or explicit interval; the other is a quantitative or temporal
  independent position. Vertical uses y/y2 and horizontal uses x/x2 on ordinary area layers.
- A statistical interval accepts `{ field, center?, extent?, method?, level?, scale? }` and defaults to
  mean/Student-t CI/0.95. It calls wrapped `createIntervalData` grouped by x and optional `groupBy`.
- Explicit y accepts `{ center, lower, upper, scale? }`, consumes existing rows, and may still use `groupBy`
  to split one closed path per series. The center field is kept as title/provenance while geometry uses lower/upper.
- With explicit x/y, `data` uses current or unique data, coordinate defaults to `"main"`, x and y scales default
  to their channel IDs with readable automatic domains, and linear scales exclude zero by default.
- A scale object containing only an existing `id` reuses its stored definition rather than applying error-band
  defaults. This preserves layered source scales during regression delegation.
- With omitted channels, source selection is explicit `target` → current eligible encoded layer → unique eligible
  encoded layer → error. The action reuses that layer's data, coordinate, compatible scales, and explicit `group`
  encoding. Adding inherited interval bounds to an automatic shared position scale rematerializes the existing
  source mark and every other complete position consumer after the scale domain expands. Two quantitative source
  axes are ambiguous until an interval option identifies one axis.
- Omitted `id` resolves once to `"errorBand"`; statistical data is namespaced as
  `errorBandIntervalData`. The aggregate calls wrapped `createAreaMark`, independent position encoding, atomic
  `encodeYRange` or `encodeXRange`, and optional `encodeGroup`. It does not duplicate field-driven color; call
  `encodeColor` on the resulting area.
- `fill` (existing `FillPaint`, including path-local linear gradients) and `opacity` use the area mark contract; defaults are the shared mark color and `0.2`. Existing
  `encodeColor` supports grouped ranged areas with inferred overlay layout and rematerializes concrete fills.
- The result is an ordinary area layer and immutable derived dataset, not a composite registry. Canvas and
  compatible scale changes rematerialize the same namespaced closed paths.
- `curve` uses the shared area curve vocabulary and defaults to `"linear"`.
- `boundaries` defaults to false. `{}` creates deterministic lower/upper ordinary line layers after the band;
  `stroke`, `strokeWidth`, `strokeDash`, and `opacity` default to the shared mark color, `1`, solid, and `1`.
  Boundary curve inherits the band curve unless an explicit boundary `curve` overrides it.
- Composite ownership uses ordinary resources only. No `semanticSpec.composites` registry is introduced:
  interval rows use the existing derived-dataset/provenance model, the representative area keeps the user ID,
  and repeatable boundary layers and graphics are deterministically namespaced by owner and role.
- The aggregate orchestrates wrapped child actions instead of duplicating their validation or materialization.
  Its rematerialization is the ordered, deduplicated union of ordinary area and boundary consumer plans, while
  earlier immutable programs retain their datasets, semantic bindings, and concrete graphics.

### Formal values — `createErrorBand`

- Implemented: `createErrorBand({ id?: UserId; target?: UserId; data?: UserId; x?: PositionChannel | StatisticalIntervalChannel | ExplicitIntervalChannel; y?: PositionChannel | StatisticalIntervalChannel | ExplicitIntervalChannel; groupBy?: FieldName; coordinate?: UserId; fill?: NonEmptyString; opacity?: UnitInterval; curve?: CurveInterpolation; boundaries?: false | { stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; strokeDash?: DashPattern; opacity?: UnitInterval; curve?: CurveInterpolation } } = {})`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

Independent lower/upper boundary appearance objects are intentionally outside
the create contract. Use `editErrorBandBoundary({ boundary: "lower" | "upper" })`
without naming generated child layers.

### Value coverage — `createErrorBand`

- ✅ Covered: direct Gapminder temporal-x statistical mode, default mean/CI/0.95, grouped first-appearance paths,
  exact primitive/public semantic-graphic-Canvas/pixel equivalence, and existing color/legend composition.
- ✅ Covered: source-layer data/coordinate/scale/group inference, vertical and horizontal statistical/explicit
  rows, source-line rematerialization after inherited shared-domain expansion, horizontal x/x2 overlay-color
  composition, deterministic ID ownership and ambiguous quantitative roles.
- ✅ Covered: atomic y/y2 and x/x2 reassignment, temporal area materialization, lower/upper boundary order,
  quantitative/temporal direct boundary positions, basic stroke/width defaults and overrides, Canvas
  rematerialization, validation failure and immutability.
- ✅ Covered: all area curve values, inherited/overridden boundary curves, dash/opacity/style validation,
  deterministic child order, Canvas/scale rematerialization, and approved primitive/public/pixel variants.
- ✅ Covered: regression-band delegation through explicit interval mode with prior semantic, graphic, ordering,
  trace, grouped/ungrouped, method, appearance, and immutability compatibility.
- Current limitation: the aggregate accepts one shared boundary recipe rather
  than independent lower/upper appearance objects.
- Evidence: `test/unit/actions/error-bands/create-error-band.test.js` and
  `test/charts/gapminder-error-band/public.test.js`, plus
  `test/unit/actions/regression/create-regression.test.js` for delegation compatibility.

## `editErrorBand`

- Signature: `editErrorBand({ target?, data?, x?, y?, groupBy?, fill?, opacity?, curve?, statistics?, boundaries? })`.
- The stable owner is an error-band area created by `createErrorBand`; omission uses current/unique inference.
- `data`, `x`, and `y` revise the source and interval/position roles together. The edit may change orientation or
  convert between statistical and explicit center/lower/upper intervals while retaining the body and enabled
  boundary IDs. `groupBy` replaces the path grouping field and `groupBy: false` removes it.
- Constant fill conflicts with an active color encoding. Remove color with `removeEncoding({ channel: "color" })`
  first; this also updates the owned legend. encodeColor field assignment explicitly replaces an ErrorBand constant fill.
- Edit-only `fill: false` removes the constant override, restoring active encoded color or the theme default.
  It is not transparency and is invalid at creation. Opacity and curve preserve interval data.
- `statistics` follows `editErrorBar`: it is statistical-owner-only, validates the complete partial merge, revisions
  immutable interval data, and rebinds/rematerializes the body and every enabled boundary.
- `boundaries: false` is a desired-state disable and succeeds when both are already absent. A boundary appearance
  object creates or edits both owned lines; `{}` enables both with defaults. Body/data and stable child role IDs remain.

### Formal values — `editErrorBand`

- Implemented: `editErrorBand({ target?: UserId; data?: UserId; x?: PositionChannel | StatisticalIntervalChannel | ExplicitIntervalChannel; y?: PositionChannel | StatisticalIntervalChannel | ExplicitIntervalChannel; groupBy?: FieldName | false; fill?: NonEmptyString | false; opacity?: UnitInterval; curve?: CurveInterpolation; statistics?: { center?: "mean" | "median"; extent?: "stderr" | "stdev" | "ci" | "iqr"; method?: ConfidenceIntervalMethod; level?: UnitIntervalExclusive }; boundaries?: false | ErrorBandBoundaryAppearance })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editErrorBand`

- ✅ Covered: inferred/explicit owner, explicit color removal before constant fill, opacity/curve, statistical revision,
  both-boundary enable/edit/disable including repeated disable, Canvas persistence, immutability, empty/invalid edit
  rejection and exact Gate parity.
- ✅ Covered: both-direction color conflicts, reset to theme/field mode, selection/highlight and boundary/statistical
  replay; `test/unit/actions/encodings/style-assignment-lifecycle.test.js`.
- ✅ Covered: source/role/group replacement, orientation change, statistical/explicit conversion, stable boundary
  ownership, highlight replay and atomic rejection of invalid combined role edits.
- Evidence: `test/unit/actions/error-bands/edit-error-band.test.js` and Roadmap 3 focused-editing Gate.

## `editErrorBandBoundary`

- Signature: `editErrorBandBoundary({ target?, boundary?, stroke?, strokeWidth?, strokeDash?, opacity?, curve? })`.
- `boundary` is `"both" | "lower" | "upper"` and defaults to `"both"`. Missing selected boundaries are created
  from the owner provenance; existing selected boundaries are partially edited. The other boundary is untouched.
- The public target is always the error-band owner, never a generated lower/upper layer ID.

### Formal values — `editErrorBandBoundary`

- Implemented: `editErrorBandBoundary({ target?: UserId; boundary?: "both" | "lower" | "upper"; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; strokeDash?: DashStyle | DashPattern; opacity?: UnitInterval; curve?: CurveInterpolation })`.
- Proposed (NOT IMPLEMENTED): boundary removal is not part of this appearance edit.

### Value coverage — `editErrorBandBoundary`

- ✅ Covered: both/default, lower and upper selection, missing-component creation, existing-component edit,
  independent appearance, child trace, invalid selection/style and immutable failure.
- ✅ Covered: approved absent-to-both boundary primitive/public and pixel parity.
- ✅ Covered: both-direction color conflicts, reset to theme/field mode, selection/highlight and boundary/statistical
  replay; `test/unit/actions/encodings/style-assignment-lifecycle.test.js`.
- Evidence: `test/unit/actions/error-bands/edit-error-band.test.js` and Roadmap 3 focused-editing Gate.

## `createRegression`

- `placement?: "source" | "plot-last"`: 생략은 기존 source 배치와 저장형태를 보존한다.
  Source는 band → source point → fit이다. Plot-last는 기존 plot marks 뒤에 band → fit을
  붙이고 grid/frame/axis overlay ownership을 보존한다. 같은 owner의 `editRegression`으로
  전환하며 source-follow, data/model/interval edits와 editable persistence에서 유지한다.
  `createRegressionPlot`도 전달한다. 새로 나중에 생성하는 mark는 일반 authoring 순서를
  따른다. 회귀 owner 편집 시 plot-last 정책을 다시 적용한다.
  Evidence: `test/unit/actions/regression/placement.test.js`.


- Signature: `createRegression({ target?, x?, y?, groupBy?, method?, degree?, span?, robustIterations?, confidenceMethod?, level?, confidence?, interval?, band?, line?, sourceBinding? })`
- `target`: quantitative x/y point mark ID. 생략하면 current mark 또는 current mark가 속한 point(회귀를 만든 직후의
  current mark는 그 fit line이다), 아니면 유일한 eligible point를 추론한다. 없는 mark ID는
  `{ code: "missing-resource", resourceId, optionPath: "target", candidates }`, 있지만 회귀를 맞출 수 없는 mark는
  `{ code: "incompatible-resource", reason: "regression-source", target, optionPath: "target", candidates }`로
  거부하고 메시지 `A regression cannot be fitted to "<id>": <why>`가 point mark가 아닌지, 어느 position이
  quantitative가 아닌지를 말한다. 추론이 모호하면 `{ code: "ambiguous-resource", optionPath: "target", candidates }`다.
- 이미 회귀가 있는 point에 다시 호출하면(point 하나에 회귀는 하나다) 두 번째 회귀를 만들거나
  `Dataset … already exists`로 거부하지 않고 그 회귀를 revise한다. `createTitle`/`createLegend`가 이미 있는 guide에
  하는 것과 같은 규칙이다: 호출이 말한 option만 같은 owner의 child `editRegression`으로 전달하고(`x`/`y`를 말하면
  fixed가 되는 규칙 포함), 아무것도 말하지 않은 호출은 chart를 그대로 돌려준다(trace에는 child 없는
  `createRegression` 한 건). 명시적 `groupBy: undefined`는 create의 의미대로 `groupBy: false`로 전달한다. 이전
  요청의 fit parameter와 band/line에 준 모양은 말하지 않은 한 유지된다.
- `x`, `y`: non-empty field names. 생략하면 target의 x/y encoding field를 사용한다.
- `groupBy`: nominal field, false, true, or legacy explicit undefined. Omission infers one matching color/shape field;
  ambiguous candidates fail. False requests one ungrouped model and survives JSON serialization. Explicit undefined
  keeps its existing JavaScript opt-out. Editors preserve omission, reject undefined and clear with false.
  호출이 `groupBy` key를 갖지 않거나 `groupBy: true`를 말하면 owner config에 `groupByInferred: true`를 남긴다. 이
  표시는 "grouping은 point의 series에서 읽은 것"이라는 뜻이며 editable snapshot에 저장된다. 표시가 없는
  config(명시한 `groupBy`, 이전 버전의 저장본)는 명시한 것으로 취급한다. `true`는 생략과 같은 뜻을 말로 한 것이며
  ("point가 그려진 series대로"), 문자열이 아니므로 어떤 field 이름도 차지하지 않는다: `"auto"`를 포함한 모든
  문자열은 field 이름이다(`test/unit/actions/encodings/group-inference-opt-out.test.js`).
- Color scale: grouping field가 point의 color field와 같으면 line은 point의 color scale을 공유하고, 아니면 회귀 자신의
  `<id>RegressionColor` scale을 쓴다. 이 관계는 만든 순서와 무관하게 state의 함수다
  (`regressionColorScale`): grouped 회귀가 있는 point를 나중에 같은 field로 color-encode하면 line이 point의 scale로
  옮겨가고, point의 color field가 바뀌면 fixed 회귀의 line은 자신의 scale로 돌아가 point의 palette domain에 회귀의
  category가 섞이지 않는다. 회귀가 만든 `<id>RegressionColor`는 아무도 읽지 않게 되면(grouping 제거, point의
  field로 변경, 회귀 제거) 제거한다. `encodeColor`가 point에 만든 scale은 point의 것이며 `removeEncoding`의
  contract대로 남는다(ENCODINGS.md `removeEncoding`: named scale 유지).
- `sourceBinding`: `"fixed" | "follow"`. 기본값은 호출이 말한 것으로 정한다. `x`와 `y`를 모두 생략해 point에서
  읽으면 `"follow"`, 둘 중 하나라도 명시하면 `"fixed"`다. 명시한 `sourceBinding`은 항상 우선하며,
  `sourceBinding: "fixed"`는 point에서 읽은 field에 회귀를 고정한다. Roadmap 8 결정 기록 D07의 "fixed default"는 이
  규칙으로 대체되었다: 기본값은 이제 "x와 y를 point에서 읽으면 follow"다. Follow는 point layer의
  `derivedBindings.regression = { mode: "follow", roles: ["data", "x", "y"] }`로 기록되고, fit 옵션만 넘기는
  `createRegressionPlot`의 회귀도 같은 기본값으로 follow한다. Binding과 무관하게 호출 뒤 current mark는 fit line,
  current data는 fitted data다(binding을 기록하는 child `editSemantic`은 context를 바꾸지 않는다).
- Follow하는 회귀(원칙: plot에서 읽은 것은 plot을 따르고, 작성자가 말한 것은 남는다): top-level request가 끝날
  때마다 point의 data·x·y를 다시 읽어 달라졌으면 같은 owner를 `editRegression`으로 다시 맞춘다
  (`src/actions/regression/follow.js`). `groupByInferred`가 있으면 point의 series(color/shape field)도 다시 읽어
  regroup한다: `encodeColor`로 series가 생기면 series마다 한 줄, `removeEncoding`으로 없어지면 한 줄이 된다. 명시한
  `groupBy`(`false` 포함)는 그대로 남는다. 다시 맞춘 뒤에도 current mark/data는 request가 남긴 그대로다. Point의
  mark filter가 제거되어 회귀만 읽던 filtered dataset은 다시 맞춘 뒤 release한다.
- Plot revision: `editPlot`, `switchMark`와 공용 `rebuildPlot`을 지나는 모든 편집에서, `createRegression`으로 point에
  붙인 회귀는 교체된 point에 다시 맞춰진다(`src/actions/regression/carry.js`). 통계 parameter, `placement`, binding,
  명시한 `groupBy`, band 유무, 그리고 `editRegressionBand`/`editRegressionLine`/`editRegression`으로 band와 line에 준
  모양(요청만으로 그린 baseline과 다른 값), line/band에 붙인 label·legend를 유지한다. Follow하는 회귀는 교체된
  point의 field와 series를 읽고, field를 명시한 fixed 회귀는 그 field와 읽던 dataset을 유지한다. 회귀의 fitted
  data를 읽는 파생 dataset(`createRegressionStatisticsData`)은 새 fit을 읽도록 한 번 revision된다. 교체된 plot이
  스스로 회귀를 맞추는 종류(`switchMark({ to: "regression" })`)이면 그 plot의 요청이 말하지 않은 fit 옵션을 넘겨받아
  plot 기록의 일부가 되고, 회귀가 받았던 field(`x`/`y`)와 dataset은 회귀 자신의 것으로 유지된다.
  `createRegressionPlot`이 만든 회귀 중 point를 follow하는 것은 plot 자신의 요청이 다시 만들고, fixed인 것은 다른
  회귀와 같이 carry되어 plot이 다시 만든 회귀에 field·dataset·grouping이 전달된다. `"fixed"`는 "맞춘 것을 유지한다"는
  뜻이므로 요청에서 fixed로 만든 회귀(`createRegressionPlot({ sourceBinding: "fixed" })`)도 `editPlot({ y })` 뒤에
  맞춘 field에 남는다. 다시 만드는 plot의 요청이 `sourceBinding: "follow"`를 말하면(`editPlot({ sourceBinding:
  "follow" })`) 그 회귀는 point를 읽고, 회귀가 받았던 field·dataset은 전달하지 않는다. 기록에 넘겨받는 fit은
  `editRegression` 절의 기록 규칙(지금의 회귀를 다시 만드는 요청)으로 적는다.
  Regression plot을 다른 종류로 바꾸면(`switchMark({ to: "point" | "line" | ... })`) 새 plot은 그 종류뿐이며, plot
  요청이 맞춘 회귀는 binding과 무관하게 그 요청과 함께 사라진다(follow하는 회귀의 기존 동작과 같다).
  `createRegression`으로 따로 붙인 회귀만 다른 종류로 carry되거나 `regression-not-kept`로 거부된다.
- Turn: `editPlot({ orientation })`처럼 plot의 value 축이 바뀌는 revision에서는(`rebuildPlot`이 statistical
  reference에 넘기는 것과 같은 `fromAxis`/`toAxis`) fixed 회귀가 받은 `x`와 `y`가 point의 field와 함께 자리를
  바꾼다. 회귀는 언제나 세로축 field를 가로축 field로 설명하므로 turn 뒤에는 follow하는 회귀와 같이 "지금 세로인
  것을 지금 가로인 것으로" 설명한다. 같은 fit을 옆으로 눕혀 그리는 것은 아니다(band/line component는 x에 대한 y만
  그린다). Field만 다시 말한 revision(`editPlot({ x, y })`)은 turn이 아니며 fixed 회귀는 그대로다.
- 유지할 수 없는 회귀는 조용히 버리지 않고 `src/core/authoredState.js`의 한 함수로 거부한다. 입력 program은 불변이다.
  - 교체된 mark나 re-encode 뒤의 point가 두 quantitative position을 가진 point mark가 아니면
    (`switchMark({ to: "line" | "bar" })`, `editPlot({ x: "<nominal>" })`, `encodeX({ fieldType: "nominal" })`,
    follow하는 회귀의 `removeEncoding({ channel: "y" })`) `{ code: "incompatible-resource", reason:
    "regression-not-kept", use: "removeRegression", target: <point id> }`이고 메시지는
    `<operation> cannot keep the regression of "<id>": <why> Remove it with removeRegression({ target: "<id>" }) before this edit.`다.
    회귀가 있는 point의 `encodeX`/`encodeY`가 quantitative가 아닌 `fieldType`을 말하면 encoder 자신의 scale 오류
    대신 이 거부로 답한다(fixed 회귀 포함). `createRegressionPlot`으로 만든 plot의 `editPlot({ x: "<nominal>" })`도
    같다: plot을 다시 만드는 child `createRegression`의 `regression-source` 거부를, 요청 전에 그 point에 회귀가
    있었으면 request recovery(`src/actions/regression/follow.js`)가 요청의 이름으로 이 거부로 바꾼다. 회귀가 없던
    곳에 처음 요청한 경우(`createRegressionPlot({ x: "<nominal>" })`)는 `regression-source` 그대로다.
  - Point의 series를 따르는 grouping(`groupBy` 생략 또는 `true`)은 series마다 fit할 수 있을 때만 series마다 한 줄이고,
    한 series라도 fit할 수 없으면(그룹당 세 행 미만, x가 변하지 않음) 모든 point에 한 줄이다(`groupByInferred`는
    남아 뒤의 color가 fit할 수 있으면 다시 regroup한다). `createRegression`, follow, plot revision의 carry,
    `editRegression({ groupBy: true })`가 같은 함수(`fitBySeriesOrAll`, `resolve.js`)를 지나므로 color와 회귀의
    순서와 무관하게 같은 chart다. 거부하지 않는다.
  - Series가 하나로 정해지지 않으면(color와 shape가 서로 다른 field) `{ reason: "regression-group-not-kept", use: "editRegression", target, optionPath:
    "groupBy" }`이고 메시지는 `editRegression({ target: "<id>", groupBy: false })`를 안내한다. 모호한 경우 `code`는
    `ambiguous-resource`, `candidates`는 후보 field다. Grouping을 명시하면 같은 편집이 통과한다.
  - `removeMark({ target: <band 또는 line id> })`는 `{ reason: "owned-mark", use: "removeRegression", target:
    <point id> }`로 거부하고 `removeRegression({ target: "<point id>" })`을 안내한다.
- `method`, `degree`, `span`, `robustIterations`: Implemented regression method contract를 child `createRegressionData`에 전달한다.
  Polynomial degree는 `1..32`, LOESS degree는 `1|2`(기본1)이며 derived output/work limits도
  child data contract와 동일하다. Degree2는 기존 line만 materialize하며 confidence band를 추가하지 않는다.
- `confidenceMethod`, `level`: `"normal" | "student-t"`와 `(0, 1)` finite number. 기본은
  Student-t와 `0.95`. 회귀 모델 선택의 `method`와 이름 충돌을 피하기 위해 CI method는
  `confidenceMethod`로 드러낸다. `confidence`는 `level`의 compatibility alias이며 함께 주면 같아야 한다.
- `interval`: Implemented `"mean" | "prediction"`; 기본값은 `"mean"`이며 LOESS에서는 생략해야 한다.
- `band`: style object 또는 `false`. linear/polynomial은 생략 시 band를 만들고,
  LOESS는 생략/false일 때 band child를 만들지 않으며 object는 오류다.
- `method:"exp"`는 CORE의 response-weighted log fit을 그대로 사용한다. Interval 생략/false만
  허용하고 band 생략/false는 line만 만든다. Explicit band object·confidence 옵션은 오류다.
  Exp로 편집하면 inherited CI 설정과 owned band를 제거하고 linear/polynomial로 돌아가면
  기존 기본 band를 복원한다. Data-only 및 facade 모두 같은 positive-response 검사를 사용한다.
- `band.color`: non-empty color string, 기본 theme regression-band color `"#111111"`.
- `band.opacity`: `[0, 1]` finite number, 기본값 `0.18`.
- `line.strokeWidth`: non-negative finite number, 기본값 `3`.
- `band.stroke`, `band.strokeWidth`: Implemented area outline contract다.
- `line.curve`: Implemented shared `CurveInterpolation`이며 line child로 전달된다.
- `band.curve`: Implemented shared `CurveInterpolation`이며 area child로 전달된다.
- Effect: target ID로 namespace한 derived data, area band와 line layer를 만들고 point layer의 coordinate와
  x/y scales를 공유한다. group field가 point color와 같으면 color scale도 공유한다.
- Coverage: `test/unit/actions/regression/create-regression.test.js`와 regression chart tests가 inference,
  ambiguity, grouped/ungrouped, namespacing, geometry와 Canvas rematerialization을 검증한다. confidence와
  appearance boundary의 전체 조합은 부분적이다.

### Formal values — `createRegression`

- Implemented: `createRegression({ target?: UserId; x?: FieldName; y?: FieldName; groupBy?: FieldName | boolean; sourceBinding?: "fixed" | "follow"; line?: { strokeWidth?: NonNegativeFinite; curve?: CurveInterpolation } } & ({ method?: "linear"; confidenceMethod?: ConfidenceIntervalMethod; level?: UnitIntervalExclusive; confidence?: UnitIntervalExclusive; interval?: "mean" | "prediction"; band?: false | RegressionBandOptions } | { method: "polynomial"; degree?: PositiveInteger; confidenceMethod?: ConfidenceIntervalMethod; level?: UnitIntervalExclusive; confidence?: UnitIntervalExclusive; interval?: "mean" | "prediction"; band?: false | RegressionBandOptions } | { method: "loess"; degree?: 1 | 2; span?: UnitIntervalExclusiveZero; robustIterations?: NonNegativeInteger; band?: false } | { method: "exp"; interval?: false; band?: false }))`
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createRegression`

- `target`, `x`, `y`
  - ✅ Covered: current/unique inference, explicit values, ambiguous/invalid target와 field override.
- `groupBy`
  - ✅ Covered: color/shape inference, explicit field, explicit ungrouped `undefined`, ambiguous candidates.
- `confidenceMethod`, `level`, `confidence`
  - ✅ Covered: omission→Student-t/`0.95`, normal opt-in, alias/conflict and invalid values via child data action.
- `band.color`, `band.opacity`, `line.strokeWidth`
  - ✅ Covered: defaults and representative explicit styles.
  - ✅ Covered: executable child actions own color/type and numeric endpoint validation while aggregate tests verify
    exact forwarding, hierarchy and atomic failure.
- ✅ Covered: band outline/curve and line curve forwarding through corresponding component actions.
- ✅ Covered: polynomial/LOESS method forwarding, linear/polynomial prediction interval, method-specific
  band creation/opt-out와 child trace hierarchy.
- ✅ Covered: degree2 facade, immutable degree reset, follow-source, facet와 restored geometry in
  `test/unit/actions/data/loess-lifecycle.test.js`.
- 다시 호출
  - ✅ Covered: 회귀가 있는 point의 `createRegression`(옵션 없음→변화 없음과 child 없는 trace, method/groupBy/x·y
    명시→child `editRegression`과 fit 하나), 작성한 band/line 모양과 이전 parameter 유지, current mark가 속한
    point로의 target 추론, `regression-source`/`missing-resource` 거부.
- `groupBy: true`
  - ✅ Covered: create에서 생략과 같은 state, `"auto"`라는 이름의 field는 field로 읽힘.
- Color scale
  - ✅ Covered: 자체 scale의 생성과 제거(grouping 제거, point가 같은 field로 color-encode, 다른 field로 regroup),
    fixed 회귀가 recolor된 point의 palette를 돌려줌, `removeEncoding` 뒤 회귀가 남긴 것이 없음.
- Turn
  - ✅ Covered: fixed 회귀의 x/y 교환과 작성한 line 모양 유지, follow 회귀와 regression plot의 turn, field만 다시
    말한 revision에서 fixed 유지.
- `sourceBinding`
  - ✅ Covered: 생략 시 x/y 생략→`"follow"`, x 또는 y 명시→`"fixed"`, 명시한 `"fixed"`/`"follow"` 우선,
    `createRegressionPlot` follow, binding과 무관한 current mark/data, follow re-encode의 refit과 fixed의 유지.
  - ✅ Covered: inferred grouping의 regroup(color 추가·교체·제거), 명시한 `groupBy`(`false` 포함) 유지, editable
    snapshot 왕복, mark filter 추가·제거.
- ✅ Covered: plot revision carry(`editPlot` field/color/orientation, `switchMark` point/regression): parameter,
  placement, binding, band 유무, 작성한 line/band 모양, line label·legend, regression statistics의 새 fit.
- ✅ Covered: regression plot의 fixed 회귀 carry와 `editPlot({ sourceBinding: "follow" })`의 follow 복귀, 다른 종류로
  바꾼 regression plot에서 회귀가 binding과 무관하게 사라짐.
- ✅ Covered: `regression-not-kept`(`switchMark` line/bar, `editPlot` nominal x, `encodeX`/`encodeY` nominal,
  `removeEncoding` y)와 안내한 call 뒤의 통과, 거부 뒤 입력 불변.
- ✅ Covered: fit할 수 없는 series(그룹당 행 부족)는 `encodeColor`/`editPlot`/`createRegression`/regression plot의
  어느 순서에서도 모든 point에 한 줄이고, 뒤의 fit 가능한 color로 regroup함; 순서와 무관한 같은 line 수·색·경로;
  명시한 `groupBy`와 continuous color는 series가 아님(`test/unit/actions/regression/regression-follows-plot.test.js`).
- ✅ Covered: regression plot의 `editPlot({ x | y: "<nominal>" })`가 `regression-not-kept`/`removeRegression`으로
  거부되고 입력이 불변이며 안내한 call 뒤에 통과함.
- Evidence: `test/unit/actions/regression/create-regression.test.js`,
  `test/unit/actions/regression/source-binding.test.js`,
  `test/unit/actions/regression/regression-follows-plot.test.js`,
  `test/unit/actions/regression/regression-later-requests.test.js` and regression chart tests.

## `editRegression`

- `placement`는 create와 같은 closed vocabulary다. 생략 시 현재 정책 유지, 명시하면 source/plot-last로 재배치한다.

- Signature: `editRegression({ target?, data?, x?, y?, groupBy?, method?, degree?, span?, robustIterations?, confidenceMethod?, level?, confidence?, interval?, band?, line?, sourceBinding? })`.
- `sourceBinding`: 생략하면 현재 binding을 유지한다. 단, 같은 호출이 `data`, `x`, `y` 중 하나를 말하면 그것은 작성자가
  말한 것이므로 회귀는 `"fixed"`가 되어 그 값에 남는다(`derivedBindings.regression` 제거). 같은 호출에서
  `sourceBinding: "follow"`를 함께 말하면 follow를 유지하며, 이때 말한 data/x/y는 point의 것과 같아야 한다.
  `groupBy`에 field나 `false`를 말하면 `groupByInferred` 표시를 지워 이후 point의 series를 따르지 않는다.
- `groupBy: true`는 말했던 grouping을 point에게 돌려준다: 지금 point의 series(color/shape field)로 다시 맞추고
  `groupByInferred: true`를 다시 남기므로, follow하는 회귀는 이후 series가 바뀔 때마다 regroup한다. Fixed 회귀는
  이때 한 번 읽은 grouping에 남는다(`"fixed"`는 맞춰진 것을 유지한다). Color와 shape가 서로 다른 field면
  `{ code: "ambiguous-resource", optionPath: "groupBy", target, candidates }`로 거부한다.
- `target` is the stable point owner passed to or inferred by `createRegression`; generated band and line IDs are not
  ordinary targets. Omission resolves the regression of the mark being worked on (the current mark, or the points the
  current mark belongs to: the fit line is current right after `createRegression`), then one unique regression owner,
  and rejects ambiguity with `{ code: "ambiguous-resource", optionPath: "target", candidates }`. An unknown owner is
  `{ code: "missing-resource", resourceId, optionPath: "target", candidates }`. Owner를 확인한 뒤 변경값이 없는
  요청은 차트를 그대로 반환한다(LIFECYCLE.md).
- Regression plot의 기록(one source of truth): `createRegressionPlot`의 요청은 point가 놓이는 자리(`x`, `y`,
  `data`)와 회귀를 맞추는 방법(fit options)을 말한다. 그 plot의 회귀에 대한 top-level `editRegression`(또는 있는
  회귀 위의 `createRegression`)이 말한 fit option(`groupBy`, `method`, `degree`, `span`, `robustIterations`,
  `confidenceMethod`, `level`, `confidence`, `interval`, `band`, `line`, `predict`, `missing`, `placement`)은 plot
  기록에 합쳐져 이후 `editPlot`/`switchMark`가 그 방법으로 다시 만든다. 기록은 단순 병합이 아니라 "지금의 회귀를
  다시 만드는 요청"이다(`regressionInPlotRequest`): model option(`method`…`interval`)은 기록이 말하는 그대로
  지금의 parameter로 normalize되면 그대로 두고, 아니면 이번 요청이 말한 것과 아직 맞는 것만 남기며(예: LOESS→linear
  뒤의 `span`, exp로 바꾼 뒤의 `degree`, `level`로 바뀐 `confidence`는 빠진다), 그래도 맞지 않으면 normalized model
  전체를 적는다. Model이 band를 그리는데 회귀에 band가 없으면 `band: false`, band가 다시 생기면 `band: false`를 지우고,
  band를 그리지 않는 model(LOESS, exp, `interval: false`)에서는 band style object를 지운다. `predict`는 병합하지 않고
  통째로 바꾸며 `predict: false`는 기록에서 지운다. 회귀에 없는 `missing`도 지운다. `createRegression({ groupBy:
  undefined })`는 create의 뜻대로 `groupBy: false`로 기록한다. `switchMark({ to: "regression" })`가 넘겨받은 fit도
  같은 규칙으로 기록한다. `editRegression`의 `x`/`y`/`data`는 plot의
  position이 아니라 회귀 자신의 source이므로 기록의 `x`/`y`를 바꾸지 않고 point도 옮기지 않는다. 대신 결과
  binding이 기록의 `sourceBinding`과 다르면 기록에 그 binding(`"fixed"`/`"follow"`)을 적어, 기록과 회귀의 binding이
  항상 같은 말을 하게 한다. Fixed가 된 회귀의 field·dataset은 plot revision에서 carry된다(`createRegression` 절).
  `editPlot` 뒤 `editRegression`, `editRegression` 뒤 `editPlot` 두 순서 모두 point는 plot 요청의 field, 회귀는
  받은 field에 남는다. 다른 mark의 회귀를 편집한 요청은 regression plot의 기록을 건드리지 않는다
  (`src/actions/regression/record.js`, `registerPlotPartRevision` in `src/actions/charts/plotRecord.js`).
  기록을 고치는 것은 작성자가 쓴 top-level 요청의 result policy다. Faceted chart는 요청을 `editFacetSource` 안의
  child로 replay하므로 이 갱신이 일어나지 않는다(`editBoxPlot` 등 다른 plot editor의 기록 갱신과 같은 현재 동작).
  다음 plot revision은 fixed 회귀를 carry하며 기록을 맞추고, follow하는 회귀에 준 fit 변경은 그 revision에서
  기록의 fit으로 다시 만들어진다.
- `data`, `x`, and `y` partially replace fitted-data provenance. `groupBy` accepts a field or `false` to remove
  grouping. Omitted data roles remain stored. Stable owner, line/band IDs, coordinate, and position scale IDs remain;
  line/band encodings and band provenance are reconciled to the complete candidate.
- Method-specific values follow `createRegression`. A data-role or statistical change creates one deterministic
  immutable derived dataset revision, rebinds the owned band and line to it, rematerializes them, and releases the old
  unreferenced revision. An explicit legacy `confidence` value replaces the stored normalized `level`; supplying both
  aliases still requires equal values. Appearance-only `band`/`line` patches retain the current derived dataset.
- `band: false` removes the owned band. Switching to LOESS also removes it; switching back to linear/polynomial or
  passing a band object recreates it under the same stable owner role. `line` is always retained.
- The complete patch is validated before any returned program state changes. Earlier programs and source data remain
  immutable.

### Formal values — `editRegression`

- Implemented: `editRegression({ target?: UserId; data?: UserId; x?: FieldName; y?: FieldName; groupBy?: FieldName | boolean; sourceBinding?: "fixed" | "follow"; method?: "linear" | "polynomial" | "loess" | "exp"; degree?: PositiveInteger; span?: UnitIntervalExclusiveZero; robustIterations?: NonNegativeInteger; confidenceMethod?: ConfidenceIntervalMethod; level?: UnitIntervalExclusive; confidence?: UnitIntervalExclusive; interval?: "mean" | "prediction"; band?: false | RegressionBandOptions; line?: { strokeWidth?: NonNegativeFinite; curve?: CurveInterpolation } })` with method-specific runtime validation.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editRegression`

- ✅ Covered: linear→polynomial and data/x/y/group revisions, exact derived rows and band/line graphics,
  group removal/addition, stable component/position identities, appearance-only data retention, LOESS band removal,
  later band restoration, legacy-confidence replacement, owner inference, invalid data/fields/nested options and
  immutable failure.
- ✅ Covered: approved regression owner-edit primitive/public and PNG parity.
- ✅ Covered: `sourceBinding` 전환과 snapshot 왕복, `data`/`x`/`y`를 말하면 fixed가 되는 규칙, parameter-only edit의
  follow 유지, `groupBy` 명시 뒤 series를 따르지 않음.
- ✅ Covered: `groupBy: true`로 series를 다시 따름(이후 recolor·color 제거의 regroup), 모호한 series의
  `ambiguous-resource`와 입력 불변, regression plot 기록에 `groupBy: true`가 남고 다시 만든 plot이 그때의 series를 읽음.
- ✅ Covered: regression plot의 기록과 binding 일치(두 순서, 같은 field로 pin, follow로 되돌림, turn), fit option이
  `editRegression`/`createRegression` 어느 쪽으로 말해도 기록에 남음, 다른 회귀의 편집이 기록을 건드리지 않음,
  current mark가 속한 point로의 owner 추론.
- ✅ Covered: 기록이 지금의 회귀를 다시 만듦(LOESS→linear, band style→LOESS, cubic→exp, `confidence`→`level`,
  `interval: false`→`"mean"`, `predict` 교체와 `predict: false`를 `editRegression`/`createRegression` 양쪽으로 말한 뒤
  `editPlot`이 같은 parameter와 band 유무를 만듦), `createRegression({ groupBy: undefined })`의 `false` 기록,
  `editPlot({ sourceBinding: "follow" })`로 point를 다시 읽음, 다른 종류로 바꾼 regression plot에서 binding과 무관하게
  회귀가 사라짐.
- Evidence: `test/unit/actions/regression/edit-regression.test.js`,
  `test/unit/actions/regression/source-binding.test.js`,
  `test/unit/actions/regression/regression-follows-plot.test.js`,
  `test/unit/actions/regression/regression-later-requests.test.js` and Roadmap 3 focused-editing Gate.

## `removeRegression`

- Signature: `removeRegression({ target? })`.
- `target`: 회귀를 맞춘 point mark ID, 또는 그 회귀의 band/line ID(같은 회귀로 해석한다). 생략하면 chart에 하나뿐인
  회귀다. 제거는 current mark로 정하지 않는다: 회귀가 여럿이면
  `{ code: "ambiguous-resource", optionPath: "target", candidates }`로 거부한다. Mark가 아닌 ID는
  `{ code: "missing-resource", resourceId, optionPath: "target", candidates }`로 거부한다.
- Effect: 그 회귀의 line과 band layer(그 위에 붙인 label·legend 포함), fitted derived dataset, 회귀가 자기 그룹을
  위해 만든 color scale(`<id>RegressionColor`, 다른 consumer가 없을 때), owner의 `regression` mark config,
  `derivedBindings.regression` follow binding을 제거한다. Point layer, 그 data·scale·axis·grid·legend는 그대로다.
  결과는 회귀를 붙이기 전의 chart와 같은 semantic/graphic/guide state이며 current mark는 point, current data는
  point의 data다. Fitted data를 다른 dataset(`createRegressionStatisticsData`)이 읽고 있으면 그 dataset은 남고,
  같은 point에 다음에 맞추는 회귀가 그 fit을 승계한다(reader를 새 fit으로 revision하고 옛 fit을 release).
- `createRegressionPlot`으로 만든 plot에서 부르면 같은 point의 scatter plot이 남는다. Plot 기록의 action은
  `createScatterPlot`이 되고 fit 옵션은 기록에서 빠지므로 이후 `editPlot`/`switchMark`가 회귀를 되살리지 않는다.
- 제거할 회귀가 없으면 program을 바꾸지 않는다(`removeGrid`, target 없는 `removeLegend`,
  `removeMarkLabels({ source })`와 같은 관례). 회귀가 없는 기존 mark를 `target`으로 준 경우도 같다.
- 전체 요청은 첫 state-changing child 전에 검증하며 입력 program은 불변이다. `BasicChartProgram`에는 회귀 action이
  없으므로 full `ChartProgram`에만 등록한다.
- Faceted chart에서는 다른 chart-authoring action과 같이 facet source에 replay된다(`DEFAULT_ACTION_METHODS`에
  등록되어 `editFacetSource`를 지난다): 모든 panel에서 회귀가 제거되고 point는 남는다.
- `regression-not-kept` 거부(`createRegression` 절)가 안내하는 call이며, 제거 뒤에는 거부되었던 편집이 통과한다.

### Formal values — `removeRegression`

- Implemented: `removeRegression({ target?: UserId })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeRegression`

- `target`
  - ✅ Covered: 생략(current mark, 유일한 회귀), point ID, band/line ID, 여러 회귀 중 current, 모호한 경우의
    `ambiguous-resource`, mark가 아닌 ID의 `missing-resource`, 알 수 없는 option 거부.
- ✅ Covered: 제거 뒤 state가 회귀 이전의 scatter와 같음(layer, dataset, scale, guide, context), 자체 color scale
  제거와 point의 color scale 유지, 이후 편집 뒤 제거, 회귀가 없을 때 변화 없음, regression plot → scatter plot 기록과
  이후 `editPlot`/`switchMark`, statistics가 읽는 fit의 승계, `removeMark` part 거부의 안내.
- ✅ Covered: faceted chart에서의 제거(facet source로 replay되어 모든 panel에서 line·band·fitted data가 사라지고
  point가 남음, 다시 `createRegression` 가능, 한 번 더 제거하면 변화 없음).
- Evidence: `test/unit/actions/regression/regression-follows-plot.test.js`,
  `test/unit/actions/regression/regression-later-requests.test.js`.

## `createRegressionBand`

- Signature: `createRegressionBand({ id, data, x, lower, upper, groupBy?, coordinate, xScale, yScale, color?, opacity?, stroke?, strokeWidth?, curve? })`
- `id`, `data`: 필수 새 area layer ID와 regression derived dataset ID.
- `x`, `lower`, `upper`: 필수 quantitative result fields.
- `groupBy`: optional nominal series field.
- `coordinate`, `xScale`, `yScale`: 필수 existing shared resource IDs.
- `color`, `opacity`: `createAreaMark` appearance contract; defaults는 regression band theme와 `0.18`.
- `stroke`, `strokeWidth`: Implemented optional area outline. Width default는 `1`이며 stroke 없이 width만
  지정할 수 없다.
- `curve`: Implemented shared area curve vocabulary이며 기본값은 `"linear"`다.
- The native interval position plan must satisfy the [single-Y frame preflight](AXES.md#single-y-per-cartesian-frame) before the first `createErrorBand` child. Evidence: `test/unit/single-y-aggregate-admission.test.js`.
- Effect: regression provenance와 fields/grouping을 검증한 뒤 wrapped `createErrorBand` explicit mode에
  area, x, y/y2, group과 curve materialization을 위임한다. Generic explicit title은 제거해 기존 regression
  semantic output을 보존하고 optional outline은 wrapped `editAreaMark`로 적용한다.
- Coverage: regression unit/chart tests가 aggregate child hierarchy와 primitive equivalence를 검증하지만
  이 advanced action의 각 missing resource 오류는 부분적이다.

### Formal values — `createRegressionBand`

- Implemented: `createRegressionBand({ id: UserId; data: UserId; x: FieldName; lower: FieldName; upper: FieldName; groupBy?: FieldName; coordinate: UserId; xScale: UserId; yScale: UserId; color?: NonEmptyString; opacity?: UnitInterval; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; curve?: CurveInterpolation })`
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createRegressionBand`

- `id`, `data`, `x`, `lower`, `upper`, `coordinate`, `xScale`, `yScale`
  - ✅ Covered: valid aggregate flow and shared-scale output.
  - ✅ Covered: required-resource preflight partitions missing dataset, coordinate and scale failures before child state;
    equivalent ID repetitions are not distinct behavior classes.
- `groupBy`
  - ✅ Covered: present/omitted.
- `color`, `opacity`
  - ✅ Covered: defaults/representatives plus executable `createAreaMark` delegation cover exact opacity endpoints,
    fill types and outline validation.
- ✅ Covered: optional outline/curve forwarding and nested `createErrorBand` hierarchy.
- ✅ Covered: non-regression, LOESS, and mismatched regression provenance rejection.
- Evidence: regression unit/chart tests.

## `createRegressionLine`

- Signature: `createRegressionLine({ id, data, x, y, groupBy?, coordinate, xScale, yScale, colorScale?, strokeWidth?, curve? })`
- `id`, `data`, `x`, `y`: 새 line ID, regression data와 fitted field names다.
- `groupBy`: optional nominal series field. 있으면 `colorScale`도 existing/shared ID여야 한다.
- `coordinate`, `xScale`, `yScale`: 필수 shared resource IDs.
- `strokeWidth`: non-negative finite number, 기본값 `3`.
- `curve`: Implemented shared curve interpolation이며 기본값 `"linear"`다.
- The final x/y proposal must satisfy the [single-Y frame preflight](AXES.md#single-y-per-cartesian-frame) before the first mark child. Evidence: `test/unit/single-y-aggregate-admission.test.js`.
- Effect: line mark와 x/y, optional color/group encoding을 만들고 fitted paths를 materialize한다.
- Coverage: regression unit/chart tests가 grouped/ungrouped와 shared resource 결과를 검증하며
  direct invalid combination matrix는 부분적이다.

### Formal values — `createRegressionLine`

- Implemented: `createRegressionLine({ id: UserId; data: UserId; x: FieldName; y: FieldName; groupBy?: FieldName; coordinate: UserId; xScale: UserId; yScale: UserId; colorScale?: UserId; strokeWidth?: NonNegativeFinite; curve?: CurveInterpolation })`
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createRegressionLine`

- `id`, `data`, `x`, `y`, `coordinate`, `xScale`, `yScale`
  - ✅ Covered: valid grouped/ungrouped flow and shared coordinates/scales.
  - ✅ Covered: required-resource preflight partitions dataset, coordinate, positional scale and grouped color-scale
    failures; child line validation owns appearance boundaries.
- `groupBy`, `colorScale`
  - ✅ Covered: paired presence and omitted ungrouped case.
- `strokeWidth`
  - ✅ Covered: default `3`, representative explicit; invalid values delegated to line mark.
- ✅ Covered: shared 8-value curve option forwarded to `createLineMark` and concrete path grammar.
- Evidence: regression unit/chart tests.

## `editRegressionBand`

- Signature: `editRegressionBand({ target?, color?, opacity?, stroke?, strokeWidth?, curve? })`.
- Target은 regression-derived area component이며 unique compatible band를 infer할 수 있다.
- Effect: regression-specific target validation 뒤 wrapped `editAreaMark`를 호출한다. Statistical data,
  result fields, grouping, coordinate와 scales는 유지한다.
- 변경값 없이 target만 준 요청은 target을 확인한 뒤 차트를 그대로 반환한다(LIFECYCLE.md); 알 수 없는 target은 여전히 거부한다.

### Formal values — `editRegressionBand`

- Implemented: `editRegressionBand({ target?: UserId; color?: NonEmptyString; opacity?: UnitInterval; stroke?: NonEmptyString | false; strokeWidth?: NonNegativeFinite; curve?: CurveInterpolation })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editRegressionBand`

- ✅ Covered: inferred/explicit target, color/opacity/curve, outline create/replace/remove와 nested area trace.
- ✅ Covered: empty/unknown/non-regression targets, invalid options/appearance and earlier-program immutability.
- Evidence: `test/unit/actions/regression/edit-components.test.js` and approved component-edit pair.

## `editRegressionLine`

- Signature: `editRegressionLine({ target?, strokeWidth?, curve? })`.
- Target은 regression-derived line component이며 unique compatible line을 infer할 수 있다.
- Effect: regression-specific target validation 뒤 wrapped `editLineMark`를 호출한다. Statistical data,
  result fields, grouping, coordinate와 scales는 유지한다.
- 변경값 없이 target만 준 요청은 target을 확인한 뒤 차트를 그대로 반환한다(LIFECYCLE.md); 알 수 없는 target은 여전히 거부한다.

### Formal values — `editRegressionLine`

- Implemented: `editRegressionLine({ target?: UserId; strokeWidth?: NonNegativeFinite; curve?: CurveInterpolation })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editRegressionLine`

- ✅ Covered: inferred/explicit target, width/curve and nested line trace.
- ✅ Covered: empty/unknown/non-regression targets, invalid options/appearance and earlier-program immutability.
- Evidence: `test/unit/actions/regression/edit-components.test.js` and approved component-edit pair.
