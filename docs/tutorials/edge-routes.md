---
layout: default
title: Bundle Existing Graph Edges
description: Route A–C along existing A–B–C connections without adding a junction or changing graph identity.
---

# Bundle Existing Graph Edges

The long A–C connection follows the existing A–B–C path, with two corner cuts.
All three original edges remain independently selectable.

{% include chart-example.html id="edge-routes" %}

This complete ES module uses the same data and action flow as the
[executable example](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/edge-routes/program.js).

<!-- snippet-context:start -->

> **Runnable complete example.** Install ggaction and run this ES module in Node.js 20 or later. This program is copied from its example, a pixel-comparison fixture, margins included. A chart of your own needs none: leave `margin` out and the layout makes room for titles, legends, and axes.

<!-- snippet-context:end -->

```javascript
import { chart } from 'ggaction';

const program = chart()
  .createCanvas({ width: 320, height: 240, margin: 0, background: '#ffffff' })
  .createData({ id: 'nodes', keyField: 'id', values: [
    { id: 'A' }, { id: 'B' }, { id: 'C' }
  ] })
  .createData({ id: 'edges', keyField: 'id', values: [
    { id: 'AC', source: 'A', target: 'C', amount: 8, category: 'direct', alternative: 'long', rank: 0 },
    { id: 'AB', source: 'A', target: 'B', amount: 3, category: 'leg', alternative: 'short', rank: 1 },
    { id: 'BC', source: 'B', target: 'C', amount: 5, category: 'leg', alternative: 'long', rank: 2 }
  ] })
  .createGraphData({ id: 'network', nodes: 'nodes', edges: 'edges',
    nodeKey: 'id', source: 'source', target: 'target', edgeKey: 'id' })
  .layoutGraph({ id: 'placement', method: 'fixed', options: { positions: [
    { key: 'A', x: 60, y: 180 }, { key: 'B', x: 160, y: 60 },
    { key: 'C', x: 260, y: 180 }
  ] } })
  .bundleGraphEdges({ id: 'routes', method: 'edge-path' })
  .createGraphPlot({ id: 'routesPlot', routes: 'routes', origin: [0, 0],
    nodes: { radius: 6 }, edges: { stroke: '#2563eb', strokeWidth: 2, arrows: false },
    labels: { fontSize: 14, offset: [0, 20] } });
```

Edit the route's `maxStretch` or switch its method with `editEdgeRoute`. A route
edit updates each plot bound to it once. Use `editGraphPlot({routes:false})` to
return to the graph's native paths while retaining node and edge identities.

See [Edge routes](../api/edge-routes.md) for method options, exact input bindings,
screen-size invalidation and the explicit worker preparation lifecycle.

## Compare all four methods with source measurements

The same example also accepts `"hierarchical"`, `"force-directed"` and `"density"`.
Hierarchical routing explicitly prepares a tree, matches its node anchors to the graph
layout, and applies the plot origin. Force and density routing keep their complete
fixed schedules and sampled paths.

Use a companion analytical chart to compare edge measurements. Its color scale,
axis and legend belong to that child; editing them leaves the route child's native
positions, route references and stroke unchanged. Equal row keys do not create an
automatic link: revise both source datasets with explicit child targets.

Copy [comparison.js](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/edge-routes/comparison.js),
[program.js](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/edge-routes/program.js),
[options.js](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/edge-routes/options.js)
and [data.js](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/edge-routes/data.js)
beside this ES module and use `ggaction` for the helpers' public package imports.

<!-- snippet-context:start -->

> **Runnable complete example.** Copy comparison.js, program.js, options.js and data.js beside the ES module and use their public ggaction imports. All route and analytical data are declared in these helpers.

<!-- snippet-context:end -->

```javascript
import { createEdgeRouteComparison, reviseEdgeRouteComparison } from './comparison.js';
import { renderToSVG } from 'ggaction/svg';

const comparisons = ['hierarchical', 'force-directed', 'density', 'edge-path']
  .map(method => createEdgeRouteComparison(method));
const changed = comparisons[0]
  .encodeColor({ target: { childPath: ['analysis'], id: 'values' }, field: 'alternative' })
  .editScale({ target: { childPath: ['analysis'] }, id: 'measure', domain: [0, 20] });
const revised = reviseEdgeRouteComparison(changed);
const svg = renderToSVG(revised);
```

This comparison does not attach Cartesian positional encodings or analytical guides
to the stored route itself. Route size and work limits still apply to each complete
calculation; a small example does not establish a large-graph performance guarantee.

Density calculations use the JavaScript engine's floating-point exponentiation.
Fresh calculations in different engines can differ slightly. Saved routes retain
their original coordinates and result hash on restore; restoring never reruns
the solver. The density diagnostic check permits one adjacent binary64 value
for the exponential bandwidth, while its initial value and clamped floor stay exact.

**Change this chart:** append one call per request. [Editing a Chart](../editing-charts.md) lists the call for each change.
