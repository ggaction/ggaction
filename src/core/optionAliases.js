import { hasAction } from "./programActions.js";
import { annotateError, getErrorDetails } from "./diagnostics.js";
import { isPlainObject } from "./immutable.js";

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
  ["boundaries", "binBoundaries"],
  // A mark's paint is its fill (or, on a line, its stroke); a guide's paint is its colour.
  ["color", "fill"],
  ["color", "stroke"],
  // A guide's words are its text; a legend calls its own `title`.
  ["text", "title"],
  // The direction of an order, or (as a list) the order itself. Read so only
  // for those values: a legend's `direction` is the way its items run.
  ["order", "direction", value => value === "ascending" || value === "descending"],
  ["order", "values", value => Array.isArray(value)],
  // A replayed call names its action as a `method`.
  ["action", "method"]
]);

// A word that groups options another action writes flat: `bin: { maxBins }`
// where an action takes `maxBins`, `predicate: { op, value }` where it takes
// `op` and `value`. Read both ways: the group's members written flat are the
// group, and the group written as an object is its members.
const OPTION_GROUPS = Object.freeze({
  bin: Object.freeze(["maxBins", "step", "boundaries"]),
  predicate: Object.freeze(["op", "value"]),
  where: Object.freeze(["op", "value"])
});

// One value set per option word. A value an action does not take is read as
// its neighbour the action does: the ways of leaving a missing value out
// (`skip`, `drop`, `omit`, a path's `break`), the sides of an alignment
// (`start` is `left`, `middle` is `center`). And `null`, the reset marker, is
// read as `"auto"`, the word every option with a default resets with.
const VALUE_NEIGHBOURS = Object.freeze({
  missing: Object.freeze([
    Object.freeze(["skip", "drop", "drop-row", "omit", "break"]),
    Object.freeze(["null", "empty"])
  ]),
  align: Object.freeze([
    Object.freeze(["center", "middle"]),
    Object.freeze(["left", "start"]),
    Object.freeze(["right", "end"])
  ])
});

// A pair may hold only for some values (a third entry says which).
// The table as data, for the vocabulary contract and inspection.
export const OPTION_VOCABULARY = Object.freeze({
  pairs: Object.freeze(NEIGHBOUR_PAIRS.map(([left, right, holds]) => Object.freeze({ words: Object.freeze([left, right]), valueBound: holds !== undefined }))),
  groups: OPTION_GROUPS,
  values: VALUE_NEIGHBOURS,
  resetMarker: Object.freeze({ written: null, readAs: "auto" })
});

const NEIGHBOURS = new Map();
const PAIR_VALUES = new Map();
for (const [left, right, holds] of NEIGHBOUR_PAIRS) {
  NEIGHBOURS.set(left, [...(NEIGHBOURS.get(left) ?? []), right]);
  NEIGHBOURS.set(right, [...(NEIGHBOURS.get(right) ?? []), left]);
  if (holds !== undefined) PAIR_VALUES.set(`${left}\u0000${right}`, holds).set(`${right}\u0000${left}`, holds);
}

function pairHolds(key, name, value) {
  const holds = PAIR_VALUES.get(`${key}\u0000${name}`);
  return holds === undefined || holds(value);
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

// `false` removes what an option makes: a part whose words are written
// `false` (`editXAxisTitle({ text: false })`) is the part removed, by the
// action that removes it.
const REMOVED_BY_FALSE = Object.freeze(["text", "title"]);

/**
 * The call that removes the part `operation` edits, when `key: false` asks
 * for that: the part's owner edited with the part `false`
 * (`editXAxis({ title: false })`), or the part's own remover (`removeTitle`).
 */
export function removalOf(program, operation, key, value) {
  if (value !== false || !REMOVED_BY_FALSE.includes(key)) return undefined;
  const [, owner, part] = /^edit([A-Z]\w*?)?(Title)$/.exec(operation) ?? [];
  if (part === undefined) return undefined;
  if (owner !== undefined && hasAction(program, `edit${owner}`)) {
    return { action: `edit${owner}`, options: { [part.toLowerCase()]: false } };
  }
  const remover = `remove${owner ?? ""}${part}`;
  return hasAction(program, remover) ? { action: remover, options: {} } : undefined;
}

// A colour written where a field or a colour is taken is a constant colour,
// as `encodeColor({ value })` takes it: a word naming a column of the data
// is that field, any other that reads as a colour is the colour. The paint
// domain registers what reads as a colour (core reads no colours itself).
const PAINT_WORDS = Object.freeze(["color", "fill", "stroke"]);
let readsAsColor = () => false;
export function registerColorReader(reader) {
  if (typeof reader !== "function") throw new TypeError("A colour reader must be a function.");
  readsAsColor = reader;
}

/**
 * The request read with a colour written for a field as that constant colour,
 * when the refusal is the field missing from the data and the field reads as
 * a colour: `field` beside a channel is its `value`, and a paint word
 * (`color`, `fill`, `stroke`) holds `{ value }`. Undefined otherwise.
 */
export function constantColorReading(error, args) {
  const details = getErrorDetails(error);
  const field = details?.field;
  if (details?.reason !== "field-unavailable" || typeof field !== "string" || !readsAsColor(field)) return undefined;
  if (args.field === field && !Object.hasOwn(args, "value")) {
    const { field: _field, ...rest } = args;
    return { ...rest, value: field };
  }
  const key = PAINT_WORDS.find(word => args[word] === field);
  return key === undefined ? undefined : { ...args, [key]: { value: field } };
}

/** The values an author may have meant by writing `value` for `key`, in the order they are tried. */
export function neighbouringValues(key, value) {
  if (value === null) return ["auto"];
  if (typeof value !== "string") return [];
  return (VALUE_NEIGHBOURS[key] ?? []).flatMap(group => group.includes(value) ? group.filter(other => other !== value) : []);
}

/**
 * The top-level option whose value an action refused, when the refusal names
 * it (`optionPath`) or, untyped, speaks of the word and the value written.
 */
export function refusedOptionValue(error, args) {
  const details = getErrorDetails(error);
  if (details === undefined) return undefined;
  const valueRefusal = details.code === "invalid-value" || ["bad-value", "unsupported-request"].includes(details.reason) ||
    details.code === "action-failed" && details.reason === undefined;
  if (!valueRefusal) return undefined;
  const path = writtenOptionPath(error);
  if (path !== undefined) {
    return Object.hasOwn(args, path) && neighbouringValues(path, args[path]).length > 0 ? path : undefined;
  }
  const message = String(error?.message ?? "").toLowerCase();
  return Object.keys(args).find(key => neighbouringValues(key, args[key]).length > 0 &&
    new RegExp(`\\b${key.toLowerCase()}\\b`).test(message));
}

/**
 * The ways `object` (the options that hold `key`) can be read with `key` in
 * an action's own words, in the order they are tried. Each reading is the
 * object restated and the words the action must know for it to stand:
 * - a neighbouring word (`stroke` for `color`, `direction` for `order`);
 * - a group written flat, or flat words written as their group (`bin`);
 * - a channel's scale named beside it (`yScale` is `y: { scale }`);
 * - a size that is a width and a height (`minPlotSize`).
 * A reading whose word is written too is `saidTwice`.
 */
export function neighbouringReadings(key, object, { create = false, operation } = {}) {
  const value = object[key];
  const rest = Object.fromEntries(Object.entries(object).filter(([name]) => name !== key));
  const readings = [];
  // A create names what it makes `id`; a `target` there may mean a mark it is
  // about, so that word is never read as the new id.
  for (const name of neighbouringOptionNames(key, create ? operation : undefined).filter(name => !(name === "id" && create) && pairHolds(key, name, value))) {
    readings.push(Object.hasOwn(object, name)
      ? { saidTwice: name, words: [name] }
      : { object: Object.fromEntries(Object.entries(object).map(([word, said]) => [word === key ? name : word, said])), words: [name], renamed: name });
  }
  if (Object.hasOwn(OPTION_GROUPS, key) && isPlainObject(value) && Object.keys(value).length > 0 &&
      Object.keys(value).every(name => !Object.hasOwn(rest, name))) {
    readings.push({ object: { ...rest, ...value }, words: Object.keys(value) });
  }
  for (const [group, members] of Object.entries(OPTION_GROUPS)) {
    if (!members.includes(key) || Object.hasOwn(object, group) && !isPlainObject(object[group])) continue;
    const said = members.filter(name => Object.hasOwn(object, name));
    if (said.some(name => Object.hasOwn(object[group] ?? {}, name))) continue;
    readings.push({
      object: { ...Object.fromEntries(Object.entries(object).filter(([name]) => !said.includes(name))),
        [group]: { ...(object[group] ?? {}), ...Object.fromEntries(said.map(name => [name, object[name]])) } },
      words: [group], group: true
    });
  }
  const channel = /^([a-z][A-Za-z0-9]*)Scale$/.exec(key)?.[1];
  const encoded = channel === undefined ? undefined
    : typeof object[channel] === "string" ? { field: object[channel] }
    : isPlainObject(object[channel]) ? object[channel] : undefined;
  if (encoded !== undefined && !Object.hasOwn(encoded, "scale")) {
    readings.push({ object: { ...rest, [channel]: { ...encoded, scale: value } }, words: [channel] });
  }
  const size = /^([a-z][A-Za-z0-9]*)Size$/.exec(key)?.[1];
  if (size !== undefined) {
    const width = `${size}Width`, height = `${size}Height`;
    const [w, h] = typeof value === "number" ? [value, value]
      : Array.isArray(value) && value.length === 2 ? value
      : isPlainObject(value) ? [value.width, value.height] : [];
    if (w !== undefined && h !== undefined && !Object.hasOwn(object, width) && !Object.hasOwn(object, height)) {
      readings.push({ object: { ...rest, [width]: w, [height]: h }, words: [width, height], group: true });
    }
  }
  return readings;
}

/**
 * Whether an action with `optionNames` reads `key`, written in `options`, as
 * words of its own (the static mirror of the retry in action.js).
 */
export function readsInNeighbouringWords(key, options, optionNames, { create = false } = {}) {
  return neighbouringReadings(key, options, { create })
    .some(reading => reading.saidTwice === undefined && reading.words.every(word =>
      optionNames.includes(word) || neighbouringOptionNames(word).some(name => optionNames.includes(name))));
}

/** The call that says `key` on its own, when another action owns that word. */
export function optionRoute(key) {
  return ROUTES[key];
}

const UNKNOWN = /^Unknown ((?:create|edit|encode|remove|layout|apply|filter|order|switch|reorder|replace|insert|bind|set|select|highlight|jitter|pack|fit|facet)\w*) option "([^"]+)"\./;

/**
 * The option an action refused as unknown, when the refusal is the action's
 * own word check on a key the author wrote: `{ key, path }`, where `path`
 * leads from the call to the options object that holds the word (empty at the
 * top of the call). A nested refusal names the words its own level knows
 * (`candidates`), so the object it refused is the one that holds the word and
 * whose other words that level knows.
 */
export function refusedOption(error, args) {
  const details = getErrorDetails(error);
  // The unknown word itself, not another refusal that names an option.
  if (details?.code !== "invalid-option" || ![undefined, "unknown-option"].includes(details.reason)) return undefined;
  const key = unknownOptionOf(error, details);
  if (key === undefined) return undefined;
  if (UNKNOWN.exec(error?.message ?? "")?.[2] === key && Object.hasOwn(args, key)) return { key, path: [] };
  if (details.reason !== "unknown-option") return undefined;
  const known = Array.isArray(details.candidates) ? new Set(details.candidates) : undefined;
  let best;
  (function visit(object, path) {
    if (path.length > 4) return;
    for (const [name, value] of Object.entries(object)) {
      if (!isPlainObject(value)) continue;
      if (Object.hasOwn(value, key) && known !== undefined) {
        const strangers = Object.keys(value).filter(word => word !== key && !known.has(word)).length;
        if (best === undefined || strangers < best.strangers) best = { path: [...path, name], strangers };
      }
      visit(value, [...path, name]);
    }
  })(args, []);
  if (best !== undefined && best.strangers === 0) return { key, path: best.path };
  return Object.hasOwn(args, key) ? { key, path: [] } : best === undefined ? undefined : { key, path: best.path };
}

/** The top-level option an action refused as unknown (see refusedOption). */
export function refusedOptionName(error, args) {
  const refused = refusedOption(error, args);
  return refused?.path.length === 0 ? refused.key : undefined;
}

/** Whether `error` rejects the value written for `key` (not the word itself). */
export function rejectsOptionValue(error, key) {
  return getErrorDetails(error)?.code === "invalid-value" && writtenOptionPath(error) === key;
}

/**
 * The option path a refusal names, in the words of the call: a validator may
 * name it with its label (`"Axis title text"`), whose last word is the option.
 */
export function writtenOptionPath(error) {
  const path = getErrorDetails(error)?.optionPath;
  return typeof path === "string" ? path.split(" ").pop() : undefined;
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
