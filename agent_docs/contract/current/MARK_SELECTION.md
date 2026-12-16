# Mark selection action contracts

Current direct-action contracts for cross-mark selection and highlighting. Shared notation and
lifecycle rules live in [`../README.md`](../README.md).

## Source-row inspection and highlight revision

- 승인 근거: 2026-10-26 사용자가 `docs/mark-highlighting.md`의 공개 확장 계약에
  “이 API 확장으로 진행”이라고 명시적으로 승인했다.
- `MarkSelector`는 기존 조건 대신 `{ rows: { data, indices }, grain? }`를 받는다.
  indices는 해당 named dataset의 zero-based materialized row 위치다. 중복 값도
  서로 다른 관측치로 취급한다. 최종 마크의 contributing row 중 하나가 일치하면
  item 전체를 선택한다. 잘못된 index와 확인할 수 없는 lineage는 거부한다.
- `highlightMarks`의 explicit `id` 재사용은 같은 target의 selector와 appearance를
  원자적으로 갱신한다. 다른 target이 소유한 ID는 거부한다. ID 생략 동작은 유지한다.
- 복합 plot target은 owned component들로 확장된다. root에서 선택한 관측치의
  provenance를 child에 전달하고, 저장된 `groupSelection`으로 그룹 제거를 추적한다.
  component selection의 `sourceSelection`은 root의 현재 조건을 참조하여 데이터·역할 변경 후 다시 평가한다.
  저장 복원은 owner/child 관계와 row dataset/index를 검증한다. Root 또는 component
  selection을 참조하는 label이 있으면 전체 selection 삭제를 거부한다.
  독립 overlay/statistical additions는 확장하지 않는다. concrete child target은
  해당 component 범위다. 지원하지 않는 component 전용 style은 전파하지 않는다.
- text item은 color/fill, opacity, fontSize, offset을 지원하고 같은 rematerialization
  baseline lifecycle을 사용한다. 다른 마크는 fontSize를 거부한다.
- `ggaction/inspection.getMarkItems(program, { target, grain? })`는 final-item 값,
  backend-neutral geometry/bounds, dataset-row references를 반환한다. raw graphic ID는
  노출하지 않는다. immutable snapshot별 weak cache를 사용한다.
- Mark filter materialization은 선택된 source row index를 `materializationConfigs.rowProvenance`
  에 저장하여 snapshot 복원 후 동일 값의 서로 다른 행을 혼동하지 않는다. Derived dataset을
  해제할 때 이 cache도 해제하며, 복원 시 source index 범위·순서·행 값을 검증한다.
- 검증: `test/unit/actions/selection/row-highlighting.test.js`, 기존 mark selection
  suite, package-boundary contract tests.

## Capability: `mark-item-selection-grammar`

`filterMarks`, `selectMarks`, and `highlightMarks` share the following current selector algebra and final-item grain.

```typescript
type MarkSelector =
  & { grain?: "item" | "stack" }
  & (
    | { field: FieldName; channel?: never; property?: never }
    | { channel: Channel; field?: never; property?: never }
    | { property: GraphicProperty; field?: never; channel?: never }
  )
  & (
    | { op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte"; value: unknown }
    | { op: "oneOf"; values: readonly unknown[] }
    | ({ op: "range" } & FilterRange)
    | {
        op: "min" | "max";
        count?: PositiveInteger;
        groupBy?: FieldName | readonly FieldName[];
        ties?: "first" | "all";
      }
  );
```

- `field`, `channel`, `property` 중 정확히 하나를 사용한다. `field`는 member data에서 item 전체에 unique한
  값, `channel`은 scale 적용 전 resolved semantic encoding 값, `property`는 final `graphicSpec`의 concrete
  scalar 값만 읽는다. 값 비교는 strict하며 coercion하지 않는다. Rect도 공통 channel resolver를 사용하여
  temporal field/datum과 color/stroke를 epoch milliseconds로 정규화하며 field 값은 원본을 유지한다.
  근거: `test/unit/actions/marks/rect-span.test.js`.
- `range`는 `min` 또는 `max`를 하나 이상 받는다. 두 endpoint는 같은 type의 finite number 또는 string이어야 한다.
  기본은 양끝 포함이다. `inclusive`로 양끝을 한 번에 지정하거나 `minInclusive`/`maxInclusive`로 각 끝을 지정한다.
  두 표기를 함께 쓰거나 없는 endpoint의 flag를 주면 거부한다. 한쪽 경계만 있으면 반대쪽은 제한하지 않는다.
  Ordered comparison은 타입을 변환하지 않으며 missing/nonfinite/incompatible item은 제외한다.
  기존 양끝+inclusive selector의 저장 형태는 유지하고, 새로운 표기는 normalized endpoint flags만 저장한다.
  Data filter와 final-item selector는 같은 ordered-range 계산 owner를 사용한다. Date는 기존 channel의 epoch ms로 비교한다.
- `min | max`의 `count` 기본값은 `1`, `ties` 기본값은 `"first"`다. `"first"`는 stable source order로
  정확히 count개를 고르고 `"all"`은 boundary tie를 모두 포함할 수 있다. `groupBy`는 extrema에만 유효하다.
- `grain` 기본값은 `"item"`이다. Item grain은 point symbol, final bar segment/rectangle, observed rect cell, line/area series path,
  arc sector, rule line, Tick glyph이다. Bar의 `grain: "stack"`은 stack/fill/diverging layout에서 같은 bin/category의 모든 segment를
  한 item으로 묶는다. Group/overlay/ranged bar와 non-bar mark는 stack grain을 거부한다.
- Bar semantic geometry는 start endpoint `x`/`y`와 end endpoint `x2`/`y2`를 사용한다. Concrete rect는
  property `x`/`y`(top-left), `width`/`height`를 사용한다. 예를 들어 vertical zero-based stack의 전체 높이는
  `channel: "y2"`, concrete pixel 높이는 `property: "height"`로 선택한다.
- Mark owner clipping changes visible bounds only. Selection properties retain the original concrete item geometry,
  including multi-segment stack unions and fully invisible items. Existing nested Canvas viewport behavior is preserved.
  Evidence: `test/unit/actions/marks/plot-clipping.test.js`.
- Stable key는 semantic item identity에서 만들며 collection child order를 selector identity로 사용하지 않는다.
  Multi-row path의 field/channel은 series grain에서 값이 하나로 unique할 때만 selectable하다.
  Explicit tuple group의 각 field를 선택할 수 있으며 Line/Area의 stroke와 Line의
  strokeWidth/opacity channel도 series grain이다.
  해당 channel selection이 남아 있으면 constant encoding으로 교체할 수 없다.
- Empty selection은 `selectMarks`/`highlightMarks`와 `filterMarks`에서 성공이다. Mark filter의 empty view는
  직전 resolved domain을 유지하며 mark items, source labels와 highlight graphics를 비운다. 처음부터 domain을
  정할 수 없는 empty chart와 이미 materialized된 chart의 empty filter 결과는 구분한다. Ambiguous
  field/channel/property, target 또는 incompatible selector는 state와 trace를 만들기 전에 실패한다.

## Logical item selection and set updates

- `MarkSelector` also accepts `{ items: readonly string[], empty?: "none" | "all", grain? }`, exclusively of row or value selectors. Keys are the opaque `getMarkItems(...).key` or interaction hit `itemKey` at the same target/grain. Duplicates normalize by first occurrence; malformed, sparse, accessor or non-string key arrays fail. The cumulative key count plus UTF-16 key length is bounded by the shared 10,000,000 work limit.
- Default `empty: "none"` selects nothing for an explicit empty key list. `empty: "all"` selects every current item only when the stored key list itself is empty. A nonempty list whose keys are hidden or deleted selects nothing; it never expands to all items. Absent keys are retained and can reappear after filtering or source revision. This checkpoint has no automatic drop policy or orphan event.
- Selection resources add normalized `options: { mode: "item-keys", itemKeys, empty }` with unchanged algorithm version `"1"`; the existing resource/config ownership and exact revision binding remain. Row-key and predicate resources retain their current storage and behavior. Input indices are never stored as logical item keys.
- `editMarkSelection` accepts `mode?: "replace" | "add" | "toggle" | "subtract" | "intersect"`, default `"replace"`. Replace stores the supplied complete selector, retaining live predicate and row-key behavior. Other modes require the existing grain and store the resulting logical key set. Add preserves previous keys and appends new keys in incoming order; toggle removes common keys and appends previously absent keys; subtract/intersect preserve previous key order. An incoming predicate or row selector resolves once at update time. Existing and incoming nonempty item lists retain hidden keys. An explicit empty-all list is evaluated against current items for set operations. The resulting empty policy preserves the existing policy unless `empty` is supplied with an items selector.
- Logical keys are relative to the owning program. Scoped actions accept namespaced keys from inspection of that exact explicit child path, remove only those ancestor namespaces, and reject keys from another scope. Nested snapshots add namespaces back through the existing identity owner. A composite inspection may report several component targets; use each item's reported target when selecting that component.
- `selectMarks`, `editMarkSelection`, inline/named `highlightMarks`, mark labels and `filterMarks` share this selector. Compound highlights project root membership through existing source-row lineage. Conditional encodings rebind the updated resource revision before rematerializing. Resize, filter removal, compatible source revision and editable snapshot restoration preserve key meaning. Full authors these actions; Basic authoring support is unchanged.
- Evidence: `test/unit/grammar/selection-set.test.js`, `test/unit/actions/selection/logical-item-selection.test.js`, `test/contracts/logical-selection-types.test.js`, `test/contracts/realistic-logical-selection.test.js`.

## `filterMarks`

- Signature: `filterMarks({ target?, mode?: "replace" | "compose", recompute?: boolean, ...selector })`
- `mode`: 생략할 수 있다. 생략한 반복 호출은 selector의 subject(grain과 `field`/`channel`/`property` 이름)로 읽는다:
  같은 subject의 앞선 selector는 그 자리에서 새 selector로 교체하고, 다른 subject의 selector와는 compose(AND)한다
  (`restateMarkFilter`, `src/grammar/markFilter.js`). 즉 같은 field를 다시 말하면 그 field의 조건을 고치고, 다른
  field를 말하면 조건을 더한다. `"replace"`는 앞선 selector를 모두 버리고 `"compose"`는 모두 유지한 채 덧붙이는
  명시적 override다. Evidence: `test/unit/actions/data/filter-marks-restated.test.js`.
- Target and selection: `selectMarks`와 같은 target inference, selector normalization, native item/stack grain을
  사용한다. Point field selection은 position/size가 아직 없어도 row grain에서 동작하며 channel/property와
  non-point mark는 materialized final items를 요구한다.
- Field selector는 row에 대한 진술이다. 모든 final item이 그 field의 값 하나를 가지면 item을 그 값으로 고른다.
  그렇지 않으면(여러 row를 요약하는 item: aggregate bar, arc sector, histogram bin) layer data의 row를 직접
  고른다(`resolveMarkFilterSelection`, `src/materialization/selection/filter.js`). Mark가 자기 summary
  dataset(dot/lollipop/area의 `summary`, box의 `boxSummary`/`boxOutlier`, violin의 `density`, `ecdf`)을 읽고
  item이 그 field를 갖지 않으면 filter dataset은 summary가 읽는 observation row 위에 만들어지고, owner closure의
  summary dataset들이 그 filtered row를 읽도록 revision된다(`markConfigs[target].markFilter.dataset`이 그
  dataset이며 `layer.data`가 아니다). 이 recipe는 field selector만 받으며 그 밖은 `selection-grain`으로 거부한다.
  `editPlot`/`switchMark` rebuild와 `reviseData`는 같은 recipe를 row에 다시 적용하고 `removeMarkFilter`는 summary를
  원래 row로 되돌린다. Evidence: `test/unit/actions/data/filter-marks-rows.test.js`.
- Effect: selected final items의 source member rows를 원래 source order로 보존하는 immutable
  `${target}FilteredData`를 만들고 `layer[target].data`를 explicit `editSemantic` child로 rebind한다. Stored
  owner와 `markFilter` transform은 canonical source와 ordered normalized selector recipe를 기록한다.
- Repeated lifecycle: 같은 마지막 selector의 반복은 semantic/graphic idempotent다. 다른 selector의 반복은 `mode`를
  요구하지 않고 위 `mode` 규칙으로 recipe를 다시 쓴다. `replace`는 canonical source에서 새 recipe를 시작하고
  `compose`는 기존 recipe 결과에 다음 selector를 순서대로 적용한다. 이전 filtered dataset을 downstream dataset이 참조하면 그 snapshot은
  보존하고 `${target}FilteredData2`, `3`, …의 첫 빈 revision ID를 사용한다. Snapshot이 바뀌어도 logical owner가
  사용하는 이름은 빈 ID가 아니다. 가시성 필터에도 같은 규칙이 적용된다.
  근거는 `test/unit/actions/data/generated-dataset-ids.test.js`에 있다.
- Plot members: filter는 완전한 item을 남긴다. Box plot의 whisker·cap·median·outlier와 마찬가지로 endpoint
  plot의 stem(lollipop), start와 connector(dumbbell)는 owner의 filtered dataset으로 함께 rebind되고
  `removeMarkFilter`에서 unfiltered dataset으로 돌아간다. 머리 없는 stem이 남지 않으며, category order와
  filter는 어느 순서로 적용해도 같은 domain이 된다.
  Member의 `markFilter.empty`는 filter가 item을 하나도 남기지 않았다는 뜻이다. Outlier가 원래 없는 box plot은
  empty view가 아니며 scale domain을 고정하지 않는다. Upstream data revision은 plan 끝에서 member를 완성된
  revision에 다시 묶으므로(revised outlier rows, 현재의 empty 여부) 값이 커지는 revision 뒤에도 domain이
  whisker와 outlier를 포함하고, 대체된 dataset은 모두 release된다. Revision 전체는 하나의 guide layout
  transaction이라 measured Canvas가 중간 상태를 측정하지 않는다.
  Evidence: `test/unit/actions/data/mark-filter-companions.test.js`.
- Later edits beneath a filter: mark filter는 이후의 무관한 편집을 막지 않는다. (1) 필터 아래의 upstream
  data revision(`editFilteredData({ dependents: "recompute" })` 등)은 revised source에서 mark를 먼저 다시
  materialize한 뒤 같은 selector recipe를 다시 적용한다. Box plot의 outlier companion은 revision 뒤
  outlier가 하나도 없어도 source 열 schema를 유지하므로 recipe가 그대로 유효하다. (2) 필터가 걸린
  mark의 통계 자체를 고치는 owner editor(`editDensity`, `editViolinPlot`, `editBoxPlot`)는 필터를 잠시
  내려놓고 편집한 뒤 같은 recipe를 다시 건다. Recipe를 새 결과에 다시 적용할 수 없으면
  `<op> cannot keep the mark filter of "<target>": … Release it with removeMarkFilter({ target }) before this edit.`
  로 거부하고 state는 바뀌지 않는다. Evidence: `test/unit/actions/charts/earlier-decisions-admit-later-edits.test.js`.
- Raincloud parent: an explicit facade ID accepts field/item selectors over raw observations and
  recomputes all enabled components. Comparisons, sets, ranges and grouped ranks use the same
  selector algebra. The recipe is retained across appearance/component edits; explicit source
  replacement clears it. Parent filters require nonempty input for enabled statistics. Named
  child IDs retain display-only filtering, including empty views.
- Graph plot, induced mode (default): retain selected node items and every original edge whose two endpoints remain visible.
  The node-only item grain accepts fields (including `attribute:<name>`), rows and pre-highlight concrete
  body properties. Encoding channels and stack grain are inapplicable. The view stores its ordered
  normalized recipe in `markConfigs[id].graphPlot.view.selectors`; it creates no dataset and changes no
  graph or layout resource. Degree/incoming/outgoing describe the full stored graph. Node placement,
  parallel routes, loop geometry and automatic origin retain the full-layout frame. Labels and arrows
  follow their node/edge identity. Replace starts with all nodes; compose applies each selector in order.
  Source/layout/paint/Canvas edits replay this recipe. Rebinding the plot to a different layout applies
  the same recipe to that layout's nodes. Invalid field or source lineage fails during preflight.
  Removal clears the recipe and rematerializes the full graph. Other plots remain unchanged.
- Graph explicit recompute: `recompute: true` is available only on inferred graphs. Select nodes against
  the original source graph recipe, retain their typed keys and source row order in an immutable subset,
  then rebuild the same named graph and all dependent layouts/plots once. All six inference rules retain
  their policies, limits and validation, including k, explicit hubs and MST connectivity. Candidate MST
  validates candidates against the original source and projects only edges with both selected endpoints.
  Degree and layout positions describe the recomputed graph. Surviving logical node/edge keys remain stable.
  A graph may have one recompute filter owner; other plots sharing that graph observe its new revision.
  Omission means false for a new filter and preserves the active filter mode. Explicit false restores the
  original source topology before applying an induced view. Replace/compose reevaluate the canonical
  unfiltered source recipe; identical selector plus mode is idempotent. Subsequent source revisions replay
  the stored typed keys: absent keys remain dormant, returning keys return, and new unselected keys stay out.
  Original nodeKey/source bindings cannot be edited while owned; remove the filter first. A plot may move
  to another layout of the same graph. Removing the filter or owning mark restores its original source
  and releases the subset only when no live consumer retains that snapshot. Empty results are supported.
  Concrete selectors use the unhighlighted source recipe, avoiding feedback from recomputed degrees/positions.
  Source data and earlier programs remain immutable. Inspection/accessibility/hit entries use current items.
- Native grain: aggregate/ranged bar는 selected cell members, stacked bar는 complete selected stack members,
  line/area는 selected series members, arc는 selected sector members, rule/Tick은 selected line members를 보존한다. Histogram은 filtering 전 resolved
  boundaries를 explicit semantic boundaries로 고정해서 selected bins가 subset domain에서 다시 나뉘지 않게 한다.
  이 boundaries는 bin partition이며 display domain을 고정하지 않는다. 자동 position domain은 남은 bin의
  양끝 경계로 줄어들고 내부 빈 구간은 유지한다. 같은 scale을 사용하는 다른 mark의 범위는 합집합에
  포함하며 explicit scale domain과 zero 포함 정책은 유지한다. 자동 tick/grid는 새 display domain 안의
  bin 경계를 사용하고 사용자가 지정한 tick 값은 기존 검증 정책을 유지한다.
  직접 line의 `missing: "break"`는 선택된 logical series의 보이지 않는 null/absent 좌표 행도 보존해
  filtering 후 구간이 연결되지 않게 한다. Selection item의 실제 sourceIndices는 유효한 vertex만 소유한다.
  결측 판정과 구간 순서는 [MARKS.md](./MARKS.md)의 line 계약을 따른다.
- Box owner의 선택은 category 전체를 보존한다. 소유 median/whisker/cap은 같은 filtered summary로 rebind하고,
  outlier는 선택된 category만 보존한다. empty/compose/replace/remove도 모든 owned component에 함께 적용한다.
- Rematerialization: target scale을 deduplicate한 순서로 resolve하고 target과 그 scale을 공유하는 모든
  complete mark 및 source-dependent mark를 다시 만든 뒤 connected axes,
  grids와 legends를 갱신한다. Coupled categorical legend scales는 intermediate mismatch를 노출하지 않고 final
  domains에서 한 번 다시 materialize한다. Density area는 upstream density provenance를 유지한다.
- Empty와 removal: zero match는 직전 domain과 guide 설명을 유지하고 stale mark/label/highlight graphics를
  제거한다. `removeMarkFilter`는 target을 canonical source로 rebind하고 active filtered dataset이 더 이상
  참조되지 않을 때 해제한다. Histogram은 filter 전에 소유했던 bin policy를 복구한다.
- Boundary: source dataset, unrelated marks와 earlier program은 바뀌지 않는다. Existing independent downstream
  statistical/composite layers를 암묵적으로 rebind하지 않으므로 filtered rows를 사용해야 하는 aggregate는
  `filterMarks` 뒤에 생성한다. 이미 filtered snapshot을 명시적으로 소비하는 downstream dataset도 replace,
  compose, remove 때 그대로 유지된다. Singular compatibility alias는 없다.

### Formal values — `filterMarks`

- Implemented: `filterMarks({ target?: UserId; mode?: "replace" | "compose"; recompute?: boolean } & MarkSelector)` for
  point/bar/rect/line/area/arc/rule/Tick item grain and stacked-bar grain using field, channel or concrete property with
  comparison, set, range and grouped/ungrouped rank modes; graph node item grain accepts fields,
  rows and concrete properties; its default induced view preserves topology and `recompute: true` explicitly rebuilds inferred topology.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `filterMarks`

- ✅ Graph recompute: all six rules, candidate MST, exact typed keys, source revisions, replace/compose/remove,
  shared consumers, fixed positions, retained snapshots, codec, hit items and atomic errors are covered by
  `test/unit/resources/graph-recompute.test.js` and the installed inferred-graph consumer.

- ✅ Covered: field filters on rows the marks summarize for dot, lollipop, aggregate bar, pie, box and histogram,
  through `removeMarkFilter`, `reviseData`, `switchMark` and `editPlot`, against plots drawn from pre-filtered rows
  (`test/unit/actions/data/filter-marks-rows.test.js`).
- ✅ Covered: omitted `mode` on a repeated filter (a same-field filter replaces the earlier one in place, another field
  composes), explicit `replace`/`compose` and removal restoring every mark
  (`test/unit/actions/data/filter-marks-restated.test.js`).
- ✅ Covered: omitted/explicit/invalid target, incomplete point field fallback, all shared selector families and value
  sources, deterministic revision IDs, repeated idempotence, replace/compose distinction, immutable source/earlier
  program and explicit layer rebind.
- ✅ Covered: point scale/axis/grid rematerialization, histogram boundary retention, stack grain, line/area series,
  density provenance, arc sectors, rule/Tick endpoints and categorical legend convergence.
- Empty active filters expose an empty final-item array to selection, source-only membership and inspection, including aggregate and path marks. Native empty-filter domain preservation remains unchanged.
- ✅ Covered: empty domain preservation and stale graphic cleanup, removal/source restoration, histogram bin restoration,
  dependent filtered snapshot preservation and invalid mode/missing owner failure.
- ✅ Covered: regression scatterplot primitive/public equivalence when filtering before statistical layers.
- ✅ Covered: histogram/집계 bar의 자동 domain과 guide 축소, endpoint threshold, 내부 빈 구간,
  explicit domain/zero 보존, overlay/facet/병치 공유 범위, resize/replace/compose/remove 이후 유지.
- Evidence: `test/unit/actions/data/filter-marks.test.js`,
  `test/unit/resources/graph-filter.test.js`,
  `test/unit/actions/data/filter-domains.test.js`,
  `test/charts/cars-regression-scatterplot/variants/primitive.test.js`.

## `setMarkVisibility`

- Signature: `setMarkVisibility({target?, channel, values, visible, scaleDomain})`, Full advanced authoring.
- Select an existing categorical legend block by its public channel and explicit or uniquely inferred target. Values are nonempty unique nominal scalars (finite numbers, strings or booleans), with typed same-zero equality. Null, unknown categories, duplicate values, continuous/interval blocks and non-independent/composite owners reject.
- `visible:false` adds hidden categories; `visible:true` removes them. Repeating the same intent is semantic/graphic idempotent. The final restored category removes the visibility view. A changed controlling field/channel binding requires removal first. Data revisions preserve dormant hidden categories and show new categories. Stored dormant hidden values remain known for explicit restoration; never-seen values still reject.
- The canonical visibility recipe lives once in an outer `markFilter` dataset transform `{type:"markFilter",target,visibility:{channels,field,hidden,scaleDomain}}`. It follows the existing user-filter output; `markConfigs[target].visibilityFilter` retains only source/dataset references, empty realization and an optional original histogram bin policy. Native user filtering retains its separate owner. Editing/removing either stage preserves the other, with one final immutable result and meaningful wrapped child trace.
- `scaleDomain` is explicitly `"visible-data"` or `"all-data"`. All-data means the user-filtered input before visibility. Explicit scale domains keep precedence. The controlling categorical channels are an explicit exception: their legend domain and mapping retain the complete pre-visibility input so hidden categories can be re-enabled and surviving colors/shapes/dashes remain stable. Other channels use the selected policy. Empty views retain valid domains.
- Final-item membership, source row order, typed row lineage, mark labels, selection/highlight membership, hit entries and graphics use the actual visible items; opacity is not a substitute. Histogram bin boundaries and line missing-value gaps reuse native filtering policy. Linked filters project against their underlying universe and reapply visibility before committing the final result.
- Source datasets and previous programs remain immutable. Errors, including later dependent materialization failures, do not publish partial state or trace. Basic authoring rejects.

### Formal values — `setMarkVisibility`

- Implemented: `MarkVisibilityOptions` with existing categorical `LegendChannel`, unique nominal values, boolean visible and explicit domain policy; native final-item filtering support and inference above.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `setMarkVisibility`

- ✅ Covered. Evidence: `test/unit/grammar/mark-visibility.test.js`, `test/unit/actions/data/mark-visibility.test.js`, `test/unit/interaction-legend-visibility.test.js`, `test/charts/mark-selection-points/visibility.render.js`.

## `removeMarkVisibility`

- Signature: `removeMarkVisibility({target?} = {})`, Full advanced authoring.
- Resolve an active visibility owner explicitly or uniquely, never from the mark made last. Restore only its source and original histogram policy, release an unreferenced visibility dataset, and explicitly rematerialize dependent marks/scales/guides. Preserve the user filter, selection intent and retained downstream snapshots. Ambiguous owner rejects; with no active visibility owner the chart is returned unchanged (LIFECYCLE.md).

### Formal values — `removeMarkVisibility`

- Implemented: optional explicit/scoped target or unique active owner.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `removeMarkVisibility`

- ✅ Covered. Evidence: the visibility grammar/action/session suites listed above.

## `removeMarkFilter`

- Signature: `removeMarkFilter({ target? } = {})`.
- Resolves an active filter by explicit target or the unique eligible mark, never by recency (several refuse with `code: "ambiguous-resource"` and `candidates`). It restores the canonical
  source and any captured Histogram bin policy, clears the active owner, rematerializes scales/marks/guides, and releases
  the filtered dataset only when no downstream dataset still references that snapshot.
- Ambiguous owner, an unknown `target` and unknown options fail without changing the earlier program. A chart or a named
  mark with no filter is returned unchanged (LIFECYCLE.md). Stored selections and highlights
  remain as intent and are reevaluated against the restored source.
- A graph plot clears its node-view recipe and restores all nodes/edges from the unchanged graph/layout resources.

### Formal values — `removeMarkFilter`

- Implemented: `removeMarkFilter({ target?: UserId } = {})` for every mark supported by `filterMarks`.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `removeMarkFilter`

- ✅ Covered: inferred/explicit target, source/domain/graphic restoration, Histogram bin restoration, dependent snapshot
  retention, owner/context cleanup and missing owner failure.
- Evidence: `test/unit/actions/data/filter-marks.test.js`.

## Expression selection

- `selectMarks`, `editMarkSelection`, and `highlightMarks({ select })` also accept `{ where: ComputedExpressionV2, grain?: "item" | "stack" }` as the separate `MarkSelectionSelector` union. It cannot mix with item keys, row references, value selectors, or `empty`.
- `where` uses the existing version 2 boolean predicate AST and `standard@1` registry. Field nodes read fields uniquely defined at the final selected item grain. A line series or aggregate is never selected merely because one contributing raw row matches. An absent field across every nonempty item is an error; a field missing on some items follows the existing AST missing-value policy. Empty item arrays use unknown optional field types while still validating every AST branch and parameter.
- The persistent selection keeps `{ mode: "predicate", predicate: { where } }`; its `inputs` are exact parameter references in first AST occurrence order, including inactive branches. Parameter IDs and types must resolve at creation. Stored vectors must match the entire AST exactly, and restoration rejects missing, reordered, stale or forged bindings without recalculating graphics.
- `editParameter` revises dependent selection resources, rebinds conditional selection inputs, revises computed data, and explicitly rematerializes affected marks, named labels and highlights in dependency order. The final predicates are checked even when no visual consumer exists. Derived-data edits also preflight affected AST selections against their revised final item fields, including selections with no highlight or label consumer. Failure leaves the receiver and its trace unchanged. Existing facet/repeat adoption and explicit concat child scope preserve the parameter closure.
- Non-`replace` selection updates evaluate incoming expressions once and store the resulting logical key set; this intentionally removes predicate/parameter dependencies. `replace` retains the supplied AST for live reevaluation.
- Work is bounded before constructing rows: `itemCount * (AST nodeCount + referencedFieldCount) <= 10,000,000`, plus the existing AST depth, node, operand and value limits. Referenced data accessors are rejected without execution, and caller inputs remain unchanged.
- Inline `createMarkLabels({ select })`, `editMarkLabelSelection({ select })`, `filterMarks`, and graph view selectors keep `MarkSelector` and reject `where`. Use `selection: id` for labels and highlights. The highlight facade creates the same persistent selection when given an AST inline. Basic authoring remains unsupported; renderer contracts do not change.
- Evidence: `test/unit/grammar/selection-expression.test.js`, `test/unit/actions/selection/expression-selection.test.js`, `test/contracts/logical-selection-types.test.js`, and the five-dataset/three-grain `test/contracts/realistic-logical-selection.test.js`.

## `selectMarks`

- Signature: `selectMarks({ id?, target?, ...selector })`
- `target`: explicit mark ID, current eligible mark, unique eligible mark 순으로 추론한다. Point, bar, line,
  area, arc, rule과 Tick의 final semantic item resolver를 제공한다.
- `id`: 생략한 첫 selection은 `${target}Selection`을 사용한다. 같은 role의 두 번째 selection은 explicit
  ID가 필요하며 기존 ID를 교체하지 않는다.
- Effect: normalized predicate, row-key or logical item-key meaning is stored once in `semanticSpec.resources` as a persistent-selection resource.
  `materializationConfigs.selections` stores target, grain, projection, exact resource ref and optional composite sourceSelection.
  `currentSelection` is updated; graphics stay unchanged. Input row indices are immediately resolved to stable row keys.
- Rematerialization: stored selector는 현재 semantic point item에 다시 평가되므로 Canvas/scale/encoding/data
  cardinality 변경 뒤에도 stale graphic child ID를 저장하지 않는다.

### Formal values — `selectMarks`

- Implemented: `selectMarks({ id?: UserId; target?: UserId } & MarkSelectionSelector)` for point/bar/line/area/arc/rule/Tick item grain,
  stacked bar grain, the three explicit value sources, and every comparison, set, range and grouped/ungrouped extrema
  mode above.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `selectMarks`

- Target and ID
  - ✅ Covered: omitted/explicit target, deterministic/explicit ID, duplicate ID, missing target and immutable failure.
- Predicate/set/range
  - ✅ Covered: strict comparison operators, `oneOf`, inclusive/exclusive range, numeric/string compatibility,
    missing values and empty result in selector grammar tests.
- Value source and grain
  - ✅ Covered: data field, semantic channel, concrete property, item/stack distinction, semantic bar endpoints,
    stack attachment IDs and Canvas-dependent concrete bounds.
- Extrema
  - ✅ Covered: min/max, count, grouped extrema, stable ties and both tie policies in selector grammar tests.
- Effects and reevaluation
  - ✅ Covered: selection-only graphic identity, exact point keys, trace, Canvas resize and filtered-cardinality reevaluation.
  - ✅ Covered: multiple simultaneous selections, independent highlight assignments, assignment replacement, and
    Canvas/scale/encoding/filter order convergence.
- Line/area/arc/rule/Tick selection and highlight appearance use the same stored selection identity as point/bar.
- Evidence: `test/unit/grammar/transforms/mark-selection.test.js`,
  `test/unit/selectors/mark-items.test.js`,
  `test/unit/actions/selection/mark-selection.test.js`,
  `test/charts/mark-selection-points/public.test.js`,
  `test/charts/mark-selection-bars/public.test.js`.

## `editMarkSelection`

- Signature: `editMarkSelection({ selection?, mode?: "replace" | "add" | "toggle" | "subtract" | "intersect", ...selector })`.
- `selection`: explicit ID, current selection, unique stored selection 순으로 resolve한다. Existing ID와 target은
  유지하며 default replace는 supplied selector의 complete replacement다. Explicit set update modes follow the logical item contract above. Target replacement는
  `removeMarkSelection` 뒤 `selectMarks`가 소유한다.
- Effect: 새 selector 전체를 normalize하고 current target의 final item grain에서 compatibility를 preflight한 뒤
  the persistent-selection resource at its next revision and rebinds all dependent selection references atomically.
  Matching currentSelection context is updated; all dependent highlights and named labels are rematerialized.
- Highlight replay: dependent highlight가 없으면 `graphicSpec`을 그대로 공유한다. Dependent highlight가 있으면
  target의 모든 highlight config를 잠시 분리하고 concrete mark와 categorical legend symbols를 empty baseline에서
  복구한 뒤 current keys로 remaining highlight, dimming, selected-last와 exact legend reflection을 declaration
  order대로 다시 적용한다.
- Empty replacement selection은 valid하다. Missing/ambiguous selection, incomplete selector, unsupported source/grain과
  incompatible final-item value는 첫 config change 전에 오류다.

### Formal values — `editMarkSelection`

- Implemented: `editMarkSelection({ selection?: UserId; mode?: "replace" | "add" | "toggle" | "subtract" | "intersect" } & MarkSelectionSelector)` with the complete shared selector algebra.
- Proposed (NOT IMPLEMENTED): target/ID replacement and partial selector merge.

### Value coverage — `editMarkSelection`

- ✅ Covered: explicit/current/unique/ambiguous resolution, stable ID/target/context and complete replacement.
- ✅ Covered: every selector source/operator, item/stack grain, empty result, invalid atomic failure and caller ownership.
- ✅ Covered: multiple highlight replay, selected-last order, categorical legend reflection and Canvas rematerialization.
- Evidence: `test/unit/actions/selection/selection-lifecycle.test.js`.

## `removeMarkHighlight`

- Signature: `removeMarkHighlight({ selection? } = {})`.
- Resolves the selection by explicit/current/unique rules. With no active highlight assignment the chart is returned
  unchanged (LIFECYCLE.md); selection intent and current-selection context are preserved.
- Removes only dependent highlight config, clears the target concrete mark and categorical legend symbol baseline, then
  rematerializes the ordinary mark and every remaining same-target highlight in stored order. Stale size, opacity, offset,
  item order or legend-symbol appearance cannot survive the removal.

### Formal values — `removeMarkHighlight`

- Implemented: `removeMarkHighlight({ selection?: UserId } = {})` for every selectable/highlightable mark policy.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `removeMarkHighlight`

- ✅ Covered: point/bar/rect/line/area/arc/rule/Tick baseline restoration, retained selection and missing error.
- ✅ Covered: remaining same-target highlight preservation and exact categorical legend symbol/label baseline.
- Evidence: `test/unit/actions/selection/selection-lifecycle.test.js`,
  `test/contracts/selection-lifecycle-render.test.js`.

## `removeMarkSelection`

- Signature: `removeMarkSelection({ selection? } = {})`.
- Resolves an existing selection by explicit/current/unique rules. When a dependent highlight exists, calls the real wrapped
  `removeMarkHighlight({ selection })` child first, then removes the selection config and clears matching
  `currentSelection`. Other selection/highlight assignments are preserved.
- Removes the persistent-selection resource when its last selection consumer is removed. A selection has no independent
  graphic resource, so selection-only removal does not rematerialize graphics. Ambiguous removal and an unknown
  `selection` id fail before state changes; a chart with no selection is returned unchanged (LIFECYCLE.md).

### Formal values — `removeMarkSelection`

- Implemented: `removeMarkSelection({ selection?: UserId } = {})`.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `removeMarkSelection`

- ✅ Covered: selection-only removal, dependent wrapped cascade, clean mark result, context cleanup and independent state.
- ✅ Covered: missing/ambiguous selection, unknown options, earlier-program and caller-option immutability.
- Evidence: `test/unit/actions/selection/selection-lifecycle.test.js`,
  `test/contracts/selection-lifecycle-render.test.js`.

## `highlightMarks`

- Signature: `highlightMarks({ id?, target?, select?, selection?, color?, opacity?, fill?, stroke?, strokeWidth?, strokeDash?, shape?, size?, fontSize?, offset?, dimOthers?, bringToFront? })`
- Selection source: inline `select`, explicit `selection`, current unique compatible selection 순으로 resolve한다.
  Inline selection은 real wrapped `selectMarks` child를 호출하며 `select`와 `selection`은 함께 쓸 수 없다.
- Current mark capability: point, bar, rect, line, area, arc, rule, Tick and text. Omitted appearance uses accent `#dc2626`. Point default size is area
  multiplier `2`; `shape` accepts the shared fourteen named shapes or explicit simple polygons from MARKS.md, and logical offset is available. Point/bar `color` aliases
  fill and conflicts with explicit `fill`. Bar rejects shape, size, offset and strokeDash. Area uses fill with optional
  stroke and rejects shape, size and strokeDash. Arc uses the same fill, optional outline, and path-offset recipe.
  Line/rule/Tick use stroke with optional width and shared named/array dash.
- `opacity` is selected-item opacity. Area/point optional `strokeWidth` requires `stroke`. Logical `offset.x/y` defaults
  to zero and translates point geometry, complete path commands, or rule/Tick endpoints without changing semantic values.
- `dimOthers` defaults to `false`; `true` uses opacity `0.25`, or `{ opacity }` supplies an explicit unit interval.
  `bringToFront` defaults to `true` and stores selected collection items last. Empty selection changes no selected
  child and may still dim the full complement when requested.
- Effect: selected concrete items receive overrides after ordinary encoding appearance. Stack selection applies the
  override to every attached rect. Assignment intent is stored in `materializationConfigs.highlights`; reapplying the
  same selection immutably replaces it. Every owning mark rematerializer rebuilds base children, resolves selected keys once,
  then passes the same key snapshot to highlight, dimming and ordering children.
- Plot owner highlight: target이 다른 mark를 소유하면(상자 그림의 수염·중앙선·이상치 등) `highlightTargets`의 모든 구성원에
  같은 요청을 적용하고, 소유자 highlight에 `groupSelection`과 원래 요청(`groupRequest`: id·target·select·selection을 뺀 옵션)을
  기록한다. 이후 어떤 action이든 소유자가 **요청 당시 없던** 구성원을 얻으면(예: `editBoxPlot({ outliers: true })`, 수염 방식 변경으로
  다시 만들어진 이상치) 그 구성원이 같은 요청으로 합류한다(`extendGroupHighlights`, core의 request invariant로 최상위 요청마다 한 번 실행).
  요청 당시 이미 있던 구성원은 다시 건드리지 않으므로 author가 `removeMarkHighlight`로 푼 구성원은 풀린 채로 남는다.
  결과: "강조 → plot 편집"과 "plot 편집 → 강조"가 같은 그림을 만든다.
- Box median span은 소유 상자와 **row로** 짝을 맞춘다. `bringToFront`가 상자의 그리기 순서를 바꿔도 중앙선이 다른 상자에 붙지 않는다.
- When a categorical selection exactly includes or excludes whole groups matching the target legend field, legend symbols
  reflect selected appearance and complement opacity. Legend labels remain unchanged. Partial/non-corresponding selections
  leave the legend untouched.

### Formal values — `highlightMarks`

- Implemented: `highlightMarks({ id?: UserId; target?: UserId; select?: MarkSelectionSelector; selection?: UserId; color?: NonEmptyString; opacity?: UnitInterval; fill?: NonEmptyString; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; strokeDash?: DashStyle | readonly NonNegativeFinite[]; shape?: PointShape; size?: PositiveFinite; offset?: { x?: Finite; y?: Finite }; dimOthers?: boolean | { opacity?: UnitInterval }; bringToFront?: boolean })` for point/bar/line/area/arc/rule/Tick with mark-specific option applicability.
- Proposed (NOT IMPLEMENTED): —.

### Value coverage — `highlightMarks`

- Selection flow
  - ✅ Covered: inline and reusable selection, source conflict, inferred current selection and target agreement.
- Point appearance
  - Polygon replacement preflights resulting selected polygon commands plus retained path commands against the common 10,000,000 work limit before allocation. Oversized highlights fail atomically; mark/Canvas/data replay repeats the same check.
  - ✅ Covered: shortest default, color/fill conflict, opacity, stroke/width dependency, shape, size, offset and errors.
  - ✅ Covered: every supported point shape as a highlighted replacement through the shared point-shape grammar.
- Bar appearance and grain
  - ✅ Covered: default/explicit fill, opacity, stroke/width, point-only option rejection, item/stack attachment and
    selected-last behavior.
  - ✅ Covered: approved maximum-`y2` item/stack primitive-public pairs and Canvas rematerialization.
- Complement and ordering
  - ✅ Covered: disabled/default/explicit dimming, selected-last order, disabled front placement and empty-selection no-op.
- Plot owner highlight through revisions
  - ✅ Covered: box plot에서 측정값 변경(전용 편집기와 `editPlot` 역할어), 수염 방식 왕복, 수염 계수, 이상치 끄고 켜기 각각에 대해
    "강조 후 편집"과 "편집 후 강조"의 SVG가 같다. Evidence: `test/unit/actions/charts/box-highlight-carry.test.js`.
- Persistence and visual equality
  - ✅ Covered: Canvas resize and filtered cardinality rematerialization; approved primitive/public semantic,
    graphic, renderer-call and same-run pixel equality.
- Path/rule/Tick appearance
  - ✅ Covered: line stroke/width/named dash, area/arc fill/opacity/outline, rule/Tick stroke/width/dash, logical offsets,
    Canvas/mark rematerialization, and mark-specific option rejection.
  - ✅ Covered: exact categorical legend-symbol reflection without label dimming and approved Gate C equality.
- Evidence: `test/unit/actions/selection/mark-selection.test.js`,
  `test/unit/actions/selection/arc-selection.test.js`,
  `test/unit/actions/selection/selection-robustness.test.js`,
  `test/charts/mark-selection-points/public.test.js`,
  `test/charts/mark-selection-bars/public.test.js`, and their PNG render tests.
  Gate C evidence: `test/charts/mark-selection-lines/public.test.js`.

## Persistent selection storage and concrete identity

Only persistent-selection is registered in the shared resource registry. Resources have unique kind/id, non-negative safe revision,
algorithmVersion "1", authored or generated ownership, exact typed data/resource inputs, closed options/result and provenance.
Predicate options contain mode/predicate; row-key options contain mode/logicalDataId/rowKeys; result is empty. Predicate membership is
reevaluated. Logical key membership survives deletion and reappearance. The stored target projection determines the current dataset.
Prepared results pin a sourceRevisionVector and inputHash; stale inputs and dependency cycles are rejected. Removal restricts live
references. Explicit generated ownership permits a preflighted cascade; authored shared consumers must be removed/rebound first.
The existing removeMarkSelection highlight cleanup and named-label restriction remain unchanged. There are no generic domain resource actions.

Final semantic item keys contain child path, owner, role and logical final-grain identity. Private graphic child IDs derive from item key
and primitive role. Concrete identity metadata stores key, topology and direct row-lineage references; dataset lineage provides their
complete contributors. Line/area series identity is separate from ordered member topology and segment roles. Composition namespaces
keys so moving between child paths enters/exits. SVG scene v1 and Canvas scene v2 read only concrete metadata from graphicSpec.

Evidence: `test/unit/actions/data/row-identity.test.js`, `test/unit/core/resource-state.test.js`,
`test/unit/persistence/legacy-selection.test.js`, `test/unit/persistence/legacy-derived.test.js`.


## Typed regions and screen polygon metadata

Named `MarkSelectionSelector` additionally accepts `{region,grain?}`. Region has one or more of
`x`, `y`, `x2`, `y2`, or `theta` alone. Each axis has exactly `{ranges:[...]}` or `{values:[...]}`.
Numeric ranges require finite min/max and reuse endpoint inclusion flags, default inclusive. At most
two ordered, non-overlapping ranges form a union within an axis; axes intersect. Categories are
finite number/string/boolean values, deduplicated by first occurrence with strict typed equality.
Empty arrays mean no members. Missing or incompatible per-item values are excluded; a nonempty
owner with no such final-grain channel rejects the selector. Aggregate channels retain their existing
endpoint meaning; raw member rows never substitute for unavailable final-item values. Full region
shape validation occurs even for empty data. Category count is at most 10,000, item count at most
50,000, and cumulative key/category comparisons and UTF-16 work at most 10,000,000.

An items selector may additionally contain `screenPolygon:[{x,y},...]`. Points are finite CSS-local
coordinates, bounded to 10,000 input points; consecutive duplicates and a repeated closing point
normalize away. Polygons with fewer than three points are valid metadata. Item keys alone determine
membership through resize, filtering, source revisions and codec restoration. An item-key resource
stores optional normalized `options.screenPolygon`; it is never interpreted as a data-space polygon.
Set updates retain only the incoming polygon metadata when present. Replacing with another selector
or editing without polygon metadata removes it. Predicate resources store normalized `region` in
their existing predicate options; algorithm version remains `"1"`. Malformed/noncanonical stored
ranges, points or mixed selector forms fail load rather than being repaired.

Native select/edit, inline or named highlights, named labels, conditional encodings and scoped
composition edits share the updated resource revision. Inline mark filters and inline label selectors
retain `MarkSelector` and reject region/polygon additions. Basic does not author these selections.
The theta selector reads semantic theta values in their existing units. Angular pointer bindings are
owned by Current INTERACTION. Evidence: `test/unit/actions/selection/region-selection.test.js`,
`test/unit/selection-region.test.js`, `test/contracts/logical-selection-types.test.js`.

## Appearance inspection

`ggaction/inspection`의 `getMarkItems`와 `inspectProgram().views`는 immutable `appearance` 배열을 반환한다.
각 entry는 semantic `owner`와 optional scoped `itemKey`, component role, property, 실제 resolved `value`,
winning `source`를 담는다. Source kind는 `defaults`, `family`, `theme`, `style`, `explicit`, `interaction`,
`unknown`이다. Theme는 frame owner/name/token, authored option은 action, named highlight는 selection ID를 보존한다.
Guide offset/length/itemGap은 저장된 실제 배치 설정을 보고하며 inferred title 보정 후의 값을 유지한다.
명시한 값이 기본값과 같아도 authored source다. Source는 canonical trace/reset과 stored binding/style에서 파생하며
별도 mutable provenance 상태를 저장하지 않는다. Inspection은 action, solver 또는 재배치를 실행하지 않는다.
Trace 없는 legacy/extension item 교체 또는 pre-highlight property selector의 baseline을 입증할 수 없으면
`unknown`이며 default라고 추측하지 않는다. Property source는 glyph 자체의 pixel visibility를 주장하지 않는다.
Coverage: `test/unit/actions/theme-provenance.test.js`와 existing inspection/selection tests.


A theta-region selector or item-key selector may include `screenAngles:[startRadians,endRadians]`.
Both finite values are in `[0,2π)` and exactly two endpoints are required, even for empty selections.
The tuple is clockwise pointer metadata; equal endpoints are empty and do not imply a full turn.
It cannot accompany a Cartesian region, `where`, raw value selectors or `screenPolygon`. Predicate
resources retain it beside `region`; item-key resources retain `options.screenAngles`. Membership
continues to use native domain values or logical keys. Incoming set updates retain only their incoming
metadata; ordinary replacement removes it. Codec rejects malformed angle metadata without repair.


## Geographic Text source membership

Attached Text labels of geographic shape, point, line and graticule marks preserve source-item membership
independently of projection clipping. The source's drawable features and the label's explicit all/inline/named
selection define that membership; missing or removed features are excluded. Exact opaque Text keys, rows and
resource lineage are inherited through the native label policy. Session keep-hidden/drop reconciliation uses
this semantic source grain. Concrete-property predicates and native highlights continue to read the current
materialized picture. Other Text sources retain their existing final-item semantics. Current-frame activation
additionally requires the authenticated source, painted shape and scope checks in [Interaction](INTERACTION.md).
