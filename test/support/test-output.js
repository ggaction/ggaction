// Where a render test writes the files it compares (PNG, SVG, PDF, the PNGs
// pdftoppm makes from a PDF, evidence JSON).
//
// Test files run in parallel, and several of them used to write fixed names
// such as `primitive.png` under one shared `.artifacts/test/png/...` folder:
// two runs (or two files sharing a variant folder) could read each other's
// half-written output. Each test process now writes under its own new
// temporary folder, removed when the process exits. To keep the files for
// review, set GGACTION_TEST_OUTPUT_ROOT to a folder: each process then writes
// under its own new subfolder there and leaves it in place.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

let root;

function processRoot() {
  if (root !== undefined) return root;
  const kept = process.env.GGACTION_TEST_OUTPUT_ROOT;
  if (kept) {
    mkdirSync(kept, { recursive: true });
    root = mkdtempSync(path.join(path.resolve(kept), "run-"));
  } else {
    root = mkdtempSync(path.join(os.tmpdir(), "ggaction-test-output-"));
    process.once("exit", () => rmSync(root, { recursive: true, force: true }));
  }
  return root;
}

/** A folder of this test process for `relative` (e.g. "charts/image-assets"), created on first use. */
export function testOutputPath(relative) {
  const directory = path.join(processRoot(), relative);
  mkdirSync(directory, { recursive: true });
  return directory;
}

/** The same folder as a file URL ending in "/", for tests that build paths with `new URL(name, directory)`. */
export function testOutputURL(relative) {
  return pathToFileURL(`${testOutputPath(relative)}${path.sep}`);
}
