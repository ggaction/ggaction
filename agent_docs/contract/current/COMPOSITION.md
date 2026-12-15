# Current program composition actions

Returned facet/repeat children have closed action stacks, including when derivation is nested inside an edit. Subsequent child edits create top-level trace nodes.

Nested snapshots preserve complete child ancestry with collision-free graphic IDs. Each composition adds only its
own namespace prefix; existing identifiers are not encoded again. Identifier length grows linearly with ancestry.
Exact internal graphic ID spelling is not a public authoring option.

## Canvas size of a composition

Canvas의 `width`·`height`는 하나의 뜻만 가진다: 그림 전체의 크기다.

- Facet·facetGrid·repeatCharts는 한 chart를 여러 번 그린다. 그 chart의 Canvas 크기(저자가 준 값, 없으면 기본
  640×400)가 그림 전체이고 cell들이 gap·padding·header·legend·title을 뺀 나머지를 나눠 갖는다. Wrap(한 row),
  `columns` wrap, grid, repeat 모두 같다. 예: 기본 Canvas의 두 cell facet은 640×400이고 cell은 (640 − 16) / 2 = 312 폭이다.
- Cell 하나의 크기를 말하는 방법은 두 가지다: exact `plot` 크기, 또는 facet source에 말한 Canvas 크기
  (`editCanvas({ ..., target: { childPath: [...], facetSource: true } })`, `editFacetSource({ action: { method: "editCanvas" | "createCanvas", options } })`
  에 width/height/plot이 있을 때). 이때는 전체 크기 요청이 없고 그림은 cell과 그 room만큼 커진다.
- Concat(`hconcat`·`vconcat`)은 서로 다른 chart를 그리므로 각 view는 자기 Canvas 크기로 그려진다. Composition 자신에
  `editCanvas`/`createCanvas`로 준 width/height는 그 composition의 전체 크기이고 view들이 비율대로 나눠 갖는다.
- `editFacetSource({ program })`은 주어진 chart를 다시 facet하는 것이므로 그 chart의 Canvas가 전체 크기다.
- 요청된 전체 크기는 composition parent의 `materializationConfigs.canvas.requestedSize`에 저장되고, 모든 top-level
  요청 뒤에 다시 맞춘다(request invariant `holdComposedSizes`, `src/actions/composition/canvas.js`). 그래서 나중의
  title·legend·header·gap·padding·columns·`topLane`·data revision은 그림을 키우지 않고 cell에서 자리를 가져온다.
- 몫으로 그려지는 view(facet·grid·repeat의 cell, 전체 크기를 요청받은 composition의 chart view)의 Canvas는
  `materializationConfigs.canvas.shared: { width, height }`로 표시된다. 값은 그 view가 그림의 pixel 하나에서 갖는
  몫(step)이다: row가 6개인 facet의 cell은 `height: 1/6`, view가 n개인 concat의 view는 direction 방향으로 `1/n`(비율과
  상관없이 같다), 교차 방향과 말하지 않은 변은 1.
  몫 나누기 문맥(`sharing`/`asComposedShare`) 안에서 width·height를 받은 `editCanvas`가 표시하고, 처음부터 자기 몫과 같은
  크기인 unit은 `sizedForCells`가 표시한다. 저자가 view 자신에게 준 크기(`target: { childPath }`, facet source의 Canvas
  요청)는 표시를 지우고, exact `plot` Canvas는 표시하지 않는다. `layout: "strict"` view는 measured layout을 채택하지
  않으므로 아래 규칙을 타지 않고 자기 거부를 그대로 낸다.
- 표시된 view는 기본 layout에서 자기 몫을 다음 순서로 지킨다(`growShareStages`,
  `src/materialization/guides/adoptedLayout.js`). (1) 저자가 준 margin, (2) measured layout과 보통의 최소 plot
  (`min(160×120, 몫/2)`), (3) 같은 몫에서 최소 plot을 `LEAST_SHARED_PLOT`(16×12, `min(16×12, 크기/2)`)까지
  내준다. 이 단계는 margin을 이미 내준 layout에서만 푼다(저자가 준 margin을 최소값으로 지키는 layout은 다시 시도하지 않는다): plot은 guide가 남기는 가장 큰
  크기가 되고, 보통의 최소 plot이 들어가는 몫과 들어가지 않는 몫 사이에서 cell의 layout이 이어진다.
  (4) 그래도 그릴 수 없으면 모자란 변 하나만 키운다: 실패한 layout이 모자라다고 잰 변(재지 못했거나 두 변 모두면
  height) 먼저, 그 변만으로 안 되면 다른 변, 어느 한 변만으로도 안 될 때만 두 변. 먼저 찾은 변보다 다른 변이 그림의
  pixel을 더 적게 써서 view를 그리면(label을 벌리는 대신 돌리거나 줄바꿈하는 layout) 그 변이 자란다: step 하나가 그림의
  pixel 하나이므로 step 수를 비교한다. 키운 변은 그 view를 그리는 가장 작은
  크기다: step의 정수 배인 크기 중에서 잰 값을 먼저 시도하고 실패한 크기와 그려진 크기 사이를 이분한다
  (변마다 시도 4번, 이분 24번, 한 변 16384px 이하). 그림은 정수 pixel이므로 같은 크기로 자란 row 6개는 정수 pixel이
  되고, 그림은 view가 그려지는 가장 작은 정수 pixel 크기에서 1px 안에 있다(composition이 더하는 자리가 정수 pixel이면
  정확히 가장 작은 크기). 찾은 크기는 얼마나 작은 몫을 요청받았는지, 어떤 몫을 거쳐 왔는지에 달려 있지 않다. 그래서 view가
  필요한 것보다 작은 전체 크기는 모두 같은 그림이 되고(예: 한 column의 6 row가 700×635에서 그려지면 700×240,
  700×420, 700×634 요청은 모두 700×635), 그 크기 이상은 요청대로 지켜진다. Margin만으로 몫이 차는 Canvas(guide가 없는 view)도 같은 최소 plot과
  step으로 자란다. Facet cell은 facet이 그리는 chart가 같은 몫에서 이미 자란 크기를 다시 쓴다: 그 크기에서 그려지고
  한 step 작은 크기에서 그려지지 않으면 찾기를 반복하지 않는다.
- 그림이 한 변에서 요청보다 큰데 그 변을 붙드는 view가 이미 몫보다 자라 있으면(`heldByViews`: concat의 direction
  방향은 모든 view, 교차 방향과 facet track은 가장 큰 view; view가 composition이면 그 안의 view에 같은 규칙) 그 변은
  맞춰진 것이다: 더 작은 몫을 요청해도 같은 크기이므로 다시 나누지 않고, 다른 변은 요청대로 둔다. Concat의 direction
  방향에서 일부 view만 가장 작은 크기에 있으면 그 view는 크기를 유지하고 나머지 view가 남은 자리를 비율대로 나눈다.
  `facetGrid`의 track 수는 cell이 있는 조합의 수가 아니라 row·column 값의 수다.
- 그림은 요청보다 작게 맞춰지지 않는다(변마다). 몫 나누기가 그림을 요청 크기 이상(±0.5px)으로 그리는 한, 한 변을 요청
  아래로 내리는 몫 나누기는 받아들이지 않고, 요청 아래에 있던 변을 요청 이상으로 올리는 몫 나누기는 받아들인다(그 변은
  그때부터 pace 1로 다시 줄인다). 요청 아래인 변에 더 큰 몫을 주었는데 그림이 움직이지 않으면 view가 아닌 것(title,
  legend)이 그 변을 붙들고 있는 것이므로 두 배를 요청한다. 닿을 수 있는 크기에 틈이 있으면(layout이 바뀌는 경계) 그림은
  요청보다 작은 쪽이 아니라 요청 이상에서 찾은 가장 작은 크기가 된다.
- Title이 view를 지나가서 그림이 더한 자리(`holdCompositionTitle`의 `title.room`)는 view가 내줄 자리로 세지 않는다
  (`compositionTitleHold`, `src/materialization/compositionTitleHold.js`; 그 자리를 뺀 크기가 view가 만드는 크기
  `viewsSizeOf`다). 맞추기는 두 번 찾는다(`settle` → `search`): (1) view가 만드는 크기를 요청 크기에 맞춘다. Title은 plot
  영역에 붙어 있어 view를 줄여도 제자리에 남는 경우가 많으므로(그림이 title만큼 넓으면 view를 줄여도 좁아지지 않는다),
  그림 크기로 재면 view가 이유 없이 줄어든다. (2) 그러고도 title이 view를 지나가 그림이 요청보다 크면 그림 크기로 다시
  찾는다: view를 줄여 그림이 요청 쪽으로 오면(첫 view 쪽으로 지나간 title은 view가 들어온 만큼 따라 들어온다) 받아들이고,
  오지 않으면(마지막 view 쪽으로 지나간 title) view는 요청 크기를 나눈 그대로 남고 그림은 title이 지나간 만큼만 크다.
  그래서 title을 붙이거나 `alongOffset`·`maxWidth`·`align`으로 옮겨도 그림은 요청보다 작아지지 않고, title이 닿지 않는
  변은 요청 크기 그대로다. 예(200×140, margin left 80·right 20, 2 column, `spacing: "plot"`, gap 5): title을 붙이면
  200×140(title은 두 줄, cell은 147.5×61), `alongOffset` −10·10·−100은 200×140, 100은 253×140(cell 147.5×61 그대로),
  10000은 10153×140. Title이 없으면 두 크기가 같아 한 번만 찾는다.
- 위 규칙 밖에서 cell이 몫(share)으로 그려질 수 없으면(header·legend가 몫보다 큼 등) 그림은 그릴 수 있는 가장 가까운 크기가
  된다. 몫 나누기는 그림을 요청 크기에 더 가깝게(두 변의 차이 합이 0.5px 이상 줄고, 나눈 변마다 0.25px보다 더 가까워질 때) 만들 때만 받아들이고, 모든
  변을 함께 나눠도 가까워지지 않으면 각 변을 따로 시도한다: cell을 줄여도 가까워지지 않는 변(예: grid보다 긴 shared
  legend)은 cell 크기를 그대로 두고 다른 변만 맞춘다. 맞춘 크기는 요청된 것(전체 크기, view 자신의 크기와 그 크기가 주어진 방식)과 그려진 것에만 달려 있고, 그 그림에 이른 요청 순서에는 달려 있지 않다. 그래서 맞추기는 언제나 같은 시작 그림에서 출발한다: facet은 cell을 요청 크기에서 gap·padding만 뺀 plain cell share(`plainCellShare`, 처음 facet할 때 `sizedForCells`가 쓰는 몫과 같다)로 다시 그리고, cell이 그 몫으로 그려질 수 없거나 그릴 수 있는 plot을 남기지 못하면 요청 전체 크기에서 시작한다(이미 그 시작 크기를 요청받은 cell은 다시 그리지 않는다). 그 뒤 첫 몫 나누기는 plain share(요청 크기에서 composition이 더하는 자리를 뺀 몫)이고, 시작 전의 그림이 더 가까웠더라도 그 그림에서 찾기를 이어 간다. 그래서 첫 build, 같은 chart로 다시 build(`editFacetSource({ program })`), 같은 rows의 `reviseData`, `removeFacet()` 뒤 같은 facet, edit 뒤 그 반대 edit(legend를 지웠다 다시 붙이기 등), 저장·불러오기 뒤의 같은 요청은 모두 같은 크기가 된다. 그 뒤의 facet 몫은 cell이 마지막으로 요청받은 크기에서 다시 요청하고(guide 자리만큼 자란 cell도 더 작은 요청에서 같은 방식으로 자란다), 각 변은 나눈 몫에 비해 그림이 실제로 움직인 비율(pace, 0.1–1)을 배워 다음 몫을 그 비율로 요청한다. 가까워지지 않은 몫은 나누지 않은 변을 멀어지게 하지 않았으면 배운 pace로, 아니면 절반 길이로 다시 시도하고, 전혀 움직이지 않은 변은 거기서 멈춘다. 어떤 몫도 view에 그릴 수 없는 plot을 남기지 않는다: 폭이나 높이가 0 이하인 plot, view 자신의 최소 plot(`responsive.minPlotSize`)보다 작은 plot을 남기는 몫(`keepsItsPlot`)과 view가 거부한 몫은 거부된 것으로 보고 절반 길이로 다시 시도한다; 그래서 그림은 view에 필요한 만큼만 커진다. 처음 몫(`sizedForCells`)이 그런 plot을 남기면 facet은 unit 자신의 크기에서 시작한다. 한 번 맞추기는 plain share 뒤에 view를 최대 4번 다시 그린다. View 자신이 composition이면 바깥 composition이 나눠 준 몫을 다시 자기 view들에게 나눈다. Track 크기는 가장 큰
  cell로 잰다. 닿지 못한 그림은 찾은 가장 가까운 크기를 parent의 `materializationConfigs.canvas.settledSize`에 기록하고,
  그 뒤의 요청이 그림(graphic)을 바꾸지 않으면 다시 맞추지 않는다. 기록된 크기는 그 그림에만 해당한다: 다시 build한 그림이 우연히 기록된 크기와 같아도 다시 맞춘다(같은 내용이면 같은 크기로 끝난다). 요청이 cell이 담는 것을 바꾸면(guide·axes policy·columns·
  gap·header·legend·data 등 그려진 것이 달라지면) 기록된 크기와 상관없이 요청 크기를 향해 다시 맞추고, 더 가까운 몫 나누기가
  이긴다; 그래서 자리를 비우는 edit(`removeLegend` 등)은 그림을 요청 크기로 되돌린다. 한 요청 안에서 같은 요청 크기로 이미 맞춘
  그림은 다시 찾지 않는다. 이때 inspection은 `canvas-grown` finding("The composed Canvas grew from the requested W×H …")을
  남긴다. 저자가 말한 크기(`editCanvas`/`createCanvas` on the composition)를 view가 strict layout 때문에 거부하면 그
  거부를 그대로 던지고, 몫 나누기 중의 거부는 지금까지 찾은 가장 가까운 그림을 남긴다.
- 몫으로 나눈 크기는 저자가 unit에 준 크기가 아니므로 unit의 size mode(`auto`/`explicit`)를 유지하고, 다른 몫에서
  engine이 채택한 measured layout(`adoptedLayout`)은 다음 몫이나 `removeFacet`에서 버리고 저자가 준 margin에서 다시 푼다.
  이때 unit이 요청받은 크기(`requestedSize`)는 남긴다: 한 변만 다시 나누는 몫은 다른 변을 자란 크기가 아니라 요청받은
  크기에서 다시 푼다.
- Facet 생성은 unit을 먼저 자기 몫으로 맞춘 뒤 cell을 한 번 파생한다. 그 몫이 header·legend를 담지 못하면
  (`facet-header-space` 또는 guide-space 이유) unit 자체 크기로 구성하고 몫을 다시 나눈다.
- Evidence: `test/unit/actions/composition/facet-figure-size.test.js`,
  `test/unit/actions/composition/composed-space-fallbacks.test.js`, `test/unit/actions/composition/composition-views.test.js`.

### Formal values — whole size of a composition

| Value | Meaning |
| --- | --- |
| `materializationConfigs.canvas.requestedSize` (composition) | 요청된 전체 크기 `{ width?, height? }` |
| `materializationConfigs.canvas.settledSize` (composition) | 요청에 닿지 못한 그림이 맞춰진 크기 |
| `materializationConfigs.canvas.shared` (view) | `{ width, height }`, 각 값은 `(0, 1]`의 step. 몫으로 그려지는 chart view에만 있다 |
| `materializationConfigs.canvas.requestedSize` (view) | view가 요청받은 몫. 몫보다 자란 view에만 있다 |
| `LEAST_SHARED_PLOT` | `{ width: 16, height: 12 }` (`src/grammar/responsiveCanvas.js`) |

### Value coverage — whole size of a composition

- ✅ Covered: facet·facetGrid·repeatCharts·hconcat·vconcat × (담기는 크기, 짧은 그림의 6 row, 좁은 그림의 6 column; concat은
  8개 view도) × (title·legend 없음/있음)에서 지킬 수 있는 변은 요청 크기(±0.5px)이고 다른 변만 자란다; 자란 변을 3px 작게
  요청해도 같은 그림이다(facet과 concat은 맞춰진 크기 그대로와 1px 작은 요청도, 더 큰 요청은 요청대로); 요청 크기를 다시
  말하기, 다른 크기로 갔다 오기, title을 붙였다 떼기, 다른 크기로 build한 뒤 같은 크기 요청이 같은 크기다; 한 변만 찾은
  가장 작은 높이가 맞춰진 높이와 같다; grid의 track 수; concat에서 더 줄일 수 없는 view가 크기를 유지하고 나머지가 나눠
  갖는 것; strict unit의 facet은 크기와 거부(`Canvas vertical margins must be smaller than height.`, `label-overlap`)가
  그대로인 것.
- ✅ Covered (title): plot-spaced facet 200×140에 title을 붙이면 200×140이고 `alongOffset` −10·10·20·−100도 200×140;
  100은 높이 140·cell 그대로·폭만 title이 지나간 만큼; 150·400·10000도 폭 200 이상·높이 140; 옮겼다 되돌리면 같은
  graphic, 옮긴 채로 만든 title과 같은 크기; strict는 `Composition title places text outside the Canvas.`; facet·plot-spaced
  facet·facetGrid·repeatCharts·hconcat·vconcat 520×300 × (title, 긴 subtitle, ±60, +500, 가운데 정렬 `maxWidth` 700,
  나갔다 돌아오기, 붙였다 떼기)에서 어느 변도 요청보다 작지 않고 title이 닿지 않는 변은 요청 크기(±0.5px); left title을
  400 옮기면 폭은 그대로이고 높이만 자란다(facetGrid 제외: header 자리 경로).
- ⚠️ Not exact: margin을 내준 layout은 cell이 커질수록 top 자리를 plot에 내준다. Canvas spacing header가 그 top 자리에
  들어가는 cell 높이와 header lane이 필요한 cell 높이의 경계에서 그림 높이가 lane 높이만큼 한 번에 달라지므로, 그 사이의
  전체 크기는 어떤 몫으로도 닿을 수 없다. 그림은 요청보다 작지 않은 쪽에서 맞춰지지만 share-out 횟수 안에서 찾은 크기라
  가장 작은 크기가 아닐 수 있다(예: margin이 큰 unit의 2 column facet에 두 줄 title, 요청 높이 420 → 452; cell 140이면
  411, 141이면 439이고 그 사이의 높이는 없다). 같은 이유로 title을 더 멀리 옮겼을 때 그림이 더 좁아질 수 있다(위 예에서
  `alongOffset` 100은 253, 150은 231: 150에서는 margin을 내준 cell로 그린 그림이 요청 200 이상이라 그쪽이 가장 작다).
  Shared legend가 있는 `facetGrid`에 title을 붙이면 header 자리 경로의 단계 때문에 폭이 자란다(552×300 → 739×301,
  이번 변경 전과 같다). Header가 cell 옆자리에
  들어가지 않아 unit이 header 자리를 얻는 경로(`headerRoomAttempts`, `facet-header-space`)는 정해진 단계(폭 ×1.25·×1.5·…,
  높이 +48·+96·…)로 자리를 찾으므로, 그 경로를 탄 그림(예: legend 없는 좁은 column의 `facetGrid`)은 지킬 수 있는 변은
  지키지만 자란 변이 가장 작은 크기는 아니다. Label 맞춤이 크기에 대해
  단조롭지 않은 unit(어떤 폭에서는 그려지고 조금 더 넓은 폭에서는 그려지지 않는 경우)은 이분이 찾은 크기가 가장 작은
  크기가 아닐 수 있다.
- Evidence: `test/unit/actions/composition/whole-size-held-sides.test.js`,
  `test/unit/actions/composition/title-holds-whole-size.test.js`.

## Room inside facets and compositions

Facet cell과 composition child는 스스로 Canvas를 키우지 않는다. Owner가 방을 낸다. 규칙은 CORE.md의
"Space refusals on a default Canvas"와 같고, unit의 Canvas가 `layout: "strict"`이면 아래의 어느 것도 하지 않고
기존 메시지로 거부한다.

- 쓰인 대로 먼저: facet은 header와 guide를 쓰인 자리에 먼저 놓는다. 그 자리에 들어가면 geometry는 이전과
  완전히 같다. 들어가지 않을 때만 아래처럼 방을 낸다.
- Plot spacing의 `gap`은 최소 간격이다. 두 plot 사이에 서는 header와 각 unit이 남기는 guide(축·local legend)의
  실제 ink가 `gap`보다 크면 그만큼 벌린다. 저장된 `compositionSpec.gap`은 저자가 준 값 그대로다.
- Canvas spacing의 legacy header가 unit의 top margin에 들어가지 않으면(큰 `fontSize`, 회전, 여러 줄) unit이
  아래로 내려간다. Header는 row 위쪽의 쓰인 자리(`offset`)에 그대로 있고, plot은 header 아래로 header 글자 크기
  한 줄만큼 떨어진다. 같은 row의 cell은 같은 만큼 내려간다. Unit의 margin은 바뀌지 않고, lane의 높이는 전체 크기 안에서 cell이
  내준다("Canvas size of a composition"). 빈 문자열로 가린 header는 lane을 요구하지 않는다.
- `guides: { legend: "shared" }`의 legacy categorical shared legend(unit에 legend guide가 없어 facet이 color
  domain에서 직접 만드는 legend)의 자리는 전체 크기 안에서 cell이 내준다. Cell을 줄여도 legend가 들어가지 않는 변만
  합성 Canvas가 그만큼 넓어지고 길어진다(가장 가까운 크기, `canvas-grown`).
- 합성 Canvas(concat, facet, repeat)의 width/height는 정수 pixel이다. 내용이 정수가 아닌 크기를 요구하면 올림한다.
- Composition child는 기본 Canvas의 axis label 폴백(wrap → rotate/skip)을 그대로 쓴다. `align: "plot"`으로
  exact plot이 된 child도 strict가 아니면 같다.
- `legends: "collect"`로 모은 legend 중 같은 plot corner에 놓이는 것은 composition 방향으로 24px 간격을 두고
  나란히 놓는다. 같은 좌표에 겹쳐 그리지 않는다. `at`을 준 legend는 쓰인 자리 그대로다.
- Composition과 facet의 left/right title은 Canvas의 그 변 길이에 맞춰 줄바꿈한다(`maxWidth`가 authored된 경우 제외).
- Plot 옆(left/right)에 놓이고 plot을 따라 읽히도록 ±90° 회전한 role header가 쓰인 대로 들어가지 않으면, 그 header가
  가리키는 plot의 높이에 맞춰 word wrap한다(side title과 같은 줄바꿈; 긴 단어는 character fallback). 저자가 준 hard
  line은 유지한다. 들어가는 header는 한 줄 그대로이고 unit의 size는 바뀌지 않는다.
- Role header와 그 title의 `offset`은 최소 거리다. Plot spacing에서 unit이 남기는 guide(축 title 등)가 header가 선
  lane까지 나오면 회전한 header도 회전하지 않은 header처럼 그 guide 바깥으로 `offset`만큼 물러나고, 저자가 준
  `title.offset`은 물러난 header 바깥 8px보다 작을 때 그만큼 커진다. 저장된 offset은 저자가 준 값 그대로이며,
  guide가 lane에 닿지 않으면 쓰인 거리 그대로다.
- Parent title은 들어가지 않는다는 이유로 거부하지 않는다(facet·facetGrid·repeat·`hconcat`·`vconcat`과 그 중첩에 같은
  규칙). `maxWidth`가 없으면 composition이 주는 방에 맞춰 줄바꿈하되 단일 chart와 같은 하한(`MINIMUM_WRAPPED_TITLE_WIDTH`,
  96px)보다 좁게는 줄바꿈하지 않는다. 저자가 준 `maxWidth`는 지킨다. 그렇게 놓은 title/subtitle ink가 Canvas를 넘으면
  (figure보다 넓은 `maxWidth`, `alongOffset`, 96px 하한) 넘은 변의 padding을 넘은 만큼(올림)+inset 8만큼 늘려 layout을
  다시 푼다(`holdCompositionTitle`, 최대 4회, 한 변 16384px까지). 늘어난 몫은 저장하지 않으므로 title이 다시 들어가면
  (`removeTitle`, `editTitle({ alongOffset: 0 })`) 원래 크기로 돌아가고, 크기는 요청에만 달려 있다. 전체 크기를 요청받은
  그림에서는 이 자리를 view가 내줄 자리로 세지 않는다: view는 요청 크기를 나누고 title은 지나간 만큼만 더한다
  ("Canvas size of a composition"). 변 쪽으로 title을
  Canvas 밖까지 미는 음수 `offset`은 title을 그 변에 둔다(저장 값은 그대로). `layout: "strict"`를 요청한 view가 하나라도
  있으면(`asksStrictLayout`) 늘리지 않고 typed refusal을 던진다: Canvas 밖 ink는
  `Composition title places text outside the Canvas.` + `{ reason: "canvas-overflow", canvasOverflow, use: "editCanvas" }`,
  변을 넘는 음수 offset은 `Composition title offset places text outside the Canvas.` +
  `{ code: "invalid-value", reason: "canvas-overflow", optionPath: "offset", use: "editTitle", requiresExplicitCanvas: true }`.
  기본 layout에서 16384px로도 담지 못하면 앞의 message에 `{ use: "editTitle", requiresExplicitCanvas: true }`를 싣는다.
- 한 번만 그리는 legend(facet의 promoted shared legend와 authored parent legend, concat의 shared color legend)에 저자가 준
  바깥 `offset`은 최소 거리다. 그 거리에서 legend가 view가 남긴 축·label·header(자기 panel보다 넓어 plot 합집합 밖으로
  나온 header 포함)에 닿으면 닿는 것의 바깥 끝에서 `offset`만큼 떨어진 자리로 물러난다(`clearLegendOffset`,
  `src/layout/compositionLegend.js`; inferred offset과 같은 거리 규칙). 저장된 offset은 저자가 준 값 그대로다. Strict
  view가 있으면 물러나지 않고 기존 message에 `{ code: "invalid-value", reason: "guide-collision", optionPath: "offset",
  actual, limit, use: "editCanvas" }`를 실어 거부한다(`legendCollision`; `limit`은 닿지 않는 offset).
- Plot 안(`"top-right"` 등 corner, block anchor)에 둔 facet parent legend가 cell plot에 들어가지 않으면
  `facet`/`facetGrid`/`repeat` 생성은 unit을 거부가 말한 `plotShortfall`만큼 키워 다시 합성한다(`composeWithPlotRoom`,
  최대 4회; strict unit은 제외). Plot 사이의 축·header에 닿는 in-plot legend의 거부도 닿은 깊이를 `plotShortfall`로
  싣는다(`reachInto`, 더 작은 방향). Plot을 키워도 풀리지 않는 배치(legend가 plot과 함께 커지는 경우 등)와 생성 뒤의
  편집에서는 아직 방을 내지 않고 typed refusal(`reason: "guide-space"` 또는 `"guide-collision"`)로 남는다. Unit의 layout
  transaction에서 다시 실행한 요청이 거부가 아닌 오류로 끝나면 요청이 낸 원래 거부를 그대로 던진다
  (`replayInLayoutTransaction`).
- 유지하는 거부: `topLane: "shared"`의 title/header/plot 충돌, 줄바꿈하고 물러난 뒤에도 들어가지 않는 role header
  (`Facet role headers require sufficient non-overlapping reserved space.`), 방을 낸 뒤에도 남는 plot-spacing
  guide 충돌(`Plot spacing gap is too small for the retained facet guides or headers.`), header가 합성 Canvas의
  좌우로 나가는 경우(이때 `facet`/`facetGrid` 생성은 기존처럼 unit 폭을 넓혀 다시 시도한다), layout이 lane을 예약하지
  않는 자리(`at` 등)에 둔 shared legend가 합성 Canvas를 벗어나는 경우. Shared legend 거부는 `reason: "canvas-overflow"`와
  `canvasOverflow`(벗어난 변과 길이) 또는 `reason: "guide-collision"`을 싣는다.
- Evidence: `test/unit/actions/composition/composed-space-fallbacks.test.js`,
  `test/unit/actions/composition/facet-plot-spacing.test.js`,
  `test/unit/actions/composition/facet-header-rotation.test.js`,
  `test/unit/actions/composition/facet-field-titles.test.js`,
  `test/unit/actions/composition/facet-appended-edits.test.js`, `test/unit/actions/composition/facet.test.js`,
  `test/unit/actions/composition/facet-parent-legend.test.js`, `test/unit/layout/canvas-space.test.js`.

## Facet spacing policy

Unit이 `layout: "strict"`일 때 헤더 lane으로 plot gap이 부족하면 기존 오류 메시지를 유지하며 `getErrorDetails`에
`code: "invalid-value"`, `optionPath: "gap"`, 요청값 `actual`, 헤더의 최소 간격 `limit`을 제공한다.
이 하한은 guide 충돌까지 허용한다는 보장이 아니며 수정된 요청은 다시 검증한다. Strict가 아니면 `gap`은
최소 간격이다(위 "Room inside facets and compositions").

Facet, grid, repeat 및 facet의 `editCompositionLayout`은 `spacing: "canvas" | "plot"`을 받는다.
기본 canvas는 기존 cell Canvas 사이 gap이다. plot은 내부 data region의 grid track 사이 gap이며
child plot 크기는 유지한다. 바깥 여백은 각 방향 child margin의 최댓값을 외곽에 한 번 배정한다.
Role/legacy header의 긴 축은 plot에 맞추고, 수직 방향은 retained Cartesian/Polar/Parallel guide text와
local legend의 concrete ink 바깥에 offset만큼 배치한다. 내부 guide/header 예약은 gap 안에 들어가야 한다.
바깥 header lane은 inferred parent Canvas에 예약하며 child Canvas와 명시적 plot gap은 바꾸지 않는다.
남겨둔 축/범례/헤더가 다른 panel plot 또는 다른 panel guide와 겹치면 strict unit은 원자적으로 거부하고,
그렇지 않은 unit은 gap을 넓힌다.
Panel background는 plot 안에만 그려 인접 panel을 덮지 않으며 parent background가 외곽을 채운다.
Shared legend와 title의 parent 예약은 기존 규칙을 유지한다. Concat에는 spacing 옵션을 거부한다.
Evidence: `test/unit/actions/composition/facet-plot-spacing.test.js`, `test/unit/grammar/layout/facets.test.js`.
Guide text/header clearance and source-style replay: `test/unit/actions/composition/facet-guide-header-clearance.test.js`.

## Independent axis gaps

Facet, facetGrid, repeatCharts와 facet의 editCompositionLayout은 기존 숫자 gap 또는
정확히 `{x: NonNegativeFinite, y: NonNegativeFinite}`를 받는다. 숫자는 두 방향에 같은
간격을 적용하고 저장 표현·기본값·기존 오류를 유지한다. 객체는 두 축을 모두 명시해야 하며
partial/unknown key/비유한/음수 값은 거부한다. 객체 편집은 전체 교체이고 gap 생략은 보존이다.
Concat 생성·편집은 계속 숫자만 받는다. 한 행이나 한 열이어도 객체 양축을 모두 검증한다.

Canvas/plot spacing의 열 간격은 x, 행 간격은 y다. Content spacing의 가로·세로 retained
bounds clearance에 각각 적용한다. 기존 spacing/family 제한, 셀 순서, shared footer/legend,
header anchor, topLane, 제목, plot 크기, concrete overlap 검사는 바꾸지 않는다.
Plot header의 두 방향 최소 clearance를 각각 검사하며 큰 다른 축 값으로 상쇄하지 않는다.
객체 오류 상세는 `gap.x`/`gap.y`와 해당 요청값/최소값을 쓰고, 잘못된 객체 형식은 `gap`이다.
기존 scalar header 오류는 기존 `gap` 경로와 두 방향 중 큰 최소값을 유지한다.

`compositionSpec.gap`은 숫자 또는 두 키 객체 원형 그대로 한 번 저장한다. Object 입력은
구조 복사·freeze하고 편집·파생 replay·저장 복원에 보존한다. 객체 누적 좌표와 크기의 overflow는
거부하며 실패한 action은 이전 program과 trace를 변경하지 않는다.
Evidence: `test/unit/layout/facet-axis-gaps.test.js`,
`test/unit/actions/composition/facet-axis-gaps.test.js`,
`scripts/consumers/fixtures/facet-axis-gaps.ts`.

## Independent content flow

Wrapped `facet` and `repeatCharts` also accept `spacing:"content"`; keyed `facetGrid` rejects it.
Native retained marks, axes, local legends and individual headers determine independent plot origins.
The stable row-major logical order is unchanged even when plot origins in the same row differ.
Gap adds clearance between measured content; child plot dimensions and data remain unchanged.
`topLane:"shared"` remains exclusive to plot spacing. Content flow ignores track alignment because
it packs measured bounds rather than equal-size slots. Edits, source replay and persistence retain this policy.
Bottom outer X guides are detached from child viewports and placed at one common trailing body edge,
using the last logical occupied child in each column. Other component sides retain occupied-edge ownership.
Parent title/legend lanes and nested snapshots include these footer guides in their final bounds.

`guides.axes` accepts scalar `"each" | "outer"` or a nonempty object `{x?,y?}` with those modes.
Creation defaults omitted object channels to each; editing preserves their previous mode. Scalar edits reset
both channels. Stored objects contain both keys; unknown keys, empty objects and invalid modes reject.
Object policies require Cartesian coordinates; repeat rejects any outer channel. Existing scalar storage is unchanged.

Header `anchor:"view"` uses retained native body bounds, including axes, and excludes shared bottom footers.
It requires plot or content spacing. Existing `anchor:"content"` retains mark-only bounds and also accepts
content spacing. Both preserve long-axis plot alignment. Role titles keep their outer reservations.
Evidence: `test/unit/actions/composition/facet-content-flow.test.js`,
`test/contracts/facet-content-header-types.test.js`.

Content spacing에서 `anchor:"view"` header가 서는 기준선은 content flow가 그 cell을 pack할 때 쓴 것과 같은 선이다.
Flow는 각 cell의 view를 plot 원점에서 바깥쪽 정수 pixel로 올림해 pack한다(위·왼쪽은 `ceil(-top)`·`ceil(-left)`,
아래·오른쪽은 `ceil(bottom)`·`ceil(right)`). Header는 이 올림한 선에서 `offset`만큼 떨어진다. 올림하지 않은 view에서
재지 않는다. Header가 설 수 있는 네 변(top, bottom, left, right) 모두 같은 규칙이고 mark 종류와 무관하다.

- 결과: 한 cell의 guide나 mark가 plot 밖으로 소수 pixel만큼 나가도 header의 plot 쪽 변은 모든 cell에서 서로
  정수 pixel만큼만 다르다. Flow가 pack한 변을 한 선에 맞추는 cell들(둘째 row의 top, 둘째 column의 left)에서는
  header도 한 선에 선다. 첫 row와 첫 column은 flow가 plot 원점을 공유시키고, 셋째 row/column부터는 flow가
  column/row마다 따로 쌓으므로 앞 cell의 올림한 overflow 차이만큼 정수 pixel씩 다를 수 있다. Flow의 plot 원점
  규칙은 바꾸지 않는다.
- `offset`과 header 글자 extent의 합이 정수이면 plot 원점은 이전과 같다. 소수이면 flow의 올림 때문에 원점이
  최대 1px 달라질 수 있다.
- 바뀌지 않는 것: canvas/plot spacing은 정수 pack을 하지 않으므로 `anchor:"view"`가 올림하지 않은 view를 쓴다.
  `anchor:"content"`(mark와 plot만)와 기본 plot anchor의 geometry는 그대로다. Strict unit의 header 거부도 그대로다.
- 이 선은 저장하지 않는 derived geometry다. Immutable edit, source replay, `serializeProgram`/`deserializeProgram`은
  같은 header 위치를 다시 만든다.

Evidence: `test/unit/actions/composition/facet-view-header-edges.test.js`.

## Shared facet top lane

The existing `facet`, `facetGrid`, `repeatCharts`, and facet `editCompositionLayout` accept
`topLane: "stacked" | "shared"`. Omitted creation and explicit stacked retain the existing additive title/header
layout and store no field. Shared requires plot spacing and stores only `compositionSpec.topLane: "shared"`.
Edits that omit the option or pass undefined preserve it; explicit stacked removes it. Switching to canvas
spacing while shared requires stacked in the same call. Concat rejects this option, including stacked.

Shared uses the existing child top margin plus explicit parent padding for title and first-row top headers,
without adding those two reservations again. Child plot and Canvas sizes, internal row/header gap checks,
other header sides and existing shared-legend placement remain unchanged. Final concrete parent title, subtitle
and header text must fit the parent Canvas, clear child plots, each other, and retained visible text. Nested
Canvas translation, rotation and ancestor clipping use ordinary graphic bounds; empty or invisible text does
not occupy a lane. Insufficient space fails atomically without shrinking fonts, hiding endpoints, expanding
margins or relaxing standalone bounds. Existing stored policy survives layout, source, scale, guide, title,
header, theme, text-metric and editable-persistence replay.

Evidence: `test/unit/layout/facet-top-lane.test.js`, `test/unit/actions/composition/facet-top-lane.test.js`,
`test/contracts/facet-top-lane-types.test.js`, and `test/charts/facet-shared-top-lane/`.

## Unit actions appended to a composition

- Facet, facetGrid, repeatCharts의 결과는 하나의 source unit을 여러 번 그린 것이다. 그 composition에 scope가 `unit`인
  public authoring action을 직접 호출하면 `editFacetSource({ action: { method, options } })`와 같다. 즉 action은
  retained source unit에 실행되고 recipe가 다시 적용된다. Trace에는 `editFacetSource` 아래에 원래 action이 남는다.
  `unit.edit(...).facet(...)`과 `unit.facet(...).edit(...)`은 같은 cell을 만든다. Source unit에서 action은 저자가 쓴
  독립 request로 실행되므로 request 정책(새 encoding을 따르는 legend, route, 자리를 내는 재시도, invariant)이 facet이
  없을 때와 같다. 그래서 `chart.facet(...).edit(...).removeFacet()`은 `chart.edit(...)`과 같다.
- 위임은 top-level 호출에만 적용되고 `editFacetSource`가 받지 않는 primitive/materialization 함수는 기존처럼 거부한다.
  Scoped target(`target: { childPath }`)과 composition-scope action의 동작은 바뀌지 않는다.
- Concat·layer처럼 서로 다른 child를 가진 composition은 어느 view를 고칠지 정할 수 없으므로 거부한다. Message는
  `target: { childPath: ["<first child>"] }`를 안내하고 details는
  `{ code: "incompatible-resource", reason: "composition", candidates: [child ids] }`이다.
- Facet header는 각 child plot 위, source unit의 top margin에 놓인다. Unit에 그만큼의 자리가 없으면(예: `fitCanvas()`로
  guide에 맞춘 unit, guide가 margin을 다 쓴 작은 unit, panel보다 넓은 header text) 기본 layout에서는 unit을 header가
  들어갈 때까지 키워 다시 구성한다. 순서는 top margin과 높이(unit의 margin·guide·읽을 수 있는 plot이 함께 들어가는
  높이까지 단계적으로), 그다음 폭(header가 panel보다 넓은 경우, explicit width이고 exact plot이 아닐 때)이다. 이미
  자리가 있는 unit은 크기가 바뀌지 않는다. `facet`·`facetGrid`와 그 replay(`editFacetSource`, facet 위의 unit action)에
  같은 규칙이 적용된다(`withHeaderRoom`, `src/actions/facets/actions.js`). Facet에 덧붙인 top-level 요청(큰 header,
  header lane, title 등)이 cell의 몫으로는 header 자리가 없어 실패하면, 같은 순서로 cell에 자리를 낸 뒤 그 요청을 다시
  실행하고 그림은 가장 가까운 크기가 된다(request recovery `recoverFacetRoom`). 그래도 안 되거나 `layout: "strict"`이면 기존
  오류를 `{ reason: "facet-header-space" }`와 함께 던진다.
- Composition title: author가 `maxWidth`를 주지 않은 top/bottom title은 child 배치가 정한 composition 폭 안에서
  (정렬 기준인 plot 영역의 변·중심에서 Canvas 끝까지, inset 8) 줄바꿈하고 layout을 그 높이로 다시 푼다. 폭에 들어가는
  title은 한 줄 그대로이며 `maxWidth`가 있으면 그 값을 따른다(`compositionTitleRoom`,
  `src/materialization/compositionTitle.js`). facet·facetGrid·repeat와 `hconcat`·`vconcat`에 같은 규칙이 적용된다
  (`facetLayoutAround`, `prepareCompositionSnapshots`). 폭을 넘는 `maxWidth`를 준 title은 거부하지 않고 Canvas가 그
  변으로 자란다("Room inside facets and compositions"의 parent title 규칙, `holdCompositionTitle`).
  Evidence: `test/unit/actions/composition/facet-space.test.js`, `test/unit/actions/composition/concat-title-wrap.test.js`,
  `test/unit/actions/composition/composed-title-fit.test.js`,
  `test/unit/actions/composition/facet-title-fit-few-columns.test.js`,
  `test/unit/actions/composition/facet-title-fit-many-columns.test.js`.
- Facet 위의 legend 요청: parent legend가 없는 facet(`guides.legend: false`)에서는 각 panel이 unit의 legend를 그린다.
  이때 `editLegend`·focused legend editor·`editLegendBlock`·`removeLegend`는 그 legend에 대한 요청이므로
  `editFacetSource({ action })`와 같이 unit을 고치고 facet을 다시 구성한다. Parent legend가 있으면(`"shared"` 또는
  authored) 지금처럼 parent owner를 고친다. Unit action을 template에 적용할 때 template은 자기 guide layout을 직접
  맞춘다(facet의 지연된 layout 검사 context를 물려받지 않는다).
- Evidence: `test/unit/actions/composition/facet-appended-edits.test.js`,
  `test/unit/actions/composition/facet-space.test.js`.

## `facet`

- Signature: `facet({ id?, field, data?, values?, columns?, gap?, spacing?, topLane?, align?, padding?, scales?, guides?, headers? })`.
- `field` is required. Omitted `data` resolves only when every eligible repeated layer has one unique common row-preserving ancestor.
- Explicit `data` may also select a materialized fold or aligned-array flatten snapshot that is an ancestor of every repeated layer. Cells filter that snapshot and replay only its descendants; raw rows and the original expansion definition/materialization remain intact. Fold and flatten stay cardinality-changing transforms, omitted inference is unchanged, and other statistical anchors remain unsupported. Missing/noncommon/nonmaterialized boundaries and absent fields fail atomically. This also applies to explicit `facetGrid.data`. Data revisions rebind the stored partition snapshot through the existing retained-template DAG; changing the expansion definition can explicitly select its new snapshot in a new composition. Evidence: `test/unit/actions/composition/fold-facet-partition.test.js`, `test/unit/grammar/facet-dependencies.test.js`.
- Supported sources are complete Cartesian point, line, area, histogram bar, aggregate bar, ranged bar, rule, data-bound text,
  regression, density, interval/error-band, and box-plot programs; Polar Point, Line, direct Arc, Pie, Rose and Radar;
  and Parallel-coordinate programs whose visible layers share one valid partition anchor and one coordinate family.
- Independent Cartesian text requires x/y scale bindings and a text encoding. Its data must share the partition ancestor; filtered label datasets replay per cell. Empty label subsets retain sibling marks without fabricating labels. Attached labels remain source-dependent.
- Literal annotations with datum x/y/text decorate the primary coordinate family, including Polar and Parallel facets. They retain their own validated coordinate and scale bindings without establishing a competing family or making an otherwise empty facet populated. A text-only program still treats those text layers as primary.
- Evidence: `test/unit/actions/composition/facet-text.test.js`.
- Facet values use source first-appearance order. Explicit `values` is a unique observed-value list whose exact order controls
  child, header and layout order. Omitted `columns` creates one row; a positive integer wraps cells row-major.
- The unit's Canvas size is the whole figure; the cells share it ("Canvas size of a composition").
- Facet 위의 `facet`·`facetGrid`·`repeatCharts`(직접 호출 또는 `editFacetSource({ action })`)는 같은 chart의 다른 facet이다:
  다른 create-over-existing처럼 뒤 요청이 앞 facet을 고친다. Partition(field, values, rows/columns, data, repeat fields)은
  새 요청이 정하고, 그 밖의 결정은 새 요청이 다시 말하지 않으면 유지한다: id, gap, align, padding, spacing/topLane(grid가
  받지 않는 `"content"` 제외), wrap `columns`(cell보다 적을 때만), 새 family에 유효한 axes policy, legend(shared 또는 authored),
  사용 중인 scale policy(반복 channel의 policy 제외), header 설정(grid가 아니면 row role은 기본값, grid의 column side는
  top/bottom만), parent title, 전체 크기 요청. 유지할 수 없는 결정은 거부하지 않고 버린다(이 요청이 말한 것이 아니므로).
  결과는 source chart를 한 번 facet한 것과 같고 trace는 `editFacetSource` 아래의 새 facet action이다. 실패하면 앞 facet은 그대로다.
- Data revision(`reviseData` 등)에서 저자가 고르지 않은 partition은 revised data를 따른다: 관측된 순서와 같던 values는 새
  관측값으로 바뀌어 새 값은 cell을 더하고, 저자가 고른 values는 그대로이며, 한 row facet은 한 row로 남는다. Grid의 각
  role도 같다. Evidence: `test/unit/actions/composition/facet-figure-size.test.js`,
  `test/unit/actions/composition/facet-revision.test.js`.
- Omitted scale policies are shared unless another explicitly selected channel uses the same physical scale. In that case omitted aliases inherit its policy transitively; two explicitly contradictory policies still reject. `x`, `y`, `xOffset`, `yOffset`, `theta`, `r`, `color`, `stroke`, `size`, `shape`,
  `opacity`, `strokeDash`, and `parallelDimensions` accept `"shared" | "independent"` when the role is used. Public
  `r` resolves the semantic `radius` binding; `radius` is not an accepted facet-policy alias. The single
  `parallelDimensions` policy applies separately to every dimension scale and never unions different dimensions.
  Explicit semantic domains override either policy. Histogram children share one bin-boundary set only when x is shared.
- Box-plot body, whisker/cap/median rules, and outliers consume the same resolved facet scales;
  component or highlight rematerialization must not replace shared domains with cell-local domains.
  Evidence: `test/unit/actions/composition/facet-box-geometry.test.js`.
- 각 cell의 명시적 tick/label/grid values는 해결된 domain과 교집합으로 파생한다. 원본 guide intent는 parent에 보존하므로 shared policy로 돌아가면 전체 선택이 복원된다. Unit의 잘못된 명시적 값 검증은 그대로 유지한다.
- Filter, regression, density, interval, box-summary, and box-outlier dependencies replay topologically from each
  filtered cell source through `replayDerivedData`. Every affected layer is explicitly rebound through
  `rebindLayerData` before one deduplicated rematerialization plan runs.
- `markFilter`도 partition source에 target mark를 먼저 rebind/materialize한 뒤 같은 selector recipe를
  실행한다. 빈 결과의 shared-scale cell은 유지하며 원본 filter/remove 이력은 바뀌지 않는다.
- `guides.axes` is `"each"` by default. `"outer"` keeps x axes on the bottommost occupied cell in each column and y
  axes on the leftmost occupied cell in each row, including an incomplete final row. Polar theta/radius and Parallel
  dimension axes remain child-local; requesting `"outer"` for either family is an atomic error.
- `guides.legend` is `false` by default. `"shared"` promotes compatible categorical, gradient, discretized-color,
  size, or opacity recipe to a parent-owned concrete guide. Independent or otherwise incompatible child guide
  definitions are rejected before a facet result is returned. Promotion preserves the concrete child legend's
  configured `"left" | "right" | "top" | "bottom"` edge and the horizontal alignment of top/bottom legends. The
  promoted outside legend uses its existing recipe offset from the translated child-plot union, rather than adding
  another lane beyond the explicit child Canvas margins. Omitted offsets clear the actual retained axis/header
  lane; an explicit offset is the least distance: where it would put the legend on retained text the legend is
  placed that offset beyond the text, and only a strict unit rejects the collision atomically
  (`reason: "guide-collision"`, `optionPath: "offset"`, `limit`, `use: "editCanvas"`; evidence:
  `test/unit/actions/composition/parent-legend-clearance.test.js`). Explicit child Canvas dimensions
  and margins remain unchanged. The inferred parent Canvas contains both the child snapshots and the occupied
  legend bounds, translating the complete child layout when a left/top guide needs additional space. Shared side legends align their complete occupied top (including border strokes) to the translated child-plot union top; parent titles and headers do not set this anchor. This also applies to inferred categorical shared legends and layout/guide-policy replay. An inferred legacy
  categorical legend defaults to `"right"`; the legacy shared-string policy has no separate position input.
- When shared-string inference finds continuous or discretized color/stroke on one eligible target, it creates independent native channel owners instead of an ordinal series. Remaining ordinal color/stroke/shape/strokeDash channels keep their compatible categorical block. Multiple numeric blocks retain their own scale and automatic samples; the private capture Canvas may grow to hold them, without resizing child plots. Explicitly authored child owners continue through the existing promotion path. Evidence: `test/unit/actions/composition/facet-legend-scale-inference.test.js`.
- `guides.legend: LegendOptions` directly declares one parent guide. Its target names the source template mark; omitted target must be unique. Unit defaults apply independently of incidental child legend styles. Final placement uses the bounding rectangle of occupied child inner plots, including gaps. Corners and free `at` must fit that union; outside groups use actual retained guide lanes and the inferred parent Canvas. Child Canvas sizes/margins remain unchanged. Family validation, grouped/local placement, combined mappings, borders and samples reuse the unit owners.
- `editLegend`, focused legend editors, `editLegendBlock` and `removeLegend` accept facet/facetGrid/repeat parents. With a shared or authored parent owner they edit that owner; with none (`guides.legend: false`) they edit the unit's legend that every panel draws and replay the facet. Concat rejects. `createLegend` stays unit-only; use `editFacetGuides({legend:{…}})` to declare a missing parent owner. Source mark/channel selectors retain their unit closed contracts. A focused edit of `"shared"` normalizes the current native owner while preserving automatic title/sample/offset flags. Partial removal retains other blocks; final removal sets false and cannot resurrect on replay.
- Authored intent is owned once by `compositionSpec.facet.guides.legend`. Public input remains closed `LegendOptions`; returned/imported authored state uses a private closed tagged block normal form. Parent native guide configs/graphics are derived from it. Child templates/programs do not store parent intent. False clears the parent owner, shared resets template promotion/inference, and another object replaces the declaration. Scale/data/source/theme/text metrics/headers/layout/persistence replay must preserve all authored settings or fail atomically on incompatible bindings, independent appearance scales, recipe changes, overflow or occupied-text collision. Existing no-override shared-string rendering remains unchanged.
- A `combine: "color-size"` parent block retains both native color/size scale IDs, the identical numeric endpoint domain, samples and optional point clipping. Its color and size selectors address one owner. Editable persistence validates both scale references and the native combined guide meaning; partial removal clears that owner while preserving sibling blocks, and final removal cannot restore it during reflow.
- Evidence for authored parent lifecycle: `test/unit/actions/composition/facet-parent-legend.test.js`, `test/contracts/named-cartesian-axis-types.test.js`. Normalized internal shape is an implementation contract, not a new accepted public input vocabulary.
- The result is a composition parent whose `children` retain immutable filtered programs and whose `graphicSpec` contains the complete namespaced nested-Canvas snapshot.
- Canonical title order is `.facet(...).createTitle(...)`. A valid title authored before `facet` is promoted once to the parent.
- Parent title alignment uses the translated child-plot union. The existing signed `alongOffset` shifts every
  painted title/subtitle line horizontally from that anchor on creation, editing, title promotion, and layout/scale/guide replay.
  Painted text that would leave the composed Canvas makes the Canvas grow on that side (strict units reject it
  atomically with `reason: "canvas-overflow"`); no title is clipped or hidden. Valid omitted-offset
  output is unchanged. Evidence: `test/unit/actions/composition/facet-title-along-offset.test.js`,
  `test/unit/actions/composition/composed-title-fit.test.js`.
  Legacy facet headers remain one item per cell and
  align to each translated child plot. Explicit row/column role headers align to the occupied translated plot union
  for their row or column; neither long-axis anchor uses the child Canvas, axis-reserved margin, facet padding, or
  shared legend extent.
- Empty-string facet values remain semantic values and render with the deterministic visible header `(empty)`.
- Facet child cardinality는 공통 generated-item 한도 `10,000`을 적용하며 child derivation 전 `partitionRows * childCount <= 10,000,000`
  work budget을 검증한다.
- Facet materialization fails atomically when a header leaves the composed Canvas sideways or intersects another
  header, when a strict unit's header intersects its child plot, or when a shared legend that the layout cannot
  hold leaves the composed Canvas (see "Room inside facets and compositions"). Legacy outside promotion cannot intersect the child-plot union; authored corners/free placement may overlap marks while retaining axis/header clearance.

### Formal values — `facet`

- Implemented: `facet({ id?: UserId; field: NonEmptyString; data?: ExistingDatasetId; values?: NonEmptyUniqueObservedScalarArray; columns?: PositiveInteger; gap?: NonNegativeFinite | { x: NonNegativeFinite; y: NonNegativeFinite }; spacing?: "canvas" | "plot" | "content"; topLane?: "stacked" | "shared"; align?: "start" | "center" | "end"; padding?: NonNegativeFinite | Partial<FourSidePadding>; scales?: Partial<Record<FacetScaleChannel, "shared" | "independent">>; guides?: { axes?: "each" | "outer" | { x?: "each" | "outer"; y?: "each" | "outer" }; legend?: false | "shared" | LegendOptions }; headers?: FacetHeadersOptions }): ChartProgram`.
- Implemented non-Cartesian families: Polar Point/Line/direct Arc/Pie/Rose/Radar and Parallel coordinates.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `facet`

- ✅ Covered: source and value inference, explicit common ancestor, one-row and wrapped layout,
  point/histogram/aggregate/ranged-bar eligibility, regression/density/interval/box dependency replay,
  shared/independent continuous domains,
  explicit-domain precedence, shared ordinal order, shared/independent histogram policy, parent categorical legend,
  parent gradient/discretized/size/opacity legends, occupied-edge outer axes, title promotion, child-plot-aligned
  four-edge parent title with an outer reserved lane, and headers, empty-string header display, renderer isolation, layout rematerialization, immutable
  base/children, four-edge shared-legend placement and layout-edit preservation, incompatible guide, invalid
  channel, dependency, and ambiguous-source rejection; Polar theta/radius and Parallel dimension domains, local Pie
  denominators, local frames/axes, attached-label replay, transform-produced empty cells, and non-Cartesian outer-axis
  rejection; content-spaced view headers on the whole-pixel packed edge of every side; a parent title held inside
  the Canvas at every position/alignment with `maxWidth`, `offset` and `alongOffset` (1/2/3/4 columns × shared/independent
  scales × each/outer axes × legend on/off), edit-order independence of the settled size, explicit legend offsets as
  least distances on all four edges, in-plot parent legend room at creation, and the strict typed refusals
  (`canvas-overflow`, `guide-collision`) with their `use` calls.
- Evidence: `test/unit/actions/composition/composed-title-fit.test.js`,
  `test/unit/actions/composition/facet-title-fit-few-columns.test.js`,
  `test/unit/actions/composition/facet-title-fit-many-columns.test.js`,
  `test/unit/actions/composition/parent-legend-clearance.test.js`,
  `test/unit/actions/composition/facet-view-header-edges.test.js`,
  `test/unit/grammar/facets.test.js`, `test/unit/grammar/facet-dependencies.test.js`,
  `test/unit/grammar/facet-scales.test.js`, `test/unit/actions/composition/facet-derivation.test.js`,
  `test/unit/actions/composition/facet.test.js`, `test/unit/actions/composition/facet-derived-families.test.js`,
  `test/unit/actions/composition/facet-editing.test.js`,
  `test/unit/actions/composition/facet-shared-legend-placement.test.js`,
  `test/unit/actions/composition/facet-legend-families.test.js`,
  `test/unit/actions/composition/polar-facets.test.js`,
  `test/unit/actions/composition/parallel-facets.test.js`,
  `test/contracts/polar-parallel-facets.test.js`, `test/charts/cars-origin-scatterplot-facet/facet-variants.test.js`,
  `test/charts/cross-feature-integration/variants/facet-resolution/public.test.js`.

### Initial header styles

- `facet`, `facetGrid`, `repeatCharts` accept `headers?: FacetHeadersOptions`.
  Common appearance/map options match `editFacetHeaders` without `role` or `side`;
  optional `row` and `column` objects match that editor without `role`.
- Common defaults apply first, then explicit role overrides. Role/side eligibility,
  label-map resets, measured layout and atomic rejection match the editor below.
  Explicit initial styles remain authored overrides across themes and source replay.
- Omission retains legacy defaults. Row intent requires a two-field grid. Initial
  options are stored in the existing facet header config, with no second state owner.
- Evidence: `test/unit/actions/initial-facet-headers.test.js` compares initial
  construction with create-then-edit for facets, grids, and repeats.

## `facetGrid`

- Signature: `facetGrid({ id?, data?, rows, columns, combinations?, gap?, spacing?, topLane?, align?, padding?, scales?, guides?, headers? })`.
- `rows` and `columns` each require a different source field and accept an optional unique observed `values` order.
  Omitted orders use first appearance independently on each field.
- `combinations: "observed"` is the default. It creates only observed pairs while retaining their true row and column
  coordinates, so missing pairs do not compact the grid. `"full"` creates the Cartesian product and represents an
  unobserved pair as a named Canvas child with the original semantic layers and coordinate plus canonical empty mark
  graphics. Shared or explicit domains materialize child-local guides in that slot. An independent automatic domain
  that has no final values is rejected instead of inventing a fallback domain.
- Stable child IDs are `${id}-row-${rowIndex + 1}-column-${columnIndex + 1}`. Canonical state stores both ordered
  domains, every child's scalar pair, coordinate and empty status. Headers display `rowValue · columnValue`.
- Scale, guide, derived-data, title/header, renderer, child/work-budget and immutable-failure policies are the same
  owners as one-field `facet`. Shared domains are resolved from populated cells; blank cells do not invent values.

### Formal values — `facetGrid`

- Implemented: `facetGrid({ id?: UserId; data?: ExistingDatasetId; rows: { field: NonEmptyString; values?: NonEmptyUniqueObservedScalarArray }; columns: { field: NonEmptyString; values?: NonEmptyUniqueObservedScalarArray }; combinations?: "observed" | "full"; gap?: NonNegativeFinite | { x: NonNegativeFinite; y: NonNegativeFinite }; spacing?: "canvas" | "plot"; topLane?: "stacked" | "shared"; align?: CompositionAlign; padding?: CompositionPaddingInput; scales?: FacetScaleResolutions; guides?: FacetGuideOptions; headers?: FacetHeadersOptions }): ChartProgram`.
- Implemented for the same Cartesian, Polar and Parallel families and policies as `facet`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `facetGrid`

- ✅ Covered: exact row/column order, observed holes, full empty cells with retained semantics/coordinates/local guides,
  stable IDs, stored coordinates, shared and independent domains, all seven non-Cartesian family empty graphics,
  source replay, header/title policy, layout, immutable rejection, Canvas and renderer output.
- Evidence: `test/unit/actions/composition/facet-grid-repeat.test.js`,
  `test/contracts/composition-family-matrix.test.js`,
  `test/contracts/polar-parallel-facets.test.js`.

## `repeatCharts`

- Signature: `repeatCharts({ id?, target?, channel, fields, columns?, gap?, spacing?, topLane?, align?, padding?, scales?, guides?, headers? })`.
- Repeats one complete direct-source mark by replacing an eligible field role across an ordered unique field list.
  Cartesian marks accept `x` or `y`; Polar Point/Line/direct field-bound Arc/Rose accept `theta` or public `r`; Parallel
  coordinates accept `{ parallelDimension: field }` and replace exactly that dimension while preserving its position,
  field type, custom title, sibling dimensions, key and missing-value policy. Omitted `target` requires exactly one
  eligible primary mark. Attached Text labels and statistical-reference dependents owned by that target replay with it;
  unrelated layers are rejected.
- Pie and Radar reject raw theta/r replacement because those facades own different semantic roles. Composite
  statistical owners and derived target datasets are also rejected rather than partially or textually rewritten.
- Stable child IDs are `${id}-field-${index + 1}` and headers are field names. The repeated channel defaults to
  independent domains; explicit shared policy uses the deterministic union across all repeated fields. Other used
  channels follow the ordinary facet defaults and a compatible non-repeated legend may be parent-owned.
- Axes remain per cell because repeated fields can have different units and titles. `guides.axes: "outer"` is rejected
  both at creation and later guide-policy editing.

### Formal values — `repeatCharts`

- Implemented: `repeatCharts({ id?: UserId; target?: EligibleDirectMarkId; channel: "x" | "y" | "theta" | "r" | { parallelDimension: NonEmptyString }; fields: NonEmptyUniqueFieldTuple; columns?: PositiveInteger; gap?: NonNegativeFinite | { x: NonNegativeFinite; y: NonNegativeFinite }; spacing?: "canvas" | "plot" | "content"; topLane?: "stacked" | "shared"; align?: CompositionAlign; padding?: CompositionPaddingInput; scales?: FacetScaleResolutions; guides?: FacetGuideOptions; headers?: FacetHeadersOptions }): ChartProgram`.
- Explicitly rejected: Pie/Radar raw positional-role replacement, composite statistical roles, derived target datasets,
  two-dimensional repeat matrices, and outer axes.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `repeatCharts`

- ✅ Covered: x/y/theta/r/parallelDimension role replacement, independent/shared domains, exact order and IDs,
  Parallel sibling/title/scale preservation, attached-label replay, explicit Pie/Radar rejection, shared categorical
  legend, source replay, scale-policy edit, outer-axis rejection and strict types.
- Evidence: `test/unit/actions/composition/facet-grid-repeat.test.js`,
  `test/unit/actions/composition/non-cartesian-repeat.test.js`,
  `test/contracts/composition-phase10-types.test.js`,
  `test/contracts/polar-parallel-facets.test.js`.

## `editFacetSource`

- Signature: `editFacetSource({ program })` 또는 `editFacetSource({ action: { method, options? } })`.
- `describeAction`의 facet/facetGrid preflight는 같은 pure dependency planner로 partition ancestry를 검사하며 action을 실행하지 않는다.
- 두 입력은 상호 배타적이다. `action`은 retained source unit에 실제 wrapped chart-authoring 함수를 한 번 실행한 후 기존 facet/grid/repeat recipe를 다시 적용한다. Primitive, materialization, composition 함수와 알 수 없는 함수는 거부한다. Full-data item과 원래 axis config를 복원하므로 partitioned seed child의 item grain이나 outer-axis 생략을 source 의미로 사용하지 않는다. 새로운 label/statistical-reference config를 보존하고 전체 transaction은 하나의 `editFacetSource` trace node이다.
- Requires a facet, grid or repeat parent and one complete unit `ChartProgram`. It reapplies the current partition or
  repeat recipe to the revised unit while preserving explicit value/field order, IDs when the recipe cardinality is
  unchanged, layout, scale/guide policy, parent header styling and parent title.
- The stored partition dataset ID, ordered domains and repeat fields are part of that recipe. Values the author chose
  must remain observed in the revised source; values that followed the data (the observed first-appearance order) follow
  the revised source, so a new value adds a cell. Changing the partition field, a dataset ID or the repeated field list is
  a facet over the facet (`facet`·`facetGrid`·`repeatCharts`), which revises it.
- `{ program }`은 그 chart를 다시 facet하는 것이므로 그 chart의 Canvas가 전체 크기다. `{ action }`은 지금의 전체 크기를
  유지하고, 그 action이 Canvas width/height/plot을 말하면 cell 하나의 크기이다("Canvas size of a composition").
- Validation and all cell derivation occur on an immutable branch. A missing field/target, unsupported family,
  incompatible guide or incomplete program leaves both the previous parent and caller program unchanged.

### Formal values — `editFacetSource`

- Implemented: `editFacetSource({ program: CompleteUnitChartProgram } | { action: { method: PublicUnitActionName, options?: object } }): ChartProgram`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editFacetSource`

- ✅ Covered: one-field, grid and repeat recipe replay, revised rows under retained Cartesian/Polar/Parallel domains,
  stable policy and IDs, attached-label/selection/placement/theme/style preservation, revised-unit Canvas replay,
  title/header preservation, nested action trace and immutable failure.
- Evidence: `test/unit/actions/composition/facet-grid-repeat.test.js`, `test/unit/actions/facet-source-action.test.js`.

## `removeFacet`

- Signature: `removeFacet()`. 받는 option은 없다(scoped `target`만 받는다). Unknown option은 기존 option validator 오류
  (`Unknown removeFacet option "…".`, `code: "invalid-option"`)로 거부한다.
- Facet·facetGrid·repeatCharts를 그것이 그리는 하나의 chart로 되돌린다. 결과는 완전한 source unit이다: partition된
  seed child가 아니라 full-data item과 원래 axis 설정(outer axes로 숨긴 부분 포함)을 복원하고, facet 뒤에 덧붙인
  모든 unit edit(encoding, aggregate, filter, style, legend 등)을 유지한다. Parent title은 unit title로 돌아오고, 요청된
  전체 크기가 있으면 unit의 Canvas가 그 크기가 된다(unit의 size mode 유지). 몫 때문에 채택된 measured layout은 버린다.
  그래서 `chart.facet(...).edit(...).removeFacet()`은 `chart.edit(...)`과 같은 semanticSpec·graphicSpec·scale을 만든다.
- Concat에서는 view 중 facet인 것을 각각 자기 chart로 되돌리고 나머지 view는 그대로 둔다(scoped target으로 각 facet view에 실행).
- Facet이 없는 chart(unit, facet view가 없는 concat)에서는 지울 것이 없으므로 다른 `remove*`처럼 chart를 그대로 반환한다
  (trace에는 요청이 남는다).
- Evidence: `test/unit/actions/composition/remove-facet.test.js`.

### Formal values — `removeFacet`

- Implemented: `removeFacet(options?: { target?: ActionTarget | ActionTarget[] }): ChartProgram`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeFacet`

- ✅ Covered: wrap, wrapped, grid and repeat removal; color, aggregate, filter, title, legend and style edits appended
  after the facet; stated Canvas, a size asked of the facet and a title promoted before faceting; outer axes and shared
  legends; further edits after removal; unit and plain-concat no-op; concat facet views; unknown-option rejection.
- Evidence: `test/unit/actions/composition/remove-facet.test.js`.

## `editFacetHeaders`

- Signature: `editFacetHeaders({ fontSize?, fontFamily?, fontWeight?, color?, offset?, role?, labelMap?, side?, align?, rotation?, title?, anchor? })`.
- Requires a facet composition and at least one appearance change.
- Unqualified edits use `role:"all"` and update common style/mapping while preserving the legacy one-header-per-cell
  topology. `role:"row" | "column"` activates role mode. A row-column grid then owns one header per occupied
  numeric column followed by one per occupied numeric row. One-field facets and repeats support only the column role
  and keep one header per cell, including wrapped physical rows.
- Common config is the fallback for each role; a role-specific style, alignment or `labelMap` wins. Role
  `labelMap:"auto"` removes that override and falls back to the common map; common `"auto"` falls back to
  `formatVisibleText`. Typed raw values remain the identity, so `1` and `"1"` may display differently without
  changing partitions. Duplicate visible labels and `""` are valid; empty mapped text keeps the item identity but
  reserves no strip space.
- Row sides are `left | right`; grid column sides are `top | bottom`. One-field facet
  and repeat column headers also accept `left | right`, keeping one header per cell. Side cell
  headers reserve the maximum measured text width plus offset for each physical column,
  including wrapped rows, without resizing child canvases. `align:"start" | "center" | "end"` applies
  along the occupied plot span. `side` requires an explicit row/column role. Role strips reserve measured space in
  the parent layout before child placement, so font, map, side, layout, title and shared-legend changes converge.
- `rotation?: RotationInput`은 기존 숫자 radians 또는 `{ value, unit: "radians" | "degrees" }`를 받는다.
  생성 공통/row/column 헤더와 편집이 같은 정규화를 쓰며, 유한 radians만 기존
  `materializationConfigs.facets[id].headers` 소유자에 저장한다. 생략은 기존 의도를 유지하고
  0은 기존 비회전 그래픽·예약으로 복원한다. common보다 role의 명시 값이 우선한다.
- nonzero 회전 role 헤더와 plot-spacing legacy 헤더는 회전된 글자 블록의 가까운 경계를
  해당 edge에서 `offset`만큼 바깥에 두고, `align`은 회전된 블록을 edge를 따라 정렬한다.
  Canvas-spacing legacy 헤더는 기존 안쪽 anchor를 유지하며 회전한다. 폭/높이·Canvas 이탈·겹침은
  회전된 실제 concrete bounds로 검사한다. 빈 표시 문자열은 기존처럼 예약하지 않는다.
- plot-spacing의 회전 외곽 헤더는 이미 보존된 child margin을 중복 예약하지 않고 넘는 부분만
  추가 예약한다. 내부 row/column 사이의 전체 헤더 두께와 offset은 기존 gap 검사에 포함된다.
  생략/0도의 기존 출력과 경계 조건은 바꾸지 않는다. source/theme/text-metric/layout 및
  editable persistence 재생은 회전을 보존하고, 잘못된 각도/단위/비정규 저장 값은 원자적으로 거부한다.
- Editing preserves child identity, semantic facet values, shared scales and layout order, then rematerializes the
  parent snapshot. Clipping, snapshot intersection or header-header overlap fails atomically.
- `anchor:"content"` requires plot or content spacing. The outward anchor follows the union of each selected child's
  plot rectangle and concrete semantic mark bounds, including strokes, collection children, translations and
  clipping. Opacity does not alter these geometric bounds. Axes, grids, legends, titles and extension-only
  graphics are excluded. Alignment along the edge continues to use the plot span. Mark overflow is included
  in header reservations. Common/role precedence, all four sides, rotation and editable replay apply normally.
  Role field titles retain their existing plot anchor; their inferred offset clears the content-anchored labels.
  Omission or `anchor:"plot"` preserves existing placement, including canvas spacing. No default anchor field
  is inserted into older configurations. Invalid values, content with canvas spacing, clipping and collisions
  reject atomically; child dimensions and clips are never changed to make a header fit.

- 역할별 `title`은 전체 점유 plot 합집합에 한 번 정렬하는 필드 제목이다. 생성
  `headers.column.title` 및 grid `headers.row.title`도 같은 옵션을 받는다. common/all은
  거부한다. 최초 객체는 비어 있지 않은 text가 필수이고 이후는 부분 병합한다.
  명시적 hard break와 빈 줄은 concrete lines로 보존하며 전체 두께를 예약한다.
  생략은 보존, false는 제거다. text/fontSize/fontFamily/fontWeight/color/offset/align/
  rotation/alongOffset만 받는다. 글꼴·색상은 역할 헤더를 상속하며 align 기본 center,
  회전 기본 top/bottom 0,left -π/2,right +π/2다. 회전은 유한 정규 radians로 저장한다.
- offset은 plot-spacing에서 plot 합집합, canvas-spacing에서 child Canvas 합집합과
  회전된 제목 가까운 경계 사이 비음수 거리다. 기본은 같은 쪽 헤더 최대 두께+offset과
  보존 child margin 중 큰 값+8이다. alongOffset은 edge 방향의 유한 signed 이동이다.
  외곽 cell/role 예약과 child margin은 중복 사용하지 않고 필요한 초과분만 예약한다.
- 제목은 기존 header collection 끝에 column,row 순서로 concrete text가 된다. 모든
  Canvas/plot/헤더/보존 축·범례·차트 제목 text 충돌을 최종 상태에서 원자 검사한다.
  제목 없는 기존 graphic 출력은 유지한다. layout/source/data/theme/textMetrics 및
  editable persistence 재생을 지원하며 잘못된 저장 title은 거부한다.

### Formal values — `editFacetHeaders`

- Implemented: `editFacetHeaders({ fontSize?: PositiveFinite; fontFamily?: NonEmptyString; fontWeight?: NonEmptyString | Finite; color?: NonEmptyString; offset?: NonNegativeFinite; role?: "all" | "row" | "column"; labelMap?: DisplayLabelMap | "auto"; side?: "top" | "bottom" | "left" | "right"; align?: "start" | "center" | "end"; rotation?: RotationInput; title?: FacetHeaderTitleOptions | false; anchor?: "plot" | "content" | "view" }): ChartProgram`, with the role-specific side restrictions above.
- Proposed (NOT IMPLEMENTED): —

- `offset: "auto"`는 header offset을 돌려준다: `all` role은 기본값(10)으로, `row`/`column` role은 공통값을 다시 따른다.

### Value coverage — `editFacetHeaders`

- ✅ Covered: `offset: "auto"` reset. Evidence: `test/unit/actions/guides/guide-offset-reset.test.js`.
- ✅ Covered: legacy child-plot alignment, typed common and role maps, precedence/reset, deterministic row/column
  item order, four sides, three alignments, empty labels, exact strip reservation, source/layout replay, immutable
  prior state, invalid role/side/map, empty edit and non-facet rejection. Rotation adds initial/edit equality,
  four sides, three block alignments, finite angles/units, zero reset, inherited overrides, exact primitive pixels,
  outer-margin reuse, collision/overflow and persistence rejection without relaxing existing bounds.
- Content anchoring evidence: `test/unit/actions/composition/facet-content-headers.test.js` and
  `test/contracts/facet-content-header-types.test.js` cover per-panel geometry, strokes/clips, four sides,
  rotation, inherited overrides, field titles, fixed shared top space, source/layout/theme/metrics replay,
  saved programs, unchanged defaults and atomic rejection.
- Evidence: `test/unit/actions/composition/facet.test.js`,
  `test/unit/actions/composition/facet-display-headers.test.js`,
  `test/unit/actions/composition/facet-side-headers.test.js`,
  `test/unit/grammar/layout/facets.test.js`, and
  `test/charts/cars-origin-scatterplot-facet/facet-variants.test.js`,
  `test/unit/actions/composition/facet-header-rotation.test.js`,
  `test/contracts/facet-header-rotation-types.test.js`, and
  `test/charts/facet-header-rotation/`.

## `editCompositionLayout`

- Signature: `editCompositionLayout({ columns?, gap?, spacing?, topLane?, align?, padding?, legends? })`.
- Requires an existing composition program and at least one layout option.
- `columns`: positive integer for one-field facet and repeat layouts, no larger than the retained child count.
  A row-column grid keeps the width of its declared column domain; concat compositions reject it.
- `gap`: non-negative finite distance between adjacent child slots, or a closed `{x,y}` pair on facet parents only (see Independent axis gaps).
- `align`: `"start" | "center" | "end"` on the cross axis.
- `padding`: a non-negative scalar for all sides or a partial `{ top?, right?, bottom?, left? }` patch.
- Effect: preserves the ordered child IDs and child program references, then rebuilds the complete parent snapshot
  from canonical child state. Omitted options preserve current values.
- Facet compositions use the same action for columns, gap, alignment, and padding. Their derived children, child
  references, field/data identity and value order are retained while the complete parent snapshot is rebuilt.

### Formal values — `editCompositionLayout`

- Implemented: `editCompositionLayout({ columns?: PositiveInteger; gap?: NonNegativeFinite | { x: NonNegativeFinite; y: NonNegativeFinite }; spacing?: "canvas" | "plot" | "content"; topLane?: "stacked" | "shared"; align?: "start" | "center" | "end"; padding?: NonNegativeFinite | Partial<FourSidePadding> }): ChartProgram`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editCompositionLayout`

- ✅ Covered: scalar and partial padding, every alignment, gap, facet columns, child preservation, immutable earlier
  program, complete rematerialization, facet compatibility, concat columns rejection, and invalid option rejection.
- Evidence: `test/unit/actions/composition/concat.test.js`, `test/unit/actions/composition/facet.test.js`,
  `test/unit/actions/composition/facet-editing.test.js`,
  `test/charts/program-composition/variants/layouts/public.test.js`.

### Named lookup data composition

- A row-preserving lookup may be faceted by a primary or copied field. Partition only the primary
  branch, retain its complete reference table, and replay both-input revisions atomically.
- `repeat` accepts a direct materialized lookup or computed dataset and changes only the selected encoding
  fields. It does not rewrite lookup inputs or computed expressions. Other derived-data repeat restrictions remain.
- Parameter-dependent computed fields retain their exact resource bindings in facet/repeat source snapshots. Parent editParameter revises that source and rebuilds children/shared guides/layout.
- Parameter evidence: `test/unit/actions/data/parameter-lifecycle.test.js`.
- Evidence: `test/unit/actions/composition/lookup-facets.test.js`.

## `editFacetScales`

- Signature: `editFacetScales({ x?, y?, xOffset?, yOffset?, theta?, r?, color?, stroke?, size?, shape?, opacity?, strokeDash?, parallelDimensions? })`.
- Requires an existing facet composition and at least one used channel whose `"shared" | "independent"` policy
  changes. Omitted channels preserve the complete current policy. Unused channels and conflicting policies on one
  shared scale ID are rejected before child replacement.
- The action reconstructs the current facet definition from the parent-retained pre-facet semantic/materialization
  state, preserving facet ID, field, source data, first-appearance value order, child IDs, layout, guide policy,
  headers and title. Every child is immutably rederived through the same filter/derived-data/rebind/materialization
  registry as `facet`.
- Shared automatic domains use the complete deterministic union; independent automatic domains are child-local.
  Explicit semantic domains remain authoritative. Shared histogram x keeps one boundary set; independent x replays
  each child's requested bin policy. Polar ranges/frames and Parallel dimension positions remain child-local even when
  their semantic domains are shared. Selection/label/highlight intent is replayed from the canonical unit state.
- Complete child derivation, scale resolution, guide compatibility and parent snapshot materialization run on a
  speculative immutable branch first. A failure preserves the previous parent, children, source and caller options.

### Formal values — `editFacetScales`

- Implemented: `editFacetScales(options: FacetScaleResolutions): ChartProgram` with at least one effective used-channel
  policy change.
- Implemented for used Cartesian channels, Polar `theta`/`r`, and `parallelDimensions`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editFacetScales`

- ✅ Covered: partial policy preservation, shared↔independent domains, histogram bin replay, stable child IDs,
  immutable child replacement, title/highlight preservation, child replay trace, equivalent/unused/invalid policy
  rejection, incompatible shared legend atomicity, Polar/Parallel domains and local frames, attached-label replay,
  empty-partition policy, and non-facet rejection.
- Evidence: `test/unit/actions/composition/facet-editing.test.js`,
  `test/unit/actions/composition/facet-derived-families.test.js`, and
  `test/contracts/facet-policy-editing.test.js`,
  `test/contracts/polar-parallel-facets.test.js`.

## `editFacetGuides`

- Signature: `editFacetGuides({ axes?, legend? })`.
- Requires an existing facet composition and at least one supplied guide policy. Omitted policy preserves current
  intent. `axes` accepts scalar or per-channel policies described above; `legend` accepts `false | "shared" | LegendOptions`.
- Every child is rederived from the retained canonical unit state under the current scale policy before parent guide
  ownership is reconciled. Child guide configs come from retained unit children; parent-inferred shared legends never become
  child-owned guides. Removing a shared inferred legend also removes its parent-only config before recomposition.
  `"outer"` keeps only occupied-edge Cartesian axes for the current columns topology and is rejected for Polar,
  Parallel, and every `repeatCharts` composition. `"shared"`
  promotes one concretely compatible legend; incompatible independent child scales reject the complete call.
- Facet field/data/value order, child IDs, scale and layout policy, headers, title, selections and highlights are
  preserved. Earlier parent and child programs remain immutable.

### Formal values — `editFacetGuides`

- Implemented: `editFacetGuides({ axes?: "each" | "outer" | { x?: "each" | "outer"; y?: "each" | "outer" }; legend?: false | "shared" | LegendOptions }): ChartProgram`.
- Polar and Parallel child-local guide replay is implemented; their outer-axis promotion is explicitly unsupported.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editFacetGuides`

- ✅ Covered: each↔outer ownership, false↔shared legend promotion, partial omission preservation, stable child IDs,
  immutable child replacement, incompatible shared legend atomicity, Polar/Parallel child-local guide preservation,
  outer-axis rejection, empty edit and non-facet rejection.
- Evidence: `test/unit/actions/composition/facet-editing.test.js`,
  `test/unit/actions/composition/facet-legend-families.test.js`, and
  `test/contracts/facet-policy-editing.test.js`,
  `test/contracts/polar-parallel-facets.test.js`.

## `replaceCompositionChild`

- Signature: `replaceCompositionChild({ target, program })`.
- `target`: one existing child slot ID.
- `program`: one complete unit or nested composition `ChartProgram` with no unfinished action stack.
- Effect: preserves the target ID, slot order and all sibling references, replaces only the named child, then
  rebuilds the complete parent snapshot. The child program itself remains immutable and is retained by reference.
- Facet children are derived from one canonical source and cannot be replaced through this action.

### Formal values — `replaceCompositionChild`

- Implemented: `replaceCompositionChild({ target: UserId; program: CompleteChartProgram }): ChartProgram`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `replaceCompositionChild`

- ✅ Covered: unit replacement, nested-child eligibility, slot/order preservation, immutable source and sibling
  identity, namespaced snapshot rebuilding, unknown target and incomplete child rejection.
- Evidence: `test/unit/actions/composition/concat.test.js`, `test/charts/program-composition/variants/layouts/public.test.js`,
  `test/charts/program-composition/variants/layouts/png.render.js`.

## `insertCompositionChild`

- Signature: `insertCompositionChild({ id?, program, before?, after? })`.
- Adds one complete unit or nested composition under a new stable ID. `id`를 생략하면 program이 가진 plot이 하나일 때
  그 plot id가 slot ID가 된다. plot이 하나가 아니거나 그 ID가 이미 있으면 `role-missing`(`optionPath: "id"`,
  `use: "insertCompositionChild"`, `candidates: ["view-N"]`)으로 거부한다.
- hconcat/vconcat에서 id 없이 준 child도 plot이 하나면 그 plot id가 slot ID다. 같은 plot id를 가진 child가 둘
  이상이거나 plot이 하나가 아니면 위치 기준 `view-N`이다. Evidence: `test/unit/actions/composition/slot-ids.test.js`. `before` and `after` are mutually exclusive;
  omission appends. The referenced anchor must exist. Child validation precedes all state changes.
- Available only on concat compositions. The ordered child list is canonical and the complete namespaced snapshot is
  rematerialized without changing sibling references.

### Formal values — `insertCompositionChild`

- Implemented: `insertCompositionChild({ id?: UserId; program: CompleteChartProgram; before?: UserId; after?: UserId }): ChartProgram`, with `before` and `after` mutually exclusive.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `insertCompositionChild`

- ✅ Covered: before/after/tail insertion, an omitted ID (`view-N`), duplicate ID (`duplicate-id`, `use:
  "replaceCompositionChild"`), unknown anchor (`candidates`), incomplete child, concat-only scope,
  preserved sibling identity, complete rematerialization and immutable failure.
- Evidence: `test/unit/actions/composition/named-child-editing.test.js`,
  `test/contracts/composition-family-matrix.test.js`.

## `removeCompositionChild`

- Signature: `removeCompositionChild({ target })`.
- Removes exactly one named concat child and its snapshot. A concat may retain one child after editing; removing that
  final child is rejected. Tail and interior removal use the same layout reconstruction.

### Formal values — `removeCompositionChild`

- Implemented: `removeCompositionChild({ target: ExistingConcatChildId }): ChartProgram`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeCompositionChild`

- ✅ Covered: interior and tail removal, valid one-child concat, final-child and unknown-child rejection, stable
  remaining references, rematerialized geometry and immutable failure.
- Evidence: `test/unit/actions/composition/named-child-editing.test.js`,
  `test/contracts/composition-family-matrix.test.js`.

## `reorderCompositionChildren`

- Signature: `reorderCompositionChildren({ order })`.
- `order` must contain every current child ID exactly once, with no duplicate or unknown value, and must differ from
  the current order. Child references remain identical while placement and snapshots follow the new order.

### Formal values — `reorderCompositionChildren`

- Implemented: `reorderCompositionChildren({ order: NonEmptyExactConcatChildIdTuple }): ChartProgram`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `reorderCompositionChildren`

- ✅ Covered: exact permutation, missing, duplicate, unknown and unchanged order rejection, preserved child
  references, fresh-concat graphic equality and immutable failure.
- Evidence: `test/unit/actions/composition/named-child-editing.test.js`,
  `test/contracts/composition-family-matrix.test.js`.

### Value coverage — named child structural editing

- ✅ Covered: before/after/tail insertion, duplicate/anchor/incomplete rejection, interior/tail removal, one-child
  concat, final-child rejection, exact reorder, fresh-concat graphic equality, immutable previous state and facet
  mutation rejection.
- Evidence: `test/unit/actions/composition/named-child-editing.test.js`,
  `test/contracts/composition-family-matrix.test.js`.

## Cross-feature integration contract

- A complete Cartesian, Polar or Parallel unit program may be a direct or nested `hconcat`/`vconcat` child. Each child keeps
  its semantic state, resolved scales, guides, selections, and immutable program identity; the parent stores only
  retained child programs plus a concrete namespaced Canvas snapshot.
- Replacing a nested child is explicit at every ancestor. Revise the leaf, call `replaceCompositionChild` on its
  immediate parent, and repeat for each outer parent. Earlier leaves and compositions remain unchanged.
- Automatic cross-axis sizing rematerializes unit children. Nested compositions keep their intrinsic layout and are
  placed inside the resolved slot using the outer composition's `align` policy instead of stretching their internal
  cells, gaps, or guide geometry.
- Every renderer applies each nested Canvas translation to both shape and text coordinates. PDF output preserves
  distinct child-local margins in `hconcat`/`vconcat`; a later child's text position includes its composition slot
  offset instead of falling back to the root or sibling origin.
- `facet` and `facetGrid` support the Cartesian families listed above plus Polar Point/Line/direct Arc/Pie/Rose/Radar
  and Parallel coordinates. Shared meaning domains are resolved across populated children while each child retains its
  own coordinate range/frame and local positional guides. `repeatCharts` additionally supports eligible Polar
  theta/r roles and one exact Parallel dimension; Pie/Radar and composite-role substitution remain explicit errors.
- Composition Canvas size는 retained child Canvas에서 나온다. Composition에 부른 `editCanvas({ width, height })`는 그
  합성 크기를 요청한다: composition이 view 둘레와 사이에 더한 자리(gap, padding, title, legend lane)는 그대로 두고 나머지를
  view가 나눠 갖는다. Concat은 direction 방향으로는 view가 지금의 비율을 유지하고 교차 방향으로는 가장 큰 view에 대한 비율을
  유지한다. Facet은 unit을 column 수와 row 수로 나눈다(`editFacetSource`로 unit Canvas를 고친다). 더한 자리는 view 크기에
  따라 달라질 수 있어(title 줄바꿈, legend 행 추가, view의 Canvas growth) 최대 4번 다시 나누고, 더 가까워지지 않으면
  멈춘다. 따라서 view를 그릴 수 없는 크기를 요청하면 모자란 변만 view에 필요한 만큼 커진다("Canvas size of a composition"). `width`·`height` 밖의 option과
  `fitCanvas()`는 모든 view에 말한다. Unit만 고치려면 `target: { childPath, facetSource: true }`를 쓴다. Owner:
  `editComposedCanvas` (`src/actions/composition/canvas.js`). Evidence:
  `test/unit/actions/composition/composition-views.test.js`.
- Concat composition에 view 이름 없이 부른 unit action은 view마다 말한다([LIFECYCLE.md](../LIFECYCLE.md)의 Composition
  views).

### Value coverage — cross-feature integration

- ✅ Covered: direct and nested Polar concat, nested replacement and explicit ancestor propagation, immutable prior
  state, centered unequal snapshots, PDF text translation across unequal child margins, Cartesian/Polar/Parallel facet
  shared/independent scale and local-guide resolution, seven-family full-grid empties, non-Cartesian repeat roles,
  and explicit unsupported-role/outer-axis rejection.
- Evidence: `test/charts/cross-feature-integration/`,
  `test/contracts/composition-integration.test.js`,
  `test/contracts/polar-parallel-facets.test.js`, and
  `test/contracts/visual-capability-surface.test.js`, plus
  `test/unit/renderers/pdf-renderer.test.js` for backend translation parity.


### Retained header recipe during source edits

`editFacetSource` carries the existing canonical header configuration into the first native facet rebuild. It never validates an intermediate default header layout before restoring authored rotation, field titles or content anchors. The public header options and final atomicity contract are unchanged.

## Shared concat scales and plot alignment

Concat accepts `share: CompositionShares` (`x`, `y`, `color`, `stroke`, `size`, `shape`,
`opacity`, `strokeWidth`, `strokeDash`, each boolean). Omission leaves channels independent.
Each enabled channel must exist in every affected unit view. Shared position scales require
Cartesian positions. Field, field type, temporal interpretation, measurement units (count,
squared measurement, ordinary measurement), and mapping definitions must agree. Explicit
conflicting domains reject. One common explicit domain is authoritative; otherwise resolved
child domains are unioned, ordinal categories in stable first-seen order. Shared appearance
requires compatible palette/range. Source-dependent overlays do not introduce another scale owner.

A facet contributes its displayed cell domains after partition-local aggregation and stacking,
not the retained unpartitioned source template's resolved domain. Outer sharing applies the
union to every rendered cell, even when the facet originally used independent scales or its
source template already happened to equal the union. Authored explicit domains remain
authoritative. Disabling outer sharing restores the original facet policies and cell inference.

Canonical children retain authored domains and dimensions. The composition materializer derives
shared render snapshots on every child edit. Disabling sharing restores independent inference;
it does not retain the previous union as an authored fixed domain. Immutable-owner WeakMaps
cache these derived snapshots without adding persisted state or a global semantic observer.

Concat `align: "plot"` aligns both ends of the cross-axis plot. Unit render snapshots adopt the
largest cross-axis plot extent while keeping their own margins; canonical explicit child sizes
remain unchanged. Nested compositions distribute the required plot-extent increase across their tracks;
facets resize their source plot through editFacetSource. Text and symbols are rematerialized, not stretched. Existing `start`/`center`/`end` behavior is unchanged. Facets keep their own
`scales` and alignment policy.

## `createAdjacentPlot`

Creates a concat parent around the receiving complete unit, facet, or concat view and one new chart. On units/facets, `source` is an
explicit/current/unique independent mark; `id` names the new view and mark (default `adjacent`,
which must differ from the source view ID). Original view ID is the selected source mark ID.
A concat receiver requires `source: { childPath: readonly string[], id: ExistingIndependentMarkId }`.
The path is relative to the receiving view selected by `target.childPath` (root when omitted),
and must resolve to a unit or facet base mark. Missing paths/IDs, a concat source, an overlay
source, or a generated facet cell reject atomically. There is no implicit first-child source.
The existing concat is retained under its composition ID; a colliding new ID rejects.
For top/bottom, the new plot width is the receiver's plot-union width and its height comes from
the source view. Left/right use the receiver's plot-union height and source width. Group-local
titles and guide settings remain attached to the original group. Existing alignment and sharing
policies govern final snapshots; no bitmap stretching is involved.
The new chart receives an independent snapshot of the source's materialized data and theme.
Materialized input tables (datasets without a derived `source`) also remain available in the
new view, including columns absent from the selected summary. This is snapshot retention,
not a cross-view data dependency. Completion transforms preserve upstream positional-field
and aggregation meanings during inference.
`plot.options.data` may name another materialized dataset in the same source view.
`plot.inherit?: { color?: boolean }` controls omitted color/group defaults in both adjacent and layer constructors. False suppresses source color inheritance and inferred color grouping; explicit constructor color/group options remain authoritative. Unknown inheritance keys and nonboolean flags reject. Explicit Rug X/Y owns its axis rather than inheriting a second source axis. Explicit Area X/Y uses the native valueChannel default (Y), unless valueChannel is supplied.
`plot.options.id` is rejected; the top-level `id` owns both the new view and mark. The default is a line,
right placement and plot alignment. Horizontal placement defaults to shared Y and vertical placement to shared X only when field, measurement operations and Cartesian coordinate meanings are compatible. Caller
`share` replaces the default. No layer or data dependency is introduced between adjacent views.

All constructor defaults use the shared positional-role registry to recover original input fields and data. Line/bar retain supported aggregation and bins; point/distribution charts use original observations. Different measurement operations disable automatic sharing; explicit incompatible sharing rejects. Shared channels inherit scale definitions. New adjacent color legends also inherit the source shared legend's position and compatible presentation options; independent color legends retain constructor defaults. Ambiguous additional roles require native options. All constructors
retain their ordinary validity and data-shape requirements. Explicit native plot options override
inferred values. New chart appearance uses its constructor; inherited theme/text metrics are retained.

### Formal values — `createAdjacentPlot`

- Implemented: `createAdjacentPlot({ id?: UserId, source?: ExistingIndependentMarkId | { childPath: readonly string[], id: ExistingIndependentMarkId }, position?: "left"|"right"|"top"|"bottom", plot?: AdjacentPlotSpecification, share?: CompositionShares, gap?: NonNegativeFinite, align?: "plot"|"start"|"center"|"end", legends?: "local"|"collect" }): ChartProgram`.
- Proposed (NOT IMPLEMENTED): None.

### Value coverage — `createAdjacentPlot`

- ✅ Covered. Evidence: `test/unit/actions/composition/shared-adjacent.test.js`, `test/unit/actions/composition/adjacent-groups.test.js` (group extent, explicit relative sources, scoped edits, titles, legends, and rejection), `test/charts/linked-composition/`, and `examples/shared-adjacent/` cover four edges, shared domains, primitive/pixel equivalence, nesting, persistence, and atomic target edits.

## `editCompositionScales`

Edits a nonempty subset of the concat parent's `share` policies and rematerializes once. Omitted
channels are preserved; false restores independent rendering. Incompatible requested sharing
rejects without changing any previous program or child. Facet callers use `editFacetScales`.

공유 대상은 데이터 필드 또는 count 의미가 있는 채널 바인딩이다. 상수 주석 위치의
독립적인 plot-fraction 스케일은 공유 domain 계산에서 제외하며 각 plot의 anchor를 유지한다.
데이터 좌표 주석이 원본 마크의 스케일을 참조하면 그 스케일의 공유 결과를 그대로 따른다.
Evidence: `test/unit/actions/composition/shared-annotations.test.js` (X/Y, facet, adjacent, scoped edits, persistence).

### Formal values — `editCompositionScales`

- Implemented: `editCompositionScales({ share: NonEmpty<CompositionShares> }): ChartProgram`.
- Proposed (NOT IMPLEMENTED): None.

### Value coverage — `editCompositionScales`

- ✅ Covered. Evidence: `test/unit/actions/composition/shared-adjacent.test.js`: domain growth/shrink, reset to independent, compatibility, and mutation isolation.

## Explicit action targets

Full authoring adds `target: { childPath: string[], id?: string, facetSource?: true }` or a nonempty array of string
IDs and/or these selectors to ordinary action options. An empty path addresses the current
view. `id` becomes that native action's ordinary `target`; omission selects the view itself and
keeps the native action's existing inference. For example a title uses a path without an ID,
while `encodeColor` identifies a mark. No wildcard silently chooses eligible marks. The UI can
construct an explicit list for All. Basic retains its original single-target option types.

Each target invokes the same public native function. Immutable candidates are edited first;
all changed ancestors and shared-domain constraints are materialized from the complete final
state. A failure returns no partially edited program. Duplicate targets, unknown paths and
ambiguous native targets reject. Facet source edits use `editFacetSource`, or `facetSource: true` on an explicit facet-view selector. That selector routes the same requested native action through the retained facet source and regenerates cells; it can be mixed atomically with ordinary-view selectors. The flag rejects on nonfacet views and accepts only literal true. Inspection resolves the same retained source. Paths through generated facet cells are rejected to avoid losing edits on source replay. Parent/source overlapping target lists must be structurally valid.
The outer trace records one requested function; retained child traces contain the native edits.

### Resource views paired with analytical marks

A Tree, Treemap, Cartesian/Polar Partition, GraphPlot or DAG/cyclic Flow view can
be a named concat sibling of an ordinary analytical mark built from the same
typed source values. Each child retains its own dataset identity, resources,
marks, scales and guides. Equal typed row keys do not create an implicit link.
`encodeColor({ target: { childPath: ["analysis"], id: "values" }, field })`
changes that analytical mark and its legend. An `editScale` scoped to the
analytical view keeps the native `id` option; the scope selector omits `id`,
because a selector ID means the action's native `target`.

Analytical axes and legends explain only the analytical child's mappings.
Changing its field or scale preserves the resource sibling's exact program,
graphic and resource references. This compositional consumer path does not add
field encodings, scale-driven layout, value-to-color mappings or legends to the
resource facade. Native layout positions, Flow thickness, explicit resource
styles and labels retain their owning domain contracts.

To refresh both views, pass both explicit view selectors to one `reviseData`
call. Each native data action validates its own source and rematerializes its
dependent resources; the parent publishes the final combined snapshot only
after every child succeeds. Child-local logical dataset IDs and typed row keys
survive revision; corresponding rows can have equal keys without equal dataset
IDs. Revising only one child intentionally leaves its sibling unchanged.
Program persistence preserves the two data scopes and concrete guide ownership.

Evidence: `examples/program-composition/resource-comparison.js`,
`test/unit/resources/resource-composition.test.js` and
`test/browser/resource-composition.browser.js` cover all seven native families,
typed number/string keys, field/scale/guide edits, exact sibling isolation,
two-source revision, atomic failure, Browser Canvas/SVG and codec replay.


## Concat parent titles, shared color guide, and uniform surfaces

- `hconcat`/`vconcat` accept `legends: "local" | "collect"`. Omission preserves local independent guides and the existing shared-color collection. `createAdjacentPlot` defaults to `"collect"`; explicit `"local"` retains the lower-level policy. `editCompositionLayout({legends})` changes this policy on concat only; facets reject it and retain `editFacetGuides`.
- Collect mode displays every visible native legend block around the complete parent plot union (right by ordinary guide defaults), including independent size/opacity/stroke and faceted/nested owners. Only compatible shared-color explanations are deduplicated; unrelated mappings retain separate blocks. Overlapping outside blocks pack along the same edge with the native side/horizontal block gaps, while explicit non-overlapping offsets remain intact. Corners/free placement retain their parent-plot anchors. Child data, plot dimensions, authored guides and styles are unchanged.
- Scoped edits, drag offsets and resizing validate collected guides in the parent frame; hidden local copies do not participate in child fit/collision checks. Switching back to local placement restores canonical children. The collection policy is stored once in `compositionSpec.legends`, validated on import and retained across layout/source/guide replay. No renderer-specific behavior is added.
- Evidence: `test/unit/actions/composition/collected-guide-placement.test.js` covers all four edges, nested/faceted owners, independent mappings, policy changes, invalid values and persistence.

- `createTitle`/`editTitle`/`removeTitle` without a target own one parent title resource.
  Explicit child paths retain per-view title behavior. Four-edge title/subtitle lanes
  align to the translated plot union and rematerialize after layout and child edits.
- A shared color scale collects compatible guide snapshots into one shared legend at the representative block's authored position and alignment. The same resolved frame reserves the Canvas lane, shifts child placements for top/left anchors, and preserves in-plot anchors. Explicit legend presentation is retained when adding a same-color neighbour, including left/top insertion.
  Outside offsets are measured from the translated plot union, not child Canvas edges or a removed legend's old lane. Inferred offsets clear retained concrete content on the same edge; an explicit offset is the least distance and the legend is placed that offset beyond retained content it would occupy, while compositions of strict views reject the collision (`reason: "guide-collision"`, `optionPath: "offset"`, `limit`, `use: "editCanvas"`). Free `at` coordinates remain plot-relative. Existing child margins are reused, and the parent Canvas grows only when the resolved legend requires more room. Child Canvas dimensions and plot sizes are preserved. Evidence: `test/unit/actions/composition/shared-legend-spacing.test.js`.
  A same-field categorical block that explains color plus shape/stroke/etc. also covers
  color-only blocks when its category mappings agree. Prefer the most informative block,
  then the first visible child for equal coverage. Conflicting extra mappings remain separate;
  unrelated size/other-field blocks are retained (in the outer lane in collect mode). Nested compositions collect only displayed
  blocks, including already-promoted combined legends, without deleting incompatible explanations.
  The native shared scale supplies the color domain. Canonical child guides remain unchanged
  and reappear separately when sharing is disabled.
- 공유 color 범례의 소유는 배치 순서가 아니라 scale 소유로 정한다. 공유 범례가 color block을 모으는 모든 view가 동등하게 소유하므로, 어느 view를 target으로 한 `editLegend`·`editLegendBlock`·`editLegendLayout`·`editLegendLabels`·`editLegendTitle`·`editLegendSymbols`·`editLegendBorder`·`removeLegend`도 같은 편집을 다른 구성원 view의 color block에 전파한다. 이웃이 먼저(left/top) 배치되어 대표 block이 바뀌어도 결과가 같다. 다른 family의 block(예: bar fill과 point series)이 그 편집을 받지 못하면 편집된 block의 presentation을 옮겨 받는다. color block과 무관한 편집은 전파하지 않는다.
- 같은 color를 공유하는 새 이웃은 source의 whole-legend 배치(`position`·`align`·`offset`·`alongOffset`·`at`)를 whole-target 배치로, 나머지 presentation을 color block에 받는다. 따라서 `editLegend({at})` 다음의 `createAdjacentPlot({share:{color:true}})`가 통과하고 공유 범례는 plot union 기준 같은 `at`에 놓인다. block-local 배치가 있으면 그 block의 배치로 옮긴다.
- `at`으로 놓은 legend group의 block들은 collect될 때 group 원점 대비 상대 위치를 유지해 겹치지 않는다. Collect된 block은 자기 view의 Canvas 여유를 요구하지 않으므로 어느 edge로도 옮길 수 있다.
- Evidence: `test/unit/actions/composition/shared-legend-ownership.test.js`.
- `share`에 view가 field로 encode하지 않은 channel을 주면 `invalid-option`, `optionPath: "share.<channel>"`로 거부한다. `plot.inherit`가 `{ color: boolean }`가 아니면 `invalid-option`, `optionPath: "plot.inherit"`로 거부한다.
- Equal child Canvas backgrounds fill parent gaps/padding and title/legend lanes.
  Mixed backgrounds preserve the existing parent surface (initially white).
- Serialization, nested child edits, and repeated guide creation preserve these rules.
- Evidence: `test/unit/actions/composition/concat-guides.test.js` and `shared-combined-legends.test.js`.

## `createLayerPlot`

- Signature: `createLayerPlot({ id?, source?, plot, placement? })`.
- Adds an independent native plot in an existing unit view. `plot.action` uses the same constructor registry as `createAdjacentPlot`; `plot.options` contains that constructor's options with source data and positional fields safely inferred. The top-level `id` owns the new plot; nested `options.id` is rejected. The default `layer` ID is available once. Scoped targets and `editFacetSource` reuse ordinary composition dispatch.
- `source` selects an independent plot owner. Compound Box/Violin/Gradient/Interval/Endpoint/Raincloud and derived dataset provenance resolve to the original input fields rather than internal statistical aliases. Read-only `getPlotComposition(program, { target?, childPath? })` from `ggaction/inspection` exposes version 1, owner, recursive ownedMarks, source data, coordinate, channels, dimensions and measurement provenance, plus `ownedData` (datasets the plot made), `plot` (the same view `listPlots` returns) and, on a channel read from a summary, `summary: { data, owner: "chart" | "user", use: "editPlot" | "editSummaryData" }`. It does not render or mutate a program.
- Layering requires compatible coordinate families, source fields, field types, temporal units and measurement units. Raw values, mean/median/quantile summaries share the original value unit. Count, sum, density, cumulative probability, normalized and folded values do not silently become raw observations. A count histogram can share its measure axis with a Rug; density/ECDF cannot be laid on count heights. Radar and Parallel layers require identical dimensions/order. Horizon layers require identical folding parameters. Ambiguous roles (e.g. Dumbbell's second measure) need explicit options.
- Shared named scales are reused, never reset by constructor defaults. Explicit conflicting scale definitions are rejected; edit the shared resource first. When a distribution requires band geometry, an existing categorical point scale is promoted with a native `editScale` child action so all consumers align. Parallel dimension `scale.id` can name an existing compatible scale.
- Implicitly re-encoding one positional field on a shared scale rejects if it would change the meaning still used by another independent owner. Explicit scale IDs retain the ordinary native resource semantics; a different scale remains subject to the existing guide-rebinding constraints. Pie layers preserve the exact category partition and weight; Rose and Radial Bar layers must retain the same area or radius-length mapping.
- `placement` is `front` (default) or `back`. All owned marks move as one block within their existing graphic parent; guides retain their relative order. Independent appearance edits target the new owner; shared scale edits affect all consumers. Constructors consume existing guides (`guides:false`); call `createGuides` once after constructing the view.
- Color uses the source mapping when its field is available at the new layer's statistical grain. Category-only summaries omit an unrelated inherited color while preserving the source layer's mapping; an explicit unsupported color rejects. Interval summaries infer categorical color as groupBy. An explicit Violin split preserves its split-field color. Endpoint summaries require color to be the category; continuous distribution grouping is rejected. Distinct coordinate families and incompatible units remain available through independent `createAdjacentPlot`.
- Line, Polar Line and Area inherit color only when the native path-series appearance contract accepts it at the prospective grouping. A varying per-observation continuous point color becomes a single-color path by default; it does not create artificial series or average the color. Compatible categorical color and explicit source grouping remain intact. Line and Polar Line retain a continuous color that is constant within each series; Area constructor color remains categorical. Explicit `plot.options.color` never silently disappears: incompatible fields reject in both inspection and execution. `plot.inherit.color: false` remains an explicit single-color choice, and `plot.options.groupBy` selects another supported series grain. Evidence: `test/unit/actions/composition/path-layer-color.test.js`.
- Existing `createOverlay` remains the explicit `visibleItems` follower. `createLayerPlot` recomputes its own native statistics from shared source data and is not a second follower implementation or stored chart recipe.
- `describeAction` uses the same constructor planner to report incompatible roles/units without constructing chart candidates. Successful preflight does not replace the native constructor's data-level validation.

### Formal values — `createLayerPlot`

- Implemented: `createLayerPlot({ id?: UserId, source?: ExistingIndependentMarkId, plot: LayerPlotSpecification, placement?: "front"|"back" }): ChartProgram`.
- `LayerPlotSpecification` is the native adjacent constructor union with optional inferable options. No app-only action or prototype patch is used. Default guide creation is suppressed; explicit non-false nested guides are rejected because guides belong to the shared view.
- Proposed (NOT IMPLEMENTED): None.
- Lifecycle: structural create-only; native constructor-specific editors, encoding actions, shared scale editors and `removeMark` own subsequent changes.

### Value coverage — `createLayerPlot`

- ✅ Covered. Evidence: `test/charts/linked-composition/variants/independent-layers/`: approved visual targets, 148 directional constructor combinations, shared resource/ownership, independent appearance, persistence and resize.
- `test/unit/actions/composition/layer-plot.test.js`: incompatible units/coordinates, immutable failures, facet/nested concat and source updates.

### Scoped edits of collected guides

Every collected legend block is validated in the parent layout where it is painted. Scoped public edits and local planning frames retain that visibility ownership: hidden source copies do not conflict with their former child axes. Uncollected guides still participate in native collision checks, and visible parent collisions reject atomically. The temporary editing context is removed before returning or persisting a program. Native source programs remain immutable. Evidence: `test/unit/actions/composition/shared-legend-offset.test.js`.

### Composition audit regression coverage

- `test/unit/actions/composition/audit-composition-regressions.test.js` verifies horizontal Bar/Dot/Lollipop/Line layers with source aggregation, original-field sharing from Violin to raw points, explicit Area/Rug roles, color inheritance suppression, categorical point guide retention, and mixed facet/ordinary atomic appearance edits including persistence and failure isolation.
- Shared concat field identity follows statistical transform provenance; category/value distributions retain their original value-field meaning. Explicit sum/raw comparison retains the value unit while automatic sharing still requires equal measurement operations. Normalized probability, density, count and squared units remain distinct.
- Horizontal categorical Line and compatible group/overlay/stack/diverging layers share a scale in common units; fill/center cannot mix with incompatible layouts. Category-positioned density silhouettes report the same visible-endpoint overlay incompatibility through inspection and execution.

### Binned and raw layer positions

A binned quantitative position may share its scale with an unbinned layer when
provenance resolves both to the same field, type, and measurement units. All
binned consumers still require an identical bin definition. An automatic domain
includes raw observations and binned endpoints without replacing source bin
assignments; explicit domains remain authoritative. Different fields or units
remain incompatible.


## Responsive nested reflow

Facet derivation resolves candidate scales before materializing guides. The final
shared or independent domains remain authoritative during a responsive range
solve; authored `domain: "auto"` is retained. Text metric apply/remove and
inherited theme replay explicitly carry each facet child's resolved domains into
layout-only work. This transient authority is restored on return and never
persisted. Empty full-grid cells retain their resolved shared domains and empty
mark graphics. Intrinsic authored-legend measurement replays resolved intent and
does not independently re-run the parent theme completion hook.

Nested concat source-target edits refresh facet snapshots, occupied bounds and all
ancestor placement while preserving unrelated child identities. The final bounds
owner remains `resolveGraphicBounds`. Legacy rotated header containment uses a
16-ULP scale-relative boundary allowance, matching responsive containment; actual
header/header and header/content intersections remain errors.

Resource-only inferred graphs may accompany native facet/repeat marks. Facet
projection uses a separate private prepared authority from same-source later
revision: exact old/new dataset refs, exact receiver/args and the complete graph
and layout dependency closure must agree. It cannot authorize an unrelated
revision, missing dependent result or changed graph definition. GraphPlot facet
support is unchanged. Projection context is not stored or exposed publicly.

Evidence: `test/unit/actions/composition/nested-responsive-layout.test.js`,
`facet-resource-projection.test.js`, `test/charts/nested-responsive/`, and
`test/browser/nested-responsive.browser.js`. No new authoring options or persisted
schema were introduced by this closure.


### Shared positions during native construction

`createLayerPlot`의 ECDF probability/value 위치는 outer plan이 확정한 기존 scale IDs를
native constructor의 실제 encoding과 사전검사에서 함께 사용한다. 임시 독립 Y scale을
만들었다가 나중에 교체하지 않는다. ECDF edit도 현재 resolved scale identity를 보존한다.
이 private argument scope는 중첩·성공·실패에서 만료하며 public option/codec에는 들어가지 않는다.
Precomputed Interval의 위치 의미는 명시 center field에서 읽고 기존 lower/upper roles와
같은 axis scale을 공유한다. 이 경우에도 x/y scale options의 기존 공개 위치는 바뀌지 않는다.
