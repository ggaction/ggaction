import { cloneAndFreeze } from "../core/immutable.js";
import { invokeActionStages } from "../core/action.js";
import { drainStages } from "../core/stages.js";

const STAGES = Object.freeze([
  "scales",
  "marks",
  "guides",
  "layout",
  "highlights"
]);

const STAGE_SET = new Set(STAGES);

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function clonePlanValue(value, path) {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (Array.isArray(value)) {
    return Object.freeze(value.map((item, index) =>
      clonePlanValue(item, `${path}[${index}]`)
    ));
  }
  if (isPlainObject(value)) {
    const clone = {};
    for (const key of Object.keys(value)) {
      if (value[key] === undefined) continue;
      clone[key] = clonePlanValue(value[key], `${path}.${key}`);
    }
    return Object.freeze(clone);
  }
  throw new TypeError(
    `${path} must contain only finite JSON-compatible values.`
  );
}

function canonicalValue(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalValue).join(",")}]`;
  }
  if (isPlainObject(value)) {
    return `{${Object.keys(value).sort().map(key =>
      `${JSON.stringify(key)}:${canonicalValue(value[key])}`
    ).join(",")}}`;
  }
  return JSON.stringify(value);
}

function normalizeStep(step, index) {
  if (!isPlainObject(step)) {
    throw new TypeError(`Materialization step ${index} must be a plain object.`);
  }
  if (typeof step.op !== "string" || step.op.length === 0) {
    throw new TypeError(
      `Materialization step ${index} op must be a non-empty string.`
    );
  }
  if (step.args !== undefined && !isPlainObject(step.args)) {
    throw new TypeError(
      `Materialization step ${index} args must be a plain object.`
    );
  }
  return Object.freeze({
    op: step.op,
    ...(step.args === undefined
      ? {}
      : { args: clonePlanValue(step.args, `Materialization step ${index} args`) })
  });
}

function normalizeSteps(steps) {
  if (!Array.isArray(steps)) {
    throw new TypeError("Materialization plan stages must be arrays.");
  }
  return steps
    .filter(step => step !== undefined)
    .map((step, index) => normalizeStep(step, index));
}

function stepKey(step) {
  return `${JSON.stringify(step.op)}:${canonicalValue(step.args ?? null)}`;
}

function deduplicateSteps(steps) {
  const plan = [];
  const seen = new Set();
  for (const step of steps) {
    const key = stepKey(step);
    if (seen.has(key)) continue;
    seen.add(key);
    plan.push(step);
  }
  return Object.freeze(plan);
}

export function buildMaterializationPlan(stages = {}) {
  if (!isPlainObject(stages)) {
    throw new TypeError("Materialization plan stages must be a plain object.");
  }
  for (const stage of Object.keys(stages)) {
    if (!STAGE_SET.has(stage)) {
      throw new Error(`Unknown materialization stage "${stage}".`);
    }
  }
  return deduplicateSteps(STAGES.flatMap(stage =>
    normalizeSteps(stages[stage] ?? [])
  ));
}

// A plan that lays the whole chart out again for a Canvas: its scales, marks
// and guides. How often one is applied measures what a layout costs (fitting,
// settling, facets), independent of machine speed.
const canvasRebuildPlans = new WeakSet();
let canvasRebuilds = 0;
export function markCanvasRebuildPlan(plan) {
  canvasRebuildPlans.add(plan);
  return plan;
}
export function canvasRebuildCount() {
  return canvasRebuilds;
}

export function applyMaterializationPlan(program, plan) {
  return drainStages(applyMaterializationPlanStages(program, plan));
}

export function* applyMaterializationPlanStages(program, plan) {
  if (canvasRebuildPlans.has(plan)) canvasRebuilds += 1;
  const steps = deduplicateSteps(normalizeSteps(plan));
  const ownedSteps = typeof program?._withContext === "function" ? cloneAndFreeze(steps) : steps;
  let next = program;
  for (const [index, step] of steps.entries()) {
    if (typeof next?.[step.op] !== "function") {
      throw new Error(
        `Materialization operation "${step.op}" is not available on the program.`
      );
    }
    const previous = next;
    // Only execution context exposes the remaining normalized plan. Domain
    // owners decide which pending sibling operations affect their preflight.
    const scoped = typeof previous._withContext === "function";
    const current = scoped ? previous._withContext({ pendingMaterializationPlan: {
      steps: ownedSteps, next: index + 1
    } }) : previous;
    next = yield* invokeActionStages(current, current[step.op], step.args);
    // Each plan step is a separate stage boundary.
    yield;
    if (scoped) {
      const { pendingMaterializationPlan: _pending, ...context } = next.context;
      if (Object.hasOwn(previous.context, "pendingMaterializationPlan")) {
        context.pendingMaterializationPlan = previous.context.pendingMaterializationPlan;
      }
      next = next._clone({ context });
    }
  }
  return next;
}
