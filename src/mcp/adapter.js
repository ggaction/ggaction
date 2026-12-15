import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { searchGgaction } from "../../knowledge/task-resolver.js";
import { deserializeProgram } from "../persistence.js";
import { listPlots, listResources } from "../inspection.js";

const MAX_PROGRAM_CHARACTERS = 4_000_000;

const packageRoot = fileURLToPath(new URL("../../", import.meta.url));
const cardsArtifact = JSON.parse(readFileSync(
  path.join(packageRoot, "knowledge/action-cards.json"),
  "utf8"
));
const resourcesArtifact = JSON.parse(readFileSync(
  path.join(packageRoot, "knowledge/mcp-resources.json"),
  "utf8"
));

const cards = new Map(cardsArtifact.cards.map(card => [card.name, card]));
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

// The chart a change is written against, as inspection reads it: each plot
// and resource by id with the calls that edit and remove it.
function chartOf(snapshot) {
  const program = deserializeProgram(snapshot);
  return {
    plots: listPlots(program).map(plot => ({ id: plot.id, ...(plot.kind === undefined ? {} : { kind: plot.kind }),
      ...(plot.childPath === undefined ? {} : { childPath: plot.childPath }), roles: plot.roles, edit: plot.edit })),
    resources: listResources(program).filter(entry => entry.kind !== "plot").map(entry => ({ kind: entry.kind, id: entry.id,
      ...(entry.childPath === undefined ? {} : { childPath: entry.childPath }),
      ...(entry.edit === undefined ? {} : { edit: entry.edit }), ...(entry.remove === undefined ? {} : { remove: entry.remove }),
      address: entry.address }))
  };
}

export function searchGgactionText(query, { program } = {}) {
  const packet = searchGgaction(query);
  return JSON.stringify(program === undefined ? packet : { ...packet, chart: chartOf(program) });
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
