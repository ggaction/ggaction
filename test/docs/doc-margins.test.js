import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";

import { MARGIN_NOTE, passesMargin } from "../../scripts/generate-doc-showcase.js";

// The layout makes room for titles, legends, and axes, so a page that teaches
// charts does not size margins by hand. A program that does pass `margin` must
// say why on the page: a generated copy of an example carries MARGIN_NOTE (the
// example is a pixel-comparison fixture), and any other block is preceded by
// prose that mentions the margin.

const root = new URL("../../", import.meta.url);
const read = relative => readFileSync(new URL(relative, root), "utf8");
const pages = [
  ...["docs/tutorials", "docs/recipes"].flatMap(folder =>
    readdirSync(new URL(`${folder}/`, root)).filter(name => name.endsWith(".md")).map(name => `${folder}/${name}`)),
  "docs/getting-started.md",
  "README.md"
];

// The prose before a block, without code, markup comments, and callouts.
function proseBefore(source, index) {
  return source.slice(0, index)
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .slice(-600);
}

test("every documentation program that passes a margin says why", () => {
  const unexplained = [];
  let explained = 0;
  for (const page of pages) {
    const source = read(page);
    const regions = [...source.matchAll(
      /<!-- (workflow-program|showcase-program:[^ ]+):start -->([\s\S]*?)<!-- \1:end -->/g
    )].map(match => ({ start: match.index, end: match.index + match[0].length, text: match[2] }));
    for (const match of source.matchAll(/```(?:js|javascript)\n([\s\S]*?)```/g)) {
      if (!passesMargin(match[1])) continue;
      const region = regions.find(candidate => candidate.start <= match.index && match.index <= candidate.end);
      const banner = source.slice(Math.max(0, match.index - 1200), match.index)
        .match(/<!-- snippet-context:start -->([\s\S]*?)<!-- snippet-context:end -->\s*$/)?.[1] ?? "";
      const stated = region ? region.text.includes(MARGIN_NOTE)
        : banner.includes(MARGIN_NOTE) || /\bmargins?\b/i.test(proseBefore(source, match.index));
      if (stated) explained += 1;
      else unexplained.push(`${page}:${source.slice(0, match.index).split("\n").length}`);
    }
  }
  assert.deepEqual(unexplained, [], "pass no margin, or say on the page why this program needs one");
  assert.ok(explained > 0);
});
