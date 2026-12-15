// The receipt a documentation snippet's test writes beside its output: the
// snippet's code hash and whether it passed (scripts/doc-snippet-coverage.js
// counts a snippet as passing only with a current, passing receipt).
import { writeFile } from "node:fs/promises";
import path from "node:path";

export function writeExecutionReceipt(directory, example, passed, started) {
  return writeFile(path.join(directory, example.file.replaceAll("/", "-") + (example.id ?? "primary") + ".json"), JSON.stringify({
    id: example.id ?? example.file,
    file: example.file,
    sha256: example.sha256,
    ...(example.htmlSha256 ? { htmlSha256: example.htmlSha256 } : {}),
    rendering: example.rendering,
    status: passed ? "passed" : "failed",
    durationMs: performance.now() - started
  }, null, 2));
}
