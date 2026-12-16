import { access, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { readDocChartCatalog } from "./doc-chart-catalog.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const catalogFile = path.join(root, "docs/_data/chart_examples.yml");
const outputFile = path.join(root, "examples/README.md");

function documentationUrl(route) {
  const [pathname, fragment] = route.split("#");
  return `https://ggaction.github.io/ggaction${pathname}${fragment ? `#${fragment}` : ""}`;
}

function localExampleUrl(route) {
  return `./${route.replace(/^\/examples\//, "")}`;
}

function actionList(actions) {
  return actions.split(" · ").map(action => `\`${action}\``).join(", ");
}

// Folders under examples/ that are not chart programs of the catalog. Every
// folder is one of these or a catalog program, so none goes unlisted.
const START_HERE = ["getting-started", "quarto-ojs", "extension-typescript"];
const FIXTURES = Object.freeze({
  "browser-host": "the browser page that loads a chart program for the browser tests",
  "cars-line-chart-primitives": "the line chart drawn from graphic primitives, for comparison with its program",
  "graph-inference": "the worker hosts of the graph-inference browser test",
  "readme-authoring-sequence": "the program behind the README animation",
  "readme-rose-sequence": "the rose-plot authoring sequence of the paper"
});

async function walkthroughs(listed) {
  const folders = (await readdir(path.join(root, "examples"), { withFileTypes: true }))
    .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  const rest = folders.filter(name => !listed.has(name) && !START_HERE.includes(name) && !(name in FIXTURES));
  return Promise.all(rest.map(async name => {
    const readme = await readFile(path.join(root, "examples", name, "README.md"), "utf8").catch(() => {
      throw new Error(`examples/${name} is in no index: add it to the chart catalog, or give it a README.md.`);
    });
    return { name, title: readme.match(/^# (.+)$/m)?.[1] ?? name, summary: readme.split("\n\n")[1]?.replace(/\s+/g, " ").trim() };
  }));
}

export async function buildExamplesReadme() {
  const catalog = readDocChartCatalog(await readFile(catalogFile, "utf8"));
  for (const chart of catalog) {
    await access(path.join(root, chart.example.replace(/^\//, "")));
  }
  const listed = new Set(catalog.map(chart => chart.example.replace(/^\/examples\//, "").split("/")[0]));
  const actionExamples = (await walkthroughs(listed)).flatMap(example => [
    `### [${example.title}](./${example.name}/README.md)`,
    "",
    ...(example.summary ? [example.summary, ""] : [])
  ]);
  const entry = chart => [
    `### [${chart.title}](${localExampleUrl(chart.example)})`,
    "",
    chart.summary,
    "",
    `Representative actions: ${actionList(chart.actions)}. ` +
      `[Documentation](${documentationUrl(chart.url)}).`,
    ""
  ];
  const charts = catalog.filter(chart => chart.figure_only !== true).flatMap(entry);
  const figures = catalog.filter(chart => chart.figure_only === true).flatMap(entry);
  return [
    "# Examples",
    "",
    "This index is generated from the canonical public chart catalog. Serve the",
    "repository root over HTTP after installing the locked dependencies, then open any linked directory:",
    "",
    "```bash",
    "npm ci",
    "python3 -m http.server 8000",
    "```",
    "",
    "## Start here",
    "",
    "- [Getting Started](./getting-started/) is the small inline-data browser example",
    "  used by the Getting Started guide.",
    "- [Quarto and Observable JS](./quarto-ojs/README.md) embeds the exact public package in a",
    "  responsive Quarto document and exposes its retained action trace.",
    "- [Extension TypeScript](./extension-typescript/) demonstrates strict custom",
    "  action authoring against the installed package.",
    "",
    "## Complete chart programs",
    "",
    ...charts,
    "## Option illustrations",
    "",
    "These programs illustrate one option or workflow step and appear as figures on",
    "the documentation page that owns them rather than in the chart gallery.",
    "",
    ...figures,
    ...(actionExamples.length ? [
      "## Action walkthroughs",
      "",
      "These folders show one action in a runnable script, without a chart image.",
      "",
      ...actionExamples
    ] : []),
    "## Development fixtures",
    "",
    "The catalog includes every maintained public chart program. Getting Started",
    "and the README authoring sequence are documentation-only programs with their",
    "own entry points. These folders support the programs and the tests; they do",
    "not define additional chart examples:",
    "",
    ...Object.entries(FIXTURES).map(([name, role]) => `- [${name}](./${name}/): ${role}.`),
    ""
  ].join("\n");
}

export async function generateExamplesReadme({ check = false } = {}) {
  const expected = await buildExamplesReadme();
  if (check) {
    const current = await readFile(outputFile, "utf8");
    if (current !== expected) {
      throw new Error(
        "Generated examples/README.md is stale. Run npm run examples:index."
      );
    }
    return;
  }
  await writeFile(outputFile, expected);
  process.stdout.write("generated examples/README.md\n");
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  await generateExamplesReadme({ check: process.argv.includes("--check") });
}
