# Violin plot contract

The existing `area` style accepts `lineCap`, `lineJoin`, and `miterLimit` and forwards them to the generated Area
owner through create/edit and lifecycle replay. It rejects `cornerRadius`. Exact values and defaults are owned by
[the shared mark-style contract](MARKS.md#shared-stroke-and-rounded-rectangle-style-details).

## `createViolinPlot`

Creation admits the native density position/guide plan through the [single-Y frame preflight](AXES.md#single-y-per-cartesian-frame) before creating the Area or density data. Inferred axis titles continue to preserve existing custom titles.
Evidence: `test/unit/single-y-aggregate-admission.test.js`, `test/unit/actions/charts/facade-guide-reuse.test.js`.

```javascript
createViolinPlot({
  id?, data?, coordinate?, x, y,
  split?, color?, density?, area?, guides?
})
```

- `x`, `y`: field string 또는 `{ field, fieldType?, scale? }`. Exactly one categorical
  (`"nominal" | "ordinal"`) role과 one quantitative role을 요구하며 field type 생략 시 current
  dataset의 finite number 여부로 추론한다.
- `id`: 생략 시 deterministic role ID `"violinPlot"`. 같은 role이 이미 존재하면 explicit ID가
  필요하다.
- `data`, `coordinate`: explicit value, unique/current inference, documented default, error 순서를 따른다.
- `split`: `{ field, domain?: readonly [unknown, unknown] }`. Category field와 다른 field만 허용하고,
  domain 생략은 exactly two observed values에서 first-appearance order로 해결해 provenance에 저장한다.
- `color`: category field 또는 split field의 nominal encoding. String shorthand와 ordinary categorical color
  object를 받는다. Category=color이고 legend를 명시하지 않으면 중복 legend를 생성하지 않는다.
- `density`: `{ bandwidth?, extent?, steps?, kernel?, normalization?, weight?, width?, side? }`.
  `weight`는 `StatisticalWeight`이며 category/split profile마다 같은 weight field를 적용하고 lower density
  transform에 보존한다.
  `width` default는 `{ band: 0.8, resolve: "shared" }`; `band` is `(0, 1]`, resolve는
  `"shared" | "independent"`다. `side` default는 `"both"`; category-x는 `left/right`, category-y는
  `top/bottom` half를 지원한다. Split과 explicit side는 함께 쓸 수 없다. Split half는 independent mode에서도
  category-local maximum을 공유한다.
- `area`: `{ fill?, opacity?, stroke?, strokeWidth?, curve? }`. Field color와 constant fill은 mutually
  exclusive다. Explicit `strokeWidth` without `stroke`는 각 path의 materialized fill을 outline color로 사용한다.
- `guides`: omission/객체/`false` aggregate semantics를 따른다. Axis title은 original x/y field에서
  추론하며 default grid는 horizontal이다.
- Effect: `createAreaMark`, optional fill-outline config, `encodeDensity`, optional `encodeColor`, optional
  `createGuides`를 wrapped child로 호출한다. Category당 child chart를 복제하지 않고 one Cartesian
  coordinate의 band center와 quantitative value scale에 closed path를 materialize한다.
- Lifecycle: stable owner. Source/category/value/split/orientation/statistics는 `editViolinPlot`, lower density
  resource는 `editDensity`, path appearance는 `editAreaMark`, guides는 guide action이 소유한다.

### Formal values — `createViolinPlot`

- Role words: [Role words](COMPLETE_CHARTS.md#role-words)의 `category`, `value`, `color`, `x`, `y`, `orientation`, `data`, `groupBy`, `split`를 자기 option으로 읽는다. 없는 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createViolinPlot({ id?: UserId; data?: UserId; coordinate?: UserId; x: FieldName | ViolinPlotPositionChannel; y: FieldName | ViolinPlotPositionChannel; split?: ViolinPlotSplitOptions; color?: ViolinPlotColorOptions; density?: ViolinPlotDensityOptions; area?: ViolinPlotAreaOptions; guides?: false | CartesianCategoricalGuideOptions })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createViolinPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- Position/inference: ✅ Covered — shortest string call, explicit types/scales, vertical/horizontal, invalid same-role pair,
  unknown/ambiguous data와 atomic failure.
- Density/width: ✅ Covered — defaults, explicit bandwidth/extent/steps, shared/independent, full/half/split, unit/count,
  statistical weight, invalid band/side/split domain.
- Appearance/guides: ✅ Covered — color, fill-following outline, redundant legend suppression, explicit legend,
  axis/grid opt-out.
- Lifecycle: ✅ Covered — Canvas/scale/data/filter/selection/highlight rematerialization, baseline↔category revision,
  facet replay,
  overlay scale sharing, caller/earlier-program immutability.
- No proposal remains for this completed facade contract.
- Evidence: `test/unit/actions/charts/violin-plot-facade.test.js`,
  `test/unit/actions/encodings/{encode-density,edit-density}.test.js`,
  `test/charts/cars-acceleration-violins/`.

## `editViolinPlot`

```javascript
editViolinPlot({ target?, data?, x?, y?, split?, density? })
```

- Stable violin owner를 current/unique/explicit target 순서로 찾는다. `data`, `x`, `y`는 create와 같은
  vocabulary를 사용하며 omitted role은 현재 owner에서 보존한다.
- `x`/`y`는 항상 one categorical + one quantitative pair여야 한다. 두 role의 위치를 바꾸면 orientation,
  category/value scale definition, axes와 measure grid를 같은 immutable result에서 교체한다. Scale ID는
  channel identity로 보존한다.
- `split` object는 replace, `false`는 remove다. Split을 color로 사용하는 동안 제거할 수 없으며 group/color
  selector가 역할 변경의 의미를 잃는 경우 전체 호출을 거부한다.
- `density`는 partial patch다. KDE parameter, width와 side를 보존 또는 교체하고 `${target}DensityDataRevision${n}`
  revision으로 owner를 rebind한다. Labels, filters, selections와 highlights는 ordinary density
  rematerialization lifecycle을 그대로 재생한다.
  `density.weight:false`는 statistical weight를 제거하고 omission은 보존한다.
- Area appearance는 계속 `editAreaMark`가 소유한다. Owner editor는 child appearance API를 숨기지 않는다.

### Formal values — `editViolinPlot`

- Implemented: `editViolinPlot({ target?: UserId; data?: UserId; x?: ViolinPlotPositionChannel; y?: ViolinPlotPositionChannel; split?: false | ViolinPlotSplitOptions; density?: Omit<ViolinPlotDensityOptions, "weight"> & { weight?: StatisticalWeight | false } })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editViolinPlot`

- ✅ Covered: source/category/value/split/orientation/statistics in one edit, stable owner and scale IDs, derived
  revision/release, axes/grid handoff, highlight replay, lower appearance edit and atomic invalid roles.
- ✅ Covered: statistical weight preservation and explicit removal.
- Evidence: `test/unit/actions/charts/violin-plot-facade.test.js`,
  `test/unit/actions/encodings/edit-density.test.js`.

- `area.fill`은 area mark와 같은 `FillPaint`를 사용한다. Gradient fill은 명시적 solid outline과 함께 사용할 수 있지만 stroke 없이 strokeWidth만 지정하는 fill-owned outline은 gradient에서 atomic하게 거부한다.


### Split appearance validation

Color and variable stroke are validated at the actual category × split-field series grain,
including provenance-preserving filtered density datasets. Each half may have its own constant
appearance value; fields varying within a half remain invalid. Evidence:
`test/unit/actions/encodings/compound-color-regressions.test.js`.
