import { parse } from "yaml";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const workflow = readFileSync(new URL("../../.github/workflows/release.yml", import.meta.url), "utf8");

test("keeps publishing manual, immutable-tag-bound, protected, and non-concurrent", () => {
  assert.match(workflow, /^\s{2}workflow_dispatch:/m);
  assert.doesNotMatch(workflow, /^\s{2}(push|release):/m);
  assert.match(workflow, /ref: \$\{\{ inputs\.tag \}\}/);
  assert.match(workflow, /test "\$GITHUB_REF" = "refs\/tags\/\$RELEASE_TAG"/);
  assert.match(workflow, /git cat-file -t "refs\/tags\/\$RELEASE_TAG"/);
  assert.match(workflow, /git rev-parse "refs\/tags\/\$RELEASE_TAG\^\{commit\}"/);
  assert.match(workflow, /environment:\s*\n\s+name: npm-release/);
  assert.match(workflow, /group: npm-release/);
  assert.match(workflow, /cancel-in-progress: false/);
});

test("uses current trusted-publishing requirements without an npm secret", () => {
  assert.match(workflow, /node-version: 20/);
  assert.match(workflow, /node-version: 22/);
  assert.match(workflow, /node-version: 24/);
  assert.match(workflow, /npm@\^11\.5\.1/);
  assert.match(workflow, /id-token: write/);
  assert.match(workflow, /package-manager-cache: false/);
  assert.doesNotMatch(workflow, /NPM_TOKEN|NODE_AUTH_TOKEN|secrets\.[A-Za-z_]*NPM/);
});

test("keeps generated release documentation strict across native PNG platforms", () => {
  assert.match(
    workflow,
    /npm run docs:generate[\s\S]*npm run test:docs[\s\S]*git diff --exit-code/
  );
  assert.match(workflow, /knowledge\/action-cards\.json/);
  assert.ok(
    workflow.indexOf("npx playwright install --with-deps chromium") <
      workflow.indexOf("npm run test:docs"),
    "documentation source tests execute browser consumers"
  );
  assert.match(workflow, /:\(exclude\)docs\/assets\/images\/\*\.png/);
  assert.doesNotMatch(workflow, /:\(exclude\)[^\n]*(manifest|\.json|\.md|\.txt)/);
});

test("qualifies, retains, verifies, and publishes one exact artifact", () => {
  for (const command of [
    "npm test",
    "npm run test:coverage",
    "npm run test:package",
    "npm run test:browser",
    "npm run test:render",
    "npm run test:docs:browser"
  ]) assert.match(workflow, new RegExp(command.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(workflow, /node scripts\/release-candidate\.js "\$RELEASE_TAG"/);
  assert.doesNotMatch(workflow, /EFFECTIVE_RELEASE_REF|GITHUB_REF="\$EFFECTIVE/);
  assert.match(workflow, /actions\/upload-artifact@v7/);
  assert.match(workflow, /actions\/download-artifact@v8/);
  assert.match(workflow, /release-candidate\.js --verify/);
  assert.match(workflow, /npm publish "\$TARBALL" --access public --tag latest/);
  assert.ok(
    workflow.indexOf("npx playwright install --with-deps chromium") <
      workflow.indexOf("npm run test:package")
  );
  assert.ok(workflow.indexOf("npm publish") < workflow.indexOf("gh release create"));
});

test("deploys Pages only after the protected release publish", () => {
  assert.match(workflow, /pages-build:\s*\n\s+needs: publish/);
  assert.match(workflow, /pages-deploy:\s*\n\s+needs: pages-build/);
  assert.match(workflow, /ref: \$\{\{ inputs\.tag \}\}/);
  assert.match(workflow, /refs\/tags\/\$RELEASE_TAG\^\{commit\}/);
  assert.match(workflow, /npm run docs:build/);
  assert.match(workflow, /npm run test:docs:built/);
  assert.match(workflow, /actions\/configure-pages@v6/);
  assert.match(workflow, /actions\/upload-pages-artifact@v5/);
  assert.match(workflow, /actions\/deploy-pages@v5/);
  assert.match(workflow, /environment:\s*\n\s+name: github-pages/);
  assert.match(workflow, /pages: write/);
  assert.ok(workflow.indexOf("gh release create") < workflow.indexOf("pages-build:"));
});

function workflowJob(source, name) {
  const start = source.indexOf(`\n  ${name}:\n`);
  assert.notEqual(start, -1, `Missing job ${name}`);
  const body = source.slice(start + 1);
  const next = body.slice(1).search(/^  [\w-]+:\s*$/m);
  return next < 0 ? body : body.slice(0, next + 1);
}

test("parallel qualifications consume one canonical candidate and join before publishing", () => {
  assert.equal((workflow.match(/run: node scripts\/release-candidate\.js "\$RELEASE_TAG"/g) ?? []).length, 1);
  const names = ["verify-source", "verify-rendering", "verify-coverage", "verify-package", "verify-documentation", "verify-realistic", "verify-platform", "verify-browsers"];
  for (const name of names) {
    const job = workflowJob(workflow, name);
    assert.match(job, /needs: (?:candidate|\[candidate, realistic-data\])/);
    assert.match(job, /name: ggaction-\$\{\{ inputs.tag \}\}/);
    assert.match(job, /release-candidate.js --verify/);
    assert.match(job, /GGACTION_PACKAGE_SPEC=/);
    assert.ok(job.indexOf("release-candidate.js --verify") < job.indexOf("npm run test:") ||
      name === "verify-source" && job.indexOf("release-candidate.js --verify") < job.indexOf("-- npm test"));
  }
  const aggregate = workflowJob(workflow, "verify");
  assert.match(aggregate, /if: \$\{\{ always\(\) \}\}/);
  assert.match(aggregate, /GGACTION_JOB_RESULTS: \$\{\{ toJSON\(needs\) \}\}/);
  assert.match(aggregate, /--check-jobs candidate verify-source verify-rendering verify-coverage verify-coverage-report verify-package verify-documentation realistic-data verify-realistic/);
  assert.match(workflowJob(workflow, "publish"), /needs: verify/);
  const realistic = workflowJob(workflow, "verify-realistic");
  assert.match(realistic, /fail-fast: false/);
  assert.match(realistic, /shard: \[1, 2, 3, 4, 5, 6, 7\]/);
  assert.match(realistic, /npm run test:realistic -- --shard=\$\{\{ matrix.shard \}\}\/7/);
  for (const step of workflow.split(/(?=^      - name:)/m)) {
    if (step.includes("continue-on-error: true")) {
      assert.match(step, /^      - name: (Collect bounded failure evidence|Upload failure evidence)/);
      assert.match(step, /if: \$\{\{ failure\(\) \}\}/);
    }
  }
});

test("qualifies native platforms and three browser engines with strict release dependencies", () => {
  const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
  for (const [source, prefix] of [[ci, ""], [workflow, "verify-"]]) {
    const platform = workflowJob(source, `${prefix}platform`);
    assert.match(platform, /os: \[macos-15, windows-2025\]/);
    assert.match(platform, /node-version: 22/);
    assert.match(platform, /shell: bash/);
    assert.match(platform, /npm run test:platform/);
    const browsers = workflowJob(source, `${prefix}browsers`);
    assert.match(browsers, /browser: \[firefox, webkit\]/);
    assert.match(browsers, /playwright install --with-deps \$\{\{ matrix.browser \}\}/);
    assert.match(browsers, /GGACTION_BROWSER: \$\{\{ matrix.browser \}\}/);
    assert.match(browsers, /npm run test:browser:compat/);
  }
  const aggregate = workflowJob(workflow, "verify");
  assert.match(aggregate, /needs: \[[^\n]*verify-platform, verify-browsers\]/);
  assert.match(aggregate, /--check-jobs[^\n]*verify-platform verify-browsers/);
});

test("realistic CI has a stable aggregate that cannot accept skipped or failed dependencies", () => {
  const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
  const aggregate = workflowJob(ci, "realistic-required");
  assert.match(aggregate, /if: \$\{\{ always\(\) \}\}/);
  assert.match(aggregate, /needs: \[realistic-data, realistic\]/);
  assert.match(aggregate, /--check-jobs realistic-data realistic/);
  assert.match(aggregate, /GGACTION_JOB_RESULTS: \$\{\{ toJSON\(needs\) \}\}/);
});

test("main and release run all source shards and the test aggregate rejects skipped prerequisites", () => {
  const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
  for (const [source, name] of [[ci, "node-spread"], [workflow, "verify-source"]]) {
    const job = workflowJob(source, name);
    assert.match(job, /fail-fast: false/, name);
    assert.match(job, /shard: \[1, 2, 3, 4\]/, name);
    assert.match(job, /-- npm test -- --shard=\$\{\{ matrix.shard \}\}\/4/, name);
    assert.doesNotMatch(job, /npm run test:(browser|render)/, name);
  }
  const aggregate = workflowJob(ci, "test");
  assert.match(aggregate, /if: \$\{\{ always\(\) \}\}/);
  assert.match(aggregate, /needs: \[coverage-shards, rendering, browser-examples\]/);
  assert.match(aggregate, /--check-jobs coverage-shards rendering browser-examples/);
  assert.match(aggregate, /GGACTION_JOB_RESULTS: \$\{\{ toJSON\(needs\) \}\}/);
  assert.match(workflowJob(workflow, "verify"), /needs: \[candidate, verify-source, verify-rendering,/);
});

// The rule that protects main requires checks named `test` and `coverage`. A
// matrix job reports as `test (1)`, `test (2)`, ..., never as `test`, so a
// required name left on a matrix job is a check that never arrives and a pull
// request that cannot merge without bypassing the rule. The two names belong
// to the jobs that join the shards: one check each, green only when every
// shard is, and never skipped.
test("the checks main requires are reported by the jobs that join the shards", () => {
  const jobs = parse(readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8")).jobs;
  for (const [required, shards, others] of [["test", "coverage-shards", ["rendering", "browser-examples"]], ["coverage", "coverage-shards", []]]) {
    const joined = jobs[required];
    assert.ok(joined, required);
    assert.equal(joined.strategy, undefined, `${required} reports under its own name, so it has no matrix`);
    assert.equal(joined.name, undefined, `${required} reports under its job id`);
    assert.equal(joined.if, "${{ always() }}", `${required} is never skipped: a skipped required check passes`);
    assert.ok(!joined["continue-on-error"], required);
    assert.deepEqual([joined.needs].flat(), [shards, ...others], required);
    assert.deepEqual(jobs[shards].strategy.matrix.shard, [1, 2, 3, 4, 5, 6, 7], shards);
    const check = joined.steps.find(step => step.run === `node scripts/test-sharding.js --check-jobs ${[shards, ...others].join(" ")}`);
    assert.ok(check, `${required} requires ${shards}`);
    assert.equal(check.if, undefined, required);
    assert.equal(check.env.GGACTION_JOB_RESULTS, "${{ toJSON(needs) }}", required);
  }
});

// One instrumented run of the whole suite takes a runner over an hour. Each
// shard records what its files execute, and one job holds the thresholds
// against what all of them recorded: it runs whatever the shards did, refuses
// a shard that failed, and is itself required before publishing.
test("coverage is recorded in shards and reported by one job that requires them all", () => {
  const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
  for (const [source, shards, report, count] of [[ci, "coverage-shards", "coverage", 7], [workflow, "verify-coverage", "verify-coverage-report", 4]]) {
    const recorded = workflowJob(source, shards);
    assert.match(recorded, /fail-fast: false/, shards);
    assert.deepEqual(parse(source).jobs[shards].strategy.matrix.shard, Array.from({ length: count }, (_, i) => i + 1), shards);
    assert.match(recorded, /name: coverage-raw-\$\{\{ matrix.shard \}\}\n\s+path: \.artifacts\/coverage\/raw\n\s+if-no-files-found: error/, shards);
    assert.doesNotMatch(recorded, /--join/, shards);
    const joined = parse(source).jobs[report];
    assert.equal(joined.if, "${{ always() }}", report);
    assert.deepEqual([joined.needs].flat(), [shards], report);
    assert.ok(Number.isInteger(joined["timeout-minutes"]) && joined["timeout-minutes"] <= 120, report);
    const runs = joined.steps.map(step => step.run).filter(Boolean);
    const required = runs.indexOf(`node scripts/test-sharding.js --check-jobs ${shards}`);
    const reported = runs.indexOf("node scripts/run-check.js test-coverage-report -- npm run test:coverage -- --join=" + count);
    assert.ok(required >= 0 && reported > required, report);
    for (const step of joined.steps.filter(step => step.run !== undefined)) {
      assert.equal(step.if, undefined, `${report}: ${step.name}`);
      assert.ok(!step["continue-on-error"], `${report}: ${step.name}`);
    }
    const collected = joined.steps.find(step => step.uses?.startsWith("actions/download-artifact@"));
    assert.deepEqual(collected.with, { pattern: "coverage-raw-*", path: ".artifacts/coverage/raw", "merge-multiple": true }, report);
    const upload = joined.steps.find(step => step.with?.path?.startsWith(".artifacts/coverage\n"));
    assert.equal(upload.if, "${{ always() }}", report);
    assert.ok(upload.uses.startsWith("actions/upload-artifact@"), report);
    assert.match(upload.with.path, /^!\.artifacts\/coverage\/raw$/m, report);
  }
  assert.match(workflowJob(workflow, "verify"), /needs: \[candidate, verify-source, verify-rendering, verify-coverage, verify-coverage-report,/);
});

test("test and documentation failures retain bounded artifacts without forgiving required checks", () => {
  const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
  for (const [source, jobs] of [[ci, ["package", "node-spread", "rendering", "browser-examples", "realistic", "coverage-shards", "documentation"]],
    [workflow, ["verify-source", "verify-rendering", "verify-coverage", "verify-package", "verify-documentation", "verify-realistic"]]]) {
    for (const name of jobs) {
      const job = workflowJob(source, name);
      assert.match(job, /node scripts\/run-check.js/);
      assert.match(job, /node scripts\/collect-failure-artifacts.js/);
      assert.match(job, /path: \.artifacts\/ci-evidence/);
      assert.match(job, /retention-days: 7/);
      for (const step of job.split(/(?=^      - name:)/m)) {
        if (step.includes("continue-on-error: true")) {
          assert.match(step, /^      - name: (Collect bounded failure evidence|Upload failure evidence)/);
          assert.match(step, /if: \$\{\{ failure\(\) \}\}/);
        }
      }
    }
  }
});

const qualificationCommands = {
  source: ["node scripts/run-check.js test -- npm test -- --shard=${{ matrix.shard }}/4"],
  rendering: ["node scripts/run-check.js test-browser -- npm run test:browser", "node scripts/run-check.js test-render -- npm run test:render"],
  coverage: ["node scripts/run-check.js test-coverage -- npm run test:coverage -- --shard=${{ matrix.shard }}/4"],
  package: ["node scripts/run-check.js test-package -- npm run test:package"],
  documentation: ["node scripts/run-check.js test-docs -- npm run test:docs", "node scripts/run-check.js docs-build -- npm run docs:build", "node scripts/run-check.js test-docs-built -- npm run test:docs:built", "node scripts/run-check.js test-docs-browser -- npm run test:docs:browser"],
  realistic: ["node scripts/run-check.js test-realistic -- npm run test:realistic -- --shard=${{ matrix.shard }}/7"],
  platform: ["node scripts/run-check.js test-platform -- npm run test:platform", "node scripts/run-check.js test-platform-contracts -- node scripts/run-tests.js all contracts/compiler-harness.test.js contracts/data-completion-types.test.js contracts/focused-scale-editor-types.test.js unit/support/test-sharding.test.js"],
  browsers: ["node scripts/run-check.js test-browser-compat -- npm run test:browser:compat"]
};

test("PRs run quick checks on Node 20 and 24 and only browser consumers install Chromium", () => {
  const { jobs } = parse(readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8"));
  const quick = jobs.package.steps.find(step => step.run === "node scripts/run-check.js test-quick -- npm run test:quick");
  assert.equal(quick.if, "${{ github.event_name == 'pull_request' && matrix.node-version != 22 }}");
  assert.ok(!quick["continue-on-error"]);
  assert.equal(jobs["node-spread"].if, "${{ github.event_name == 'push' }}");
  assert.deepEqual(jobs.package.strategy.matrix["node-version"], [20, 22, 24]);
  assert.deepEqual(jobs["node-spread"].strategy.matrix["node-version"], [20, 24]);
  assert.deepEqual(jobs["browser-examples"].strategy.matrix.shard, [1, 2]);
  assert.equal(jobs["browser-examples"].strategy["fail-fast"], false);
  for (const name of ["node-spread", "coverage-shards"]) {
    assert.ok(!jobs[name].steps.some(step => step.run?.includes("playwright install")), name);
  }
  for (const name of ["browser-examples", "rendering"]) {
    assert.ok(jobs[name].steps.some(step => step.run === "npx playwright install --with-deps chromium"), name);
    assert.equal(jobs[name].needs, undefined);
  }
});

const ciQualificationJob = { source: "node-spread", coverage: "coverage-shards" };

function qualifiedChecks(release) {
  if (release) return qualificationCommands;
  const { rendering: [examples, pixels], ...shared } = qualificationCommands;
  return {
    ...shared,
    source: ["node scripts/run-check.js test-node-spread -- npm test -- --shard=${{ matrix.shard }}/4"],
    coverage: ["node scripts/run-check.js test-coverage -- npm run test:coverage -- --shard=${{ matrix.shard }}/7"],
    rendering: [pixels],
    "browser-examples": [examples + " -- --shard=${{ matrix.shard }}/2"]
  };
}

function assertRequiredExecution(document, release) {
  for (const [kind, commands] of Object.entries(qualifiedChecks(release))) {
    const name = release ? `verify-${kind}` : ciQualificationJob[kind] ?? kind;
    const job = document.jobs[name];
    assert.ok(job, name);
    const condition = name === "node-spread" ? "${{ github.event_name == 'push' }}" : undefined;
    assert.equal(job.if, condition, name);
    assert.ok(!job["continue-on-error"], name);
    if (release) assert.ok([job.needs].flat().includes("candidate"), name);
    assert.ok(Number.isInteger(job["timeout-minutes"]) && job["timeout-minutes"] <= 120, name);
    for (const command of commands) {
      const steps = job.steps.filter(step => step.run?.split("\n").some(line => line.trim() === command));
      assert.equal(steps.length, 1, `${name} must execute ${command}`);
      assert.equal(steps[0].if, undefined, command);
      assert.ok(!steps[0]["continue-on-error"], command);
    }
  }
}

test("every qualification rejects disabled, forgiven, and echo-only commands", () => {
  const ci = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8");
  for (const [source, release] of [[ci, false], [workflow, true]]) {
    const document = parse(source);
    assertRequiredExecution(document, release);
    for (const [kind, commands] of Object.entries(qualifiedChecks(release))) {
      const name = release ? `verify-${kind}` : ciQualificationJob[kind] ?? kind;
      for (const command of commands) {
        for (const mutation of ["echo", "if", "continue-on-error"]) {
          const changed = structuredClone(document);
          const step = changed.jobs[name].steps.find(step => step.run?.split("\n").some(line => line.trim() === command));
          if (mutation === "echo") step.run = step.run.replace(command, `echo '${command}'`);
          else step[mutation] = mutation === "if" ? "${{ false }}" : true;
          assert.throws(() => assertRequiredExecution(changed, release), `${name}: ${mutation}`);
        }
      }
    }
  }
});

test("every job runs on a named image; Linux jobs on the one the documentation job already used for Ruby 3.2.6", () => {
  for (const file of ["ci.yml", "release.yml", "context7-refresh.yml", "peer-compatibility.yml", "append-only-search.yml"]) {
    const document = parse(readFileSync(new URL(`../../.github/workflows/${file}`, import.meta.url), "utf8"));
    for (const [name, job] of Object.entries(document.jobs)) {
      // The platform matrix names its macOS and Windows images (below); every
      // other job names its Linux image.
      // A job that calls a reusable workflow runs on that workflow's images.
      if (typeof job.uses === "string") continue;
      if (job["runs-on"] === "${{ matrix.os }}") {
        for (const os of job.strategy.matrix.os) assert.doesNotMatch(os, /-latest$/, `${file} ${name} ${os}`);
        continue;
      }
      assert.notEqual(job["runs-on"], "ubuntu-latest", `${file} ${name}`);
      assert.equal(job["runs-on"], "ubuntu-24.04", `${file} ${name}`);
    }
  }
});

test("the latest-peer check runs on a schedule, not on every pull request", () => {
  const ci = parse(readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8"));
  const peers = parse(readFileSync(new URL("../../.github/workflows/peer-compatibility.yml", import.meta.url), "utf8"));
  assert.equal(Object.values(ci.jobs).some(job => JSON.stringify(job).includes("GGACTION_PEER_MODE")), false);
  assert.ok(Array.isArray(peers.on.schedule) && peers.on.schedule.length > 0);
  assert.equal(peers.on.pull_request, undefined);
  assert.equal(peers.on.push, undefined);
  const step = peers.jobs["peer-compatibility"].steps.find(candidate => candidate.env?.GGACTION_PEER_MODE === "latest");
  assert.match(step.run, /npm run test:platform/);
});
