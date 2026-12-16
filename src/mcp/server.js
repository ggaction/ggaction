import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ErrorCode,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ListToolsRequestSchema,
  McpError,
  ReadResourceRequestSchema
} from "@modelcontextprotocol/sdk/types.js";

import {
  docsFallbackResources,
  KNOWLEDGE_PACKAGE_VERSION,
  KnowledgeResourceError,
  listKnowledgeResources,
  listKnowledgeResourceTemplates,
  readKnowledgeResource,
  SEARCH_TOOL,
  SEARCH_TOOL_NAME,
  searchGgactionText
} from "./adapter.js";

// The server is the package's: it answers from the knowledge files of this
// version, so it reports this version.
const SERVER_INFO = Object.freeze({ name: "ggaction", version: KNOWLEDGE_PACKAGE_VERSION });

function toolError(error) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [{ type: "text", text: JSON.stringify({ error: message }) }],
    isError: true
  };
}

function validateToolArguments(args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    throw new TypeError("search_ggaction arguments must be an object with one query string.");
  }
  const names = Object.keys(args);
  if (!names.includes("query") || names.some(name => !["query", "program"].includes(name))) {
    throw new TypeError("search_ggaction accepts exactly one argument: query, and optionally program (an editable snapshot).");
  }
  if (Object.hasOwn(args, "program") && (typeof args.program !== "string" || args.program.length === 0)) {
    throw new TypeError("search_ggaction program must be an editable snapshot string from serializeProgram.");
  }
  return args;
}

export function createGgactionMcpServer() {
  const server = new Server(SERVER_INFO, {
    capabilities: { tools: {}, resources: {} },
    instructions: "Call search_ggaction once with only the exact user task, and for a change to an existing chart its editable snapshot as program; do not append dataset contents, code scaffolding, or evaluator instructions. Use authoring imports, initialization, prerequisites, and immutable steps in order. Treat unsupported entries as terminal limitations. Read only the resource URIs attached to unresolved entries. The server is read-only and does not execute chart code."
  });
  let allowedDocs = new Set();

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [SEARCH_TOOL]
  }));

  server.setRequestHandler(CallToolRequestSchema, async request => {
    if (request.params.name !== SEARCH_TOOL_NAME) {
      throw new McpError(ErrorCode.InvalidParams, `Unknown tool: ${request.params.name}`);
    }
    try {
      const { query, program } = validateToolArguments(request.params.arguments);
      const text = searchGgactionText(query, program === undefined ? {} : { program });
      const packet = JSON.parse(text);
      allowedDocs = new Set(docsFallbackResources(packet).map(resource => resource.uri));
      return { content: [{ type: "text", text }] };
    } catch (error) {
      allowedDocs = new Set();
      return toolError(error);
    }
  });

  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: listKnowledgeResources()
  }));

  server.setRequestHandler(ListResourceTemplatesRequestSchema, async () => ({
    resourceTemplates: listKnowledgeResourceTemplates()
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async request => {
    try {
      const resource = readKnowledgeResource(request.params.uri, {
        allowedDocs: [...allowedDocs]
      });
      return { contents: [resource] };
    } catch (error) {
      if (error instanceof KnowledgeResourceError) {
        throw new McpError(ErrorCode.InvalidParams, error.message);
      }
      throw error;
    }
  });

  return server;
}

export async function runGgactionMcpServer() {
  const server = createGgactionMcpServer();
  await server.connect(new StdioServerTransport());
  return server;
}
