# Axis action contracts

## Single Y per Cartesian frame

All data Y and Y2 bindings in one Cartesian plot region use one scale resource identity.
Equal numeric domains do not make two resource IDs equivalent. At most one Y guide owner
is visible; hidden guides still participate in scale-identity validation. Multiple retained
Y owners must share the scale and all but one remain hidden. Named X owners keep their
ordinary multiple-scale behavior. Separate non-overlapping facet/concat panels are valid.
Overlapping independent Cartesian frames are rejected. Plot-space annotations and explicitly
normalized detached-overlay positions and fixed Rug/Strip plot anchors do not establish data Y axes.
Their stored intent must match the actual field or constant binding and normalized linear scale. Polar and Parallel
coordinates retain their native policies. Full, Basic, semantic primitives, composition
binding, concrete edits and editable persistence use the same admission rule.
Complete Cartesian facades and their native statistical owners validate the final
position/guide proposal before creating marks, derived datasets, filters, or scales.
Complete and focused axis creation, `createAxes`/`createGuides`, and axis visibility
edits apply the same check before their first state-changing child. `editAxes` checks
all requested owners together, so a simultaneous visible-owner handoff remains valid.
Existing position/axis planners own inference; this check creates no graphics or trace
children. Native normalized plot-anchor/snapshot construction remains atomic at its
outer owner, rather than rejecting its temporary internal assignments.
Evidence: `test/unit/single-y-aggregate-admission.test.js`,
Evidence: `test/unit/single-y-admission.test.js`, `test/unit/frame-state.test.js`,
`test/unit/grammar/frame-policy.test.js`.

Current direct-action contracts for this domain. Shared notation and lifecycle rules live in [`../README.md`](../README.md).

## Named Cartesian owner contract

- Complete X/Y creation의 `id?`는 axis resource identity이며 생략하면 기존 x/y다. Explicit own canonical alias도 같은 결과이고 다른 reserved channel ID(x/y/theta/radius/parallel)와 기존 native graphic ID 충돌은 거부한다. ID는 기존 user-ID grammar를 따른다.
- Focused create/edit, complete edit, remove는 `target?` axis ID를 받는다. Target을 생략하면 canonical owner, 없으면 같은 channel의 유일 named owner, 여러 후보면 오류다. Unknown/wrong-channel target와 충돌하는 resource filter는 원자적으로 거부한다. Nested component appearance에는 target이 없고 complete creator에는 target 대신 id가 있다. Polar/Parallel 계약은 바뀌지 않는다.
- `createAxes`/`createGuides.axes` x/y는 기존 singular/false 또는 id가 필수인 nonempty named axis array다. Entry 순서를 유지하고 전체를 atomic preflight하며 facade는 자신이 소비하는 coordinate/scale에 한정한다.
- Named meaning은 `semanticSpec.guides.axis[id] = {channel,position,scale,coordinate,title?}`가 소유하고 appearance/binding/frame은 `guideConfigs.axis[id]`가 소유한다. Native concrete IDs는 `axis_<id>__Line/Ticks/Labels/Title`; canonical IDs는 그대로다. Selector는 appearance config에 저장하지 않는다.
- Coordinate의 physical side마다 한 owner만 허용한다. Canonical의 기존 mixed-side component는 기존처럼 유지되지만 해당 모든 side를 점유한다. Named 축은 complete position 하나를 공유하고 focused position 변경은 거부한다. Frame offset으로 중복 side lane을 만들지 않는다. Named text와 다른 owner의 실제 개별 text bounds 교차는 거부하고 legacy canonical↔canonical 정책은 보존한다.
- Explicit coordinate+unused explicit-domain scale의 standalone named 축과 sparse native components를 지원한다. Scale/coordinate/data/encoding/Canvas/theme replay는 모든 owner를 소비하며 final component 제거는 그 owner만 정리한다. Encoding/mark 제거는 해당 binding owner 전부를 정리한다.
- Grid는 matching coordinate/scale의 owner를 모두 읽는다. Candidate scale/coordinate가 여러 개면 명시 ID가 필요하고 matching tick 정책이 다르면 grid count/values가 필요하다. Grid 자체는 원래 plot bounds를 쓴다.
- Facet outer는 actual occupied topology의 top/right/bottom/left마다 component의 physical side를 보존한다. Ragged row/column도 동일하며 each는 모든 owner를 유지한다. 기존 repeat outer 제한은 바꾸지 않는다.
- Editable import는 owner의 channel/side/resource, config/component consistency와 duplicate occupied side를 검증한다. Composition source recipe는 namespaced child graphics를 가지므로 native unit graphic 검증은 unit state에 적용한다. 이전 program과 caller input은 불변이다.
- Evidence: `test/unit/actions/guides/named-cartesian-axes.test.js`, `test/contracts/named-cartesian-axis-types.test.js`. Realistic 5회/3dataset evidence는 release 통합에서 별도 완성한다.

## Shared complete-axis contract

Cartesian line/ticks/labels/title의 실제 occupied bounds는 각 component position에서 chart title과 legend group의 bounds를 검사한다. 작성 순서, focused/whole-axis edit와 Canvas/scale replay에 공통인 최종 상태 검증이며 이전 program은 immutable하다. 정확한 cross-guide policy는 [공통 guide collision 계약](LEGEND_AND_TITLE.md#shared-guide-collision-contract)이 소유한다. 내부 axis component 간 검증은 기존 axis 계약을 따른다.

`createXAxis`와 `createYAxis`는 같은 option shape를 사용한다.

- `scale`: optional scale ID. 생략하면 그 축의 기존 semantic binding을, 없으면 그 channel의 mark들이 함께 쓰는 유일한
  position scale을(plot facade의 `mainCategory`처럼 channel 이름이 아닌 scale 포함), 그것도 없으면 channel ID를 쓴다.
  각 component create(`create*AxisLine/Ticks/Labels/Title`)도 같은 규칙을 쓰므로 `removeXAxis` 뒤의
  `editXAxisTitle`·`editXAxisLabels` 등은 그 component만 다시 만든다(제목·범례와 같은 "edit은 없는 것을 만든다").
  Evidence: `test/unit/actions/guides/axis-edit-after-removal.test.js`.
- `coordinate`: optional existing coordinate ID. 일반 축은 선택 channel/scale을 소비하는 layer가 연결된다.
  `coordinate`와 `scale`을 모두 명시하면 mark/data 없는 standalone 축도 생성할 수 있다.
  Standalone은 Cartesian coordinate와 nonempty explicit scale.domain을 요구한다. 자동 domain은 거부한다.
  제목 기본값은 scale ID이며 title:false 또는 명시 text로 바꿀 수 있다. Invisible mark나 dataset을 만들지 않는다.
  Linear/log/symlog/time/band/point, scale edit, Canvas·frame aspect resize, 저장복원을 지원한다.
  축 binding은 기존 guide.axis.{channel}.scale/coordinate가 소유하며 scale materialization이 함께 읽는다.
  guideConfigs.axis.{channel}.binding.standalone은 독립 생성 intent를 보존해 일반 축의 중간 역할 교체와 구분한다.
  다른 channel과 scale 공유 또는 서로 다른 effective coordinate bounds는 거부한다.
  Evidence: `test/unit/actions/guides/standalone-axes.test.js`.
- `position`: x는 `"bottom" | "top"`, y는 `"left" | "right"`를 사용하며 defaults는 bottom/left다.
- `line`: `{ color?, lineWidth? }`; axis-line child에 전달한다.
- `ticksAndLabels`: `{ count?, values?, rounding?, ticks?, labels? }`; shared tick/label child에 전달한다.
- `title`: `{ text?, at?, offset?, rotation?, color?, fontSize?, fontFamily?, fontWeight?, overlap? }`.
- Effect: line → ticks/labels → title wrapped action 순서로 semantic guide와 concrete graphics를 만든다.
- Complete axis는 선택한 position을 line, ticks/labels와 title child 모두에 전달한다.

- Shared value format은 quantitative `","` (thousands grouped integer), `",.0f"`–`",.12f"`와 UTC `%a` (English abbreviated weekday)를 지원한다. Grouping/weekday는 축·범례·text가 같은 formatter를 사용하며 입력/precision/family 검증을 공유한다.

## Shared axis-line contract

- Create parameters: `scale?`, `position?`, `color?`, `lineWidth?`.
- Edit parameters: `position?`, `color?`, `lineWidth?`; scale은 semantic guide에서 읽는다.
- `scale`: create-only ID, 기본은 `createXAxis`의 `scale` 추론과 같다.
- `position`: x=`"bottom" | "top"`, y=`"left" | "right"`; defaults는 bottom/left다.
- `color`: non-empty string, 기본 theme text color.
- `lineWidth`: non-negative finite number, 기본값 `1`; 0은 보이지 않는 line을 허용한다.
- Effect: endpoint는 resolved scale range와 Canvas plot bounds에서 항상 재추론한다. Temporal aggregate-bar
  time scale의 auto range는 bar-center mapping을 위해 inset되지만 explicit numeric range는 그대로 유지한다. Auto range의 axis line은 grid와 같은 complete plot span을 사용해 baseline end cap을 노출하지 않는다. Explicit range의 line endpoint는 실제 range를 따른다. Reverse direction은 endpoint order에 반영한다. semantic
  guide에는 scale만 저장하고 style과 endpoints는 graphical state다.

## Shared axis-tick contract

- Create parameters: `scale?`, `position?`, `count?`, `values?`, `rounding?`, `length?`, `color?`, `lineWidth?`, `alongOffset?`.
- Edit parameters는 `scale`을 제외하고 동일하다.
- `count`: positive integer, 기본값 `5`, 최대 `10,000`; `values`와 mutually exclusive다.
- `rounding`: Cartesian linear count mode에서 `"ceiling" | "nearest"`. 생략 시 기존 step 선택과
  출력은 그대로다. nearest는 span/count의 1·2·5·10 decade를 기하 중점으로 고른다.
  count는 대략적 밀도이며 정확한 item 수가 아니다. ceiling은 기존 정책으로 복귀한다.
  명시 values/rounding 동시 호출, undefined/잘못된 enum, temporal/transformed/discrete와
  Polar/Parallel에서는 거부한다. values로 바꾸면 이전 rounding을 지운다. values-mode에서
  rounding을 선택하려면 count도 명시한다. count-mode에서는 현재 count를 유지한다.
  새 policy를 선택한 tick owner의 선택 편집은 기존 labels와 inferred grid를 ordered plan으로
  함께 갱신한다. label 호출은 existing tick owner의 생략 정책을 상속한다. label 쪽에서 표본
  (`count`/`values`/`rounding`)을 명시하면 충돌로 거부하지 않고 tick owner가 먼저 그 표본을 받는다
  (아래 "Shared sample" 규칙).
  새-policy labels를 먼저 만들었다면 후속 ticks도 그 유일한 선택 정책을 상속한다.
  label만 있는 축은 기존처럼 grid의 자동 정책을 선언하지 않는다. Inferred grid는 tick owner의
  정책을 재사용하며, 다른 owner 정책은 ambiguity 오류다. Explicit grid count/values는 기존
  독립 정책으로 바꾸고 inherited rounding을 지운다. `values:"auto"`로 다시 추론한다.
  값은 finite/ascending/unique/domain 내부이며 constant는 한 값이다. 정렬 grid가 표현 불가능하면
  기존처럼 관측 endpoints로 fallback하고 item limit은 양끝을 보존해 지킨다. 이 정책은 named
  owner, Full/Basic, data/Canvas/scale, independent facet, persistence에서 유지한다.
  근거: `test/contracts/linear-nearest-ticks.test.js`, `test/unit/grammar/ticks-nearest.test.js`,
  `test/charts/linear-nearest-ticks/public.test.js`.
- `values`: scale domain 안의 finite number/timestamp 또는 ordinal scalar array. histogram x는 둘 다
  생략하면 bin boundaries, ordinal x는 domain 전체를 사용한다. 생성 전 resolved cardinality는 최대
  `10,000`이다.
- Shared sample: 한 축의 ticks와 labels는 표본 결정(`count` | `values`, `rounding`)을 하나만 가진다.
  어느 쪽 편집기로 표본을 바꾸든 sibling이 같은 action 안에서 따라온다. `edit[XY]AxisTicks`는 표본을
  바꾼 뒤 기존 labels를 같은 표본으로 다시 materialize하고, `edit[XY]AxisLabels`는 표본을 tick owner에
  먼저 전달한 뒤 자신의 나머지 옵션(`overlap`, `rotation`, `format` 등)과 함께 한 번에 적용한다.
  따라서 한쪽만 고친 뒤의 다음 guide 편집이 "tick/label 개수 불일치"로 실패하지 않는다.
- Stored values: `values` 목록은 저자가 줄 때 한 번만 domain 내부인지 검사한다. 저장된 목록은 이후
  data/scale/encoding 변경으로 domain이 줄어도 무효가 되지 않는다. 현재 domain이 덮지 않는 값은 그리지
  않을 뿐이고(ticks, labels, grid 모두), domain이 다시 넓어지면 돌아온다. Config의 `values`는 저자가 준
  그대로 유지한다. Polar guide는 기존 엄격 규칙(항상 domain 내부)을 유지한다.
  Evidence: `test/unit/actions/charts/earlier-decisions-admit-later-edits.test.js`.
  읽을 수 없는 축은 만들지 않는다: 덮는 값이 범주 축에서 0개, 연속 축에서 2개 미만(목록이 2개 이상일 때)이면
  그 축은 자기 표본을 보여 준다(범주 축은 domain 전체, 연속 축은 목록과 같은 개수의 nice tick). 축이 다른 변수를
  보이게 된 경우(field·집계·방향·data 교체)가 여기에 해당한다. 목록은 저장된 채 남고, 축이 그 변수를 다시 보이면
  돌아온다. Plot rebuild(`editPlot`, `switchMark`, kind editor)가 저장된 목록을 다시 건넬 때는 재검사하지 않는다.
- Shared histogram scale의 자동 boundaries는 모든 binned consumer가 같은 boundary array를 계산할 때만
  유일한 결과로 재사용한다. 서로 다른 boundaries면 explicit values 또는 독립 scale이 필요하다.
- `alongOffset`: signed finite logical-pixel displacement, 기본 `0`. X는 오른쪽, Y는 아래쪽이 양수다. Scale domain/range, axis line, label/grid 위치를 바꾸지 않고 mapped tick 위치에 더한다.
- `length`: non-negative finite number, 기본 `6`.
- `color`: non-empty string, 기본 `"#64748b"`.
- `lineWidth`: non-negative finite number, 기본 `1`.
- Effect: tick values/config는 private guide config, scale reference는 semantic guide, concrete endpoints는
  line collection에 저장한다. Canvas/scale 변화는 values 정책을 유지한 채 positions를 다시 계산한다.

## Shared axis-label contract

- Create parameters: `scale?`, `position?`, `count?`, `values?`, `offset?`, `format?`, `color?`,
  `fontSize?`, `fontFamily?`, `fontWeight?`, `rotation?`, `maxWidth?`, `wrap?`, `lineHeight?`,
  `overlap?`, `labelMap?`, `alongOffset?`, `flush?`, `flushThreshold?`, `colorMap?`, `responsive?`; edit에서는 scale을 제외한다.
- `count`/`values`/`rounding`: tick contract와 같으며 existing ticks가 있으면 생략 시 그 정책을 재사용한다.
- `offset`: non-negative finite number; x default `18`, y default `12`.
- `alongOffset`: signed finite logical pixels, 기본 `0`. Mapped label 위치에서 X는 오른쪽, Y는 아래쪽으로 이동한다. Tick offset을 상속하지 않는 독립 절대값이다. 기존 `offset`은 축 바깥쪽 간격으로 유지된다.
- `format`: `"auto" | "ticks" | { decimals: nonNegativeInteger } | AxisFormatString`. Numeric token은 `.0`–`.12`
  precision과 `f | % | e` suffix이며 quantitative에서만 허용한다. Time format은 `%Y | %m | %d | %b | %a | %H | %M | %S | %L` UTC directive 하나 이상과 literal의
  sequence이며 literal percent는 `%%`다. Unknown/dangling directive는 거부하고 ordinal은 auto만 허용한다.
- 명시적 `format: "ticks"`는 숫자 축의 settled tick values별로 fixed precision을 계산한다. 최소 양의 간격을12유효숫자로 정규화한 decimal exponent를 사용하며, 다른 값이 같은 문자열이면 최대12decimal까지 늘리고 그래도 구별되지 않으면 거부한다. 빈 값은 빈 결과, 단일 값은12유효숫자로 정규화한 해당 값의 소수 자릿수다. 뒤쪽0을 보존하고 음수는 `−`, 반올림된 signed zero는 양의0으로 표기한다. 예:0.05간격→`0.00`,100간격→`0`. Cartesian/Polar/Parallel 숫자 축에 적용하고 Time/discrete는 거부한다. 기존 typed labelMap 우선순위는 유지한다. Facet 각 child, scale/data/Canvas 재물질화 및 editable persistence에서 문자열 intent를 유지하고 새 settled ticks로 다시 계산한다. Omitted/auto와 기존 numeric/UTC 표기는 불변이다. 근거: `test/unit/grammar/numeric-tick-format.test.js`, `test/unit/actions/guides/axis-tick-format.test.js`, `test/contracts/value-format-types.test.js`.
- `colorMap`: Cartesian label 전용 `readonly { value: DatasetScalar; color: NonEmptyString }[] | "auto"`. Raw typed tick value로 lookup하며 없는 key는 global `color`를 사용한다. `labelMap`의 display text와 독립이다. Categorical key는 기존 typed scalar 규칙을 쓰고 continuous/time key는 finite numeric/timestamp만 허용한다. Entry는 value/color 두 key만 허용하며 중복 typed key와 빈/비문자열 color를 거부한다. `[]`는 명시 empty map, `"auto"`는 map 제거, partial entry 편집은 없고 array 전체를 교체한다. Wrapped text는 raw tick의 모든 line에 같은 color를 적용한다. 이전 caller map/program은 immutable하고 tick/Canvas/scale replay에서도 map과 fallback을 유지한다. Polar/Parallel에는 이 옵션이 없다.
- `color`: non-empty string; `fontSize`: positive finite; `fontFamily`: non-empty string;
  `fontWeight`: string 또는 finite number.
- `flush`: boolean, 기본 `false`. Cartesian unrotated label의 실제 occupied bounds를 mapped scale span 안으로 이동한다. X/Y 모두 지원하고 alongOffset을 span에도 더한다. Tick, domain, font, text와 바깥쪽 offset은 바꾸지 않는다. Wrapped label은 group 전체를 같은 거리만큼 이동한다. Label이 span보다 크면 오류이며 rotation이 0이 아니면 true를 거부한다. Label-label overlap은 기존 overlap 정책을 그대로 사용하므로 flush가 overlap을 묵시적으로 허용하지 않는다.
- `flushThreshold`: optional non-negative finite logical-pixel distance or `"auto"`, for Cartesian labels only. With `flush:true`, only groups whose mapped raw tick position is within the distance of either scale range endpoint receive existing flush containment. Selection never uses text overflow distance. Zero selects exact endpoints. alongOffset applies to both range and tick, including reversed ranges. Omission preserves existing full containment; edit omission preserves stored intent; `"auto"` removes it. Creation `"auto"` equals omission. `flush:false` retains dormant intent. Wrapped lines move as one raw tick group. Rotation, Canvas and overlap checks remain unchanged. Editable persistence accepts only numeric stored intent and a Cartesian owner. Evidence: `test/unit/actions/guides/axis-label-flush-threshold.test.js`, `test/contracts/axis-grid-offset-types.test.js`.

- `rotation`: `RotationInput`이며 숫자는 radians, 구조형 값은 radians/degrees를 명시한다. 기본값은 `0`이고
  materialization config에는 radians로 정규화한다.
  회전된 Cartesian label의 전체 occupied bounds는 고정 Canvas와 자동 plot 크기 모두에서
  선택한 축 바깥쪽에 `offset` 간격으로 배치한다. X축의 기울어진 label은 회전 방향과
  top/bottom 위치에서 문자열 끝 정렬을 추론하고 middle baseline을 사용하므로 세로 글리프가
  tick 위에 수평으로 가운데 정렬된다. 회전된 동일 collection의 충돌은 공통 회전 좌표계에서
  검사한다. `layout: "strict"`에서 공간이 부족하면 Canvas나 여백을 변경하지 않고 거부한다. 기본 Canvas는
  아래 "Label space on a default Canvas"를 따른다.
- `maxWidth`: positive finite measured width다. 지정하면 각 tick text를 deterministic shared text metric으로
  concrete line item에 줄바꿈한다. Edit의 `false`는 wrap policy를 제거하며 같은 호출에서 `wrap`이나
  `lineHeight`와 함께 쓸 수 없다.
- `wrap`: `"word" | "character"`, 기본값은 `"word"`다. 너무 긴 word와 character mode는 Unicode grapheme cluster 단위로 나누며 결합 문자·한글 자모·emoji cluster를 보존한다. cluster 하나가 maxWidth보다 넓어도 쪼개지 않는다. LF·CRLF·CR hard break와 빈 줄의 간격을 보존한다. Boundary는 `Intl.Segmenter` grapheme 정책을 사용한다.
  Evidence: `test/unit/actions/guides/grapheme-wrapping.test.js`, `test/browser/backend-compatibility.browser.js`.
- `lineHeight`: fontSize 이상의 finite number다. 생략하면 `fontSize * 1.2`다. Edit가 `fontSize`만 바꾸고 저장된
  `lineHeight`가 새 크기를 덮지 못하면, 저장된 leading 비율(`lineHeight / 이전 fontSize`)을 유지하도록 같은 비율로
  커진다. 여전히 덮는 값은 그대로 두고, 한 호출에서 덮지 못하는 `lineHeight`를 직접 지정하면 오류다.
- `overlap`: `"error" | "allow"`, 기본값은 `"error"`다. Allow는 label-label 교차만 허용하며 Canvas
  overflow는 계속 거부한다. 같은 축 제목이 명시적 `overlap: "allow"`를 저장한 경우에만 그 제목과의 교차도 허용한다.
  Axis title과 label의 교차는 실제 개별 concrete label item의 occupied bounds로 검사한다.
  Label collection 전체를 감싼 union의 빈 공간은 충돌로 보지 않으며 title/label 작성 순서와 무관하게
  같은 최종 배치를 허용한다. 해당 제목의 정책이 생략 또는 `error`이면 개별 label과 실제로 교차하는 explicit title은 계속 거부한다.
- `labelMap`: categorical/continuous Cartesian scale에서 쓰는 typed
  `readonly { value: DatasetScalar; label: string }[] | "auto"`다. `1`과 `"1"`은 서로 다른 key이고,
  `0`과 `-0`은 같은 key다. 중복 raw key는 거부하고 중복 label과 빈 label은 허용한다. Array는
  전체 교체하며 `[]`는 명시적 empty map, `"auto"`는 저장된 map 제거다. Mapping이 있으면 raw
  tick value로 먼저 찾고, 없는 값만 기존 formatter를 사용한다. Raw scale domain과 tick values는
  바뀌지 않는다. Explicit mapped `label: ""`는 해당 concrete text만 생략하고 raw label/tick values와 scale domain은 유지한다. 모든 label이 비어도 유효한 empty collection이며 reset/edit/Canvas·scale replay에서 같은 정책을 적용한다. Continuous scale의 key는 finite number 또는 Unix-millisecond timestamp만 허용하며 numeric string, boolean, null, nonfinite는 거부한다. Explicit 미래 tick의 유효한 numeric key는 현재 domain 밖이어도 저장할 수 있다. `"auto"`와 `[]`는 categorical과 같은 reset/empty 의미다.
- Effect: formatted text, aligned data-space coordinates와 font style을 text collection에 저장한다.
  Time `auto`는 domain-span precision에서 시작해 distinct resolved ticks가 같은 label이면 최소 한 단계씩
  precision을 높인다. Empty-string nominal values는 semantic domain에는 그대로 남고 visible label은
  deterministic `(empty)`로 표시한다. Explicit format은 그대로 유지한다. ticks와 count/values 정책이
  충돌하면 거부한다. 매우 긴 valid temporal domain은 legacy fixed interval이 requested count를 크게
  초과할 때만 nice multi-year step으로 전환한다. Wrapped line과 rotation-aware occupied bounds는
  mapping이 적용된 최종 문자열을 측정한다. Parallel field-axis categorical labels에도 `labelMap`을 지원한다. Continuous parallel labels는 이를 거부한다.
  materialization에서 확정하므로 renderer는 text를 다시 측정하거나 줄바꿈하지 않는다. Canvas/scale replay는
  stored policy와 원래 tick value text에서 같은 concrete line을 재생성한다. Total concrete label line은
  `10,000`개를 넘을 수 없다.

Color map evidence: `test/unit/actions/guides/axis-label-color-map.test.js`는 typed categorical/numeric/time lookup, global fallback/labelMap 독립성, wrapped line, create/edit/reset, Canvas·scale·tick replay, malformed/duplicate map과 atomic immutability를 검증한다. 공개 type은 `test/contracts/axis-grid-offset-types.test.js`가 검증한다.

Flush evidence: `test/unit/actions/guides/axis-label-flush.test.js`는 full timestamp text, fixed 200px span, both axes, alongOffset, wrapped groups, reverse/replay, complete/group/focused/whole edits와 boolean/rotation/overflow atomic rejection을 검증한다.

Continuous labelMap evidence: `test/unit/actions/guides/continuous-axis-display-labels.test.js`는 finite raw key lookup, numeric/UTC fallback, reset, new ticks, whole/group/focused edits, Canvas·scale replay, invalid key atomicity를 검증한다. `test/unit/actions/guides/axis-display-labels.test.js`의 기존 categorical typed key 동작도 유지한다. Expression evaluator는 제공하지 않는다.

### Responsive Cartesian labels

`responsive: boolean | "auto" | { sequence?, maxLines?, skipStride?, rotationCandidates? }`를 focused/whole/ticksAndLabels/facade label 옵션에서 지원한다. `true`는 기본 policy(`{}`)이고 `false`는 policy를 지우며 `"auto"`(`null`)는 author가 쓰지 않은 기본으로 되돌린다. Policy는 어떤 Canvas에서도 측정된다(Canvas responsive mode를 요구하지 않는다). Default는 sequence `['wrap','skip','rotate']`, maxLines2, skipStride2, rotations−π/4·−π/2다. sequence는 세 단계를 모두 적어야 하며 적힌 순서와 관계없이 wrap, skip, rotate 순서로 시도한다(빠진 단계는 `bad-value`, `optionPath: "responsive.sequence"`, `candidates`로 거부한다). 또한 maxLines1..10000, stride2..10000, distinct rotation 후보1..10000개, radians/degrees 정규화를 사용한다. 실제 candidate×value 작업은 기존 work budget을 먼저 검사한다.

Native→wrap→skip→declared rotations 순서로 선택하고 maxLines를 넘겨 잘라내지 않는다. Skip은 raw0,k,2k만 남기며 ticks/domain/rows는 그대로다. 명시 maxWidth 보존(회전 후보에도 적용), maxWidth가 없으면 회전 후보의 줄 길이는 축을 따라 놓일 때의 폭과 축 바깥 공간(Canvas 짧은 변의 1/3) 중 큰 쪽이다: 회전한 label의 줄은 축을 가로질러 쌓이므로 축 방향 간격이 줄 길이를 제한하지 않는다. Author가 쓴 policy도 stride의 배수(2·4·6·8·12·…)로 계속 솎아내고, 그래도 맞지 않으면 마지막 단계로 첫 label 하나만 남긴다(거부하지 않음; ticks/domain/rows는 그대로). 자동 X width는 선택 anchors 간 최소 거리, 자동 Y width는 minimum plot 및 반대쪽 margin과 offset을 제외한 available lane이다. Empty labelMap은 계속 숨겨진다. Flush true는 비영 회전 후보를 제외한다. Missing exact metric은 fallback 사유가 아니라 준비 오류다. Exhaustion은 layout-unsatisfied와 requiredBounds를 반환한다.

Author가 policy를 쓰지 않은 adopted 기본(고정 outer Canvas의 measured layout)은 같은 후보를 쓰되 skip을 한 번으로 끝내지 않는다: `skipStride`의 배수 2·4·6·8·12·16·24·…(매 단계가 직전의 절반 이상을 남김, label 두 개가 남는 데까지)를 차례로 시도하고 각 stride마다 unrotated wrap 다음 declared rotations를 본다. X의 categorical(ordinal/band/point) 축은 skip 전에 전체 label을 회전해 보고, 회전한 label의 `maxWidth`는 작성자 `maxWidth`가 있으면 그 값이고, 없으면 anchors 간격이 아니라 `min(canvas.width, canvas.height) / 3`과 가장 긴 단어 폭 중 큰 값이다(솎은 label은 skip 후보의 축 방향 폭도 하한이다). 작성자 `maxWidth`가 없고 가장 넓은 label이 그보다 길면 줄바꿈해 회전한 후보 다음에 한 줄 그대로 회전한 후보(`maxWidth` = 가장 넓은 label)를 본다. 따라서 label이 많은 축은 author가 준 Canvas 크기를 지키고 label만 솎이며 mark·tick·domain은 그대로다. 이 사다리로도 두 label이 들어가지 않을 때만 `layout-unsatisfied`가 되어 Canvas growth로 넘어간다. Author가 쓴 `responsive` policy도 같은 배수 사다리를 쓰고, Canvas growth 대신 마지막 단계로 첫 label 하나만 남긴다(`thinningStrides`, `src/materialization/axisLabelCandidates.js`). Evidence: `test/unit/actions/canvas/canvas-growth.test.js`, `test/unit/animation/axis-label-candidates.test.js`.

Intent와 derived result는 guide config의 responsive와 responsiveResult에 각각 저장한다. Result는 stage/reason/indices/rotation 및 optional maxWidth/wrap이며 실제 concrete text/hit metadata가 같은 선택을 사용한다. Omission 보존, false 제거다. Canvas mode를 끄면 label intent만 dormant로 보존하고 result를 제거한다. Polar/Parallel에는 label fallback 옵션이 없다. Evidence는 CORE의 responsive 단일 검증 묶음과 같다.

### Label space on a default Canvas

- 기본 Canvas(`layout: "strict"`가 아님)에서 겹치거나 Canvas를 벗어나는 축 label은 거부하지 않는다. Author가
  policy를 쓰지 않은 축은 위 adopted 기본 사다리(wrap → rotate → skip)를 쓰고, 그것으로도 안 되면 Canvas가 커진다.
- 이 기본 폴백은 fixed outer Canvas뿐 아니라 strict가 아닌 exact-inner `plot` Canvas와 composition child
  (`align: "plot"`으로 exact plot이 된 child 포함)에도 적용한다. Exact plot에서는 plot 크기를 지키고 margin이 커진다.
  회전 단계마다 줄바꿈해 회전한 후보 다음에 한 줄 그대로 회전한 후보를 본다. 폴백이 모두 실패하면 작성된 label
  그대로의 충돌 메시지(`The x-axis labels overlap each other.` 등, `reason: "label-overlap"`)로 거부한다.
- 기본 폴백이 고른 결과(`responsiveResult.stage`가 `native`가 아님)는 `inspectProgram().findings`의
  `labels-adapted` finding으로 보고한다(CORE.md "Space refusals on a default Canvas").
- 회전한 여러 줄 label은 줄을 읽는 방향의 수직으로 `lineHeight`만큼 떨어뜨려 나란히 놓는다. −90°로 돌린 두 줄
  label은 한 tick 아래 두 개의 세로 띠가 되며 같은 띠에 겹쳐 그리지 않는다. Collision 검사와 margin 예약은 그
  전체 폭을 쓴다.
- Author가 쓴 `responsive` label policy는 쓴 후보만 시도한다. 후보가 모두 실패하면 Canvas가 커지고, 상한까지
  커져도 실패하면 거부한다.
- 명시적 `flush: true`와 `overlap: "error"`로 쓴 축 제목 충돌의 기존 거부는 그대로다.
- Evidence: `test/unit/actions/canvas/adopted-layout-fallbacks.test.js`,
  `test/unit/actions/composition/composed-space-fallbacks.test.js`,
  `test/unit/actions/guides/polar-axis-actions.test.js`, `test/charts/fitted-long-labels/primitive.test.js`.

## Shared ticks-and-labels contract

- Create: `scale?`, `position?`, `count?`, `values?`, `ticks?`, `labels?`.
- Edit: create option에서 scale을 제외한다. 빈 edit는 chart를 그대로 반환한다(LIFECYCLE.md의 Requests that ask for nothing).
- `ticks`: `{ length?, color?, lineWidth?, alongOffset? }`.
- `labels`: `{ offset?, format?, color?, fontSize?, fontFamily?, fontWeight?, rotation?, maxWidth?, wrap?, lineHeight?, overlap?, labelMap?, alongOffset?, flush?, flushThreshold?, colorMap?, responsive? }`; `labelMap`은 categorical/continuous Cartesian scale에 적용한다.
- Effect: shared count/values를 tick과 label child에 원자적으로 전달한다. nested appearance는 해당 child만 바꾼다.

## Shared axis-title contract

- 추론 제목을 가진 축에 field를 가진 consumer가 하나도 남지 않으면(예: literal reference line만 남은 순간)
  오류 대신 현재 표시 중인 제목을 유지한다. Field를 가진 consumer가 돌아오면 다시 추론한다.
- 같은 원본 측정값의 통계 레이어들은 provenance로 내부 생성 열을 해석한다. 명시적으로 서로 다른 측정값을 같은 value 축에 겹치면, 하나의 point title로 추론되지 않는 경우 원본 이름을 consumer 순서로 ` / `로 연결한다. 원본 field와 동일한 compound의 기본 title은 이 추론에 참여하며, 별도로 지정한 title과 충돌하면 기존 명시적 제목 규칙을 유지한다. Evidence: `test/unit/actions/composition/layer-plot.test.js`.

- Create: `text?`, `scale?`, `position?`, `at?`, `offset?`, `rotation?`, `color?`, `fontSize?`,
  `fontFamily?`, `fontWeight?`, `overlap?`; edit에서는 scale을 제외한다.
- `text`: non-empty string. 생략하면 unique connected field/aggregate 또는 density provenance에서 추론한다.
  같은 축을 재사용하는 statistical reference의 내부 출력 필드는 원본 축 제목 추론에서 제외한다.
  Summary 출력은 alias 대신 해당 aggregate와 원본 field에서 제목을 추론하며, live summary edit 이후에도 갱신한다.
  원본 field 없이 행 수를 집계한 `count` Summary는 제목을 `count`로 추론한다.
  ECDF value는 원본 field, probability는 `Cumulative probability`, cumulative는 `Cumulative count`로 추론한다.
  Gradient profile의 lower/upper/center는 모두 원본 measure 제목을 공유한다. 두 방향 및 measure revision에
  적용하며 명시적인 사용자 제목은 유지한다. Evidence: `test/unit/actions/guides/axis-title-actions.test.js`.
- `at`: `"start" | "center" | "end"` 또는 continuous scale domain 안의 finite number; 기본 center.
- `offset`: signed finite; positive outward, negative inward; inferred preferred defaults x `42`, y `52`.
  Cartesian title에 한해 closed `{from:"labels",gap:Finite>=0}`도 허용한다. 같은 owner와
  physical side의 nonempty concrete label occupied bounds 바깥에 gap을 둔다. 빈 display
  label은 제외하며 기준 labels 부재·side 불일치·unknown key·nonfinite/negative gap은 오류다.
  객체를 기존 `title.offset`에 한 번 저장하고 `inferredOffset:false`로 구분한다. 계산한 숫자는
  materialization 지역값이며 별도 resolved metadata나 renderer intent를 저장하지 않는다.
  label preflight와 재구현은 하나의 inferred-or-relative dependency predicate를 쓴다.
  label text/font/format/profile, scale/data/Canvas/theme, shared/independent facet/source 편집과
  editable persistence에서 현재 label bounds로 재계산한다. relative title+last labels 동시
  삭제와 같은 whole-axis sibling 편집은 최종 상태로 원자적으로 검증한다. 객체 edit는 전체
  교체, numeric edit는 상대 모드 종료, edit 생략은 기존 intent 유지다. numeric/전체 생략
  defaults와 오류 정책은 그대로다. Polar/Parallel에는 객체형을 허용하지 않는다.
  `createCanvas({plot:{width,height}})`의 자동 guide margin fitting은 relative title에도 적용한다.
  네 방향 모두 font/gap을 보존하며 필요한 margin만 늘리고 plot 크기는 유지한다.
  `layout: "strict"`인 fixed outer Canvas에서는 margin 초과를 계속 오류로 거부하며 이전 program/trace는 불변이다.
  기본 Canvas는 CORE.md의 "Guide space on a fixed Canvas" 순서로 방을 낸다.
  Evidence: `test/unit/actions/guides/axis-title-label-relative-offset.test.js`,
  `test/browser/axis-title-label-relative-offset.browser.js` (네 independent child의 정확한
  anchors와 같은 실행 numeric public reference 대비 decoded RGBA exact equality).
- `rotation`: `RotationInput = Finite | { value: Finite; unit: "degrees" | "radians" }`. 기존 finite 숫자는
  radians 의미를 유지하고 구조형 입력은 단위를 명시한다. 둘 다 stored materialization config에서 radians로
  정규화한다. x bottom/top default `0`, y left default `-Math.PI / 2`, y right default `Math.PI / 2`이며
  explicit rotation은 position default보다 우선한다.
- font/color contract는 labels와 같고 default font size는 `13`, weight는 `600`이다.
- Effect: semantic axis title text와 graphical layout/style을 분리 저장한다.
- `text`의 LF/CRLF/CR hard break는 기존 string 안의 순서·빈 줄을 유지한다. 각 줄은 중심 정렬,
  `fontSize * 1.2` 간격의 centered block으로 concrete `lines`에 materialize하며 rotation을 block 전체에
  적용한다. Canvas/label collision은 같은 줄들의 occupied bounds를 사용한다. Single-line은 기존
  graphic properties를 그대로 유지하고 multiline→single 편집은 stale `lines`만 제거한다.
- Evidence: `test/unit/actions/guides/axis-title-hard-breaks.test.js` (네 방향, explicit rotation, blank lines,
  SVG/Canvas, immutable edit, Canvas/scale/facet replay, persistence, overflow/collision atomicity).

- `overlap`: `"error" | "allow"`; 생략은 현재 엄격한 충돌 검사를 유지한다. `allow`는 이 제목과 같은 axis owner의 개별 레이블 교차만 허용한다. Canvas 이탈, 레이블끼리의 교차와 다른 owner 충돌은 별도 현재 규칙이다. 제목/레이블 생성·편집 순서와 Canvas·scale·data·facet 재구현에서 같은 title config를 읽는다. Edit 생략은 기존 정책을 보존하며 explicit `error` reset은 결합된 최종 배치가 유효할 때만 성공한다. 잘못된 값과 충돌 reset은 원자적으로 거부한다. 명시 정책은 기존 materialization title config에만 저장하며 기본 생략 경로에는 필드를 추가하지 않는다. Persistence는 손상된 값을 거부한다. Evidence: `test/unit/actions/guides/axis-title-overlap.test.js` 및 `test/contracts/axis-grid-offset-types.test.js`.

## Shared grid-direction contract

- `scale`: optional continuous scale ID; horizontal은 y, vertical은 x에서 유일하게 추론한다.
- `coordinate`: optional Cartesian coordinate ID; encoded layers에서 추론한다.
- `count`: positive integer, 최대 `10,000`, `values`와 mutually exclusive다.
- `values`: 최대 `10,000`개의 non-empty finite number array이며 줄 때 scale domain 안에 있어야 한다.
  저장된 뒤에는 axis ticks의 "Stored values" 규칙을 따른다(현재 domain 밖 값은 그리지 않고 유지).
- `color`: non-empty string, 기본 `"#e2e8f0"`.
- `lineWidth`: non-negative finite number, 기본 `1`.
- `strokeDash`: even-length non-negative finite number array, 기본 `[]`.
- Effect: semantic guide에는 scale/coordinate, graphical config에는 tick policy/style, concrete line
  collection에는 endpoints를 저장한다. 관련 mark보다 앞에 graphic을 배치한다.

## Cartesian along-axis displacement evidence

Ticks, labels, Cartesian grid는 각자의 `alongOffset`을 private materialization config에 저장하고 create/edit/Canvas·scale replay에서 같은 mapped 위치에 더한다. Signed finite 입력만 허용하며 null, string, NaN, Infinity와 명시 undefined를 거부한다. 이전 program과 caller input은 immutable하다. Polar/Parallel에는 이 옵션이 없다.

Evidence: `test/unit/actions/guides/axis-grid-along-offset.test.js`, `test/contracts/axis-grid-offset-types.test.js`. 독립 offset, 양음수, top/right/reverse scale, complete/group/focused 경로, band-boundary grid, Canvas·scale replay와 atomic errors를 검증한다. Grid의 규범 계약은 [GRID.md](GRID.md)가 소유한다.

## Optional component lifecycle

Cartesian/Polar complete 생성은 `line`, `ticksAndLabels`, `title`의 false를 해당 component 생략으로 처리한다. 생략/{}는 기본 생성이며 셋 모두 false는 no-enabled-component 오류다. Group 내부 ticks/labels는 스타일 객체만 받는다. 원하는 한 component만 추가할 때는 focused create를 사용한다.

네 family의 complete edit는 line/ticks/labels/ticksAndLabels/title false로 existing component를 제거한다. Cartesian·Polar complete edit는 singular guide lifecycle([`../README.md`](../README.md))을 따른다: missing component의 patch는 focused create로 위임되고, missing component 제거는 no-op이며, group false는 있는 쪽만 제거한다. Parallel field axes는 기존처럼 missing component 제거·편집이 오류다. Group과 개별 ticks/labels를 동시에 지시할 수 없다. 마지막 component 제거는 전체 axis remove owner로 semantic/config/layout을 정리하고 grid·mark·scale은 유지한다. 삭제한 component는 replay에서 다시 생기지 않으며 복원은 focused create가 소유한다.

Radial angle edit는 existing component가 최소 하나 있어야 한다. Angle과 false를 함께 지정하면 유지되는 component만 새 각도로 갱신한다. Theta complete/focused create에는 angle이 없으며 과거 무시되던 complete angle도 이제 오류다. Facade 재사용은 disabled component를 만들지 않고 기존 component를 false로 선언하면 conflict로 거부한다.

Evidence: `test/unit/actions/guides/axis-optional-components.test.js`, `test/unit/actions/charts/facade-guide-reuse.test.js`, `test/contracts/polar-component-types.test.js`. 4 families × 7 nonempty creation combinations, component removal/restore/replay, empty/all-false/conflicting/late-invalid atomic errors.

## Shared Parallel field-axis contract

Full-only Parallel axes는 encoded field별로 line/ticks/labels/title을 소유한다. `field`는 실제 encoded name이며 필수다. `target`은 existing guide owner, 없으면 unique encoded Parallel line에서 추론한다. 다른 owner를 덮어쓰지 않는다. 전체 생성은 missing owner, field 생성은 선택한 missing components, 편집/제거는 existing components를 요구한다.

- `line`: `{color?,lineWidth?}`; defaults theme axis/1.25.
- `ticks`: `{count?,values?,length?,color?,lineWidth?}`; auto count5, length8, theme mutedText/1.
- `labels`: `{count?,values?,offset?,format?,color?,fontSize?,fontFamily?,fontWeight?}`; offset9 (left), auto format, theme axis/font family, font11/normal.
- `title`: `{text?,offset?,color?,fontSize?,fontFamily?,fontWeight?}`; dimension title inference, offset20 (above), theme axisTitle/font family, font13/600. No x/y position, angle, rotation or automatic fitting.
- `ticksAndLabels`: shared `{count?,values?,ticks?:tickStyle,labels?:labelStyle}`. Count/values and group/individual forms are mutually exclusive. Nested group components accept style objects only. Count is positive integer ≤10,000 and quantitative-only; values are distinct domain members, ≤10,000. Quantitative values must be finite; ordinal uses exact domain members. Empty values hide items while retaining the component recipe. Total items per concrete collection ≤10,000.
- Color/fontFamily/text are nonempty strings; fontSize positive finite; fontWeight string or finite number; widths/length/offset nonnegative finite. Explicit label format uses the shared axis formatter; auto preserves the existing `k` labels. Ordinal supports auto only.
- Create omission/{} creates defaults; false skips a component. Independent tick/label restoration uses the other components' false values. All-disabled create rejects. Edit omission preserves; object patches; false removes. Empty edits reject; group edit/removal requires both components.
- Semantic `guide.axis.parallel` owns target/coordinate/scales and optional `titles: [{field,text}]` explicit text overrides. Runtime guide config owns mode and ordered field/component recipes, without duplicating title text. Renderer consumes four ordinary concrete collections only.
- Canvas/scale/data/reencoding replay preserves field-owned recipes and overrides. Reordered dimensions move their axis; removed fields lose their recipes and title override. Aggregate creation's `all` mode creates axes for new fields; individual creation's `selected` mode keeps new fields hidden. Explicitly removed fields stay hidden while encoded. Last visible component removal cleans the whole owner; mark/scale remain.
- Reencoding resolves all target scales before marks and refreshes the guide once. Line materialization reuses that plan's scale stage only when it covers every scale the line consumes; direct line editing still resolves its own scales.
- Errors include missing/ambiguous/incompatible owner, unknown field, duplicate creation, missing edit/removal, conflicting modes, unsupported/invalid values and styles. Whole proposals fail immutably without changing the input program or caller options.

## `createParallelAxes`

- Signature: `createParallelAxes(options?: ParallelAxesOptions): ChartProgram`.
- Behavior, defaults, inference, errors and effects follow the shared Parallel field-axis contract above.

### Formal values — `createParallelAxes`

- Implemented: Creates default axes for all encoded fields; optional target/coordinate must match the resolved owner.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createParallelAxes`

- ✅ Covered: Full/Basic boundary, field/owner selection, component lifecycle, defaults/style/format, count/values and error atomicity, immutable replay, primitive/public geometry and renderer parity, installed consumer.
- Evidence: `test/unit/actions/guides/parallel-axis-lifecycle.test.js`, `test/unit/actions/guides/parallel-axis-reencoding.test.js`, `test/contracts/parallel-axis-types.test.js`, `test/charts/cars-parallel-coordinates/public.test.js`, `test/charts/cars-parallel-coordinates/png.render.js`.

## `createParallelAxis`

- Signature: `createParallelAxis(options: CreateParallelAxisOptions): ChartProgram`.
- Behavior, defaults, inference, errors and effects follow the shared Parallel field-axis contract above.

### Formal values — `createParallelAxis`

- Implemented: Creates missing components of the required encoded field; defaults to all four, false skips selected components.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createParallelAxis`

- ✅ Covered: Full/Basic boundary, field/owner selection, component lifecycle, defaults/style/format, count/values and error atomicity, immutable replay, primitive/public geometry and renderer parity, installed consumer.
- Evidence: `test/unit/actions/guides/parallel-axis-lifecycle.test.js`, `test/unit/actions/guides/parallel-axis-reencoding.test.js`, `test/contracts/parallel-axis-types.test.js`, `test/charts/cars-parallel-coordinates/public.test.js`, `test/charts/cars-parallel-coordinates/png.render.js`.

## `editParallelAxis`

- Signature: `editParallelAxis(options: EditParallelAxisOptions): ChartProgram`.
- Behavior, defaults, inference, errors and effects follow the shared Parallel field-axis contract above.

### Formal values — `editParallelAxis`

- Implemented: Patches or removes selected existing field components; preserves unselected recipes.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editParallelAxis`

- ✅ Covered: Full/Basic boundary, field/owner selection, component lifecycle, defaults/style/format, count/values and error atomicity, immutable replay, primitive/public geometry and renderer parity, installed consumer.
- Evidence: `test/unit/actions/guides/parallel-axis-lifecycle.test.js`, `test/unit/actions/guides/parallel-axis-reencoding.test.js`, `test/contracts/parallel-axis-types.test.js`, `test/charts/cars-parallel-coordinates/public.test.js`, `test/charts/cars-parallel-coordinates/png.render.js`.

## `removeParallelAxis`

- Signature: `removeParallelAxis(options: RemoveParallelAxisOptions): ChartProgram`.
- Behavior, defaults, inference, errors and effects follow the shared Parallel field-axis contract above.

### Formal values — `removeParallelAxis`

- Implemented: Removes all existing components and explicit title of the required field.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeParallelAxis`

- ✅ Covered: Full/Basic boundary, field/owner selection, component lifecycle, defaults/style/format, count/values and error atomicity, immutable replay, primitive/public geometry and renderer parity, installed consumer.
- Evidence: `test/unit/actions/guides/parallel-axis-lifecycle.test.js`, `test/unit/actions/guides/parallel-axis-reencoding.test.js`, `test/contracts/parallel-axis-types.test.js`, `test/charts/cars-parallel-coordinates/public.test.js`, `test/charts/cars-parallel-coordinates/png.render.js`.

## `removeParallelAxes`

- Signature: `removeParallelAxes(options?: ParallelAxesOptions): ChartProgram`.
- Behavior, defaults, inference, errors and effects follow the shared Parallel field-axis contract above.

### Formal values — `removeParallelAxes`

- Implemented: Removes the complete owner, semantic overrides, recipes and graphics; optional selectors assert the stored owner. If `context.currentGuide` points at the removed Parallel axis owner, the same immutable transition clears that transient pointer.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeParallelAxes`

- ✅ Covered: Full/Basic boundary, field/owner selection, component lifecycle, defaults/style/format, count/values and error atomicity, immutable replay, primitive/public geometry and renderer parity, installed consumer.
- Evidence: `test/unit/actions/guides/parallel-axis-lifecycle.test.js`, `test/unit/actions/guides/parallel-axis-reencoding.test.js`, `test/contracts/parallel-axis-types.test.js`, `test/charts/cars-parallel-coordinates/public.test.js`, `test/charts/cars-parallel-coordinates/png.render.js`.

## Shared formal types

기존 shared formatter와 선언은 동일한 grouped numeric `","`/`,.0f`~`,.12f` 및 UTC weekday `%a`를
지원한다. Grouped numeric은 quantitative field 전용이며 grouped percent/scientific은 지원하지 않는다.
원본 값·domain·tick 위치는 바꾸지 않는다. Runtime evidence: `test/unit/grammar/value-format.test.js`;
declaration evidence: `test/contracts/value-format-types.test.js`.

```typescript
type AxisPositionX = "bottom" | "top";
type AxisPositionY = "left" | "right";
type TimeAxisDirective = "Y" | "m" | "d" | "b" | "a" | "H" | "M" | "S" | "L";
type TimeAxisFormatString = `${string}%${TimeAxisDirective}${string}`;
type ValueFormatDigit = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
type ValueFormatPrecision = ValueFormatDigit | 10 | 11 | 12 | `0${ValueFormatDigit}`;
type NumericFormatString = `.${ValueFormatPrecision}${"f" | "%" | "e"}` | "," | `,.${ValueFormatPrecision}f`;
type AxisFormatString = NumericFormatString | TimeAxisFormatString;
type TickValue = string | boolean | Finite;
type TickOptions = {
  strokeDash?: readonly NonNegativeFinite[];
  strokeDashMap?: readonly { value: TickValue; strokeDash: readonly NonNegativeFinite[] }[] | "auto";
  length?: NonNegativeFinite;
  color?: NonEmptyString;
  lineWidth?: NonNegativeFinite;
};
type LabelOptions = {
  align?: "left" | "center" | "right";
  offset?: NonNegativeFinite;
  format?: "auto" | "ticks" | { decimals: NonNegativeInteger } | AxisFormatString;
  color?: NonEmptyString;
  fontSize?: PositiveFinite;
  fontFamily?: NonEmptyString;
  fontWeight?: FontWeight;
};
type TickAndLabelOptions = {
  count?: PositiveInteger;
  values?: readonly TickValue[];
  ticks?: TickOptions;
  labels?: LabelOptions;
};
type AxisTitleOptions<P extends string> = TextStyle & {
  text?: NonEmptyString;
  position?: P;
  at?: "start" | "center" | "end" | Finite;
  offset?: Finite;
  alongOffset?: Finite;
  align?: "left" | "center" | "right";
  baseline?: "top" | "hanging" | "middle" | "alphabetic" | "ideographic" | "bottom";
  rotation?: RotationInput;
};
type CompleteAxisOptions<P extends string> = {
  underlay?: boolean;
  offset?: NonNegativeFinite;
  scale?: UserId;
  coordinate?: UserId;
  position?: P;
  line?: false | { color?: NonEmptyString; lineWidth?: NonNegativeFinite };
  ticksAndLabels?: false | TickAndLabelOptions;
  title?: false | AxisTitleOptions<P>;
};
```

## `createAxes`

### Cartesian frame and text placement

Complete Cartesian creators (`createXAxis`, `createYAxis`, nested `createAxes` and
`createGuides.axes`) and whole-axis editors accept `offset`: finite non-negative outward
logical pixels, creation default0, edit omission preserves the stored value, explicit0
restores the plot edge. One `guideConfigs.axis[channel].frame.offset` owns that intent.
Line, ticks, labels and title move together; all local component offsets remain relative
to that frame. Marks, scale range, plot dimensions and grids remain fixed. Changing side
applies the same distance in its new outward direction; component recreation inherits it.

Cartesian title `offset` now accepts finite signed logical pixels: positive outward and
negative inward. Its omitted inferred placement remains unchanged; an explicit number
disables inference. To restore inference remove/recreate the title without offset.
`alongOffset` defaults0 and moves X titles screen-right or Y titles screen-down for
positive values, independent of side and reversed scales. Resolve scale-domain `at`
first; numeric `at` remains a domain value. Rotation is around the translated anchor.

Title `align` is left/center/right (defaultcenter), `baseline` is
top/hanging/middle/alphabetic/ideographic/bottom (defaultmiddle), applied in the local text
frame before rotation. For multiline text top/hanging/alphabetic anchor the first line,
bottom/ideographic anchor the last line, middle centers the whole block; spacing remains
1.2×fontSize. Omitted edits preserve explicit style; explicitcenter/middle/alongOffset0
restore those defaults. These same options reach complete/whole/focused creation/editing.

Cartesian labels accept explicit local-before-rotation `align` left/center/right. Creation
omission keeps side/rotation/flush inference; edit omission preserves prior intent. Explicit
align supersedes inferred anchoring while retaining the previous resolved label positions,
values, offsets, format/maps, wrapping and stored flush intent. Side changes preserve explicit
align. Removing/recreating labels without align restores inference; no auto/null reset literal
is added. Bounds are recomputed for the final glyph alignment and rotation.

Finite/enum validation, measured Canvas/own-label-title collisions, immutable failure,
refresh/Canvas/theme/facet and persistence apply to every new option. Inward titles do not
introduce a new mark-overlap prohibition or automatic fit mode. Legacy no-option output
remains identical. Evidence: `axis-text-placement.test.js`, `axis-frame-offset.test.js`
under `test/unit/actions/guides/`, with independent `test/oracles/cartesian-axis-geometry.js`.

### Cartesian tick dash values

Cartesian tick component creation/whole/group/focused editing accepts uniform
`strokeDash` and typed `strokeDashMap:[{value,strokeDash}]`. A pattern is an even-length
array of finite non-negative numbers; `[]` is solid. Default omission preserves legacy
solid graphics and editing omission preserves stored intent. Map matches use raw typed
tick identity (`1` differs from `"1"`; `0` equals `-0`), overriding only the uniform
pattern; unmatched entries remain stored for refresh and create no ticks.
`strokeDashMap:"auto"` or `[]` removes only the map. Duplicate typed values, unknown keys,
null/nonfinite keys and invalid patterns fail atomically. Maps/patterns use the generated-item
budget. Native guide ownership, Canvas/scale/data/facet refresh and persistence retain these
styles. Polar/Parallel tick options are unchanged. Evidence:
`test/unit/actions/guides/guide-dash-styling.test.js`.

- Signature: `createAxes({ coordinate?, x?, y?, theta?, radius? })`
- `coordinate.id`: existing coordinate ID. 생략하면 encoded Cartesian layers가 참조하는 유일한 ID를 추론한다.
- `coordinate.type`: `"auto" | "cartesian" | "polar" | "parallel"`, 기본값 `"auto"`; stored type assertion이다.
  Explicit ID/type assertion과 selected family가 충돌하면 하위 axis action 전에 거부한다.
  이종 family의 channel option은 `false`를 포함해 무시하지 않고 거부한다.
- `x`, `y`: `false`, `{}`, 또는 complete-axis options. 생략하면 해당 encoded channel을 자동 선택하고,
  `false`는 명시적으로 끈다.
- Effect: coordinate를 만들거나 고치지 않고 stored positional layers를 읽어 selected complete axes를 만든다.
- 오류: mixed Cartesian/Polar channel, ambiguous coordinate/scale, missing stored coordinate, no selected axis를 거부한다.
- Coverage: `test/unit/actions/guides/create-axes.test.js`와 temporal/ordinal/histogram axis tests가 inference,
  opt-out, ambiguity, stored coordinate와 rematerialization을 검증한다.
- Polar coordinate는 `theta`와 `radius` complete-axis option을 사용하며 stored coordinate family로 dispatch한다.

### Formal values — `createAxes`

- Implemented: Cartesian `x`/`y`, Polar `theta`/`radius`, Parallel field axes를 stored coordinate family로 dispatch한다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createAxes`

- `coordinate.id`
  - ✅ Covered: omission with unique coordinate, explicit matching ID, unknown/ambiguous IDs.
- `coordinate.type`
  - ✅ Covered: omission/`"auto"`, `"cartesian"`, `"polar"`, `"parallel"`, 3×3 stored-type assertions,
    ID/type mismatch, 이종 channel option, unknown value와 실패 원자성.
- `x`, `y`
  - ✅ Covered: omission inference, `{}` explicit selection, `false` opt-out, nested options, neither selected error.
  - ✅ Covered: bounded multi-layer/shared-coordinate cases prove opt-out, explicit scale resolution and ambiguity
    rejection without an exhaustive layer × scale cross-product.
  - ✅ Covered: x top/y right complete-axis forwarding while preserving channel defaults.
- Polar axes use theta/radius channel options rather than x/y objects.
- Evidence: `test/unit/actions/guides/create-axes.test.js`.

## Polar guide actions

`createThetaAxis`와 `createRadialAxis`는 stored Polar coordinate와 각각 `theta`/`radius` scale을 읽어 complete
axis를 만든다. Theta axis는 outer circle, outward ticks, perimeter labels와 아래 title을 소유한다. Radial axis는
기본 `90` degree center-to-edge baseline과 perpendicular ticks, labels, title을 소유한다.
Polar label/title의 resolved text bounds가 Canvas를 벗어나거나 같은 label collection 안에서 충돌하면
`layout: "strict"`에서는 insufficient-space 오류로 전체 create/edit을 원자적으로 거부한다. 이 거부는
`reason: "label-overlap"`(충돌) 또는 `reason: "canvas-overflow"`와 `canvasOverflow`(이탈)를 싣는다. 기본 Canvas는
같은 원인으로 margin을 풀고 Canvas를 키운다(radar, rose, radial bar의 긴 label 포함). Polar에는 label
wrap/rotate/skip 폴백이 없으므로 방은 Canvas가 낸다. Continuous-theta의 같은 anchor를 공유하는
두 seam endpoint label은 이 collision 검사에서 하나의 의도된 endpoint로 취급한다.

```typescript
createThetaAxis(options?: CompletePolarAxisOptions): ChartProgram;
createRadialAxis(options?: CompleteRadialAxisOptions): ChartProgram;
editThetaAxis(options: EditPolarAxisOptions): ChartProgram;
editRadialAxis(options: EditPolarAxisOptions & { angle?: number }): ChartProgram;
```

- `scale`, `coordinate`는 unique stored encoding에서 추론한다.
- `ticksAndLabels.count` 기본값은 theta `6`, radius `5`이며 `values`와 mutually exclusive다.
- `angle`은 public Polar degree convention을 사용하며 radial component/aggregate create와 aggregate edit가 소유한다. Theta는 받지 않는다.
- `line`/`ticksAndLabels`/`title: false`는 생성 시 생략하고 편집 시 existing component를 제거한다. Optional component lifecycle을 따른다.
- Focused line/ticks/labels/title actions는 raw graphic target 없이 같은 stored resource를 변경한다.
- Inferred title은 encoding field/title을 읽는다. Canvas, scale, encoding revision은 모든 component를
  deterministic하게 rematerialize한다.
- `removeThetaAxis`와 `removeRadialAxis`는 semantic/config/concrete resource 전체를 제거한다.
- Evidence: `test/unit/actions/guides/polar-axis-actions.test.js`, `test/charts/polar-guides/`.

## `createThetaAxis`

Complete theta-axis aggregate; options follow the Polar guide contract above.

### Formal values — `createThetaAxis`

- Implemented: `createThetaAxis(options?: CompletePolarAxisOptions)`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createThetaAxis`

- ✅ Covered: inferred/explicit resources, count/values, style, title, duplicate and invalid input.
- No proposal; Evidence: `test/unit/actions/guides/polar-axis-actions.test.js`.

## `createRadialAxis`

Complete radius-axis aggregate with public-degree `angle`.

### Formal values — `createRadialAxis`

- Implemented: `createRadialAxis(options?: CompleteRadialAxisOptions)`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createRadialAxis`

- ✅ Covered: default/arbitrary angle, inferred resources, components, title opt-out and invalid input.
- No proposal; Evidence: `test/unit/actions/guides/polar-axis-actions.test.js`.

## `editThetaAxis`

Edits selected existing theta-axis components through focused children.

### Formal values — `editThetaAxis`

- Implemented: `editThetaAxis(options: Omit<EditPolarAxisOptions, "angle">)`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editThetaAxis`

- ✅ Covered: line, ticks, labels, combined ticks/labels and title routing.
- No proposal; Evidence: `test/unit/actions/guides/polar-axis-actions.test.js`.

## `editRadialAxis`

Edits selected radius-axis components; `angle` rematerializes every existing component.

### Formal values — `editRadialAxis`

- Implemented: `editRadialAxis(options: EditPolarAxisOptions)`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editRadialAxis`

- ✅ Covered: aggregate component routing and whole-axis angle movement.
- No proposal; Evidence: `test/unit/actions/guides/polar-axis-actions.test.js`.

## Polar focused component creation

Full에서 theta/radial line·ticks·labels·title을 독립적으로 생성한다. Complete axis와 같은 wrapped owner·defaults·schema·materialization을 사용한다. Basic에는 노출하지 않는다. Existing component 생성은 오류이며 대응 focused edit는 existing component를 요구한다. 전체 remove 뒤 원하는 component만 다시 생성할 수 있다.

기존 semantic axis binding이 있으면 scale/coordinate를 계승하고, 없으면 compatible Polar encoding에서 유일하게 추론한다. 모호한 resource는 explicit ID를 요구한다. Theta create는 angle과 radial-only position을 거부한다. Radial create의 angle은 유한 degrees, 생략 시 기존 aggregate angle 또는 기본 90이다. 이미 생성한 component와 다른 angle은 오류이며 변경은 editRadialAxis가 소유한다. Label/title을 첫 component로 생성해도 요청한 angle로 bounds와 geometry를 검증한다.

Ticks/labels의 count와 values는 배타적이고 같은 existing mode/default owner를 사용한다. Title text는 stored field/title에서 추론한다. Typography·offset·line style은 대응 focused editor의 값과 검증을 재사용한다. Invalid options/bindings/style/space, duplicate resource는 이전 program과 입력을 보존하는 atomic failure다. Scale/Canvas/encoding 편집은 생성 순서와 무관하게 같은 owner를 rematerialize한다.

## `createThetaAxisLine`

- Signature: `createThetaAxisLine(options?: CreateThetaAxisLineOptions): ChartProgram`.
- Behavior and defaults: Polar focused component creation above and the corresponding focused editor below.

### Formal values — `createThetaAxisLine`

- Implemented: missing theta line creation with inferred/explicit scale and coordinate and the corresponding style options; angle is not accepted.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createThetaAxisLine`

- ✅ Covered: full/Basic classification, independent creation and aggregate equivalence, create order, restore, resource/style errors, angle ownership, scale/Canvas replay and immutability.
- Evidence: `test/unit/actions/guides/polar-component-creation.test.js`, `test/contracts/polar-component-types.test.js`, `test/unit/actions/guides/polar-axis-actions.test.js`.

## `createRadialAxisLine`

- Signature: `createRadialAxisLine(options?: CreateRadialAxisLineOptions): ChartProgram`.
- Behavior and defaults: Polar focused component creation above and the corresponding focused editor below.

### Formal values — `createRadialAxisLine`

- Implemented: missing radial line creation with inferred/explicit scale and coordinate and the corresponding style options, optional shared radial angle.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createRadialAxisLine`

- ✅ Covered: full/Basic classification, independent creation and aggregate equivalence, create order, restore, resource/style errors, angle ownership, scale/Canvas replay and immutability.
- Evidence: `test/unit/actions/guides/polar-component-creation.test.js`, `test/contracts/polar-component-types.test.js`, `test/unit/actions/guides/polar-axis-actions.test.js`.

## `createThetaAxisTicks`

- Signature: `createThetaAxisTicks(options?: CreateThetaAxisTicksOptions): ChartProgram`.
- Behavior and defaults: Polar focused component creation above and the corresponding focused editor below.

### Formal values — `createThetaAxisTicks`

- Implemented: missing theta ticks creation with inferred/explicit scale and coordinate and the corresponding style options; angle is not accepted; count and values are exclusive.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createThetaAxisTicks`

- ✅ Covered: full/Basic classification, independent creation and aggregate equivalence, create order, restore, resource/style errors, angle ownership, scale/Canvas replay and immutability.
- Evidence: `test/unit/actions/guides/polar-component-creation.test.js`, `test/contracts/polar-component-types.test.js`, `test/unit/actions/guides/polar-axis-actions.test.js`.

## `createRadialAxisTicks`

- Signature: `createRadialAxisTicks(options?: CreateRadialAxisTicksOptions): ChartProgram`.
- Behavior and defaults: Polar focused component creation above and the corresponding focused editor below.

### Formal values — `createRadialAxisTicks`

- Implemented: missing radial ticks creation with inferred/explicit scale and coordinate and the corresponding style options, optional shared radial angle; count and values are exclusive.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createRadialAxisTicks`

- ✅ Covered: full/Basic classification, independent creation and aggregate equivalence, create order, restore, resource/style errors, angle ownership, scale/Canvas replay and immutability.
- Evidence: `test/unit/actions/guides/polar-component-creation.test.js`, `test/contracts/polar-component-types.test.js`, `test/unit/actions/guides/polar-axis-actions.test.js`.

## `createThetaAxisLabels`

- Signature: `createThetaAxisLabels(options?: CreateThetaAxisLabelsOptions): ChartProgram`.
- Behavior and defaults: Polar focused component creation above and the corresponding focused editor below.

### Formal values — `createThetaAxisLabels`

- Implemented: missing theta labels creation with inferred/explicit scale and coordinate and the corresponding style options; angle is not accepted; count and values are exclusive. Categorical theta는 typed `labelMap?: DisplayLabelMap | "auto"`를 지원한다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createThetaAxisLabels`

- ✅ Covered: full/Basic classification, independent creation and aggregate equivalence, create order, restore, categorical typed display map/reset, continuous-theta rejection, resource/style errors, angle ownership, scale/Canvas replay and immutability; 기본 Canvas에서 긴 theta label의 Canvas 성장과 `layout: "strict"`의 거부.
- Evidence: `test/unit/actions/guides/polar-component-creation.test.js`, `test/contracts/polar-component-types.test.js`, `test/unit/actions/guides/polar-axis-actions.test.js`.

## `createRadialAxisLabels`

- Signature: `createRadialAxisLabels(options?: CreateRadialAxisLabelsOptions): ChartProgram`.
- Behavior and defaults: Polar focused component creation above and the corresponding focused editor below.

### Formal values — `createRadialAxisLabels`

- Implemented: missing radial labels creation with inferred/explicit scale and coordinate and the corresponding style options, optional shared radial angle; count and values are exclusive.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createRadialAxisLabels`

- ✅ Covered: full/Basic classification, independent creation and aggregate equivalence, create order, restore, resource/style errors, angle ownership, scale/Canvas replay and immutability.
- Evidence: `test/unit/actions/guides/polar-component-creation.test.js`, `test/contracts/polar-component-types.test.js`, `test/unit/actions/guides/polar-axis-actions.test.js`.

## `createThetaAxisTitle`

- Signature: `createThetaAxisTitle(options?: CreateThetaAxisTitleOptions): ChartProgram`.
- Behavior and defaults: Polar focused component creation above and the corresponding focused editor below.

### Formal values — `createThetaAxisTitle`

- Implemented: missing theta title creation with inferred/explicit scale and coordinate and the corresponding style options; angle is not accepted.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createThetaAxisTitle`

- ✅ Covered: full/Basic classification, independent creation and aggregate equivalence, create order, restore, resource/style errors, angle ownership, scale/Canvas replay and immutability.
- Evidence: `test/unit/actions/guides/polar-component-creation.test.js`, `test/contracts/polar-component-types.test.js`, `test/unit/actions/guides/polar-axis-actions.test.js`.

## `createRadialAxisTitle`

- Signature: `createRadialAxisTitle(options?: CreateRadialAxisTitleOptions): ChartProgram`.
- Behavior and defaults: Polar focused component creation above and the corresponding focused editor below.

### Formal values — `createRadialAxisTitle`

- Implemented: missing radial title creation with inferred/explicit scale and coordinate and the corresponding style options, optional shared radial angle.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createRadialAxisTitle`

- ✅ Covered: full/Basic classification, independent creation and aggregate equivalence, create order, restore, resource/style errors, angle ownership, scale/Canvas replay and immutability.
- Evidence: `test/unit/actions/guides/polar-component-creation.test.js`, `test/contracts/polar-component-types.test.js`, `test/unit/actions/guides/polar-axis-actions.test.js`.

## `editThetaAxisLine`

### Formal values — `editThetaAxisLine`

- Implemented: `editThetaAxisLine({ color?, lineWidth? } = {})`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editThetaAxisLine`

- ✅ Covered: default rematerialization and partial style edit.
- No proposal; Evidence: Polar axis unit tests.

## `editRadialAxisLine`

### Formal values — `editRadialAxisLine`

- Implemented: `editRadialAxisLine({ color?, lineWidth? } = {})`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editRadialAxisLine`

- ✅ Covered: partial style edit and aggregate angle rematerialization.
- No proposal; Evidence: Polar axis unit tests.

## `editThetaAxisTicks`

### Formal values — `editThetaAxisTicks`

- Implemented: `editThetaAxisTicks({ count?, values?, length?, color?, lineWidth? } = {})`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editThetaAxisTicks`

- ✅ Covered: count/value replacement, geometry and style.
- No proposal; Evidence: Polar axis unit tests.

## `editRadialAxisTicks`

### Formal values — `editRadialAxisTicks`

- Implemented: `editRadialAxisTicks({ count?, values?, length?, color?, lineWidth? } = {})`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editRadialAxisTicks`

- ✅ Covered: count/value replacement and angle-aware geometry.
- No proposal; Evidence: Polar axis unit tests.

## `editThetaAxisLabels`

### Formal values — `editThetaAxisLabels`

- Implemented: `editThetaAxisLabels({ count?, values?, offset?, format?, color?, fontSize?, fontFamily?, fontWeight?, labelMap? } = {})`; `labelMap`은 categorical theta 전용이고 `"auto"`는 map만 제거한다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editThetaAxisLabels`

- ✅ Covered: tick synchronization, typed display mapping/reset, continuous rejection, formatting, alignment and style.
- No proposal; Evidence: Polar axis unit tests.

## `editRadialAxisLabels`

### Formal values — `editRadialAxisLabels`

- Implemented: `editRadialAxisLabels({ count?, values?, offset?, format?, color?, fontSize?, fontFamily?, fontWeight? } = {})`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editRadialAxisLabels`

- ✅ Covered: values, offset, style and angle-aware geometry.
- No proposal; Evidence: Polar axis unit tests.

## `editThetaAxisTitle`

### Formal values — `editThetaAxisTitle`

- Implemented: `editThetaAxisTitle({ text?, offset?, color?, fontSize?, fontFamily?, fontWeight? } = {})`.
- 명시적 hard break와 빈 줄을 concrete lines로 보존하며 전체 경계로 공간을 검증한다. Radial title도 같다. 근거: `test/unit/actions/guides/categorical-hard-breaks.test.js`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editThetaAxisTitle`

- ✅ Covered: inferred/explicit text, offset and appearance.
- No proposal; Evidence: Polar axis unit tests.

## `editRadialAxisTitle`

### Formal values — `editRadialAxisTitle`

- Implemented: `editRadialAxisTitle({ text?, position?: "inside" | "outside", offset?, color?, fontSize?, fontFamily?, fontWeight? } = {})`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editRadialAxisTitle`

- ✅ Covered: inferred/explicit text, default inside midpoint, explicit outside endpoint placement, offset,
  appearance, angle movement, invalid position and immutable round-trip.
- No proposal; Evidence: Polar axis unit tests.

## `removeThetaAxis`

### Formal values — `removeThetaAxis`

- Implemented: `removeThetaAxis({ scale?, coordinate? } = {})`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeThetaAxis`

- ✅ Covered: complete removal, immutable prior state and missing-resource no-op.
- No proposal; Evidence: Polar axis unit tests.

## `removeRadialAxis`

### Formal values — `removeRadialAxis`

- Implemented: `removeRadialAxis({ scale?, coordinate? } = {})`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeRadialAxis`

- ✅ Covered: complete removal, immutable prior state and missing-resource no-op.
- No proposal; Evidence: Polar axis unit tests.

## `createXAxis`

- Signature: `createXAxis({ id?, scale?, coordinate?, position?, offset?, underlay?, line?, ticksAndLabels?, title? })`
- Parameter contract와 effect는 Shared complete-axis contract를 따른다. x default는 bottom이다.
- Coverage: `test/unit/actions/guides/axis-actions.test.js`가 defaults, routing, coordinate와 duplicates를 검증한다.

### Formal values — `createXAxis`

- Implemented: `createXAxis(options?: CompleteAxisOptions<AxisPositionX>)`
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createXAxis`

- `scale`, `coordinate`
  - ✅ Covered: defaults, explicit IDs, missing/unused/conflicting resources.
- `position`
  - ✅ Covered: omission→`"bottom"`, explicit bottom/top, unsupported value rejection, outward top
    geometry와 top-margin validation.
- `line`, `ticksAndLabels`, `title`
  - ✅ Covered: omission/default objects, nested representative overrides, unknown nested keys, partial duplicate failure.
  - ✅ Covered: complete-axis tests forward line, ticksAndLabels and title objects atomically; leaf and aggregate tests
    cover every nested property and invalid key.
- Evidence: `test/unit/actions/guides/axis-actions.test.js`.

## `createYAxis`

- Signature: `createYAxis({ id?, scale?, coordinate?, position?, offset?, underlay?, line?, ticksAndLabels?, title? })`
- Parameter contract와 effect는 Shared complete-axis contract를 따른다. y default는 left다.
- Coverage: `test/unit/actions/guides/axis-actions.test.js`가 symmetric behavior를 검증한다.

### Formal values — `createYAxis`

- Implemented: `createYAxis(options?: CompleteAxisOptions<AxisPositionY>)`
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createYAxis`

- `scale`, `coordinate`
  - ✅ Covered: defaults, explicit IDs and conflicts.
- `position`
  - ✅ Covered: omission→`"left"`, explicit left/right, unsupported value rejection, mirrored right
    geometry와 right-margin validation.
- `line`, `ticksAndLabels`, `title`
  - ✅ Covered: defaults, representative nested overrides and invalid nested keys.
- Evidence: `test/unit/actions/guides/axis-actions.test.js`.

## `createXAxisLine`

- Signature: `createXAxisLine({ scale?, position?, color?, lineWidth? })`.
- Shared axis-line contract를 따르며 missing graphic을 만든다.
- Coverage: `test/unit/actions/guides/axis-line-actions.test.js`.

### Formal values — `createXAxisLine`

- Implemented: `createXAxisLine({ scale?: UserId; position?: AxisPositionX; color?: NonEmptyString; lineWidth?: NonNegativeFinite } = {})`
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createXAxisLine`

- `scale`: ✅ Covered default `"x"`, explicit ID, unknown/unconsumed/unresolved scale.
- `position`: ✅ Covered default/bottom/top, outward geometry and invalid values.
- `color`: ✅ Covered default, explicit non-empty, empty/non-string rejection.
- `lineWidth`: ✅ Covered default `1`, zero, positive, negative/non-finite rejection.
- Evidence: `test/unit/actions/guides/axis-line-actions.test.js`.

## `createYAxisLine`

- Signature와 contract는 x와 같고 position/geometry가 left y-axis 기준이다.
- Coverage: `test/unit/actions/guides/axis-line-actions.test.js`.

### Formal values — `createYAxisLine`

- Implemented: `createYAxisLine({ scale?: UserId; position?: AxisPositionY; color?: NonEmptyString; lineWidth?: NonNegativeFinite } = {})`
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createYAxisLine`

- `scale`: ✅ Covered default `"y"`, explicit and invalid resources.
- `position`: ✅ Covered default/left/right, outward geometry and invalid values.
- `color`, `lineWidth`: ✅ Covered default/representative/boundary/invalid classes shared with x.
- Evidence: `test/unit/actions/guides/axis-line-actions.test.js`.

## `editXAxisLine`

- Signature: `editXAxisLine({ position?, color?, lineWidth? })`.
- 기존 x-axis line이 필요하고 geometry를 다시 추론한 뒤 appearance를 적용한다.
- Coverage: axis-line tests가 partial edit, invalid style와 Canvas rematerialization을 검증한다.

### Formal values — `editXAxisLine`

- Implemented: `editXAxisLine({ position?: AxisPositionX; color?: NonEmptyString; lineWidth?: NonNegativeFinite } = {})`
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editXAxisLine`

- `position`: ✅ Covered omitted/existing, bottom/top and create/edit parity.
- `color`, `lineWidth`: ✅ Covered partial edits, unchanged omissions and invalid values.
- Empty options: ✅ Covered. `{}`는 existing appearance를 유지한 채 current bounds에서 geometry를 다시 추론한다.
- Evidence: `test/unit/actions/guides/axis-line-actions.test.js`.

## `editYAxisLine`

- Signature와 edit contract는 x와 같고 y geometry를 사용한다.
- Coverage: `test/unit/actions/guides/axis-line-actions.test.js`.

### Formal values — `editYAxisLine`

- Implemented: `editYAxisLine({ position?: AxisPositionY; color?: NonEmptyString; lineWidth?: NonNegativeFinite } = {})`
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editYAxisLine`

- `position`, `color`, `lineWidth`: ✅ Covered left/right partial edits, mirrored geometry and errors.
- Evidence: `test/unit/actions/guides/axis-line-actions.test.js`.

## `createXAxisTicks`

- Shared tick create contract를 사용하며 bottom/top ticks를 각 edge 바깥쪽으로 만든다.
- Coverage: axis-tick, histogram-axis, ordinal-axis, temporal-axis tests.

### Formal values — `createXAxisTicks`

- Implemented: `createXAxisTicks({ scale?: UserId; position?: AxisPositionX; count?: PositiveInteger; values?: readonly TickValue[]; length?: NonNegativeFinite; color?: NonEmptyString; lineWidth?: NonNegativeFinite; alongOffset?: Finite } = {})`; `count | values` 중 최대 하나.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createXAxisTicks`

- `scale`: ✅ Covered default/explicit and invalid resources.
- `position`: ✅ Covered bottom/top, outward geometry, margin errors and invalid values.
- `count`: ✅ Covered omission→5, positive integer, zero/negative/non-integer, count+values conflict.
- `values`: ✅ Covered finite values/timestamps, histogram boundaries, ordinal domain/subset, out-of-domain/invalid values.
- `length`: ✅ Covered default `6`, zero, positive and negative rejection.
- `color`, `lineWidth`: ✅ Covered defaults, representatives and invalid values.
- Evidence: `test/unit/actions/guides/axis-tick-actions.test.js`, histogram/ordinal/temporal axis tests.

## `createYAxisTicks`

- Shared tick create contract를 사용하며 left/right ticks를 각 edge 바깥쪽으로 만든다.
- Coverage: axis-tick와 chart axis tests.

### Formal values — `createYAxisTicks`

- Implemented: x tick schema와 같고 `position?: AxisPositionY`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createYAxisTicks`

- `scale`, `position`, `count`, `values`, `length`, `color`, `lineWidth`
  - ✅ Covered: linear y defaults, explicit values and shared invalid classes.
  - ✅ Covered: explicit y values preserve authored order on reversed mapping and representative dense counts use the
    shared tick generator; unbounded density stress is outside the layout contract.
- ✅ Covered: right position, outward geometry and margin failure.
- Evidence: axis-tick and chart guide tests.

## `editXAxisTicks`

- Shared tick edit contract를 사용한다. Ticks가 없으면 같은 option으로 `create{X,Y}AxisTicks`에 위임한다(singular guide lifecycle).
- Coverage: `test/unit/actions/guides/axis-tick-actions.test.js`.

### Formal values — `editXAxisTicks`

- Implemented: create x tick schema에서 `scale`을 제외한다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editXAxisTicks`

- `position`: ✅ Covered bottom/top transitions and invalid values.
- `count`, `values`: ✅ Covered mode switch, mutually exclusive inputs, rematerialization and invalid domains.
- `length`, `color`, `lineWidth`: ✅ Covered partial appearance edits and invalid values.
- Evidence: `test/unit/actions/guides/axis-tick-actions.test.js`.

## `editYAxisTicks`

- x와 같은 edit contract를 y scale에 적용한다.
- Coverage: `test/unit/actions/guides/axis-tick-actions.test.js`.

### Formal values — `editYAxisTicks`

- Implemented: create y tick schema에서 `scale`을 제외한다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editYAxisTicks`

- 모든 parameter는 x edit과 같은 value classes를 사용한다.
  - ✅ Covered: representative values, mode policy and invalid options.
  - ✅ Covered: repeated count→values→count→values replacement, concrete length and immutable prior policies.
- ✅ Covered: left/right position transitions with create/edit parity.
- Evidence: axis-tick and tick-group tests.

## `createXAxisLabels`

- Shared label create contract를 사용한다.
- Coverage: axis-label, temporal/ordinal/histogram axis tests.

### Formal values — `createXAxisLabels`

- Implemented: `createXAxisLabels({ scale?: UserId; position?: AxisPositionX; count?: PositiveInteger; values?: readonly TickValue[]; labelMap?: DisplayLabelMap | "auto"; ...LabelOptions } = {})`; `count | values` 중 최대 하나이며 continuous `labelMap`의 key는 finite numeric/timestamp다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createXAxisLabels`

- `scale`, `position`, `count`, `values`
  - ✅ Covered: linear/time/ordinal modes, existing tick reuse, conflict/out-of-domain rejection.
- `offset`: ✅ Covered default `18`, zero/positive, negative rejection.
- `format`
  - ✅ Covered: `"auto"`, `{ decimals: 0 }`, positive decimals, every closed numeric/UTC token,
    invalid objects and wrong-scale rejection.
  - ✅ Covered: year/month/day/hour/minute/second spans, leap-day boundary, distinct auto labels, explicit
    coarse-format preservation와 Canvas rematerialization stability.
- `color`, `fontSize`, `fontFamily`, `fontWeight`
  - ✅ Covered: defaults, representative string/numeric weight and invalid classes.
- `labelMap`: ✅ Covered typed `1`/`"1"`, fallback, duplicate/empty labels, full replacement/reset,
  mapped-text layout and continuous-scale atomic rejection.
- Evidence: `test/unit/actions/guides/axis-label-actions.test.js`,
  `test/unit/actions/guides/axis-display-labels.test.js`, temporal/ordinal axis tests.

## `createYAxisLabels`

- Shared label create contract를 y channel에 적용한다.
- Coverage: axis-label 및 chart tests.

### Formal values — `createYAxisLabels`

- Implemented: x label schema와 같고 `position?: AxisPositionY`; categorical y의 `labelMap` 정책도 같다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createYAxisLabels`

- `scale`, `position`, `count`, `values`, `offset`, `format`, font style
  - ✅ Covered: linear y defaults, explicit/derived values, decimal formatting and conflicts.
  - ✅ Covered: numeric fontWeight 100/900 boundaries, invalid weights and left/right alignment over reversed y mapping.
- ✅ Covered: right-side alignment and shared format tokens.
- Evidence: axis-label and chart guide tests.

## `editXAxisLabels`

- Shared label edit contract를 사용한다. Labels가 없으면 같은 option으로 `create{X,Y}AxisLabels`에 위임한다(singular guide lifecycle).
- Coverage: `test/unit/actions/guides/axis-label-actions.test.js`.

- Guide offset reset: 모든 guide offset 편집은 한 단어 `"auto"`로 되돌린다(`src/actions/guides/offsetReset.js`의
  argument reader). 대상은 axis labels `offset`/`alongOffset`, ticks `alongOffset`, complete axis `offset`
  (`edit{X,Y}Axis`와 그 nested `labels`/`ticks`/`ticksAndLabels`), chart title `offset`/`alongOffset`, legend `offset`
  (`editLegend`), facet header `offset`(`editFacetHeaders`), axis title `offset`/`alongOffset`이다. `"auto"`는 저자가
  offset을 말하지 않았을 때의 값으로 읽히므로, offset을 준 뒤 `"auto"`를 말하면 두 편집 이전과 같은 chart가 그려진다.
  Trace는 저자가 쓴 `"auto"`를 그대로 보존한다. `alongOffset`으로 group이 된 legend는 group으로 남고 offset만 0이 된다.
- `wrap`은 `maxWidth` 없이도 받는다. 이때 각 label은 축 방향으로 자기가 가진 자리(band, 또는 이웃 tick까지의 간격,
  `responsiveLabelWidth`)에서 줄바꿈하고 width는 저장하지 않는다(Canvas를 따라 다시 계산). `lineHeight`만 주는 것은
  여전히 거부한다(`Axis label lineHeight requires wrap or maxWidth.`).
- Rotation 단위 규칙은 모든 rotation option에 하나다(`src/grammar/rotation.js`): bare number는 radians,
  `{ value, unit }`는 `"degrees" | "radians"`(짧은 철자 `"deg" | "rad"`)를 명시한다. 한 바퀴(2π)를 넘는 bare number는
  `invalid-value` / `reason: "rotation-unit"`으로 거부하고 details의 `expected`가 `{ value, unit: "degrees" }` 형태를
  낸다. 한 바퀴를 넘게 돌리려면 `{ value, unit: "radians" }`를 쓴다.

### Formal values — `editXAxisLabels`

- Implemented: create x label schema에서 `scale`을 제외한다. `labelMap:"auto"`는 기존 map을 제거한다.
  `offset?: NonNegativeFinite | "auto"`, `alongOffset?: Finite | "auto"`, `wrap?: "word" | "character"`(`maxWidth` 없이 가능),
  `rotation?: Finite(|v| ≤ 2π) | { value: Finite; unit: "radians" | "degrees" | "rad" | "deg" }`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editXAxisLabels`

- `position`, `count`, `values`, `offset`, `format`, color/font parameters
  - ✅ Covered: partial style edit, position transition, decimal/token format, tick conflict and Canvas
    rematerialization.
- ✅ Covered: `offset`/`alongOffset` `"auto"` reset(직접, `editXAxis` nested), `wrap` without `maxWidth`(word/character,
  넓은 Canvas에서는 줄바꿈 없음, `maxWidth:false`로 제거), 한 바퀴를 넘는 bare rotation 거부와 degrees 형태.
- Evidence: `test/unit/actions/guides/axis-label-actions.test.js`, `test/unit/actions/guides/guide-offset-reset.test.js`,
  `test/unit/grammar/rotation.test.js`.

## `editYAxisLabels`

- x와 같은 edit contract를 y channel에 적용한다.
- Coverage: `test/unit/actions/guides/axis-label-actions.test.js`.

### Formal values — `editYAxisLabels`

- Implemented: create y label schema에서 `scale`을 제외한다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editYAxisLabels`

- 모든 edit parameter
  - ✅ Covered: representative partial edits and shared invalid classes.
  - ✅ Covered: left/right position transitions and numeric format switching.
  - ✅ Covered: repeated auto→percent token→fixed decimal→auto replacement with retained y alignment/style.
- Evidence: axis-label tests.

## `createXAxisTicksAndLabels`

- Shared aggregate create contract를 x에 적용한다.
- Coverage: `test/unit/actions/guides/axis-tick-group-actions.test.js`.

### Formal values — `createXAxisTicksAndLabels`

- Implemented: `createXAxisTicksAndLabels({ scale?: UserId; position?: AxisPositionX; ...TickAndLabelOptions } = {})`
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createXAxisTicksAndLabels`

- `scale`, `position`, `count`, `values`
  - ✅ Covered: shared forwarding, count/values conflict and default inference.
- `ticks.length/color/lineWidth`, `labels.offset/format/color/fontSize/fontFamily/fontWeight`
  - ✅ Covered: representative nested overrides, unknown nested keys and independent child effects.
  - ✅ Covered: x aggregate forwarding uses the same full nested schema verified by leaf tests and complete-axis
    integration; no separate combination branch exists.
- ✅ Covered: top position and label format tokens follow leaf actions through complete-axis integration.
- Evidence: `test/unit/actions/guides/axis-tick-group-actions.test.js`.

## `createYAxisTicksAndLabels`

- Shared aggregate create contract를 y에 적용한다.
- Coverage: axis-tick-group tests.

### Formal values — `createYAxisTicksAndLabels`

- Implemented: x aggregate schema와 같고 `position?: AxisPositionY`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createYAxisTicksAndLabels`

- shared and nested parameters
  - ✅ Covered: y defaults, explicit values and trace hierarchy.
  - ✅ Covered: one y aggregate call sets every tick and label appearance leaf and verifies concrete forwarding.
- ✅ Covered: right position and label format tokens follow both y leaf actions.
- Evidence: axis-tick-group tests.

## `editXAxisTicksAndLabels`

- Shared aggregate edit contract를 x에 적용한다.
- Coverage: axis-tick-group tests가 shared/nested edit와 trace를 검증한다.

### Formal values — `editXAxisTicksAndLabels`

- Implemented: create x aggregate schema에서 `scale`을 제외하며 최소 한 option이 필요하다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editXAxisTicksAndLabels`

- `position`, `count`, `values`
  - ✅ Covered: atomic policy changes and invalid mutual use.
- `ticks`, `labels`
  - ✅ Covered: only requested child edit, both child edit and empty edit unchanged.
- ✅ Covered: top position and label format tokens follow leaf actions.
- Evidence: `test/unit/actions/guides/axis-tick-group-actions.test.js`.

## `editYAxisTicksAndLabels`

- Shared aggregate edit contract를 y에 적용한다.
- Coverage: axis-tick-group tests.

### Formal values — `editYAxisTicksAndLabels`

- Implemented: create y aggregate schema에서 `scale`을 제외하며 최소 한 option이 필요하다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editYAxisTicksAndLabels`

- shared/nested edit parameters
  - ✅ Covered: representative values, child selection and invalid options.
- ✅ Covered: right-position aggregate edit follows both leaf actions.
- Evidence: axis-tick-group tests.

## `createXAxisTitle`

- Shared title create contract를 bottom/top x-axis에 적용한다.
- Coverage: `test/unit/actions/guides/axis-title-actions.test.js`.

### Formal values — `createXAxisTitle`

- Implemented: `createXAxisTitle({ scale?: UserId; ...AxisTitleOptions<AxisPositionX> } = {})`
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createXAxisTitle`

- `text`: ✅ Covered inferred field/aggregate/density text, explicit non-empty, ambiguous/empty rejection.
- `scale`: ✅ Covered default/explicit/conflicting scale.
- `position`: ✅ Covered bottom/top, default rotation, margin failure and invalid values.
- `at`: ✅ Covered `"start" | "center" | "end"`, in-domain number and out-of-domain/invalid.
- `offset`: ✅ Covered default `42`, signed negative/zero/positive, Canvas/collision rejection.
- `rotation`: ✅ Covered default `0`, finite explicit and non-finite rejection.
- `color`, `fontSize`, `fontFamily`, `fontWeight`: ✅ Covered defaults, representatives and invalid classes.
- Evidence: `test/unit/actions/guides/axis-title-actions.test.js`.

## `createYAxisTitle`

- Shared title create contract를 left/right y-axis에 적용한다.
- Coverage: axis-title tests.

### Formal values — `createYAxisTitle`

- Implemented: `createYAxisTitle({ scale?: UserId; ...AxisTitleOptions<AxisPositionY> } = {})`
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createYAxisTitle`

- `text`, `scale`, `at`, style: ✅ Covered symmetric inference, data positions and invalid values.
- `position`: ✅ Covered left/right with default negative/positive half-turn rotations and margin failure.
- `offset`: ✅ Covered default `52`; `rotation`: ✅ Covered default `-Math.PI / 2` and explicit finite values.
- Evidence: axis-title tests.

## `editXAxisTitle`

- Shared title edit contract를 사용하며 text 또는 appearance를 immutable하게 편집한다.
- plot을 다시 만드는 편집(COMPLETE_CHARTS `editPlot`)에서 추론 제목과 요청이 쓴 제목은 field를 따르고, 저자가 쓴 제목은
  남는다. 남은 제목이 쓸 때와 다른 변수 위에 있는 동안 `inspectProgram().findings`가 `reason: "axis-title-kept"`,
  `use: "editXAxisTitle" | "editYAxisTitle"`인 info finding을 낸다. 새 text를 쓰거나 변수가 돌아오면 사라진다.
- Coverage: axis-title tests가 data-space `at`, rematerialization과 invalid values를 검증한다.

- `offset: "auto"`는 offset을 layout에 돌려준다: `inferredOffset:true`로 돌아가 labels에서 다시 측정한다.
  `alongOffset: "auto"`는 저장된 along offset을 지운다. 저자가 준 숫자 offset은 최소값이다: labels가 커지면 title은
  inferred title과 같이 바깥으로 밀리고 저장된 숫자는 유지된다(`placedTitleOffset`). 이는 채택된 layout뿐 아니라
  고정 Canvas와 exact plot에서도 편집 순서와 무관하게 적용되며(labels 편집 후 title 편집, 또는 그 반대), plot 안쪽
  (음수 offset) title과 labels가 반대편인 title은 쓴 자리에 둔다. `layout: "strict"`는 쓴 offset을 그대로 두고
  label item 위의 title을 `guide-collision`으로 거부한다. 밀린 title은 `offset-raised` (`guide-collision`)
  inspection finding으로 얼마나 밀렸는지 보고한다. Title이 label item 하나에라도 겹칠 때만 밀리며, label 사이나 행
  밖에 놓인 저자 offset은 그대로다. 밀린 title은 label ink에 따라 놓이므로 animation guide anchor가 `guide-layout`으로 보고한다. 숫자 legend offset도 같은 규칙으로 채택된 layout과 exact plot에서 최소값이며
  (`raisesAuthoredGuideOffsets`), 밀린 legend도 `offset-raised` finding(`editLegend({ offset: "auto" })`)을 남긴다.
  Evidence: `test/unit/actions/guides/axis-title-offset-minimum.test.js`.
- Labels에서 측정하는 title(`offset: { from: "labels", gap }`)은 자기 쪽 axis side의 label ink에서 측정한다. 그 side에
  label ink가 없으면(labels 제거, 모든 label이 빈 문자열, labels가 반대편) title은 남아서 그 side의 ticks 끝, ticks도
  없으면 axis line에서 `gap`만큼 떨어져 측정한다(`axisRelativeTitleOffset`). 요청은 그대로 저장되어 labels가 돌아오면
  다시 labels에서 측정한다. (이전에는 `Remove the label-relative axis title together with its labels.`,
  `Label-relative title offset requires labels on the same axis side.`, `... requires nonempty axis labels.`로 거부했다.)
  Animation은 이런 title을 label dependency 없이 layout 변화로 처리한다(`reason: "guide-layout"`).

### Formal values — `editXAxisTitle`

- Implemented: create x title schema에서 `scale`을 제외한다. `offset?: Finite | { from: "labels"; gap: NonNegativeFinite } | "auto"`,
  `alongOffset?: Finite | "auto"`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editXAxisTitle`

- `text`, `position`, `at`, `offset`, `rotation`, style
  - ✅ Covered: semantic text edit, graphical-only appearance edit, data-space relocation, invalid values.
- ✅ Covered: bottom/top position transitions follow `createXAxisTitle`.
- ✅ Covered: `"auto"` reset(숫자, label-relative, `alongOffset`, `editXAxis` nested, 손대지 않은 title에서는 no-op),
  authored offset이 최소값(x/y, 편집 순서 무관), label-relative title의 labels 제거·복원·ticks 제거.
- Evidence: axis-title tests, `test/unit/actions/guides/guide-offset-reset.test.js`.

## `editYAxisTitle`

- x와 같은 edit contract를 y-axis에 적용한다.
- Coverage: axis-title tests.

### Formal values — `editYAxisTitle`

- Implemented: create y title schema에서 `scale`을 제외한다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editYAxisTitle`

- 모든 edit parameter
  - ✅ Covered: representative semantic/graphical edits and rematerialization.
  - ✅ Covered: inferred rotation follows left/right position edits while explicit rotation wins.
  - ✅ Covered: repeated data-space/string `at` edits retain explicit rotation while immutable earlier titles preserve
    their locations.
- Evidence: axis-title tests.

## `editXAxis`

- Signature: `editXAxis({ target?, position?, offset?, underlay?, line?, ticks?, labels?, ticksAndLabels?, title? })`; each component accepts its
  existing edit object or `false`.
- Existing x-axis leaf resources를 선택해 편집하거나 제거하는 aggregate facade다. `position`은 제거되지 않은 existing
  line, ticks/labels와 title 전체에 공유된다. `ticksAndLabels`는 standalone `ticks`/`labels`와 함께 쓸 수 없다.
- `line: false`, `ticks: false`, `labels: false`, `title: false`는 matching materialization config와 concrete graphic을
  함께 제거하며 title은 semantic title leaf도 제거한다. `ticksAndLabels: false`는 existing ticks와 labels 모두를
  요구하고 함께 제거한다.
- Aggregate는 complete operation plan을 immutable speculative branch에서 preflight한 뒤 실제 child trace를 한 번만
  기록한다. Object edit는 wrapped leaf action, removal은 `editSemantic({ remove: true })`와
  `editGraphics({ remove: true })`를 사용한다. 마지막 component 제거는 wrapped `removeXAxis`가 empty axis semantic과
  config를 정리한다.
- Whole-axis sibling edit는 기존 prospective materialization plan을 공유한다. Numeric title도 같은 owner의 최종 frame 위치와 labels를 비교하며 실제 최종 충돌과 focused label-only 충돌은 계속 atomic reject한다.
- Retained scale, coordinate, mark encoding, source data와 opposite axis는 보존한다. Removed config/graphic은 Canvas 또는
  scale rematerialization plan에 다시 들어가지 않으며 ordinary component/complete-axis create action으로 복원한다.
- Errors: empty/unknown/nested-invalid options, group/leaf combination, requested missing edit/removal leaf,
  leaf value/layout validation failure. 실패는 returned partial state나 trace를 만들지 않는다.
- `title`은 문자열로도 받는다: `title: "Country"`는 `title: { text: "Country" }`다. Cartesian `create*Axis`/`edit*Axis`,
  `createAxes`/`createGuides`의 축 option, plot facade의 `guides.axes`, Polar 축 action이 같은 규칙을 쓴다
  (`src/actions/guides/axes/words.js`). Parallel 축은 object만 받는다.
- 축이 하나도 없는 상태에서 frame option(`position`, `offset`, `underlay`)만 주면 그 값으로 complete axis를 만든다
  (`editYAxis({ position: "right" })`). Component를 지정한 요청은 기존대로 그 leaf가 없으면 만든다.

### Formal values — `editXAxis`

- Implemented: `editXAxis(options: EditAxisOptions<AxisPositionX>)`, where each component is `false | ExistingEditOptions`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editXAxis`

- ✅ Covered: shared top position, grouped label formatting, title offset, leaf trace and earlier-program immutability.
- ✅ Covered: every x leaf/group removal, retained state, last-component cleanup, recreate and Canvas/scale replay.
- ✅ Covered: empty, unknown nested, missing removal, mutually ambiguous tick options and aggregate failure atomicity.
- ✅ Covered: string title on Cartesian, facade and Polar axis actions; frame-only edit of a missing axis creates it
  (`test/unit/actions/charts/plot-handover.test.js`, `test/unit/actions/guides/axis-frame-offset.test.js`).
- No proposal; Evidence: `test/unit/actions/guides/axis-actions.test.js`,
  `test/unit/actions/guides/axis-component-lifecycle.test.js` and axis lifecycle render/browser contracts.

## `editYAxis`

- x facade와 같은 object/`false` edit/removal, complete preflight, last-component cleanup과 recreate contract를
  left/right y-axis에 적용한다.

### Formal values — `editYAxis`

- Implemented: `editYAxis(options: EditAxisOptions<AxisPositionY>)`, where each component is `false | ExistingEditOptions`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editYAxis`

- ✅ Covered: right position, standalone labels, title offset/text, leaf hierarchy and exact Gate parity.
- ✅ Covered: every y leaf/group removal, retained resource preservation, complete cleanup, recreate and stale-replay absence.
- No proposal: scale and coordinate rebinding remain outside the edit facade.
- Evidence: `test/unit/actions/guides/axis-actions.test.js`,
  `test/unit/actions/guides/axis-component-lifecycle.test.js` and axis lifecycle render/browser contracts.

## `removeXAxis`

- Signature: `removeXAxis({ coordinate?, scale? } = {})`.
- Existing x-axis semantic branch, four concrete axis components and stored guide config를 함께 제거한다.
- Optional selector는 제거할 resource와 정확히 일치해야 한다. 제거할 axis가 없으면 chart를 그대로 반환한다(LIFECYCLE.md). Mark, scale,
  coordinate와 independently shared resources는 보존한다.
- `context.currentGuide`가 제거된 axis를 가리키면 해당 transient pointer를 함께 비운다.

### Formal values — `removeXAxis`

- Implemented: `removeXAxis(options?: { coordinate?: UserId; scale?: UserId })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeXAxis`

- ✅ Covered: inferred target, explicit scale mismatch, complete semantic/graphic/config cleanup, immutability.
- Evidence: `test/unit/actions/guides/remove-guides.test.js` and Roadmap 3 focused-editing Gate.

## `removeYAxis`

- `removeXAxis`와 같은 complete resource-removal contract를 y-axis에 적용한다.

### Formal values — `removeYAxis`

- Implemented: `removeYAxis(options?: { coordinate?: UserId; scale?: UserId })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeYAxis`

- ✅ Covered: inferred target and complete cleanup in the shared removal suite and Gate.
- Evidence: `test/unit/actions/guides/remove-guides.test.js`.

## Exact-inner Canvas guide layout

Canvas `plot` 모드에서는 label offset이 plot edge와 가장 가까운 측정 text edge 사이 간격이다.
회전된 x label은 바깥 방향의 text 끝점을 anchor로 사용한다. 같은 회전각의 label rectangle을
공통 회전 좌표계에서 비교하여 실제로 떨어진 대각선 label을 bounding-box overlap으로 거부하지 않는다.
모든 fontSize의 inferred rotated y-axis title offset이 Canvas edge에 제한될 때 estimated text box 바깥에 `fontSize / 4` ink clearance를 남긴다. 단, 추가 reserve가 실제 label item과 충돌하면 기존 Canvas-fit offset을 유지하여 새 label 충돌을 만들지 않는다. `fitCanvas`의 margin 탐색은 inferred ink reserve를 유지할 수 있는 배치를 선택한다. middle baseline과 회전에서 실제 glyph ink가 1em box를 넘는 경우를 위한 기존 fit 보정이다. Explicit offset, 충분한 margin의 preferred offset, typography, plot 크기는 바꾸지 않는다. Font/Canvas replay와 저장·복원도 inferred marker를 재사용한다. Evidence: `test/unit/actions/guides/axis-title-inferred-ink-clearance.test.js`.

Wrapped line은 같은 원본 label group으로 처리한다. 자동 axis title offset은 기존 margin에
제한되지 않으며 측정 overflow를 Canvas guide transaction이 수용한다. 명시적 overlap:error와
실제 label 충돌은 여전히 오류다. 고정 외부 Canvas 동작은 변경하지 않는다.
Evidence: `test/unit/actions/canvas/inner-plot-size.test.js`.

## Cartesian axis underlays

Complete Cartesian create/edit actions accept `underlay?: boolean`; aggregate axes, guides and chart facades
reuse that complete option. Focused components and Polar/Parallel axes do not accept it. Default omission/false
keeps ordinary axes after marks. True paints all retained components before ordinary marks, after nonpositive
Cartesian grids and an underlay border. Positive grids retain their own rank after marks. Overlay border and
axes keep their existing front tier. Axis owner order and its existing component order are retained; ordinary
marks, regression bands/lines and unowned graphics retain their relative order.

Edit omission/undefined preserves the policy; false removes the optional canonical frame intent.
It is stored once as `guides.axis[id].frame.underlay?: true` beside the independent optional frame offset.
Editing either field preserves the other. Empty frames disappear. The returned concrete scene changes only
its existing child permutation; graph IDs, parents, properties, items, clips and object declaration order stay
intact. Removing an axis removes its policy; restoring a missing component follows its retained owner.
Source, data, scales, Canvas, theme, metrics, facet/concat snapshots and editable persistence retain placement.
Invalid requests fail atomically. No renderer reads axis intent.

Evidence: `test/unit/actions/guides/plot-underlays.test.js`, `test/unit/layout/plot-draw-order.test.js`,
`test/unit/actions/primitives/graphic-child-order.test.js`, and `test/charts/plot-guide-underlays/`.

## `editAxes`

- 사용자 승인: 2026-10-19 “ggaction 받아서 editAxes 구현해서 쓰자” 요청. 기존 channel editor의 option 계약을 그대로 묶는 aggregate이며 새 state owner나 rendering 경계는 없다.
- Signature: `editAxes(options: EditAxesOptions): ChartProgram`.
- `x`, `y`, `theta`, `radius`, `parallel`은 해당 기존 editor의 option object다. 생략/false는 보존하며 하나 이상 실제 edit가 필요하다. x/y array는 각 entry에 `target`이 필수이고 parallel array는 기존 `field`/`target` 선택을 사용한다. 빈 array, 중복 선택, theta/radius array는 거부한다.
- 기존 axis/component만 수정한다. Resource binding, 누락/모호성, appearance, component 제거는 소유 editor 계약을 따른다. Scale/coordinate 재바인딩이나 guide 생성을 하지 않는다.
- 전체 immutable speculative preflight와 하나의 guide layout transaction으로 최종 상태를 검증한다. 이전 program과 caller input은 불변이다. Trace에는 editAxes 하나와 실제 channel edit children이 남는다.

### Formal values — `editAxes`

- Implemented: `editAxes({ x?, y?, theta?, radius?, parallel? })`; each value is `false | ExistingAxisEditOptions`, with named x/y and parallel arrays as declared above.

### Value coverage — `editAxes`

- Proposed (NOT IMPLEMENTED): —
- ✅ Covered: Cartesian multi-axis edits, named arrays, Polar/Parallel delegation, missing/invalid edits, atomic failure, immutable state, trace grouping, public declarations and inspection.
- Evidence: `test/unit/actions/guides/edit-axes.test.js`.

- Axis title의 statistical provenance는 row-preserving filter/markFilter를 통과하여 가장 가까운 지원 transform을 읽는다. Box measure revision 뒤 category filtering도 원본 measure title을 유지한다.

## Retained visibility

전체 Cartesian/Polar 축 편집과 `editParallelAxis`는 `visible?: boolean`을 받는다. `line`, `ticks`, `labels`, `title` 및 ticksAndLabels의 ticks/labels에도 같은 옵션을 지원한다. false는 스타일과 상대 anchor geometry를 유지하며 paint만 숨기고, true는 복원한다. 생략은 기존 값을 유지하며 전체 축을 켜도 별도로 숨긴 라벨은 그대로다. `editAxes`는 각 선택 owner에 전달한다. 생성 옵션은 바뀌지 않는다. 비 Boolean은 원자적으로 거부한다. 자동 guide, scale/Canvas replay, editable persistence에서 유지한다.

검증: `test/unit/actions/guides/guide-visibility.test.js`, `test/contracts/guide-visibility-types.test.js`.

Categorical Parallel labels accept typed `labelMap` in `labels` or `ticksAndLabels.labels`; auto clears it and omission preserves it. Hard breaks use one semantic tick with concrete line geometry. See `test/unit/actions/guides/categorical-hard-breaks.test.js`.

## Polar·Parallel 텍스트 정렬

Polar labels/title과 Parallel field-axis labels/title은 `align?: "left" | "center" | "right"`
를 지원한다. 기존 text anchor와 rotation/offset을 유지하며 텍스트만 정렬한다.
생략은 이전 기본 동작 유지, edit 생략은 기존 값 보존이다. focused/complete/group
create 및 edit에서 동일하게 검증하며 명시 undefined/null/미지원 값은 atomic 오류다.
Canvas/data/scale replay와 저장 복원도 intent를 보존한다.
사용자 승인과 검증 범위는 앱 `docs/inline-text-alignment.md` 및
`test/unit/actions/guides/text-style-alignment.test.js`에 기록되어 있다.
