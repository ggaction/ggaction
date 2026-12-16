import assert from "node:assert/strict";
import test from "node:test";

import { authoredStateNotKept } from "../../../src/core/authoredState.js";
import { getErrorDetails } from "../../../src/diagnostics.js";

test("a decision that cannot be kept is refused in one message and detail shape", () => {
  const cause = new Error('Field "region" is not in the revised data.');
  const error = authoredStateNotKept("editPlot", {
    what: 'the colour of "bars"', cause, guidance: 'Call encodeColor({ target: "bars", ... }) with a field the plot has.',
    use: "encodeColor", target: "bars"
  });
  assert.equal(error.message,
    'editPlot cannot keep the colour of "bars": Field "region" is not in the revised data. Call encodeColor({ target: "bars", ... }) with a field the plot has.');
  assert.equal(error.cause, cause);
  const details = getErrorDetails(error);
  assert.equal(details.code, "incompatible-resource");
  assert.equal(details.reason, "authored-state-not-kept");
  assert.equal(details.use, "encodeColor");
  assert.equal(details.target, "bars");
});

test("a cause given in words is quoted as it is, without an error chain", () => {
  const error = authoredStateNotKept("switchMark", {
    what: "the category order", cause: "a line has no categories to order.", guidance: "Call removeCategoryOrder first.",
    use: "removeCategoryOrder", target: "main"
  });
  assert.equal(error.message, "switchMark cannot keep the category order: a line has no categories to order. Call removeCategoryOrder first.");
  assert.equal(error.cause, undefined);
});

test("a caller may name its own reason, code and extra details", () => {
  const details = getErrorDetails(authoredStateNotKept("editPlot", {
    what: "the filter", cause: "no field", guidance: "Remove it.", use: "removeMarkFilter", target: "main",
    reason: "filter-field", code: "invalid-option", field: "region", candidates: ["country"]
  }));
  assert.equal(details.reason, "filter-field");
  assert.equal(details.code, "invalid-option");
  assert.equal(details.field, "region");
  assert.deepEqual(details.candidates, ["country"]);
});
