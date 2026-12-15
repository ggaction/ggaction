import {
  cloneAndFreeze,
  freezeOwned,
  isOwned,
  isPlainObject
} from "./immutable.js";
import { removeMaterializationConfig } from "./materializationState.js";

export function ownProgramState(value) {
  return isOwned(value) ? value : cloneAndFreeze(value);
}

export function ownChildPrograms(children, ProgramClass) {
  if (!isPlainObject(children)) {
    throw new TypeError("ChartProgram children must be a plain object.");
  }
  if (isOwned(children)) return children;
  const owned = {};
  for (const [id, program] of Object.entries(children)) {
    if (typeof id !== "string" || id.length === 0) {
      throw new TypeError("ChartProgram child IDs must be non-empty strings.");
    }
    if (!(program instanceof ProgramClass)) {
      throw new TypeError(`ChartProgram child "${id}" must be a ChartProgram.`);
    }
    Object.defineProperty(owned, id, { value: program, enumerable: true });
  }
  return freezeOwned(owned);
}

// Semantic entries, resolved scale caches, and physical current-resource IDs
// are removed by editSemantic. A logical data owner also retains its own ID
// and replay configuration; release those non-semantic references after the
// domain's dependency validation and before the primitive deletion.
export function releaseNamedResourceOwnership(program, { kind, id, dataOwner }) {
  if (kind !== "data") return program;
  let materializationConfigs = dataOwner === undefined
    ? program.materializationConfigs
    : removeMaterializationConfig(
        program.materializationConfigs,
        ["data", dataOwner.family, dataOwner.owner]
      ).value;
  materializationConfigs = removeMaterializationConfig(
    materializationConfigs,
    ["calculations", "datasets", dataOwner?.current ?? id]
  ).value;
  materializationConfigs = removeMaterializationConfig(
    materializationConfigs,
    ["regressionFits", dataOwner?.current ?? id]
  ).value;
  materializationConfigs = removeMaterializationConfig(
    materializationConfigs,
    ["rowProvenance", dataOwner?.current ?? id]
  ).value;
  const context = (program.context.currentData === id || dataOwner?.current === id && program.context.currentData === dataOwner?.owner)
    ? freezeOwned({ ...program.context, currentData: undefined })
    : program.context;
  if (context === program.context && materializationConfigs === program.materializationConfigs) return program;
  return program._clone({ context, materializationConfigs });
}

// Scoped planners temporarily annotate context. Restore only those keys after
// the action so genuine target/data context changes survive, and absent keys
// remain absent in persistence rather than becoming serialized undefined tags.
export function restoreProgramContextKeys(program, reference, keys) {
  const context = { ...program.context };
  for (const key of keys) {
    if (Object.hasOwn(reference.context, key)) context[key] = reference.context[key];
    else delete context[key];
  }
  return program._clone({ context: freezeOwned(context) });
}


// Shared read-only admission for consumers that need settled native meaning.
// Callers retain their own ChartProgram class check and domain-specific message.
export function requireClosedProgramState(program, label) {
  const pending = [program], seen = new WeakSet();
  while (pending.length) {
    const current = pending.pop();
    if (seen.has(current)) continue;
    if (!Object.isFrozen(current)) throw new TypeError(`${label} requires an immutable ChartProgram.`);
    for (const key of ["graphicSpec", "semanticSpec", "materializationConfigs", "resolvedScales", "children", "compositionSpec", "actionStack"]) {
      const descriptor = Object.getOwnPropertyDescriptor(current, key);
      if (descriptor === undefined || !Object.hasOwn(descriptor, "value") ||
          !(key === "compositionSpec" && descriptor.value === undefined) && !isOwned(descriptor.value)) {
        throw new TypeError(`${label} requires immutable own program state.`);
      }
    }
    if (current.actionStack.length !== 0) throw new Error(`${label} requires a closed action stack.`);
    seen.add(current);
    pending.push(...Object.values(current.children));
  }
}
