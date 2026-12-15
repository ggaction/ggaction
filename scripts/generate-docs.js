// One entry for every generated documentation artifact, run in one process in
// dependency order: `node scripts/generate-docs.js` writes them, and
// `node scripts/generate-docs.js --check` reports every stale one in one pass.
// Chart images (`docs:images`) and the LLM bundle (`docs:llms`) have no check
// mode of their own; their freshness is tested by test/docs.
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import path from "node:path";

const check = process.argv.includes("--check");
const step = (name, file, run) => ({ name, file, run });
const STEPS = [
  // The relationship generator runs when it is loaded and reads --check itself.
  step("contracts:relations", "./generate-action-relationships.js", () => {}),
  step("docs:reference", "./generate-doc-action-reference.js", m => m.generateDocActionReference({ check })),
  step("contracts:cards", "./generate-action-cards.js", m => m.generateActionCards({ check })),
  step("inspection:descriptors", "./generate-inspection-descriptors.js", m => m.generateInspectionDescriptors({ check })),
  step("docs:provenance", "./doc-provenance.js", m => m.generateDocProvenance({ check })),
  step("docs:workflows", "./generate-doc-workflows.js", async m => {
    await m.generateDocWorkflows({ check });
    await (await import("./generate-doc-showcase.js")).generateDocShowcase({ check });
  }),
  step("examples:index", "./generate-examples-readme.js", m => m.generateExamplesReadme({ check })),
  step("docs:capabilities", "./generate-doc-capabilities.js", m => m.generateDocCapabilities({ check })),
  step("docs:picker", "./generate-doc-chart-picker.js", m => m.generateDocChartPicker({ check })),
  step("docs:scale-editors", "./generate-doc-scale-editors.js", m => m.generateDocScaleEditors({ check })),
  step("docs:actions", "./generate-doc-action-metadata.js", m => m.generateDocActionMetadata({ check })),
  step("docs:signatures", "./generate-doc-signatures.js", m => m.updateSignatureSection({ check })),
  step("docs:snippets", "./generate-doc-snippet-contracts.js", m => m.generateDocSnippetContracts({ check })),
  step("docs:metadata", "./generate-doc-page-metadata.js", m => m.generateDocPageMetadata({ check })),
  step("docs:search", "./generate-doc-search-index.js", m => m.generateDocSearchIndex({ check })),
  step("docs:images", "./generate-doc-images.js", m => check ? undefined : m.generateDocImages()),
  step("docs:machine", "./generate-doc-machine-artifacts.js", m => m.generateDocMachineArtifacts({ check })),
  step("docs:llms", "./generate-llm-docs.js", m => check ? undefined : m.generateFullLlmDocumentation())
];

/** The generation steps in the order they run. */
export const DOC_GENERATION_STEPS = Object.freeze(STEPS.map(({ name }) => name));

export async function generateDocs() {
  const stale = [];
  for (const { name, file, run } of STEPS) {
    const started = performance.now();
    try {
      await run(await import(file));
    } catch (error) {
      if (!check) throw error;
      stale.push(`${name}: ${error.message}`);
    }
    process.stdout.write(`${check ? "checked" : "generated"} ${name} (${Math.round(performance.now() - started)} ms)\n`);
  }
  if (stale.length) throw new Error(`Stale generated documentation:\n${stale.join("\n")}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  await generateDocs();
}
