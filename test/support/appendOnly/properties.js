// Runs generated append-only sequences and checks their invariants.
//
// 1. A decision made earlier survives unless a later request changed or
//    removed it (the test model tracks the expected state).
// 2. The program a call extends is unchanged afterwards.
// 3. Replaying the calls, and loading a saved program and appending the rest,
//    reproduce the same graphics.
// 4. No untyped error: every refusal has a `code` and a `reason` or specific
//    code, a `use` names a callable action, and a call the contract says works
//    is not refused.
// 5. The drawn output agrees with the model (mark count, colour per category,
//    category order, title, legend, labels, axes).
// 6. The same request through another door (an encoder and the plot editor)
//    draws the same chart, or both refuse.
//
// A failure is shrunk to a minimal call sequence and printed as a runnable
// program.

import { getErrorDetails } from "ggaction/diagnostics";
import { deserializeProgram, serializeProgram } from "ggaction/persistence";
import { renderToSVG } from "ggaction/svg";

import { withoutAllocatedIdentity } from "../identity-equivalence.js";
import { programStateDigest as stateDigest } from "../program-state.js";
import { createSequence } from "./requests.js";
import { BASES, MARK, buildBase, findBase } from "./corpus.js";
import { checkDrawn } from "./drawn.js";
import { generateStep, initialModel, interpretStep, twinOf, viable } from "./model.js";

export { BASES };


const comparable = program => JSON.stringify(withoutAllocatedIdentity(program.graphicSpec));

// A program is immutable, so each base is built once. Building it a second
// time from the same calls must draw the same.
const bases = new Map();
function baseProgram(base) {
  if (!bases.has(base.id)) {
    const program = buildBase(base);
    if (comparable(buildBase(base)) !== comparable(program)) {
      throw new Error(`Building base ${base.id} twice drew different graphics.`);
    }
    bases.set(base.id, program);
  }
  return bases.get(base.id);
}

/** A typed refusal says what kind of refusal it is, not only that an action failed. */
export function isTyped(details) {
  return details !== undefined && typeof details.code === "string" &&
    (details.reason !== undefined || details.code !== "action-failed");
}

function failure(index, step, invariant, property, message, extra = {}) {
  return { index, key: step?.key ?? "base", invariant, property, message, ...extra };
}

export function signatureOf(found) {
  return `${found.invariant}/${found.property}@${found.key}`;
}

/**
 * Generates a sequence of up to `maxSteps` calls for a base. The same seed
 * always yields the same base, calls and arguments.
 */
export function generateSequence(seed, maxSteps) {
  const rng = createSequence(seed);
  const base = BASES[(seed - 1) % BASES.length];
  const length = 1 + Math.floor(rng() * maxSteps);
  let model = initialModel(base);
  const steps = [];
  for (let index = 0; index < length; index += 1) {
    const step = generateStep(model, rng, index);
    if (step === undefined) break;
    const interpretation = interpretStep(model, step, index);
    steps.push(step);
    if (interpretation.expect !== "refuse") model = interpretation.model;
  }
  return { base: base.id, steps };
}

/**
 * Runs one sequence. `tolerate(found, base)` names known failures: a tolerated
 * failure is recorded, its property stops being checked, and the run goes on.
 * Returns `{ invalid }` when the calls mean nothing for the model (a shrink
 * candidate), otherwise `{ failure, tolerated, notes }`.
 */
export function runSequence(sequence, { tolerate = () => false, replay = true } = {}) {
  const base = findBase(sequence.base);
  const tolerated = [], notes = [];
  let model = initialModel(base);
  let program;
  try {
    program = baseProgram(base);
  } catch (error) {
    return { failure: failure(-1, undefined, "base", "create", error.message), tolerated, notes };
  }
  const programs = [program];
  const applied = [];
  // Tolerated failures mark the property uncertain for the rest of the run.
  const settle = (found, index, step) => {
    for (const entry of found) {
      const named = failure(index, step, entry.invariant, entry.property, entry.message,
        { decision: entry.decision, setAt: entry.setAt, kind: model.kind, after: applied.map(done => done.key) });
      if (!tolerate(named, base)) return named;
      tolerated.push(named);
      model = { ...model, uncertain: [...new Set([...model.uncertain, ...(entry.covers ?? [entry.property, entry.decision])])] };
    }
    return undefined;
  };
  const drawnFailures = index => checkDrawn(program, model).map(entry => ({
    ...entry,
    invariant: entry.setAt === undefined ? "drawn" : entry.setAt === index ? "not-applied" : "decision-lost",
    covers: coverage(entry)
  }));

  const first = settle(drawnFailures(-1), -1, undefined);
  if (first) return { failure: first, tolerated, notes };

  for (const [index, step] of sequence.steps.entries()) {
    const interpretation = interpretStep(model, step, index);
    if (interpretation === undefined || (interpretation.expect !== "refuse" && !viable(interpretation.model))) {
      return { invalid: true, index };
    }
    const before = program;
    const digest = stateDigest(before);
    let next, error;
    try {
      next = before[step.op](structuredClone(step.args));
    } catch (thrown) {
      error = thrown;
    }
    if (stateDigest(before) !== digest) {
      return { failure: failure(index, step, "parent-changed", "state", "the call changed the program it extended"), tolerated, notes };
    }
    const twin = twinOf(model, step);
    if (twin !== undefined) {
      const found = settle(checkTwin(before, step, next, error, twin), index, step);
      if (found) return { failure: found, tolerated, notes };
    }
    if (error !== undefined) {
      const details = getErrorDetails(error);
      const summary = `${error.message}${details ? ` ${JSON.stringify(details)}` : ""}`;
      if (!isTyped(details)) {
        const found = settle([{ invariant: "untyped-error", property: "error", message: summary }], index, step);
        if (found) return { failure: found, tolerated, notes };
      } else if (details.use !== undefined && typeof before[details.use] !== "function") {
        const found = settle([{ invariant: "use-not-callable", property: details.use, message: summary }], index, step);
        if (found) return { failure: found, tolerated, notes };
      } else if (interpretation.expect === "ok" ||
          (interpretation.expect === "may" && interpretation.reasons && !interpretation.reasons.includes(details.reason))) {
        const found = settle([{ invariant: "refused", property: details.reason ?? details.code, message: summary }], index, step);
        if (found) return { failure: found, tolerated, notes };
      }
      notes.push({ index, key: step.key, refused: details?.reason ?? details?.code, typed: isTyped(details) });
      continue;
    }
    if (interpretation.expect === "refuse") {
      // A documented refusal that now succeeds: the model has no expectation
      // for what follows, so the rest of the sequence is not checked.
      notes.push({ index, key: step.key, accepted: true });
      return { tolerated, notes, stopped: index };
    }
    model = interpretation.model;
    program = next;
    programs.push(program);
    applied.push(step);
    const found = settle(drawnFailures(index), index, step);
    if (found) return { failure: found, tolerated, notes };
  }

  const last = sequence.steps.length;
  try {
    renderToSVG(program);
  } catch (error) {
    const found = settle([{ invariant: "render", property: "svg", message: error.message }], last, { key: "render" });
    if (found) return { failure: found, tolerated, notes };
  }
  if (replay) {
    const found = checkReplay(base, applied, programs, last);
    const settled = found && settle([found], last, { key: found.key });
    if (settled) return { failure: settled, tolerated, notes };
  }
  return { tolerated, notes };
}

const sorted = value => Array.isArray(value) ? value.map(sorted)
  : value !== null && typeof value === "object"
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])])) : value;
const sameDrawing = program => JSON.stringify(sorted(withoutAllocatedIdentity(program.graphicSpec)));

// Invariant 6: one request, two doors, one chart.
function checkTwin(before, step, next, error, twin) {
  let other, otherError;
  try {
    other = before[twin.op](structuredClone(twin.args));
  } catch (thrown) {
    otherError = thrown;
  }
  const said = (op, args, thrown) => `${op}(${JSON.stringify(args)})${thrown ? ` refused: ${thrown.message}` : ""}`;
  // The same drawing: the doors may write an object's keys in another order.
  const differs = (error === undefined) !== (otherError === undefined) ||
    (error === undefined && sameDrawing(next) !== sameDrawing(other));
  return differs ? [{ invariant: "door-differs", property: `${step.op}/${twin.op}`, decision: step.key,
    message: `${said(step.op, step.args, error)} and ${said(twin.op, twin.args, otherError)} draw different charts` }] : [];
}

// A tolerated drawn failure stops checking what it is about.
function coverage(entry) {
  const covers = [entry.property, entry.decision];
  if (entry.property === "mark-count") covers.push("count");
  if (entry.property.startsWith("color")) covers.push("color");
  if (entry.property.startsWith("legend")) covers.push("legend");
  if (entry.property.startsWith("axis") || entry.property.startsWith("grid")) covers.push("axes");
  return covers;
}

// Invariant 3: the calls, replayed, draw the same; a saved program loads to
// the same graphics, and the calls appended after loading draw the same.
function checkReplay(base, applied, programs, index) {
  const final = programs.at(-1);
  const replayed = applied.reduce((program, call) => program[call.op](structuredClone(call.args)), buildBase(base));
  if (comparable(replayed) !== comparable(final)) {
    return { invariant: "replay", property: "calls", key: "replay", message: "replaying the calls drew different graphics" };
  }
  let loaded;
  try {
    loaded = deserializeProgram(serializeProgram(final));
  } catch (error) {
    return { invariant: "replay", property: "load", key: "replay", message: `a saved program does not load: ${error.message}` };
  }
  if (JSON.stringify(loaded.graphicSpec) !== JSON.stringify(final.graphicSpec)) {
    return { invariant: "replay", property: "load", key: "replay", message: "a saved program loads to different graphics" };
  }
  const middle = Math.floor(applied.length / 2);
  if (applied.length >= 2) {
    let resumed;
    try {
      resumed = applied.slice(middle).reduce((program, call) => program[call.op](structuredClone(call.args)),
        deserializeProgram(serializeProgram(programs[middle])));
    } catch (error) {
      return { invariant: "replay", property: "resume", key: "replay", message: `appending to a loaded program failed: ${error.message}` };
    }
    if (comparable(resumed) !== comparable(final)) {
      return { invariant: "replay", property: "resume", key: "replay", message: `appending after loading at step ${middle} drew different graphics` };
    }
  }
  return undefined;
}

/**
 * Removes calls while the same failure (invariant, property and call key)
 * still happens. Calls after the failing one are dropped first.
 */
export function shrinkSequence(sequence, found, options = {}) {
  const target = signatureOf(found);
  const fails = candidate => {
    const result = runSequence(candidate, options);
    return !result.invalid && result.failure !== undefined && signatureOf(result.failure) === target;
  };
  let current = sequence;
  if (found.index >= 0 && found.key !== "replay" && found.key !== "render") {
    const truncated = { ...current, steps: current.steps.slice(0, found.index + 1) };
    if (fails(truncated)) current = truncated;
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (let index = current.steps.length - 1; index >= 0; index -= 1) {
      const candidate = { ...current, steps: current.steps.filter((_, position) => position !== index) };
      if (fails(candidate)) { current = candidate; changed = true; }
    }
  }
  return current;
}

const literal = value => JSON.stringify(value, null, 0)
  .replace(/"([A-Za-z_$][\w$]*)":/g, "$1: ")
  .replace(/,(?=\S)/g, ", ");

function callText(step) {
  if (step.op === "reviseData") return `.reviseData({ values: revisedRows(${JSON.stringify(stepDataset(step))}, ${JSON.stringify(step.variant)}) })`;
  return `.${step.op}(${Object.keys(step.args).length ? literal(step.args) : ""})`;
}

const stepDataset = step => step.dataset;

/** The sequence as a program a person can paste and run. */
export function formatRepro(sequence) {
  const base = findBase(sequence.base);
  const lines = [
    `// base ${base.id}; rows: DATASETS.${base.dataset}.rows (test/support/appendOnly/corpus.js)`,
    "chart()",
    "  .createCanvas()",
    `  .createData({ id: ${JSON.stringify(base.dataset)}, values: DATASETS.${base.dataset}.rows, keyField: "id" })`,
    `  .${base.create.op}(${literal(base.create.args)})`,
    ...base.extra.map(call => `  .${call.op}(${literal(call.args)})`),
    ...sequence.steps.map(step => `  ${callText({ ...step, dataset: base.dataset })}`)
  ];
  return lines.join("\n");
}

/** One line per call, for a failure list. */
export function describeSequence(sequence) {
  return [sequence.base, ...sequence.steps.map(step => step.op === "reviseData"
    ? `reviseData(${step.variant})` : `${step.op}(${Object.keys(step.args).length ? literal(step.args) : ""})`)].join(" > ");
}

export { MARK };
