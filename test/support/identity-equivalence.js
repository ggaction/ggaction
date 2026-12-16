import { renderToSVG } from "../../src/renderers/svg.js";
import assert from "node:assert/strict";
import { programMeaning, sameChart } from "../../src/inspection.js";
import { withoutAllocatedIdentity } from "../../src/core/programMeaning.js";

// Independently authored programs have distinct allocation namespaces. The
// library owns what "the same chart" means: `sameChart` and `programMeaning`
// from ggaction/inspection compare whole programs, and `withoutAllocatedIdentity`
// is the normalizer they run on, for tests that compare one part of a program
// (its semanticSpec, its graphicSpec, a resource). Identity lifecycle has
// separate assertions that deliberately retain all of these fields.
export { withoutAllocatedIdentity };

export function assertEquivalentMeaning(actual, expected, message) {
  assert.deepEqual(withoutAllocatedIdentity(actual), withoutAllocatedIdentity(expected), message);
}

/** Two programs draw and say the same chart (ggaction/inspection sameChart); a failure shows the difference. */
export function assertSameChart(actual, expected, message) {
  if (sameChart(actual, expected)) return;
  assert.deepEqual(programMeaning(actual), programMeaning(expected), message);
  assert.fail(message ?? "sameChart reports a difference that deepEqual does not show");
}

export function selectedItemPositions(resolved) {
  return resolved.keys.map(key => resolved.items.findIndex(item => item.key === key));
}

export function comparableSVG(program) {
  return renderToSVG({ graphicSpec: withoutAllocatedIdentity(program.graphicSpec) });
}
