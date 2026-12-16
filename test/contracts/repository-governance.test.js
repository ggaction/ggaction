import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));

function read(relativePath) {
  return readFileSync(path.join(root, relativePath), "utf8");
}

test("keeps contributor entry points complete and security reports private", () => {
  const contributing = read("CONTRIBUTING.md");
  const conduct = read("CODE_OF_CONDUCT.md");
  const security = read("SECURITY.md");
  const bug = read(".github/ISSUE_TEMPLATE/bug_report.yml");
  const feature = read(".github/ISSUE_TEMPLATE/feature_request.yml");
  const config = read(".github/ISSUE_TEMPLATE/config.yml");
  const pullRequest = read(".github/pull_request_template.md");

  assert.match(contributing, /AI-assisted development is welcome/);
  assert.match(contributing, /responsible for every submitted line and decision/);
  assert.match(conduct, /Contributor Covenant, version 2\.1/);
  assert.match(security, /security\/advisories\/new/);
  assert.match(security, /Do not open a public issue/);

  for (const field of ["version", "environment", "outputs", "reproduction", "expected", "actual"]) {
    assert.match(bug, new RegExp(`id: ${field}`));
  }
  assert.match(feature, /id: problem/);
  assert.match(feature, /id: workflow/);
  assert.match(feature, /implementation PR for a material contract change/);
  assert.match(config, /blank_issues_enabled: false/);
  assert.match(config, /security\/advisories\/new/);
  assert.match(pullRequest, /Canvas, SVG, PNG, and PDF remain aligned/);
  assert.match(pullRequest, /AI-assisted changes/);
});

test("keeps automated dependency updates bounded to reviewable non-major changes", () => {
  const dependabot = read(".github/dependabot.yml");

  for (const ecosystem of ["npm", "github-actions", "bundler"]) {
    assert.match(dependabot, new RegExp(`package-ecosystem: ${ecosystem}`));
  }
  assert.equal((dependabot.match(/interval: monthly/g) ?? []).length, 3);
  assert.equal((dependabot.match(/version-update:semver-major/g) ?? []).length, 3);
  assert.match(dependabot, /npm-minor-and-patch/);
  assert.match(dependabot, /- minor[\s\S]*- patch/);
});

// Test and script output belongs in `.artifacts/` or the system temp
// directory. A new top-level entry is a deliberate decision made here.
const ROOT_ENTRIES = Object.freeze([
  ".gitattributes", ".github", ".gitignore", ".ruby-version", "AGENTS.md", "CHANGELOG.md",
  "CODE_OF_CONDUCT.md", "CONTRIBUTING.md", "Gemfile", "Gemfile.lock", "LICENSE", "README.md",
  "SECURITY.md", "THIRD_PARTY_NOTICES", "agent_docs", "benchmarks", "context7.json", "data", "docs",
  "examples", "knowledge", "licenses", "llms.txt", "package-lock.json", "package.json", "scripts",
  "src", "study", "test", "types"
]);

test("keeps generated output out of the tracked repository root", t => {
  const listed = spawnSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (listed.status !== 0) {
    t.skip("not a git checkout");
    return;
  }
  const entries = [...new Set(listed.stdout.split("\0").filter(Boolean).map(file => file.split("/")[0]))].sort();
  assert.deepEqual(entries.filter(entry => !ROOT_ENTRIES.includes(entry)), []);
});

test("writes installed-consumer fixture output outside the working directory", () => {
  const directory = path.join(root, "scripts/consumers/fixtures/node");
  for (const file of readdirSync(directory).filter(name => name.endsWith(".mjs"))) {
    const source = readFileSync(path.join(directory, file), "utf8");
    assert.doesNotMatch(source, /\b(?:writeFile|writeFileSync|mkdir|mkdirSync|appendFile)\(\s*["'`][^"'`$]/,
      `${file} writes a path relative to the working directory`);
  }
});

// A test writes its files under a folder test/support/test-output.js gives
// it: its own temporary folder, or a new folder inside the repository when a
// page is served or a module imports "ggaction". Fixed `.artifacts` paths let
// two runs (or two files) read each other's half-written output. The files
// below name `.artifacts` as data, not as where a test writes.
const ARTIFACT_PATH_OWNERS = Object.freeze({
  "test/support/test-output.js": "the one place test output folders are named",
  "test/support/artifact-schema.js": "the approved PNG gallery root (npm run test:render)",
  "test/support/failure-artifacts.js": "the failure evidence folder CI uploads",
  "test/contracts/release-workflow.test.js": "asserts workflow upload paths",
  "test/contracts/repository-governance.test.js": "this rule",
  "test/contracts/native-capability-completion.test.js": "paths inside a temporary fixture repository",
  "test/contracts/verification-evidence.test.js": "paths inside a temporary fixture repository",
  "test/unit/support/failure-artifacts.test.js": "paths inside a temporary fixture repository",
  "test/contracts/realistic-direct-lifecycle-coverage-recipes.test.js": "reads the realistic scenario runner's audit",
  "test/contracts/realistic-statistical-facade-coverage-recipes.test.js": "reads the realistic scenario runner's audit"
});
const ARTIFACT_PATH = /(["'`/])\.artifacts(?=[/"'`])/;

test("test output folders come from test/support/test-output.js", t => {
  const listed = spawnSync("git", ["ls-files", "-z", "--", "test"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (listed.status !== 0) {
    t.skip("not a git checkout");
    return;
  }
  const files = listed.stdout.split("\0").filter(file => /\.(?:m?js)$/.test(file));
  const offenders = files.filter(file => !(file in ARTIFACT_PATH_OWNERS) &&
    existsSync(path.join(root, file)) && ARTIFACT_PATH.test(readFileSync(path.join(root, file), "utf8")));
  assert.deepEqual(offenders, [], "write test output under testOutputPath()/repositoryOutputPath() (test/support/test-output.js)");
  for (const file of Object.keys(ARTIFACT_PATH_OWNERS)) {
    assert.ok(ARTIFACT_PATH.test(readFileSync(path.join(root, file), "utf8")), `${file} no longer names .artifacts: remove it from the list`);
  }
});
