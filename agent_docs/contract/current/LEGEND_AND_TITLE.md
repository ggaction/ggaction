# Legend and title action contracts

제목과 범례의 충돌 검사는 단일 text와 줄바꿈 text collection의 실제 occupied bounds를 사용한다.
같은 edge의 chart title/subtitle, axis component와 legend group 사이 실제 겹침은 작성 순서와 무관하게 거절한다. 서로 다른 edge의 block은 이 검사에서 비교하지 않는다.

Geo shape/point/line field color and Geo point size reuse categorical, continuous, interval and size legend owners. A Geo point with both mappings infers separate color and size blocks. Their feature population and lifecycle are defined by [Geographic mappings](GEOMETRY.md#feature-color-and-size).

## Shared guide collision contract

- Color/stroke/series/gradient/interval/size/opacity/strokeWidth의 네 edge에 같은 검증을 적용한다. 같은 target의 categorical+size는 하나의 group이며 retained border도 bounds에 포함한다.
- Axis line/ticks/labels/title는 각자의 position과 실제 stroke·rotation·collection bounds를 사용한다. Axis 내부 component 제약은 axis owner가 별도로 담당한다.
- 외부 top/bottom/left/right legend의 offset을 생략하면 같은 edge의 실제 axis line/ticks/labels/title occupied bounds 뒤에 해당 family의 기존 기본 간격(categorical 8, continuous 30)을 둔다. 저장한 offset 수치는 바꾸지 않고 최종 배치에서 clearance를 계산한다. 명시한 offset(0·8·30 포함)은 계속 plot 기준이며 free `at`, plot corner와 legacy-bottom은 이 추론을 사용하지 않는다.
- Parallel dimension과 Polar theta/radius labels·title의 실제 ink bounds도 네 외부 edge의 clearance와 collision 검사에 포함한다. Title과 legend가 동일한 occupied bounds를 사용한다. Exact-inner Canvas의 title은 그 edge의 가장 바깥 guide에서16px + offset을 유지하고, categorical legend는 축에서8px 간격을 유지한다. 축 글꼴·차원 편집, 축 제거·재생성, Canvas·persistence replay가 여백을 누적하지 않고 다시 계산한다. Evidence: `test/unit/actions/guides/noncartesian-guide-clearance.test.js`, `test/unit/actions/guides/polar-legend-clearance.test.js`.
- 기본 간격의 생략 여부는 private `inferredOffset` boolean으로 보존하며 creation order, axis 편집·제거, Canvas replay, group과 저장·복원에서도 다시 계산한다. 이 marker가 없는 이전 snapshot은 고정 offset으로 보수적으로 읽는다. 잘못된 marker 타입은 저장·복원 시 거부한다.
- 서로 독립적인 legend group과 title↔axis, title↔legend, axis↔legend의 strict intersection은 오류다. 경계가 닿는 것만으로는 오류가 아니다.
- Create/edit와 Canvas/scale/dependent replay는 해당 aggregate의 최종 guide geometry를 검증한다. 실패 시 이전 program의 semantic/graphic/config/context/trace는 변하지 않는다.
- 고정 outer Canvas가 `layout: "strict"`이면 공간 부족은 오류이며 margin 또는 offset을 명시적으로 바꿔야 한다. 기본 Canvas는 CORE.md의 "Guide space on a fixed Canvas"와 "Space refusals on a default Canvas" 순서로 방을 낸다(아래 "Legend space on a default Canvas"). `createCanvas({ plot: { width, height } })`로 exact-inner sizing을 명시하면 축·범례·제목의 측정된 overflow만큼 outer margin과 Canvas가 확대되며 plot 크기는 보존한다. Legend group의 Canvas overflow도 같은 구조화된 진단으로 전달한다. 명시한 offset, free placement와 plot corner의 간격은 임의로 바꾸지 않는다. Public extension primitive의 의도된 overlay는 이 domain 검증에 포함하지 않는다.
- Chart title을 먼저 만들어도 bordered gradient/opacity를 생성·편집·재생성할 수 있으며, 동등한 최종 옵션은 title-last와 같은 graphicSpec/drawing order가 된다.
- Evidence: `test/unit/actions/guides/guide-collisions.test.js`, packed Node consumer와 동일 artifact browser Canvas/SVG.
- ✅ Side inferred clearance는 named/canonical Y axis의 실제 occupied bounds와 border/stroke를 포함하며 axis-first/legend-first, edit/remove, Canvas/data/scale/persistence, combined lane/group에서도 동일하다. Explicit offset과 무관한 edge의 기존 geometry/trace는 유지한다. Evidence: `test/unit/actions/guides/default-side-legend-offset.test.js`.

Current direct-action contracts for this domain. Shared notation and lifecycle rules live in [`../README.md`](../README.md).

`comparePrograms`는 chart title의 실제 `titleConfig`를 비교하며 text가 같아도 위치·정렬·서체 변경을 guide 수정으로 보고한다. Evidence: `test/unit/inspection.test.js`.

## Shared formal types

`gradient.opacity?: UnitInterval`은 color/stroke ramp body만 한 번 투명하게 한다.
생성 생략과 legacy 저장값의 effective 기본값은1이며 편집 생략은 기존 값을 보존한다.
0이어도 strip geometry와 layout slot은 유지하고 제목·눈금·라벨·배경·mark opacity는 바꾸지 않는다.
Mapper가 만든 paint는 그대로 보존하며 renderer가 concrete opacity를 적용한다.
`grammar/legendGradient.js`가 생성·편집·저장의 closed length/thickness/opacity 검증을 공유한다.
symbols representation은 gradient를 거부하며 gradient로 돌아올 때 기존 reset 규칙에 따라 기본값1로 돌아간다.
잘못된 수치·알 수 없는 key는 immutable action 및 복원 전에 거부한다.
Evidence: `test/unit/actions/guides/gradient-opacity.test.js`, 설치 package consumer.

```typescript
type LegendPosition = "right" | "bottom" | "top" | "left" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
type LegendAlign = "left" | "center" | "right";
type LegendDirection = "horizontal" | "vertical";
type LegendChannel = "color" | "stroke" | "strokeDash" | "strokeWidth" | "shape" | "size" | "opacity";
type LegendSymbolLayer =
  | { type: "line"; length?: NonNegativeFinite; lineWidth?: NonNegativeFinite }
  | { type: "point"; shape?: "circle"; size?: NonNegativeFinite; fill?: NonEmptyString; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite }
  | { type: "swatch"; width?: NonNegativeFinite; height?: NonNegativeFinite; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite };
type LegendBorder = false | true | {
  color?: NonEmptyString;
  lineWidth?: NonNegativeFinite;
  padding?: NonNegativeFinite;
  background?: NonEmptyString;
};
type TitlePosition = "top" | "bottom" | "left" | "right";
type TitleWrap = "word" | "character";
```

## `createLegend`

- Adding a new categorical channel to the same line target retains existing legend
  appearance. A matching field extends the combined series symbol; a different
  color/dash field uses separate color and series owners, migrating a prior
  color-only series block when necessary. Repeating an already-created channel
  still rejects. Owner identity and symbol appearance survive scale, Canvas and
  persistence replay. Evidence: `test/unit/actions/guides/independent-series-legend.test.js`.

- Combined categorical channels require the same category value set, not identical ordering.
  The first selected channel owns legend order; each channel maps category values through its
  own scale. Different sets still reject. The specialized size-shape recipe retains its own
  stricter alignment contract. Area fill/stroke are separate selectable legend blocks.
- Restated blocks: 새 block의 channels가 같은 target의 기존 block의 channels를 모두 덮으면(color legend 뒤의
  `channels: ["color", "shape"]`, size legend 뒤의 `combine: "size-shape"` 등) 기존 block을 지우고 새 block으로
  교체한다. 기존 block이 받은 설정 가운데 그 block 종류의 기본값과 다르고 이번 요청이 말하지 않은 것(position, title,
  labels, layout 등)만 새 block이 이어받는다. Block identity(`target`, `kind`, `channels`, `scales`, `field`)는 새
  요청이 정한다(`restateCategoricalLegend`, `src/actions/guides/legends/categorical/actions.js`).
- Group anchor: 같은 edge·align에 놓인 block들은 default offset이 달라도 categorical block의 offset에서 한 group을
  이룬다. 서로 다른 edge의 block을 묶어야 하면 기존 문장에 안내를 덧붙여 거부한다: `Legend blockLayout requires an
  explicit anchor when existing blocks disagree. The legend blocks of "<target>" sit at bottom and right: pass position to
  say where the group goes.` Details는 `code: "invalid-option"`, `optionPath: "position"`, `candidates`다.
  Evidence: `test/unit/actions/guides/legend-restated-blocks.test.js`.
- Continuous and discretized Arc fill participates in gradient/interval legend inference.
- Evidence: `test/unit/actions/encodings/compound-color-regressions.test.js`.


- Sampled opacity legend는 active quantitative opacity scale이 있는 Point와 Line을 지원한다.
  Line도 기존 circle sample recipe를 사용하며 constant assignment는 자신의 opacity block만 제거한다.
  한 Point에 size와 opacity만 남은 경우 channels omission은 두 기존 sampled owner의 별도 block을
  생성한다. Color를 상수로 전환한 뒤에도 자동 guides가 유지된다. Explicit opacity는 단독 channel 규칙을 유지한다.
  Evidence: `test/unit/actions/encodings/fixed-variable-appearance.test.js`.

- Signature: `createLegend({ target?, channels?, representation?, position?, blockLayout?, at?, layout?, align?, direction?, columns?, offset?, titlePosition?, title?, symbol?, labels?, titleStyle?, itemGap?, rowPadding?, titlePadding?, border?, count?, values?, gradient?, order?, overflow? })`.
- 모든 legend family의 `position`은 plot 내부 네 corner도 지원한다. Corner gradient는 vertical이며 sampled opacity는 vertical items를 사용한다. Offset은 painted border/content의
  plot 안쪽 간격이며 border padding을 추가 예약한다. 기본 vertical/1-column/top-title,
  align center다. 저자가 `columns`를 쓰지 않았으면 plot 높이에 맞춰 가장 적은 열로 감긴다. 열로 감아도 plot에 맞지
  않으면 atomic 오류이며 outer lane은 예약하지 않는다(기본 Canvas에서는 Canvas가 커진다, 아래 순서).

- `overflow.summarySymbol?: "first-hidden"`는 categorical line-only recipe에서만 허용한다.
  최종 정렬 domain의 첫 hidden value를 기존 symbol mapping으로 평가하여 summary row에
  한 개의 sample을 추가한다. 실제 domain/data/visible category label은 바꾸지 않는다.
  생략은 text-only, overflow:false와 hidden count 0은 추가 sample 없음이다.
  다른 family/point/swatch recipe 및 malformed stored policy는 원자적으로 거부한다.
  생성·편집·정렬·scale/data replay·resize·저장 복원과 실제 44-path/906-vertex 및
  29-visible/30-painted-sample 회귀는 `test/unit/actions/guides/legend-summary-symbol.test.js`가 소유한다.
- `overflow?: false | { maxItems: PositiveInteger; summary?: "ellipsis-count" }`는 categorical
  표시만 제한한다. 기본 전체 표시. 제한된 prefix 뒤 text-only `…N entries` 한 항목을 추가하며
  symbol에는 summary를 넣지 않는다. Domain/scale/data는 원본 전체를 보존하고 hidden count는
  materialized label text와 wrapped text update trace에 노출한다. Order/labelMap/scale/data 수정,
  resize, editLegend 및 overflow:false reset을 지원한다. Continuous/sampled combined와 shared
  facet promotion은 기존 edge 계약을 유지한다.
  Combined categorical/ordinal-size creation and editing forward the same overflow limit
  to both blocks, including false reset; quantitative size sampling is unchanged.
  Evidence: `test/unit/actions/guides/combined-size-legend-overflow.test.js`.
- `blockLayout?: "row" | "column" | "wrap"`과 `at?: {x:Finite,y:Finite}`는 선택된 하나의 target이 소유한 모든 범례 block의 명시적 그룹 배치다. `direction`/`columns`는 각 block 내부 items만 다루며 group 배치가 sample·글꼴·심볼·순서를 바꾸지 않는다. Target이 모호하면 명시해야 하며 첫 resource를 선택하지 않는다.
- 새 옵션 없는 기존 edge call은 기존 선택/배치를 보존한다. 새 옵션 또는 새 multi-corner가 group에 opt-in한다. 그룹의 effective placement는 target-owned group 설정이 권위이며 각 family의 intrinsic legacy position은 이를 덮어쓰지 않는다. Group의 새 member는 생략된 placement를 상속하며 명시적으로 충돌하는 anchor는 거부한다. Group layout edit는 전원을 원자적으로 옮긴다. `blockLayout`만 주었는데 기존 anchor가 여럿이면 새 position/at를 요구한다.
- `row`는 occupied top을 맞춰 한 줄, `column`은 세로 stack, `wrap`은 edge별 기존 wrapping이다. Corner wrap은 inset 폭을 사용한다. Stable family order를 유지한다. 기존 side column/top-bottom wrap은 바꾸지 않고 새 multi-corner 기본은 row, 새 free group 기본은 column이다. Corner inset8, corner block gap24, external row gap40이며 명시적 group offset은 finite/nonnegative다. Corner로 새로 들어갈 때 offset 생략은8로 정규화하며 기존 member의 normalized8/30 차이를 충돌로 보지 않는다.
- External row는 plot 폭을 넘을 수 있지만 모든 occupied content/border/stroke가 Canvas 안에 들어가야 한다. Corner group은 전체 union이 plot inset 안에 들어가야 한다. `layout: "strict"`와 exact-inner `plot`에서 공간 부족은 atomic error다. 기본 Canvas는 plot에 모자란 폭·높이(`plotShortfall`)만큼 Canvas를 키운다. 어느 경우에도 글꼴/심볼 축소·항목 생략·오른쪽 fallback은 하지 않는다.
- `at`는 occupied group top-left를 `(plot.left+x,plot.top+y)`에 고정한다. 유한한 음수도 Canvas 안에 들어가면 허용하며 누락/추가 key·NaN·Infinity는 거부한다. 같은 call의 position/align/offset과 충돌하지만 기존 normalized default는 충돌이 아니다. at edit는 edge anchor를 대체하고 position edit는 at를 해제한다. Group policy는 data/scale/Canvas/content/style 및 remove/recreate 재생을 통해 유지되며 입력/이전 program은 불변이다.
- `target`: compatible mark ID; 생략하면 current 또는 유일한 eligible mark를 추론한다. Sequential gradient는
  point와 aggregate bar를 지원한다.
- `order`: categorical 전용 `"scale" | { values: readonly CategoryValue[] } | { channel: "x"|"y"|"theta" }`.
  생략은 기존 scale domain 순서. Explicit values는 nonempty unique partial list이며 빠진 값은 source first appearance 순서로 붙이며, source에 없는 explicit scale-domain 항목도 마지막에 유지한다.
  Unknown/duplicate/non-scalar는 오류. Link는 같은 target의 같은 categorical field와 동일 category set을 요구한다.
  Policy는 semantic `guide.legend.color/series.order`에 저장하며 config에는 resolved item order만 저장한다.
  각 item의 color/shape/dash는 원래 scale에서 category 값으로 조회하므로 팔레트 배정이 바뀌지 않는다.
  Linked position scale/order 변경은 범례도 갱신한다. 연결 인코딩 제거·field/category-set 불일치는 atomic 오류이며
  먼저 `editLegend({ order: "scale" })`로 policy를 제거할 수 있다. Continuous/interval/size/stroke-width/opacity는 order를 거부한다.
  Complete chart의 nested guide 선언은 가능한 position 역할로 좁힌다: Cartesian categorical 위치는 x/y, Pie·measured radial은 theta이다. 선언된 위치가 quantitative/temporal뿐인 Line·Area·Density와 dimension 축을 사용하는 Parallel은 scale 또는 explicit values만 노출한다. 일반 createLegend/editLegend의 lower 계약은 그대로다.
- `channels`: unique compatible subset of
  `"color" | "stroke" | "strokeDash" | "strokeWidth" | "shape" | "size" | "opacity"`. 생략하면
  target의 compatible channels를 추론한다. Sequential color는 gradient, field-driven opacity는 sampled
  point block을 선택한다. Opacity는 단독 channel만 지원한다.
- Explicit channels는 생성할 content의 정확한 집합이다. Point의 `["color","shape","size"]`,
  `["color","size"]`, `["shape","size"]`는 categorical와 size를 분리 생성한다. Size가 선택되지 않으면
  이미 size encoding이 있어도 companion을 추가하지 않는다. Categorical-only에 count는 오류다.
  Point의 ordinal color/shape와 quantitative size는 채널 생략 시 실제 encoding의 전체 집합으로 추론한다.
  일곱 nonempty subset 모두 explicit 선택과 같은 semantic/config/graphic 결과이며, color+size와 shape+size도 size를 누락하지 않는다.
  Size companion을 추론할 point 후보가 여럿이면 target을 요구하며 categorical-only로 조용히 축소하지 않는다.
- Point의 inferred/explicit color-only selection은 color swatch legend를 만들고, shape 또는 composite channel
  선택은 typed point series legend를 만든다.
- Shape-only point legend는 color binding 없이도 생성·재생성한다. 다른 line의 존재는 이 경로에 영향을 주지 않는다.
  Automatic line+point recipe는 point와 line 모두 같은 color field와 scale을 공유할 때만 추론한다.
  Evidence: `test/unit/actions/guides/shape-legend-ownership.test.js` (creation, color removal, Canvas/shape-scale replay).
- Explicit `["size"]` 또는 유일한 size-only point는 categorical dispatch보다 먼저 standalone size legend를
  선택한다. Multiple size points는 explicit target을 요구한다. Standalone은 네 방향을 지원하고 combined
  point-series+size block도 네 방향을 지원한다. Continuous size scale은 실제 scale mapper로 sampled area를
  계산한다. Quantize/quantile/threshold는 모든 interval을 stable label과 scale area symbol로 표시하며
  `count`를 명시하면 오류다. Reverse는 label/domain 순서를 유지하고 area assignment만 뒤집는다.
- Ordinal size legend는 domain의 모든 category와 실제 mapped area를 표시한다. 숫자처럼 보이는 category도
  원래 문자열 표기를 유지하며 count/exact values와 numeric label format을 거부한다. Color gradient와 독립적으로
  공존하고 size scale edit, Canvas edit, persistence replay로 같은 geometry를 유지한다.
- Explicit `["strokeWidth"]` 또는 유일한 stroke-width-only line/rule은 standalone stroke-width legend를 선택한다.
  Full에서 encoded quantitative scale을 사용하며 count와 네 방향 edge/grid/layout, text styles, border를 지원한다. Basic에는 strokeWidth encoding/family가 없으며 이 변경에서 추가하지 않는다.
- `position`: 모든 family는 네 edge와 네 plot corner를 지원한다. chart-independent default는 `"right"`다.
- `align`: `"left" | "center" | "right"`, 기본 center. right와 left side position은
  모든 family에서 center만 허용한다. Gradient/opacity도 non-center side alignment를 거절한다. Horizontal non-center legend를 side로 옮길 때는 같은 edit에서 align center를 명시해야 한다.
- `direction`: `"horizontal" | "vertical"`; top/bottom item-grid fill order는 기본 horizontal이다. Categorical left/right는 기본/필수 vertical이며 columns는 양의 정수, 기본1이다. titlePosition top만 허용한다. Horizontal direction/left title은 오류다. 기존 horizontal grid를 side로 옮길 때 열 수는 유지할 수 있고 titlePosition top으로 맞춘다. Evidence: `test/unit/actions/guides/categorical-side-options.test.js`.
- `columns`: positive integer; categorical grid의 최대 열 수. Top/bottom에서 생략하면 한 row에 가능한 item을 두고 left/right에서 생략하면 한 열이다.
  생략한 경우의 줄바꿈(모든 legend family 공통, `resolveLegendItemLayout`): top/bottom의 한 row가 Canvas를 벗어나면 Canvas 안에 들어가는 가장 많은 열로 감아 여러 row가 된다(row 한계 = 정렬 기준에서 Canvas 가장자리까지의 폭 − 가장자리 4px − border). Left/right의 한 열이 Canvas 높이를 넘으면 들어가는 가장 적은 열로 감는다. 따라서 legend는 Canvas를 키우기 전에 먼저 감긴다. `columns`를 준 legend는 준 그대로이며 감지 않는다. In-plot legend에는 적용하지 않는다. Side는 domain 순서대로 열을 먼저 채우며 rowCount=ceil(itemCount/columns), 각 열은 그 열의 가장 넓은 label+symbol을 측정한다. 열 사이 간격은 itemGap, 행 center 간격은 기존 max(itemGap,itemHeight)를 유지한다. Combined side lane에서 여러 열 block은 내부 symbol/label 간격을 바꾸지 않고 함께 이동한다.
- Categorical `layout`은 `"edge" | "legacy-bottom"`, default `"edge"`다. Bottom도 omission이면 reserved-margin grid다.
  기존 Canvas 하단 고정 single-row는 position bottom + layout legacy-bottom으로 명시한다. Labels y=height−28,
  title y=height−52이며 align/itemGap/recipe/styles/border를 지원한다. Columns, vertical direction, left title,
  offset≠8은 edge에서만 지원한다. Legacy mode의 legend를 다른 edge로 옮기면 layout은 `edge`로 돌아간다(아래 "Legend space on a default Canvas"의 이동 규칙).
  Measured layout에서는 Canvas 하단에 고정된 lane을 plot이 내준다. Plot의 bottom 예약은 따라 움직이는 guide(축)의 ink와 고정 lane의 높이를 더한 값이다.
  기존 compact examples는 legacy-bottom으로 migration한다. `legacy-bottom`은 공개 문서의 값이 아니다: 저장된 program과
  기존 호출이 읽히도록 받아들일 뿐이며 새 chart는 `edge`를 쓴다. 고정 title과 item row가 겹치면 margin으로 고칠 수
  없으므로 `incompatible-resource`/`unsupported-request`와 `use: "editLegend"`(`editLegend({ layout: "edge" })`)로
  거부한다(`test/unit/layout/legacy-bottom-refusal.test.js`). Interval은 layout:"edge"를 지원하며 legacy-bottom은 거부한다. Stroke-width도 layout:"edge"를 지원한다. Size도 layout:"edge"를 지원한다. Gradient/opacity의 layout option은 아직 지원하지 않는다.
- `offset`: non-negative finite number, 기본 `8`; 명시하면 plot과 legend block 간 거리다. 외부 네 edge에서 생략한 기본값은 위 shared guide collision 계약의 실제 axis lane 뒤에 놓인다.
- `titlePosition`: `"top" | "left" | "bottom"`, 기본 top. `"left"`는 horizontal categorical과 sampled opacity
  legend에서 title, symbol, label을 한 reading line으로 배치한다. Gradient는 top/bottom, side opacity는 top만 지원한다.
- `title`: non-empty string 또는 `false`; 생략하면 encoded source field를 사용한다.
  문자열 안의 LF, CRLF, CR은 모든 범례 family에서 명시적 줄바꿈이다. 순서와 빈 줄을
  유지하며 행 간격은 title fontSize의 1.2배다. 가장 긴 행의 폭과 전체 행 높이를 layout,
  border, group lane과 collision 계산에 사용하고 SVG/Canvas는 materialized text lines를
  그대로 그린다. Title 편집·글꼴 편집·Canvas replay·저장 복원에서도 유지하며 한 줄로
  돌아가면 stale lines를 제거한다. 새 public 옵션이나 자동 wrapping은 추가하지 않는다.
  Evidence: `test/unit/actions/guides/legend-title-hard-breaks.test.js`.
  `false`는 추론된 title 문자열을 유지하면서 처음부터 titleVisible:false로 생성한다. Layout 검증 전에
  제목을 제외하므로 사용하지 않을 긴 제목 때문에 생성이 실패하지 않는다. createLegend 뒤 editLegend({title:false})와
  같은 semantic/config/graphic 결과이며 editLegend({title:"auto"})로 복원할 수 있다. Combined categorical+size에서는
  기존 title 선택 규칙처럼 categorical 제목에 적용하며 size block의 독립 제목은 유지한다.
  Facade의 guides.legend.title:false도 같은 계약이며 hidden guide 재사용은 visibility를 비교한다.
  Evidence: `test/unit/actions/guides/initial-legend-titles.test.js`.
- `symbol`: `"auto"`, mark-specific shorthand, 또는 `{ layers: [...] }`. layer type은 `line | point | swatch`;
  각 layer는 non-negative size/stroke parameters와 supported point shape를 사용한다. Layered recipe는
  type별 최대 하나, 전체 최대 세 layer다.
- Point의 자동 typed recipe는 selected shape를 설명하며, selected color가 있을 때만 matching line을 합친다.
  Config의 inferredSymbol이 omission/auto와 caller recipe를 구분한다. Edit symbol auto, encoding 제거·재연결, matching companion mark 추가·제거와 Canvas/scale/data dependency replay는
  자동 recipe를 재추론하고 concrete symbol type·순서를 reconcile한다. Explicit recipe는 보존한다. Recipe의 layer 순서는 생성과 편집 모두 실제 drawing order다.
- Line의 categorical strokeDash 샘플은 mapped color/stroke가 없을 때 유일한 target markConfigs.stroke를 상속한다. createLineMark/editLineMark 및 encodeStroke({value})는 같은 저장소를 사용한다. 고정 stroke가 없으면 기존 기본색을 유지하며, 명시 block symbol stroke와 mapped scale 색상이 우선한다. 샘플 opacity/선 길이/폭/dash는 기존 recipe와 channel 규칙을 유지하고 mark opacity를 새로 곱하지 않는다. 생성·후속 line 편집·Canvas/data/scale replay가 같은 순수 appearance 계산을 사용한다. Evidence: `test/unit/actions/guides/fixed-line-dash-legend-paint.test.js`.
- `labels`: color/fontSize/fontFamily/fontWeight style object with offset. `titleStyle` shares those typography fields and additionally accepts the top-title align choice specified below. Continuous
  gradient/opacity/size/stroke-width/interval labels는 `format?: ValueFormat`도 받으며 quantitative에는 numeric,
  temporal에는 UTC token만 허용한다. Categorical identity label은 `"auto"`만 허용한다. 모든 family의
  titleStyle.offset/format은 거절한다.
- `itemGap`: positive finite number; vertical item의 기본값은18이다. Categorical top/bottom horizontal은24/20, sampled family의 horizontal 기본 간격은 기존 값을 유지한다. Side에서는 최소 center pitch이며 symbol paint 높이와 보수적인 label line-height(fontSize×1.2) 중 큰 값을 확보한다. 이 line-height는 특정 폰트 glyph 높이 보장이 아니며 horizontal grid 규칙은 그대로다. Explicit 값과 저장된 기존 config는 보존한다.
- Opt-in content spacing: `rowPadding?: NonNegativeFinite`은 각 row의 actual sample/stroke/path/clip와 visible logical text bounds union 사이 빈 세로 간격이다. 각 row 고유 높이를 사용하며 multi-column은 row union, text-only summary는 label만 측정한다. `titlePadding?: NonNegativeFinite`은 top/bottom title과 body의 세로 간격 또는 inline left title의 가로 간격이다. Hidden title은 간격을 예약하지 않되 intent는 보존한다. Text는 기존 backend-neutral fontSize/hard-break bounds를 사용하며 browser glyph ink를 새로 측정하지 않는다. 두 필드는 finite≥0이며 omission 시 새 config field를 쓰지 않고 기존 geometry/trace를 보존한다.
- `rowPadding`은 vertical row pitch보다 우선한다. `itemGap`의 horizontal/column 간격과 저장된 fallback은 유지한다. 기존 block override `gap`의 해당 row/title distance보다 새 policy가 우선하며 reset 후 기존 fallback을 복원한다. 기존 title align, occupied side-top/plot alignment, group anchors, borders, collision/overflow 검증을 유지한다. Canvas 확대·text wrap·항목 누락으로 실패를 숨기지 않는다.
- Create/facade/complete-guide는 numeric spacing만 받는다. `editLegend`와 `editLegendLayout`은 각 필드 `number | "auto"`를 받으며 auto는 optional intent를 삭제, omission/undefined는 보존한다. null/false/다른 string은 오류다. `editLegendTitle`은 text/style, `editLegendBlock`은 기존 gap 계약만 소유한다. Legacy-bottom은 두 필드를 거절하므로 explicit edge로 전환한다. Gradient strips는 titlePadding만, item-based categorical/series/stroke/size/interval/stroke-width/opacity/sampled-color/color-size는 두 필드를 지원한다.
- Row policy가 남은 symbols→gradient/scale-family 전환은 먼저 또는 같은 지원 edit에서 explicit reset해야 한다. Combine의 old block policy가 서로 다르면 같은 edit에 명시 선택/reset이 필요하며 split 후 gradient에 남는 row policy도 reset해야 한다. 생성/편집/content replacement/combine/split/encoding 제거/scale·data·theme·Canvas replay/persistence/facet parent 소유 경로에 같은 검증을 적용한다. 저장은 기존 family guideConfigs의 optional numeric intent만 사용하며 derived row geometry를 저장하지 않는다.
- Evidence: `test/unit/layout/legend-content-spacing.test.js`, `test/unit/actions/guides/legend-content-spacing.test.js`, `test/contracts/legend-spacing-types.test.js`, `test/charts/legend-content-spacing/`, browser backend compatibility와 installed package consumer.
- Corner item block의 title과 첫 item은 실제 painted title bottom/item top 사이 기존12px gap을 측정한다. 외부 side의 fixed first-row anchor52를 corner에 복사하지 않는다. Native corner inset8과 기본 pitch18, 전체 inset plot fit 검증은 유지하며 grouped intrinsic frame도 같은 corner 의도를 전달한다.
- `border`: `false | true | { color?, lineWidth?, padding?, background?, strokeDash? }`; false가 default이며 true는
  default bordered background를 만든다.
- `count`: integer `2..10,000`; size, stroke-width, gradient tick-label, sampled-color 또는 opacity sample count이며 default `5`.
- `values`: continuous size, opacity, stroke-width, continuous color symbols 및 color/stroke gradient ticks의 `readonly number[]`다. 길이 `1..100`, 모든 값이 finite이고 엄격히 오름차순이어야 하며 caller 순서를 정렬하거나 중복을 제거하지 않는다. `-0` 뒤의 `0`도 중복으로 거절한다. `count`와 같은 호출에 함께 쓸 수 없다. Discrete size와 categorical/combined legend는 기존 거부 계약을 유지한다. Gradient는 명시 값을 기존 sampler의 sampling.mode values에 보관하고 legacy count를 기억한다. 생략한 신규 gradient는 sampling 키 없이 기존 출력·구성을 유지한다.
- Exact sample은 effective scale domain 안에 있어야 하고 log scale에서는 모두 양수여야 한다. Label 순서는 supplied value 순서이며 reverse는 이 순서를 바꾸지 않고 실제 channel mapper의 symbol appearance만 뒤집는다. Area/opacity/stroke-width가 0이어도 label과 item slot은 유지한다. Exact sample은 mark encoding이나 scale domain을 변경하지 않는다.
- Interval item content는 공통 pure layout에서 text/swatch를 측정한 뒤 edge에 배치한다. 같은 edge axis가 없을 때 Right 기본 horizontal origin은 plot.right+offset30이며, axis가 있으면 위 shared guide collision 계약의 occupied clearance를 적용한다. Side item pitch는 max(itemGap18,symbolHeight,labelFontSize×1.2)이며 최종 전체 occupied top을 plot.y에 맞춘다. Left는 visible content 전체 폭을 빼고 label을 swatch 오른쪽에 둔다. Top/bottom은 plot 폭에 align하며 top title-grid gap12, inline title-grid gap20이다. Horizontal columns omission은 전 항목 한 row이며 direction은 cell fill 순서를 정한다. Hidden title은 grid/border 측정에서 제외한다. Interval background도 multi-block lane의 group bounds에 포함한다.
- Categorical color/series의 hidden title은 grid height, inline prefix/gap과 border/fit에 포함하지 않는다. Hidden titleStyle/text/titlePosition 변경은 visible content geometry를 바꾸지 않는다. Legacy-bottom의 sample anchors는 고정하며 hidden border는 실제 item top에서 시작한다. Title 복원은 저장한 style을 사용하고 visible text가 Canvas를 넘으면 실패한다. Evidence: `test/unit/actions/guides/hidden-legend-bounds.test.js`, `test/contracts/hidden-categorical-layout.test.js`.
- Opacity symbol은 단일 `{ type?: "point", radius?: number, fill?: string, stroke?: string, strokeWidth?: number }`다. Radius default7은 positive finite, fill/stroke는 non-empty string, strokeWidth는 non-negative finite다. LegendOptions와 focused symbol editor의 TypeScript 선언도 같은 recipe를 허용하며 createGuides.legend로 전달된다. Evidence: `test/contracts/opacity-legend-types.test.js`와 installed package TypeScript consumer.
- Opacity sample의 occupied radius는 radius+strokeWidth/2다. Labels.offset은 sample 외곽선과 label 사이 실제 거리이며 side의 -2px 보정은 없다. Side minimum pitch는 max(itemGap,occupied diameter,label font height), 첫 sample은 visible title 아래 gap12를 확보하고 최종 전체 occupied top은 plot.y다. Horizontal top-title sample center pitch는 max(56,itemGap*2,occupied diameter+itemGap,max label width+itemGap)이며 label은 sample bottom 뒤 offset, title은 sample top 앞12에 배치한다. Inline은 sample occupied diameter와 label width를 포함한 item 사이 itemGap을 둔다. Hidden title은 이 간격에서 제외한다. Shared side lane은 mirrored label의 center 거리를 절대값으로 보존해 큰 left opacity가 label column을 침범하지 않는다. Evidence: `test/unit/actions/guides/opacity-legend-spacing.test.js`, `test/contracts/opacity-legend-spacing.test.js`.
- Gradient/opacity/interval의 hidden title은 occupied bounds와 background에 포함하지 않는다. 이 규칙은 color와 stroke gradient/interval에 동일하다. Inline opacity는 숨긴 title의 width/gap도 제거한다. Long hidden title을 저장한 채 작은 Canvas로 resize할 수 있지만 보이는 content 또는 title 복원이 넘치면 실패한다.
- Sequential midpoint가 있으면 gradient strip은 mark와 같은 mapper로 value를 색에 대응한다. 자동 tick 위치는 value-linear이며 midpoint를 base count samples에 추가·deduplicate한다. 명시 values는 실제 수치 척도로 위치를 계산하고 midpoint/끝값을 삽입하지 않는다. Sample을 palette의 균등 위치로 오해하지 않는다. Evidence: `test/charts/color-midpoint/`, `test/unit/actions/scales/midpoint.test.js`.
- Color/stroke gradient가 스스로 고른 tick label(`values` 없음)은 scale 종류와 방향에 상관없이 서로 4px 이상 떨어진다. 겹칠 label은 빠지고 같은 위치의 tick도 함께 빠진다. 균등 간격 sample(linear, midpoint 없음)은 처음과 끝을 남기고 2·3…개 간격으로 균등하게 솎고, 그 밖(log/pow/sqrt/symlog, midpoint)은 양 끝과 zero를 먼저 남긴 뒤 겹치지 않는 것만 더한다. `values`로 준 label은 가깝더라도 그대로 그린다(`automaticTickIndices`, `src/materialization/guides/legendGradient.js`). Evidence: `test/unit/actions/guides/gradient-label-spacing.test.js`, `test/unit/actions/guides/transformed-gradient-spacing.test.js`.
- Symlog color/stroke gradient의 자동 tick은 변환 공간을 균등 샘플링하며 실제 domain 끝값을 유지한다. Signed domain의 zero가 내부 sample에 가장 가까우면 그 sample을 zero로 대체한다. Log/pow/sqrt는 기존 nice tick 후보를 유지한다. 자동 transformed gradient tick은 최종 label bounds 사이 최소4px를 확보하도록 겹치는 후보를 줄인다. 후보의 끝값과 zero를 우선하며 매우 짧은 strip은 한 label만 남을 수 있다. `count`와 sampling intent는 보존하고 gradient length/font/direction/scale/Canvas 변경 시 다시 계산한다. 명시 `values`는 가까워도 절대 생략·추가·변경하지 않는다. Sequential midpoint, positional axis 및 color-symbol sampling 정책은 변경하지 않는다. Evidence: `test/unit/actions/guides/transformed-gradient-spacing.test.js`, `test/unit/grammar/scales/transformed.test.js`.
- Full의 scale family 전환은 compatible 네 edge gradient↔interval을 같은 transaction으로 재생성한다. 보존·오류·default 정책은 CORE editScale이 소유한다. Explicit hidden/auto title와 이후 focused editor도 정상 적용된다. Evidence: `test/unit/actions/scales/color-transitions.test.js`.
- `gradient`: sequential color 또는 stroke 전용 `{ length?, thickness? }`, defaults `120`과 `12`.
- Discretized quantitative Point/aggregate Bar/Rect color와 지원 stroke mark는 기본 right/vertical interval swatches를 추론하고 `offset`, `itemGap`,
  swatch width/height/stroke, label/title style을 concrete graphics로 materialize한다.
- Effect: categorical semantics에는 scale/channel/title와 선택적 order policy를 저장하고 placement, recipe, fonts, border는
  graphical config와 concrete collection으로 만든다. resolved appearance domain에 order policy를 적용한 순서를 item order로 사용하며
  categorical/discretized resolved item cardinality는 최대 `10,000`이다.
- Composite layers share one item-local origin. Their concrete union bounds determine label placement and
  declared layer order determines rendering order in right, top, and bottom layouts.
- Every outside right/left legend, including a single block, aligns its complete occupied top exactly to the actual plot top, excluding chart titles and Canvas margins. Visible title/text boxes, symbols, collection children, background padding and border strokes participate. Side text uses concrete top anchors. A hidden title leaves no reserved gap; the first visible item or border becomes the top. This final placement precedes collision/Canvas checks and is replayed for data, scales, encodings, Canvas, selection and highlight changes. Explicit top/bottom, in-plot corners and legacy-bottom keep their own placement. Evidence: `test/unit/actions/guides/side-legend-top-alignment.test.js`.
- Two or more right- or left-side legend blocks share one side lane. Every block uses the same title start,
  symbol center, and label start columns, and adjacent occupied bounds keep at least 24 logical pixels of
  vertical space. Blocks are ordered by owning layer declaration and then color/series, size, opacity,
  stroke-width family order.
- Same-target categorical and size blocks retain their shared border group. Independent categorical,
  gradient, interval, opacity, and stroke-width blocks keep their own group bounds while participating in
  the same lane. A lane that does not fit the requested margin or Canvas height fails atomically.
- Single top/bottom edge legend는 최종 foreground/background union의 실제 occupied bounds를 plot x edge/center에 맞춘다. Visible text, actual symbol/line stroke와 collection children, border stroke를 포함한다. Top offset은 occupied bottom과 plot top의 거리이며 bottom offset은 plot bottom과 occupied top의 거리다. Intrinsic 좌표가 Canvas를 넘더라도 최종 배치가 들어가면 허용하며, 최종 overflow는 immutable error다. 모든 family의 생성·편집·content 교체·Canvas/scale/encoding replay에 같은 기준을 적용한다. Explicit legacy-bottom은 이 배치에서 제외하고 독립 edge legend가 있어도 고정 anchors를 유지한다. Evidence: `test/unit/actions/guides/occupied-legend-alignment.test.js`, `test/contracts/occupied-legend-alignment.test.js`.
- Two or more top- or bottom-positioned categorical, gradient, interval, size, stroke-width, or opacity blocks share a horizontal-edge lane.
  The lane starts at the plot's left edge and places blocks consecutively in stable layer/family order with
  40 logical pixels between occupied bounds. A block moves to the next outward row only when it does not fit
  the remaining plot width. Each row shares one title baseline, one graphical-element start line, and an exact
  12-pixel title-to-element gap for default top titles. With `titlePosition: "left"`, categorical and sampled
  opacity blocks instead align one common center line; opacity uses 8 pixels from symbol to label and 20 pixels
  before the next sample. Top and bottom gradient/opacity labels otherwise follow their graphical element.
  Multi-legend placement ignores absolute block `align`; a single legend retains left/center/right placement.
  Each block keeps its item grid and direction.
- Coverage: series/histogram/grouped-bar/top/bottom/regression legend tests가 주요 layouts, recipes,
  borders, rematerialization과 invalid values를 검증한다. 모든 symbol-layer parameter pair는 부분적이다.
- Left categorical/point-composite/size는 vertical block order와 symbol→label/domain order를 유지한다.
- Proposed: —

### 연속형 color의 symbols 표현

- `representation?: "gradient" | "symbols"`는 연속형 color에만 적용한다. 신규 생략은 기존 gradient이고 편집 생략은 현재 표현을 보존한다. 지원 scale은 현재 continuous-color인 sequential/log/sqrt/symlog이며 midpoint는 기존 sequential 계약을 사용한다. 새로운 scale type이나 stroke-symbol 표현은 추가하지 않는다. 범주형·구간·stroke-only 요청에서 지정하면 실패한다.
- `editLegend`의 channels 생략은 현재 content 집합을 유지하고 color 표현만 바꾼다. 명시적 channels는 기존처럼 target의 최종 content 집합을 교체한다. representation을 명시한 최종 집합에 color가 없으면 실패한다. 함께 남는 size/opacity 등은 표현 변경 때문에 바꾸지 않는다. 모호한 target은 명시해야 한다.
- Symbols는 기존 count 기본5와 continuous-domain sampler를 사용한다. 정확한 values는 기존 길이1..100/finite/strictly ascending/도메인 포함 검증을 재사용하고 동일 resolved mark color mapper로 paint한다. values와 count의 동시 명시는 실패한다. `values:"auto"`는 symbols를 유지하며 기억한 automatic count로 돌아간다. Exact value가 data/scale/facet 변경 뒤 domain을 벗어나면 이전 program을 보존하며 실패한다.
- 기본/auto symbol은 단일 point recipe radius7이며 fill과 기본 stroke는 sampled color, 기본 strokeWidth1이다. `{type?:"point",radius?,stroke?,strokeWidth?}`를 받는다. Fill override 및 line/swatch/layered recipe는 거부한다. `editLegendBlock({target,channel:"color",symbol:{...}})`는 기존 size/stroke/strokeWidth/opacity 단위·범위를 사용하지만 고정 fill은 거부한다. Labels/title의 기존 formatting/typography/hide 계약을 사용한다.
- Symbols의 layout은 공통 item layout이다. Side/corner 기본 vertical pitch18, top/bottom horizontal 기본 gap20이며 명시적 direction/columns/itemGap을 지원한다. Painted sample/text의 안전 최소 pitch를 보존한다. Group row/column/wrap과 항목 방향은 독립적이다. gradient.length/thickness를 symbols와 같은 호출에 명시하면 실패한다.
- Canonical owner는 기존 `guideConfigs.legend.gradient`다. Representation·sampling·recipe·item layout만 그 owner에 보관하며 semantic color scale/title, mark data/domain/range와 target-owned legendGroups는 그대로다. 이전 저장 결과의 representation 생략은 gradient로 해석한다. Persistence validator와 resource references도 같은 discriminator를 검증한다.
- Symbols는 `colorGradientSymbols`, 기존 prefix의 Labels/Title/Background concrete graphics를 만들며 Strips/Ticks를 만들지 않는다. 표현 전환은 이전 전용 graphic만 정리한다. Gradient↔symbols 전환은 명시 exact values와 기억된 자동 count를 유지한다. 명시 값이 없으면 자동 sampler를 사용한다. Symbols→gradient는 symbol-only layout/recipe를 지우고 gradient defaults120/12로 돌아간다. 공통 title/text/font/position/group/border는 유지하며 이전 표현 snapshot을 숨겨 보관하지 않는다.
- Focused editor는 기존 적용 범위/모호성 계약을 유지한다. 다중 블록에서 한 color 블록만의 text/symbol/sample 편집은 `editLegendBlock({target,channel:"color",...})`로 지정한다. Scale family 전환·remove/recreate·Canvas·facet/repeat/shared guide replay는 같은 owner를 사용한다. 렌더러는 symbols/strip을 추론하지 않고 concrete graphicSpec만 읽는다.
- 선언 검증: `test/contracts/sampled-color-legend-types.test.js`는 Full/Basic 생성, Full 편집, scatter/heatmap nested guides, closed representation vocabulary와 categorical/Pie/Basic 경계를 검증한다.
- Basic은 기존 생성 경로를 제공하고 Full은 편집 lifecycle을 제공한다. Point/aggregate Bar/Rect/Text의 기존 continuous-color 소비 경로를 그대로 사용한다. 동작의 검증 증거는 이 기능의 unit/contracts/package consumer tests와 구현 완료 기록에 연결한다. 아직 실행되지 않은 조합은 coverage complete라고 표시하지 않는다.

Canonical automatically named two-dimensional count fields infer the legend title `Count` using the Bin2D owner and its output-field contract, including when guide creation is deferred until after layering. Authored output aliases and explicit titles remain unchanged.

- `combine`을 준 `createLegend`는 mark의 기존 범례가 결합 channel 중 일부를 이미 설명하면 `editLegend({combine})`처럼 그 범례를 고친다. `"size-shape"`는 color/shape series block의 shape와 독립 size block의 size를 하나의 fused block으로 옮기고, `"color-size"`는 기존 color 범례를 size와 결합하며, `"separate"`는 결합 block을 나눈다. 결합 block이 이미 설명하는 범례를 다시 만들면 새 block을 더하지 않고 기존 block을 고친다(singular guide rule). 결합 block이 덮는 block만 있는 size-shape는 기존 생성 경로로 대체하며 다른 block의 순서를 유지한다. 서로 다른 edge의 block을 결합하면서 `position`이 없으면 기존 typed refusal(`invalid-option`, `optionPath: "position"`, candidates)을 유지한다. 모든 block이 같은 edge(및 alignment)에 있으면 `createLegend`·`editLegend`의 결합 block도 그 edge에 놓는다.
- `"size-shape"`의 `channels`는 `shape`와 `size`를 포함해야 하며 그 밖의 channel은 각자 block을 유지한다. 둘 중 하나가 없으면 `invalid-option`, `optionPath: "channels"`, candidates `["shape","size"]`로 거부한다.
- Evidence: `test/unit/actions/guides/legend-combine-creation.test.js`.

### Formal values — `createLegend`

- Implemented: `createLegend({ target?: UserId; channels?: readonly LegendChannel[]; representation?: "gradient" | "symbols"; position?: LegendPosition; blockLayout?: "row" | "column" | "wrap"; at?: { x: Finite; y: Finite }; layout?: "edge" | "legacy-bottom"; align?: LegendAlign; direction?: LegendDirection; columns?: PositiveInteger; offset?: NonNegativeFinite; titlePosition?: "top" | "left" | "bottom"; title?: NonEmptyString; symbol?: "auto" | LegendSymbolLayer | { layers: readonly LegendSymbolLayer[] }; labels?: LegendTextOptions; titleStyle?: TextStyle; itemGap?: PositiveFinite; rowPadding?: NonNegativeFinite; titlePadding?: NonNegativeFinite; border?: LegendBorder; count?: IntegerAtLeast2; values?: readonly number[]; gradient?: { length?: PositiveFinite; thickness?: PositiveFinite; opacity?: UnitInterval }; order?: "scale" | { values: readonly CategoryValue[] } | { channel: "x"|"y"|"theta" } } = {})`
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createLegend`

- ✅ Covered: a block that covers an existing block's channels replaces it and keeps its told settings, a fused size-shape
  block joins the blocks on its edge, and blocks on different edges refuse with `optionPath: "position"`
  (`test/unit/actions/guides/legend-restated-blocks.test.js`).
- ✅ Covered: 모든 Full/Basic 지원 family의 네 corner와 free occupied anchor, 3-block row, plot보다 넓은 external row의 Canvas fit, invalid/conflicting anchor 및 불변성 (`test/unit/actions/guides/grouped-legend-placement.test.js`, 독립 `test/oracles/legend-occupied.js`).
- ✅ Covered: group 단일 owner, member inheritance, atomic anchor 전환, persisted state validation와 removal (`test/unit/actions/guides/legend-group-state.test.js`).

- ✅ Covered: interval four edges in Full/Basic, all16 edge edits, columns/direction/inline title, content replacement, remove/recreate, multi-block lane and Canvas replay (`test/unit/actions/guides/interval-legend-edges.test.js`, `test/contracts/interval-legend-edges.test.js`).
- ✅ Covered: hidden gradient/opacity/interval title bounds, borders, Canvas resize and atomic title restoration, inline opacity (`test/unit/actions/guides/hidden-legend-bounds.test.js`).

- ✅ Covered: Full/Basic companion authoring-order convergence, mark removal, color removal/rebinding, caller recipe preservation and Canvas/scale/filter replay (`test/unit/actions/guides/legend-recipe-replay.test.js`); independent replay primitives in `test/contracts/legend-content-render.test.js`.

- `target`
  - ✅ Covered: inferred/explicit line, bar, area and compatible point; sequential point/aggregate-bar gradient;
    ambiguity/invalid target.
- `channels`
  - ✅ Covered: color, stroke, strokeDash, color+strokeDash, independent color+stroke blocks, point color-only swatch, point color+shape,
    duplicates/incompatible combinations.
  - ✅ Covered: explicit/inferred standalone point size, createGuides inference, multiple-target ambiguity and
    unchanged composite point-series+size dispatch.
  - ✅ Covered: exact explicit point color/shape/size subsets in Full/Basic and complete scatter facades;
    selected count, unselected encoding isolation, color swatch stability and combined owner ambiguity.
  - ✅ Covered: explicit/inferred standalone line/rule stroke width, count, four-edge placement and scale
    rematerialization.
  - ✅ Covered: opacity as one continuous guide channel; constant opacity and incompatible mixes rejected.
- `position`
  - ✅ Covered: omission→`"right"`, `"right"`, `"bottom"`, `"top"`, invalid value.
  - ✅ Covered: `"left"` for categorical, point-composite/size, gradient and opacity.
  - ✅ Covered: standalone size four-edge layout and incompatible controls.
- `align`
  - ✅ Covered: top/bottom `"left" | "center" | "right"`, right center-only and invalid combinations.
- `direction`
  - ✅ Covered: `"horizontal" | "vertical"` top/bottom fill order and invalid value.
- `columns`
  - ✅ Covered: omitted, positive integer representative, invalid zero/non-integer.
  - ✅ Covered: 생략 시 top/bottom row와 left/right 열의 자동 줄바꿈, authored `columns` 보존
    (`test/unit/actions/canvas/canvas-growth.test.js`).
- `offset`
  - ✅ Covered: default `8`, zero/positive, negative/non-finite rejection.
- `titlePosition`
  - ✅ Covered: categorical `"top" | "left"`; horizontal sampled opacity `"top" | "left"`; gradient and side
    opacity left-title rejection; defaults and invalid value.
- `title`
  - ✅ Covered: inferred field, explicit non-empty, empty/non-string rejection.
- `symbol`
  - ✅ Covered: `"auto"`, line shorthand, swatch shorthand, layered line+point recipes.
  - ✅ Covered: schema-driven layer validation covers circle/rect/line/path dimensions, fill/stroke and unknown keys;
    representative composite recipes prove authored order without exhaustive recipe products.
  - ✅ Covered: fourteen named and explicit simple polygon point layers through the shared point-shape grammar.
  - ✅ Covered: point-composite symbols in top/bottom item grids with shared anchors and declared layer order.
  - ✅ Covered: sequential-color gradient block and opacity sample points with auto/explicit recipe.
- `labels`, `titleStyle`
  - ✅ Covered: representative color/font overrides and invalid styles.
  - ✅ Covered: shared text validation covers numeric/string boundaries and position-independent layout tests prove
    top/bottom/left/right forwarding.
- `itemGap`
  - ✅ Covered: default, zero, near-zero and positive item-gap boundaries with non-finite/negative rejection.
- `border`
  - ✅ Covered: omission/`false`, `true`, explicit color/lineWidth/padding/background and invalid objects.
- `count`
  - ✅ Covered: omission→5, integer `>=2`, `<2`/non-integer rejection for size block.
- ✅ Covered: gradient tick-label and opacity sample count with the same boundary contract.
- `values`
  - ✅ Covered: continuous size/opacity/stroke-width exact samples, one-value and zero appearance, actual scale mapping, reverse, format, no mark/scale mutation and lower-level graphic equivalence.
  - ✅ Covered: empty, length101, non-finite, duplicate, descending, count conflict, out-of-domain, log-domain and unsupported-family rejection with immutable caller/state.
  - Evidence: `test/contracts/legend-values.test.js` and packed Node/browser consumers.
- ✅ Covered: quantize/quantile/threshold interval labels, swatches, reverse와 exact primitive/public parity.
- `gradient`
  - ✅ Covered: positive length/thickness, four position-derived orientations, point/aggregate-bar consumers and
    categorical-option conflicts.
- ✅ Covered: left point-composite/size side layout and occupied-bounds failure.
- ✅ Covered: right/left multi-block column alignment, deterministic authoring order, 24-pixel stacking,
  gradient/opacity, interval/stroke-width, atomic overflow, and the actual-data Cars visual Gate.
- ✅ Covered: top/bottom plot-left sequential packing with 40-pixel gaps and width wrapping, shared top-title/element
  rows with exact 12-pixel spacing, fully inline categorical/opacity center lines, categorical/gradient/opacity with
  and without borders, authoring-order independence, edit/remove/scale/Canvas convergence, collision and overflow failure.
- Evidence: series, histogram, grouped-bar, top categorical, regression legend tests,
  `test/unit/layout/legend-lane.test.js`, `test/unit/actions/guides/multi-legend-lane.test.js`, and
  `test/charts/cars-multi-legend-layout/`.

## Categorical order evidence

`test/unit/actions/guides/legend-order.test.js`는 creation/edit/reset, domain·field compatibility, shared scale,
encoding removal/recreation, combined legend와 Polar 가이드를 검증한다. `test/charts/theta-legend-order/`는
독립 수치 oracle, primitive/public graphic·Canvas·decoded PNG·SVG/PDF 동등성을 검사한다.
`test/contracts/category-legend-order-types.test.js`는 positive/negative declaration 계약을 검사한다.

### Dashed legend borders

Automatic continuous legend samples preserve the exact effective domain endpoints;
decimal cleanup must not extrapolate an opacity sample beyond its authored range.

- `border.strokeDash?: readonly number[]` accepts only even-length arrays of finite nonnegative numbers.
  Empty arrays restore solid frames; omission preserves the existing border merge/creation semantics.
  Odd length, sparse arrays, negative/nonfinite entries, nonarrays and unknown border keys fail atomically.
  Inputs are cloned and frozen. All-zero patterns retain the existing concrete dash policy.
- A nonempty pattern materializes one closed rectangular path starting at top-left, with a single dash phase
  around all four sides. It never restarts a line on each edge. The frame keeps its logical ID, graphic parent,
  placement/painter order, padding and complete stroke bounds. Dash/solid transitions replace path/rect atomically.
- Omitted and empty patterns retain the existing solid rect graphic and SVG output. Border removal remains
  `false`. Every legend family, grouped placement and parent shared guide uses the same stored border owner.
- Evidence: `test/unit/actions/guides/legend-border-dash.test.js` covers family/edge geometry, exact solid bounds,
  reset/removal, malformed input/state, shared-facet replay and immutable state.

## Facet parent legend lifecycle

Existing whole/focused/block legend editors and `removeLegend` also operate on an existing facet,
facetGrid or repeat parent shared guide. Source target/channel resolution and native family validation
are identical to unit actions. Declare or replace the parent through facet `guides.legend: LegendOptions`
or `editFacetGuides`; post-composition `createLegend` remains unavailable. The complete owner, final
plot-union fit, persistence and replay contract is in [COMPOSITION](COMPOSITION.md). Concat parents
and absent shared owners reject. Selected member removal follows native fused-block ownership.

## `editLegend`

새 코드에서 배치·심볼·테두리는 `editLegend`로 편집한다. 기존 세 전용 액션의 입력 검증과 기록을 유지한다. `editLegendLabels`와 `editLegendTitle`은 계속 독립적으로 사용한다.

- `itemsOffset?: {x?: Finite, y?: Finite} | "auto"`는 제목의 native anchor를 유지하면서 symbol·label 또는 gradient strip·tick·label을 함께 이동한다. 양수 x/y는 오른쪽/아래쪽 Canvas px이며 기본 0이다. Partial edit는 반대 좌표를 보존하고 omission은 intent를 보존, auto는 intent를 제거한다. Empty/unknown key·null·boolean·non-finite·다른 문자열은 atomic error다. 기존 target/channel/all selector 계약을 따른다.
- Body offset은 해당 legend config가 단독 소유한다. Native lane/group 정렬은 offset 적용 전 geometry를 기준으로 하며 최종 concrete bounds는 이동한 body와 고정 title을 모두 포함한다. Border·clip window도 이 bounds/이동을 반영한다. Whole legend 이동은 상대 offset을 유지하고, style·Canvas·scale·filter·facet/shared/nested composition·serialization replay에서 누적하지 않는다. Facet promotion은 block 내부 symbol/label 정렬을 유지한다.
- Evidence: `test/unit/actions/guides/legend-items-offset.test.js`, `test/contracts/guide-visibility-types.test.js`.

- Signature: `editLegend({ target?, channel?, channels?, representation?, position?, blockLayout?, at?, layout?, align?, direction?, columns?, offset?, titlePosition?, title?, symbol?, labels?, titleStyle?, itemGap?, rowPadding?, titlePadding?, border?, count?, values?, gradient?, order?, overflow? })`.
- `target` selects an existing logical legend by mark ID. It may be omitted only when exactly one target owns all
  active blocks; independent targets are ambiguous.
- Legend가 없을 때(생략된 target에 legend가 하나도 없거나, 명시한 mark에 legend가 없을 때)는 singular guide
  lifecycle([`../README.md`](../README.md))에 따라 legend를 만든다. 위치가 inferred spacing을 정하므로 placement
  option(`position`, `direction`, `layout`, `align`, `columns`, `titlePosition`, `blockLayout`, `at`)은 wrapped
  `createLegend`에 그대로 넘기고, 나머지 option은 만든 legend에 대한 ordinary edit로 적용한다. 따라서
  `editLegend({ position: "bottom" })`의 결과는 `createLegend({ position: "bottom" })`과 같다. Legend로 설명할
  encoding이 없으면 `reason: "missing-resource"`로 거부하고 message에 필요한 encoding을 적는다.
- At least one non-selector change is required. Mark encodings and scale bindings remain unchanged.
- `channel`/`channels` 없이 layout option(`position`, `layout`, `align`, `direction`, `columns`, `offset`,
  `titlePosition`, `itemGap`, `rowPadding`, `titlePadding`)만 쓴 요청은 target의 모든 block에 적용된다(legend가
  서는 곳은 block 전체의 한 결정). 그 밖의 change를 categorical block이 여럿인 target에 쓰면
  `code: "invalid-option"`, `reason: "ambiguous-legend-block"`, `optionPath: "channels"`, block channel
  `candidates`, `use: "editLegendBlock"`로 거부한다. Evidence:
  `test/unit/actions/guides/legend-for-every-mark.test.js`.
- `channel?: LegendChannel` selects exactly one existing block of the resolved target. It cannot accompany
  `channels`, `blockLayout`, or `at`; it never creates, removes, or replaces content. Combined member aliases
  select the same block. Missing or ambiguous channels fail atomically, and a channel cannot disambiguate
  multiple mark targets. All five focused editors forward this selector through the same family validation.
- `channel: "all"`은 해당 target의 현재 모든 block을 한 번에 편집한다. Content 집합을 유지하며 `channels`, `combine`, `representation`과 함께 쓰면 오류다. Explicit position/at는 개별 position·alongOffset을 제거하여 group에 합류시킨다. Channel omission의 기존 local override 보존은 바꾸지 않는다. 새 group은 top/bottom에서 row, 나머지는 column이고 기존 group policy는 생략하면 유지한다. Shared appearance와 visibility patch는 모든 block에 적용하며 omitted style/sample/title은 보존한다. `itemGap`은 discrete entries에만 적용하고 gradient strips에는 적용하지 않는다. 그 밖의 appearance는 모든 선택 block이 지원해야 한다. Unit·facet parent·scoped target에서 하나의 atomic public trace로 기록한다. Evidence: `test/unit/actions/guides/legend-all-selection.test.js`.
- Selected edits do not propagate categorical typography to a sibling size block. The current effective size
  typography is preserved and detached from legacy shared inheritance before a selected categorical or size
  edit. Omitted selectors retain existing sharing and priority behavior. Selectors remain trace inputs;
  the changed family configuration is the only stored owner.
- Evidence: `test/unit/actions/guides/legend-focused-channel.test.js` covers focused/whole equivalence,
  sibling typography, absent/ambiguous selectors, persistence and data/scale/Canvas replay.
- Generated action-card size budgets are owned by `compactActionCardByteLimit` in `scripts/action-card-source.js`; the full `editLegend` card includes the independent body-offset type.
- Explicit `channels`는 target 전체의 최종 non-empty content 집합이다. 기존 createLegend의 compatible subset만 허용하며 child selector가 아니다. Omission은 기존 content를 유지한다. 같은 kind의 config/count/title visibility를 보존하고 categorical color↔series revision은 styles/order/compatible explicit recipe를 보존한다. 새 block은 생성 기본값을 사용하고 제외된 block과 그 설정은 제거한다. 같은 호출의 style/layout patch는 최종 content에 적용한다. 다른 target의 occupied resource나 unsupported combination은 오류다.
- 새 categorical+size의 size block은 위치와 무관하게 categorical labels/titleStyle을 상속한다. Default title color는 두 block 모두#334155다. 기존 standalone size를 결합하면 저장된 자체 style을 보존하며 standalone default title#0f172a는 유지한다. Size label offset default12 및 명시 shared offset도 유지한다. Evidence: `test/unit/actions/guides/combined-legend-appearance.test.js`, `test/contracts/combined-legend-appearance.test.js`, `test/unit/actions/guides/legend-family-lifecycle.test.js`.
  Group placement에 opt-in하거나 edge/corner/free anchor를 바꿔도 기존 typography 상속은 유지하며, placement 상속과 독립적이다. Label/title의 color/fontSize/fontFamily/fontWeight 및 symbol paint는 Canvas/scale/data/persistence replay에도 보존한다. Evidence: `test/unit/actions/guides/grouped-legend-appearance.test.js`.
- Categorical+size의 labels/titleStyle patch는 각 block의 유효 스타일에 요청한 leaf만 병합한다. Title/count만 바꾸면 size의 자체 스타일과 inheritance를 보존한다. Inherited size label offset은 sample slot edge 기준 default12다. 생성 시 명시한 shared labels.offset은 size에도 보존하고 후속 inherited typography 편집에서도 유지한다.
- Omitted properties remain unchanged. Nested `labels`, `titleStyle`, `border`, and `gradient` objects merge supplied
  leaves. `title` accepts a custom non-empty string, `"auto"` for field inference, or `false` to hide its graphic.
- Continuous sampled size/opacity/stroke-width/color-symbol blocks accept `values: readonly number[] | "auto"`. An exact array enters or replaces exact mode while retaining the last automatic count. `values: "auto"` restores that count; it may accompany `count` to choose a new automatic count. Exact mode rejects a count-only edit and every edit rejects an exact array combined with count. New writes use canonical `{ sampling: { mode: "auto", count } }` or `{ sampling: { mode: "values", values, count } }`; legacy root `count` remains readable and is removed from continuous sampled configs on the next write.
- Exact values survive legend layout/style/title, theme and Canvas replay. Scale, data, encoding or facet replay that makes a stored exact value invalid fails before returning a new program. Shared facets validate against the shared effective domain; independent facets require the values to fit every participating domain. A combined categorical+size target rejects root `values` until an explicit block selector chooses one sampled block.
- Categorical `layout` omission은 stored edge/legacy-bottom을 보존한다. Style/title/border edit나 Canvas/scale/encoding replay가
  mode를 바꾸지 않는다. Explicit editLegend/editLegendLayout({layout})만 mode를 전환한다.
- All legend families accept four edges and four plot corners. Left/right는 center alignment, vertical flow, top title이다. Edge 변경 시 omitted direction은 새 edge의 default로 추론하고, 새 edge에 적용되지 않는 저장된 설정은 초기화한다(아래 "Legend space on a default Canvas"의 이동 규칙). `count` rematerializes an existing size block.
- Gradient의 titlePosition top/bottom은 createLegend/editLegend/editLegendLayout 모두 허용하고 left는 모두 거절한다. Side alignment와 titleStyle의 동일 validation/immutable rejection evidence는 `test/unit/actions/guides/legend-option-parity.test.js`다.
- Gradient edits own `count` and `gradient`; opacity edits own `count`, `itemGap`, and a single point symbol recipe.
  Horizontal opacity edits also own `titlePosition`; entering `"left"` without explicit spacing selects the inline
  8-pixel symbol-label and 20-pixel sample defaults.
  Interval edits own all four positions, layout:"edge", horizontal align/direction/columns/titlePosition, swatch recipe, text style와 title visibility. Side는 vertical, center align, top title, single column이며 columns1은 허용한다. Position 변경 시 omitted direction은 새 edge에 맞춰 추론한다. 새 edge에 적용되는 layout controls는 유지하고, 적용되지 않는 저장된 align/titlePosition은 초기화한다. 같은 edit에 직접 쓴 incompatible side controls는 오류다.
  Kind-incompatible options fail before the prior program changes.
- Standalone size edits own edge/corner/grid layout, border, `title`, `count`, `labels`, and `titleStyle`, including focused title/label/count actions. Continuous count is 2..10,000; discrete size legends reject explicit count and always materialize every interval. Custom/auto/hidden title and partial styles survive Canvas/scale/filter replay. Labels default to font12/normal and offset12 after the sample slot; titles to font13/600. Side 전체 occupied top은 plot.y이며 item pitch는 최소18이다. Equal-area scale mapping, formatter와 symbol defaults를 유지한다. Unrelated categorical targets never supply inherited appearance or placement. Basic creates size legends but does not expose editors. Symbol, gradient and order remain unsupported for standalone size.
- Sampled size/stroke-width titleStyle accepts color/fontSize/fontFamily/fontWeight/align; offset belongs to labels.
- 독립적으로 명시한 size edge는 같은 target의 categorical `legacy-bottom` 배치를 상속하지 않는다. 서로 다른 edge의 두 범례는 자체 typography를 보존하며 생성 순서, Canvas/scale 변경 및 persistence replay와 무관하게 유지된다. 실제 placement를 결합해 상속하는 경우의 `layout:"edge"` 제약은 유지한다. Evidence: `test/unit/actions/guides/independent-size-legend-placement.test.js`.
- Stroke-width edits own edge/corner layout/grid/border, `title`, `count`, `labels`, and `titleStyle`. Symbol, gradient and order options are rejected. Label `offset` controls the minimum distance after the occupied sample slot (32-pixel line plus the widest stroke). Exact current item placement is defined in the stroke-width item layout section below.
- Effect: stores graphical config immutably and invokes the corresponding wrapped rematerialization action.
  Categorical symbol recipe changes reconcile concrete graphic types without leaving stale objects. If the
  edited block participates in a side lane, all sibling blocks rematerialize before the lane is placed again.
- Errors: missing/ambiguous target, empty/unknown edit, invalid title mode, incompatible options, invalid count/style,
  insufficient margin, and overlap with left y-axis guides.

- `channel`과 whole-group `at`/`blockLayout`을 함께 주면 `invalid-option`, `reason: "group-placement"`, `optionPath`, `use: "editLegend"`로 거부한다. `channel`을 빼면 whole legend를 놓고, block 자체 anchor는 `position`으로 준다.
- Block family에 없는 option(categorical의 `gradient`·`count`, continuous color가 없는 `representation`, point sample이 없는 `clipHeight`, 여러 block target의 `values`)은 `invalid-option`, `reason: "block-option"`, `optionPath`로 거부한다. `values`는 `use: "editLegendBlock"`을 준다.
- Categorical block을 따르는(`inheritPosition`) size block은 whole-target 배치 편집(`position`·`layout`·`align`·`direction`·`columns`·`titlePosition`·`offset`)을 자기 config에도 기록한다. 따라서 categorical block을 제거해도 size block은 그 배치에 남는다. 자체 item 간격(`itemGap`)은 유지한다.

### Formal values — `editLegend`

- Implemented: the signature above with `channel?: LegendChannel | "all"`, `title?: NonEmptyString | "auto" | false`, `channels?: readonly LegendChannel[]` for whole-target replacement, and `values?: readonly number[] | "auto"` for standalone sampled content.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

- 기본(adopted) layout에서 저자가 준 edge legend `offset`은 최소값이다: 같은 edge의 axis lane 안에 legend를 두게 되는 값은
  inferred offset이 서는 자리(lane 끝 + 8)에 그린다. 이 규칙은 한 block과 여러 block의 group(color + size) 모두에 같다
  (`resolveLegendAxisOffset`; 이전에는 group만 `guide-space`로 거부했다). Strict layout은 겹침 거부를 유지한다.
- `offset: "auto"`는 legend offset을 layout에 돌려준다: 편집 대상 block마다 kind의 기본 offset(categorical 8, 그 밖 30,
  in-plot 8)과 `inferredOffset:true`로 돌아가 axis lane에서 다시 측정한다. `alongOffset: "auto"`는 group의 along offset을
  0으로 한다(group은 남는다). Facet parent legend(`editFacetParentLegend`)는 `"auto"`를 받지 않는다(미구현).
- Facet의 shared legend를 plot 안(`top-left` 등)으로 옮기는 편집이 plot inset에 맞지 않으면 기본 layout에서 cell이
  부족분(`plotShortfall`)을 column/row 수로 나눈 만큼 자란다(`recoverFacetPlotRoom`, 최대 4회). Strict layout과
  exact plot은 거부를 유지한다.

### Value coverage — `editLegend`

- ✅ Covered: `offset: "auto"`(전체/한 channel block), shared in-plot legend가 작은 facet을 키우는 경우와 strict 거부.
  Evidence: `test/unit/actions/guides/guide-offset-reset.test.js`, `test/unit/actions/canvas/layout-status.test.js`.
- ✅ Covered: point 7×7 content replacement, continuous/interval/size/opacity replacement, independent width owner, hidden titles, styles/order/recipe preservation, invalid/occupied content atomicity and Canvas replay.
- Evidence: `test/unit/actions/guides/legend-content-editing.test.js` and content-editing pairs in `test/contracts/legend-content-render.test.js`.

- ✅ Covered: inferred/explicit target and ambiguity/missing-target errors.
- ✅ Covered: `position`만 바꾸는 이동에서 적용되지 않는 align/titlePosition/direction/legacy layout의 초기화, columns와
  style의 유지, 같은 edit에 쓴 incompatible 설정의 거부, 모든 legend family. Evidence:
  `test/unit/actions/guides/legend-move-settings.test.js`.
- ✅ Covered: left combined categorical/size position, partial nested style/border/count edits, and exact primitive
  equivalence.
- ✅ Covered: custom/hidden/auto title transitions and symbol recipe reconciliation.
- ✅ Covered: gradient count/extent and opacity count/gap/symbol edits with incompatible-kind rejection.
- ✅ Covered: standalone size count, exact equal-area radii, labels/titleStyle/offset, custom/hidden/auto title, focused editors, invalid/missing/ambiguous options, independent owners and Canvas/scale/filter replay.
- ✅ Covered: stroke-width count, labels/titleStyle, custom/hidden/auto title, four-edge layout, borders, bounded option rejection and
  scale/Canvas rematerialization.
- ✅ Covered: exact sampled values state transitions, remembered automatic count, reverse mapping, zero samples, scale/facet invalidation, theme/layout/Canvas replay, all renderer paths and strict TypeScript declarations (`test/contracts/legend-values.test.js`).
- ✅ Covered: Canvas/edit action-order convergence, insufficient margin, immutability, trace, browser/PNG parity.
- ✅ Covered: explicit edge/legacy-bottom default, mode transitions, focused color/title style preservation,
  Full/Basic nested creation, Canvas/scale/encoding-removal replay and incompatible legacy grid controls.
- Evidence: `test/unit/actions/guides/legend-bottom-layout.test.js` and bottom-mode pairs in
  `test/contracts/legend-lifecycle-render.test.js`.
- Evidence: `test/unit/actions/guides/legend-channel-selection.test.js` and
  `test/contracts/legend-content-render.test.js` prove exact explicit/inferred point content across Full/Basic,
  recipe provenance and ordered component replacement, with independent primitive graphics and pixels.
- Evidence: `test/unit/actions/guides/size-legend-editing.test.js`, `test/contracts/legend-lifecycle-render.test.js`,
  `test/unit/actions/guides/legend-edit-actions.test.js`,
  `test/unit/actions/guides/stroke-width-legend.test.js`,
  `test/unit/actions/guides/legend-lifecycle.test.js`, and regression-scatterplot left-legend variant.

### Legend space on a default Canvas

기본 Canvas(`layout: "strict"`가 아님)에서 legend는 공간 때문에 거부되지 않는다.

- 순서: authored margin → measured layout(legend가 감기고, plot보다 넓은 top/bottom block은 margin까지 뻗음) →
  Canvas 성장. In-plot(corner) legend와 gradient group이 plot inset보다 크면 plot에 모자란 폭·높이
  (`plotShortfall`)만큼 Canvas가 커진다. 자리는 저자가 준 corner 그대로다.
- Legend 때문에 Canvas가 한쪽으로만 크게 커지면(성장 배율의 차이가 2배 초과) CORE.md의 요청 종횡비 후보가 적용된다.
  160×120 Canvas의 60개 항목 legend는 한 열로 160×2648이 되는 대신 4:3 Canvas에서 여러 열(side, corner) 또는 여러
  행(top/bottom)으로 감긴다. Label이 `Group name G <n>`이면 right 659×495, left 664×498, top 790×592, bottom 784×588,
  top-left 760×570이고, `Group name <n>`이면 right 574×431, top 733×550이다.
- 저자가 `columns`를 쓰지 않은 legend가 여러 열 또는 행으로 감기면 `inspectProgram().findings`에 `legend-wrapped`
  finding이 생긴다.
- Side(left/right)와 corner legend에 받을 수 없는 `align`(center 외), `direction`(vertical 외), `titlePosition`(top 외),
  item legend의 `columns`(1 외)를 쓰면 기존 메시지 뒤에 `Leave <option> out, or place the legend above or below the plot: editLegend({ position: "bottom", <option>: <value> }).`
  를 붙여 거부한다. Details는 `code: "invalid-value"`, `reason: "fixed-placement"`, `optionPath`, `use: "editLegend"`이며
  안내한 호출은 그대로 받아들여진다(`src/actions/guides/legends/placement.js`,
  `test/unit/actions/guides/legend-move-settings.test.js`).
- 유지하는 거부: `layout: "strict"`, 열로 감아도 exact-inner `plot`에 들어가지 않는 in-plot legend
  (`In-plot legend does not fit the plot; reduce its content or dimensions.` 뒤에 CORE.md의 `editCanvas` 안내,
  `use: "editCanvas"`, `requiredPlot`), exact-inner `plot` Canvas에서 `at`과 명시적 `offset`으로 준 legend group의
  자리가 Canvas를 벗어나는 경우(`requiresExplicitCanvas: true`).
- 이동 규칙: `editLegend`/`editLegendLayout`로 `position`만 바꾸면 새 자리에 적용되지 않는 저장된 설정은 그 자리의
  기본값으로 돌아간다. Side(left/right)와 corner로 가면 `align`은 center, `titlePosition`은 top, `direction`은
  vertical이 되고 categorical `layout: "legacy-bottom"`은 `edge`가 된다. `columns`, `itemGap`, `offset`, label/title
  style, border, symbol recipe는 유지한다. 다시 top/bottom으로 옮겨도 초기화된 값은 돌아오지 않는다.
- 같은 edit에 직접 쓴 설정은 쓴 그대로 판단한다. `editLegend({ position: "right", align: "left" })`는
  `Side legends currently require center alignment.`로, `titlePosition: "left"`는
  `Side legends require a top title.`로 계속 거부한다.
- Evidence: `test/unit/actions/guides/legend-move-settings.test.js`,
  `test/unit/actions/canvas/plot-space-growth.test.js`, `test/unit/actions/in-plot-legends.test.js`,
  `test/unit/actions/guides/grouped-legend-placement.test.js`.

## `editLegendBlock`

- Signature: `editLegendBlock({ target?, channel?, title?, values?, count?, order?, gap?, text?, symbol?, labelMap? })`.
- Full 전용 H3 action이다. `target`을 생략하면 `editLegend`처럼 차트의 유일한 범례를 고르고(없으면 `missing-resource`,
  여럿이면 `ambiguous-target`과 `candidates`), `channel`을 생략하면 그 범례의 유일한 block을 고른다(여럿이면
  `ambiguous-target`과 channel `candidates`). 범례에 없는 channel은 `missing-resource`와 그 범례의 channel
  `candidates`로 거절한다. 두 selector 외 최소 한 change가 필요하다. Basic에는 이 method가 없다.
- Block identity는 graphic ID나 배열 위치가 아니라 정렬된 channel 집합이다. 따라서 merged
  color+shape block은 color와 shape 어느 channel로 선택해도 같은 title/text/symbol/gap state를 편집하고,
  순차 호출은 마지막 명시 객체로 교체한다. 별도 size/opacity/strokeWidth block은 sibling categorical
  block을 바꾸지 않는다.
- `title`은 string이며 `""`는 그 block title graphic을 숨긴다. Nonempty title은 semantic guide title과
  block override를 함께 갱신하고 field inference를 해제한다.
- `values`와 `count`는 continuous size, opacity, strokeWidth 및 continuous color-symbol sampled block에서 기존 exact-sampling 계약을
  사용한다. `values:"auto"`는 기억한 automatic count로 돌아간다. Categorical, discrete size,
  strip 표현인 color/stroke gradient와 interval block은 이를 거부한다.
- `order`는 현재 categorical domain의 typed scalar 전체를 정확히 한 번 포함한 permutation이어야 한다.
  Partial list, duplicate, missing/extra value와 display text 기반 비교는 거부한다. 결과는 기존 semantic
  legend order owner에 `{ values }`로 저장된다.
- `labelMap` accepts a categorical display map, or a numeric-only map on a continuous sampled size block. It uses typed
  `readonly { value: DatasetScalar; label: string }[] | "auto"`다. Raw typed value를 표시 문자열로만
  바꾸며 semantic domain, order, symbol count와 selection identity는 유지한다. 같은 label을 여러
  category에 쓰거나 `""`로 text를 숨길 수 있다. Array는 전체 교체하고 `[]`는 empty map을 저장하며
  빈 label은 concrete text item만 생략하고 원래 category/symbol/item slot을 유지한다. 모두 숨겨도
  빈 text collection은 유효하며 lane/persistence/facet replay는 남은 symbol bounds를 사용한다.
  `"auto"` removes only this block's map override. Continuous size keys must be finite numbers;
  equality is exact (0 and -0 are duplicates). Keys outside current samples remain stored and can
  become active after sampling edits. Unmapped values use the existing numeric formatter. `[]` stores
  an explicit empty map. Empty labels omit only text while retaining every sample, symbol and item slot.
  No scale/domain/area/order or raw data changes. Opacity, strokeWidth, discrete size, gradient and interval
  blocks reject maps. Creation has no map; omission preserves it.
  Evidence: `test/unit/actions/guides/size-legend-label-map.test.js` and `test/contracts/legend-blocks.test.js`.
- `gap`은 non-negative finite block-internal spacing이다. Root position, align, direction, columns와
  edge-lane order는 바꾸지 않는다. Gradient에서는 기존 12-pixel title/sample spacing을 기준으로 적용된다.
- `text`는 item labels의 `fontSize`, `fontFamily`, `fontWeight`, `color`만 받는 closed object다.
  `text:{}`는 block-local text override 전체를 지워 현재 root/base style로 돌아간다. Label offset과
  numeric format은 이 action의 text patch가 아니다.
- `symbol`은 `size`, `fill`, `stroke`, `strokeWidth`, `opacity`만 받는 closed object다. `size`는 point
  glyph area px²이고 내부 radius로 한 번 변환된다. 객체는 전체 교체이므로 생략한 이전 속성은 base
  recipe로 돌아가며 `symbol:{}`는 override를 완전히 지운다.
  Size sample에 `stroke`만 지정하고 `strokeWidth`를 생략하면 base의 no-outline 폭0을
  concrete circle에 명시하여 모든 renderer와 editable snapshot에서 유효한 값을 유지한다.
  명시 폭은 그대로 쓰며 `stroke` 자체도 생략한 sample의 기존 concrete shape는 바꾸지 않는다.
- Mapping channel을 덮는 symbol property는 오류다: size block의 size, opacity block의 opacity,
  strokeWidth block의 strokeWidth, categorical color block의 fill, categorical stroke block의 stroke,
  color interval의 fill, stroke interval의 stroke. Gradient block은 모든 symbol property를 거부한다.
  Recipe에 해당 glyph type이 없어서 적용 가능한 layer가 하나도 없는 property도 오류다.
- Override는 현재 legend kind config 안의 canonical channel-set key에 저장한다. Exact samples는 sampling,
  categorical order는 semantic order owner에만 저장하여 derived values와 concrete IDs를 복제하지 않는다.
  Canvas/layout/theme/scale/data replay는 현재 base style 위에 override를 다시 적용한다.
- Content change나 encoding removal에서 같은 key는 그대로 유지한다. Membership이 바뀌면 compatible
  text/symbol/gap만 새 block에 옮긴다. Title, explicit order 또는 labelMap이 있는 split/key change는 거부한다.
  여러 old blocks의 merge는 override와 order가 canonical deep-equal일 때만 허용한다. Removed block
  state는 삭제되어 같은 channel을 다시 만들 때 부활하지 않는다.
- Ordinal↔gradient/interval scale-family transition도 title/content ambiguity는 거부하고 compatible
  text/gap과 destination이 지원하는 symbol patch만 이동한다. 모든 transition과 layout 오류는 이전
  semantic/graphic/config/context/trace와 caller input을 바꾸지 않는다.

### Formal values — `editLegendBlock`

- Implemented: `editLegendBlock({ target?: UserId; channel?: LegendChannel; title?: string; values?: readonly [number, ...number[]] | "auto"; count?: IntegerIn[2,10_000]; order?: readonly CategoryValue[]; gap?: NonNegativeFinite; text?: { fontSize?: PositiveFinite; fontFamily?: NonEmptyString; fontWeight?: FontWeight; color?: NonEmptyString }; symbol?: { size?: NonNegativeFinite; fill?: NonEmptyString; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; opacity?: UnitInterval }; labelMap?: DisplayLabelMap | "auto" }): ChartProgram`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editLegendBlock`

- ✅ Covered: separate categorical+size edits, merged-member identity, exact sampling/order ownership,
  nonempty/hidden title, text/symbol replacement and stale-property cleanup.
- ✅ Covered: categorical, sampled size/opacity/strokeWidth, interval and gradient effective materialization,
  block gap, Canvas/layout/theme replay, removal/recreation and Full/Basic boundary.
- ✅ Covered: categorical typed label mapping, duplicate visible labels without symbol merging, reset/fallback,
  unsupported-family rejection and immutable raw domain.
- ✅ Covered: split/merge/content removal and ordinal↔continuous family transition preflight, incompatible
  title/order/symbol conflicts and complete immutable rejection.
- ✅ Covered: strict declarations, packed Node/TypeScript consumer, lower-level graphic equivalence and same-run
  decoded-PNG pixel hash.
- Evidence: `test/contracts/legend-blocks.test.js`, `test/contracts/legend-block-types.test.js`,
  `test/unit/actions/guides/legend-channel-selection.test.js`,
  `test/unit/actions/scales/color-transitions.test.js`, and `scripts/package-consumer.js`.

## `editLegendLayout`

- Signature: `editLegendLayout({ target?, channel?, position?, blockLayout?, at?, layout?, align?, direction?, columns?, offset?, titlePosition?, itemGap?, rowPadding?, titlePadding? })`.
- Layout-only facade이며 최소 한 layout change를 요구하고 wrapped `editLegend`를 호출한다. 저자가 쓴 빈 요청은 chart를 그대로 반환한다(LIFECYCLE.md).

### Formal values — `editLegendLayout`

- Implemented: `editLegendLayout(options: EditLegendLayoutOptions)`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editLegendLayout`

- ✅ Covered: explicit/inferred target, left layout, invalid options and exact Gate parity.
- No proposal: semantic channel binding은 focused layout edit의 범위가 아니다.
- Evidence: `test/unit/actions/guides/legend-edit-actions.test.js` and Roadmap 3 focused-editing Gate.

## `editLegendLabels`

- Signature: `editLegendLabels({ target?, channel?, offset?, color?, fontSize?, fontFamily?, fontWeight?, format? })`.
- Label style/format만 `editLegend({ labels })`로 전달한다. 최소 한 change가 필요하다. 저자가 쓴 빈 요청은 chart를 그대로 반환한다(LIFECYCLE.md). `format`은 continuous
  family에서만 지원하고 explicit token의 결과가 겹치더라도 그대로 유지한다.

### Formal values — `editLegendLabels`

- Implemented: `editLegendLabels(options: EditLegendLabelsOptions)`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editLegendLabels`

- ✅ Covered: partial style merge, offset and continuous format, shared categorical/size application, trace and invalid option rejection.
- No proposal: label text는 resolved domain이 소유하며 appearance action으로 교체하지 않는다.
  Empty-string nominal values는 domain에서는 보존하고 visible label은 deterministic `(empty)`로 표시한다.
- Evidence: `test/unit/actions/guides/legend-edit-actions.test.js`.

## `editLegendTitle`

- Signature: `editLegendTitle({ target?, channel?, title?, color?, fontSize?, fontFamily?, fontWeight?, align? })`.
- `title`은 `NonEmptyString | "auto" | false`; 나머지는 `titleStyle`로 전달한다.

### Formal values — `editLegendTitle`

- Implemented: `editLegendTitle(options: EditLegendTitleOptions)`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editLegendTitle`

- ✅ Covered: style-only edit, title mode validation and nested `editLegend` trace.
- No proposal: title 위치는 `editLegendLayout`의 `titlePosition`이 소유한다.
- Evidence: `test/unit/actions/guides/legend-edit-actions.test.js`.

## `editLegendSymbols`

- Signature: `editLegendSymbols({ target?, channel?, symbol?, count?, gradient?, order?, overflow? })`.
- Legend kind별 기존 symbol/count/gradient validation을 그대로 사용한다.

### Formal values — `editLegendSymbols`

- Implemented: `editLegendSymbols(options: EditLegendSymbolsOptions)`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editLegendSymbols`

- ✅ Covered: combined categorical-size count, kind incompatibility and rematerialization.
- ✅ Covered: rounded fallback path collections to plain/layered swatches, auto restoration, repeated edits, immutable data revision and mixed-recipe facet replay; complete concrete output matches the same recipe at creation.
- No proposal: symbol/count/gradient 외 kind-specific component는 현재 없다.
- Evidence: `test/unit/actions/guides/legend-edit-actions.test.js`.
- Rounded sample evidence: `test/unit/actions/guides/rounded-legend-recipe.test.js`.

## `editLegendBorder`

- Signature: `editLegendBorder({ target?, channel?, border })`.
- `border`는 `boolean | LegendBorderOptions`이며 required다.

### Formal values — `editLegendBorder`

- Implemented: `editLegendBorder(options: EditLegendBorderOptions)`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editLegendBorder`

- ✅ Covered: partial border merge, invalid boundary and exact Gate parity.
- No proposal: border removal은 `border: false`로 표현한다.
- Evidence: `test/unit/actions/guides/legend-edit-actions.test.js` and Roadmap 3 focused-editing Gate.

Focused actions accept `channel?: LegendChannel` with the same existing-block selection and errors as `editLegend`.

Focused actions는 별도 stored schema를 만들지 않고 `editLegend`의 target resolution, closed kind policy,
config normalization과 rematerialization을 공유한다. Evidence:
`test/unit/actions/guides/legend-edit-actions.test.js` and Roadmap 3 focused-editing Gate.

## `removeLegend`

- Signature: `removeLegend({ target?, channels?, suppress? } = {})`.
- `target`은 explicit mark ID 또는 unique existing legend owner로 resolve한다. Multiple owners는 `channels`가 한
  target에만 존재하더라도 explicit target을 요구해서 기존 target inference를 유지한다.
- Legend가 하나도 없는 unit chart에서 `target`·`channels` 없는 호출은 program을 그대로 반환한다(singular guide lifecycle).
- Omitted `channels`는 one stable mark target에 속한 모든 categorical, size, continuous color, interval, opacity와
  stroke-width block을 complete semantic/graphic/config resource 단위로 제거하는 기존 behavior다.
- Explicit `channels`는 unique non-empty subset of
  `"color" | "stroke" | "strokeDash" | "strokeWidth" | "shape" | "size" | "opacity"`이며 matching content만
  제거한다. Combined categorical block의 일부 color/shape/strokeDash만 요청하면 남은 채널로 같은 범례를 재작성한다. 독립 stroke block은 stroke 요청으로만 제거한다.
  마지막 채널을 제거하면 block을 삭제한다. Duplicate/unknown channel과 empty selection은 오류다. 요청한 channel의
  block이 없으면 chart를 그대로 반환한다(LIFECYCLE.md).
- Partial categorical 재작성은 title visibility/custom 또는 inferred title, labels/titleStyle, layout/border/order와 explicit recipe를 보존한다.
  Auto recipe는 남은 채널로 재추론한다. Category-to-color/shape/dash scale 배정은 변경하지 않는다.
  Categorical content는 retained sampled companions 앞에 생성하여 direct creation과 같은 drawing order를 유지한다.
  Encoding 제거도 같은 content revision owner를 사용하며 숨긴 제목을 다시 만들지 않는다.
- Retained block은 그대로 보존하고 categorical+size 또는 same-side lane layout dependency가 바뀌면 existing
  `rematerializeLegend`를 wrapped child로 호출한다. Categorical block만 제거하고 size를 보존하면 inherited categorical typography를
  해제하고 자체 stored style/position에서 다시 materialize한다. Removed composite block은 retained size를
  재생성하지 않고 ordinary `createLegend`로 다시 만들 수 있다.
- Mark encodings, resolved/semantic scales와 source data는 제거하지 않는다. Shared semantic-kind state는 another
  retained block이 소유할 때 삭제하지 않는다. 모든 selector validation은 첫 state change 전에 끝난다.

- `suppress`는 boolean이며 기본 false다. true이면 실제 제거된 owner/channel만
  `materializationConfigs.guides.suppressedLegends[target].channels`에 저장한다. Fused block 제거는
  함께 제거된 모든 채널을 기록하며 partial categorical revision의 잔여 채널은 제외한다.
- `createGuides`의 inferred 및 explicit legend channel 선택은 이 제외 의도를 존중한다.
  새로운 미삭제 채널은 계속 생성할 수 있다. Explicit `createLegend`는 실제 복원한 채널만 제외 목록에서 지운다.
  다른 mark의 범례·데이터·스케일은 변하지 않는다. Mark 제거는 해당 제외 intent도 정리한다.
- Facet parent 삭제는 같은 제외 intent를 source snapshot에 반영하여 source 편집·공유 범례 재생성에서도 유지한다.
  Facet의 명시적 복원은 기존 `editFacetSource({action:{method:"createLegend",options:{...}}})`를 사용한다.
  Concat은 기존 explicit child target dispatch를 사용하며 다른 child는 유지한다.
- Evidence: `test/unit/actions/guides/legend-suppression.test.js` (불변성, 선택 채널, fused ownership,
  facet 전후 삭제, source/Canvas/encoding replay, concat, persistence, 명시적 복원).

- 범례 block이 사라지면(`removeLegend`, `removeEncoding`, `editPlot({color:false})`) 남은 block은 그 block이 처음부터 없었던 것처럼 배치한다. Series+size, color+shape, gradient+size의 모든 edge에서 같고, gradient plot의 density legend도 hue 범례 제거 후 plot 옆(`right+50`)으로 돌아온다. Density legend가 있으면 side lane을 다시 계산한다. Evidence: `test/unit/actions/guides/legend-removal-relayout.test.js`.

- Plot record가 있는 mark의 whole-target `removeLegend()`는 그 plot의 결정으로 `plots.<owner>.options.guides.legend = false`에 기록한다(request invariant `keepLegendDecision`). 이후 field encoding, `editPlot`, `switchMark`(polar↔Cartesian 포함)는 범례를 다시 만들지 않는다. 같은 mark의 범례가 다시 생기면(`createLegend`, `createGuides`) 기록을 거둔다. `channels` 일부 제거와 encoding과 함께 사라진 범례(`removeEncoding`)는 결정이 아니며, 다음 field가 범례를 가져온다. Rebuild는 plot이 여전히 encode하는 범례만 "작성자가 제거한 것"으로 본다. 같은 invariant는 plot의 범례가 남아 있는 채 자리를 옮긴 요청(`editLegend({ position })` 등)의 `position`을 `guides.legend.position`에 기록한다. 그래서 encoding과 함께 사라졌다가 다시 생긴 범례, `switchMark`·`editPlot`이 다시 그린 범례가 작성자가 고른 자리에 선다. 자리만 말하는 `guides.legend`는 범례가 설명할 encoding이 없는 plot에서는 범례를 요구하지 않는다(`resolveFacadeGuidePlan`). Rebuild가 되살린 범례는 같은 field의 범례일 때만 작성자가 지운 것으로 보고, 그 block의 channel만 지운다(같은 field를 color와 shape로 보이던 범례가 있던 plot의 새 color 범례는 남는다).
- Field encoding이 가져오는 새 block은 mark의 범례가 공유하는 edge(및 alignment)나 group `at`에 합류한다. 그 자리에 들어가지 않으면 기본 자리(right)에 놓는다. Evidence: `test/unit/actions/guides/legend-decision-lifecycle.test.js`.

### Formal values — `removeLegend`

- Implemented: `removeLegend(options?: { target?: UserId; channels?: readonly LegendChannel[]; suppress?: boolean })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeLegend`

- ✅ Covered: inferred/explicit/ambiguous/unknown target, omitted whole-target compatibility and complete categorical
  cleanup.
- ✅ Covered: combined categorical complete/partial selection, independent size/opacity removal, standalone categorical,
  gradient, interval and stroke-width removal, retained-block rematerialization and recreation.
- ✅ Covered: empty/duplicate/unknown/missing channels, encoding/scale preservation and prior-program/caller immutability.
- Evidence: `test/unit/actions/guides/remove-guides.test.js`,
  `test/unit/actions/guides/legend-content-removal.test.js`, `test/unit/actions/guides/legend-lifecycle.test.js`,
  `test/contracts/legend-content-render.test.js` and `test/contracts/legend-lifecycle-render.test.js`.

## `createGuides`

- Facet에서 default guides가 이미 모두 있으면 기존 children/graphics를 재사용하며 마지막 wrapped createGuides trace는 유지한다. 새 collection 또는 명시적 옵션은 source action 검증과 rederive 경로를 따른다.

- Signature: `createGuides({ axes?, grid?, legend? })`.
- `axes`, `grid`, `legend`: 해당 child option object, `false`, 또는 생략. 생략은 semantic applicability
  inference, `{}`는 명시적 선택+inference, false는 opt-out이다.
- Effect: applicable axes → grid → legend wrapped actions을 deterministic order로 호출한다. title은 guide가
  아니므로 포함하지 않는다.
- Lifecycle: aggregate create-only다. 생성 뒤 변경과 제거는 axis, grid와 legend child action이 소유하며, 한 번에 지우는
  대칭 action은 `removeGuides`/`removeAxes`다.
  Generic `editGuides`는 의도적으로 없으며 aggregate에 별도 edit gap은 없다.
- 생략한 branch의 자동 추론은 guide 종류와 관계없이 한 규칙을 따른다: chart가 보이지 않는 applicable guide를
  하나씩 만든다(axis는 channel별 x/y/theta/radius, grid는 방향별, legend는 mark별이며 다른 legend가 이미
  보여 주는 scale만 쓰는 mark는 그 legend를 공유한다). 이미 있는 guide는 그대로
  두며 다시 만들거나 옵션을 바꾸지 않는다. 그래서 제거된 axis, grid, legend는 모두 인자 없는 `createGuides()`로
  돌아오고(예: `removeXAxis()` 뒤 x axis만 다시 생기고 y axis와 그 편집은 유지), facade가 만든 guide 뒤에 새
  appearance encoding을 추가하면 새 legend만 생긴다. `removeLegend({ suppress: true })`로 제거한 legend는
  suppression이 기억하므로 돌아오지 않는다. 다른 mark의 legend가 slot을 차지해 한 mark의 legend를 만들 수
  없으면 그 mark는 건너뛰고 나머지를 만든다. 아무것도 없을 때 결과는 입력 program과 같다.
  추론한 grid는 plot 생성 action의 기본값을 따른다: 격자를 요청할 때만 그리는 종류(strip, beeswarm, rug)의 layer는
  grid 추론에서 빠지고, 생성 때 `guides.grid`를 요청한 plot은 다시 포함된다. 그래서 facade가 기본으로 그리는 것과
  인자 없는 `createGuides()`가 되돌리는 것이 같다(`test/unit/actions/guides/inferred-grid-follows-plot-defaults.test.js`). 명시적으로 전달한
  branch object는 direct child의 create 계약을 따른다.
- 명시한 collection branch와 `createAxes`/leaf 같은 direct child 호출은 singular guide lifecycle([`../README.md`](../README.md))의
  create 규칙을 따른다: 이미 있는 guide는 같은 binding이면 요청이 새로 말하는 것만 고치고, 없는 것은 만든다. Chart facade의
  component 단위 missing-only 보완과 호환성 검사는
  [공통 facade guide 계약](BASIC_CHARTS.md#facade-guide-reuse)이 소유한다.
- Polar omission은 실제 저장된 theta/radius channel별 axis와 grid만 선택한다. Arc color encoding은
  categorical legend applicability에 포함되며 theta-only count arc는 radial guide를 합성하지 않는다.
- 오류: 명시적 all-false 요청, mark 없는 program 또는 ambiguous child inference는 거부한다. 기존 mark가 있고 한 branch 이상이 생략된 자동 추론에서 applicable guide가 없으면 immutable no-op으로 성공한다.
- Coverage: `test/unit/actions/guides/guide-collection-actions.test.js`와 size/regression/density guide tests가
  chart-type applicability, standalone size inference, forwarding, opt-out, ambiguity와 trace를 검증한다.

### Formal values — `createGuides`

- Implemented: `createGuides({ axes?: false | Parameters<ChartProgram["createAxes"]>[0]; grid?: false | Parameters<ChartProgram["createGrid"]>[0]; legend?: false | Parameters<ChartProgram["createLegend"]>[0] } = {})`
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —; new guide type requires an approved child action first.

### Value coverage — `createGuides`

- `axes`, `grid`, `legend`
  - ✅ Covered: omission/applicability inference, `{}` explicit selection, nested options, `false` opt-out.
  - ✅ Covered: automatic progressive creation preserves stored collections and creates a newly applicable missing collection.
  - ✅ Covered: each removed axis channel, grid direction and legend comes back alone for Cartesian, Polar and
    distribution kinds; shown guides keep their edits; a suppressed legend stays removed; nothing missing leaves
    the chart unchanged. Evidence: `test/unit/actions/guides/create-guides-restores-missing.test.js`.
  - ✅ Covered: theta-only arc의 theta axis/grid + color legend, radial guide absence.
  - ✅ Covered: unsupported/non-object values, no selected guide and ambiguous child errors.
  - ✅ Covered: all-three selection, nested forwarding and child order are executable; leaf actions own exhaustive
    nested value classes so the aggregate does not duplicate their Cartesian product.
- ✅ Covered: automatic continuous-color/opacity selection and nested continuous legend options.
  - ✅ Covered: nested top/right axes and categorical left legend forwarding.
- No proposal: title remains intentionally separate. New guide types should be added only with a concrete domain action.
- Evidence: `test/unit/actions/guides/guide-collection-actions.test.js` and density/regression guide tests.

## `removeAxes`

- Signature: `removeAxes()`.
- Chart가 보이는 모든 axis를 각 axis remover(`removeXAxis`, `removeYAxis`, `removeThetaAxis`, `removeRadialAxis`,
  `removeParallelAxes`)로 지운다. 없는 axis는 건너뛰며 아무 axis도 없으면 program을 그대로 돌려준다.
  각 remover가 자기 제거 결정을 기록하므로 지운 axis는 `editPlot`·`switchMark` rebuild를 건너 유지되고
  `createGuides()`/`createAxes()`가 다시 만든다. Composition과 facet은 action wrapper의 unit dispatch를 따른다.

### Formal values — `removeAxes`

- Implemented: `removeAxes(): ChartProgram`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeAxes`

- ✅ Covered: Cartesian/polar removal, absent no-op, persistence through editPlot/switchMark, createGuides restore.
- Evidence: `test/unit/actions/guides/remove-guides-collection.test.js`.

## `removeGuides`

- Signature: `removeGuides({ axes?, grid?, legend? } = {})`.
- `createGuides`의 대칭 제거다. 옵션 없음은 axis·grid·legend 모두, `true`로 지정한 kind가 있으면 그 kind만,
  `false`는 그 kind를 남긴다. Axis는 `removeAxes`와 같은 remover, grid는 `removeGrid()`, legend는 legend target마다
  `removeLegend({ target })`이다. 없는 guide는 건너뛰고 아무것도 없으면 program을 그대로 돌려준다. 지운 guide는 각
  remover의 결정 기록으로 `editPlot`·`switchMark`를 건너 유지되며 `createGuides()`가 되돌린다. Boolean이 아닌 값은
  `invalid-value`.

### Formal values — `removeGuides`

- Implemented: `removeGuides(options?: { axes?: boolean; grid?: boolean; legend?: boolean })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeGuides`

- ✅ Covered: all kinds, selected kinds, kept kind, absent no-op, several legends, persistence and restore.
- Evidence: `test/unit/actions/guides/remove-guides-collection.test.js`.

## `createTitle`

- Signature: `createTitle({ text, subtitle?, position?, align?, offset?, alongOffset?, gap?, maxWidth?, wrap?, lineHeight?, subtitleLineHeight?, titleStyle?, subtitleStyle? })`.
- `text`: 필수 non-empty string; `subtitle`은 optional non-empty string이다. 두 문자열의 LF/CRLF/CR explicit line break를 보존하고 각 hard line에 maxWidth wrapping을 적용한다. 빈 hard line은 원래 index와 줄 간격을 예약하지만 빈 text graphic은 만들지 않는다. 각 전체 문자열에는 하나 이상의 non-empty hard line이 필요하다. Renderers에는 newline 없는 non-empty concrete text item만 전달한다. Font/color 문자열은 여전히 newline을 거부한다. Evidence: `test/unit/actions/guides/title-hard-breaks.test.js`, `test/unit/actions/guides/title-blank-lines.test.js`.
- `position`: `"top" | "bottom" | "left" | "right"`; 기본 top. top/bottom rotation은 0, left는
  `-Math.PI / 2`, right는 `Math.PI / 2`다.
- `align`: `"left" | "center" | "right"`, 기본 left; plot bounds 기준이다. Facet parent title은 translated child
  plot bounds의 union을 사용하며 child margin, axis text/title, composition padding과 shared legend를 제외한다.
- top/bottom align은 plot의 x start/center/end이고 left/right align은 edge 진행 방향의
  top/center/bottom이다.
- Facet/concat의 top title은 최종 retained graphic bounds(축 텍스트, header, shared legend 포함)를 기준으로
  예약된 lane의 빈 공간을 사용해 title/subtitle block과 content 사이 간격을 최대 16 logical pixels로 줄인다.
  이미 더 가까운 lane, child Canvas 크기/margin/placement, explicit `topLane:"shared"`의 배치는 유지한다.
  제목/부제/style/header/legend/Canvas replay마다 같은 기준을 적용한다.
  Evidence: `test/unit/actions/composition/title-content-clearance.test.js`.
- `offset`: finite number, 기본 `0`; top/bottom은 y, left/right는 x Canvas axis에서 block을 이동한다.
- `alongOffset`: finite signed logical pixel, 기본 `0`. Top/bottom의 title/subtitle 전체 block을 X 방향, left/right는 Y 방향으로 같은 양만큼 옮긴다. 양수는 right/down이며 기존 outward `offset`과 독립이다. 실제 bounds/guide 충돌 검증은 이동 후 적용하고 edit/reset/Canvas replay에서도 유지한다.
- `gap`: non-negative finite number, 기본 `8`; title/subtitle 사이 거리다.
- `maxWidth`: positive finite reading-axis width. 지정하면 wrapping이 활성화되고 `wrap` 기본값은 `"word"`다.
  `maxWidth`를 생략한 left/right title은 자신이 따라 놓이는 Canvas 변의 길이에 맞춰 word wrap한다(unit chart는
  Canvas height, composition과 facet parent는 합성 Canvas height). Canvas는 그 뒤에도 모자랄 때만 커진다. 이 wrap은
  layout의 것이며 `titleConfig.maxWidth`로 저장하지 않는다. Top/bottom title의 기존 동작은 그대로다.
  Evidence: `test/unit/actions/canvas/plot-space-growth.test.js`,
  `test/unit/actions/composition/composed-space-fallbacks.test.js`.
- `wrap`: `"word" | "character"`; `maxWidth` 없이 지정하면 오류다. word mode의 oversized token은
  character fallback을 사용하고 두 mode 모두 Unicode grapheme cluster를 보존한다. 결합 문자, 한글 자모 조합, emoji modifier·ZWJ·flag cluster를 나누지 않으며 cluster 하나가 maxWidth보다 넓어도 그대로 한 줄에 둔다.
  Boundary는 실행 환경의 `Intl.Segmenter` grapheme 정책을 사용하고 renderer는 저장된 concrete line만 그린다.
  Evidence: `test/unit/actions/guides/grapheme-wrapping.test.js`, `test/browser/backend-compatibility.browser.js`.
- `lineHeight`: positive finite number; `maxWidth`가 필요하고 title/subtitle의 resolved fontSize 이상이어야 한다.
  생략 시 각 style의 fontSize × `1.2`를 사용한다.
- `subtitleLineHeight`: finite number이며 저장된 `subtitleStyle.fontSize` 이상. 부제가 숨겨져도 같은 검증을 적용한다.
  부제 줄 간격만 명시/저장된 이 값 → 공통 `lineHeight` → 부제 fontSize × `1.2` 순서로 선택한다.
  Hard line에 `maxWidth` 없이 적용할 수 있으며 제목 간격과 기존 공통 간격 검증은 바꾸지 않는다.
  생성 시 생략하면 저장 키가 없고 편집 시 생략하면 유지한다. `subtitle:false`에서 보존하고 전체 title 제거 시 삭제한다.
  별도 reset 어휘는 없으며 null, 비수치, 무한대, 부제 fontSize 미만은 원자적으로 거부한다.
- `titleStyle`, `subtitleStyle`: `{ color?, fontSize?, fontFamily?, fontWeight?, fontStyle?, align? }`; positive fontSize,
  non-empty strings와 string/finite weight를 사용한다. `fontStyle`은 `"normal" | "italic"`이며 생략 시 normal이다.
  제목과 부제에 독립 적용되고 text measurement key, wrapping, 편집, 저장/복원과 모든 renderer에 유지된다.
- Effect: text만 semanticSpec에 저장하고 geometry/style은 concrete text graphics와 title config에 저장한다.
  wrapping은 shared deterministic text metric으로 materialization하고 renderer는 line break를 추론하지 않는다.
  실제 rotated occupied bounds가 해당 margin에 맞지 않거나 same-edge guide와 겹치면 오류다(strict). 기본 Canvas와
  strict가 아닌 exact-inner `plot`에서는 authored `maxWidth`가 없는 긴 title이 CORE.md의 text frame에 맞춰
  줄바꿈하고 margin이 커지며, 이 줄바꿈은 `title-wrapped` finding으로 보고한다. 음수 `offset`이 title을 plot 위나
  Canvas 가장자리 밖으로 옮기면 성장 없이 `use: "editTitle"`과 맞는 offset을 안내해 거부한다(CORE.md).

### Formal values — `createTitle`

- Implemented: `createTitle({ text: NonEmptyString; subtitle?: NonEmptyString; position?: TitlePosition; align?: "left" | "center" | "right"; offset?: Finite; alongOffset?: Finite; gap?: NonNegativeFinite; maxWidth?: PositiveFinite; wrap?: TitleWrap; lineHeight?: PositiveFinite; subtitleLineHeight?: PositiveFinite; titleStyle?: TextStyle; subtitleStyle?: TextStyle })`
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createTitle`

- `text`, `subtitle`
  - ✅ Covered: required non-empty title, subtitle omitted/present, empty/non-string rejection.
- `position`
  - ✅ Covered: omission→`"top"`, all four positions, rotation, align/offset, invalid value, `maxWidth` 없는 left/right
    title의 Canvas 변 길이 wrap(unit, composition, facet).
- `align`
  - ✅ Covered: `"left" | "center" | "right"`, default left, invalid value, asymmetric unit margins와
    facet child-plot union.
- `offset`
  - ✅ Covered: zero/default, positive/negative finite values within layout, non-finite/out-of-layout rejection.
- `gap`
  - ✅ Covered: default `8`, zero/positive, negative/non-finite rejection.
- `titleStyle`, `subtitleStyle`
  - ✅ Covered: default and explicit color/fontSize/fontFamily/fontWeight, invalid values.
- ✅ Covered: word/character wrapping, long-token fallback, Unicode, maxWidth dependency, inferred/explicit lineHeight.
- ✅ Covered: independent subtitleLineHeight precedence, hard/wrapped/blank lines, four edges, hidden subtitle restoration, Canvas/facet replay, persistence, and atomic invalid/style/overflow rejection. Evidence: `test/unit/actions/guides/subtitle-line-height.test.js`, `test/contracts/text-metrics-types.test.js`, `test/browser/subtitle-line-height.browser.js`.
- ✅ Covered: actual occupied-bounds failures, same-edge guide collision, Canvas rematerialization and
  primitive/public exact equivalence.
- Evidence: `test/unit/actions/guides/title-actions.test.js` and
  `test/unit/actions/composition/facet.test.js`.

## `editTitle`

- Signature: `editTitle({ text?, subtitle?, position?, align?, offset?, alongOffset?, gap?, maxWidth?, wrap?, lineHeight?, subtitleLineHeight?, titleStyle?, subtitleStyle? })`.
- `titleStyle.fontSize`/`subtitleStyle.fontSize`만 바꾸는 edit는 저장된 `lineHeight`·`subtitleLineHeight`가 새 크기를
  덮지 못할 때 저장된 leading 비율을 유지하도록 같은 비율로 키운다(shared `carryLineHeight`). 여전히 덮는 값은 유지하고,
  같은 호출에서 덮지 못하는 줄 간격을 직접 지정하면 오류다.
- 기존 chart title이 필수이며 최소 한 option을 요구한다. 저자가 쓴 빈 요청은 chart를 그대로 반환한다(LIFECYCLE.md). Omitted property는 기존 값을 유지한다.
- `text`와 string `subtitle`은 semantic text를 교체하고 `subtitle: false`는 semantic subtitle과 concrete
  subtitle graphics를 제거한다. 이후 string subtitle로 다시 만들 수 있다.
- `titleStyle`과 `subtitleStyle`은 제공된 leaf만 기존 graphical config에 merge한다.
- Layout/wrapping option은 stored complete config와 합친 뒤 `createTitle`과 동일한 contract로 검증한다.
- Effect: semantic text edit와 graphical config update를 분리하고 wrapped `rematerializeTitle`을 호출한다.
  single text와 wrapped text collection, subtitle 존재 여부와 edge rotation 변화는 stale graphic 없이 reconcile한다.
- Title이 없으면 singular guide lifecycle([`../README.md`](../README.md))에 따라 같은 option으로 `createTitle`에 위임한다
  (`subtitle: false`는 생략과 같다). 이때 `text`가 없으면 `reason: "missing-resource"`로 거부한다.
- Errors: text 없는 missing title, empty/unknown edit, invalid value/dependency, strict layout의 insufficient margin와 same-edge collision.

### Formal values — `editTitle`

- Implemented: `editTitle({ text?: NonEmptyString; subtitle?: NonEmptyString | false; position?: TitlePosition; align?: "left" | "center" | "right"; offset?: Finite; alongOffset?: Finite; gap?: NonNegativeFinite; maxWidth?: PositiveFinite; wrap?: TitleWrap; lineHeight?: PositiveFinite; subtitleLineHeight?: PositiveFinite; titleStyle?: TextStyle; subtitleStyle?: TextStyle })`
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

- `offset`과 `alongOffset`은 `"auto"`를 받는다: 기본값(0)으로 돌아간다(AXES.md의 guide offset reset).

### Value coverage — `editTitle`

- ✅ Covered: `offset`/`alongOffset` `"auto"` reset. Evidence: `test/unit/actions/guides/guide-offset-reset.test.js`.
- ✅ Covered: text/subtitle replacement, subtitle removal/restoration and empty edit unchanged.
- ✅ Covered: four-edge transition, partial nested style merge and existing wrapping-config merge.
- ✅ Covered: single/collection reconciliation, rotation-property reconciliation, trace and immutability.
- ✅ Covered: Canvas/edit action-order convergence, insufficient margin, guide collision and exact variant equivalence.
- Evidence: `test/unit/actions/guides/title-actions.test.js` and density-area wrapped-title variant tests.

Facet parents apply the same horizontal displacement to every painted title/subtitle line relative to the translated child-plot union and reject text outside the composed Canvas. Previously ignored nonzero offsets and previously accepted overflowing facet titles are corrected; valid zero-offset output remains unchanged. Evidence: `test/unit/actions/composition/facet-title-along-offset.test.js`.

Along-offset evidence: `test/unit/actions/guides/title-along-offset.test.js`는 네 edge의 전체 title/subtitle 이동, default/reset, create/edit convergence, Canvas replay, semantic/previous-program immutability와 invalid/overflow rejection을 검증한다. `test/contracts/text-metrics-types.test.js`가 공개 numeric option을 검증한다.

## `removeTitle`

- Signature: `removeTitle()`.
- Removes semantic title/subtitle, every concrete title graphic and stored title materialization config. It accepts
  no options. Without a title resource it returns the program unchanged (singular guide lifecycle).

### Formal values — `removeTitle`

- Implemented: `removeTitle(): ChartProgram`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeTitle`

- ✅ Covered: title/subtitle cleanup, no-options validation, missing-resource behavior and immutability.
- Evidence: `test/unit/actions/guides/remove-guides.test.js` and Roadmap 3 focused-editing Gate.

### Stroke-width item layout

Full의 createLegend/editLegend/editLegendLayout은 position right/left/top/bottom, layout edge, align/direction/columns/titlePosition, offset/itemGap과 border를 지원한다. Side는 vertical/center/one column/top title이다. Default offset30, side itemGap18, line length32, label offset12와 기존 font/color/scale formatter를 유지한다. 공통 item layout 뒤 전체 occupied top을 plot.y에 맞춘다. Side에서 두꺼운 sample/큰 label/title이 기본 시작 좌표를 넘으면 title 아래 gap12를 확보하도록 첫 sample을 내린다. Horizontal은 maximum sample stroke width를 row height에 포함하며 각 sample stroke extent와 실제 visible labels/title을 Canvas bounds 및 border 계산에 포함한다. Hidden title은 제외하고 stored title은 보존한다. `layout: "strict"`에서는 생성·편집·Canvas/scale replay 모두 공간 부족을 오류로 반환하고, 기본 Canvas는 방을 낸다.

Basic의 기존 export/encoding/family 경계는 유지한다. Width는 Full-only이며 새 direct action은 없다. Symbol recipe/gradient/order는 거부한다. TitleStyle의 offset도 거부하며 labels offset은 허용한다.

Evidence: `test/unit/actions/guides/stroke-width-legend-edges.test.js`, `test/contracts/stroke-width-legend-edges.test.js` (독립 literal primitive/graphics/Canvas calls/pixels), `test/unit/actions/guides/stroke-width-legend.test.js`, installed package/browser probes.

### Size item layout와 side label 간격

Size는 실제 최대 diameter와 minimum slot width32를 측정하고 circle을 slot 중앙에 둔다. Labels.offset은 slot 오른쪽 기준(default12)으로 통일했다. 기존 center-relative28의 explicit value는 새 기준으로 해석하므로 기존 offset≥16에서 같은 상대 위치를 원하면 16을 뺀 값을 사용한다(radius≤16의 slot32인 경우). 큰 radius는 slot을 확장하여 default sample-label gap12를 확보한다. Font/color/area mapping/count/formatter는 유지한다. Side item pitch는 max(18, diameter, label font size×1.2)이며 큰 title/item은 제목 아래 gap12를 확보한다.

Full/Basic의 standalone create는 네 방향과 layout edge, horizontal align/direction/columns/titlePosition, offset/itemGap, text styles 및 border를 지원한다. Full edits와 Canvas/scale/filter/content replay가 같은 owner를 사용한다. Side item controls는 interval/width와 같은 vertical/center/one column/top title 계약이다. Visible circle/text/background가 Canvas를 벗어나면 실패하고 hidden title은 제외한다.

Combined categorical+size side는 각 owner의 content를 먼저 materialize한 뒤 lane이 결합한다. Size는 categorical의 private size 좌표를 읽지 않는다. Shared label start44는 최소값이며 각 block의 symbol center와 requested label 간격을 수용하도록 확장한다. Retained size 자체 border는 content와 함께 재배치하고 outer categorical group border가 그 occupied bounds를 포함한다. Top/bottom 결합도 지원하며 아래 group 계약을 따른다. 전체 family의 same-edge collision은 이 문서의 공통 최종 상태 검증을 따른다.

Evidence: `test/unit/actions/guides/size-legend-edges.test.js`, `test/contracts/size-legend-edges.test.js`, 기존 size content/editor/lane 및 Cars regression primitive pairs.


### Combined horizontal layout

Categorical+size create/edit/content replacement은 모든 edge를 허용하고 legacy-bottom 결합은 오류다. Horizontal에서는 categorical position/align/direction/columns/titlePosition/offset/itemGap이 두 block의 effective geometry다. Size 자체 설정은 덮어쓰지 않아 categorical 제거 후 복원하며 자체 title/visibility/count/labels.offset/border를 보존한다. Shared typography patch와 categorical title edit 의미는 기존과 같다.

각 block의 실제 title/text/symbol/stroke/nested border bounds를 측정해 categorical→size 순서로 gap40을 두고 배치한다. Plot 폭을 넘으면 다음 outward row로 wrap한다. Top title/content 간격은12이며 sample보다 큰 label도 content 높이에 포함한다. Inline title은 content와 함께 이동한다. 두 block union을 categorical border로 둘러싸고, single combined group의 outer occupied bounds를 plot 폭의 align과 plot edge offset에 맞춘다. 여러 group이 있으면 결합 내부를 보존한 채 atomic block으로 기존 horizontal lane에 넣는다. Size graphics는 categorical 뒤, independent continuous companion 앞에 생성해 creation/content replay의 drawing order도 보존한다.

`layout: "strict"`에서 Canvas overflow 또는 최종 chart title/x-axis guide와 교차하면 immutable failure다. 기본 Canvas에서 plot 폭보다 넓은 두 block row는 measured layout에서 margin까지 뻗고, 그래도 모자라면 Canvas가 그 폭만큼 커진다. Evidence: `test/unit/actions/guides/combined-legend-edges.test.js`, `test/unit/actions/canvas/plot-space-growth.test.js`, `test/contracts/combined-legend-edges.test.js`, packed consumer/browser 및 Cars replay. 다른 family의 전체 C2 collision/transition matrix 완료를 뜻하지 않는다.

### 항목형 interval/stroke-width의 실제 sample spacing

공통 item layout은 배치 전에 sample별 stroke bounds를 측정한다. Interval slot은 swatch width+strokeWidth, height+strokeWidth다. Width slot은 line length32+maximum strokeWidth이고 height는 maximum strokeWidth다. 각 sample의 nominal origin을 공통 slot 안에 옮기고 labels.offset은 slot의 occupied right 뒤 minimum gap(default interval8/width12)이다. 두께가 다르면 label column을 유지하여 얇은 sample의 실제 gap은 커진다. Size의 minimum32 slot은 유지한다.

Side pitch와 첫 item/title gap12, horizontal row/column/inline 배치, border와 Canvas fit이 같은 actual extent를 사용한다. Default stroke도 포함하므로 interval의 기존 actual label gap7.75를8로 교정한다. Width의32px line length는 유지되며 stroke extent만큼 slot과 label column이 확장된다. 공간 부족은 earlier program을 변경하지 않는 오류다.

Evidence: `test/unit/actions/guides/item-legend-stroke-spacing.test.js`의72case matrix/lifecycle, `test/contracts/item-legend-stroke-spacing.test.js`의독립 literal primitive/graphics/order/PNG, existing interval/width/size paired references 및 package/browser probes.

### 범주형 recipe·shape·font의 실제 sample spacing

Categorical color/series는 모든 line/point/swatch layer의 실제 bounds와 nominal minimum slot의 union을 예약한다. Mapped point shape의 path miter와 stroke도 포함한다. Labels.offset은 공통 occupied slot 오른쪽 뒤 minimum gap(default color8/series10)이며 좁은 sample도 같은 label column을 사용한다. Side pitch는 max(itemGap,actual symmetric sample height,label font height), 첫 sample은 visible title 아래12px를 확보하며 최종 전체 occupied top은 plot.y다. Top/bottom grid와 inline title은 실제 sample/label/title 높이를 사용하고 border는 visible bounds+padding이다. Default stroke0.5와 line2도 반영한다.

Legacy-bottom은 labels centerY=Canvas.height−28, title centerY=height−52를 유지하며 actual slot width로 row를 배치한다. Fixed title와 item이 겹치거나 visible content가 plot bottom을 침범하면 오류다. Content와 border의 Canvas fit도 검사한다. Hidden title은 제외한다.

Evidence: `test/unit/actions/guides/categorical-legend-spacing.test.js`의240case와96mapped-shape matrix, lifecycle/shared/legacy; `test/contracts/categorical-legend-spacing.test.js`의4독립 primitive/graphics/order/PNG; existing chart references와installed package/browser probes.

## Exact-inner Canvas layout

Canvas `plot` 모드는 title/legend 측정 overflow에 맞춰 바깥 Canvas와 margin을 함께 확장한다.
Title은 해당 side의 기존 guide 바깥에서 16px + offset 간격으로 배치되며 domain guide transaction
종료 전 다시 materialize한다. 수평 legend block이 plot보다 넓어도 독립된 row로 배치할 수 있으며
최종 occupied bounds가 바깥 Canvas expansion을 결정한다. 명시적 내부 plot 크기는 변하지 않는다.
고정 외부 크기 모드의 plot-width restriction과 collision 오류는 유지한다.
Evidence: `test/unit/actions/canvas/inner-plot-size.test.js`, `test/unit/grammar/layout/canvas-overflow.test.js`.

### Explicit size legend edge

Standalone `createLegend({channels:["size"],position:...})`의 명시 position은 같은 target의 categorical edge보다 우선한다. Position 생략은 기존 categorical edge inference를 유지한다. 명시 size edge가 categorical과 다르면 별도 lane으로 materialize하며 same-edge는 기존 combined geometry를 유지한다. `editLegend`의 size-only position 편집도 명시 선택을 보존한다. Categorical+size를 함께 명시해 생성하는 요청은 기존 size block을 다시 같은 edge에 결합하고 자체 position은 제거 후 복원을 위해 보존한다. 생성/resize/scale refresh에서 같은 규칙을 사용한다. Private config `inheritPosition`은 omission inference를 저장하며 이전 snapshot의 생략 상태는 기존 inheritance로 읽는다.

## Explicit alignment of top legend titles

- `LegendTitleStyleOptions.align?: "left" | "center" | "right"` aligns the top
  title within the existing measured content span, including title/body width
  and excluding border padding/strokes. Every categorical, series/stroke,
  color/stroke gradient, color/stroke interval, sampled size, opacity and
  stroke-width family supports it on its existing placements. Multiline title
  lines share the anchor; body layout, vertical gap and semantic values remain
  unchanged. Actual occupied bounds, group translation and fit/collision checks
  are recomputed normally.
- Omission preserves each native family/layout's previous concrete result and
  does not store a new resolved default. Whole `editLegend.titleStyle` and
  focused `editLegendTitle.align` additionally accept edit-only `"auto"` to
  remove the key and restore the layout default. Creation and stored snapshots
  reject `"auto"`, unknown values and invalid types.
- An explicit alignment conflicts with inline `titlePosition:"left"`, including
  hidden titles. A whole edit can reset alignment and change titlePosition
  together. Hidden top titles retain explicit style for restoration.
- Nested guide/facade creation and combined block style inheritance preserve
  the option. Existing per-block shared label/title `text` patches do not gain
  a title-only alignment field. Existing facet promotion restrictions remain.
- Pure title layout owns anchors; the legend style grammar owns enum/reset
  validation; saved state stores only optional explicit enums. Materializers
  explicitly publish concrete text alignment and renderers remain unchanged.
- Evidence: `test/unit/actions/guides/legend-title-alignment.test.js` and
  `test/browser/legend-title-alignment.browser.js`.

### Independent gradient orientation and bottom titles (#200)

- Color/stroke gradient direction horizontal/vertical is independent of all eight anchors. Creation omission preserves historical position-derived orientation; editing omission preserves explicit intent, and edit-only auto removes it. The optional canonical gradientDirection belongs to the existing family config; symbols.direction remains independent and the inactive gradient intent survives representation switching.
- Horizontal ramps use length×thickness, values left→right and labels below. Vertical ramps use thickness×length, values bottom→top, labels left only at the left anchor. Existing transformed/reverse/midpoint evaluators remain authoritative.
- Gradient-only bottom title occupies the complete strip/tick/label union plus native gap12; horizontal strip-center / vertical strip-left anchors respect titleStyle.align. Hidden title has no occupied bounds; hard breaks/blank lines persist.
- Side lanes move horizontal/bottom-title ramps as rigid content, preserving text alignment. Group/facet/Canvas/data/scale persistence reuse existing placement and fit checks; no Canvas auto-growth. Explicit gradient direction cannot silently disappear during a scale-family transition.
- Evidence: test/unit/actions/guides/gradient-layout.test.js.

### Block-local position (#193)

- editLegendBlock.position accepts8anchors or inherit; reset removes only blockOverrides[key].position. Selected editLegend/editLegendLayout use that same owner. No selector retains existing whole-group position.
- Materializers use transient local frames; inherited/local partition occurs before packing. Local occupied bounds place independently with native edge gaps/axis lane and8px corner inset. Group placement/at/layout changes cannot overwrite local anchors. Collision and insufficient Canvas reject atomically; no auto-growth/new coordinate/offset API.
- Local positions survive scale/data/Canvas rematerialization and persistence. Canonical block key is checked on load; ambiguous/wrong-owner stored positions reject. Different local anchors cannot merge silently; explicit group position resets placement conflicts only.
- Unit evidence: test/unit/actions/guides/legend-local-position.test.js. Facet parent final-union integration is coordinated with #206, using localLegendPosition/localLegendPlacement pure exports; legacy shared promotion stays unchanged without overrides.

### Ordinal size-shape combination (#171)

- create/editLegend.combine separate|size-shape uses the existing categorical series owner for paired channels shape,size and their two ordinal scales. One point owner, same categorical field/data/grain and identical typed ordered domains are mandatory. Physical mapped areas and shapes use the same native evaluators as marks.
- Omitted create/separate preserve previous output; omitted edit retains an existing combination. Omitted channels infer the pair and keep color independent; explicit pair selection must be exactly shape+size. New combinations use supplied styles or combined native defaults. Split copies shared title/text/placement and retains independent color.
- Either alias edits/moves/removes the entire block; removal leaves mark encodings. Fixed shape/size overrides reject. Existing local position, mapped label order, opacity and shared style controls remain available. Invalid data/scale revision rejects atomically; malformed/stale persisted combination/areas reject.
- Native group planner packs these explicitly combined independent blocks; no renderer rotation or fake data is introduced. Evidence: test/unit/actions/guides/size-shape-legend.test.js.


### Explicit recipe layer opacity (#208)

- `symbol.layers` line/point/swatch opacity is optional finite0..1. Omission
  preserves fallback graphics; replacement omission/auto removes explicit intent.
- A point/swatch recipe's authored opacity emits concrete normal only for that
  recipe, not for an existing block override or inherited fallback. Fill/stroke
  are attenuated once; lines use their single-stroke opacity. Mapped size-shape
  physical geometry remains unchanged. Labels/title/frame have independent paint.
- Shared pure opacity validation rejects invalid create/edit/load input.
  Source/data/scale/Canvas replay retains ownership and immutable inputs.

### Sample symbol windows (#176)

`clipHeight?: PositiveFinite` on creation clips eligible point-bearing samples to
an anchor-centered logical-height window. Whole/focused symbol/block edits also
accept `"auto"` to remove only that window; omission preserves it. Size, opacity,
sampled color, and point-bearing categorical or combined recipes are supported.
Gradient bodies, interval swatches, line-only recipes and stroke-width samples
reject it. Every layer of one composite sample shares one nested concrete Canvas.
Its horizontal extent includes the original stroke; vertical bounds intersect the
window. Areas, radii, paths, sample values, opacity-zero geometry and typed
sample identities remain unchanged. Labels, titles and borders are never clipped.
Pitch uses visible glyph bounds and label bounds with the original minimum gap.
Small glyphs are not enlarged. Nested Canvas bounds intersect every ancestor
window; root Canvas overflow checks still see geometry outside that root.
Persistence, immutable edits, data/scale/Canvas replay and removal share the same
materializer. Authored facet-parent intent stores each block window independently;
scaffolding does not propagate it into an unclipped gradient sibling. Ordinary
child composition uses valid namespaced private graphics while source mark item
identities remain stable. Evidence: legend-symbol-window unit and browser tests,
and facet-parent-symbol-window unit tests.


### Quantitative color-size combination

- `createLegend` / whole `editLegend.combine: "color-size"` selects exactly color+size (omitted channels imply this pair). One ordinary Cartesian circle point owner, same quantitative field/data/grain, continuous scales and identical finite nondegenerate numeric endpoints are required. Encoded shape, ordinal size, independent fields/grains, or incompatible live edits reject atomically, without splitting.
- `guideConfigs.legend.colorSize` owns target, field/type, colorScale/sizeScale, shared numeric domain, sampling, symbol and native item layout/style. `guide.legend.colorSize` references both scales and its title. One descriptor key `["color","size"]` aliases both selectors; no fabricated dataset or mark is created.
- Each sample independently maps its fill and physical area through the original public color/size scale evaluators; radius is sqrt(area/PI). One strictly increasing exact numeric sample list or automatic count is used. Numeric labelMap, explicit values, windows, local positions, focused edits and removal resolve the same block. Scalar fill/size/radius overrides reject. The point symbol accepts stroke/strokeWidth/opacity; categorical layer-opacity semantics are not inferred here.
- Whole combine omission retains policy; separate restores native gradient+size with compatible common text/title/placement, exact samples and compatible sample styles only on size. Recombination starts with new combined defaults; local-anchor merge conflicts require explicit relocation. Persistence validates both live scale references, eligibility, semantic owner, sampling and mapped domain.
- Full and Basic create through the existing facade; supported Full editors/rematerialization/replay keep both references current. Stable independent geometry: `test/charts/combined-legends` numeric 0/5/10 -> black/#808080/white and radii1/2/3, exact graph/order/native calls/decoded pixels.

### Facade legend capability boundary

- Facade guides always resolve their own mark target; a second mark cannot satisfy a combination on behalf of a line, area, bar, heatmap, interval, or endpoint facade. Their declarations permit `combine: "separate"` only. Ordinary Scatter/Regression/Strip/Beeswarm point facades retain both combinations. PolarScatter retains ordinal `size-shape`; quantitative `color-size` requires a Cartesian point. Raincloud retains ordinal `size-shape` through its enabled points, while its categorical-only color input cannot satisfy `color-size`.
- `titlePosition: "bottom"` remains gradient-only. Path and categorical-only facade guide declarations permit top/left; actual continuous-color consumers and generic guide actions retain bottom. No runtime inference, target override, or coverage exemption is added.
- Approval scope remains the one-point-owner contract for ordinal combination and the Cartesian-circle contract for quantitative combination. Evidence: `test/contracts/facade-legend-combination-types.test.js`, `test/contracts/facade-legend-owner-capabilities.test.js`, and the exhaustive Cartesian/hierarchical realistic facade matrices. Those matrices retain the original profiles and add actual successful combination, dashed-frame, separate, and gradient-bottom calls.

### Gradient exact tick values

- 기존 createLegend/editLegend values가 color/stroke gradient에도 적용된다. 값은 1..100 finite strict-ascending/domain-included, log positive이며 count와 동시 명시는 거부한다. 편집 생략은 보존, values:"auto"는 기억된 count 복원, 같은 호출의 count 재지정은 허용한다. 활성 exact 상태의 count 단독 편집은 거부한다.
- 위치는 실제 수치 척도 [0,1] mapping이며 midpoint/끝값 자동 삽입은 없다. Ramp/mark/domain은 변하지 않는다. [35,85]의 [40,60,80]은 [0.1,0.5,0.9]이고 길이125 세로 ramp의 상단 기준 [112.5,62.5,12.5]다.
- 저장은 기존 gradient/strokeGradient guide owner의 optional sampling이며 auto 복원은 optional key를 제거한다. Legacy count와 기억된 count는 일치해야 한다. 과거 생략 출력/상태는 유지한다. Representation 전환은 exact sampling을 유지하고, 다른 scale family로의 전환은 custom sampling을 버릴 수 없다.
- editLegendBlock의 gradient sample 편집 제한은 유지한다. 한 block의 값은 editLegend channel selector로 바꾼다. Shared facet은 동일 sampling만 결합한다. 잘못된 data/scale/domain 편집과 persistence는 원본 program/input/trace를 보존하고 거부한다.
- Evidence: test/unit/actions/guides/gradient-exact-values.test.js; 기존 legend-values/sampled-color-legend 검사.
## Guide inference and mixed appearance channels

- Datum-only positional anchors는 자동 axis/grid 후보가 아니다. Rug의 anchor scale에 축 제목을 추론하지 않는다.
- `createLegend({channels:[...]})`는 Rect/Bar/Arc/Text의 독립 channel들을 기존 owner별 block으로 생성한다. Opacity/strokeWidth sampled block도 다른 channel과 함께 생성할 수 있다. Point의 호환되는 categorical color/size/shape block은 유지하며 서로 다른 field 또는 continuous color/stroke는 별도 block으로 나눈다. Categorical overflow는 continuous/sample block에 전달하지 않는다.
- `createGuides`는 facet/grid/repeat parent에서도 retained source의 native guide action을 실행하고 모든 child를 재도출한다. 기존 guide collections와 parent title/header/layout은 보존한다.
- Evidence: `test/unit/actions/facet-source-action.test.js`, `test/unit/actions/encodings/rect-appearance.test.js`, `test/unit/actions/guides/mixed-appearance-guides.test.js`.

### Composition parent title placement

`createTitle` and `editTitle` support all four positions on facet and concat parents. Top/bottom
read horizontally; left/right rotate the complete title/subtitle reading block.
The inferred Canvas reserves a lane outside child guides and shared legends, with
alignment against the child plot union and the same signed `alongOffset` semantics.
Composition layout edits rematerialize that reservation without changing authored padding
or child plots. Unsupported overflowing text/offsets still fail atomically.
Evidence: `test/unit/actions/composition/facet-title-along-offset.test.js`.

Concat title ownership, shared color snapshot collection, and restoration rules: [COMPOSITION](COMPOSITION.md#concat-parent-titles-shared-color-guide-and-uniform-surfaces).

### Tangential legend placement

- `createLegend`, `editLegend`, and `editLegendLayout` accept optional finite signed `alongOffset` logical pixels, default zero. Top/bottom and in-plot corners translate right for positive values; side anchors translate down. `offset` retains its perpendicular/inset meaning. No mark encoding or sample recipe changes.
- Fine shifts on the same edge retain the block’s packing slot, so siblings do not reflow when it moves. Changing to a different edge retains the existing repacking behavior.
- Whole-target intent lives in the existing legend-group placement; singular-channel intent lives in its existing block override and moves only that block. Omitted edits preserve values, zero resets displacement, and selected `position: "inherit"` clears local position plus displacement. Combined channels keep one block identity.
- `at` and edge placement (including alongOffset) are mutually exclusive. A retained free placement needs an explicit position before accepting alongOffset. Nonfinite values, overflowing corner bounds, Canvas overflow, and collisions reject atomically. Existing omission state remains unchanged.
- Unit, facet-owned/promoted, and shared concat owners consume the same placement; serialization, Canvas/data replay, and native Canvas/SVG rendering retain concrete translated bounds.
- Evidence: `test/unit/actions/guides/legend-along-offset.test.js`, `test/contracts/legend-spacing-types.test.js`.

## Retained legend visibility

`editLegend`의 전체 옵션, `labels`, `titleStyle`은 각각 `visible?: boolean`을 받는다. 전체와 각 text 표시 상태는 독립적이다. 숨겨도 typography, samples, scale binding, layout, title content를 보존한다. 전체를 켜도 별도로 숨긴 라벨·제목은 그대로다. 자동 guide, Canvas replay, shared facet ownership, editable persistence에서 유지한다. 숨긴 guide의 geometry는 유지하므로 토글로 차트를 이동시키거나 상대 anchor를 끊지 않는다.

검증: `test/unit/actions/guides/guide-visibility.test.js`, `test/contracts/guide-visibility-types.test.js`.

Categorical size legend blocks also accept typed `editLegendBlock.labelMap`, including numeric-coded ordinal categories. Hard breaks in categorical legend entries preserve blank lines, measure the full block and reserve row spacing; ticks/symbols and source values remain intact. Continuous opacity/gradient and discretized intervals are not added to labelMap support. Evidence: `categorical-hard-breaks.test.js`, `size-legend-label-map.test.js`.

### Explicit group overflow diagnostics

명시한 group offset/free anchor의 Canvas overflow는 여전히 원자적으로 실패하며 inner plot sizing에서도 자동 margin 확장을 허용하지 않는다. 기존 `canvas-overflow` 진단에 실제 부족한 네 방향 크기와 내부 `requiresExplicitCanvas` 표시를 보존한다. Native layout transaction은 이 표시를 존중하고, host는 별도 공개 `editCanvas` 호출을 기록한 다음 동일 group 편집을 재시도할 수 있다. 잘못된 위치를 묵시적으로 바꾸거나 native 오류를 숨기지 않는다. Evidence: `test/unit/actions/guides/legend-group-state.test.js`.

## 텍스트 컴포넌트 정렬

사용자 승인: 앱 `docs/inline-text-alignment.md`의 계약과 “이 API 확장으로 진행” 응답.
`titleStyle.align`/`subtitleStyle.align`은 left/center/right이며 측정된 title block
내부에서 각 컴포넌트를 독립 정렬한다. top-level align은 전체 block의 plot anchor를
유지한다. left/right position에서는 기존 회전의 읽기 방향으로 정렬한다.
`labels.align`은 모든 legend family의 기존 label column 안에서 적용하며 기호,
tick, title의 slot은 유지한다. 여러 column은 각각 계산한다. 생략은 기존 native
기하를 그대로 유지하고 명시 undefined, null, 미지원 문자열은 거부한다.
create/edit, Canvas·scale·data replay, 저장 복원과 composition에 같은 계약을 적용한다.
검증: `test/unit/actions/guides/text-style-alignment.test.js`.


### Interval color/stroke-size-shape combination

- `combine: "color-size-shape"`는 하나의 Cartesian Point에서 동일 field/data/aggregate grain의 interval color 또는 stroke, interval size, ordinal shape를 묶는다. `channels`는 color/size/shape 또는 stroke/size/shape이며 생략 시 하나의 hue owner만 추론한다. 둘 다 있으면 명시 선택한다. Hue와 size의 실제 threshold 경계가 같아야 한다.
- `values`는 각 interval에 하나씩 대응하는 finite 오름차순 대표값을 필수로 받는다. 자동 sample/count/reset은 지원하지 않는다. 첫/끝 열린 구간도 finite 대표값을 쓰며, 내부 구간은 왼쪽 포함/오른쪽 제외다. 각 값에 원래 ordinal shape scale의 exact/fallback mapping을 적용하며 shape를 interval로 재분류하지 않는다. Labels는 기존 interval formatter를 쓰고 numeric `labelMap`으로 각 대표값의 문구를 바꿀 수 있다.
- 기존 `guideConfigs.legend.colorSize` owner를 재사용하며 `combine`, `colorChannel`, `shapeScale`로 명시한다. Semantic `guide.legend.colorSize`에도 두 새 binding을 기록한다. 세 channel selector는 한 block에 alias되고 removal은 전체 block을 제거한다. Bound encoding 제거도 전체 combined block을 제거한다.
- Glyph는 기존 Point shape materializer의 area 계약을 사용한다. Hue/size/shape는 실제 scale mapping을 보존하고, unmapped fill/stroke, strokeWidth, opacity는 원래 Point의 fixed appearance를 사용한다. `symbol`은 point type과 unmapped fill/stroke, strokeWidth, opacity만 받는다. 생략/auto는 원래 mark 상속, 명시값은 override다. Mapped hue/size/shape override는 거부한다.
- Create/edit, 개별 channel alias, resize, scale/mark edits, clip, layout, facet/shared composition, persistence는 같은 binding과 geometry를 유지한다. 일부 channel만 남기려면 `combine: "separate"`를 명시한다. Field/grain/threshold mismatch, 잘못된 대표값과 snapshot tampering은 원자적으로 거부한다. 기존 두 채널 조합과 기본 분리 동작은 그대로 유지한다.
- 검증: `test/unit/actions/guides/color-size-shape-legend.test.js`는 30개 원본 point와 6개 실제 sample의 독립 면적/shape/paint, 원본 보존, lifecycle/negative/restore를 검사한다.
