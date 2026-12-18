// One file per isolation limit (test/contracts/realistic-scenario-generation-
// isolation-<limit>.test.js), so each worker run is its own shard unit: the
// two runs together took about 16 minutes in one file.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import {
  REALISTIC_GENERATION_ISOLATION_LIMITS,
  REALISTIC_GENERATION_ISOLATION_TIMEOUT_MS
} from
  "./realistic-generation-isolation-worker.js";

const MAX_ISOLATED_CHILD_RSS = 448 * 1_024 * 1_024;
const MAX_ISOLATED_TOTAL_RSS = 512 * 1_024 * 1_024;
const WORKER_EXIT_GRACE_MS = 30_000;
const OUTER_WORKER_TIMEOUT_MS = REALISTIC_GENERATION_ISOLATION_TIMEOUT_MS +
  WORKER_EXIT_GRACE_MS;
const TEST_TIMEOUT_MS = OUTER_WORKER_TIMEOUT_MS + 20_000;
const ISOLATION_WORKER = fileURLToPath(new URL(
  "./realistic-generation-isolation-worker.js",
  import.meta.url
));

export function isolationLimitTests(limit) {
  test("leaves termination grace around the shared generation deadline", () => {
    assert.equal(
      OUTER_WORKER_TIMEOUT_MS - REALISTIC_GENERATION_ISOLATION_TIMEOUT_MS,
      WORKER_EXIT_GRACE_MS
    );
    assert.ok(TEST_TIMEOUT_MS > OUTER_WORKER_TIMEOUT_MS);
  });

  test(`matches the isolated strict ${limit} descriptor and state boundary`, {
    timeout: TEST_TIMEOUT_MS
  }, t => {
    const result = spawnSync(process.execPath, [
      "--expose-gc",
      ISOLATION_WORKER,
      String(limit)
    ], {
      cwd: fileURLToPath(new URL("../../", import.meta.url)),
      encoding: "utf8",
      maxBuffer: 1024 * 1024,
      timeout: OUTER_WORKER_TIMEOUT_MS
    });
    assert.equal(result.error, undefined, result.error?.stack);
    assert.equal(result.signal, null, result.stderr);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const report = JSON.parse(result.stdout);
    t.diagnostic(JSON.stringify({limit,isolatedResources:report.isolatedResources,referenceResources:report.referenceResources}));
    assert.deepEqual(report.boundary, {
      limit,
      descriptors: limit,
      descriptorParity: true,
      generationParity: true,
      frozenResult: true,
      frozenDescriptors: true,
      frozenGeneration: true
    });
    assert.equal(
      report.isolatedResources.maximumChildRssBytes <= MAX_ISOLATED_CHILD_RSS,
      true,
      `${report.isolatedResources.maximumChildRssBytes} <= ` +
        `${MAX_ISOLATED_CHILD_RSS}`
    );
    assert.equal(
      report.isolatedResources.maximumCombinedRssBytes <= MAX_ISOLATED_TOTAL_RSS,
      true,
      `${report.isolatedResources.maximumCombinedRssBytes} <= ` +
        `${MAX_ISOLATED_TOTAL_RSS}`
    );
    const memory = report.referenceResources;
    assert.ok(memory.heapUsedBytes > 0 && memory.heapUsedBytes <= memory.heapTotalBytes);
    assert.ok(memory.heapTotalBytes <= memory.heapLimitBytes);
    assert.ok(memory.externalBytes >= 0 && memory.arrayBuffersBytes >= 0);
    assert.equal(
      report.referenceResources.maximumRssBytes <= MAX_ISOLATED_CHILD_RSS,
      true,
      `${report.referenceResources.maximumRssBytes} <= ${MAX_ISOLATED_CHILD_RSS}`
    );
  });

  test("every isolation limit has a test file of its own", () => {
    const files = readdirSync(fileURLToPath(new URL("../../contracts/", import.meta.url)))
      .map(name => /^realistic-scenario-generation-isolation-(\d+)\.test\.js$/.exec(name)?.[1])
      .filter(Boolean).map(Number).sort((a, b) => a - b);
    assert.deepEqual(files, [...REALISTIC_GENERATION_ISOLATION_LIMITS].sort((a, b) => a - b));
    assert.ok(REALISTIC_GENERATION_ISOLATION_LIMITS.includes(limit));
  });
}
