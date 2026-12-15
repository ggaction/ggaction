import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
async function contractFiles(directory) {
  const entries = await readdir(path.join(root, directory), { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory()
    ? contractFiles(`${directory}/${entry.name}`)
    : /\.(?:js|ts)$/.test(entry.name) ? [`${directory}/${entry.name}`] : []))).flat().sort();
}
/** The sha256 fingerprint of every runtime and declaration byte and the public package configuration. */
export async function sourceFingerprint() {
  const packageInfo = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
  const hash = createHash("sha256");
  for (const file of [...await contractFiles("src"), ...await contractFiles("types")]) {
    hash.update(file); hash.update(await readFile(path.join(root, file)));
  }
  hash.update(JSON.stringify({ version: packageInfo.version, exports: packageInfo.exports,
    dependencies: packageInfo.dependencies, peerDependencies: packageInfo.peerDependencies,
    peerDependenciesMeta: packageInfo.peerDependenciesMeta, engines: packageInfo.engines }));
  return `sha256:${hash.digest("hex")}`;
}

export async function buildDocProvenance({ releaseContract } = {}) {
  const baseline = JSON.parse(await readFile(path.join(root, "docs/_data/release_baseline.json"), "utf8"));
  releaseContract ??= JSON.parse(await readFile(path.join(root, "docs/_data/release_contract.json"), "utf8"));
  const packageInfo = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
  const declaration = await readFile(path.join(root, "types/program.d.ts"), "utf8");
  const names = [...declaration.split("export class ChartProgram {")[1].matchAll(/^  ([A-Za-z][A-Za-z0-9]*)(?:<[^\n]+>)?\(/gm)]
    .map(match => match[1]).filter(name => name !== "constructor");
  const fingerprint = await sourceFingerprint();
  // The fingerprint covers every runtime and declaration byte, so an edited
  // checkout never matches the recorded release contract.
  const released = releaseContract.tag === `v${packageInfo.version}` && releaseContract.contractId === fingerprint;
  // Generated pages name a release tag or the main branch, never a commit:
  // a commit identity would rewrite every page that links an example.
  const ref = released ? `v${packageInfo.version}` : "main";
  const firstRelease = await changelogReleases(baseline.tag.slice(1), packageInfo.version);
  return {
    schemaVersion: 1,
    status: released ? "published-release" : "development",
    packageVersion: packageInfo.version,
    // Committed files name the release contract, or "development" for a checkout:
    // a checkout's fingerprint would rewrite them on every source commit.
    contractId: released ? fingerprint : "development",
    sourceRef: ref,
    exampleSourceRef: ref,
    baseline: { tag: baseline.tag, commit: baseline.commit, actionCount: baseline.actions.length },
    actionCount: names.length,
    actionAvailability: Object.fromEntries(names.map(name => {
      if (baseline.actions.includes(name)) return [name, { availableBy: baseline.tag }];
      const since = firstRelease(name) ?? (released ? `v${packageInfo.version}` : undefined);
      return [name, since
        ? { introducedAfter: baseline.tag, availableBy: since, status: "published-release" }
        : { introducedAfter: baseline.tag, status: "development" }];
    }))
  };
}

// The changelog is the repository's release record: the oldest released
// section that names an action is the release that first shipped it.
async function changelogReleases(baselineVersion, packageVersion) {
  const changelog = await readFile(path.join(root, "CHANGELOG.md"), "utf8");
  const order = version => version.split(".").map(Number);
  const newer = (a, b) => { const [x, y] = [order(a), order(b)]; for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
  const sections = changelog.split(/^## /m).slice(1).flatMap(section => {
    const version = section.match(/^\[(\d+\.\d+\.\d+)\]/)?.[1];
    return version && newer(version, baselineVersion) && !newer(version, packageVersion) ? [{ version, text: section }] : [];
  }).sort((a, b) => newer(a.version, b.version) ? 1 : -1);
  return name => {
    const mention = new RegExp(`\`${name}\\b`);
    const section = sections.find(item => mention.test(item.text));
    return section ? `v${section.version}` : undefined;
  };
}
export async function generateDocProvenance({ check = false } = {}) {
  const expected = JSON.stringify(await buildDocProvenance(), null, 2) + "\n";
  for (const file of ["docs/_data/provenance.json", "docs/doc-provenance.json"]) {
    if (check) {
      if (await readFile(path.join(root, file), "utf8") !== expected) throw new Error(`${file} is stale.`);
    } else await writeFile(path.join(root, file), expected);
  }
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await generateDocProvenance({ check: process.argv.includes("--check") });
}
