import { annotateError } from "../core/diagnostics.js";

export function findSemanticScale(program, id) {
  return program.semanticSpec.scales.find(scale => scale.id === id);
}

export function requireSemanticScale(program, id) {
  const scale = findSemanticScale(program, id);
  if (scale === undefined) {
    const ids = program.semanticSpec.scales.map(candidate => candidate.id);
    throw annotateError(new Error(`Unknown scale "${id}".${ids.length === 0 ? " This chart has no scales yet."
      : ` This chart has ${ids.map(value => `"${value}"`).join(", ")}.`}`),
    { code: "missing-resource", resourceId: id, candidates: ids });
  }
  return scale;
}

export function requireResolvedScale(program, id, type) {
  const scale = Object.hasOwn(program.resolvedScales, id) ? program.resolvedScales[id] : undefined;
  if (scale === undefined || (type !== undefined && scale.type !== type)) {
    throw annotateError(new Error(
      type === undefined
        ? `Unknown resolved scale "${id}".`
        : `Expected resolved ${type} scale "${id}".`
    ), { code: scale === undefined ? "missing-resource" : "incompatible-resource", resourceId: id });
  }
  return scale;
}

export function hasSemanticScaleReferences(spec, id) {
  const referenced = value => value !== null && typeof value === "object" && Object.entries(value).some(([key, child]) =>
    (key === "scale" && child === id) || (key === "scales" && Array.isArray(child) && child.includes(id)) || referenced(child));
  return referenced(spec.layers) || referenced(spec.guides);
}
