import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));
const configPath = path.join(repositoryRoot, "context7.json");
const workflowPath = path.join(
  repositoryRoot,
  ".github",
  "workflows",
  "context7-refresh.yml"
);
const releaseWorkflowPath = path.join(
  repositoryRoot,
  ".github",
  "workflows",
  "release.yml"
);
const packageMetadata = JSON.parse(readFileSync(
  path.join(repositoryRoot, "package.json"),
  "utf8"
));
const repositoryUrl = new URL(packageMetadata.repository.url.replace(/^git\+/, ""));
const expectedContext7Url = `https://context7.com${repositoryUrl.pathname.replace(/\.git$/, "")}`;

const allowedKeys = new Set([
  "$schema",
  "projectTitle",
  "description",
  "branch",
  "folders",
  "excludeFolders",
  "excludeFiles",
  "rules",
  "disallow",
  "redirect",
  "previousVersions",
  "url",
  "public_key"
]);

function assertBoundedString(value, name, minimum, maximum) {
  assert.equal(typeof value, "string", `${name} must be a string`);
  assert.ok(value.length >= minimum, `${name} must have at least ${minimum} characters`);
  assert.ok(value.length <= maximum, `${name} must have at most ${maximum} characters`);
}

function assertUniqueStringArray(value, name, maximumItems, maximumLength = 255) {
  assert.ok(Array.isArray(value), `${name} must be an array`);
  assert.ok(value.length <= maximumItems, `${name} must have at most ${maximumItems} entries`);
  assert.equal(new Set(value).size, value.length, `${name} entries must be unique`);
  for (const [index, entry] of value.entries()) {
    assertBoundedString(entry, `${name}[${index}]`, 1, maximumLength);
  }
}

function assertVersionEntry(entry, index) {
  if (typeof entry === "string") {
    assertBoundedString(entry, `previousVersions[${index}]`, 1, 50);
    return;
  }
  assert.ok(entry && typeof entry === "object" && !Array.isArray(entry));
  assert.deepEqual(
    Object.keys(entry).sort(),
    entry.tag === undefined ? ["branch"] : ["tag"],
    `previousVersions[${index}] must contain exactly one tag or branch`
  );
  const [key] = Object.keys(entry);
  assertBoundedString(entry[key], `previousVersions[${index}].${key}`, 1, 50);
}

test("Context7 configuration matches the supported repository schema", () => {
  const config = JSON.parse(readFileSync(configPath, "utf8"));

  assert.deepEqual(
    Object.keys(config).filter(key => !allowedKeys.has(key)),
    [],
    "context7.json contains unsupported fields"
  );
  assert.equal(config.$schema, "https://context7.com/schema/context7.json");
  assertBoundedString(config.projectTitle, "projectTitle", 1, 100);
  assertBoundedString(config.description, "description", 10, 200);
  assertBoundedString(config.branch, "branch", 1, 100);
  assertUniqueStringArray(config.folders, "folders", 50);
  assertUniqueStringArray(config.excludeFolders, "excludeFolders", 50);
  assertUniqueStringArray(config.excludeFiles, "excludeFiles", 100);
  assertUniqueStringArray(config.rules, "rules", 50);
  for (const [index, filename] of config.excludeFiles.entries()) {
    assert.doesNotMatch(filename, /[/\\]/, `excludeFiles[${index}] must be a filename`);
  }
  assert.ok(Array.isArray(config.previousVersions));
  assert.ok(config.previousVersions.length <= 20);
  config.previousVersions.forEach(assertVersionEntry);

  if (config.disallow !== undefined) assert.equal(typeof config.disallow, "boolean");
  if (config.redirect !== undefined) {
    assertBoundedString(config.redirect, "redirect", 1, 500);
  }
  assert.equal(config.url, expectedContext7Url);
  assertBoundedString(config.public_key, "public_key", 1, 100);
  assert.match(config.public_key, /^pk_[A-Za-z0-9]+$/);
});

test("Context7 indexes canonical public documentation without duplicate bundles", () => {
  const config = JSON.parse(readFileSync(configPath, "utf8"));

  assert.deepEqual(config.folders, ["docs"]);
  for (const folder of config.folders) {
    assert.ok(existsSync(path.join(repositoryRoot, folder)), `${folder} must exist`);
  }
  assert.ok(config.excludeFolders.includes("docs/_sources"));
  assert.ok(config.excludeFolders.includes("docs/assets"));
  assert.ok(config.excludeFolders.includes("docs/README.md"));
  // The generated TypeScript dump and the per-action signature tables repeat
  // the declarations the package ships; Context7 serves the guides instead.
  assert.ok(config.excludeFolders.includes("docs/reference/types.md"));
  assert.ok(config.excludeFolders.includes("docs/reference/actions"));
  for (const filename of [
    "AGENTS.md",
    "CHANGELOG.md",
    "CODE_OF_CONDUCT.md",
    "CONTRIBUTING.md",
    "llms-full.txt",
    "llms.txt"
  ]) {
    assert.ok(config.excludeFiles.includes(filename), `${filename} must be excluded`);
  }
  assert.ok(!config.excludeFiles.includes("README.md"), "the public root README must remain indexed");
  assert.ok(config.rules.length >= 5, "coding agents need the core authoring rules");

  const releaseTag = `v${packageMetadata.version}`;
  assert.ok(
    config.previousVersions.some(entry => entry === releaseTag || entry.tag === releaseTag),
    `${releaseTag} must be available as version-pinned documentation`
  );
});

// Context7 refuses an automatic refresh for a library over 1,000,000 tokens,
// judged by the size it stored at the last refresh. v0.0.27 indexed 3,091,510
// bytes and Context7 stored 1,274,550 tokens (about 2.43 bytes per token), so
// every later refresh was refused. The budget keeps the indexed text near
// 950,000 tokens.
const CONTEXT7_INDEXED_BYTES = 2_300_000;
const indexedDocument = /\.(md|mdx|markdown|txt|rst|ipynb|html)$/;

function indexedFiles(config) {
  const excluded = relative => config.excludeFolders.some(entry =>
    relative === entry || relative.startsWith(`${entry.replace(/\/$/, "")}/`)) ||
    config.excludeFiles.includes(path.basename(relative));
  const files = [];
  const walk = relative => {
    if (excluded(relative)) return;
    const absolute = path.join(repositoryRoot, relative);
    if (statSync(absolute).isDirectory()) {
      for (const entry of readdirSync(absolute)) walk(path.posix.join(relative, entry));
    } else if (indexedDocument.test(relative)) {
      files.push({ relative, bytes: statSync(absolute).size });
    }
  };
  for (const folder of config.folders) walk(folder);
  return files;
}

test("the documentation Context7 indexes stays within its automatic refresh size", () => {
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  const files = indexedFiles(config);
  const bytes = files.reduce((sum, file) => sum + file.bytes, 0);
  const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 5)
    .map(file => `${file.relative} (${file.bytes})`).join(", ");
  assert.ok(files.some(file => file.relative === "docs/index.md"), "the public documentation is indexed");
  assert.ok(
    bytes <= CONTEXT7_INDEXED_BYTES,
    `Context7 indexes ${bytes} bytes, over the ${CONTEXT7_INDEXED_BYTES}-byte budget; largest: ${largest}`
  );
});

test("Context7 refresh is wired to releases and explicit manual dispatch", () => {
  const workflow = readFileSync(workflowPath, "utf8");
  const releaseWorkflow = readFileSync(releaseWorkflowPath, "utf8");

  assert.match(workflow, /^\s{2}workflow_call:\s*$/m);
  assert.match(workflow, /^\s{6}CONTEXT7_API_KEY:\s*\n\s{8}required: true\s*$/m);
  assert.match(workflow, /^\s{2}workflow_dispatch:\s*$/m);
  assert.match(workflow, /^\s{2}release:\s*$/m);
  assert.match(workflow, /^\s{4}types: \[published\]\s*$/m);
  assert.doesNotMatch(workflow, /^\s{2}push:\s*$/m);
  assert.match(workflow, /secrets\.CONTEXT7_API_KEY/);
  assert.match(workflow, /https:\/\/context7\.com\/api\/v1\/refresh/);
  assert.match(workflow, /--fail-with-body --silent --show-error/);
  assert.match(workflow, /"libraryName":"\/\$\{\{ github\.repository \}\}"/);
  assert.match(
    releaseWorkflow,
    /^\s{2}context7-refresh:\s*\n\s{4}needs: publish\s*\n\s{4}uses: \.\/\.github\/workflows\/context7-refresh\.yml\s*$/m
  );
  assert.match(
    releaseWorkflow,
    /^\s{6}CONTEXT7_API_KEY: \$\{\{ secrets\.CONTEXT7_API_KEY \}\}\s*$/m
  );
});
