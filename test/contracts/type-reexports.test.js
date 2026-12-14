import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Every type that types/program.d.ts exports is importable from "ggaction":
// an option type a method names is one a caller can name too.
const read = file => readFileSync(new URL(`../../types/${file}`, import.meta.url), "utf8");
const declared = source => [...source.matchAll(/^export (?:declare )?(?:interface|type|class|enum|const|function) ([A-Za-z_$][\w$]*)/gm)].map(match => match[1]);
const reexported = source => new Set([...source.matchAll(/export (?:type )?\{([^}]*)\} from "\.\/program\.js"/g)]
  .flatMap(match => match[1].split(",").map(name => name.trim().split(/\s+as\s+/).at(-1)).filter(Boolean)));

test("types/index.d.ts re-exports every export of types/program.d.ts", () => {
  const program = declared(read("program.d.ts"));
  const index = read("index.d.ts");
  const shown = new Set([...reexported(index), ...declared(index)]);
  assert.deepEqual(program.filter(name => !shown.has(name)), []);
  assert.ok(program.length > 900, `read ${program.length} exports`);
});
