import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction/basic";
import { getErrorDetails } from "ggaction/diagnostics";

// A Basic program resizes its Canvas like a full one, and a Basic refusal
// names in `use` only a call the Basic program has.

const rows = [{ a: "x", b: 1 }, { a: "y", b: 3 }];
const bars = () => chart().createCanvas().createData({ values: rows })
  .createBarMark().encodeX({ field: "a" }).encodeY({ field: "b" }).createAxes();

test("editCanvas and a second createCanvas revise the Basic Canvas", () => {
  const resized = bars().editCanvas({ width: 500, height: 300 });
  assert.deepEqual(resized.materializationConfigs.canvas.size, { width: "explicit", height: "explicit" });
  const again = bars().createCanvas({ width: 420 });
  assert.equal(again.materializationConfigs.canvas.size.width, "explicit");
});

test("a Basic refusal does not offer a call only the full entry has", () => {
  let details, message;
  assert.throws(() => bars().createData({ values: rows }), error => {
    details = getErrorDetails(error);
    message = error.message;
    return true;
  });
  assert.equal(details.code, "duplicate-id");
  assert.equal(details.use, undefined);
  assert.doesNotMatch(message, /use reviseData/);
});
