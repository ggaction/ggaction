import { isPlainObject } from "../../core/immutable.js";
import { annotateError } from "../../core/diagnostics.js";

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

// Only explicit choices constrain existing appearance. Omitted defaults never
// overwrite an earlier author's title, placement, or style.
export function assertGuideOptions(requested, stored, label, use) {
  for (const [key, value] of Object.entries(requested)) {
    if (Array.isArray(value) && Array.isArray(stored?.[key]) && value.length === stored[key].length) {
      assertGuideOptions(Object.fromEntries(value.entries()), Object.fromEntries(stored[key].entries()), `${label}.${key}`, use);
    } else if (isPlainObject(value) && isPlainObject(stored?.[key])) {
      assertGuideOptions(value, stored[key], `${label}.${key}`, use);
    } else if (!sameGuideValue(value, stored?.[key])) {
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
