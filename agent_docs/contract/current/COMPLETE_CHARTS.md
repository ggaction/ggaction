# Complete chart facades

기존 mark·encoding·guide owner를 조합하는 full `ggaction` 전용 H0다. Basic에는 추가하지 않는다.
새 chart state나 compiler를 만들지 않는다. Canvas와 materialized source data는 먼저 작성한다.
Data는 explicit/current/unique, coordinate는 explicit/bound/unique/family default 순으로 선택하며 모호하면 오류다.
새 mark에 resolved data를 명시해 다른 mark의 encoding을 우연히 상속하지 않는다.
Guide 생략/{}는 자기 layer의 compatible guide를 확보하고 false는 이번 확보만 생략한다.
기존 guide를 삭제하거나 충돌하는 resource를 덮지 않는다. 모든 실패는 caller와 이전 program/trace를 보존한다.
Cartesian facades apply the [single-Y admission contract](AXES.md#single-y-per-cartesian-frame)
to the final native position and guide plan before the first state-changing child.
Derived-data facades use their existing output-field and scale definitions; they do
not evaluate a hidden action chain or manufacture preview rows. Endpoint, ECDF, and
Raincloud replacements check the retained final frame before removing their old owners.
Evidence: `test/unit/single-y-aggregate-admission.test.js`.
Continuous facade의 band grid 역할·auxiliary scale 거절과 Area 양방향 band 지원은
`test/contracts/continuous-facade-grid-role-contract.test.js`가 runtime·declaration·inventory를 함께 검증한다.
Nested 옵션·리터럴의 실제 데이터 5회/3셋 증거는 `test/contracts/realistic-hierarchical-facade-matrix.test.js`가 소유한다.

Every existing nested strokable mark style forwards `lineCap`, `lineJoin`, and `miterLimit` to its ordinary mark
owner. Bar/Rect-owned nested styles also forward `cornerRadius`. This includes Polar, endpoint, statistical,
density, rug, strip, raincloud, and other composite facade branches; unsupported branches remain closed-key errors.
The exact vocabulary, defaults, geometry, and replay behavior live in
[the shared mark-style contract](MARKS.md#shared-stroke-and-rounded-rectangle-style-details).

Cartesian point/line/area/tick/Rule style objects that forward ordinary mark appearance accept `clip?: boolean` where declared. Clipping belongs to that mark only and is replayed by its existing owner; it is not an aggregate-owner filter. See [the shared mark contract](MARKS.md#shared-cartesian-plot-clipping).

## `createECDFPlot`

`createECDFPlot({ id?, data?, coordinate?, field, groupBy?, weight?, missing?, as?, color?, line?, labels?, guides? })`
는 wrapped `createECDFData` 결과를 ordinary Line으로 표현하는 Full-only complete facade다. 기본 id는
`ecdfPlot`, data id는 `${id}ECDFData`, value/probability scale은 `${id}Value`와 `${id}Probability`다.

- Line curve는 통계 의미를 소유하는 `step-after`로 고정하며 `line`은 stroke/width/opacity만 노출한다.
- Probability scale domain은 정확히 `[0,1]`이다. Value scale은 유효 support extent를 사용하고 zero를
  강제로 포함하지 않는다.
- `groupBy`는 통계 grain과 path identity를 함께 정한다. Field color는 그 grain에 포함된 categorical
  field만 허용하므로 appearance가 분모를 암묵적으로 바꾸지 않는다. `groupBy`를 생략하고 field color만 주면
  그 field가 series다([path series from color](#path-series-from-color)).
- `labels:{}`는 ordinary `createMarkLabels`로 각 Line series의 마지막 endpoint를 표시한다. 일반 Line도
  source-owned label의 final-series anchor를 지원하므로 Canvas/scale/data rematerialization을 공유한다.
- Effects: `createECDFData → createLineMark(curve:"step-after") → encodeX/Y → encodeGroup? → encodeColor? →
  createMarkLabels? → scoped guides`.

### Formal values — `createECDFPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `color`, `x`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createECDFPlot(options: CreateECDFPlotOptions): ChartProgram` (Full only).
- Required: finite quantitative observations in `field`, and a positive denominator per emitted group.
- Proposed (NOT IMPLEMENTED): survival/censoring, uncertainty bands and inferred appearance grouping.

### Value coverage — `createECDFPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest ungrouped call, right-continuous commands, grouped color, final labels, weights, guides,
  ordinary-resource hierarchy, remove lifecycle, Canvas/scale replay and immutable failure.
- Evidence: `test/unit/actions/charts/ecdf-facade.test.js`, `test/contracts/ecdf-types.test.js`.

## Authored state through owner rebuilds

Owner를 지우고 수정된 옵션으로 다시 만드는 편집기(`editPlot`, `switchMark`, 종류별 편집기 `editBoxPlot`,
`editViolinPlot`, `editGradientPlot`, `editRadarPlot`, `editEndpointPlot`, `editECDFPlot`, `editRaincloudPlot`, 그리고
`switchCategoryMark`)는 생성 이후에 선언된 결정을 새 owner에게 그대로 넘긴다. 앞선 호출을 다시 쓰지 않고 뒤에
붙이는 편집만으로 차트를 고칠 수 있게 하는 규칙이며, `src/actions/marks/ownerIntent.js`가 한 곳에서 소유한다.

- 이월 대상: 범주 순서(`orderCategories`), mark의 상수 모양, position이 아닌 모든 channel의 field·조건부
  encoding과 그 scale·범례, 축·격자·범례의 모양과 직접 쓴 제목, 삭제해 둔 축 구성요소, mark에 붙은
  라벨(내용·선택·배치·모양), 선택과 강조, final-item filter(`filterMarks`).
- 라벨의 소속: 재구성된 plot에 없는 부분(box의 median rule)에 붙은 라벨은 plot의 라벨이다. 새 owner mark에
  다시 붙고 그 mark의 값을 보여 준다(box → bar의 라벨은 `content: "value"`). 새 mark가 라벨을 보여 줄 수 없으면
  `labels-not-kept`와 `use: "removeMarkLabels"`로 거부한다. 내용을 지정하지 않고 만든 라벨
  (`labelAuthoring.inferred`)은 새 mark가 나타내는 기본 내용을 따른다(series별 line 라벨 → bar의 값,
  bar 값 라벨 → box의 median).
- 지운 축의 소속: 생성 뒤 지운 축은 그 축이 보여 주던 role(범주 축, 값 축, count 축)을 따라간다. 방향을 바꾸거나
  kind를 바꾼 재구성에서도 같은 role의 축이 계속 빠진다. Role 표가 없는 plot(interval, rug)은 요청의 field가
  다른 축으로 옮겨 갔는지로 방향 전환을 읽는다. Evidence: `test/unit/actions/charts/plot-rebuild-keeps-removals.test.js`.
- Encoding 이월: owner가 자기 role에서 만드는 것은 position channel뿐이다. 그 밖의 channel(color, stroke, size,
  shape, opacity, strokeWidth, strokeDash, angle, group, pathOrder, text 계열)에 묶인 field와 조건부 encoding은
  저자의 결정으로 보고 재구성된 layer에 public `encode*` action으로 다시 묶는다. channel별·facade별 목록은 없다
  (`src/actions/encodings/carry.js`). Scale은 id로 다시 묶으므로 저자가 정한 palette·range는 유지되고 `auto`
  domain은 재구성된 data에서 다시 계산된다. 이전 graphic의 색이나 반지름은 복사하지 않는다.
- 저자가 붙인 것과 owner의 옵션이 만든 것의 구분: 수정 전 옵션으로 owner를 다시 만든 결과(baseline)와 비교한다.
  live layer에는 있고 baseline에 없으면 저자가 붙인 것이고(이월), baseline에는 있고 live에 없으면 저자가 해제한
  것이다(해제 유지). 편집이 owner의 옵션을 바꿔 그 channel의 결과가 baseline과 달라졌다면 편집이 이긴다
  (`editECDFPlot({ groupBy: false })`는 facade의 color와 group을 지운다). Baseline은 live와 재구성 결과가 다를
  때만 만든다. Mark type이 바뀌는 전환은 baseline이 없으므로 새 type이 표현할 수 있는 encoding을 모두 이월한다.
- 저자가 만든 범례: 이월된 encoding을 설명하던 범례가 재구성에 포함되지 않으면 encoding이 돌아온 뒤 다시 만들고
  위치·모양을 되돌린다. 편집이 지운 범례(baseline에는 있던 것)는 되살리지 않는다.
- 범주 순서의 소속: 순서는 scale id가 아니라 mark가 보여 주는 범주에 속한다. 재구성된 layer에서 같은 scale을
  읽는 position channel(방향 전환 포함)에, 없으면 같은 field를 보여 주는 하나뿐인 discrete position channel에,
  그것도 없으면 하나뿐인 discrete position channel에 다시 건다. 따라서 `category`의 scale id만 바꾸거나 다른
  범주 field로 바꿔도 순서 규칙(`by`, 생략한 `by`)은 유지된다. 명시한 `values` 목록은 그것을 말한 field에 속한다:
  범주 field가 바뀌면 목록의 값이 없으므로 해제되고 새 field는 기본 순서로 그려진다(편집은 거부되지 않는다).
  이전 field로 돌아가도 목록은 되살아나지 않는다. 구분할 근거가 없는 후보가 둘 이상이면 임의로 연결하지 않고
  `orderCategories({ channel })`/`removeCategoryOrder`를 안내하며 거부한다. discrete position이 없으면 순서는
  적용할 대상이 없어 해제된다.
- Scale 기준: 축·격자 결정은 표시하는 scale을 따라간다. 방향을 바꿔 scale이 다른 축으로 가면 색·선 굵기·제목 같은
  결정은 함께 가고, 한쪽 변에만 뜻이 있는 배치(offset, rotation, 정렬)는 새 변의 기본값을 쓴다.
  새 owner가 그 scale에 격자를 그리지 않더라도(lollipop의 범주 축에 저자가 더한 격자) 그 방향이 비어 있으면
  같은 모양으로 다시 그린다. 재구성 뒤 current data는 filter가 다시 걸린 mark의 data다.
- Scale 정의: 재구성 뒤에도 남는 position scale은 id로만 다시 묶는다. 작성자가 고친 domain 등은 유지된다.
- 빌려 쓰는 layer: owner의 position scale을 상수로만 쓰거나(literal reference line) owner의 파생 표를 읽는 독립
  layer는 재구성 동안 물러났다가 같은 scale에 다시 묶인다. 방향이 바뀌면 그 scale을 따라 축을 옮긴다.
- 요청 우선: 편집이 직접 정하는 모양(`switchCategoryMark`의 fill·radius, Raincloud의 color·component patch)은
  이월된 값보다 우선한다.
- 지킬 수 없는 결정: 수정된 plot이 더는 표현할 수 없는 결정(예: 사라진 field를 고르는 강조)은 조용히 버리지 않는다.
  편집 전체를 거부하고, 그 결정을 고치거나 해제하는 action 이름을 오류에 싣는다. 입력 program은 불변이다.
  거부는 결정의 종류와 무관하게 한 함수(`src/core/authoredState.js`)가 만든다. 메시지는
  `<operation> cannot keep <what>: <why> <guidance>`, details는 `{ code, reason, use, target }`이고 `reason`은
  `encoding-not-kept`, `mark-filter-not-kept`, `category-order-not-kept`, `labels-not-kept`, `selection-not-kept`,
  `overlay-not-kept`, `statistic-not-kept`, `regression-not-kept`, `regression-group-not-kept` 중 하나, `use`는 그
  결정을 해제하거나 다시 말하는 action이다.
- Point에 `createRegression`으로 붙인 회귀는 재구성된 point에 다시 맞춰진다. 교체된 mark가 두 quantitative
  position의 point mark가 아니면 `regression-not-kept`/`use: "removeRegression"`으로 거부한다
  ([`createRegression`](STATISTICS.md#createregression), `src/actions/regression/carry.js`).
- 해제한 결정(`removeCategoryOrder`, `removeMarkFilter` 등)은 이후 편집에서 되살아나지 않는다.
- Field가 사라진 encoding: 재구성된 data에 그 field가 없으면 편집을 거부한다. 오류 details는
  `{ reason: "encoding-not-kept", use: "removeEncoding", target, channel }`이고 메시지는 다시 묶는 `encode*`
  호출과 `removeEncoding({ target, channel })`을 함께 싣는다.
- Evidence: `test/unit/actions/charts/authored-state-through-rebuilds.test.js`,
  `test/unit/actions/charts/field-encodings-through-rebuilds.test.js`.

## Plot record

모든 complete-plot 생성 action(`create…Plot`, `createHistogram`, `createHeatmap`,
`createParallelCoordinates`; 다른 plot을 배치하는 `createLayerPlot`·`createAdjacentPlot` 제외)은 자신이 만든 owner에
생성 요청을 남긴다. 저장 위치는 `materializationConfigs.plots[owner]`이고 mark config와 분리된다.

- 내용: `{ action, options, depth, scales, graphics?, roles?, summaryId?, reencoded? }`. `options`는 호출 인자이며
  `id`는 요청 id(주어진 id, 없으면 생성된 layer id들의 공통 접두)다. `depth`는 생성 action이 source와 mark 사이에 만든
  파생 dataset 수, `scales`는 생성 action이 만든 scale, `graphics`는 Canvas에 직접 그린 자신의 graphic이다.
- 등록은 이름 규칙으로 한다. action별 목록은 없다(`src/actions/charts/plotRecord.js`).
- 종류별 편집기는 하나의 경로다: 각 편집기는 `plotKindEditor`(`src/actions/charts/plots.js`)로 만든 그 종류 이름의
  `editPlot`이며, 자기 옵션 단어(`false` 등)를 create 옵션으로 옮긴(`restate`) 뒤 `revisePlot`을 부른다. 생성 action의
  검증은 owner를 지우기 전에 `registerPlotAdmission`으로 미리 실행하고, 데이터에 없는 field·dataset은 상태 변경 전에
  typed로 거부한다. 다른 plot의 부품을 target으로 주면 `chart-owned`(`use`: 그 종류 편집기 또는 `editPlot`)다.
- Dormant decision: 지금 적용되지 않는 결정은 버리지 않고 그것이 속한 것(field, part)으로 키를 단 채 plot 루트의
  `materializationConfigs.dormant[root]`에 남고(`src/actions/marks/dormantDecisions.js`), 다시 적용될 때 되살아난다:
  field의 나열 순서(`orderCategories({ values })`)는 그 field가 category로 돌아오면, 꺼진 part의 paint(error bar cap,
  gradient center, regression band)는 part가 다시 켜지면, 직접 쓴 legend 제목은 그 field의 colour가 돌아오면, plot
  부품에 묶은 data(`bindMarkData`)는 재생성 뒤에 다시 적용된다. 같은 대상에 대한 뒤의 결정이 dormant 결정을 대체한다.
- 선이나 규칙선의 상수 점선 패턴은 `strokeDash.datum`에 지정한 이름 또는 배열을 보관하고 해당 선이 돌아오면
  `encodeStrokeDash`로 복원한다. 박스 중앙값이나 그라데이션 중심선이 사라졌다 돌아오는 경우도 포함한다.
  필드에 따라 그린 점선은 상수로 바꾸지 않는다. 영역으로 이월한 테두리 색에 굵기가 없으면 영역 생성과 같은
  기본 굵기 1을 적용하고 명시한 0은 보존한다. 검증은 `test/unit/actions/charts/dormant-decisions.test.js`에서 한다.
- Inferred vs authored: record는 결정마다 누가 정했는지 가진다. 직접 쓴 `fieldType`은 같은 field 동안 유지되고 field가
  바뀌면 그 field의 type은 다시 추론된다(record의 `fieldType`·`temporalUnit`은 field와 함께 바뀐다). Encoder(`encodeX`
  등)도 같은 규칙이다(`src/actions/encodings/position/statedType.js`). 추론된 label 내용은 encoding을 따라간다.
- 두 문의 같은 요청: `removeEncoding({ channel: "color" })`의 series 해제, 요약하는 plot(bar, dot, box, violin 등)에서
  series·category colour를 다른 이산 field로 바꾸는 `encodeColor`, plot 자체에 대한 `bindMarkData`는 `editPlot`(`color: false`,
  `color`, `data`)으로 가며 같은 차트를 그린다. 행마다 mark 하나인 plot, 측정값 colour, 작성자가 colour와 따로 묶은 group,
  mark visibility가 있는 mark는 encoder가 그대로 처리한다. 새 field로 colour를 바꿀 때 이전 legend 종류만의 설정(item gap,
  row padding, gradient length)은 거부 없이 놓는다(`editPlot`과 같음); 같은 field의 scale type 변경은 계속 거부한다.
- 부품: 다른 complete-plot action을 내부에서 부른 경우(Raincloud의 box summary) 부품의 record는 남기지 않는다.
- 요청의 갱신: 같은 이름의 편집기(`editBoxPlot`↔`createBoxPlot`, `editDensity`↔`createDensityPlot`)와
  `editEndpointPlot`의 top-level 호출은 인자를 record의 options에 병합한다. top-level `encodeX`/`encodeY`는 생성
  action이 position을 `x`/`y`로 받는 plot이면 그 option을 갱신하고, 아니면 `reencoded`로 표시해 이후에는 mark의
  encoding에서 role을 읽는다. position 없이 만든 plot을 encoder가 완성하며 생긴 파생 dataset·scale은 record에 더한다.
- `removeMark`는 record와 함께 `depth`개의 자기 파생 dataset, `summaryId`, `graphics`를 지운다.
- 영속화: record는 `serializeProgram`/`deserializeProgram` 왕복에서 그대로 유지된다.
- Evidence: `test/unit/actions/charts/plot-revision.test.js`.

## `editPlot`

`editPlot({ target?, orientation?, ...생성 action의 option })`

- 어떤 plot이든 생성 action의 option을 다시 말해 고친다. plot을 record의 요청에 변경을 병합한 요청으로 다시 만들고,
  [Authored state through owner rebuilds](#authored-state-through-owner-rebuilds)의 규칙으로 생성 이후의 결정을 넘긴다.
- 병합은 한 단계다. object option은 변경이 말하지 않은 key를 유지하고, field를 문자열로 쓴 option에 `field` 없는
  object를 주면 그 field를 유지한다(`editPlot({ y: { aggregate: "mean" } })`). `undefined`는 option을 철회한다.
- `editPlot`, `changeOrientation`, `changeAggregate`, `switchMark`는 레인클라우드 생성 시 지정한 부모 ID도
  `target`으로 받는다. 같은 ID의 마크가 있으면 마크를 먼저 찾는다. 부모 ID는 구성 요소를 끄거나 저장 후 복원해도
  현재 소유 마크를 가리킨다. 집계처럼 지원하지 않는 역할은 그대로 거부한다
  (`test/unit/actions/charts/raincloud-facade.test.js`).
- `target` 생략 시 chart의 유일한 plot, 여럿이면 current mark가 속한 plot. plot에 붙은 것(overlay, reference line,
  label)은 후보가 아니다. 모호하면 `ambiguous-resource`와 후보를 낸다. current mark의 plot이 요청을 받을 수 없으면
  (scatter에 `aggregate`) 다른 plot으로 옮기지 않고 거부하며, 거부 details의 `candidates`가 그 요청을 받는 mark를
  낸다(`registerRequestRefusal`, `src/actions/marks/shared.js`). `describeAction(..., { execute: true })`는 target 없이
  성공한 call이 바꾼 plot을 `target` check(`code: "resolved-target"`, `reason: "current-mark" | "only-candidate"`)로
  낸다. Chart에 plot이 둘 이상이면 finding의 `candidates`가 그 plot들을 낸다.
- `inspectProgram().findings`는 이미 한 call도 보고한다(`untargetedFindings`): target 없이 한 편집이 그때 plot이 둘
  이상인 chart에서 무엇을 골랐는지(`reason: "current-mark" | "only-candidate"`, `resource: mark`, `candidates`), `data`를
  말하지 않은 plot 생성이 그때 dataset이 둘 이상인 chart에서 무엇을 읽었는지(`reason: "current-data" | "only-candidate"`,
  `resource: data`, `candidates`)를 info finding(`code: "resolved-target"`)으로 낸다. Plot과 dataset이 하나뿐이면 내지 않는다.
- Untargeted data(`chooseUntargetedData`, `src/actions/charts/dataChoice.js`): dataset role이 있는 생성 action이 `data`를
  말하지 않고 저자 dataset이 둘 이상이면, 마지막에 말한 data가 요청의 field를 가지면 그것을 읽는다(기존 규칙). 가지지
  않고 정확히 하나의 다른 dataset만 가지면 그 dataset을 읽는다. 여럿이 가지면 `ambiguous-resource`
  (`optionPath: "data"`, `candidates`, `use`)로 거부한다. 마지막에 말한 data가 definition-only면(행을 모름) 그대로 읽어
  기존 materialization 거부를 낸다. Plot이 자기 mark를 위해 만든 dataset은 후보가 아니다.
- `orientation: "vertical" | "horizontal"`은 방향이 둘인 모든 종류에서 같은 뜻이다(값이 뻗는 축). 생성 action이 이
  단어를 받는 종류에는 그대로 전달하고, 자기 단어가 있는 종류는 그 단어로(area `valueChannel`, density
  `densityChannel`, rug는 position과 `edge`), position을 `x`/`y`로 받는 종류(interval 포함)는 두 option을 맞바꾼다. Histogram은
  `orientation`을 받는다: horizontal은 y를 bin하고 x로 count하며(binned position), 측정값 축의 결정(제목, domain)은
  count를 따라 반대 축으로 간다. Bin한 bar plot(`x:{field,bin}`)은 category 막대처럼 두 option을 맞바꾼다.
  ECDF, 극좌표 종류, heatmap, horizon, trail 등 방향이 하나인 종류는 `reason: "single-orientation"`으로 거부한다.
  생성 action, `editPlot`, `switchMark`는 같은 role 표(`src/actions/charts/roleWords.js`의 `orient`)로 방향을 읽으므로
  세 경로가 같은 결과를 낸다: `switchMark({ to: "density", orientation: "horizontal" })`는
  `createDensityPlot({ field, densityChannel: "x" })`와 같은 plot이다. 돌릴 때 position 쌍(`x`/`y`, `xOffset`/`yOffset`)은
  통째로 맞바뀐다: interval의 bound object(`{ field, lower, upper }`)와 offset이 함께 옮겨 가고, 앞 방향의 key가 새
  축의 option에 섞이지 않는다. 종류가 scale id를 축 이름으로 붙이면(rug) 격자·축·제목은 같은 field를 보이는 새
  channel로 옮겨 간다.
- Role 단어는 종류와 무관하게 같다([Role words](#role-words)): `category`, `value`(field 또는 `{ field, aggregate }`),
  `aggregate`/`summary`, `color`/`groupBy`/`split`, `x`/`y`, `theta`/`radius`, `data`. plot의 생성 action이 받지 않는
  단어는 role로 읽고, 그 role이 바꾼 것만 그 action의 철자로 쓴다(`kinds` 표의 `read`/`write`, 그 밖의 종류는 role 표).
  bar의 `value`는 값 축(`y`, 가로면 `x`)이 되고 dot의 `aggregate`는 `summary`가 된다. field만 다시 말한 `value`는 그리던
  summary를 유지한다. 생성 action에 그 role이 없으면 `reason: "no-such-role"`로 거부한다(scatter·histogram의 summary,
  dumbbell의 `value`, horizon의 `color`).
  다른 role을 함께 바꾸는 요청과 생성 action 자신의 option(`y: { field, aggregate }`, heatmap `color.aggregate`)으로 말한
  통계도 같다. field 없는 `value: { aggregate }`는 지금의 값에 통계만 바꾼다.
- 통계 어휘: 연산 이름, 매개변수 object(`{ op: "quantile", probability }`), 요약 없음을 뜻하는 `false`. Quantile 확률의
  문서화된 이름은 `probability`이고 `p`는 같은 뜻의 동의어다(aggregate와 statistical reference 모두). 둘을 다른 값으로
  함께 주면 `invalid-option`, `reason: "role-conflict"`다. 종류마다 그리는 통계 목록은 하나다(`kinds` 표의
  `statistics`, `kindStatistics`): bar는 모든 aggregate 연산과 매개변수 object, line·area는 그것과 `false`,
  dot·lollipop·dumbbell은 mean·median·sum·min·max와 `false`, pie·rose·radialBar는 count·sum. 생성 action,
  `editPlot`, `switchMark`가 같은 목록으로 검사하며, 그 밖의 값(`null`, 모르는 이름, bar의 `false`, dot의 `q1`이나
  매개변수 object)은 `invalid-value`, `reason: "statistic-unsupported"`, `optionPath`, `candidates`(그 목록),
  `use`(거부한 action)로 거부한다. 자기 요약 dataset을 만드는 종류(area, heatmap, long radar)의 `value: { field, aggregate }`도
  같은 reason으로 모든 scalar aggregate 연산을 받으며 `count`는 그 field 대신 행을 센다. part-of-whole 종류의 mean 같은 이름은 기존 `not-a-part-of-whole`이다. 한 요청이 서로
  다른 통계를 두 자리에 말하면(`value.aggregate`와 `summary`) `invalid-option`, `reason: "statistic-stated-twice"`다.
  `value: { field, aggregate }`로 만든 dot·lollipop·pie는 record의 통계를 종류의 summary option으로 읽으므로 같은 규칙으로
  고친다.
- `color: false`(series option 철회)는 생성 뒤 `encodeColor`/`encodeGroup`으로 붙인 series field도 내린다. plot의 category field로
  칠한 colour도 field colour이므로 함께 내린다.
- Plot을 무엇이 칠하는지(field, 상수, 없음)는 하나의 답이다: 어떤 요청이 colour를 바꾸든(`encodeColor`,
  `removeEncoding`, rebuild) 요청 뒤 record의 series option과 `roles.series`가 mark의 series(color field, 없으면
  group field; category가 아닌 discrete field)를 따른다(request invariant `keepColorDecision`,
  `src/actions/charts/plotRecord.js`). Plot 자신의 summary로 그린 mark는 그 data가 가진 series field로 여전히 나뉘므로,
  다른 field로 칠해도 record의 series는 남는다. Category field나 상수 colour는 series가 아니라 mark에 저자가 말한
  것으로 남는다. 그래서 `editPlot({ color })`, `switchMark`는 차트가 보이는 colour에서 시작한다.
- `editPlot`이 이름 붙인 `color`/`groupBy`(그리고 `false`로 내린 series)는 그 요청의 결정이다: rebuild 뒤 그
  channel(`color`, `group`)과 상수 colour 속성은 그 뒤에 저자가 붙인 것보다 요청을 따른다. `switchMark({ color: false })`도
  상수 colour까지 내려놓는다.
- Series 단어(`color`, `groupBy`, `split`)의 `false`는 모든 종류에서 "series 없음" 한 가지 뜻이다: 생성 action,
  `editPlot`, `switchMark` 모두 받고, series가 없는 종류에서도 거부하지 않는다(`createLinePlot({ groupBy: false })`,
  `createBarPlot({ color: false })`는 series 없는 plot). 그 단어를 series가 아닌 자기 뜻으로 받는 종류는 그 뜻을 유지한다:
  regression의 `groupBy: false`는 series별 fit 대신 전체 fit 하나이고, pie·calendar의 `color`는 자기 role이다.
  Series를 내릴 때 종류가 자기 계산으로 붙인 encoding(horizon의 band color)은 남는다.
- 저자의 것과 요청이 만든 것의 구분은 baseline(수정 전 요청으로 다시 만든 결과) 비교다. mark 상수 모양, encoding,
  scale 설정(domain은 같은 field일 때만), 축·격자·범례, 자기 파생 dataset의 통계 설정, 그림 순서(형제 사이 위치와
  Canvas 위 자기 graphic의 위치) 모두 같은 기준을 쓴다. 저자가 지운 격자·범례·축은 다시 생기지 않고, guides 없이
  만든 plot에 저자가 더한 축은 다시 그린다. 축이 없는 plot(box)에 저자가 더한 격자는 그 scale을 읽는 position의
  방향으로 다시 그린다.
- 재구성이 다시 그린 guide(격자, 축 없는 plot의 격자 포함)는 marks 아래의 제자리를 지킨다: 기록된 그림 순서에 없는
  새 graphic은 현재 순서에서 바로 뒤의 기록된 형제 자리에 선다(`restoreDrawOrder`, `src/actions/marks/ownerIntent.js`).
  방향 왕복, 같은 종류의 재구성, `switchMark` 모두 같다.
- 같은 종류로 다시 만들 때 baseline과 재구성 결과가 다른 자리는 요청이 정한 것이다: 요청이 말한 mark 모양
  (`bar: { fill }`), guide 모양·제목(`guides`), scale 설정(`y: { scale: { domain } }`)은 저자가 앞서 고친 값보다 우선한다.
- 축 제목: 추론한 제목과 요청이 쓴 제목은 field를 따른다(violin처럼 생성 action이 추론 text를 적어 둔 경우 포함). 저자가
  쓴 제목은 남되, 추론 text와 같았던 제목은 field를 따른다. 남은 제목이 다른 변수 위에 서 있는 동안
  `inspectProgram().findings`가 `{ severity: "info", code: "authored-state-kept", reason: "axis-title-kept", resource,
  use: "editXAxisTitle" | "editYAxisTitle", message }`를 낸다(`materializationConfigs.keptAxisTitles`에 쓴 대상 기록).
- 나열한 tick·grid 값은 축이 다른 변수를 보이는 동안 저장된 채로 남고(AXES "Stored values"), 변수가 돌아오면 다시
  그린다.
- `jitterPoints`/`packPoints` 정책은 같은 scale을 보이는 축을 따라 다시 적용한다(방향 전환 시 channel이 바뀐다).
  요청 자신의 jitter·packing이 바뀐 경우에는 요청이 정한다. 적용할 수 없으면 `reason: "point-placement-not-kept"`,
  `use: "removeJitter" | "removePointPacking"`.
- raincloud parent에 건 filter(`filterMarks({ target: facadeId })`)는 `editPlot`, `editRaincloudPlot`, `encodeColor`,
  방향 전환을 거쳐 유지된다. Target 없는 `filterMarks({ field, … })`가 raincloud을 고르면 parent에 건 것과 같은 owner
  집합(cloud, box, points)을 거른다(`raincloudOwnedBy`, `src/selectors/raincloud.js`). 다른 `data`를 말한 수정은 filter를 놓는다. 다른 종류로 다시 그리면
  `reason: "mark-filter-not-kept"`, `use: "removeMarkFilter"`.
- plot을 따라가는 overlay는 재구성 동안 내려졌다가 같은 binding과 모양으로 다시 올라간다.
- 거부: 빈 편집, `id` 변경, 알 수 없는 target. 생성 action이 요청을 거부하면 그 오류가 그대로 나온다.
- encoder로 조립한 mark(record 없음)는 mark type의 생성 action 요청으로 읽어 같은 방식으로 다시 만든다.
- Trace: 기록된 요청을 다시 말하는 call(`editPlot`, `switchMark`, record로 plot을 다시 만드는 종류별 편집기
  `editEndpointPlot`·`editECDFPlot`·`editRaincloudPlot`)은 children 없는 node 하나로 남는다. 재구성은 누가 내린 결정이
  아니고 그 결과는 state가 가진다. facet이 cell마다 되풀이하는 `editFacetSource`도 node 하나다. target 없이 한 plot에
  작용한 call은 `resolved: { target }`을 남긴다(`closeRequestNode`, `src/core/action.js`). 한 번에 붙는 node 수는 종류와
  관계없이 1이다. Evidence: `test/unit/inspection-plots.test.js`.
- Plot 읽기: `listPlots(program, { childPath? })`(`ggaction/inspection`)는 plot마다 `kind`, `action`, `request`, 모든
  종류에 같은 role 표(`category`|`x`/`y`, `value`, `aggregate`, `color`, `orientation`), `parts`(role→id), `data`,
  `ownedData`, `scales`, `edit`(`editPlot`/`switchMark`/`removeMark`; `editPlot`이 plot으로 읽지 못하는 조립한 mark는 그 mark의
  편집기)를 낸다. Composition에서는 view마다 plot을 `childPath`와 함께 낸다.
  `getPlotComposition`의 `plot`도 같은 값이다. 선언은 `types/program.d.ts`의 `PlotRecord`.

### Formal values — `editPlot`

- Implemented: `editPlot(options: EditPlotOptions): ChartProgram`.
- Optional: `target`, `orientation`("vertical" | "horizontal"), 그리고 plot을 만든 생성 action의 모든 option.
  변경이 하나도 없으면 거부한다.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): 조립한 mark의 series를 여러 channel에서 동시에 읽는 요청.

### Value coverage — `editPlot`

- ✅ Covered: 15개 종류에서 자기 요청 재진술이 항등, action corpus 전체의 recorded plot 항등, option 수정(field,
  statistic, series, style, guide), 방향 전환과 복귀, 저자 상태(fill, 축 제목, scale domain, 범주 순서, 지운 격자,
  더한 축) 유지, 다른 편집기·encoder를 거친 뒤의 수정, 그림 순서, overlay 동행, 영속화 왕복, atomic rejection.
- ✅ Covered: histogram과 bin한 bar plot의 vertical→horizontal→vertical 왕복(원래 차트와 같음), 돌린 결과가 처음부터
  horizontal로 만든 차트와 같음, series·filter·style·제목·count 축 결정 유지, ECDF의 `single-orientation`, density의 `densityChannel` 회전.
- ✅ Covered: 생성·`editPlot`·`switchMark`의 density 방향 일치, rug 방향 왕복(축·제목·edge·지운 축), interval 방향
  전환의 격자·bound·offset, 7개 종류 × guide 변형의 재구성 뒤 격자 순서, 모든 종류의 series `false`(생성·수정·전환)와
  regression의 자기 `groupBy: false`, 종류별 통계 목록 거부와 `p`/`probability` 동의어.
- Evidence: `test/unit/actions/charts/plot-turns.test.js`, `test/unit/actions/charts/rebuilt-guide-draw-order.test.js`,
  `test/unit/actions/charts/series-false.test.js`, `test/unit/actions/charts/plot-statistics.test.js`.
- ✅ Covered: raincloud parent filter, jitter·packing, 축 없는 plot의 격자, 나열한 tick의 왕복, 생성 뒤 붙인 series의
  `color: false`, 요청 우선(fill·범례·격자·제목·domain), 추론 제목 추종과 남은 저자 제목 finding, 측정 순서 추종,
  통계 어휘(매개변수 object, `false`, `null`, 두 번 말한 통계)와 그 거부의 `use` 실행 — 독립적으로 만든 기대값과
  graphic 비교.
- Evidence: `test/unit/actions/charts/plot-revision.test.js`, `test/unit/actions/charts/horizontal-histogram.test.js`,
  `test/unit/actions/charts/binned-bar-aggregate.test.js`, `test/unit/actions/charts/plot-edits-keep-decisions.test.js`.

## `changeAggregate`

현재 그리는 값의 집계만 바꾼다. `editPlot({ aggregate: to })`와 대상 선택, 역할 판정, 재생성, 공유 축 동기화 및 기존 편집 유지 규칙이 같다. 가로와 세로에서 같은 측정값을 찾는다. 데이터 자체의 요약 정의를 수정하지 않는다. 요청 하나에 실제 액션 이름과 확정한 대상이 남는다.

### Formal values — `changeAggregate`

- Implemented: `changeAggregate(options: TargetedOptions<ChangeAggregateOptions>): ChartProgram`.
- Required: `to: AggregateOperation | false`. 허용 연산과 매개변수는 [editPlot](#editplot)의 통계 규칙과 같다. `false`는 집계 없이 그릴 수 있는 종류에서만 유효하다. `to`가 없으면 대상을 찾기 전에 `required-option`으로 거부하고 후보에 `to`를 제시한다.
- Optional: `target`. 생략하면 현재 또는 유일한 플롯을 선택한다. 모호하거나 지원하지 않으면 변경 없이 거부한다. 잘못된 통계의 입력 경로는 `to`다.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `changeAggregate`

- ✅ Covered: 방향별 측정값 유지, 집계 교체와 해제, 매개변수, interval 중심 통계 재변경, 진단과 호출 기록.
- Evidence: `test/unit/actions/charts/plot-role-changes.test.js`.

## `changeOrientation`

플롯의 방향만 지정한다. `editPlot({ orientation: to })`와 같은 규칙으로 위치와 그에 연결된 축, 가이드, 저자 결정을 옮긴다. 같은 방향을 반복 요청해도 뒤집지 않는다. 요청에는 실제 액션 이름과 확정한 대상이 남는다.

### Formal values — `changeOrientation`

- Implemented: `changeOrientation(options: TargetedOptions<ChangeOrientationOptions>): ChartProgram`.
- Required: `to: "horizontal" | "vertical"`. 방향이 하나인 종류는 `single-orientation` 등 기존 진단으로 거부한다. `to`가 없으면 대상을 찾기 전에 `required-option`으로 거부하고 후보에 `to`를 제시한다.
- Optional: `target`. 단일 대상, 목록, 조합 차트 안의 대상과 생략 시 선택 규칙은 [editPlot](#editplot)과 같다.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `changeOrientation`

- ✅ Covered: 방향 왕복, 반복, 대상 선택, 집계와 축 유지, 지원하지 않는 방향의 원자적 거부.
- Evidence: `test/unit/actions/charts/plot-role-changes.test.js`.

## `switchMark`

`switchMark({ target?, to, orientation?, ...새 종류 생성 action의 option })`

- plot을 다른 종류로 다시 그린다. `to`는 `bar`, `line`, `area`, `point`, `dot`, `lollipop`, `pie`, `rose`,
  `radialBar`, `histogram`, `density`, `ecdf`, `box`, `violin`, `gradient`, `strip`, `beeswarm`, `raincloud`,
  `regression`, `heatmap`(별칭 `scatter`, `points`, `bars`, `lines`).
- 종류 사이에 옮기는 것은 role이다: `along`(mark를 늘어놓는 변수), `value`(측정 field와 통계), `series`,
  `orientation`. 각 종류는 자기 생성 action의 option으로 role을 읽고 쓰는 방법 하나만 선언한다
  (`src/actions/charts/plotKinds.js`). 종류 쌍별 코드는 없다.
- 통계를 직접 받지 않는 종류(area, point, heatmap)로 갈 때는 같은 통계의 summary dataset을 만들어 그린다. 그 dataset은
  plot의 것이며 되돌아갈 때 지워지고 통계는 role에 남는다.
- 새 종류에 필요한 role이 없으면 `reason: "role-missing"`, `role`, `optionPath`, 맞는 field `candidates`와 함께
  거부하고 같은 호출에 줄 option을 메시지에 싣는다. 조각이 전체를 이루는 종류(pie, rose, radialBar)는 합·개수만
  받는다(`reason: "not-a-total"`).
- 생성 이후의 결정은 `editPlot`과 같은 규칙으로 넘어간다. 축·격자·scale 설정은 role을 따라가므로 방향이 다른 종류로
  가도 같은 변수에 남는다. 새 종류가 표현할 수 없는 encoding은 해제된다.
- 차트가 보여주던 guide는 새 plot에도 보인다: 새 plot이 그 guide가 읽던 scale을 x/y에서 여전히 읽으면 축을 다시 만들고,
  새 plot이 격자를 하나도 그리지 않았으면 격자도 다시 만든다(종류의 기본값이 `guides: false`인 box 포함). 범례는 종류
  이름이 아니라 "같은 mark의 같은 field"로 이어진다(bar의 color 범례 = line의 series 범례): 설정·제목이 따라가고, 저자가
  지운 범례는 다른 이름으로도 되살아나지 않는다. 격자가 읽던 scale에 새 plot의 격자가 없으면(측정값이 반대 축으로 간
  histogram) 저자가 준 선 모양(색·굵기·dash)은 같은 방향의 격자에 남는다. 요청의 `guides`가 마지막 결정이다.
- series는 그릴 수 있는 모든 종류로 그 종류의 option으로 넘어간다(`plotKinds.js`의 `split`; histogram `color`,
  density/ECDF `groupBy`+`color`, box·violin `color`). category 축이 없는 종류(histogram, density, ECDF)는 series가
  없으면 plot의 category로 mark를 나누며, 그 category는 series가 아니라 `along` role로 남아 bar로 돌아가면 x가 된다.
  Box·violin은 series마다 box/violin 하나를 category band 안에 나란히 놓는다(값 수 제한 없음; violin 반쪽은 명시
  `split`).
  series를 그릴 수 없는 종류(gradient, raincloud, pie, rose, radialBar)는
  `reason: "series-not-kept"`, `use: "switchMark"`, `field`로 거부하고 `switchMark({ to, color: false })`를 안내한다.
  `color: false`(`groupBy: false`, `split: false` 동일)는 series 없이 넘기며 생성 뒤에 묶은 color/group field도 내려놓는다.
  이렇게 내려놓은 series의 legend는 author가 지운 legend가 아니므로, 새 종류가 자기 role로 그리는 legend(pie의
  category legend 등)는 남는다. Author가 지운 legend는 계속 지워진 채다
  (`test/unit/actions/guides/legend-for-every-mark.test.js`).
  `editPlot({ color: false })`는 그 종류의 series option을 모두 지운다.
  저자가 말한 상수 colour는 mark type이 바뀌어도 그 type의 colour 속성으로 넘어가고(line의 `stroke` ↔ 다른 mark의
  `fill`), 새 종류가 스스로 만드는 colour encoding(pie의 category colour)보다 앞서 `encodeColor({ value })`로 다시 말해진다.
  Rebuild가 되살린 legend를 지울 때는 같은 field의 legend만 같은 legend로 보고 그 block의 channel만 지운다.
- Plot의 scale에 상수로 그린 독립 layer(literal reference line/band)와 통계 reference는 그 scale의 후속 scale을
  따라간다: 방향이 바뀌면 channel이 바뀌고(`y: 100` → `x: 100`), 종류가 scale id를 다르게 붙이면 같은 role의 새
  scale로 묶인다. 그 값을 놓을 x/y 축이 없는 종류(pie 등)로는 `reason: "reference-not-kept"`, `use: "removeMark"`,
  `target`으로 거부한다(`src/actions/marks/dependentReferences.js`).
- 방향과 함께 말한 공용 단어(`editPlot({ orientation, aggregate | value | category })`)는 돌기 전 plot의 role로
  읽고 turn이 그 role을 반대 축으로 옮긴다. 같은 call의 literal `x`/`y`는 돌고 난 plot의 position이다.
- Along이 continuous인 종류(regression)는 두 position을 type으로 구분할 수 없으므로 lone `x`/`y`를 현재 방향의
  축으로 읽는다(vertical: `x` → along, `y` → value). `role-missing` 거부가 알려 주는 call
  (`optionPath` + `candidates[0]`)은 그대로 성공한다. Position을 `x`/`y`로 받는 종류의 `optionPath`는 plot의 현재
  방향에서 그 role이 놓이는 축이다(horizontal histogram → bar: `y`). 따라서 안내대로 부르면 방향이 유지된다. Candidates는 measure가 필요하면 number field, category가
  필요하면 그 밖의 field(날짜 포함)다.
- Category 위에 서는 종류(bar, dot, box, strip 등)로 넘어가는 temporal along은 그 날짜들을 category로 읽는다
  (`fieldType: "nominal"`, 새로 만들 때와 같음). Time axis를 그리는 종류(line, area, point)는 temporal을 유지하고,
  `to` 옆에 날짜 field만 말하면(`x: "day"`) measure가 아니라 along이다. 아직 그리지 않은 field의 type은 position
  encoder와 같은 값 추론으로 읽는다.
- `describeAction`은 `editPlot`/`switchMark`의 option 어휘를 차트에서 읽는다: plot 자신의(`editPlot`) 또는 새 종류의
  (`switchMark`) create action option + 공용 단어 + series 단어. 실행되는 요청을 단어 때문에 `incompatible`로 답하지
  않으며 `execute: true` 결과는 실제 실행과 일치한다(`restatedPlotOptions`, `src/inspection.js`).
- 종류별 plot 편집기(`registerRebuildingEditor`로 등록된 `editEndpointPlot`, `editBoxPlot` 등)와 `editPlot`/`switchMark`의
  `parameterDefinitions`는 target plot을 만든 create action의 option + 공용 단어 + `target`/`to`만 `active: true`이고 나머지는
  `active: false`다(dot plot의 `editEndpointPlot` `start`/`end`/`baseline`). record가 있는 plot은 그 request가 지금 가진 값을
  `current`로 붙인다. 각 `kind`는 선언 type의 최상위 union에서 읽는다: 여러 종류를 받으면 `object`, 최상위 literal만
  `choices`, create action의 `id`는 `string`, 문자열이나 `{ field }`를 받지 않는 `x`/`y`는 field가 아니다
  (`scripts/generate-inspection-descriptors.js`). Extension `ActionMetadata.options`는 이름 또는
  `{ path, kind?, required?, choices? }`이며 `describeAction`이 그대로 보고한다.
- `to` 옆의 `aggregate`, `value`, `category`는 `editPlot`과 같은 공용 단어이며 새 종류의 option으로 읽는다. 위치 하나만
  주면 이산 field는 `along`, 연속·집계 field는 `value`다(`switchMark({ to: "bar", x: "country" })`).
- `switchCategoryMark`는 summary를 유지하는 bar↔point 전환으로 남는다.

### Formal values — `switchMark`

- Implemented: `switchMark(options: SwitchMarkOptions): ChartProgram`.
- Required: `to`(`PlotKind`); optional: `target`, `orientation`, 새 종류 생성 action의 모든 option.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): item이 series인 종류로 갈 때 item 단위 mark filter를 series filter로 옮기기.

### Value coverage — `switchMark`

- ✅ Covered: 범주 종류 12개 사이의 모든 전환과 복귀(부모 불변), field·통계·값 유지, 20개 종류 × 23개 출발
  차트 행렬(313개 전환과 복귀, 127개는 role 경계로 거부), role-missing/not-a-total/알 수 없는 `to` 진단, 저자 상태
  유지, 두 plot이 축을 공유할 때의 targeted/untargeted 전환, 제거 뒤 잔여물 없음.
- ✅ Covered: item 단위 mark filter가 걸린 plot을 item이 series인 종류(line, area)로 바꾸는 요청은 item에 그 field가
  하나로 정해지지 않으므로 `mark-filter-not-kept`와 `use: "removeMarkFilter"`로 거부한다.
- ✅ Covered: 전환 뒤 축·격자·범례 유지와 제거 유지, 범례 설정의 종류 간 이월, 격자 모양의 방향 이월, series를 그리는
  11개 종류와 heatmap, `series-not-kept` 거부와 `color: false`, category 축이 없는 종류와의 왕복, 공용 role 단어와
  단독 위치 option (`test/unit/actions/charts/plot-handover.test.js`).
- Evidence: `test/unit/actions/charts/plot-revision.test.js`, `test/unit/actions/charts/plot-handover.test.js`.

## `editECDFPlot`

Field preflight for plot editors uses the owning source dataset (or explicit replacement `data`), including composed children. Ordinary encoding field checks continue to use the mark-bound dataset.

`editECDFPlot({ target?, data?, coordinate?, field?, groupBy?, weight?, missing?, as?, color?, line?, labels?, guides? })`
takes every option of `createECDFPlot` but `id` and revises one stable ECDF
owner atomically. target만 준 요청은 target을 확인한 뒤 차트를 그대로 반환한다(LIFECYCLE.md); 알 수 없는 target은 여전히 거부한다. Omitted target uses current/unique eligible owner inference. `groupBy:false` removes grouping and
`weight:false` returns to unweighted count. `color:false` removes grouped color; `groupBy:false` also removes its
coupled color when no replacement is supplied. The action rebuilds the immutable derived dataset under the stable
owned ID, reuses stored appearance/color/labels/guides, and rejects the entire edit before returning any partial
state when the revised source or statistical roles are invalid.
An axis removed after construction remains absent through a role edit; rebuilding
the facade does not restore that axis from its original constructor options.
Decisions authored after construction follow "Authored state through owner rebuilds".

### Formal values — `editECDFPlot`

- Implemented: `editECDFPlot(options: EditECDFPlotOptions): ChartProgram` (Full only).
- Required: at least one supported revision option.
- Proposed (NOT IMPLEMENTED): in-place mutation of a materialized derived dataset.

### Value coverage — `editECDFPlot`

- ✅ Covered: source/field/group/weight/missing/output revision, label and denominator convergence, derived-data
  release, target inference, nested trace and atomic invalid failure.
- ✅ Covered: `line`, `labels`, `guides` revision equals the same create request and `editPlot`.
- Evidence: `test/unit/actions/charts/ecdf-facade.test.js`, `test/unit/actions/charts/plot-edits-keep-decisions.test.js`.

## Path series from color

Path를 그리는 create action은 색 field 하나로 series를 나눈다. Line은 `color`만으로 series가 되고, `groupBy`도 받는
action(`createAreaPlot`, `createDensityPlot`, `createECDFPlot`, `editECDFPlot`)은 `groupBy`가 생략되고 `color`가 field를
가리키면 그 field를 `groupBy`로 읽는다(shared `seriesFromColor`). 작성자가 `groupBy`를 준 경우는 그대로이고, 그때
color field가 grain에 없으면 각 action의 기존 오류가 난다. `groupBy`만 주고 `color`를 생략하면 색 없는 series다.

- Implemented: `createAreaPlot({ x, y, color })`, `createDensityPlot({ field, color })`, `createECDFPlot({ field, color })`,
  `editECDFPlot({ color })`가 값마다 path 하나를 그린다.
- Proposed (NOT IMPLEMENTED): 여러 field의 `groupBy`를 color 하나에서 추론하는 것.
- ✅ Covered: 네 action과 Line의 같은 요청, 명시한 `groupBy` 보존.
- Evidence: `test/unit/actions/marks/mark-label-defaults.test.js`, `test/unit/actions/charts/density-plot.test.js`.

## Measure vocabulary

- 측정값은 summary를 받는 모든 chart action에서 `{ field, aggregate }`로 읽힌다(position channel의 철자). summary를
  value 옆에 따로 받는 action은 같은 요청을 자기 option으로 옮긴다: `createDotPlot`·`createLollipopPlot`·
  `createDumbbellPlot`(`start`/`end`)·`editEndpointPlot`은 `summary`, `createPiePlot`·`createRosePlot`·
  `createRadialBarPlot`은 `aggregate`. 한 곳(`charts/shared.js`의 `liftMeasure`)이 옮기고, 생성 action에서는
  [Role words](#role-words)의 reader가 부른다. mark가 row마다 하나인 `createAreaPlot`·`createHeatmap`·`createRadarPlot`은
  summary가 붙은 value를 받으면 먼저 `<id>SummaryData`(`createSummaryData`, 위치·series field로 묶음, 측정 field 이름 유지)를
  만들고 그 위에 그린다. 이 summary는 통계가 정의되지 않은 group의 row를 만들지 않으므로(`empty: "omit"`) 그 group은
  mark, automatic 축 domain, legend에 없다(ENCODINGS.md의 "정의되지 않은 통계의 단일 규칙"; bar/line의 encoder
  aggregate와 같은 결과다). `createAreaPlot({ missing: "break" })`만 row를 유지해 축에 남기고 거기서 끊는다. 어느
  group도 통계를 정의하지 않으면 생성·`editPlot`·`switchMark`·`filterMarks` 모두 `reason: "statistic-undefined"`와
  실제로 그려지는 `use`로 거부하며 내부 summary의 row 번호를 말하지 않는다. 한 series만 어떤 category의 통계가 없어
  radar가 spoke를 잃게 되면 같은 reason으로 그 group들(`g "b", s "p"`)을 말한다. Radar는 생성 때 정한 spoke
  순서를 명시 domain으로 유지하므로 이후 `filterMarks`가 한 group의 통계를 없애도 spoke는 남는다(그 group의 row를
  filter로 모두 없앤 때와 같다). Evidence: `test/unit/actions/charts/undefined-statistic.test.js`.
  Basic program은 summary dataset이 없어 `no-such-role`로 거부한다. summary가 없는 종류
  (scatter, strip, box 등)는 position의 `aggregate`를 `reason: "no-such-role"`, `optionPath: "<channel>.aggregate"`로 거부한다.
- 같은 요청에서 두 철자가 다른 값을 말하면 `code: "invalid-option"`, `reason: "statistic-stated-twice"`,
  `optionPath: "<role>.aggregate"`, `use`(그 action)로 거부한다(`editPlot`과 같은 reason).
- Part-of-whole 종류(pie, rose, radialBar)의 sector는 전체의 부분이다. `count`(value 없이)와 `sum`(value와)만 받고
  그 밖의 aggregate는 `reason: "not-a-part-of-whole"`, `candidates: ["count", "sum"]`로 거부한다. `value: { aggregate:
  "count" }`는 field 없는 count다.
- Evidence: `test/unit/actions/charts/measure-vocabulary.test.js`.

## Role words

모든 complete-plot 생성 action(`create…Plot`, `createHistogram`, `createHeatmap`, `createParallelCoordinates`)은 자기
option 옆에 같은 role 단어를 같은 모양으로 읽는다. 표 하나(`src/actions/charts/roleWords.js`의 `TABLE`)가 종류마다
role이 어느 option인지 말하고, `action()`의 argument reader(`registerActionArgumentReader`)가 구현보다 먼저 인자를
자기 철자로 옮긴다. 구현, plot record, `editPlot`·`switchMark`는 자기 철자만 본다. trace에는 호출한 단어가 남는다.
Full과 Basic program이 같은 reader를 쓴다. `createLayerPlot`·`createAdjacentPlot`의 `plot.options`도 상속을 채우기 전에
같은 표로 읽는다. 인자에 getter가 있으면 reader는 읽지 않고 action 자신의 검증이 거부한다.

- 단어: `category`(mark가 서는 이산 field. 다른 type의 field는 값으로 읽어 `fieldType: "nominal"`, 순서형이면
  `"ordinal"`을 붙인다), `value`(측정 field: `"field"`, `{ field }`, summary를 받는 종류에서 `{ field, aggregate }`),
  `aggregate`/`summary`(value 옆의 category별 summary, 같은 단어), `color`/`groupBy`/`split`(series, 종류의 자기 단어가
  우선), `x`/`y`, `theta`/`radius`, `orientation`(`"vertical"`: category가 x를 따라, value가 y로. 한 field 종류는 field가
  x를 따를 때 vertical), `data`.
- 종류의 자기 단어는 그대로 같은 요청이다: histogram·density·ECDF의 `field`(`value`, `x`; density는 `y`가 가로),
  pyramid의 `stage`, area의 `valueChannel`, density의 `densityChannel`, dumbbell의 `start`·`end`, rug의 `edge`
  (방향에서 정해진다: x면 `bottom`, y면 `left`), heatmap의 `x`(`category`)·`color`(`value`), 극좌표 종류의
  `theta`·`radius`, waterfall의 `x`(`category`)·`value`(`y`), OHLC의 `x`(`category`).
- 배치: position 종류는 orientation(없으면 자기 단어, 한 position만 직접 준 경우 그 반대 축, 둘 다 준 경우 field
  type에서 읽은 방향, 그 밖에는 vertical)에 따라 category와 value를 x/y에 놓는다. category·value 종류(dot, lollipop,
  dumbbell, raincloud)는 `x`/`y`를 field type과 `aggregate`로 category와 value로 읽고 방향을 정한다. 둘 다 측정이거나
  둘 다 category면 `reason: "role-missing"`. 극좌표 종류는 `theta`·`radius`를 같은 방식으로 읽는다.
- 거부: 종류에 없는 role은 `code: "incompatible-resource"`, `reason: "no-such-role"`, `optionPath`, `candidates`(종류가 가진
  role 단어와 자기 고유 단어), 형제 action이 그 role을 가지면 `use`(scatter의 summary → `createDotPlot`, dumbbell의
  `value` → `createDotPlot`, pie의 `x` → `createBarPlot`, histogram의 summary → `createBarPlot`). 방향이 하나인 종류의
  `orientation`은 `reason: "single-orientation"`. 한 role을 두 번 다른 값으로 말하면(`category`와 그것이 놓일
  position, `orientation`과 반대로 선 position) `reason: "role-conflict"`, 통계를 두 번 다르게 말하면(`value.aggregate`와
  `aggregate`) `reason: "statistic-stated-twice"`. role에 그 role이 읽는 type이 아닌 field를 주면(수치를 읽는 role에
  글자 field 등) 아무것도 분해하기 전에 `code: "invalid-value"`, `reason: "field-type"`, `candidates`(같은 호출이
  받아들이는 맞는 type의 field), `use`로 거부한다.
- 공통 `orientation` 단어 `"vertical"`·`"horizontal"`은 자기 방향 단어를 가진 종류(pyramid의 apex 방향
  down·up·right·left)에서도 읽힌다: 이미 그 방향으로 서 있으면 지금 값을 유지하고, 아니면 1/4 회전한 값이다
  (생성 시 vertical → down, horizontal → right).
- series 단어는 모든 종류에서 같은 뜻이다: series가 하나인 종류(density, ECDF)에 준 series 단어는 기록된 다른
  series 단어를 대신하고, line·area에서 `color`가 `groupBy`의 각 group 안에서 한 값만 가지면 color가 series다
  (`groupBy`는 물러난다).
- 생성 시 종류에 없는 series 단어의 `false`(예: line의 `split: false`)는 series 없음(생략과 같다). 종류 자신의
  series 단어의 `false`(pie·calendar의 `color: false`, regression의 `groupBy: false`)는 그 종류의 뜻 그대로 전달한다.
- `editPlot`은 같은 표로 변경을 plot의 생성 action 철자로 옮긴다. 이미 있는 role은 지금 놓인 곳에서 바뀐다(가로
  plot의 `value`는 x). `orientation`은 position 종류에서 두 position을 바꾸며 각 position에 자기 field type을
  붙인다(interval처럼 type으로 축을 고르는 종류). 전환 가능한 20종의 `category`·`value`·`summary`·`aggregate`와
  position 종류의 방향은 plot kind 표(`plotKinds.js`)가 계속 읽는다.
- Evidence: `test/unit/actions/charts/role-vocabulary.test.js`, `test/unit/actions/charts/measure-vocabulary.test.js`.

## Sharing a frame

- 같은 frame에 두 번째 plot을 더하면 frame을 공유한다. Scale을 말하지 않은 position은 그 frame이 그 channel에 이미 쓰는
  scale을 읽는다(`framePositionScaleId`, `src/actions/encodings/position/frameScale.js`). 조건은 그 scale이 field를 읽을 수
  있는 것이다: discrete ↔ band/point, temporal ↔ time/utc/band/point, quantitative ↔ continuous. 읽을 수 없으면 이전과
  같이 자기 id를 쓴다. 이 규칙은 facade가 무엇이든(자기 scale id를 만들던 dot/lollipop/dumbbell/beeswarm/raincloud/
  interval/ECDF/density 계열 포함), 호출 순서가 무엇이든 같다. Band 위에 서는 mark는 point scale을 band로 바꾼다.
- Guide는 맞는 것을 공유하고 다른 것을 더한다(`planAxis`, `planFacadeLegend`, `planGrid`). 같은 scale은 axis와 grid를
  공유한다. 같은 frame의 다른 x scale은 반대편에 자기 axis를 얻는다(자리가 title을 담지 못하면 title 없이). 같은 field와
  scale의 channel은 legend를 공유하고, chart에 아직 없는 kind의 legend는 자기 block을 얻는다. 그 block이 이미 다른 것을
  보이면 plot은 자기 legend 없이 그려진다(같은 mark의 채널은 그 mark의 legend에 합쳐진다: `followEncodingLegend`).
- 요청이 기존 guide와 다르게 **말한** 것(다른 title, 지운 line, 다른 symbol)은 `incompatible-resource` /
  `reason: "guide-conflict"`로 거부하며 `use`가 그 guide의 editor다(`editXAxis`, `editYAxis`, `editLegend`, `editGrid`).
- Frame의 axis가 읽을 수 없는 position(frame이 measure인 곳의 category, 두 번째 y scale)은 `incompatible-resource` /
  `reason: "incompatible-frame"`, `use: "createAdjacentPlot"`으로 거부한다(`src/actions/charts/frameRefusal.js`). 메시지가
  그 plot을 옆의 자기 frame에 그리는 `createAdjacentPlot({ plot: { action, options } })` 호출을 쓴다. 이 거부는 그 호출이
  실제로 그려질 때만 말한다(position right/bottom × share 기본/`{ x: false, y: false }`, 읽은 data 포함 시도). Guide는
  이 판단에 관여하지 않는다: 같은 쌍은 `guides: false`가 있든 없든 같이 그려지거나 같이 거부된다.
- 남은 한계: `series` block은 하나뿐이라 두 번째 mark의 shape/strokeDash legend는 생기지 않는다(cross-mark combined legend
  미구현). Histogram 뒤의 horizontal bar는 `createAdjacentPlot`이 source의 bin을 상속해 그려지지 않으므로 기존
  `shared-scale` 거부가 남는다. x가 맞지 않는 쌍은 호출 순서에 따라 한쪽만 그려질 수 있다(자기 x scale을 만드는 facade).

### Formal values — Sharing a frame

- Implemented: scale을 말하지 않은 position의 scale id = `said ?? frame scale(읽을 수 있을 때) ?? own`.
  Refusal details: `{ code: "incompatible-resource", reason: "guide-conflict", use: "editXAxis" | "editYAxis" | "editLegend" | "editGrid" }`,
  `{ code: "incompatible-resource", reason: "incompatible-frame", use: "createAdjacentPlot" }`,
  `{ code: "ambiguous-resource", optionPath: "data", candidates: DatasetId[], use: <action> }`.
- Proposed (NOT IMPLEMENTED): cross-mark combined legend; 생략된 legend에 대한 info finding.

### Value coverage — Sharing a frame

- ✅ Covered: 11 plot kind의 순서 있는 쌍 전부(121쌍) × guides 유무: 그려지면 한 y scale, 첫 plot의 guide 유지, 모든 x
  scale에 axis; 거부되면 typed `incompatible-frame`과 실제로 그려지는 `createAdjacentPlot`. 생성-with-guides /
  생성 후 encode / encode 후 생성의 같은 legend, point → band 승격의 순서 무관, 명시적 guide 차이의 editor `use`,
  untargeted data 선택과 거부.
- Evidence: `test/unit/actions/charts/layered-plot-pairs.test.js`, `test/unit/actions/charts/facade-guide-reuse.test.js`,
  `test/unit/actions/canvas/layout-status.test.js`.

## Complete-case policy for statistical facades

`createStripPlot`, `createBeeswarmPlot`, `createRaincloudPlot`, `createDotPlot`,
`createLollipopPlot`, and `createDumbbellPlot` accept `missing: "skip" | "error"` (`"drop"` reads `"skip"`).
Omission skips: when a source row misses a role field the facade owns the same complete-case filters as
`"skip"`; with complete rows it owns none (`prepareFacadeMissingData`). `"error"` refuses the row. Strip/Beeswarm use the point owner's row policy,
including later appearance encodings. Raincloud and endpoint facades materialize
one complete-case source using their category, measure, and mapped appearance
roles; their statistical children share that population. The facade retains its
original source, so `editRaincloudPlot` and `editEndpointPlot` can change roles
without permanently discarding rows. Source revisions replay the owned filters;
removing the owner releases the filters after its dependent statistical data.
The policy does not waive KDE sample-size, packing, type, or finite-value rules.
Evidence: `test/unit/actions/charts/missing-facades.test.js`.

## `createDotPlot`

`createDotPlot({ id?, data?, coordinate?, category, value, color?, orientation?, summary?, point?, labels?, guides? })`는
raw categorical row를 기본으로 ordinary Point를 만든다. Horizontal이 기본이고 vertical을 명시할 수 있다.
`summary:"mean"|"median"|"sum"|"min"|"max"`만 category별 집계를 만든다. Label content 생략은 value field다.
`color: field | { field, fieldType?, scale? }`는 series다: summary를 category와 그 field로 묶어 category마다 값별 Point를
만들고 그 field로 색을 입힌다. `createLollipopPlot`도 같다. Category와 같은 field면 묶음은 그대로다.

### Formal values — `createDotPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `aggregate`, `summary`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createDotPlot(options: CreateDotPlotOptions): ChartProgram` (Full only).
- Required: nominal/ordinal category와 finite quantitative value를 가진 하나 이상의 row.
- Proposed (NOT IMPLEMENTED): implicit aggregation과 value 기반 category 정렬.

### Value coverage — `createDotPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: raw/explicit summary, series color, orientation, point/label, guides, Canvas/scale rematerialization과 invalid failure.
- Evidence: `test/unit/actions/charts/endpoint-facades.test.js`, `test/contracts/endpoint-facade-types.test.js`,
  `test/unit/actions/charts/appended-encodings.test.js`.

## `createLollipopPlot`

`createLollipopPlot({ id?, data?, coordinate?, category, value, color?, orientation?, summary?, baseline?, point?, stem?,
labels?, guides? })`는 같은 source grain과 quantitative scale에 Point와 Rule을 만든다. Baseline 기본은 0이고
finite nonzero와 signed value를 지원한다. Stable owner는 Point, stem id는 `${id}Stem`이다.

### Formal values — `createLollipopPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `aggregate`, `summary`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createLollipopPlot(options: CreateLollipopPlotOptions): ChartProgram` (Full only).
- Required: nominal/ordinal category와 finite quantitative value; baseline은 finite number다.
- Proposed (NOT IMPLEMENTED): waterfall 누적 baseline 의미와 implicit aggregation.

### Value coverage — `createLollipopPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: zero/nonzero baseline, signed values, horizontal/vertical, shared scale, style/label, remove/edit lifecycle.
- Evidence: `test/unit/actions/charts/endpoint-facades.test.js`, `test/contracts/endpoint-facade-types.test.js`.

## `createDumbbellPlot`

`createDumbbellPlot({ id?, data?, coordinate?, category, start, end, orientation?, summary?, startPoint?, endPoint?,
connector?, labels?, guides? })`는 start/end Point와 connector를 하나의 quantitative scale에 둔다. 역할은 값
크기와 독립이라 역전되거나 같아도 style과 label이 교환되지 않는다. Stable end owner는 `id`, 다른 child는
`${id}Start`와 `${id}Connector`다. Label endpoint 기본은 end이며 start/end/both를 지원한다.
서로 다른 두 value field가 한 scale을 공유하므로 기본 value-axis title은 생략한다. 명시적인
`guides.axes.<value channel>.title`은 그대로 적용하며 category-axis title과 나머지 axis component는 유지한다.

### Formal values — `createDumbbellPlot`

- Role words: [Role words](#role-words)의 `category`, `aggregate`, `summary`, `x`, `y`, `orientation`, `data`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createDumbbellPlot(options: CreateDumbbellPlotOptions): ChartProgram` (Full only).
- Required: nominal/ordinal category와 서로 다른 두 finite quantitative field; endpoint scale definition은 같아야 한다.
- Proposed (NOT IMPLEMENTED): 값 정렬에 따른 role 교환과 missing endpoint 보간.

### Value coverage — `createDumbbellPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: start>end/start=end, shared scale/grain, endpoint style/label, summary, ambiguous default value-axis
  title 생략과 explicit title, remove/edit와 immutable failure.
- Evidence: `test/unit/actions/charts/endpoint-facades.test.js`, `test/contracts/endpoint-facade-types.test.js`.

## Appended field encodings

Recorded plot에 덧붙인 appearance field encoding(`encodeColor`, `encodeStroke`, `encodeSize`, `encodeShape`,
`encodeOpacity`, `encodeStrokeWidth`, `encodeStrokeDash`, `encodeGroup`의 `{ field }`)은 그 plot의 생성 action에 같은
option을 준 것과 같은 요청이다. 규칙은 채널과 종류에 공통이고 `src/actions/charts/plots.js` 한 곳에 있다. top-level
요청에만 적용하며 action이 내부에서 부르는 encoder에는 적용하지 않는다.

- **Split.** Mark가 읽는 dataset에는 그 field가 없고 plot의 source에는 있을 때(dot·lollipop·box·density·ECDF·violin처럼
  mark 하나가 여러 row를 요약하는 plot) plot을 그 field를 series로 해서 다시 그린다: 종류표(`PLOT_KINDS[kind].split`)가
  주는 option으로 `editPlot`을 wrapped child로 호출하고, 그 option이 요청한 채널을 이미 묶지 않았으면 같은 encoder를
  이어서 호출한다. 표기: bar·line·point·dot·lollipop·histogram·strip·beeswarm·regression·box·violin `{ color }`,
  area·density `{ groupBy, color }`, ECDF `{ groupBy }`.
- **Series가 없는 종류**는 create·`editPlot`·`switchMark`·encoder가 하나의 판정(`seriesRefusal`, `src/actions/charts/plots.js`,
  `PLOT_KINDS[kind].seriesKind`)으로 거부한다. 범주마다 합계 하나를 그리는 pie, rose, radial bar는 범주가 아닌 field의 series를
  `reason: "series-not-kept"`, gradient·raincloud는 `reason: "no-series"`로 거부하며 둘 다 `field`, `channel: "color"`와
  실제로 실행해 성공한 호출만 `use`로 싣는다(`switchMark({ target, to: "bar" | "box", color })`). Pie 생성에서 `category` 없이
  준 `color`는 범주이고, 범주와 다른 `color`는 `createBarPlot`을 `use`로 거부한다. Series 단어의 `null`은 `false`와 같다.
  Heatmap은 `no-series`.
  다시 그리기가 실패하면 그 이유를 실은 `reason: "split-unavailable"`로 거부한다.
- **Unsplit.** Split으로 생긴 series를 `removeEncoding({ target, channel })`으로 지우면(종류표의 split option이 그
  채널 하나뿐이고, 그 field가 plot의 series이며, mark data가 source와 다를 때) plot을 그 option 없이
  `editPlot({ target, [channel]: undefined })`로 다시 그린다. 결과는 series 없이 새로 만든 plot과 같다. Mark가 source
  row를 그대로 읽는 plot의 encoding 제거는 기존 `removeEncoding` 그대로다.
- **어느 data에도 없는 field**는 `reason: "field-unavailable"`와 `candidates`(mark가 읽는 data의 열)로 거부한다. 이 오류는
  field reader(`src/grammar/scales/fields.js`)가 내며 encoder 종류와 무관하다.
- **Legend가 따라온다.** Field encoding 뒤에 그 layer의 legend가 추론 가능해졌고, (a) 이전에 legend로 설명할 appearance
  encoding이 하나도 없었거나 (b) 그 mark의 legend가 지금 화면에 있으면, plot record의 guide option으로 그 채널의 legend를
  만든다(`fulfillFacadeGuides`). `guides: false`나 `legend: false`로 만든 plot, `legend.channels`가 그 채널을 빼는 plot,
  author가 legend를 지운 plot에는 만들지 않는다. 모든 create facade는 `guides`를 생략하면 기본 guide를 그리므로
  (box, violin 포함) 이 규칙은 mark 종류와 무관하다. Suppressed channel은 기존 자동 추론 규칙대로 제외된다. 다른 plot의
  legend가 자리를 차지해 만들 수 없으면 encoding만 남긴다.
- 결과: `createBarPlot(...).encodeColor({ field })`는 `createBarPlot({ ..., color })`와 같은 그림이다(bar, line,
  histogram, dot, lollipop에서 SVG 동일성 검증).
- 범위 밖: point mark의 nominal color는 legend를 자동 추론하지 않는 기존 규칙(`hasInferableLegend`)을 그대로 따른다.
  그래서 scatter·dot·strip에 nominal color를 덧붙이면 legend는 생기지 않는다(`createScatterPlot({ color })`와 같다).
- Evidence: `test/unit/actions/charts/appended-encodings.test.js`.

## `editEndpointPlot`

`editEndpointPlot({ target?, data?, coordinate?, category?, value?, color?, start?, end?, orientation?, summary?, baseline?, … })`
은 endpoint plot 이름의 `editPlot`(`plotKindEditor`)이며 target의 create action(`createDotPlot`·`createLollipopPlot`·
`createDumbbellPlot`) 옵션(`id` 제외)을 받는다. 그 종류가 받지 않는 옵션은 `invalid-option`이다. target 종류에 맞는 semantic role만 받아(dot·lollipop의 `color`는 series이며 `false`로 없앤다) owned Point·Rule·label·summary data를 한 immutable action에서 교체한다.
target만 준 요청은 target을 확인한 뒤 차트를 그대로 반환한다(LIFECYCLE.md); 알 수 없는 target은 여전히 거부한다.
생성 때 저장한 appearance와 guide 정책은 유지한다.
생성 이후 삭제한 축은 role edit에서도 삭제 상태를 유지한다. 원래 constructor 옵션으로 되살리지 않는다.
명시적 tick sample 목록은 AXES의 "Stored values" 규칙을 따른다: 목록은 저장된 채 남고, 축이 다른 변수를 보이는
동안에는 축이 자기 표본을 보여 주며, 그 변수로 돌아오면 목록도 돌아온다. 글꼴, 회전, tick/line 스타일은 그대로 유지한다.
이 action은 요청을 검증하고 교체될 frame에 대해 admit한 뒤 `editPlot`과 같은 plot revision(`revisePlot`)을
자기 이름으로 수행한다(trace: children 없는 `editEndpointPlot` node 하나, 오류 메시지도 이 action 이름). 따라서 생성 이후의 결정(가이드 추가·삭제, 주석,
overlay, 강조, scale 설정)은 `editPlot`과 똑같이 넘어간다.
별도로 추가한 statistical reference는 source endpoint 역할, 스타일, label을 보존하며 원자료에서 다시 계산한다.
방향을 바꾸면 측정 축을 따라가고 새 구성요소보다 위에 다시 그려진다.
생성 이후 선언한 순서·모양·가이드·라벨·선택·filter는 "Authored state through owner rebuilds"를 따른다.

### Formal values — `editEndpointPlot`

- Implemented: `editEndpointPlot(options: EditEndpointPlotOptions): ChartProgram` (Full only).
- Required: target 또는 유일한 endpoint plot과 그 종류에서 유효한 변경 하나 이상.
- Proposed (NOT IMPLEMENTED): appearance를 복합 editor에 중복 노출하는 것.

### Value coverage — `editEndpointPlot`

- ✅ Covered: source/category/value/color/start/end/orientation/summary/baseline, owned cleanup, trace nesting과 atomic failure.
- Evidence: `test/unit/actions/charts/endpoint-facades.test.js`, `test/unit/actions/charts/endpoint-guide-edit.test.js`,
  `test/contracts/endpoint-facade-types.test.js`, `test/unit/actions/marks/statistical-source-owners.test.js`.

## `createIntervalPlot`

`createIntervalPlot({ id?, data?, coordinate?, x, y, xOffset?, yOffset?, groupBy?, color?, point?,
errorBar?, guides? })`. Default id는 `intervalPlot`, lifecycle은 Aggregate create-only다.

- X/y 역할과 통계·명시 interval vocabulary는 `createErrorBar`와 같다. String shorthand는 field만 전달하며
  vertical statistical interval을 기본으로 한다. Horizontal interval은 x에 center/extent/method/level 중 하나를
  명시해 방향을 결정한다.
- ErrorBar child id는 `${id}Interval`이다. Statistical mode의 Point는 child가 만든 immutable interval dataset과
  center output field를 사용하고 explicit mode는 원본 dataset의 center field를 사용한다. Point와 main rule은
  position/interval/offset coordinate와 scale id를 정확히 공유한다. Caller가 scale id를 생략하면 complete
  owner는 `${id}X`와 `${id}Y`를 사용해 앞서 만든 unrelated channel scale과 authoring order 충돌을 막는다.
- `groupBy:false`는 직렬화 뒤에도 명시적 ungrouped 요청으로 남는다. `color`는 center Point에만 적용하며
  통계 grouping을 추론하거나 바꾸지 않는다.
- `point`는 Point appearance와 constant radius, `errorBar`는 cap·stroke appearance를 기존 owner에 전달한다.
  Radius와 guides를 포함한 lower edit, scale/Canvas rematerialization은 ordinary child owner가 맡는다.
- Effects: `createErrorBar → createPointMark → shared position/offset encodings → color? → scoped guides`.
  별도 interval facade registry나 renderer primitive를 만들지 않는다.

### Formal values — `createIntervalPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `aggregate`, `summary`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createIntervalPlot(options: CreateIntervalPlotOptions): ChartProgram`.
- Required: x와 y. 정확히 한 channel은 statistical 또는 explicit quantitative interval이고 다른 channel은
  compatible position이다.
- Proposed (NOT IMPLEMENTED): bootstrap/random interval과 자동 horizontal 방향 추론.

### Value coverage — `createIntervalPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: statistical/explicit center, vertical/horizontal direction, categorical offset, same data/scale grain,
  owner-scoped default scale isolation, point/error appearance, group false, guides, invalid option과 immutable failure.
- Evidence: `test/unit/actions/charts/interval-regression-facades.test.js`,
  `test/contracts/interval-regression-facade-types.test.js`.

## `createRegressionPlot`

`createRegressionPlot({ id?, data?, coordinate?, x, y, color?, size?, shape?, point?, groupBy?, method?, degree?,
span?, confidenceMethod?, level?, confidence?, interval?, band?, line?, guides? })`. Default id는
`regressionPlot`, lifecycle은 Aggregate create-only다.

- X/y는 quantitative Scatter position이다. Point appearance와 color/size/shape는 `createScatterPlot`, model과
  band/line은 `createRegression`의 현재 vocabulary를 그대로 사용한다.
- `groupBy:false`는 inferred color/shape series를 끄는 명시적 ungrouped 요청이며 trace와 JSON에서 보존된다.
  `groupBy:true`는 생략과 같이 point의 series를 읽는다.
- Plot 기록은 point의 자리와 회귀를 맞추는 방법을 말한다. 이 plot의 회귀에 `editRegression`(또는 있는 회귀 위의
  `createRegression`)으로 준 fit option은 기록의 일부가 되어 기록이 언제나 지금의 회귀를 다시 만들고(model, band
  유무, `predict`), `x`/`y`/`data`는 회귀 자신의 source로 남아 기록에는 `sourceBinding`만 적힌다
  ([`editRegression`](STATISTICS.md#editregression)). Fixed 회귀는 `editPlot` 뒤에도 맞춘 field에 남고,
  `editPlot({ sourceBinding: "follow" })`는 point를 다시 읽게 한다. Quantitative가 아닌 position으로의 `editPlot`은
  `regression-not-kept`/`use: "removeRegression"`으로 거부한다. 다른 종류로의 `switchMark`는 그 종류의 plot만
  만들며 plot 요청이 맞춘 회귀는 binding과 무관하게 함께 사라진다
  ([`createRegression`](STATISTICS.md#createregression)의 Plot revision).
  Linear/polynomial/LOESS/exp의 method-specific option과 band 지원 경계는 regression owner가 검증한다.
- Facade는 Scatter를 guide 없이 먼저 만들고 regression derived data·band·line을 같은 position scale에 연결한
  뒤 scoped guides를 한 번 확보한다. Regression이 확장한 domain과 최종 guide가 같은 scale 결과를 소비한다.
- Effects: `createScatterPlot(guides:false) → createRegression → scoped guides`. Generated regression data/band/line
  id와 편집 lifecycle은 stable Point owner를 기준으로 기존 `editRegression`이 맡는다.

### Formal values — `createRegressionPlot`

- Role words: [Role words](#role-words)의 `value`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createRegressionPlot(options: CreateRegressionPlotOptions): ChartProgram`.
- Required: quantitative x와 y.
- Proposed (NOT IMPLEMENTED): 새 model family와 automatic model selection.

### Value coverage — `createRegressionPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest linear fit, explicit ungrouped serialization, confidence provenance, method-specific strict
  types, point/model hierarchy, default/disabled guides와 immutable failure.
- ✅ Covered: `groupBy: true`, 회귀 편집 뒤 기록과 binding의 일치(두 순서), 기록이 지금의 회귀를 다시 만듦,
  turn, nominal position `editPlot`의 `regression-not-kept`, 다른 종류로의 `switchMark`.
- Evidence: `test/unit/actions/charts/interval-regression-facades.test.js`,
  `test/contracts/interval-regression-facade-types.test.js`,
  `test/unit/actions/regression/regression-later-requests.test.js`와 기존 regression suite.

## `createPolarScatterPlot`

`createPolarScatterPlot({ id?, data?, coordinate?, theta, radius, color?, size?, shape?, point?, guides? })`.
Default id는 `polarScatterPlot`, lifecycle은 Aggregate create-only다.

- Theta와 radius는 각각 Polar angle과 radial position이다. Theta는 quantitative clockwise degrees,
  temporal 또는 nominal/ordinal이며 radius는 quantitative다. Explicit field type/unit/scale은 lower
  `encodeTheta`/`encodeR` 계약을 따른다.
- `point.radius`는 constant glyph radius, `size`는 glyph size encoding이다. 둘은 함께 쓸 수 없고 radial
  position scale과 독립이다.
- Effects: `createPointMark → encodeTheta → encodeR → encodePointRadius? → encodeColor? → encodeSize? →
  encodeShape? → scoped guide fulfillment`. Cartesian position/guide와 foreign coordinate를 거부한다.
- Editing은 position/appearance encoding, point/scale/Polar guide action이 소유한다. 별도 edit facade는 없다.

### Formal values — `createPolarScatterPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `color`, `theta`, `radius`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createPolarScatterPlot(options: CreatePolarScatterPlotOptions): ChartProgram`.
- Required: theta, radius.
- Proposed (NOT IMPLEMENTED): radian inference와 geographic projection.

### Value coverage — `createPolarScatterPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: lower semantic/graphic parity, position/glyph-size separation, coordinate/guide rejection,
  scale edit convergence, previous-program immutability와 strict declarations.
- Evidence: `test/unit/actions/charts/polar-facades.test.js`, `test/contracts/polar-facade-types.test.js`,
  `test/charts/polar-points/`.

## `createPolarLinePlot`

`createPolarLinePlot({ id?, data?, coordinate?, theta, radius, groupBy?, color?, strokeDash?, line?, guides? })`.
Default id는 `polarLinePlot`, lifecycle은 Aggregate create-only다.

- Theta/radius와 guide scope는 Polar Scatter와 같다. `groupBy`는 path identity이고 color/strokeDash는
  appearance다.
- `line.closed` omission은 false다. True만 seam을 마지막 점에서 첫 점으로 닫는다. Facade가 데이터의
  0/360 값만 보고 closure를 추론하지 않는다.
- Effects: `createLineMark → encodeTheta → encodeR → encodeGroup? → encodeColor? → encodeStrokeDash? →
  scoped guide fulfillment`. Style, scale, order와 guide는 lower owner가 편집한다.

### Formal values — `createPolarLinePlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `color`, `theta`, `radius`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createPolarLinePlot(options: CreatePolarLinePlotOptions): ChartProgram`.
- Required: theta, radius.
- Proposed (NOT IMPLEMENTED): automatic closure와 direction inference.

### Value coverage — `createPolarLinePlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: grouped open/closed commands, semantic roles, Polar guides, invalid mixed family와 immutable failure,
  strict positive/negative declarations.
- Evidence: `test/unit/actions/charts/polar-facades.test.js`, `test/contracts/polar-facade-types.test.js`,
  `test/charts/polar-line-radar/`.

## `createRadarPlot`

`createRadarPlot({ id?, data?, coordinate?, category, value, groupBy?, order?, color?, strokeDash?, line?,
guides? })` 또는 `createRadarPlot({ id?, data?, coordinate?, wide, groupBy?, order?, color?, strokeDash?,
line?, guides? })`. Default id는 `radarPlot`, lifecycle은 Aggregate create-only다.

- Long form은 nominal/ordinal category와 quantitative value를 요구한다. Wide form은 최소 두 개의 명시적
  field를 `createFoldData`로 펼치며 기본 output은 `${id}Dimension`/`${id}Value`, dataset id는
  `${id}FoldData`다. 기본 `wide.summary:false`에서는 원본 wide row가 둘 이상이면 `groupBy`를
  반드시 지정하고 각 그룹에 한 원본 행만 허용한다. 명시적인 `wide.summary:"mean"|"median"`은
  `createSummaryData`로 그룹당 한 프로필을 만든다. `groupBy` 생략 시 전체를 한 프로필로 집계한다.
  Color/strokeDash는 독립된 표시 역할이며 summary에 보존된다. 같은 series 안에서 표시 값이 달라
  중복 profile이 생기는 경우 거부한다.
- 모든 series는 같은 최소 두 category를 정확히 한 번씩 가져야 한다. `order`는 전체 category 또는 wide
  field를 빠짐·중복 없이 한 번씩 포함하며 theta scale domain이 된다. Missing dimension, duplicate
  series/category와 nonfinite value는 전체 facade를 거부한다.
- Value는 기본적으로 원래 단위를 유지한다. `wide.normalize:"minmax"`를 명시하면 summary 후
  `createNormalizedData`로 각 차원을 결과 프로필들에 걸쳐 [0,1]로 정규화한다. 상수 차원은 0,
  radius domain은 [0,1]이며 원래 값과 원본 데이터도 보존한다. 기본값 false이며 normalization,
  identifier, grouping, color를 자동 추론하지 않는다.
- Path는 항상 closed다. `line.closed:false`는 Radar 의미와 충돌하므로 거부하며 다른 line appearance는
  기존 owner가 처리한다.
- Effects: `createSummaryData? → createFoldData? → createNormalizedData? → createPolarLinePlot(closed:true)`. Polar child는 다시 line mark, categorical
  theta, quantitative radius, group/appearance와 scoped guides를 소유한다.

### Formal values — `createRadarPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `aggregate`, `summary`, `color`, `theta`, `radius`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createRadarPlot(options: CreateRadarPlotOptions): ChartProgram`.
- Required: long form의 category/value 또는 wide form의 `wide.fields` 중 정확히 하나.
- Proposed (NOT IMPLEMENTED): automatic per-dimension normalization과 inferred wide identifier.

### Value coverage — `createRadarPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: long/lower parity, explicit wide Fold parity와 provenance, stable order, closed paths, incomplete,
  duplicate/nonfinite/ambiguous input의 immutable failure와 strict declarations.
- ✅ Covered: Jobs primitive/public semantic·graphic·Canvas와 decoded PNG pixel parity.
- Evidence: `test/unit/actions/charts/radar-facade.test.js`, `test/contracts/radar-facade-types.test.js`,
  `test/charts/polar-line-radar/`, `examples/jobs-radar-chart/`.

## `editRadarPlot`

`editRadarPlot({ target?, wide: { fields?, summary?, normalize? }, … })`는 radar 이름의 `editPlot`(`plotKindEditor`)이며
`createRadarPlot` 옵션(`id` 제외)을 받는다. `wide`는 partial이다: 말하지 않은 fields·summary·normalize는 유지된다.
기존 wide Radar의 차원 목록과 순서를 원자적으로 갱신한다. Polar 축(theta·radius)의 직접 쓴 모양은 재생성 뒤에도
유지된다(`src/actions/guides/carry.js`). Target 생략은 current eligible mark, unique eligible mark 순서이며 ambiguity는 거부한다.
`wide.fields`는 서로 다른 수치형 원자료 필드 2개 이상이다. Long-form Radar와 non-Radar 대상,
누락/중복/비수치 필드, aliases 변경은 거부하며 이전 program/입력/trace는 변경되지 않는다.

- 기존 fold provenance의 source와 aliases를 보존하는 새 owned revision을 생성한다.
- 동일한 mark owner를 새 revision으로 rebind하고 theta domain/차원 순서를 함께 변경한다.
  자동 radius domain은 새 측정값으로 재계산하며 사용자가 명시한 domain은 보존한다.
- Group, color/stroke encodings, mark appearance, coordinate 및 guide 스타일을 보존한다.
  자동 theta ticks/labels/grid와 이전 전체 차원 목록은 새 차원으로 바뀐다. 명시적인 부분집합은
  남은 차원을 유지하고 모두 제거된 경우 새 차원 전체를 사용한다. Path는 closed로 유지한다.
- Top-level trace는 하나의 `editRadarPlot`이며 그 안에서 `editPlot`과 같은 revision(owner 제거 후 `createRadarPlot`)을
  수행한다.

### Formal values — `editRadarPlot`

- Implemented: `editRadarPlot(options: EditRadarPlotOptions): ChartProgram` (default entry point only).
- Required: 변경 하나 이상(빈 요청은 `nothing-stated`).
- Optional: `target?: string`, `wide.fields?: readonly [string, string, ...string[]]`, `wide.summary:false|"mean"|"median"`,
  `wide.normalize:false|"minmax"`, 그리고 `createRadarPlot`의 나머지 옵션.
  그 밖의 `wide.summary`는 `createRadarPlot`·`editRadarPlot`·`editPlot` 모두 `invalid-value`,
  `reason: "statistic-unsupported"`, `optionPath: "wide.summary"`, `candidates: [false, "mean", "median"]`, `use`(직접 부른
  action, `editPlot`을 거치면 `editPlot`)로 거부한다.
  Omitted summary/normalization preserve existing intent. Explicit normalization toggles reset the radius
  domain to [0,1] or automatic raw values; ordinary dimension edits preserve explicit domains.
- Owned source, aliases, summaries, fold and normalization revisions remain traceable. Obsolete unreferenced
  revisions are released leaf-first, keeping repeated edits bounded; consumers borrowing a dataset preserve it.
- Proposed (NOT IMPLEMENTED): long-form role changes.

### Value coverage — `editRadarPlot`

- ✅ Covered: dimension reorder/addition/two-axis reduction, direct final geometry parity, auto radius update,
  grouped closed paths, preserved color/opacity/line width/guide styling, immutable invalid inputs,
  trace and persistence replay, strict full-only declarations.
- Evidence: `test/unit/actions/charts/radar-edit.test.js`, `test/unit/actions/charts/radar-summary.test.js`, `test/contracts/radar-facade-types.test.js`.

## `createRugPlot`

`createRugPlot({ id?, data?, x, edge: "top" | "bottom", tick?, guides? })` 또는
`createRugPlot({ id?, data?, y, edge: "left" | "right", tick?, guides? })`. Default id는 `rugPlot`,
lifecycle은 Aggregate create-only다.

- 정확히 하나의 quantitative/temporal measure를 받는다. x measure는 top/bottom, y measure는 left/right
  edge만 허용한다.
- 반대 위치는 `[0, 1]` anchor scale의 constant datum이다. Bottom/left는 0, top/right는 1이며 source에
  dummy field나 hidden dataset을 만들지 않는다. `derivedBindings.plotAnchor`는 해당 축의
  정규화된 constant intent를 저장한다. 실제 datum과 fixed linear `[0,1]` scale을 검증하며,
  이 anchor는 독립 데이터 Y척도로 집계하지 않는다. 일반 position/conditional 재인코딩은 해당 축 intent를 제거한다.
- x measure Tick은 0도 세로선, y measure Tick은 90도 가로선이다. Tick 모양은 기존 Tick owner가 맡는다.
- 기본 guide는 measure axis 하나다. Constant anchor axis/grid와 legend는 허용하지 않는다. 격자는 요청할 때만
  그리며(`guides: { grid: {...} }`), 인자 없는 `createGuides()`도 rug에 격자를 더하지 않는다(생성 기본값과 같음).
  Measure는 quantitative/temporal continuous scale이므로 해당 grid의 explicit `bandPosition`은 center/boundary 모두 오류다.
- Effects: `createTickMark → measure position → constant position → anchor intent → encodeAngle → scoped guide fulfillment`.
  Scale, Canvas와 Tick appearance 편집은 기존 lower owner가 재물질화한다.

### Formal values — `createRugPlot`

- Role words: [Role words](#role-words)의 `value`, `x`, `y`, `orientation`, `data`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createRugPlot(options: CreateRugPlotOptions): ChartProgram`.
- Required: x/edge 또는 y/edge의 방향 호환 조합 하나.
- Proposed (NOT IMPLEMENTED): inferred edge와 stacked/mirrored rugs.

### Value coverage — `createRugPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: 양방향 edge와 Tick 방향, constant datum materialization, measure-only guide, invalid ambiguity와
  immutable failure, strict declarations.
- ✅ Covered: Cars Horsepower primitive/public graphic·Canvas parity와 dummy-field 부재.
- Evidence: `test/unit/actions/charts/rug-facade.test.js`, `test/contracts/rug-facade-types.test.js`,
  `test/charts/directional-tick-plot/`, `examples/directional-tick-plot/`.

## `createStripPlot`

`createStripPlot({ id?, data?, x, y?, color?, size?, shape?, point?, jitter?, guides? })`. Default id는
`stripPlot`, lifecycle은 Aggregate create-only다.

- x만 주면 x가 quantitative/temporal measure이고 y는 `[0, 1]` anchor scale의 center datum 0.5다.
  `derivedBindings.plotAnchor.y: 0.5`로 이 center intent를 기록하며 Rug와 같은 저장 검증과
  재인코딩 규칙을 따른다. x와 y를 함께 주면 정확히 하나는 measure, 다른 하나는 nominal/ordinal category여야 한다.
- `jitter` 생략/false는 off다. Category slot은 `maxOffset.band`, constant slot은 `maxOffset.pixels`만 받으며
  기존 `jitterPoints`에 `seed`와 `key`를 그대로 전달한다. Measure 좌표는 바꾸지 않는다.
- `point.radius`는 constant glyph radius이고 `size` encoding과 함께 쓸 수 없다. Color/size/shape는 기존
  appearance encoding owner를 쓴다.
- 기본 guide는 실제 position axis만 만들고 grid는 만들지 않는다(beeswarm도 같다). 인자 없는 `createGuides()`도
  격자를 더하지 않으며, 생성 때 격자를 요청한 plot에는 지운 격자를 되돌린다. Constant slot axis/grid를 거부하며
  legend는 color/size/shape가 명시된 경우에만 가능하다.
- Effects: `createPointMark → x position → y position|constant center with anchor intent → radius? → appearance? → jitter? →
  scoped guide fulfillment`. Scale, Canvas, filter, jitter 제거와 appearance 편집은 lower owner가 맡는다.

### Formal values — `createStripPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createStripPlot(options: CreateStripPlotOptions): ChartProgram`.
- Required: x measure 또는 category/measure x/y 조합.
- Proposed (NOT IMPLEMENTED): inferred category field와 automatic jitter magnitude.

### Value coverage — `createStripPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: 단일 measure, 양방향 category/measure, band/pixel jitter, appearance, 실제-axis-only guide,
  ambiguous role/unit/radius conflict의 immutable failure와 strict declarations.
- ✅ Covered: Cars/Gapminder keyed jitter primitive/public semantic·graphic·Canvas parity.
- Evidence: `test/unit/actions/charts/strip-facade.test.js`, `test/contracts/strip-facade-types.test.js`,
  `test/charts/point-jitter/`, `examples/point-jitter/`.

## `createBeeswarmPlot`

`createBeeswarmPlot({ id?, data?, coordinate?, x, y, color?, size?, shape?, point?, packing?, guides? })`.
Default id는 `beeswarmPlot`, lifecycle은 Aggregate create-only다.

- x/y 중 정확히 하나는 quantitative/temporal measure이고 다른 하나는 nominal/ordinal category다.
  생략한 scale ID는 `${id}X`와 `${id}Y`로 격리하며 명시한 ID는 보존한다.
- `packing`은 false로 끌 수 있으며 기본은 `packPoints`의 category-slot policy다. `maxOffset`, `padding`,
  `key`, `overflow`만 전달할 수 있고 target/channel은 facade가 실제 역할에서 결정한다.
- Point appearance, color/size/shape와 Cartesian guides는 Strip과 같은 lower owner를 재사용한다.
- Effects: `createStripPlot → packPoints?`. Facade는 derived row나 별도 composite config를 만들지 않는다.
  이후 scale/Canvas/data/point style/packing 제거는 lower action이 담당한다.

### Formal values — `createBeeswarmPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createBeeswarmPlot(options: CreateBeeswarmPlotOptions): ChartProgram`.
- Required: role-safe x/y pair. Full entry 전용이다.
- Proposed (NOT IMPLEMENTED): implicit domain expansion, outlier removal과 arbitrary 2D graph layout.

### Value coverage — `createBeeswarmPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: vertical/horizontal, multiple categories, default/explicit scale IDs, packing opt-out, appearance와 guides.
- ✅ Covered: lower-chain semantic/graphic equivalence, trace hierarchy, independent overlap/measure oracle와 PNG parity.
- ✅ Covered: runtime/type errors, Full-only surface와 immutable failure.
- Evidence: `test/unit/actions/charts/beeswarm-facade.test.js`, `test/contracts/beeswarm-types.test.js`,
  `test/charts/beeswarm-plot/`, and `examples/beeswarm-plot/`.

## `createRaincloudPlot`

`createRaincloudPlot({ id?, data?, coordinate?, category, value, orientation?, side?, density?, summary?, points?, color?, guides? })`.
Default id는 `raincloudPlot`; lifecycle은 stable mutable composite다.

- `category`와 `value`는 한 canonical source에서 각각 nominal/ordinal과 quantitative 역할을 가져야 한다.
  기본 orientation은 vertical, `side`는 `before`다. Stable role scales는 `${id}Category`, `${id}Value`,
  children은 `${id}Cloud`, `${id}Summary`, `${id}Points`다.
- `density` default는 enabled half Violin이다. KDE/width/area options는 기존 Violin owner에 전달하고 semantic
  before/after를 vertical left/right 또는 horizontal top/bottom placement로 변환한다.
- `summary` default는 `{ type: "box" }`; `type:"interval"`은 center/extent/method/level과 point/errorBar를 기존
  Interval owner에 전달한다. `points` default는 Beeswarm이고 `type:"strip"`은 keyed band jitter를 지원한다.
- Summary와 Points는 Cloud 반대편 category half에 band-relative 0.22 offset을 저장한다. Point spread default는
  0.12 band, Box width default는 0.24 band다. Bar/Rule/Point rematerializer가 이 offset을 적용하므로 Canvas,
  scale과 child style 변경에도 누적 없이 다시 계산된다.
- Density/Summary/Points는 각각 false로 끌 수 있으나 모두 false일 수 없다. `color`는 category field 또는 `{value: NonEmptyString}`을 받는다. Field color는
  active child가 같은 categorical color scale을 공유하고 fixed color는 모든 enabled child의 fill을 갱신한다. Guide는 한 active child를 owner로 한 번만 만든다.
- Effects: `createViolinPlot? → createBoxPlot|createIntervalPlot? → createStripPlot|createBeeswarmPlot? → scoped
  guides`. First active child가 parent config와 active child closure를 소유한다. Parent 제거는 모든 children과
  unreferenced KDE/summary data를 함께 제거하며 owned child 직접 제거는 거부한다.

### Formal values — `createRaincloudPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `summary`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createRaincloudPlot(options: CreateRaincloudPlotOptions): ChartProgram`.
- Required: category, value와 한 개 이상의 enabled component. Full entry 전용이다.
- Proposed (NOT IMPLEMENTED): arbitrary child graph, automatic outlier removal와 implicit population normalization.

### Value coverage — `createRaincloudPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: vertical/horizontal, before/after, Box/Interval, Strip/Beeswarm, every nonempty component subset,
  color/guide owner, shared source/scales와 stable child IDs.
- ✅ Covered: band-relative geometry, Canvas/style replay, lower hierarchy, parent closure removal와 atomic errors.
- Evidence: `test/unit/actions/charts/raincloud-facade.test.js`, `test/contracts/raincloud-types.test.js`,
  `test/charts/raincloud-plot/`, and `examples/raincloud-plot/`.

## `editRaincloudPlot`

`editRaincloudPlot({ target?, data?, coordinate?, category?, value?, orientation?, side?, density?, summary?, points?, color?, guides?, missing? })`
— `createRaincloudPlot`의 option 중 `id`를 뺀 전부.

- Parent id 또는 current/unique owner로 stable Raincloud을 찾는다. target만 준 요청은 target을 확인한 뒤 차트를 그대로 반환한다(LIFECYCLE.md); 알 수 없는 target은 여전히 거부한다. Omitted role/component는 보존하고 object는 같은
  type의 partial patch, 다른 explicit type은 replacement, false는 component 또는 color 제거다.
- Source/category/value/orientation/side 변경은 existing parent closure를 immutable candidate에서 제거한 뒤 같은
  parent와 child IDs로 전체 recipe를 다시 만든다. 어떤 child validation이라도 실패하면 caller, 이전 program,
  trace와 derived data는 바뀌지 않는다.
- 요청 전체를 교체 후 frame에 대해 먼저 검증한 다음, `editPlot`과 같은 plot revision(`revisePlot`)을 자기 이름으로
  수행한다. 따라서 생성 뒤의 결정(지운 격자·범례, 고친 scale domain, 직접 쓴 축 제목, 통계 reference, 범주 순서,
  mark 모양)은 `editPlot`과 같은 규칙으로 넘어간다. Trace는 children 없는 `editRaincloudPlot` node 하나다(`editPlot`의 Trace 항목).
- 기존 component에 연결된 statistical reference와 label은 ID, 통계 정의, 외형을 보존하고 revised source에서
  재계산한다. Orientation 변경 시 measure axis를 따라가고 원래 component를 끄면 남은 parent owner를 source로
  사용한다. Reference와 label은 재생성된 component 위에 그린다.
- Parent data revision과 명시적 facade ID를 target으로 한 `filterMarks`가 KDE/summary/packing population을 함께 바꾼다.
  Parent filter는 field/item selector를 raw observations에 적용하며 replace/compose/remove와 grouped rank를 지원한다.
  Rebuild 후에도 source/selector ownership을 유지하고(소유자 의도 기록의 filter로 넘어간다: `editPlot`,
  `editRaincloudPlot`, `encodeColor`, 방향 전환) explicit data revision은 이전 filter ownership을 제거한다.
  Parent source에는 enabled statistics의 nonempty input 요구가 적용된다. Named-child empty filter는 기존대로 지원한다.
- `encodeColor({target: facadeId, ...})`는 `editRaincloudPlot`을 통해 parent color를 갱신한다. Category 변경 시 color가 생략되고 기존 color가 category role을 따라가면 새 category field로 함께 갱신한다. Fixed color 또는 명시적 color 요청은 덮어쓰지 않는다. `filterMarks` 같은 child display filter는
  해당 child의 derived display data만 바꾸며 sibling population을 다시 계산하지 않는다. Appearance는 각 lower
  mark editor가 소유한다.

### Formal values — `editRaincloudPlot`

- Implemented: `editRaincloudPlot(options: EditRaincloudPlotOptions): ChartProgram`.
- Required: target은 생략 가능하지만 최소 한 revision option이 필요하다.
- Proposed (NOT IMPLEMENTED): child topology를 parent config 밖에서 임의 재배선하는 편집.

### Value coverage — `editRaincloudPlot`

- ✅ Covered: source/role/orientation/side와 component type/enablement atomic revision, stable IDs, stale derived-data
  release, lower style retention boundary와 invalid target/options rollback.
- ✅ Covered: categorical palette replacement reuses the owner scale across enabled component variants, preserves explicit shared legends, supports fixed-to-field restoration, and rejects invalid palettes atomically.
- ✅ Covered: 공용 revision 경유 — 지운 격자와 고친 scale domain의 유지 (`test/unit/actions/charts/plot-handover.test.js`).
- ✅ Covered: parent filter가 모든 plot 편집을 거쳐 유지되고 다른 종류로의 전환은 typed 거부, `guides` 수정이 같은 생성
  요청과 같다 (`test/unit/actions/charts/plot-edits-keep-decisions.test.js`).
- Evidence: `test/unit/actions/charts/raincloud-facade.test.js`, `test/unit/actions/charts/raincloud-owner-operations.test.js`, `test/contracts/raincloud-types.test.js`.

## `createRosePlot`

`createRosePlot({ id?, data?, coordinate?, category, value?, aggregate?, radiusScale?, color?, arc?, guides? })`.
Default id는 `rosePlot`. Full 전용 Aggregate create-only이며 구멍을 제외한 sector 면적를 category count/sum에 비례시킨다.

- Category는 PieCategory, color는 PieColor를 재사용한다. Category는 필수이며 숫자도 nominal shorthand다. Color는 기본 category이고 false로 생략한다. Color와 arc.fill을 함께 쓰면 오류다.
- Value 없음은 count. Value field가 있으면 aggregate 생략 시 sum을 추론하며 명시한 count와는 충돌한다. Category별로 합치고 원본 행과 selection membership을 보존한다. 별도 derived dataset이나 façade recipe를 저장하지 않는다.
- `radiusScale`은 MeasuredRadiusScaleOptions: id, linear type, domain:auto|[0,U], range:auto|[r0,R], zero:true, nice:false, reverse:false, clamp. 모든 aggregate<=U이며 0<=r0<R, 실제 Canvas에 들어가야 한다.
- Arc appearance는 Pie와 같되 padAngle은 0만 지원한다. innerRadius는 [0,1) 비율 또는 고정 px 요청이며 auto range를 조정한다. Explicit range는 hole을 정하며 명시한 innerRadius와 일치해야 한다.
- Zero category는 domain/legend에 남고 sector만 생략한다. Empty/all-zero/negative/nonfinite/overflow/unrepresentable-positive thickness와 범주 내 여러 색은 오류다.
- Guides 기본은 categorical theta axis, 실제 count/sum 단위 radial axis, 적용 가능한 Polar grids와 color legend다. False는 이번 생성을 생략한다. axes는 theta/radius와 Polar coordinate만, grid는 theta/radial만, legend는 categorical PieLegendOptions만 받는다.
- 기존 same-scale/same-coordinate guide는 명시된 appearance가 같으면 재사용한다. 생략된 style은 보존하며 빠진 component는 기존 wrapped creation action으로 채운다. Foreign resource, 다른 명시적 appearance, 기존 title의 false 제거 요청은 오류다. 다른 layer의 guide를 overwrite하지 않는다.
- Child hierarchy: createArcMark → encodeTheta → encodeR(mapping:"area",aggregate) → encodeColor? → scoped guide fulfillment. Mapping은 scale.radialMapping, aggregate는 radius encoding 한 곳에 저장한다.
- Editing은 encodeR, editArcMark, editScale, orderCategories, legend/guide actions가 소유한다. 별도 edit facade는 없다. 같은 id 재생성, unknown keys, Cartesian/weighted theta, incompatible shared scale은 immutable 오류다.

### Formal values — `createRosePlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `aggregate`, `summary`, `color`, `theta`, `radius`, `data`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createRosePlot(options: CreateRosePlotOptions): ChartProgram`.
- Required: category. Value/aggregate는 count-without-value 또는 sum-with-value의 배타 union이다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createRosePlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest count, sum/zero/source membership, defaults, invalid options/data/geometry, scalar color, no guides, reuse/foreign guides, lower edits/resize and immutable failures.
- ✅ Covered: disk/hole 및 linked theta-legend order의 primitive/public semantic·graphic·Canvas parity와 independent literal geometry.
- Evidence: `test/unit/actions/charts/radial-plots.test.js`, `test/charts/radial-sectors/`, `test/contracts/radial-chart-types.test.js`, `examples/radial-sectors/program.js`.

## `createRadialBarPlot`

`createRadialBarPlot({ id?, data?, coordinate?, category, value?, aggregate?, radiusScale?, color?, arc?, guides? })`.
Default id는 `radialBarPlot`. Full 전용 Aggregate create-only이며 구멍부터 바깥쪽까지 잰 반지름 길이를 category count/sum에 비례시킨다.

- Category는 PieCategory, color는 PieColor를 재사용한다. Category는 필수이며 숫자도 nominal shorthand다. Color는 기본 category이고 false로 생략한다. Color와 arc.fill을 함께 쓰면 오류다.
- Value 없음은 count. Value field가 있으면 aggregate 생략 시 sum을 추론하며 명시한 count와는 충돌한다. Category별로 합치고 원본 행과 selection membership을 보존한다. 별도 derived dataset이나 façade recipe를 저장하지 않는다.
- `radiusScale`은 MeasuredRadiusScaleOptions: id, linear type, domain:auto|[0,U], range:auto|[r0,R], zero:true, nice:false, reverse:false, clamp. 모든 aggregate<=U이며 0<=r0<R, 실제 Canvas에 들어가야 한다.
- Arc appearance는 Pie와 같되 padAngle은 0만 지원한다. innerRadius는 [0,1) 비율 또는 고정 px 요청이며 auto range를 조정한다. Explicit range는 hole을 정하며 명시한 innerRadius와 일치해야 한다.
- Zero category는 domain/legend에 남고 sector만 생략한다. Empty/all-zero/negative/nonfinite/overflow/unrepresentable-positive thickness와 범주 내 여러 색은 오류다.
- Guides 기본은 categorical theta axis, 실제 count/sum 단위 radial axis, 적용 가능한 Polar grids와 color legend다. False는 이번 생성을 생략한다. axes는 theta/radius와 Polar coordinate만, grid는 theta/radial만, legend는 categorical PieLegendOptions만 받는다.
- 기존 same-scale/same-coordinate guide는 명시된 appearance가 같으면 재사용한다. 생략된 style은 보존하며 빠진 component는 기존 wrapped creation action으로 채운다. Foreign resource, 다른 명시적 appearance, 기존 title의 false 제거 요청은 오류다. 다른 layer의 guide를 overwrite하지 않는다.
- Child hierarchy: createArcMark → encodeTheta → encodeR(mapping:"radius-length",aggregate) → encodeColor? → scoped guide fulfillment. Mapping은 scale.radialMapping, aggregate는 radius encoding 한 곳에 저장한다.
- Editing은 encodeR, editArcMark, editScale, orderCategories, legend/guide actions가 소유한다. 별도 edit facade는 없다. 같은 id 재생성, unknown keys, Cartesian/weighted theta, incompatible shared scale은 immutable 오류다.

### Formal values — `createRadialBarPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `aggregate`, `summary`, `color`, `theta`, `radius`, `data`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createRadialBarPlot(options: CreateRadialBarPlotOptions): ChartProgram`.
- Required: category. Value/aggregate는 count-without-value 또는 sum-with-value의 배타 union이다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createRadialBarPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest count, sum/zero/source membership, defaults, invalid options/data/geometry, scalar color, no guides, reuse/foreign guides, lower edits/resize and immutable failures.
- ✅ Covered: disk/hole 및 linked theta-legend order의 primitive/public semantic·graphic·Canvas parity와 independent literal geometry.
- Evidence: `test/unit/actions/charts/radial-plots.test.js`, `test/charts/radial-sectors/`, `test/contracts/radial-chart-types.test.js`, `examples/radial-sectors/program.js`.

## `createPiePlot`

`createPiePlot({ id?, data?, coordinate?, category, value?, aggregate?, color?, radius?, arc?, guides? })`.
Default id는 `piePlot`, lifecycle은 Aggregate create-only다.

- Category: field string 또는 `{ field, fieldType?: "nominal" | "ordinal", scale? }`. 숫자 shorthand도 nominal이다.
  Scale은 `{id?, type?:"band", domain?, range?, reverse?}`만 지원한다. Explicit domain은 모든 source category를 포함한다.
- Aggregate: value 없음은 count. Value field를 주면 생략한 aggregate는 `"sum"`으로 추론한다. Sum-without-value와 count+value는 오류다.
  Sum은 중복 category의 nonnegative finite weights를 합친다. Invalid weight와 all-zero denominator는 오류다.
- Color: 생략은 category, false는 field color 생략, field string 또는 `{field, fieldType?:nominal|ordinal, scale?, palette?}`.
  다른 field는 각 final slice 안에서 유일해야 한다. Scalar `arc.fill`과 함께 쓰면 오류다.
- Arc: `{innerRadius?, padAngle?, fill?, opacity?, stroke?, strokeWidth?}`. InnerRadius는 availableRadius의 [0,1) 비율 또는 `{unit:"px",value}`의 고정 픽셀 값이다. 픽셀 값은 유한한 음이 아닌 수이며 outer radius보다 작아야 한다.
  padAngle은 nonnegative degrees, opacity는 [0,1]. Stroke는 create에서 string만 지원한다.
  기본은 innerRadius 0, padAngle 0, opacity 1, white stroke width 1. Optional undefined는 생략과 같다.
- Guides: `{axes?:false, grid?:false, legend?:false|PieLegendOptions}` 또는 false.
  Categorical color legend만 생성한다. Count/gradient legend와 color 외 channels는 거부한다.
  Color가 없는데 legend를 요청하면 오류다. Zero-total category의 sector는 생략하지만 color-domain legend에는 남을 수 있다.
- Radius: field string or `{field?, aggregate?:"sum"|"count", scale?}` delegates to encodeR.
  Count excludes field; sum requires it; omitted aggregation requires one consistent value per category.
  A newly created non-log radius scale defaults to zero:true unless overridden. Existing scales retain policy.
  Outer radius must exceed innerRadius for every positive-angle sector; explicit ranges remain pixel values.
- Effects: `createArcMark → encodeTheta → encodeR? → encodeColor? → guide fulfillment`의 wrapped child trace다.
  Semantic은 raw source binding과 theta/category/aggregate/weight/color/scale/coordinate, graphic은 concrete sector paths다.
  별도 slice-share cache나 derived aggregate dataset을 생성하지 않는다.
- Editing: `editArcMark`, `encodeTheta`, `encodeColor`, `removeEncoding`, scale·legend editor가 소유한다.
  Count/sum reassignment, Canvas resize와 supported sector selection은 같은 lower 경로로 동작한다.
- Donut은 `arc.innerRadius`로 작성한다. `createDonutPlot` alias는 없다. Labels와 새 theta-order API는 이 계약에 포함하지 않는다.

### Formal values — `createPiePlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `aggregate`, `summary`, `color`, `theta`, `radius`, `data`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createPiePlot(options: CreatePiePlotOptions): ChartProgram`.
- Required: category. Value를 지정하면 aggregate sum이 필수다. 알려지지 않은 key, 잘못된 역할/weight/style,
  이미 존재하는 mark id와 foreign guide/coordinate/scale 충돌은 오류다.
- Proposed (NOT IMPLEMENTED): No proposal in this action contract. Labels와 별도 ordering action은 future capability다.

### Value coverage — `createPiePlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest count, explicit sum, numeric categories, 0/invalid weights, donut geometry, scalar color opt-out,
  wrong roles/options/styles/guides, guide reuse/conflicts, prior program/caller immutability, lower edits/resize.
- ✅ Covered: 세 canonical public/primitive의 semanticSpec·graphicSpec·draw order·Canvas calls·decoded PNG pixels.
- Evidence: `test/unit/actions/charts/pie-plot.test.js`, `test/charts/pie-plot/{primitive,public}.test.js`,
  `test/charts/pie-plot/{png,vector}.render.js`, `examples/pie-plot/program.js`, `scripts/package-consumer.js`.

## `createDensityPlot`

`createDensityPlot({ id?, data?, coordinate?, field, groupBy?, bandwidth?, extent?, steps?, kernel?, normalization?, weight?, as?, densityChannel?, valueScale?, densityScale?, xScale?, yScale?, color?, area?, guides? })`. `xScale`/`yScale`는 다른 plot과 같은 단어로 `densityChannel`에 따라 `valueScale`/`densityScale`로 읽히며 둘을 함께 쓰면 `option-renamed`다. `editDensity`에서 density 축 scale은 `unsupported-request`(`use: edit<Ch>Scale`)다.
Default id는 `densityPlot`, lifecycle은 Aggregate create-only다.

- Field는 필수 quantitative source field다. GroupBy 생략/false는 ungrouped, string은 explicit group이다.
  `groupBy`를 생략하고 field color만 주면 그 field가 group이다([path series from color](#path-series-from-color)).
  새 Area에 resolved data를 명시하며 다른 mark의 group/position을 상속하지 않는다.
- 기존 kernel vocabulary, gaussian default, bandwidth/extent auto, steps 100, unit normalization을 유지한다.
  유효 numeric rows만 사용한다. Constant/singleton은 explicit positive bandwidth와 increasing extent로 작성한다.
  As는 distinct output field pair다. Derived snapshot은 group(있을 때), value와 density만 유지한다.
- `weight`는 `StatisticalWeight`이고 lower density transform에 그대로 저장한다. Weighted unit/count,
  positive-row extent와 auto-bandwidth semantics는 `createDensityData`가 소유한다.
- DensityChannel y는 x=value/y=density, x는 x=density/y=value다. Baseline만 지원하고 category placement는 Violin owner다.
  Value/density scale는 기존 quantitative position vocabulary며 density는 zero를 포함해야 한다.
- Color는 생략하면 없음. String/object field를 지정하면 groupBy와 같아야 하며 fieldType nominal/ordinal,
  categorical scale/palette와 overlay layout만 지원한다. Raw metadata join·stack/center·auto group color는 없다.
- Area는 fill/opacity/stroke/strokeWidth/curve다. 기본 opacity .2. Explicit field color와 scalar fill은 충돌한다.
  StrokeWidth는 stroke가 필요하며 create stroke:false는 미지원이다. Optional undefined는 생략과 같다.
- Guides는 Cartesian axes, horizontal/vertical grid, categorical color legend만 지원한다.
  Value/density 양쪽 scale은 continuous이므로 두 grid 모두 explicit `bandPosition`을 허용하지 않는다.
  두 orientation의 자동 grid는 현행 y축 기준 horizontal이다. Explicit color가 없는데 legend를 요구하면 오류다.
- Effects: `createAreaMark → encodeDensity → encodeColor? → guide fulfillment`의 실제 wrapped trace다.
  KDE·derived revision·area closure는 lower owner가 수행한다. Source/statistical provenance는 dataset,
  final position/group/color/coordinate는 semantic layer, concrete closed paths는 graphicSpec에 저장한다.
- Editing: `editDensity`, `editAreaMark`, scale/guide editors와 현재 selection/resize를 그대로 사용한다.
  `editDensity({ densityChannel, valueScale })`은 baseline density orientation과 value scale을 교체한다.
  Color/selection과 충돌하는 group/source revision은 immutable failure다.

### Formal values — `createDensityPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createDensityPlot(options: CreateDensityPlotOptions): ChartProgram`.
- Required: field. Unknown key, invalid statistical/scale/appearance option, conflicting source/group/color/guide는 오류다.
- Proposed (NOT IMPLEMENTED): No proposal in this action contract. Metadata joins and new orientation editing are separate capabilities.

### Value coverage — `createDensityPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest defaults, explicit group/no-color/opt-out, invalid/missing rows, singleton, custom output names,
  role/option/style/guide errors, shared guides, optional undefined, selected profile membership, immutable failures.
- ✅ Covered: weighted density facade forwarding and provenance.
- ✅ Covered: three public/primitive semantic/graphic/order/Canvas pairs and lower statistics/style/scale/resize revisions.
- Evidence: `test/unit/actions/charts/density-plot.test.js`, `test/charts/density-plot/{primitive,public}.test.js`,
  `test/charts/density-plot/{png,vector}.render.js`, `examples/density-plot/program.js`, `scripts/package-consumer.js`.

## `createHorizonPlot`

`createHorizonPlot({ id?, data?, coordinate?, x, y, groupBy?, bands?, baseline?, extent?, resolve?, missing?, overflow?, palette?, area?, guides? })`.
Default id는 `horizonPlot`, lifecycle은 Aggregate create-only다.

- X/y는 필수 field string 또는 HorizonXEncoding/HorizonYEncoding이다. X는 quantitative/temporal,
  temporalUnit은 temporal x에만 지원한다. Y는 quantitative, folded linear scale [0,1]만 지원한다.
- 기존 bands 3, baseline 0, extent auto, shared resolution, missing break, overflow clip,
  positive blues/negative reds palette를 유지한다. GroupBy 생략/false는 ungrouped, string은 explicit group이다.
  여러 group은 하나의 coordinate에 overlay하며 facade가 small multiples를 만들지 않는다.
- Explicit coordinate는 기존 `createCoordinate` child로 연결한다. Lower encodeHorizon의 옵션은 늘리지 않는다.
- Area는 opacity/stroke/strokeWidth/curve만. Palette가 internal band color를 소유하므로 fill/generic color는 오류다.
  기본 opacity 1이며 explicit opacity는 encodeHorizon 뒤 editAreaMark로 적용한다. Optional undefined는 생략과 같다.
- Guides는 original x axis와 vertical grid만 확보한다. Axes.y, grid.horizontal, legend는 false만 받는다.
  Original x는 quantitative/temporal continuous scale이므로 vertical grid의 explicit `bandPosition`은 오류다.
  Lower createYAxis/createLegend를 명시적으로 호출하는 경로는 유지하지만 folded amplitude와 internal band key를
  원본 측정값의 y축·legend라고 추론하지 않는다.
- All-baseline data는 original x domain과 resolved extent 0을 가진 정당한 empty path collection이다.
  한 점뿐인 area series는 Area의 고립 표본 규칙을 따라 그리지 않는다(domain에는 남는다).
  Missing/duplicate x·invalid palette/statistical/scale options는 lower owner의 검증을 따른다.
- Effects: `createAreaMark → createCoordinate? → encodeHorizon → editAreaMark? → x guide fulfillment`.
  Source fields/units와 signed-fold provenance는 dataset, final x/y/y2/group/color는 ordinary layer encoding,
  concrete closed paths는 graphicSpec이 소유한다. 새 계산·상태·renderer 분기는 없다.
- Editing: `editHorizon`, `editAreaMark`, x scale/guide editor, selection/resize를 사용한다.
  Selection은 derived final band membership을 따르며 raw amplitude field를 보존한다고 약속하지 않는다.
  Shared x guide는 derived field 이름이 아니라 original x title로 호환성을 검증한다.
- Statistical reference의 boundData는 quantitative X에서 원본 관측치를 사용한다. 접힌 Y나 temporal X의 수치 통계는
  지원하지 않는다. 원본 진폭의 평균을 접힌 좌표에 그리는 대신 명시적인 오류를 반환한다.

### Formal values — `createHorizonPlot`

- Role words: [Role words](#role-words)의 `value`, `x`, `y`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createHorizonPlot(options: CreateHorizonPlotOptions): ChartProgram`.
- Required: x, y. Unknown keys, unsupported roles/styles/guides, missing fields and conflicting resources fail immutably.
- Proposed (NOT IMPLEMENTED): No proposal in this action contract. Original-amplitude guides and small multiples are separate capabilities.

### Value coverage — `createHorizonPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest signed defaults, temporal input units, nonzero baseline, zero extent, explicit coordinate/opacity,
  missing/overflow policy, guide reuse/conflict, role/option errors, derived selection, source/caller immutability.
- ✅ Covered: three public/primitive semantic/graphic/order/Canvas pairs and lower band/style/scale/resize revisions.
- Evidence: `test/unit/actions/charts/horizon-plot.test.js`, `test/charts/horizon-plot/{primitive,public}.test.js`,
  `test/charts/horizon-plot/{png,vector}.render.js`, `examples/horizon-plot/program.js`, `scripts/package-consumer.js`.

## `createAreaPlot`

- Implemented: `createAreaPlot(options: CreateAreaPlotOptions): ChartProgram`; full only, Aggregate create-only.
- Required x/y. ValueChannel defaults to y; the opposite field is quantitative or temporal. Independent options are
  field/fieldType/temporalUnit/scale. Measurement is a field string, `{field,scale?}`, or `{lower,upper,scale?}`.
  Bounds are field strings or finite `{datum}`; at least one field is required. Simple baseline defaults to 0.
  Explicit range and baseline conflict. Crossing endpoints retain their roles without sorting or swapping.
- Optional id defaults to areaPlot; data/coordinate follow the shared facade resolver. GroupBy is an explicit
  nominal field or unique nonempty tuple. Color is optional nominal/ordinal field appearance, constant within each
  series; it does not infer a group. Area accepts FillPaint fill/opacity/stroke/strokeWidth/curve; opacity defaults to .2. Existing structured linear gradients use each concrete area path bounds and are forwarded unchanged.
  Explicit fill conflicts with field color. Unknown keys, nested target/coordinate, aggregate/bin/stack are errors.
- Layout defaults to overlay; stack/fill/diverging require one field and baseline 0 on an aligned unique group grid.
  Center additionally requires vertical nonnegative values. Missing defaults to error; break accepts null/undefined
  measure endpoints and emits segments of at least two valid samples. Stacked series break together at each gap.
- Wrapped children: createAreaMark → encodeGroup? → canonical layout semantic assignment → independent position → range endpoint owners → layoutSeries
  → encodeColor? → scoped guides. No derived source column, chart recipe, geometry cache or renderer policy is added.
- Semantic effects: mark.missing, field/datum endpoints, encoding.group and layer.layout.mode. Graphic effects:
  closed concrete paths; endpoint/layout values drive scales, guides and source-owned selection. Guides false skips
  this facade's creation; omitted guides secure compatible Cartesian axes/grid and optional categorical color legend.
- Wiggle requires vertical quantitative/temporal x, aligned nonnegative y with one zero datum endpoint, and the shared layoutSeries baseline policy. Its value scale uses `NonPointZeroSupportingPositionScaleOptions`; logarithmic value scales are rejected.
- Creation preflights the final group, layout, endpoint pair, shared scale domain and frame before its first child.
  Compatible Area owners with the same stack/fill/center/wiggle policy may share a value scale during creation.
  Conflicting policies, invalid aligned grids and out-of-domain centered bounds reject before creating a mark.
  The canonical layer.layout is initialized before position children; no pending intent or second stored policy exists.
- Editing uses encodeX/YRange, encodeX2/Y2, encodeGroup, layoutSeries, editAreaMark and existing scale/guide/data editors.
  Log baselines must be valid for the final pair. Invalid input/resource/grain/style/guide transitions preserve the
  complete previous program, action trace and caller-owned input.

### Formal values — `createAreaPlot`

- Role words: [Role words](#role-words)의 `category`, `value`, `aggregate`, `summary`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: required x/y; valueChannel x|y; layout overlay|stack|fill|diverging|center|wiggle; missing error|break.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createAreaPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: shortest/lower equivalence, signed/log/ribbon/stack/fill/diverging/center/wiggle/break, invalid roles/options,
  immutable edits, exact semantic/graphic/order/Canvas and decoded PNG pairs.
- Evidence: `test/unit/actions/charts/area-facade.test.js`, `test/unit/actions/charts/area-facade-policy.test.js`, `test/unit/actions/encodings/series-layout.test.js`,
  `test/charts/area-layout/`, `examples/area-layout/program.js`, `test/contracts/area-endpoint-types.test.js`,
  `test/charts/streamgraph/`, `test/unit/wiggle-area.test.js`, `test/contracts/realistic-stream-baselines.test.js`.
