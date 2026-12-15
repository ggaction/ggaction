import { hasAction, isLibraryProgram } from "./programActions.js";
import { advisedCall, alternativeUses, isFirstStep, getErrorDetails, restateErrorDetails, withoutAdvice } from "./diagnostics.js";
import { isPlainObject } from "./immutable.js";
import { ACTION_ADDRESS, ACTION_MAKERS, ACTION_OPTIONS } from "./actionContract.js";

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
// A trial asks whether the library's action runs on this chart: it runs on
// the class that defines the action, never through an author's subclass
// overrides, whose calls are the author's own.
function libraryProgram(program) {
  let proto = Object.getPrototypeOf(program);
  while (proto !== null && !isLibraryProgram(proto.constructor)) proto = Object.getPrototypeOf(proto);
  return proto === null || proto === Object.getPrototypeOf(program) ? program : new proto.constructor({ ...program });
}

// How many items a chart draws, its views included.
function drawnItems(program) {
  const own = Object.values(program.graphicSpec?.objects ?? {}).reduce((count, object) => count + (object.items?.length ?? 0), 0);
  return Object.values(program.children ?? {}).reduce((count, child) => count + drawnItems(child), own);
}

// `drawing`: a call that runs and draws nothing more is "hollow" (a mark
// with nothing bound to it): it made nothing a reader would see.
function trial(program, action, options, address = "target", drawing = false) {
  trials += 1;
  try {
    const base = libraryProgram(program);
    const made = base[action](options);
    // A call that leaves the chart as it is makes nothing: it asks for what to make.
    if (made === base) return "asks";
    return drawing && drawnItems(made) <= drawnItems(base) ? "hollow" : "runs";
  }
  catch (error) {
    const details = getErrorDetails(error) ?? {};
    const own = withoutAdvice(error);
    // The sentence the refusal advises its own way on with, when it kept one apart.
    const advice = own === undefined || !error.message.startsWith(own) ? undefined : error.message.slice(own.length);
    // A call that asks for an option, or to choose one of its candidates
    // between parts the chart has, is a call the caller can complete.
    const choice = details.code === "ambiguous-resource" && (details.candidates?.length ?? 0) > 0;
    const asks = (["invalid-option", "invalid-value"].includes(details.code) || choice) && details.reason !== "unknown-option" &&
      !Object.hasOwn(options, details.optionPath ?? "") &&
      Object.keys(options).every(key => ADDRESS.has(key) || key === "source" || key === address);
    return asks ? "asks" : { ...details, advice };
  }
  finally { trials -= 1; }
}

// Whether the calls run on a copy of the chart one after another.
function sequenceRuns(program, calls) {
  trials += 1;
  try {
    let next = libraryProgram(program);
    for (const [action, options] of calls) next = next[action](options);
    return true;
  } catch { return false; }
  finally { trials -= 1; }
}

// A refusal names in `use` a call that runs on this chart, called with the
// resource the refusal names, or asks only for options the caller has to
// give. The call the thrower named is tried first: the full call it advised
// when it gave one; an edit in the request's place with the request as
// written, then with only the resource it acts on. A call refused here
// gives way to the call its own refusal names, tried the same way: a way on
// of two steps is named by its first step that runs. Then the calls the
// thrower offered besides, and for an edit that found nothing to edit the
// calls that make what it needs; a call none of which runs is not named.
// The option an action names the resource it acts on with, as the action
// contract declares it: `target`, or `selection` (`removeMarkSelection`),
// `id` (`removeData`), `source` (`reviseData`) and so on.
/** The option `action` names the existing resource it acts on with. */
export function addressOf(action) {
  return Object.hasOwn(ACTION_ADDRESS, action) ? ACTION_ADDRESS[action] : "target";
}

// The resource a use acts on: the one the refusal named, or the one whose
// id the request takes.
const useAddress = details => details.target ?? (details.code === "duplicate-id" ? details.resourceId : undefined);

// How the call `use` fares, tried as the refusal advises it.
function triedUse(program, operation, request, details, error, use) {
  const missing = details.code === "missing-resource" || details.reason === "missing-resource";
  // A create action restating a request under a taken id names it by `id`.
  const key = details.code === "duplicate-id" && use === operation ? "id" : addressOf(use);
  const address = useAddress(details);
  const at = address === undefined ? {} : { [key]: address };
  const advised = advisedCall(error);
  // A call that edits in the request's place, or revises what a taken id
  // names, takes the request as written; a call that makes the missing
  // resource takes only what it names.
  const restated = (missing && use.startsWith("edit")) || details.code === "duplicate-id";
  const options = restated
    ? Object.fromEntries(Object.entries(request).filter(([name]) => !ADDRESS.has(name) && name !== key)) : undefined;
  // A first step is tried with the request after it.
  if (isFirstStep(error) && use === details.use) {
    return sequenceRuns(program, [[use, at], [operation, request]]) ? "runs" : {};
  }
  // An edit in the request's place is the way on when it takes the request:
  // tried with only the resource it acts on it would take any request, so
  // the calls that make what is missing come before that (verifiedUse). A
  // taken id is revised by the request restated, or by the call that
  // revises what the id names.
  const stated = options !== undefined && Object.keys(options).length > 0;
  const calls = advised !== undefined && use === details.use ? [advised]
    : !stated ? [at] : details.code === "duplicate-id" ? [{ ...options, ...at }, at] : [{ ...options, ...at }];
  let verdict;
  for (const call of calls) {
    verdict = trial(program, use, call, key);
    if (verdict === "runs" || verdict === "asks") return verdict;
  }
  return verdict;
}

function verifiedUse(operation, args, details, program, error) {
  if (trials > 0 || program === undefined) return undefined;
  const missing = details.code === "missing-resource" || details.reason === "missing-resource";
  const request = isPlainObject(args) ? args : {};
  if (missing && details.optionPath !== undefined && !ADDRESS.has(details.optionPath) && details.use === undefined) return undefined;
  // An absent resource among others: the others are the way out.
  if (missing && details.use === undefined && (details.resourceId !== undefined || typeof request.target === "string") &&
    (details.candidates?.length ?? 0) > 0) return undefined;
  const callable = use => typeof use === "string" && hasAction(program, use);
  // A scale the call would retype is read by other marks too. A call that
  // encodes gives its encoding a scale of its own (its own use); any other
  // call runs once the other readers are removed, tried as that sequence.
  if (details.reason === "shared-scale") {
    for (const reader of details.dependencies ?? []) {
      if (reader === request.target || !callable("removeMark")) continue;
      if (sequenceRuns(program, [["removeMark", { target: reader }], [operation, request]])) {
        return { use: "removeMark", target: reader,
          advice: ` "${reader}" reads that scale too: removeMark({ target: "${reader}" }) and then this call run here.` };
      }
    }
    if (details.use !== operation) return details.use === undefined ? undefined : { use: undefined };
  }
  // A refusal that names its own action and an option the request does not
  // give asks for the request to be completed: the request was the trial,
  // and without what it does give the call would mean something else.
  // The action stays the way on only when it also answers with nothing
  // given; no other call is named in its place.
  if (details.use === operation && ["invalid-option", "invalid-value"].includes(details.code) &&
    details.optionPath !== undefined && !Object.hasOwn(request, details.optionPath.split(/[.[]/)[0])) {
    const verdict = triedUse(program, operation, request, details, error, details.use);
    return verdict === "runs" || verdict === "asks" ? undefined : { use: undefined };
  }
  if (callable(details.use)) {
    const verdict = triedUse(program, operation, request, details, error, details.use);
    if (verdict === "runs" || verdict === "asks") return undefined;
    // Refused here: the call its refusal names is the next step.
    const next = verdict.use;
    if (callable(next) && next !== details.use && next !== operation) {
      const step = { ...details, target: verdict.target, code: verdict.code, reason: verdict.reason };
      const fared = triedUse(program, operation, request, step, error, next);
      if (fared === "runs" || fared === "asks") {
        return { use: next, target: verdict.target,
          advice: ` ${details.use} is refused on this chart:${verdict.advice ?? ` ${next}(...) is the call that runs here.`}` };
      }
    }
  }
  const offered = [...alternativeUses(error), ...(missing && Object.hasOwn(ACTION_MAKERS, operation) ? ACTION_MAKERS[operation] : [])];
  // The makers are tried in the order they are offered; the first that runs
  // is the one. When it draws nothing (an empty mark), the editor of the
  // mark that is there comes before it.
  let hollow;
  for (const maker of offered) {
    if (!callable(maker) || maker === details.use) continue;
    const verdict = trial(program, maker, {}, "target", true);
    if (verdict === "runs" || verdict === "asks") return { use: maker };
    if (verdict === "hollow") { hollow = maker; break; }
    if (missing && callable(verdict.use) && ["runs", "asks"].includes(trial(program, verdict.use, {}))) return { use: verdict.use };
  }
  // Nothing makes what the edit lacks on this chart: the mark that is there
  // is still edited by its own editor, named with that mark alone.
  if (missing && callable(details.use) && details.use.startsWith("edit")) {
    const key = addressOf(details.use), address = useAddress(details);
    const verdict = trial(program, details.use, address === undefined ? {} : { [key]: address }, key);
    if (verdict === "runs" || verdict === "asks") return undefined;
  }
  if (hollow !== undefined) return { use: hollow };
  return details.use === undefined ? undefined : { use: undefined };
}

// How far past which edges the drawing reaches, and the editCanvas call that
// holds it. The call is one that was tried: the request runs after it on this
// chart. Guides stand at the plot's edges, so wider margins are tried first
// (a wider Canvas moves a guide at the right or bottom edge out with it);
// then a larger Canvas, for what is wider than the Canvas itself. Each try
// grows by what the last one still lacked. No call is named when none held.
function roomNeeded(program, overflow, operation, args) {
  const past = lacking(overflow);
  if (past.length === 0) return "";
  const reach = ` It reaches ${past.map(([side, px]) => `${px}px past the ${side}`).join(" and ")}`;
  // A refusal met while a call is being tried is not itself advised on.
  const held = trials > 0 ? undefined : heldBy(program, overflow, operation, args);
  return held === undefined ? `${reach}.` : `${reach}; editCanvas(${held}) holds it, or`;
}

const lacking = overflow => !isPlainObject(overflow) ? [] : ["top", "right", "bottom", "left"]
  .filter(side => Number.isFinite(overflow[side]) && overflow[side] > 1e-9).map(side => [side, Math.ceil(overflow[side])]);

function heldBy(program, overflow, operation, args) {
  const margin = program.materializationConfigs?.canvas?.margin ?? {};
  const size = program.graphicSpec?.objects?.canvas?.properties ?? {};
  if (!hasAction(program, operation) || !["top", "right", "bottom", "left"].every(side => Number.isFinite(margin[side]))) return undefined;
  const run = edit => {
    trials += 1;
    try {
      const base = libraryProgram(program);
      if (operation === "editCanvas") base.editCanvas({ ...args, ...edit });
      else base.editCanvas(edit)[operation](args);
      return undefined;
    } catch (error) { return getErrorDetails(error) ?? {}; }
    finally { trials -= 1; }
  };
  const SIZE_OF = { right: "width", bottom: "height" };
  let grown = {};
  for (const larger of [false, true]) {
    const edit = {};
    let lacks = lacking(overflow);
    for (let attempt = 0; attempt < 4 && lacks.length > 0; attempt += 1) {
      for (const [side, px] of lacks) {
        if (larger && SIZE_OF[side] !== undefined && Number.isFinite(size[SIZE_OF[side]])) {
          edit[SIZE_OF[side]] = (edit[SIZE_OF[side]] ?? size[SIZE_OF[side]]) + px;
        } else edit.margin = { ...edit.margin, [side]: (edit.margin?.[side] ?? margin[side]) + px };
      }
      const refused = run(edit);
      if (refused === undefined) return written(edit);
      lacks = ROOM_REASONS.includes(refused.reason) ? lacking(refused.canvasOverflow) : [];
    }
    if (larger) grown = Object.fromEntries(Object.entries(edit).filter(([key]) => key !== "margin"));
  }
  // What no measured amount led to: the Canvas and margins the automatic
  // layout makes for the same request hold it, written out as numbers; at
  // this Canvas size, then at the size the measured amounts grew it to.
  for (const start of Object.keys(grown).length === 0 ? [{}] : [{}, grown]) {
    const made = madeByAuto(program, operation, args, start);
    if (made === undefined) continue;
    const edit = {};
    for (const key of ["width", "height"]) if (made[key] !== size[key]) edit[key] = made[key];
    const sides = ["top", "right", "bottom", "left"].filter(side => made.margin[side] !== margin[side]);
    if (sides.length > 0) edit.margin = Object.fromEntries(sides.map(side => [side, made.margin[side]]));
    if (Object.keys(edit).length > 0 && run(edit) === undefined) return written(edit);
  }
  return undefined;
}

const written = edit => `{ ${Object.entries(edit).map(([key, value]) => key === "margin"
  ? `margin: { ${Object.entries(value).map(([side, px]) => `${side}: ${px}`).join(", ")} }` : `${key}: ${value}`).join(", ")} }`;

function madeByAuto(program, operation, args, start) {
  trials += 1;
  try {
    const base = libraryProgram(program);
    const auto = operation === "editCanvas" ? base.editCanvas({ ...args, ...start, layout: "auto" })
      : base.editCanvas({ ...start, layout: "auto" })[operation](args);
    const { width, height } = auto.graphicSpec?.objects?.canvas?.properties ?? {};
    const plot = auto.materializationConfigs?.canvas?.responsiveResult?.snapshot?.plot;
    if (![width, height, plot?.left, plot?.right, plot?.top, plot?.bottom].every(Number.isFinite)) return undefined;
    return { width, height, margin: { top: Math.ceil(plot.top), right: Math.ceil(width - plot.right),
      bottom: Math.ceil(height - plot.bottom), left: Math.ceil(plot.left) } };
  } catch { return undefined; }
  finally { trials -= 1; }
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
// The request as data: an accessor the request carries is never called here,
// as the validators that refused it never call one.
function dataOf(value, depth = 0) {
  if (!isPlainObject(value) || depth > 3) return value;
  const out = {};
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
    if (Object.hasOwn(descriptor, "value")) out[key] = dataOf(descriptor.value, depth + 1);
  }
  return out;
}

// The code and reason a refusal states: the ones its thrower gave; a code
// alone gives its family. A refusal that states neither is one the library
// has not yet typed (most built-in throws): it is read as a value the call
// should not have given when it is a TypeError, RangeError or SyntaxError,
// and as a request this chart cannot take otherwise. That reading is a
// fallback, not a contract: the class of a refusal carries no meaning of
// its own, and every refusal whose way on matters states its reason.
function familyOf(error, given) {
  const typed = given.code !== undefined && given.code !== "action-failed";
  const untyped = error instanceof TypeError || error instanceof RangeError || error instanceof SyntaxError
    ? "bad-value" : "unsupported-request";
  const reason = given.reason ?? (typed ? FAMILY_OF_CODE[given.code] ?? untyped : untyped);
  const code = typed ? given.code : CODE_OF_REASON[reason] ?? (untyped === "bad-value" ? "invalid-value" : "incompatible-resource");
  return { code, reason };
}

/**
 * A refusal of a function outside the action boundary (inspection,
 * persistence) states its reason as an action's does: the one its thrower
 * gave, else the family of its code, else of its class.
 */
export function statedReason(error) {
  if (!(error instanceof Error)) return error;
  const stated = getErrorDetails(error) ?? {};
  if (stated.reason !== undefined && stated.code !== undefined && stated.code !== "action-failed") return error;
  return restateErrorDetails(error, { ...stated, ...familyOf(error, stated) });
}

/** `fn`, whose refusals state their reason (statedReason); a promise it returns too. */
export function statingReasons(fn) {
  return function (...args) {
    let result;
    try { result = fn.apply(this, args); } catch (error) { throw statedReason(error); }
    return typeof result?.then === "function" ? result.then(value => value, error => { throw statedReason(error); }) : result;
  };
}

export function stateRefusal(error, { program, args: request } = {}) {
  if (!(error instanceof Error)) return error;
  const args = dataOf(request);
  const stated = getErrorDetails(error) ?? {};
  const untyped = stated.code === undefined || stated.code === "action-failed";
  const operation = stated.action ?? stated.operation;
  const path = stated.optionPath === undefined ? undefined : machinePath(stated.optionPath, args);
  const found = declaredWayOut(operation, args, { ...stated, optionPath: path, code: untyped ? undefined : stated.code }, program);
  const made = verifiedUse(operation, args, { ...stated, ...found, code: untyped ? found?.code : stated.code }, program, error);
  const given = { ...stated, ...found, ...made };
  if (made !== undefined && made.use !== stated.use) {
    delete given.target;
    if (made.target !== undefined) given.target = made.target;
    if (made.use === undefined) delete given.use;
  }
  const { code, reason } = familyOf(error, given);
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
  if (made !== undefined && made.use !== stated.use) {
    // The call found replaces the one the thrower advised; a call that does
    // not run here is not advised.
    const own = withoutAdvice(error) ?? error.message;
    const missing = code === "missing-resource" || reason === "missing-resource";
    const advice = made.use === undefined ? "" : made.advice ?? (missing ? ` ${made.use}(...) makes it.` : ` ${made.use}(...) is the call that runs here.`);
    if (own !== error.message || advice !== "") refusal = new error.constructor(`${own}${advice}`, { cause: error });
  }
  // A trial's own refusal is not completed by another trial: the room a
  // tried edit lacks is read from its details, not searched for again.
  if (trials === 0 && ROOM_REASONS.includes(reason) && details.use === undefined && strictCanvas(program) &&
    hasAction(program, "editCanvas")) {
    details.use = "editCanvas";
    refusal = new error.constructor(`${error.message}${estimatedTextNote(program, details)}` +
      `${roomNeeded(program, getErrorDetails(error)?.canvasOverflow, operation, args)} editCanvas({ layout: "auto" }) lets the Canvas make the room.`, { cause: error });
  }
  return restateErrorDetails(refusal, details);
}
