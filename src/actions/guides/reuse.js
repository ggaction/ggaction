import { isPlainObject } from "../../core/immutable.js";
import { annotateError } from "../../core/diagnostics.js";
import { resolveRotation } from "../../grammar/rotation.js";

export function sameGuideValue(left, right) {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, i) => sameGuideValue(value, right[i]));
  }
  if (isPlainObject(left) && isPlainObject(right)) {
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length && keys.every(key =>
      Object.hasOwn(right, key) && sameGuideValue(left[key], right[key])
    );
  }
  return false;
}

// A plot added to a chart shares the guides the chart already has. What the
// plot would draw by default never changes one: the guide stands as its author
// left it. What the request itself states about a guide that is already there
// and says otherwise is refused, and the refusal names the editor of that
// guide (`use`), which is the call that changes it.
export function guideConflict(label, use) {
  throw annotateError(new Error(`Facade guide conflict: ${label}. ${use === undefined
    ? "Use the existing guide editor or disable this facade's guide branch."
    : `The chart already has this guide: ${use}(...) changes it, and guides: false adds the plot without stating it.`}`),
  { code: "incompatible-resource", reason: "guide-conflict", ...(use === undefined ? {} : { use }) });
}

// A guide stores what a request resolves to: `"auto"` asks for what the
// library works out and stores nothing, and a rotation is stored in radians
// whichever unit it was written in. A request is compared as it resolves.
function agrees(key, value, stored) {
  if (sameGuideValue(value, stored)) return true;
  if (stored === undefined) return value === "auto";
  if (key !== "rotation" || !Number.isFinite(stored)) return false;
  try {
    return Math.abs(resolveRotation(value) - stored) < 1e-12;
  } catch {
    return false;
  }
}

// A plot rebuilt from its record says again the guides it was made with. A
// guide that still stands once the plot is taken away shows what its author
// left since, so the record's words are no claim against it: only what the
// revising request itself states about a standing guide is compared with it.
let revising;
export function withRevisedGuides(stated, run) {
  const previous = revising;
  revising = isPlainObject(stated) ? stated : {};
  try {
    return run();
  } finally {
    revising = previous;
  }
}

// What is said about one standing guide: the request's own words (`explicit`),
// or during a revision what `read` finds in the revising request's guides.
export function statedAbout(explicit, read) {
  if (revising === undefined) return explicit;
  const said = read(revising);
  return isPlainObject(said) ? said : {};
}

// Only explicit choices constrain existing appearance. Omitted defaults never
// overwrite an earlier author's title, placement, or style.
export function assertGuideOptions(requested, stored, label, use) {
  for (const [key, value] of Object.entries(requested)) {
    if (Array.isArray(value) && Array.isArray(stored?.[key]) && value.length === stored[key].length) {
      assertGuideOptions(Object.fromEntries(value.entries()), Object.fromEntries(stored[key].entries()), `${label}.${key}`, use);
    } else if (isPlainObject(value) && isPlainObject(stored?.[key])) {
      assertGuideOptions(value, stored[key], `${label}.${key}`, use);
    } else if (!agrees(key, value, stored?.[key])) {
      guideConflict(`${label}.${key} differs from the existing guide`, use);
    }
  }
}

export function resolveStoredGuideCoordinate(program, guide, channel) {
  if (guide.coordinate !== undefined) return guide.coordinate;
  const ids = [...new Set(program.semanticSpec.layers.filter(layer =>
    layer.encoding?.[channel]?.scale === guide.scale
  ).map(layer => layer.coordinate).filter(id => id !== undefined))];
  if (ids.length !== 1) {
    guideConflict(`legacy ${channel} guide has no unique compatible coordinate`);
  }
  return ids[0];
}
