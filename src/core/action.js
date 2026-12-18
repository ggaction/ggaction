import { hasAction } from "./programActions.js";
import { validateKeys } from "./validation.js";
import { annotateError, getErrorDetails } from "./diagnostics.js";
import { DEFAULT_ACTION_METHODS } from "./vocabulary.js";
import { freezeOwned, isOwned, isPlainObject } from "./immutable.js";

import { ownDataProperties } from "./ownData.js";
import { drainStages } from "./stages.js";
import { stateRefusal } from "./refusals.js";
import {
  constantColorReading, neighbouringReadings, neighbouringValues, optionRoute, removalOf, writtenOptionPath, refusedOptionValue, optionSaidTwice, refusedOption, refusesOptionName, rejectsOptionValue, routedOptionValue
} from "./optionAliases.js";

const metadataByWrappedAction = new WeakMap();
const implementationByWrappedAction = new WeakMap();
const sourceByEnteredAction = new WeakMap();
const invocationScopes = new WeakMap();
const summariesByArguments = new WeakMap();
const invocationRuns = new WeakMap();
const stagedImplementations = new WeakMap();
let actionCompletionHook;
const targetDispatchers = new WeakMap();
const resultValidators = new WeakMap();
// The library's own actions: every method of the full entry, and every action
// a built-in program class records (its internal steps and the composition calls).
const BUILT_IN_ACTIONS = new Set(DEFAULT_ACTION_METHODS);
export function recordBuiltInOperations(operations) {
  for (const operation of operations) BUILT_IN_ACTIONS.add(operation);
}
const UNSCOPED_PRIMITIVES = new Set(["createGraphics", "editGraphics", "editSemantic", "createData", "applyDataUpdate", "createImageResource", "replaceImageResource", "createFontResource", "replaceFontResource", "createGraphData", "createInferredGraphData", "createFlowData"]);

// Private built-in wiring only. The original wrapper still owns the complete
// invocation and its return value; the owner grants no action/result authority.
export function bindActionInvocationScope(wrapped, enter) {
  if (!metadataByWrappedAction.has(wrapped) || typeof enter !== "function") throw new TypeError("Expected a wrapped action and invocation owner.");
  if (invocationScopes.has(wrapped)) throw new TypeError("Invocation owner is already bound.");
  invocationScopes.set(wrapped, enter);
  return wrapped;
}

// Prepared updates must compare their base with the caller's receiver, before
// _enterAction creates the immutable trace branch. This evidence is valid only
// during this invocation; it is never copied to program state or trace.
export function actionSource(program) {
  const source = sourceByEnteredAction.get(program);
  if (source === undefined) throw new TypeError("Action source requires an active wrapped invocation.");
  return source;
}

// Internal source writers retain payloads in semantic state, while their
// primitive trace records only a bounded description of that exact argument.
// This authority is transient and never becomes an action option.
export function withActionArgumentSummary(args, summary, operation) {
  ownDataProperties(args, "Action arguments");
  const previous = summariesByArguments.get(args);
  summariesByArguments.set(args, summarizeArgs(summary));
  try { return operation(args); }
  finally {
    if (previous === undefined) summariesByArguments.delete(args);
    else summariesByArguments.set(args, previous);
  }
}
export function registerActionTargetDispatcher(ProgramClass, dispatcher) {
  targetDispatchers.set(ProgramClass, dispatcher);
}

// Private assembly hook: how a request said to a whole composition, with no
// view named, finds the views it is about.
const viewDispatchers = new WeakMap();
export function registerCompositionViewDispatcher(ProgramClass, dispatcher) {
  viewDispatchers.set(ProgramClass, dispatcher);
}

function viewDispatcher(ProgramClass) {
  for (let owner = ProgramClass; owner; owner = Object.getPrototypeOf(owner)) {
    if (viewDispatchers.has(owner)) return viewDispatchers.get(owner);
  }
}
const FACET_SOURCE_EXCLUDED = /^(?:_|materialize|rematerialize|replay|editSemantic$|editGraphics$|createGraphics$)/;

function replaysOnFacetSource(program, operation) {
  return program.compositionSpec?.type === "facet" && program.actionStack.length === 0 &&
    hasAction(program, "editFacetSource") && hasAction(program, operation) &&
    DEFAULT_ACTION_METHODS.includes(operation) && !FACET_SOURCE_EXCLUDED.test(operation);
}

function targetDispatcher(ProgramClass) {
  for (let owner = ProgramClass; owner; owner = Object.getPrototypeOf(owner)) {
    if (targetDispatchers.has(owner)) return targetDispatchers.get(owner);
  }
}


export function supportsScopedActionTargets(ProgramClass, operation) {
  return !UNSCOPED_PRIMITIVES.has(operation) && targetDispatcher(ProgramClass) !== undefined;
}

// Private assembly hook: validation reads the completed immutable candidate and
// may reject it, but cannot replace it or perform materialization.
export function registerActionResultValidator(ProgramClass, validator) {
  if (typeof validator !== "function") throw new TypeError("Action result validator must be a function.");
  resultValidators.set(ProgramClass, validator);
}

function validateActionResult(ProgramClass, result) {
  for (let owner = ProgramClass; owner; owner = Object.getPrototypeOf(owner)) {
    if (resultValidators.has(owner)) { resultValidators.get(owner)(result); return; }
  }
}

// A rule a domain applies to every successful result of one named action,
// inside that action: the change belongs to the action's own trace entry.
// One policy per operation; a second registration for it is a programming error.
const resultPolicies = new Map();
export function registerActionResultPolicy(operation, policy) {
  if (typeof operation !== "string" || typeof policy !== "function") {
    throw new TypeError("An action result policy requires an operation name and a function.");
  }
  const existing = resultPolicies.get(operation);
  if (existing !== undefined && existing !== policy) {
    throw new Error(`Action "${operation}" already has a result policy.`);
  }
  resultPolicies.set(operation, policy);
}

// A rule that holds after every request an author writes, whichever action it
// was. It sees the result and the program the request started from, and
// returns the result or a completed one; what it adds belongs to the request's
// trace entry. Registered once per rule; each must be cheap when it has nothing to do.
const requestInvariants = [];
// Requests open on the call stack. An action may build another program with
// requests of its own (a facet deriving its cells); those are not requests an
// author wrote, and rules about the author's request ask for the outermost one.
let openRequests = 0;
export function isNestedRequest() {
  return openRequests > 1;
}
export function registerRequestInvariant(invariant) {
  if (typeof invariant !== "function") throw new TypeError("A request invariant must be a function.");
  if (!requestInvariants.includes(invariant)) requestInvariants.push(invariant);
}

// The trace is the author's history: one node per request, with the steps an
// action took to carry it out beneath it. A request that rebuilds what an
// earlier request recorded (a plot built again from its record) restates that
// request; its steps say nothing the author decided, so the request is kept as
// one node and its steps are not. The innermost open request is the one asking.
const restatingRequests = new Set();
export function restatesRecordedRequest() {
  if (openRequests > 0 && !keepRestatedSteps) restatingRequests.add(openRequests);
}

// Repository tooling that reads which actions an action calls (the action
// relationship generator) records the steps of restating requests too. Not
// part of any package entry.
let keepRestatedSteps = false;
export async function withRestatedSteps(run) {
  const previous = keepRestatedSteps;
  keepRestatedSteps = true;
  try { return await run(); } finally { keepRestatedSteps = previous; }
}

// A request written without a target acts on the one its action resolved. The
// node records that resolution, so history read later says what the request was
// about, not what an untargeted call would pick from the chart as it is then.
let requestTargetReader;
export function registerRequestTargetReader(reader) {
  if (typeof reader !== "function") throw new TypeError("A request target reader must be a function.");
  requestTargetReader = reader;
}

// The options a request was written with, as written, when they are plain
// data of bounded size: the node can then be replayed by calling its action
// with them. `args` stays the bounded summary every node keeps (an array is
// its count), so a large dataset is never held twice. A node keeps `request`
// only where the summary differs from what was written: none when `args` is
// exactly the request, `null` when the request cannot be replayed from data.
const MAX_REQUEST_VALUES = 4096;
export function recordedRequest(written) {
  if (!isPlainObject(written)) return undefined;
  let budget = MAX_REQUEST_VALUES;
  const copy = value => {
    if (--budget < 0) throw RangeError("request too large");
    if (value === null || ["string", "boolean"].includes(typeof value)) return value;
    if (typeof value === "number") { if (!Number.isFinite(value)) throw TypeError("not data"); return value; }
    if (Array.isArray(value)) return freezeOwned(value.map(copy));
    if (isPlainObject(value)) {
      const entries = Object.entries(Object.getOwnPropertyDescriptors(value)).filter(([, descriptor]) => descriptor.enumerable);
      if (entries.some(([, descriptor]) => !Object.hasOwn(descriptor, "value"))) throw TypeError("not data");
      return freezeOwned(Object.fromEntries(entries.filter(([, descriptor]) => descriptor.value !== undefined)
        .map(([key, descriptor]) => [key, copy(descriptor.value)])));
    }
    throw TypeError("not data");
  };
  try { return copy(written); } catch { return undefined; }
}

function sameData(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameData(a[key], b[key]));
}

function closeRequestNode(result, source, metadata, args, restating, written) {
  const root = result.trace;
  const list = childList(root);
  const node = list.tail?.value;
  if (node === undefined || node.id !== result.actionStack.at(-1)?.id) return result;
  const target = args.target === undefined && args.id === undefined && requestTargetReader !== undefined
    ? requestTargetReader(source, result, metadata.op) : undefined;
  const recorded = recordedRequest(written);
  const request = recorded === undefined ? null : sameData(recorded, node.args) ? undefined : recorded;
  if (!restating && target === undefined && request === undefined) return result;
  const closed = freezeOwned({
    id: node.id, op: node.op, description: node.description, args: node.args,
    ...(request === undefined ? {} : { request }),
    ...(target === undefined ? {} : { resolved: freezeOwned({ target }) }),
    children: restating ? freezeOwned([]) : node.children
  });
  const trace = withChildList(root, { tail: { value: closed, previous: list.tail.previous }, length: list.length });
  return new result.constructor({ ...result, trace,
    actionSequence: restating ? Number(node.id.slice(1)) : result._actionSequence });
}

// A rule a domain applies to a top-level request of one named action before
// its implementation runs: it may answer the request by other actions, which
// then run as this action's children, or return undefined to let it proceed.
const requestRoutes = new Map();
export function registerActionRoute(operation, route) {
  if (typeof operation !== "string" || typeof route !== "function") {
    throw new TypeError("An action route requires an operation name and a function.");
  }
  const existing = requestRoutes.get(operation);
  if (existing !== undefined && existing !== route) {
    throw new Error(`Action "${operation}" already has a route.`);
  }
  requestRoutes.set(operation, route);
}

// A rule a domain applies to the arguments of one named action before anything
// else reads them, at every depth: it returns them in the action's own words
// (a shared word for a role becomes the option the action has for it). The
// implementation, its route, its result policy and its recoveries all see what
// it returns; the trace keeps what the caller wrote. A rejected word is thrown
// here, before any state changes.
const argumentReaders = new Map();
export function registerActionArgumentReader(operation, reader) {
  if (typeof operation !== "string" || typeof reader !== "function") {
    throw new TypeError("An action argument reader requires an operation name and a function.");
  }
  const existing = argumentReaders.get(operation);
  if (existing !== undefined && existing !== reader) {
    throw new Error(`Action "${operation}" already has an argument reader.`);
  }
  argumentReaders.set(operation, reader);
}

// A reader reads plain data only. Arguments with getters are left to the
// action's own validation, which refuses them without calling a getter.
function readsAsData(value, seen = new Set()) {
  if (value === null || typeof value !== "object") return true;
  if (!Array.isArray(value) && !isPlainObject(value)) return true;
  if (seen.has(value)) return true;
  seen.add(value);
  for (const descriptor of Object.values(Object.getOwnPropertyDescriptors(value))) {
    if (!Object.hasOwn(descriptor, "value") || !readsAsData(descriptor.value, seen)) return false;
  }
  return true;
}

// A rule a domain applies when an action's own implementation rejects a
// request: it may answer the request another way (its result is then this
// action's result, made by child actions) or return undefined to let the
// error stand. An error raised by a child action is never offered here.
const recoveries = [];
export function registerActionRecovery(recover) {
  if (typeof recover !== "function") throw new TypeError("An action recovery must be a function.");
  if (!recoveries.includes(recover)) recoveries.push(recover);
}

// A rule a domain applies when a request an author wrote is rejected,
// whichever action raised the error. `replay(program)` runs the request's own
// implementation on another program, inside the request's trace entry; the
// rule returns that result, or undefined to let the error stand. It is told
// the request's operation last, as an action recovery is.
const requestRecoveries = [];
export function registerRequestRecovery(recover) {
  if (typeof recover !== "function") throw new TypeError("A request recovery must be a function.");
  if (!requestRecoveries.includes(recover)) requestRecoveries.push(recover);
}

// A rule a domain applies to the refusal of a request an author wrote, once
// no recovery answered it: it returns the refusal said for what the author
// asked (a step the request took failed over a name the author never gave),
// or undefined to let it stand. `source` is the program the request extends.
const requestRefusals = [];
export function registerRequestRefusal(refine) {
  if (typeof refine !== "function") throw new TypeError("A request refusal must be a function.");
  if (!requestRefusals.includes(refine)) requestRefusals.push(refine);
}

// A refusal offers as the next call only one the program has. A call another
// entry has (the Basic entry has no editPlot) is said in the message instead.
function callableUse(program, error) {
  const details = getErrorDetails(error);
  if (typeof details?.use !== "string" || hasAction(program, details.use)) return error;
  const { use, ...rest } = details;
  return annotateError(new error.constructor(
    `${error.message} This program has no ${use}: the full "ggaction" entry has it; continue this program there with chart(program).${use}(...).`, { cause: error }), rest);
}

// A request that asks for nothing is answered with the chart as it is, so an
// appended call reads the same whatever an earlier step did. An action's own
// refusal says so in one of three ways: it would only restate what already
// holds (`reason: "no-change"`); a `remove*` action found nothing to remove
// (nothing of the kind is there, or the mark it names has none); or an `edit*`
// request an author wrote names what to edit and states no change, which its
// action refuses as `invalid-option` about no option in particular. A removal
// that had already called another action was removing something, and its
// failure stands. Any other refusal stands too: one about a name
// (`resourceId`), an option (`optionPath`) or a narrower `reason`, and an
// untyped one, which may be a real failure of an edit that accepts an empty
// request. An empty edit one action makes of another keeps its refusal: the
// caller may be validating with it.
const ADDRESS_OPTIONS = new Set(["target", "id"]);
function asksForNothing(operation, args, details, { outright, authored }) {
  if (details?.reason === "no-change") return true;
  if (/^remove[A-Z]/.test(operation)) {
    return outright && (details?.resourceId === undefined
      ? details?.code === "missing-resource" || details?.reason === "missing-resource"
      : details.reason === "mark-type");
  }
  return authored && /^edit[A-Z]/.test(operation) && !UNSCOPED_PRIMITIVES.has(operation) &&
    details?.code === "invalid-option" && details.optionPath === undefined &&
    details.resourceId === undefined && details.reason === undefined &&
    Object.keys(args).every(key => ADDRESS_OPTIONS.has(key));
}

// A request the author wrote with a neighbouring word for an option the
// action names otherwise (`id` for `target`, `source` for `data`, a plural
// for its singular, a group written flat; see optionAliases.js), at the top
// of the call or inside one of its option objects, is the request they meant:
// it runs again in the action's own words, and its own answer stands. A call
// with several such words is read one word at a time. A word another action
// owns (`layout`, `stack`) runs as that action after this one. Both words
// written at once is refused, naming the word the action takes. A word a
// reading wrote is not read again: `fill` read as `color` is not then `stroke`.
const NEIGHBOUR_READINGS = 8;
const neighbourRetries = new WeakMap();
// A request is read again in neighbouring words only when it is plain data: an
// accessor would run again on every reading, and a refused request is never
// read twice through its accessors. Descriptors are inspected, never read.
function plainRequest(value, depth = 0) {
  if (value === null || typeof value !== "object") return true;
  if (depth > 8) return false;
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return true;
  for (const descriptor of Object.values(Object.getOwnPropertyDescriptors(value))) {
    if (!Object.hasOwn(descriptor, "value") || !plainRequest(descriptor.value, depth + 1)) return false;
  }
  return true;
}

function requestInNeighbouringWords(program, operation, args, error) {
  const { budget, read } = neighbourRetries.get(args) ?? { budget: NEIGHBOUR_READINGS, read: [] };
  if (budget === 0) return undefined;
  if (!plainRequest(args)) return undefined;
  const refused = refusedOption(error, args);
  if (refused === undefined) {
    return removalInWords(program, operation, args, error) ?? constantColorInWords(program, args, error, { budget, read }) ??
      valueInNeighbouringWords(program, args, error, { budget, read });
  }
  const { key, path } = refused;
  if (read.includes(key)) return undefined;
  const route = path.length === 0 ? optionRoute(key) : undefined;
  if (route !== undefined) {
    if (!hasAction(program, route.action)) return undefined;
    const rest = Object.fromEntries(Object.entries(args).filter(([name]) => name !== key));
    const target = typeof args.target === "string" ? args.target
      : /^create[A-Z]/.test(operation) && typeof args.id === "string" ? args.id : undefined;
    neighbourRetries.set(rest, { budget: 0, read });
    return function* (run) {
      const made = Object.keys(rest).length === 0 ? program : yield* run(program, rest);
      return made[route.action]({ ...(target === undefined ? {} : { target }), [route.option]: routedOptionValue(route, args[key]) });
    };
  }
  const holder = path.reduce((object, name) => object[name], args);
  const restate = object => path.length === 0 ? object : replaceAtPath(args, path, object);
  const readings = neighbouringReadings(key, holder, { create: path.length === 0 && /^create[A-Z]/.test(operation), operation });
  return function* (run) {
    for (const reading of readings) {
      if (reading.saidTwice !== undefined) {
        const [canonical] = reading.words;
        if (path.length !== 0) throw optionSaidTwice(error, operation, key, canonical);
        // Whether the action takes the other word is its own answer to the call without this one.
        const without = Object.fromEntries(Object.entries(args).filter(([name]) => name !== key));
        neighbourRetries.set(without, { budget: 0, read });
        try { yield* run(program, without); } catch (trial) { if (refusesOptionName(trial, canonical)) continue; }
        throw optionSaidTwice(error, operation, key, canonical);
      }
      const request = restate(reading.object);
      const written = reading.renamed !== undefined || reading.group ? reading.words : [];
      neighbourRetries.set(request, { budget: budget - 1, read: [...read, ...written] });
      try { return yield* run(program, request); }
      catch (retry) {
        if (reading.words.some(word => refusesOptionName(retry, word))) continue;
        // A neighbour whose value does not fit was not the word meant; the next may be.
        if (reading.renamed !== undefined && rejectsOptionValue(retry, reading.renamed)) continue;
        throw retry;
      }
    }
    throw error;
  };
}

// A value the action does not take, written for a word it does, read as the
// neighbouring value it takes (see optionAliases.js). The reading stands only
// when the call then runs; otherwise the refusal of the value written stands.
function valueInNeighbouringWords(program, args, error, { budget, read }) {
  const key = refusedOptionValue(error, args);
  if (key === undefined) return undefined;
  return function* (run) {
    for (const value of neighbouringValues(key, args[key])) {
      const request = { ...args, [key]: value };
      neighbourRetries.set(request, { budget: budget - 1, read });
      let made;
      try { made = yield* run(program, request); } catch { continue; /* The value written is refused as it was. */ }
      // The reset marker is read as the word "auto" only where the option
      // knows that word. An option that takes any text (an id, a title)
      // would take it as that text, so there the refusal stands.
      if (args[key] === null && (yield* takesAnyText(run, program, args, key, { budget, read }))) break;
      return made;
    }
    throw error;
  };
}

// A colour written for a field the data does not have is that constant
// colour (optionAliases.js). The reading stands when the call then runs;
// otherwise the action's answer to the colour stands, as it would to
// the colour written as a value.
function constantColorInWords(program, args, error, { budget, read }) {
  const request = constantColorReading(error, args);
  if (request === undefined) return undefined;
  return function* (run) {
    neighbourRetries.set(request, { budget: budget - 1, read });
    return yield* run(program, request);
  };
}

function* takesAnyText(run, program, args, key, { budget, read }) {
  const request = { ...args, [key]: "not-a-word-of-any-option" };
  neighbourRetries.set(request, { budget: budget - 1, read });
  try { yield* run(program, request); return true; } catch { return false; }
}

// `false` written for the words of a part removes the part (optionAliases.js).
function removalInWords(program, operation, args, error) {
  const key = Object.keys(args).find(name => removalOf(program, operation, name, args[name]) !== undefined);
  if (key === undefined) return undefined;
  if (writtenOptionPath(error) !== key && !Object.keys(args).every(name => name === key || name === "target")) return undefined;
  const removal = removalOf(program, operation, key, args[key]);
  const target = args.target === undefined ? {} : { target: args.target };
  const rest = Object.fromEntries(Object.entries(args).filter(([name]) => name !== key && name !== "target"));
  return function* (run) {
    const made = Object.keys(rest).length === 0 ? program : yield* run(program, { ...rest, ...target });
    return made[removal.action]({ ...(removal.action.startsWith("edit") ? target : {}), ...removal.options });
  };
}

function replaceAtPath(object, [name, ...path], value) {
  return { ...object, [name]: path.length === 0 ? value : replaceAtPath(object[name], path, value) };
}

// Counts wrapped calls, so a call can tell whether it made another.
let invocations = 0;

export function setActionCompletionHook(hook) {
  if (hook !== undefined && typeof hook !== "function") {
    throw new TypeError("Action completion hook must be a function.");
  }
  actionCompletionHook = hook;
}

export function getWrappedActionMetadata(value) {
  return metadataByWrappedAction.get(value);
}

export function invokeWrappedActionImplementation(value, program, args = {}) {
  const stages = stagedImplementations.get(value);
  if (stages !== undefined) return drainStages(stages.call(program, args));
  const implementation = implementationByWrappedAction.get(value);
  if (implementation === undefined) {
    throw new TypeError("Expected an action created by action().");
  }
  return implementation.call(program, args);
}

function referenceType(value) {
  for (let owner = value; owner !== null; owner = Object.getPrototypeOf(owner)) {
    const descriptor = Object.getOwnPropertyDescriptor(owner, "constructor");
    if (descriptor !== undefined) {
      if (!Object.hasOwn(descriptor, "value")) return "object";
      return Object.getOwnPropertyDescriptor(descriptor.value ?? {}, "name")?.value ?? "object";
    }
  }
  return "object";
}

function summarizeObject(value) {
  const summary = {};
  const ancestors = new WeakSet();
  const completed = new WeakMap();
  const stack = [{ value, summary, entries: undefined, index: 0 }];
  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    if (frame.entries === undefined) {
      if (ancestors.has(frame.value)) throw new TypeError("Action arguments must not contain circular references.");
      ancestors.add(frame.value);
      frame.entries = Object.entries(Object.getOwnPropertyDescriptors(frame.value)).filter(([, descriptor]) => descriptor.enumerable);
    }
    if (frame.index === frame.entries.length) {
      freezeOwned(frame.summary);
      completed.set(frame.value, frame.summary);
      ancestors.delete(frame.value);
      stack.pop();
      continue;
    }
    const [key, descriptor] = frame.entries[frame.index++];
    const item = descriptor.value;
    let target = key, result;
    if (!Object.hasOwn(descriptor, "value")) { target = `${key}Type`; result = "accessor"; }
    else if (Array.isArray(item)) { target = `${key}Count`; result = item.length; }
    else if (isPlainObject(item)) {
      result = completed.get(item);
      if (result === undefined) {
        result = {};
        stack.push({ value: item, summary: result, entries: undefined, index: 0 });
      }
    } else if (typeof item === "function") { target = `${key}Type`; result = "function"; }
    else if (item !== null && typeof item === "object") { target = `${key}Type`; result = referenceType(item); }
    else result = item;
    Object.defineProperty(frame.summary, target, { value: result, enumerable: true, configurable: true, writable: true });
  }
  return summary;
}

export function summarizeArgs(args) {
  if (!isPlainObject(args)) {
    throw new TypeError("Action arguments must be a plain object.");
  }

  return summarizeObject(args);
}

export function countActionNodes(node) {
  return node.children.reduce(
    (count, child) => count + 1 + countActionNodes(child),
    0
  );
}

export function createActionNode({ id, op, description, args }) {
  return freezeOwned({
    id,
    op,
    description,
    args,
    children: freezeOwned([])
  });
}

// Persistent child tails make appending the active (last) branch independent
// of sibling count. The public children property remains a stable frozen Array.
const childLists = new WeakMap();

function childList(node) {
  let list = childLists.get(node);
  if (list !== undefined) return list;
  let tail;
  for (const child of node.children) tail = { value: child, previous: tail };
  list = { tail, length: node.children.length };
  if (isOwned(node)) childLists.set(node, list);
  return list;
}

function readChildren() {
  const list = childLists.get(this);
  if (list.children === undefined) {
    const values = new Array(list.length);
    let item = list.tail;
    for (let index = list.length - 1; index >= 0; index -= 1) {
      values[index] = item.value;
      item = item.previous;
    }
    list.children = freezeOwned(values);
  }
  return list.children;
}

function withChildList(node, list) {
  // Keep one accessor identity across revisions. A new getter closure and
  // nonconfigurable descriptors per append force dictionary-shaped objects;
  // freezing those dominates long nested materialization traces in V8.
  // Copy data properties without evaluating the lazy children array.
  // The active branch has the same four fields at every depth. Preserve all
  // extra fields and their order on restored and extension nodes.
  const keys = Object.keys(node);
  const next = keys.length === 5 && keys[0] === "id" && keys[1] === "op" &&
    keys[2] === "description" && keys[3] === "args" && keys[4] === "children"
    ? { id: node.id, op: node.op, description: node.description, args: node.args }
    : Object.fromEntries(keys.filter(key => key !== "children").map(key => [key, node[key]]));
  Object.defineProperty(next, "children", { enumerable: true, get: readChildren });
  childLists.set(next, list);
  return freezeOwned(next);
}

function childAt(node, index) {
  const list = childList(node);
  return index === list.length - 1 ? list.tail.value : node.children[index];
}

function nodeAtPath(root, path) {
  let node = root;
  for (const index of path) {
    if (!Number.isInteger(index) || index < 0 || index >= childList(node).length) {
      throw new Error(`Unknown parent action path "${path.join(".")}".`);
    }
    node = childAt(node, index);
  }
  return node;
}

export function appendActionNodeAtPath(root, parentPath, actionNode) {
  if (!Array.isArray(parentPath)) {
    throw new TypeError("Parent action path must be an array.");
  }
  const parent = nodeAtPath(root, parentPath);
  const path = [...parentPath, childList(parent).length];

  function append(node, depth) {
    const list = childList(node);
    if (depth === parentPath.length) {
      return withChildList(node, {
        tail: { value: actionNode, previous: list.tail }, length: list.length + 1
      });
    }
    const index = parentPath[depth];
    const child = append(childAt(node, index), depth + 1);
    if (index === list.length - 1) {
      return withChildList(node, {
        tail: { value: child, previous: list.tail.previous }, length: list.length
      });
    }
    // Restored/extension traces may address an older sibling explicitly.
    let tail;
    for (let position = 0; position < list.length; position += 1) {
      tail = { value: position === index ? child : node.children[position], previous: tail };
    }
    return withChildList(node, { tail, length: list.length });
  }

  return { root: append(root, 0), path };
}

export function action(metadata, implementation) {
  return defineAction(metadata, implementation);
}

// A private staged definition has only its generator implementation: the
// synchronous method and staged callers both run that generator.
function defineAction(metadata, implementation, stages) {
  if (!isPlainObject(metadata)) {
    throw new TypeError("Action metadata must be a plain object.");
  }

  if (typeof metadata.op !== "string" || metadata.op.length === 0) {
    throw new TypeError("Action metadata requires a non-empty op.");
  }

  if (
    typeof metadata.description !== "string" ||
    metadata.description.length === 0
  ) {
    throw new TypeError("Action metadata requires a non-empty description.");
  }

  if (typeof (stages ?? implementation) !== "function") {
    throw new TypeError("Action implementation must be a function.");
  }

  const scope = metadata.scope ?? "unit";
  if (!["unit", "composition", "any"].includes(scope)) {
    throw new Error(`Unknown action scope "${scope}".`);
  }

  // Options are named, or described as `{ path, kind?, required?, choices? }`
  // for inspection; the action itself reads only their names.
  if (Array.isArray(metadata.options) && metadata.options.some(option => typeof option !== "string" &&
      !(isPlainObject(option) && typeof option.path === "string" && option.path.length > 0))) {
    throw new TypeError("Action metadata options must be option names or { path } descriptions.");
  }
  const described = Array.isArray(metadata.options) && metadata.options.some(option => typeof option !== "string");
  const ownedMetadata = freezeOwned({
    op: metadata.op,
    description: metadata.description,
    scope,
    ...(Array.isArray(metadata.options) ? { options: metadata.options.map(option => typeof option === "string" ? option : option.path) } : {}),
    ...(described ? { optionDefinitions: metadata.options.map(option => typeof option === "string" ? option
      : freezeOwned({ ...option, ...(Array.isArray(option.choices) ? { choices: freezeOwned([...option.choices]) } : {}) })) } : {})
  });

  // One invocation generator serves the synchronous wrapper and staged callers;
  // only a private staged implementation ever yields between row batches.
  function* run(self, args = {}) {
    const written = args;
    try {
      if (!isPlainObject(args)) {
        throw new TypeError("Action arguments must be a plain object.");
      }
  
      ownDataProperties(args, "Action arguments");
      const scoped = isPlainObject(args.target) || Array.isArray(args.target);
      const dispatch = scoped && !UNSCOPED_PRIMITIVES.has(ownedMetadata.op) ? targetDispatcher(self.constructor) : undefined;
      if (!dispatch && scope === "unit") {
        // A facet, grid or repeat is one unit drawn several times: an edit
        // appended to it edits that unit and the composition replays it.
        if (replaysOnFacetSource(self, ownedMetadata.op)) {
          return self.editFacetSource({ action: { method: ownedMetadata.op, options: args } });
        }
        if (self.compositionSpec !== undefined) {
          // A composition is several charts drawn together: a request said to
          // all of it is said to each of them.
          const views = viewDispatcher(self.constructor);
          if (views !== undefined) return views(self, wrappedAction, args);
          // A composition always names at least one child.
          const children = self.compositionSpec.children;
          throw annotateError(new Error(
            `${ownedMetadata.op} is not available on a composition ChartProgram.` +
            ` Name the view it edits: target: { childPath: ["${children[0]}"] }.`
          ), { code: "incompatible-resource", reason: "composition", candidates: [...children] });
        }
      }
      if (!dispatch && scope === "composition") self._assertCompositionProgram(ownedMetadata.op);

      const summarizedArgs = summariesByArguments.get(args) ?? summarizeArgs(args);
      // A scoped call reads its words inside the view it is dispatched to.
      const reader = dispatch ? undefined : argumentReaders.get(ownedMetadata.op);
      if (reader !== undefined && readsAsData(args)) args = reader(self, args, ownedMetadata.op);
      const staged = dispatch ? undefined : stages;
      const invoke = function* () {
        const entered = self._enterAction({
          ...ownedMetadata,
          args: summarizedArgs
        });
        sourceByEnteredAction.set(entered, self);
        const invocation = ++invocations;
        const request = !dispatch && self.actionStack.length === 0;
        if (request) openRequests += 1;
        const depth = openRequests;
        if (request) restatingRequests.delete(depth);
        try {
          // Only the request the author wrote is routed; calls an action makes are its own.
          const route = dispatch || self.actionStack.length !== 0 ? undefined : requestRoutes.get(ownedMetadata.op);
          let result = route?.(entered, args, ownedMetadata.op);
          if (result === undefined) {
            try {
              result = dispatch ? dispatch(entered, wrappedAction, args)
                : staged ? yield* staged.call(entered, args) : implementation.call(entered, args);
            } catch (error) {
              if (dispatch) throw error;
              // `operation` is written when an action fails, so an error without one is this action's own.
              const details = getErrorDetails(error);
              const own = details?.operation === undefined;
              if (own && asksForNothing(ownedMetadata.op, args, details,
                { outright: invocations === invocation, authored: self.actionStack.length === 0 })) result = entered;
              else for (const recover of own ? recoveries : []) {
                result = recover(entered, args, error, ownedMetadata.op);
                if (result !== undefined) break;
              }
              if (result === undefined && self.actionStack.length === 0) {
                const replay = program => staged ? drainStages(staged.call(program, args)) : implementation.call(program, args);
                for (const recover of requestRecoveries) {
                  result = recover(entered, error, replay, ownedMetadata.op);
                  if (result !== undefined) break;
                }
              }
              if (result === undefined && self.actionStack.length === 0) {
                for (const refine of requestRefusals) error = refine(self, args, error, ownedMetadata.op) ?? error;
                error = callableUse(self, error);
              }
              if (result === undefined) throw error;
            }
          }
  
          if (!(result instanceof self.constructor)) {
            throw new TypeError(`${ownedMetadata.op} must return a ChartProgram.`);
          }

          // A scoped call ran the policy inside the view it was dispatched to.
          const policy = dispatch ? undefined : resultPolicies.get(ownedMetadata.op);
          if (policy !== undefined) {
            result = policy(result, { source: self, operation: ownedMetadata.op, args });
            if (!(result instanceof self.constructor)) {
              throw new TypeError(`${ownedMetadata.op} result policy must return a ChartProgram.`);
            }
          }

          if (!dispatch && self.actionStack.length === 0) {
            for (const invariant of requestInvariants) {
              result = invariant(result, { source: self, operation: ownedMetadata.op, args });
              if (!(result instanceof self.constructor)) {
                throw new TypeError(`A request invariant must return a ChartProgram (after ${ownedMetadata.op}).`);
              }
            }
          }

          if (self.actionStack.length === 0 && actionCompletionHook !== undefined) {
            result = actionCompletionHook(result, {
              source: self,
              metadata: ownedMetadata,
              args: summarizedArgs
            });
            if (!(result instanceof self.constructor)) {
              throw new TypeError("Action completion hook must return a ChartProgram.");
            }
          }

          if (self.actionStack.length === 0) validateActionResult(self.constructor, result);
          if (request) {
            const restating = restatingRequests.has(depth);
            result = closeRequestNode(result, self, ownedMetadata, summarizedArgs, restating, written);
            // A request carried out by restating one is a restatement too (a
            // facet replaying a plot revision in each of its cells).
            if (restating && depth > 1) restatingRequests.add(depth - 1);
          } else if (dispatch && self.actionStack.length === 0) {
            // A call scoped to views is the author's request too: it keeps what was written.
            result = closeRequestNode(result, self, ownedMetadata, summarizedArgs, false, written);
          }
          return result._exitAction();
        } finally {
          if (request) { restatingRequests.delete(depth); openRequests -= 1; }
          sourceByEnteredAction.delete(entered);
        }
      };
      const enterScope = invocationScopes.get(wrappedAction);
      if (enterScope === undefined) return yield* invoke();
      // A bound invocation scope is process-wide while open, so it never spans a yield.
      const closeScope = enterScope(self, args);
      if (typeof closeScope !== "function") throw new TypeError("Invocation scope must return a synchronous closer.");
      let result, succeeded = false;
      try { result = drainStages(invoke()); succeeded = true; return result; }
      finally {
        if (succeeded) closeScope({ result });
        // A cleanup failure cannot replace the original native/validation error.
        else { try { closeScope(); } catch { /* The invocation error wins. */ } }
      }
    } catch (error) {
      // `operation` is the innermost action that failed; `action` is the one the caller invoked.
      const failure = annotateError(error, { code: "action-failed", operation: ownedMetadata.op,
        ...(self.actionStack.length === 0 ? { action: ownedMetadata.op } : {}) });
      // A built-in action's refusal leaves it typed: a specific code and a reason.
      // An extension action's own failure keeps "action-failed".
      const builtIn = self.actionStack.length === 0 && openRequests === 0 && BUILT_IN_ACTIONS.has(ownedMetadata.op);
      const stated = refusal => builtIn ? stateRefusal(refusal, { program: self, args: written }) : refusal;
      // A request written in an option's neighbouring word is retried in the
      // action's own word; the retry's own answer stands as it was stated.
      const meant = self.actionStack.length === 0 && isPlainObject(written)
        ? requestInNeighbouringWords(self, ownedMetadata.op, written, failure) : undefined;
      if (meant === undefined) throw stated(failure);
      try { return yield* meant(run); }
      catch (answer) {
        throw answer === failure || getErrorDetails(answer)?.reason === "option-renamed" ? stated(answer) : answer;
      }
    }
  }
  const wrappedAction = function wrappedAction(args) { return drainStages(run(this, args)); };
  invocationRuns.set(wrappedAction, run);

  metadataByWrappedAction.set(wrappedAction, ownedMetadata);
  if (stages === undefined) implementationByWrappedAction.set(wrappedAction, implementation);
  else stagedImplementations.set(wrappedAction, stages);
  return wrappedAction;
}

// Invoke a wrapped action as resumable stages: the same validation, trace,
// completion hook and result checks as the synchronous call, yielding only
// inside a private staged implementation.
export function* invokeActionStages(program, wrapped, args) {
  const run = invocationRuns.get(wrapped);
  // A plain program method keeps its exact synchronous call shape.
  if (run === undefined) return args === undefined ? wrapped.call(program) : wrapped.call(program, args);
  return yield* run(program, args);
}

// Private built-in staged action with an open option set, as action().
export function stagedAction(metadata, stages) {
  return defineAction(metadata, undefined, stages);
}

// Private built-in staged action: the synchronous method drains the same
// generator implementation that staged callers resume between row batches.
export function stagedClosedAction(metadata, options, stages) {
  return defineAction({ ...metadata, options }, undefined, function* (args = {}) {
    if (options !== undefined) validateKeys(args, options, metadata.op);
    return yield* stages.call(this, args);
  });
}

// Private built-in convenience: action() owns the object boundary and trace,
// while each definition supplies its closed option vocabulary exactly once.
export function closedAction(metadata, options, implementation) {
  return action({ ...metadata, options }, function (args = {}) {
    if (options !== undefined) validateKeys(args, options, metadata.op);
    return implementation.call(this, args);
  });
}
