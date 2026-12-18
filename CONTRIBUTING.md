# Contributing to ggaction

Thank you for helping improve ggaction. Small, focused contributions are the
easiest to review and the most likely to land quickly.

## Before you start

- Search the existing issues before opening a new one.
- For a bug, include a minimal program, the expected result, the actual result,
  your Node.js version, and whether the problem affects Browser Canvas, SVG,
  Node PNG, vector PDF, or more than one output.
- Open an issue before making a material change to the public API, persisted
  program state, package boundaries, or core architecture. These changes need an
  agreed direction before implementation.
- Keep each contribution to one coherent conceptual change.

## Development setup

ggaction is ESM-only and requires Node.js 20 or later. Documentation work also
uses the Ruby version pinned in `.ruby-version` and Chromium through Playwright.

```bash
npm ci
npm run test:quick
```

Add a selector to the quick checks, or run just the affected tests:

```bash
npm run test:quick -- chart:cars-histogram
npm test -- chart:cars-histogram
npm test -- capability:selection
npm test -- unit/actions/scales
```

Run `npm test` for the complete normal suite before integration. Rendering
and browser-facing changes may also need:

```bash
npx playwright install chromium
npm run test:browser
npm run test:render
```

For a quick content check while editing documentation, run:

```bash
npm run test:docs
```

Before opening a pull request with documentation changes, run the complete
generated-content, site-build, link, and browser check:

```bash
bundle install
npx playwright install chromium
npm run docs:verify
```

See `docs/README.md` for documentation runtime setup and `test/README.md` for
selector, rendering, and artifact details.

## Runtime performance checks

Run `npm run benchmark:runtime -- --output=.artifacts/benchmarks/before.json`
before a performance-sensitive change. Afterward, run
`npm run benchmark:runtime -- --baseline=.artifacts/benchmarks/before.json`.
The suite records seven samples after warmup for trace growth, dataset previews,
themed data-only edits, and repeated SVG output. Compare on the same Node version
and CPU. A median increase above both 50% and 5 ms fails the comparison; inspect
raw samples and repeat an isolated run to distinguish noise from a regression.
These measured workloads supplement correctness tests and package bundle budgets.

## Change expectations

- Preserve `ChartProgram` immutability and do not mutate caller-owned input.
- Keep chart terminology source-neutral.
- Keep source, tests, TypeScript declarations, current contracts, public docs,
  generated references, and examples synchronized when a user-facing behavior
  changes.
- Add or update tests that fail without the change and pass with it.
- Do not mix unrelated refactors into the same contribution.

## AI-assisted contributions

AI-assisted development is welcome. Contributors remain responsible for every submitted line and decision, regardless of
which tools helped produce it.

- Read and follow the repository instructions that apply to every changed file.
- Review and understand generated code before submitting it.
- Keep the contribution focused and run the same tests expected for manually authored changes.
- Never send credentials, private datasets, unpublished vulnerabilities, or other secrets to an external model.
- Mention substantial AI assistance in the pull request when it helps reviewers understand how the change was produced.
- Do not attach prompt transcripts unless they are directly necessary to explain a technical decision.

## Pull requests

In the description, explain:

1. the user-visible problem or capability;
2. the chosen behavior and any important tradeoffs;
3. the tests and documentation you updated; and
4. the commands you ran to verify the change.

If the change affects rendered output, include the relevant visual evidence and
state whether Browser Canvas, SVG, Node PNG, and vector PDF remain aligned.

By contributing, you help make chart authoring more inspectable, traceable, and
useful to everyone.

## Prepare a release

Record changes under `Unreleased` in `CHANGELOG.md` and commit the reviewed work.
Set `NEXT_VERSION` to the agreed next release version (at least the current package version).
Run `npm run release:prepare -- "$NEXT_VERSION" --dry-run` to preview version updates.
Omit `--dry-run` to update versions, promote notes, and generate the release
contract, documentation, and local notes. Review the Git diff. After committing
runtime changes, rerun the command to refresh source provenance; existing notes
and their date are preserved.

Preparation does not commit, push, tag, publish, or deploy. Integration and required
PR checks precede an annotated tag. The protected workflow verifies and publishes
one candidate from that tag. Generation failures leave an unfinished diff to review.
