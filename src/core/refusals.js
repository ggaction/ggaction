import { hasAction } from "./programActions.js";
import { getErrorDetails, restateErrorDetails } from "./diagnostics.js";
import { isPlainObject } from "./immutable.js";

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

// The reasons a layout gives when the room it was given does not hold what it
// draws. A refusal with one of them is the layout's answer about room; any
// other error says nothing about room.
export const LAYOUT_REASONS = Object.freeze([
  "guide-space", "canvas-overflow", "guide-collision", "label-overlap", "layout-unsatisfied", "facet-header-space"
]);

/** Whether `error` is a layout's typed answer that the room it was given does not hold what it draws. */
export function isLayoutRefusal(error) {
  return error instanceof Error && LAYOUT_REASONS.includes(getErrorDetails(error)?.reason);
}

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

// How a refusal names a candidate resource for the caller: registered by the
// data actions (a revised derived dataset is named by its owner).
let candidateName = (_program, candidate) => candidate;
export function registerCandidateNaming(name) {
  candidateName = name;
}

/**
 * Whether `error` is a strict Canvas refusing a guide the room it needs: the
 * author asked the Canvas not to make room, so the refusal stands wherever
 * the guide was asked for, directly or by an encoding that brings it.
 */
export function strictRoomRefusal(program, error) {
  return strictCanvas(program) && ROOM_REASONS.includes(getErrorDetails(error)?.reason);
}

// A strict layout measures text with the prepared metrics when the chart has
// them; without them each width is an estimate from character classes, and a
// refusal that widths decide (past a left or right edge, or text on text) says
// so, with the call that measures exactly. Heights come from the font size.
function estimatedTextNote(program, details) {
  const profile = program.materializationConfigs?.textMetrics;
  const overflow = details.canvasOverflow;
  const widthDecides = overflow === undefined ? details.reason !== "guide-space" : overflow.left > 0 || overflow.right > 0;
  if (profile?.schemaVersion === 2 || !widthDecides) return "";
  return profile === undefined
    ? " Text widths here are estimated: the chart has no prepared text metrics, and applyTextMetrics({ profile }) measures them exactly."
    : " Text the prepared metrics do not list is measured by estimate; applyTextMetrics({ profile }) with those texts measures them exactly.";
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
  const given = getErrorDetails(error) ?? {};
  const typed = given.code !== undefined && given.code !== "action-failed";
  const classOf = error instanceof TypeError || error instanceof RangeError || error instanceof SyntaxError
    ? "bad-value" : "unsupported-request";
  const reason = given.reason ?? (typed ? FAMILY_OF_CODE[given.code] ?? classOf : classOf);
  const code = typed ? given.code : CODE_OF_REASON[reason] ?? (classOf === "bad-value" ? "invalid-value" : "incompatible-resource");
  const details = {};
  for (const key of DECLARED_DETAILS) if (given[key] !== undefined) details[key] = given[key];
  details.code = code;
  details.reason = reason;
  // A candidate is named as a request names it: a revised derived dataset by
  // its owner, never by its revision.
  if (Array.isArray(details.candidates) && program?.materializationConfigs !== undefined) {
    details.candidates = [...new Set(details.candidates.map(candidate => candidateName(program, candidate)))];
  }
  if (details.optionPath !== undefined) {
    const path = machinePath(details.optionPath, args);
    // A measured quantity, not an option of the request, keeps its name.
    if (path !== undefined) details.optionPath = path;
    else if (code !== "resource-limit") delete details.optionPath;
  }
  let refusal = error;
  if (ROOM_REASONS.includes(reason) && details.use === undefined && strictCanvas(program) &&
    hasAction(program, "editCanvas")) {
    details.use = "editCanvas";
    refusal = new error.constructor(`${error.message}${estimatedTextNote(program, details)} editCanvas({ layout: "auto" }) lets the Canvas make the room.`, { cause: error });
  }
  return restateErrorDetails(refusal, details);
}
