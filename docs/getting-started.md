---
layout: default
title: Getting Started
image: /assets/images/getting-started.png
---

# Getting Started

{% include getting-started-chart.html %}

This walkthrough draws the scatterplot above from 392 real car models, changes
it, and saves it as an image. It takes about ten minutes.

A ggaction chart is a chain of actions: create a Canvas, add data, add a
scatterplot. Each action returns a new chart and leaves the previous one
unchanged, so you can keep editing, compare versions, and see exactly which
steps built a chart.

## Try it without installing

To see a chart before setting up a project, save this as `ggaction.html` and open
it in a browser. It loads the published package from a CDN and the cars dataset
from the repository, so it needs a network connection and nothing else:

```html
<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8"><title>ggaction without installing</title></head>
  <body>
    <canvas id="chart"></canvas>
    <script type="module">
      import { chart, render } from "https://cdn.jsdelivr.net/npm/ggaction/+esm";

      const cars = await fetch("https://raw.githubusercontent.com/ggaction/ggaction/main/data/cars.json")
        .then(response => response.json());
      const program = chart()
        .createCanvas({ width: 640, height: 400 })
        .createData({ values: cars })
        .createScatterPlot({ x: "Horsepower", y: "Miles_per_Gallon", color: "Origin" });
      render(program, document.querySelector("#chart").getContext("2d"));
    </script>
  </body>
</html>
```

The CDN serves the latest published release, so actions this site marks as
unreleased are not in it yet; add `@<version>` after `ggaction` to pin one. For your own project, install the package as below.

## 1. Create a browser project

`ggaction` is an ESM package. This setup uses Vite to serve it in a browser and
downloads the cars dataset into Vite's `public` folder:

```bash
mkdir ggaction-start
cd ggaction-start
npm init -y
npm install ggaction
npm install --save-dev vite
mkdir public
curl -o public/cars.json https://raw.githubusercontent.com/ggaction/ggaction/main/data/cars.json
```

Each row is one car, for example
`{ "Name": "chevrolet chevelle malibu", "Miles_per_Gallon": 18, "Horsepower": 130, "Origin": "USA", … }`.

Create `index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ggaction scatterplot</title>
  </head>
  <body>
    <canvas id="chart" aria-label="Scatterplot of horsepower versus mileage by origin">
      Scatterplot of horsepower versus mileage for 392 cars, by origin.
    </canvas>
    <script type="module" src="/main.js"></script>
  </body>
</html>
```

## 2. Build the chart

Create `main.js`:

```javascript
import { chart, render } from "ggaction";

const cars = await fetch("/cars.json").then(response => response.json());

const program = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ values: cars })
  .createScatterPlot({
    id: "cars",
    x: "Horsepower",
    y: "Miles_per_Gallon",
    color: "Origin",
    shape: "Origin",
    guides: {
      axes: {
        x: { title: { text: "Horsepower" } },
        y: { title: { text: "Miles per gallon" } }
      }
    }
  });

const canvas = document.querySelector("#chart");
render(program, canvas.getContext("2d"));
```

`createScatterPlot` uses the current dataset to create the point mark, x and y
positions, scales, axes, and grid lines. Matching nominal color and shape
encodings also create a composite legend and a redundant visual cue, so origin
is recognizable without color alone. The layout makes room for that legend by
itself. The few cars without a horsepower or mileage value are left out of the
marks by default, and `inspectProgram` reports how many as a `missing-input`
finding (reason `missing-skipped`); `missing: "error"` on the plot refuses
such rows instead.

## 3. Run it

```bash
npx vite
```

Open the local URL printed by Vite. The browser draws the chart into the Canvas
in `index.html`.

## 4. Change the chart

Add these lines to the end of `main.js`:

```javascript
const faded = program.editPointMark({ target: "cars", opacity: 0.5 });
render(faded, canvas.getContext("2d"));
console.log(faded.trace.children.map(step => step.op));
```

`editPointMark` returns a new chart; `program` is unchanged, so you can render
either one or keep both. The console lists the actions that built `faded`,
ending with `editPointMark`. Every chart keeps this trace, which is how
[inspection](inspection.md), undo, and saved charts work.

A change is always one more call at the end. You do not go back to the
`createCanvas` or `createScatterPlot` lines:

```javascript
const titled = faded
  .editTitle({ text: "Horsepower and mileage of 392 cars" })
  .editLegend({ position: "bottom" });
render(titled, canvas.getContext("2d"));
```

`editTitle` creates the title this chart did not have, and `editLegend` moves
the legend below the plot. The layout makes room for both inside the same 640
by 400 Canvas. [Editing a Chart](editing-charts.md) lists the call for each
kind of change.

## 5. Save it as an image

In the browser, turn the chart into an SVG string and download it:

```javascript
import { renderToSVG } from "ggaction/svg";

const svg = renderToSVG(faded);
const link = Object.assign(document.createElement("a"), {
  href: URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })),
  download: "cars.svg"
});
link.click();
```

In Node.js, write a PNG file instead. Install the native Canvas package once
with `npm install @napi-rs/canvas`, then run `node save-chart.mjs`:

```javascript
import { readFile } from "node:fs/promises";
import { chart } from "ggaction";
import { renderToPNG } from "ggaction/png";

const cars = JSON.parse(await readFile("public/cars.json", "utf8"));
const program = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ values: cars })
  .createScatterPlot({ x: "Horsepower", y: "Miles_per_Gallon", color: "Origin", shape: "Origin" });

await renderToPNG(program, { output: "cars.png", pixelRatio: 2 });
```

`renderToPDF` from `ggaction/pdf` writes a vector PDF the same way. See
[rendering](api/rendering.md) for every output.

## Next

- [Edit the chart](editing-charts.md) by appending one call for each change.
- [Make the chart interactive](tutorials/interactive-chart.md) with tooltips,
  brushing, and animated updates.
- [Browse the gallery](gallery.md) and start from a chart that looks like the
  one you need.
- [Choose a chart type](api/chart-picker.md), including maps, networks,
  hierarchies, and flows.
- [Copy a recipe](recipes/index.md) for one common chart.

## Package entries and compatibility

| Import | Environment | Use |
| --- | --- | --- |
| `ggaction` | Modern ESM browsers and Node.js 20+ | Complete chart authoring and Browser Canvas rendering |
| `ggaction/basic` | Modern ESM browsers and Node.js 20+ | Smaller creation path for scatter, line, bar, histogram, and heatmap charts |
| `ggaction/extension` | Modern ESM browsers and Node.js 20+ | Wrapped action registration and public primitive authoring |
| `ggaction/inspection` | Modern ESM browsers and Node.js 20+ | Dataset schemas, action preflight, immutable diffs, and concrete-result inspection |
| `ggaction/persistence` | Modern ESM browsers and Node.js 20+ | Editable and render-only snapshot serialization, including time-sliced loading |
| `ggaction/accessibility` | Modern ESM browsers and Node.js 20+ | Final visual-data export for host accessibility surfaces |
| `ggaction/diagnostics` | Modern ESM browsers and Node.js 20+ | Structured action error details |
| `ggaction/png` | Node.js 20+ only | PNG file output through the native Canvas adapter |
| `ggaction/pdf` | Node.js 20+ only | Single-page vector PDF file output |
| `ggaction/svg` | Modern ESM browsers and Node.js 20+ | Complete SVG document string output |
| `ggaction/scene` | Browser or Node.js 20+ | Read transition scenes and draw native Canvas scenes |
| `ggaction/animation` | Modern ESM browsers and Node.js 20+ | Transition planning, sampling, playback and frame export |
| `ggaction/interaction` | Modern ESM browsers and Node.js 20+ | Hit testing, selection, navigation and editing sessions; DOM-free until mounted |
| `ggaction/live` | Browsers | Stateful chart with tooltips, brushing, zoom and animated updates |
| `ggaction/graph` | Modern ESM browsers and Node.js 20+ | Worker-side graph inference and edge-route preparation |

A `ggaction/basic` program has only the Basic actions; calling another one,
such as `editPlot` or `createTitle`, is refused with `reason: "entry-action"`,
and the message names the way on.
Continue the same program with every action by passing it to the full entry's
`chart`: `chart(program)` from `ggaction` returns a program with the same state,
trace and history, so `chart(basicProgram).createTitle({ text: "Sales" })`
draws the Basic chart with a title.

All entries include TypeScript declarations. The package does not publish
CommonJS entry points. Import `ggaction/png` and `ggaction/pdf` only from Node
code; the browser-safe entries, including `ggaction/svg`, do not load filesystem
or native output modules.

The installed package also provides the Node-only `ggaction-mcp` executable for
local, read-only language-model authoring support. It is not imported by any
browser entry. See [Local MCP for LLM Chart Authoring](./mcp.md) for setup and
the one-tool workflow.

## Runnable repository examples

Use the
[generated repository example index](https://github.com/ggaction/ggaction/blob/{{ site.data.provenance.exampleSourceRef }}/examples/README.md)
for complete runnable modules. Browse the
<a href="{{ '/gallery/' | relative_url }}">chart gallery</a> for visual examples,
or use
the [Quarto and Observable JS example](https://github.com/ggaction/ggaction/tree/{{ site.data.provenance.exampleSourceRef }}/examples/quarto-ojs/)
when authoring an `.qmd` document.
