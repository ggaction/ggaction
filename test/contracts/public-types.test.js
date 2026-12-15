import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DEFAULT_ACTION_METHODS } from "../../src/core/vocabulary.js";

const read = name => readFileSync(new URL(`../../types/${name}`, import.meta.url), "utf8");
const program = read("program.d.ts");
const index = read("index.d.ts");
const declared = [...program.matchAll(/^(export )?(?:type|interface) (\w+)/gm)].map(match => ({ exported: match[1] !== undefined, name: match[2] }));

// Every type a public action is declared with can be named by its caller: it
// is exported from program.d.ts and re-exported from the package entry.
test("every type named in an action signature is exported and re-exported", () => {
  const exported = new Set(declared.filter(entry => entry.exported).map(entry => entry.name));
  const own = new Set(declared.map(entry => entry.name));
  const unnamed = new Set();
  for (const match of program.matchAll(/^ {2}(\w+)\((.*)\): (?:ChartProgram|this)\b/gm)) {
    for (const word of match[2].matchAll(/\b([A-Z]\w+)\b/g)) {
      if (own.has(word[1]) && !exported.has(word[1])) unnamed.add(`${match[1]}: ${word[1]}`);
    }
  }
  assert.deepEqual([...unnamed], []);
  const reexported = new Set([...index.matchAll(/export type \{([^}]*)\} from "\.\/program\.js"/g)]
    .flatMap(match => match[1].split(",").map(name => name.trim().split(/\s+as\s+/).pop()).filter(Boolean)));
  assert.deepEqual([...exported].filter(name => !reexported.has(name)), []);
});

test("no public type is declared twice", () => {
  const seen = new Map();
  for (const { name } of declared) seen.set(name, (seen.get(name) ?? 0) + 1);
  assert.deepEqual([...seen].filter(([, count]) => count > 1).map(([name]) => name), []);
});

// Every action takes the options object its wrapper reads, if only a scoped
// `target`: none is declared without one.
test("every action is declared with its options", () => {
  const bare = DEFAULT_ACTION_METHODS.filter(name => new RegExp(`^ {2}${name}\\(\\): `, "m").test(program));
  assert.deepEqual(bare, []);
});
