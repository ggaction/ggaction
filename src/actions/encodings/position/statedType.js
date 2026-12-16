import { registerRequestInvariant } from "../../../core/action.js";
import { isPlainObject } from "../../../core/immutable.js";
import { POSITION_ENCODING_CHANNELS } from "../../../core/vocabulary.js";
import { findLayer } from "../../../selectors/layers.js";
import { plotOwner } from "../../../selectors/markOwners.js";

// The type a position shows is the author's when they stated it for the field
// it shows (`encodeX({ field, fieldType })`, or a create request that names
// the type with the field); otherwise the library inferred it from the values.
// A field restated without a type keeps a stated type and re-infers an
// inferred one, through an encoder as through editPlot, so the result does
// not depend on which type an earlier field happened to have.
//
// What was stated is kept as the pair it was stated for
// (`statedTypes.<layer>.<channel>: { field, fieldType }`); it speaks only
// while the channel still shows that pair.

const STORE = "statedTypes";
const ENCODERS = Object.freeze(Object.fromEntries(POSITION_ENCODING_CHANNELS
  .map(channel => [`encode${channel === "radius" ? "R" : channel[0].toUpperCase() + channel.slice(1)}`, channel])));

function namesPair(value, encoding, depth = 0) {
  if (!isPlainObject(value) || depth > 2) return false;
  if (value.field === encoding.field && value.fieldType === encoding.fieldType) return true;
  return Object.values(value).some(inner => namesPair(inner, encoding, depth + 1));
}

/** Whether the type `layer` shows on `channel` was stated by the author for its field. */
export function statedFieldType(program, layer, channel) {
  const encoding = layer?.encoding?.[channel];
  if (typeof encoding?.field !== "string" || encoding.fieldType === undefined) return false;
  const stated = program.materializationConfigs?.[STORE]?.[layer.id]?.[channel];
  if (stated?.field === encoding.field && stated.fieldType === encoding.fieldType) return true;
  const record = program.materializationConfigs?.plots?.[plotOwner(program, layer.id)];
  return record !== undefined && namesPair(record.options, encoding);
}

export function recordStatedTypes(result, { source, operation, args }) {
  const channel = ENCODERS[operation];
  if (channel === undefined || !isPlainObject(args) || args.fieldType === undefined) return result;
  let next = result;
  for (const layer of result.semanticSpec.layers) {
    const encoding = layer.encoding?.[channel];
    if (typeof encoding?.field !== "string" || encoding.fieldType !== args.fieldType) continue;
    const before = findLayer(source, layer.id)?.encoding?.[channel];
    if (before?.field === encoding.field && before?.fieldType === encoding.fieldType &&
      result.materializationConfigs?.[STORE]?.[layer.id]?.[channel] !== undefined) continue;
    if (before === encoding) continue;
    next = next._withMaterializationConfig([STORE, layer.id, channel], { field: encoding.field, fieldType: encoding.fieldType });
  }
  return next;
}

registerRequestInvariant(recordStatedTypes);
