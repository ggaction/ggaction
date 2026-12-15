const detailsByError = new WeakMap();

export function getErrorDetails(error) {
  return error !== null && (typeof error === "object" || typeof error === "function")
    ? detailsByError.get(error) : undefined;
}

// Attach metadata without modifying the thrown value or its existing class.
export function annotateError(error, details) {
  if (!(error instanceof Error)) return error;
  const previous = getErrorDetails(error);
  const merged = { ...details, ...previous };
  if (merged.candidates !== undefined) merged.candidates = Object.freeze([...merged.candidates]);
  if (merged.dependencies !== undefined) merged.dependencies = Object.freeze([...merged.dependencies]);
  detailsByError.set(error, Object.freeze(merged));
  return error;
}

// Replace what is known about an error with a complete statement of it. Only
// the action boundary does this, once it has decided what the refusal is.
export function restateErrorDetails(error, details) {
  if (!(error instanceof Error)) return error;
  const stated = { ...details };
  if (stated.candidates !== undefined) stated.candidates = Object.freeze([...stated.candidates]);
  if (stated.dependencies !== undefined) stated.dependencies = Object.freeze([...stated.dependencies]);
  detailsByError.set(error, Object.freeze(stated));
  return error;
}

// A request that needs another call made first: an earlier decision removed,
// or a resource made. `use` names that call; the message says how to write it.
export function stepRequired(message, details = {}) {
  return annotateError(new Error(message), { code: "incompatible-resource", reason: "step-required", ...details });
}

// What an action says when a request would leave the chart as it is. The
// action wrapper answers such a request with the program unchanged, so the
// call reads the same whatever an earlier step did.

// A refusal whose last sentence advises a call keeps its sentence apart, so
// the boundary that finds another call the way out replaces the advice
// instead of contradicting it.
const unadvised = new WeakMap();
export function advisedError(message, advice, options, ErrorClass = Error) {
  const error = new ErrorClass(`${message}${advice}`, options);
  unadvised.set(error, message);
  return error;
}

// Calls a refusal offers besides the one in `use`, for a chart on which that
// one does not run; the action boundary names the first that does.
const alternatives = new WeakMap();
export function offerAlternatives(error, uses) {
  alternatives.set(error, [...uses]);
  return error;
}

/** The calls a refusal offered besides its `use`. */
export function alternativeUses(error) {
  return alternatives.get(error) ?? [];
}

// The whole call a refusal advises in `use`, where the call needs options the
// refusal can name (its example): the action boundary tries that call, not
// the bare action, before it names it.
const advisedCalls = new WeakMap();
export function adviseCall(error, options) {
  if (error instanceof Error && options !== undefined) advisedCalls.set(error, { ...options });
  return error;
}

// A refusal whose `use` releases an earlier decision, after which the request
// itself runs: the boundary tries the two calls in that order.
const firstSteps = new WeakSet();
export function asFirstStep(error) {
  if (error instanceof Error) firstSteps.add(error);
  return error;
}

/** Whether the refusal's `use` is a first step, the request running after it. */
export function isFirstStep(error) {
  return firstSteps.has(error);
}

/** The options of the call a refusal advised in `use`, when it gave them. */
export function advisedCall(error) {
  return advisedCalls.get(error);
}

/** The refusal's own sentence, without the call it advised. */
export function withoutAdvice(error) {
  return unadvised.get(error) ?? duplicateSentences.get(error);
}

/** The same refusal, with the call that clears it appended for the caller. */
export function withGuidance(error, guidance, details = {}) {
  if (!(error instanceof Error)) return error;
  const guided = new error.constructor(`${error.message} ${guidance}`, { cause: error });
  return annotateError(guided, { ...details, ...getErrorDetails(error) });
}

/** Nothing of the kind a request is about is there: a removal has nothing to remove. */
export function nothingThere(message, details = {}) {
  return annotateError(new Error(message), { code: "missing-resource", ...details });
}

/** The request restates what the chart already says. */
export function noChange(message, details = {}) {
  return annotateError(new Error(message), { reason: "no-change", ...details });
}

/**
 * An edit was asked to change nothing: the request names what to edit and no
 * change. Typed like the option validators' own "requires at least one option".
 */
export function nothingStated(error) {
  return annotateError(error, { code: "invalid-option" });
}

// A create action named an id that something already has. The rejection keeps
// its sentence and adds the two ways on: the action that changes what is
// there, and another id for a second one.
const duplicateSentences = new WeakMap();
export function duplicateIdError(message, id, use, call = use) {
  const guidance = use === undefined ? " Give the new one another id."
    : ` Use ${call} to change it, or give the new one another id.`;
  const error = annotateError(new Error(`${message}${guidance}`),
    { code: "duplicate-id", reason: "duplicate-id", resourceId: id, ...(use === undefined ? {} : { use }) });
  duplicateSentences.set(error, message);
  return error;
}

/** The sentence a duplicate-id rejection states before its advice. */
export function duplicateIdSentence(error) {
  return duplicateSentences.get(error);
}

// The request named something a chart action made for one of its marks: the
// author never named it, so only its owner's action changes it. The rejection
// keeps its sentence and names that owner and the call that reaches it.
export function chartOwned(message, id, owner, use) {
  const call = use === undefined ? "" : ` Use ${use}({ target: "${owner}"${/^edit/.test(use) ? ", ... " : " "}}) instead.`;
  return annotateError(advisedError(owner === id ? message : `${message} It belongs to "${owner}".`, call), {
    code: "incompatible-resource", reason: "chart-owned", resourceId: id, target: owner, ...(use === undefined ? {} : { use })
  });
}

/** A request that must state exactly one of a few options stated none or several: those options are the way out. */
export function exactlyOneOf(message, options, ErrorClass = Error) {
  return annotateError(new ErrorClass(message), { code: "invalid-option", reason: "bad-option", candidates: [...options] });
}

/** An encoder told neither or both of value and field. */
export function valueOrField(operation) {
  return annotateError(new Error(`${operation} requires exactly one of value or field.`),
    { code: "invalid-option", optionPath: "field", candidates: ["field", "value"] });
}

/** A composition child a target names that the figure does not have, with the children it has. */
export function unknownChild(id, children) {
  const names = Object.keys(children ?? {});
  return annotateError(new Error(`Unknown target child "${id}".` +
    (names.length === 0 ? "" : ` Its children are ${names.map(name => `"${name}"`).join(", ")}.`)),
  { code: "missing-resource", reason: "missing-resource", resourceId: id, optionPath: "target.childPath", candidates: names });
}

/** A field no row of the data carries, with the columns it does have. */
export function unavailableField(message, rows, field) {
  const columns = [...new Set((Array.isArray(rows) ? rows : []).slice(0, 64)
    .flatMap(row => row !== null && typeof row === "object" ? Object.keys(row) : []))]
    .filter(name => !name.startsWith("__"));
  return annotateError(new Error(message + (columns.length === 0 ? "" : ` Its columns are ${columns.map(name => `"${name}"`).join(", ")}.`)),
    { code: "invalid-value", reason: "field-unavailable", field, candidates: columns });
}


/**
 * A request that names no resource, where the chart has none or several of
 * the kind it needs: the candidates to name, and when there are none the call
 * that makes one (`make`), said in the message and in `use`.
 */
export function unresolvedResource(message, candidates, { make, optionPath } = {}) {
  const none = candidates.length === 0;
  return annotateError(advisedError(message, none && make !== undefined ? ` ${make} makes one.` : ""), {
    code: none ? "missing-resource" : "ambiguous-resource", reason: none ? "missing-resource" : "ambiguous-target",
    candidates, ...(optionPath === undefined ? {} : { optionPath }), ...(none && make !== undefined ? { use: make } : {})
  });
}
