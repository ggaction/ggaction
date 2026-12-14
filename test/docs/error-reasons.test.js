import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));

async function sourceFiles(directory) {
  const entries = await readdir(path.join(root, directory), { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory()
    ? sourceFiles(`${directory}/${entry.name}`)
    : entry.name.endsWith(".js") ? [`${directory}/${entry.name}`] : []))).flat();
}

// Every `reason` the library writes, read from the source rather than listed by
// hand: a new reason fails here until it has its row.
async function sourceReasons() {
  const reasons = new Map();
  for (const file of await sourceFiles("src")) {
    const source = await readFile(path.join(root, file), "utf8");
    for (const match of source.matchAll(/(?<![.\w])reason\s*:\s*["']([a-z][a-z0-9-]*)["']/g)) {
      if (!reasons.has(match[1])) reasons.set(match[1], file);
    }
  }
  return reasons;
}

function tableRows(markdown) {
  return markdown.split("\n").filter(line => /^\| `[a-z]/.test(line))
    .map(line => line.slice(1, -1).split(/(?<!\\)\|/).map(cell => cell.trim()));
}

test("every reason the library reports has a row in Errors and Recovery", async () => {
  const page = await readFile(path.join(root, "docs/errors-and-recovery.md"), "utf8");
  const documented = new Set(tableRows(page).flatMap(([first]) =>
    [...first.matchAll(/`([a-z][a-z0-9-]*)`/g)].map(match => match[1])));
  const missing = [...await sourceReasons()].filter(([reason]) => !documented.has(reason))
    .map(([reason, file]) => `${reason} (${file})`);
  assert.deepEqual(missing, [], "Add a row for each reason to docs/errors-and-recovery.md");
});

test("every error reason row names the message the reader sees and the call to make", async () => {
  const page = await readFile(path.join(root, "docs/errors-and-recovery.md"), "utf8");
  const tables = page.split("| `reason` | Message begins with | The call was rejected because | Next call |").slice(1);
  assert.ok(tables.length >= 5, "the error reason tables carry a message column");
  for (const table of tables) {
    const rows = tableRows(table.split("\n\n")[0]);
    assert.ok(rows.length > 0);
    for (const cells of rows) {
      assert.equal(cells.length, 4, cells[0]);
      assert.ok(cells.every(cell => cell.length > 0 && cell !== "—"), cells[0]);
    }
  }
});
