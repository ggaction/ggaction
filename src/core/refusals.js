import { getErrorDetails, restateErrorDetails } from "./diagnostics.js";
import { isPlainObject } from "./immutable.js";
import { ACTION_MAKERS, ACTION_OPTIONS } from "./actionContract.js";

// What a refusal says when it leaves a public action.
//
// Every refusal a built-in action gives its caller states a specific `code`
// and a `reason`. A step deep inside an action may throw before anything
// typed it; the boundary then says what kind of refusal it is from what the
// thrower stated (its code) or, when it stated nothing, from the class of
// error it is: a TypeError or RangeError rejects a value, any other Error says
// the chart as it stands cannot take the request. The reason of such a
// refusal names its family; a narrower reason a thrower gave always stands.
// Message text is never read.

// The reason each code means when nothing narrower was said.
const FAMILY_OF_CODE = Object.freeze({
  "invalid-option": "bad-option",
  "invalid-value": "bad-value",
  "missing-resource": "missing-resource",
  "ambiguous-resource": "ambiguous-target",
  "ambiguous-identity": "ambiguous-target",
  "incompatible-resource": "unsupported-request",
  "resource-in-use": "resource-in-use",
  "resource-limit": "resource-limit",
  "duplicate-id": "duplicate-id",
  "cyclic-dependency": "cyclic-dependency",
  "stale-result": "stale-result",
  "unsupported-format": "unsupported-format",
  "prepared-data-required": "prepared-data-required"
});

// The code of a refusal that gave a reason and no code of its own: the room
// guides and marks need, and the families.
const CODE_OF_REASON = Object.freeze({
  "guide-space": "incompatible-resource",
  "canvas-overflow": "incompatible-resource",
  "guide-collision": "incompatible-resource",
  "label-overlap": "incompatible-resource",
  "layout-unsatisfied": "incompatible-resource",
  "facet-header-space": "incompatible-resource",
  "unknown-option": "invalid-option",
  "bad-option": "invalid-option",
  "bad-value": "invalid-value",
  "step-required": "incompatible-resource",
  "unsupported-request": "incompatible-resource",
  "missing-resource": "missing-resource",
  "ambiguous-target": "ambiguous-resource",
  "metrics-unprepared": "stale-result"
});

// Room a strict layout keeps: the default layout makes it.
const ROOM_REASONS = Object.freeze(["guide-space", "canvas-overflow", "guide-collision", "label-overlap"]);

/** The detail keys a refusal states (types/diagnostics.d.ts `ErrorDetails`). */
export const DECLARED_DETAILS = Object.freeze([
  "code", "operation", "action", "reason", "use", "target", "optionPath", "resourceId", "ownerId", "expected",
  "dependencies", "candidates", "limit", "actual", "role", "channel", "field", "plotShortfall", "requiredCanvas",
  "canvasOverflow", "requiresExplicitCanvas", "requiredPlot", "canvas", "minPlotSize", "measuredLayout", "layout",
  "diagnostics", "statistic"
]);

const PATH = /^[A-Za-z_$][\w$]*(?:\.[\w$]+|\[\d+\])*$/;

// The paths of a request, as the caller wrote them, at most three deep.
function requestPaths(args, prefix = "", depth = 0, out = []) {
  if (!isPlainObject(args) || depth > 2) return out;
  for (const key of Object.keys(args)) {
    const path = prefix === "" ? key : `${prefix}.${key}`;
    out.push(path);
    requestPaths(args[key], path, depth + 1, out);
  }
  return out;
}

const words = text => text.split(/[^A-Za-z0-9]+/).filter(Boolean).map(word => word.toLowerCase());

// `optionPath` is a path into the request. A validator that named its
// quantity in words ("Canvas plot width") is read against the request: the
// longest path of it whose every key the words name, ending in the last one.
function machinePath(optionPath, args) {
  if (typeof optionPath !== "string" || PATH.test(optionPath)) return optionPath;
  const said = words(optionPath);
  const last = said.at(-1);
  let best;
  for (const path of requestPaths(args)) {
    const keys = words(path);
    if (keys.at(-1) !== last || !keys.every(key => said.includes(key))) continue;
    if (best === undefined || keys.length > words(best).length) best = path;
  }
  return best;
}

// --- The way out a refusal names -------------------------------------------
//
// A refusal says how to go on: `use`, a call that runs on this chart, or
// `candidates`, the values or names to choose from, or for a value of an
// open kind (a number, a text) `expected`, the kind it must be. A thrower
// that said none of these is completed from the action's declared options
// (actionContract.js, generated from the action cards): the cause is the
// one option of the request whose value its declared type does not admit,
// or a required option the request left out; and an edit that found
// nothing to edit names the one call that makes it.

const ADDRESS = new Set(["target", "id"]);

function admits(types, value) {
  if (types === null) return true;
  const [kinds, literals] = types;
  if (literals.some(literal => Object.is(literal, value))) return true;
  if (value === null) return false;
  if (Array.isArray(value)) return kinds.includes("array");
  if (typeof value === "object") return kinds.includes("object");
  return kinds.includes(typeof value);
}

// The values a type admits, in words: `number or "auto"`.
function described([kinds, literals]) {
  return [...kinds, ...literals.map(literal => JSON.stringify(literal))].join(" or ");
}

// What a closed set of values, or an open kind, says about one option.
function optionDomain(types) {
  if (types === null) return {};
  const [kinds, literals] = types;
  if (kinds.length === 0 && literals.length > 0) return { candidates: literals };
  return { expected: described(types) };
}

function declaredOptions(operation) {
  return Object.hasOwn(ACTION_OPTIONS, operation) ? ACTION_OPTIONS[operation] : undefined;
}

const wayOut = details => details.use !== undefined || (details.candidates?.length ?? 0) > 0 || details.expected !== undefined;

// The detail a refusal lacks, from what the action declares, or undefined.
function declaredWayOut(operation, args, details, program) {
  const options = declaredOptions(operation);
  if (options === undefined || wayOut(details)) return undefined;
  const request = isPlainObject(args) ? args : {};
  const top = typeof details.optionPath === "string" ? details.optionPath : undefined;
  const named = top === undefined ? undefined : options.find(([name]) => name === top);
  if (details.code === "invalid-option" && (top === undefined || named === undefined) && !top?.includes(".")) {
    // An option it does not take, or options it cannot read together: the options it takes.
    const missing = options.filter(([name, required]) => required && !ADDRESS.has(name) && request[name] === undefined).map(([name]) => name);
    if (top === undefined && missing.length > 0 && details.reason === undefined) {
      return { reason: "required-option", optionPath: missing[0], candidates: missing };
    }
    return { candidates: options.map(([name]) => name) };
  }
  if (named !== undefined) {
    return details.code === "invalid-value" || details.code === undefined ? optionDomain(named[2]) : undefined;
  }
  if (top !== undefined) return undefined;
  // Which option of the request its declared type does not admit.
  const misfits = options.filter(([name, , types]) => !ADDRESS.has(name) && request[name] !== undefined && !admits(types, request[name]));
  const value = details.code === undefined || details.code === "invalid-value" || details.reason === "unsupported-request";
  if (misfits.length === 1 && value) {
    const [name, , types] = misfits[0];
    return { code: "invalid-value", reason: "bad-value", optionPath: name, ...optionDomain(types) };
  }
  // A required option left out of a request that states none, or of one refused for its options.
  const missing = options.filter(([name, required]) => required && !ADDRESS.has(name) && request[name] === undefined).map(([name]) => name);
  const states = Object.keys(request).some(name => !ADDRESS.has(name) && request[name] !== undefined);
  if (misfits.length === 0 && missing.length > 0 && (details.code === "invalid-option" || (!states && (details.code === undefined || details.code === "invalid-value")))) {
    return { code: "invalid-option", reason: "required-option", optionPath: missing[0], candidates: missing };
  }
  return undefined;
}

// How a call fares on a copy of the chart: "runs"; "asks" when it refuses
// only for an option the caller still has to give; or its refusal's details.
// A trial's own refusal is not completed by another trial.
let trials = 0;
function trial(program, action, options) {
  trials += 1;
  try { program[action](options); return "runs"; }
  catch (error) {
    const details = getErrorDetails(error) ?? {};
    const asks = ["invalid-option", "invalid-value"].includes(details.code) && details.reason !== "unknown-option" &&
      details.optionPath !== "target" && Object.keys(options).every(key => key === "target");
    return asks ? "asks" : details;
  }
  finally { trials -= 1; }
}

// An edit that found nothing to edit names the call that makes it, one that
// runs on this chart: the call the refusal named when it takes the request
// as written, else the first call that makes what the edit needs and runs
// here (or asks only for its options), else the call that one names.
function nothingToEdit(operation, args, details, program) {
  if (trials > 0 || program === undefined) return undefined;
  if (details.code !== "missing-resource" && details.reason !== "missing-resource") return undefined;
  const request = isPlainObject(args) ? args : {};
  // Only the resource the request is about: a refusal over another one it reads stands.
  if (details.optionPath !== undefined && !ADDRESS.has(details.optionPath)) return undefined;
  // An absent resource among others: the others are the way out.
  if ((details.resourceId !== undefined || typeof request.target === "string") && (details.candidates?.length ?? 0) > 0) return undefined;
  if (typeof details.use === "string" && typeof program[details.use] === "function") {
    const options = Object.fromEntries(Object.entries(request).filter(([key]) => !ADDRESS.has(key)));
    const verdict = trial(program, details.use, { ...(details.target === undefined ? {} : { target: details.target }), ...options });
    if (verdict === "runs" || verdict === "asks" || verdict.reason !== "unknown-option") return undefined;
  }
  for (const maker of Object.hasOwn(ACTION_MAKERS, operation) ? ACTION_MAKERS[operation] : []) {
    if (typeof program[maker] !== "function") continue;
    const verdict = trial(program, maker, {});
    if (verdict === "runs" || verdict === "asks") return { use: maker };
    if (typeof verdict.use === "string" && typeof program[verdict.use] === "function") return { use: verdict.use };
  }
  return details.use === undefined ? undefined : { use: undefined };
}

// How far past which edges the drawing reaches, and the Canvas that holds it:
// past the top or left a wider margin moves the drawing in; past the right or
// bottom the Canvas grows by the amount.
function roomNeeded(program, overflow) {
  if (!isPlainObject(overflow)) return "";
  const sides = ["top", "right", "bottom", "left"].filter(side => Number.isFinite(overflow[side]) && overflow[side] > 1e-9);
  if (sides.length === 0) return "";
  const px = side => Math.ceil(overflow[side]);
  const margin = program.materializationConfigs?.canvas?.margin ?? {};
  const size = program.graphicSpec?.objects?.canvas?.properties ?? {};
  const inward = sides.filter(side => (side === "top" || side === "left") && Number.isFinite(margin[side]));
  const grown = [
    ...(inward.length === 0 ? [] : [`margin: { ${inward.map(side => `${side}: ${margin[side] + px(side)}`).join(", ")} }`]),
    ...[["right", "width"], ["bottom", "height"]].filter(([side, key]) => sides.includes(side) && Number.isFinite(size[key]))
      .map(([side, key]) => `${key}: ${size[key] + px(side)}`)
  ];
  const reach = ` It reaches ${sides.map(side => `${px(side)}px past the ${side}`).join(" and ")}`;
  return grown.length === 0 ? `${reach}.` : `${reach}; editCanvas({ ${grown.join(", ")} }) holds it, or`;
}

function strictCanvas(program) {
  return program?.compositionSpec === undefined && program?.materializationConfigs?.canvas?.layout === "strict";
}

/**
 * Complete the refusal a built-in action is about to give its caller: a
 * specific code, a reason, `optionPath` as a path of the request, only the
 * declared details, and for a strict layout that lacks room the call that
 * makes it. Returns the error to throw.
 */
export function stateRefusal(error, { program, args } = {}) {
  if (!(error instanceof Error)) return error;
  const stated = getErrorDetails(error) ?? {};
  const untyped = stated.code === undefined || stated.code === "action-failed";
  const operation = stated.action ?? stated.operation;
  const path = stated.optionPath === undefined ? undefined : machinePath(stated.optionPath, args);
  const found = declaredWayOut(operation, args, { ...stated, optionPath: path, code: untyped ? undefined : stated.code }, program);
  const made = found === undefined ? nothingToEdit(operation, args, { ...stated, code: untyped ? undefined : stated.code }, program) : undefined;
  const given = { ...stated, ...found, ...made };
  if (made !== undefined && made.use !== stated.use) {
    delete given.target;
    if (made.use === undefined) delete given.use;
  }
  const typed = given.code !== undefined && given.code !== "action-failed";
  const classOf = error instanceof TypeError || error instanceof RangeError || error instanceof SyntaxError
    ? "bad-value" : "unsupported-request";
  const reason = given.reason ?? (typed ? FAMILY_OF_CODE[given.code] ?? classOf : classOf);
  const code = typed ? given.code : CODE_OF_REASON[reason] ?? (classOf === "bad-value" ? "invalid-value" : "incompatible-resource");
  const details = {};
  for (const key of DECLARED_DETAILS) if (given[key] !== undefined) details[key] = given[key];
  details.code = code;
  details.reason = reason;
  if (details.optionPath !== undefined) {
    const path = machinePath(details.optionPath, args);
    // A measured quantity, not an option of the request, keeps its name.
    if (path !== undefined) details.optionPath = path;
    else if (code !== "resource-limit") delete details.optionPath;
  }
  let refusal = error;
  if (made?.use !== undefined && made.use !== stated.use) {
    refusal = new error.constructor(`${error.message} ${made.use}(...) makes it.`, { cause: error });
  }
  if (ROOM_REASONS.includes(reason) && details.use === undefined && strictCanvas(program) &&
    typeof program.editCanvas === "function") {
    details.use = "editCanvas";
    refusal = new error.constructor(`${error.message}${roomNeeded(program, getErrorDetails(error)?.canvasOverflow)} ` +
      'editCanvas({ layout: "auto" }) lets the Canvas make the room.', { cause: error });
  }
  return restateErrorDetails(refusal, details);
}
