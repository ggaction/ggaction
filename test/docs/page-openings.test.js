import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// An API page opens with what its actions are for, in the reader's words: the
// first prose paragraph between the title and the first section says what the
// family does. Edge rules, refusals and internal vocabulary come later.

const root = fileURLToPath(new URL("../../docs/api/", import.meta.url));
const INTERNAL = /(?<![-\w])(reject\w*|refus\w*|errors?(?![-\w])|materializ\w*|semantic\w*|invalid\w*|duplicate\w*|owner\w*|provenance)\b/;

function pages(directory) {
  return readdirSync(directory).flatMap(name => {
    const full = path.join(directory, name);
    return statSync(full).isDirectory() ? pages(full) : name.endsWith(".md") ? [full] : [];
  });
}

/** The first prose paragraph after the page title and before the first section. */
export function pageOpening(source) {
  const body = source.replace(/^---\n[\s\S]*?\n---\n/, "").split(/^## /m)[0];
  const paragraphs = body.replace(/```[\s\S]*?```/g, "").replace(/<div[\s\S]*?<\/div>/g, "").split(/\n\s*\n/).map(text => text.trim());
  return paragraphs.find(text => text && !/^(#|\{%|<|\||!|>|\[)/.test(text));
}

test("every API page opens with what its actions are for", () => {
  const failures = [];
  for (const file of pages(root)) {
    const opening = pageOpening(readFileSync(file, "utf8"));
    const name = path.relative(root, file);
    if (!opening) failures.push(`${name}: no opening paragraph before the first section`);
    else if (INTERNAL.test(opening)) failures.push(`${name}: "${opening.match(INTERNAL)[0]}" in "${opening.slice(0, 90)}…"`);
  }
  assert.deepEqual(failures, []);
});
