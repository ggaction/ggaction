import { annotateError, getErrorDetails } from "./diagnostics.js";

// One word per role. Actions name the same role with neighbouring words (an
// edit names what it edits `target`, a create names what it makes `id`; one
// action reads its rows from `data`, another from `source`), and an author
// writing a call without reading the others will use either. This table is
// the one place those neighbours are said; the action wrapper reads it when an
// action refuses a word it does not know, so no action keeps a list of its own.
//
// A pair is read both ways: the word an action refused is tried as its
// neighbour, and the call stands when the action knows that one.
const NEIGHBOUR_PAIRS = Object.freeze([
  ["id", "target"],
  ["data", "source"],
  ["value", "datum"],
  ["strokeWidth", "lineWidth"],
  ["step", "binStep"],
  ["boundaries", "binBoundaries"]
]);

const NEIGHBOURS = new Map();
for (const [left, right] of NEIGHBOUR_PAIRS) {
  NEIGHBOURS.set(left, [...(NEIGHBOURS.get(left) ?? []), right]);
  NEIGHBOURS.set(right, [...(NEIGHBOURS.get(right) ?? []), left]);
}

// A word one action reads as an option is a call of its own elsewhere: how a
// colour's series share their band is said once, by layoutSeries. The legacy
// stack words map to its modes as layoutSeries already maps them.
const LEGACY_STACK_MODES = Object.freeze({ zero: "stack", normalize: "fill", center: "center", true: "stack", false: "overlay", null: "overlay" });
const ROUTES = Object.freeze({
  layout: Object.freeze({ action: "layoutSeries", option: "mode" }),
  stack: Object.freeze({ action: "layoutSeries", option: "mode", values: LEGACY_STACK_MODES })
});

/** The words an author may have meant by `key`, in the order they are tried. */
export function neighbouringOptionNames(key, operation) {
  // A create names what it makes `id`; its `target` can only be the mark it
  // is about, which a create calls its `source` (the mark labels attach to).
  const named = [...(NEIGHBOURS.get(key) ?? []),
    ...(key === "target" && /^create[A-Z]/.test(operation ?? "") ? ["source"] : [])];
  // A plural of a part (`bars`, `points`, `labels`) and its singular name one part.
  const number = key.endsWith("s") && key.length > 2 ? key.slice(0, -1) : `${key}s`;
  return [...named, number];
}

/** The call that says `key` on its own, when another action owns that word. */
export function optionRoute(key) {
  return ROUTES[key];
}

const UNKNOWN = /^Unknown ((?:create|edit|encode|remove|layout|apply|filter|order|switch|reorder|replace|insert|bind|set|select|highlight|jitter|pack|fit|facet)\w*) option "([^"]+)"\./;

/**
 * The option an action refused as unknown, when the refusal is the action's
 * own word check on a key the author wrote at the top of the call.
 */
export function refusedOptionName(error, args) {
  const details = getErrorDetails(error);
  // The unknown word itself, not another refusal that names an option.
  if (details?.code !== "invalid-option" || ![undefined, "unknown-option"].includes(details.reason)) return undefined;
  const key = unknownOptionOf(error, details);
  return key === undefined || !Object.hasOwn(args, key) ? undefined : key;
}

// The word an action said it does not know: typed so at its source, or said
// in the validator's own sentence.
function unknownOptionOf(error, details) {
  if (typeof details.optionPath !== "string") return undefined;
  if (details.reason === "unknown-option") return details.optionPath.includes(".") ? undefined : details.optionPath;
  return UNKNOWN.exec(error?.message ?? "")?.[2] === details.optionPath ? details.optionPath : undefined;
}

/** Whether `error` is the action refusing `key` as a word it does not know. */
export function refusesOptionName(error, key) {
  const details = getErrorDetails(error);
  return details?.code === "invalid-option" && unknownOptionOf(error, details) === key;
}

/** Both a word and its neighbour were written: the action takes one of them. */
export function optionSaidTwice(error, operation, key, canonical) {
  return annotateError(new error.constructor(
    `${error.message} ${operation} names it "${canonical}", and "${canonical}" is given too: ` +
    `say it once, as ${operation}({ ${canonical}: ... }).`, { cause: error }),
  { code: "invalid-option", reason: "option-renamed", action: operation, optionPath: key, candidates: [canonical], use: operation });
}

/** The value a routed word carries, in the words of the action that owns it. */
export function routedOptionValue(route, value) {
  if (route.values === undefined) return value;
  const key = value === null ? "null" : String(value);
  return Object.hasOwn(route.values, key) ? route.values[key] : value;
}
