import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/**
 * Reads the process id a child wrote to `file`, waiting until it is there. A
 * file a child is still writing exists and is empty for a moment, and an empty
 * file reads as process 0, which names the reader's own process group and is
 * never gone. So the id is taken only once the file holds a whole one.
 */
export async function writtenProcessId(file, { attempts = 200, pauseMs = 10 } = {}) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const text = await readFile(file, "utf8").catch(() => "");
    if (/^[1-9]\d*$/u.test(text)) return Number(text);
    await new Promise(resolve => setTimeout(resolve, pauseMs));
  }
  return assert.fail(`${file} never held a process id.`);
}

/**
 * Asserts that the process `pid` is gone. A signalled process is gone once the
 * system has reaped it, which can be a moment after whoever signalled it has
 * exited, so the check waits up to a second before failing with `message`.
 */
export async function assertProcessGone(pid, message = `Process ${pid} is still running.`) {
  assert.ok(Number.isInteger(pid) && pid > 0, `${JSON.stringify(pid)} is not a process id: signal 0 to it would reach a process group, not the process meant.`);
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try { process.kill(pid, 0); } catch (error) { assert.equal(error.code, "ESRCH"); return; }
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail(message);
}
