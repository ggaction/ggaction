# Request lifecycle rules

Action 계약 전체에 걸친 규칙이다. 개별 action의 값 계약은 `current/`가 소유하고, 이 문서는 어떤 action이든 같은 요청이
앞선 단계와 무관하게 같은 뜻을 갖게 하는 공통 규칙을 소유한다. [README.md](README.md)의 lifecycle vocabulary를 잇는다.

## Singular guide lifecycle

차트에 하나뿐인 guide(chart title, mark별 legend, axis별 line·ticks·labels·title, 방향별 grid)는 앞선 step이
무엇을 했는지와 무관하게 같은 요청이 같은 뜻을 갖는다.

- `edit*`: resource가 없으면 같은 option으로 대응 `create*`를 wrapped child로 호출한다. 있으면 기존 patch 의미 그대로다.
- `remove*`: resource가 없으면 program을 그대로 반환한다.
- `create*`: resource가 이미 있으면 그 guide를 고친다. 요청이 이름 붙인 binding(`scale`·`coordinate`·`target`)이 기존
  guide의 binding과 같을 때 같은 guide로 보며, 요청 가운데 기존 config가 이미 말하고 있지 않은 option만 대응 `edit*`에
  wrapped child로 넘긴다. 새로 말하는 것이 없으면 program을 그대로 반환한다. `channels`는 어떤 legend를 만들지 고르는
  선택자라 edit로 넘기지 않는다(edit에서는 legend가 보여 줄 전체 목록이다). 다른 binding을 이름 붙였거나 edit가 그
  option을 받지 않으면 거부하고 error details에 `reason: "duplicate-resource"`와 `use: "<edit action>"`를 싣는다.
  aggregate(`createAxes`, `createGrid`, `createLegend`, `createGuides`)는 child마다 이 규칙이 적용되어 없는 것은 만들고
  있는 것은 그대로 둔다. 구현은 한 곳이다: `duplicateGuide`가 기존 guide를 기록하고 action 실행부의 recovery
  (`registerActionRecovery`, `src/actions/guides/singular.js`)가 처리한다. `createSizeLegend`·`createStrokeWidthLegend`도
  같은 guard를 갖는다(이전에는 기존 legend를 말없이 덮어써 authored offset 의도를 잃었다).
  Canvas도 chart에 하나뿐인 resource라 같은 규칙을 따른다: Canvas가 있는 program의 `createCanvas(options)`는
  `editCanvas(options)`이고 option이 없으면 program을 그대로 반환한다. `editCanvas`가 그 요청을 거부하면 원래 거부
  (`createCanvas requires a program without a canvas. Use editCanvas to change it.`, `use: "editCanvas"`)가 남는다.
- id로 이름 붙인 resource(mark, dataset)는 하나뿐인 resource가 아니다. 같은 id의 두 번째 `create*`는 "고쳐라"인지
  "하나 더 만들어라"인지 요청만으로 알 수 없으므로 고치지 않고 거부하며, 거부가 두 길을 모두 말한다:
  `Mark "main" already exists. Use editPlot({ target: "main", ... }) to change it, or give the new one another id.`
  details는 `code: "duplicate-id"`, `reason: "duplicate-id"`, `resourceId`, `use`다. Mark의 `use`는 plot action이 만든
  mark(그 plot에 속한 child 포함)면 `editPlot`, 아니면 그 mark type의 `edit<Type>Mark`다(`markEditAction`,
  `src/selectors/markOwners.js`). Dataset의 `use`는 `reviseData`다. 문장은 한 곳(`duplicateIdError`,
  `src/core/diagnostics.js`)에서 만든다.
- 만들 수 없는 경우(title text 없음, legend로 설명할 encoding 없음)는 `reason: "missing-resource"`로 거부하고 필요한 것을 message에 적는다.
- 여러 개 존재할 수 있는 resource(mark, dataset, scale, named axis target)는 이 예외에 속하지 않는다.
- Legend 생성은 한 함수로 끝난다. `createLegend`, facade의 guide 생성, encoding을 따라 생기는 legend 모두
  `createLegendFromPlan`을 거쳐 같은 offset 의도와 suppression 복원을 갖는다.
- 적용 action: 모든 singular guide의 `create*`와 `editTitle`/`removeTitle`, `edit{X,Y}Axis{Line,Ticks,Labels,Title}`, `edit{X,Y}Axis`의 nested component,
  `remove{X,Y}Axis`, `edit{Horizontal,Vertical}Grid`, `removeGrid`, `editLegend`/`removeLegend`,
  `edit{Theta,Radial}Axis{Line,Ticks,Labels,Title}`, `edit{Theta,Radial}Axis`의 nested component,
  `remove{Theta,Radial}Axis`, `edit{Theta,Radial}Grid`.
- Evidence: `test/unit/actions/guides/singular-guide-lifecycle.test.js`.

## Requests that ask for nothing

아무것도 요구하지 않는 요청에는 chart를 그대로 돌려준다. 덧붙인 한 줄이 앞선 step이 무엇을 했는지에 따라 실패하지 않게
하는 규칙이며, singular guide에 한정되지 않고 모든 action에 한 곳에서 적용된다(`asksForNothing`, `src/core/action.js`).
돌려준 program은 semantic/graphic state가 같고 그 호출의 trace entry만 더한다.

- `remove*`: 지울 것이 없으면(그 종류의 resource가 chart에 없거나 이름 붙인 mark에 그것이 없으면) 그대로 반환한다.
  Action은 이 경우를 `nothingThere(...)`(`code: "missing-resource"`, `resourceId` 없음)로 거부하고 wrapper가 답한다.
  요청이 이름 붙인 id 자체가 chart에 없으면(`Unknown … "<id>"`) 계속 거부한다. 이미 다른 action을 호출한 뒤의
  실패는 실제 실패이므로 그대로 남는다.
- 현재 상태를 다시 말하는 요청(같은 dataset의 `bindMarkData`, 같은 selector의 `highlightMarks`, 같은 mode의
  `layoutSeries` 등)은 `noChange(...)`(`reason: "no-change"`)로 거부하고 wrapper가 그대로 반환한다.
- 저자가 쓴 `edit*` 요청이 대상(`target`/`id`)만 말하고 변경을 하나도 말하지 않으면 그대로 반환한다. Action은
  `nothingStated(...)`(`code: "invalid-option"`, `optionPath`·`resourceId`·`reason` 없음)로 거부한다. Unknown option,
  invalid value, 특정 option에 대한 거부는 그대로 남는다. 한 action이 다른 action에 보낸 빈 edit와 primitive
  (`editSemantic` 등)는 거부를 유지한다(호출자가 검증에 쓸 수 있다).
- 개별 계약의 "최소 한 option이 필요하다"는 문장은 action 자신의 거부를 말한다. 저자가 직접 쓴 빈 호출은 위 규칙대로
  그대로 반환한다. 예외는 자신의 빈 거부를 아직 이렇게 표시하지 않는 plot editor(`editBoxPlot`, `editEndpointPlot`,
  `editECDFPlot`, `editRaincloudPlot`)와 regression editor다.
- Evidence: `test/unit/core/action-unchanged-requests.test.js`, `test/unit/actions/charts/unchanged-requests.test.js`.

## Later statements decide

같은 것을 두 번 말하면 나중 말이 정한다. 앞선 step을 지우는 호출을 먼저 요구하지 않는다.

- Constant와 encoding: mark property는 field encoding이나 constant 가운데 하나로 말한다. Encoding이 있는 property에
  constant를 말하면(`edit<Type>Mark({ fill | stroke | opacity | shape | strokeWidth | strokeDash })`,
  `editErrorBand({ fill })`, `editBoxPlot({ box: { fill } })`, size 뒤의 `encodeRadius({ value })`, Line·Tick color 뒤의
  `encodeStroke({ value })`) encoding과 conditional encoding, 더는 필요 없는 scale·legend를 놓아 주고 같은 요청을 다시
  말한다. 결과는 그 encoding 없이 constant만 말한 chart와 같다. Line·Area가 color field로만 series를 나누고 있었으면 그
  field를 `group`으로 옮겨 series 수를 유지한다. 구현은 한 곳이다: editor는 `encodedProperty(...)`
  (`reason: "encoded-property"`, `use: "<encoder>"`)로 거부하고 recovery(`constantReplacesEncoding`,
  `src/actions/encodings/encodedProperty.js`)가 답한다. Invalid constant는 계속 거부하고 encoding은 남는다.
  Evidence: `test/unit/actions/encodings/constant-replaces-encoding.test.js`.
- 반대 방향(constant 뒤의 field encoding)과 같은 channel의 재-encoding, 같은 field의 `filterMarks`, 같은 channel을
  덮는 `createLegend` block도 같은 뜻이다(ENCODINGS.md, MARK_SELECTION.md, LEGEND_AND_TITLE.md).
- 놓아 줄 수 없는 것은 다음 호출을 이름 붙여 거부한다(아래 Failure details의 `series-layout`,
  `selection-reference`, `shared-scale`). Evidence: `test/unit/actions/encodings/refusals-name-the-next-call.test.js`.

## Untargeted calls

- Target을 주지 않은 호출의 대상은 explicit → (아래 규칙) → current mark → unique eligible → ambiguity error 순서로 정한다.
- Mark와 그것을 설명하려고 덧붙인 것(source-owned label, plot이 소유한 stem·whisker·median·outlier, annotation, reference
  line, statistical reference)은 하나로 본다. Eligible layer가 모두 한 mark이거나 그 mark에 속하면 그 mark가 대상이다.
  방금 만든 부속물이 current mark여도 같다. 따라서 `encodeColor({ value })`, `encodeOpacity({ value })`,
  `orderCategories(...)`, `createMarkLabels()`, `createReferenceLine(...)`은 앞에서 label·annotation·reference line을
  추가했는지와 무관하게 같은 mark를 고친다.
- 부속물만 eligible한 호출(`editTextMark`, `layoutLabels` 등)은 기존대로 current → unique 순서다. 부속물의 색은 typed
  editor(`editTextMark({ fill })`)나 explicit target으로 바꾼다. 이전에는 `createMarkLabels().encodeColor(...)`가 label을
  칠했다. 이제는 source mark를 칠한다.
- 서로 다른 mark가 둘 이상 eligible하면 규칙은 적용되지 않는다(current mark, 없으면 ambiguity error).
- Shared owner: `selectImplicitLayer` (`src/selectors/layers.js`).
- Evidence: `test/contracts/append-only-editing.test.js`, `test/contracts/selectors.test.js`.

## Composition views

Composition(`hconcat`, `vconcat`)은 함께 그린 여러 chart다. View 이름(`target: { childPath }`) 없이 composition에 부른
unit action은 view마다 말한 것으로 읽는다.

- View는 composition을 이루는 unit program과 facet이다. Nested concat은 그 안의 view로 풀고, facet·grid·repeat은 한
  view다(요청을 자기 unit에 replay한다).
- 요청은 그것을 받아들이는 모든 view에 적용된다. 각 view의 immutable candidate에서 먼저 실행해 보고, 받아들인 view를
  explicit target list로 한 번에 dispatch한다(shared domain과 ancestor snapshot은 최종 상태에서 한 번 materialize).
  그래서 mark id·field·dataset을 이름 붙인 요청은 그것을 가진 view를 찾아가고, `removeGrid()`처럼 이름이 없는 요청은
  모든 view를 고친다. Trace에는 view가 적힌 explicit 형태가 남아 replay는 다시 추론하지 않는다.
- 어느 view도 받아들이지 않으면 거부한다. 모든 view의 message가 같으면 그 message와 details를 그대로 쓰고 `candidates`는
  view들이 내놓은 것을 합친다. 다르면 `<op> is not available on a composition ChartProgram: no view accepts it. <view>:
  <message> ...`이고 details는 `code: "incompatible-resource"`, `reason: "composition"`, `candidates`(view path)다.
- Composition을 스스로 읽는 `scope: "any"` action 가운데 concat에 대해 할 말이 없는 것(legend edit·removal, `reviseData`)은
  `reason: "composition"`으로 거부하고, recovery가 같은 규칙으로 view에 말한다.
- Composition 자신이 가진 것은 composition에 적용된다: title(`createTitle`·`editTitle`·`removeTitle`), layout
  (`editCompositionLayout`), theme·text metrics(모든 descendant), Canvas size(COMPOSITION.md).
- Shared owner: `dispatchToCompositionViews` (`src/actions/composition/views.js`), action 실행부의
  `registerCompositionViewDispatcher` (`src/core/action.js`).
- Evidence: `test/unit/actions/composition/composition-views.test.js`.

## Request invariants

- 어떤 action이었는지와 무관하게, author가 쓴 최상위 요청이 끝날 때마다 성립해야 하는 규칙은 한 곳에 등록한다:
  `registerRequestInvariant(fn)` (`src/core/action.js`). `fn(result, { source, operation, args })`는 result를 그대로
  돌려주거나 보완한 program을 돌려준다. 보완은 그 요청의 trace entry에 속한다. 중첩 호출과 scoped dispatch에서는 실행하지
  않는다(안쪽 호출의 결과는 바깥 요청이 끝날 때 한 번 본다). 할 일이 없을 때 싸야 한다.
- 한 action에만 해당하는 규칙은 `registerActionResultPolicy`, 요청을 다른 action으로 답하는 규칙은 `registerActionRoute`,
  action 자신의 거부를 받아 대신 답하는 규칙은 `registerActionRecovery`다. 특정 action 목록을 나열해야 성립하는 규칙을
  invariant로 쓰지 않는다.
- 현재 invariant: plot owner highlight가 소유자의 새 구성원을 포함한다(`extendGroupHighlights`, MARK_SELECTION.md).
- Evidence: `test/unit/actions/charts/box-highlight-carry.test.js`.

## Failure details

실패한 호출은 앞의 code를 읽지 않고도 다음 호출을 쓸 수 있을 만큼 말해야 한다. `getErrorDetails(error)`의 공통 field:

- `action`: 호출자가 부른 outermost action. `operation`: 실패를 관측한 innermost wrapped action. Action wrapper가 붙인다.
- `reason`: code를 좁히는 분류. 현재 `duplicate-resource`, `duplicate-id`(같은 id의 mark·dataset이 이미 있음),
  `missing-resource`, `mark-type`(target이 다른 mark type이며
  `markType`을 함께 싣는다), `encoded-property`(constant가 field encoding과 충돌; 호출된 action 자신의 거부면
  recovery가 encoding을 놓아 주므로 저자에게는 보이지 않는다), `series-layout`(active series layout의 group 제거,
  `use: "layoutSeries"`), `selection-reference`(stored selection이 읽는 encoding의 제거·교체,
  `use: "removeMarkSelection"`, `resourceId`는 selection id), `shared-scale`(다른 encoding이 읽는 scale의 type 변경,
  `resourceId`는 scale id), `no-change`(현재 상태의 재진술; 위 Requests that ask for nothing), `discrete-axis`, `selection-grain`,
  `composition`(composition의 어느 view도 요청을 받아들이지 않음), `facet-header-space`, `guide-space`, `outside-domain`(reference 값이 고정 domain 밖),
  `channel`(category order의 channel에 범주가 없음).
- `use`: library가 대신 부를 action을 알 때 그 이름(`editTitle`, `encodeColor`, `encodeStroke`, …).
- `candidates`: 선택 가능한 resource id(unknown scale의 scale 목록, unknown mark target의 후보 등).
- Message는 같은 내용을 문장으로 싣는다. 기존 message의 앞부분은 유지하고 안내는 뒤에 덧붙인다.
- `describeAction(program, { action, options, execute: true })`는 static check를 통과한 호출을 immutable program에서
  실제로 실행해 `execution` check를 `passed`/`failed`로 채운다. 실패하면 `applicability`는 `incompatible`이고 finding에
  message·`reason`·`operation`·`use`·`candidates`를 싣는다. `execute`를 생략하면 기존처럼 `not_run`이다.
- Evidence: `test/contracts/error-guidance.test.js`, `test/contracts/diagnostics.test.js`.
