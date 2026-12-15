---
layout: default
title: Graph Plots
description: Draw and revise nodes, directed edges, parallel edges and self-loops from an explicit graph layout.
---

# Graph Plots

Create [observed graph data and a layout](data/source-and-derived.md#observed-graph-data), then draw the stored node positions. Full supports fixed, circular and deterministic force layouts. The [graph tutorial](../tutorials/graphs.md) uses the same program as the browser and renderer examples.

{% include chart-example.html id="graph-plots" %}

A source revision can remove nodes from a fixed or force layout. Their authored positions and pins remain stored and are reused if the same typed keys return. New nodes still need complete fixed or initial positions. When `editLayout` replaces a coordinate array, it validates that array against the current nodes; omitted arrays retain their earlier intent.

Use `editLayout({ target: 'layout', node: { key: 'a', x: 80, y: 100 } })` to move one current node.
A fixed layout changes that node's position; a force layout sets its pin and recomputes the native solver.
Coordinates are layout-local. Other authored positions, including dormant source keys, remain stored.
The node patch cannot be combined with `options` or `order` and does not apply to circular or flow layouts.
For pointer and keyboard controls, see [node movement](interaction.md#move-graph-nodes-with-pointer-or-keyboard).


## Example with real data

<!-- showcase-program:country-similarity-network:start -->

{% include chart-example.html id="country-similarity-network" %}

`createCountrySimilarityNetwork` builds this chart from real data. It receives the rows of `data/gapminder.json` (Gapminder).
Draw the returned program with `render` in a browser or `renderToPNG` in Node.

```javascript
import { chart } from "ggaction";

// Gapminder's six regional clusters, in cluster-number order.
const REGIONS = ["South Asia", "Europe & Central Asia", "Sub-Saharan Africa", "Americas",
  "East Asia & Pacific", "Middle East & North Africa"];
const COLORS = ["#f59e0b", "#3b82f6", "#10b981", "#ef4444", "#8b5cf6", "#ec4899"];

// Each country links to its three nearest neighbors in standardized
// (life expectancy, fertility) space for 2005.
export function createCountrySimilarityNetwork(gapminder) {
  const countries = gapminder
    .filter(row => row.year === 2005)
    .map(row => ({
      country: row.country,
      region: REGIONS[row.cluster],
      lifeExpectancy: row.life_expect,
      fertility: row.fertility
    }));

  return chart()
    .createCanvas({ width: 900, height: 640, margin: { top: 80, right: 200, bottom: 20, left: 20 } })
    .createData({ id: "countries", keyField: "country", values: countries })
    .createInferredGraphData({
      id: "similar",
      data: "countries",
      nodeKey: "country",
      ruleId: "three-nearest",
      rule: "knn",
      features: ["lifeExpectancy", "fertility"],
      metric: "euclidean",
      preprocess: "standardize",
      attributes: ["region"],
      options: { k: 3, symmetrize: "union" }
    })
    .layoutGraph({ id: "placement", graph: "similar", method: "force", options: { seed: 7, iterations: 400, linkDistance: 70, collisionRadius: 14 } })
    .createGraphPlot({
      nodes: {
        radius: 6,
        stroke: "#ffffff",
        strokeWidth: 1,
        overrides: countries.map(row => ({ key: row.country, fill: COLORS[REGIONS.indexOf(row.region)] }))
      },
      edges: { stroke: "#cbd5e1", strokeWidth: 1 },
      labels: { fontSize: 9, fill: "#334155" }
    })
    .createTitle({
      text: "Countries with similar health and family size, 2005",
      subtitle: "Each country links to its 3 nearest neighbors in life expectancy and fertility · color: region"
    });
}
```

This program is copied from its example as written, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- showcase-program:country-similarity-network:end -->

## createGraphPlot

```typescript
createGraphPlot(options?: TargetedOptions<GraphPlotOptions>): ChartProgram
```

Chart authoring. Draw circles, edge paths and optional labels from one graph layout. The first omitted ID is `graphPlot`; additional plots need explicit IDs. An omitted layout uses the current eligible graph layout, then the unique eligible layout. Missing or ambiguous inputs fail.

`origin:"auto"` centers the stored node bounds in the plot frame without scaling coordinates. An explicit `[x,y]` translates by plot-local pixels. `clip:false` is the default; true clips to the plot frame. Resizing the Canvas updates placement while preserving the layout result.

Nodes accept `radius`, `fill`, `stroke`, `strokeWidth`, `opacity`, and `overrides`. Defaults are radius 6, fill #2563eb, stroke #ffffff, width 1 and opacity 1. Fill accepts the shared structured paint values. Each override combines the same optional style fields with a required original typed node `key`.

Edges accept `stroke`, `strokeWidth`, `opacity`, `parallelGap`, `loopRadius`, `arrowSize`, and `arrows`. Defaults are #94a3b8, 1.5, 1, 16, 20, 8 and `"auto"`. Auto arrows follow graph direction; true forces arrows and false hides them. Dimensions are nonnegative finite pixel values. Opacity is in [0,1]. Parallel edges retain separate curved routes in source order; self-loops remain visible. A directed edge and its arrow share one logical identity.

A plot admits up to 10,000 concrete graphics by default, counting each node body, each label and two per edge. Set `maxItems` to an integer from 1 to 100,000 to state a larger or smaller capacity explicitly; editing and saved charts keep it, and graph animation keeps the default limit.

## editGraphPlot

```typescript
editGraphPlot(options: TargetedOptions<EditGraphPlotOptions>): ChartProgram
```

Chart authoring. Apply a nonempty patch to layout binding, placement, node/edge appearance, or labels. Omitted target selects the current eligible mark, then a unique graph plot; ambiguity fails. Omitted fields preserve stored intent. Override arrays replace their previous array. Null, undefined, unknown fields and invalid values fail before changing the program.

## Stored edge routes

Set `routes` to an [edge route resource](edge-routes.md) from the same graph and layout. Omission preserves an edited plot’s binding; `routes:false` restores native curves. Bundled paths retain original edge identities and row membership. [Explicit bounded execution](edge-routes.md#explicit-bounded-execution) prepares version 2 routes with required worker budgets and deadlines. Native `parallelGap` and `loopRadius` apply after routes are detached.

When a version 2 route depends on the graph or its layout, call `editGraphData`, `editInferredGraphData` or `editLayout` through `prepareGraphEdgeRoutes({kind:"update", edit:{action, args}})` and [`applyGraphEdgeRoutesUpdate`](edge-routes.md#applygraphedgeroutesupdate); a direct call fails with "Bounded routes require prepareGraphEdgeRoutes and authentic prepared application." To draw world-space routes on a map, convert them with [`createGeoRouteData`](geometry.md#creategeoroutedata).

## Labels and identity

Labels are disabled by default. `labels:{}` displays original node keys; `labels:false` removes them. Defaults are fill #0f172a, 12px sans-serif normal, and offset `[0,14]`. Set `field` to one retained node attribute. Scalar values become strings, null/undefined become empty strings, and object/array values fail. Label overrides accept a typed key, optional text, and optional fill/font style; offset is shared by the plot.

Overrides must initially name existing distinct keys. A later source revision can make a stored override dormant. Inspection reports `orphan-style`, and only the same typed key can regain that style. Number `1` and string `"1"` remain different.

Selection fields include `kind:"node"|"edge"`, `key`, and node attributes as `attribute:<name>`; an attribute whose name is not one of the graph's own fields is also selected by its plain name, and a plain name that means both is refused with `reason: "ambiguous-field"`. Edges additionally expose sourceKey, targetKey, weight, origin, directed and ruleId. Node degree/incoming/outgoing fields describe retained adjacency. Exact source rows distinguish the node and edge tables. An edge selection includes its arrow; a node selection includes its label.

Highlight `color` or `stroke` changes node borders, edge paths and arrow fill; label paint stays readable. Opacity and offset affect every component of the selected item. Fill, size, shape, fontSize and strokeDash highlights are unsupported. Use node style edits to change node fill or radius. Removing a highlight restores the current baseline.

## Updates, removal and outputs

Data, graph and layout revisions preflight all dependent plots, then update exact revisions and materialize nodes, edges, arrows and labels explicitly. Failure preserves the previous program and trace. Concat supports explicitly scoped plot/layout edits. Raw position encodings, axes and scale legends do not apply to these stored layout coordinates. Graph facet/repeat is not currently supported.

By default, `filterMarks` selects node items by field, source rows or pre-highlight body properties.
It retains the original edges whose two endpoints remain visible, including parallel
edges, loops and arrows. Node positions, graph/layout resources, full-graph degree
values and stable identities remain unchanged. Its ordered recipe follows source,
layout, paint and Canvas edits. Use `mode: "replace"` to start from all nodes or
`mode: "compose"` to narrow the current view. `removeMarkFilter` restores the full
graph. On inferred graphs, add `recompute: true` to rebuild relationships and layouts
from the selected node keys. All plots sharing the named graph update; replacing or
composing the filter evaluates the original source recipe. Source revisions keep
that exact key set, and removal restores the original source. The [filtering API](data/filtering.md#filter-marks) owns the shared selector rules.

Remove a plot with `removeMark` before removing its bound layout or graph. Resource cascade does not silently remove live graph marks. Editable serialization validates stored data, layout and style without rerunning force simulation. Canvas, SVG, PNG and PDF consume the same concrete primitives. Inspection and accessible export count each node or edge once rather than counting its label or arrow again.

## Graph inference

Use `createInferredGraphData` when relationships follow a rule. The resulting
graph works with the same `layoutGraph` and `createGraphPlot` actions.

<!-- snippet-context:start -->

> **Runnable complete example.** Runs as written with ggaction installed.

<!-- snippet-context:end -->

```javascript
import { chart } from 'ggaction';

const program = chart()
  .createData({ id: 'points', keyField: 'id', values: [
    { id: 'a', x: 0 }, { id: 'b', x: 1 },
    { id: 'c', x: 3 }, { id: 'd', x: 10 }
  ] })
  .createInferredGraphData({
    id: 'neighbors', nodeKey: 'id', ruleId: 'nearest',
    rule: 'knn', features: ['x'], metric: 'euclidean',
    options: { k: 1, symmetrize: 'union' }
  })
  .layoutGraph({ id: 'placement', method: 'circular' })
  .createCanvas({ width: 400, height: 300 })
  .createGraphPlot({ labels: {} });
```

The inferred edges are a–b, b–c, and c–d, with weights 1, 2, and 7. Their identities
include `ruleId` and typed endpoint keys. Changing a threshold or source value
preserves the identity of a surviving relationship. A new `ruleId` denotes a
separate inference.

| Rule | Required rule options | Meaning |
| --- | --- | --- |
| `knn` | None; `k` defaults to 1 | Nearest neighbors, with `directed`, `union`, or `mutual` symmetry |
| `radius` | `radius` | Include distances at or below the radius |
| `similarity` | `threshold` | Include cosine or Jaccard similarities at or above the threshold |
| `mst` | None | Minimum spanning tree of metric distances or an explicit candidate graph |
| `group` | `fields` | Connect equal typed groups as a clique or an explicit-hub star |
| `sequence` | `orderField` | Connect each row to the row `lag` positions later within its group |

Numeric metrics accept a field array. Jaccard also accepts `features: { set:
'attributes' }` for an array-valued column. Great-circle accepts `features: {
longitude: 'longitude', latitude: 'latitude' }` and returns distances in meters.
Preprocessing defaults to `none`; numeric metrics also support `standardize` and
`minmax`. Missing features fail unless `options.missing: 'omit-node'` is explicit.
Cosine zero vectors fail unless `options.zeroVector: 'zero-similarity'` is explicit.

Group and sequence rules do not accept metric features. A candidate MST uses
`candidateGraph: 'existingGraph'` with an undirected weighted graph and omits
metric features. Disconnected candidates require `options.forest: true`.

Search defaults to exact brute force. Use `options.search: { algorithm:
'kd-tree' }` for Euclidean or Manhattan neighbor/radius queries up to eight
dimensions, or `{ algorithm: 'grid' }` for radius queries up to three dimensions.
Approximate kNN requires `{ mode: 'approximate', seed: 42 }`; it records measured
recall and fails below its `minRecall` threshold, which defaults to 0.95. It never
silently substitutes approximate results for exact search.

`editInferredGraphData({ target: 'neighbors', definition: { options: { k: 2 } } })`
replaces the rule options and refreshes dependent layouts and plots. A different
rule requires its new `ruleId` and applicable definition. Source revisions also
refresh dependent inferred graphs; layout, canvas, and paint edits preserve the
topology. `candidateGraph: null` removes a candidate input, so provide metric
features in the same edit when switching to a complete metric MST.

`maxNodes` and `maxEdges` each default to 10,000. Explicit values apply to source
preparation, generated relationships, revisions, and restore. An MST candidate
uses its own stored capacity; the inferred output uses its own edge limit.
These capacities do not increase the computation work budget or graphical item
limits. A request that exceeds either applicable limit fails without changing
the previous program.

For an explicitly larger inference workload, set
`execution: { policy: "bounded-inference@1", maxWork: 100000000, maxBytes: 134217728 }`.
Both limits must be positive safe integers, at most the values shown. `maxWork`
uses the existing work units within each inference operation; it is not a count
of CPU instructions or a time guarantee. Omitting `execution` retains the
original 10-million-unit limit. The definition, edits, source revisions, and
restore preserve the explicit policy. A candidate graph is validated with its
own stored policy.

`maxBytes` bounds the encoded input and normalized result separately, including
typed values and diagnostics. It does not bound total JavaScript heap use.
Graphical item limits and layout or route computation limits remain separate.
Large inference results do not imply support for rendering the entire graph or
meeting a latency target. Ordinary inference action calls remain synchronous.

Inference supports the Full entry point. Resource-backed graph plots currently
reject automatic facet partitioning. Mark filtering keeps the inferred topology;
create an explicitly filtered dataset and a separate inferred graph when you need
recomputation.

## Prepare inference in a worker

`ggaction/graph` exports three inference helpers (route helpers are described in [Edge routes](edge-routes.md#prepare-in-a-worker)):
`createGraphInferenceExecutor({ createWorker })`, `computeGraphInference(job, signal?)`,
and `prepareInferredGraphData(program, request, { executor, requestToken, signal? })`.
The request is `{ kind: 'create', ...createOptions }` or `{ kind: 'edit', ...editOptions }`.
Only a settled Full program can prepare inference. The ordinary create/edit methods
remain synchronous.

A worker factory is required. Each request owns one fresh worker, and an executor
accepts one pending request; another request fails instead of joining a queue.
There is no result cache. The worker must call `computeGraphInference` with the
unchanged job and return its completion. The host supplies this trusted computation
provider; the library checks the result's shape and consistency, not that the computation itself is correct.
The library validates the complete model, source binding, metric weights and
saved diagnostics before exposing a prepared handle.

### Run inference in a browser worker

In a browser, the worker is two lines. Save it as `inference-worker.js` beside
the page's module:

<!-- snippet-context:start -->

> **Fragment.** Not a complete program: it continues the setup described in this section. It uses `self` from that setup.

<!-- snippet-context:end -->

```javascript
import { computeGraphInference } from "ggaction/graph";
self.onmessage = ({ data: { job } }) => self.postMessage(computeGraphInference(job));
```

The page creates the executor with a module `Worker`, prepares the graph off
the main thread, and applies it. Bundlers such as Vite recognize
`new Worker(new URL(..., import.meta.url), { type: "module" })` and bundle the
worker file with its `ggaction/graph` import:

```html
<canvas id="chart" aria-label="Network of countries linked to their nearest neighbors"></canvas>
```

<!-- snippet-context:start -->

> **Runnable complete example.** Use this section's HTML and module with inference-worker.js beside them, and serve gapminder.json from the site root.

<!-- snippet-context:end -->

```javascript
import { chart, render } from "ggaction";
import { createGraphInferenceExecutor, prepareInferredGraphData } from "ggaction/graph";

const rows = await fetch("/gapminder.json").then(response => response.json());
const countries = rows.filter(row => row.year === 2005);

const base = chart()
  .createCanvas({ width: 640, height: 480 })
  .createData({ id: "countries", keyField: "country", values: countries });
const executor = createGraphInferenceExecutor({
  createWorker: () => new Worker(new URL("./inference-worker.js", import.meta.url), { type: "module" })
});
let program;
try {
  const prepared = await prepareInferredGraphData(base, {
    kind: "create", id: "similar", nodeKey: "country", ruleId: "nearest",
    rule: "knn", features: ["life_expect", "fertility"], metric: "euclidean",
    preprocess: "standardize", options: { k: 3, symmetrize: "union" }
  }, { executor, requestToken: "similar-1" });
  program = base
    .createInferredGraphData({ prepared, requestToken: "similar-1" })
    .layoutGraph({ id: "placement", method: "force", options: { seed: 7, linkDistance: 60 } })
    .createGraphPlot({ labels: { fontSize: 9 } });
} finally {
  executor.dispose();
}
render(program, document.querySelector("#chart").getContext("2d"));
```

The same pattern works for edge routes with `createGraphRouteExecutor` and a
worker that calls `computeGraphEdgeRoutesAsync`; see
[edge routes](edge-routes.md).

### Run inference in a Node.js worker

This complete Node ES-module example uses the adjacent
[`inference-worker.mjs`](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/graph-inference/worker.mjs) file. Save that
worker beside the host module. In a browser, use a module `Worker` directly as the
factory result and have its message handler call the same `computeGraphInference`;
Node-specific worker adapters are not needed in the browser.

<!-- snippet-context:start -->

> **Runnable complete example.** Runs as written with ggaction installed.

<!-- snippet-context:end -->

```javascript
import { Worker } from 'node:worker_threads';
import { chart } from 'ggaction';
import { createGraphInferenceExecutor, prepareInferredGraphData } from 'ggaction/graph';

const base = chart().createData({ id: 'points', keyField: 'id', values: [
  { id: 'a', x: 0 }, { id: 'b', x: 1 }, { id: 'c', x: 4 }
] });
const executor = createGraphInferenceExecutor({ createWorker() {
  const worker = new Worker(new URL('./inference-worker.mjs', import.meta.url));
  const listeners = new Map();
  return {
    postMessage(message) { worker.postMessage(message); },
    addEventListener(type, listener) {
      const wrapped = value => listener(type === 'message' ? { data: value } : { error: value });
      listeners.set(listener, wrapped); worker.on(type, wrapped);
    },
    removeEventListener(type, listener) {
      worker.off(type, listeners.get(listener)); listeners.delete(listener);
    },
    terminate() { void worker.terminate(); }
  };
} });
let program;
try {
  const prepared = await prepareInferredGraphData(base, {
    kind: 'create', id: 'neighbors', nodeKey: 'id', ruleId: 'nearest',
    rule: 'knn', features: ['x'], metric: 'manhattan', options: { k: 1 }
  }, { executor, requestToken: 'neighbors-1' });
  program = base.createInferredGraphData({ prepared, requestToken: 'neighbors-1' });
} finally {
  executor.dispose();
}
```

Preparation does not change the program or its trace. Apply the authentic handle
with the exact original receiver, action kind and request token. Prepared application
accepts only `prepared` and `requestToken`; it cannot be mixed with ordinary source
or edit fields. A changed or restored program, another token, or a cloned handle
fails. Prepared edits run the existing dependency refresh and remain atomic on failure.
Stored resources contain no worker, promise, request token or handle.

Pass an `AbortSignal` to cancel preparation. Cancellation and `dispose()` terminate
the request's worker and remove its listeners once; late messages cannot publish
results. Disposing twice is harmless, and a disposed executor rejects new work.
An aborted signal takes precedence over inspecting job input. A prepared handle
remains revocable by its original signal until application.

Each encoded job and completion is limited to 128 MiB, or the smaller explicit
`execution.maxBytes`. The existing inference work and capacity policies still apply.
These are admission bounds, not total heap or latency guarantees. Worker startup,
message copying, main-thread input preparation, result validation and the explicit
commit remain real costs. Source data revisions still update the graph synchronously;
preparation does not turn them into asynchronous updates.

## Outlines and shadows

Body and label styles accept `outline:{color,width}|false` and `shadow:{color,offsetX?,offsetY?,blurRadius?}|false`, including per-item overrides. Omission preserves an effect during edits; false removes it, including an inherited role effect. Effects reuse the [mark appearance contract](appearance/mark-style.md). An authored outline and stroke in the same style patch conflict; an existing stroke is retained underneath the outline and returns when it is removed. Each effect preserves its original item identity and source geometry. Style edits, resize, highlight replay and offline restore do not rerun the stored layout.

Graph edges accept shadow on both the path and its arrow. Edge outlines are unsupported; edit their ordinary stroke.
