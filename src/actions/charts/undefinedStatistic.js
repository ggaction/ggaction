import { hasAction } from "../../core/programActions.js";
import { registerRequestRefusal } from "../../core/action.js";
import { annotateError, getErrorDetails } from "../../core/diagnostics.js";
import { isPlainObject } from "../../core/immutable.js";
import { ownership } from "../../selectors/markOwners.js";
import { plotKindOfAction } from "./plotKinds.js";
import { plotRecord } from "./plotRecord.js";

// A statistic a group does not define (a deviation or a confidence bound of
// one value, any statistic of no finite value) leaves that group out of the
// chart. When it leaves out every group there is nothing to draw, and the
// grammar refuses as `statistic-undefined` in terms of the groups. This rule
// adds the next call to that refusal: the request the author wrote is tried
// again with a statistic one value defines, and the call that draws is named.

const STATED = Object.freeze(["aggregate", "summary", "op"]);
const operationOf = statistic => typeof statistic === "string" ? statistic : statistic?.op;

// The request with every statement of the undefined statistic replaced, the
// path of the first one, and how many there were.
function restate(value, statistic, replacement, path = []) {
  if (Array.isArray(value)) {
    let count = 0, first;
    const items = value.map((item, index) => {
      const next = restate(item, statistic, replacement, [...path, index]);
      count += next.count; first ??= next.first;
      return next.value;
    });
    return { value: count === 0 ? value : items, count, first };
  }
  if (!isPlainObject(value)) return { value, count: 0 };
  let count = 0, first;
  const entries = Object.entries(value).map(([key, entry]) => {
    if (STATED.includes(key) && operationOf(entry) !== undefined && operationOf(entry) === operationOf(statistic)) {
      count += 1; first ??= [...path, key];
      return [key, replacement];
    }
    const next = restate(entry, statistic, replacement, [...path, key]);
    count += next.count; first ??= next.first;
    return [key, next.value];
  });
  return { value: count === 0 ? value : Object.fromEntries(entries), count, first };
}

// A call written with only the words that lead to the statistic.
function sketch(operation, path, replacement, lead = "") {
  const body = path.reduceRight((inner, key) => Number.isInteger(key) ? `[${inner}]` : `{ ${key}: ${inner} }`, `"${replacement}"`);
  return `${operation}(${lead === "" ? body : body.replace("{ ", `{ ${lead}, `)})`;
}

// A call tried here is a request of its own: its refusal is not advised again.
let trying = false;
function draws(run) {
  trying = true;
  try { run(); return true; } catch { return false; } finally { trying = false; }
}

function statisticUndefined(source, args, error, operation) {
  const details = getErrorDetails(error);
  if (trying || details?.reason !== "statistic-undefined" || details.use !== undefined) return undefined;
  const request = isPlainObject(args) ? args : {};
  const replay = program => program[operation](args);
  const targets = () => {
    if (typeof request.target === "string") return [request.target];
    const owners = ownership(source);
    return source.semanticSpec.layers.filter(layer => !owners.has(layer.id)).map(layer => layer.id).reverse();
  };
  // An interval about a mean: the one about a median is defined for one value.
  if (details.candidates?.includes("iqr")) {
    if (operation === "changeAggregate" && draws(() => source.changeAggregate({ ...request, to: "median" }))) {
      return guided(error, details, operation,
        'An interval about a median is defined for a group of one value: changeAggregate({ to: "median" }).');
    }
    for (const channel of ["y", "x"]) {
      const said = request[channel];
      const { aggregate: _aggregate, ...role } = typeof said === "string" ? { field: said } : isPlainObject(said) ? said : {};
      if (draws(() => source[operation]({ ...request, [channel]: { ...role, center: "median", extent: "iqr" } }))) {
        return guided(error, details, operation, "An interval about a median is defined for a group of one value: " +
          `${operation}({ ${channel}: { center: "median", extent: "iqr" } }).`);
      }
    }
    return undefined;
  }
  for (const replacement of details.candidates ?? []) {
    // The request states the statistic: the same request with another one.
    const restated = operation === "changeAggregate"
      ? { count: 1, first: ["to"], value: { ...request, to: replacement } }
      : restate(request, details.statistic, replacement);
    if (restated.count > 0 && draws(() => source[operation](restated.value))) {
      return guided(error, details, operation,
        `Name a statistic every group has in the same call, such as ${sketch(operation, restated.first, replacement)}.`);
    }
    // A request that redraws the plot takes the statistic beside its words.
    if (restated.count === 0 && operation === "switchMark" &&
      draws(() => source.switchMark({ ...request, aggregate: replacement }))) {
      return guided(error, details, operation, "Name a statistic every group has in the same call: " +
        `${sketch(operation, ["aggregate"], replacement, typeof request.to === "string" ? `to: "${request.to}"` : "")}.`);
    }
    // Otherwise the plot's statistic is changed first, and the request follows.
    for (const target of restated.count > 0 ? [] : targets()) {
      const lead = `target: "${target}"`;
      if (hasAction(source, "editPlot") &&
        draws(() => replay(source.editPlot({ target, aggregate: replacement })))) {
        return guided(error, details, "editPlot", "Give the plot a statistic every group has first, " +
          `${sketch("editPlot", ["aggregate"], replacement, lead)}, then this call again.`, target);
      }
      // A kind that draws one mark per row takes its statistic when it is drawn.
      const kind = plotKindOfAction(plotRecord(source, target)?.action);
      if (kind !== undefined && hasAction(source, "switchMark") &&
        draws(() => replay(source.switchMark({ target, to: kind, aggregate: replacement })))) {
        return guided(error, details, "switchMark", "Give the plot a statistic every group has first, " +
          `${sketch("switchMark", ["aggregate"], replacement, `${lead}, to: "${kind}"`)}, then this call again.`, target);
      }
      for (const encoder of ["encodeY", "encodeX"]) {
        if (draws(() => replay(source[encoder]({ target, aggregate: replacement })))) {
          return guided(error, details, encoder, "Give the mark a statistic every group has first, " +
            `${sketch(encoder, ["aggregate"], replacement, lead)}, then this call again.`, target);
        }
      }
    }
  }
  return undefined;
}

// A summary an author made keeps a group whose statistic is undefined as a row
// without a value, and a mark that needs a number in every row cannot read
// that row. The refusal is the same one, said about the summary: the groups
// are left out by the summary's own `empty: "omit"`.
function summaryRowUndefined(source, args, error, operation) {
  const details = getErrorDetails(error);
  if (trying || details?.reason !== undefined || details?.use !== undefined ||
    typeof details?.field !== "string" || !Number.isInteger(details.row)) return undefined;
  const request = isPlainObject(args) ? args : {};
  const written = dataset => dataset.transform[0].aggregates.find(aggregate => aggregate.as === details.field);
  const said = (dataset, statistic) => ({ ...details, code: "invalid-value", reason: "statistic-undefined",
    statistic: statistic.op, ...(statistic.field === undefined ? {} : { field: statistic.field }), resourceId: dataset.id });
  const title = statistic => statistic.field === undefined ? statistic.op : `${statistic.op}(${statistic.field})`;
  for (const dataset of source.semanticSpec.datasets) {
    const transform = dataset.transform?.length === 1 && dataset.transform[0].type === "summary" ? dataset.transform[0] : undefined;
    if (transform === undefined) continue;
    // The request revises the summary itself: the same request leaves them out.
    if (operation === "editSummaryData" && !Object.hasOwn(request, "empty") && transform.empty === undefined &&
      [undefined, dataset.id].includes(request.target)) {
      const statistic = (Array.isArray(request.aggregates) ? request.aggregates : transform.aggregates)
        .find(aggregate => aggregate?.as === details.field);
      if (statistic !== undefined && draws(() => source.editSummaryData({ ...request, empty: "omit" }))) {
        return guided(error, said(dataset, statistic), operation,
          `The summary "${dataset.id}" would have groups whose ${title(statistic)} is undefined, and a mark that reads it needs a number in every row. ` +
          `Leave those groups out in the same call: editSummaryData({ empty: "omit" }).`);
      }
      continue;
    }
    const statistic = transform.empty === undefined ? written(dataset) : undefined;
    if (statistic === undefined || !dataset.values.some(row => row[details.field] == null)) continue;
    if (draws(() => source.editSummaryData({ target: dataset.id, empty: "omit" })[operation](args))) {
      return guided(error, said(dataset, statistic), "editSummaryData",
        `The summary "${dataset.id}" has groups whose ${title(statistic)} is undefined, and this mark needs a number in every row. ` +
        `Leave those groups out first, editSummaryData({ target: "${dataset.id}", empty: "omit" }), then this call again.`, dataset.id);
    }
  }
  return undefined;
}

function guided(error, details, use, guidance, target) {
  return annotateError(new error.constructor(`${error.message} ${guidance}`, { cause: error }),
    { ...details, use, ...(target === undefined || details.target !== undefined ? {} : { target }) });
}

/** Adds the rule to the requests of a program that has chart actions. */
export function registerUndefinedStatisticRefusal() {
  registerRequestRefusal(statisticUndefined);
  registerRequestRefusal(summaryRowUndefined);
}
