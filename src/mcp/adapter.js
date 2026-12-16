import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { actionCards, searchGgaction } from "../../knowledge/task-resolver.js";
import { deserializeProgram } from "../persistence.js";
import { describeAction, listPlots, listResources } from "../inspection.js";

const MAX_PROGRAM_CHARACTERS = 4_000_000;

const packageRoot = fileURLToPath(new URL("../../", import.meta.url));
const resourcesArtifact = JSON.parse(readFileSync(
  path.join(packageRoot, "knowledge/mcp-resources.json"),
  "utf8"
));

const cards = actionCards.byName;
const cardsArtifact = actionCards;
const recipes = new Map(resourcesArtifact.recipes.map(recipe => [recipe.id, recipe]));
const docs = new Map(resourcesArtifact.docs.map(section => [section.id, section]));

function unique(values) {
  return [...new Set(values)];
}

export const SEARCH_TOOL_NAME = "search_ggaction";
export const OVERVIEW_URI = "ggaction://overview";

export const SEARCH_TOOL = Object.freeze({
  name: SEARCH_TOOL_NAME,
  title: "Search ggaction authoring knowledge",
  description: "Resolve one complete ggaction chart request, for a new chart or for a change to the chart the caller already has, into a bounded ordered task packet with exact imports, authoring prerequisites, syntax-valid immutable steps, applied options, explicit placeholders and unmatched requirements, terminal unsupported constraints, and unresolved decisions. A change request returns the calls to append to the caller's program and no prerequisites.",
  inputSchema: Object.freeze({
    type: "object",
    additionalProperties: false,
    required: ["query"],
    properties: Object.freeze({
      query: Object.freeze({
        type: "string",
        minLength: 1,
        maxLength: 500,
        description: "The exact user chart-authoring request, including chart, encodings, guides, layout, and output format, or the exact change requested to an existing chart. Do not append dataset contents, code scaffolding, or evaluator instructions."
      }),
      program: Object.freeze({
        type: "string",
        minLength: 1,
        maxLength: MAX_PROGRAM_CHARACTERS,
        description: "Optional, for a change to an existing chart: its editable snapshot (serializeProgram from ggaction/persistence). The packet then lists the chart's plots and resources by id with the calls that edit and remove them, so each step can name its target. The snapshot is validated and read, never executed."
      })
    })
  }),
  annotations: Object.freeze({
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false
  })
});

export class KnowledgeResourceError extends Error {
  constructor(message) {
    super(message);
    this.name = "KnowledgeResourceError";
  }
}

function jsonResource(uri, value) {
  return Object.freeze({
    uri,
    mimeType: "application/json",
    text: JSON.stringify(value)
  });
}

function markdownResource(uri, value) {
  return Object.freeze({
    uri,
    mimeType: "text/markdown",
    text: `${value.text}\n\nCanonical public route: ${value.route}`
  });
}

function encodedUri(owner, id) {
  return `ggaction://${owner}/${encodeURIComponent(id)}`;
}

function parseResourceUri(uri) {
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new KnowledgeResourceError(`Invalid knowledge resource URI: ${uri}`);
  }
  if (parsed.protocol !== "ggaction:" || parsed.search || parsed.hash) {
    throw new KnowledgeResourceError(`Unsupported knowledge resource URI: ${uri}`);
  }
  const segments = parsed.pathname.split("/").filter(Boolean);
  return { owner: parsed.hostname, segments };
}

// A planned call's options, read from the call the plan writes. A value that
// is a placeholder (`values`) is not known until the caller binds it.
function callOptions(call) {
  const text = call.slice(call.indexOf("(") + 1, call.lastIndexOf(")")).trim();
  if (text.length === 0) return {};
  let json = "";
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "\"") {
      let close = text.indexOf("\"", index + 1);
      while (close > 0 && text[close - 1] === "\\") close = text.indexOf("\"", close + 1);
      if (close < 0) return undefined;
      json += text.slice(index, close + 1);
      index = close;
      continue;
    }
    const key = /^[A-Za-z_$][\w$]*(?=\s*:)/.exec(text.slice(index));
    if (key && /[{,]\s*$/.test(json)) {
      json += JSON.stringify(key[0]);
      index += key[0].length - 1;
      continue;
    }
    json += text[index];
  }
  try { return JSON.parse(json); } catch { return undefined; }
}

// Each planned step, tried on the caller's chart in order: what the chart
// answers to it, the plot it acts on, and when it is refused, the reason and
// the call the refusal names. A refused step is also named in `unresolved`.
function checkedSteps(program, packet) {
  let current = program;
  const steps = [], refused = [];
  packet.actionPlan.forEach((plan, index) => {
    if (plan.kind !== "action") return;
    const options = callOptions(packet.exactCalls[index]);
    if (options === undefined) {
      steps.push({ step: plan.step, name: plan.name, applicability: "needs-input",
        message: "The step holds a placeholder; bind it and the call can be tried." });
      return;
    }
    const description = describeAction(current, { action: plan.name, options });
    const failure = description.findings.find(finding => finding.severity === "error");
    const resolved = description.findings.find(finding => finding.code === "resolved-target");
    steps.push({ step: plan.step, name: plan.name, applicability: description.applicability,
      ...(resolved?.resource?.id === undefined ? {} : { target: resolved.resource.id }),
      ...(description.requirements.length === 0 ? {} : { requirements: description.requirements.map(entry => entry.optionPath) }),
      ...(failure === undefined ? {} : { reason: failure.reason, message: failure.message,
        ...(failure.use === undefined ? {} : { use: failure.use }),
        ...(failure.candidates === undefined ? {} : { candidates: failure.candidates }) }) });
    if (description.applicability === "supported") {
      current = current[plan.name](options);
      return;
    }
    refused.push({ constraint: `chart.step${plan.step}`,
      reason: `${plan.name} is ${description.applicability} on this chart${failure?.use === undefined ? "" : `; use ${failure.use}`}${
        failure?.message ? `: ${failure.message}` : "."}`.slice(0, 240),
      resources: ["ggaction://docs/action-reference"] });
  });
  return { steps, refused };
}

// The chart a change is written against, as inspection reads it: each plot
// and resource by id with the calls that edit and remove it, and each planned
// step as this chart answers it.
function chartOf(program, packet) {
  const { steps, refused } = checkedSteps(program, packet);
  return { refused, chart: {
    steps,
    plots: listPlots(program).map(plot => ({ id: plot.id, ...(plot.kind === undefined ? {} : { kind: plot.kind }),
      ...(plot.childPath === undefined ? {} : { childPath: plot.childPath }), roles: plot.roles, edit: plot.edit })),
    resources: listResources(program).filter(entry => entry.kind !== "plot").map(entry => ({ kind: entry.kind, id: entry.id,
      ...(entry.childPath === undefined ? {} : { childPath: entry.childPath }),
      ...(entry.edit === undefined ? {} : { edit: entry.edit }), ...(entry.remove === undefined ? {} : { remove: entry.remove }),
      address: entry.address }))
  } };
}

export function searchGgactionText(query, { program } = {}) {
  const packet = searchGgaction(query);
  if (program === undefined) return JSON.stringify(packet);
  const { chart, refused } = chartOf(deserializeProgram(program), packet);
  return JSON.stringify({ ...packet, unresolved: [...packet.unresolved, ...refused].slice(0, 30), chart });
}

export function docsFallbackResources(packet) {
  if (!packet || !Array.isArray(packet.unresolved) || packet.unresolved.length === 0) {
    return [];
  }
  for (const entry of packet.unresolved) {
    if (!Array.isArray(entry.resources) || entry.resources.length === 0) {
      throw new KnowledgeResourceError(
        `Unresolved constraint ${entry.constraint ?? "unknown"} has no explicit documentation resource.`
      );
    }
  }
  const resources = unique(packet.unresolved.flatMap(entry => entry.resources));
  return resources.map(uri => {
    const { owner, segments } = parseResourceUri(uri);
    if (owner !== "docs" || segments.length !== 1) {
      throw new KnowledgeResourceError(`Invalid unresolved documentation resource: ${uri}`);
    }
    const id = decodeURIComponent(segments[0]);
    const section = docs.get(id);
    if (!section) {
      throw new KnowledgeResourceError(`Unknown unresolved documentation resource: ${uri}`);
    }
    return Object.freeze({
      uri,
      name: section.title,
      description: `Read only for the unresolved constraint; public route ${section.route}.`,
      mimeType: "text/markdown"
    });
  });
}

export function listKnowledgeResources() {
  return [
    Object.freeze({
      uri: OVERVIEW_URI,
      name: resourcesArtifact.overview.title,
      description: "Small MCP-first routing instructions; no complete documentation preload.",
      mimeType: "application/json"
    }),
    ...resourcesArtifact.recipes.map(recipe => Object.freeze({
      uri: encodedUri("recipes", recipe.id),
      name: recipe.title,
      description: recipe.summary,
      mimeType: "application/json"
    }))
  ];
}

export function listKnowledgeResourceTemplates() {
  return [
    Object.freeze({
      uriTemplate: "ggaction://actions/{name}",
      name: "Exact compact action card",
      description: "Read one exact action card by current public action name.",
      mimeType: "application/json"
    }),
    Object.freeze({
      uriTemplate: "ggaction://docs/{section}",
      name: "Unresolved-only bounded documentation section",
      description: "Read only a section recommended by the latest search_ggaction unresolved result.",
      mimeType: "text/markdown"
    })
  ];
}

export function readKnowledgeResource(uri, { allowedDocs = [] } = {}) {
  if (uri === OVERVIEW_URI) {
    return jsonResource(uri, {
      schemaVersion: resourcesArtifact.schemaVersion,
      packageVersion: resourcesArtifact.packageVersion,
      title: resourcesArtifact.overview.title,
      text: resourcesArtifact.overview.text
    });
  }

  const { owner, segments } = parseResourceUri(uri);
  if (segments.length !== 1) {
    throw new KnowledgeResourceError(`Unknown knowledge resource URI: ${uri}`);
  }
  const id = decodeURIComponent(segments[0]);
  if (owner === "actions") {
    const card = cards.get(id);
    if (!card) throw new KnowledgeResourceError(`Unknown ggaction action: ${id}`);
    return jsonResource(uri, card);
  }
  if (owner === "recipes") {
    const recipe = recipes.get(id);
    if (!recipe) throw new KnowledgeResourceError(`Unknown ggaction recipe: ${id}`);
    return jsonResource(uri, {
      schemaVersion: resourcesArtifact.schemaVersion,
      packageVersion: resourcesArtifact.packageVersion,
      ...recipe,
      packet: searchGgaction(recipe.query)
    });
  }
  if (owner === "docs") {
    if (!new Set(allowedDocs).has(uri)) {
      throw new KnowledgeResourceError(
        "Documentation resources are available only when recommended by the latest unresolved search result."
      );
    }
    const section = docs.get(id);
    if (!section) throw new KnowledgeResourceError(`Unknown docs fallback section: ${id}`);
    return markdownResource(uri, section);
  }
  throw new KnowledgeResourceError(`Unknown knowledge resource URI: ${uri}`);
}

if (cardsArtifact.schemaVersion !== 3 || resourcesArtifact.schemaVersion !== 2) {
  throw new Error("MCP action cards must use schemaVersion 3 and resources must use schemaVersion 2.");
}
export const KNOWLEDGE_PACKAGE_VERSION = resourcesArtifact.packageVersion;

if (resourcesArtifact.packageVersion !== cardsArtifact.packageVersion) {
  throw new Error("MCP action cards and resources must use one packageVersion.");
}
