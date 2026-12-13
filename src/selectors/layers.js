import { annotateError } from "../core/diagnostics.js";
import { ownership } from "./markOwners.js";

export function findLayer(program, id) {
  return program.semanticSpec.layers.find(layer => layer.id === id);
}

export function findLayerMatching(program, predicate) {
  return program.semanticSpec.layers.find(predicate);
}

export function hasLayer(program, id) {
  return findLayer(program, id) !== undefined;
}

export function requireLayer(program, id, label = `Layer "${id}"`) {
  const layer = findLayer(program, id);
  if (layer === undefined) throw annotateError(new Error(`${label} does not exist.`), { code: "missing-resource", resourceId: id });
  return layer;
}

// A note about the chart rather than one of its marks.
function isChartNote(program, layer) {
  const config = program.markConfigs[layer.id];
  return layer.annotationAnchor !== undefined || config?.referenceAuthoring !== undefined ||
    config?.statisticalReference !== undefined;
}

// The layer an untargeted call edits. The mark made last is the default, so a
// mark can be styled right after it is created. A mark and what was added to
// explain it (its labels, stems and whiskers, annotations, reference lines)
// are one thing, though: when every eligible layer is one mark or belongs to
// it, the call edits that mark, so an appended edit means the same whatever
// was added before it. Returns undefined when nothing decides.
export function selectImplicitLayer(program, candidates, current = program.context.currentMark) {
  const selected = candidates.find(layer => layer.id === current);
  if (candidates.length > 1 && program.markConfigs !== undefined) {
    const owners = ownership(program);
    const rootOf = id => {
      const seen = new Set();
      let root = id;
      while (owners.has(root) && !seen.has(root)) { seen.add(root); root = owners.get(root); }
      return root;
    };
    const roots = new Set(candidates.filter(layer => !isChartNote(program, layer)).map(layer => rootOf(layer.id)));
    if (roots.size === 1) {
      const [root] = roots;
      const own = candidates.find(layer => layer.id === root);
      if (own !== undefined) return own;
    }
  }
  return selected ?? (candidates.length === 1 ? candidates[0] : undefined);
}

export function resolveEligibleLayer(program, {
  target,
  predicate,
  label,
  targetOption = "target",
  current = program.context.currentMark
}) {
  const candidates = program.semanticSpec.layers.filter(predicate);
  if (target !== undefined) {
    const selected = candidates.find(layer => layer.id === target);
    if (selected === undefined) {
      const existing = findLayer(program, target);
      // A target that exists but is another kind of mark says what it is.
      const actual = existing?.mark?.type === undefined ? "" : ` "${target}" is ${/^[aeiou]/.test(existing.mark.type) ? "an" : "a"} ${existing.mark.type} mark.`;
      throw annotateError(new Error(`Unknown ${label} ${targetOption} "${target}".${actual}`), {
        code: existing ? "incompatible-resource" : "missing-resource", resourceId: target, optionPath: targetOption,
        ...(existing?.mark?.type === undefined ? {} : { reason: "mark-type", markType: existing.mark.type }),
        ...(existing ? {} : { candidates: candidates.map(layer => layer.id) })
      });
    }
    return selected;
  }
  const selected = selectImplicitLayer(program, candidates, current);
  if (selected !== undefined) return selected;
  if (candidates.length === 0) throw annotateError(new Error(`${label} requires an eligible layer.`), { code: "missing-resource", optionPath: targetOption });
  throw annotateError(new Error(`${label} ${targetOption} is ambiguous; provide ${targetOption}.`), { code: "ambiguous-resource", optionPath: targetOption, candidates: candidates.map(layer => layer.id) });
}

// Configured composite plots retain their established owner errors while sharing
// the explicit/current/unique resolution order.
export function resolveConfiguredOwner(program, requested, {
  config, operation, kind, article = "a", materialized = false, missing, ambiguous
}, validateUserId) {
  const eligible = program.semanticSpec.layers.filter(layer => {
    const value = program.markConfigs[layer.id]?.[config];
    return materialized ? value?.materialized === true : value !== undefined;
  });
  const id = requested === undefined ? program.context.currentMark
    : validateUserId(requested, `${kind[0].toUpperCase() + kind.slice(1)}-plot owner id`);
  const owner = eligible.find(layer => layer.id === id);
  if (owner !== undefined) return owner;
  if (requested !== undefined) throw new Error(`Unknown ${kind}-plot owner "${id}".`);
  if (eligible.length === 1) return eligible[0];
  if (eligible.length === 0) throw new Error(missing ?? `${operation} requires ${article} ${kind} plot.`);
  throw new Error(ambiguous ?? `${operation} target is ambiguous; provide target.`);
}
