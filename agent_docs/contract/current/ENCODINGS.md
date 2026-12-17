# Encoding action contracts

Current direct-action contracts for this domain. Shared notation and lifecycle rules live in [`../README.md`](../README.md).

## Conditional encodings

Implemented for `encodeColor`, `encodeStroke`, `encodeSize`, `encodeShape`,
`encodeOpacity`, `encodeStrokeWidth`, `encodeStrokeDash`, `encodeAngle`, the existing
`encodeX`/`encodeY`/`encodeX2`/`encodeY2`/`encodeTheta`/`encodeR`/`encodeXOffset`/`encodeYOffset`,
`encodeText`/`encodeDx`/`encodeDy`, and `encodePointRadius`/`encodeRadius`. Existing
`encodeChannels` channel names accept the same forms; pointRadius remains a focused action. `ConditionalEncodingOptions<OrdinaryOptions>` accepts
`target?`, `conditions: [{when,value}, ...]`, and mandatory `otherwise`. Each value
is the existing encoder payload without target. This assignment is exclusive with
ordinary encoding fields for the same channel. Appearance also excludes duplicate
constant mark config; text dx/dy retain the ordinary dormant mark-style fallback.
Basic supports conditionals on its existing color/size/shape methods; this adds
no Full-only action to the Basic entry.

- First-match input order; strict boolean ExpressionV2 or `{selection: UserId}`.
  No truthiness, callbacks or JS source. A zero-valued branch remains zero.
- All branch shapes, fields, types, scale definitions and exact parameter/selection
  references validate before output. Inactive invalid branches reject atomically.
- Direct `encodeX`/`encodeY` requests preflight their final Cartesian frame before
  state-changing child actions, including every conditional branch, guide scale
  rebinding and removal of plot-position intent. Replacing a conditional assignment
  with an ordinary one uses the same check before clearing the previous assignment.
- Direct `encodeChannels` checks its complete Cartesian resource-identity proposal,
  including inactive conditional branches and guide handoff, before its deferred
  draft can invoke state-changing children. Direct range, Histogram, Density, and
  Horizon encoders admit their native final pair before creating an endpoint or
  derived dataset. Internal normalized overlay/plot-anchor authoring keeps the
  outer owner's final-state admission. Evidence: `test/unit/single-y-aggregate-admission.test.js`.
- Existing mark capability, constant/field restrictions and aggregate owners apply.
  Color includes continuous Tick fields; conditional Tick color/stroke remain exclusive.
  Paths and aggregate marks evaluate at their final item grain. Non-unique raw fields
  reject instead of choosing one row. A branch cannot change grouping, stack or layout.
- `layer.conditionals[channel]` is the sole semantic owner: normalized conditions,
  otherwise, ordered exact `parameterInputs` and `selectionInputs`. Otherwise is not
  copied into ordinary encoding or materialization config. Reassignment clears the
  previous owner. Y branches share the unique explicitly requested scale, the existing
  Y/Y2 binding, or the default `y` identity. Distinct explicit Y identities fail the
  [single-Y frame policy](AXES.md#single-y-per-cartesian-frame). Other branch field scales
  get stable target/channel/branch IDs when omitted; reassignment preserves the previous
  branch ID. Explicit scale sharing retains the
  ordinary compatibility and edit rules.
- Every distinct field/type/scale branch binding contributes its full final-item
  population to automatic domains, including inactive branches. Predicate truth does
  not filter statistical input. Detached contributions refresh surviving consumers.
  Categorical color, stroke, shape and dash domains retain first-source appearance
  order after final-item eligibility validation; aggregate cell order does not rename colors.
  `emptyDomain` follows the existing explicit preserve/require-explicit policy.
- One unique field/type/scale binding can drive an existing legend. Multiple bindings
  are explicitly ambiguous; assigning them with an existing affected legend rejects
  atomically. Remove that legend first. Constant-only replacement also requires its
  existing legend to be removed. No implicit first branch or new branch-scale guide API.
- Point size/shape/angle and Tick angle apply before geometry. Overlay points use their
  final aggregate item values; linked lines follow conditional glyph anchors. Other
  appearance is applied by the existing explicit mark output materializer. Identity keys
  retain the correct conditional value when highlights reorder concrete output.
- Parameter/selection edits update exact revisions and rematerialize dependent marks
  in dependency order, including transitive selection-property consumers. Feedback
  cycles reject. All references stay live for removal and inspection. Derived-output
  renames update predicate field nodes and branch field bindings, never string literals.
- Facets share or independently resolve all branch scales using the existing channel
  policy; repeats and explicitly scoped concat children retain local resources.
- Persistence validates closed shapes, exact references, field existence, compatible
  scale roles, duplicate owners and cycles without evaluating predicates. Full restores
  and edits both Full and Basic snapshots. Renderers consume concrete graphicSpec only.
- Bounds: 1–64 conditions, 4,096 aggregate predicate nodes, existing 10,000,000 row-work
  limit, and bounded conditional selection dependency graph. Getter/prototype and cyclic
  payloads fail through the shared descriptor-safe grammar boundary.

Evidence: `test/unit/actions/conditional-encoding.test.js`,
`test/contracts/conditional-encoding-types.test.js` and installed conditional consumer.
Position and text evidence also lives in `test/unit/actions/conditional-position.test.js`,
`conditional-area-position.test.js`, `conditional-bar-position.test.js`,
`conditional-text.test.js`, and `conditional-point-radius.test.js` in the same directory.

### Conditional positions, text and glyph radius

- Point/Tick/independent Text use source rows. Rule and Rect preserve their existing
  endpoint/span topology. Line/Area preserve existing vertices or aggregate groups;
  a branch can select another measure or aggregate without introducing new groups,
  bins, stacks, coordinates, or path order. Bar retains its category/group/bin/item
  membership; Arc retains its row/category membership and native total validation.
- Position branches use their own validated scale. Coupled endpoints share the native
  primary/secondary scale, and proportional Arc theta uses one common angular scale.
  Position axes/grids require one unique binding; ambiguous replacements reject atomically.
  Source-owned Text position authoring remains unsupported.
- `encodeText` branches accept the existing field/value/content/normalizeBy/format
  payload, including category/value/share labels at the source's final item grain.
  Shares use the entire source population, not just the selected branch's items.
  Every branch validates native formatting. Reassignment preserves the same branch's
  format when omitted; the first conditional assignment inherits ordinary text format.
  Null/undefined/empty field content produces no glyph, as for ordinary text.
- `encodeDx`/`encodeDy` accept native finite pixel constants or numeric fields, without
  scales, and remain exclusive to independent Text. Conditional removal restores the
  dormant constant mark style. Field branches or row/selection predicates establish
  row grain; entirely constant content/position/offsets keep one glyph.
- Point pixel radius is stored as `conditionals.pointRadius`, separate from Polar
  `conditionals.radius`. Both public radius aliases normalize the same constant-only
  branch payload. The selected radius becomes area before shape, packing and jitter
  geometry. It cannot coexist with size. Assigning size replaces the pixel radius;
  assigning pixel radius while size is bound rejects until size is removed.
  `removePointRadius` removes this conditional owner and restores the theme default.
- Topology authoring (`group`, `pathOrder`) remains ordinary. Conditions do not introduce
  new mark families, rendering primitives, fonts, or callbacks.

## Position changes and derived alignment

When `encodeX`/`encodeY` replaces an Area's completed independent key, it binds
Overlay areas to the observed source rows. Synthetic rows for the previous key
are never reinterpreted as measurements. For stacked/fill areas, a distinct new
key with unique group/key rows is completed again using the existing fill policy.
The action rejects a measurement used as the completed key, a group used as its
own position, or duplicate group/key rows requiring a new aggregation decision.
It does not aggregate summary rows again. These rejections are immutable and
explain the incompatible grain. Other consumers of the old completed data stay
unchanged. Changing a polar field resets inferred tick/label samples to the new
domain while preserving visual styles. For measured sectors, color follows a
changed theta category when it previously encoded that same category; explicitly
different color roles remain unchanged.

## Shared scale option contract

공유 scale의 domain/range를 갱신하면 변경한 target뿐 아니라 모든 compatible consumer와
그 consumer에 붙은 source-dependent mark를 같은 완료 상태로 rematerialize한다. Data filtering과
appearance encoding도 이 규칙을 따른다. 근거: test/contracts/shared-scale-refresh.test.js.
Encoding 제거, 새 scale ID로의 재연결, field-driven appearance의 상수 전환은 이전 scale의
남은 consumer도 다시 계산한다. Automatic domain은 이탈한 consumer의 값을 제외하고 explicit domain은
보존한다. Consumer가 없는 named scale은 유지하며 해석을 강제하지 않는다.

Encoding의 `scale` object는 channel에 따라 아래 subset을 사용한다.

- `id`: Implemented. user-defined scale ID; 생략하면 channel 이름(`x`, `y`, `color`, `size`,
  `shape`, `strokeDash`, `xOffset`, `yOffset`)을 사용한다.
- `type`: Implemented. compatible quantitative position은 `linear | log | pow | sqrt | symlog`, temporal position은 `time`, discrete position은 `band | point`; categorical color/dash/offset과 nominal shape은
  `ordinal`, continuous point/aggregate-bar/rect color는 `sequential`, quantitative point/aggregate-bar/rect color는 추가로
  `quantize | quantile | threshold`를 지원한다. Size의 정량·범주 type vocabulary는
  아래 `encodeSize`의 Formal values가 소유한다.
- `domain`: Implemented. `"auto"` 또는 type에 맞는 explicit array. explicit domain은 data inference,
  `zero`, `nice`보다 우선한다. Quantitative transformed auto domain이 finite constant로 축약되면 log는
  zero를 건너지 않는 multiplicative pair, pow/sqrt/symlog는 표현 가능한 경우 transform-space 중심을
  보존하는 distinct finite pair로 padding한다. Numeric limit에서는 관측값을 포함하는 nearest finite pair를
  사용하고 explicit transformed constant domain은 계속 거부한다.
- `range`: Implemented. `"auto"` 또는 type/channel에 맞는 explicit array. position auto range는
  Canvas plot bounds를 사용한다.
- `nice`: Implemented for compatible position scale. 기존 boolean/생략 동작은 그대로 유지한다.
  linear position은 정확히 `{count: 양수 safe integer}`도 받으며 zero 포함 뒤 auto domain에만
  밀도 기준 1·2·5 decade 경계 확장을 적용한다. count는 guide tick 수를 고정하지 않는다.
  explicit domain이 우선하며 zero 이후 constant domain은 그대로다. 유한 endpoint 포함과
  수치 한계를 보존하고 10회 안에 고정 경계가 없으면 관측 domain을 유지한다.
  time/transformed/discrete/color/size/opacity/strokeWidth 및 nice를 금지하는 measured radius에는 object를 거부한다.
  caller object는 복사·freeze하며 semantic scale의 nice 한 곳에 저장한다. 공통/focused editor,
  data revision/filter, shared consumer, independent facet, persistence가 같은 정책을 사용한다.
  binned position은 기존 nice:true bin 경계·소속을 유지한 뒤 최종 auto domain만 count로 확장한다.
  explicit scale domain 우선이며 별도 createBinData.nice는 boolean 전용을 유지한다.
  type 변경 때 bool 호환은 기존과 같고, 호환되지 않는 이전 count object는 type-change reset으로
  제거한다. 명시적 잘못된 object/type/count는 원래 상태와 trace를 보존하며 atomic하게 거부한다.
  근거: test/unit/grammar/scales/linear-nice-count.test.js,
  test/contracts/linear-nice-count.test.js, test/charts/linear-nice-count/public.test.js.
- `zero`: Implemented for linear scale. boolean이며 auto domain에만 zero를 포함한다. explicit domain이
  있으면 적용되지 않는다.
- `palette`: Implemented for color scale. palette name이며 `range`와 동시에 사용할 수 없다.
  `encodeColor`에서는 top-level shorthand 또는 `scale.palette` 중 하나로 지정한다.
- `base`, `exponent`, `constant`: Implemented for position `log`, `pow`, `symlog`; defaults는 `10`, `1`, `1`이다. `sqrt`는 fixed exponent `0.5`다.
- `clamp`, `reverse`: Implemented for compatible continuous position/color mappings and final resolved ranges.
- `paddingInner`, `paddingOuter`, `padding`, `align`: Implemented for type-compatible band/point position.
- `unknown`: Implemented for row-owned point `x`, `y`, `color`, `size`, `shape`, `opacity`. Missing/invalid input과
  explicit ordinal domain 밖의 값에 channel-valid concrete fallback을 사용하며 scale domain에는 추가하지 않는다.
  행 단위 Cartesian Line의 nominal/ordinal color는 explicit nonempty ordinal domain과 unknown을 함께 지정하면 허용한다.
  Line의 absent/null은 fallback paint를 쓰지만 서로 다른 inferred series identity를 유지하며 object/array/non-finite category는 거부한다.
  Aggregate/bin/parallel/polar line, bar/area/rule, offset과 strokeDash는 이 color fallback 확장에 포함하지 않는다.
  별도의 Cartesian Line/Rule strokeDash는 유효한 domain 밖 raw 범주에 named/direct dash fallback을 허용한다.
  Missing/null/malformed category는 계속 거부하며 raw series/vertex와 domain/legend membership을 보존한다.
- Direct `createScale`/`editScale`은 complete current scale vocabulary를 노출한다. Encoding attachment가
  field type, channel, mark grain과 existing consumers에 맞는 subset을 검증한다.
- Proposed: —

### Shared position meaning

An implicit field/type/unit reassignment on a complete plot cannot reuse a scale while another independent owner still consumes the old meaning. Supply an explicit scale ID to choose the resource deliberately; existing all-consumer validation and guide-rebinding constraints still apply. New incomplete mark assignments and same-unit statistical summaries retain ordinary inference. This applies to Cartesian and Polar position encodings.

같은 channel을 다른 종류의 field로 다시 encoding하면 그 mark만 읽는 scale은 mark를 따라간다: stored definition을 새
field type의 종류(linear ↔ point/band ↔ time)로 다시 쓰고 scale·axis·grid를 그 자리에서 rematerialize해, 처음부터 그
field로 만든 chart와 같은 결과를 낸다. 다른 encoding도 읽는 scale은 type을 바꾸지 않고 다음 호출을 말하며 거부한다:
`Scale "x" cannot change type from "linear" to "point". Other encodings read scale "x" as linear: pass scale: { id: "<new id>" }
to give this one a scale of its own.` Details는 `code: "incompatible-resource"`, `reason: "shared-scale"`,
`resourceId: "<scale id>"`, `use: "<호출한 encoder>"`다. 한 scale을 읽는 mark들이 서로 다른 measure를 보이면 inferred axis
title은 그 measure들을 ` / `로 이어 모두 이름 붙인다. Evidence: `test/unit/actions/encodings/position-requests.test.js`.

### Basic encoding scale reassignment

Basic에 이미 제공되는 field encoding을 다시 호출하면 같은 타입의 bound scale 설정을 갱신한다.
Full과 같은 shared-consumer preflight와 wrapped scale/mark/guide 재물질화를 사용하며 invalid
입력은 원래 program/caller data/trace를 보존한다. Incomplete 유효한 mark 선언도 유지한다.
공개 editScale/focused scale editor/editLegend/removeLegend를 Basic에 등록하거나 선언하지 않는다.
기존 scale 타입 전환은 Full 또는 Basic의 새 scale ID 경계를 유지한다. Basic 내부 trace의
기존 editScale op는 builtin으로 저장할 수 있고 deserializeProgram은 기존 계약대로 Full을 반환한다.
Evidence: `test/unit/actions/encodings/basic-scale-reassignment.test.js`, `test/contracts/basic-scale-reassignment-types.test.js`.

## `removeEncoding`

- Signature: `removeEncoding({ target?, channel })`.
- `channel` is the closed vocabulary `"x" | "y" | "x2" | "y2" | "xOffset" | "yOffset" |
  "theta" | "radius" | "color" | "stroke" | "strokeDash" | "strokeWidth" | "size" | "shape" | "group" |
  "angle" | "opacity" | "text" | "dx" | "dy"`.
- `target` resolves the unique active owner of the channel, never the mark made last;
  ambiguous ownership requires an explicit mark ID (`code: "ambiguous-resource"`, `candidates`). A channel the resolved mark does not encode leaves the chart
  unchanged (LIFECYCLE.md, Requests that ask for nothing); an unknown `target` is still refused.
- `channel: "color"`(또는 plot의 series를 이름하는 channel)를 complete plot에서 제거하면 `editPlot({ color: false })`와
  같은 revision으로 그려진다: series가 나눈 mark는 하나로 돌아간다(bar의 stacked segment 포함). Density·ECDF처럼 그 field로
  group도 하는 종류는 group을 유지한다.
- `channel: "radius"` names what the author sees as the point's radius. When no mark holds a Polar radius encoding it
  removes the point's constant glyph radius through wrapped `removePointRadius`; a Polar radius encoding is removed as before.
- `channel: "color"` on a mark (or, without `target`, the one plot) that states a constant colour and encodes none resets
  that constant to `"auto"` through the mark's own editor (a line's `stroke`, any other mark's `fill`), as `encodeColor({ value })`
  set it.
- A `group` that an active series layout reads is not removed. The refusal keeps its prefix and names the next call:
  `Remove active series layout before removing its group. Mark "<id>" lays its series out as "<mode>": call
  layoutSeries({ target: "<id>", mode: "overlay" }) first, then repeat this call.` with `reason: "series-layout"`,
  `use: "layoutSeries"`, `resourceId: "<id>"`.
- 그려지는 mark가 그려지기 위해 필요한 position(`x`, `y`, `x2`, `y2`, `theta`, `radius`, `xOffset`, `yOffset`)은
  좌표계와 mark 종류에 관계없이 제거하지 않는다. 제거하면 mark가 아무것도 그리지 않게 되는 경우(mark의
  materialization policy가 지금은 그릴 수 있고 제거 후에는 그릴 수 없는 경우) 상태 변경 전에 거부한다:
  `removeEncoding cannot remove the <channel> position of mark "<id>": the mark needs it to be drawn. Replace it with
  <call>, or remove the mark with removeMark({ target: "<owner>" }).` Details는 `code: "incompatible-resource"`,
  `reason: "position-required"`, `resourceId: "<id>"`, `optionPath: "channel"`, `use`다. `use`는 position을 바꾸는
  호출이다: plot이 소유한 primary position은 `editPlot({ target, <x|y|theta|radius|value|category>: field })`, mark의
  position은 그 channel의 encoder(`encodeX`, `encodeY2`, `encodeTheta`, `encodeR` …), transform이 만든 position은
  `encodeHistogram`, `editDensity`, `editHorizon`이다. Grouped layout의 series offset(`xOffset`/`yOffset`)은 거부하지
  않는다: offset 없는 layout은 하나뿐이므로 `removeEncoding({ channel: "xOffset" })`은
  `layoutSeries({ target, mode: "stack" })`과 같은 결과를 낸다. 자기 상수 radius를 가진 point에서 `radius`는 그 radius를
  뜻한다(위 항목). 아직 그려지지 않는 incomplete mark와 position 없이도 그려지는 mark(예: `x`만 남는 rule)는
  그대로 제거한다. Evidence: `test/unit/actions/encodings/required-positions.test.js`.
- The action removes the semantic assignment and starts rematerialization from an empty concrete mark baseline.
  Complete marks are rebuilt; incomplete marks remain as empty collections until a later encoding completes them.
  Canvas, surviving-scale and appearance edits preserve that empty state; they cannot recreate partial row graphics.
- Primary `x`/`y` removal also removes the same-mark secondary endpoint and directional offset. Grouped-bar color
  removal preserves canonical group/layout and active offsets. Legacy unnormalized area group removal also clears dependent color.
  A normalized bar color layout returns to the ordinary zero baseline.
- Categorical 재작성은 partial removeLegend와 같은 lifecycle owner를 사용한다. Hidden title, custom/inferred title,
  layout/styles/order와 explicit symbol recipe를 보존하며 automatic recipe만 남은 채널로 재추론한다.
  Evidence: `test/unit/actions/guides/legend-content-removal.test.js`.
- Matching categorical, gradient/interval color, size, opacity and stroke-width legend blocks are removed or
  reconstructed without deleting other blocks. Axis/grid resources are removed only when the removed primary
  scale has no remaining same-channel consumer.
- Stored selections are preserved. Removing a channel directly referenced by a stored selection is rejected before
  any state change; compatible highlights replay from the clean post-removal mark baseline. The refusal adds
  `Call removeMarkSelection({ selection: "<id>" }) first, then repeat this call.` with
  `code: "incompatible-resource"`, `reason: "selection-reference"`, `resourceId: "<selection id>"`,
  `use: "removeMarkSelection"`. The same typed refusal answers a constant or a re-encoding that would release such a channel.
- Source datasets, named scales and coordinates are retained. `pathOrder` remains owned by `removePathOrder`, and
  Parallel dimensions remain owned by `encodeParallelCoordinates`.
- Top-level 요청이 recorded summarizing plot(mark data가 plot source와 다른 dot·lollipop·box·violin)의 series
  channel을 지우면 plot을 series 없이 다시 그린다(COMPLETE_CHARTS.md, Appended field encodings의 Unsplit). 결과는
  series 없이 새로 만든 plot과 같다. Mark가 source row를 읽는 plot과 action 내부 호출은 위 규칙 그대로다.

### Formal values — `removeEncoding`

- Implemented: `removeEncoding({ target?: UserId; channel: RemovableEncodingChannel })`.
- Proposed (NOT IMPLEMENTED): per-channel remove aliases and scale/data/coordinate deletion.

### Value coverage — `removeEncoding`

- ✅ Covered: all 17 channel values, current/unique/explicit/ambiguous target resolution and missing assignment
  (chart unchanged).
- ✅ Covered: `radius` on a point's constant radius, and the `series-layout` and `selection-reference` refusals with
  their `use`. Evidence: `test/unit/actions/encodings/refusals-name-the-next-call.test.js`,
  `test/unit/actions/charts/unchanged-requests.test.js`.
- ✅ Covered: range endpoint and grouped-bar cascades, guide/legend cleanup, scale preservation, incomplete recovery,
  clean highlight replay and later Canvas/scale/data rematerialization.
- ✅ Covered: the `position-required` refusal for Cartesian, Polar, ranged, offset, histogram, density and plain
  marks, each `use` call verified to draw the mark again. Evidence:
  `test/unit/actions/encodings/required-positions.test.js`.
- ✅ Covered: series removal from a split box/violin plot equals a fresh unsplit plot. Evidence:
  `test/unit/actions/statistics/grouped-distributions.test.js`.
- ✅ Covered: caller option and earlier-program immutability plus unsupported `pathOrder` rejection.
- Evidence: `test/unit/actions/encodings/remove-encoding.test.js`.

## `encodeChannels`

- Signature: `encodeChannels({ target, channels })`.
- Availability: Full `ggaction` entry only. Basic에는 등록하거나 선언하지 않는다.
- `target`: 선택 mark ID다. 생략하면 다른 encoder와 같은 mark(현재 mark, 또는 chart의 mark가 속한 하나의 mark)를 쓰고, 정할 수 없으면 `ambiguous-resource`(mark id를 `candidates`로)로, mark가 없으면 `missing-resource`로 거부한다. 한 transaction이 여러 mark나 composition child를 수정하지 않는다.
- `channels`: 최소 한 property가 있는 plain object다. 허용 key는 정확히 `x`, `y`, `x2`, `y2`,
  `theta`, `r`, `xOffset`, `yOffset`, `group`, `pathOrder`, `color`, `stroke`, `size`, `shape`,
  `opacity`, `strokeWidth`, `strokeDash`, `angle`, `text`, `dx`, `dy`다. `radius`, range action, bar width와
  Parallel dimension list는 이 API의 alias가 아니다.
- 각 channel payload는 대응 focused encode action에서 `target`과 `coordinate`를 제거한 동일한
  exclusive option union을 사용한다. Direct `target`, `coordinate`, `id`는 오류지만
  `scale.id`는 explicit named scale binding이므로 허용한다. `null`, 배열, primitive와 focused action에서
  유효하지 않은 empty payload는 제거 요청으로 해석하지 않고 오류다.
- 생략 channel과 그 config는 그대로 보존한다. 제거는 `removeEncoding` 또는 `removePathOrder`가 소유한다.
- 입력 property 열거 순서와 무관하게 `x → y → x2 → y2 → theta → r → xOffset → yOffset → group →
  pathOrder → color → stroke → size → shape → opacity → strokeWidth → strokeDash → angle → text` 순서로
  요청을 정규화하고 trace state transition을 만든다.
- 모든 channel의 최종 layer, scale, constant/field ownership과 mark grain을 하나의 immutable draft에서
  검증한다. 하나라도 실패하면 caller program의 semantic, graphic, config, resolved scale, context, trace와
  action sequence는 전혀 바뀌지 않는다.
- 같은 explicit `scale.id`에 여러 channel이 연결될 때 각 명시 property를 병합한다. 같은 값은 허용하고
  서로 다른 `type`, `domain`, `range`, `reverse`, `clamp`, transform 또는 padding 요청은 channel 이름을
  포함한 오류로 거부한다. 생략 property는 충돌이 아니다.
- 최종 affected scale을 먼저 모두 resolve하고 target 및 shared-scale consumer, source-dependent mark,
  guide와 legend를 deduplicated plan으로 다시 materialize한다. 같은 `{op,args}` mark step과 최종 legend
  재생성은 각각 한 번뿐이다. 외부 consumer와 호환되지 않는 최종 shared scale은 commit 전에 실패한다.
- Position scale을 새 ID로 바꾼 existing Cartesian axis는 같은 channel에 rebind한다. 기존 ticks/labels가
  같은 기본 recipe를 공유했고 scale family가 categorical↔continuous로 바뀌면 style/position/title은
  유지하면서 categorical은 final domain `values`, continuous는 기본 `count:5`로 함께 전환한다.
  명시적 values가 final domain과 충돌하거나 continuous-only grid가 categorical scale로 이동하면 전체
  요청을 오류로 거부하고 원본 guide도 유지한다.
- Field-driven appearance를 constant로 바꾸면 기존 semantic binding과 owned legend를 제거하고 constant
  config를 저장한다. 반대 전환은 stale constant config를 제거한다. Guide, label, reference와 selection
  replay는 최종 channel 집합만 관측한다.
- 한 channel batch의 `semanticSpec`, `graphicSpec`, `materializationConfigs`, `resolvedScales`, `context`는
  대응 focused action 결과와 같다. Trace에는 `encodeChannels` root와 실제 semantic/config/scale 및
  최종 materialization child만 남으며 focused action 이름을 가짜 child로 합성하지 않는다.

### Formal values — `encodeChannels`

- Implemented: `encodeChannels(options: EncodeChannelsOptions)` where `EncodeChannelsOptions.target` is a
  required `UserId` and `channels` is `AtLeastOne<EncodingChannelAssignments>`.
- `EncodingChannelAssignments` is a closed 21-key interface. Each optional value is the distributive
  `WithoutEncodingTarget<FocusedOptions>` union, preserving field/datum/value exclusivity while excluding
  direct `target` and `coordinate`.
- Proposed (NOT IMPLEMENTED): multi-mark transactions, coordinate-family conversion, range aliases,
  Parallel dimension replacement and null-as-removal.

### Value coverage — `encodeChannels`

- ✅ Covered: Full/Basic boundary, all 21 declaration keys, required target, nonempty channels, closed aliases,
  payload shape and direct-key injection.
- ✅ Covered: one-channel focused parity, key permutation determinism, x/y swap, x/x2/y/y2 final pairs,
  parent band plus offset, aggregate Bar x/y role와 axis family transpose, group plus path order, theta plus public
  `r`, Parallel appearance without dimension replacement, independent Text and all appearance keys.
- ✅ Covered: identical/conflicting shared scale patches, external consumers, constant/field cleanup, final combined
  and sampled legends, one final target/shared mark refresh, caller input and earlier-program immutability.
- Evidence: `test/contracts/atomic-encoding.test.js`, `test/contracts/atomic-encoding-types.test.js`,
  `test/contracts/shared-scale-refresh.test.js`, `test/unit/actions/scales/scale-consumers.test.js`.

## `encodeX`

Source-owned Text는 독립 position consumer가 아니므로 encodeX/Y를 직접 적용하면 사전 오류다.
Source 위치를 편집하거나 editTextMark의 dx/dy를 사용한다. Explicit data로 만든 independent Text는 field 또는 datum 위치 encoding을 지원한다.
Independent Text의 x/y와 text가 모두 상수면 dataset 행 수나 빈 dataset과 무관하게 하나의 항목을 만든다. 어느 하나라도
field이면 dataset row grain을 사용하고 상수 위치를 각 행에 broadcast한다.
Source-owned Text의 inherited aliases는 domain, guide inference/rebinding, scale/Canvas dependency에서 제외한다.
근거: `test/unit/actions/marks/text-scale-ownership.test.js`, `test/contracts/source-text-scale.test.js`.

- Signature: `encodeX({ field?, target?, fieldType?, scale?, coordinate?, aggregate?, bin?, stack? })`
- `field`: Implemented, dataset에 존재하는 field. 현재 supported mark grain에 맞는 값 type이 필요하다.
  Channel에 이미 encoding이 있으면 생략할 수 있다: `field`도 `datum`도 말하지 않은 요청은 encoded field(또는 datum)와,
  말하지 않은 `fieldType`·`aggregate`·`bin`·`stack`·`scale` id를 그대로 두고 말한 option만 다시 말한다
  (`statePositionRequest`, `src/actions/encodings/position/resolve.js`). 예: `encodeY({ aggregate: "mean" })`,
  `encodeX({ fieldType: "ordinal" })`, `encodeX({ scale: { zero: true } })`. Encoding이 없는 channel은 계속 field를
  요구한다. `aggregate: "count"`는 field를 갖지 않으므로 field를 이어받지 않고, histogram의 count는 반대편 binned position(x 또는 y)을 따른다.
  `encodeY`, `encodeTheta`, `encodeR`가 같은 규칙을 쓴다. Evidence: `test/unit/actions/encodings/position-requests.test.js`.
- `target`: Implemented, mark ID. 생략하면 current mark, 아니면 유일한 eligible mark를 추론한다.
- `fieldType`: Implemented. Point와 rect x/y는 quantitative/temporal/ordinal/nominal, line과 area는 아래 canonical
  compatibility matrix, bar는 quantitative/temporal/ordinal을 mark grain에 맞게 지원한다. Rect categorical x/y는
  band scale cell을 만들고 continuous x는 matching x2와 함께 ranged cell을 완성한다.
  생략 시 channel에 직접 말한(authored) fieldType이 있으면 유지하고, 라이브러리가 추론한 type이거나 없으면 field의
  값에서 다시 읽는다(직접 말했는지는 `src/actions/encodings/position/statedType.js`가 기록한다; `editPlot`과 같은
  규칙). 같은 field를 다시 encode하면 그 field의 type을 유지한다. 값 추론은 `inferFieldTypeOfValues`,
  `src/grammar/scales/fields.js`): 모든 값이 number면 quantitative, 모든 값이 날짜 문자열
  (`YYYY-MM-DD` 또는 `YYYY/MM/DD`, 시각 선택)이면 temporal(band 위에 서는 bar/rect는 nominal), number가 하나도
  없으면 nominal이다. Number와 text가 섞인 field는 quantitative로 두어 맞지 않는 row를 오류로 알린다.
  `aggregate`나 `bin`이 있는 요청과 arc channel은 값 추론을 하지 않는다(요약되는 field는 measure, arc theta는
  count/sum일 때만 nominal). `encodeY`와 polar position channel, 이 encoder를 거치는 모든 complete-plot
  facade(`createLinePlot`, `createAreaPlot`, `createScatterPlot` 등)가 같은 규칙을 쓴다.
- `scale`: Implemented. 위 shared contract를 사용한다. 기본 ID는 `x`, auto range는 left-to-right plot bounds다.
- `coordinate`: Implemented, coordinate ID. 생략 시 positional action이 Cartesian `main` coordinate를
  만들거나 existing compatible coordinate를 사용하고 layer에 저장한다.
- `bin`: Implemented for quantitative bar x/y and quantitative-x aggregate line. `{ maxBins?: PositiveInteger }`,
  `{ step: PositiveFinite }`, `{ boundaries: readonly [Finite, Finite, ...Finite[]] }` 중 하나다.
  생략된 maxBins default는 `10`; 세 mode는 mutually exclusive이며 bin boundaries와 bar x/width 또는
  line midpoint/aggregate grain을 결정한다. 자동 생성은 요청된 maxBins가 더 크더라도 최대 10,000개
  bin으로 제한하고, 명시적 step이 10,000개를 초과하는 bin을 요구하면 materialization 전에 거부한다.
  Explicit boundaries는 최대 10,001개, 즉 10,000 bins다.
  Bar는 한 위치만 bin한다(binned position, `binnedPositionChannel`, `src/grammar/binnedPosition.js`): x를 bin하면
  vertical, y를 bin하면 horizontal이며 반대 위치가 count 또는 aggregate measure다. 이미 binned인 반대 위치,
  categorical 반대 위치, aggregate/stack이 함께 있는 bin은 거부한다. Binned y bar는 binned x bar를 x↔y로 바꾼 것과
  같은 bin 경계·count·stack/group/fill·weight·filter·facet·tick values·labels·selection을 만든다.
  Evidence: `test/unit/actions/encodings/binned-position-channel.test.js`.
- `aggregate`, `stack`: Horizontal bar의 quantitative x measure와 binned y bar의 count/aggregate x에 사용한다.
  Binned x 자체와 category x에서는 거부된다.
- Effect: x encoding과 scale을 semantic state에 저장하고 scale 및 compatible mark/guide consumers를
  rematerialize한다.
- Bar order independence: quantitative measure를 category보다 먼저 쓰면 field/type/scale과 명시적
  aggregate/stack만 저장한다. 생략한 aggregate/stack은 아직 결정하지 않으며 graphic items는 비어 있다.
  반대 category가 완성되면 같은 Bar policy와 wrapped position action으로 mean/null을 적용한다.
  Histogram의 measure-first는 같은 field의 반대편 binned position이 완성될 때 count/zero로 결정한다(x/y 대칭). 다른 quantitative Y도 명시한 aggregate로 bin별 집계하며 기본 stack은 null(overlay)이다. 명시적 집계·stack·scale
  설정은 보존하며 잘못된 field/type/value는 미완성 상태에서도 즉시 거부한다. 두 위치가 모두 있는
  지원 불가 pair는 거부한다. Scale의 자동 zero 결정도 role이 완성될 때 적용한다.
- Line order independence: direct quantitative line은 y가 아직 없어도 x semantic과 scale을 저장한다.
  `encodeY`가 compatible quantitative pair를 완성할 때 materialize하며 y→x와 동일한 final
  layer/resolved scale/graphic을 만든다. Aggregate y line은 categorical/temporal x 또는 quantitative x를
  요구한다. Binned x는 각 resolved bin midpoint를 vertex로 사용하고 y aggregate를 bin 및 series grain에서
  계산하며 path, x domain과 y domain은 하나의 boundary set을 공유한다.
- Layered rule datum: inherited position provenance가 있는 rule에 datum x를 작성하면 secondary endpoint가
  없는 경우 inherited y branch만 제거해 vertical full-span을 만든다. Explicit data나 field x는 이 정리를
  적용하지 않는다.
- Rule/Rect/independent Text datum inference: finite number datum은 quantitative, 다른 supported scalar datum은 nominal로 추론한다.
  Temporal 또는 ambiguous datum은 `fieldType`을 명시해야 한다. Rule primary field mode는 field의 값이 한 type으로 읽히면
  (`inferFieldTypeOfValues`) `fieldType`을 생략할 수 있고, 값이 type을 말하지 않으면(빈 field, 섞인 값) 계속
  `fieldType`을 요구한다. Rule secondary(`encodeX2`/`encodeY2`) field mode는 계속 explicit `fieldType`을 요구한다. Rect field mode는 기존 기본값을 유지한다.
- Reassignment: 같은 target에 다시 호출하면 compatible field와 scale binding을 교체한다. scale ID를
  생략하면 현재 x scale을 재사용하고, explicit new ID는 이전 scale을 남긴 채 axis/vertical grid를
  새 scale에 rebind한다. inferred title은 새 field로 바뀌고 custom title/style은 유지된다.
- Coverage: position, histogram, ordinal bar, temporal chart tests가 주요 mark 조합을 검증한다.
  explicit scale option의 전체 교차조합은 부분적이다.

### Formal values — `encodeX`

- Implemented: `encodeX({ field?: FieldName; target?: UserId; fieldType?: "quantitative" | "temporal" | "ordinal"; scale?: PositionScale; coordinate?: UserId; aggregate?: AggregateOperation; bin?: BinDefinition; stack?: "zero" | "normalize" | null })`; 실제 조합은 canonical matrix와 mark grain policy가 제한한다.
- ✅ Covered: 생략된 `fieldType`의 값 추론(text → nominal, date text → temporal 또는 band mark에서 nominal, number →
  quantitative, 섞인 값 → row 오류, 명시한 type과 기존 channel type 유지). Evidence:
  `test/unit/actions/charts/plot-request-words.test.js`, `test/unit/actions/encodings/aggregate-line-y-encoding.test.js`,
  `test/unit/actions/encodings/bar-authoring-order.test.js`.
- ✅ Covered: `field` 없는 재진술(aggregate/fieldType/scale 단독), encoding 없는 channel의 field 요구, count와 histogram
  y 예외, 자기 scale의 종류 변경과 shared scale 거부, Line의 y-categories-first 순서. Evidence:
  `test/unit/actions/encodings/position-requests.test.js`.
- Implemented quantitative extension: `{ scale?: { type?: "log" | "pow" | "sqrt" | "symlog"; base?: PositiveFiniteExceptOne; exponent?: PositiveFinite; constant?: PositiveFinite; clamp?: boolean; reverse?: boolean } }` for compatible point, line, area, bar and rule materializers.
- Implemented point fallback: `{ scale?: { unknown?: Finite } }`; temporal `time` remains UTC-only.
- Implemented Rule/Rect/independent Text datum shorthand: `encodeX({ datum, target?, fieldType?, scale?, coordinate? })`; omitted
  `fieldType` infers finite numbers as quantitative and other supported scalars as nominal.
- Proposed (NOT IMPLEMENTED): Polar positional action.

### Value coverage — `encodeX`

- `field`, `target`
  - ✅ Covered: inferred/explicit point, line, bar, rect, area and independent text targets; missing field, ambiguous/invalid target.
- `fieldType`
  - ✅ Covered: point quantitative/temporal/ordinal, line/area current matrix, vertical ordinal/temporal bar,
    horizontal ordinal/temporal bar와 unsupported pair rejection.
  - ✅ Covered: unsupported mark/type pairs rejection.
- `coordinate`
  - ✅ Covered: omitted Cartesian default, explicit/reused coordinate, incompatible coordinate rejection.
  - 🟣 Proposed: Polar theta/radial mapping; action naming unresolved.
- `aggregate`
  - ✅ Covered: omission is the only supported x aggregate mode and bounded incompatible aggregate cases reject
    before state changes; exhaustive operation repetition adds no distinct policy branch.
- `bin`
  - ✅ Covered: default via histogram, representative positive integer, invalid integer/value와
    quantitative-x line bin/aggregate grain 및 action-order convergence.
  - ✅ Covered: binned y bar와 count/mean x의 transposed equality, count-first order, weight, color stack,
    binned y tick values와 양쪽 bin/categorical 반대 위치 거부. Evidence:
    `test/unit/actions/encodings/binned-position-channel.test.js`.
  - ✅ Covered: exact step, negative/positive constant, zero policy, irregular boundaries, half-open/final-upper
    assignment, empty-bin omission, exclusivity와 explicit-domain conflicts.
  - ✅ Covered: exact minimum `1`, representative/default values and invalid integer classes; unbounded performance
    stress is not a persisted semantic guarantee.
- `scale.id/type/domain/range/nice/zero`
  - ✅ Covered: auto/explicit linear, time, ordinal definitions; explicit domain/range precedence;
    wrong type and shared-channel conflicts.
  - ✅ Covered: compatibility partitions and bounded pairwise nice/zero/explicit-domain precedence across
    quantitative, temporal and ordinal fields; exhaustive Cartesian products are intentionally excluded.
  - ✅ Covered: point/line/area/bar/rule log/pow/sqrt/symlog mapping, parameters, clamp/reverse, guides and Canvas resize.
  - ✅ Covered: band/point defaults, padding/alignment, reversed range, bar bandwidth compatibility and shared point centers.
  - ✅ Covered: temporal aggregate bar bandwidth plus compatible line, rule, and text consumers on the same
    field and scale; annotation-only temporal values do not change the bar-derived bandwidth, while matching
    values align to bar centers; explicit independent scales, incompatible field rejection, Canvas resize and
    scale reversal.
  - ✅ Covered: point missing/invalid and explicit-domain `unknown`; compound-grain rejection.
- Evidence: position, temporal, histogram-bin and ordinal-bar action tests, including
  `test/unit/actions/scales/temporal-bar-line-sharing.test.js`,
  `test/contracts/line-position-order.test.js`, and
  `test/contracts/rule-inherited-datum-span.test.js`.

## `encodeY`

Source-owned Text의 직접 위치 편집과 scale ownership은 위 encodeX의 공통 규칙을 따른다.

```typescript
type ScalarAggregateOperation =
  | "count" | "sum" | "mean" | "median" | "min" | "max"
  | "distinct" | "valid" | "missing"
  | "variance" | "varianceP" | "stdev" | "stdevP" | "stderr"
  | "q1" | "q3" | "ciLower" | "ciUpper";

type ConfidenceIntervalMethod = "normal" | "student-t";

type ParameterizedAggregateOperation =
  | { op: "quantile"; probability: UnitInterval }
  | {
      op: "first" | "last";
      orderBy: FieldName;
      order?: "ascending" | "descending";
    }
  | {
      op: "ciLower" | "ciUpper";
      method?: ConfidenceIntervalMethod;
      level?: UnitIntervalExclusive;
    };

type AggregateOperation =
  | ScalarAggregateOperation
  | ParameterizedAggregateOperation;
```

- Signature: `encodeY({ field?, target?, fieldType?, scale?, coordinate?, aggregate?, stack? })`
- `field`: point/line/ordinal-bar에서는 y가 아직 encoding되지 않았을 때 필수 field다. 이미 encoding된 y는 `encodeX`의
  `field` 규칙대로 field 없이 option만 다시 말할 수 있다. Rect는 field/datum 중 정확히 하나이며 area datum은 별도 endpoint 계약을 따른다. histogram count y는 x field에서 추론한다.
- Line의 categories는 measure보다 먼저 y에 말할 수 있다: `createLineMark().encodeY({ field: <text> })`는 y를 nominal로
  저장하고 quantitative x가 올 때 horizontal line으로 materialize하며 x→y 순서와 같은 chart를 만든다. 이미 있는 x가
  measure가 아니면(temporal/categorical) `Line y encoding of a nominal field requires a quantitative encoding on the other
  axis, or an aggregate.`(`code: "invalid-option"`, `optionPath: "aggregate"`)로 거부한다.
- `target`, `fieldType`, `scale`, `coordinate`: x와 같은 selection/storage contract이다. Continuous y
  auto range는 bottom-to-top, ordinal y band는 top-to-bottom이다.
- `aggregate`: line과 ordinal/binned bar는 `"count" | "sum" | "mean" | "median" | "min" | "max" |
  "distinct" | "valid" | "missing" | "variance" | "varianceP" | "stdev" | "stdevP" | "stderr" |
  "q1" | "q3" | "ciLower" | "ciUpper"`를 지원한다. Count histogram은 count를 사용하고 raw quantitative
  point/area는 aggregate를 생략한다.
- Binned X bar도 별도 quantitative Y의 모든 AggregateOperation을 bin/series별 계산한다. 빈 bin과 유효 통계가 없는 cell은 생략하고 실제 lower/upper 경계까지 폭을 채운다. Row가 있는 모든 cell의 통계가 정의되지 않으면 아래 `statistic-undefined` 규칙으로 거부한다. Color는 overlay/stack/fill/group/diverging을 지원하며 기존 count histogram은 그대로 유지한다. Non-count bin은 통계 weight를 거부한다. Evidence: `test/unit/actions/charts/binned-bar-aggregate.test.js`.
- `count`는 group row 수, `valid`/`missing`은 null·undefined·NaN 여부, `distinct`는 valid value의
  SameValueZero distinct count를 반환한다. 이 네 연산은 nominal input도 허용하되 output scale은 linear다.
- 나머지 연산은 finite quantitative sample만 사용한다. Sample variance/stdev/stderr와 CI는 `n < 2`,
  다른 quantitative 연산은 finite sample이 없으면 해당 final group을 생략한다. Quartile은 linear
  interpolation이다. 문자열 CI endpoint는 호환 기본인 95% normal approximation
  `mean ± 1.96 * stderr`다. Sum, mean, quantile과 moments는 scaled finite
  arithmetic을 사용하며 최종 statistic 자체가 finite number로 표현될 수 없으면 action을 원자적으로 거부한다.
- **정의되지 않은 통계의 단일 규칙**: 통계가 정의되지 않은 final group에는 item이 없다. 그 group은 mark를
  그리지 않고 automatic position domain, axis, legend 어디에도 나타나지 않는다. 이 규칙은 plot 종류와 경로에
  상관없이 같다(encoder aggregate를 쓰는 bar/line/rect/interval, plot이 소유한 summary를 읽는
  area/radar/heatmap/summary로 그린 point, 그리고 `create*`, `editPlot`, `switchMark`, `filterMarks`). Aggregated
  bar/line의 categorical channel(color, stroke, strokeDash, shape, xOffset/yOffset) domain도 그려지는 final
  group의 row에서만 읽으므로, 모든 group의 통계가 정의되지 않은 series는 legend entry와 offset slot이 없다.
  예외는 둘이다. `missing: "break"`를 말한 area는 그 group을 값 없는 표본으로 유지해 축에 남기고 거기서 끊는다.
  명시 domain(저자가 준 scale domain, 생성 시 고정되는 radar의 spoke 순서)은 그대로 유지한다.
  근거: 누락값은 final item grain에서 한 번 해소한다는 문법 규칙과, automatic domain은 그려지는 item에서
  나온다는 기존 bar/line/rect 계약을 그대로 따른다. 빈 자리를 축에 남기는 대안은 한 점짜리 구간이 보이지 않는
  line/area에서 아무것도 그리지 않는 차트를 만들 수 있어 택하지 않았다.
- 모든 final group의 통계가 정의되지 않으면 그릴 것이 없으므로 요청을 원자적으로 거부한다:
  `code: "invalid-value"`, `reason: "statistic-undefined"`, `statistic`(요청이 말한 통계), `field`,
  `candidates`(값 하나로 정의되는 `"mean" | "median" | "sum" | "min" | "max"`; 평균 구간은 `["iqr"]`),
  그리고 실제로 그려지는 다음 호출을 가리키는 `use`. 메시지는 `The statistic <op>(<field>) is undefined for every
  one of the <n> groups: it needs at least two finite values of "<field>" in a group, and no group has two.`처럼
  저자의 group으로 말하고 내부 summary의 row 번호를 말하지 않는다. `use`는 요청마다 실제로 시도해 정한다:
  통계를 말한 요청은 같은 호출(`createBarPlot({ y: { aggregate: "mean" } })`, `editPlot({ aggregate: "mean" })`,
  `encodeY({ aggregate: "mean" })`), 통계를 말하지 않은 요청(`filterMarks` 등)은 먼저 부를
  `editPlot({ target, aggregate: "mean" })`(row마다 mark를 그리는 scatter는
  `switchMark({ target, to: "point", aggregate: "mean" })`), 평균 구간은
  `{ center: "median", extent: "iqr" }`를 말한 같은 호출이다. Evidence:
  `test/unit/actions/charts/undefined-statistic.test.js`.
- `{ op: "quantile", probability }`는 finite quantitative sample을 정렬해 linear interpolation한다.
  Probability는 필수 `[0, 1]` 값이며 `0`/`1`은 min/max다.
- `{ op: "first" | "last", orderBy, order? }`는 valid comparable order key를 가진 row를 stable
  source order fallback으로 정렬한 뒤 encoded finite quantitative value를 선택한다. `order`는
  `"ascending"`으로 normalize되어 semantic state에 저장된다. 유효한 candidate가 없거나 order-key
  type이 한 group 안에서 섞이면 해당 group을 생략한다.
- `{ op: "ciLower" | "ciUpper", method?, level? }`는 method를 `"normal" | "student-t"`, level을
  `(0, 1)`로 명시한다. 기본은 문자열 축약형과 같은 `{ method: "normal", level: 0.95 }`이며 resolved
  method와 level을 semantic aggregate provenance에 저장한다.
- `stack`: Implemented values `"zero" | "normalize" | "center" | null`. `"normalize"`은 각 non-negative
  partition을 합계 1로 정규화하고 automatic y domain을 `[0, 1]`로 고정한다. 합계가 0인 partition은
  graphic을 만들지 않는다. Aggregate bar의 group/overlay는 `stack: null`이어도 semantic start endpoint
  `0`을 domain과 geometry가 함께 사용한다. Automatic domain은 `zero: false`와 무관하게 이 endpoint를
  포함하며 explicit domain이 0을 제외하면 preflight에서 거부한다.
  `overlay`의 quantitative measure scale은 같은 scale의 일반 quantitative rule/point/line consumer와
  field 이름이 달라도 공유할 수 있다. Automatic domain은 최종 overlay aggregate와 직접 consumer의
  값을 함께 포함하며 explicit domain과0-baseline 검증은 유지한다. Group/stack/fill/diverging/center의
  기존 변환-policy 충돌 검증은 완화하지 않는다. `"center"`는 nominal group을 가진
  non-negative raw/density area의 y에서만 허용한다. 모든 group은 같은 x position을 정확히 한 번씩 가져야
  하며 각 partition은 deterministic first-appearance group order로 `-total / 2`부터 쌓인다. Missing position,
  duplicate group/x, ranged area, negative value와 bar center stack은 atomic하게 거부한다.
  Normalize/fill partition과 representable centered half-total은 normalized sums로 total overflow를 피한다.
  Absolute stack/diverging endpoint 또는 positive segment 두께를 finite number로 표현할 수 없으면 거부한다.
- `bin`: quantitative bar y에서 `encodeX.bin`과 같은 `BinDefinition`을 받는다. 반대 x는 count 또는 aggregate
  measure이고 bar는 horizontal histogram grain이 된다. Line/area y bin은 지원하지 않는다.
- Effect: y semantic, scale, final bar/line aggregate grain을 저장하고 mark geometry와
  existing guides를 rematerialize한다.
- Bar의 measure-first·histogram measure-first는 위 `encodeX`의 공통 order contract를 따른다. 생략 field는
  반대편 binned position이 이미 있을 때만 추론하며, 위치가 없으면 field를 명시해야 한다.
- Line order independence: direct quantitative line은 x가 아직 없어도 y semantic과 scale을 저장하고,
  compatible x가 완성되면 x→y와 동일한 final line을 materialize한다. Complete direct quantitative pair는
  row grain을 보존하고 x ascending/source-order tie로 정렬하며 같은 x의 y를 암묵적으로 합계 내지 않는다.
  따라서 concrete path와 automatic y domain은 항상 같은 row values를 사용한다. Aggregate y는 categorical,
  temporal 또는 quantitative x와 함께 final grain을 만든다. Unbinned quantitative x는 정확히 같은 관측값과
  series별로 집계하고 숫자 순서로 연결한다. Bin을 명시하면 resolved bin별 summary와 midpoint vertex를 만든다.
  Horizontal aggregate x와 quantitative/temporal y도 축을 전치해 같은 규칙을 사용한다.
- Layered rule datum: inherited position provenance가 있는 rule에 datum y를 작성하면 secondary endpoint가
  없는 경우 inherited x branch만 제거해 horizontal full-span을 만든다. Explicit data나 field y는 이 정리를
  적용하지 않는다.
- Reassignment: 같은 target의 existing fieldType, aggregate/bin/stack mode와 coordinate를 유지하며
  compatible field를 교체한다. current scale reuse, explicit new-scale rebind, inferred/custom title
  규칙은 x와 같다.
- Coverage: 전체 scalar vocabulary의 numeric/validity fixture, line public materialization, ordinal bar
  final grain, zero/null 조합을 검증한다. Aggregate × scale override pairwise coverage는 부분적이다.

### Formal values — `encodeY`

- Implemented: `encodeY({ field?: FieldName; target?: UserId; fieldType?: "quantitative" | "temporal" | "ordinal" | "nominal"; scale?: PositionScale; coordinate?: UserId; aggregate?: AggregateOperation; bin?: BinDefinition; stack?: "zero" | "normalize" | "center" | null })`; `bin`은 quantitative bar y 전용이고, `"center"`는 aligned non-negative grouped area y 전용이고, nominal은 compatible count-style aggregate에만 허용되며 mark/pair policy가 조합을 제한한다.
- Implemented quantitative extension: `{ scale?: { type?: "log" | "pow" | "sqrt" | "symlog"; base?: PositiveFiniteExceptOne; exponent?: PositiveFinite; constant?: PositiveFinite; clamp?: boolean; reverse?: boolean } }` for compatible point, line, area, bar and rule materializers.
- Implemented point fallback: `{ scale?: { unknown?: Finite } }`; temporal `time` remains UTC-only.
- Implemented Rule/Rect/independent Text datum shorthand: `encodeY({ datum, target?, fieldType?, scale?, coordinate? })`;
  independent Text uses one item when x/y/text are all constant and row grain when any is field-bound.
- Proposed (NOT IMPLEMENTED): full-item extreme selection은 Planned `selectMarks`가 소유한다.

### Value coverage — `encodeY`

- `field`, `target`, `coordinate`
  - ✅ Covered: raw quantitative point/area, aggregate line/bar, inferred histogram count and target ambiguity.
- `bin`
  - ✅ Covered: binned y bar의 default/explicit boundaries, count/mean/weighted x, color stack, x↔y transposed
    equality와 binned x·categorical x·temporal y·line y 거부. Evidence:
    `test/unit/actions/encodings/binned-position-channel.test.js`.
- `fieldType`
  - ✅ Covered: quantitative combinations, nominal count/distinct/valid/missing, ordinal point/horizontal bar와
    invalid compatibility.
- `aggregate`
  - ✅ Covered: full scalar vocabulary, final line/bar grain, missing/sample boundary, inferred/custom title,
    domain/rematerialization과 incompatible aggregate rejection.
  - ✅ Covered: parameterized quantile boundaries, ordered first/last direction, stable ties, missing/invalid
    candidates, final grain, inferred title, rematerialization과 caller-owned object isolation.
  - ✅ Covered: finite extreme cancellation/means/deviations, normalized fill/center와 unrepresentable statistic
    또는 stack endpoint rejection.
  - 🟡 Planned: full-item min/max selection은 scalar aggregate가 아닌 `selectMarks` selector로 제공한다.
- `stack`
  - ✅ Covered: `"zero"`, `"normalize"`, `"center"`, `null`, positive/zero partition, auto `[0, 1]`,
    symmetric center domain, direct/order-independent area authoring과 incompatible policy rejection.
- `scale`
  - ✅ Covered: auto/explicit domain/range, nice/zero precedence, shared consumer conflicts.
  - ✅ Covered: bounded aggregate/stack/scale pairs cover raw, aggregate, zero/normalize/center/null and transformed
    mapping branches; invalid combinations fail atomically.
  - ✅ Covered: point/line/area/bar/rule transformed mapping and shared axes/grid rematerialization.
  - ✅ Covered: compatible band/point types, padding/alignment and shared consumer rematerialization.
  - ✅ Covered: point missing/invalid and explicit-domain `unknown`; compound-grain rejection.
- Evidence: point position, line aggregate, histogram y and ordinal aggregate bar tests.

## Position field-type compatibility

- Canonical owner: `src/grammar/positionCompatibility.js`. Generic mark × channel acceptance는 여기서만
  정의하고 bar grain narrowing은 `src/grammar/bars/policy.js`가 소유한다.
- Point x/y: `"quantitative" | "temporal" | "ordinal" | "nominal"`.
- Line x: `"quantitative" | "temporal" | "ordinal" | "nominal"`; categorical x는
  raw quantitative y 또는 explicit aggregate y를 지원하며 band/point 중심에 배치한다.
  Explicit domain 순서, 없으면 observed first appearance 순서로 연결한다. 중복 범주는 source 순서를
  유지하고 미관측 범주는 생성하지 않으며 나머지 관측 vertex를 연결한다. Missing/null raw 값은 기존처럼 오류다.
  Numeric-looking 범주의 identity는 유지한다. line y는 direct quantitative/temporal pair (aggregate 생략), regression/interval/window output,
  또는 categorical/temporal x aggregate policy에 따라 `"quantitative" | "temporal" | "ordinal" | "nominal"`을 더 좁힌다.
- Area x: ranged area는 `"quantitative" | "temporal"`, density area는 `"quantitative"`; area y는
  `"quantitative"`.
- Bar vertical: `ordinal | nominal | temporal x + quantitative aggregate y` 또는 raw `y/y2`.
- Bar horizontal: `quantitative aggregate x + ordinal | nominal | temporal y` 또는 raw `x/x2`.
- Bar orientation은 complete pair에서 추론하며 semantic mark에 중복 저장하지 않는다. Histogram은
  binned quantitative x/count y로 vertical, binned quantitative y/count x로 horizontal을 결정한다.
- Temporal normalization은 source dataset을 바꾸지 않는다. 생략/auto에서 1000–9999 정수와 4자리 문자열은 UTC
  year, `YYYY-MM-DD`/`YYYY/MM/DD`는 검증된 UTC date, 그 밖의 valid string과 finite number는
  timestamp로 해석한다.
- Current scale vocabulary는 UTC temporal `time`, discrete position `band | point`, appearance/offset
  `ordinal`, quantitative `linear`과 point-only transformed aliases다.
- Horizontal `layout: "group"`은 yOffset을 사용한다. Stack/fill/overlay/diverging은 quantitative x measure에서
  materialize한다.
- Evidence: `test/unit/grammar/position-compatibility.test.js`, scale temporal normalization tests,
  point mixed-position tests, jobs `temporal-x`/`horizontal-bar` primitive-public exact pairs.

## Temporal input units

- `TemporalInputUnit = "auto" | "year" | "timestamp"`. Existing temporal branches of x/y, supported x2/y2,
  xRange/yRange, theta, color and Rule datum accept `temporalUnit`. Facade and interval-composite position
  objects forward it; no new mark/channel field-type support is introduced.
- Omission uses the existing parser without storing a new property. Explicit auto stores `"auto"`. Auto preserves
  four-digit year/date/zone parsing. Year accepts an integer 0–9999 or exactly four digits and uses UTC January 1.
  Timestamp accepts a finite numeric Unix millisecond value in the Date range; strings and Date objects fail.
  False, null and unknown units fail. No seconds inference is performed.
- Unit is stored in `layer.encoding.<channel>.temporalUnit`. Same-field or same-datum reassignment preserves
  the previous explicit unit when omitted. A new field or field/datum transition clears an omitted unit.
  Non-temporal reassignment removes it; explicitly supplying a unit to non-temporal args fails.
- Primary/secondary endpoints share their scale but own input units independently. Range shorthands forward one
  explicit unit to both. Scale domains and tick values are already timestamps and are never reparsed as years.
- Scale consumers, Line/Bar temporal grouping, geometry and channel selection/filter use normalized values.
  Raw-field selectors and source rows retain original values. Different input units can share a time scale.
- Horizon x input and TimeUnit transform input store the same unit. Horizon-generated x is explicitly bound as
  timestamp to avoid interpreting a small positive timestamp as a year. TimeUnit output should likewise be bound
  with `temporalUnit: "timestamp"`; its calendar `unit` is a separate option.
- Regression, Density and Horizon creation accept JSON-safe `groupBy:false`. Regression omission infers the
  unique Point color/shape field; explicit undefined remains its legacy opt-out. Density omission/undefined stays
  ungrouped. Horizon omission/undefined infers stored group. Their editors preserve omitted grouping, reject
  explicit undefined and clear with false. `"auto"` stays a literal field name, not a sentinel.
- Data-only groupBy options are unchanged. False is normalized before transform creation and is not stored as a field.
- Numeric color remains nominal by default and repeated Bar values still use mean. Explicit type and aggregate win. `aggregate`만 적은 color는 `fieldType` 없이 quantitative로 읽는다. Stack/group series color가 있는 aggregate bar에 quantitative color를 적으면 series color를 대체한다: series 분할(`group`, `xOffset`)은 그대로 남고 각 조각이 자기 measure로 칠해지며 범례는 gradient로 바뀐다.
- ✅ Covered: parser boundaries, owner/entry matrix, same/new binding transitions, scale/Canvas/legend/selection,
  grouping opt-out and independent primitive/public graphics and pixels. Evidence:
  `test/unit/actions/encodings/temporal-input-units.test.js`, `group-inference-opt-out.test.js`,
  `test/charts/temporal-input/`, `examples/temporal-input/`.

## `encodeXOffset`

- Signature: `encodeXOffset({ field, target?, fieldType?, scale?, paddingInner?, paddingOuter? })`
- `field`: categorical grouping field. Categorical x position을 가진 point/rule 또는 complete histogram/ordinal
  aggregate bar에 허용된다. Existing grouped bar color가 있으면 같은 field만 직접 설정할 수 있고 field 교체는
  atomic `encodeColor`가 소유한다. Category-placed density area(`placement.type: "category"`, placement channel이
  x)에도 허용되며 이때 field는 `placement.series.field`와 같아야 한다. Area는 각 (category, series) density
  path를 그 slot 중심에 놓고 slot bandwidth로 폭을 정한다. Ranged bar(box body)는 `layout: "group"`으로
  같은 sub-band rectangle을 쓴다.
- `target`: optional eligible bar, point, rule, or category-density area ID.
- `fieldType`: `"nominal" | "ordinal"`; 기본값은 nominal이다.
- `scale`: ordinal scale contract; 기본 ID `xOffset`, domain은 grouping order, automatic range는 parent x band 또는
  point-scale step 크기의 categorical slot이다.
- `paddingInner`: finite `[0, 1)`, sibling slot 사이의 step fraction. 기본값은 `0`이다.
- `paddingOuter`: non-negative finite, 첫/마지막 slot 바깥의 step fraction. 기본값은 `0`이다.
- Effect: parent x category 안에 group sub-slots를 만들고 padding intent를 immutable mark materialization config에
  저장한다. 같은 field 재호출에서 생략한 padding은 기존 값을 유지한다. Explicit/reversed range endpoint를
  유지한 채 signed step, start와 positive bandwidth를 계산한다. Bar는 sub-band rectangle을, point와 rule은
  sub-slot center를 사용한다. Parent/offset scale, Canvas 또는 data가 바뀌면 dependent mark를 rematerialize한다.
- Shared xOffset scale의 consumer는 같은 padding policy와 같은 크기의 resolved parent categorical slot을 사용해야
  한다.

### Formal values — `encodeXOffset`

- Implemented: `encodeXOffset({ field: FieldName; target?: UserId; fieldType?: "nominal" | "ordinal"; scale?: { id?: UserId; type?: "ordinal"; domain?: OrdinalDomain; range?: NumericRange }; paddingInner?: UnitIntervalLessThan1; paddingOuter?: NonNegativeFinite })`
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeXOffset`

- `field`, `target`
  - ✅ Covered: nominal grouping field, explicit/inferred eligible bar/point/rule, missing/incompatible prerequisites.
- `fieldType`
  - ✅ Covered: `"nominal" | "ordinal"`와 invalid alternatives.
- `scale.id/type/domain/range`
  - ✅ Covered: defaults, explicit order, reversed range, auto range rematerialization, invalid definitions.
- `paddingInner`, `paddingOuter`
  - ✅ Covered: defaults, partial reassignment preservation, boundaries, explicit/reversed range, Canvas resize,
    zero-bandwidth와 shared-policy rejection.
- Reassignment
  - ✅ Covered: same-field scale/padding edit, grouped color mismatch rejection와 atomic color-owned field change.
- Point/rule materialization
  - ✅ Covered: categorical point-scale slots, reversed offset range, parent scale edit, Canvas resize, vertical error-bar
    main/cap alignment and cap reconstruction.
- Evidence: `test/unit/actions/encodings/x-offset-encoding.test.js`.
- Category-density area와 ranged bar
  - ✅ Covered: grouped violin slot containment/non-overlap, grouped box body/whisker/cap/median/outlier slot alignment.
  - Evidence: `test/unit/actions/statistics/grouped-distributions.test.js`.

## `encodeYOffset`

- Signature: `encodeYOffset({ field, target?, fieldType?, scale?, paddingInner?, paddingOuter? })`
- `encodeXOffset`과 같은 categorical sub-slot 계약을 y category에 적용한다. Categorical y를 가진 point/rule,
  horizontal aggregate/ranged bar 또는 y category-placed density area를 지원하며 grouped bar color가 있으면 같은
  field를 사용해야 한다.
- 기본 scale ID는 `yOffset`이며 auto range는 parent y band 또는 point-scale step 크기다. Explicit/reversed range,
  padding intent, Canvas/parent-scale rematerialization과 shared-consumer compatibility는 xOffset과 동일하다.
- `encodeColor({ layout: "group" })`은 horizontal bar에서 이 action을 wrapped child로 호출한다.

### Formal values — `encodeYOffset`

- Implemented: `encodeYOffset({ field: FieldName; target?: UserId; fieldType?: "nominal" | "ordinal"; scale?: { id?: UserId; type?: "ordinal"; domain?: OrdinalDomain; range?: NumericRange }; paddingInner?: UnitIntervalLessThan1; paddingOuter?: NonNegativeFinite })`
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeYOffset`

- ✅ Covered: direct and color-owned assignment, bar/point/rule targets, nominal/ordinal field types, default and explicit
  scale definitions, padding, reversed range, Canvas rematerialization, explicit color-domain reassignment, incompatible
  orientation and earlier-program immutability.
- Evidence: `test/unit/actions/encodings/y-offset-encoding.test.js`,
  `test/charts/jobs-horizontal-grouped-bar/public.test.js`.

## `encodeY2`

- Signature: area, ranged bar는 `encodeY2({ field, target?, fieldType?, scale? })`; Rect는 `field | datum`과 primary에서 추론하는 fieldType을 받는다. Rule은
  `encodeY2({ field | datum, target?, fieldType, scale?, coordinate? })`다. Numeric datum secondary는
  `fieldType` 생략 시 `"quantitative"`를 사용하며 finite number만 허용한다. Rule field secondary는 계속 명시적 fieldType이 필요하다.
- Area/ranged-bar `field`는 quantitative upper-bound field다. Bar는 stale aggregate/stack intent를 제거해
  lower/upper endpoints를 one range grain으로 저장한다. Rule은 field/datum 중 정확히 하나를 요구하고 primary y의
  field type, scale과 coordinate를 공유한다.
- 같은 action 재호출은 area/bar/rule secondary endpoint만 교체하고 dependent graphics를 rematerialize한다.
- Effect: area는 closed path, bar는 concrete rect range, rule은 vertical/diagonal concrete line endpoint를 다시 만든다.
- Coverage: ranged area/bar/regression tests와 rule position tests가 shared scale, reassignment와 invalid
  prerequisites를 검증한다.

### Formal values — `encodeY2`

- Implemented: area/bar `encodeY2({ field: FieldName; target?: UserId; fieldType?: "quantitative"; scale?: { id?: UserId } })`; rect accepts field or datum and inherits matching `"quantitative" | "temporal"`; rule `encodeY2(RulePositionAssignment)`.
- Proposed (NOT IMPLEMENTED): —; y2는 y scale 공유를 유지한다.

### Value coverage — `encodeY2`

- `field`, `target`
  - ✅ Covered: quantitative upper field, eligible area, missing y/missing field errors.
- `fieldType`
  - ✅ Covered: `"quantitative"`와 invalid alternatives.
- `scale.id`
  - ✅ Covered: omission/shared y ID, same explicit ID, conflicting ID rejection.
  - No proposal: y2는 y scale 공유가 semantic invariant다.
- Evidence: `test/unit/actions/marks/rect-span.test.js`, ranged-area, ranged-bar and regression semantic/materialization tests.

## `encodeX2`

```typescript
type RulePositionAssignment =
  | { field: FieldName; datum?: never; target?: UserId; fieldType: FieldType; scale?: PositionScale; coordinate?: UserId }
  | { field?: never; datum: number; target?: UserId; fieldType?: "quantitative"; scale?: PositionScale; coordinate?: UserId }
  | { field?: never; datum: unknown; target?: UserId; fieldType: FieldType; scale?: PositionScale; coordinate?: UserId };

type AreaSecondaryXAssignment = {
  field: FieldName;
  target?: UserId;
  fieldType?: "quantitative";
  scale?: { id?: UserId };
  coordinate?: UserId;
};

encodeX2(options: RulePositionAssignment | AreaSecondaryXAssignment): ChartProgram;
```

- Rule/Rect `encodeX`/`encodeY`와 `encodeX2`/`encodeY2`는 field 또는 datum 중 정확히 하나를 저장한다. Rect secondary는 primary fieldType을 기본으로 사용한다.
  Rule secondary numeric datum은 fieldType 생략 시 quantitative를 사용한다. Non-numeric datum은 명시적이고 primary와 일치하는 fieldType이 필요하다.
  Secondary endpoint는 primary channel 없이는 생성할 수 없고 같은 scale, coordinate와 field type을 공유한다.
- x-only/y-only는 plot-bound full span, `x+y+y2`/`y+x+x2`는 vertical/horizontal interval,
  `x+y+x2+y2`는 diagonal interval이다. Field mode는 row당 line 하나, datum-only mode는 line 하나다.
- Area mode는 existing quantitative x와 같은 scale/coordinate를 공유하며 x/x2 horizontal closed path를
  rematerialize한다. Ranged bar mode materializes a horizontal rect range. Rect mode는 x/x2와 y/y2가 모두
  matching quantitative 또는 temporal pair일 때 independent 2D cell을 materialize한다. Rule endpoint/style reassignment는
  wrapped `rematerializeRuleMark`를 실행한다.

### Formal values — `encodeX2`

- Implemented: `encodeX2(RulePositionAssignment | AreaSecondaryXAssignment)` where the field assignment also accepts a ranged bar and matching quantitative/temporal rect.
- Planned (NOT IMPLEMENTED): —.
- Proposed (NOT IMPLEMENTED): field-driven rule stroke width.

### Value coverage — `encodeX2`

- ✅ Covered: rule field/datum exclusivity, quantitative/nominal position, full span, bounded and diagonal geometry,
  plus area quantitative x2, shared endpoint scale, endpoint reassignment and invalid/incomplete prerequisites.
- Evidence: `test/unit/actions/marks/rect-span.test.js`, `test/unit/actions/encodings/rule-position-encodings.test.js`,
  `test/unit/actions/encodings/ranged-datum-encodings.test.js`,
  `test/charts/cars-error-bar/primitive.test.js`.

## `encodeStroke`

- Signature: `encodeStroke({ target?, value })` or
  `encodeStroke({ target?, field, fieldType?, temporalUnit?, scale? })`.
- `target`: current or uniquely eligible Point, Line, Area, Bar, Rect, Arc, Rule, or Tick mark;
  ambiguity requires an explicit ID. Text is rejected before any write.
- Constant mode accepts exactly one non-empty graphical color string, creates no scale, removes an
  active stroke field binding and its own legend, and rematerializes the target without changing fill.
- Field mode without `fieldType` takes the type its values have, as `encodeColor` does (numeric on a per-row mark is
  quantitative; a series mark or non-numeric values give `"nominal"`). Nominal/ordinal values use an independent ordinal
  `stroke` scale by default. Quantitative and temporal values use the same sequential color mapping as
  `encodeColor`; quantitative values also support quantize, quantile, and threshold scales. Temporal
  units follow the color temporal contract and are invalid on categorical fields.
- Point and row-owned marks map each final item. Aggregate/histogram Bar and Arc require one raw stroke
  value within each final cell/sector. Line and Area require one value within every final series; the
  action never selects or aggregates a representative row.
- Stroke and fill are independent channels and scales. An explicitly shared scale ID is allowed only
  when every color/stroke consumer is compatible. `editStrokeScale({ target, ...patch })` edits the
  target's stroke scale and refreshes all compatible shared consumers.
- Categorical, sequential-gradient, and discretized-interval stroke legends are independent blocks.
  Their samples retain the mark's fill, stroke, and exact stroke width, including width `0`.
- `value` and `field` are mutually exclusive. Constant↔field reassignment removes stale ownership while
  retaining unrelated fill, scales, guides, selections, and immutable earlier programs. A selection
  bound to stroke must be removed before replacement.

### Formal values — `encodeStroke`

- Implemented: `encodeStroke(StrokeEncodingOptions)` where `StrokeEncodingOptions` is a `never`-exclusive
  union of `{ target?; value: NonEmptyString }`, categorical `{ target?; field; fieldType?;
  scale?: CategoricalColorScaleOptions }`, quantitative `{ target?; field; fieldType: "quantitative";
  scale?: ContinuousColorScaleOptions | DiscretizedColorScaleOptions }`, and temporal `{ target?; field;
  fieldType: "temporal"; temporalUnit?; scale?: ContinuousColorScaleOptions }`.
- Planned (NOT IMPLEMENTED): —.
- Proposed (NOT IMPLEMENTED): Text outlines and segment-local path colors.

### Value coverage — `encodeStroke`

- ✅ Covered: eight supported mark families, inferred/explicit target, independent fill/stroke mappings,
  categorical/continuous/discretized scales and legends, exact endpoints/midpoint, shared-scale editing,
  series/cell grain validation, selection/highlight replay, facet-shared legends, theme/Canvas replay,
  field↔constant cleanup, width `0`, invalid unions/Text/missing fields, and immutable failure.
- ✅ Covered: legacy Rule constant graphic and trace compatibility plus Canvas/SVG/PNG/PDF rendering.
- Evidence: `test/contracts/stroke-color.test.js`,
  `test/unit/actions/encodings/rule-appearance-encodings.test.js`,
  `test/unit/actions/encodings/remove-encoding.test.js`, and
  `test/unit/actions/marks/filled-mark-stroke.test.js`.

## `encodeStrokeWidth`

- Signature: `encodeStrokeWidth({ target?, value })` or
  `encodeStrokeWidth({ target?, field, fieldType?, scale? })`.
- Constant mode targets Point, Bar, Area, Arc, Tick, Line, Rule or Rect: `value` is a non-negative finite logical Canvas
  width, creates no scale or legend, and rematerializes the target. Existing stroke/color, position and other appearance stay intact. An absent or disabled outline is enabled with black; existing field strokes are preserved.
- 사용자 승인(2026-10-25): 기존 `encodeStrokeWidth({target,value})`의 고정 두께 지원 대상을 확장한다. Field 지원 범위는 유지하며 inspection도 고정만 가능한 mark에서는 field 옵션을 제공하지 않는다.
- Field mode targets a line, rule or rect, defaults `fieldType` to `"quantitative"`, creates an independent
  `strokeWidth` scale, and maps to concrete logical Canvas widths. Default range is `[1, 8]`; explicit range
  must be an ascending pair of non-negative finite widths.
- Rect grain is one source row per concrete cell, preserving ranged/discrete positions.
- Rule grain is one source row per concrete line. Line grain is one complete series path. Every source row
  contributing to a line series must have the same field value; the action never chooses or aggregates a
  representative value implicitly.
- Field values are finite and non-negative. Missing, non-finite, negative, ambiguous-target, and unequal
  within-series values fail atomically. Zero is valid.
- `value` and `field` are mutually exclusive. Reassignment structurally replaces the semantic field binding;
  returning a Line, Rule or Rect to constant mode removes the `strokeWidth` encoding and only its own legend.
  Constant mode rejects fieldType/scale and a selection bound to the replaced channel; detached shared scales
  retain other consumers. Field mode removes the constant override. Line scalar editors reject active field width.
- Field mode participates in `editScale`, `createLegend({ channels: ["strokeWidth"] })`, Canvas
  rematerialization, immutable state, and wrapped action trace. The scale is not shared with point `size`.

### Formal values — `encodeStrokeWidth`

- Implemented: `encodeStrokeWidth({ target?: UserId; value: NonNegativeFinite } | { target?: UserId; field: FieldName; fieldType?: "quantitative"; scale?: StrokeWidthScale })`.
- `StrokeWidthScale = { id?, type?: "linear" | "log" | "pow" | "sqrt" | "symlog", domain?: "auto" | [NonNegativeFinite, NonNegativeFinite], range?: "auto" | [NonNegativeFinite, NonNegativeFinite], nice?, zero?, clamp?, reverse?, base?, exponent?, constant? }`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): tapered, segment-local width and ribbon geometry remain outside this encoding.

### Value coverage — `encodeStrokeWidth`

- ✅ Covered: constant compatibility; item-level rule mapping; series-level line mapping; zero and explicit
  ranges; missing/non-finite/negative and unequal-series rejection; field reassignment and constant restore;
  scale edit, standalone sampled legend, Canvas/PNG rendering, immutable earlier state, and primitive/public
  parity.
- Evidence: `test/unit/actions/encodings/fixed-stroke-width.test.js` (fixed-width target coverage, absent outline, field preservation, validation, inspection and rematerialization),
  `test/unit/actions/encodings/rule-appearance-encodings.test.js`,
  `test/unit/actions/encodings/line-series-encodings.test.js`,
  `test/unit/actions/guides/stroke-width-legend.test.js`, and
  `test/charts/cars-error-bar/variants/field-stroke-width/`.

## `encodeYRange`

- Signature: `encodeYRange({ lower, upper, target?, fieldType?, coordinate?, scale? })`
- `lower`, `upper`: 각각 y/y2다. Rect/Rule의 quantitative range는 field string 또는 finite `{ datum: number }`를 각 끝점에 받으며 양쪽 datum도 허용한다. Area는 최소 한 field, Bar는 두 field를 요구한다. Temporal range는 두 field다.
- `target`, `fieldType`, `coordinate`, `scale`: `encodeY` 계약을 공유한다.
- Effect: bar는 secondary endpoint 의미를 먼저 설정해 일시적인 평균 집계를 방지한다. 이후 wrapped `encodeY` 뒤 `encodeY2`를 호출하는 atomic action이다. 중간의 incomplete area/bar
  상태를 public workflow에 노출하지 않는다.
- Reassignment: 같은 area 또는 ranged bar에 다시 호출하면 wrapped y/y2 assignments가 두 field를 함께 교체하고
  shared scale, concrete closed paths/rects와 consumers를 rematerialize한다. Earlier programs remain unchanged.
- Coverage: regression band, ranged area와 vertical error-band tests가 hierarchy, temporal/quantitative path
  geometry, reassignment and rematerialization을 검증한다.

### Formal values — `encodeYRange`

- Implemented: `encodeYRange({ lower: FieldName | { datum: Finite }; upper: FieldName | { datum: Finite }; target?: UserId; fieldType?: "quantitative"; coordinate?: UserId; scale?: PositionScale })`; mark별 위 제한을 적용하며 기존 temporal field/field branch는 유지한다.
- Planned (NOT IMPLEMENTED): —.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeYRange`

- `lower`, `upper`
  - ✅ Covered: distinct quantitative fields와 missing/invalid fields.
- `target`, `fieldType`, `coordinate`, `scale`
  - ✅ Covered: inferred/explicit target와 shared y/y2 child hierarchy.
  - ✅ Covered: ranged area/bar and regression flows exercise explicit shared coordinate/scale forwarding,
    reassignment and rematerialization through both wrapped child actions.
- Reassignment
  - ✅ Covered: lower/upper 동시 교체, wrapped child order, concrete path change와 earlier-program immutability.
- Temporal ranged bar는 실제 날짜 간격을 유지하고 aggregate temporal bar와 같은 slot 정책을 사용한다. ISO/timestamp 정규화, 양방향, pixel width의 선후 지정, resize/scale edit/source revision/저장 복원을 지원한다.
- Datum Rect/Rule은 최종 pair의 shared scale을 pure preview로 검증하고 companion semantic을 먼저 기록한 뒤 wrapped primary/secondary를 호출한다. 새 scale ID로 전환할 때 이전 zero endpoint가 새 log scale에 잠시 남지 않는다. 원래 field/field 경로는 유지한다.
- Evidence: ranged-area, ranged-bar and regression tests, `test/unit/actions/encodings/ranged-datum-encodings.test.js`, `test/contracts/ranged-datum-types.test.js`.

## `encodeXRange`

- Signature: `encodeXRange({ lower, upper, target?, fieldType?, coordinate?, scale? })`
- `lower`, `upper`: 각각 x/x2며 `encodeYRange`와 같은 mark별 field/datum 정책 및 최종 pair 검증을 따른다.
- Effect: bar는 secondary endpoint 의미를 먼저 설정해 기존 raw scale consumers와 호환된다. 이후 wrapped `encodeX` 뒤 area/bar-compatible `encodeX2`를 호출하는 atomic action이다.
- Horizontal area는 y independent position 순서로 lower path와 reversed upper path를 연결해 Z-closed
  concrete path를 만들고 ranged bar는 one rect per observed category를 만든다. x/x2는 one shared scale and coordinate를 사용한다.
- Reassignment는 두 fields를 함께 교체하고 scale, area와 connected guides를 rematerialize하며 earlier
  programs를 바꾸지 않는다.

### Formal values — `encodeXRange`

- Implemented: `encodeXRange({ lower: FieldName | { datum: Finite }; upper: FieldName | { datum: Finite }; target?: UserId; fieldType?: "quantitative"; coordinate?: UserId; scale?: PositionScale })`; mark별 위 제한과 기존 temporal field/field branch를 적용한다.
- Planned (NOT IMPLEMENTED): —.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `encodeXRange`

- ✅ Covered: shortest horizontal area assignment, explicit target, wrapped x/x2 order, shared scale/coordinate,
  invalid/missing fields, conflicting scale, atomic reassignment, Canvas rematerialization and primitive parity.
- Evidence: `test/unit/actions/encodings/ranged-datum-encodings.test.js`, `test/contracts/ranged-datum-types.test.js`, `test/unit/actions/encodings/area-encodings.test.js` and
  `test/charts/gapminder-error-band/public.test.js`.

## `encodeGroup`

- Signature: `encodeGroup({ field, target?, fieldType? } | { fields, target?, fieldType? })`.
- `field` 또는 `fields` 중 정확히 하나가 필요하다. `fields`는 non-empty unique field-name tuple이고
  각 값은 nominal scalar다. `[field]`는 기존 `{ field, fieldType: "nominal" }` state로 정규화한다.
  복수 key는 `{ fields: [...], fieldType: "nominal" }`로 저장하며 field와 fields를 함께 남기지 않는다.
- `target`: current/unique Line, Area 또는 Bar. `fieldType`은 nominal만 허용하며 생략 시 nominal이다.
- 명시적 group만 path identity를 결정한다. Ordinary ranged Area와 Cartesian direct/aggregate/bin 및
  Polar Line을 지원한다. Color/dash/width/opacity는 최종 series 안에서 raw field 값이 하나여야 한다.
  같은 mapped appearance로 합쳐지더라도 서로 다른 raw 값은 오류다. Appearance가 경로를 추가 분할하지 않는다.
- Group이 없는 Line은 기존 color 또는 strokeDash field로 나눈다. 둘 다 있으면 같은 field여야 한다.
  Width/opacity는 implicit group을 만들지 않는다. Ordinary Area는 명시적 group 없이 하나의 path다.
- Effect: scale-free semantic partition을 저장하고 position 완료 시 path·scale·guide·highlight를 재계산한다.
  Source first-appearance group order와 기존 vertex order/aggregate/bin math를 유지한다. 같은 group을
  지원하는 유효한 중간 상태에서는 appearance와 group assignment 순서가 결과에 영향을 주지 않는다.
- Reassignment는 alternate field/fields를 제거한다. `removeEncoding({ channel: "group" })`은 implicit
  identity로 돌아가며 남은 appearance가 모호하면 오류다. Field selector는 tuple의 각 field를 조회한다.
- Parallel은 row identity를 소유하므로 encodeGroup을 거부한다. Density/Violin, Horizon, Regression,
  ErrorBand의 owned group은 각 editor가 관리하며 tuple·잘못된 group·직접 removal을 거부한다.
  Raw Area와 Bar의 배치는 layoutSeries가 소유하며 explicit group과 color를 독립적으로 편집한다.

### Formal values — `encodeGroup`

- Implemented: `encodeGroup(options: GroupEncodingOptions)`.
- `GroupEncodingOptions = { target?: UserId; fieldType?: "nominal" } & ({ field: FieldName; fields?: never } | { fields: readonly [FieldName, ...FieldName[]]; field?: never })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeGroup`

- ✅ Covered: singleton/tuple normalization, typed-key collisions, nominal zero equality, group/color
  commutation, reassignment/removal, pending positions, scalar validation and immutable rejection.
- ✅ Covered: direct/temporal aggregate/binned/Polar Line, ordinary Area, independent color/dash/width,
  selection/filter/highlight, Canvas/scale refresh and specialized owner boundaries.
- Evidence: `test/unit/actions/encodings/path-series-identity.test.js`,
  `test/unit/actions/encodings/line-appearance-modes.test.js`, `test/charts/series-identity/`.

## `encodePathOrder`

- Signature: `encodePathOrder({ field, target?, fieldType?, order? })`
- `field`: 각 series 안에서 vertex 연결 순서를 정하는 필수 quantitative field다.
- `target`: raw 또는 row-preserving data를 사용하는 Cartesian line/ordinary ranged area ID다. 생략하면
  current compatible path, 그다음 unique compatible path만 추론한다.
- `fieldType`: `"quantitative"`만 허용하며 기본값도 quantitative다.
- `order`: `"ascending" | "descending"`, 기본값은 ascending이다. 같은 값은 source row order를 유지한다.
- Effect: `semanticSpec.layers[target].encoding.pathOrder`에 field/type/direction을 저장한다. Scale이나 guide는
  만들지 않고, group/color/strokeDash가 나눈 각 series를 독립적으로 정렬해 concrete commands를 다시 만든다.
  Explicit order에서는 repeated position row를 합치지 않는다.
- Reassignment: 같은 target에 다시 호출하면 field와 direction을 교체하고 complete path를 rematerialize한다.
  Position보다 먼저 호출한 incomplete path intent도 보존되며 최종 semantic state가 같으면 같은 graphics로 수렴한다.
- Compatibility: direct Cartesian quantitative/temporal/categorical-x line과 ordinary ranged area를 지원한다. Aggregate line,
  Polar line, density/error/regression 또는 다른 statistical/generated path는 명확히 거부한다. Missing/non-finite
  order 값은 부분 state 없이 전체 action을 거부한다.

### Formal values — `encodePathOrder`

- Implemented: `encodePathOrder({ field: FieldName; target?: UserId; fieldType?: "quantitative"; order?: "ascending" | "descending" })`.
- Planned (NOT IMPLEMENTED): —.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `encodePathOrder`

- ✅ Covered: ascending/descending, stable ties, repeated-position conservation, group-local ordering, line/ranged-area,
  action-before/after-position convergence, reassignment, target inference/ambiguity, invalid field/type/direction,
  aggregate/generated/Polar rejection, Canvas/scale/data/filter and facet rematerialization, primitive/public exact parity.
- Evidence: `test/unit/actions/encodings/path-order.test.js`, `test/unit/grammar/path-order.test.js` and
  `test/charts/gapminder-development-trajectories/`.

## `encodeParallelCoordinates`

- Signature: `encodeParallelCoordinates({ dimensions, target?, coordinate?, key?, missing? })`
- `dimensions`: 최소 두 개의 ordered unique field. String은 field shorthand이고 object는
  `{ field, fieldType?, title?, scale? }`다. Finite numeric values는 quantitative, consistent string values는
  ordinal로 추론하며 numeric categories는 `fieldType: "ordinal"`을 명시한다. Normalized `title`은 display label이며
  이후 field binding이 바뀌어도 보존한다.
- `scale`: dimension-local position-scale options. Scale ID는 `<target>-parallel-<index>`가 소유하므로 nested
  `id`는 허용하지 않는다. Existing type/domain/range/nice/zero/reverse와 transformed-scale vocabulary를 재사용한다.
- `key`: optional dataset field. 생략하면 source lineage row identity를 사용하고 임의의 field를 추론하지 않는다.
  명시하면 모든 row에서 non-missing unique value여야 한다.
- `missing`: `"break" | "drop-row" | "error"`, 기본 `"break"`. Break는 같은 row identity 아래 drawable path
  fragments를 보존하고, drop-row는 incomplete row 전체를 제외하며, error는 state 변경 전에 거부한다.
- Effect: target line의 `encoding.parallel`에 ordered dimensions/key/missing을 한 번만 저장하고 compatible Parallel
  coordinate를 생성 또는 재사용한다. Dimension별 scales와 ordinary path graphics를 materialize한다.
- Reassignment: complete request를 preflight한 뒤 dimensions/key/missing과 scale consumers를 atomic replacement한다.
  Cartesian/Polar position encoding과 섞거나 ambiguous target/coordinate를 임의 선택하지 않는다.
- Consumer lifecycle: Canvas/data/filter/scale edits가 paths와 dimension axes를 함께 replay한다. 한 source row가
  selection/highlight/filter의 한 semantic item이다.
- Dimension reassignment도 기존 materialization planner로 scales→marks→guides를 갱신한다. 축의 title/tick/label/개수와 semantic/runtime scale dependency 목록이 최종 dimension 순서를 따른다. 생략된 축은 만들지 않고 다른 owner의 독립 축은 보존한다.

### Formal values — `encodeParallelCoordinates`

- Implemented: `encodeParallelCoordinates({ dimensions: readonly [ParallelDimension, ParallelDimension, ...ParallelDimension[]]; target?: UserId; coordinate?: UserId; key?: FieldName; missing?: "break" | "drop-row" | "error" })`.
- Planned (NOT IMPLEMENTED): —.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `encodeParallelCoordinates`

- ✅ Covered: 2+ quantitative/ordinal dimensions, inferred/explicit type, explicit/auto domain, reverse and transformed scale.
- ✅ Covered: stable lineage/explicit key, field names distinct from resource IDs, break/drop-row/error and duplicate rejection.
- ✅ Covered: coordinate/target inference, assignment replacement, immutable failure, Canvas/data/filter/scale replay.
- ✅ Covered: selection/highlight/filter, color/strokeDash appearance, ordinary axes and Browser/Node rendering.
- Evidence: `test/unit/actions/encodings/parallel-coordinates.test.js` and
  `test/charts/cars-parallel-coordinates/`.
- Reassignment guide evidence: `test/unit/actions/guides/parallel-axis-reencoding.test.js`.

## `removePathOrder`

- Signature: `removePathOrder({ target? } = {})`
- `target`: active path-order owner. 생략하면 current/unique active owner만 추론한다.
- Effect: complete `encoding.pathOrder` branch를 structural removal하고 해당 path를 다시 materialize한다.
- Result: 기존 automatic independent-position ordering으로 복귀한다. Earlier programs와 caller data는 바뀌지 않는다.
- Error: target이 ambiguous/unknown이면 추측하지 않고 명확히 거부한다. Active owner가 없으면 chart를 그대로 반환한다(LIFECYCLE.md).

### Formal values — `removePathOrder`

- Implemented: `removePathOrder({ target?: UserId } = {})`.
- Planned (NOT IMPLEMENTED): —.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `removePathOrder`

- ✅ Covered: inferred/explicit removal, automatic-order restoration, repeated-position contraction, immutable branch
  preservation, missing/ambiguous owner와 wrapped trace.
- Evidence: `test/unit/actions/encodings/path-order.test.js`.

## `orderCategories`

- Signature: `orderCategories({ target?, channel?, values } | { target?, channel?, by?, direction? })`.
- `channel`: nominal/ordinal Cartesian `"x" | "y"` 또는 Polar `"theta"` (Arc/Point/Line). Temporal/quantitative position과 appearance channel은
  지원하지 않는다(`code: "invalid-option"`, `reason: "channel"`, `candidates: ["x", "y", "theta"]`; color/stroke/shape/strokeDash에는
  message가 scale domain으로 순서를 정하는 `edit<Channel>Scale({ domain: [...] })`를 덧붙인다). 생략하면 target mark의 범주형 position이 하나일 때 그 channel을 쓴다. 둘 이상이면
  (예: 양 축이 범주형인 heatmap) 후보를 나열하며 거부한다. 명시한 `channel`에 범주가 없고 같은 mark의 다른
  position에 있으면 `Unknown categorical position mark target "<id>" on channel "x". Its categories are on y: omit channel or
  pass channel: "y".`로
  거부하며 details의 `candidates`가 그 channel들이다. 한 plot의 member layer들(box와 outlier 등)은 각자 읽는
  dataset이 달라도 같은 order를 공유한다.
- `target`: explicit compatible mark ID. 생략하면 current compatible mark, 아니면 unique compatible mark만
  추론하며 ambiguity는 explicit ID를 요구한다.
- `values`: non-empty unique observed category list. 빠진 observed category는 source first appearance 순서로
  뒤에 붙고, dataset에 없는 값은 state 변경 전에 거부한다. Explicit mode는 `direction`과 함께 쓸 수 없다.
  이 검사는 저자가 목록을 줄 때만 한다. 저장된 목록은 이후 field 재지정이나 data 축소로 일부 값이
  사라져도 무효가 되지 않는다: 지금 없는 값은 건너뛰고, 다시 나타나면 제자리로 돌아온다.
  목록은 field의 범주를 정렬한다: mark filter(mark 위의 filter든 plot 자신의 summary 아래의 row filter든)가 지금
  숨긴 범주도 plot을 만든 row에 있으면 받아들이고(`unfilteredMarkDataset`), `removeMarkFilter` 뒤에 그 순서로
  돌아온다. 어떤 row에도 없는 값만 `invalid-value`로 거부하며 `candidates`는 filter 전 범주다.
- `by`: `"category" | "count" | "value" | { field, aggregate }`. `"value"`는 `by`를 생략한 것과 같다(plot이 그리는
  measure). Summary `aggregate`는 `"sum" | "mean" | "median" | "min" | "max"`이며 모든 source row의 summary field가
  finite number여야 한다. `aggregate: "count"`는 field와 무관하게 범주의 row 수이므로 `by: "count"`로 읽는다. 그 밖의
  aggregate는 `reason: "statistic-unsupported"`, `optionPath: "by.aggregate"`, `candidates`(count 포함)로 거부한다.
  Target의 data가 statistical summary(`summary`, `boxSummary`, `density`, `ecdf`)나 mark filter이면 그 upstream의
  observation rows에서 요약한다. 따라서 dot·lollipop·box·violin에도 같은 호출이 통한다.
  Category mode는 하나의 primitive type만 비교하고 number는 numeric, boolean은 `false < true`, string은
  code-point lexical order를 사용한다.
- `values`도 `by`도 없는 요청(`orderCategories()`, `orderCategories({ direction: "descending" })`)은 plot이 각 범주에
  그리는 자기 measure로 정렬한다(`ownMeasure`, `src/actions/categoryOrder/index.js`). Mark filter는 row만 숨기고 field의
  뜻을 바꾸지 않으므로(`compositionChannel`이 `markFilter`를 지나 읽는다) filter가 있어도 결과가 같다. 반대 position(x↔y, theta는
  radius)의 `{ field, aggregate }`가 `sum | mean | median | min | max`이면 그 summary, `aggregate: "count"`와 count
  Arc theta는 `"count"`, weighted Arc theta는 `{ field: <weight>, aggregate: "sum" }`다. Mark가 범주마다 하나의 summary를
  그리지 않으면(모든 row를 그리는 point 등) 기존 문장에 안내를 덧붙여 거부한다: `Category order requires exactly one of
  values or by. Mark "<id>" draws no single summary for each category: pass by: { field: "<f>", aggregate } with sum, mean,
  median, min, max, or by: "category".` Details는 `code: "invalid-option"`, `optionPath: "by"`, `use: "orderCategories"`,
  `candidates`다. `values`와 `by`를 함께 말하면 계속 거부한다. Evidence:
  `test/unit/actions/encodings/category-order-own-measure.test.js`.
- 생략한 `by`로 만든 순서는 plot이 그리는 것을 따른다. Layer와 channel마다 `materializationConfigs.measureOrders`에
  `{ measure: true }`를 기록하고(명시 순서·`removeCategoryOrder`·`removeMark`가 지운다), plot을 다시 만드는 편집
  (`editPlot({ aggregate })`, `editEndpointPlot({ summary })`, 값 field 변경)은 같은 `direction`으로 새 measure의 순서를 다시
  요청한다. 새 plot이 범주마다 하나의 summary를 그리지 않으면 저장된 순서를 유지한다. `by`를 명시한 순서는 그 통계를
  유지한다. Evidence: `test/unit/actions/charts/plot-edits-keep-decisions.test.js`.
- `direction`: computed mode의 `"ascending" | "descending"`, 기본값은 ascending이다. Count/summary/category
  tie는 source first appearance 순서를 유지한다.
- Effect: normalized intent를 `semanticSpec.layers[target].encoding[channel].categoryOrder`에 저장한다. Source
  theta에서도 weighted Arc의 각 category weight와 기존 color/shape/dash 배정을 보존하며 path vertex·drawing order는 바꾸지 않는다.
  Source row와 semantic scale domain은 바꾸지 않고 resolved scale domain, 모든 compatible scale consumer의 mark
  geometry, connected axis와 selection item order를 한 action에서 rematerialize한다.
- Order source: mark가 관측치의 파생 뷰(final-item filter, chart facade가 소유한 범주별 summary)를 표시할 때,
  관측 열을 기준으로 한 `{ field, aggregate }`와 `"count"`는 그 열(관측치)을 아직 담고 있는 가장 가까운 입력을
  읽는다. 표시 중인 데이터에 있는 열(예: facade의 출력 집계 열)을 지정하면 표시 행을 정렬한다. 결과는 mark가
  현재 보여 주는 범주로만 투영한다. 직접 만든 summary의 행 수(`"count"`)는 기존처럼 해당 표의 행을 센다.
  이 규칙은 endpoint facade 전체(dot, lollipop, dumbbell)와 `filterMarks`가 걸린 mark에 똑같이 적용된다.
  Evidence: `test/unit/actions/charts/switch-category-mark.test.js`,
  `test/unit/actions/charts/authored-state-through-rebuilds.test.js`.
- Scale authority: explicit domain은 scale이 담는 범주를, category order는 그 순서를 정한다. 둘은 서로를
  막지 않는다. Explicit domain이 있는 scale에 order를 주면 domain의 범주를 그 규칙으로 정렬한다.
  반대로 order가 있는 scale에 `editScale({ domain: [...] })`로 목록을 주면, 목록이 스스로 순서를 말하므로
  기존 order assignment를 교체(제거)한다. Evidence: `test/unit/actions/charts/earlier-decisions-admit-later-edits.test.js`.
- Shared scales: 같은 dataset/field를 읽는 consumer만 assignment를 공유할 수 있다. Facet shared policy는 base
  resolved order를 모든 셀에 적용하고 independent policy는 각 cell dataset에서 computed intent를 다시 푼다.
- Active final-item filtering은 원 source에서 explicit stored order를 검증하고 현재 visible category로만 투영한다. 필터 해제는 authored order를 복원한다. 새 order 입력은 현재 관측 dataset에 없는 값을 여전히 거부한다.
- Reassignment: 같은 target/channel 호출은 stored intent를 교체한다. Earlier program과 caller-owned arrays 및
  objects는 변경하지 않는다.

### Formal values — `orderCategories`

- Implemented: `orderCategories({ target?: UserId; channel?: "x" | "y" | "theta" } & ({ values: readonly CategoryValue[] } | { by?: "category" | "count" | "value" | { field: FieldName; aggregate: "sum" | "mean" | "median" | "min" | "max" | "count" }; direction?: "ascending" | "descending" }))`; 생략한 `by`와 `"value"`는 plot 자신의 measure다.
- Proposed (NOT IMPLEMENTED): locale/natural collation, comparator callbacks, null placement, temporal ordering,
  appearance-channel ordering and source-row reordering.

### Value coverage — `orderCategories`

- ✅ Covered: complete/partial explicit list, unknown/duplicate values and first-appearance completion.
- ✅ Covered: category/count and sum/mean/min/max in both direction families, stable ties and caller ownership.
- ✅ Covered: x/y/theta, Bar/Point/Arc/Polar Line, current/unique/explicit/ambiguous target, incompatible channel/type and shared consumers.
- ✅ Covered: linked categorical legend order, weighted sector conservation, explicit domain combination and reset.
- ✅ Covered: omitted channel inference, stored list after re-encoding and narrower data.
- ✅ Covered: omitted `values`/`by` (own measure of bar, horizontal bar, aggregate line, pie theta), direction alone, the
  no-single-summary refusal and the both-stated refusal. Evidence:
  `test/unit/actions/encodings/category-order-own-measure.test.js`.
- Evidence for theta: `test/unit/actions/guides/legend-order.test.js`, `test/charts/theta-legend-order/`, `test/contracts/category-legend-order-types.test.js`.
- ✅ Covered: scale domain, mark geometry, axes, selection item order, reassignment, shared/independent facet replay.
- Evidence: `test/unit/grammar/category-order.test.js`,
  `test/unit/actions/encodings/category-order.test.js` and
  `test/gates/ordered-category-bar/`.

## `removeCategoryOrder`

- Signature: `removeCategoryOrder({ target?, channel? })`.
- Target/channel resolution은 `orderCategories`와 같다. 단 removal이므로 target을 recency(current mark)로 고르지
  않는다: assignment가 있는 mark가 하나면 그 mark, 여럿이면 `code: "ambiguous-resource"`와 `candidates`로 거절한다.
  Active category-order assignment가 없으면 chart를 그대로 반환한다(LIFECYCLE.md).
  `channel`을 생략하면 범주형 position이 여럿이어도 assignment가 하나뿐일 때 그 channel을 쓴다.
- Effect: complete `encoding[channel].categoryOrder` assignment를 structural removal하고 automatic observed
  first-appearance domain, mark geometry, connected axis와 selection item order를 다시 materialize한다.
- Earlier program, source row order, semantic scale definition과 guide identity는 유지한다.

### Formal values — `removeCategoryOrder`

- Implemented: `removeCategoryOrder({ target?: UserId; channel: "x" | "y" | "theta" })`.
- Proposed (NOT IMPLEMENTED): generic scale-domain removal alias.

### Value coverage — `removeCategoryOrder`

- ✅ Covered: inferred/explicit removal, automatic-order restoration, immutable branch preservation,
  missing/ambiguous assignment와 wrapped trace.
- Evidence: `test/unit/actions/encodings/category-order.test.js` and
  `test/gates/ordered-category-bar/`.

## `encodeHistogram`

- Signature: `encodeHistogram({ field?, target?, coordinate?, orientation?, maxBins?, binStep?, binBoundaries?, stack?, xScale?, yScale?, weight? })`
- `field`, `target`, `coordinate`: binned position에 전달되는 field와 optional target/coordinate다. 이미 histogram을
  그리는 target에서는 `field`를 생략할 수 있고 그 histogram의 field를 유지한다. 처음 그리는 target에서 생략하면
  `encodeHistogram requires field …` (`code: "invalid-option"`, `optionPath: "field"`)로 거부한다.
- `orientation`: `"vertical" | "horizontal"`, 기본값 `"vertical"`. Vertical은 x를 bin하고 y로 count하며,
  horizontal은 y를 bin하고 x로 count한다. 다른 값은 `invalid-option`(`optionPath: "orientation"`,
  `candidates`)으로 거부한다. 이미 histogram을 그리는 target에서 생략하면 그 방향을 유지한다. 이미 그려진
  histogram에 다른 방향을 말하면 그 histogram을 전치한다: `createHistogram` plot의
  `editPlot({ orientation })`과 같은 전치(같은 plot revision 경로)이며 bin과 count는 같고 scale과 guide는 반대
  축으로 옮겨지며 field, bin mode, `weight`, `stack`, color와 그 scale은 유지된다. `field`를 함께 말해도 생략해도
  같고, 같은 호출의 다른 option(bin mode, `stack`, `weight`, 다른 `field`)은 전치된 histogram에 이어서 적용된다.
  Bar mark와 encoder로 조립한 histogram도 `editPlot({ target, orientation })`으로 같은 결과를 얻는다(조립한
  binned count bar를 histogram plot으로 읽고 encoder가 받은 bin mode/weight/stack을 그대로 다시 말한다).
  측정 field에 준 scale(`xScale`의 domain 등)은 field와 함께 반대 축으로 간다. Bin을 다른 field의 통계로 재는
  조립 bar(`encodeX({ field, bin })` + `encodeY({ field, aggregate })`)도 `editPlot({ target, orientation })`으로
  `createBarPlot({ x: { field, bin }, y })`의 전치와 같게 돌아간다(binned 위치를 category처럼 읽고 bin을 유지). `editPlot`이 없는 Basic
  entry에서는 `incompatible-resource`, `reason: "orientation-turn"`, `optionPath: "orientation"`으로 거부하고
  메시지가 full entry의 `editPlot({ target, orientation })`을 가리킨다. Evidence:
  `test/unit/actions/encodings/histogram-turn.test.js`.
- 다시 말한 histogram은 요청이 말한 것만 바꾼다: 생략한 방향, bin mode(`maxBins`/`binStep`/`binBoundaries`),
  `weight`, `stack`은 그대로 유지한다. 한 bin option을 말하면 다른 두 bin option은 사라진다. 두 개 이상을 함께
  말하면 `encodeHistogram accepts only one of maxBins, binStep, or binBoundaries.`
  (`code: "invalid-option"`, `optionPath`, `candidates`)다. Histogram plot이 소유한 mark이면 plot record도 같은
  revision을 기록해 이후 `editPlot`이 encoding과 같은 histogram을 다시 그린다(`editPlot({ maxBins })`도 같은
  bin-mode 교체 규칙을 따른다). Evidence: `test/unit/actions/encodings/restated-encoders.test.js`.
- `maxBins`: positive integer, 기본값 `10`; binned position의 `bin.maxBins`로 전달된다.
- `binStep`, `binBoundaries`: exact-width/explicit-boundary modes이며 maxBins와 mutually exclusive다.
- `stack`: `"zero" | "normalize" | null`, 기본값 `"zero"`; count position action으로 전달된다.
- `xScale`, `yScale`: optional scale objects이며 orientation과 무관하게 각각 child x/y action에 전달된다.
  Binned position scale은 non-point quantitative, count scale은 zero-supporting type이어야 한다.
- `weight`: optional `StatisticalWeight`이며 binned position provenance에 저장된다. Bin extent, every rendered
  segment mass, stack/group layout, count-scale domain, positive-row selection membership와 semantic value/share
  labels가 같은 weighted count를 사용한다. 다시 말한 호출에서 생략하면 유지되고, `weight: undefined`로
  명시하면 제거된다.
- Effect: binned position action(vertical `encodeX`, horizontal `encodeY`)과 count position action을 원자적으로
  결합해 bin/count semantics와 concrete rects를 만든다. Horizontal 결과는 vertical 결과를 x↔y, width↔height로
  바꾼 것과 같다.
- Coverage: histogram unit/chart tests가 defaults, stack, bin boundaries, scale rules와 trace hierarchy를 검증한다.

### Formal values — `encodeHistogram`

- Implemented: `encodeHistogram({ field: FieldName; target?: UserId; coordinate?: UserId; orientation?: "vertical" | "horizontal"; maxBins?: PositiveInteger; binStep?: PositiveFinite; binBoundaries?: readonly [Finite, Finite, ...Finite[]]; stack?: "zero" | "normalize" | null; xScale?: NonPointQuantitativePositionScale; yScale?: NonPointZeroSupportingPositionScale; weight?: StatisticalWeight })`; 세 bin option은 mutually exclusive다.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeHistogram`

- `field`, `target`, `coordinate`
  - ✅ Covered: shortest/inferred call, explicit forwarding, missing/invalid child prerequisites.
- `orientation`
  - ✅ Covered: omission→`"vertical"`, `"horizontal"`의 transposed equality(plain/stacked/normalized/grouped/
    weighted/filtered/faceted), 각 channel의 scale option 유지와 invalid value의 typed refusal. Evidence:
    `test/unit/actions/charts/horizontal-histogram.test.js`.
- `maxBins`
  - ✅ Covered: omission→`10`, representative explicit values, invalid through child `encodeX`.
  - ✅ Covered: exact minimum, representative large count, sparse and constant-source bin behavior through shared
    `encodeX` bin validation and histogram geometry tests.
- `stack`
  - ✅ Covered: omission→`"zero"`, explicit `"zero"`, `"normalize"`, `null`, unit domain과 invalid vocabulary.
- `xScale`, `yScale`
  - ✅ Covered: explicit objects, default policies, domain/range precedence.
  - ✅ Covered: explicit independent x/y IDs, default/explicit domain/range precedence and bounded stack policy pairs;
    exhaustive independent-policy products are outside the bounded matrix.
- `binStep`, `binBoundaries`
  - ✅ Covered: zero-anchored exact steps, irregular widths, explicit domain ownership, invalid values,
    exclusivity, concrete rects와 inferred tick/grid rematerialization.
- Reassignment
  - ✅ Covered: full x/y field replacement, stale bin-mode removal, existing stack/color/legend preservation,
    inferred guide refresh, explicit guide-value preservation, atomic failure와 primitive/public parity.
- `weight`
  - ✅ Covered: frequency mass, zero-weight extent/membership, scale and rectangle geometry, facade forwarding,
    omission keeps the weight, `weight: undefined` removes it, invalid fractional/all-zero input and immutable failure.
- Restatement
  - ✅ Covered: omitted field/bins/weight/stack kept, exclusive bin modes, plot record agreement through a later
    `editPlot`. Evidence: `test/unit/actions/encodings/restated-encoders.test.js`.
  - ✅ Covered: 다른 `orientation`의 재진술(field 포함/생략)이 `createHistogram` + `editPlot({ orientation })`과
    같은 bar, 같은 resolved scale을 만드는 것, 되돌리기의 동일성(`maxBins`/`binStep`/`binBoundaries`),
    stack(`"zero"`/`"normalize"`/`null`)·color·weight·guide 유지, 측정 field scale의 축 이동, 전치와 다른
    option의 동시 진술, 조립 histogram의 `editPlot({ target, orientation })`, Basic entry의 typed refusal.
    Evidence: `test/unit/actions/encodings/histogram-turn.test.js`.
- Evidence: `test/unit/actions/encodings/encode-histogram.test.js`와 histogram chart tests.

## `encodeDensity`

- Signature: `encodeDensity({ field, target?, source?, groupBy?, bandwidth?, extent?, steps?, kernel?, normalization?, weight?, as?, densityChannel?, coordinate?, valueScale?, densityScale?, placement? })`
- `groupBy:false` requests ungrouped density and survives JSON serialization.
- `field`, `source`, `bandwidth`, `extent`, `steps`, `as`: `createDensityData`와 같은 계약이며
  derived ID는 `${target}DensityData`로 namespace된다.
- `kernel`: `"gaussian" | "epanechnikov" | "uniform" | "triangular"`; 생략 시 Gaussian이다.
- `normalization`: `"unit" | "count"`; 생략 시 unit이며 count는 group-local sample count로 magnitude를
  조정한다.
- `weight`: optional `StatisticalWeight`; `createDensityData`의 weighted KDE 계약을 그대로 전달한다.
- `target`: area mark ID. 생략하면 current 또는 유일한 eligible area를 추론한다.
- `densityChannel`: `"x" | "y"`. Baseline default는 `"y"`이고 y이면 value→x/density→y,
  x이면 반대로 연결한다. Category placement default는 `"x"`이고 category→x/value→y violin을 만든다.
- `coordinate`: optional compatible coordinate ID.
- `valueScale`: position scale object, 기본 `{ nice: false, zero: false }`.
- `densityScale`: position scale object, 기본 `{ nice: true, zero: true }`; baseline을 그리기 위해 domain이
  zero를 포함해야 한다.
- `placement`: 생략 또는 `{ type: "baseline" }`은 기존 baseline이다. Category branch는
  `{ type: "category", side?, width?, split?, series?, scale? }`를 받는다. `side` default는 `"both"`,
  `width` default는 `{ band: 0.8, resolve: "shared" }`다. Split은 exactly two value를 left/right 또는
  top/bottom half로 배치하며 `side`와 mutually exclusive다. `series: { field }`는 category·split과 다른 field로
  (category, series[, split])마다 독립 profile을 계산하고 output row에 series 값을 남긴다; 값 수 제한은 없으며
  missing series row는 생략한다. Series를 band 안에 나란히 놓는 것은 같은 field의 `encodeXOffset`/`encodeYOffset`이
  소유한다(offset이 없으면 series profile은 category 중심에 겹친다). Independent width resolve는
  (category, series[, split]) 단위로 최대값을 찾는다. Category branch에서 `densityScale`은
  category scale과 의미가 겹치므로 거부한다.
- Effect: density data 생성, layer data rebinding, x/y encoding, optional group encoding, baseline-closed 또는
  category-centered full/half closed area path materialization을 하나의 hierarchy로 수행한다.
- 이미 density를 그리는 area에 다시 말하면 wrapped `editDensity`로 그 density를 revise한다: 요청이 말한 option만
  바뀌고 나머지는 유지되며, density plot의 record도 같이 갱신된다. `editDensity`가 받지 않는 생성 전용 option
  (`as`, `coordinate`, `densityScale`)은 `Density area target "<id>" already draws a density; <options> can only be
  set when it is created. …` (`code: "invalid-option"`, `optionPath`, `candidates`: 다시 말할 수 있는 option)로
  거부한다.
- Limits: `steps <= 10,000`, 전체 non-empty profile output `<= 10,000` rows,
  `validRows * steps <= 10,000,000` work units다.
- Coverage: density data/mark/chart/guide tests가 두 orientation, grouped/ungrouped, explicit/auto
  density options와 rematerialization을 검증한다. 여러 steps×bandwidth pair는 부분적이다.

### Formal values — `encodeDensity`

- Implemented: `encodeDensity({ field: FieldName; target?: UserId; source?: UserId; groupBy?: FieldName | false; bandwidth?: "auto" | PositiveFinite; extent?: "auto" | OrderedFinitePair; steps?: IntegerAtLeast2; kernel?: DensityKernel; normalization?: DensityNormalization; weight?: StatisticalWeight; as?: readonly [FieldName, FieldName]; densityChannel?: "x" | "y"; coordinate?: UserId; valueScale?: PositionScale; densityScale?: PositionScale; placement?: DensityPlacement })`
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeDensity`

- `field`, `target`, `source`, `groupBy`
  - ✅ Covered: inferred/explicit target/source, grouped/ungrouped, ambiguity와 conflicting pre-encodings.
- `bandwidth`, `extent`, `steps`, `as`
  - ✅ Covered: forwarding of auto/default and representative explicit values, invalid input atomicity.
  - ✅ Covered: executable delegation trace invokes `createDensityData`, whose numeric boundaries own validation;
    aggregate tests cover forwarding, output identity and atomic failure.
- `densityChannel`
  - ✅ Covered: baseline omission→`"y"`, category omission→`"x"`, explicit x/y, unknown value rejection.
- `coordinate`
  - ✅ Covered: omitted/inferred and explicit compatible Cartesian coordinate.
- `valueScale`, `densityScale`
  - ✅ Covered: defaults, explicit IDs/domain/range, baseline zero requirement.
  - ✅ Covered: both orientations cover explicit/reversed mapping and baseline zero-domain preflight; a density domain
    excluding zero is rejected before materialization.
- `kernel`, `normalization`
  - ✅ Covered: closed vocabularies, defaults, forwarding, provenance, formula fixtures와 scale/path parity.
- `weight`
  - ✅ Covered: data-action forwarding, grouped profile geometry and immutable provenance.
- `placement`
  - ✅ Covered: baseline omission compatibility, full/left/right/top/bottom, split inferred/explicit domain,
    shared/independent width, band containment, category scale, invalid side/split/band/densityScale combinations.
  - ✅ Covered: `series` per-(category, series) profiles equal to the profiles of that series' rows alone, offset slots
    and removal (`test/unit/actions/statistics/grouped-distributions.test.js`).
- Evidence: density encoding/data/mark/chart tests.

## `editDensity`

- Signature: `editDensity({ target?, source?, field?, groupBy?, bandwidth?, extent?, steps?, kernel?, normalization?, weight?, densityChannel?, valueScale?, placement? })`.
- `target`: existing density-encoded area layer ID. current 또는 유일한 eligible layer를 추론하며 ambiguity는
  explicit target을 요구한다.
- 최소 한 density option이 필요하다. `source`와 `field`는 input provenance를 replace하고 `groupBy`는 field 또는
  grouping removal을 뜻하는 `false`를 받는다. 생략한 option과 output fields, densityChannel, coordinate,
  coordinate와 position scale IDs는 기존 provenance와 encoding에서 유지한다. `densityChannel`은 x/y role을
  교체하고 `valueScale`은 현재 value-axis scale definition을 patch한다. Baseline density에서
  `densityChannel`을 바꾸면 곡선을 전치한다: value scale definition은 value와 함께 반대 축으로 가고 density
  scale(zero를 포함하는 linear)이 그 자리에 온다. 결과는 처음부터 그 `densityChannel`로 만든 density와 같고
  `createDensityPlot`의 `editPlot({ orientation })`과 같은 곡선·scale이다. `encodeDensity`를 다른
  `densityChannel`로 다시 말해도 같다. `placement`는
  category width/split/scale를 revise하거나 `{ type: "baseline" }`으로 baseline mode를 복원한다.
- `weight` object는 replace, `false`는 remove이며 omission은 현재 weighted/unweighted state를 보존한다.
- `${target}DensityDataRevision${n}` ID로 wrapped `createDensityData`를 호출하고 layer data를 explicit
  `editSemantic` child로 rebind한다. 이전 derived dataset이 더 이상 참조되지 않으면 internal wrapped
  `releaseDerivedData`가 전체 resource를 제거한다.
- Affected positional scales를 공유하는 mark, axes와 grids는 deterministic materialization plan으로
  갱신한다. Earlier programs, source values와 old derived values는 바뀌지 않는다.
- validation, derivation 또는 materialization failure는 original program의 어느 branch도 변경하지 않는다.

### Formal values — `editDensity`

- Implemented: `editDensity({ target?: UserId; source?: UserId; field?: FieldName; groupBy?: FieldName | false; bandwidth?: "auto" | PositiveFinite; extent?: "auto" | OrderedFinitePair; steps?: IntegerAtLeast2; kernel?: DensityKernel; normalization?: DensityNormalization; weight?: StatisticalWeight | false; densityChannel?: "x" | "y"; valueScale?: NonPointQuantitativePositionScaleOptions; placement?: DensityPlacement })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editDensity`

- `target`
  - ✅ Covered: explicit/current/unique inference, missing target와 ambiguous target.
- `bandwidth`, `extent`, `steps`, `kernel`, `normalization`
  - ✅ Covered: representative edits, omitted-value preservation, invalid/empty options와 repeated revisions.
  - ✅ Covered: repeated revisions preserve omitted options and a bounded kernel × normalization formula matrix owns
    equivalence; exhaustive numeric cross-products are intentionally excluded.
- `placement`
  - ✅ Covered: category width/split revision, placement scale edit, baseline↔category replacement, stale encoding/scale
    cleanup, color compatibility rejection와 previous-program immutability.
- `densityChannel`, `valueScale`
  - ✅ Covered: category orientation handoff, stable x/y scale IDs, quantitative definition patch, incompatible
    scale-ID rejection, axes/grid normalization.
  - ✅ Covered: baseline density의 전치(`editDensity`, field를 말하거나 생략한 `encodeDensity`), 처음부터 그
    방향으로 만든 density 및 `createDensityPlot` + `editPlot({ orientation })`과의 동일성, 되돌리기, 저자가 준
    value scale의 축 이동. Evidence: `test/unit/actions/encodings/density-turn.test.js`.
- `source`, `field`, `groupBy`
  - ✅ Covered: source/field replacement, output field and position identity retention, group add/change/removal,
    category-field reconciliation, grouping-color reassignment/removal, legend cleanup and invalid provenance.
- Revision lifecycle
  - ✅ Covered: deterministic IDs, explicit rebind, orphan release, retained shared old dataset, earlier-program
    immutability and shared-scale mark rematerialization.
- `weight`
  - ✅ Covered: replace/preserve/remove semantics and regenerated transform provenance.
- No future edit parameters are currently Planned or Proposed.
- Evidence: `test/unit/actions/encodings/edit-density.test.js`, density-area variant equivalence and PNG tests.

## `encodeHorizon`

- Signature: `encodeHorizon({ target?, source?, x?, y?, groupBy?, bands?, baseline?, extent?, resolve?, missing?, overflow?, palette? } = {})`.
- `target`: area mark ID. 생략하면 current 또는 유일한 eligible area를 추론한다.
- `source`: 원본 dataset ID. 생략하면 target layer data 또는 current data를 사용한다.
- `x`, `y`: field string 또는 `{ field, fieldType?, scale? }`. 생략하면 target이나 같은 source의 유일한 compatible
  encoding을 추론한다. x는 quantitative/temporal, y는 quantitative만 허용한다.
- `groupBy`: optional nominal field or false. Omission/undefined infers the target group; false explicitly opts out.
- `bands`: positive integer `<= 10,000`, 기본 `3`.
- `baseline`: finite number, 기본 `0`.
- `extent`: `"auto"` 또는 positive finite number, 기본 `"auto"`. Shared auto는 전체 group extent 하나를,
  independent auto는 group별 extent를 사용한다.
- `resolve`: `"shared" | "independent"`, 기본 `"shared"`.
- `missing`: `"break" | "error"`, 기본 `"break"`. break는 missing y에서 path segment를 나눈다.
- `overflow`: `"clip" | "error"`, 기본 `"clip"`. Explicit extent를 넘는 amplitude 처리 정책이다.
- `palette`: `{ positive?, negative? }`; 각 값은 Palette이며 기본은 positive `"blues"`, negative `"reds"`다.
- Effect: namespaced immutable derived dataset을 만들고 area layer를 rebind한 뒤 x, folded `[0, 1]` y/y2,
  group과 sign/band color encoding을 명시적으로 작성한다. Concrete result는 ordinary closed path collection이며
  renderer는 Horizon 의미를 알지 않는다. y axis와 legend는 만들지 않고 x axis/grid만 guide-compatible하다.
- 이미 Horizon을 접는 area에 다시 말하면 wrapped `editHorizon`으로 그 transform을 revise한다: 요청이 말한
  option만 바뀌고 나머지(bands, palette …)는 유지되며 Horizon plot의 record도 같이 갱신된다.
  전체 run-by-band generated row 수는 최대 `10,000`이며 signed deviation/fold extent가 finite로
  표현되지 않으면 materialization 전에 `RangeError`다.
- Facet replay: shared y scale이면 parent auto extent를 모든 cell에 고정하고, independent y scale이면 cell마다
  다시 계산한다.
- Shared x guides: 원래 x field의 title을 x position materialization 전에 저장한다. 같은 source x를 공유하는
  Horizon을 추가할 때 namespaced derived field 이름 때문에 title inference가 충돌하지 않는다.
- 명시적으로 추가한 categorical legend는 원본 y field를 title로 쓰고 shared extent의 band를 원본 값
  구간으로 표시한다. 서로 다른 independent extent는 baseline 위/아래 band 순서로 표시해 공통 수치
  구간을 암시하지 않는다. `editHorizon`은 inferred label을 갱신하며 explicit title/labelMap은 유지한다.

### Formal values — `encodeHorizon`

- Implemented: `encodeHorizon({ target?: UserId; source?: UserId; x?: FieldName | { field: FieldName; fieldType?: "quantitative" | "temporal"; temporalUnit?: TemporalInputUnit (temporal only); scale?: PositionScale }; y?: FieldName | { field: FieldName; fieldType?: "quantitative"; scale?: PositionScale }; groupBy?: FieldName | false; bands?: PositiveInteger; baseline?: Finite; extent?: "auto" | PositiveFinite; resolve?: "shared" | "independent"; missing?: "break" | "error"; overflow?: "clip" | "error"; palette?: { positive?: Palette; negative?: Palette } })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeHorizon`

- Inference and fields
  - ✅ Covered: explicit and inferred target/source/x/y/groupBy, temporal x, ambiguity and incompatible target rejection.
- Fold policy
  - ✅ Covered: default/explicit bands, baseline, shared/independent auto extent, explicit extent, missing break/error,
    overflow clip/error, positive/negative palettes and empty all-baseline output.
- Materialization and guides
  - ✅ Covered: closed-path geometry, monotone curve, ordinary Canvas/PNG rendering, x-only axes/grid policy,
    shared-scale rematerialization and primitive/public pixel parity.
- Composition
  - ✅ Covered: facet shared extent freeze and independent per-cell recomputation.
- Evidence: Horizon grammar/data/encoding/materialization unit tests and `test/charts/gapminder-horizon/`.

## `editHorizon`

- Signature: `editHorizon({ target?, source?, x?, y?, groupBy?, bands?, baseline?, extent?, resolve?, missing?, overflow?, palette? })`.
- `target`: existing Horizon-encoded area layer. 생략하면 current 또는 유일한 eligible layer를 추론한다.
- 최소 한 editable option이 필요하다. 생략한 option은 기존 requested transform에서 보존한다.
- `groupBy: false`는 grouping을 제거한다. 다른 option은 `encodeHorizon`과 같은 값 계약을 사용한다.
- `${target}HorizonDataRevision${n}` immutable revision을 만들고 target을 explicit rebind한 뒤 orphaned prior revision을
  제거한다. Scale ID는 유지하며 x field type이 바뀌면 linear/time type을 안전하게 갱신한다.
- Affected shared-scale marks와 compatible guides를 deterministic materialization plan으로 갱신한다. Selection과
  highlight config는 retained target layer에 남고 새 geometry에 재적용된다.
- Derivation 또는 validation failure는 original program과 모든 caller-owned input을 바꾸지 않는다.

### Formal values — `editHorizon`

- Implemented: `editHorizon({ target?: UserId; source?: UserId; x?: HorizonX; y?: HorizonY; groupBy?: FieldName | false; bands?: PositiveInteger; baseline?: Finite; extent?: "auto" | PositiveFinite; resolve?: "shared" | "independent"; missing?: "break" | "error"; overflow?: "clip" | "error"; palette?: HorizonPalette })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editHorizon`

- ✅ Covered: every editable option, empty edit rejection, target inference/ambiguity, repeated revisions and deterministic IDs.
- ✅ Covered: source/field/group replacement, group removal, palette merge, x scale type transition and scale-ID rejection.
- ✅ Covered: orphan cleanup, shared prior dataset retention, prior-program immutability, empty output cleanup, selection/highlight
  persistence and shared-scale consumer rematerialization.
- Evidence: `test/unit/actions/encodings/edit-horizon.test.js`, facet replay tests and stable Horizon chart tests.

## Restated field encoders

`encodeColor`, `encodeStroke`, `encodeSize`, `encodeShape`, `encodeOpacity`, `encodeStrokeWidth`, `encodeStrokeDash`,
`encodeAngle`, `encodeText`, `encodeGroup`을 `field`(group은 `field`/`fields`)도 상수(`value`, text는 `content`)도 없이
다시 말하면, 대상 mark가 그 channel에 이미 encode한 field와 그 `fieldType`/`temporalUnit`/`aggregate`를 유지한 채
요청이 말한 option(palette, scale, format …)만 바꾼다. 예: `encodeColor({ palette: "set2" })`는 같은 field를 다시
칠한다. 그 channel에 field가 없거나 요청이 target 외에 아무것도 말하지 않으면 기존 문장
`<encoder> requires exactly one of …`로 거부하며, 이제 `code: "invalid-option"`, `optionPath: "field"`가 붙는다.
Area plot에 categorical color field를 덧붙이면(`encodeColor`) area가 자기 group이 없을 때 그 color로 series를
나누어(`group.inferredFrom: "color"`), 같은 color로 만든 area plot과 같은 path를 그린다.
Evidence: `test/unit/actions/encodings/restated-encoders.test.js`, `test/unit/actions/guides/legend-for-every-mark.test.js`.

## `encodeColor`

- Full Geo shape/point/line share ordinary and conditional field color and native scale/legend policies; line maps to stroke. Geo point shares ordinary and conditional equal-area `encodeSize`. Exact feature eligibility, join/LOD lifecycle and incompatible policies are owned by [Geographic feature mappings](GEOMETRY.md#feature-color-and-size).

- Tick의 quantitative/temporal color는 row 단위로 기존 scale mapper를 사용해 concrete segment stroke를 칠한다. Quantitative quantize/quantile/threshold와 기존 color gradient/interval/symbols 범례를 재사용한다. Color는 x/y/angle/length/strokeWidth/opacity를 바꾸지 않는다. Tick의 categorical color/aggregate/layout/point-only unknown은 지원하지 않는다.
- Tick color와 field stroke는 동시에 보유할 수 없다. Color가 있으면 encodeStroke(field/value)와 editTickMark.stroke를 거부한다. 반대 방향도 기존 encoding을 먼저 removeEncoding으로 제거한다. Color assignment는 고정 stroke 설정을 지우며 제거 뒤 기본 Tick 색을 사용한다. 공유 pure color-consumer 정책이 action/rematerialization/persistence의 같은 제약을 소유한다.
- 현재/유일 target 추론, partial positional state, missing error/skip, clip, scale/data/theme/Canvas replay, selection/highlight, persistence와 facet 공유 범례를 지원한다. Basic의 Tick/Rug 공개 표면은 추가하지 않는다. Evidence: test/unit/actions/encodings/tick-quantitative-color.test.js 및 설치 consumer.


- An ErrorBand with explicit constant fill rejects color encoding. Use `editErrorBand({ fill: false })`
  to restore field eligibility. The reverse transition requires removing the color encoding first.
- Arc accepts quantitative/temporal continuous color and quantitative discretized color.
  Each derived sector must have exactly one color value; aggregated category sectors reject
  conflicting values. Automatic domains/quantile samples use one value per sector.
  Gradient/interval guides map the same real color scale. Unknown fallback and color aggregate
  remain unsupported for Arc.
- Categorical↔continuous reassignment with an omitted scale ID detaches an incompatible shared
  scale into `${target}-${channel}-${fieldType}` when another consumer remains. Explicit IDs
  preserve strict shared-resource validation. No other consumer is rebound.
- Color reassignment is one guide-layout transaction: overflow recovery must replay the complete encoding/scale/legend change, never the temporary mismatched field/scale state. New scale IDs use the same color-legend family transition and compatible-style preservation rules as an in-place scale type change; only the edited target/channel transitions.
- Evidence: `test/unit/actions/encodings/color-reassignment-legend.test.js` covers heatmap categorical/continuous transitions, layout expansion, explicit/new/shared scale identities, retained legend styling, immutable rejection and saved-program replay.
- An explicit Raincloud facade ID dispatches color to the complete owned population through
  editRaincloudPlot; a named child remains a local mark target. Fixed colors use `{value}`;
  field colors must use the category role.
- Evidence: `test/unit/actions/encodings/compound-color-regressions.test.js`,
  `test/unit/actions/charts/raincloud-owner-operations.test.js`.


- User authorization: the requested Fixed/Variable appearance modes approve constant `value` branches
  on the existing encodeColor/encodeSize APIs, following encodeOpacity/encodeStroke vocabulary.
- Constant color는 mark type과 무관한 한 호출이다: `encodeColor({ value })`는 Bar/Point/Area/Arc/Rect/Text의 fill,
  Line의 stroke를 바꾸고 기존 color field encoding과 그 legend를 대체한다. Line·Area가 categorical color field로만
  series를 나누고 있었으면(`group` encoding 없음) 그 field를 `group`으로 옮긴 뒤 color를 제거한다. 따라서 series
  수와 path는 그대로이고 색만 하나가 된다. 그 밖의 mark(bar, dot, lollipop, box, violin, strip, histogram 등과 series
  offset으로 나란히 놓인 area)가 plot의 color series(plot 기록의 `color`, `groupBy`·`split`으로 말하지 않은 것)로만
  나뉘어 있었으면 그 series도 끝난다: `editPlot({ color: false })` 뒤에 constant를 말한 것과 같은 chart이며, 뒤의
  `switchMark({ to: "pie" })`는 거부할 series가 없다(`releaseEncoding`, `src/actions/encodings/encodedProperty.js`).
  이 종류들에서 `editPlot`의 `groupBy`/`split`은 `color`와 같은 series로 기록되므로 함께 끝난다. 기록이 `groupBy`로
  따로 말한 split(area, density, ECDF)이나 `group` encoding은 별개의 결정이라 남는다. Typed editor(`editPointMark({ fill })` 등)가 encoding이 있는 property에
  constant를 말해도 같은 뜻이다: editor 자신은 `{ reason: "encoded-property", use: "encodeColor" }`(Line은
  `encodeStroke`)로 거부하고, 공통 recovery가 그 encoding과 legend를 놓아 준 뒤 같은 요청을 다시 말한다
  (LIFECYCLE.md의 Later statements decide). Color뿐 아니라 stroke·opacity·shape·strokeWidth·strokeDash·size에 같다:
  `encodeSize` 뒤의 `encodeRadius({ value })`와 conditional size 위의 constant point radius도 size encoding을 대체한다.
  Evidence: `test/unit/actions/encodings/constant-color-series.test.js`,
  `test/unit/actions/encodings/constant-replaces-encoding.test.js`.
- `encodeColor({ value, target? })` assigns one non-empty graphical color string. Exactly one of value/field
  is required; constants reject fieldType, scale, palette, layout, aggregate and temporalUnit. It composes the
  existing wrapped removeEncoding and mark editor, removes only the replaced channel's legend participation,
  and preserves axes, independent grouping/layout and unrelated appearance. Shared scales remain resources.
- Field reassignment explicitly replaces constant fill/stroke, including an ErrorBand fill. Direct mark editors
  retain their conflicts with active field mappings. Source-owned text still rejects field color.
- Full and Basic share the implementation; Basic records the nested removal as built-in for persistence.
  A fixed-to-field transition recreates a detached scale through removeScale/createScale under the
  same ID when needed, carrying forward resolved omitted defaults and accepting new ranges/palettes.
  A scale with live references is preserved and keeps normal shared-resource validation.
  Evidence: `test/unit/actions/encodings/fixed-variable-appearance.test.js`.

- Quantitative Area color uses the existing continuous/discretized scale mapper and real legend owner.
  Exactly one finite numeric value is required per existing series (ungrouped means one series);
  it neither infers grouping nor interpolates within a path. Temporal color, aggregate and unknown
  fallback reject atomically. Missing-break subpaths retain their series color. Existing FillPaint
  fallback, stroke, opacity and layout remain independent. Automatic domains/quantile samples use
  one value per group, not one value per path vertex. Full Area creation is supported; Basic has no
  Area authoring surface and is unchanged. createAreaPlot.color stays categorical-only.
  Evidence: `test/unit/actions/encodings/continuous-area-color.test.js`, `test/charts/continuous-area-color/`.
- Signature: `encodeColor({ value, target? } | { field, target?, fieldType?, layout?, aggregate?, scale? })`
- `field`: 필수 field. nominal/ordinal은 categorical color contract에, quantitative/temporal은 point에 사용하며
  aggregate bar는 quantitative field를 지원한다.
- Line의 quantitative/temporal color도 지원한다. Parallel은 row마다 값을 사용하고 Cartesian/Polar는
  기존 series마다 값 하나를 요구한다. Continuous color 자체는 grouping을 만들지 않는다. Gradient 및
  discretized legend를 지원하며 temporal은 sequential만 허용한다. Unknown fallback은 Point 전용이다.
- `target`: point, line, bar, rect, text, arc 또는 area ID; current/unique inference를 지원한다.
- `fieldType`: `"nominal" | "ordinal" | "quantitative" | "temporal"`. 생략하면 aggregate가 있을 때 quantitative,
  없으면 field 값이 정한다(`inferAppearanceFieldType`, `src/actions/encodings/shared.js`): 행마다 item 하나를 그리는
  mark(point, rect, text, tick, geo)에서 모든 값이 수인 field는 quantitative, 그 밖은 nominal이다. Row를 series로 묶는
  mark(bar, line, area, arc, trail)의 color는 그 series를 이름 짓으므로 값과 관계없이 nominal이다. `encodeStroke`와
  size/opacity(문자 field는 받는 곳에서 nominal)도 같은 helper를 쓴다.
  Ordinal은 숫자를 포함한 ordered category를 categorical palette와 first-appearance domain으로 매핑한다.
- `layout`: bar는 `"stack" | "fill" | "group" | "overlay" | "diverging"`, area는 group을 제외하고
  `"center"`를 포함한 다섯 layout을 지원한다. Count histogram default는 stack, non-count binned bar default는 overlay, ordinal aggregate bar default는
  group이다. 단, 기존 group/layout이 없는 aggregate bar의 nominal/ordinal 범주 위치와 새 color가 같은 field이면 기본 overlay로 위치·폭·높이를 보존하고 색만 추가한다. Horizontal bar의 y 범주에도 동일하게 적용한다. 별도 group, 저장한 layout, 명시적 layout은 우선하며 temporal grouping과 histogram은 이 예외를 사용하지 않는다. Area default는 overlay다. Point/line과 continuous color는 layout을 거부한다.
  Evidence: `test/unit/actions/encodings/category-color-bar.test.js`.
- `aggregate`: aggregate bar continuous color에서만 사용한다. Color field가 measure field와 같으면 measure
  aggregate를 상속하고, 다른 field는 compatible aggregate를 명시해야 한다. 집계는 최종 category rect
  grain에서 독립적으로 계산한다.
- Quantitative color/stroke는 `log`(base 기본 10), `sqrt`(부호 보존 제곱근), `symlog`(constant 기본 1)도 지원한다.
  Sqrt는 f(v)=sign(v)*sqrt(abs(v)) 후 domain 양 끝으로 정규화하며 음수·zero-crossing·역방향 domain을 지원한다.
  원래 데이터와 수치 domain을 저장하고 exponent/base/constant를 받지 않으며 midpoint는 sequential 전용이다.
  Position과 동일한 변환을 색상 비율과 gradient 눈금 위치에 적용한다. Temporal은 sequential만 허용한다.
  Log는 같은 부호의 nonzero domain/values, symlog는 양수 constant를 요구한다.
  Transform edit는 mark와 legend를 함께 갱신하고 type 변경은 이전 전용 parameter를 제거한다.
  Evidence: `test/unit/actions/scales/transformed-color.test.js`, `test/unit/actions/scales/square-root-color.test.js`.
- Quantitative sequential nested scale은 `midpoint:number|"auto"`를 지원한다. Omission은 기존 scale policy를 보존하고 auto는 제거한다. 값은 최종 domain 내부에 있어야 하며 공통 mapper를 통해 mark/gradient legend에 적용한다. Temporal encoding은 numeric midpoint를 거부한다. Exact policy: CORE createScale/editScale. Evidence: `test/unit/actions/scales/midpoint.test.js`, `test/charts/color-midpoint/`.
- `scale`: nominal은 ordinal, continuous point/bar/rect color는 internal sequential scale이다. Quantitative point/aggregate bar/rect는
  `quantize | quantile | threshold`도 지원한다. `palette` 또는
  explicit `range` 중 하나를 사용할 수 있다. Palette는
  [`PALETTES.md`](PALETTES.md)의 frozen 68-name vocabulary와 `{ name, count?, extent? }` object를 받는다.
- Continuous color는 default `viridis`, eight interpolation tokens, `clamp`, `reverse`, quantitative/temporal
  point auto domain과 aggregate-bar quantitative auto domain을 지원하며 layout을 거부한다.
  `sequential | quantize | quantile | threshold`는 direct scale vocabulary에도 포함된다.
- Quantize는 auto 또는 explicit pair를 동일 폭으로 나누고, quantile은 auto 또는 explicit sample에서
  동일 개수에 가까운 class를 만들며, threshold는 strictly increasing explicit domain과 정확히 하나 더
  많은 color를 요구한다. Boundary equality는 upper class에 포함되고 interval legend도 같은 경계를 읽는다.
  Finite extent가 요청한 quantize class의 distinct boundary를 표현할 수 없으면 `RangeError`를 내며,
  interval/continuous legend label은 distinct finite sample을 구분할 때까지 precision을 높인다.
- Rect color는 categorical 또는 continuous fill을 final observed cell grain에 적용하며 layout/aggregate를 받지 않는다.
  Missing color나 incomplete position row는 cell과 automatic domain에서 함께 생략한다.
- Effect: color는 field/scale/appearance를 저장하고 Bar/Area의 layout 요청은 wrapped layoutSeries가 소유한다.
  Mode는 layer.layout.mode 한 곳에 저장하며 group→offset→scale→mark/guide 하위 owner를 합성한다.
  Legacy inferred group은 inferredFrom으로 추적하고 explicit group/color는 독립적이다. Center도 같은 owner를 사용한다.
  Bar 시작 endpoint는 0이며 concrete rect, Area는 concrete closed path다.
- Quantitative color의 type-changing nested scale도 CORE editScale의 shared consumer·legend transaction을 사용한다. Aggregate bar와 Rect의 grain은 유지한다. Basic의 구조 변경은 Full로 안내하는 명시 오류이며 다른 type 생성은 새 ID 경로를 사용한다.
- Reassignment: 같은 target의 categorical color field를 교체한다. omitted scale ID는 current color scale을
  재사용하고 explicit new ID는 새 scale을 만든다. Existing compatible legend의 domain, symbols,
  labels와 inferred title을 갱신하며 custom title/layout/style은 보존한다.
- Grouped-bar reassignment는 color semantic을 먼저 교체한 뒤 wrapped directional offset action으로 matching
  inferred group field와 source-first-appearance offset domain을 원자적으로 교체한다. Color scale domain 순서는
  slot 위치를 재정렬하지 않는다. Measure policy, bars와 existing legend를 rematerialize한다. Direct offset field
  mismatch는 오류지만 유효한 layout transition은 layoutSeries로 수행한다. 실패 시 이전 program은 불변이다.
- Line color and stroke-dash assignments may precede complete positions. Field scales resolve immediately, while
  line graphics stay empty until position prerequisites are complete. Compatible encoding orders converge.
- Categorical unknown color가 먼저 있으면 unsupported polar/bin/aggregate position은 첫 partial assignment부터
  coordinate/semantic/trace 변경 전에 거부한다. Direct Cartesian position 순서는 계속 호환된다.
- Categorical Cartesian Line unknown은 explicit nonempty ordinal domain이 필요하다. 원본 rows/keys/order와 vertex를 유지하며
  missing/null/out-of-domain paint만 fallback으로 mapping한다. 다른 raw category는 같은 fallback이라도 합치지 않는다.
  Explicit group은 여전히 strict nominal이며 한 series에 raw color 하나만 허용한다. Aggregate/bin/parallel/polar line은 거부한다.
  Evidence: `test/unit/actions/encodings/categorical-line-unknown.test.js`.
- Coverage: 모든 대표 chart와 legend tests가 mark별 materialization을 검증한다. Five-layout bar matrix,
  five-layout area matrix, normalized/signed domains, primitive/public equivalence와 transition validation을 포함한다.

### Formal values — `encodeColor`

- Implemented: `encodeColor({ value: string; target?: UserId } | { field: FieldName; target?: UserId; fieldType?: "nominal" | "ordinal"; layout?: "stack" | "fill" | "group" | "overlay" | "diverging" | "center" | "wiggle"; scale?: ColorScale } | { field: FieldName; target?: UserId; fieldType: "quantitative" | "temporal"; aggregate?: AggregateOperation; scale?: SequentialColorScale | DiscretizedColorScale })`; `"center"`/`"wiggle"` are area-only, ordinal supports ordered categorical values including finite numbers, rect supports categorical or continuous fill without layout/aggregate, discretized scales support quantitative point/rect/text/Area consumers and quantitative aggregate bars, `unknown` supports row-owned points and explicit-domain categorical Cartesian lines, and mark compatibility narrows the categorical layout set.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeColor`

- `field`, `target`
  - ✅ Covered: point/line/bar/rect/area, inferred/explicit target, missing/invalid nominal values.
- `fieldType`
  - ✅ Covered: nominal, numeric ordinal point/histogram color, quantitative/temporal point color,
    quantitative aggregate-bar color와 invalid alternatives.
- `aggregate`
  - ✅ Covered: matching-field inheritance, explicit alternate-field aggregate, ambiguous omission and invalid operation.
- `layout`
  - ✅ Covered: omission, all seven values, bar/area compatibility, normalized, signed and centered baseline policies,
    group/overlay zero endpoint, positive/mixed/all-negative/zero partitions, incompatible explicit domain,
    aligned/missing/duplicate center topology, no-auto-opacity overlay, invalid transition atomicity와
    center의 wrapped `layoutSeries` ownership.
- `scale.id/type/domain`
  - ✅ Covered: ordinal scale default, nominal/ordinal field types, explicit ID/order, incomplete explicit domain rejection.
- `scale.range/palette`
  - ✅ Covered: explicit color array, all 68 named palettes, `{ name, count?, extent? }`, conflict와 invalid values.
  - ✅ Covered: categorical/continuous-family sampling, cycling, reverse and mark/legend parity.
  - ✅ Covered: quantitative/temporal point color, sequential mapping, eight interpolation tokens,
    reverse/extent/clamp and gradient legend parity.
  - ✅ Covered: aggregate-bar sequential domain, concrete rect fills, gradient legend, reverse rematerialization,
    primitive/public semantic, graphic, Canvas and decoded-pixel parity.
  - ✅ Covered: quantize/quantile/threshold boundaries, upper-boundary equality, explicit colors, reverse,
    invalid threshold definitions, interval legend editing, primitive/public and Canvas parity.
  - ✅ Covered: point color missing/invalid `unknown`, channel-invalid fallback rejection and shared-scale editing.
- Evidence: color, palette, line-series, bar-color, continuous-bar-color, area-color, grouped-bar and Roadmap 2
  continuous-color bar integration tests.

## `encodeStrokeDash`

- Signature: `encodeStrokeDash({ field, target?, fieldType?, scale? } | { value, target? })`
- `field`, `target`, `fieldType`: field mode의 categorical field, optional line/rule ID, `"nominal" | "ordinal"` type다. 생략 기본값은 nominal이다.
- `value`: constant mode의 `"solid" | "dashed" | "dotted" | "dashdot" | DashPattern`이다.
- `scale`: field mode의 ordinal dash scale이다. range는 named style 또는 direct pattern의 array다.
- `scale.unknown`: Cartesian Line/Rule의 유효한 raw 범주가 domain 밖일 때 사용할 named style/direct pattern이다.
  기존 패턴 검증·정규화를 사용하며 `[]`는 solid다. 생략은 strict, 생성의 명시 undefined는 거부한다.
  Auto domain은 기존 raw first-appearance order를 유지하며 fallback은 domain/legend에 추가하지 않는다.
  서로 다른 raw unknown 범주는 같은 fallback이어도 별도 series이며 한 series의 raw appearance 일관성을 유지한다.
  Missing/null/malformed 범주는 거부한다. Parallel/polar/aggregate/bin topology는 거부하며
  위치 전/후 선언·facade/bulk·공유 scale과 editor는 같은 consumer 정책을 쓴다.
- Ordinal field intent는 semantic encoding과 editable snapshot에 보존한다. Auto domain은 기존 raw first-appearance order이며 explicit domain 순서가 우선한다. Field type으로 rows/group/vertices를 자동 정렬하거나 값을 변환하지 않는다.
- Effect: field mode는 line series별 concrete dash와 categorical legend symbol을 rematerialize한다.
  Constant mode는 모든 series에 같은 concrete dash를 적용하며 scale이나 legend를 만들지 않는다.
- Reassignment: `field`와 `value`는 mutually exclusive하며 같은 action이 두 mode를 원자적으로
  교체한다. 같은 field에서 scale ID를 생략하면 기존 binding을 재사용한다. 다른 field로 바꾸며
  ID를 생략하면 default `strokeDash` scale을 사용하고 이전 named scale은 보존한다. Existing legend는
  inferred title/domain/symbol을 갱신하고 custom config는 유지한다. Constant mode 전환은 legend의
  strokeDash component를 제거하고 남은 channel이 없으면 legend 전체를 제거한다.
- Compatibility: 명시적 Line group이 있으면 다른 appearance field를 허용하되 series 안에서 유일해야 한다.
  명시적 group이 없으면 color와 strokeDash의 implicit identity field가 일치해야 한다.
- Field and constant stroke dash may be assigned before either line position; completing positions materializes
  the stored appearance without requiring another appearance call.
- Coverage: named/direct vocabulary, field/constant 전환, field/group reassignment, legend cleanup,
  Canvas rematerialization과 invalid option matrix를 검증한다.

### Formal values — `encodeStrokeDash`

- Implemented: `encodeStrokeDash({ field: FieldName; target?: UserId; fieldType?: "nominal" | "ordinal"; scale?: DashScale } | { value: DashStyle | DashPattern; target?: UserId })`
- `DashStyle = "solid" | "dashed" | "dotted" | "dashdot"`
- `DashPattern = readonly number[]`; empty array는 solid, non-empty array는 even-length,
  non-negative finite values이며 all-zero는 허용하지 않는다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeStrokeDash`

- `field`, `target`, `fieldType`
  - ✅ Covered: nominal/ordinal line and rule series, first-appearance/explicit order, facade/bulk and early/late assignment, inferred/explicit target, invalid mark/type/field, compatible/incompatible
    group/color field, same/different-field reassignment.
- `value`
  - ✅ Covered: four named styles, direct pattern, field↔constant replacement, field/value exclusivity,
    scale/type rejection in constant mode.
- `scale.domain`
  - ✅ Covered: auto and explicit order.
- `scale.range`
  - ✅ Covered: automatic cycling, direct patterns, named styles, resolved numeric recipes, invalid patterns.
- `scale.unknown`
  - ✅ Covered: nominal/ordinal direct/facade/bulk/reused/early/late Line/Rule, raw category identity and rows,
    unseen domain/legend entries, malformed/null/missing/topology rejection, shared edits/removal atomicity,
    revision/highlight/persistence and exact SVG/Canvas plus PDF export.
    Evidence: `test/unit/actions/encodings/stroke-dash-unknown.test.js`, `test/contracts/ordinal-stroke-dash-types.test.js`.
- Named recipes: `solid → []`, `dashed → [6, 4]`, `dotted → [1, 3]`,
  `dashdot → [6, 3, 1, 3]`.
- Evidence: line-series encoding and scale tests; `test/unit/actions/encodings/ordinal-stroke-dash.test.js` and `test/contracts/ordinal-stroke-dash-types.test.js`.

## `encodeSize`

- Full Geo point shares the same ordinary and conditional field and CSS-pixel area mapping. Geographic radiusDeg is incompatible; first switch to radiusPx. See [Geographic feature mappings](GEOMETRY.md#feature-color-and-size).

- Signature: `encodeSize({ value, target? } | { field, target?, fieldType?, scale? })`
- `value`: nonnegative finite graphical area in square pixels, including zero. Exactly one of value/field;
  constants reject fieldType and scale. Native removeEncoding cleans size legend participation, then
  encodeRadius stores sqrt(area/pi) in the existing graphical radius owner. Circle/square/other glyphs
  retain equal area through shape edits, persistence and rematerialization. No new state schema is added.
  Evidence: `test/unit/actions/encodings/fixed-variable-appearance.test.js`.
- `field`: 필수 quantitative 또는 categorical field.
- `target`: optional point ID.
- `fieldType`: 기본 `"quantitative"`; `"nominal"`, `"ordinal"`도 지원한다.
- `scale`: `linear | log | sqrt | pow | quantize | quantile | threshold`
  size-area scale. auto continuous range는 `[24, 196]`이다. `log` base 기본값은 10이고
  `pow`는 positive finite `exponent`가 필수다. discrete range는 최소 두 개의
  nonnegative, nondecreasing area를 명시한다.
- Effect: semantic size를 concrete area로 mapping하고 circle radius=`sqrt(area/pi)`, square side=`sqrt(area)`로
  materialize한다. Field assignment는 기존 constant radius를 명시적으로 교체한다.
- Reassignment: 다시 호출하면 size field와 compatible scale binding을 교체하고 point 및 existing
  size legend를 rematerialize한다. Constant radius는 같은 전환에서 제거한다.
- Coverage: regression scatterplot과 size legend tests가 representative mapping을 검증한다. explicit
  domain/range와 constant-size conflict의 값 matrix는 부분적이다.

- Categorical size: nominal/ordinal field는 ordinal scale을 사용한다. Auto domain은 최초 등장 순서,
  explicit domain은 지정 순서와 primitive identity를 유지한다. Auto area는 category 수에 따라
  `[24,196]`을 균등 분배하며 singleton은 110이다. Explicit nonnegative area list는 cyclic mapping한다.
  Unknown fallback은 nonnegative area이며 reverse는 domain 순서 대신 area assignment만 뒤집는다.
  다른 field-type family의 consumer와 scale을 공유하거나 incompatible scale로 편집할 수 없다.

### Formal values — `encodeSize`

- Implemented: `encodeSize({ value: NonNegativeFinite; target?: UserId } | { field: FieldName; target?: UserId; fieldType?: "quantitative" | "nominal" | "ordinal"; scale?: SizeScaleOptions | CategoricalSizeScaleOptions })`, where `SizeScaleOptions` is the closed discriminated union for quantitative `linear | log | sqrt | pow | quantize | quantile | threshold`; categorical fields use `CategoricalSizeScaleOptions`. Continuous ranges are two areas; quantize/quantile ranges contain at least two areas; threshold range length is domain cut count plus one.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeSize`

- `field`, `target`, `fieldType`
  - ✅ Covered: quantitative point field, inferred/explicit target, invalid type/field.
- `scale.domain/range`
  - ✅ Covered: auto domain/range `[24, 196]`, representative mapping and explicit values through shared scale tests.
  - ✅ Covered: zero area is accepted, negative/non-finite area rejects, and constant quantitative domains use the
    shared scale-domain policy with shape-independent equal-area output.
  - ✅ Covered: transformed-domain interpolation for log/pow/sqrt, quantize endpoints, duplicate-preserving
    quantile cuts, strict threshold cuts, reversed areas with stable interval labels, and invalid family migrations.
- Interaction
  - ✅ Covered: constant radius replacement, shape-independent equal-area materialization, discrete legends, shared
    consumer refresh, and automatic quantile threshold recomputation after a derived-source revision.
- No proposal: explicit `scale.range` remains the single size-area range API.
- Evidence: `test/contracts/size-scale-types.test.js`, point appearance, size legend, shared-scale, and
  regression-guide tests.

## `encodeShape`

- Signature: `encodeShape({ value, target? } | { field, target?, fieldType?, scale? })`
- 사용자 승인(2026-10-25): 고정 모양과 변수 매핑을 같은 action에서 선택한다. `value`와 `field`는 정확히 하나만 허용한다.
- `value`: `PointShape` 이름 또는 polygon. 고정 모양은 `fieldType`/`scale`을 거부한다. 기존 shape encoding과 해당 범례를 해제하고 point config에 저장하여 재구체화한다. 다른 채널과 공유 scale의 다른 소비자는 유지한다.
- `field`, `target`, `fieldType`: nominal field, optional point ID, nominal-only type다.
- `scale`: ordinal shape scale. Shared `PointShape` 14종을 non-repeating automatic range로 사용한다. Explicit range/unknown은 named shape 또는 MARKS.md의 단순 polygon을 받으며 normalization도 보존한다. Explicit range는 category별 shape entry를 제공하며 의도적인 shape 재사용을 허용한다. Domain보다 짧은 range는 오류이고 암묵적 cycling은 하지 않는다.
- Effect: point graphic을 heterogeneous collection으로 바꾸고 각 datum의 concrete primitive type과
  legend symbol을 rematerialize한다.
- Coverage: regression scatterplot과 point/legend tests가 circle/square mapping을 검증한다.

### Formal values — `encodeShape`

- Implemented: `encodeShape({ value: PointShape; target?: UserId } | { field: FieldName; target?: UserId; fieldType?: "nominal"; scale?: { id?: UserId; type?: "ordinal"; domain?: OrdinalDomain; range?: "auto" | readonly PointShape[]; unknown?: PointShape } })`
- Reassignment: 다시 호출하면 shape field와 compatible scale binding을 교체하고 heterogeneous point
  children 및 existing shape legend를 rematerialize한다.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeShape`

- `field`, `target`, `fieldType`
  - ✅ Covered: nominal point field와 invalid alternatives.
- `scale.domain/range`
  - ✅ Covered: fourteen-name automatic and explicit named/polygon range, supported-value validation, explicit repeated assignments, capacity error and heterogeneous output.
  - ✅ Covered: named equal-area and explicit polygon area/radius mark/legend recipes, unknown fallback, and concrete closed paths.
- Evidence: point appearance, mark-schema and regression chart/guide tests. `test/unit/actions/encodings/fixed-shape.test.js` covers fixed/field reassignment, validation, immutability, rematerialization, and inspection.

## `encodeAngle`

- Signature: `encodeAngle({ target?, value } | { target?, field, fieldType? })`.
- `target`: current compatible point/Tick, otherwise the unique compatible mark. Ambiguity requires an explicit ID.
- Exactly one of `value` or `field` is required. Constant values are finite degrees; fields are non-empty names whose
  every source row contains a finite number. `fieldType` defaults to and only accepts `"quantitative"`.
- Degrees are direct graphical values with no scale or legend. 0° points up and positive values rotate clockwise;
  negative and greater-than-360 values retain their literal semantic value and use periodic geometry.
- Reassignment replaces the complete prior datum/field branch. Point and Tick identity, data, positions, appearance,
  selection, and highlight state remain intact.
- Tick endpoints rotate around each x/y anchor while preserving center and length. Non-circular point glyphs store
  rotated concrete path commands with unchanged area; circle rotation is a valid visual no-op.
- `removeEncoding({ target?, channel: "angle" })` removes the assignment and rematerializes the unrotated baseline.
- Filter, facet, Canvas/scale edits, point jitter, and durable highlight replay recompute from stored semantics.
- Renderers read only the resulting line endpoints, circle/rect children, or path commands from `graphicSpec`.

### Formal values — `encodeAngle`

- Implemented: `encodeAngle({ target?: UserId; value: Finite; field?: never; fieldType?: never } | { target?: UserId; field: FieldName; fieldType?: "quantitative"; value?: never })`.
- Proposed (NOT IMPLEMENTED): angle scales/legends, radians, automatic normalization, and rotation for other marks.

### Value coverage — `encodeAngle`

- ✅ Covered: point/Tick inferred and explicit targets, constant/field assignment, reassignment, and removal.
- ✅ Covered: cardinal/intercardinal direction, negative/greater-than-360 periodic geometry, Tick center/length and
  point-area invariance.
- ✅ Covered: incomplete/complete positions, Canvas, filter, facet, jitter, selection/highlight replay, and immutable
  earlier programs.
- ✅ Covered: missing/non-finite fields, invalid field type, exclusive arguments, unsupported/ambiguous targets.
- Evidence: `test/unit/actions/encodings/angle.test.js`, `test/unit/grammar/direction.test.js`,
  `test/unit/grammar/schemas/mark-schema.test.js`, and the Roadmap 5 Phase 4 chart parity suite.

## `encodeOpacity`

- Signature: `encodeOpacity({ value, target? } | { field, target?, fieldType?, scale? })`
- 상수로 전환할 때 target이 소유한 opacity legend만 제거하며 다른 layer의 범례는 보존한다.
- `value`: field와 mutually exclusive인 finite `[0, 1]` number.
- `field`: value와 mutually exclusive인 quantitative point/rule/line/area/bar/rect field. auto linear range는 `[0.2, 1]`이다.
- `target`: optional point, rule, line, area, bar 또는 rect ID. Constant mode는 Arc target(pie·donut)도 받는다:
  명시한 target이나 implicit target이 Arc이면 wrapped `editArcMark({ target, opacity })`로 위임하므로 같은 호출이
  어떤 chart에서도 통한다. Field mode의 Arc는 여전히 지원하지 않는다.
  Evidence: `test/unit/actions/encodings/constant-opacity-any-mark.test.js`.
- Effect: constant는 graphical config, field는 semantic encoding과 linear scale을 저장한다. 같은 target에
  다시 호출하면 constant↔field 또는 field↔field를 structural copy로 교체하고 target mark/legend를 rematerialize한다.
- Line은 final-series grain이며 모든 source row의 field 값이 같아야 한다. Width처럼 implicit grouping을
  만들지 않는다. Constant mode는 fieldType/scale 및 opacity-channel selection과 충돌하고 field/own legend만
  정리한다. Field mode는 constant override를 제거한다. Line은 unknown fallback을 지원하지 않는다.
- Field Line opacity는 scale/Canvas/filter/highlight replay와 sampled opacity legend를 지원한다.
- Area도 기존 series당 하나의 finite quantitative 값을 사용하며 새 그룹이나 평균을 만들지 않는다. Density의 category/split grain도 같은 원칙을 따른다. 상수↔field 교체, 위치 전 field 지정, scale/Canvas/facet/composition/persistence와 sampled legend replay를 지원한다. `editAreaMark({ opacity })`는 field mode와 충돌하며 `encodeOpacity({ value })`로 명시적으로 교체한다. Field 제거 후 기본 opacity는 `0.2`이며 unknown fallback은 지원하지 않는다.
- Evidence: `test/unit/actions/encodings/area-opacity.test.js` covers exact per-series opacity, immutable replacement/rejection, rendering, incomplete positions, and one public call across faceted Area/Line and ordinary Line targets.
- Bar는 ranged item 또는 final aggregate/bin/series cell마다 하나의 field 값을 요구하며 opacity로 새로운 그룹을 만들지 않는다. 값이 다른 cell은 거부한다. 상수↔field 전환 시 `barAppearance.opacity`도 정리하며 `editBarMark({ opacity })`는 field mode와 충돌한다. Position 이전의 field 지정, scale/Canvas/persistence replay와 opacity sample legend를 지원한다.
- Evidence: `test/unit/actions/encodings/bar-opacity.test.js` covers constant/field replacement, aggregate rejection, grouped/ranged/histogram cells, scale/Canvas edits, persistence and legend cleanup.
- Rect는 discrete/ranged cell의 원본 행마다 opacity를 매핑한다. Rect의 field opacity/width와 scalar `editRectMark`는 충돌하며 같은 encoding 함수의 constant mode로 교체한다. Rect opacity unknown fallback은 지원하지 않는다. Scale/Canvas/persistence 및 sampled legend replay를 지원한다.
- Evidence: `test/unit/actions/encodings/rect-appearance.test.js`.
- Coverage: point/rule/regression 및 line-appearance-modes tests가 replacement와 invalid range를 검증한다.

### Formal values — `encodeOpacity`

- Implemented: `encodeOpacity({ value: UnitInterval; target?: UserId } | { field: FieldName; target?: UserId; fieldType?: "quantitative"; scale?: { id?: UserId; type?: "linear"; domain?: ContinuousDomain; range?: "auto" | readonly [UnitInterval, UnitInterval]; nice?: boolean; zero?: boolean; clamp?: boolean; reverse?: boolean; unknown?: UnitInterval } })`
- Planned (NOT IMPLEMENTED): transformed opacity scale types.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeOpacity`

- `value`
  - ✅ Covered: representative value, 0, 1, below/above range와 non-finite rejection.
- `target`
  - ✅ Covered: inferred/explicit point, rule, line and bar, unknown/incompatible target.
- Reassignment
  - ✅ Covered: constant↔constant, field↔field and constant↔field immutable replacement.
- ✅ Covered: auto/explicit descending range, clamp/reverse, continuous sample legend and constant-mode cleanup.
- Evidence: `test/unit/actions/encodings/point-appearance-encodings.test.js`,
  `test/unit/actions/encodings/rule-appearance-encodings.test.js`, continuous legend and regression tests.

## `encodeRadius`

새 코드는 점의 픽셀 반지름에 `encodePointRadius`, 극좌표의 거리 위치에 `encodeR`을 사용한다. 기존 `encodeRadius` 호출과 자식 기록은 유지한다.

- Signature: `encodeRadius({ value, target? })`
- `value`: 필수 non-negative finite number. 0은 보이지 않는 point다. 양수 `r`은 circle radius이며
  모든 point shape에 같은 면적 `πr²`을 적용한다. Square의 한 변 길이는 `sqrt(π) * r`이다.
- `target`: optional point ID.
- Effect: graphical mark config와 concrete size만 바꾸며 semanticSpec에는 기록하지 않는다.
  field-driven `encodeSize`와 동시에 사용할 수 없다. 같은 target에 다시 호출하면 기존 radius를
  교체하고 point를 rematerialize한다.
- Priority: explicit constant radius는 point materializer의 default radius `3`보다 우선한다.
  Default radius는 user-authored constant로 취급하지 않으므로 `encodeSize`와 충돌하지 않는다;
  field-driven size가 default를 대체한다.
- Coverage: scatterplot/point tests가 constant radius, reassignment, rematerialization과 invalid values를 검증한다.
- Polar semantic radial position은 별도 `encodeR`이 소유하며 이 action은 glyph size만 소유한다.

### Formal values — `encodeRadius`

- Implemented: `encodeRadius({ value: NonNegativeFinite; target?: UserId })`
- Proposed (NOT IMPLEMENTED): —; constant value는 radius unit만 유지한다.

### Value coverage — `encodeRadius`

- `value`
  - ✅ Covered: 0, positive representative, negative/non-finite rejection.
- `target`
  - ✅ Covered: inferred/explicit point와 invalid target.
- Interaction
  - ✅ Covered: semanticSpec unchanged, child broadcast, same-action reassignment, explicit-radius/encodeSize
    conflict, default-radius/encodeSize override.
- Constant area is also owned by `encodeSize({ value })`; direct encodeRadius retains its field-size conflict.
- Evidence: `test/unit/actions/encodings/radius-encoding.test.js` and
  `test/contracts/point-default-radius.test.js`.

## `encodeTheta`

- Signature: `encodeTheta({ field?, target?, fieldType?, scale?, coordinate?, aggregate?, weight? })`. `field` is required
  until theta is encoded; afterwards options stated alone keep the encoded field (`encodeX`의 `field` 규칙). Point also accepts `datum` instead of field without aggregate/weight; it uses the same type and scale policies.
- Public angle unit은 degree다. 0°는 12시 방향이고 양의 방향은 clockwise다.
- `fieldType`은 quantitative, temporal, ordinal, nominal을 지원한다. Quantitative는 linear, temporal은 time,
  discrete 값은 point/band scale을 사용한다.
- Auto range는 `[0, 360]`이고 explicit range의 absolute span은 360° 이하이어야 한다.
- 첫 Polar position action은 `polar` coordinate를 생성·저장한다. 같은 layer의 Cartesian x/y와 혼합할 수 없다.
- Theta만 있는 incomplete point는 semantic과 resolved scale을 유지하지만 visible x/y geometry를 만들지 않는다.
- Reassignment는 같은 action과 scale lifecycle을 사용한다.
- Arc marks accept direct quantitative theta: without `aggregate` or `weight`, each positive source row becomes
  one sector and its numeric field value determines its share of the full theta range. Source-row order is
  preserved, zero values are omitted, and negative/non-finite values and an all-zero total are rejected.
  An ordinary quantitative radius encoding can independently set each positive row’s outer radius.
- Arc marks also retain categorical theta modes. A band scale plus `aggregate: "count"` partitions the full theta
  range by category count. `aggregate: "sum"` requires a `weight` field and partitions it by each category's sum
  of non-negative finite weights. Cross-category totals use normalized ratios so a finite sector partition remains
  valid even when the raw grand total overflows; an individual unrepresentable group sum or indistinguishable
  positive angular sector is rejected. Both aggregate modes infer nominal field type when omitted. Categorical
  theta without aggregation remains available with quantitative radius for radial sectors.

### Formal values — `encodeTheta`

- Implemented: `encodeTheta({ field?: FieldName; target?: UserId; fieldType?: FieldType; scale?: ThetaScaleOptions; coordinate?: UserId; aggregate?: "count" | "sum"; weight?: FieldName })`; Point datum alternative follows the shared position datum value/type contract.
- Theta scale type: `"linear" | "time" | "point" | "band"`.
- Range: `"auto" | readonly [Finite, Finite]`, with absolute span `<= 360`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeTheta`

- ✅ Covered: shortest call, quantitative and discrete mappings, explicit/reversed ranges, invalid span and type.
- ✅ Covered: order independence, one-channel incomplete state, Cartesian conflict and immutable failure.
- ✅ Covered: direct quantitative arc partition, row-order/source-grain preservation, zero omission,
  strict invalid/all-zero value rejection, arc count and weighted-sum partition, fractional/repeated categories,
  strict invalid/all-zero weight rejection, extreme normalized totals, circular categorical bands,
  larger-first radial overlay and zero-radius omission.
- Evidence: Polar grammar, encoding, chart, browser and render tests.

## `encodeR`

- Signature: `encodeR({ field?, aggregate?: "count" | "sum", mapping?: "area" | "radius-length" | false, target?, fieldType?: "quantitative", scale?, coordinate? })`
- Point also accepts finite numeric `datum` instead of field, with optional quantitative fieldType and RadiusScaleOptions, without aggregate/mapping.
- Once the radius is encoded, options stated without `field` or `datum` keep the encoded one (`encodeX`의 `field` 규칙).
- Radius is semantic Polar position, distinct from graphical `encodeRadius`/`encodePointRadius` glyph size.
- Auto range is `[0, min(plotWidth, plotHeight) / 2]`. Explicit range values are non-negative logical Canvas
  pixels and must fit current plot bounds.
- Linear/log/pow/sqrt/symlog quantitative scale policies are supported. Canvas edits re-resolve auto ranges and
  reject an explicit range that no longer fits before returning a new program.
- Radius만 있는 incomplete point는 semantic/config를 유지하고 complete theta/radius pair가 생기면 x/y를
  materialize한다.

- Proportional Arc theta can combine with ordinary radius scales. Quantitative theta uses row-level radius;
  categorical count/sum theta uses one consistent raw radius per category or explicit radius count/sum.
  Radius domains use these final sector measures, excluding zero-angle groups. Radius-first aggregates stay
  pending until categorical theta exists. Mapped outer radius must exceed the common inner radius;
  sectors are not silently dropped or renormalized. Value/share labels retain the angular measure.
  Equal-angle measured mappings remain a distinct mode and cannot combine with aggregated theta.
- Measured Arc mode opts in with `mapping:"area"|"radius-length"` and `aggregate:"sum"` plus field, or `aggregate:"count"` without field. Omitted mapping/aggregate on reassignment preserve the existing assignment; ordinary radius does not infer aggregation.
- Measured radius groups by categorical theta, preserves source row membership, and uses one sector per positive category. Zero categories remain in theta/color domains. Empty/all-zero, negative, nonfinite values, category overflow, and conflicting colors within a category are errors.
- Area mapping uses `r=sqrt(r0²+t(R²-r0²))`; radius-length uses `r=r0+t(R-r0)`, where `t=value/U`. Positive thickness lost to numeric precision is an error. Axis/grid labels retain count or sum units through the same mapping.
- Measured scale subset is linear, zero:true, nice:false, reverse:false, optional clamp, domain:auto|[0,U], range:auto|[r0,R]. U must cover every category aggregate; 0<=r0<R. Theta is equal-angle categorical band without padding/aggregate/weight, and Arc padAngle is 0.
- Auto range follows Canvas and innerRadius. Explicit range defines the hole; an explicitly authored Arc innerRadius must agree with r0/R. Ordinary Point/Arc consumers cannot share a measured scale. Compatible measured Arc consumers share its mapping and require one auto innerRadius policy.
- Radius-first assignment stays pending until theta exists, without a fabricated domain or graphic. Pending explicit range still must fit Canvas. Remove measured radius before removing its category theta; this prevents orphaned aggregate guides. Adding a compatible Arc inherits the aggregate; ordinary Point inheritance excludes measured radius.
- Mapping is stored once on the scale as radialMapping. `editScale({radialMapping})` changes all compatible consumers; `encodeR({mapping})` changes the assigned scale through the same lower action. `encodeR({field, mapping:false})` atomically removes the current Arc radius aggregate, clears radialMapping through `editScale`, and rematerializes the existing radial guides as ordinary row-level radial length. It rejects if another measured consumer still shares that scale. Omitting mapping continues to preserve an existing measured assignment.

### Formal values — `encodeR`

- Implemented: `encodeR(RadialEncodingOptions)` — ordinary field/RadiusScaleOptions with optional explicit `mapping:false`, or sum+field/count-without-field and optional inherited RadialMapping/MeasuredRadiusScaleOptions.
- Range: `"auto" | readonly [NonNegativeFinite, NonNegativeFinite]` within the current available radius.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeR`

- ✅ Covered: auto/explicit/reversed range, zero policy, resize, scale edit and out-of-bounds error.
- ✅ Covered: filter, selection, highlight, appearance encodings and order-independent completion.
- Evidence: Polar encoding, selection, chart, browser and render tests. Measured extension: `test/unit/actions/encodings/measured-radius-encoding.test.js`, `test/unit/grammar/measured-radius.test.js`, `test/unit/actions/marks/measured-arc-primitives.test.js`, `test/contracts/measured-radius-types.test.js`.

## `encodePointRadius`

- Signature: `encodePointRadius({ value, target? })`
- Additive public alias for `encodeRadius`. It calls `encodeRadius` as one wrapped child, so trace decomposition and
  all glyph-size validation remain owned by the existing action.
- It never writes the semantic Polar `radius` channel.
- Available in default and Basic entries. Scatter `point.radius` delegates to this wrapped alias. Basic keeps
  encodeRadius as its internal dependency and does not expose removePointRadius or general opacity.

### Formal values — `encodePointRadius`

- Implemented: `encodePointRadius({ value: NonNegativeFinite; target?: UserId })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodePointRadius`

- ✅ Covered: nested action trace, concrete point radius and separation from `encodeR`.
- Evidence: Polar encoding and public chart tests.

## `removePointRadius`

- Signature: `removePointRadius({ target? } = {})`.
- Resolves the current or unique point mark with an explicit constant glyph radius. Ambiguous ownership is an error;
  when no point mark has one, the chart is returned unchanged (LIFECYCLE.md). `removeEncoding({ channel: "radius" })`
  reaches this action when no mark encodes a Polar radius.
- Removes only `materializationConfigs.marks[target].radius`, clears the concrete point collection and
  rematerializes it with the theme default radius. Semantic Polar `encoding.radius` is preserved.
- Field-driven size cannot coexist with the explicit radius and is therefore not changed by this action.

### Formal values — `removePointRadius`

- Implemented: `removePointRadius({ target?: UserId } = {})`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removePointRadius`

- ✅ Covered: inferred/explicit target, missing assignment, theme-default restoration, earlier-program immutability
  and Polar radius isolation.
- Evidence: `test/unit/actions/marks/edit-point-mark.test.js`.

## `encodeBarWidth`

- Signature: `encodeBarWidth({ band?, pixels?, interval?, target? })`
- `band`: `(0, 1]` finite number. Resolved category/offset slot 중 rect가 차지하는 비율이다.
- `pixels`: positive finite logical Canvas pixel width. `band`와 mutually exclusive이며 PNG `pixelRatio`와
  무관하다. 같은 time position scale의 모든 temporal Bar consumer가 explicit pixel width를 쓰면
  center는 auto plot range 전체에 매핑되며 half-slot inset을 적용하지 않는다. 하나라도 implicit/band
  width면 공유 scale의 기존 inferred-slot inset을 유지한다. Explicit numeric scale range는 두 경우
  모두 그대로 보존한다. Width mode 변경은 공유 line/rule/text와 axis guide를 함께 rematerialize한다.
- `interval`: `{ unit: "year"|"quarter"|"month"|"day"|"hour"|"minute"|"second", insetStart?: NonNegativeFinite, insetEnd?: NonNegativeFinite }`. Band/pixels와 mutually exclusive다. Group 없는 aggregate temporal category의 UTC interval start를 해당 달력 구간 끝까지 그린다. Insets는 calendar-start/end 쪽 logical px이며 기본0이다. UTC 경계가 아닌 값, category interval 밖 domain, non-positive inset 결과, grouped/ranged/centered/histogram은 거부한다. 이 width는 data를 bucket/aggregate하지 않으며 source 값은 이미 interval start여야 한다.
- Interval mode는 temporal bar의 center-slot half-band inset을 사용하지 않는다. 같은 position scale의 interval/centered temporal Bar 혼합은 거부한다. Source explicit domain은 모든 끝점을 포함해야 한다. Canvas/scale edits와 persistence replay가 같은 width를 rematerialize한다.
- Complete aggregate/ranged bar는 action 호출 전에도 implicit `{ band: 0.72 }`로 즉시 materialize된다.
  첫 assignment에서 width mode를 생략하면 그 기본값을 config에 저장하고, reassignment에서 생략하면 current
  mode와 value를 유지한다. Group slot spacing은 directional offset action이 소유한다.
- Numeric-center bar는 category slot 없이 `pixels`만 받으며 기본5px다. `encodeBarWidth({})`도 그 기본값을
  보존한다. 숫자 center는 공유된 continuous scale의 그대로인 좌표를 사용하며 half-width inset을 적용하지 않는다.
- `target`: optional Bar ID. 위치가 없는 valid partial Bar도 받는다. 완성된 group layout은 matching offset를
  추가로 요구한다.
- Effect: graphical mark config에 exactly one width mode를 저장하고 rect category position/width를
  rematerialize한다. Band width는 Canvas resize에 반응하고 pixel width는 고정된다. Slot보다 큰 explicit
  pixel width와 overlap은 허용한다.
- 위치가 미완성일 때는 기존 barWidth config만 저장하고 items를 생성하지 않는다. 나중에 category/measure
  또는 ranged pair가 완성되면 저장된 width를 적용한다. 위치 제거는 items를 비우고 width를 보존한다.
- Deferred Box는 전용 `createBoxPlot({ width })` owner를 사용하며, 기존처럼 range가 완성된 뒤에만
  lower `encodeBarWidth`를 받는다. Box의 미완성 measure에 자동 aggregate를 추가하지 않는다.
- 오류: 잘못된 width는 즉시 거부한다. Histogram bin은 category slot width를 지원하지 않으며 width를 먼저
  저장한 뒤 histogram을 완성하는 마지막 position action도 거부한다. 완성된 group layout은 matching
  group/directional offset이 없으면 거부한다. Color는 필수가 아니다.
- Coverage: aggregate/grouped/ranged bar tests가 implicit default, explicit value, invalid range, both orientations와
  resize geometry를 검증한다.

### Formal values — `encodeBarWidth`

- Implemented: mutually exclusive `encodeBarWidth({ band?: number; pixels?: never; target?: UserId } | { band?: never; pixels: PositiveFinite; target?: UserId })`; complete bar implicit default and first-assignment default are both `{ band: 0.72 }`.
- Implemented: additional mutually exclusive interval branch with UTC calendar units and start/end pixel insets.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `encodeBarWidth`

- `band`
  - ✅ Covered: omission→`0.72`, representative `(0,1)`, exact `1`, 0/negative/>1/non-finite rejection.
- `pixels`
  - ✅ Covered: representative fixed width, slot보다 큰 overlap, zero/negative/non-finite rejection와
    `band` mutual exclusion.
  - ✅ Covered: temporal full plot range, 양방향/authoring order/reverse/resize/persistence,
    explicit range override, shared line/rule/text/axis refresh와 mixed band consumer 보존.
    Evidence: `test/unit/actions/scales/temporal-bar-line-sharing.test.js`.
- `target`
  - ✅ Covered: inferred/explicit aggregate/grouped/ranged bar, both ranged orientations와 incomplete prerequisites.
- Reassignment
  - ✅ Covered: explicit mode switching, omitted-mode retention와 immutable concrete rematerialization.
- Resize/order
  - ✅ Covered: band responsive, pixels fixed, width/padding action-order convergence와 2× PNG parity.
- Evidence: grouped-bar width and chart reference tests, `test/unit/actions/encodings/bar-authoring-order.test.js`, `test/unit/actions/encodings/temporal-interval-width.test.js`.

## `encodeText`

- Signature: `encodeText({ target?, field?, value?, content?, normalizeBy?, format? })` with exactly one of `field`, `value`, or `content`.
- `target`: current compatible text mark, otherwise one unique text mark; ambiguity requires an explicit ID.
- `field`: a field present on the text dataset. An empty effective dataset may bind a field retained in its known schema; unknown-schema and absent fields still reject. It preserves the text intent with zero items, and later source revisions validate/format actual values normally. For a source-owned aggregate bar annotation, a matching measure field
  resolves to the final aggregate endpoint rather than an arbitrary source row. A measured Arc's radius field uses its
  final category aggregate. Common fields retain their common-item content. Use semantic `content:"value"` for the
  source statistic before stacking or normalization instead of interpreting a field as cumulative geometry.
- `value`: constant content repeated at every final text anchor.
- `content`: `"category" | "value" | "share"`, requiring an attached Bar or Arc source. Incomplete sources retain the
  intent until their position is complete. Point/Rule/Rect and independent text use explicit field or constant content.
  Category reads an aggregate Bar's category channel, a histogram's semantic bin interval as `start–end`
  (12 significant digits to suppress floating-point boundary noise), or categorical Arc theta; quantitative theta
  require explicit field/constant labels. Ranged Bars have no inferred single value and require explicit content fields.
- Semantic value is the canonical aggregate over each final Bar item's members, histogram segment count, Pie sector
  count/weighted sum/quantitative theta, or Radial Arc radius. It is independent of stack endpoints and normalized heights.
- Share divides these values by the current final-item total. `normalizeBy:"source"` is the default on each share assignment;
  Bar also supports `"category"` for its category or histogram bin. Other content rejects normalizeBy. Source filtering and
  facet-local data change the denominator. Labels may be added to already-created facet child programs; current facet
  templates reject pre-existing text layers. Finite non-negative values and a positive denominator are required; an empty
  final-item set yields empty text. Zero-height bars excluded from final items produce no placeholder labels.
  Scaling by the maximum before summing preserves meaningful shares when the raw sum would overflow.
- `format`: `"auto"`, `.0`–`.12` precision with fixed-decimal `f`, percent `%`, or scientific `e`, or a UTC
  pattern containing `%Y | %m | %d | %b | %H | %M | %S | %L` and literals (`%%` emits `%`). Auto uses deterministic string conversion,
  so share content with auto is a fraction. Percent multiplies by 100, rounds to the specified decimals and appends `%`.
  Numeric formats require finite values and reject percent overflow; UTC formats require a valid date/timestamp.
  Precision is an integer from 0 through 12;
  two-digit zero-padded 00–09 forms remain supported in both runtime and TypeScript. Negative, fractional and >12
  precision tokens are rejected by declarations as well as runtime. Null/undefined/empty content creates no placeholders.
- Reassignment replaces incompatible field/datum/content/normalization branches, preserves previous format when omitted,
  and rematerializes final text. Source encoding/scale/filter changes replay semantic content and reject incompatible source
  meaning or invalid shares without mutating an earlier program. Geometry and source data remain owned by the source mark.

### Formal values — `encodeText`

- Implemented: `encodeText({ target?: UserId; format?: ValueFormat } & ({ field: FieldName } | { value: unknown } | { content: "category" | "value" } | { content: "share"; normalizeBy?: "source" | "category" }))`; branches are mutually exclusive. `ValueFormat` is `"auto" | NumericFormatString | UtcFormatString`; numeric precision is 0–12 and suffix is `f | % | e`. Existing grouped quantitative forms are `","` and `,.<precision>f`; UTC weekday uses `%a`. Grouped percent/scientific remain unsupported.
- Proposed (NOT IMPLEMENTED): locale-aware text formatting tokens.

### Value coverage — `encodeText`

- ✅ Covered: field/value/content exclusivity and reassignment, every percent precision, missing/invalid inputs,
  source value/category/share, both Bar orientations, histogram bins, Pie/quantitative/radial Arc, canonical aggregates,
  normalization scope, finite/negative/zero/overflow cases, source completion and filter/scale/Canvas replay.
- Evidence: `test/unit/actions/marks/text-mark.test.js`, `test/unit/actions/marks/text-content.test.js`,
  `test/unit/grammar/mark-label-content.test.js`, `test/contracts/mark-label-content.test.js`, installed consumer type/runtime probes.

## Area endpoint와 range의 공통 계약

- Implemented: Area의 encodeX/Y/X2/Y2는 quantitative field 또는 finite datum 중 하나를 받는다. Primary datum은 aggregate/bin/stack/temporalUnit과 함께 쓸 수 없다. 독립 위치는 field이며 두 datum endpoint는 오류다.
- encodeXRange/encodeYRange의 lower/upper는 field string 또는 `{datum:number}`다. 최소 하나는 field. 최종 두 endpoint와 scale로 preflight한 뒤 companion semantics와 wrapped primary/secondary를 기록한다. 이전 endpoint의 log-zero 같은 중간 충돌은 최종 유효 range를 막지 않는다.
- 자동 domain에 두 endpoint를 포함한다. Explicit domain/clamp/reverse는 기존 정책이며 primary datum의 axis title은 측정 field인 secondary를 따른다.
- missing:error는 strict, break는 null/undefined 측정 endpoint만 제외하며 유효 연속점 2개 이상의 closed segment를 만든다. 독립 위치/그룹/NaN/Infinity는 오류다. 각 segment 선택 항목은 그 segment의 원본 행만 참조한다.
- Evidence: test/unit/actions/encodings/area-endpoints.test.js. 두 방향, field↔datum, 최종 log range, 가짜 field 없음, 결측 segmentation/selection, resize와 immutable rejection.

## `layoutSeries`

- Implemented: `layoutSeries({target?,mode}): ChartProgram`. Assignment, full and Basic; Basic supports Bar only
  and excludes center/wiggle from its type. Target uses current/unique eligible Bar or Area. Mode is required.
- Modes: group/stack/fill/overlay/diverging/center/wiggle. Aggregate/histogram Bar supports all except center/wiggle;
  ranged Bar supports overlay and group (each interval in its category sub-band, as a grouped box body stands).
  Raw Area supports all except group, with center vertical only.
  Two-field ribbons only overlay. Density delegates to its existing statistical grain/orientation limits.
  Horizon, Line, Point, Arc, Rect and Rule use their own layout owners and reject this action.
- Canonical state: `layer.layout.mode`. Identity: `encoding.group` field/fields, in stable first-source appearance.
  Color is appearance and does not reorder the series. Bar color retains its per-aggregate-cell categorical or
  quantitative grain; Area color is constant within a series. Tuple keys never add derived source fields.
- Stack/fill/center/wiggle require finite nonnegative values. Diverging accumulates signs separately from zero.
  Fill total zero has zero thickness and domain [0,1]. Center spans ±total/2. Numeric overflow/precision failures
  reject the entire action. Raw Area requires an aligned unique group×position grid and one zero datum endpoint;
  an incomplete simple vertical range can obtain its y2=0 through encodeY2. Missing rows are never synthesized.
- Wiggle is vertical raw/density Area only, with increasing quantitative or temporal independent positions and no
  explicit pathOrder. Each connected run starts at baseline 0. For sample j, Δv_i=v_i,j−v_i,j−1 and
  c_i=Σ(k<i)Δv_k+Δv_i/2; Δbaseline=−Σ(v_i,j·c_i)/Σv_i,j minimizes current-thickness-weighted squared
  layer-center movement. An all-zero column retains the previous baseline; a shared missing break resets the next
  run to 0. Input series order and thickness are preserved. Explicit domains must contain every resolved bound.
  Sample and total cell counts are each bounded by 10,000; finite overflow or unrepresentable positive thickness rejects.
- Reassignment recomputes scales, geometry, guides and selection. Overlay clears accumulation. Group creates the
  category-axis offset through its existing owner; leaving group removes active offsets and padding. Only an
  automatically generated, unreferenced offset scale is removed; explicit or shared scales are retained.
- Legacy color.layout, measure.stack and Bar offsets delegate to this owner. Zero/normalize/null/center map to
  stack/fill/overlay/center. The last explicit request wins; omitted color.layout preserves a stored mode.
  Related edits normalize legacy stack/color.layout leaves instead of keeping duplicate policies.
- Initial legacy color still supplies the usual group/stack default. Inferred group stores only
  `inferredFrom:color|offset`; each adapter may revise its own inferred identity. Explicit encodeGroup clears the
  marker. An offset conflicting with an explicit group rejects; independent color remains valid at its cell grain.
- Removing color preserves group/layout. Removing a group required by active accumulation/grouping rejects;
  first assign overlay. Incomplete lower encodings remain empty rather than silently recreating endpoints.
- The Area facade reuses this final layout/domain plan before creating children and initializes the same
  canonical mode before its position assignments. Direct layoutSeries still requires complete positions;
  same-policy Area consumers retain the existing shared-scale rules.
- Effects are explicit wrapped semantic/scale/offset/mark/guide owners. Renderers still consume only graphics.
  Every invalid target, mode, grain, shared-scale constraint or downstream guide/selection preflight is immutable.

### Formal values — `layoutSeries`

- Implemented: `SeriesLayoutOptions = {target?:string; mode:ColorLayout}`.
- Basic: `BasicSeriesLayoutOptions` excludes center/wiggle; no encodeLayout alias.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `layoutSeries`

- ✅ Covered: complete mode math and group/stack/group transitions, raw shared breaks, tuple/color independence,
  legacy adapters, automatic/user offset ownership, invalid topology and immutable failures, Basic boundary.
- Evidence: `test/unit/actions/encodings/series-layout.test.js`, `test/unit/actions/encodings/bar-authoring-order.test.js`,
  `test/charts/area-layout/`, `test/charts/streamgraph/`, `test/unit/wiggle-area.test.js`,
  `test/unit/grammar/stream-baseline.test.js`, `test/contracts/area-endpoint-types.test.js`.

Parallel reencoding은 field identity로 axis component recipe와 explicit title을 보존하며 removed field를 정리한다. 전체/선택 생성 범위와 cleanup은 [Parallel field-axis contract](AXES.md#shared-parallel-field-axis-contract)를 따른다.

### 범주형 Area 독립 위치

- Ordinary Area의 독립 x 또는 y는 nominal/ordinal을 지원하며 point/band scale domain 순서로 경로를 정렬한다. 명시적 pathOrder는 domain 정렬보다 우선한다.
- createAreaPlot은 같은 독립 위치를 허용한다. 정량 endpoint, layoutSeries 정렬 그리드 및 missing 정책은 유지하며 누락 범주를 합성하지 않는다.
- Evidence: `test/unit/actions/encodings/categorical-areas.test.js`.

- Row-backed Text의 encodeColor는 nominal/ordinal 및 quantitative/temporal 색상을 지원한다. aggregate/layout/unknown fallback은 지원하지 않으며 고정 fill과 충돌한다. source-owned label은 MARKS의 inheritColor 계약을 따른다.

## `encodeDx`

- Signature: `encodeDx({target?:UserId} & ({field:FieldName;value?:never}|{value:Finite;field?:never}))`. Assign signed logical-pixel horizontal offsets to independent Text. No scale, fieldType option or numeric string coercion.
- Resolve explicit/current/unique eligible independent Text through the shared selector. Reject source-owned labels and other marks before writes. Incomplete independent Text retains intent until x/y/text are complete.
- Canonical storage: `layer.encoding.dx = {field,fieldType:'quantitative'} | {datum:number}`. Reassignment cleans the prior branch. No domain, scale, axis or legend is created.
- Encoding overrides the corresponding constant mark dx; dy is preserved. Editing dormant constant style does not replace the encoding. `removeEncoding({channel:'dx'})` restores the stored constant.
- Fields among x/y/text/color/dx/dy establish row grain; otherwise existing constant text uses one item even with empty data. A field-bound offset on empty raw data requires a known numeric schema field and creates zero glyphs.
- Apply existing `missing:'error'|'skip'` to the same complete eligible row set. Skip retains every raw row while omitting missing items; all remaining offsets must be finite numbers. Invalid unions, missing fields, numeric strings, NaN and Infinity reject atomically.
- Existing `encodeChannels({target,channels:{dx:{field|value},dy:{field|value}}})` batches both channels atomically. Its required target and nested channels shape remain unchanged. Canonical channel order applies dx,dy after text.
- Canvas, position scale, data revision, derived-data edits, bindMarkData, facet children and persistence use the same Text materializer and row order. Renderers receive resolved graphic positions only.
- Full only. Basic retains its existing Text-family exclusion. Categorical xOffset/yOffset and Text selection/highlight support are unchanged.

### Formal values — `encodeDx`

- Implemented: the closed field/value union above; finite negative, zero and positive logical pixels. Stored fieldType is quantitative; scales and other stored shapes are rejected.

- Proposed (NOT IMPLEMENTED): scaled offsets, source-owned label bindings and Basic Text authoring.

### Value coverage — `encodeDx`

- ✅ Covered: signed logical-pixel assignment, immutable validation and public replay consumers.
- Evidence: `test/unit/actions/encodings/text-offsets.test.js`, `test/contracts/text-offset-types.test.js`, actual installed-package runtime/types consumers. Signed values, raw rows/order, branch cleanup, removal/style fallback, empty/constant grain, skip/error, atomicity, ambiguity/source exclusion, facet/data/Canvas/scale replay, malformed persistence, primitive SVG/decoded PNG/PDF.

## `encodeDy`

- Same signature, targeting, lifecycle, storage, missing, grain, consumer and error contract as encodeDx. Owner is `encoding.dy`; positive logical pixels move down. Overrides constant mark dy and preserves dx. Removal restores constant dy.

### Formal values — `encodeDy`

- Implemented: `encodeDy({target?:UserId} & ({field:FieldName;value?:never}|{value:Finite;field?:never}))`; independent Text, unscaled logical pixels.

- Proposed (NOT IMPLEMENTED): scaled offsets, source-owned label bindings and Basic Text authoring.

### Value coverage — `encodeDy`

- ✅ Covered: signed logical-pixel assignment, immutable validation and public replay consumers.
- The shared capability tests/types/package consumers cover signed vertical offsets, separate and atomic assignment, branch cleanup and rematerialization.
- Evidence: `test/unit/actions/encodings/text-offsets.test.js`, `test/contracts/text-offset-types.test.js` and installed-package consumers.
