import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = file => readFile(new URL(`../../${file}`, import.meta.url), "utf8");
const words = text => text.replace(/\s+/g, " ").trim();

// The editing route is stated once on the hub and repeated word for word where
// a person or a language model starts, so the two can never drift apart.
test("the append-only editing route has one wording on the hub and the LLM entry pages", async () => {
  const hub = words(await read("docs/editing-charts.md"));
  const route = hub.match(/\*\*One request, one appended call\.\*\*.*?Never rebuild the chart\./)?.[0];
  assert.ok(route, "docs/editing-charts.md states the editing route");
  for (const file of ["docs/llm-authoring.md", "docs/_sources/llms-index.md"]) {
    const page = words(await read(file));
    assert.ok(page.includes(route), `${file} repeats the hub's editing route`);
    assert.ok(page.indexOf(route) < page.length / 4, `${file} states the route early`);
  }
});

test("every tutorial and recipe links the editing hub", async () => {
  const { readdir } = await import("node:fs/promises");
  const missing = [];
  for (const folder of ["docs/tutorials", "docs/recipes"]) {
    for (const name of await readdir(new URL(`../../${folder}`, import.meta.url))) {
      if (!name.endsWith(".md") || name === "index.md") continue;
      if (!(await read(`${folder}/${name}`)).includes("editing-charts.md")) missing.push(`${folder}/${name}`);
    }
  }
  assert.deepEqual(missing, [], "pages that change a chart must point to docs/editing-charts.md");
});
