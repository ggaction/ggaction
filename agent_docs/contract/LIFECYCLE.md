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
  `markType`을 함께 싣는다), `encoded-property`(constant가 field encoding과 충돌), `discrete-axis`, `selection-grain`,
  `composition`, `facet-header-space`, `guide-space`, `outside-domain`(reference 값이 고정 domain 밖),
  `channel`(category order의 channel에 범주가 없음).
- `use`: library가 대신 부를 action을 알 때 그 이름(`editTitle`, `encodeColor`, `encodeStroke`, …).
- `candidates`: 선택 가능한 resource id(unknown scale의 scale 목록, unknown mark target의 후보 등).
- Message는 같은 내용을 문장으로 싣는다. 기존 message의 앞부분은 유지하고 안내는 뒤에 덧붙인다.
- `describeAction(program, { action, options, execute: true })`는 static check를 통과한 호출을 immutable program에서
  실제로 실행해 `execution` check를 `passed`/`failed`로 채운다. 실패하면 `applicability`는 `incompatible`이고 finding에
  message·`reason`·`operation`·`use`·`candidates`를 싣는다. `execute`를 생략하면 기존처럼 `not_run`이다.
- Evidence: `test/contracts/error-guidance.test.js`, `test/contracts/diagnostics.test.js`.
