import { mkdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { documentationPrograms } from "../../scripts/doc-snippets.js";
import { testTutorialConsumers } from "../../scripts/tutorial-consumer.js";
import { writeExecutionReceipt } from "../support/docs-receipts.js";
import { repositoryOutputPath } from "../support/test-output.js";

// Snippets paired with an HTML host: each is built with Vite and opened in
// Chromium. This file is listed under the browser-runtime capability, so it
// runs with `npm run test:browser`, not with `npm test`.
const directory = repositoryOutputPath("docs-programs");
await mkdir(directory, { recursive: true });

for (const example of (await documentationPrograms()).filter(example => example.host === "paired-html")) {
  test(`executes documented ${example.file} [${example.id ?? "primary"}] in its HTML host`, async t => {
    let passed = false;
    const started = performance.now();
    t.after(async () => writeExecutionReceipt(directory, example, passed, started));
    const browserDirectory = path.join(directory, example.id ?? `${example.file.replaceAll("/", "-")}-primary`);
    await mkdir(browserDirectory, { recursive: true });
    await testTutorialConsumers(browserDirectory, { examples: [example], evidenceFile: path.join(browserDirectory, "browser-receipts.json") });
    passed = true;
  });
}
