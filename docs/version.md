---
layout: default
title: Documentation Version
---

# Documentation Version

The current site documents **ggaction {{ site.version }}** with a
**{{ site.data.provenance.status }}** contract.
A `published-release` contract matches that package version. A `development`
contract can include newer behavior; its package version alone does not establish
API availability. Each action entry identifies its release availability.
The comparison baseline below is the older release used by the migration notes.

| Identity | Value |
| --- | --- |
| Contract fingerprint | `{{ site.data.provenance.contractId }}` |
| Example and dataset source | `{{ site.data.provenance.exampleSourceRef }}` |
| Runtime source commit | `{{ site.data.provenance.sourceCommit }}` |
| Published comparison baseline | `{{ site.data.provenance.baseline.tag }}` |
| Declared actions here | {{ site.data.provenance.actionCount }} |
| Declared actions in that release | {{ site.data.provenance.baseline.actionCount }} |

## Choose the matching documentation

- Read [the v0.0.13 release documentation at its immutable commit](https://github.com/ggaction/ggaction/tree/6115fdd286303fc77e60a92fa3baf634cb282b8c/docs) when using that installed release.
- Use this site's action entries for the contract shown above. Each entry identifies
  the release that provides the action or explicitly marks it as development-only.
- Review the [changelog](https://github.com/ggaction/ggaction/blob/main/CHANGELOG.md)
  and the migration notes from [v0.0.26](#migration-from-v0026) and
  [v0.0.13](#migration-from-v0013) when upgrading.

The machine-readable [provenance manifest](./doc-provenance.json) records the same
contract fingerprint, runtime source revision, baseline, and action availability.
The full LLM bundle and its section manifest carry that identity too. The fingerprint
covers runtime code, declarations, and public package configuration; documentation
edits alone do not change the chart API fingerprint.

## What's new in 0.0.27 {#whats-new-in-0027}

| New in 0.0.27 | Start here |
| --- | --- |
| Interactive charts in a web page: tooltips, hover, brushing, legend toggles, zoom, sliders, linked charts | [Make a chart interactive](./tutorials/interactive-chart.md), [live charts](./api/live.md), [interaction sessions](./api/interaction.md) |
| Animated transitions between charts and offline frame export | [Animation](./api/animation.md) |
| Maps: GeoJSON and TopoJSON, 15 projections, joins, graticules, routes | [Maps](./api/geometry.md) |
| Trees, treemaps, icicles and sunbursts | [Hierarchies](./api/hierarchy.md), [partitions](./api/partition.md) |
| Networks inferred from data, layouts and edge bundling | [Networks](./api/graphs.md), [edge routes](./api/edge-routes.md) |
| Sankey flows | [Flows](./api/flows.md) |
| Contours, calendars, OHLC, waterfall, trail, pyramid and table plots | [Choose a chart](./api/chart-picker.md) |
| Raincloud, beeswarm and strip plots | [Distribution plots](./api/distribution-plots.md) |
| Images and embedded fonts | [Rendering](./api/rendering.md) |
| Parameters, version 2 expressions and conditional appearance | [Expressions and parameters](./api/data/expressions-and-normalization.md) |
| Prepared CSV, JSON and URL data, and time-sliced revisions and loads | [Data updates](./data-updates.md) |

The [changelog](https://github.com/ggaction/ggaction/blob/main/CHANGELOG.md)
lists every new action, and [performance](./performance.md#known-limits)
records the known limits of this release.

## Migration from v0.0.26 {#migration-from-v0026}

Editable snapshots are now written as schema 4. Schemas 1–3 still load, but
ggaction 0.0.26 and earlier cannot load a schema 4 snapshot; render-only snapshots
are unchanged. `ggaction` now has three exactly pinned runtime dependencies
(`d3-array`, `internmap`, and `d3-geo` installed as `geographic-math`).
Browser bundles are larger: the gzip budget of `ggaction` grew from about 495 KB
to about 805 KB and `ggaction/basic` from about 255 KB to about 430 KB; import the
narrowest entry that provides the actions you need. Most new actions, including
graphs, hierarchies, flows, maps, contours, calendars, images, fonts and the
specialized plots, are available from `ggaction` and not from `ggaction/basic`.
Charts with version 2 edge routes change their dependent data, layouts and Canvas
through [`applyGraphEdgeRoutesUpdate`](./api/edge-routes.md#applygraphedgeroutesupdate).
See [Performance](./performance.md#known-limits) for the measured limits of this release.

## Migration from v0.0.13 {#migration-from-v0013}

Check your installed declarations before using `encodeChannels`, focused derived-data
editors, normalization/completion/imputation, selected-label editors, or the new guide
component editors. A method absent from your installed release will not become
available by copying a newer example.

Source datasets remain immutable. Transform edits name a stable owner target, or
omit it when the chart has one dataset of that kind, and return the chart unchanged
for a request that changes nothing. Downstream transforms are rebuilt by default;
pass `dependents:"reject"` to refuse an edit while a transform depends on it. Creating replacement source rows
uses a new dataset, followed by a supported owner edit or independent mark rebind.

Display label maps retain raw category identity. Numeric or temporal formatter tokens
must match the scale field type. Explicit label text does not rename categories for
selection, grouping, or scale-domain lookup.

Field-driven stroke has its own scale and legend, independent from fill/color. Point
size ranges express **area**, and switching to a discrete size family requires the
new domain and nondecreasing area range. `encodeColor({ value })` is not a constant
fill assignment; use the mark's style editor or the supported stroke/opacity channel
forms described in their references.
