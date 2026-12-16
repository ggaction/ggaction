---
layout: default
title: Quantitative Positions
---

# Quantitative Positions

Place marks by numbers on a continuous x or y axis, with the domain, zero, and nice ticks you want.

{% include chart-example.html id="scatterplot" lead=true %}

## At a glance

| Action | Shortest call | Required state | Result |
| --- | --- | --- | --- |
| `encodeX` | `encodeX({ field: "x" })` | point mark and finite field | Concrete horizontal positions |
| `encodeY` | `encodeY({ field: "y" })` | point mark and finite field | Concrete vertical positions |

## Point `encodeX(options)` and `encodeY(options)`

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `program` from that setup.

<!-- snippet-context:end -->

```javascript
const updated = program
  .encodeX({ field: "Horsepower" })
  .encodeY({ field: "Miles_per_Gallon" });
```

| Option | Type | Default |
| --- | --- | --- |
| `field` | non-empty string | required until the channel is encoded; then the encoded field |
| `target` | point mark ID | current mark |
| `fieldType` | `"quantitative"`, `"temporal"`, `"ordinal"`, `"nominal"` | the channel's current type, then the type of the field's values |
| `coordinate` | coordinate ID | layer coordinate, then `"main"` |
| `scale.id` | scale ID | channel name |
| `scale.type` | `"linear"` | `"linear"` |
| `scale.domain` | `"auto"` or two finite numbers | `"auto"` |
| `scale.range` | `"auto"` or two finite numbers | `"auto"` |
| `scale.nice` | boolean | omitted |
| `scale.zero` | boolean | omitted |

Automatic domains combine compatible fields that share a scale. Automatic
ranges use plot bounds, and every encoded value must be finite. The actions
ensure a Cartesian coordinate exists and attach it to the point layer.

Calling the same action again on the same target replaces that channel's
field. If `scale.id` is omitted, the current channel scale is reused and all
connected marks, axes, and grids are recomputed. An explicit new scale ID
rebinds a non-shared guide while retaining the old named scale. Inferred axis
titles follow the new field; explicit titles and appearance stay unchanged.

A single Cartesian plot region uses one Y scale identity, including all `y2` endpoints
and conditional Y branches. Use the existing Y scale for another layer, or place an
independent measurement in a separate facet or adjacent panel. Hiding axes does not
change this rule. Literal annotations and detached plot-position snapshots retain
their own positioning.

Rug edges and the center of a Strip plot with a single measure are fixed plot positions.
They can accompany a chart without adding another data Y scale. Re-encoding that position
as data makes it subject to the same single-Y rule.

## Errors and limitations

A conflicting layer coordinate, non-Cartesian coordinate, cross-channel scale,
or non-finite field value is rejected before partial output is retained. A
guide cannot be rebound away from a scale that still has another consumer.

## Related

[Position encoding index](../position-encodings.md) ·
[Scale options](../scales.md) · [Scatterplot tutorial](../../tutorials/scatterplot.md)
