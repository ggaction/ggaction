import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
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
