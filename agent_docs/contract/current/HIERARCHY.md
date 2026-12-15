# Hierarchy resources and plots

## Shared contract

Full supports these resource and chart actions; Basic has neither their methods nor primitive acceptance for hierarchy/layout kinds. Resource IDs are explicit and use the existing user-ID grammar. Omitted data, hierarchy and edit targets use the current eligible resource, then one unique candidate; an ambiguous set never chooses its first element. Options are closed own-data records and undefined values fail.

Hierarchy meaning and exact input refs live in semantic resources. Layout options occur once and results store backend-neutral numeric geometry. Editable restore validates the stored envelope, node topology, source lineage, options, references and finite geometry without rerunning a layout algorithm. Renderers consume only concrete graphics. Empty hierarchies remain empty; zero-total models retain an explicit empty-value diagnostic. Node and work limits reject before unbounded output.

Plot style is materialization configuration. Label content is semantic; labels default to false. Enabling `{}` means total-value labels, #0f172a, 12px sans-serif normal, center/middle, with offset [0,14] for trees and [0,0] for treemaps. Body and label overrides use `{key}` for flat/nested data or `{path}` for groups. Typed paths retain null only under missingCategory include. Duplicate or absent authoring targets fail. Overrides retained after a data revision become dormant and produce orphan-style diagnostics until the exact key returns. Label text overrides are strings. Body radius/strokeWidth are nonnegative, opacity is [0,1], fontSize is positive, and colors/fontFamily are nonempty strings.

Selection operates on final nodes and selects body plus label; links are excluded. Exact resource lineage and actual member rows are preserved. Concat scopes refs and keys to each child. Facets support complete subtree partitions and reject orphaned partitions. Repeat positional field substitutions do not apply to these resource-backed marks. Canvas edits place stored geometry again without rerunning the layout. Source and parameter revisions recompute affected hierarchy/layout/plot closures once and keep unrelated branches shared.

Tree and treemap field encodings, scale bindings and axis/legend bindings are not applicable. Node positions come from the stored hierarchy layout, so general encode actions and legend actions reject a tree or treemap layer as an unknown mark target. Body, link and label paint use plot styles and typed node overrides; emphasis uses the shared selection/highlight actions. Axes and legends remain available as separate composed marks and guides.

## `createHierarchyData`

- Signature: `createHierarchyData({ id, data?, key?, parent?, children?, groupFields?, value, valueMode?, forest?, missingCategory?, maxNodes? })`.
- Create a typed hierarchy from flat parent rows, nested children, or grouped paths.
- Exactly one source form is required: `key + parent`, `key + children`, or `groupFields`. Typed keys distinguish numbers, strings and booleans. Values are finite and nonnegative. `leaf-sum` is the default; `inclusive` validates parent totals, and `own-plus-children` adds each own value to its children. Groups support only leaf sums. `forest:false`, `missingCategory:"error"` for groups, and `maxNodes:10000` are the defaults. An enabled forest or grouped source uses a synthetic root with no source contribution. Missing parents, cycles, duplicate keys and invalid values fail. Nested lineage retains the actual source member path.

### Formal values — `createHierarchyData`

- Implemented: `createHierarchyData(options: CreateHierarchyDataOptions): ChartProgram` (Full only).
- Planned: 없음.
- Proposed (NOT IMPLEMENTED): No additional options.

### Value coverage — `createHierarchyData`

- ✅ Covered: explicit and inferred identity, closed options, immutable lifecycle, exact references, stored validation and dependent concrete output.
- Evidence: `test/unit/resources/hierarchy-resources.test.js`, `test/unit/resources/hierarchy-plots.test.js`, `test/unit/resources/hierarchy-consumers.test.js`, `test/unit/resources/hierarchy-validation.test.js`, `test/contracts/hierarchy-types.test.js`, `test/charts/tree-layouts/public.test.js`, `test/charts/treemap-layouts/public.test.js`.

## `editHierarchyData`

- Signature: `editHierarchyData({ target?, data?, key?, parent?, children?, groupFields?, value?, valueMode?, forest?, missingCategory?, maxNodes? })`.
- Revise hierarchy input options and refresh every dependent layout and plot atomically.
- Omitted options retain stored intent; the source form cannot change. A nonempty patch is required. A new data binding must resolve to a materialized dataset. Every dependent layout receives one new revision; its plots, labels and selections refresh. Raw and computed source revisions follow the same closure. Input programs and traces remain unchanged when any consumer fails.

### Formal values — `editHierarchyData`

- Implemented: `editHierarchyData(options: EditHierarchyDataOptions): ChartProgram` (Full only).
- Planned: 없음.
- Proposed (NOT IMPLEMENTED): No additional options.

### Value coverage — `editHierarchyData`

- ✅ Covered: explicit and inferred identity, closed options, immutable lifecycle, exact references, stored validation and dependent concrete output.
- Evidence: `test/unit/resources/hierarchy-resources.test.js`, `test/unit/resources/hierarchy-plots.test.js`, `test/unit/resources/hierarchy-consumers.test.js`, `test/unit/resources/hierarchy-validation.test.js`, `test/contracts/hierarchy-types.test.js`, `test/charts/tree-layouts/public.test.js`, `test/charts/treemap-layouts/public.test.js`.

## `layoutHierarchy`

- Signature: `layoutHierarchy({ id, hierarchy?, method, order?, options? })`.
- Compute an explicit tree, treemap, or normalized partition layout from a named hierarchy.
- `method` is `tree`, `treemap`, or `partition`. Tree requires finite nonnegative `nodeSize:[breadth,depth]`, `siblingGap`, `depthGap` and `orientation:"vertical"|"horizontal"|"radial"`. Radial additionally requires nonnegative `radius`, finite `startAngle` and `sweep` in `(0,360]` degrees. Treemap requires positive finite `size:[width,height]`, nonnegative `padding`, and `method:"slice-dice"|"squarify"`. Partition accepts only optional `maxNodes`. Input order is default; key/value ordering requires an explicit ascending/descending direction, and field ordering additionally requires a field, with optional nulls first/last and year/timestamp temporal unit. Ambiguous grouped sort fields fail. Layout results retain exact hierarchy revisions and numerical geometry.

### Formal values — `layoutHierarchy`

- Implemented: `layoutHierarchy(options: LayoutHierarchyOptions): ChartProgram` (Full only).
- Planned: 없음.
- Proposed (NOT IMPLEMENTED): No additional options.

### Value coverage — `layoutHierarchy`

- ✅ Covered: explicit and inferred identity, closed options, immutable lifecycle, exact references, stored validation and dependent concrete output.
- Evidence: `test/unit/resources/hierarchy-resources.test.js`, `test/unit/resources/hierarchy-plots.test.js`, `test/unit/resources/hierarchy-consumers.test.js`, `test/unit/resources/hierarchy-validation.test.js`, `test/contracts/hierarchy-types.test.js`, `test/charts/tree-layouts/public.test.js`, `test/charts/treemap-layouts/public.test.js`.

## 공통 배치 편집

Hierarchy와 graph가 공유하는 `editLayout` 계약은 [LAYOUTS.md](LAYOUTS.md#editlayout)가 소유한다.

## 계층 리소스 제거

공통 `removeResource` signature·기본값·cascade 계약은 [CORE.md](CORE.md#removeresource)가 소유한다.
Authored hierarchy/layout dependent와 live hierarchy plot은 먼저 명시적으로 제거해야 한다.
`removeMark`는 plot을 제거하면서 재사용할 hierarchy/layout을 유지한다.
계층 소비자 검증은 `test/unit/resources/hierarchy-resources.test.js`,
`test/unit/resources/hierarchy-consumers.test.js`가 소유한다.

## `createTreePlot`

- Signature: `createTreePlot({ id?, layout?, origin?, clip?, nodes?, links?, labels? })`.
- Draw hierarchy nodes and parent links from a stored tree layout.
- Item highlights apply fill, opacity and offset to the node body and label; stroke and strokeWidth apply only to the node body. Text labels retain their existing text appearance contract. Theme changes rebuild the unhighlighted baseline before reapplying named highlights.
- The omitted first ID is `treePlot`; another tree plot needs an explicit ID. The layout must use method tree. Omitted layout uses current eligible context, then the unique eligible resource; ambiguity fails. Nodes default to radius 6, fill #2563eb, stroke #ffffff, width 1 and opacity 1. Links default to #94a3b8, width 1.5 and opacity 1; false disables them. `origin:"auto"` centers stored bounds in the plot frame; explicit `[x,y]` is plot-local. `clip:false` is default.

### Formal values — `createTreePlot`

- Role words: [Role words](COMPLETE_CHARTS.md#role-words)의 role이 없다. `category`·`value` 등은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createTreePlot(options: TreePlotOptions): ChartProgram` (Full only).
- Planned: 없음.
- Proposed (NOT IMPLEMENTED): No additional options.

### Value coverage — `createTreePlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: explicit and inferred identity, closed options, immutable lifecycle, exact references, stored validation and dependent concrete output.
- Evidence: `test/unit/resources/hierarchy-resources.test.js`, `test/unit/resources/hierarchy-plots.test.js`, `test/unit/resources/hierarchy-consumers.test.js`, `test/unit/resources/hierarchy-validation.test.js`, `test/contracts/hierarchy-types.test.js`, `test/charts/tree-layouts/public.test.js`, `test/charts/treemap-layouts/public.test.js`.

## `editTreePlot`

- Signature: `editTreePlot({ target?, layout?, origin?, clip?, nodes?, links?, labels? })`.
- Edit tree nodes, links, labels, placement, or the bound tree layout.
- A nonempty patch is required. Omitted values preserve style, meaning and placement; `links:{}` reenables links with stored/default style. New layout bindings require method tree. Unchanged node keys retain selection identity when geometry or order changes.

### Formal values — `editTreePlot`

- Implemented: `editTreePlot(options: EditTreePlotOptions): ChartProgram` (Full only).
- Planned: 없음.
- Proposed (NOT IMPLEMENTED): No additional options.

### Value coverage — `editTreePlot`

- ✅ Covered: explicit and inferred identity, closed options, immutable lifecycle, exact references, stored validation and dependent concrete output.
- Evidence: `test/unit/resources/hierarchy-resources.test.js`, `test/unit/resources/hierarchy-plots.test.js`, `test/unit/resources/hierarchy-consumers.test.js`, `test/unit/resources/hierarchy-validation.test.js`, `test/contracts/hierarchy-types.test.js`, `test/charts/tree-layouts/public.test.js`, `test/charts/treemap-layouts/public.test.js`.

## `createTreemapPlot`

- Signature: `createTreemapPlot({ id?, layout?, data?, category?, value?, origin?, clip?, cells?, labels? })`.
- Draw nested rectangles from a stored treemap layout, or from rows like every other plot: `category`(field 또는 바깥에서
  안쪽 순서의 field 배열)와 `value`가 있으면 `createHierarchyData({ id: "<id>Hierarchy", data?, groupFields, value })`와
  `layoutHierarchy({ id: "<id>Layout", method: "treemap" })`를 만든 뒤 그 layout을 그린다. `layout`과 함께 쓰면
  `option-conflict`, 둘 중 하나가 없으면 `role-missing`(`use: "createTreemapPlot"`)이다.
- The omitted first ID is `treemapPlot`; another owner needs an explicit ID. The layout must use method treemap. Cells default to fill #3b82f6, stroke #ffffff, width 1 and opacity 1. Origin and clipping match tree plots. Internal labels are hidden when padding leaves no label band; zero-value rectangles retain finite zero-area geometry.

### Formal values — `createTreemapPlot`

- Role words: `category`·`value`·`data`를 자기 role로 받는다(rows에서 그린다). `x`·`y`·`color` 등 다른 role은 `reason: "no-such-role"`로 거부한다.
- Implemented: `createTreemapPlot(options: TreemapPlotOptions): ChartProgram` (Full only). Evidence for rows: `test/unit/resources/treemap-canvas-defaults.test.js`.
- Planned: 없음.
- Proposed (NOT IMPLEMENTED): No additional options.

### Value coverage — `createTreemapPlot`

- ✅ Covered: role words의 모든 모양(string, `{ field }`, `{ field, aggregate }`)과 없는 role의 typed 거부 (`test/unit/actions/charts/role-vocabulary.test.js`).
- ✅ Covered: explicit and inferred identity, closed options, immutable lifecycle, exact references, stored validation and dependent concrete output.
- Evidence: `test/unit/resources/hierarchy-resources.test.js`, `test/unit/resources/hierarchy-plots.test.js`, `test/unit/resources/hierarchy-consumers.test.js`, `test/unit/resources/hierarchy-validation.test.js`, `test/contracts/hierarchy-types.test.js`, `test/charts/tree-layouts/public.test.js`, `test/charts/treemap-layouts/public.test.js`.

## `editTreemapPlot`

- Signature: `editTreemapPlot({ target?, layout?, origin?, clip?, cells?, labels? })`.
- Edit treemap cells, labels, placement, or the bound treemap layout.
- A nonempty patch is required. Omission preserves prior values; a new layout must use method treemap. Cell overrides and label identity follow the exact typed node keys, independently from rectangle order.

### Formal values — `editTreemapPlot`

- Implemented: `editTreemapPlot(options: EditTreemapPlotOptions): ChartProgram` (Full only).
- Planned: 없음.
- Proposed (NOT IMPLEMENTED): No additional options.

### Value coverage — `editTreemapPlot`

- ✅ Covered: explicit and inferred identity, closed options, immutable lifecycle, exact references, stored validation and dependent concrete output.
- Evidence: `test/unit/resources/hierarchy-resources.test.js`, `test/unit/resources/hierarchy-plots.test.js`, `test/unit/resources/hierarchy-consumers.test.js`, `test/unit/resources/hierarchy-validation.test.js`, `test/contracts/hierarchy-types.test.js`, `test/charts/tree-layouts/public.test.js`, `test/charts/treemap-layouts/public.test.js`.


Body and label `fill` accepts the shared `FillPaint` contract: solid color, linear gradient, pattern or radial gradient. Pattern origins are materialized in object or plot coordinates, and text fills retain concrete glyph bounds. Layout, Canvas and data revisions recompute those bounds while preserving the authored fill. Stroke remains a solid color. Partition cells and labels use the same paint owner.

## Resource plot appearance effects

The existing body and label style records accept optional `outline:MarkOutline|false` and `shadow:MarkShadow|false`, including keyed overrides. Reuse the closed values, defaults, glyph order, preparation, source-geometry hit boundary and backend behavior in [MARKS.md](MARKS.md#prepared-per-item-shadows). Create omission has no effect; edit omission preserves; false removes or suppresses inherited effect. Same-patch outline and stroke reject. Stored ordinary stroke remains available beneath an outline. Effects stay in the existing role appearance configuration; false is removed when constructing concrete graphics. Stored shadows require resolved offsets and blur radius. Per-item style changes retain layout resource identity, original source rows, selection keys and glyph roles. Tree links and graph edge/arrow components accept shadow; ordinary stroke owns their contour, with no outline option. Flow ribbons are filled bodies and support both effects.

Evidence: `test/unit/resources/resource-plot-effects.test.js`, `test/unit/resources/font-resource-labels.test.js`.


## Bounded route updates

Explicit v2 route를 소비하는 hierarchy 자원의 native edit는 [prepared native update](EDGE_ROUTES.md#applygraphedgeroutesupdate)를 사용한다. 원 action의 입력/오류/closure 계약은 유지하며, 전체 source dataset/fit/composition 갱신 지원을 뜻하지 않는다.
