import { getWrappedActionMetadata, registerActionRecovery } from "../../core/action.js";
import { annotateError, getErrorDetails } from "../../core/diagnostics.js";
import { compositionTargetProgram } from "./targets.js";

// A composition is several charts drawn together. A request said to the whole
// of it, with no view named, is said to each of them: it lands on every view
// that accepts it, so a request that names a mark, a field or a dataset finds
// the views that hold it, and it is refused, with each view's reason, only
// when no view accepts it. A facet, grid or repeat is one view: it replays the
// request on the unit it draws.

const isFacet = program => program.compositionSpec?.type === "facet";

/** The path of every view a composition is built from, in drawing order. */
export function compositionViewPaths(program, path = []) {
  if (program.compositionSpec === undefined || isFacet(program)) return [path];
  return program.compositionSpec.children
    .flatMap(id => compositionViewPaths(program.children[id], [...path, id]));
}

function refusalOf(program, wrappedAction, path, options) {
  const view = compositionTargetProgram(program, path);
  try {
    if (isFacet(view)) {
      view.editFacetSource({ action: { method: getWrappedActionMetadata(wrappedAction).op, options } });
    } else wrappedAction.call(view, options);
    return undefined;
  } catch (error) {
    return error;
  }
}

function noViewAccepts(operation, refused) {
  const messages = new Set(refused.map(({ error }) => error.message));
  if (messages.size === 1) {
    // Every view says the same thing: that is the answer, with what each of
    // them offers instead.
    const details = getErrorDetails(refused[0].error) ?? {};
    const offered = refused.flatMap(({ error }) => getErrorDetails(error)?.candidates ?? []);
    return annotateError(new Error(refused[0].error.message),
      { ...details, ...(offered.length === 0 ? {} : { candidates: [...new Set(offered)] }) });
  }
  const reasons = refused.map(({ path, error }) => `${path.join("/")}: ${error.message}`).join(" ");
  return annotateError(new Error(
    `${operation} is not available on a composition ChartProgram: no view accepts it. ${reasons}`
  ), { code: "incompatible-resource", reason: "composition", candidates: refused.map(({ path }) => path.join("/")) });
}

/** Say one request to every view of a composition and keep it where it is accepted. */
export function dispatchToCompositionViews(program, wrappedAction, args) {
  const accepted = [];
  const refused = [];
  for (const path of compositionViewPaths(program)) {
    const error = refusalOf(program, wrappedAction, path, args);
    if (error === undefined) accepted.push(path);
    else refused.push({ path, error });
  }
  if (accepted.length === 0) throw noViewAccepts(getWrappedActionMetadata(wrappedAction).op, refused);
  const { target: id, ...options } = args;
  const targets = accepted.map(path => ({
    childPath: path,
    ...(id === undefined ? {} : { id }),
    ...(isFacet(compositionTargetProgram(program, path)) ? { facetSource: true } : {})
  }));
  return wrappedAction.call(program, { ...options, target: targets.length === 1 ? targets[0] : targets });
}

// An action that reads compositions itself (a legend edit, a data revision)
// can still have nothing of its own to say about a concatenation. It says so
// with `reason: "composition"`, and the request is then said to each view like
// any other.
function sayToViews(program, args, error, operation) {
  if (getErrorDetails(error)?.reason !== "composition" ||
      program.compositionSpec === undefined || isFacet(program)) return undefined;
  return dispatchToCompositionViews(program, program[operation], args);
}

registerActionRecovery(sayToViews);
