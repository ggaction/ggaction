import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// A program is immutable, so an action that fails leaves its caller's program
// as it was: running the work once on a discarded branch before running it
// again for the result only doubles the cost. No action does.
const root = fileURLToPath(new URL("../../../src/", import.meta.url));
function* sources(dir) {
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) yield* sources(file);
    else if (name.endsWith(".js")) yield file;
  }
}

test("no action runs its work twice to return it once", () => {
  const found = [];
  for (const file of sources(root)) {
    const lines = readFileSync(file, "utf8").split("\n");
    for (let index = 0; index + 1 < lines.length; index += 1) {
      const statement = lines[index].trim().replace(/^yield\* /, "");
      const next = lines[index + 1].trim();
      if (/^[\w.]+\(.*\);$/.test(statement) && next.startsWith("return ") &&
          next.slice("return ".length).replace(/^yield\* /, "") === statement) {
        found.push(`${path.relative(root, file)}:${index + 1}`);
      }
    }
  }
  assert.deepEqual(found, []);
});
