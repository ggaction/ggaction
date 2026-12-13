import { gzipSync } from "node:zlib";
import { mkdir, realpath, writeFile } from "node:fs/promises";
import path from "node:path";

import { build } from "vite";

// Ceilings for the append-only editing work in progress (measured on Node 24 in
// CI: 829,541 / 436,628 / 361,023 / 145,265 / 1,048,761 gzip bytes; the full
// entry later measured 831,281 on Node 20). Release preparation replaces them
// with the measured maxima.
export const BROWSER_BUNDLE_GZIP_LIMITS = Object.freeze({
  ggaction: 845_000,
  "ggaction/basic": 445_000,
  "ggaction/svg": 27_461, // Partition path runs: Node20/24 27,461 gzip bytes.
  "ggaction/graph": 78_097, // Review fixes: Node20/24 78,097 gzip bytes.
  "ggaction/animation": 365_000,
  "ggaction/interaction": 147_500,
  "ggaction/live": 1_065_000
});

function minimalBrowserSource(specifier) {
  if (specifier === "ggaction/live") return `import { chart } from "ggaction/live"; globalThis.liveChart = chart;`;
  if (specifier === "ggaction/animation") return `import * as animation from "ggaction/animation"; globalThis.chartAnimation = animation;`;
  if (specifier === "ggaction/graph") return `import * as graph from "ggaction/graph"; globalThis.chartGraph = graph;`;
  if (specifier === "ggaction/interaction") return `import { createInteractionSession } from "ggaction/interaction"; globalThis.createChartInspection = createInteractionSession;`;
  if (specifier === "ggaction/svg") {
    return `
import { renderToSVG } from "ggaction/svg";

const program = {
  graphicSpec: {
    objects: {
      canvas: {
        type: "canvas",
        properties: { width: 160, height: 120, background: "white" },
        children: ["point"]
      },
      point: {
        type: "circle",
        properties: { x: 80, y: 60, radius: 8, fill: "#4c78a8" }
      }
    },
    order: ["canvas"]
  }
};

document.body.innerHTML = renderToSVG(program, {
  title: "Minimal ggaction SVG"
});
`;
  }
  return `
import { chart, render } from ${JSON.stringify(specifier)};

const observations = [
  { displacement: 97, acceleration: 14.5, origin: "Japan" },
  { displacement: 140, acceleration: 15.5, origin: "USA" },
  { displacement: 86, acceleration: 16.4, origin: "Japan" }
];

const program = chart()
  .createCanvas({ width: 640, height: 400 })
  .createData({ values: observations })
  .createScatterPlot({
    x: "displacement",
    y: "acceleration",
    color: "origin"
  });

const canvas = document.querySelector("#chart");
render(program, canvas.getContext("2d"));
`;
}

function buildOutputs(result) {
  const results = Array.isArray(result) ? result : [result];
  return results.flatMap(item => item.output ?? []);
}

export async function measureMinimalBrowserBundle(
  consumerDirectory,
  { specifier = "ggaction" } = {}
) {
  const suffix = specifier === "ggaction"
    ? "full"
    : specifier.slice("ggaction/".length);
  const requestedRoot = path.join(
    consumerDirectory,
    `minimal-browser-bundle-${suffix}`
  );
  await mkdir(requestedRoot, { recursive: true });
  const root = await realpath(requestedRoot);
  await writeFile(path.join(root, "index.html"), `<!doctype html>
<html lang="en">
  <body>
    <canvas id="chart" aria-label="Minimal ggaction scatterplot"></canvas>
    <script type="module" src="/main.js"></script>
  </body>
</html>
`);
  await writeFile(path.join(root, "main.js"), minimalBrowserSource(specifier));

  const result = await build({
    root,
    configFile: false,
    logLevel: "silent",
    build: {
      minify: "esbuild",
      rollupOptions: {
        input: path.join(root, "index.html")
      },
      write: false
    }
  });
  const chunks = buildOutputs(result)
    .filter(output => output.type === "chunk")
    .sort((left, right) => left.fileName.localeCompare(right.fileName));
  if (chunks.length === 0) {
    throw new Error("Minimal browser bundle produced no JavaScript chunks.");
  }

  const modules = new Set(chunks.flatMap(chunk => Object.keys(chunk.modules)));
  const nodeOnlyModules = [...modules].filter(module => {
    const normalized = module.split(path.sep).join("/");
    return normalized.includes("/src/mcp/") ||
      normalized.includes("/knowledge/") ||
      normalized.includes("/node_modules/@modelcontextprotocol/");
  });
  if (nodeOnlyModules.length > 0) {
    throw new Error(
      `${specifier} browser bundle includes Node-only MCP modules: ${nodeOnlyModules.join(", ")}`
    );
  }
  const minifiedBytes = chunks.reduce(
    (sum, chunk) => sum + Buffer.byteLength(chunk.code),
    0
  );
  const gzipBytes = chunks.reduce(
    (sum, chunk) => sum + gzipSync(chunk.code, { level: 9 }).byteLength,
    0
  );

  return Object.freeze({
    specifier,
    chunks: chunks.length,
    modules: modules.size,
    minifiedBytes,
    gzipBytes
  });
}
