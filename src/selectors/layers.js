import { hasAction } from "./programActions.js";
import { advisedError, annotateError, offerAlternatives } from "../core/diagnostics.js";
import { markEditAction, ownership, plotOwner } from "./markOwners.js";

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
export function isChartNoteLayer(program, layer) {
  const config = program.markConfigs[layer.id];
  return layer.annotationAnchor !== undefined || config?.referenceAuthoring !== undefined ||
    config?.statisticalReference !== undefined;
}

// The kinds of chart note a layer is, by the create action that made it: a
// statistical reference is drawn as a reference line or band, so it is both.
// An annotation is a text mark with constant text, or one anchored to the screen.
export function chartNoteKinds(program, layer) {
  const config = program.markConfigs?.[layer.id];
  const kinds = [];
  const reference = config?.referenceAuthoring !== undefined || config?.statisticalReference !== undefined;
  if (reference && layer.mark?.type === "rule") kinds.push("referenceLine");
  if (reference && layer.mark?.type === "rect") kinds.push("referenceBand");
  if (config?.statisticalReference !== undefined) kinds.push("statisticalReference");
  if (layer.mark?.type === "text" && (layer.annotationAnchor !== undefined ||
      Object.hasOwn(layer.encoding?.text ?? {}, "datum"))) kinds.push("annotation");
  return kinds;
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
    const roots = new Set(candidates.filter(layer => !isChartNoteLayer(program, layer)).map(layer => rootOf(layer.id)));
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
  current = program.context.currentMark,
  makes = []
}) {
  const candidates = program.semanticSpec.layers.filter(predicate);
  if (target !== undefined) {
    const selected = candidates.find(layer => layer.id === target);
    if (selected === undefined) {
      const existing = findLayer(program, target);
      // A target that exists but is another kind of mark says what it is.
      const actual = existing?.mark?.type === undefined ? "" : ` "${target}" is ${/^[aeiou]/.test(existing.mark.type) ? "an" : "a"} ${existing.mark.type} mark.`;
      throw offerAlternatives(annotateError(new Error(`Unknown ${label} ${targetOption} "${target}".${actual}`), {
        code: existing ? "incompatible-resource" : "missing-resource", resourceId: target, optionPath: targetOption,
        ...(existing?.mark?.type === undefined ? {} : { reason: "mark-type" }),
        ...(existing ? {} : { candidates: candidates.map(layer => layer.id) })
      }), candidates.length === 0 ? makes : []);
    }
    return selected;
  }
  const selected = selectImplicitLayer(program, candidates, current);
  if (selected !== undefined) return selected;
  if (candidates.length === 0) {
    // The chart's own mark is named with the call that edits it.
    // A style for the mark there is the editor of its own type of mark.
    const mark = current === undefined ? undefined : findLayer(program, current);
    const typed = mark?.mark?.type === undefined ? undefined : `edit${mark.mark.type[0].toUpperCase()}${mark.mark.type.slice(1)}Mark`;
    const other = mark === undefined ? undefined : hasAction(program, typed) ? current : plotOwner(program, current) ?? current;
    const use = other === undefined ? undefined : hasAction(program, typed) ? typed : markEditAction(program, other);
    // The actions that make a mark of an eligible type are offered besides,
    // for a request the mark's own editor does not take.
    throw offerAlternatives(annotateError(advisedError(`${label} requires an eligible layer, and this chart has none.`,
      use === undefined ? "" : ` Its mark "${other}" is edited with ${use}({ target: "${other}", ... }).`),
    { code: "missing-resource", reason: "missing-resource", optionPath: targetOption, candidates: [],
      ...(use === undefined ? {} : { use, target: other }) }), makes);
  }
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
  const candidates = eligible.map(layer => layer.id);
  if (requested !== undefined) {
    // A mark of another kind is named with the call that edits it.
    const other = findLayer(program, id) === undefined ? undefined : plotOwner(program, id);
    const use = other === undefined ? undefined : markEditAction(program, other);
    throw annotateError(advisedError(`Unknown ${kind}-plot owner "${id}".`,
      use === undefined || use === operation ? "" : ` "${other}" is edited with ${use}({ target: "${other}", ... }).`),
    { code: other === undefined ? "missing-resource" : "incompatible-resource", optionPath: "target", resourceId: id, candidates,
      ...(use === undefined || use === operation ? {} : { use, target: other }) });
  }
  if (eligible.length === 1) return eligible[0];
  if (eligible.length === 0) {
    // There is none to edit: the action that makes one is named.
    const create = typeof operation === "string" && /^edit[A-Z]/.test(operation) ? `create${operation.slice(4)}` : undefined;
    const use = create !== undefined && hasAction(program, create) ? create : undefined;
    throw annotateError(new Error((missing ?? `${operation} requires ${article} ${kind} plot.`) +
      (use === undefined ? "" : ` Make one with ${use}.`)),
    { code: "missing-resource", reason: "missing-resource", candidates: [], ...(use === undefined ? {} : { use }) });
  }
  throw annotateError(new Error(ambiguous ?? `${operation} target is ambiguous; provide target.`),
    { code: "ambiguous-resource", optionPath: "target", candidates });
}
