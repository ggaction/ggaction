import { ChartProgram } from "../../src/core/ChartProgram.js";
import { programTraceOwners } from "./program-traces.js";

// Which calls of a built chart still show in the chart it ends as.
//
// A call is witnessed when at least one value it set (or a resource it
// removed) is still that value in the final chart, or when an object it made
// (a resource, an encoding, a legend block) is still there, whatever later
// edits set its values to. The values compared are the
// chart's recorded state: its meaning (semanticSpec), the settings
// materialization reads, its composition and its children; a call that changed
// none of them is compared on its drawn output (graphicSpec). A call on a
// resource that a later call removes, and an edit that a later call reverts or
// removes, leave nothing in the final chart and are not witnessed.
//
// The state before and after each call is the program the call returned: while
// the chart is built, every program completed with no action still open is
// kept by the trace node of its last call. A trace node
// is shared by identity with every program built from it, also when that
// program becomes a composition child, so each call of the final chart (and of
// each of its children) finds the program it gave and the one before it.

const STATE_KEYS = Object.freeze(["semanticSpec", "materializationConfigs", "compositionSpec"]);
const LARGE = 64;
export const ABSENT = Symbol("absent");

const tokens = new WeakMap();
let nextToken = 0;
const identity = value => {
  if (!tokens.has(value)) tokens.set(value, `#${nextToken += 1}`);
  return tokens.get(value);
};

const flattened = new WeakMap();
function flatten(value) {
  if (value === null || typeof value !== "object") return new Map([["", value]]);
  if (flattened.has(value)) return flattened.get(value);
  const leaves = new Map();
  if (Array.isArray(value) && value.length > LARGE) {
    leaves.set("", identity(value));
  } else {
    const entries = Array.isArray(value)
      ? value.map((item, index) => [typeof item?.id === "string" ? `@${item.id}` : String(index), item])
      : Object.entries(value);
    if (entries.length === 0) leaves.set("", Array.isArray(value) ? "[]" : "{}");
    for (const [key, item] of entries) {
      for (const [path, leaf] of flatten(item)) leaves.set(path === "" ? key : `${key}.${path}`, leaf);
    }
  }
  flattened.set(value, leaves);
  return leaves;
}

function stateLeaves(program, keys) {
  const leaves = new Map();
  if (program === undefined) return leaves;
  for (const key of keys) {
    for (const [path, leaf] of flatten(program[key] ?? null)) leaves.set(`${key}.${path}`, leaf);
  }
  if (keys !== GRAPHIC_KEYS) {
    for (const id of Object.keys(program.children ?? {})) leaves.set(`children.${id}`, "child");
  }
  return leaves;
}
const GRAPHIC_KEYS = Object.freeze(["graphicSpec"]);

function changedLeaves(before, after, keys) {
  const was = stateLeaves(before, keys), now = stateLeaves(after, keys), changed = new Map();
  for (const [path, leaf] of now) if (!was.has(path) || was.get(path) !== leaf) changed.set(path, leaf);
  for (const path of was.keys()) if (!now.has(path)) changed.set(path, ABSENT);
  return changed;
}

// Trace node of a top-level call -> the program that call returned. Weak, so
// recorded programs go when the charts that hold their calls go.
const returned = new WeakMap();
let recording = false;

/**
 * Starts recording, for the rest of this process, the program every top-level
 * call returns. Importing this module starts it, so a test that imports it
 * before the modules that build charts (ES modules run in import order) also
 * sees the charts those modules build when they load. A program is complete when its constructor freezes it, so the
 * hook is on Object.freeze: the library's program classes, registries and
 * method identities stay untouched. Start it before the charts are built (also
 * before importing modules that build charts when they load).
 */
export function recordCalls() {
  if (recording) return;
  recording = true;
  const freeze = Object.freeze;
  Object.freeze = function recordingFreeze(value) {
    const frozen = freeze(value);
    if (value instanceof ChartProgram && value.actionStack?.length === 0) {
      const last = value.trace?.children?.at(-1);
      if (last !== undefined) returned.set(last, value);
    }
    return frozen;
  };
}

// The values a call changed, and whether the final chart still shows one:
// `{ witnessed, changed: [[path, value the call set, final value]] }`.
export function callEffect(before, after, final) {
  for (const keys of [STATE_KEYS, GRAPHIC_KEYS]) {
    const changed = changedLeaves(before, after, keys);
    if (changed.size === 0) continue;
    const finalLeaves = stateLeaves(final, keys);
    const containers = new Set();
    for (const path of stateLeaves(before, keys).keys()) {
      for (let end = path.lastIndexOf("."); end > 0; end = path.lastIndexOf(".", end - 1)) containers.add(path.slice(0, end));
    }
    // A leaf in an object the call made (a new resource, encoding, block) is
    // kept while it is there, whatever later edits set it to.
    const created = path => path.lastIndexOf(".") > 0 && !containers.has(path.slice(0, path.lastIndexOf(".")));
    const rows = [...changed].map(([path, leaf]) => [path, leaf, finalLeaves.has(path) ? finalLeaves.get(path) : ABSENT]);
    return {
      witnessed: rows.some(([path, leaf, now]) => leaf === now || (leaf !== ABSENT && now !== ABSENT && created(path))),
      changed: rows
    };
  }
  return { witnessed: false, changed: [] };
}

/**
 * Adds to `operations` every action whose call left an effect the final chart
 * (or the composition child it was made on) still shows, for a chart built
 * after recordCalls(). Returns per call what it changed (`calls`) and the calls
 * whose program is not known (`unseen`: made before recording started); the
 * call after an unseen one has no known program before it and is not judged.
 */
export function witnessedOperations(program, operations = new Set()) {
  if (!recording) throw new Error("witnessedOperations needs recordCalls() before the chart is built.");
  const unseen = [], calls = [];
  for (const owner of programTraceOwners(program)) {
    let before = undefined, known = true;
    for (const call of owner.trace?.children ?? []) {
      const after = returned.get(call);
      if (after === undefined) { unseen.push(call.op); known = false; continue; }
      if (known) {
        const effect = callEffect(before, after, owner);
        calls.push({ op: call.op, args: call.args, ...effect });
        if (effect.witnessed) operations.add(call.op);
      }
      before = after;
      known = true;
    }
  }
  return { unseen, calls };
}

recordCalls();
