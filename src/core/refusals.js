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
    const missing = options.filter(([name, required]) => required && request[name] === undefined).map(([name]) => name);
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
  const missing = options.filter(([name, required]) => required && request[name] === undefined).map(([name]) => name);
  if (misfits.length === 0 && missing.length > 0 && (details.code === undefined || details.code === "invalid-value" || details.code === "invalid-option")) {
    return { code: "invalid-option", reason: "required-option", optionPath: missing[0], candidates: missing };
  }
  if (details.code === "missing-resource" || details.reason === "missing-resource") {
    // Nothing to edit: the one call that makes it.
    const makers = (Object.hasOwn(ACTION_MAKERS, operation) ? ACTION_MAKERS[operation] : [])
      .filter(name => typeof program?.[name] === "function");
    if (makers.length === 1 && (details.resourceId === undefined || typeof request.target !== "string")) return { use: makers[0] };
  }
  return undefined;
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
  const given = found === undefined ? stated : { ...stated, ...found };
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
  if (ROOM_REASONS.includes(reason) && details.use === undefined && strictCanvas(program) &&
    typeof program.editCanvas === "function") {
    details.use = "editCanvas";
    refusal = new error.constructor(`${error.message} editCanvas({ layout: "auto" }) lets the Canvas make the room.`, { cause: error });
  }
  return restateErrorDetails(refusal, details);
}
