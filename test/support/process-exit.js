import assert from "node:assert/strict";

/**
 * Asserts that the process `pid` is gone. A signalled process is gone once the
 * system has reaped it, which can be a moment after whoever signalled it has
 * exited, so the check waits up to a second before failing with `message`.
 */
export async function assertProcessGone(pid, message = `Process ${pid} is still running.`) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try { process.kill(pid, 0); } catch (error) { assert.equal(error.code, "ESRCH"); return; }
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail(message);
}
