// The one file a joined coverage run executes (`node scripts/run-tests.js
// coverage --join=<shards>`). A test process is told where V8 writes what it
// records, and the runner reports everything found there when the run ends:
// this file moves what every shard recorded into that place, so the report and
// its thresholds are over all of them. A run that finds nothing to move fails,
// and one that moved too little falls under the thresholds.
import assert from "node:assert/strict";
import { copyFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import test from "node:test";

function move(from, to) {
  try { renameSync(from, to); } catch (error) {
    // The runner's directory may be on another volume.
    if (error.code !== "EXDEV") throw error;
    copyFileSync(from, to);
    rmSync(from);
  }
}

test("joins what every coverage shard recorded into this run's report", () => {
  const recorded = process.env.GGACTION_COVERAGE_RAW, reported = process.env.NODE_V8_COVERAGE;
  assert.ok(recorded, "GGACTION_COVERAGE_RAW names the directory the shards recorded into.");
  assert.ok(reported, "The run reports coverage (--experimental-test-coverage).");
  let joined = 0;
  for (const shard of readdirSync(recorded, { withFileTypes: true })) {
    if (!shard.isDirectory()) continue;
    for (const name of readdirSync(path.join(recorded, shard.name))) {
      const match = /^coverage-\d+-(\d{13})-(\d+)\.json$/.exec(name);
      if (match === null) continue;
      joined += 1;
      // V8 names a file by its process; two shards may have used one id.
      move(path.join(recorded, shard.name, name), path.join(reported, `coverage-${joined}-${match[1]}-${match[2]}.json`));
    }
  }
  assert.ok(joined > 0, `No recorded coverage under ${recorded}.`);
});
