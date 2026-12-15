import { mkdir, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { corpusDatasetIds } from "../test/support/datasets/catalog.js";
import {
  tidyTuesdayCachePath,
  tidyTuesdaySourceUrl,
  verifyTidyTuesdaySource
} from "../test/support/datasets/tidytuesday.js";

const repositoryRoot = fileURLToPath(new URL("../", import.meta.url));
const DOWNLOAD_CONCURRENCY = 6;

function requestedIds(arguments_) {
  const available = corpusDatasetIds("tidytuesday");
  const options = arguments_.filter(argument => argument.startsWith("--"));
  const unknown = options.find(option => option !== "--all");
  if (unknown !== undefined) {
    throw new Error(`Unknown dataset sync option "${unknown}".`);
  }
  if (arguments_.length === 0 ||
      (arguments_.length === 1 && arguments_[0] === "--all")) {
    return available;
  }
  if (options.length > 0) {
    throw new Error("Dataset sync --all cannot be combined with dataset ids.");
  }
  const ids = arguments_;
  for (const id of ids) {
    if (!available.includes(id)) {
      throw new Error(
        `Unknown TidyTuesday dataset "${id}". Expected: ${available.join(", ")}.`
      );
    }
  }
  return Object.freeze([...new Set(ids)]);
}

const ATTEMPTS = 3;
const RETRY_DELAY_MS = 2_000;

// A network error, a timeout, HTTP 429 or a 5xx answer is tried again, up to
// three attempts with a growing pause; any other answer fails at once.
const retryable = status => status === 429 || status >= 500;

async function fetchSource(id, url) {
  for (let attempt = 1; ; attempt += 1) {
    let response;
    try {
      response = await fetch(url, {
        headers: { "user-agent": "ggaction-dataset-corpus/1" },
        redirect: "follow",
        signal: AbortSignal.timeout(60_000)
      });
    } catch (error) {
      if (attempt >= ATTEMPTS) throw error;
    }
    if (response?.ok) return response.text();
    if (response !== undefined && (!retryable(response.status) || attempt >= ATTEMPTS)) {
      throw new Error(`Could not download ${id}: HTTP ${response.status} after ${attempt} attempt(s).`);
    }
    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS * attempt));
  }
}

async function download(id) {
  const url = tidyTuesdaySourceUrl(id);
  const source = await fetchSource(id, url);
  const { report } = verifyTidyTuesdaySource(id, source);
  const target = tidyTuesdayCachePath(id);
  await mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.tmp-${process.pid}`;
  try {
    await writeFile(temporary, source, "utf8");
    await rename(temporary, target);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
  return { ...report, target: path.relative(repositoryRoot, target), url };
}

const ids = requestedIds(process.argv.slice(2));
const reports = new Array(ids.length);
let cursor = 0;
async function worker() {
  while (cursor < ids.length) {
    const index = cursor;
    cursor += 1;
    reports[index] = await download(ids[index]);
  }
}
await Promise.all(
  Array.from(
    { length: Math.min(DOWNLOAD_CONCURRENCY, ids.length) },
    () => worker()
  )
);
for (const report of reports) {
  process.stdout.write(
    `${report.id}: ${report.bytes} bytes, ${report.sha256}, ${report.target}\n`
  );
}
