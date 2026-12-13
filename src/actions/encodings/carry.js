import { APPEARANCE_MARK_TYPES, POSITION_ENCODING_CHANNELS } from "../../core/vocabulary.js";
import { getErrorDetails } from "../../core/diagnostics.js";
import { authoredStateNotKept } from "../../core/authoredState.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { CHANNEL_METHODS } from "./channels.js";

// An owner that is rebuilt from its options derives its position channels from
// its roles. Every other channel is a decision somebody made about the mark:
// either the owner's own options (its "series" or "color") or an encoding the
// author appended afterwards. This module carries the second kind across a
// rebuild, for any channel and any owner, so no facade keeps its own list.
//
// The two kinds are told apart by what the owner's unrevised options produce
// (the baseline): a channel the live mark has but the baseline lacks was
// appended; one the baseline has but the live mark lacks was removed.

const ROLE_CHANNELS = new Set([...POSITION_ENCODING_CHANNELS, "r", "parallel"]);

function authorable(record) {
  return Object.fromEntries(Object.entries(record ?? {}).filter(([channel, value]) =>
    !ROLE_CHANNELS.has(channel) && value?.inferredFrom === undefined));
}

function same(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

/** The non-position bindings of one layer, and the scales they read. */
export function captureLayerEncodings(program, layer) {
  const encoding = authorable(layer.encoding);
  const conditionals = authorable(layer.conditionals);
  const scales = Object.fromEntries(Object.values(encoding)
    .map(value => value?.scale)
    .filter(id => typeof id === "string")
    .map(id => [id, findSemanticScale(program, id)])
    .filter(([, definition]) => definition !== undefined));
  return { encoding, conditionals, scales };
}

// A scale that outlived the rebuild keeps its authored definition; one that was
// released with the mark is declared again as its author left it.
function scaleRequest(program, id, definition) {
  if (definition === undefined || findSemanticScale(program, id) !== undefined) return { id };
  return Object.fromEntries(Object.entries(definition).filter(([, value]) => value !== "auto"));
}

// A stored binding back in the words its encoder accepts: a scale by id (or as
// declared), and a constant under `value` (layers keep it as `datum`).
function encodingRequest(program, stored, scales) {
  if (stored === null || typeof stored !== "object" || Array.isArray(stored)) return stored;
  const { scale, datum, ...rest } = stored;
  return {
    ...rest,
    ...(Object.hasOwn(stored, "datum") ? { value: datum } : {}),
    ...(typeof scale === "string" ? { scale: scaleRequest(program, scale, scales[scale]) } : {})
  };
}

function conditionalRequest(program, definition, scales) {
  return {
    conditions: definition.conditions.map(condition => ({
      when: condition.when,
      value: encodingRequest(program, condition.value, scales)
    })),
    otherwise: encodingRequest(program, definition.otherwise, scales)
  };
}

function supports(layer, channel) {
  const types = APPEARANCE_MARK_TYPES[CHANNEL_METHODS[channel]];
  return types === undefined || types.has?.(layer.mark?.type) || types.includes?.(layer.mark?.type);
}

function notKept(operation, id, channel, kind, error) {
  const method = CHANNEL_METHODS[channel];
  return authoredStateNotKept(operation, {
    what: `the ${channel} ${kind} of "${id}"`, cause: error, target: id, channel,
    guidance: `Bind it to a field of the revised plot with ${method}({ target: "${id}", field }) or release it with ` +
      `removeEncoding({ target: "${id}", channel: "${channel}" }) before this edit.`,
    reason: "encoding-not-kept", use: "removeEncoding"
  });
}

// The field an encoding reads must still be a column of the rebuilt mark's
// data; say so in those words instead of the encoder's row-level complaint.
function assertFieldAvailable(program, layer, stored) {
  if (typeof stored?.field !== "string") return;
  const rows = findDataset(program, layer.data)?.values;
  if (!Array.isArray(rows) || rows.length === 0 || rows.some(row => Object.hasOwn(row, stored.field))) return;
  throw new Error(`Field "${stored.field}" is not in the data the revised plot draws.`);
}

// A stored encoding holds what its encoder resolved beside what it was asked
// (a field's type, say). An encoder that does not take a resolved property as
// an option resolves it again, so the request is made without that property.
function replay(program, method, request) {
  let args = request;
  for (let attempts = Object.keys(request).length; attempts > 0; attempts -= 1) {
    try {
      return program[method](args);
    } catch (error) {
      const details = getErrorDetails(error);
      const key = details?.code === "invalid-option" ? details.optionPath : undefined;
      if (typeof key !== "string" || ["target", "field", "value"].includes(key) || !Object.hasOwn(args, key)) throw error;
      const { [key]: _resolved, ...rest } = args;
      void _resolved;
      args = rest;
    }
  }
  return program[method](args);
}

function decide({ captured, rebuilt, baseline, revised, channel }) {
  if (revised.includes(channel) || same(captured, rebuilt)) return "leave";
  if (baseline === undefined) return captured === undefined ? "leave" : "keep";
  // The edit changed what the owner's own options produce: the edit decides.
  if (!same(rebuilt, baseline.value)) return "leave";
  return captured === undefined ? "release" : "keep";
}

/**
 * Hand the author's bindings back to rebuilt layers. `part` is "encoding" or
 * "conditionals"; `baseline` lazily returns the program the unrevised owner
 * rebuilds to, or undefined when the owner is not rebuilt from its own options
 * (a changed mark type), in which case every earlier binding the new mark can
 * express is kept.
 */
export function restoreLayerEncodings(program, layers, operation, { part, revised = [], baseline } = {}) {
  let next = program;
  const baselineLayer = id => {
    const reference = baseline?.();
    return reference === undefined ? undefined : { layer: findLayer(reference, id) };
  };
  for (const captured of layers) {
    const before = captured.bindings?.[part] ?? {};
    const channels = new Set([
      ...Object.keys(before),
      ...Object.keys(authorable(findLayer(next, captured.id)?.[part]))
    ]);
    for (const channel of channels) {
      const layer = findLayer(next, captured.id);
      if (layer === undefined) break;
      const rebuilt = authorable(layer[part])[channel];
      if (same(before[channel], rebuilt)) continue;
      const base = baselineLayer(captured.madeId ?? captured.id);
      const verdict = decide({
        captured: before[channel], rebuilt, revised, channel,
        baseline: base === undefined ? undefined : { value: authorable(base.layer?.[part])[channel] }
      });
      if (verdict === "leave") continue;
      if (verdict === "release") {
        next = next.removeEncoding({ target: captured.id, channel });
        continue;
      }
      // A changed mark type keeps the bindings both types can express.
      if (captured.markType !== layer.mark?.type && !supports(layer, channel)) continue;
      const method = CHANNEL_METHODS[channel];
      if (method === undefined) continue;
      const kind = part === "encoding" ? "encoding" : "conditional encoding";
      try {
        if (part === "encoding") assertFieldAvailable(next, layer, before[channel]);
      } catch (error) {
        throw notKept(operation, captured.id, channel, kind, error);
      }
      try {
        next = replay(next, method, {
          target: captured.id,
          ...(part === "encoding"
            ? encodingRequest(next, before[channel], captured.bindings.scales)
            : conditionalRequest(next, before[channel], captured.bindings.scales))
        });
      } catch (error) {
        // A mark of another type that refuses the channel has no place for it.
        if (captured.markType !== layer.mark?.type) continue;
        throw notKept(operation, captured.id, channel, kind, error);
      }
    }
  }
  return next;
}
