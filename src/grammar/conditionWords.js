import { annotateError } from "../core/diagnostics.js";
import { isPlainObject } from "../core/immutable.js";

// One condition vocabulary. A condition on a field is said two ways in the
// library: as a row filter (filterData: `oneOf`, `noneOf`, `range`,
// `predicate: { op, value }`) and as a selector of drawn items (filterMarks,
// highlightMarks: `op` with `value`, `values` or `min`/`max`). An author who
// writes one call without reading the others uses either, so every action
// that takes a condition reads both, through the two translations here.

const COMPARISONS = Object.freeze(["eq", "neq", "gt", "gte", "lt", "lte"]);
const RANGE_WORDS = Object.freeze(["min", "max", "inclusive", "minInclusive", "maxInclusive"]);

/** The selector words a condition may be written in. */
export const SELECTOR_CONDITION_WORDS = Object.freeze(["op", "value", "values", ...RANGE_WORDS]);
/** The row-filter words a condition may be written in. */
export const FILTER_CONDITION_WORDS = Object.freeze(["oneOf", "noneOf", "range", "predicate"]);

const stated = (args, words) => words.filter(word => Object.hasOwn(args, word) && args[word] !== undefined);
const pick = (args, words) => Object.fromEntries(stated(args, words).map(word => [word, args[word]]));
const without = (args, words) => Object.fromEntries(Object.entries(args).filter(([word]) => !words.includes(word)));

function conditionRefusal(message, details) {
  return annotateError(new Error(message), { code: "invalid-value", reason: "bad-value", ...details });
}

/**
 * A row-filter request (filterData) with a condition written in selector
 * words restated in its own: `op: "oneOf"` with `values` is `oneOf`, `op:
 * "range"` with `min`/`max` is `range`, a comparison is `predicate`, and bare
 * `values` is `oneOf`. A rank (`op: "min"`/`"max"`) picks drawn items, not
 * rows, and is refused with the call that picks them.
 */
export function filterConditionWords(args) {
  const said = stated(args, SELECTOR_CONDITION_WORDS);
  if (said.length === 0) return args;
  if (stated(args, FILTER_CONDITION_WORDS).length > 0) {
    throw conditionRefusal(`A filter condition is written once: ${said.join(", ")} restates ${stated(args, FILTER_CONDITION_WORDS).join(", ")}.`,
      { optionPath: said[0], candidates: FILTER_CONDITION_WORDS });
  }
  const rest = without(args, SELECTOR_CONDITION_WORDS);
  const op = args.op ?? (Object.hasOwn(args, "values") ? "oneOf" : stated(args, ["min", "max"]).length > 0 ? "range" : "eq");
  if (op === "oneOf") return { ...rest, oneOf: args.values ?? (Object.hasOwn(args, "value") ? [args.value] : undefined) };
  if (op === "range") return { ...rest, range: pick(args, RANGE_WORDS) };
  if (COMPARISONS.includes(op)) return { ...rest, predicate: { op, value: args.value } };
  throw annotateError(new Error(`A row filter has no operator "${op}": it keeps rows by their values. ` +
    `filterMarks({ op: "${op}" }) keeps the drawn items it ranks.`),
  { code: "invalid-value", reason: "bad-value", optionPath: "op", candidates: ["oneOf", "range", ...COMPARISONS], use: "filterMarks" });
}

/**
 * A selector request (filterMarks, highlightMarks) with a condition written
 * in row-filter words restated as a selector: `oneOf` is `op: "oneOf"` with
 * `values`, `range` is `op: "range"` with its bounds, `predicate` is its `op`
 * and `value`, and a `noneOf` of one value is `op: "neq"`.
 */
export function selectorConditionWords(args) {
  const said = stated(args, FILTER_CONDITION_WORDS);
  if (said.length === 0) return args;
  if (said.length > 1 || stated(args, ["op"]).length > 0) {
    throw conditionRefusal(`A condition is written once: ${[...said, ...stated(args, ["op"])].join(", ")} each state one.`,
      { optionPath: said.at(-1), candidates: ["op", ...FILTER_CONDITION_WORDS] });
  }
  const rest = without(args, FILTER_CONDITION_WORDS);
  const [word] = said, value = args[word];
  if (word === "oneOf") return { ...rest, op: "oneOf", values: value };
  if (word === "range") {
    if (!isPlainObject(value)) {
      throw conditionRefusal("A range condition is an object of min and max.", { optionPath: "range", expected: "{ min, max }" });
    }
    return { ...rest, op: "range", ...value };
  }
  if (word === "predicate") {
    if (!isPlainObject(value)) {
      throw conditionRefusal("A predicate condition is an object of op and value.", { optionPath: "predicate", expected: "{ op, value }" });
    }
    return { ...rest, ...value };
  }
  if (Array.isArray(value) && value.length === 1) return { ...rest, op: "neq", value: value[0] };
  throw annotateError(new Error("A selector leaves out one value at a time (noneOf of one value). " +
    "filterData({ noneOf }) keeps the rows outside several values, and the plot it is drawn from reads them."),
  { code: "invalid-value", reason: "bad-value", optionPath: "noneOf", use: "filterData" });
}

/** Whether a request states a condition in any of the words, flat. */
export function statesCondition(args, fieldWords = ["field", "channel", "property", "items", "rows"]) {
  return stated(args, [...fieldWords, ...SELECTOR_CONDITION_WORDS, ...FILTER_CONDITION_WORDS, "where"]).length > 0;
}
