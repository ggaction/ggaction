---
layout: default
title: Mark Actions
description: Create, edit, jitter, and remove semantic chart marks.
---

# Mark Actions

Each declared action has an exact signature and its own stable link. Option tables are generated from types; behavior prose names the owning workflow and its constraints. API layers and [H0–H4 catalog role tags](../../tutorials/hierarchical-authoring.md#catalog-role-tags) are independent classifications. Relative action hierarchy is determined by composition, not by a tag or fixed trace depth.

## `createPointMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createPointMark(options?: TargetedOptions<StrokeStyleDetails & { maxItems?: number | undefined; blend?: BlendMode; shadow?: MarkShadow | false; clip?: boolean; id?: string; data?: string; missing?: MissingPolicy; shape?: PointShape; fill?: FillPaint; outline?: MarkOutline | false; opacity?: number; stroke?: FilledMarkStroke; strokeWidth?: number; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`StrokeStyleDetails`](./../types.md#type-strokestyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`MissingPolicy`](./../types.md#type-missingpolicy) · [`PointShape`](./../types.md#type-pointshape) · [`FillPaint`](./../types.md#type-fillpaint) · [`MarkOutline`](./../types.md#type-markoutline) · [`FilledMarkStroke`](./../types.md#type-filledmarkstroke).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `maxItems` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `shape` | Optional / branch-dependent | `PointShape \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `FilledMarkStroke \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createPointMark({ blend?, shadow?, clip?, id?, data?, maxItems?, missing?, shape?, fill?, outline?, opacity?, stroke?, strokeWidth? } = {})
```

Create a point mark using fourteen named shapes or polygons with area/radius normalization.
`stroke: false` disables the outline and its width at creation. Point `maxItems` defaults to 50,000 and accepts explicit values through 100,000. [Marks](../../api/marks.md)


## `createTickMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createTickMark(options?: TargetedOptions<StrokeStyleDetails & { blend?: BlendMode; shadow?: MarkShadow | false; clip?: boolean; id?: string; data?: string; missing?: MissingPolicy; length?: number; stroke?: string; strokeWidth?: number; opacity?: number; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`StrokeStyleDetails`](./../types.md#type-strokestyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`MissingPolicy`](./../types.md#type-missingpolicy).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `length` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createTickMark({ blend?, shadow?, clip?, id?, data?, length?, stroke?, strokeWidth?, opacity? } = {})
```

Create a centered line glyph that materializes after both x and y are complete.
Length defaults to `14`; stroke width defaults to `2`. [Marks](../../api/marks.md)


## `createStatisticalReference`

**API layer:** user-facing. **Authoring roles:** H1, H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createStatisticalReference(options: TargetedOptions<CreateStatisticalReferenceOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreateStatisticalReferenceOptions`](./../types.md#type-createstatisticalreferenceoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `source` | Required | `string` |
| `axis` | Required | `"x" \| "y"` |
| `population` | Optional / branch-dependent | `"boundData" \| "visibleItems" \| undefined` |
| `field` | Optional / branch-dependent | `string \| undefined` |
| `groupBy` | Optional / branch-dependent | `string \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| false \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `statistics` | Optional / branch-dependent | `readonly [ReferenceStatistic, ReferenceStatistic] \| undefined` |
| `statistic` | Optional / branch-dependent | `ReferenceStatistic \| undefined` |
| `cornerRadius` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopLeft` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomLeft` | Optional / branch-dependent | `number \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `strokeDash` | Optional / branch-dependent | `DashPattern \| DashStyle \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createStatisticalReference({ id?, source, axis, population?, field?, groupBy?, statistic?, statistics?, ...style })
```

Create a statistical line or interval through one public action. `source` is the source mark ID and `axis` is `"x"` or `"y"`.
Omit the statistic keys for a mean line, supply `statistic: { op: "median" }` for another single statistic, or an exact
`statistics` pair for a band. The keys are mutually exclusive and use the existing `ReferenceStatistic` vocabulary.
Quantiles 0.25–0.75 show the central 50%; 0.025–0.975 show the central 95% of data, rather than a confidence interval.
Set `groupBy` to one source field name for a separate result per observed group on either axis, even if that field is not encoded.
Groups retain source order. Visible marks must have a single value of that grouping field; otherwise use `boundData`.
For a distribution's measurement axis, `boundData` uses original observations from density, ECDF, computed
box-summary, and gradient provenance. It preserves repeated observations and source groups instead of averaging
rendering samples. Precomputed summaries keep their supplied data. Grouped aggregate line statistics can use
singleton partitions without changing the source line.
Summarized Dot, Lollipop, and Dumbbell endpoints also follow their original measurement roles.
Horizon accepts quantitative X statistics from source observations; folded Y and temporal X are not numeric statistic axes.
The owned output records the key in `group` beside `value` or `lower`/`upper`. Omitting `groupBy` preserves one overall result.
The default ID is `statisticalReference`; use explicit IDs for additional references. Lines default to `#222222`,
width `2.5`, solid stroke; bands to `#6b7280`, opacity `0.18`, no stroke. Use native Rule styles for lines and Rect styles for bands.
When `groupBy` matches the source Color field without a color aggregate, omitted `stroke` shares that Color scale:
each group's line matches its source marks, and palette edits update both. An explicit `stroke` overrides this default.
Reference groups contribute to the shared appearance domain even when a mark filter hides that group.
Statistical values do not expand positional domains, and distribution-role edits refresh existing references.
This full-only action wraps `createReferenceLine` or `createReferenceBand` and retains their statistical binding,
replay, editing, facet and removal behavior. Literal reference coordinates are not accepted.
[Statistical references](../../api/marks/rule.md#statistical-reference-action)


## `createReferenceLine`

**API layer:** user-facing. **Authoring roles:** H1, H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createReferenceLine(options: TargetedOptions<CreateReferenceLineOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreateReferenceLineOptions`](./../types.md#type-createreferencelineoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `source` | Optional / branch-dependent | `string \| undefined` |
| `x` | Optional / branch-dependent | `unknown` |
| `y` | Optional / branch-dependent | `unknown` |
| `space` | Optional / branch-dependent | `"data" \| "plot" \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `temporalUnit` | Optional / branch-dependent | `TemporalInputUnit \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `strokeDash` | Optional / branch-dependent | `DashPattern \| DashStyle \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `axis` | Optional / branch-dependent | `"x" \| "y"` |
| `population` | Optional / branch-dependent | `"boundData" \| "visibleItems" \| undefined` |
| `field` | Optional / branch-dependent | `string \| undefined` |
| `groupBy` | Optional / branch-dependent | `string \| undefined` |
| `statistic` | Optional / branch-dependent | `ReferenceStatistic` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createReferenceLine({ id?, x?, y?, space?, source?, data?, coordinate?, temporalUnit?, stroke?, strokeWidth?, strokeDash?, opacity? })
```

Create one constant Rule spanning the other plot axis. Exactly one `x` or `y` is required.
Data space is the default: `source` resolves explicit, current eligible, then unique eligible Cartesian layer.
It supplies data, coordinate, scale, field type, and temporal input unit. Source-owned Text aliases are excluded from source inference. Strings are literal values.
Reference constants participate in automatic domains; explicit domains preserve the requested extent.
`temporalUnit` may override the source unit. `data` and `coordinate` are plot-space options only.

With `space: "plot"`, the value must be a finite fraction in `[0,1]`: x runs left to right and y bottom to top.
Existing `data` is explicit or inferred; empty data is supported. `coordinate` follows Cartesian encoding inference.
Plot space rejects `source` and `temporalUnit`. A named `<id>-<axis>` linear scale has domain `[0,1]` and automatic range.
An equivalent scale is reused; a conflicting definition fails. Named scales remain after mark removal.

The default ID is `referenceLine`; a second line needs an explicit ID. Defaults: stroke `#64748b`, width `1`,
dash `"dashed"`, opacity `1`. Lower `encodeX/Y`, `editRuleMark`, `editScale`, and `removeMark` own later changes.
Source binding is selected at creation, so rebinding or removing the source does not rebind or remove the reference.
The shared scale still drives both marks. Add text with `createMarkLabels({ source: id, value: "Target" })`.
[Reference marks](../../api/marks/rule.md#reference-lines-and-bands)


## `createReferenceBand`

**API layer:** user-facing. **Authoring roles:** H1, H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createReferenceBand(options: TargetedOptions<CreateReferenceBandOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreateReferenceBandOptions`](./../types.md#type-createreferencebandoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `source` | Optional / branch-dependent | `string \| undefined` |
| `x` | Optional / branch-dependent | `readonly [unknown, unknown] \| readonly [number, number] \| undefined` |
| `y` | Optional / branch-dependent | `readonly [unknown, unknown] \| readonly [number, number] \| undefined` |
| `space` | Optional / branch-dependent | `"data" \| "plot" \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `temporalUnit` | Optional / branch-dependent | `TemporalInputUnit \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadius` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopLeft` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomLeft` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| false \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `axis` | Optional / branch-dependent | `"x" \| "y"` |
| `population` | Optional / branch-dependent | `"boundData" \| "visibleItems" \| undefined` |
| `field` | Optional / branch-dependent | `string \| undefined` |
| `groupBy` | Optional / branch-dependent | `string \| undefined` |
| `statistics` | Optional / branch-dependent | `readonly [ReferenceStatistic, ReferenceStatistic]` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createReferenceBand({ id?, x?, y?, space?, source?, data?, coordinate?, temporalUnit?, fill?, opacity?, stroke?, strokeWidth? })
```

Create a constant reference band. Exactly one `x: [lower, upper]` or `y: [lower, upper]`
is required. Reversed endpoints produce positive bounds; equal endpoints produce no rectangle.
It uses the same data/plot binding rules as `createReferenceLine`, but data-space bands require quantitative
or temporal source positions. Plot endpoints must both be finite fractions in `[0,1]`.
The default ID is `referenceBand`, fill `#94a3b8`, opacity `0.15`, and stroke `false`.
To set `strokeWidth`, also provide a stroke color. Positions, appearance, scale, and removal remain editable through
`encodeX/Y/X2/Y2`, `editRectMark`, `editScale`, and `removeMark`. No extra dataset is created, and no `editReferenceBand`
is needed. Both reference facades are available in the full entry point.
[Reference marks](../../api/marks/rule.md#reference-lines-and-bands)


## `createMarkLabels`

**API layer:** user-facing. **Authoring roles:** H1, H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createMarkLabels(options?: TargetedOptions<CreateMarkLabelsOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreateMarkLabelsOptions`](./../types.md#type-createmarklabelsoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineHeight` | Optional / branch-dependent | `number \| undefined` |
| `blockAlign` | Optional / branch-dependent | `"first" \| "middle" \| undefined` |
| `inheritColor` | Optional / branch-dependent | `"fill" \| "stroke" \| false \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `source` | Optional / branch-dependent | `string \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `fontSize` | Optional / branch-dependent | `number \| undefined` |
| `fontFamily` | Optional / branch-dependent | `string \| undefined` |
| `fontWeight` | Optional / branch-dependent | `string \| number \| undefined` |
| `align` | Optional / branch-dependent | `"center" \| "end" \| "left" \| "right" \| "start" \| undefined` |
| `baseline` | Optional / branch-dependent | `"alphabetic" \| "bottom" \| "hanging" \| "ideographic" \| "middle" \| "top" \| undefined` |
| `rotation` | Optional / branch-dependent | `RotationInput \| undefined` |
| `dx` | Optional / branch-dependent | `number \| undefined` |
| `dy` | Optional / branch-dependent | `number \| undefined` |
| `layout` | Optional / branch-dependent | `false \| Omit<LabelLayoutOptions, "target"> \| undefined` |
| `placement` | Optional / branch-dependent | `MarkLabelPlacement \| undefined` |
| `format` | Optional / branch-dependent | `ValueFormat \| undefined` |
| `field` | Optional / branch-dependent | `string \| undefined` |
| `value` | Optional / branch-dependent | `unknown` |
| `content` | Optional / branch-dependent | `"category" \| "share" \| "value" \| undefined` |
| `normalizeBy` | Optional / branch-dependent | `"category" \| "source" \| undefined` |
| `select` | Optional / branch-dependent | `MarkSelector \| undefined` |
| `selection` | Optional / branch-dependent | `string \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createMarkLabels({ clip?, id?, source?, field?, value?, content?, normalizeBy?, format?, inheritColor?, lineHeight?, blockAlign?, fill?, opacity?, fontSize?, fontFamily?, fontWeight?, align?, baseline?, rotation?, dx?, dy?, layout?, placement?, select?, selection? } = {})
```

Label source mark items. The default content is the source's semantic value;
Point/Line/Rule/Rect require a field or constant. A Line creates one label per
series at its final path coordinate. The default ID is `<source>-labels`.
Omit `select` and `selection` to label every final item. Pass `select: MarkSelector`
for an inline predicate or `selection: id` for a live stored selection on the same
source. Empty matches are valid, and selected labels keep source item order.
Semantic content is computed before membership filtering, so a selected share label
keeps its percentage of the complete source.
`placement` applies the semantic boundary policy described below during creation.
[Text marks](../../api/marks/text.md)


## `editMarkLabelSelection`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editMarkLabelSelection(options: TargetedOptions<EditMarkLabelSelectionOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditMarkLabelSelectionOptions`](./../types.md#type-editmarklabelselectionoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Required | `string \| ActionTargetList \| ScopedActionTarget` |
| `select` | Optional / branch-dependent | `MarkSelector \| undefined` |
| `selection` | Optional / branch-dependent | `string \| undefined` |
| `all` | Optional / branch-dependent | `true \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editMarkLabelSelection({ target, select })
editMarkLabelSelection({ target, selection })
editMarkLabelSelection({ target, all: true })
```

Replace one attached label layer's final-item membership. Exactly one replacement
branch is required and `target` is never inferred. Inline selectors reuse
`MarkSelector`; named selections must target the same source mark. Selection edits
replay named labels, while selection removal is rejected until dependent labels are
rebound with this action or removed.
[Text marks](../../api/marks/text.md#editmarklabelselectionoptions)


## `editMarkLabelPlacement`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editMarkLabelPlacement(options: TargetedOptions<EditMarkLabelPlacementOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditMarkLabelPlacementOptions`](./../types.md#type-editmarklabelplacementoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Required | `string \| ActionTargetList \| ScopedActionTarget` |
| `placement` | Required | `"auto" \| MarkLabelPlacement` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editMarkLabelPlacement({ target, placement: { anchor, gap?, overflow?, leader? } })
editMarkLabelPlacement({ target, placement: "auto" })
```

Replace semantic placement for one attached label layer. `anchor` is `center`,
`insideStart`, `insideEnd`, `outsideStart`, or `outsideEnd`; `gap` defaults to 4 pixels.
For inside anchors, `overflow` defaults to `hide`, can retry once outside with `outside`,
or can retain an overlong label with `allow`. Optional owned leaders connect the source
boundary to the final text box and replay after collision layout. Bar, directed Rect,
Arc, Cartesian Point, and Polar Point sources are supported. Line keeps endpoint layout,
Rule is rejected, and conflicting placement/collision leaders fail atomically.
Arc outside-start labels hide instead of crossing the Polar center unless `overflow: "allow"`
is explicit.
Pass `"auto"` to restore the legacy source anchor and remove the owned placement leader.
[Text marks](../../api/marks/text.md#editmarklabelplacementoptions)


## `removeMarkLabels`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
removeMarkLabels(options: TargetedOptions<RemoveMarkLabelsOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RemoveMarkLabelsOptions`](./../types.md#type-removemarklabelsoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `source` | Optional / branch-dependent | `string \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
removeMarkLabels({ target })
removeMarkLabels({ source })
```

Remove one attached label layer by ID, or every attached label owned by a source
mark. Exactly one selector is required. The source mark, its selections, and
unrelated labels remain. Label layout policies, generated leaders, and interaction
state attached to removed labels are cleaned up, so later source, scale, Canvas,
and theme edits do not recreate them. Independent Text and annotations continue
to use `removeMark`.
[Text marks](../../api/marks/text.md#removemarklabelsoptions)


## `createAnnotation`

**API layer:** user-facing. **Authoring roles:** H1, H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createAnnotation(options: TargetedOptions<CreateAnnotationOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreateAnnotationOptions`](./../types.md#type-createannotationoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineHeight` | Optional / branch-dependent | `number \| undefined` |
| `blockAlign` | Optional / branch-dependent | `"first" \| "middle" \| undefined` |
| `inheritColor` | Optional / branch-dependent | `"fill" \| "stroke" \| false \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `fontSize` | Optional / branch-dependent | `number \| undefined` |
| `fontFamily` | Optional / branch-dependent | `string \| undefined` |
| `fontWeight` | Optional / branch-dependent | `string \| number \| undefined` |
| `align` | Optional / branch-dependent | `"center" \| "end" \| "left" \| "right" \| "start" \| undefined` |
| `baseline` | Optional / branch-dependent | `"alphabetic" \| "bottom" \| "hanging" \| "ideographic" \| "middle" \| "top" \| undefined` |
| `rotation` | Optional / branch-dependent | `RotationInput \| undefined` |
| `dx` | Optional / branch-dependent | `number \| undefined` |
| `dy` | Optional / branch-dependent | `number \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `text` | Required | `unknown` |
| `format` | Optional / branch-dependent | `ValueFormat \| undefined` |
| `layout` | Optional / branch-dependent | `false \| Omit<LabelLayoutOptions, "target"> \| undefined` |
| `anchor` | Optional / branch-dependent | `"plot-center" \| undefined` |
| `space` | Optional / branch-dependent | `"data" \| "plot" \| "screen" \| undefined` |
| `x` | Optional / branch-dependent | `unknown` |
| `y` | Optional / branch-dependent | `unknown` |
| `source` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `select` | Optional / branch-dependent | `MarkSelector \| undefined` |
| `selection` | Optional / branch-dependent | `string \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createAnnotation({ clip?, id?, text, anchor?, format?, source?, select?, selection?, x?, y?, space?, data?, coordinate?, fill?, opacity?, fontSize?, fontFamily?, fontWeight?, align?, baseline?, rotation?, dx?, dy?, layout? })
```

Create anchored text. Omit x/y/space for a
final-item mark anchor; `source` selects the mark, otherwise current/unique mark
inference applies. A mark anchor can use inline `select` or a named `selection` belonging to the same source; both retain final-item grain, and empty membership stays empty. Coordinate anchors reject these options. Provide both x and y for a data anchor; `source` selects one
complete Cartesian layer whose data, coordinate, scales, field types, and temporal
units are reused. The annotation participates in automatic domains without becoming
a source-owned label.

With `space: "screen"`, x and y are finite logical pixels from the local Canvas top-left, increasing right/down. This branch needs no data, scale or coordinate. It rejects source/data/coordinate/membership and keeps its position across resize, margin, data and scale changes. Nested charts apply their existing child transform. `clip:true` clips to the local Canvas. Edit x/y with `editAnnotation`; field encodings and source placement do not apply.

With `space: "plot"`, x and y are finite fractions in `[0,1]`, where x=0 is left
and y=0 is bottom. Existing `data` is explicit or inferred, and `coordinate` is
optional. Plot anchors reject `source` and use ordinary `<id>-x`/`<id>-y` linear
scales with domain `[0,1]`. The default ID is `annotation`.

`anchor: "plot-center"` supplies plot x/y=0.5, horizontal center alignment, and
middle baseline together. It rejects `x`, `y`, `space`, `source`, `align`, and
`baseline`; optional data, coordinate, styles, and offsets follow the plot branch.
The anchor follows plot bounds on Canvas and margin changes. Plot-anchored notes
can accompany polar and parallel-coordinate charts, including facets. Keep the
note in its Cartesian plot frame by omitting the chart's polar/parallel coordinate.

Omit `layout` or pass `false` to retain the exact anchor. A layout object accepts
`layoutLabels` options except `target`. Later changes use `editAnnotation`, `encodeText`, `encodeX/Y`,
`editTextMark`, `layoutLabels`, `removeLabelLayout`, `editScale`, and `removeMark`.
[Text marks](../../api/marks/text.md#createannotationoptions)


## `editAnnotation`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editAnnotation(options: TargetedOptions<EditAnnotationOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditAnnotationOptions`](./../types.md#type-editannotationoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineHeight` | Optional / branch-dependent | `number \| undefined` |
| `blockAlign` | Optional / branch-dependent | `"first" \| "middle" \| undefined` |
| `inheritColor` | Optional / branch-dependent | `"fill" \| "stroke" \| false \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `fontSize` | Optional / branch-dependent | `number \| undefined` |
| `fontFamily` | Optional / branch-dependent | `string \| undefined` |
| `fontWeight` | Optional / branch-dependent | `string \| number \| undefined` |
| `align` | Optional / branch-dependent | `"center" \| "end" \| "left" \| "right" \| "start" \| undefined` |
| `baseline` | Optional / branch-dependent | `"alphabetic" \| "bottom" \| "hanging" \| "ideographic" \| "middle" \| "top" \| undefined` |
| `rotation` | Optional / branch-dependent | `RotationInput \| undefined` |
| `dx` | Optional / branch-dependent | `number \| undefined` |
| `dy` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `text` | Optional / branch-dependent | `unknown` |
| `format` | Optional / branch-dependent | `ValueFormat \| undefined` |
| `x` | Optional / branch-dependent | `unknown` |
| `y` | Optional / branch-dependent | `unknown` |
| `placement` | Optional / branch-dependent | `"auto" \| MarkLabelPlacement \| undefined` |
| `layout` | Optional / branch-dependent | `false \| Omit<LabelLayoutOptions, "target"> \| undefined` |
| `all` | Optional / branch-dependent | `true \| undefined` |
| `select` | Optional / branch-dependent | `MarkSelector \| undefined` |
| `selection` | Optional / branch-dependent | `string \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editAnnotation({ target?, text?, format?, x?, y?, placement?, layout?, select?, selection?, all?, blend?, shadow?, clip?, fill?, outline?, opacity?, fontSize?, fontFamily?, fontWeight?, align?, baseline?, rotation?, dx?, dy?, lineHeight?, blockAlign?, inheritColor?, lineCap?, lineJoin?, miterLimit? })
```

Edit existing Text or attached labels in one atomic change. Available in Full. Choose `target` explicitly,
otherwise the current Text or one unique Text is used. An empty edit, ambiguous target or invalid child option rejects
without changing the program or its trace.

`x` and `y` replace existing independent Cartesian constant datums using the same scales, field types and temporal
units. Existing screen anchors instead use finite local Canvas logical pixels. Supply either or both. Source-owned labels and field-driven or conditional positions reject this patch.
`text` supplies constant content; `format` alone reformats existing constant content. Style options follow
`editTextMark`. An encoded dx/dy channel must be edited through its encoding action instead.

For attached labels, exactly one of `select`, `selection`, or `all:true` replaces membership through `editMarkLabelSelection`. Independent annotations reject membership edits. Named selection and source revisions keep their native replay and removal rules.

`placement` uses `editMarkLabelPlacement`; `"auto"` restores its ordinary source anchor. A `layout` object uses
`layoutLabels`, and `false` removes collision layout. These edits retain source ownership, selection, replay and
removal behavior. The action also accepts ordinary Text layers; no separate annotation registry is required.
[Text marks](../../api/marks/text.md#editannotationoptions)


## `createTextMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createTextMark(options?: TargetedOptions<TextMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`TextMarkOptions`](./../types.md#type-textmarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineHeight` | Optional / branch-dependent | `number \| undefined` |
| `blockAlign` | Optional / branch-dependent | `"first" \| "middle" \| undefined` |
| `inheritColor` | Optional / branch-dependent | `"fill" \| "stroke" \| false \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `source` | Optional / branch-dependent | `string \| undefined` |
| `text` | Optional / branch-dependent | `unknown` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `fontSize` | Optional / branch-dependent | `number \| undefined` |
| `fontFamily` | Optional / branch-dependent | `string \| undefined` |
| `fontWeight` | Optional / branch-dependent | `string \| number \| undefined` |
| `align` | Optional / branch-dependent | `"center" \| "end" \| "left" \| "right" \| "start" \| undefined` |
| `baseline` | Optional / branch-dependent | `"alphabetic" \| "bottom" \| "hanging" \| "ideographic" \| "middle" \| "top" \| undefined` |
| `rotation` | Optional / branch-dependent | `RotationInput \| undefined` |
| `dx` | Optional / branch-dependent | `number \| undefined` |
| `dy` | Optional / branch-dependent | `number \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createTextMark({ blend?, shadow?, clip?, id?, data?, source?, text?, inheritColor?, lineHeight?, blockAlign?, fill?, outline?, opacity?, fontSize?, fontFamily?, fontWeight?, align?, baseline?, rotation?, dx?, dy? } = {})
```

Create a semantic text layer. Omitted data and position attach to the current
or unique compatible point, bar, line, rect, rule, or arc layer. Line text anchors
at each series' final path coordinate; Arc text anchors at
sector centers. `text` is constant-content shorthand. Source-owned text follows final source positions and never
contributes independent scale-domain values. Source field or scale changes also drive its labels and guides.
Direct `encodeX/Y` on attached Text is rejected: edit the source, use `editTextMark({ blend?, shadow?, dx, dy })`, or create
independent Text with explicit `data` to author its positions. Independent Text accepts field or datum positions;
all-constant x/y/text produces one item, while any field-bound encoding uses row grain.
Row-backed text supports `encodeColor`; explicit fill conflicts with that encoding.
Attached labels accept `inheritColor: "fill" | "stroke" | false` to follow source appearance.
Explicit fill overrides inheritance. Inheritance adds no color scale or duplicate legend.
`rotation` accepts a finite legacy number in radians or an explicit
`{ value, unit: "degrees" | "radians" }` object; both normalize to concrete
radians. `createMarkLabels`, `createAnnotation`, and `editTextMark` share this
input contract. Newlines split text into resolved lines; `lineHeight` sets pixel spacing
(default `1.2 * fontSize`). `blockAlign: "first"` anchors the first line; `"middle"`
centers the entire block vertically. Empty internal lines are retained.
[Text marks](../../api/marks/text.md)


## `editTextMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
editTextMark(options: TargetedOptions<EditTextMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditTextMarkOptions`](./../types.md#type-edittextmarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `textOverrides` | Optional / branch-dependent | `"auto" \| readonly TextOverride[] \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineHeight` | Optional / branch-dependent | `number \| undefined` |
| `blockAlign` | Optional / branch-dependent | `"first" \| "middle" \| undefined` |
| `inheritColor` | Optional / branch-dependent | `"fill" \| "stroke" \| false \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `fontSize` | Optional / branch-dependent | `number \| undefined` |
| `fontFamily` | Optional / branch-dependent | `string \| undefined` |
| `fontWeight` | Optional / branch-dependent | `string \| number \| undefined` |
| `align` | Optional / branch-dependent | `"center" \| "end" \| "left" \| "right" \| "start" \| undefined` |
| `baseline` | Optional / branch-dependent | `"alphabetic" \| "bottom" \| "hanging" \| "ideographic" \| "middle" \| "top" \| undefined` |
| `rotation` | Optional / branch-dependent | `RotationInput \| undefined` |
| `dx` | Optional / branch-dependent | `number \| undefined` |
| `dy` | Optional / branch-dependent | `number \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editTextMark({ blend?, shadow?, clip?, target?, inheritColor?, lineHeight?, blockAlign?, fill?, outline?, opacity?, fontSize?, fontFamily?, fontWeight?, align?, baseline?, rotation?, dx?, dy? })
```

Edit text typography and graphical offsets without changing its semantic
source or position. [Text marks](../../api/marks/text.md)


## `layoutLabels`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
layoutLabels(options?: TargetedOptions<LabelLayoutOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`LabelLayoutOptions`](./../types.md#type-labellayoutoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `axis` | Optional / branch-dependent | `LabelLayoutAxis \| undefined` |
| `padding` | Optional / branch-dependent | `number \| undefined` |
| `maxDisplacement` | Optional / branch-dependent | `number \| undefined` |
| `bounds` | Optional / branch-dependent | `LabelLayoutBounds \| undefined` |
| `leader` | Optional / branch-dependent | `false \| LabelLeaderOptions \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
layoutLabels({ target?, axis?, padding?, maxDisplacement?, bounds?, leader? } = {})
```

Assign deterministic collision-aware placement to one complete text mark.
Displacement may use x, y, or both axes and remains inside plot or Canvas
bounds when possible. Optional leaders connect displaced labels to their
stored source anchors. Impossible layouts retain a stable best effort and a
warning summary. [Text marks](../../api/marks/text.md)


## `removeLabelLayout`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
removeLabelLayout(options?: TargetedOptions<RemoveLabelLayoutOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RemoveLabelLayoutOptions`](./../types.md#type-removelabellayoutoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
removeLabelLayout({ target? } = {})
```

Remove one text mark's layout policy and leader collection, then restore its
semantic base positions. [Text marks](../../api/marks/text.md)

### Position capability matrix

<!-- action-capabilities:position:start -->

| Action | Supported marks | Field types | Important modes |
| --- | --- | --- | --- |
| `encodeX` | point, line, area, bar, rect, rule, tick, text | point/line/area/bar/rect/rule/tick/text: quantitative, temporal, ordinal, nominal | field; rule, area, rect, and independent text also accept datum; bar accepts aggregate or bin |
| `encodeY` | point, line, area, bar, rect, rule, tick, text | point/line/area/bar/rect/rule/tick/text: quantitative, temporal, ordinal, nominal | field; rule, area, rect, and independent text also accept datum; bar accepts aggregate, count or bin |
| `encodeX2` / `encodeY2` | area, ranged bar, rect, rule | area/ranged bar/rect/rule: matching primary | secondary field; rule, area, and rect also accept datum |
| `encodeTheta` | point, line, arc | point/line: quantitative, temporal, ordinal, nominal; arc: quantitative, ordinal, nominal | arc maps direct quantitative values, category counts, or category-weighted sums to proportional sectors |
| `encodeR` | point, line, arc | point/line/arc: quantitative | radial position; arc combines it with a categorical theta band |
| `encodeParallelCoordinates` | line | line: quantitative, ordinal | atomic ordered dimensions; one namespaced scale and axis per dimension |
| `encodeDx` / `encodeDy` | text | text: quantitative | independent Text only; finite field or constant logical-pixel offsets, no scale or guide; field offsets establish row grain |

<!-- action-capabilities:position:end -->

Temporal input branches accept `temporalUnit: "auto" | "year" | "timestamp"`.
Timestamp means Unix milliseconds; year means UTC January 1. Omission preserves
the existing parser. Same-binding reassignment retains an explicit unit; a new
binding clears it. Domains and tick values are already normalized timestamps.
[Temporal input](../../api/position/temporal.md)


## `editPointMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
editPointMark(options: TargetedOptions<StrokeStyleDetails & { maxItems?: number | undefined; blend?: BlendMode; shadow?: MarkShadow | false; clip?: boolean; target?: string; missing?: MissingPolicy; shape?: PointShape; fill?: FillPaint; outline?: MarkOutline | false; opacity?: number; stroke?: FilledMarkStroke; strokeWidth?: number; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`StrokeStyleDetails`](./../types.md#type-strokestyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`MissingPolicy`](./../types.md#type-missingpolicy) · [`PointShape`](./../types.md#type-pointshape) · [`FillPaint`](./../types.md#type-fillpaint) · [`MarkOutline`](./../types.md#type-markoutline) · [`FilledMarkStroke`](./../types.md#type-filledmarkstroke).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `maxItems` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `shape` | Optional / branch-dependent | `PointShape \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `FilledMarkStroke \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editPointMark({ blend?, shadow?, clip?, target?, maxItems?, missing?, shape?, fill?, outline?, opacity?, stroke?, strokeWidth? })
```

Change point shape, appearance, or `maxItems` capacity and rematerialize its concrete items.
Explicit `maxItems: undefined` restores the 50,000 default after raw/item preflight.
`stroke: false` disables the outline and its width. [Marks](../../api/marks.md)


## `editTickMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
editTickMark(options: TargetedOptions<StrokeStyleDetails & { blend?: BlendMode; shadow?: MarkShadow | false; clip?: boolean; target?: string; missing?: MissingPolicy; length?: number; stroke?: string; strokeWidth?: number; opacity?: number; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`StrokeStyleDetails`](./../types.md#type-strokestyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`MissingPolicy`](./../types.md#type-missingpolicy).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `length` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editTickMark({ blend?, shadow?, clip?, target?, length?, stroke?, strokeWidth?, opacity? })
```

Partially edit Tick length or constant line appearance while preserving data,
position, and other assignments. [Marks](../../api/marks.md)


## `jitterPoints`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
jitterPoints(options: TargetedOptions<JitterPointsOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`JitterPointsOptions`](./../types.md#type-jitterpointsoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `channel` | Required | `"both" \| "x" \| "y"` |
| `maxOffset` | Required | `JitterMaxOffset` |
| `seed` | Optional / branch-dependent | `string \| number \| undefined` |
| `key` | Optional / branch-dependent | `string \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
jitterPoints({ target?, channel, maxOffset, seed?, key? })
```

Assign deterministic bounded graphical jitter to one Cartesian point mark with
`channel: "x"`, `"y"`, or `"both"`. Both axes use independent offsets. Use
exactly one of `maxOffset.pixels` or `maxOffset.band`; calling the action again
replaces the previous policy from the semantic base positions. [Point marks](../../api/marks/point.md)


## `removeJitter`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
removeJitter(options?: TargetedOptions<RemoveJitterOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RemoveJitterOptions`](./../types.md#type-removejitteroptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
removeJitter({ target? } = {})
```

Remove the target point mark's jitter assignment and restore positions derived
directly from its semantic encodings. [Point marks](../../api/marks/point.md)


## `packPoints`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
packPoints(options: TargetedOptions<PackPointsOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`PackPointsOptions`](./../types.md#type-packpointsoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `channel` | Required | `"x" \| "y"` |
| `maxOffset` | Optional / branch-dependent | `PointPackingMaxOffset \| undefined` |
| `padding` | Optional / branch-dependent | `number \| undefined` |
| `key` | Optional / branch-dependent | `string \| undefined` |
| `overflow` | Optional / branch-dependent | `"error" \| "overlap" \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
packPoints({ target?, channel, maxOffset?, padding?, key?, overflow? })
```

Deterministically displace Point glyphs only on a categorical x or y axis to
avoid overlap while preserving measure coordinates. The default overflow policy
fails atomically; `"overlap"` records unresolved best-effort placements.
[Point marks](../../api/marks/point.md)


## `removePointPacking`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
removePointPacking(options?: TargetedOptions<RemovePointPackingOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RemovePointPackingOptions`](./../types.md#type-removepointpackingoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
removePointPacking({ target? } = {})
```

Remove stored point packing and rematerialize the current semantic scale
positions. [Point marks](../../api/marks/point.md)


## `removeMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
removeMark(options?: TargetedOptions<RemoveMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RemoveMarkOptions`](./../types.md#type-removemarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
removeMark({ target? })
```

Remove one stable mark owner and its owned state while preserving source data
and independently shared resources. [Marks](../../api/marks.md)


## `removeReferenceLine`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
removeReferenceLine(options?: TargetedOptions<RemoveChartNoteOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RemoveChartNoteOptions`](./../types.md#type-removechartnoteoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

Behavior, inference, resets, and errors: [removeReferenceLine, removeReferenceBand, removeStatisticalReference, removeAnnotation](./marks.md#removereferenceline-removereferenceband-removestatisticalreference-removeannotation).



## `removeReferenceBand`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
removeReferenceBand(options?: TargetedOptions<RemoveChartNoteOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RemoveChartNoteOptions`](./../types.md#type-removechartnoteoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

Behavior, inference, resets, and errors: [removeReferenceLine, removeReferenceBand, removeStatisticalReference, removeAnnotation](./marks.md#removereferenceline-removereferenceband-removestatisticalreference-removeannotation).



## `removeStatisticalReference`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
removeStatisticalReference(options?: TargetedOptions<RemoveChartNoteOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RemoveChartNoteOptions`](./../types.md#type-removechartnoteoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

Behavior, inference, resets, and errors: [removeReferenceLine, removeReferenceBand, removeStatisticalReference, removeAnnotation](./marks.md#removereferenceline-removereferenceband-removestatisticalreference-removeannotation).



## `removeAnnotation`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
removeAnnotation(options?: TargetedOptions<RemoveChartNoteOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RemoveChartNoteOptions`](./../types.md#type-removechartnoteoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

Behavior, inference, resets, and errors: [removeReferenceLine, removeReferenceBand, removeStatisticalReference, removeAnnotation](./marks.md#removereferenceline-removereferenceband-removestatisticalreference-removeannotation).



## `createLineMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createLineMark(options?: TargetedOptions<StrokeStyleDetails & { blend?: BlendMode; shadow?: MarkShadow | false; clip?: boolean; missing?: PathMissingPolicy; id?: string; data?: string; strokeWidth?: number; curve?: CurveInterpolation; tension?: number; stroke?: string; opacity?: number; closed?: boolean; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`StrokeStyleDetails`](./../types.md#type-strokestyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`PathMissingPolicy`](./../types.md#type-pathmissingpolicy) · [`CurveInterpolation`](./../types.md#type-curveinterpolation).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `missing` | Optional / branch-dependent | `PathMissingPolicy \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `curve` | Optional / branch-dependent | `CurveInterpolation \| undefined` |
| `tension` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `closed` | Optional / branch-dependent | `boolean \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createLineMark({ blend?, shadow?, clip?, missing?, id?, data?, stroke?, strokeWidth?, opacity?, curve?, tension?, closed? } = {})
```

Create a semantic line mark and empty path collection. Curve defaults to
`"linear"`; explicit curve and `strokeWidth` values are retained during
rematerialization. A compatible layered source can provide data, positions,
shared scales, and a grain-preserving aggregate such as `mean`; bar-only bin,
stack, and offset policies are not inherited. `closed: true` closes each Polar
series as a radar path.
For direct Cartesian quantitative/temporal positions, opt-in `missing: "break"`
preserves null/absent observations as independent valid runs. The default remains
strict. Each run is a path and selection item; curves restart at each gap.
[Marks](../../api/marks.md)


## `editLineMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
editLineMark(options: TargetedOptions<StrokeStyleDetails & { blend?: BlendMode; shadow?: MarkShadow | false; clip?: boolean; missing?: PathMissingPolicy; target?: string; strokeWidth?: number; curve?: CurveInterpolation; tension?: number; stroke?: string; opacity?: number; closed?: boolean; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`StrokeStyleDetails`](./../types.md#type-strokestyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`PathMissingPolicy`](./../types.md#type-pathmissingpolicy) · [`CurveInterpolation`](./../types.md#type-curveinterpolation).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `missing` | Optional / branch-dependent | `PathMissingPolicy \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `curve` | Optional / branch-dependent | `CurveInterpolation \| undefined` |
| `tension` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `closed` | Optional / branch-dependent | `boolean \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editLineMark({ blend?, shadow?, clip?, missing?, target?, stroke?, strokeWidth?, opacity?, curve?, tension?, closed? })
```

Edit line appearance or its explicit missing-coordinate policy and rematerialize
concrete path commands without changing field encodings. [Marks](../../api/marks.md)


## `createBarMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createBarMark(options?: TargetedOptions<RectStyleDetails & { blend?: BlendMode; shadow?: MarkShadow | false; clip?: boolean; id?: string; data?: string; orientation?: "vertical" | "horizontal"; missing?: MissingPolicy; fill?: FillPaint; outline?: MarkOutline | false; opacity?: number; stroke?: FilledMarkStroke; strokeWidth?: number; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RectStyleDetails`](./../types.md#type-rectstyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`MissingPolicy`](./../types.md#type-missingpolicy) · [`FillPaint`](./../types.md#type-fillpaint) · [`MarkOutline`](./../types.md#type-markoutline) · [`FilledMarkStroke`](./../types.md#type-filledmarkstroke).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadius` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopLeft` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomLeft` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `orientation` | Optional / branch-dependent | `"horizontal" \| "vertical" \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `FilledMarkStroke \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createBarMark({ blend?, shadow?, clip?, id?, data?, orientation?, fill?, outline?, opacity?, stroke?, strokeWidth? } = {})
```

Create a semantic bar mark and empty rect collection.
`stroke: false` disables the outline and its width at creation. [Marks](../../api/marks.md)

Global `cornerRadius` and per-corner `cornerRadiusTopLeft`, `cornerRadiusTopRight`,
`cornerRadiusBottomRight`, and `cornerRadiusBottomLeft` use non-negative logical pixels.
Each corner override wins over the global fallback and clamps to half the smaller item side.
Omitted corners fall back to the global radius or zero; edits retain unspecified overrides.


## `editBarMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
editBarMark(options: TargetedOptions<RectStyleDetails & { blend?: BlendMode; shadow?: MarkShadow | false; clip?: boolean; target?: string; missing?: MissingPolicy; fill?: FillPaint; outline?: MarkOutline | false; opacity?: number; stroke?: FilledMarkStroke; strokeWidth?: number; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RectStyleDetails`](./../types.md#type-rectstyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`MissingPolicy`](./../types.md#type-missingpolicy) · [`FillPaint`](./../types.md#type-fillpaint) · [`MarkOutline`](./../types.md#type-markoutline) · [`FilledMarkStroke`](./../types.md#type-filledmarkstroke).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadius` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopLeft` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomLeft` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `FilledMarkStroke \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editBarMark({ clip?, target?, blend?, shadow?, fill?, outline?, opacity?, stroke?, strokeWidth? })
```

Edit whole-bar appearance and rematerialize every concrete rectangle.
Use `blend: "multiply"`, `"screen"`, or `"difference"` to composite each bar fill and outline once over earlier
content; `blend: "normal"` restores ordinary painting. Omission preserves the current mode.
`stroke: false` removes the visible outline; constant fill conflicts with a
field-driven color encoding. [Marks](../../api/marks.md)


Cardinal line `tension` is a finite number from 0 to 1 (default 0); it scales tangents by `1-tension`.
The line facade forwards `line.tension`; changing to another curve clears the previous setting.
Global `cornerRadius` and per-corner `cornerRadiusTopLeft`, `cornerRadiusTopRight`,
`cornerRadiusBottomRight`, and `cornerRadiusBottomLeft` use non-negative logical pixels.
Each corner override wins over the global fallback and clamps to half the smaller item side.
Omitted corners fall back to the global radius or zero; edits retain unspecified overrides.


## `createAreaMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createAreaMark(options?: TargetedOptions<StrokeStyleDetails & { blend?: BlendMode; shadow?: MarkShadow | false; clip?: boolean; id?: string; data?: string; fill?: FillPaint; outline?: MarkOutline | false; opacity?: number; stroke?: string; strokeWidth?: number; curve?: CurveInterpolation; missing?: PathMissingPolicy; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`StrokeStyleDetails`](./../types.md#type-strokestyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`FillPaint`](./../types.md#type-fillpaint) · [`MarkOutline`](./../types.md#type-markoutline) · [`CurveInterpolation`](./../types.md#type-curveinterpolation) · [`PathMissingPolicy`](./../types.md#type-pathmissingpolicy).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `curve` | Optional / branch-dependent | `CurveInterpolation \| undefined` |
| `missing` | Optional / branch-dependent | `PathMissingPolicy \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createAreaMark({ blend?, shadow?, clip?, id?, data?, fill?, outline?, opacity?, stroke?, strokeWidth?, curve?, missing? } = {})
```

Create a semantic area mark and empty path collection. Fixed fill defaults to
`"#4c78a8"`; opacity defaults to `0.2`. Optional outlines default to width `1`.
Curve defaults to `"linear"` and accepts the shared eight-value vocabulary.
[Marks](../../api/marks.md)

Area `missing` defaults to `"error"`. `"break"` splits null/undefined measured endpoints into closed segments with at least two samples; independent positions and nonfinite values remain strict. Density/Horizon missing policies are not reinterpreted.


## `createRuleMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createRuleMark(options?: TargetedOptions<{ clip?: boolean; id?: string; data?: string; missing?: "error" | "skip" } & RuleStyleOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RuleStyleOptions`](./../types.md#type-rulestyleoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `missing` | Optional / branch-dependent | `"error" \| "skip" \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `strokeDash` | Optional / branch-dependent | `DashPattern \| DashStyle \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createRuleMark({ blend?, shadow?, clip?, id?, data?, stroke?, strokeWidth?, strokeDash?, opacity? } = {})
```

Create a semantic rule mark and empty line collection. The first omitted ID is
`"rule"`; data defaults to current data. [Marks](../../api/marks.md)


## `editRuleMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
editRuleMark(options: TargetedOptions<{ clip?: boolean; target?: string; missing?: "error" | "skip" } & RuleStyleOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RuleStyleOptions`](./../types.md#type-rulestyleoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `missing` | Optional / branch-dependent | `"error" \| "skip" \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `strokeDash` | Optional / branch-dependent | `DashPattern \| DashStyle \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editRuleMark({ blend?, shadow?, clip?, target?, stroke?, strokeWidth?, strokeDash?, opacity? })
```

Edit constant Rule appearance through the four existing encoding owners. At least
one style is required; field appearance conflicts with scalar editing. Creation
accepts the same styles. [Rule marks](../../api/marks/rule.md)


## `editAreaMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
editAreaMark(options: TargetedOptions<StrokeStyleDetails & { blend?: BlendMode; shadow?: MarkShadow | false; clip?: boolean; target?: string; fill?: FillPaint; outline?: MarkOutline | false; opacity?: number; stroke?: string | false; strokeWidth?: number; curve?: CurveInterpolation; missing?: PathMissingPolicy; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`StrokeStyleDetails`](./../types.md#type-strokestyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`FillPaint`](./../types.md#type-fillpaint) · [`MarkOutline`](./../types.md#type-markoutline) · [`CurveInterpolation`](./../types.md#type-curveinterpolation) · [`PathMissingPolicy`](./../types.md#type-pathmissingpolicy).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| false \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `curve` | Optional / branch-dependent | `CurveInterpolation \| undefined` |
| `missing` | Optional / branch-dependent | `PathMissingPolicy \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editAreaMark({ blend?, shadow?, clip?, target?, fill?, outline?, opacity?, stroke?, strokeWidth?, curve?, missing? })
```

Edit constant area appearance. `stroke: false` removes an existing outline.
[Marks](../../api/marks.md)


## `createArcMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createArcMark(options?: TargetedOptions<StrokeStyleDetails & { blend?: BlendMode; shadow?: MarkShadow | false; id?: string; data?: string; innerRadius?: ArcInnerRadius; padAngle?: number; fill?: FillPaint; outline?: MarkOutline | false; opacity?: number; stroke?: string; strokeWidth?: number; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`StrokeStyleDetails`](./../types.md#type-strokestyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`ArcInnerRadius`](./../types.md#type-arcinnerradius) · [`FillPaint`](./../types.md#type-fillpaint) · [`MarkOutline`](./../types.md#type-markoutline).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `innerRadius` | Optional / branch-dependent | `ArcInnerRadius \| undefined` |
| `padAngle` | Optional / branch-dependent | `number \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createArcMark({ blend?, shadow?, id?, data?, innerRadius?, padAngle?, fill?, outline?, opacity?, stroke?, strokeWidth? } = {})
```

Create a semantic arc mark and empty closed-path collection. Direct
quantitative theta, category counts, or category-weighted sums materialize
proportional pie or donut sectors; categorical theta plus radius materializes
radial sectors. [Marks](../../api/marks/line-area.md#arc-marks)


## `editArcMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
editArcMark(options: TargetedOptions<StrokeStyleDetails & { blend?: BlendMode; shadow?: MarkShadow | false; target?: string; innerRadius?: ArcInnerRadius; padAngle?: number; fill?: FillPaint; outline?: MarkOutline | false; opacity?: number; stroke?: string | false; strokeWidth?: number; }>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`StrokeStyleDetails`](./../types.md#type-strokestyledetails) · [`BlendMode`](./../types.md#type-blendmode) · [`MarkShadow`](./../types.md#type-markshadow) · [`ArcInnerRadius`](./../types.md#type-arcinnerradius) · [`FillPaint`](./../types.md#type-fillpaint) · [`MarkOutline`](./../types.md#type-markoutline).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `innerRadius` | Optional / branch-dependent | `ArcInnerRadius \| undefined` |
| `padAngle` | Optional / branch-dependent | `number \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| false \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editArcMark({ blend?, shadow?, target?, innerRadius?, padAngle?, fill?, outline?, opacity?, stroke?, strokeWidth? })
```

Edit arc geometry or appearance and rematerialize complete sector paths.
`stroke: false` disables the outline and its width.
[Marks](../../api/marks/line-area.md#arc-marks)


## `createRectMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
createRectMark(options?: TargetedOptions<RectMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`RectMarkOptions`](./../types.md#type-rectmarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| false \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadius` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopLeft` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomLeft` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createRectMark({ blend?, shadow?, clip?, id?, data?, fill?, outline?, opacity?, stroke?, strokeWidth? } = {})
```

Create a semantic rect mark and empty rect collection. Two discrete x/y bands
or complete x/x2 and y/y2 endpoint pairs materialize observed cells. Rects do
not infer bar aggregation, baseline, stack, or width semantics.
[Rect marks](../../api/marks/rect.md)

Global `cornerRadius` and per-corner `cornerRadiusTopLeft`, `cornerRadiusTopRight`,
`cornerRadiusBottomRight`, and `cornerRadiusBottomLeft` use non-negative logical pixels.
Each corner override wins over the global fallback and clamps to half the smaller item side.
Omitted corners fall back to the global radius or zero; edits retain unspecified overrides.


## `editRectMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Available by v0.0.13. See [release compatibility](../../version.md).

```typescript
editRectMark(options: TargetedOptions<EditRectMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditRectMarkOptions`](./../types.md#type-editrectmarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadius` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopLeft` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusTopRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomRight` | Optional / branch-dependent | `number \| undefined` |
| `cornerRadiusBottomLeft` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `missing` | Optional / branch-dependent | `MissingPolicy \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| false \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editRectMark({ blend?, shadow?, clip?, target?, fill?, outline?, opacity?, stroke?, strokeWidth? })
```

Edit rect appearance and rematerialize complete cells. Constant fill conflicts
with field-driven color. `stroke: false` disables the outline.
[Rect marks](../../api/marks/rect.md)

Global `cornerRadius` and per-corner `cornerRadiusTopLeft`, `cornerRadiusTopRight`,
`cornerRadiusBottomRight`, and `cornerRadiusBottomLeft` use non-negative logical pixels.
Each corner override wins over the global fallback and clamps to half the smaller item side.
Omitted corners fall back to the global radius or zero; edits retain unspecified overrides.


## `createOverlay`

**API layer:** user-facing. **Authoring roles:** H1, H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createOverlay(options?: TargetedOptions<CreateOverlayOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreateOverlayOptions`](./../types.md#type-createoverlayoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `source` | Optional / branch-dependent | `string \| undefined` |
| `basis` | Optional / branch-dependent | `"visibleItems" \| undefined` |
| `series` | Optional / branch-dependent | `"source" \| "total" \| undefined` |
| `missing` | Optional / branch-dependent | `"break" \| "connect" \| undefined` |
| `orderBy` | Optional / branch-dependent | `"x" \| "y" \| undefined` |
| `type` | Optional / branch-dependent | `"line" \| "point" \| undefined` |
| `line` | Optional / branch-dependent | `OverlayLineAppearance \| undefined` |
| `point` | Optional / branch-dependent | `OverlayPointAppearance \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createOverlay({ id?, source?, type?, basis?, series?, missing?, orderBy?, line?, point? } = {})
```

Add a line or point layer that follows a source mark's visible results. Bar overlays connect actual bar endpoints after aggregation, binning, grouping or stacking. `type` defaults to `line`; `series` defaults to `source`. Use `series: "total"` for the outer endpoints of stacked bars. Connecting a scatterplot requires `orderBy: "x"` or `"y"`. Appearance remains independently editable through ordinary encoding and mark actions. Inherited source colors stop following when the overlay receives an explicit color assignment.


## `editOverlay`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editOverlay(options: TargetedOptions<EditOverlayOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditOverlayOptions`](./../types.md#type-editoverlayoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `follow` | Optional / branch-dependent | `boolean \| undefined` |
| `source` | Optional / branch-dependent | `string \| undefined` |
| `series` | Optional / branch-dependent | `"source" \| "total" \| undefined` |
| `missing` | Optional / branch-dependent | `"break" \| "connect" \| undefined` |
| `orderBy` | Optional / branch-dependent | `"x" \| "y" \| undefined` |
| `type` | Optional / branch-dependent | `"line" \| "point" \| undefined` |
| `line` | Optional / branch-dependent | `OverlayLineAppearance \| undefined` |
| `point` | Optional / branch-dependent | `OverlayPointAppearance \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editOverlay({ target?, source?, series?, missing?, orderBy?, follow? })
```

Change an overlay's dependency or gap policy. `follow: false` freezes current result geometry as an independent, normalized plot snapshot; it cannot be combined with other edits. Edit the source to change a following overlay's positions. Ordinary mark and encoding actions change its appearance.


## `createImageMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createImageMark(options?: TargetedOptions<CreateImageMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreateImageMarkOptions`](./../types.md#type-createimagemarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `image` | Optional / branch-dependent | `string \| undefined` |
| `viewport` | Optional / branch-dependent | `"auto" \| { x: number; y: number; width: number; height: number; } \| undefined` |
| `fit` | Optional / branch-dependent | `"contain" \| "cover" \| "fill" \| undefined` |
| `align` | Optional / branch-dependent | `readonly [number, number] \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `alt` | Optional / branch-dependent | `string \| undefined` |
| `clip` | Optional / branch-dependent | `false \| GraphicClip \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```js
createImageMark({ id?, image?, viewport?, fit?, align?, opacity?, alt?, clip?, shadow? } = {})
```

Create one resource-backed image item. Unique source inference and the first `image`
role are supported. Viewport defaults to the plot, fit to contain and align to center.
The [image tutorial](../../tutorials/image-assets.md) shares its public program with all
four renderer tests.


## `editImageMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editImageMark(options: TargetedOptions<EditImageMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditImageMarkOptions`](./../types.md#type-editimagemarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `image` | Optional / branch-dependent | `string \| undefined` |
| `viewport` | Optional / branch-dependent | `"auto" \| { x: number; y: number; width: number; height: number; } \| undefined` |
| `fit` | Optional / branch-dependent | `"contain" \| "cover" \| "fill" \| undefined` |
| `align` | Optional / branch-dependent | `readonly [number, number] \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `alt` | Optional / branch-dependent | `string \| undefined` |
| `clip` | Optional / branch-dependent | `false \| GraphicClip \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```js
editImageMark({ target?, image?, viewport?, fit?, align?, opacity?, alt?, clip?, shadow? })
```

Edit an existing image mark; omission preserves options. `viewport:"auto"` resets
to the plot. Explicit geometry adds clipping to the always-clipped viewport.


## `createFlowNodes`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createFlowNodes(options?: TargetedOptions<FlowNodesOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`FlowNodesOptions`](./../types.md#type-flownodesoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `layout` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `nodes` | Optional / branch-dependent | `(FlowBodyPaint & { readonly overrides?: readonly (FlowBodyPaint & { readonly key: RowKey; })[] \| undefined; }) \| undefined` |
| `labels` | Optional / branch-dependent | `false \| FlowLabelsOptions \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createFlowNodes({ id?, layout?, coordinate?, clip?, nodes?, labels? })
```

Create flow node rectangles and optional labels from a stored layout. Full only.
[Flow data and Sankey layouts](../../api/flows.md#createflownodes)


## `editFlowNodes`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editFlowNodes(options: TargetedOptions<EditFlowNodesOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditFlowNodesOptions`](./../types.md#type-editflownodesoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `layout` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `nodes` | Optional / branch-dependent | `(FlowBodyPaint & { readonly overrides?: readonly (FlowBodyPaint & { readonly key: RowKey; })[] \| undefined; }) \| undefined` |
| `labels` | Optional / branch-dependent | `false \| FlowLabelsOptions \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editFlowNodes({ target?, layout?, coordinate?, clip?, nodes?, labels? })
```

Edit flow node styling, labels or layout binding. Full only.
[Flow data and Sankey layouts](../../api/flows.md#editflownodes)


## `createFlowLinks`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createFlowLinks(options?: TargetedOptions<FlowLinksOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`FlowLinksOptions`](./../types.md#type-flowlinksoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `layout` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `links` | Optional / branch-dependent | `(FlowBodyPaint & { readonly overrides?: readonly (FlowBodyPaint & { readonly key: RowKey; })[] \| undefined; }) \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createFlowLinks({ id?, layout?, coordinate?, clip?, links? })
```

Create closed flow ribbons from a stored layout. Full only.
[Flow data and Sankey layouts](../../api/flows.md#createflowlinks)


## `editFlowLinks`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editFlowLinks(options: TargetedOptions<EditFlowLinksOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditFlowLinksOptions`](./../types.md#type-editflowlinksoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `layout` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `links` | Optional / branch-dependent | `(FlowBodyPaint & { readonly overrides?: readonly (FlowBodyPaint & { readonly key: RowKey; })[] \| undefined; }) \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editFlowLinks({ target?, layout?, coordinate?, clip?, links? })
```

Edit flow ribbon styling or layout binding. Full only.
[Flow data and Sankey layouts](../../api/flows.md#editflowlinks)


## `createContourMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createContourMark(options?: TargetedOptions<ContourMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`ContourMarkOptions`](./../types.md#type-contourmarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `geometry` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `mode` | Optional / branch-dependent | `"filled" \| "line" \| undefined` |
| `x` | Optional / branch-dependent | `QuantitativePositionScaleOptions \| undefined` |
| `y` | Optional / branch-dependent | `QuantitativePositionScaleOptions \| undefined` |
| `color` | Optional / branch-dependent | `false \| ContinuousColorScaleOptions \| DiscretizedColorScaleOptions \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createContourMark({ id?, geometry?, coordinate?, mode?, x?, y?, color?, fill?, stroke?, strokeWidth?, opacity?, clip?, outline?, shadow? })
```

Draw stored contour level boundaries or filled bands with shared position and color scales. See [Contours and two-dimensional density](../../api/contours.md#createcontourmark).


## `editContourMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editContourMark(options: TargetedOptions<EditContourMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditContourMarkOptions`](./../types.md#type-editcontourmarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `geometry` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `mode` | Optional / branch-dependent | `"filled" \| "line" \| undefined` |
| `x` | Optional / branch-dependent | `QuantitativePositionScaleOptions \| undefined` |
| `y` | Optional / branch-dependent | `QuantitativePositionScaleOptions \| undefined` |
| `color` | Optional / branch-dependent | `false \| ContinuousColorScaleOptions \| DiscretizedColorScaleOptions \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editContourMark({ target?, geometry?, coordinate?, mode?, x?, y?, color?, fill?, stroke?, strokeWidth?, opacity?, clip?, outline?, shadow? })
```

Edit contour geometry bindings, mappings and appearance while retaining item identity. See [Contours and two-dimensional density](../../api/contours.md#editcontourmark).


## `createCalendarPlot`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createCalendarPlot(options?: TargetedOptions<CalendarPlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CalendarPlotOptions`](./../types.md#type-calendarplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `layout` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `color` | Optional / branch-dependent | `false \| ContinuousColorScaleOptions \| DiscretizedColorScaleOptions \| undefined` |
| `cells` | Optional / branch-dependent | `CalendarCellPaint \| undefined` |
| `monthBoundary` | Optional / branch-dependent | `false \| CalendarBoundaryPaint \| undefined` |
| `labels` | Optional / branch-dependent | `false \| Readonly<Partial<Record<CalendarLabelRole, false \| CalendarLabelPaint>>> \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createCalendarPlot({ id?, layout?, coordinate?, color?, cells?, monthBoundary?, labels?, clip? } = {})
```

Draw a stored calendar layout with explicit day, month and label roles. See [Calendar plots](../../api/calendar.md#createcalendarplot).


## `editCalendarPlot`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editCalendarPlot(options: TargetedOptions<EditCalendarPlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditCalendarPlotOptions`](./../types.md#type-editcalendarplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `layout` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `color` | Optional / branch-dependent | `false \| ContinuousColorScaleOptions \| DiscretizedColorScaleOptions \| undefined` |
| `cells` | Optional / branch-dependent | `CalendarCellPaint \| undefined` |
| `monthBoundary` | Optional / branch-dependent | `false \| CalendarBoundaryPaint \| undefined` |
| `labels` | Optional / branch-dependent | `false \| Readonly<Partial<Record<CalendarLabelRole, false \| CalendarLabelPaint>>> \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editCalendarPlot({ target?, layout?, coordinate?, color?, cells?, monthBoundary?, labels?, clip? })
```

Edit a calendar plot while preserving day identities and source lineage. See [Calendar plots](../../api/calendar.md#editcalendarplot).


## `createGeoShapeMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createGeoShapeMark(options?: TargetedOptions<GeoShapeMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`GeoShapeMarkOptions`](./../types.md#type-geoshapemarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `radiusPx` | Optional / branch-dependent | `number \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `capacity` | Optional / branch-dependent | `GeoMarkCapacity \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `geometry` | Optional / branch-dependent | `string \| undefined` |
| `interpolation` | Optional / branch-dependent | `"great-circle" \| "source-segment" \| undefined` |
| `routeHint` | Optional / branch-dependent | `false \| readonly [number, number] \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createGeoShapeMark({id?, coordinate?, geometry?, interpolation?, routeHint?, radiusPx?, capacity?, ...style})
```

Create projected geographic GeoShapeMark geometry with native style. See [Geometry and projections](../../api/geometry.md#creategeoshapemark).


## `editGeoShapeMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editGeoShapeMark(options: TargetedOptions<EditGeoShapeMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditGeoShapeMarkOptions`](./../types.md#type-editgeoshapemarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `capacity` | Optional / branch-dependent | `GeoMarkCapacity \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `geometry` | Optional / branch-dependent | `string \| undefined` |
| `interpolation` | Optional / branch-dependent | `"great-circle" \| "source-segment" \| undefined` |
| `routeHint` | Optional / branch-dependent | `false \| readonly [number, number] \| undefined` |
| `radiusPx` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editGeoShapeMark({target?, coordinate?, geometry?, interpolation?, routeHint?, radiusPx?, capacity?, ...style})
```

Edit projected geographic GeoShapeMark geometry with native style. See [Geometry and projections](../../api/geometry.md#editgeoshapemark).


## `createGeoPointMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createGeoPointMark(options?: TargetedOptions<GeoPointMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`GeoPointMarkOptions`](./../types.md#type-geopointmarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `capacity` | Optional / branch-dependent | `GeoMarkCapacity \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `geometry` | Optional / branch-dependent | `string \| undefined` |
| `interpolation` | Optional / branch-dependent | `"great-circle" \| "source-segment" \| undefined` |
| `routeHint` | Optional / branch-dependent | `false \| readonly [number, number] \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `radiusPx` | Optional / branch-dependent | `number \| undefined` |
| `radiusDeg` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createGeoPointMark({id?, coordinate?, geometry?, interpolation?, routeHint?, radiusPx?, radiusDeg?, capacity?, ...style})
```

Create projected geographic GeoPointMark geometry with native style. See [Geometry and projections](../../api/geometry.md#creategeopointmark).


## `editGeoPointMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editGeoPointMark(options: TargetedOptions<EditGeoPointMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditGeoPointMarkOptions`](./../types.md#type-editgeopointmarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `capacity` | Optional / branch-dependent | `GeoMarkCapacity \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `geometry` | Optional / branch-dependent | `string \| undefined` |
| `interpolation` | Optional / branch-dependent | `"great-circle" \| "source-segment" \| undefined` |
| `routeHint` | Optional / branch-dependent | `false \| readonly [number, number] \| undefined` |
| `radiusPx` | Optional / branch-dependent | `number \| undefined` |
| `radiusDeg` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editGeoPointMark({target?, coordinate?, geometry?, interpolation?, routeHint?, radiusPx?, radiusDeg?, capacity?, ...style})
```

Edit projected geographic GeoPointMark geometry with native style. See [Geometry and projections](../../api/geometry.md#editgeopointmark).


## `createGeoLineMark`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createGeoLineMark(options?: TargetedOptions<GeoLineMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`GeoLineMarkOptions`](./../types.md#type-geolinemarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `fill` | Optional / branch-dependent | `"none" \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `capacity` | Optional / branch-dependent | `GeoMarkCapacity \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `geometry` | Optional / branch-dependent | `string \| undefined` |
| `interpolation` | Optional / branch-dependent | `"great-circle" \| "source-segment" \| undefined` |
| `routeHint` | Optional / branch-dependent | `false \| readonly [number, number] \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createGeoLineMark({id?, coordinate?, geometry?, interpolation?, routeHint?, capacity?, ...style})
```

Create projected geographic GeoLineMark geometry with native style. See [Geometry and projections](../../api/geometry.md#creategeolinemark).


## `editGeoLineMark`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editGeoLineMark(options: TargetedOptions<EditGeoLineMarkOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditGeoLineMarkOptions`](./../types.md#type-editgeolinemarkoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `capacity` | Optional / branch-dependent | `GeoMarkCapacity \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `geometry` | Optional / branch-dependent | `string \| undefined` |
| `interpolation` | Optional / branch-dependent | `"great-circle" \| "source-segment" \| undefined` |
| `routeHint` | Optional / branch-dependent | `false \| readonly [number, number] \| undefined` |
| `fill` | Optional / branch-dependent | `"none" \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editGeoLineMark({target?, coordinate?, geometry?, interpolation?, routeHint?, capacity?, ...style})
```

Edit projected geographic GeoLineMark geometry with native style. See [Geometry and projections](../../api/geometry.md#editgeolinemark).


## `createGeoAnnotation`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createGeoAnnotation(options: TargetedOptions<GeoAnnotationOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`GeoAnnotationOptions`](./../types.md#type-geoannotationoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `anchor` | Required | `GeoAnnotationAnchor` |
| `text` | Required | `string` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineHeight` | Optional / branch-dependent | `number \| undefined` |
| `blockAlign` | Optional / branch-dependent | `"first" \| "middle" \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `fontSize` | Optional / branch-dependent | `number \| undefined` |
| `fontFamily` | Optional / branch-dependent | `string \| undefined` |
| `fontWeight` | Optional / branch-dependent | `string \| number \| undefined` |
| `align` | Optional / branch-dependent | `"center" \| "end" \| "left" \| "right" \| "start" \| undefined` |
| `baseline` | Optional / branch-dependent | `"alphabetic" \| "bottom" \| "hanging" \| "ideographic" \| "middle" \| "top" \| undefined` |
| `rotation` | Optional / branch-dependent | `RotationInput \| undefined` |
| `dx` | Optional / branch-dependent | `number \| undefined` |
| `dy` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```js
createGeoAnnotation({ id?, coordinate?, anchor, text, ...textStyle })
```

Attach native Text to a semantic geographic position or original feature centroid. See [Geometry and projections](../../api/geometry.md#creategeoannotation).


## `editGeoAnnotation`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editGeoAnnotation(options: TargetedOptions<EditGeoAnnotationOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditGeoAnnotationOptions`](./../types.md#type-editgeoannotationoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `anchor` | Optional / branch-dependent | `GeoAnnotationAnchor \| undefined` |
| `text` | Optional / branch-dependent | `string \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineHeight` | Optional / branch-dependent | `number \| undefined` |
| `blockAlign` | Optional / branch-dependent | `"first" \| "middle" \| undefined` |
| `fill` | Optional / branch-dependent | `FillPaint \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `fontSize` | Optional / branch-dependent | `number \| undefined` |
| `fontFamily` | Optional / branch-dependent | `string \| undefined` |
| `fontWeight` | Optional / branch-dependent | `string \| number \| undefined` |
| `align` | Optional / branch-dependent | `"center" \| "end" \| "left" \| "right" \| "start" \| undefined` |
| `baseline` | Optional / branch-dependent | `"alphabetic" \| "bottom" \| "hanging" \| "ideographic" \| "middle" \| "top" \| undefined` |
| `rotation` | Optional / branch-dependent | `RotationInput \| undefined` |
| `dx` | Optional / branch-dependent | `number \| undefined` |
| `dy` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```js
editGeoAnnotation({ target?, coordinate?, anchor?, text?, ...textStyle })
```

Edit the annotation while preserving omitted intent, original feature identity and native Text styles. See [Geometry and projections](../../api/geometry.md#editgeoannotation).


## `createGraticule`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createGraticule(options?: TargetedOptions<GraticuleOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`GraticuleOptions`](./../types.md#type-graticuleoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `capacity` | Optional / branch-dependent | `GeoMarkCapacity \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `fill` | Optional / branch-dependent | `"none" \| undefined` |
| `stepDeg` | Optional / branch-dependent | `readonly [number, number] \| undefined` |
| `extentDeg` | Optional / branch-dependent | `readonly [readonly [number, number], readonly [number, number]] \| undefined` |
| `precisionDeg` | Optional / branch-dependent | `number \| undefined` |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createGraticule({id?, coordinate?, stepDeg?, extentDeg?, precisionDeg?, capacity?, ...style})
```

Create projected geographic Graticule geometry with native style. See [Geometry and projections](../../api/geometry.md#creategraticule).


## `editGraticule`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editGraticule(options: TargetedOptions<EditGraticuleOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditGraticuleOptions`](./../types.md#type-editgraticuleoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `stroke` | Optional / branch-dependent | `string \| undefined` |
| `strokeWidth` | Optional / branch-dependent | `number \| undefined` |
| `opacity` | Optional / branch-dependent | `number \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `outline` | Optional / branch-dependent | `false \| MarkOutline \| undefined` |
| `shadow` | Optional / branch-dependent | `false \| MarkShadow \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `capacity` | Optional / branch-dependent | `GeoMarkCapacity \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `fill` | Optional / branch-dependent | `"none" \| undefined` |
| `stepDeg` | Optional / branch-dependent | `readonly [number, number] \| undefined` |
| `extentDeg` | Optional / branch-dependent | `readonly [readonly [number, number], readonly [number, number]] \| undefined` |
| `precisionDeg` | Optional / branch-dependent | `number \| undefined` |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editGraticule({target?, coordinate?, stepDeg?, extentDeg?, precisionDeg?, capacity?, ...style})
```

Edit projected geographic Graticule geometry with native style. See [Geometry and projections](../../api/geometry.md#editgraticule).


## `createPyramidPlot`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createPyramidPlot(options: TargetedOptions<CreatePyramidPlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreatePyramidPlotOptions`](./../types.md#type-createpyramidplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `orientation` | Optional / branch-dependent | `"down" \| "left" \| "right" \| "up" \| undefined` |
| `gap` | Optional / branch-dependent | `number \| undefined` |
| `percentBase` | Optional / branch-dependent | `"first" \| "previous" \| "total" \| undefined` |
| `encoding` | Optional / branch-dependent | `"area" \| "width" \| undefined` |
| `lastStage` | Optional / branch-dependent | `"flat" \| "point" \| undefined` |
| `taperRatio` | Optional / branch-dependent | `number \| undefined` |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `stage` | Required | `string` |
| `value` | Required | `string` |
| `stages` | Optional / branch-dependent | `PyramidStagePaint \| undefined` |
| `labels` | Optional / branch-dependent | `false \| PyramidLabelPaint \| undefined` |
| `color` | Optional / branch-dependent | `false \| PyramidColor \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `category` | Optional / branch-dependent | `PlotCategoryRole \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createPyramidPlot({ id?, data?, coordinate?, stage, value, orientation?, encoding?, gap?, lastStage?, taperRatio?, percentBase?, color?, stages?, labels?, clip? })
```

Draw ordered stages with explicit width or area meaning. See [Pyramid plots](../../api/pyramid.md).


## `editPyramidPlot`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editPyramidPlot(options: TargetedOptions<EditPyramidPlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditPyramidPlotOptions`](./../types.md#type-editpyramidplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `orientation` | Optional / branch-dependent | `"down" \| "left" \| "right" \| "up" \| undefined` |
| `gap` | Optional / branch-dependent | `number \| undefined` |
| `percentBase` | Optional / branch-dependent | `"first" \| "previous" \| "total" \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `stage` | Optional / branch-dependent | `string \| undefined` |
| `value` | Optional / branch-dependent | `string \| undefined` |
| `stages` | Optional / branch-dependent | `PyramidStagePaint \| undefined` |
| `labels` | Optional / branch-dependent | `false \| PyramidLabelPaint \| undefined` |
| `color` | Optional / branch-dependent | `false \| PyramidColor \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `encoding` | Optional / branch-dependent | `"area" \| "width" \| undefined` |
| `lastStage` | Optional / branch-dependent | `"flat" \| "point" \| undefined` |
| `taperRatio` | Optional / branch-dependent | `number \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editPyramidPlot({ target?, data?, coordinate?, stage?, value?, orientation?, encoding?, gap?, lastStage?, taperRatio?, percentBase?, color?, stages?, labels?, clip? })
```

Edit a Pyramid while preserving typed row identities and source order. See [Pyramid plots](../../api/pyramid.md).


## `createOHLCPlot`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createOHLCPlot(options: TargetedOptions<CreateOHLCPlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreateOHLCPlotOptions`](./../types.md#type-createohlcplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `x` | Required | `OHLCX` |
| `low` | Required | `string` |
| `high` | Required | `string` |
| `open` | Required | `string` |
| `close` | Required | `string` |
| `yScale` | Optional / branch-dependent | `NonPointQuantitativePositionScaleOptions \| undefined` |
| `invalid` | Optional / branch-dependent | `"error" \| "omit-row" \| undefined` |
| `doji` | Optional / branch-dependent | `"line" \| "none" \| undefined` |
| `width` | Optional / branch-dependent | `Omit<{ target?: string \| undefined; } & { band?: number \| undefined; pixels?: undefined; interval?: undefined; }, "target"> \| Omit<{ target?: string \| undefined; } & { band?: undefined; pixels: number; interval?: undefined; }, "target"> \| Omit<...> \| undefined` |
| `body` | Optional / branch-dependent | `OHLCBodyPaint \| undefined` |
| `stem` | Optional / branch-dependent | `OHLCStemPaint \| undefined` |
| `labels` | Optional / branch-dependent | `false \| OHLCLabelPaint \| undefined` |
| `color` | Optional / branch-dependent | `false \| OHLCColor \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `guides` | Optional / branch-dependent | `false \| ColorGuides \| undefined` |
| `category` | Optional / branch-dependent | `PlotCategoryRole \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createOHLCPlot({ id?, data?, coordinate?, x, low, high, open, close, yScale?, invalid?, doji?, width?, body?, stem?, labels?, color?, clip?, guides? })
```

Draw explicit open, high, low and close roles as one row-owned item. See [OHLC plots](../../api/ohlc.md).


## `editOHLCPlot`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editOHLCPlot(options: TargetedOptions<EditOHLCPlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditOHLCPlotOptions`](./../types.md#type-editohlcplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `x` | Optional / branch-dependent | `OHLCX \| undefined` |
| `low` | Optional / branch-dependent | `string \| undefined` |
| `high` | Optional / branch-dependent | `string \| undefined` |
| `open` | Optional / branch-dependent | `string \| undefined` |
| `close` | Optional / branch-dependent | `string \| undefined` |
| `yScale` | Optional / branch-dependent | `NonPointQuantitativePositionScaleOptions \| undefined` |
| `invalid` | Optional / branch-dependent | `"error" \| "omit-row" \| undefined` |
| `doji` | Optional / branch-dependent | `"line" \| "none" \| undefined` |
| `width` | Optional / branch-dependent | `Omit<{ target?: string \| undefined; } & { band?: number \| undefined; pixels?: undefined; interval?: undefined; }, "target"> \| Omit<{ target?: string \| undefined; } & { band?: undefined; pixels: number; interval?: undefined; }, "target"> \| Omit<...> \| undefined` |
| `body` | Optional / branch-dependent | `OHLCBodyPaint \| undefined` |
| `stem` | Optional / branch-dependent | `OHLCStemPaint \| undefined` |
| `labels` | Optional / branch-dependent | `false \| OHLCLabelPaint \| undefined` |
| `color` | Optional / branch-dependent | `false \| OHLCColor \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `guides` | Optional / branch-dependent | `false \| ColorGuides \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editOHLCPlot({ target?, data?, coordinate?, x?, low?, high?, open?, close?, yScale?, invalid?, doji?, width?, body?, stem?, labels?, color?, clip?, guides? })
```

Edit prices and styles while preserving typed row identities. See [OHLC plots](../../api/ohlc.md).


## `createWaterfallPlot`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createWaterfallPlot(options: TargetedOptions<CreateWaterfallPlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreateWaterfallPlotOptions`](./../types.md#type-createwaterfallplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `x` | Required | `WaterfallX` |
| `role` | Required | `string` |
| `value` | Required | `string` |
| `reset` | Optional / branch-dependent | `string \| false \| undefined` |
| `yScale` | Optional / branch-dependent | `NonPointZeroSupportingPositionScaleOptions \| undefined` |
| `width` | Optional / branch-dependent | `WaterfallWidth \| undefined` |
| `bars` | Optional / branch-dependent | `WaterfallBarPaint \| undefined` |
| `connectors` | Optional / branch-dependent | `false \| WaterfallConnectorPaint \| undefined` |
| `labels` | Optional / branch-dependent | `false \| WaterfallLabelPaint \| undefined` |
| `color` | Optional / branch-dependent | `false \| OHLCColor \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `guides` | Optional / branch-dependent | `false \| ColorGuides \| undefined` |
| `category` | Optional / branch-dependent | `string \| { field: string; fieldType?: "nominal" \| "ordinal" \| undefined; } \| (string & { field: string; fieldType?: "nominal" \| "ordinal" \| undefined; }) \| ({ field: string; fieldType?: "nominal" \| ... 1 more ... \| undefined; } & string) \| undefined` |
| `y` | Optional / branch-dependent | `string \| { field: string; } \| (string & { field: string; }) \| ({ field: string; } & string) \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
createWaterfallPlot({ id?, data?, coordinate?, x, role, value, reset?, yScale?, width?, bars?, connectors?, labels?, color?, clip?, guides? })
```

Draw ordered contributions, explicit totals and subtotals. See [Waterfall plots](../../api/waterfall.md).


## `editWaterfallPlot`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editWaterfallPlot(options: TargetedOptions<EditWaterfallPlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditWaterfallPlotOptions`](./../types.md#type-editwaterfallplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `x` | Optional / branch-dependent | `WaterfallX \| undefined` |
| `role` | Optional / branch-dependent | `string \| undefined` |
| `value` | Optional / branch-dependent | `string \| undefined` |
| `reset` | Optional / branch-dependent | `string \| false \| undefined` |
| `yScale` | Optional / branch-dependent | `NonPointZeroSupportingPositionScaleOptions \| undefined` |
| `width` | Optional / branch-dependent | `WaterfallWidth \| undefined` |
| `bars` | Optional / branch-dependent | `WaterfallBarPaint \| undefined` |
| `connectors` | Optional / branch-dependent | `false \| WaterfallConnectorPaint \| undefined` |
| `labels` | Optional / branch-dependent | `false \| WaterfallLabelPaint \| undefined` |
| `color` | Optional / branch-dependent | `false \| OHLCColor \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `guides` | Optional / branch-dependent | `false \| ColorGuides \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```javascript
editWaterfallPlot({ target?, data?, coordinate?, x?, role?, value?, reset?, yScale?, width?, bars?, connectors?, labels?, color?, clip?, guides? })
```

Edit contribution meaning and appearance with stable stage identities. See [Waterfall plots](../../api/waterfall.md).


## `createTrailPlot`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createTrailPlot(options: TargetedOptions<CreateTrailPlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreateTrailPlotOptions`](./../types.md#type-createtrailplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `width` | Required | `string \| number` |
| `groupBy` | Optional / branch-dependent | `string \| false \| readonly string[] \| undefined` |
| `missing` | Optional / branch-dependent | `"break" \| "error" \| undefined` |
| `closed` | Optional / branch-dependent | `boolean \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `fillRule` | Optional / branch-dependent | `"evenodd" \| "nonzero" \| undefined` |
| `body` | Optional / branch-dependent | `TrailBodyPaint \| undefined` |
| `color` | Optional / branch-dependent | `false \| OHLCColor \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `x` | Optional / branch-dependent | `TrailPosition \| undefined` |
| `y` | Optional / branch-dependent | `TrailPosition \| undefined` |
| `theta` | Optional / branch-dependent | `PolarThetaChannel \| undefined` |
| `radius` | Optional / branch-dependent | `PolarRadiusChannel \| undefined` |
| `order` | Optional / branch-dependent | `string \| false \| { readonly field: string; readonly order?: "ascending" \| "descending" \| undefined; } \| undefined` |
| `curve` | Optional / branch-dependent | `CurveInterpolation \| undefined` |
| `tension` | Optional / branch-dependent | `number \| undefined` |
| `guides` | Optional / branch-dependent | `false \| ColorGuides \| PolarPathGuideOptions \| undefined` |
| `value` | Optional / branch-dependent | `PlotMeasureRole \| undefined` |
| `split` | Optional / branch-dependent | `PlotSeriesRole \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```js
createTrailPlot({ id?, data?, coordinate?, x?, y?, theta?, radius?, width, groupBy?, order?, missing?, curve?, tension?, lineJoin?, lineCap?, miterLimit?, fillRule?, closed?, body?, color?, clip?, blend?, guides? })
```

Draw a filled ribbon with an explicit screen width at each sample. Choose Cartesian x/y or Polar theta/radius. See [Trail plots](../../api/trail.md).


## `editTrailPlot`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editTrailPlot(options: TargetedOptions<EditTrailPlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditTrailPlotOptions`](./../types.md#type-edittrailplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `width` | Optional / branch-dependent | `string \| number \| undefined` |
| `groupBy` | Optional / branch-dependent | `string \| false \| readonly string[] \| undefined` |
| `missing` | Optional / branch-dependent | `"break" \| "error" \| undefined` |
| `closed` | Optional / branch-dependent | `boolean \| undefined` |
| `lineJoin` | Optional / branch-dependent | `"bevel" \| "miter" \| "round" \| undefined` |
| `lineCap` | Optional / branch-dependent | `"butt" \| "round" \| "square" \| undefined` |
| `miterLimit` | Optional / branch-dependent | `number \| undefined` |
| `fillRule` | Optional / branch-dependent | `"evenodd" \| "nonzero" \| undefined` |
| `body` | Optional / branch-dependent | `TrailBodyPaint \| undefined` |
| `color` | Optional / branch-dependent | `false \| OHLCColor \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `blend` | Optional / branch-dependent | `BlendMode \| undefined` |
| `x` | Optional / branch-dependent | `TrailPosition \| undefined` |
| `y` | Optional / branch-dependent | `TrailPosition \| undefined` |
| `theta` | Optional / branch-dependent | `PolarThetaChannel \| undefined` |
| `radius` | Optional / branch-dependent | `PolarRadiusChannel \| undefined` |
| `order` | Optional / branch-dependent | `string \| false \| { readonly field: string; readonly order?: "ascending" \| "descending" \| undefined; } \| undefined` |
| `curve` | Optional / branch-dependent | `CurveInterpolation \| undefined` |
| `tension` | Optional / branch-dependent | `number \| undefined` |
| `guides` | Optional / branch-dependent | `false \| ColorGuides \| PolarPathGuideOptions \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```js
editTrailPlot({ target?, data?, coordinate?, x?, y?, theta?, radius?, width?, groupBy?, order?, missing?, curve?, tension?, lineJoin?, lineCap?, miterLimit?, fillRule?, closed?, body?, color?, clip?, blend?, guides? })
```

Patch native series meaning and appearance while preserving typed logical identity. See [Trail plots](../../api/trail.md).


## `createTablePlot`

**API layer:** user-facing. **Authoring roles:** H2.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
createTablePlot(options: TargetedOptions<CreateTablePlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`CreateTablePlotOptions`](./../types.md#type-createtableplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `id` | Optional / branch-dependent | `string \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `columns` | Required | `readonly TableColumn[]` |
| `sortBy` | Optional / branch-dependent | `false \| readonly SortKey[] \| undefined` |
| `rowLimit` | Optional / branch-dependent | `number \| false \| undefined` |
| `rowHeight` | Optional / branch-dependent | `number \| undefined` |
| `padding` | Optional / branch-dependent | `number \| undefined` |
| `header` | Optional / branch-dependent | `boolean \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `cells` | Optional / branch-dependent | `TableCellPaint \| undefined` |
| `labels` | Optional / branch-dependent | `TableLabelPaint \| undefined` |
| `headerStyle` | Optional / branch-dependent | `TableBandPaint \| undefined` |
| `footerStyle` | Optional / branch-dependent | `TableBandPaint \| undefined` |
| `bars` | Optional / branch-dependent | `TableCellPaint \| undefined` |
| `sparklines` | Optional / branch-dependent | `TableSparklinePaint \| undefined` |
| `color` | Optional / branch-dependent | `false \| PyramidColor \| undefined` |
| `target` | Optional / branch-dependent | `ActionTargetList \| ScopedActionTarget` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```js
createTablePlot({ id?, data?, coordinate?, columns, sortBy?, rowLimit?, rowHeight?, padding?, header?, cells?, labels?, headerStyle?, footerStyle?, bars?, sparklines?, color?, clip? })
```

Draw keyed cells with text, bars, sparklines and explicit whole-source footer summaries. Full only. See [Table plots](../../api/table.md).


## `editTablePlot`

**API layer:** user-facing. **Authoring roles:** H3.

**Availability:** Development; added after v0.0.13. See [release compatibility](../../version.md).

```typescript
editTablePlot(options: TargetedOptions<EditTablePlotOptions>): ChartProgram;
```

Named option contracts: [`TargetedOptions`](./../types.md#type-targetedoptions) · [`EditTablePlotOptions`](./../types.md#type-edittableplotoptions).

<details markdown="1">
<summary>Declared options</summary>

Generated from the current TypeScript declaration. Union branches can require different combinations; optional does not mean every combination is valid.

| Option | Presence | Type |
| --- | --- | --- |
| `target` | Optional / branch-dependent | `string \| ActionTargetList \| ScopedActionTarget \| undefined` |
| `data` | Optional / branch-dependent | `string \| undefined` |
| `coordinate` | Optional / branch-dependent | `string \| undefined` |
| `columns` | Optional / branch-dependent | `readonly TableColumn[] \| undefined` |
| `sortBy` | Optional / branch-dependent | `false \| readonly SortKey[] \| undefined` |
| `rowLimit` | Optional / branch-dependent | `number \| false \| undefined` |
| `rowHeight` | Optional / branch-dependent | `number \| undefined` |
| `padding` | Optional / branch-dependent | `number \| undefined` |
| `header` | Optional / branch-dependent | `boolean \| undefined` |
| `clip` | Optional / branch-dependent | `boolean \| undefined` |
| `cells` | Optional / branch-dependent | `TableCellPaint \| undefined` |
| `labels` | Optional / branch-dependent | `TableLabelPaint \| undefined` |
| `headerStyle` | Optional / branch-dependent | `TableBandPaint \| undefined` |
| `footerStyle` | Optional / branch-dependent | `TableBandPaint \| undefined` |
| `bars` | Optional / branch-dependent | `TableCellPaint \| undefined` |
| `sparklines` | Optional / branch-dependent | `TableSparklinePaint \| undefined` |
| `color` | Optional / branch-dependent | `false \| PyramidColor \| undefined` |

</details>

The following call patterns are abbreviated examples; the declaration above owns the complete option set.

```js
editTablePlot({ target?, data?, coordinate?, columns?, sortBy?, rowLimit?, rowHeight?, padding?, header?, cells?, labels?, headerStyle?, footerStyle?, bars?, sparklines?, color?, clip? })
```

Patch table meaning and appearance while preserving typed row and column identities. See [Table plots](../../api/table.md).


## `removeReferenceLine`, `removeReferenceBand`, `removeStatisticalReference`, `removeAnnotation`

```javascript
removeReferenceLine({ target? })
removeReferenceBand({ target? })
removeStatisticalReference({ target? })
removeAnnotation({ target? })
```

Remove one note of the kind the matching create action made, through
`removeMark`. Without `target` the note made last, or the only one, is removed;
a chart that has none, or a `target` of another kind, is returned unchanged.
[Marks](../../api/marks.md)

## Related

[Action Reference](../actions.md) · [Chart API](../../api/index.md) · [Supported Features](../../supported-features.md)
