import { annotateError, unresolvedResource } from "../core/diagnostics.js";
import { requireStoredResource } from "./resources.js";

// The call that makes a layout of the input and method asked for: a calendar
// is laid out from rows, a flow from a graph by layoutFlow, any other graph
// by layoutGraph, and a hierarchy by layoutHierarchy.
function layoutMaker(inputKind, method) {
  if (inputKind === "data") return "createCalendarLayout";
  if (inputKind === "graph") {
    const methods = Array.isArray(method) ? method : [method];
    return methods.every(name => ["dag", "cyclic"].includes(name)) ? "layoutFlow" : "layoutGraph";
  }
  return "layoutHierarchy";
}

export function resolveLayoutResource(program, requested, inputKind, method, inputId) {
  const eligible = resource => resource.kind === "layout" && resource.inputs.length === 1 &&
    (inputKind === undefined || resource.inputs[0].kind === inputKind) &&
    (inputId === undefined || resource.inputs[0].id === inputId) &&
    (method === undefined || (Array.isArray(method) ? method.includes(resource.options.method) : resource.options.method === method));
  if (requested !== undefined) {
    const resource = requireStoredResource(program, { kind: "layout", id: requested });
    if (!eligible(resource)) throw annotateError(new Error("Layout has an incompatible input or method."), {
      code: "incompatible-resource", resourceId: resource.id
    });
    return resource;
  }
  const candidates = program.semanticSpec.resources.filter(eligible);
  const current = candidates.find(resource => resource.id === program.context.currentResources?.layout);
  if (current) return current;
  if (candidates.length !== 1) throw unresolvedResource("An explicit layout id is required unless one eligible resource exists.",
    candidates.map(resource => resource.id), { make: layoutMaker(inputKind, method) });
  return candidates[0];
}
