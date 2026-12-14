# Current Basic Chart facade contracts

Basic Chart facade는 existing domain action을 wrapped child로 조합하는 user-facing aggregate create action이다.

Basic entry의 생성 후 편집: `editCanvas`(`createCanvas` 재호출은 이것으로 revise), `editPointMark`, `editLineMark`,
`editBarMark`, `editRectMark`, `editAxes`와 axis line·tick·label·title editors, `editSemantic`, `editGraphics`를
runtime과 `types/basic.d.ts`가 함께 제공한다. `editTitle`, `editPlot`, `switchMark`, `reviseData`와 remove actions는 Full
action이다(gzip 상한 455,000 bytes, `scripts/browser-bundle-size.js`). Basic 거부의 `use`는 Basic program에 있는
action만 낸다: 없는 action이면 `use`를 빼고 message에 full `ggaction` entry를 말한다(`callableUse`, `src/core/action.js`).
별도 semantic schema, compiler, materialization config와 renderer branch를 만들지 않는다. Canvas와 source dataset은
선행 state에 있어야 하고 생성 후 편집은 resource-specific action을 사용한다.

Aggregate create-only는 child action 합성을 뜻하며 source rows의 통계 집계를 뜻하지 않는다.

## Shared contract

- Data resolution: explicit existing ID → valid current dataset → one unique dataset. Ambiguity is an error.
- The selected dataset must have materialized `values`. A definition-only derived dataset raises a domain error;
  the facade does not execute its transform or fall back to a different dataset.
- Omitted ID uses one stable facade role. Occupied default requires an explicit ID and never creates a numbered ID.
- Field strings normalize to `{ field }`; objects reuse the corresponding child encoding vocabulary.
- Position target and coordinate are facade-owned. A nested channel cannot override them.
- Omitted or `{}` guides는 아래 공통 확보 계약을 사용한다. `false`는 이번 facade의 guide 요청을 생략한다.
- Outer/nested option shape and resource ownership are resolved before the first child. Any later child validation failure
  returns no partial program because every transition and trace branch is immutable.
- Optional encodings appear in state and trace only when requested.
- Scatter `point.stroke`, Bar/Histogram `bar.stroke` accept a non-empty color string or `false`, matching their
  child mark creation/edit owners. `false` disables the outline and its width; incompatible width edits remain errors.
- Existing nested `point`, `line`, `area`, and `tick` styles accept `lineCap`, `lineJoin`, and `miterLimit`;
  nested `bar` and `rect` styles additionally accept `cornerRadius`. The facade validates and forwards only to the
  existing mark owner. Exact values, defaults, replay, and unsupported-family errors are owned by
  [the shared mark-style contract](MARKS.md#shared-stroke-and-rounded-rectangle-style-details).

Existing Cartesian Scatter/Line/Bar/Histogram/Heatmap/Text, Area/Density/ECDF/Horizon and Cartesian endpoint/rug/strip/interval point styles also forward `clip?: boolean` to their existing mark owner. The [shared clipping contract](MARKS.md#shared-cartesian-plot-clipping) owns the exact behavior. Polar/Parallel styles do not expose this Cartesian option.

## Facade guide reuse

- Scatter, Line, Bar, Histogram, Heatmap, Parallel, Violin과 Box/Gradient completion의 공통 계약이다.
  Automatic applicability와 target은 해당 facade의 layer/coordinate에서만 추론한다.
- Cartesian facade의 타입은 Cartesian axes/grid만 제공한다. Line/Parallel 범례는 path symbol과 layered
  symbol을 받고, Point/Bar/Rect/Violin의 shorthand는 swatch symbol이다. Box에는 범례를 소유할
  appearance encoding이 없으므로 `guides.legend`는 false만 받는다. Histogram/Violin은 categorical
  범례 옵션을 받는다. 다른 layer의 guide는 해당 lower guide action으로 작성한다.
- 모든 create facade는 같은 기본값을 쓴다: `guides` 생략과 `{}`는 같은 뜻이며 mark에 applicable한 guide를
  만들고, `guides: false`만 만들지 않는다. Box도 이 규칙을 따른다(생략 시 두 position이 있으면 axes와 value 방향
  grid). 예외: Strip/Rug는 grid를 요청할 때만 만든다(아래 각 계약).
- 범례 applicability는 mark 종류와 관계없이 한 규칙이다: legend recipe가 있는 channel(color, stroke, Point의 shape,
  Line의 strokeDash, size/opacity/strokeWidth의 sampled recipe)에 field encoding이 있으면 guides가 켜져 있는 한
  범례를 만든다. Point의 categorical color/shape도 다른 mark와 같이 범례를 가진다. 생성 때 준 field와 나중에
  덧붙인 encoder(`encodeColor`, `encodeShape` …)는 같은 범례를 만든다: 같은 field의 color+shape는 한 series 범례,
  다른 field는 따로다. 덧붙인 channel이 이미 보이는 범례에 합쳐질 때 그 범례의 위치·편집은 유지된다. 한 color
  scale을 공유하는 두 mark는 먼저 그린 mark의 범례를 함께 쓴다(다른 categorical family의 범례를 새로 만들지 않음).
  Category와 같은 field로 칠한 Violin/Box/Gradient도 범례를 가진다. `guides: { legend: false }`만 범례를 막는다.
  Evidence: `test/unit/actions/guides/legend-for-every-mark.test.js`,
  `test/unit/actions/guides/create-guides-restores-missing.test.js`.
- Compatible 축·격자·범례를 재사용하고 없는 구성요소만 기존 wrapped owner로 만든다. 처음 생성할 때는
  가능한 경우 createGuides를 사용하며, 부분 보완은 실제 필요한 axis/tick/label/title/grid/legend child만 호출한다.
  별도 public ensureGuides나 observer는 없다. Direct createGuides/createAxes/leaf create의 strict 생성 계약은 유지한다.
- 축·격자는 channel·coordinate ID·scale ID가 일치해야 한다. 같은 domain만으로 합치지 않는다. Legacy 축에
  coordinate가 없으면 같은 channel/scale consumer의 coordinate가 유일할 때만 결정하여 저장한다.
  Partial line/ticks/labels/title은 기존 placement와 tick mode를 보존하며 부족한 component만 채운다.
- 자동 기본값은 기존 제목·스타일을 덮어쓰지 않는다. 명시한 nested style이 기존값과 다르면 editor 또는
  해당 guide branch의 false opt-out을 안내하는 conflict다. Facade가 source field에서 보충한 title은 explicit style이 아니다.
- 범례는 kind·channels·scale IDs·domain/order·symbol layer 구성이 호환돼야 한다. Point/Line의 다른 symbol
  recipe는 자동 병합하지 않는다. 재사용한 범례는 원래 target을 유지한다. 명시한 layout/style 차이는 conflict다.
- Histogram의 shared binned position scale(x 또는 y)은 각 consumer가 계산한 bin boundaries가 모두 같을 때만 자동 ticks를 재사용한다.
  Parallel facades generate dimension scale IDs by default; explicit dimension scale.id or createLayerPlot can bind compatible shared scales.
  Gradient density legend도 owner별 density scale ID가 달라 다른 owner/family의 color legend를 덮어쓰지 않는다.
- Explicit axes direction object에서 생략 방향은 요청하지 않는다. `axes:{x:false}`는 축을 만들지 않고 `axes:{x:false,y:{}}`는 y만 요청한다.
- `guides:false` 또는 nested branch false는 기존 guide를 삭제하지 않는다. 세 branch 모두 false인 facade는
  guide action을 실행하지 않는다. Box/Gradient의 deferred completion은 유지한다.
- 이 계약은 하위 데이터·grain·scale compatibility를 확장하지 않는다. 예를 들어 grouped Bar의 서로 다른
  중간 layout policy는 별도 position scale이 필요할 수 있다. Derived facade를 연속 작성할 때 source data도 명시한다.
- 증거: `test/unit/actions/charts/facade-guide-reuse.test.js`, guide owner regressions, 기존 chart primitive/public render.

## `createScatterPlot`

```typescript
createScatterPlot({
  id?: UserId;
  data?: UserId;
  coordinate?: UserId;
  x: FieldName | PointPositionOptions;
  y: FieldName | PointPositionOptions;
  color?: FieldName | ColorEncodingOptionsWithoutTarget;
  stroke?: FieldName | FieldStrokeEncodingOptionsWithoutTarget;
  size?: FieldName | SizeEncodingOptionsWithoutTarget;
  shape?: FieldName | ShapeEncodingOptionsWithoutTarget;
  point?: PointMarkAppearanceOptions & { radius?: NonNegativeFinite };
  missing?: "error" | "skip";
  guides?: false | CreateGuidesOptions;
}): ChartProgram;
```

- Stable default ID is `scatterPlot`.
- Hierarchy: `createPointMark`, `encodeX`, `encodeY`, optional `encodeColor`/`encodeStroke`/`encodeSize`/`encodeShape`,
  optional `createGuides`.
- Constant appearance belongs to `point`; field-driven color/stroke/size/shape stays top-level. Child conflicts are preserved.
- `stroke`는 field string 또는 field-driven `encodeStroke` option이며 `point.stroke`와 충돌한다.
  상수 stroke는 `point`에 둔다. Field stroke와 함께 지정한 `point.strokeWidth`는 encoding 뒤
  wrapped `editPointMark`로 적용한다. 기존 stroke legend owner를 사용하며 categorical, continuous,
  discretized 범례를 지원한다. Basic은 facade 내부 stroke child와 범례를 지원하지만 독립 encodeStroke API를 노출하지 않는다.
- `point.radius` is a non-negative finite logical radius; zero is valid. It calls `encodePointRadius` →
  `encodeRadius` after x/y and before optional field appearance. It conflicts with top-level `size`.
- Omitted radius and size use the materialized point radius `3`; no explicit radius config is authored.
- Default and Basic entries share this chain. Basic exposes `encodePointRadius` and registers its internal
  encodeRadius dependency; Basic types do not expose encodeRadius, removePointRadius, Rule or general opacity.
- Semantic/graphic/render output exactly matches the equivalent explicit action chain and approved Cars primitive.

### Formal values — `createScatterPlot`

- Role words: [Role words](COMPLETE_CHARTS.md#role-words)의 `category`, `value`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createScatterPlot(options: CreateScatterPlotOptions): ChartProgram`.
- Required: `x`, `y`; optional: `id`, `data`, `coordinate`, `color`, `stroke`, `size`, `shape`, `point`, `guides`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createScatterPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest call, stable/explicit ID, explicit/current/unique/ambiguous data.
- ✅ Covered: string/object channels, point appearance, guide default/disable and option ownership.
- ✅ Covered: default radius, scale reversal, Canvas rendering, Node PNG and primitive equality.
- ✅ Covered: unknown/nested target options, mark/encoding conflicts and immutable failure.
- Evidence: `test/unit/actions/charts/scatter-stroke-facade.test.js`,
 `test/unit/actions/charts/basic-chart-facades.test.js`,
  `test/charts/cars-scatterplot/public.test.js`, and
  `test/charts/cars-scatterplot/png.render.js`.

- `missing`은 기존 native mark missing-value policy로 그대로 전달한다. 생략하면 기존 mark 기본 동작을 보존한다. 원본 dataset은 변경하지 않는다. Evidence: `test/unit/actions/charts/facade-missing-policy.test.js`.

## `createLinePlot`

```typescript
createLinePlot({
  id?: UserId;
  data?: UserId;
  coordinate?: UserId;
  x: FieldName | LinePositionOptions;
  y: FieldName | LinePositionOptions;
  color?: FieldName | ColorEncodingOptionsWithoutTarget;
  groupBy?: FieldName | readonly [FieldName, ...FieldName[]];
  strokeDash?: StrokeDashEncodingOptionsWithoutTarget;
  line?: LineMarkAppearanceOptions;
  guides?: false | CreateGuidesOptions;
}): ChartProgram;
```

- Stable default ID is `linePlot`.
- Explicit aggregation supports exact observed numeric independent positions in either orientation; no implicit binning or date conversion occurs. Aggregate values remain grouped by both position and series. The [Line mark contract](MARKS.md#createlinemark) owns ordering and final-grain semantics.
- Line supports quantitative X with nominal/ordinal Y, including aggregate X per Y category. The ordinary vertical form keeps quantitative/temporal Y. Band grid positioning is allowed only on the categorical axis: vertical grids for categorical X, horizontal grids for categorical Y. Quantitative/temporal axes reject band positioning. Facade grid는 자기 line의 channel/scale/coordinate만 참조하며 별도 auxiliary band scale로 이 제약을 우회하지 않는다. Evidence: `test/contracts/line-grid-role-contract.test.js`.
- `line.tension`은 cardinal 곡선의 `[0,1]` 장력을 `createLineMark`에 전달한다. 생략은 기존 0이다.
- `line.missing`은 `"error" | "break"`이며 생략은 기존 strict 처리다. 직접 Cartesian
  quantitative/temporal 위치에서만 break를 지원하며 세부 규칙은 MARKS.md의 createLineMark가 소유한다.
- Hierarchy: `createLineMark`, `encodeX`, `encodeY`, optional `encodeGroup` then `encodeColor`/`encodeStrokeDash`,
  optional `createGuides`.
- Explicit groupBy is a single field or non-empty unique tuple and exclusively defines path identity.
  Color/dash may use different fields if each is unique within its final series. The facade assigns group first.
- Plain strokeDash string is rejected because a field name and a named dash style are both strings.
- Direct quantitative/temporal, grouped, explicit temporal aggregate, and materialized window-output line policies remain child-owned. Temporal x + quantitative y에서 aggregate 생략은 raw rows를 보존하며 x/y 호출 순서에 의존하지 않는다.
  `closed: true` is rejected because this facade is Cartesian; Polar line authoring remains available through the
  advanced mark/encoding chain.
- Semantic/graphic/render output exactly matches the equivalent explicit action chain and approved Cars line primitive.

### Formal values — `createLinePlot`

- Role words: [Role words](COMPLETE_CHARTS.md#role-words)의 `category`, `value`, `aggregate`, `summary`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createLinePlot(options: CreateLinePlotOptions): ChartProgram`.
- Required: `x`, `y`; optional: `id`, `data`, `coordinate`, `color`, `groupBy`, `strokeDash`, `line`, `guides`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createLinePlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest direct line, grouped/color/dash series, temporal aggregate line, and materialized window output.
- ✅ Covered: curve/width appearance, guide default/disable, invalid aggregate and closed/dash errors.
- ✅ Covered: x/y order policy, Canvas rendering, Node PNG and primitive equality.
- Evidence: `test/unit/actions/charts/basic-chart-facades.test.js`,
  `test/charts/cars-line-chart/public.test.js`, and
  `test/charts/cars-line-chart/png.render.js`.

- Categorical x supports nominal/ordinal fields with point/band scales, explicit domain order,
  raw quantitative y or explicit aggregate y. The facade retains child position ownership.
  Guide legend order may link the categorical x domain through `order: { channel: "x" }`.

## `createBarPlot`

```typescript
createBarPlot({
  id?: UserId;
  data?: UserId;
  coordinate?: UserId;
  x: FieldName | BarPositionOptions;
  y: FieldName | BarPositionOptions;
  color?: FieldName | ColorEncodingOptionsWithoutTarget;
  width?: BarWidthOptionsWithoutTarget;
  bar?: BarMarkAppearanceOptions;
  missing?: "error" | "skip";
  guides?: false | CreateGuidesOptions;
}): ChartProgram;
```

- Stable default ID is `barPlot`.
- 두 위치가 raw quantitative이면 숫자 center와 원본 행 단위 막대를 만든다. `orientation` 기본vertical,
  horizontal 선택 가능; numeric range는 range channel로 방향을 추론한다. 방향은 mark.orientation에 저장한다.
  중복 center도 합치지 않는다. 일반 numeric measure는0까지, range는 입력한 양끝까지 그린다.
  자동 measure domain에는 baseline0이 참여한다. 폭은 기본5px 또는 width.pixels이며 band 폭과 stack/group은
  거부한다. 기존 category/temporal/aggregate/binned에는 orientation을 지정하지 않는다(어느 위치를 bin하는지가 방향이다).
  Evidence: `test/unit/actions/charts/numeric-bar-centers.test.js`.
- `x:{field,bin}` + `y:{field,aggregate}`(또는 x↔y를 바꾼 horizontal `y:{field,bin}` + `x:{field,aggregate}`)는 numeric-center가 아닌 bin/series 집계 막대다. Horizontal은 vertical을 x↔y로 바꾼 것과 같은 rect를 만들고, `editPlot({ orientation })`은 category 막대처럼 x/y option을 바꿔 양방향으로 돌린다. 서로 다른 X/Y를 지원하고 각 rect는 bin lower/upper 전체 폭을 사용한다. Count는 기존 histogram 기본 stack, 다른 집계는 기본 overlay이며 Color layout 또는 layoutSeries로 stack/fill/group/overlay/diverging을 선택한다. 비어 있는 bin은 생략한다. Native source data와 경계를 보존하고 scale/Canvas/labels/persistence에서 같은 grain을 사용한다. Evidence: `test/unit/actions/charts/binned-bar-aggregate.test.js`.
- 한 위치 channel은 `{ lower, upper, fieldType?: "quantitative", scale? }` raw interval을 받는다. 다른 channel은 categorical/temporal 또는 numeric field다. 양쪽 range, field/aggregate/stack과 range의 혼합은 거부한다.
- Raw range는 category-first `encodeXRange`/`encodeYRange`를 호출하고 입력 행을 합치지 않는다. 여러 구간 layer와 raw line이 compatible value scale을 공유하고 resize/facet에도 경계·폭·그리기 순서를 유지한다.
- Hierarchy: `createBarMark`, category-first position actions (`encodeX`→`encodeY` vertically,
  `encodeY`→`encodeX` horizontally), optional `encodeColor`/`encodeBarWidth`, optional `createGuides`.
- `x`/`y` field strings and option objects without `fieldType` infer finite numeric data as quantitative and
  other supported scalar data as nominal. Explicit `fieldType` remains authoritative for ordinal numeric categories
  and temporal fields.
- The positional owner infers `mean` for an omitted quantitative measure aggregate opposite a categorical position
  in either direction. Horizontal temporal categories accept the same temporal scale vocabulary as vertical ones.
  Temporal categories do not aggregate or stack; the quantitative measure owns those options.
- Aggregate, ranged, vertical/horizontal, group/stack/fill/overlay/diverging behavior stays owned by the existing bar
  position and `color.layout` policies. The facade does not introduce a second layout option.
- Constant appearance belongs to `bar`; field-driven color stays top-level. Width reuses the exact `encodeBarWidth`
  band/pixel vocabulary.
- Semantic/graphic/render output exactly matches the equivalent explicit chain and approved Jobs grouped-bar primitive.

### Formal values — `createBarPlot`

- Role words: [Role words](COMPLETE_CHARTS.md#role-words)의 `category`, `value`, `aggregate`, `summary`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createBarPlot(options: CreateBarPlotOptions): ChartProgram`.
- Required: `x`, `y`; optional: `id`, `data`, `coordinate`, `orientation`, `color`, `width`, `bar`, `guides`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createBarPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest vertical/horizontal shorthand, ordinal/temporal horizontal category, preserved mean inference,
  category-first child equivalence after Canvas/style edits, stable/explicit ID and explicit/current data.
- ✅ Covered: vertical grouped, horizontal stacked, color layout, band width and constant appearance.
- ✅ Covered: guide default/disable, caller ownership, invalid nested target/layout and immutable failure.
- ✅ Covered: Browser Canvas, Node PNG and approved primitive equality.
- ✅ Covered: continuous grid roles reject band placement atomically in runtime, types and inventory.
- Evidence: `test/contracts/continuous-facade-grid-role-contract.test.js`,
  `test/unit/actions/charts/bar-histogram-facades.test.js`,
  `test/charts/jobs-grouped-bar/public.test.js`, and
  `test/charts/jobs-grouped-bar/png.render.js`.

- `missing`은 기존 native mark missing-value policy로 그대로 전달한다. 생략하면 기존 mark 기본 동작을 보존한다. 원본 dataset은 변경하지 않는다. Evidence: `test/unit/actions/charts/facade-missing-policy.test.js`.

## `switchCategoryMark`

```typescript
switchCategoryMark({ target?: UserId; to: "bar" | "point" | PlotKind; fill?: FillPaint; radius?: PositiveFinite }): ChartProgram;
```

- 아래 bar↔point 전환 조건을 만족하지 않는 plot(색 series가 있는 막대, 가로 막대, dot plot 등)과 `"bar"`·`"point"` 밖의
  `to`는 `switchMark`가 다시 그리는 대로 그린다: `"point"`는 `"dot"`, `fill`·`radius`는 새 mark의 `bar`/`point` 스타일이다.
  따라서 `switchMark`가 받는 요청은 이 action도 받으며, 거부는 `switchMark`의 typed 거부와 같다.

- Full program 전용. Nominal x와 linear quantitative y를 가진 bar 또는 point layer 하나를 바꾼다.
  target을 생략하면 current/unique eligible layer를 사용한다. 추가 채널과 stack은 지원하지 않는다.
  다른 layer, 축·격자, 붙어 있는 라벨, 선택·강조, final-item filter가 있어도 된다(아래 "Authored state").
- 원본 막대의 sum/mean/median/min/max는 vertical `createDotPlot`으로 같은 통계를 계산한다.
  해당 owner가 생성한 집계표만 복귀 시 제거하고 현재 transform의 source, field와 op로 막대를 복원한다.
  원본 열과 count 기준 정렬은 원본 관측치를 따른다. 점 전용 출력 열 기준 정렬은 복귀 전에 바꿔야 한다.
  생성할 집계표 이름 충돌은 입력을 그대로 두고 거부한다. 직접 만든 `createSummaryData` 입력은 두 뷰가 공유한다.
- 현재와 다른 to를 지정한다. fill과 radius는 이 요청이 직접 정하는 모양이므로 이월된 값보다 우선한다. 점은
  radius 기본 4 logical px이며 양의 유한한 값만 허용한다. 막대는 radius를 거부한다.
- Authored state: 전환 전에 선언한 범주 순서, 두 mark 유형이 공유하는 칠(fill, opacity, stroke, strokeWidth),
  표시 중이던 축·격자와 그 모양·직접 쓴 제목, mark에 붙은 라벨, 선택·강조, final-item filter를 새 mark가
  이어받는다. 값 라벨은 새 mark의 값 열(막대는 `content: "value"`)을 다시 가리킨다. 규칙은
  `COMPLETE_CHARTS.md`의 "Authored state through owner rebuilds"가 소유한다.
- `removeMark` → `editScale` (x band/point, y nice true/false) → `createBarPlot`, `createDotPlot` 또는 `createScatterPlot`
  → 이월 상태 복원(`editXAxis`/`editYAxis`/`editGrid`, `orderCategories`, `createMarkLabels`, `filterMarks` 등).
  Layer ID, scale ID, 좌표계를 그대로 사용하고 새 mark의 도형을 구체화한다. 잘못된 대상, 입력, 채널을 거부하며
  실패 시 입력은 불변이다.

### Formal values — `switchCategoryMark`

- Implemented: `switchCategoryMark(options: SwitchCategoryMarkOptions): ChartProgram`.
- Required: `to`; optional: `target`, `fill`, `radius` (point only). `to`가 문자열이 아니면 `reason: "bad-value"`, bar에 `radius`는
  `reason: "bad-option"`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `switchCategoryMark`

- ✅ Covered: both directions, repeated edits, ordering after summary and filter revisions, graphics and trace, atomic rejection.
- ✅ Covered: guided and multi-layer charts, carried paint, guides, labels, filter, and order in both directions.
- Evidence: `test/unit/actions/charts/switch-category-mark.test.js`,
  `test/unit/actions/charts/authored-state-through-rebuilds.test.js`.

## `createHistogram`

```typescript
createHistogram({
  id?: UserId;
  data?: UserId;
  coordinate?: UserId;
  field: FieldName;
  orientation?: "vertical" | "horizontal";
  maxBins?: PositiveInteger;
  binStep?: PositiveFinite;
  binBoundaries?: readonly [Finite, Finite, ...Finite[]];
  stack?: StackMode;
  xScale?: NonPointQuantitativePositionScaleOptions;
  yScale?: NonPointZeroSupportingPositionScaleOptions;
  weight?: StatisticalWeight;
  color?: FieldName | ColorEncodingOptionsWithoutTarget;
  bar?: BarMarkAppearanceOptions;
  guides?: false | CreateGuidesOptions;
}): ChartProgram;
```

- Stable default ID is `histogram`.
- Both position axes are continuous. `orientation` defaults to `"vertical"`: x owns bin extents and y owns
  count/stack mass. `"horizontal"` bins along y and counts along x; every item, scale domain, axis (tick values on
  the binned axis), grid, legend, label, filter, facet and selection is the vertical histogram's with x↔y and
  width↔height traded. Grouped series share a bin in series order, top to bottom as grouped horizontal bars do.
  `xScale`/`yScale` keep their channel: the binned position's scale may be logarithmic, the count's starts at zero.
  An invalid orientation is refused as `invalid-option` with `optionPath: "orientation"` and its candidates.
- `editPlot({ orientation })` turns a histogram both ways, keeping its series, filters, mark styles, titles and
  count-axis decisions (they follow the count to its new axis); turning back restores the original chart.
  A histogram made by `switchMark` from a horizontal plot lies horizontal.
  Grid `count`, explicit `values`, dash maps, offsets and z-order retain their existing contracts;
  categorical `bandPosition` is invalid on either direction, including normalized stacks and auxiliary band resources.
- Hierarchy: `createBarMark`, one atomic `encodeHistogram`, optional `encodeColor`, optional `createGuides`.
- Default `maxBins` is `10`; `maxBins`, `binStep` and `binBoundaries` remain mutually exclusive. Count, stack,
  normalized fill, empty-bin omission and x/y scale policy are owned by `encodeHistogram` and bar materialization.
- Constant appearance belongs to `bar`; grouped/filled color uses the existing color policy.
- `weight` forwards unchanged to `encodeHistogram`; weighted mass owns bin height, layout, scale, labels and
  selection membership.
- Semantic/graphic/render output exactly matches the equivalent explicit chain and approved Cars histogram primitive.

### Formal values — `createHistogram`

- Role words: [Role words](COMPLETE_CHARTS.md#role-words)의 `category`, `value`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createHistogram(options: CreateHistogramOptions): ChartProgram`.
- Required: `field`; optional: `id`, `data`, `coordinate`, `orientation`, `maxBins`, `binStep`, `binBoundaries`,
  `stack`, `xScale`, `yScale`, `weight`, `color`, `bar`, `guides`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createHistogram`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest default bins, stable/explicit ID and explicit/current data.
- ✅ Covered: max bins, step, boundaries, zero/normalize stack, color fill and appearance.
- ✅ Covered: mutually exclusive bin validation, empty field, guide default/disable and immutable failure.
- ✅ Covered: frequency/reliability weight forwarding and weighted y-scale/geometry.
- ✅ Covered: Browser Canvas, Node PNG and approved primitive equality.
- ✅ Covered: `orientation` vertical/horizontal transposed equality for plain, explicit-boundary, stacked,
  normalized, grouped, weighted, filtered, hidden-series, faceted, highlighted and labelled histograms; per-channel
  scale options; `editPlot` round trip with carried decisions; `switchMark` from horizontal plots; invalid value.
- Evidence: `test/unit/actions/charts/bar-histogram-facades.test.js`,
  `test/unit/actions/charts/horizontal-histogram.test.js`,
  `test/charts/cars-histogram/public.test.js`, and
  `test/charts/cars-histogram/png.render.js`.

## `createHeatmap`

```typescript
createHeatmap({
  id?: UserId;
  data?: UserId;
  coordinate?: UserId;
  x: FieldName | RectPositionOptions;
  y: FieldName | RectPositionOptions;
  bin?: {
    bins?: PositiveInteger | { x: PositiveInteger; y: PositiveInteger };
    extent?: { x?: [Finite, Finite]; y?: [Finite, Finite] };
    includeEmpty?: boolean;
    assignment?: "edges" | "step";
  };
  color?: FieldName | ColorEncodingOptionsWithoutTarget | {
    scale?: NonPointContinuousColorScaleOptions | NonPointDiscretizedColorScaleOptions;
    palette?: Palette;
  };
  rect?: { opacity?: number; stroke?: string | false; strokeWidth?: number };
  guides?: false | CreateGuidesOptions;
}): ChartProgram;
```

- Stable default ID is `heatmap`.
- Pre-gridded hierarchy: `createRectMark`, `encodeX`, `encodeY`, optional `encodeColor`, optional `createGuides`.
- Binned hierarchy: `createBin2DData`, `createRectMark`, `encodeX`, `encodeX2`, `encodeY`, `encodeY2`, `encodeColor`,
  optional `createGuides`.
- Without `bin`, pre-gridded x/y are required and color is optional. Omitted color keeps the default cell fill and no color scale/legend; a later encodeColor assigns it. Only observed combinations are emitted, and
  missing combinations are not synthesized.
- With `bin`, x/y are raw quantitative fields and color field ownership moves to the generated count. `color` is optional
  and may configure only the continuous/discretized scale or palette.
- Binned `assignment` forwards the [2D-bin policy](CORE.md#createbin2ddata): default `"edges"` or explicit `"step"`.
- Binned `bins` defaults to `{ x: 10, y: 10 }`; `includeEmpty` defaults to `true`, unlike the low-level data action.
- Omitted extents are resolved from finite eligible values. Position domains default to those resolved extents so the
  final upper endpoints map to the plot boundary.
- Generated dataset ID is `${heatmapId}Bin2DData`; default generated fields remain namespaced under that ID.
- Binned default axis/legend titles are the source x field, source y field and `Count`. Automatic grid is disabled unless
  explicitly requested.
- Field-driven color is the only cell-fill owner. `rect` controls opacity and outline appearance; constant `rect.fill` is
  rejected because it would conflict with color.
- String color shorthand follows the existing nominal default. Quantitative/temporal color intent must use the object form.
- Text labels are not automatic. They may be added afterward through `createTextMark().encodeText()` and remain below guides
  through the shared graphic attachment policy.
- Semantic/graphic/render output exactly matches the equivalent explicit chain and approved Gapminder heatmap primitive.

### Formal values — `createHeatmap`

- Role words: [Role words](COMPLETE_CHARTS.md#role-words)의 `category`, `value`, `aggregate`, `summary`, `color`, `x`, `y`, `data`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createHeatmap(options: CreateHeatmapOptions): ChartProgram`.
- Required in every mode: `x`, `y`.
- Pre-gridded optional: `color`, `id`, `data`, `coordinate`, `rect`, `guides`.
- Binned required: `bin`; optional: `id`, `data`, `coordinate`, `color`, `rect`, `guides`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createHeatmap`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest pre-gridded call, stable/explicit ID and explicit/current data.
- ✅ Covered: quantitative continuous color, nominal shorthand, opacity/outline appearance and guide disable.
- ✅ Covered: observed-cell cardinality, missing-combination omission, Canvas/scale rematerialization and caller ownership.
- ✅ Covered: omitted color, later encodeColor parity, rejected invalid color/fill/target conflicts and immutable failure.
- ✅ Covered: Browser Canvas, Node PNG, post-facade text layering and approved primitive equality.
- ✅ Covered: shortest binned call, scalar/per-axis bins, auto/explicit extent, empty-cell default, generated count color,
  source-facing guide titles and wrapped child hierarchy.
- ✅ Covered: binned primitive/public semantic, graphic, renderer-call and pixel equality.
- Evidence: `test/unit/actions/charts/heatmap-facade.test.js`,
  `test/charts/gapminder-life-expectancy-heatmap/public.test.js`, and
  `test/charts/gapminder-life-expectancy-heatmap/png.render.js`.

## `createParallelCoordinates`

```typescript
createParallelCoordinates({
  id?: UserId;
  data?: UserId;
  coordinate?: UserId;
  dimensions: readonly [ParallelDimension, ParallelDimension, ...ParallelDimension[]];
  key?: FieldName;
  missing?: "break" | "drop-row" | "error";
  color?: FieldName | ColorEncodingOptionsWithoutTarget;
  strokeDash?: StrokeDashEncodingOptionsWithoutTarget;
  line?: { strokeWidth?, stroke?, opacity?, curve?: "linear", closed?: false };
  guides?: false | CreateGuidesOptions;
}): ChartProgram;
```

- Stable default ID는 `parallelCoordinates`, default coordinate ID는 `parallel`이다.
- Hierarchy: `createCoordinate({ type: "parallel" })`, `createLineMark`, atomic `encodeParallelCoordinates`, optional
  `encodeColor`/`encodeStrokeDash`, optional `createGuides`.
- `dimensions`만 최소 의미로 required다. Data는 explicit/current/unique 순서, compatible Parallel coordinate는
  explicit/current/unique/stable default 순서로만 해결하고 ambiguity는 오류다.
- Dimension field/type/title/scale와 key/missing policy는 advanced encoding contract를 그대로 사용한다. Facade가
  projection, scale 또는 axis 계산을 복제하지 않는다.
- `line`은 existing open linear line appearance를 재사용한다. Curved/closed paths는 Parallel topology와 맞지 않아
  거부한다. Color와 stroke dash는 row item에 적용되고 applicable legend를 만든다.
- Omitted guides는 dimension axes와 applicable legend를 만들며 `guides: false`는 guide branch를 만들지 않는다.
- Parallel facade guides are scoped to the facade's Parallel coordinate. Cartesian or Polar axis channels and a
  conflicting coordinate id/type are rejected before the chart changes.
- Parallel facade guides do not accept grid options; `grid` may only be omitted or `false`.
- Semantic/graphic/order/Canvas calls와 Node PNG는 approved Cars primitive와 exact match다.

### Formal values — `createParallelCoordinates`

- Role words: [Role words](COMPLETE_CHARTS.md#role-words)의 `color`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createParallelCoordinates(options: CreateParallelCoordinatesOptions): ChartProgram`.
- Required: `dimensions`; optional: `id`, `data`, `coordinate`, `key`, `missing`, `color`, `strokeDash`, `line`, `guides`.
- Planned (NOT IMPLEMENTED): —.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `createParallelCoordinates`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest call, stable/explicit ID, explicit/current/unique/ambiguous data and coordinate.
- ✅ Covered: mixed dimensions, key/missing, line/color/strokeDash appearance and guide default/disable.
- ✅ Covered: Canvas/data/filter/scale rematerialization, selection/highlight/filter and immutable errors.
- ✅ Covered: Browser Canvas, Node PNG, exact primitive equality and package consumption.
- Evidence: `test/unit/actions/encodings/parallel-coordinates.test.js`,
  `test/charts/cars-parallel-coordinates/public.test.js`, and
  `test/charts/cars-parallel-coordinates/png.render.js`.

### 범주형 Area 독립 위치

- Ordinary Area의 독립 x 또는 y는 nominal/ordinal을 지원하며 point/band scale domain 순서로 경로를 정렬한다. 명시적 pathOrder는 domain 정렬보다 우선한다.
- createAreaPlot은 같은 독립 위치를 허용한다. 정량 endpoint, layoutSeries 정렬 그리드 및 missing 정책은 유지하며 누락 범주를 합성하지 않는다.
- Evidence: `test/unit/actions/encodings/categorical-areas.test.js`.

## `createTextPlot`

- Full-only aggregate create action: `{id?, data?, coordinate?, x, y, text, color?, style?, guides?}`.
- Stable default ID `textPlot`; dataset resolution and guide reuse follow the shared facade contract.
- x/y accept field strings or independent Text field/datum position encodings. Quantitative,
  temporal, nominal and ordinal roles retain existing scale validation; aggregate/bin/stack reject.
- text accepts a field string or target-free Text encoding (`field` with optional format, or `value`).
- Optional field color delegates to encodeColor. style forwards TextMark appearance and missing policy;
  source, data, text and inheritColor are not style options. Explicit fill/color conflicts retain child validation.
- Explicit selected data prevents accidental source attachment. No data derivation or aggregation occurs.
- Wrapped hierarchy: createTextMark, encodeX, encodeY, encodeText, optional encodeColor and guide owners.
- Whole chain preflight preserves source state/trace on failure. Editing uses existing Text/encoding/scale
  actions. Facets, persistence and resize use the same registered independent Text owners.
### Formal values — `createTextPlot`

- Role words: [Role words](COMPLETE_CHARTS.md#role-words)의 `category`, `value`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createTextPlot(options: CreateTextPlotOptions): ChartProgram`.
- Proposed (NOT IMPLEMENTED): —
- Required x/y/text; style and color omitted; guides infer applicability;
  string channels mean fields; text constants require value; default font and alignment belong to Text.
### Value coverage — `createTextPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: explicit-chain equivalence,
  multiline/formatted/constant content, color, positions, lifecycle, immutable errors, reuse, facet,
  resize, persistence and Full-only exposure.
- Evidence: `test/unit/actions/charts/text-plot-facade.test.js`.
