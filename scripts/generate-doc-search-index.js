import { access, readFile, readdir, writeFile } from "node:fs/promises";
import { Parser } from "acorn";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readDocChartCatalog } from "./doc-chart-catalog.js";
import { sizeCeilings } from "./size-ceilings.js";

// The release's search index size plus the margin of scripts/size-ceilings.js.
export const SEARCH_INDEX_MAX_BYTES = sizeCeilings().searchIndexBytes;

const root = fileURLToPath(new URL("../", import.meta.url));
const docsRoot = path.join(root, "docs");
const pagesFile = path.join(docsRoot, "_data/pages.yml");
const actionCatalogFile = path.join(root, "agent_docs/contract/ACTION_INDEX.json");
const actionCardsFile = path.join(root, "knowledge/action-cards.json");
const pageMetadataFile = path.join(docsRoot, "_data/page_metadata.json");
const chartCatalogFile = path.join(docsRoot, "_data/chart_examples.yml");
const outputFile = path.join(docsRoot, "search-index.json");
const REASON_TABLE_URL = "/errors-and-recovery/#reasons";

const SEARCH_ALIASES = new Map([
  ["/api/series/color/", ["change colors", "change color", "color palette"]],
  ["/recipes/compare-weighted-distributions/", ["weighted histogram", "weighted KDE", "weighted ECDF"]],
  ["/api/data/missing-data/", ["missing values", "missing keys", "complete", "impute"]],
  ["/accessibility/", ["accessible chart", "aria label", "alt text", "accessible svg"]],
  ["/responsive-charts/", ["responsive canvas", "responsive chart", "ResizeObserver", "retina", "device pixel ratio"]],
  ["/performance/", ["large dataset", "large chart", "render benchmark", "allocation limit"]],
  ["/data-updates/", ["update data", "live data", "streaming data", "replace data", "refresh chart"]],
  ["/errors-and-recovery/", ["error handling", "TypeError", "RangeError", "recovery"]],
  ["/editing-charts/", ["edit chart", "edit an existing chart", "change chart", "modify chart", "append", "update title", "change color", "sort bars"]],
  ["/compatibility/", ["browser support", "Node 20", "Node 22", "Node 24", "ESM only", "CommonJS"]],
  ["/fonts/", ["web font", "font loading", "font fallback", "font family"]],
  ["/typescript/", ["TypeScript setup", "strict types", "declaration file"]],
  ["/api/axes/", ["change axis label", "axis label", "tick label", "axis title", "axis label rotation"]],
  ["/api/marks/text/", ["maxDisplacement", "label displacement", "collision labels"]],
  ["/api/scales/", ["logarithmic scale", "log scale", "scale precedence"]],
  ["/api/rendering/", [
    "PDFMetadata", "SVGRenderOptions", "resourceNamespace", "pixel ratio",
    "export svg", "high dpi", "retina", "serialize svg", "save svg"
  ]],
  ["/api/error-bars/", ["confidence interval", "uncertainty"]],
  ["/api/error-bands/", ["confidence interval", "uncertainty ribbon"]],
  ["/api/composition/", ["dashboard", "small multiples", "facet"]],
  ["/api/parallel-coordinates/", ["multivariate profile"]],
  ["/llm-authoring/", [
    "createCanvas", "createData", "load rows", "inline data",
    "histogram", "binned distribution", "one dimensional bins",
    "regression data", "path mark", "trend line", "uncertainty ribbon",
    "axis guides", "Canvas", "SVG", "PNG", "PDF", "JPG", "JPEG",
    "3d chart",
    "renderer.canvas", "renderer.svg", "renderer.png", "renderer.pdf",
    "unsupported.geo", "unsupported.animation", "unsupported.interaction",
    "unsupported.3d", "unsupported.jpg", "renderer.format"
  ]],
  ["/supported-features/", ["unsupported feature"]],
  ["/api/geometry/", ["geographic chart", "map chart", "choropleth", "geo projection"]],
  ["/api/live/", ["tooltip", "tooltips", "interactive chart"]],
  ["/api/interaction/", ["interaction", "hover interaction", "brush interaction"]],
  ["/api/animation/", ["animation", "animated transition"]],
  ["/tutorials/polar-arcs/", ["pie chart", "donut chart", "doughnut chart", "weighted donut"]],
  ["/tutorials/polar-lines/", ["radar chart", "spider chart", "polar line chart"]],
  ["/recipes/horizon/", ["HorizonOverflowPolicy", "horizon overflow", "horizon bands"]],
  ["/api/position/offsets/", ["grouped bar", "side by side bars"]],
  ["/tutorials/grouped-bar/", ["grouped bar", "side by side bars"]],
  ["/recipes/bar-chart/", ["grouped bar", "side by side bars"]]
]);

function searchKind(url, sectionTitle) {
  if (url.startsWith("/recipes/")) return "Recipe";
  if (url.startsWith("/tutorials/")) return "Tutorial";
  if (url.startsWith("/reference/actions/") && sectionTitle) return "Action";
  if (url.startsWith("/reference/")) return "Reference";
  if (url.startsWith("/api/")) return "API";
  if (url.startsWith("/concepts/")) return "Concept";
  return "Guide";
}

function aliases(url) {
  return [...SEARCH_ALIASES.entries()]
    .filter(([route]) => url === route)
    .flatMap(([, values]) => values);
}

// Each request of the editing hub's "One request, one line" table is a task
// phrase that finds that table.
const HUB_URL = "/editing-charts/";
const HUB_TABLE = "One request, one line";

function hubRequests(source) {
  const table = source.split(`## ${HUB_TABLE}`)[1]?.split(/\n## /)[0] ?? "";
  return table.split("\n")
    .filter(line => /^\| [^`|-][^|]*\| `/.test(line))
    .map(line => line.split("|")[1].trim())
    .filter(request => request !== "Request");
}

function chartKeywords(chart) {
  if (!chart) return [];
  return [
    chart.title,
    chart.id,
    ...chart.tasks.split(" "),
    ...chart.actions.split(/\s*(?:,|·)\s*/)
  ];
}

function pageRegistry(source) {
  return [...source.matchAll(/^- title:\s+(.+)\n((?: {2}.+\n?)+)/gm)].map(match => ({
    title: match[1],
    ...Object.fromEntries([...match[2].matchAll(
      /^ {2}([a-z_]+):\s*(.+)$/gm
    )].map(property => [property[1], property[2]]))
  }));
}

async function pathForUrl(url) {
  if (url === "/") return path.join(docsRoot, "index.md");
  const relative = url.replace(/^\//, "").replace(/\/$/, "");
  const direct = path.join(docsRoot, `${relative}.md`);
  try {
    await access(direct);
    return direct;
  } catch {
    return path.join(docsRoot, relative, "index.md");
  }
}

function frontMatter(source, key) {
  const block = source.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? "";
  return block.match(new RegExp(`^${key}:\\s+(.+)$`, "m"))?.[1];
}

function cleanText(source) {
  return source
    .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, " ")
    .replace(/\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}/g, " ")
    .replace(/<!--([\s\S]*?)-->/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[`*_>#|~-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function technicalKeywords(source) {
  const technical = [
    ...source.matchAll(/```[^\n]*\n([\s\S]*?)```|~~~[^\n]*\n([\s\S]*?)~~~/g),
    ...source.matchAll(/`([^`\n]+)`/g)
  ].flatMap(match => (match[1] ?? match[2] ?? "").match(
    /[A-Za-z_$][A-Za-z0-9_$]*/g
  ) ?? []);
  return [...new Set(technical.filter(value =>
    value.length >= 3 && !new Set([
      "const", "let", "return", "import", "from", "true", "false",
      "readonly", "string", "number", "undefined", "program"
    ]).has(value)
  ))].slice(0, 180);
}

// The rows of the error tables in a section: tables whose header starts
// with `reason`, as in docs/errors-and-recovery.md.
function errorTableRows(source) {
  const rows = [];
  let inTable = false;
  for (const line of source.split("\n")) {
    if (/^\| `reason` \|/.test(line)) { inTable = true; continue; }
    if (!line.startsWith("|")) { inTable = false; continue; }
    if (inTable && /^\| `[a-z]/.test(line)) {
      rows.push(line.slice(1, -1).split(/(?<!\\)\|/).map(cell => cell.trim()));
    }
  }
  return rows;
}

// The quoted message templates of an error table (`| reason | message | ... |`)
// let a pasted error message find the row that explains it.
function errorMessages(source) {
  return [...new Set(errorTableRows(source)
    .filter(cells => cells.length === 4)
    .flatMap(cells => [...cells[1].matchAll(/`([^`]{12,})`/g)].map(match => match[1])))];
}

// The reason codes of a section's error tables, so a pasted `reason` finds
// its row.
function errorReasons(source) {
  return [...new Set(errorTableRows(source)
    .flatMap(cells => [...cells[0].matchAll(/`([a-z][a-z0-9-]*)`/g)].map(match => match[1])))];
}

// The messages the library throws, as templates (an interpolation is <value>),
// read from every `new Error(...)`, `new TypeError(...)` and `new RangeError(...)`
// in src. The page tables document the long messages by reason, and any text
// shaped like a message reaches them; a message that is not shaped like one
// ("Table requires columns.") is carried by the index for the reason table.
const ERROR_CLASSES = new Set(["Error", "TypeError", "RangeError"]);
const SHORT_MESSAGE_WORDS = 5;

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory()
    ? sourceFiles(path.join(directory, entry.name))
    : entry.name.endsWith(".js") ? [path.join(directory, entry.name)] : []))).flat().sort();
}

function messageTemplate(node) {
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral") {
    return node.quasis.map(quasi => quasi.value.cooked ?? quasi.value.raw).join("<value>");
  }
  return undefined;
}

function visit(node, callback) {
  if (!node || typeof node.type !== "string") return;
  callback(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) for (const child of value) visit(child, callback);
    else if (value && typeof value.type === "string") visit(value, callback);
  }
}

export async function sourceErrorMessages() {
  const messages = new Set();
  for (const file of await sourceFiles(path.join(root, "src"))) {
    const source = await readFile(file, "utf8");
    if (!/new (?:Type|Range)?Error\(/.test(source)) continue;
    visit(Parser.parse(source, { ecmaVersion: "latest", sourceType: "module" }), node => {
      if (node.type !== "NewExpression" || !ERROR_CLASSES.has(node.callee.name)) return;
      const template = messageTemplate(node.arguments[0]);
      if (template !== undefined) messages.add(template.replace(/\s+/g, " ").trim());
    });
  }
  return [...messages].sort();
}

// A message the search page does not take for one by its shape (docs-search.js
// messageShaped: five or more words ending a sentence, or a quoted name), with
// at least two literal words to find it by.
export function unshapedMessage(template) {
  const literal = template.split("<value>").join(" ").split(/\s+/).filter(word => /[A-Za-z]/.test(word));
  const words = template.trim().split(/\s+/).length;
  const shaped = (words >= SHORT_MESSAGE_WORDS && /[.:!)]$/.test(template)) || /"[^"]*"/.test(template);
  return literal.length >= 2 && !shaped;
}

function heading(source) {
  const explicit = source.match(/\{#([A-Za-z][A-Za-z0-9_-]*)\}\s*$/)?.[1];
  const label = cleanText(source.replace(/\{#[A-Za-z][A-Za-z0-9_-]*\}\s*$/, ""));
  const id = explicit ?? label.toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  return { label, id };
}

function sourceSections(source) {
  const body = source.replace(/^---\n[\s\S]*?\n---\n+/, "");
  const sections = [];
  let current = { heading: undefined, body: [] };
  let fence;
  for (const line of body.split("\n")) {
    const marker = line.match(/^(```|~~~)/)?.[1];
    if (marker) {
      fence = fence === marker ? undefined : (fence ?? marker);
      current.body.push(line);
      continue;
    }
    const match = !fence && line.match(/^#{2,3}\s+(.+)$/);
    if (match) {
      sections.push(current);
      current = { heading: heading(match[1]), body: [] };
    } else if (!/^#\s+/.test(line)) {
      current.body.push(line);
    }
  }
  sections.push(current);
  return sections;
}

function summary(text) {
  if (text.length <= 200) return text;
  const shortened = text.slice(0, 189);
  const boundary = shortened.lastIndexOf(" ");
  return `${shortened.slice(0, boundary > 140 ? boundary : 189)}…`;
}

export async function buildDocSearchIndex() {
  const [
    pagesSource,
    catalogSource,
    actionCardsSource,
    pageMetadataSource,
    chartCatalogSource
  ] = await Promise.all([
    readFile(pagesFile, "utf8"),
    readFile(actionCatalogFile, "utf8"),
    readFile(actionCardsFile, "utf8"),
    readFile(pageMetadataFile, "utf8"),
    readFile(chartCatalogFile, "utf8")
  ]);
  const actions = JSON.parse(catalogSource).actions;
  const actionCards = JSON.parse(actionCardsSource).cards;
  const pageMetadata = JSON.parse(pageMetadataSource);
  const metadata = new Map(actions.map(action => [action.name, action]));
  const cards = new Map(actionCards.map(card => [card.name, card]));
  const chartMetadata = new Map();
  for (const chart of readDocChartCatalog(chartCatalogSource)) {
    chartMetadata.set(chart.url, chart);
    if (chart.recipe_url) chartMetadata.set(chart.recipe_url, chart);
  }
  const entries = [];

  for (const page of pageRegistry(pagesSource)) {
    const source = await readFile(await pathForUrl(page.url), "utf8");
    const sections = sourceSections(source);
    const pageSummary = pageMetadata[page.url]?.description ??
      frontMatter(source, "description") ?? cleanText(sections[0].body.join("\n"));
    const taskAliases = aliases(page.url);
    entries.push({
      pageTitle: page.title,
      url: page.url,
      kind: searchKind(page.url),
      ...(taskAliases.length ? { taskAliases } : {}),
      summary: summary(pageSummary),
      keywords: [
        page.title,
        ...chartKeywords(chartMetadata.get(page.url)),
        ...taskAliases,
        ...technicalKeywords(source)
      ]
    });
    for (const section of sections.slice(1)) {
      if (!section.heading?.id) continue;
      const actionName = section.heading.label.match(/^([A-Za-z][A-Za-z0-9]*)/)?.[1];
      const action = metadata.get(actionName);
      const card = cards.get(actionName);
      const sectionUrl = `${page.url}#${section.heading.id}`;
      const canonical = card?.route === sectionUrl;
      const namedType = page.url === "/reference/types/" && section.heading.id.startsWith("type-");
      const messages = errorMessages(section.body.join("\n"));
      const reasons = messages.length ? errorReasons(section.body.join("\n")) : [];
      const requests = page.url === HUB_URL && section.heading.label === HUB_TABLE
        ? hubRequests(source)
        : [];
      entries.push({
        pageTitle: page.title,
        sectionTitle: section.heading.label,
        url: sectionUrl,
        ...(requests.length ? { taskAliases: requests } : {}),
        ...(messages.length ? { messages } : {}),
        ...(reasons.length ? { reasons } : {}),
        ...(canonical ? { actionName } : {}),
        kind: searchKind(page.url, section.heading.label),
        summary: namedType ? "Declared TypeScript shape."
          : summary((canonical && card.summary) || cleanText(section.body.join("\n")) || pageSummary),
        keywords: namedType ? [section.heading.label] : action
          ? [
              action.name,
              action.layer,
              action.domain,
              ...(card?.authoringRoles ?? []),
              ...(card?.wraps ?? []),
              ...(card?.editableVia ?? []),
              ...(card?.intents ?? []),
              ...(card?.options.map(option => option.name) ?? []),
              ...technicalKeywords(section.body.join("\n")).slice(0, 48),
              ...chartKeywords(chartMetadata.get(`${page.url}#${section.heading.id}`)),
              ...aliases(page.url)
            ]
          : [
              page.title,
              section.heading.label,
              ...technicalKeywords(section.body.join("\n")).slice(0, page.url === "/reference/types/" ? 12 : 96),
              ...chartKeywords(chartMetadata.get(`${page.url}#${section.heading.id}`)),
              ...aliases(page.url)
            ]
      });
    }
  }
  const shortMessages = (await sourceErrorMessages()).filter(unshapedMessage);
  const reasonTable = entries.find(entry => entry.url === REASON_TABLE_URL);
  if (!reasonTable) throw new Error(`The search index needs the reason table at ${REASON_TABLE_URL}.`);
  reasonTable.messages = [...new Set([...(reasonTable.messages ?? []), ...shortMessages])];
  return entries.map(entry => ({
    ...entry,
    keywords: [...new Set(entry.keywords)].slice(0, entry.actionName ? 32 : 20)
  }));
}

export async function generateDocSearchIndex({ check = false } = {}) {
  const expected = `${JSON.stringify(await buildDocSearchIndex())}\n`;
  if (check) {
    const current = await readFile(outputFile, "utf8");
    if (current !== expected) {
      throw new Error("Generated documentation search index is stale. Run npm run docs:search.");
    }
    return;
  }
  await writeFile(outputFile, expected);
  process.stdout.write("generated compact documentation search index\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await generateDocSearchIndex({ check: process.argv.includes("--check") });
}
