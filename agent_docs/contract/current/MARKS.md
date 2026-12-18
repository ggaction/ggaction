# Mark action contracts

Current direct-action contracts for this domain. Shared notation and lifecycle rules live in [`../README.md`](../README.md).

```typescript
type PointShape =
  | "circle" | "square" | "diamond"
  | "triangle-up" | "triangle-down" | "triangle-left" | "triangle-right"
  | "plus" | "cross" | "star" | "hexagon" | "wye" | "wedge" | "arrow"
  | PointPolygonShape;

type PointPolygonShape = {
  polygon: readonly { x: number; y: number }[];
  normalization?: "area" | "radius";
};

type CurveInterpolation =
  | "linear" | "step" | "step-before" | "step-after"
  | "basis" | "cardinal" | "monotone" | "monotone-steffen" | "natural";
```

This closed vocabulary is owned by the shared point-shape grammar and reused by mark creation/editing,
shape encoding, concrete materialization, and legend symbols.

`wedge` is an upward narrow triangle with raw vertices `(0,-2/√3)`, `(-1/4,1/√3)`,
`(1/4,1/√3)`, area `√3/4`, and centroid at the anchor. `arrow` is an upward seven-vertex
polygon `(-1/7,1),(1/7,1),(1/7,-1/8),(2/5,-1/8),(0,-1),(-2/5,-1/8),(-1/7,-1/8)`
with area `47/70`, anchored at its bounding-box center. Its centroid is intentionally not recentered.
Each polygon is scaled by `sqrt(requestedArea/rawArea)` and rotated clockwise in screen coordinates
about the anchor. Zero area preserves existing degenerate-path behavior. Both are named shapes for
constant create/edit, encoded ranges and unknown fallbacks, legend glyphs, and highlights; no arbitrary
path input is added. The previous twelve automatic range entries keep their order, followed by wedge/arrow.
Evidence: `test/contracts/directional-point-shapes.test.js` independently checks vertices/area/rotation,
primitive-public PNG equality, SVG/PDF, Full/Basic persistence and Canvas replay.

An explicit `PointPolygonShape` adds a simple closed polygon, not arbitrary path input. Only
`polygon` and optional `normalization` are accepted; each vertex has exactly finite numeric `x/y`
with magnitude at most 1,000,000. One repeated closing vertex is removed before the inclusive
3–1,024-vertex limit. Empty/backtracking edges, crossing/overlapping/touching nonadjacent edges,
and zero/nonfinite polygon area are errors; concave polygons and either winding are supported.
The authored origin remains the anchor; coordinates are never recentered.

Omitted normalization or `"area"` uses `sqrt(requestedArea/rawArea)`. Explicit `"radius"` uses
`sqrt(requestedArea/PI)`: one input coordinate unit is a logical radius unit, and size then denotes
reference-circle area rather than physical polygon area. Angle rotates clockwise about the same
anchor. Constant create/edit, explicit shape range/unknown, legends, highlights, and editable replay
share this grammar. The automatic range remains the fourteen named strings in its existing order.
Per-layer custom-polygon materialization is limited to 10,000,000 path commands (vertices plus close),
independently from the 50,000-point limit. Evidence: `test/unit/grammar/point-polygon.test.js`,
`test/unit/actions/marks/polygon-point-shapes.test.js`, and `test/contracts/polygon-point-shapes.test.js`.

Ordinary mark creation may omit `id` for the first mark of that semantic type. The library persists the
  deterministic role ID `"point" | "line" | "bar" | "area" | "arc" | "rule" | "tick" | "text"`. A second mark of the same type requires an
explicit user ID; the library never invents numbered public-resource IDs. Explicit IDs retain the existing
validation and uniqueness contract.
Prototype property names such as constructor, toString and __proto__ are ordinary explicit IDs. Only an
own resource with the same ID is a collision.

When `data` is omitted, every ordinary mark family uses one shared layered-inference policy. The current eligible
layer, otherwise one unique layer on the current dataset, may contribute its coordinate and compatible field-based
x/y encodings. The target mark re-resolves every candidate against its own position policy. A transform policy is
copied only when both source and target support the same final grain: an aggregate line layered over an aggregate
bar may inherit `mean`, while bin, stack, offset and grouped color layout are not copied into an incompatible recipe.
Incompatible field/scale pairs remain absent, and ambiguity is an error. Passing `data` explicitly opts into
independent assembly and does not inherit position encodings.

Every ordinary mark requires materialized `values` on its selected dataset, including an empty array. A definition-only
dataset from `createDerivedData` is rejected with an error explaining the required value-producing data action.
Definition registration and internal layer rebinding remain available without automatic transform execution.

## Shared Cartesian plot clipping

- Point, Line, Area, Bar, Rect, Rule, Text and Tick create/edit actions accept optional `clip: boolean`.
  Omission defaults off on creation and preserves intent on edit; `false` disables an existing clip. Other types reject it.
- This is graphical intent, owned once by `materializationConfigs.marks[id].clip`. It never filters rows, clamps coordinates,
  changes scale domains/ranges or resizes glyphs. Compatible incomplete marks retain intent until their frame exists.
- Enabled clipping requires a Cartesian coordinate and its effective plot rectangle. Polar/Parallel assignment rejects
  before child effects. Source-owned Text follows its current source frame only when its own clip is explicitly enabled.
- The owning wrapped materializer resolves `{x,y,width,height}` into the named graphic owner's optional `clip` field.
  Original item geometry, identity and order remain unchanged; independent layers and guides are unaffected.
- Canvas/coordinate/scale/data/appearance replay refreshes the same owner. Shape/cardinality changes, selections,
  highlights, composition snapshots and editable/graphic persistence retain the clip. Ordinary highlight reordering rules
  still apply independently. Renderers consume only concrete graphics; Canvas, SVG, PNG and PDF share the rectangle.
- Primitive rectangle validation/removal is owned by [`editGraphics`](PRIMITIVES.md#editgraphics).
- Evidence: `test/unit/actions/marks/plot-clipping.test.js` and `test/unit/renderers/graphic-owner-clipping.test.js`.

## Pre-fill outlines and halos

Point, Bar, Rect, Area, Arc, and Text create/edit actions accept `outline?: MarkOutline | false`, where
`MarkOutline = { color: string; width: number }`. Attached labels and annotations reuse Text options.
The object is a closed complete replacement: both keys are required; width is finite and non-negative,
and color uses the same strict parser as pattern/radial colors. Null, partial objects, extra keys and accessors fail.
Omission creates no effect and preserves an existing effect on edit; false removes it; explicit width zero is retained.

The outline follows the same contour or actual text glyph and is painted before the fill. White is a halo;
there is no separate halo option. The existing lineCap/lineJoin/miterLimit owner applies, including Text.
An active outline owns the visible edge and suppresses ordinary post-fill stroke. Previously authored or encoded
stroke intent remains stored and is restored exactly by outline:false. Passing both an active outline and
an explicit non-false stroke in one call is an atomic error. A zero-width outline still suppresses the ordinary edge.

Each glyph receives opacity once after combining outline and fill, then its owner clip. Canvas/PNG/PDF may use
an isolated glyph image for partial opacity; opaque glyphs and SVG Text retain vector output. Native Text must
support strokeText before drawing. Text isolation uses the already bounded visible frame so native glyph overhang
is preserved without renderer layout or measurement. Existing output dimension/pixel limits apply.

Outline width contributes to occupied bounds and Point packing/jitter containment; fill bounds, source geometry,
row lineage, identity and selection grain stay unchanged. Canvas/data/coordinate/facet/repeat and appearance replay
rebuild the same owner. Automatic fill/shape legend samples inherit outlines; explicit stroke-channel samples retain
the encoded stroke meaning. Temporary highlight stroke suppresses an outline and removal restores the baseline.

Evidence: `test/unit/grammar/mark-outline.test.js`, `test/unit/actions/marks/mark-outline.test.js`,
`test/contracts/mark-outline-rendering.test.js`, `test/contracts/mark-outline-types.test.js`, and
`test/charts/mark-outlines/`. Current outline support adds no Line/Rule/Tick outline option.

## Prepared per-item shadows

Point, Bar, Rect, Area, Arc, Text, Line, Rule and Tick create/edit actions accept
`shadow?: {color: string; offsetX?: number; offsetY?: number; blurRadius?: number} | false`.
Color is required and uses the strict structured-paint color grammar. Offsets default to zero and must be finite;
blurRadius defaults to zero and must be finite and non-negative. Objects are closed complete replacements.
Omission preserves an edit, false removes the effect, and null/undefined/accessors/extra keys fail atomically.
The normalized four fields live in the existing appearance config and are explicitly materialized on each glyph.
Attached labels, annotations, endpoint/ECDF labels and reference Rule/Rect styles forward their existing mark options.
Endpoint and ECDF labels also forward the existing Text outline option.

The actual source includes fill and ordinary stroke, or the active pre-fill outline. Its alpha excludes overall
mark opacity. The shared Gaussian uses sigma=blurRadius/2 at logical density one, ceil(3sigma) support and two
passes. Fractional offsets bilinearly sample the blurred alpha. The source is composited over the tinted shadow,
then the complete glyph receives opacity once, the existing owner/ancestor clip and the selected blend mode.
The original geometry, identity, row grain and selection/hit bounds remain unchanged. Occupied layout bounds
include source and translated blur support at logical density one. Automatic categorical legend samples inherit
shadow and remove it on source reset; explicit symbol recipes keep their specified appearance. Highlight changes
rerasterize the actual current source, including shape changes, without creating an additional selected item.

`prepareShadowRendering(programOrCanvasScene, {createCanvas, decode?, fonts?, pixelRatio?, signal?})` is a
chart-authoring renderer preparation function exported by Full and Basic. It returns an opaque frozen
`{kind:"shadow-rendering", glyphCount, pixelRatio, dispose()}`. Canvas `render(...,{shadows})` and browser-safe
`renderToSVG(...,{shadows})` require preparation for any shadow. The readable Canvas factory is explicit;
Canvas output additionally requires the same decoder contract as image rendering. SVG embeds the exact prepared
PNG payload without decoding. A Canvas scene is prepared against that exact scene; SVG scene creation accepts
`{shadows}`. Handles are bound to exact graphic identity/content and density. Dispose is idempotent. Missing,
changed, stale, aborted or disposed handles fail before destination clear/resize. Editable/graphic restoration
and program edits require fresh preparation. Prepared state and decoded objects never enter either codec.

Text shadows require exact embedded font identity and its authentic prepared font handle. Ink measurement uses
the same font/alignment/baseline as the original drawer and finite actualBoundingBox metrics. Existing line
origins, rotation, actual glyph holes, fill and outline are preserved. Missing metrics or unbound fonts fail;
no system font or rectangular glyph substitute is inferred. PNG/PDF prepare fonts and shadows through the native
adapter automatically, offline. PDF rasterizes only affected glyphs. Other text and geometry retain existing output.

Per-glyph raster dimensions remain <=4096, pixels <=1,048,576, numeric/RGBA output buffers <=8MiB and work
<=10,000,000. The scene also limits output pixels to16,777,216, RGBA to64MiB and total work to10,000,000.
All frames are planned before large raster callbacks; Text may use a 1x1 measurement surface first. The source
outside a clip is retained when its shifted/blurred alpha can contribute inside the clip. Host failure, mutation
or abort returns no reusable handle.

Evidence: `test/unit/grammar/shadow-composite.test.js`, `test/unit/actions/marks/mark-shadow.test.js`,
`test/unit/renderers/shadow-rendering.test.js`, `test/unit/renderers/text-shadow.test.js`,
`test/contracts/mark-shadow-types.test.js`, and `test/contracts/realistic-mark-shadows.test.js`.

## Shared stroke and rounded-rectangle style details

The existing create/edit actions expose one closed, renderer-neutral stroke vocabulary:

```typescript
type LineCap = "butt" | "round" | "square";
type LineJoin = "miter" | "round" | "bevel";

type StrokeStyleDetails = {
  lineCap?: LineCap;
  lineJoin?: LineJoin;
  miterLimit?: PositiveFinite;
};

type RectStyleDetails = StrokeStyleDetails & {
  cornerRadius?: NonNegativeFinite;
  cornerRadiusTopLeft?: NonNegativeFinite;
  cornerRadiusTopRight?: NonNegativeFinite;
  cornerRadiusBottomRight?: NonNegativeFinite;
  cornerRadiusBottomLeft?: NonNegativeFinite;
};
```

- Point, Tick, Line, Area, Arc, and Rule accept `StrokeStyleDetails`. Bar and Rect accept
  `RectStyleDetails`. Text accepts shared stroke details for outlines, and every non-rectangular family rejects
  all corner-radius options through its existing closed option validator.
- Effective omitted defaults are `lineCap: "butt"`, `lineJoin: "miter"`, `miterLimit: 10`, and
  `cornerRadius: 0`. Omitted defaults are not persisted or serialized, so an old program keeps its
  previous semantic, graphic, trace, and pixel result. An explicit default value is stored as authored intent.
- `lineCap` and `lineJoin` are exact lowercase closed enums. `miterLimit` must be a finite number greater
  than zero, and `cornerRadius` must be a finite non-negative number. Enum/type/non-finite failures are
  `TypeError` or the existing unknown-option `Error`; invalid numeric ranges are `RangeError`. Validation
  finishes before target resolution and materialization, so failure preserves the earlier program.
- Stroke details remain requested mark appearance even while an outline is disabled. Re-enabling the stroke
  restores them. Theme application changes paint defaults but never rewrites these explicit geometry details.
- Each `cornerRadiusTopLeft`, `cornerRadiusTopRight`, `cornerRadiusBottomRight`, and
  `cornerRadiusBottomLeft` overrides the global radius for that visual corner, including explicit zero.
  Unspecified corners use `cornerRadius`, or zero when it is omitted. Each override is finite and
  non-negative and uses the same per-item clamp as the global radius. Edits preserve unspecified
  overrides; changing the global radius does not erase them. Visual corner names apply after
  normalization of reversed geometry.
- A positive Bar/Rect radius converts each concrete rectangle to one deterministic 10-command path and clamps
  the effective radius independently to `min(requested, width / 2, height / 2)`. Reversed rectangles are
  normalized first. Setting every effective corner radius to zero restores a homogeneous rect owner while retaining stable owner/item IDs.
- Resize, scale/data/encoding edits, legend and highlight replay, theme apply/remove, and facet source replay
  rematerialize from the requested value. Inferred legend symbols inherit source radius and stroke details; an
  explicit `editLegendBlock` symbol paint override is applied afterward and remains authoritative.
- Canvas and PDF set effective cap/join/miter values for every circle, rect, line, and path draw, including
  omitted defaults, preventing context leakage. SVG emits the attributes only for explicitly authored active
  strokes. Painted bounds include exact cap and join extents and honor the effective miter limit.
- The same fields pass through existing facade style objects such as `point`, `line`, `area`, `arc`, `tick`,
  `stem`, `errorBar`, and `boundaries`; Bar/Rect-owned `bar`, `rect`, `box`, and reference-band styles also
  accept the global and per-corner radius options. No generic style action or legend-only geometry option is added.

Evidence: `test/unit/grammar/stroke-style.test.js`, `test/unit/grammar/rounded-rect.test.js`,
`test/unit/actions/marks/independent-rect-corners.test.js`,
`test/unit/grammar/graphic-bounds.test.js`, `test/unit/renderers/canvas-stroke-details.test.js`,
`test/unit/renderers/svg-renderer.test.js`, `test/unit/renderers/pdf-renderer.test.js`,
`test/unit/actions/marks/shape-style-details.test.js`,
`test/unit/actions/charts/shape-style-details-facades.test.js`, and
`test/contracts/shape-style-details-types.test.js`.

## `createPointMark`

- Signature: `createPointMark({ blend?, clip?, id?, data?, maxItems?, shape?, fill?, outline?, opacity?, stroke?, strokeWidth?, lineCap?, lineJoin?, miterLimit? } = {})`
- `id`: Implemented optional 새 layer/graphic ID. 첫 unnamed point는 `"point"`; 동일 type이 이미 있으면 required다.
- `data`: Implemented, existing dataset ID. 생략하면 current data를 사용한다.
- `shape`
  - Status: Implemented. shared `PointShape` named 14종 또는 명시적 polygon, 기본값 `"circle"`.
  - Effect: semantic mark는 항상 `point`지만 concrete child는 circle, rect 또는 normalized path가 된다.
- `fill`, `opacity`, `stroke`, `strokeWidth`: Implemented creation-time appearance shorthand. 각각
  `editPointMark`와 같은 validation/config persistence를 사용하며 wrapped `editPointMark`로 적용한다.
  `stroke: false`는 outline과 width를 끈다. Field-driven color와 constant fill은 충돌한다.
- Capacity: `maxItems?: PositiveInteger`는1..100000 safe integer이며 기본50000을 유지한다.
  명시값만 `materializationConfigs.marks[id].maxItems`에 저장한다. missing skip 이전 selected raw
  dataset과 concrete collection 양쪽이 같은 inclusive limit을 따르며 source/array 값을 줄이지 않는다.
  초과는 `resource-limit`, `optionPath: "Point mark item count"`, 해당 `limit`과 `actual`로 원자 거부한다.
  `undefined`는 생성 시 생략과 같다. Full/Basic initial/incomplete, 공유 point facade의
  `point.maxItems`(Dumbbell은 startPoint/endPoint), source revision/rebind, property arrays, mixed shape,
  Canvas/scale replay, selection/highlight, accessibility, facet/nested composition, editable restore가
  실제 point/data/graphic ID·type 및 retained child owner에서 같은 정책을 읽는다. 각 owner는 독립
  한도를 가지므로 composition 합계100000 초과도 가능하다. nonpoint/unowned graphic은 일반10000이다.
  Editable codec는 무효값·nonpoint capacity·유실된 capacity의 초과 raw/output을 거부한다.
  Graphic-only structural validation의 의미·capacity 미검사 경계와 일반 generated10000/work10M,
  path·animation·hit의 별도 한도는 바꾸지 않는다. 이 옵션은 latency/SLO 보장이 아니다.
  Evidence: `test/unit/actions/marks/point-capacity.test.js`,
  `test/unit/actions/marks/point-explicit-capacity.test.js`, `test/contracts/point-capacity-types.test.js`.
- Effect: dataset cardinality와 같은 길이의 point graphic collection을 만들며 아직 위치 property가
  없으므로 encoding 전에는 보이지 않을 수 있다. 위치가 하나라도 없는 point item을 renderer(SVG, Canvas, PNG)에
  넘기면 bare graphic 오류 대신 `incompatible-resource`, `reason: "position-missing"`, `resourceId`(item),
  `optionPath`(`"x"`/`"y"`), `use`(`"encodeX"`/`"encodeY"`)로 거부한다. 메시지 접두사(`Graphic "<id>" requires a
  finite x property.`)는 유지한다. path glyph(diamond 등)는 자기 x/y가 없으므로 `optionPath`·`use` 없이 두 쌍을
  메시지에 적는다. Polar point도 graphic에는 theta/radius가 없어 `use`는 Cartesian encoder를 가리킨다(메시지가
  `encodeTheta`·`encodeRadius`를 함께 적는다). Line/bar/area/text/tick/rect는 위치가 없으면 item이 0개라 그리지 않는다.
  불완전 point item과 그 appearance를 유지하는 계약은 바꾸지 않았다. Evidence:
  `test/unit/actions/marks/incomplete-positions.test.js`.
- Default glyph size: compatible Cartesian x/y 또는 Polar theta/r position이 완성되면 materializer가
  radius `3`을 concrete child에 적용한다. 이는 renderer fallback이나 semantic property가 아니다.
  Field-driven size, 명시적 `encodeRadius`, 보존 가능한 concrete size, default radius 순으로 결정한다.
  Position이 불완전할 때는 명시적 radius가 없는 한 default size만 먼저 materialize하지 않는다.
- Layered inference: current compatible layer, otherwise one unique compatible layer에서 omitted data,
  coordinate와 x/y field, fieldType, scale, title을 복사한다. Aggregate/bin/stack은 다른 mark recipe로
  복사하지 않는다. Inferred decision은 새 layer semantic state에 저장하며 ambiguity는 오류다.
- Coverage: `test/unit/actions/marks/create-point-mark.test.js`가 두 shape, empty data,
  multiple marks, inference, conflicts와 trace를 검증한다. `test/contracts/point-default-radius.test.js`는
  Cartesian/Polar default, explicit radius와 field size 우선순위, resize, Browser Canvas와 Node PNG를 검증한다.

### Formal values — `createPointMark`

- Implemented: `createPointMark({ blend?: BlendMode; clip?: boolean; id?: UserId; data?: UserId; maxItems?: PositiveInteger; shape?: PointShape; fill?: FillPaint; outline?: MarkOutline | false; opacity?: UnitInterval; stroke?: NonEmptyString | false; strokeWidth?: NonNegativeFinite; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite } = {})`
- Planned (NOT IMPLEMENTED): —
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createPointMark`

- `id`, `data`
  - ✅ Covered: omission→`"point"`, current/explicit dataset, empty dataset, explicit multiple marks,
    second unnamed ambiguity, unknown data와 duplicate IDs.
- `shape`
  - ✅ Covered: fourteen named shapes and explicit simple polygons, omission→circle, area/radius normalization and unknown rejection.
- `default radius`
  - ✅ Covered: complete Cartesian/Polar position→`3`, explicit radius와 field-driven size override,
    Canvas resize, immutable earlier program, Browser Canvas와 Node PNG.
- `fill`, `opacity`, `stroke`, `strokeWidth`
  - ✅ Covered: representative combined creation, validation reuse, stored config and later position rematerialization.
- Evidence: `test/unit/actions/marks/create-point-mark.test.js` and
  `test/unit/grammar/schemas/mark-schema.test.js`.

## `editPointMark`

- Implemented: immutable constant shape and appearance edits for existing point marks.
- Signature: `editPointMark({ blend?, clip?, target?, maxItems?, shape?, fill?, outline?, opacity?, stroke?, strokeWidth?, lineCap?, lineJoin?, miterLimit? })`.
- `target`은 existing point mark다. current compatible mark 또는 유일한 point mark로 infer하며
  ambiguity는 explicit target을 요구한다.
- `shape`은 shared `PointShape` named 14종 또는 명시적 단순 polygon이다. Field-driven `encodeShape`가 있으면 나중에 말한 constant shape이
  그 encoding과 shape legend를 대체한다(LIFECYCLE.md의 Later statements decide).
- `fill`은 아래 shared `FillPaint` 계약이며 field-driven `encodeColor`가 있으면 constant fill이 그 encoding과 legend를 대체한다.
- `opacity`는 `[0, 1]`, `stroke`는 non-empty color string 또는 edit-time `false`, `strokeWidth`는 non-negative
  finite logical pixel이다. `stroke: false`는 outline과 stored width를 함께 비활성화하며 simultaneous
  `strokeWidth`는 오류다. 이후 string stroke는 point default width `1`로 복원한다.
- `strokeWidth`는 constant string stroke 또는 field-driven stroke encoding이 활성화되어 있어야 한다.
- Scalar opacity said after an active field opacity replaces it, exactly as `encodeOpacity({ value })` does.
- 최소 한 appearance 또는 `maxItems` property가 필요하며 omitted properties는 기존 stored config를 보존한다. 저자가 쓴 빈 요청은 chart를 그대로 반환한다(LIFECYCLE.md).
- `maxItems`는 생성과 같은1..100000이며 생략 시 보존한다. 명시 `undefined`는 저장값을 제거하고
  기본50000으로 복귀한다. 새 limit에 대한 현재 raw/output 검산을 첫 state-changing child 이전에
  마치므로 낮추기·제거 실패는 이전 program과 trace를 보존한다.
- Effect: mark materialization config를 갱신하고 wrapped `rematerializePointMark`로 concrete items를
  circle, rect 또는 area/radius-normalized path recipe로 교체한다. Semantic mark/data/encoding은 바꾸지 않는다.

### Formal values — `editPointMark`

- Implemented: `editPointMark({ blend?: BlendMode; clip?: boolean; target?: UserId; maxItems?: PositiveInteger | undefined; shape?: PointShape; fill?: FillPaint; outline?: MarkOutline | false; opacity?: UnitInterval; stroke?: NonEmptyString | false; strokeWidth?: NonNegativeFinite; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite })`.
- Planned (NOT IMPLEMENTED): —
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editPointMark`

- ✅ Covered: inferred/explicit target, fourteen named shapes and explicit area/radius polygons, preserved size intent and nested rematerialization trace.
- ✅ Covered: missing/unknown/ambiguous target, invalid shape, constant shape replacing a field-driven shape and immutable failure.
- ✅ Covered: fill/opacity/stroke/strokeWidth validation and persistence across position rematerialization;
  constant fill replacing a field-driven color. Evidence: `test/unit/actions/encodings/constant-replaces-encoding.test.js`.
- ✅ Covered: outline disable, simultaneous/disabled width rejection, default-width restoration, Canvas replay.
- No proposal: radius and field-driven opacity remain owned by their corresponding encoding actions.
- Evidence: `test/unit/actions/marks/edit-point-mark.test.js`.

## `createTickMark`

- Signature: `createTickMark({ blend?, clip?, id?, data?, length?, stroke?, strokeWidth?, opacity?, lineCap?, lineJoin?, miterLimit? } = {})`.
- `id`: 첫 unnamed Tick은 `"tick"`을 사용한다. 같은 type의 두 번째 mark는 explicit ID가 필요하다.
- `data`: existing dataset ID. 생략하면 current data를 사용하고, compatible current/unique Cartesian
  layer가 있으면 data, coordinate와 x/y field encoding을 shared layered-inference policy로 상속한다.
- `length`: positive finite logical pixel, default `14`.
- `stroke`: non-empty string, default shared theme mark color `"#4c78a8"`.
- `strokeWidth`: non-negative finite logical pixel, default `2`.
- `opacity`: unit interval, default `1`.
- 기존 encodeColor의 quantitative/temporal 또는 discretized quantitative 채널을 whole segment stroke에 적용할 수 있다. Field stroke와 동시에 저장하지 않으며 상수 stroke 편집은 color 제거 뒤 허용한다. 기존 stroke-only 출력과 geometry는 유지한다. 정확한 인코딩/범례 계약은 ENCODINGS.md의 encodeColor가 소유한다.
- Completeness: complete Cartesian x/y scale pair가 있을 때만 source row마다 centered line item을 만든다.
  x 또는 y 하나만 있는 상태는 semantic assignment와 scale을 보존하고 line collection을 비운다.
- Geometry: unrotated baseline은 `0°`가 위쪽인 vertical segment이며 center와 length를 보존한 concrete
  `x1/y1/x2/y2`만 `graphicSpec`에 저장한다. Renderer는 Tick identity를 읽지 않는다.
- Fixed-y rug plot은 ordinary y field를 명시해 작성한다. x-only plot-edge placement inference는 지원하지 않는다.

### Formal values — `createTickMark`

- Implemented: `createTickMark({ blend?: BlendMode; clip?: boolean; id?: UserId; data?: UserId; length?: PositiveFinite; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; opacity?: UnitInterval; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite } = {})`.
- Implemented direction assignment은 `encodeAngle`이 소유한다.
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): x-only rug placement inference.

### Value coverage — `createTickMark`

- ✅ Covered: default/explicit ID와 data, empty/incomplete/complete x/y, x/y authoring order independence.
- ✅ Covered: default/explicit appearance, exact center/length, Canvas rematerialization과 earlier-program immutability.
- ✅ Covered: compatible layered inference, ambiguous/unknown/duplicate resources와 invalid options.
- Evidence: `test/unit/actions/marks/tick-mark.test.js`,
  `test/unit/grammar/direction.test.js`, and
  `test/unit/materialization/materialization-policies.test.js`.

## `editTickMark`

- Signature: `editTickMark({ blend?, clip?, target?, length?, stroke?, strokeWidth?, opacity?, lineCap?, lineJoin?, miterLimit? })`.
- `target`: current compatible Tick, otherwise unique Tick으로 infer하며 ambiguity는 explicit target을 요구한다.
- 최소 한 edit property가 필요하다. 저자가 쓴 빈 요청은 chart를 그대로 반환한다(LIFECYCLE.md). Omitted properties는 current config를 보존한다.
- Validation은 create action과 동일한 positive length, non-empty stroke, non-negative width와 unit opacity를 사용한다.
- Effect: identity, data, coordinate, x/y와 angle assignment를 보존하고 mark config를 structural copy한 뒤
  wrapped `rematerializeTickMark`로 concrete endpoints와 appearance를 다시 만든다.

### Formal values — `editTickMark`

- Implemented: `editTickMark({ blend?: BlendMode; clip?: boolean; target?: UserId; length?: PositiveFinite; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; opacity?: UnitInterval; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite })`.
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editTickMark`

- ✅ Covered: inferred/explicit target, partial/full edit, resize persistence, immutable earlier program과 nested trace.
- ✅ Covered: missing/unknown/ambiguous target과 invalid scalar rejection, empty edit unchanged.
- Evidence: `test/unit/actions/marks/tick-mark.test.js`.

## `jitterPoints`

- Signature: `jitterPoints({ target?, channel, maxOffset, seed?, key? })`.
- Lifecycle: Assignment. 같은 target에 다시 호출하면 기존 policy를 semantic base position에서 교체하며
  이전 concrete offset을 누적하지 않는다. 제거는 `removeJitter`가 소유한다.
- `target`: complete Cartesian x/y point mark. Current compatible mark, otherwise unique compatible mark로
  infer하며 ambiguity는 explicit ID를 요구한다. Conditional x/y도 같은 native binding을 사용하며,
  선택된 행의 scale로 slot과 bounds를 계산한다. Band form은 비활성 분기를 포함한 모든 branch의
  categorical slot을 검증한다.
- `channel`: closed vocabulary `"x" | "y" | "both"`. 지정 channel의 concrete center만 이동한다.
  `both`는 한 호출에서 x/y 각각의 channel hash와 bounds로 독립 offset을 계산하며 같은 maxOffset을 적용한다.
  Band form은 두 축 모두 categorical slot이 있어야 한다.
- `maxOffset`: exactly one of `{ pixels: PositiveFinite }` or `{ band: PositiveFiniteAtMostHalf }`.
  `band`는 categorical position scale의 effective slot width에 대한 비율이다.
- `seed`: string 또는 finite number, default `0`. `key`는 optional non-empty source field이며 지정하면
  materialized item에서 unique string/finite-number/boolean identity를 요구한다. 생략하면 source item index다.
- State: requested policy와 resolved item offsets는
  `materializationConfigs.jitters[target]`이 단독 소유한다. `semanticSpec`의 field, scale와 channel value는
  변경하지 않고 final concrete centers만 `graphicSpec`에 materialize한다.
  `both`의 resolved metadata는 `algorithm`, 공통 `itemCount`, 각 축의 기존 resolution 형식인 `axes.x/y`다.
  각 resolution의 `maximum`은 materialized item들이 선택한 native scale의 requested maximum 중
  최댓값이다. Item이 없으면 모든 branch의 최댓값이다. Ordinary/common scale의 기존 값은 유지한다.
- Geometry: point shape, area/radius와 stroke extent를 고려해 plot bounds 안에 유지한다. Categorical
  channel은 category slot 안에도 유지한다. 들어갈 공간이 없으면 해당 item의 offset은 `0`이고 resolved
  metadata에 unavailable 상태가 남는다.
- Rematerialization: Canvas, scale, data/filter, point radius/shape/stroke, selection/highlight와 facet replay가
  같은 stored assignment를 다시 적용한다. Highlight offset은 jitter 이후 final concrete geometry에 적용된다.
- Non-goals: density-aware displacement와 Polar point jitter는 구현하지 않는다. Collision-free category
  packing은 별도 `packPoints` owner가 담당한다.

### Formal values — `jitterPoints`

- Implemented: `jitterPoints({ target?: UserId; channel: "x" | "y" | "both"; maxOffset: { pixels: PositiveFinite } | { band: PositiveFiniteAtMostHalf }; seed?: string | FiniteNumber; key?: NonEmptyString })`.
- Planned (NOT IMPLEMENTED): —
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `jitterPoints`

- ✅ Covered: exact deterministic hash vector, x/y, pixel/band offset, default/explicit seed and keyed reorder stability.
- ✅ Covered: both-axis offsets equal independent x/y calls; replacement, removal, keyed ordering, facet replay, persistence and band compatibility.
- ✅ Covered: plot/category containment for every point shape extent, replacement from semantic base, removal and immutability.
- ✅ Covered: Canvas, scale, filtering, appearance, highlight and facet rematerialization; primitive/public Canvas parity.
- ✅ Covered: incomplete/ambiguous/Polar target, invalid offsets, incompatible band scale and duplicate/invalid key errors.
- ✅ Covered: conditional common/mixed scale slots, selected radius/stroke extents, both axes, parameter/selection/facet replay,
  inactive-branch validation and unchanged ordinary/common-scale diagnostics.
- Evidence: `test/unit/actions/conditional-point-layout.test.js`, `test/unit/grammar/layout/point-layout-scales.test.js`,
  `test/unit/grammar/layout/point-jitter.test.js`,
  `test/unit/actions/marks/point-jitter.test.js`, and `test/charts/point-jitter/public.test.js`.

## `removeJitter`

- Signature: `removeJitter({ target? } = {})`.
- Lifecycle: Assignment removal. Stored jitter가 있는 unique point target을 infer한다. Recency(current mark)로 고르지 않으며 여럿이면 `code: "ambiguous-resource"`와 `candidates`로 거절한다.
- Effect: `materializationConfigs.jitters[target]`을 structural remove하고 wrapped point rematerialization으로
  semantic scale position을 복구한다. Semantic encoding, data, scale, mark와 unrelated configs는 보존한다.

### Formal values — `removeJitter`

- Implemented: `removeJitter(options?: { target?: UserId })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeJitter`

- ✅ Covered: inferred/explicit target, base-position restoration, config cleanup, nested trace and earlier-program immutability.
- Evidence: `test/unit/actions/marks/point-jitter.test.js`.

## `packPoints`

- 두 점이 맞닿을 때 좌표 변환의 반올림 오차는 충돌에서 제외한다. 허용량은 좌표 크기와 필요 간격 양쪽으로 제한한다.

- Signature: `packPoints({ target?, channel, maxOffset?, padding?, key?, overflow? })`.
- Lifecycle: Assignment. 같은 target에 다시 호출하면 semantic position에서 policy 전체를 교체하며
  `removePointPacking`이 제거를 소유한다. 한 point에서 jitter와 packing은 동시에 활성화할 수 없다.
- Target은 complete Cartesian Point다. `channel`은 nominal/ordinal category position이어야 하고 반대
  position은 quantitative/temporal measure여야 한다. Conditional binding은 비활성 분기까지 같은
  role을 충족해야 하며, 이후 encoding edit에서도 다시 검증한다. Measure coordinate는 그대로 유지한다.
  행마다 선택된 scale의 native slot/maxOffset을 적용하고, 다른 branch의 점도 한 배치에서 충돌 검사한다.
- `maxOffset`은 `{ pixels: PositiveFinite }` 또는 `{ band: PositiveFiniteAtMostHalf }`이고 생략하면
  category slot half-width다. Point의 실제 shape, area/radius, rotation과 stroke extent를 plot/slot bounds에
  포함하며 `padding`의 기본은 1 logical pixel이다.
- Placement는 measure coordinate와 stable source index 또는 unique `key` identity 순서의
  `point-pack-greedy-v1` 문법이다. 같은 input/state는 환경과 호출 순서에 관계없이 같은 concrete position을 낸다.
- `overflow` 기본 `"error"`는 충돌 없는 위치가 없으면 program 전체를 보존하고 실패한다. 이 실패는 layout reason을
  실어 기본 Canvas에서는 plot이 커지도록 Canvas가 커지고(CORE.md "Space refusals on a default Canvas"),
  `layout: "strict"`와 exact-inner `plot`에서만 그대로 거부된다.
  `"overlap"`은 충돌 수, displacement 순으로 best-effort 위치를 선택하고 `resolved.unresolvedItemCount`와
  item별 `collisionCount`를 기록한다.
- State는 `materializationConfigs.pointPacking[target]`이 policy와 resolution을 소유한다. Canvas, scale,
  data/filter, point radius/shape/stroke와 facet replay에서 매번 semantic base position부터 다시 계산한다.
  `resolved.slotWidth`와 `resolved.maximumOffset`은 각각 materialized item들이 선택한 native bounds의
  최댓값이며, item이 없으면 모든 branch의 최댓값이다. 단일/common scale 값과 item별 final/offset/
  collision 진단 형식은 유지하며 transient scale 객체를 저장하지 않는다.

### Formal values — `packPoints`

- Implemented: `packPoints(options: PackPointsOptions): ChartProgram`.
- Required: category `channel`; target은 current/unique eligible Point로 infer할 수 있다.
- Proposed (NOT IMPLEMENTED): global force simulation, arbitrary 2D packing과 implicit scale expansion.

### Value coverage — `packPoints`

- ✅ Covered: literal zero-overlap oracle, measure invariance, slot/plot bounds, mixed glyph extents와 keyed reorder.
- ✅ Covered: malformed/duplicate identity, infeasible error/overlap, jitter conflict와 immutable rollback.
- ✅ Covered: Canvas/style replay, exact removal, mark cleanup, public Beeswarm primitive/render parity.
- ✅ Covered: conditional per-row category slots and measure coordinates, cross-branch collisions, radius extents,
  later branch-type rejection, scale/parameter/selection/facet replay and empty-population bounds.
- Evidence: `test/unit/actions/conditional-point-layout.test.js`, `test/unit/grammar/layout/point-layout-scales.test.js`,
  `test/unit/grammar/layout/point-packing.test.js`,
  `test/unit/actions/marks/point-packing.test.js`, and `test/charts/beeswarm-plot/`.

## `removePointPacking`

- Signature: `removePointPacking({ target? } = {})`.
- Stored packing이 있는 unique point target(recency로 고르지 않으며 여럿이면 `ambiguous-resource`)을 찾아 assignment를 제거하고 wrapped point
  rematerialization으로 현재 semantic scale position을 복구한다. 다른 semantic/config state는 보존한다.
- Evidence: `test/unit/actions/marks/point-packing.test.js`.

### Formal values — `removePointPacking`

- Implemented: `removePointPacking(options?: RemovePointPackingOptions): ChartProgram`.
- Proposed (NOT IMPLEMENTED): batch removal across unrelated marks.

### Value coverage — `removePointPacking`

- ✅ Covered: inferred/explicit target, exact semantic-position restoration, config cleanup and immutable prior state.
- Evidence: `test/unit/actions/marks/point-packing.test.js`.

## Missing values

- Point, Bar, Rect, Tick, Rule, row-backed Text의 `missing`은 `"skip" | "error"`이며 `"drop"`/`"drop-row"`는 `"skip"`으로
  저장한다(`validateItemMissing`). Mark action에서 생략하면 이전처럼 error다(`resolveItemMissing`).
- Plot action(`createScatterPlot`, `createBarPlot`, `createHeatmap`, `createLinePlot`, 통계 plot)은 정책을 말하지 않고 row가
  매핑한 field 값을 빠뜨리면 mark에 `"skip"`(line은 break를 그릴 수 있을 때 `"break"`)을 저장한다(`plotMissing`,
  `prepareFacadeMissingData`). 완전한 row에서는 아무것도 저장하지 않으므로 이전 spec과 같다. `scale.unknown`을 말한 field는
  fallback이 그리므로 세지 않는다. `inspectProgram`은 skip한 mark마다
  `{ code: "missing-input", reason: "missing-skipped", resource: mark }` finding으로 뺀 row 수와 field를 말한다.
- Line/Area의 `missing`은 `"skip" | "break" | "error"`이며 skip은 `"break"`로 저장한다. `createLinePlot({ missing })`은
  `line.missing`과 같다.
- Evidence: `test/unit/actions/charts/missing-values-draw.test.js`.

## `removeMark`

제거한 owner와 owned child가 사용하던 scale에 다른 consumer가 남으면 domain과 그 consumer의
mark/guide를 다시 계산한다. Explicit domain과 consumer가 없는 named scale은 보존한다.

- Signature: `removeMark({ target? } = {})`.
- Resolves one stable user-authored mark owner. Generated composite children cannot be removed directly; their
  owner must be selected. The action removes the owner, recursively owned layers and graphics, mark configs,
  selection/highlight ownership, legends owned by the removed marks and unreferenced generated datasets.
- User source datasets, coordinates and scales are preserved. Axes and grids are removed only when the removed
  mark was their last position-scale consumer; shared guides remain.
- Without `target` the owner is the one stable mark (chart notes — labels, reference lines, annotations — and owned
  parts are not candidates). Removal is never decided by recency: with several stable marks the call refuses with
  `{ code: "ambiguous-resource", optionPath: "target", candidates }`. An unknown target refuses with
  `{ code: "missing-resource", optionPath: "target", resourceId, candidates }`; a generated part refuses with
  `{ code: "incompatible-resource", reason: "owned-mark", resourceId, use: "removeMark", target: <plot owner> }`
  (labels: `use: "removeMarkLabels"`).

### Formal values — `removeMark`

- Implemented: `removeMark(options?: { target?: UserId })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeMark`

- ✅ Covered: explicit/current owner, unknown/generated-child target, ordinary shared-resource removal,
  regression ownership closure, derived-data release, selection/highlight cleanup and immutability.
- Evidence: `test/unit/actions/marks/remove-mark.test.js` and Roadmap 3 focused-editing Gate.

## `removeReferenceLine`

- Signature: `removeReferenceLine({ target? } = {})`.
- `createReferenceLine`가 만든 reference line를 지운다. 대상은 `chartNoteKinds`(`src/selectors/layers.js`)가 `referenceLine`로
  분류하는 layer뿐이다(reference line/band는 `referenceAuthoring` 또는 `statisticalReference` config를 가진 rule/rect,
  statistical reference는 `statisticalReference` config, annotation은 상수 text datum을 가진 text mark 또는 screen anchor).
  선택은 `resolveEligibleLayer`의 explicit/current/unique 규칙을 따르고, 실제 제거는 `removeMark({ target })`가 소유한다
  (owned data, legend, scale consumer 정리가 같다).
- 그 종류가 없으면 `missing-resource`이고 author가 쓴 요청이면 program을 그대로 돌려준다. 다른 종류의 mark를 target하면
  `{ reason: "mark-type" }`이며 역시 그대로 돌려준다. 여러 개 중 current가 아니면 `ambiguous-resource`와 `candidates`.

### Formal values — `removeReferenceLine`

- Implemented: `removeReferenceLine(options?: { target?: UserId })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeReferenceLine`

- ✅ Covered: untargeted/targeted removal, absent kind no-op, other-kind target no-op, removeMark effects.
- Evidence: `test/unit/actions/marks/note-removers.test.js`.

## `removeReferenceBand`

- Signature: `removeReferenceBand({ target? } = {})`.
- `createReferenceBand`가 만든 reference band를 지운다. 대상은 `chartNoteKinds`(`src/selectors/layers.js`)가 `referenceBand`로
  분류하는 layer뿐이다(reference line/band는 `referenceAuthoring` 또는 `statisticalReference` config를 가진 rule/rect,
  statistical reference는 `statisticalReference` config, annotation은 상수 text datum을 가진 text mark 또는 screen anchor).
  선택은 `resolveEligibleLayer`의 explicit/current/unique 규칙을 따르고, 실제 제거는 `removeMark({ target })`가 소유한다
  (owned data, legend, scale consumer 정리가 같다).
- 그 종류가 없으면 `missing-resource`이고 author가 쓴 요청이면 program을 그대로 돌려준다. 다른 종류의 mark를 target하면
  `{ reason: "mark-type" }`이며 역시 그대로 돌려준다. 여러 개 중 current가 아니면 `ambiguous-resource`와 `candidates`.

### Formal values — `removeReferenceBand`

- Implemented: `removeReferenceBand(options?: { target?: UserId })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeReferenceBand`

- ✅ Covered: untargeted/targeted removal, absent kind no-op, other-kind target no-op, removeMark effects.
- Evidence: `test/unit/actions/marks/note-removers.test.js`.

## `removeStatisticalReference`

- Signature: `removeStatisticalReference({ target? } = {})`.
- `createStatisticalReference`가 만든 statistical reference를 지운다. 대상은 `chartNoteKinds`(`src/selectors/layers.js`)가 `statisticalReference`로
  분류하는 layer뿐이다(reference line/band는 `referenceAuthoring` 또는 `statisticalReference` config를 가진 rule/rect,
  statistical reference는 `statisticalReference` config, annotation은 상수 text datum을 가진 text mark 또는 screen anchor).
  선택은 `resolveEligibleLayer`의 explicit/current/unique 규칙을 따르고, 실제 제거는 `removeMark({ target })`가 소유한다
  (owned data, legend, scale consumer 정리가 같다).
- 그 종류가 없으면 `missing-resource`이고 author가 쓴 요청이면 program을 그대로 돌려준다. 다른 종류의 mark를 target하면
  `{ reason: "mark-type" }`이며 역시 그대로 돌려준다. 여러 개 중 current가 아니면 `ambiguous-resource`와 `candidates`.

### Formal values — `removeStatisticalReference`

- Implemented: `removeStatisticalReference(options?: { target?: UserId })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeStatisticalReference`

- ✅ Covered: untargeted/targeted removal, absent kind no-op, other-kind target no-op, removeMark effects.
- Evidence: `test/unit/actions/marks/note-removers.test.js`.

## `removeAnnotation`

- Signature: `removeAnnotation({ target? } = {})`.
- `createAnnotation`가 만든 annotation를 지운다. 대상은 `chartNoteKinds`(`src/selectors/layers.js`)가 `annotation`로
  분류하는 layer뿐이다(reference line/band는 `referenceAuthoring` 또는 `statisticalReference` config를 가진 rule/rect,
  statistical reference는 `statisticalReference` config, annotation은 상수 text datum을 가진 text mark 또는 screen anchor).
  선택은 `resolveEligibleLayer`의 explicit/current/unique 규칙을 따르고, 실제 제거는 `removeMark({ target })`가 소유한다
  (owned data, legend, scale consumer 정리가 같다).
- 그 종류가 없으면 `missing-resource`이고 author가 쓴 요청이면 program을 그대로 돌려준다. 다른 종류의 mark를 target하면
  `{ reason: "mark-type" }`이며 역시 그대로 돌려준다. 여러 개 중 current가 아니면 `ambiguous-resource`와 `candidates`.

### Formal values — `removeAnnotation`

- Implemented: `removeAnnotation(options?: { target?: UserId })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeAnnotation`

- ✅ Covered: untargeted/targeted removal, absent kind no-op, other-kind target no-op, removeMark effects.
- Evidence: `test/unit/actions/marks/note-removers.test.js`.

## `createLineMark`

- Signature: `createLineMark({ blend?, clip?, missing?, id?, data?, stroke?, strokeWidth?, opacity?, curve?, tension?, closed?, lineCap?, lineJoin?, miterLimit? } = {})`
- `missing`: `"error" | "break"`, 기본은 기존 `error`이며 생략 시 semantic 상태를 추가하지 않는다.
  명시 값은 `layer.mark.missing`에 저장한다. `break`는 직접 Cartesian quantitative/temporal x/y에만
  적용하며 aggregate/bin/categorical/Polar/Parallel은 거부한다. null/absent만 경계이고 다른 잘못된
  값은 계속 오류다. 각 차원에는 하나 이상의 유효 값이 필요하며 domain은 반대 좌표의 결측과 무관하다.
  기존 위치/pathOrder로 정렬한 뒤 유효한 연속 구간을 독립 path item으로 그린다. 정렬 좌표가
  결측이면 원본 순서상 경계 양쪽을 각각 정렬한다. 구간마다 curve/tension을 다시 시작하며
  singleton은 M 하나, 빈 구간은 path 없음이다. 각 item의 sourceIndices는 실제 유효 행만
  소유한다. raw rows는 유지한다. 선택/강조/접근성은 이 구간의 실제 vertex를 사용한다.
  Concrete one-subpath 규칙과 각 path 30,000명령 한도는 그대로다.
  Evidence: `test/unit/actions/marks/line-missing.test.js`.
- `id`, `data`: `createPointMark`와 같은 ID/data 계약이다.
- `strokeWidth`: Implemented, non-negative finite number이며 concrete default는 `2`다. 명시한 값은
  mark materialization config에 저장되어 path 재생성 후에도 유지된다.
- `curve`: Implemented. `linear | step | step-before | step-after | basis | cardinal | monotone | monotone-steffen | natural`이며
  기본값은 `linear`다. Monotone은 materialized x가 strictly increasing 또는 decreasing일 때 동작하며
  duplicate/non-monotonic x는 거부한다. Curve는 graphical materialization config이고 semantic field/scale/group을 바꾸지 않는다.
- `tension`: cardinal 전용 finite `[0,1]`, 생략 기본 0이다. Tangent에 `1-tension`을 곱한다. Endpoint는 기존 duplicate-neighbor 규칙, 2점은 linear fallback을 유지한다. 다른 curve로 편집하면 이전 tension을 제거하며 동시에 explicit tension을 지정하면 거부한다. Create/edit, facade forwarding, resize/grouping과 저장/복원에 유지한다.
- Resource bound: line path 또는 완성된 area path가 30,000개를 초과하는 concrete command로
  확장되면 command 배열을 만들기 전에 deterministic `RangeError`로 거부한다.
- `stroke`: Implemented non-empty constant color. Field-driven color encoding이 있으면 `editLineMark({ stroke })`가 그것을 대체한다(LIFECYCLE.md의 Later statements decide).
- `opacity`: Implemented `[0, 1]` constant appearance이며 default concrete value는 `1`이다.
- `closed`: Implemented boolean, 기본값은 `false`다. Polar line에서만 사용할 수 있으며 `true`이면
  각 series의 마지막 명령에 정확히 하나의 `Z`를 추가한다. 첫 data point를 복제하지 않는다.
- Polar line은 theta/radius position을 사용하며 현재 `curve: "linear"`만 허용한다. 두 position
  encoding은 호출 순서와 무관하고, 하나만 존재하는 동안에는 semantic assignment를 보존하되 path를 만들지 않는다.
- Direct Cartesian quantitative x/y line도 호출 순서와 무관하다. 첫 position action은 semantic과 scale을
  보존하되 path를 만들지 않고, 두 번째 action이 compatible pair를 완성하면 같은 final line을 materialize한다.
  Aggregate y line은 categorical/temporal 또는 quantitative x와 결합한다. Unbinned quantitative x는
  실제 관측값별로 집계하고 숫자 순서로 연결하며, bin을 명시하면 interval midpoint별로 집계한다.
  Categorical x는 raw quantitative y도 지원하며 point/band 중심을 공유한다. Category domain 순서가
  vertex 순서를 결정하고 중복 범주는 source 순서를 유지한다. Explicit pathOrder가 있으면 그 순서가 우선한다.
  미관측 범주는 채우지 않고 관측된 이웃을 연결하며 raw missing 값은 오류다.
  Evidence: `test/unit/actions/encodings/categorical-lines.test.js`.
- 행 단위 Cartesian Line의 categorical color는 explicit nonempty ordinal domain과 `unknown`을 지정하여
  absent/null/out-of-domain color paint를 처리할 수 있다. Raw rows/keys와 vertex는 유지하고 absent/null 및 다른 raw
  category의 inferred series를 합치지 않는다. Explicit group과 한 series 안의 color uniqueness는 strict하다.
  Aggregate/bin/parallel/polar 및 다른 appearance channel의 fallback 범위는 확대하지 않는다.
  Evidence: `test/unit/actions/encodings/categorical-line-unknown.test.js`.
- 한 점뿐인 line series는 위치/domain/범례 identity를 보존하고 단일 M command로 materialize한다.
  선분이나 가짜 관측값을 만들지 않는다. Series를 어떻게 나누었든(direct, pathOrder, aggregate, Polar) 같으며,
  모든 series가 한 점이어도(범주 field로 색을 나눈 line) 거부하지 않는다.
  Evidence: `test/unit/actions/marks/path-single-point-series.test.js`.
- Creation-time `stroke`/`opacity`는 wrapped `editLineMark`로 적용해 direct edit과 같은 validation/config를 사용한다.
- Effect: semantic `line` layer와 길이 0의 path collection을 만든다. x/y encoding이 완성되기
  전에는 path가 없다.
- Layered aggregate inference: compatible current/unique source가 line과 같은 field, scale, coordinate와
  aggregate grain을 가지면 `aggregate`까지 저장하고 즉시 materialize한다. Temporal aggregate bar의 center
  mapping을 공유할 수 있지만 bar-only `stack`, bin과 offset은 상속하지 않는다.
- Coverage: `test/unit/actions/marks/create-line-mark.test.js`가 default/explicit data,
  empty dataset, invalid width와 conflicts를 검증한다.

Horizontal Cartesian lines transpose the same series derivation when X is quantitative and Y nominal/ordinal, or when X has an explicit aggregate and Y is quantitative/temporal. Exact numeric positions retain their observed values and numeric order. Category-domain order, series grouping, appearance, selection and visible endpoint overlays remain native. Path-order overrides reject aggregate lines on either axis. Evidence: `test/unit/actions/composition/audit-composition-regressions.test.js`, `test/unit/actions/encodings/line-series-encodings.test.js`.

### Formal values — `createLineMark`

- Implemented: `createLineMark({ blend?: BlendMode; clip?: boolean; missing?: "error" | "break"; id?: UserId; data?: UserId; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; opacity?: UnitInterval; curve?: CurveInterpolation; tension?: UnitInterval; closed?: boolean; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite } = {})`
- Planned (NOT IMPLEMENTED): —
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createLineMark`

- `id`, `data`
  - ✅ Covered: omission→`"line"`, current/explicit/empty dataset, second unnamed ambiguity, invalid IDs와 conflicts.
- `strokeWidth`
  - ✅ Covered: omission→`2`, zero, positive representative, negative/non-finite rejection.
- `curve`
  - ✅ Covered: 전체 8-value vocabulary, omission→linear, exact straight/step/cubic commands, short smooth-series fallback와 invalid rejection.
  - ✅ Covered: create-time config persistence, Canvas/scale/group rematerialization과 approved step primitive/public pair.
- `stroke`, `opacity`
  - ✅ Covered: representative creation, invalid values, constant stroke replacing a color encoding and grouping rematerialization persistence.
- `closed`
  - ✅ Covered: omission→false, Polar open/closed paths, one `Z` per series, edit convergence, Cartesian rejection,
    non-linear Polar rejection, reverse scales, resize, grouping, filtering and highlighting rematerialization.
- Evidence: `test/unit/actions/marks/create-line-mark.test.js`, `test/unit/grammar/curve-commands.test.js`,
  `test/unit/actions/marks/layered-mark-inference.test.js`,
  `test/contracts/line-position-order.test.js`,
  `test/charts/cars-line-chart/variants/capabilities.test.js`, and
  `test/charts/cars-temporal-bar-line/public.test.js`.

## `editLineMark`

- Signature: `editLineMark({ blend?, clip?, missing?, target?, stroke?, strokeWidth?, opacity?, curve?, tension?, closed?, lineCap?, lineJoin?, miterLimit? })`.
- `missing`은 위 생성 계약과 같은 semantic 정책이며 complete line을 재구체화한다. 결측 자료에서
  `error`로 변경하면 strict validation으로 거부하며 이전 immutable program을 유지한다.
- `target`: existing line mark. Current compatible mark 또는 유일한 line mark로 infer하며 ambiguity는 explicit target을 요구한다.
- `strokeWidth`: non-negative finite number. Active field width와 scalar edit는 충돌한다. Constant mode에서
  전달되면 stored line config와 every concrete series path를 갱신한다. `opacity`도 active field와 scalar edit가
  충돌한다. 명시적 mode replacement는 encodeStrokeWidth/encodeOpacity({ value })를 사용한다.
- `curve`: shared `CurveInterpolation`. Field, grouping, coordinates와 scale semantics를 유지한 채 commands를 다시 만든다.
- `stroke`: non-empty constant color다. Field-driven color encoding이 있으면 나중에 말한 constant가 그 encoding과 legend를
  대체하고, color field로만 나뉘던 series는 `group`으로 유지된다(LIFECYCLE.md의 Later statements decide). `opacity`는 `[0, 1]`이다.
- `closed`: Polar line의 open/closed path를 전환하는 boolean이다. Cartesian line에는 적용할 수 없다.
- 최소 한 변경값이 필요하다. 저자가 쓴 빈 요청은 chart를 그대로 반환한다(LIFECYCLE.md). 아직 x/y encoding이 완성되지 않은 line은 config만 저장하고, complete line은 wrapped
  `rematerializeLineMark`를 호출한다.

### Formal values — `editLineMark`

- Implemented: `editLineMark({ blend?: BlendMode; clip?: boolean; missing?: "error" | "break"; target?: UserId; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; opacity?: UnitInterval; curve?: CurveInterpolation; tension?: UnitInterval; closed?: boolean; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite })`.
- Planned (NOT IMPLEMENTED): —
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editLineMark`

- ✅ Covered: explicit/current/unique target, stroke width zero/positive와 전체 curve vocabulary.
- ✅ Covered: empty edit(unchanged), unknown option/target, ambiguity, invalid width/curve와 earlier-program immutability.
- ✅ Covered: Canvas resize, group rematerialization, deterministic nested trace and approved monotone primitive/public pair.
- ✅ Covered: constant stroke/opacity validation, create/edit convergence, color-encoding replacement and rematerialization persistence.
- ✅ Covered: open/closed Polar edit, exactly one closing command, invalid Cartesian/non-linear combinations and atomic failure.
- Evidence: `test/unit/actions/marks/edit-line-mark.test.js` and
  `test/charts/cars-line-chart/variants/capabilities.test.js`.

## `createBarMark`

- Signature: `createBarMark({ blend?, clip?, id?, data?, orientation?, fill?, outline?, opacity?, stroke?, strokeWidth?, cornerRadius?, cornerRadiusTopLeft?, cornerRadiusTopRight?, cornerRadiusBottomRight?, cornerRadiusBottomLeft?, lineCap?, lineJoin?, miterLimit? } = {})`
- `id`, `data`: 첫 unnamed bar의 deterministic `"bar"` 또는 explicit 새 ID와 optional existing/current data다.
- Effect: semantic `bar` layer와 길이 0의 rect collection을 만든다. 관련 x/y/grouping semantics가
  완성될 때 rect가 materialize된다.
- `fill`, `opacity`, `stroke`, `strokeWidth`: Implemented creation-time appearance shorthand. Wrapped
  `editBarMark`와 동일한 validation/config persistence를 사용한다. `stroke: false`는 outline과 width를 끈다.
- Coverage: `test/unit/actions/marks/create-bar-mark.test.js`가 inference, empty data,
  invalid options와 conflicts를 검증한다.

### Formal values — `createBarMark`

- Implemented: `createBarMark({ blend?: BlendMode; clip?: boolean; id?: UserId; data?: UserId; orientation?: "vertical" | "horizontal"; fill?: FillPaint; outline?: MarkOutline | false; opacity?: UnitInterval; stroke?: NonEmptyString | false; strokeWidth?: NonNegativeFinite; cornerRadius?: NonNegativeFinite; cornerRadiusTopLeft?: NonNegativeFinite; cornerRadiusTopRight?: NonNegativeFinite; cornerRadiusBottomRight?: NonNegativeFinite; cornerRadiusBottomLeft?: NonNegativeFinite; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite } = {})`
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createBarMark`

- `id`, `data`
  - ✅ Covered: omission→`"bar"`, current/explicit/empty dataset, second unnamed ambiguity, invalid options와 conflicts.
- `fill`, `opacity`, `stroke`, `strokeWidth`
  - ✅ Covered: representative combined creation, validation reuse, config persistence and grouped-bar rematerialization.
  - ✅ Covered: false outline opt-out, create/edit convergence, facade forwarding, strict declaration positive/negative
    and existing Rect comparison in `test/unit/actions/marks/filled-mark-stroke.test.js` and `scripts/package-consumer.js`.
- `orientation:"vertical"|"horizontal"`은 raw numeric-center bar의 의미 방향이다. 두 위치는 quantitative이며
  bin/aggregate/stack/weight는 거부한다. 생략한 기존 category/histogram 방향 추론은 유지한다.
  group/stack/width는 계속 encoding action이 소유한다. Evidence: `numeric-bar-centers.test.js`.
- Evidence: `test/unit/actions/marks/create-bar-mark.test.js` 및 `test/unit/actions/marks/bar-gradient-fill.test.js`.

## `editBarMark`

- Signature: `editBarMark({ clip?, target?, blend?, fill?, outline?, opacity?, stroke?, strokeWidth?, cornerRadius?, cornerRadiusTopLeft?, cornerRadiusTopRight?, cornerRadiusBottomRight?, cornerRadiusBottomLeft?, lineCap?, lineJoin?, miterLimit? })`.
- `target`: current compatible bar, unique bar, or explicit existing bar ID.
- `fill`: 아래 shared `FillPaint` 계약이다. 모든 구조화된 paint를 shared validator로 정규화한다. Field-driven color encoding이 있으면 나중에 말한 fill이 그 encoding과 legend를 대체한다(LIFECYCLE.md의 Later statements decide).
- `opacity`: unit interval. `stroke`: non-empty color or `false`; false는 concrete transparent zero-width outline로
  materialize한다. `strokeWidth`는 non-negative finite이며 removed stroke에 단독 적용할 수 없다.
- `blend`: 생략은 보존, `"multiply"`, `"screen"`, `"difference"`는 final bar item 하나의 fill+outline을 합친 source에
  선택한 sRGB 합성식을 한 번 적용하고 `"normal"`은 source-over로 복구한다. Semantic
  `layer[id].mark.blend`가 선택한 non-normal mode를 한 번 소유하며 normal은 key를 제거한다.
  Creation/facade 및 다른 mark family에는 공개하지 않는다. concrete rect/path item의
  optional `blend`를 명시적으로 물질화하고 parent collection은 상속하지 않는다.
- Effect: appearance config와 선택적인 blend semantic intent를 immutable하게 갱신하고 complete histogram/aggregate/grouped/ranged bar를
  `rematerializeBarMark`로 다시 만든다. Data, encoding, scale, bin, group과 stack semantics는 바꾸지 않는다.

### Formal values — `editBarMark`

- Implemented: `editBarMark({ clip?: boolean; target?: UserId; blend?: "normal" | "multiply" | "screen" | "difference"; fill?: FillPaint; outline?: MarkOutline | false; opacity?: UnitInterval; stroke?: NonEmptyString | false; strokeWidth?: NonNegativeFinite; cornerRadius?: NonNegativeFinite; cornerRadiusTopLeft?: NonNegativeFinite; cornerRadiusTopRight?: NonNegativeFinite; cornerRadiusBottomRight?: NonNegativeFinite; cornerRadiusBottomLeft?: NonNegativeFinite; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite })`.
- Planned (NOT IMPLEMENTED): —
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editBarMark`

- ✅ Covered: inferred/explicit target, fill, opacity, stroke, width, outline removal/restoration, combined edits.
- ✅ Covered: fill replacing a color encoding, empty edit unchanged, unknown/invalid options, missing target and immutable failure.
- ✅ Covered: uncolored/color histogram, Canvas rematerialization and compatibility with selected bar overrides.
- Evidence: `test/unit/actions/marks/edit-bar-mark.test.js` and
  `test/charts/mark-selection-bars/public.test.js`.
- Evidence: `test/unit/actions/marks/create-bar-mark.test.js` 및 `test/unit/actions/marks/bar-gradient-fill.test.js`.

- ✅ Covered: create/edit/facade gradient fill, immutable caller input, malformed paint rejection, rounded paths and Canvas/scale rematerialization in `test/unit/actions/marks/bar-gradient-fill.test.js`.

- Evidence: `test/contracts/bar-blend.test.js`, `test/browser/bar-blend.browser.js` 및
  `test/charts/bar-compositing/pdf.render.js`가 독립 수식·실제 DOM/Offscreen/PNG/PDF·
  primitive 전체 RGBA·reset/불변성/재계산/저장을 검증한다. PDF의 opt-in source만
  raster이며 반투명 RGB의 native 양자화1단계만 허용한다. 불투명/alpha는 exact다.

## `createAreaMark`

- Signature: `createAreaMark({ blend?, clip?, id?, data?, fill?, outline?, opacity?, stroke?, strokeWidth?, curve?, missing?, lineCap?, lineJoin?, miterLimit? } = {})`
- `id`, `data`: 첫 unnamed area의 deterministic `"area"` 또는 explicit 새 ID와 optional existing/current dataset이다.
- `fill`: Implemented, 아래 shared `FillPaint`의 solid, linear/radial gradient 또는 pattern. 기본값은 theme mark color `"#4c78a8"`다. 구조화된 paint는 shared grammar로 검증하고 immutable config와 concrete path에 보존한다.
- `opacity`: Implemented, `[0, 1]` finite number. 기본값은 `0.2`다.
- `stroke`, `strokeWidth`: Implemented. optional non-empty outline string과 non-negative finite width다.
  Stroke가 있으면 width 기본값은 `1`이며 stroke 없이 width만 지정할 수 없다.
- `curve`: Implemented shared 8-value `CurveInterpolation`; default는 `"linear"`다. Lower/upper
  boundaries를 독립적으로 interpolate한 뒤 connector와 `Z`로 닫는다.
- Effect: semantic `area` layer와 빈 path collection을 만들고 fill/opacity는 graphical config에
  저장한다. ranged y 또는 density encoding이 완성되면 closed path를 만든다.
- Coverage: density/regression chart와 area materialization tests가 default와 representative
  appearance를 검증한다. fill vocabulary와 opacity 양 끝값의 direct action coverage는 부분적이다.

### Formal values — `createAreaMark`

- Implemented: `createAreaMark({ blend?: BlendMode; clip?: boolean; id?: UserId; data?: UserId; fill?: FillPaint; outline?: MarkOutline | false; opacity?: UnitInterval; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; curve?: CurveInterpolation; missing?: "error" | "break"; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite } = {})`
- Planned (NOT IMPLEMENTED): —
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createAreaMark`

- `id`, `data`
  - ✅ Covered: omission→`"area"`, current/explicit derived dataset, second unnamed ambiguity와 invalid resources.
- `fill`
  - ✅ Covered: omission/theme default, explicit solid/structured paint, malformed gradient rejection; 이전 string 결과는 유지한다.
- `opacity`
  - ✅ Covered: default `0.2`, representative values, exact 0/1 endpoints and out-of-range rejection.
- `stroke`, `strokeWidth`
  - ✅ Covered: omission/no outline, string with default/explicit/zero width, width-without-stroke rejection,
    edit replacement/removal and Canvas rematerialization persistence.
- `curve`
  - ✅ Covered: all 8 values, linear exact commands, cubic commands, horizontal independent-axis orientation,
    invalid token rejection, edit/rematerialization and immutability.
- Evidence: `test/unit/actions/marks/create-area-mark.test.js`, area materialization,
  `test/unit/actions/marks/edit-area-mark.test.js`, density and regression chart tests.

- `missing`: Implemented `"error"|"break"`, 기본 error. Semantic mark.missing에만 저장한다. Break는 raw Area 측정 endpoint의 null/undefined에서 2점 이상 segment로 나누며 density/horizon 재해석을 거부한다.
  한 점뿐인 series(또는 segment)는 고립 표본으로 path를 만들지 않고 domain에만 기여한다. 모든 series가 한 점이어도 빈 path collection이다.
- 명시적 break 뒤 인접한 유효 sample이 없으면 유한한 원래 좌표 domain을 유지하는 빈 path collection이다.
  Sparse grouped Area는 `createCompleteData`로 먼저 정렬한다. count/sum의 명시적 zero fill과 mean의 null gap은 구분한다.
- Evidence: test/unit/actions/encodings/area-endpoints.test.js.

## `editAreaMark`

- Signature: `editAreaMark({ blend?, clip?, target?, fill?, outline?, opacity?, stroke?, strokeWidth?, curve?, missing?, lineCap?, lineJoin?, miterLimit? })`.
- A constant opacity said after an active field opacity encoding replaces that field assignment, as `encodeOpacity({ value })` does. A field opacity is one value per existing Area series, using the same public encoding and legend lifecycle as Line opacity.
- `target`: existing area mark. Current compatible mark 또는 유일한 area mark를 infer하고 ambiguity는
  explicit target을 요구한다.
- `fill`, `opacity`: constant graphical appearance다. Field-driven color encoding이 있으면 나중에 말한 fill이 그 encoding과
  legend를 대체하고(color field로만 나뉘던 series는 `group`으로 유지) opacity는 독립적으로 수정할 수 있다.
- Structured fill은 각 concrete path bounds를 기준으로 적용된다. 기존 color encoding은 fallback fill보다 우선하며 color encoding 제거 시 persisted gradient가 복원된다. Color encoding 위에 말한 fill edit는 그 encoding을 대체한다.
- `configureAreaStrokeFromFill`은 gradient fallback과 함께 사용할 수 없다. Gradient와 solid stroke를 한 edit에 지정하여 기존 fill-owned outline을 교체하는 것은 허용한다.
- `stroke`: non-empty string은 outline을 생성/교체하고 `false`는 outline과 stored width를 제거한다.
- `strokeWidth`: non-negative finite number. Width-only edit은 active outline을 요구한다.
- `curve`: shared 8-value interpolation. Complete area는 즉시 concrete commands를 다시 만든다.
- `missing`: createAreaMark와 같은 semantic 정책을 재할당한다. 실패는 이전 program을 보존한다.
- Effect: private mark config 또는 missing semantic 정책을 immutable하게 갱신하고 complete mark는 wrapped `rematerializeAreaMark`를
  호출한다. Data와 coordinates는 바꾸지 않으며 missing 변경은 scales와 closed paths를 다시 계산한다.

### Formal values — `editAreaMark`

- Implemented: `editAreaMark({ blend?: BlendMode; clip?: boolean; target?: UserId; fill?: FillPaint; outline?: MarkOutline | false; opacity?: UnitInterval; stroke?: NonEmptyString | false; strokeWidth?: NonNegativeFinite; curve?: CurveInterpolation; missing?: "error" | "break"; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite })`.
- Planned (NOT IMPLEMENTED): —
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editAreaMark`

- ✅ Covered: inferred/explicit target, fill/opacity, outline create/replace/width/remove와 incomplete config.
- ✅ Covered: empty edit unchanged, unknown/ambiguous target, invalid appearance, fill replacing an encoded fill, atomic failure and
  earlier-program immutability.
- ✅ Covered: approved density primitive/public pair and fill → stroke Canvas order.
- ✅ Covered: every curve token, invalid curve failure, earlier-program immutability and concrete closed commands.
- Evidence: `test/unit/actions/marks/edit-area-mark.test.js` and
  `test/charts/cars-density-area/variants/primitive.test.js`.

## `createArcMark`

- Signature: `createArcMark({ blend?, id?, data?, innerRadius?, padAngle?, fill?, outline?, opacity?, stroke?, strokeWidth?, lineCap?, lineJoin?, miterLimit? } = {})`.
- The first inferred ID is `"arc"`; data follows the shared current/explicit dataset contract.
- `innerRadius` is a ratio in `[0, 1)` of the available Polar radius, or `{ unit: "px", value }` with a non-negative finite value smaller than the resolved outer radius. Pixel values stay fixed on resize. `padAngle` is a non-negative degree value.
- Default appearance is theme fill, opacity `1`, white stroke, and stroke width `1`.
- Effect: creates semantic mark type `arc` and an empty path collection. Direct quantitative theta, categorical count,
  or categorical weighted-sum theta completes a proportional pie/donut; categorical theta plus quantitative radius
  completes equal-band radial sectors. Proportional sectors can also encode independent outer radii;
  their angular partition and source membership remain unchanged. Concrete output contains only closed `M/L/C/Z` commands and appearance
  properties.
- Equal-band radial sectors with multiple rows in one theta band use stable larger-first overlay order. A mapped outer radius equal to the inner
  baseline is omitted. Automatic radius range starts at the resolved inner radius (ratio times available radius, or fixed pixels). Shared ranges require one resolved inner baseline; explicit measured ranges must agree with an explicitly requested inner radius.

### Formal values — `createArcMark`

- Implemented: `createArcMark({ blend?: BlendMode; id?: UserId; data?: UserId; innerRadius?: ArcInnerRadius; padAngle?: NonNegativeFinite; fill?: FillPaint; outline?: MarkOutline | false; opacity?: UnitInterval; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite } = {})`, where numeric values satisfy `0 <= innerRadius < 1` and pixel requests use `{ unit: "px", value: NonNegativeFinite }`.
- Proposed (NOT IMPLEMENTED): explicit secondary theta/radius endpoints.

### Value coverage — `createArcMark`

- ✅ Covered: inferred/explicit ID and data, empty initial path collection, duplicate role ambiguity and immutable trace.
- ✅ Covered: direct quantitative and count donuts, categorical radial sectors, larger-first overlay, zero-radius
  omission and encoding order.
- ✅ Covered: representative inner radius, pad, fill/opacity/stroke/width defaults and invalid geometry.
- Evidence: `test/unit/actions/marks/create-arc-mark.test.js`, `test/unit/actions/marks/arc-mark.test.js`, and
  `test/unit/grammar/arcs.test.js`.

## `editArcMark`

- Signature: `editArcMark({ blend?, target?, innerRadius?, padAngle?, fill?, outline?, opacity?, stroke?, strokeWidth?, lineCap?, lineJoin?, miterLimit? })`.
- Target inference follows other focused mark editors. At least one edited property is required.
- Complete arcs rematerialize immediately; incomplete arcs retain the configuration until their encodings complete.
- Constant fill cannot replace a field-driven color encoding. Geometry edits re-resolve automatic radial ranges.
- Edit-time `stroke: false` disables the concrete outline and removes stored width. It rejects simultaneous
  `strokeWidth`; a later non-empty stroke restores arc default width `1`.

### Formal values — `editArcMark`

- Implemented: `editArcMark({ blend?: BlendMode; target?: UserId; innerRadius?: ArcInnerRadius; padAngle?: NonNegativeFinite; fill?: FillPaint; outline?: MarkOutline | false; opacity?: UnitInterval; stroke?: NonEmptyString | false; strokeWidth?: NonNegativeFinite; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite })`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editArcMark`

- ✅ Covered: inferred target, geometry/appearance persistence, Canvas and scale rematerialization, fill replacing a
  color encoding, invalid values and earlier-program immutability.
- ✅ Covered: outline disable, disabled-width rejection and default-width restoration after Canvas rematerialization.
- Evidence: `test/unit/actions/marks/arc-mark.test.js`.

## `createRuleMark`

- Signature: `createRuleMark({ blend?, clip?, id?, data?, stroke?, strokeWidth?, strokeDash?, opacity?, lineCap?, lineJoin?, miterLimit? } = {})`.
- `id`: 첫 unnamed rule은 deterministic `"rule"`을 사용한다. 동일 type의 두 번째 rule은 explicit ID가
  필요하며 numbered public ID를 만들지 않는다.
- `data`: existing dataset ID. 생략하면 current dataset을 사용하며 안전한 current source가 없으면 오류다.
- Effect: semantic `rule` layer와 길이 0의 backend-neutral `line` collection을 만든다. Position은
  `encodeX/Y/X2/Y2`가 소유한다. 생성 style은 모든 옵션을 먼저 검증한 뒤 요청된 순서대로
  `encodeStroke`, `encodeStrokeWidth`, `encodeStrokeDash`, `encodeOpacity` wrapped child에 위임한다.
- Layered position provenance: omitted `data`로 compatible layer의 position을 상속하면 source와 inherited
  channel을 internal mark config에 기록한다. 이후 datum x 또는 y를 작성할 때 반대 primary channel만
  inherited이고 secondary endpoint가 없으면 그 inherited branch를 제거해 full-span rule을 만든다.
  Field endpoint는 orthogonal inherited channel을 보존해 interval을 구성하며, explicit `data`로 만든 rule은
  이 provenance 기반 정리를 적용하지 않는다.
- Lifecycle: immutable resource editing. Scalar style은 `editRuleMark`, field appearance와 endpoint는
  corresponding encoding action으로 편집한다. 위치가 불완전하면 style을 저장하고 빈 collection을 유지한다.

### Formal values — `createRuleMark`

- Implemented: `createRuleMark({ blend?: BlendMode; clip?: boolean; id?: UserId; data?: UserId; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; strokeDash?: DashStyle | DashPattern; opacity?: UnitInterval; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite } = {})`.
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createRuleMark`

- ✅ Covered: omitted ID→`"rule"`, current/explicit data, empty data, explicit multiple roles, second unnamed
  ambiguity, invalid ID/data/options와 graphic/layer conflict.
- ✅ Covered: empty line collection, default appearance config, immutable earlier program과 wrapped trace.
- Evidence: `test/unit/actions/marks/create-rule-mark.test.js`,
  `test/contracts/rule-inherited-datum-span.test.js`, and `test/charts/cars-error-bar/primitive.test.js`.

## `editRuleMark`

- Signature: `editRuleMark({ blend?, clip?, target?, stroke?, strokeWidth?, strokeDash?, opacity?, lineCap?, lineJoin?, miterLimit? })`.
- Target resolution is explicit Rule → current Rule → unique Rule. Missing, non-Rule and ambiguous targets fail.
- At least one style is required. Full closed-option and value validation happens before the first child action.
- Requested children run in stroke → strokeWidth → strokeDash → opacity order and reuse their encoding owners.
  A scalar said after an active field appearance replaces that binding, as the encoder called with `{ value }` does.
- Width accepts zero; opacity is in `[0,1]`; stroke is a non-empty color string; dash uses shared names/patterns.
- Endpoint, data, cap, and statistical ownership remain unchanged. ErrorBar appearance uses `editErrorBar`.
- Complete rules rematerialize immediately; incomplete rules retain appearance until completion. Canvas changes,
  legends and stored highlights replay through the same lower owners.

### Formal values — `editRuleMark`

- Implemented: `editRuleMark({ blend?: BlendMode; clip?: boolean; target?: UserId; stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; strokeDash?: DashStyle | DashPattern; opacity?: UnitInterval; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite })`.
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editRuleMark`

- ✅ Covered: creation/editor/lower-chain exact graphic, draw-order and Canvas call parity; child order, pending
  style, full preflight, scalar over field replacement, target inference, invalid values, resize and immutable failure.
- Evidence: `test/unit/actions/marks/rule-style-authoring.test.js`.

## `createRectMark`

- Signature: `createRectMark({ blend?, clip?, id?, data?, fill?, outline?, opacity?, stroke?, strokeWidth?, cornerRadius?, cornerRadiusTopLeft?, cornerRadiusTopRight?, cornerRadiusBottomRight?, cornerRadiusBottomLeft?, lineCap?, lineJoin?, miterLimit? } = {})`.
- The first omitted ID resolves to `"rect"`. Data is explicit or inferred from the current dataset; a newly layered
  rect may inherit one unique compatible Cartesian source's data, coordinate, and position encodings.
- Rect is a distinct semantic mark. It materializes two discrete band positions (`x` and `y`), two complete
  continuous endpoint pairs (`x`/`x2` and `y`/`y2`), or one continuous/temporal endpoint pair with the other axis absent.
  A sole x/x2 pair spans the plot height; a sole y/y2 pair spans the plot width. A partly specified orthogonal pair is incomplete. It never receives bar aggregation, baseline, stacking, or width
  semantics implicitly. Incomplete position intent remains an empty concrete rect collection.
- Discrete mode creates one full-band cell for every complete observed row. Ranged mode maps both endpoint pairs and
  normalizes them into positive concrete bounds. Missing values omit only their own cell and do not extend automatic
  scale domains. Continuous or categorical `encodeColor` owns field-driven fill.
- Rect positions accept exactly one field or datum. Numeric primary datum infers quantitative, other supported scalars
  nominal; temporal is explicit. Secondary fieldType defaults to the primary type and must match. Constant-only positions
  yield one final Rect regardless of dataset length; any position/color field restores row grain and constant broadcast.
  Missing mixed rows do not contribute constants to automatic domains. Empty field data needs an explicit domain or another
  consumer. Constant-only selection membership is the whole dataset, with common fields only, like constant Rules.
- Full plot spans use current plot bounds and replay after margin/Canvas and scale edits. Text attaches to final centers;
  selections/highlights share the same Rect row resolution. Temporal selection channels use normalized epoch milliseconds
  for both fields and constants, while raw fields preserve the original strings/units. Zero extents are omitted.
- Defaults are theme mark fill, opacity `1`, white stroke, and stroke width `1`. Explicit creation styles delegate to
  `editRectMark` and are preserved through scale, Canvas, data, selection, and highlight rematerialization.

### Formal values — `createRectMark`

- Implemented: `createRectMark({ blend?: BlendMode; clip?: boolean; id?: UserId; data?: UserId; fill?: FillPaint; outline?: MarkOutline | false; opacity?: UnitInterval; stroke?: NonEmptyString | false; strokeWidth?: NonNegativeFinite; cornerRadius?: NonNegativeFinite; cornerRadiusTopLeft?: NonNegativeFinite; cornerRadiusTopRight?: NonNegativeFinite; cornerRadiusBottomRight?: NonNegativeFinite; cornerRadiusBottomLeft?: NonNegativeFinite; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite } = {})`.
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): categorical cell completion and automatic missing-cell placeholders.

### Value coverage — `createRectMark`

- ✅ Covered: deterministic ID/data, discrete and ranged topology, encoding order independence, missing rows, continuous
  color, rect-source text, selection/highlight, Canvas rendering, exact approved primitive/public/PNG equivalence.
- Evidence: `test/unit/actions/marks/rect-span.test.js`, `test/contracts/rect-span.test.js`, `test/unit/actions/marks/rect-mark.test.js` and
  `test/charts/gapminder-life-expectancy-heatmap/`.

## `editRectMark`

- Field opacity/width가 활성화된 경우 scalar edit는 거부한다. `encodeOpacity({ value })` 또는 `encodeStrokeWidth({ value })`로 명시적으로 교체한다.

- Signature: `editRectMark({ blend?, clip?, target?, fill?, outline?, opacity?, stroke?, strokeWidth?, cornerRadius?, cornerRadiusTopLeft?, cornerRadiusTopRight?, cornerRadiusBottomRight?, cornerRadiusBottomLeft?, lineCap?, lineJoin?, miterLimit? })`.
- At least one property is required. Omitted target resolves only one eligible rect. Omitted properties preserve the
  immutable mark configuration; `stroke: false` disables the stroke and rejects a simultaneous width.
- Constant fill and `encodeColor` are mutually exclusive. Complete cells rematerialize immediately; incomplete rects
  retain the validated style until their position topology becomes complete.

### Formal values — `editRectMark`

- Implemented: `editRectMark({ blend?: BlendMode; clip?: boolean; target?: UserId; fill?: FillPaint; outline?: MarkOutline | false; opacity?: UnitInterval; stroke?: NonEmptyString | false; strokeWidth?: NonNegativeFinite; cornerRadius?: NonNegativeFinite; cornerRadiusTopLeft?: NonNegativeFinite; cornerRadiusTopRight?: NonNegativeFinite; cornerRadiusBottomRight?: NonNegativeFinite; cornerRadiusBottomLeft?: NonNegativeFinite; lineCap?: LineCap; lineJoin?: LineJoin; miterLimit?: PositiveFinite })`.
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editRectMark`

- ✅ Covered: inferred target, appearance persistence, disabled stroke, fill replacing a color encoding, invalid values, empty edit (unchanged),
  rematerialization, and earlier-program immutability.
- Evidence: `test/unit/actions/marks/rect-mark.test.js`.

## `createStatisticalReference`

- Approved scope: the user explicitly requested one native statistical action for the unified Add statistic card.
- Signature: `createStatisticalReference({ id?, source?, axis?, population?, field?, groupBy?, statistic?, statistics?, ...style })`.
- `source`를 생략하면 다른 action처럼 현재 mark(`context.currentMark`)이고, 없으면 `code: "missing-resource"`, `optionPath: "source"`,
  `candidates`(layer id)로 거부한다. `axis`를 생략하면 source가 quantitative position을 하나만 가질 때 그 축이고, 둘이거나 없으면
  `reason: "role-missing"`, `optionPath: "axis"`, `candidates: ["x", "y"]`로 거부한다. 같은 규칙이 `createReferenceLine`/
  `createReferenceBand`의 statistical branch에 적용된다(`normalizeDynamicReference`, `src/actions/marks/references.js`).
  `statistic`은 `"mean"`처럼 operation 이름만 써도 `{ op }`와 같다.
- Full API Aggregate create-only facade. A wrapped child `createReferenceLine` or `createReferenceBand`
  owns the existing Rule/Rect semantic configuration, derived dataset, validation and materialization.
  Grouped source-color defaults additionally wrap `encodeStroke`; no new grammar.
- Omit both statistic keys for `{ op: "mean" }`. A single `statistic` uses the existing `ReferenceStatistic` vocabulary:
  mean, median, min, max, or `{ op: "quantile", p }`. An exact two-element `statistics` tuple creates a band.
  The two keys are mutually exclusive. Literal x/y/space/data/coordinate/temporalUnit options are rejected.
- Default ID is `statisticalReference` for either branch; another reference requires an explicit ID. The line defaults
  to stroke `#222222`, width `2.5`, solid dash, opacity 1. The band defaults to fill `#6b7280`, opacity `0.18`, no stroke.
  Styles follow RuleStyleOptions for lines and RectMarkOptions for bands; incompatible branch styles are rejected.
- When `stroke` is omitted and `groupBy` matches the source Color field (without a color aggregate), the line
  encodes its `group` output through the same color scale and field type, including temporal units.
  Shared palette/range edits recolor both marks. Explicit stroke wins; unmatched or ungrouped lines remain dark.
  The reference's groups contribute to that appearance domain, including bound-data groups hidden by `filterMarks`.
  Statistical values remain excluded only from positional domains.
- Central 50% is quantiles 0.25–0.75; central 95% is 0.025–0.975. These are population percentile intervals, not confidence intervals.
- `groupBy`는 하나의 source field 이름이다. 생략하면 전체 통계, 지정하면 관측 그룹마다 하나의 선/구간을 만든다.
  X/Y 양쪽과 모든 통계/중앙 구간에서 지원하며 그룹 순서는 원본 데이터의 첫 출현 순서다.
- Source, axis, population, field tracking, missing/nonfinite validation, scale-domain exclusion, data/filter/Canvas replay,
  facet-local statistics, persistence and source removal retain the native statistical reference contract below.
  Later edits use the existing Rule/Rect, encoding and scale actions; `removeMark` owns deletion and owned dataset cleanup.

### Formal values — `createStatisticalReference`

- Implemented: `createStatisticalReference(options: CreateStatisticalReferenceOptions)`; shared dynamic source/axis binding,
  exclusive optional single statistic or required exact statistic pair, and branch-specific native styles.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createStatisticalReference`

- ✅ Covered: default mean/style, all statistics and central intervals on both axes, child delegation and output parity,
  strict atomic errors, immutable input, data/encoding/filter/Canvas replay, persistence, facet/removal ownership,
  Full/Basic boundary, inspection and public TypeScript declarations.
- Evidence: `test/unit/actions/marks/statistical-reference-facade.test.js`,
  `test/contracts/statistical-reference-facade-types.test.js`.
- ✅ Covered: original-observation populations for distribution owners, duplicate/missing observations,
  grouped and facet-local means/percentiles, Box role-change order equality, singleton aggregate Line groups,
  filtered bound-group color domains, and unsupported Text visible-item rejection.
- Evidence: `test/unit/actions/marks/statistical-populations.test.js`,
  `test/oracles/observation-statistics.js`.
- ✅ Covered: summarized endpoint source/visible populations, separate Dumbbell role fields, facet-local observations,
  owner-rebuild preservation, and quantitative Horizon X with explicit folded-Y/temporal-X rejection.
- Evidence: `test/unit/actions/marks/statistical-source-owners.test.js`.

## `createReferenceLine`

- Literal signature: `createReferenceLine({ id?, x?, y?, space?, source?, data?, coordinate?, temporalUnit?, stroke?, strokeWidth?, strokeDash?, opacity? })`.
- Statistical signature: `createReferenceLine({ id?, source, axis, statistic, population?, field?, groupBy?, stroke?, strokeWidth?, strokeDash?, opacity? })`.
- Aggregate create-only. Literal branch는 정확히 한 x/y 상수로 한 Rule을 만들고 반대 축 전체 plot bounds를 잇는다.
  문자열은 field 이름이 아닌 literal datum이다. Source의 선택 축 scale/coordinate/data/fieldType/temporalUnit을
  사용한다. Data space가 기본이며 explicit source → current eligible → unique eligible Cartesian layer 순이다.
  선택 축 encoding/scale이 없는 source, source-owned Text와 polar/parallel source는 제외한다. 모호하면 명시적 source가 필요하다.
- `space: "plot"`는 finite [0,1]만 허용한다. x=0은 왼쪽, y=0은 아래쪽. 기존 data는 explicit/current/unique
  규칙을 사용하고 빈 data도 허용한다. Coordinate는 하위 Cartesian encoder의 추론을 따른다.
  `<id>-<axis>` linear scale, domain=[0,1], range=auto를 기존 createScale로 만든다. 동일 definition 재사용,
  다른 definition 충돌 규칙도 그대로 따른다. Plot space의 source/temporalUnit과 data space의 data/coordinate는 오류다.
- Data space의 temporalUnit은 source 기본값을 명시적으로 override할 수 있다. 참조 datum도 자동 도메인에
  기여한다. Source 도메인을 동결하거나 복제하지 않으며 explicit domain을 사용하면 범위를 고정할 수 있다.
- Categorical axis: 선택 축이 nominal/ordinal이면 literal 값은 그 scale의 현재 범주 중 하나여야 한다.
  범주가 아닌 값(숫자 포함)은 축에 유령 범주를 추가하지 않고, 범주 목록과 `space: "plot"` 대안을 알려 주며
  state 변경 전에 거부한다. Evidence: `test/unit/actions/charts/earlier-decisions-admit-later-edits.test.js`.
- Fixed domain: 선택 축 scale의 semantic domain이 숫자 두 개로 고정되어 있으면(저자가 `editScale({ domain })`로
  고정했거나 ECDF의 누적 비율처럼 통계가 고정한 경우) reference는 그 domain을 넓히지 않는다. 범위 밖 값은
  plot 밖에 그려지는 대신 `<op> <axis> value <v> is outside the fixed domain [a, b] of scale "<id>"`로 거부되고
  details는 `reason: "outside-domain"`, `use: "editScale"`이다.
- Bound data: literal reference는 source의 `filterMarks` wrapper가 아니라 그 아래의 unfiltered dataset에
  묶인다. 따라서 filter를 reference 앞에 걸었든 뒤에 걸었든 같은 상태가 되고, reference가 filter의
  derived dataset을 붙잡아 이후 owner 편집을 막지 않는다.
  Evidence: `test/unit/actions/marks/reference-fixed-domain.test.js`,
  `test/unit/actions/data/mark-filter-companions.test.js`.
- Statistical branch는 non-reference Cartesian source mark ID, `axis: "x"|"y"`, 하나의 `statistic`을 요구한다.
  `statistic`은 `{op:"mean"|"median"|"min"|"max"}` 또는 `{op:"quantile",p}`이고 p는 inclusive [0,1]이다.
  `field` 생략은 source의 현재 axis field 역할을 매 replay마다 추적하며, 명시한 field는 source reencode 뒤에도 유지된다.
  source axis는 quantitative field와 named scale을 가져야 한다. literal x/y/space/data/coordinate/temporalUnit과
  statistical keys를 혼합하거나 line에 `statistics`를 쓰면 원자적으로 오류다.
- `population` 기본 `boundData`는 현재 authoring dataset을 사용하되 source의 `filterMarks` 전용 wrapper만
  provenance-transparent하게 역추적한다. `visibleItems`는 `filterMarks` 이후 최종 item grain에서 scalar를 읽는다.
  selection/highlight는 두 population 모두 바꾸지 않는다. Line/Area/Parallel의 visible item scalar는 모호하므로 오류다.
  Item-selection policy가 없는 Text의 visibleItems도 사전 거부하며 boundData를 요구한다.
  missing/nonfinite/empty population은 오류다.
- Density/Violin/Raincloud cloud, ECDF, 계산된 Box summary, Gradient의 측정 축은 `boundData`에서
  해당 statistical transform의 입력 관측치와 원래 측정 field를 사용한다. 동일한 관측값의 중복도 보존하며
  KDE sample grid, box q1, 중복이 합쳐진 ECDF 출력은 원자료 모집단을 대신하지 않는다.
  결측 측정값과 transform 출력에 없는 그룹을 제외한다. 명시한 field가 원본에 있으면 그 field를 사용하며,
  출력 전용 field는 파생 dataset에 남는다. Precomputed Box는 원자료를 추정하지 않는다.
  GroupBy는 이 입력 관측치의 field도 허용한다.
- 집계된 Dot/Lollipop/Dumbbell의 boundData는 endpoint owner의 summary output을 원본 측정 field로
  역추적한다. Dumbbell start/end는 각각의 원래 field를 사용한다. VisibleItems는 집계된 endpoint 값이다.
  Horizon은 quantitative X만 원본 X 관측치에서 계산한다. 접힌 Y 좌표는 원본 측정 축이 아니므로
  통계 reference를 거부한다. Temporal X도 수치 통계 계약에 포함되지 않는다.
- Gradient source의 measure 축은 `visibleItems`에서 각 strip의 center 값을 소비한다. 원본의 다른 field로 groupBy할 때는
  boundData를 사용한다. 통계 reference는 source position domain에 기여하지 않으므로 이미 해결한
  position scale을 재사용하여 source/reference 재계산 feedback을 만들지 않는다.
- `groupBy?: string`은 원본 source field로 모집단을 나눈다. null/string/boolean/finite number를 구분하고
  원본 첫 출현 순서를 보존한다. 축이나 color에 매핑되지 않은 변수도 쓸 수 있다. VisibleItems에서는 각 최종 mark의
  group field가 scalar여야 하며 섞여 있으면 오류다. BoundData는 원본 그룹으로 나눈 뒤 기존 axis-value grain을 따른다.
  Aggregate Line의 그룹별 계산은 singleton partition도 집계하며 원본 line의 path topology는 바꾸지 않는다.
  빈/잘못된 field와 누락된 key는 원자적으로 거부한다. 그룹의 null은 유효한 key이며 누락된 key와 구분한다.
- Statistical value는 `${id}-statistical-reference-data`라는 owned dataset의 `value` field로 materialize된다.
  기본은 one-row, groupBy를 지정하면 그룹마다 한 행이고 실제 key는 충돌 없는 별도 `group` field에 남는다.
  requested recipe는 `markConfigs[id].statisticalReference`에 source/axis/population/field mode/groupBy/statistics/dataId로 남는다.
  이 datum은 source 자동 scale domain에 기여하지 않아 feedback cycle을 만들지 않는다. source reencode와 scale 변경,
  derived data edit, mark filter, Canvas replay에서 다시 계산한다. source 제거는 reference와 owned dataset까지 제거한다.
  facet child에서는 각 partition의 source data로 local statistic을 계산한다.
  Box의 측정변수/원자료 revision도 완성된 source role 뒤 dependent reference를 갱신하여
  통계 생성과 변수 변경의 호출 순서에 무관하게 같은 값과 좌표를 만든다.
- 기본 ID=`referenceLine`, stroke=#64748b, strokeWidth=1, strokeDash=dashed, opacity=1. 추가 unnamed role은 오류다.
  스타일은 RuleStyleOptions의 기존 검증과 하위 appearance encoders를 따른다.
- Literal branch는 전체 하위 chain 사전 검증 후 createScale(plot only), createRuleMark, encodeX 또는 encodeY를
  wrapped children으로 실행한다. 새 dataset·종속 source link·전용 registry를 만들지 않으며 source rebind/removal과
  독립적이다. 두 branch 모두 기존 공유 scale의 편집과 Canvas/margin 편집에서 span을 다시 계산한다.
- 편집은 encodeX/Y/X2/Y2, editRuleMark, editScale, removeMark. 라벨은 createMarkLabels의 explicit value/field로 붙인다.
  removeMark는 label children을 제거하지만 일반 named scale은 유지한다. 편집한 plot scale이 원래 정의와 달라지면
  같은 ID로 재생성할 때 충돌한다. Full API 전용이며 Basic에는 없다.

### Formal values — `createReferenceLine`

- Implemented: `createReferenceLine(options: CreateReferenceLineOptions)`; literal은 exclusive x/y와 data datum 또는
  UnitInterval plot datum, dynamic은 source/axis와 `ReferenceStatistic`, optional population/field, style은 RuleStyleOptions.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createReferenceLine`

- ✅ Covered: bin된 position scale(histogram의 측정 축)도 literal 상수를 받는다. 상수는 scale을 빌릴 뿐 관측값을 내지
  않으므로 bin 정의에 참여하지 않고, 자동 domain은 그 값까지 넓어진다. `createReferenceBand`도 같다
  (`src/materialization/scales/policies/binnedPosition.js`, `test/unit/actions/charts/plot-handover.test.js`).
- ✅ Covered: literal source inference/ambiguity, empty data, scalar/category/year/timestamp, domain contribution, log/reverse,
  dynamic mean/quantile, bound/visible filter semantics, selection invariance, axis/field replay, domain exclusion, derived edits,
  facet-local values, owned deletion, strict/atomic errors, lower-chain trace, resize, labels, styles, types, Full/Basic boundaries and PNG parity.
- Evidence: `test/unit/actions/marks/references.test.js`, `test/contracts/reference-marks.test.js`,
  `test/contracts/statistical-references.test.js`, `test/contracts/text-content-types.test.js`,
  `test/browser/package-consumer.browser.js`.

## `createReferenceBand`

- Literal signature: `createReferenceBand({ id?, x?, y?, space?, source?, data?, coordinate?, temporalUnit?, fill?, opacity?, stroke?, strokeWidth? })`.
- Statistical signature: `createReferenceBand({ id?, source, axis, statistics, population?, field?, groupBy?, fill?, opacity?, stroke?, strokeWidth? })`.
- createReferenceLine의 coordinate/data/source/scale/ID 충돌과 생명주기 규칙을 공유한다. 정확히 하나의
  x:[lower,upper] 또는 y:[lower,upper]를 받으며 data source는 quantitative/temporal 축만 가능하다.
  Plot endpoints는 각각 finite [0,1]. 뒤집힌 endpoint는 양의 Rect bounds, 같은 endpoint는 빈 collection이다.
- Statistical branch는 정확히 두 `ReferenceStatistic`을 `statistics` tuple로 받는다. 계산값 lower<=upper를 요구하며
  같으면 zero-width band로 허용하고 역전은 오류다. 그룹별 dataset은 `lower`/`upper` field를 가진다. line의
  population, field mode, scale-domain exclusion, replay, facet, source removal 규칙을 공유한다.
- 기본 ID=`referenceBand`, fill=#94a3b8, opacity=.15, stroke=false. strokeWidth만 주면 false와 충돌하므로 색도 명시한다.
  스타일은 RectMarkOptions를 따른다. createScale(plot only), createRectMark, primary encodeX/Y, secondary encodeX2/Y2로
  내려간다. 하위 primary/secondary 전부 사전 검증하므로 두 번째 endpoint가 잘못되어도 partial trace가 없다.
- 위치/스타일/스케일/삭제는 기존 하위 액션이 소유한다. 한 쌍은 반대 축의 현재 plot bounds를 가득 채운다.
  상수-only Rect grain, selection membership, labels, highlights, resize 및 scale replay는 Rect와 같다.

### Formal values — `createReferenceBand`

- Implemented: `createReferenceBand(options: CreateReferenceBandOptions)`; literal은 exclusive two-value axis tuple과
  quantitative/temporal datum pair 또는 UnitInterval pair, dynamic은 source/axis와 exact statistic pair를 쓴다.
  Style은 RectMarkOptions, binding은 위 shared rules.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `createReferenceBand`

- ✅ Covered: literal both axes, data/plot, zero/reversed extent, exact endpoints, invalid endpoint atomicity,
  categorical rejection, time/log/reverse, dynamic exact quantiles and reversed-statistic rejection, row independence,
  filter/selection/reencode/derived/facet/removal lifecycle, resize, lower-chain parity, highlighting, styles and PNG.
- Evidence: `test/unit/actions/marks/references.test.js`, `test/contracts/reference-marks.test.js`,
  `test/contracts/statistical-references.test.js`, `test/contracts/text-content-types.test.js`,
  `test/browser/package-consumer.browser.js`.

## `createMarkLabels`

- Signature: `createMarkLabels({ id?, source?, field?, value?, content?, normalizeBy?, format?, fill?, opacity?, fontSize?, fontFamily?, fontWeight?, align?, baseline?, rotation?, dx?, dy?, layout?, select?, selection?, placement? } = {})`.
- Aggregate create-only facade: wrapped `createTextMark`, `encodeText`, then optional `layoutLabels` remain visible children.
  Subsequent edits use those child resources through `editTextMark`, `encodeText`, `layoutLabels`, and `removeLabelLayout`.
- The source uses exactly the explicit/current/unique inference of `createTextMark`; no eligible source is an error.
  Labels always attach to a mark, so when no mark reads the current data (a dataset was added since the chart was
  drawn) the same inference runs over every mark instead of failing.
  Explicit incomplete sources are supported. Independent `data`, the lower-level `text` alias, and `target` are not options.
- The omitted ID is `<source>-labels`; an existing semantic or graphical resource at that ID is an error. Use an explicit
  ID for an additional label layer on the same source. Different sources have independent default label IDs.
- `field`, `value`, and `content` are mutually exclusive with the same semantics, supported marks, formatting and validation
  as `encodeText`. Omitting all three infers what the source stands for, so the same call works whatever plot an earlier
  step made (shared `defaultMarkLabelContent`): a Bar or Arc shows `content: "value"`; a path (Line, Trail, Area) shows its
  series field (`color`, then `stroke`, `fill`, `group`, `detail`) and, with no series, the quantitative position at its
  end, summarized or not; any other source shows its unaggregated quantitative position field (`y` when both positions
  are quantitative), and a mark placed by two categories shows the quantitative field it is shaded or sized by.
- With no content named, a plot's labels are read from the mark that carries what the plot stands for (shared
  `plotLabelAnchor`). The plot is the inferred source's owner chain (`ownedChildren`). A plot that draws a range per
  category — a mark with a field at both ends of one axis, such as a box, a gradient band or the summary inside a
  raincloud — is labelled at its centre: the one Point or Rule among its marks that draws a single quantity on the same
  data and is not an end of any range (a box's median, a gradient's centre). Every other plot is labelled at its owner
  (a regression plot at its points, whichever member is current). `source` becomes that mark and the default ID is
  `<owner>-labels`; the labels follow the plot through `filterMarks` and its editor. A `source` that names a member
  inside a plot is taken as named, and naming `field`, `value` or `content` keeps the named or inferred source.
  No kind is listed: the rule reads ownership and encodings only.
- An Area is a label source with the Line's grain: one label per final series item. Its anchor is the end of its band
  along the independent axis (shared `areaBandAxis`): on the measured edge when the band rests on its baseline
  (`<axis>2` is a datum and the layout is overlay), at the middle of the end when it floats (a stacked layer, a range,
  a violin). An explicit field reads the final ordered member row, as for a Line.
- A path's summarized position (`aggregate` on the Line's measure) is read where the path ends: the series item carries
  the last drawn point (`geometry.end`) and `field` returns that value, not a member row's.
  A row mark with a summarized position, or a source with no quantity at all, still requires an explicit field or
  constant, and the error says so.
  `format` defaults to `"auto"`, including fractional shares; specify `".0%"` or another percent token for percentages.
  With `"auto"` a number prints as written when its decimal expansion is short (up to three fractional digits:
  `1234.56`, `0.125`); a longer expansion (a mean, a ratio, floating-point noise) keeps four significant digits and never
  fewer than two decimals (`24.333…` → `24.33`, `0.1 + 0.2` → `0.3`). Strings and integers are unchanged.
- Appearance defaults to centered/middle text at the source's existing final-item anchor. When the content was inferred
  for a Point, Line, Trail or Area and the author gave none of `align`, `baseline`, `dx`, `dy` or `placement`, the label is placed
  clear of its mark instead (shared `defaultMarkLabelOffset`): above a Point (`baseline: "bottom"`, `dy: -6`), after the
  end of a Line, a Trail or an Area drawn along x (`align: "left"`, `dx: 6`), above an Area drawn along y. An explicit `field` keeps the centered default. Other appearance defaults and
  source-fill contrast use `createTextMark`. Semantic placement is opt-in; when omitted, no sign-dependent offset is inferred.
  An outside semantic placement uses the ordinary text fill unless the author supplied an explicit fill, while inside and
  center Arc/Rect labels retain source-fill contrast. Explicit appearance overrides the facade defaults.
- Full geographic Shape/Point/Line and Graticule are source-owned Text sources without a dataset. Each currently
  visible eligible feature produces one label, including multipart features. The anchor is its source-space centroid
  projected through the source coordinate; a clipped/non-drawable centroid produces no Text item. Generated graticules
  expose their existing `axis` and numeric `value` fields. Explicit fields/constants use ordinary Text formatting.
  Original feature keys and joined row references remain attached; LOD representation aliases are scoped to the label
  layer while current hit identity stays on the visible feature. `placement: {anchor:"center"}` is supported;
  other semantic boundary anchors have no geographic meaning. Native dx/dy and `layoutLabels` remain available.
  Use `inheritColor` or constant fill as for other source labels; direct field color still requires independent Text.
  Projection clip controls anchor visibility. The generic Text `clip` option retains its Cartesian-only contract.
  Geometry, join, detail, projection, source, selection and parameter revisions refresh source then labels once.
  No new geometric annotation anchor or dataset is stored. Fixed `createGeoAnnotation` keeps its separate single-anchor contract.
- A Line source creates one label per final series item. Its anchor is the last concrete path coordinate and an explicit
  field reads the final ordered member row. This supports endpoint labels without changing Line path or selection grain.
- `rotation` inherits the shared Text `RotationInput`: a legacy finite number means radians, while an exact
  `{ value: finite, unit: "degrees" | "radians" }` object makes the unit explicit and normalizes to radians.
- Omitted/false `layout` creates no collision policy. `{}` enables `layoutLabels` defaults; an object accepts its options
  except `target`, which the facade owns. Enabled layout requires complete text. For incomplete sources, create labels
  without layout, complete the source, then call `layoutLabels`. Best-effort layout warnings retain the lower action contract.
- Complete child effects are preflighted on a discarded immutable branch. Invalid source/content/appearance/layout or ID
  collisions leave the input program and trace unchanged. No additional facade registry or semantic resource is created.
- Omitting both `select` and `selection` labels every source final item. `select` accepts the existing `MarkSelector` grammar;
  `selection` names one stored selection whose target must equal the label source. These branches are exclusive. Requested
  state is stored as `labelAuthoring.selection` with kind `all`, `inline`, or `named`; resolved keys and row indices are never
  stored. Labels created without `field`/`value`/`content` store `labelAuthoring.inferred: true`, so a rebuild re-infers content. Empty membership is a successful empty Text collection and does not alter the source body or scale domain.
- Inline and named selectors evaluate the source's current unhighlighted final-item grain after mark filtering. Rank selectors
  choose membership with the existing count/ties rules, then labels retain source item order. Named selection edits replay
  dependent labels before source highlights are reapplied. Removing a referenced named selection is rejected until the label
  is rebound or removed.
- Semantic label content is resolved over the complete final source before membership is applied. In particular, selecting one
  pie-share label preserves its percentage of the complete pie instead of renormalizing the visible label subset to 100%.
- Optional `placement` assigns the semantic boundary policy documented by `editMarkLabelPlacement` during creation. A complete
  Polar Point is an eligible explicit/current/unique label source for `center` and `outsideEnd` placement without inventing
  Cartesian position encodings.
- Source filtering/encoding/scale/Canvas edits replay content, appearance and optional layout through existing text dependencies.
  `removeMarkLabels` removes attached labels without removing their source; `removeMark` still removes a source and all owned labels.

### Formal values — `createMarkLabels`

- Implemented: `createMarkLabels(options?: CreateMarkLabelsOptions)`; ID/source and appearance use `TextMarkOptions`, content uses
  the exclusive `TextEncodingOptions` branches plus omission, `layout?: false | Omit<LabelLayoutOptions, "target">`, and the
  exclusive omitted/`select: MarkSelector`/`selection: string` membership branches. `placement?: MarkLabelPlacement` uses the
  same closed object as `editMarkLabelPlacement`.
- Proposed (NOT IMPLEMENTED): automatic point measure selection and layout assignment before source completion.

### Value coverage — `createMarkLabels`

- ✅ Covered: shortest call on every complete-plot kind, source-owned IDs, explicit/inferred Point/Bar/Line/Area/Rule/Rect/Arc sources,
  range plots labelled at their centre, summarized paths, readable automatic numbers, all text content branches, appearance overrides,
  incomplete source completion, optional layout and lower edits, resize/filter replay, source removal, nested trace,
  inline/named/all membership, rank ties and source order, empty matches, complete-source share denominators, selection edit/removal dependencies,
  invalid-state atomicity, literal primitive/public graphics and Canvas/PNG equality, public types and installed package/browser discovery.
- Evidence: `test/unit/actions/marks/mark-labels.test.js`, `test/unit/actions/marks/mark-label-defaults.test.js`,
  `test/contracts/mark-label-content.test.js`,
  `test/contracts/selected-labels.test.js`, `test/contracts/semantic-label-anchors.test.js`,
  `test/contracts/text-content-types.test.js`, `scripts/package-consumer.js`,
  `test/browser/package-consumer.browser.js`.

## `editMarkLabelSelection`

- Signature: `editMarkLabelSelection({ target, select } | { target, selection } | { target, all: true })`.
- Full-only mutable-resource action. `target` is required and must name an attached source-owned Text label; independent Text
  and annotations are rejected. Exactly one replacement branch is required. `all` accepts only `true`; false does not mean
  removal or preserve.
- The replacement is whole-object semantics. `select` normalizes and owns a cloned `MarkSelector`; `selection` stores a live
  named-selection ID after checking that the named target equals the label source; `all:true` removes the former inline/named
  dependency. Old branch-only fields do not survive a mode transition.
- Validation resolves the selector against the source's final-item adapter before the first write. Unknown IDs, missing fields
  at aggregate/series grain, unsupported grain, wrong source, invalid selector, extra keys, both/neither branches, and non-label
  targets are atomic errors.
- A successful edit rematerializes label content and optional collision layout. When the source has an active highlight, it
  derives membership and anchors from a clean source baseline and reapplies the highlight afterward. Source graphics,
  semantics, scale domains, selections, and unrelated labels remain owned by their existing actions.

### Formal values — `editMarkLabelSelection`

- Implemented: `EditMarkLabelSelectionOptions = { target: string } & ({ select: MarkSelector } | { selection: string } |
  { all: true })`, with exclusive branches expressed by `never` properties in declarations.
- Proposed (NOT IMPLEMENTED): R43 child-local selector evaluation and named-selection namespacing for source-owned Text in
  facet/repeat compositions.

### Value coverage — `editMarkLabelSelection`

- ✅ Covered: inline→all and named→all replacement, named selection live edit, deletion guard and release, final source order,
  first/all ties, empty membership, aggregate field validation, highlight-before-label ordering, filter/reencode/Canvas/theme
  replay, caller/program immutability, Full types, Basic exclusion, compact knowledge, and installed package/browser consumers.
- ⚠️ Facet/repeat replay is deferred to the accepted R43 composition integration owner.
- Evidence: `test/contracts/selected-labels.test.js`, `test/contracts/text-content-types.test.js`,
  `test/contracts/package-boundaries.test.js`, `scripts/package-consumer.js`, `test/browser/package-consumer.browser.js`.

## `editMarkLabelPlacement`

- Signature: `editMarkLabelPlacement({ target, placement: MarkLabelPlacement | "auto" })`.
- Full-only mutable-resource action. `target` is required and must name one attached source-owned Text label layer. Independent
  Text and annotations are rejected. `placement` is required; `"auto"` removes the semantic override and restores the existing
  source-family anchor behavior without changing label content, selection, typography, or optional collision layout.
- `MarkLabelPlacement` requires `anchor: "center" | "insideStart" | "insideEnd" | "outsideStart" | "outsideEnd"`.
  `gap` defaults to 4 logical pixels and must be non-negative. `overflow` defaults to `"hide"` and accepts `"hide"`,
  `"outside"`, or `"allow"`. `leader` defaults to false; an object accepts optional line `stroke` and `strokeWidth`.
- Cartesian Bar supports every anchor. Start and end are each final segment's mapped semantic endpoints, so signed, reversed,
  ranged, histogram, and stacked bars follow their own final direction. A zero-length interval uses the quantitative scale's
  final increase direction and does not fail other labels. A Rect supports every anchor only when exactly one x/x2 or y/y2
  interval role exists; otherwise it supports center only.
- Arc/Pie/Rose uses the pad-adjusted sector midpoint ray. Start is the inner boundary and end is the outer boundary. Point
  supports center; Polar Point additionally supports outsideEnd using the final radial direction and concrete point bounds.
  An outsideStart label that cannot remain on the inner-boundary side of the Polar center is hidden unless overflow is
  explicitly `"allow"`; it never flips onto the opposite ray. Line retains its endpoint label behavior and rejects the
  placement object. Rule and other families reject it.
- Gap measures from the source boundary to the nearest edge of the measured, rotated text bbox. Non-cardinal rays include the
  bbox support distance, so an Arc's text center lies beyond `outerRadius + gap`. Explicit dx/dy applies after this semantic
  position. Requested placement lives only at `markConfigs[target].labelAuthoring.placement`; resolved point, vector, fit,
  fallback, and numeric item positions remain materialized output.
- Center and inside interval labels require full bbox containment. Arc containment checks the annular radii, including edge
  crossing of the inner hole, and the angular sector. Failed fit hides the item, performs one corresponding outside-boundary
  fallback, or retains overflow according to the requested policy. It never shrinks text or loops through candidates.
- A placement leader is a label-owned line from the actual source boundary to the nearest final visible text edge. Hidden and
  empty labels produce no leader. Collision layout runs after semantic placement and then updates placement leaders. A
  placement leader and `layoutLabels` leader cannot own the same label simultaneously; the conflicting request is atomic.
- Source encoding/data/scale/filter/selection edits, text edits, category order, Canvas/aspect/Polar frame edits, highlights,
  and collision layout replay placement from the latest source geometry. `"auto"`, fit hiding, `removeMarkLabels`, and source
  removal delete stale placement leaders.

### Formal values — `editMarkLabelPlacement`

- Implemented: `editMarkLabelPlacement({ target: string, placement: MarkLabelPlacement | "auto" })`; object replacement is
  whole-policy semantics with normalized defaults. `MarkLabelPlacementLeaderOptions` accepts only `stroke` and `strokeWidth`.
- Proposed (NOT IMPLEMENTED): Line/Parallel interior anchors and R43 child-local facet/repeat label placement replay.

### Value coverage — `editMarkLabelPlacement`

- ✅ Covered: signed/reversed/zero/stacked Bar geometry; directed Rect; Cartesian and Polar Point; Arc annular support distance
  and moved frame; hide/outside/allow fit; font/Canvas/scale replay; collision movement; owned leader creation/reset/removal;
  invalid family/policy and dual-leader atomicity; Full types and Canvas/SVG/PNG/PDF output.
- ⚠️ Facet/repeat replay is deferred to the accepted R43 composition integration owner. Parallel retains its existing series
  endpoint labels and currently has no source-owned Text label path to which this action applies.
- Evidence: `test/unit/layout/semantic-label-placement.test.js`, `test/contracts/semantic-label-anchors.test.js`,
  `test/contracts/text-content-types.test.js`, installed package and browser consumers.

## `removeMarkLabels`

- Signature: `removeMarkLabels({ target } | { source } | {})`. At most one selector is given. With neither, the source is the
  one mark that has labels, never the labels made last; several labelled marks refuse with
  `removeMarkLabels source is ambiguous; provide source ("a" or "b")` (`code: "ambiguous-resource"`, `candidates`), and a
  chart with no labels is returned unchanged (LIFECYCLE.md). Evidence: `test/unit/actions/charts/unchanged-requests.test.js`.
- Full-only mutable-resource action. `target` accepts one source-owned Text label layer. Independent Text and annotations use
  `removeMark`. `source` accepts one existing Point/Line/Bar/Rule/Rect/Arc label source and removes every attached Text layer
  whose semantic `source` is that ID. An existing source with zero attached labels is a successful no-op.
- The action preflights the complete requested label set before applying any change. An external layer, legend, shared leader,
  or retained authoring config that refers to a removal resource rejects the whole operation. It never cascades into an
  independent owner.
- The owned closure contains each selected label semantic layer and graphic, its text/label-layout/point-layout configs,
  generated leader graphic, and selection/highlight configs whose target is a removed label. Selections and highlights whose
  target is the source mark are preserved.
- If `currentMark` is a removed label, it returns to that label's source. A removed current selection is unset. Unrelated
  context remains unchanged. Target IDs are processed in deterministic lexical order.
- Removing the semantic ownership layer and all replay configs is persistent: later source encoding/style edits, scale edits,
  Canvas edits, and theme reconciliation cannot recreate a removed label. Facet/repeat cloning of this removal lifecycle is
  tracked by Roadmap 7 R43 because the current composition boundary does not yet accept source-owned Text labels.

### Formal values — `removeMarkLabels`

- Implemented: `RemoveMarkLabelsOptions = { target: string; source?: never } | { source: string; target?: never }`.
- Proposed (NOT IMPLEMENTED): R43 composition replay for source-owned labels across facet/repeat children.
- Missing selector, both selectors, invalid/empty IDs, unknown resources, independent Text targets, extra keys, and external
  references are errors. Every error leaves semantic, graphic, config, context, and trace state unchanged.

### Value coverage — `removeMarkLabels`

- ✅ Covered: one of multiple labels, source-wide removal, zero-label no-op, leader/config cleanup, label-target interaction
  cleanup with source selection preservation, current context repair, invalid and external-reference atomicity, replay after
  source/scale/Canvas/theme edits, Full types, Basic exclusion, compact knowledge, and installed package/browser consumers.
- ⚠️ Composition replay is deferred to the accepted R43 composition integration owner.
- Evidence: `test/contracts/remove-labels.test.js`, `test/contracts/text-content-types.test.js`,
  `test/contracts/package-boundaries.test.js`, `scripts/package-consumer.js`, `test/browser/package-consumer.browser.js`.

## `createAnnotation`

- Signature: `createAnnotation({ id?, text, anchor?, format?, source?, select?, selection?, x?, y?, space?, data?, coordinate?, fill?, opacity?, fontSize?, fontFamily?, fontWeight?, align?, baseline?, rotation?, dx?, dy?, layout? })`.
- Exactly one anchor branch is selected. Mark anchor omits x/y/space and uses explicit/current/unique final-item source.
  Data anchor requires x and y and selects one explicit/current/unique complete Cartesian layer for data, coordinate,
  both scales, field types and temporal units. Screen anchor requires `space:"screen"` and finite x/y in local Canvas logical pixels, with x right and y down. It creates no dataset, scale or coordinate and rejects source/data/coordinate/membership. Plot anchor requires `space:"plot"`, finite x/y in [0,1], optional
  existing data/coordinate, and ordinary `<id>-x`/`<id>-y` linear [0,1] scales. x=0 is left; y=0 is bottom.
- `anchor:"plot-center"`는 plot x/y=.5와 align:center/baseline:middle을 함께 소유한다.
  x/y/space/source/align/baseline 병용은 오류다. data/coordinate/style/dx/dy/layout은 기존 plot branch와 같다.
  Canvas 크기·비대칭 margin 변경에도 plot 중앙을 유지하며 outer Canvas 중앙이나 mark 중앙을 뜻하지 않는다.
- `text` is required constant content. Text style and format delegate to createTextMark/encodeText. Omitted/false layout
  preserves the anchor; a target-free layout object delegates to layoutLabels. Default ID is `annotation`.
- `rotation` uses the same `RotationInput` and radians normalization as Text and Mark Labels.
- Data datum contributes to automatic domains and is independent after creation. Mark anchor retains source-owned
  final-item lifecycle. Plot named scales remain ordinary editable resources. No nearest-mark search, hidden dataset,
  annotation registry exists.
- The full lower chain is preflighted on a discarded immutable branch. Branch conflicts, ambiguous/incomplete source,
  missing axis, plot bounds, content/style/layout errors fail before child effects. Source-owned Text aliases are excluded
  from data-source inference.
- Later edits use editAnnotation or the lower encodeText, encodeX/Y, editTextMark, layoutLabels/removeLabelLayout, editScale and removeMark actions.
- Plot-anchored annotations can accompany Polar and Parallel facets. Their Cartesian plot frame does not change the primary chart family; notes replay within each populated cell.

### Formal values — `createAnnotation`

- Implemented: `CreateAnnotationOptions = TextStyle & { id?: UserId; text: unknown; format?: TextFormat;
  layout?: false | Omit<LabelLayoutOptions,"target"> } & (MarkAnchor | DataAnchor | PlotAnchor | PlotCenterAnchor | ScreenAnchor)`.
- MarkAnchor: `{ source?: UserId; x?: never; y?: never; space?: never; data?: never; coordinate?: never } & MarkLabelSelectionOptions`.
- Mark anchors accept either inline `select` or same-source named `selection`, using createMarkLabels final-item membership. Data/plot/plot-center anchors reject both. Empty membership stays empty; no nearest-row inference occurs.
- DataAnchor: `{ x: unknown; y: unknown; space?: "data"; source?: UserId; data?: never; coordinate?: never }`.
- PlotAnchor: `{ x: UnitInterval; y: UnitInterval; space: "plot"; source?: never; data?: UserId; coordinate?: UserId }`.
- PlotCenterAnchor: `{ anchor:"plot-center"; data?:UserId; coordinate?:UserId; x?:never; y?:never; space?:never; source?:never; align?:never; baseline?:never }`. Other branches reject `anchor`.
- ScreenAnchor: `{ space:"screen"; x:FiniteNumber; y:FiniteNumber; source?:never; data?:never; coordinate?:never; select?:never; selection?:never }`.
- Screen anchors store `layer.annotationAnchor={space:"screen",x,y}` with existing constant Text encoding and style. They attach to the local Canvas, preserve coordinates across resize/margin/data/scale edits, and use ordinary nested child transforms. `clip:true` uses the local Canvas extent. Collision layout may displace the concrete text while the stored anchor remains unchanged.
- Screen items have one stable `[childNamespaces,owner,"item",["annotation","screen"]]` key, `{kind:"screen"}` graphic lineage, and no rows/resource references. Codec validates the exact screen Text owner; named selection/highlight and removal retain native lifecycle. Field/conditional encodings and source-owned placement/membership are unavailable.
- Proposed (NOT IMPLEMENTED): nearest-mark search and a dedicated annotation registry.

### Value coverage — `createAnnotation`

- ✅ Covered: explicit/inferred mark source and aggregate final grain; quantitative/category/time data binding;
  plot fractions, empty data, domain/reverse/Canvas replay, layout displacement/leader cleanup, lower edits/removal,
  option/type exclusivity, ambiguity, invalid child inputs, previous/caller immutability, lower/literal graphic and PNG parity.
- Evidence: `test/unit/actions/marks/annotation.test.js`, `test/contracts/annotation.test.js`, installed package/browser probes.

## `editAnnotation`

- Signature: `editAnnotation({ target?, text?, format?, x?, y?, placement?, layout?, select?, selection?, all?, ...TextStyle })`. Full-only.
- Targets an existing Text layer created by createAnnotation, createTextMark or createMarkLabels. Resolution is explicit,
  then current eligible Text, then unique Text; ambiguous/missing/non-Text targets reject. The patch must be nonempty.
- Independent Cartesian x/y edits require both existing position bindings to be constant datum encodings with scales.
  Each requested axis preserves its current field type, temporal unit, scale and coordinate. A single axis may change.
  Existing screen anchors instead accept finite x/y in local Canvas logical pixels. Source-owned, field-driven, conditional and other non-Cartesian positions reject; this facade does not create/rebind an anchor.
  Plot fraction scales remain ordinary editable scales; subsequent datum edits use native encoding validation.
- `text` invokes encodeText with a constant value. `format` alone reformats existing unconditional constant content;
  field/content/conditional definitions require explicit replacement text or the lower encodeText action.
- TextStyle has the native fill, stroke cap/join details, outline, shadow, blend, clip, opacity, font, alignment, rotation, multiline,
  inheritColor and dx/dy options. Native applicability/conflict/validation rules are unchanged. dx/dy reject when an
  offset encoding or conditional owns that channel; explicit lower encoding actions remain available.
- `select`, `selection`, or `all:true` replaces source-owned label membership through editMarkLabelSelection. Exactly one is allowed; independent Text rejects them. Named selections must target the same source, empty inline membership produces no labels, and native reference/removal/revision semantics remain unchanged.
- `placement` replaces source-owned semantic placement or accepts `"auto"`; `layout` sets a target-free label layout,
  while false removes the active collision layout. Disabling collision layout precedes placement replacement so its
  old leader cannot falsely conflict. Native placement and collision leaders cannot coexist.
- The complete child chain is preflighted on a discarded immutable branch before applying visible wrapped children.
  Failure preserves the original program, trace and caller input. Content, position, style, placement and layout keep
  their existing single owners; source revisions, scale/Canvas replay, selection/highlight, codec and removal remain native.
- No registry, hidden data, new renderer, creation shortcut or screen-anchor conversion is introduced. Basic rejects.

### Formal values — `editAnnotation`

- Implemented: `EditAnnotationOptions = Omit<TextMarkOptions,"id"|"data"|"source"|"text"|"missing"> &
  { target?: UserId; text?: unknown; format?: TextFormat; x?: unknown; y?: unknown;
  placement?: MarkLabelPlacement|"auto"; layout?: false|Omit<LabelLayoutOptions,"target"> } &
  ((MarkLabelSelectionOptions & {all?:never}) | {all:true; select?:never; selection?:never})`.
- Proposed (NOT IMPLEMENTED): no additional options in this editor.

### Value coverage — `editAnnotation`

- ✅ Covered: datum/type/scale preservation, categorical/time/plot anchors, source-owned placement, layout/leader removal,
  native parity, explicit screen anchors and rowless lineage, immutable preflight failures, typed aggregate item membership, named-selection replay, scoped command commit and restore, Basic boundary.
- Evidence: `test/unit/interaction-annotation.test.js`, `test/unit/annotation-screen.test.js`, `test/contracts/interaction-types.test.js`.

## `createTextMark`

- Signature: `createTextMark({ blend?, clip?, id?, data?, source?, text?, fill?, outline?, opacity?, fontSize?, fontFamily?, fontWeight?, align?, baseline?, rotation?, dx?, dy? } = {})`.
- The first omitted ID resolves to `"text"`. Passing `data` explicitly creates an independent text layer; otherwise
  the current compatible point, bar, rect, rule, or complete arc layer, then one unique compatible layer, supplies data,
  coordinate, compatible position encodings, and a persisted semantic `source` relation.
- Explicit `source` selects an existing point/bar/line/rule/rect/arc with data or a Full geographic feature/graticule mark, regardless of current mark or dataset.
  It is mutually exclusive with `data`. Invalid IDs, missing layers and unsupported source kinds reject before creation.
  An explicit source may be incomplete: content and appearance persist, no text items are created until its position is
  complete, and later source encoding actions materialize the labels. Automatic inference retains its existing eligibility.
  Source position reassignment, scale edits and position removal/restoration refresh attached labels through the persisted
  source relation, including when inherited encoding scale IDs differ from the source's current scale IDs.
  `source` is creation-only; `editTextMark` remains an appearance editor.
  Direct encodeX/Y on source-owned Text rejects before child effects: edit the source positions, use dx/dy, or create
  independent Text with explicit data. Inherited encodings are provenance, not independent position assignments.
- `text` is a constant-content shorthand for wrapped `encodeText({ value: text })`. Appearance options use wrapped
  `editTextMark`; defaults are theme text fill, opacity `1`, 12px sans-serif normal text, left/alphabetic alignment,
  zero rotation, and zero offsets.
- `rotation` accepts `RotationInput = Finite | { value: Finite; unit: "degrees" | "radians" }`. The legacy numeric
  form remains radians. Structured input must contain exactly `value` and `unit`; both forms normalize to radians in
  the stored materialization config.
- Concrete children are backend-neutral text primitives. A source-owned annotation anchors to final point centers,
  bar measure endpoints, rect centers, rule endpoints, or arc-sector radial/angular midpoints, so aggregate bars and arcs
  produce one label per final visual item rather than one per row. Arc anchors derive from concrete sector paths and replay
  after Canvas, scale, padding, and inner-radius changes.
  Layered mark/reference inference also excludes inherited source-owned Text aliases; the independent source supplies fresh bindings.
  Source-owned text never contributes independent scale values. Source field/category/time changes, scale rebinding,
  Canvas/detach plans and guide inference/rebinding ignore inherited label aliases and follow the actual source instead.
  Count, normalized and histogram domains therefore remain unchanged by labels. Position scale refresh defers attached
  labels until source geometry completes. Independent Text retains its own scale values and shared-guide constraints.
- Independent Text created with explicit data accepts field or datum on each x/y encoding. When x, y, and text are
  all constants, it materializes exactly one text item even for an empty or multi-row dataset. If any of those three
  encodings is field-bound, constant positions broadcast across that row grain. Datum values are normalized by the
  shared quantitative/temporal/nominal position grammar and participate in automatic scale domains.
- Collision avoidance is not automatic. Authors may preserve explicit placement or assign it afterward with
  `layoutLabels()`.

### Formal values — `createTextMark`

- Implemented: `createTextMark({ blend?: BlendMode; clip?: boolean; id?: UserId; data?: UserId; source?: UserId; text?: unknown; fill?: FillPaint; outline?: MarkOutline | false; opacity?: UnitInterval; fontSize?: PositiveFinite; fontFamily?: NonEmptyString; fontWeight?: NonEmptyString | Finite; align?: "left" | "right" | "center" | "start" | "end"; baseline?: "top" | "hanging" | "middle" | "alphabetic" | "ideographic" | "bottom"; rotation?: RotationInput; dx?: Finite; dy?: Finite } = {})`.
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): interactive tooltips.

### Value coverage — `createTextMark`

- ✅ Covered: deterministic ID, explicit/inferred data, point/bar/rule/arc source inference, incomplete creation, constant
  content shorthand, independent field/datum position grain, explicit typography, offsets, ambiguity and invalid options.
- Evidence: `test/unit/actions/marks/text-mark.test.js`, `test/unit/actions/marks/text-source.test.js`, `test/unit/actions/marks/text-scale-ownership.test.js`,
  `test/unit/actions/marks/text-datum-position.test.js`, `test/contracts/source-text-scale.test.js`,
  `test/contracts/text-datum-position.test.js`, installed package runtime/type probes, and the annotated IMDb chart pair.

## `editTextMark`

- `textOverrides?: readonly {match:{fields?:Record<string,DatasetScalar>,channels?:Record<string,DatasetScalar>},occurrence:number,text:string}[] | "auto"`는 표시 문자열만 교체한다. 필드/채널 조건은 AND이며 적어도 하나의 nonempty dictionary가 필요하다. occurrence는 일치하는 semantic items 중 0부터 세고 graphic index를 쓰지 않는다. 미일치 항목은 dormant로 보존한다. 배열은 전체 교체, 생략은 보존, auto는 제거다. 중복 selector, nonfinite scalar, 음수/비정수 occurrence는 거부한다. Literal multiline text이며 원본 값, encoding과 위치를 바꾸지 않는다.
- 승인: VisAuto 사용자가 2026-10-26 `docs/direct-text-editing.md` 제안(4cf2a84)에 “이 API 확장으로 진행” 답변. 후속 지시로 continuous 축/범례 숫자 편집은 제외하되 categorical 및 mark text 편집은 유지.
- Evidence: `test/unit/actions/marks/text-overrides.test.js` (semantic identity, filtering, literal hard breaks, persistence, reset, immutability).

- Signature: `editTextMark({ blend?, textOverrides?, clip?, target?, fill?, outline?, opacity?, fontSize?, fontFamily?, fontWeight?, align?, baseline?, rotation?, dx?, dy? })`.
- At least one property is required. Omitted properties preserve current immutable materialization config.
- Complete text rematerializes immediately; incomplete text retains the edit until position and content complete.
- `dx` and `dy` are final graphical offsets and never alter inherited semantic position or source geometry.
- `rotation` uses `RotationInput`; numeric input remains radians and explicit degree/radian objects normalize to radians.

### Formal values — `editTextMark`

- Implemented: the appearance subset and value vocabularies of `createTextMark`, plus optional inferred/explicit target.
- `clip` follows [the shared Cartesian plot-clipping contract](#shared-cartesian-plot-clipping).
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `editTextMark`

- ✅ Covered: target inference, typography/alignment/rotation/offset edits, Canvas and scale rematerialization,
  validation, empty edit, and earlier-program immutability.
- Evidence: `test/unit/actions/marks/text-mark.test.js`.

## `layoutLabels`

- Signature: `layoutLabels({ target?, axis?, padding?, maxDisplacement?, bounds?, leader? } = {})`.
- Assigns one complete graphical layout policy to an existing text mark. Omitted target resolves the current complete
  text mark, then one unique complete text mark; ambiguity and incomplete targets fail before state changes.
- Defaults are `axis: "both"`, `padding: 3`, `maxDisplacement: 48`, `bounds: "plot"`, and `leader: false`.
  `bounds: "canvas"` uses the concrete Canvas rectangle. `axis` constrains displacement to x, y, or both axes.
- Candidate enumeration is bounded for extreme inputs: it exhaustively searches at most 28 lattice steps per axis,
  then adds deterministic distant samples on 16 rings (32 angles for `both`, both directions for a single axis),
  and never searches beyond 1,000,000 logical pixels even when `maxDisplacement` is larger.
- The action rematerializes semantic base text, visits concrete items in stable order, and selects the first in-bounds
  zero-overlap candidate. If no candidate satisfies both constraints, it stores deterministic `overlap` or `bounds`
  warnings and the best-effort result rather than silently claiming success.
- Collision queries index nearby concrete bounds while preserving the original item order and tie breaking.
  The shared work budget counts actual candidate/nearby-rectangle checks, including warning-pair detection,
  rather than rejecting separated labels using a quadratic worst-case estimate. Oversized coordinates and
  bounds use a bounded ordered fallback. Evidence: `test/unit/layout/labels.test.js`.
- A leader object enables target-owned line graphics from the stored source anchor to a displaced label. Its optional
  `stroke`, `strokeWidth`, `strokeDash`, and `opacity` use ordinary line vocabularies. Repeated assignment replaces the
  complete policy and recomputes from semantic base text.
- Text semantics and source relations do not change. Requested policy and latest resolution summary live at
  `materializationConfigs.labelLayouts[target]`; final text and leader geometry live in `graphicSpec`. Text, encoding,
  data, scale, source-mark, and Canvas rematerialization replays the policy exactly once after base text.

### Formal values — `layoutLabels`

- Implemented: `layoutLabels({ target?: UserId; axis?: "x" | "y" | "both"; padding?: NonNegativeFinite; maxDisplacement?: NonNegativeFinite; bounds?: "plot" | "canvas"; leader?: false | { stroke?: NonEmptyString; strokeWidth?: NonNegativeFinite; strokeDash?: readonly NonNegativeFinite[]; opacity?: UnitInterval } } = {})`.
- Proposed (NOT IMPLEMENTED): global force simulation, guide/title collision layout, automatic margin expansion, and
  arbitrary nearby-mark source inference.

### Value coverage — `layoutLabels`

- ✅ Covered: target inference, complete-policy replacement, deterministic axis-constrained placement,
  bounded extreme-displacement enumeration, plot/Canvas bounds, leader geometry, impossible-layout warnings,
  state/trace ownership, replay, validation, and immutability, including exact public/primitive Canvas and Node PNG
  parity.
- Evidence: `test/unit/layout/labels.test.js`, `test/unit/actions/marks/label-layout.test.js`, and
  `test/charts/gapminder-country-labels/`.

## `removeLabelLayout`

- Signature: `removeLabelLayout({ target? } = {})`.
- Resolves only a text mark with an assigned label-layout policy. It removes the private policy and target-owned leader
  collection, then rematerializes semantic base text positions and typography.
- Removal does not change text semantics, its stored source relation, or unrelated graphics. Removing the owning mark
  also removes its policy and leader collection.

### Formal values — `removeLabelLayout`

- Implemented: `removeLabelLayout({ target?: UserId } = {})`.
- Proposed (NOT IMPLEMENTED): —

### Value coverage — `removeLabelLayout`

- ✅ Covered: explicit and inferred ownership, base-position restoration, leader cleanup, mark cleanup,
  validation, trace, immutability, and exact public/primitive visual parity.
- Evidence: `test/unit/actions/marks/label-layout.test.js` and `test/charts/gapminder-country-labels/`.

### 범주형 Area 독립 위치

- Ordinary Area의 독립 x 또는 y는 nominal/ordinal을 지원하며 point/band scale domain 순서로 경로를 정렬한다. 명시적 pathOrder는 domain 정렬보다 우선한다.
- createAreaPlot은 같은 독립 위치를 허용한다. 정량 endpoint, layoutSeries 정렬 그리드 및 missing 정책은 유지하며 누락 범주를 합성하지 않는다.
- Evidence: `test/unit/actions/encodings/categorical-areas.test.js`.

### Text 색상과 source appearance

- Row-backed Text는 encodeColor로 범주형/연속형 색상을 지정한다. Field color assignment는 명시적 fill을 교체하며 source-owned label은 독립 color encoding을 받지 않는다.
- Text/MarkLabels의 inheritColor는 fill/stroke/false다. source final item의 실제 색상을 따르며 명시적 fill이 우선한다. 기본 arc/rect 대비색 정책은 유지한다.
- 상속은 추가 scale/legend를 만들지 않고 source 재계산을 따른다. source appearance가 없으면 오류다.
- Evidence: `test/unit/actions/encodings/text-color.test.js`.

### 여러 줄 Text

- Text/MarkLabels/Annotation은 newline을 줄별 concrete 좌표로 변환하며 한 datum당 한 item을 유지한다. lineHeight는 양수 logical pixel이며 생략 시 fontSize×1.2다.
- blockAlign first는 첫 줄의 baseline을 anchor에 놓고 middle은 전체 block의 세로 bounds를 가운데 놓는다. 각 줄은 동일한 align/baseline을 쓰며 회전은 공통 anchor 기준이다.
- 내부 빈 줄은 유지하고 null/undefined/빈 전체 문자열 정책은 기존과 같다. 배열은 특별한 줄 입력 형식으로 해석하지 않는다.
- Evidence: `test/unit/actions/marks/multiline-text.test.js`, `test/browser/multiline-text.browser.js`.

### Area structured-paint evidence

- `test/unit/actions/marks/area-gradient-fill.test.js`: constructor/editor/facade parity, orientations, ranged/stacked/missing paths, immutable rematerialization, stroke swatches/opacity, color precedence, atomic failures, persistence/selection restoration, SVG/PNG/PDF exports.
- Density, violin and error-band fill properties delegate the same `FillPaint`; horizon palette ownership and solid regression `color` options are unchanged.

### Explicit Steffen interpolation

`curve:"monotone-steffen"`는 기존 harmonic `monotone`과 별개인 Steffen interior
slope와 one-sided endpoint slope를 사용한다. Line/Area/ErrorBand와 boundary가
동일 grammar를 사용한다. X는 nondecreasing 또는 nonincreasing이며 방향 전환은
거부한다. 연속 동일 좌표는 합치고 동일 X의 vertical segment는 보존한다. 두 distinct
point는 linear다. 기존 `monotone`의 strict X, two-point cubic와 출력은 변경하지 않는다.
Interior는 sign 합 × min(abs adjacent secants, abs weighted secant mean / 2),
endpoint는 (3 × secant − adjacent tangent) / 2다. Vertical endpoint는 adjacent
tangent를 사용한다. Curve/tension validation, command limits, finite normalization을 공유한다.
Evidence: `test/unit/grammar/steffen-curve.test.js`, `test/unit/actions/marks/steffen-curve.test.js`.


### Shared structured fill paint

- Point, Rect, Bar, Area, Arc, Text의 `fill`은 `FillPaint`다. 기존 solid string과 linear-gradient에
  `{type:"pattern",style?,pitch?,strokeWidth?,phase?,foreground?,background?,coordinateSpace?}` 및
  `{type:"radial-gradient",center,focal?,radius,stops}`를 추가한다. 기존 solid/linear의 문법은 유지한다.
- Pattern style은 solid/diagonal/antidiagonal/horizontal/vertical/cross/dots이며 기본 solid다.
  pitch는 양수 logical pixel(기본 8), strokeWidth는 0 이상(기본 1, dots 반지름은 절반),
  phase는 finite pair(기본 [0,0])를 pitch로 modulo 정규화한다. 색상 기본값은 #000000/transparent,
  coordinateSpace는 plot/object(기본 plot)다. 객체 전체 교체이며 부분 merge나 null reset은 없다.
- plot origin은 해당 coordinate의 최종 plot 좌상단, object origin은 최종 glyph fill bounds 좌상단이며
  phase는 한 번만 더한다. Concrete paint는 coordinateSpace 대신 명시적 origin:{x,y}를 가진다.
  데이터/scale/frame replay와 composition 이동이 해당 origin을 갱신한다.
- Radial center/focal은 [0,1]×[0,1] 좌표다. focal 기본값은 center이며 양수 radius의 끝 원 내부 또는
  경계에 있어야 한다. 두 개 이상의 stops는 offset [0,1], 비감소 순서이며 동일 offset hard edge를 허용한다.
  Unit square는 최종 bounds에 affine 매핑하므로 220×140 glyph의 radius .5는 110×70 ellipse다.
- 신규 paint의 색상은 hex 3/4/6/8, comma rgb/rgba/hsl/hsla, 표준 named color와 transparent만 허용한다.
  currentColor, CSS variables, none 및 host 의존 문법은 거부한다. Stroke는 기존 solid string 계약이다.
- Pattern foreground는 단일 nonzero compound fill이며 background와 합친 후 opacity를 한 번 적용한다.
  각 glyph는 10,000 tile/30,000 command, 누적 paint work는 기존 10,000,000 work limit을 따른다.
- Text는 기존 metrics/line origin owner가 회전 전 fillBounds를 materialize한다. SVG는 native text와
  vector paint를 사용한다. Canvas/PNG/PDF Text는 bounded paint texture를 native fillText에 적용하여
  실제 glyph alpha, 빈 공간, 여러 줄과 회전을 보존한다. Gradient texture 범위는 회전 전 viewport로
  역투영하여 추정 text bounds 밖의 실제 glyph overhang을 자르지 않는다. 재측정/줄 재분할은 없다.
  Pattern과 opacity<1의 조합은 기존 glyph isolation을 재사용해 background/foreground에 전체 opacity를 한 번만 적용하며 PDF에 glyph image를 포함할 수 있다.
  Texture는 output pixelRatio와 기존 32,767 dimension/16,777,216 pixel 및 누적 work 제한을 따른다.
  Native PDF의 closed glyph radial은 vector shading을 보존하며 Text paint는 raster texture를 포함할 수 있다.
- 기존 field color reassignment의 constant replacement 규칙을 유지한다. Area의 기존 fallback paint
  보존 규칙도 유지한다. Selection의 scalar property 비교 문법을 늘리지 않고 highlight 제거 시 원래 paint를
  복원한다. `inheritColor:"fill"`은 source의 유일하게 정해지는 concrete paint도 상속한다.
- Evidence: `test/unit/grammar/structured-paint.test.js`, `test/unit/actions/marks/structured-fill.test.js`,
  `test/contracts/structured-paint-rendering.test.js`, `test/contracts/structured-paint-types.test.js`.
## `createImageMark`

- Signature: `createImageMark({ id?, image?, viewport?, fit?, align?, opacity?, alt?, clip?, shadow? })`.
- Full-only resource mark with one item and no dataset/field/scale/coordinate. ID defaults to the first `image` role; another mark of that type requires explicit ID. Omitted image requires exactly one stored image resource. Exact image revision and alternative text are semantic state; placement options belong to materialization config.
- Image-owned field encodings, scale bindings and axis/legend bindings are not applicable. Guides on companion native plots, plot reflow, decorative composition, and image opacity/highlight remain supported.
- Viewport defaults to `"auto"` (current plot); explicit `{x,y,width,height}` uses finite plot-local coordinates and positive dimensions. Fit is `contain|cover|fill`, default contain. Align is two numbers in [0,1], default [.5,.5]. Opacity defaults 1, alt defaults empty string. Explicit null is invalid. Viewport clipping always applies; additional `clip` is false or the shared explicit rectangle/path geometry in plot coordinates.
- Produces a self-contained concrete image draw rectangle with original bytes/dimensions/hash; renderers never calculate fit or fetch. Stable key is tied to the mark role and retained on resource replacement. Canvas resizing recomputes auto viewports, preserves explicit viewport dimensions and moves both with plot margins.
- Item selection/opacity highlight, clipped rectangular bounds, accessible alt, scenes, editable/graphic-only restore and explicit concat children are supported. Facet/repeat images decorate each native data plot without contributing a partition anchor or consuming the repeated field. Image-only facets still require a data-backed primary chart. Data encodings and non-opacity image highlight styles reject explicitly.

### Formal values — `createImageMark`

- Implemented: `createImageMark(options?: CreateImageMarkOptions): ChartProgram`.
- Planned: 없음.
- Proposed (NOT IMPLEMENTED): pixel-alpha hit testing, per-row image encoding.

### Value coverage — `createImageMark`

- ✅ Covered: shortest inference/ambiguity, all fit modes/align boundaries, auto/explicit viewport, clipping/opacity/alt, identity/selection/accessibility/composition, four renderer paths and primitive/public equality.
- Evidence: `test/unit/resources/image-resource-lifecycle.test.js`, `test/charts/image-assets/public.test.js`, `test/charts/image-assets/png.render.js`.

## `editImageMark`

- Signature: `editImageMark({ target?, image?, viewport?, fit?, align?, opacity?, alt?, clip?, shadow? })`.
- Omitted target requires exactly one image mark. Explicit target supports normal childPath dispatch. At least one edit is required. Omitted options preserve existing values; `viewport:"auto"` resets inference and `clip:false` removes only the additional clip. Rebinding requires a live image ID. All geometry and compatibility checks precede writes.
- Updates semantic image ref/alt and materialization config, then invokes wrapped image rematerialization and replays existing highlights. `removeMark` removes the image item and its owned clip wrapper while retaining the shared image resource.

### Formal values — `editImageMark`

- Implemented: `editImageMark(options: EditImageMarkOptions): ChartProgram`.
- Planned: 없음.
- Proposed (NOT IMPLEMENTED): per-pixel editing.

### Value coverage — `editImageMark`

- ✅ Covered: explicit/inferred target, invalid/empty edits, viewport reset and resize, independent child scope, opacity selection, immutable failures, removal and offline restoration.
- Evidence: `test/unit/resources/image-resource-lifecycle.test.js`, `test/contracts/image-types.test.js`.

## Per-item blend modes

Point, Bar, Rect, Area, Arc, Text, Line, Rule, Tick의 create/edit action은
`blend?: "normal" | "multiply" | "screen" | "difference"`를 받는다. Create 생략은 normal,
edit 생략은 보존이다. Non-normal 값만 `layer[id].mark.blend`에 저장하며 normal은 그 key를 제거한다.
각 non-normal final item의 fill·기존 stroke 또는 pre-fill outline을 먼저 하나의 source로 만들고 mark opacity를
한 번 적용한 뒤, 앞서 그린 내용에 합성한다. 여러 item이나 series 전체를 하나의 group으로 합치지 않는다.
Line/Area는 각 path, Rule/Tick은 각 line, Text는 실제 glyph/lines 하나가 해당 grain이다.

Shared final mark-output materialization은 각 concrete circle/rect/path/line/text에 non-normal 값만 쓴다.
Style config에는 blend를 복제하지 않는다. Data/scale/Canvas/revision/selection/highlight/facet/repeat/concat
갱신은 같은 intent를 보존한다. Normal 복원은 기존 geometry·ordinary stroke·outline과 identity를 보존한다.
Text/Rect/Rule 옵션을 상속하는 labels/annotations/reference bands/lines와 Lollipop stem/Dumbbell connector도
같은 값을 전달한다. TextPlot.style 및 Dot/Lollipop/Dumbbell/ECDF labels도 기존 TextMarkOptions 상속으로 전달한다. 범례의 authored 색 의미는 그대로이며 mark backdrop의 합성 결과를 색상으로 저장하지 않는다.
Basic은 기존 Point/Bar/Rect/Line 생성 범위에서 지원하며 Full editor 가용성은 기존 package 계약을 따른다.

Canvas/PNG/PDF는 bounded isolated glyph를 사용한다. SVG는 동일 concrete glyph의 mix-blend-mode와 root
isolation을 사용한다. 저장과 scene은 concrete mode를 보존하고 renderer는 semantic state를 읽지 않는다.
Unsupported mode, unsupported mark owner, unsafe property descriptors는 오류다. Canvas source capability·크기
오류는 destination clear/resize 전에 검증한다. 기존 native premultiplied quantization은 유지한다.

Evidence: `test/unit/actions/marks/mark-blend.test.js`, `test/unit/grammar/mark-blend.test.js`,
`test/contracts/mark-blend-rendering.test.js`, `test/contracts/realistic-mark-blends.test.js`.

### Image source-alpha shadows

Image marks accept `shadow:MarkShadow|false` with the same omission, replacement, normalization and removal rules as other mark shadows. The mask uses decoded image RGBA, including transparent pixels, and applies mark opacity once after source/shadow composition. The existing image viewport and optional outer clip constrain the final output. An image shadow requires an explicit decoder even for SVG preparation; no URI is fetched by rendering. Preparation verifies all effect frames and aggregate work before decoding/rasterization and rechecks exact graphic identity afterward. Resource replacement, placement edits and scenes require preparation for their new graphicSpec. Image outline is not applicable: this API provides no vector contour for retained pixel data. Image selection remains the clipped source rectangle and preserves its stable key.

Evidence: `test/unit/resources/image-shadow.test.js`, `test/unit/resources/image-resource-lifecycle.test.js`.
