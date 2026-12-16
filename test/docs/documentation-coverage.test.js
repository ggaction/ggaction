import { generateDocScaleEditors } from "../../scripts/generate-doc-scale-editors.js";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { publicExamples, DOCUMENTATION_WORKFLOWS, DOCUMENTATION_ONLY_PROGRAMS } from "../../examples/registry.js";
import { readDocChartCatalog } from "../../scripts/doc-chart-catalog.js";
import { publicOptionDeclarations } from "../../scripts/generate-doc-signatures.js";
import { generateDocChartPicker } from "../../scripts/generate-doc-chart-picker.js";
import { generateDocWorkflows } from "../../scripts/generate-doc-workflows.js";
import { generateDocShowcase } from "../../scripts/generate-doc-showcase.js";
import { generateDocSnippetContracts } from "../../scripts/generate-doc-snippet-contracts.js";
import { buildDocProvenance, generateDocProvenance, sourceFingerprint } from "../../scripts/doc-provenance.js";
import { docsEnvironmentRecommendations, inspectDocsEnvironment } from "../../scripts/check-docs-environment.js";
import { authoringStages } from "../../examples/hierarchical-authoring/program.js";
import { createMissingObservationsWorkflow } from "../../examples/repair-missing-observations/program.js";
import { assertRefusedUntouched } from "../support/program-state.js";
import { assertClose } from "../support/numeric-assertions.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
const read = file => readFile(path.join(root, file), "utf8");

test("covers every maintained chart program or an explicit documentation-only exclusion", async () => {
  const catalog = readDocChartCatalog(await read("docs/_data/chart_examples.yml"));
  const publicDirectories = [...new Set(publicExamples().map(chart => path.basename(path.dirname(fileURLToPath(chart.programFile)))))].sort();
  const examplesById = new Map(publicExamples().map(example => [example.id, example]));
  const catalogDirectories = catalog.map(entry => {
    const directory = entry.example.split("/").at(-2);
    if (publicDirectories.includes(directory)) return directory;
    const example = examplesById.get(directory);
    assert.ok(example, `${entry.id} needs a maintained public program or registered variant`);
    return path.basename(path.dirname(fileURLToPath(example.programFile)));
  });
  assert.deepEqual([...new Set(catalogDirectories)].sort(), publicDirectories);
  const directories = [];
  for (const entry of await readdir(path.join(root, "examples"), { withFileTypes: true })) {
    if (entry.isDirectory() && (await readdir(path.join(root, "examples", entry.name))).includes("program.js")) directories.push(entry.name);
  }
  assert.deepEqual(directories.sort(), [...publicDirectories, ...Object.keys(DOCUMENTATION_ONLY_PROGRAMS)].sort());
  for (const reason of Object.values(DOCUMENTATION_ONLY_PROGRAMS)) assert.ok(reason.length > 20);
});

test("matches the public derived-transform union to its one normative tag table", async () => {
  const source = await read("types/program.d.ts");
  const union = source.match(/export type DatasetTransform =([\s\S]*?);/)[1];
  const declarations = await publicOptionDeclarations();
  function tagsFor(name, seen = new Set()) {
    if (seen.has(name) || !declarations.has(name)) return [];
    seen.add(name);
    const body = declarations.get(name);
    const tag = body.match(/\btype: "([^"]+)"/)?.[1];
    if (tag) return [tag];
    return [...body.matchAll(/\b[A-Z][A-Za-z0-9]+\b/g)].flatMap(([reference]) => tagsFor(reference, seen));
  }
  const tags = [...union.matchAll(/\bDataset\w+Transform\b/g)].map(([name]) => {
    const candidates = [...new Set(tagsFor(name))];
    assert.equal(candidates.length, 1, name); return candidates[0];
  });
  const page = await read("docs/api/data/source-and-derived.md");
  const documented = [...page.matchAll(/^\| `"([A-Za-z0-9]+)"` \|/gm)].map(match => match[1]);
  assert.deepEqual(documented.sort(), tags.sort());
});

test("keeps the chart picker, workflow programs, snippet contracts, and provenance fresh", async () => {
  await generateDocChartPicker({ check: true });
  await generateDocScaleEditors({ check: true });
  await generateDocWorkflows({ check: true });
  await generateDocShowcase({ check: true });
  await generateDocSnippetContracts({ check: true });
  await generateDocProvenance({ check: true });
  const provenance = await buildDocProvenance();
  assert.equal(provenance.baseline.actionCount, 234);
  assert.equal(Object.keys(provenance.actionAvailability).length, provenance.actionCount);
  const changelog = (await read("CHANGELOG.md")).split("## [0.0.13]")[0];
  for (const [name, availability] of Object.entries(provenance.actionAvailability)) {
    if (availability.introducedAfter) assert.ok(changelog.includes(`\`${name}\``), name);
  }
  const manifest = JSON.parse(await read("docs/llms-manifest.json"));
  assert.equal(manifest.provenance.contractId, provenance.contractId);
  assert.ok((await read("docs/llms-full.txt")).includes(provenance.contractId));
});

test("release provenance requires the matching version and exact runtime fingerprint", async () => {
  const current = await buildDocProvenance({ releaseContract: {} });
  // A checkout's committed provenance names no fingerprint, so a source commit rewrites none of it.
  assert.equal(current.contractId, "development");
  const releaseContract = { tag: `v${current.packageVersion}`, contractId: await sourceFingerprint() };
  const matched = await buildDocProvenance({ releaseContract });
  assert.equal(matched.sourceRef, matched.status === "published-release" ? releaseContract.tag : "main");
  assert.equal(matched.contractId, matched.status === "published-release" ? releaseContract.contractId : "development");
  for (const entry of Object.values(matched.actionAvailability)) {
    // An action names the oldest release that shipped it, never a later one.
    if (entry.introducedAfter && matched.status === "published-release") {
      assert.ok(entry.availableBy, "a released contract has no development-only action");
      assert.ok(Number(entry.availableBy.split(".")[2]) <= Number(releaseContract.tag.split(".")[2]), entry.availableBy);
      assert.equal(entry.status, "published-release");
    }
  }
  for (const mismatched of [
    { ...releaseContract, tag: "v0.0.0" },
    { ...releaseContract, contractId: `sha256:${"0".repeat(64)}` }
  ]) {
    // A contract for another version or other bytes counts as no contract.
    const result = await buildDocProvenance({ releaseContract: mismatched });
    assert.equal(result.status, "development");
    assert.deepEqual(result, current);
  }
  // Without a matching contract an action is released only where a released
  // CHANGELOG section names it; any other new action is development-only.
  // (A prepared release names every new action, so there may be none.)
  const changelog = await read("CHANGELOG.md");
  const releasedNotes = changelog.split(/^## /m).slice(1).filter(section => /^\[\d+\.\d+\.\d+\]/.test(section)).join("\n");
  for (const [name, entry] of Object.entries(current.actionAvailability)) {
    if (!entry.introducedAfter) continue;
    const named = new RegExp(`\`${name}\\b`).test(releasedNotes);
    assert.equal(entry.status, named ? "published-release" : "development", name);
    assert.equal(entry.availableBy !== undefined, named, name);
  }
});

test("keeps the hierarchical lesson geometrically equivalent before intentional styling", () => {
  const { highLevel, composed, styled, revisedAgain } = authoringStages();
  assert.deepEqual(highLevel.graphicSpec, composed.graphicSpec);
  assert.deepEqual(highLevel.semanticSpec.datasets, styled.semanticSpec.datasets);
  assert.notDeepEqual(composed.graphicSpec, styled.graphicSpec);
  assert.equal(highLevel.trace.children.at(-1).op, "createScatterPlot");
  assert.ok(highLevel.trace.children.at(-1).children.some(child => child.op === "encodeX"));
  assert.deepEqual(styled.trace.children.slice(0, highLevel.trace.children.length), highLevel.trace.children);
  assert.deepEqual(revisedAgain.trace.children.slice(0, styled.trace.children.length), styled.trace.children);
  assert.ok(styled.graphicSpec.objects.points.items.every(item => item.properties.opacity === 0.35));
  assert.ok(revisedAgain.graphicSpec.objects.points.items.every(item => item.properties.opacity === 0.7));
  const rescaled = revisedAgain.editXScale({ domain: [0, 10] });
  assert.ok(rescaled.graphicSpec.objects.points.items.every(item => item.properties.opacity === 0.7));
});

test("anchors completion, imputation, and window prose to literal expected values", () => {
  const [before, after] = Object.values(createMissingObservationsWorkflow().children);
  const rows = (program, id) => program.semanticSpec.datasets.find(dataset => dataset.id === id).values;
  assert.deepEqual(rows(before, "completeBefore").map(row => row.value), [2, null, 6]);
  assert.deepEqual(rows(before, "imputedBefore").map(row => row.value), [2, 4, 6]);
  assert.deepEqual(rows(before, "windowBefore").map(row => row.mean), [2, 3, 5]);
  assert.equal(before.semanticSpec.layers.find(layer => layer.id === "trend").data, "windowBefore");
  // The revision is one appended reviseData call; the line reads the recomputed window.
  const revisedWindow = after.semanticSpec.layers.find(layer => layer.id === "trend").data;
  assert.deepEqual(rows(after, revisedWindow).map(row => row.mean), [4, 5, 7]);
  assert.deepEqual(after.trace.children.at(-2).op, "reviseData");
});

test("distinguishes required runtime failures from CI-version recommendations", async () => {
  const ready = { nodeVersion: "22.0.0", rubyVersion: "3.3.12", bundleAvailable: true, chromiumAvailable: true };
  assert.deepEqual(inspectDocsEnvironment(ready), []);
  const pin = (await read(".ruby-version")).trim();
  assert.equal(docsEnvironmentRecommendations(ready, pin).length, 1);
  assert.deepEqual(docsEnvironmentRecommendations({ ...ready, rubyVersion: pin }, pin), []);
  assert.ok(inspectDocsEnvironment({ ...ready, rubyVersion: "2.6.10" }).length > 0);
  assert.deepEqual(docsEnvironmentRecommendations({ ...ready, rubyVersion: "2.6.10" }, pin), []);
  assert.ok((await read(".github/workflows/ci.yml")).includes(`ruby-version: "${pin}"`));
});

test("the resource cleanup recipe demonstrates rejection before dependency-safe removal", async () => {
  const { createResourceRemovalWorkflow } = await import("../../examples/remove-dependent-resources/program.js");
  const [before, after] = Object.values(createResourceRemovalWorkflow().children);
  assertRefusedUntouched(before, () => before.removeData({ id: "temporary" }), /preview/);
  assert.ok(before.semanticSpec.datasets.some(data => data.id === "temporary"));
  assert.ok(before.semanticSpec.layers.some(layer => layer.id === "preview"));
  assert.equal(after.semanticSpec.datasets.some(data => data.id === "temporary"), false);
  assert.equal(after.semanticSpec.layers.some(layer => layer.id === "preview"), false);
  assert.ok(after.semanticSpec.layers.some(layer => layer.id === "main"));
});

test("Related navigation remains the final section of public documentation", async () => {
  async function visit(directory) {
    for (const entry of await readdir(path.join(root, directory), { withFileTypes: true })) {
      if (entry.name.startsWith("_") || entry.name === "AGENTS.md") continue;
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) await visit(file);
      else if (entry.name.endsWith(".md")) {
        const prose = (await read(file)).replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, "");
        const related = prose.match(/^## Related[^\n]*\n([\s\S]*)$/m)?.[1];
        if (related) assert.doesNotMatch(related, /^#{2,6}\s|^```/m, file);
      }
    }
  }
  await visit("docs");
});


test("every authoring workflow has exact-code execution metadata and a browser entry", async () => {
  const programs = JSON.parse(await read("docs/_data/snippet_programs.json"));
  const examples = publicExamples();
  assert.equal(new Set(examples.map(example => example.id)).size, examples.length);
  for (const workflow of DOCUMENTATION_WORKFLOWS) {
    const file = path.relative(root, fileURLToPath(workflow.programFile));
    const entries = Object.values(programs).filter(program => program.canonical?.file === file);
    assert.equal(entries.length, 1, workflow.id);
    assert.equal(entries[0].environment, "browser-module");
    assert.ok(workflow.browser?.path, workflow.id);
  }
});

test("example source links name a release tag or the main branch, never a commit", async () => {
  const provenance = await buildDocProvenance();
  assert.match(provenance.exampleSourceRef, /^(?:main|v\d+\.\d+\.\d+)$/);
  assert.equal(provenance.sourceRef, provenance.exampleSourceRef);
  for (const example of publicExamples()) {
    const file = path.relative(root, fileURLToPath(example.programFile));
    assert.ok((await read(file)).length > 0, `${example.id} links a missing program`);
  }
});

test("weighted distribution recipes preserve mass and separate density from cumulative probability", async () => {
  const { createWeightedDistributionsWorkflow } = await import("../../examples/compare-weighted-distributions/program.js");
  const [histogram, density, ecdf] = Object.values(createWeightedDistributionsWorkflow().children);
  const bars = histogram.graphicSpec.objects.histogram.items;
  assert.deepEqual(bars.map(item => Math.round(item.properties.height * 3 / 170)), [1, 3, 2]);
  const distribution = density.semanticSpec.datasets.find(data => data.id === "densityPlotDensityData").values;
  assert.ok(distribution.every(row => row.value_density >= 0));
  const integral = distribution.slice(1).reduce((sum, row, i) => sum +
    (row.value_value - distribution[i].value_value) * (row.value_density + distribution[i].value_density) / 2, 0);
  assert.ok(integral > 0.999 && integral <= 1.001, `Unit density integral ${integral}`);
  const dataset = ecdf.semanticSpec.datasets.find(data => data.id === "ecdfPlotECDFData");
  const key = dataset.transform[0].as.probability;
  const probabilities = dataset.values.map(row => row[key]);
  for (const [i, expected] of [0, 1 / 6, 4 / 6, 1].entries()) assertClose(probabilities[i], expected, { tolerance: 1e-12 });
  assert.equal(ecdf.graphicSpec.objects.yAxisTitle.properties.text, "Cumulative probability");
});

test("every public JavaScript block is executable, generated, or a reviewed hash-pinned contextual exception", async () => {
  const { publicSnippetCoverage } = await import("../../scripts/doc-snippet-coverage.js");
  const records = await publicSnippetCoverage();
  const exceptions = JSON.parse(await read("docs/_data/snippet_exceptions.json"));
  const remaining = new Map(exceptions.map(entry => [entry.id, entry]));
  assert.equal(remaining.size, exceptions.length);
  for (const record of records) {
    if (record.executable || record.generated) continue;
    const exception = remaining.get(record.id);
    assert.ok(exception, `Register execution or a specific contextual exception: ${record.id}`);
    assert.equal(exception.sha256, record.sha256, `Changed example needs execution/context review: ${record.id}`);
    assert.equal(exception.owner, record.file);
    assert.ok(exception.reason.length > 50);
    remaining.delete(record.id);
  }
  assert.equal(remaining.size, 0, "Remove stale snippet exceptions");
});

test("selective LLM artifacts retain current content, dependency routes, and shared identity", async () => {
  const { buildSelectiveLlmArtifacts } = await import("../../scripts/generate-llm-docs.js");
  const artifacts = await buildSelectiveLlmArtifacts();
  for (const artifact of artifacts) assert.equal(await read(`docs/${artifact.path}`), artifact.content, artifact.path);
  const index = JSON.parse(artifacts.find(artifact => artifact.path === "llm/index.json").content);
  assert.equal(index.contractId, (await buildDocProvenance()).contractId);
  assert.ok(Buffer.byteLength(JSON.stringify(index)) < 5000);
  const types = JSON.parse(artifacts.find(artifact => artifact.path === index.catalogs.types.path).content);
  const names = new Set(types.map(type => type.name));
  for (const type of types) for (const dependency of type.dependencies) assert.ok(names.has(dependency));
});

test("all published declarations compile in isolation without skipLibCheck", async () => {
  const { mkdtemp, cp, rm, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const directory = await mkdtemp(path.join(tmpdir(), "ggaction-doc-types-"));
  try {
    await cp(path.join(root, "docs/types"), directory, { recursive: true });
    await writeFile(path.join(directory, "package.json"), '{"type":"module"}');
    execFileSync(process.execPath, [path.join(root, "node_modules/typescript/bin/tsc"), "--noEmit", "--strict", "--module", "NodeNext", "--moduleResolution", "NodeNext", ... (await readdir(directory)).filter(file => file.endsWith(".d.ts")).map(file => path.join(directory, file))], { cwd: directory, stdio: "pipe" });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("each manifest module has an exact runtime reference and architecture owner", async () => {
  const manifest = JSON.parse(await read("package.json"));
  const reference = await read("docs/reference/runtime.md");
  const architecture = await read("agent_docs/SECOND_ARCHITECTURE.md");
  for (const [key, entry] of Object.entries(manifest.exports)) {
    const name = key === "." ? "ggaction" : `ggaction/${key.slice(2)}`;
    assert.ok(reference.includes(`#### \`${name}\``), name);
    assert.ok(architecture.includes(entry.default.slice(2)), name);
    assert.ok(architecture.includes(entry.types.slice(2)), name);
  }
});

test("compatibility guidance follows the CI Node and browser matrix", async () => {
  const ci = await read(".github/workflows/ci.yml");
  const rendering = await read("docs/api/rendering.md");
  const compatibility = await read("docs/compatibility.md");
  const nodeVersions = ci.match(/node(?:-version)?: \[([^\]]+)\]/)?.[1].match(/\d+/g);
  assert.ok(nodeVersions?.length);
  for (const version of nodeVersions) assert.ok(rendering.includes(version));
  for (const browser of ci.match(/browser: \[([^\]]+)\]/)[1].split(/,\s*/)) {
    assert.ok(rendering.toLowerCase().includes(browser));
    assert.ok(compatibility.toLowerCase().includes(browser));
  }
  for (const key of Object.keys(JSON.parse(await read("package.json")).exports)) {
    const name = key === "." ? "ggaction" : `ggaction/${key.slice(2)}`;
    assert.ok(compatibility.includes(`| \`${name}\``), name);
  }
});

test("page editing links resolve to maintained sources including generated workflow owners", async () => {
  const metadata = JSON.parse(await read("docs/_data/page_metadata.json"));
  for (const page of Object.values(metadata)) {
    assert.ok((await read(page.source)).length);
    assert.ok((await read(page.editSource)).length);
  }
  assert.equal(metadata["/recipes/repair-missing-observations/"].editSource, "examples/repair-missing-observations/program.js");
  assert.equal(metadata["/reference/runtime/"].editSource, "scripts/generate-doc-signatures.js");
});
