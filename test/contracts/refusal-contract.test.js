import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

import { REFUSAL_CONTRACT_KINDS, REFUSAL_CONTRACT_PARTS, registerRefusalContract } from "../support/refusalContract.js";

// The refusal contract (test/support/refusalContract.js) is registered in
// parts, one test file each, so its parts run side by side.
registerRefusalContract("charts");

// Every chart kind is registered by exactly one part, and every part has a
// test file that registers it.
test("the parts of the refusal contract cover every chart kind once, each from its own test file", () => {
  const registered = Object.values(REFUSAL_CONTRACT_PARTS).flat();
  assert.equal(new Set(registered).size, registered.length);
  assert.deepEqual([...new Set(registered.map(entry => entry.split(":")[0]))].sort(),
    [...REFUSAL_CONTRACT_KINDS, "sweep"].sort());
  const files = readdirSync(new URL("./", import.meta.url)).filter(file => /^refusal-contract(-[a-z0-9-]+)?\.test\.js$/.test(file));
  const parts = files.map(file => /registerRefusalContract\("([^"]+)"\)/.exec(readFileSync(new URL(file, import.meta.url), "utf8"))?.[1]);
  assert.deepEqual([...parts].sort(), Object.keys(REFUSAL_CONTRACT_PARTS).sort());
});
