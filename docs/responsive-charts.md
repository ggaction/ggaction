---
layout: default
title: Responsive Charts
---

# Responsive Charts

A ggaction `ChartProgram` has concrete logical Canvas dimensions. Responsive
behavior belongs to the host: measure a container, append
`editCanvas({ width, height })` to the program, then render the program it
returns. The chart is not rebuilt from its rows. CSS-only stretching
changes displayed pixels without recomputing scales, marks, guides, wrapping,
or collision layout and is therefore not chart layout.

With [`ggaction/live`](./api/live.md), `chart.addCanvas(element).autoResize()`
follows the container width for you. The pattern below does the same with an
immutable program.

## Complete browser pattern

```javascript
import { chart, render } from "ggaction";

const rows = [
  { horsepower: 130, mpg: 18 },
  { horsepower: 165, mpg: 15 },
  { horsepower: 97, mpg: 24 }
];
const host = document.querySelector("#chart-host");
const canvas = host.querySelector("canvas");
const context = canvas.getContext("2d");

const base = chart()
  .createCanvas({
    width: 640,
    height: 400,
    margin: { top: 30, right: 30, bottom: 60, left: 70 }
  })
  .createData({ values: rows })
  .createScatterPlot({ x: "horsepower", y: "mpg" });

let lastWidth = 0;
function draw() {
  const width = Math.max(320, Math.floor(host.clientWidth));
  if (width === lastWidth) return;
  lastWidth = width;
  const height = Math.round(width * 0.625);
  const program = base.editCanvas({ width, height });
  render(program, context, { pixelRatio: window.devicePixelRatio || 1 });
}

const observer = new ResizeObserver(draw);
observer.observe(host);
draw();

// Call observer.disconnect() when the owning view is unmounted.
```

`editCanvas` returns a new program and rematerializes connected chart
resources. The unchanged `base` remains available, so repeated resize events
do not accumulate revisions or mutate caller-owned rows. The explicit `margin`
is a minimum, not a requirement: the layout gives guides the room they need at
every size.

When the measured size is too small for the guides and a readable plot, the
call is not rejected. Crowded axis labels wrap, turn, and thin, and after that
the Canvas grows past the size you asked for. The size you asked for is then
kept in `program.materializationConfigs.canvas.requestedSize`, and the drawn
size is `program.graphicSpec.objects.canvas.properties`. A later
`editCanvas` with a size that fits returns to exactly that size. To receive an
error instead of a larger Canvas, create it with `layout: "strict"`.

## Size and density are separate

Logical `width` and `height` determine chart layout. `pixelRatio` determines
the Canvas or PNG backing density. A high-density display commonly uses
`window.devicePixelRatio`; a server-generated PNG should use an explicit,
product-approved ratio.

Keep the ratio finite and positive. Canvas and PNG limit each physical side to
32,767 pixels and the complete allocation to 16,777,216 pixels. A large
logical chart multiplied by a large ratio can exceed those limits even when
the CSS box looks reasonable.

SVG retains logical dimensions and a matching `viewBox`. Make the embedded SVG
responsive with host CSS only when preserving its aspect ratio is intended;
append `editCanvas({ width, height })` when labels, margins, or mark layout must
adapt to a new logical width.

## Resize policy

- Choose a minimum width that keeps labels and controls usable.
- Decide whether height follows a fixed aspect ratio, breakpoints, or measured
  content. Do not leave it implicit.
- Coalesce duplicate measurements. Add animation-frame throttling only if
  profiling shows resize bursts are expensive.
- Derive each size from a stable base program, as `base.editCanvas(...)` does
  above. Appending every resize to the previous result draws the same chart,
  but each append adds one action to the program's trace, so a live viewport
  would lengthen it without limit.
- Disconnect observers and discard stale async results when the host view is
  removed.

## Related

[Canvas](./api/canvas.md) · [Performance](./performance.md) ·
[Data updates](./data-updates.md) · [Rendering](./api/rendering.md)
