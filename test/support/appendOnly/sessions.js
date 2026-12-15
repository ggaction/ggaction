// Runs many seeded append-only sequences, in worker threads when there are
// several cores, and collects the distinct failures with shrunk repros.

import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";

import {
  describeSequence, formatRepro, generateSequence, runSequence, shrinkSequence, signatureOf
} from "./properties.js";
import { findBase } from "./corpus.js";

/**
 * The first seed of a run that moves on every UTC day: days since 1970 times
 * the run length, wrapped below a million seeds, so consecutive days cover
 * new seeds (GGACTION_APPEND_ONLY_SEED=daily).
 */
export const dailyFirstSeed = (now, sequences) => 1 + (Math.floor(now / 86_400_000) * sequences) % 1_000_000;

const asList = value => value === undefined ? undefined : [value].flat();

/**
 * Whether a failure is the one a known-failure entry describes. `match` names
 * the invariant, the checked property, the failing call's key, the chart kind
 * when it failed, the base chart, and calls of which one came earlier
 * (`after`); each is one value or a list, and a missing one matches all.
 */
export function matchesKnown(found, base, entry) {
  const { match } = entry;
  const within = (list, value) => list === undefined || list.includes(value);
  const after = asList(match.after);
  return within(asList(match.invariant), found.invariant) &&
    within(asList(match.property), found.property) &&
    within(asList(match.key), found.key) &&
    within(asList(match.kind), found.kind) &&
    within(asList(match.base), base.id) &&
    (after === undefined || (found.after ?? []).some(key => after.includes(key)));
}

export function knownFor(found, base, known) {
  return known.find(entry => matchesKnown(found, base, entry));
}

/** Runs the seeds in this thread. Every value in the result is plain data. */
export function runSeeds({ seeds, maxSteps, replayEvery, known }) {
  const unknown = new Map(), tolerated = {}, refused = {};
  let stopped = 0, invalid = 0;
  for (const seed of seeds) {
    const sequence = generateSequence(seed, maxSteps);
    const tolerate = (found, base) => knownFor(found, base, known) !== undefined;
    const result = runSequence(sequence, { tolerate, replay: seed % replayEvery === 0 });
    if (result.invalid) { invalid += 1; continue; }
    if (result.stopped !== undefined) stopped += 1;
    for (const found of result.tolerated) {
      const entry = knownFor(found, findBase(sequence.base), known);
      tolerated[entry.finding] = (tolerated[entry.finding] ?? 0) + 1;
    }
    for (const note of result.notes) {
      if (note.refused === undefined) continue;
      const name = `${note.key}: ${note.typed ? note.refused : "untyped (known)"}`;
      refused[name] = (refused[name] ?? 0) + 1;
    }
    if (result.failure === undefined) continue;
    const signature = signatureOf(result.failure);
    if (unknown.has(signature)) { unknown.get(signature).count += 1; continue; }
    const minimal = shrinkSequence(sequence, result.failure, { tolerate, replay: true });
    const rerun = runSequence(minimal, { tolerate, replay: true });
    unknown.set(signature, {
      signature, seed, count: 1,
      message: (rerun.failure ?? result.failure).message,
      sequence: minimal,
      describe: describeSequence(minimal),
      repro: formatRepro(minimal)
    });
  }
  return { sequences: seeds.length, unknown: [...unknown.values()], tolerated, refused, stopped, invalid };
}

/** Adds up the results of several seed runs. */
export function mergeSeedResults(results) {
  const unknown = new Map();
  const add = (target, source) => { for (const [key, count] of Object.entries(source)) target[key] = (target[key] ?? 0) + count; };
  const merged = { sequences: 0, unknown: [], tolerated: {}, refused: {}, stopped: 0, invalid: 0 };
  for (const result of results) {
    merged.sequences += result.sequences;
    merged.stopped += result.stopped;
    merged.invalid += result.invalid;
    add(merged.tolerated, result.tolerated);
    add(merged.refused, result.refused);
    for (const found of result.unknown) {
      if (unknown.has(found.signature)) unknown.get(found.signature).count += found.count;
      else unknown.set(found.signature, { ...found });
    }
  }
  merged.unknown = [...unknown.values()].sort((left, right) => left.seed - right.seed);
  return merged;
}

/** Runs the seeds split over worker threads; one thread runs them here. */
export async function runSeedsInParallel(options, threads = Math.max(1, Math.min(4, availableParallelism() - 1))) {
  if (threads <= 1 || options.seeds.length < 8) return runSeeds(options);
  const slices = Array.from({ length: threads }, (_, index) => options.seeds.filter((_, position) => position % threads === index));
  const results = await Promise.all(slices.map(seeds => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { appendOnlySeeds: { ...options, seeds } } });
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", code => { if (code !== 0) reject(new Error(`append-only worker exited with ${code}`)); });
  })));
  return mergeSeedResults(results);
}

if (!isMainThread && workerData?.appendOnlySeeds !== undefined) {
  parentPort.postMessage(runSeeds(workerData.appendOnlySeeds));
}
