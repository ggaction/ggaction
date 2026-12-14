import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as acorn from "acorn";

import { documentationCodeBlocks } from "../../scripts/doc-snippets.js";

const root = fileURLToPath(new URL("../..", import.meta.url));

async function markdownFiles(directory) {
  const entries = await readdir(path.join(root, directory), { withFileTypes: true });
  return (await Promise.all(entries
    // Generated LLM pages and the action reference are checked through their sources.
    .filter(entry => !["llm", "reference", "AGENTS.md"].includes(entry.name) &&
      (!entry.name.startsWith("_") || entry.name === "_sources"))
    .map(entry => entry.isDirectory() ? markdownFiles(`${directory}/${entry.name}`)
      : entry.name.endsWith(".md") ? [`${directory}/${entry.name}`] : []))).flat();
}

async function actionNames() {
  const declaration = await readFile(path.join(root, "types/program.d.ts"), "utf8");
  return new Set([...declaration.split("export class ChartProgram {")[1]
    .matchAll(/^ {2}([A-Za-z][A-Za-z0-9]*)(?:<[^\n]+>)?\(/gm)].map(match => match[1]));
}

function parse(code) {
  for (const sourceType of ["module", "script"]) {
    try {
      return acorn.parse(code, { ecmaVersion: "latest", sourceType, locations: true,
        allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true });
    } catch { /* A signature or a chain fragment is not a statement list. */ }
  }
  return undefined;
}

/** Statements that call an action and drop the program it returns. */
export function droppedResults(code, names) {
  const ast = parse(code);
  if (!ast) return [];
  const found = [];
  const visit = (node, guarded) => {
    if (!node || typeof node.type !== "string") return;
    if (node.type === "ExpressionStatement" && !guarded) {
      const call = node.expression.type === "AwaitExpression" ? node.expression.argument : node.expression;
      if (call.type === "CallExpression" && call.callee.type === "MemberExpression" &&
          !call.callee.computed && names.has(call.callee.property.name)) {
        found.push({ line: node.loc.start.line, text: code.slice(node.start, node.end).split("\n")[0] });
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === "loc") continue;
      // A call inside `try` that is shown to throw has no result to keep.
      const inner = guarded || (node.type === "TryStatement" && key === "block");
      for (const child of Array.isArray(value) ? value : [value]) {
        if (child && typeof child === "object") visit(child, inner);
      }
    }
  };
  visit(ast, false);
  return found;
}

test("the dropped-result check finds a statement that discards the returned program", async () => {
  const names = new Set(["editLegend", "createLegend"]);
  assert.equal(droppedResults("program.editLegend({ position: 'bottom' });", names).length, 1);
  assert.equal(droppedResults("program\n  .createLegend()\n  .editLegend({});", names).length, 1);
  assert.equal(droppedResults("const next = program.editLegend({});", names).length, 0);
  assert.equal(droppedResults("program = program.editLegend({});", names).length, 0);
  assert.equal(droppedResults("try { program.editLegend({}); } catch (error) {}", names).length, 0);
  assert.equal(droppedResults("element.focus();", names).length, 0);
});

test("no documented snippet calls an action and drops the program it returns", async () => {
  const names = await actionNames();
  const failures = [];
  for (const file of ["README.md", ...await markdownFiles("docs")]) {
    const markdown = await readFile(path.join(root, file), "utf8");
    for (const block of documentationCodeBlocks(markdown)) {
      if (!["js", "javascript"].includes(block.language)) continue;
      // A live chart is stateful by design: its calls redraw the same chart.
      if (block.code.includes("ggaction/live")) continue;
      for (const hit of droppedResults(block.code, names)) {
        failures.push(`${file}:${block.line + hit.line} ${hit.text}`);
      }
    }
  }
  assert.deepEqual(failures, [], "Programs are immutable: keep each result, for example `const next = program.editTitle(...)`.");
});
