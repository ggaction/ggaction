# Test Guide

After `npm ci`, start a short development cycle with:

```sh
npm run test:quick
npm run test:quick -- unit/actions/scales
```

The first command checks immutable state, action traces, chart
creation and editing, rendering, animation, interaction and test scheduling.
The second adds the affected tests to that list. Selectors are combined and
each file runs once. For just the affected files, use `npm test -- <selector>`.

Run `npm test` before integration. It runs all unit, contract, chart, gate and
documentation source tests in the normal suite without downloading a browser.
Use `npx playwright install chromium` before the browser, pixel and installed
tutorial checks. Paired HTML documentation examples execute in the browser suite.

Normal-suite files that need more than `npm test` sets up are named in
`test/capabilities.json` and run with the suite that has it:
`browser-runtime` files (they launch Chromium themselves) run with
`npm run test:browser`, and `installed-package` files (they install the packed
package into consumers, up to 15 minutes) run with `npm run test:installed`.
Pull requests run every normal test under coverage on Node 22 across seven
shards. Node 20 and 24 run the quick checks on pull requests and the full
suite across four shards each on pushes to main. All three versions test the
packed package. The installed suite runs once on Node 22. The required
`test` check waits for every coverage shard, both browser example shards and
the pixel and offline scenario checks. The separate `coverage` check joins
all seven recordings and enforces the thresholds.

`test/normal-timings.json` holds scheduling estimates for slow files from
successful Ubuntu coverage runs. Update them from comparable runs after
large runtime changes. Unlisted files still run with the default weight.
The realistic suite has its own timings and seven independent shards.

`test/contracts/append-only-properties.test.js` runs 60 generated sequences
(seeds 1-60) in `npm test`. CI also runs 300 sequences whose seeds move on
every day (`GGACTION_APPEND_ONLY_SEED=daily`). Both runs also take every seed
in `FOUND_SEEDS` (`test/support/appendOnly/knownFailures.js`), the seeds on
which a run once found a failure, so it is checked by every later run. A
failure prints its seed and the command that reruns it; add its seed to
`FOUND_SEEDS`, and record it in `KNOWN_FAILURES` only if it is not fixed with
the change that found it.

Every file a test writes goes under a folder from
`test/support/test-output.js`: `testOutputPath()` gives each test process its
own temporary folder, and `repositoryOutputPath()` a new folder inside the
repository for pages a static server serves or modules that import
`ggaction`. A repository-governance contract rejects literal `.artifacts`
paths elsewhere under `test/`.

The default suite deliberately excludes network-backed realistic corpus sweeps.
Fetch the checksum-pinned TidyTuesday corpus once, then run those contracts
explicitly:

```sh
npm run datasets:sync
npm run test:realistic
```

CI and the release preflight cache the verified corpus by the corpus manifest
hash and fetch it on a cache miss. `npm run test:coverage` instruments the default
suite and does not require the corpus. Run both `npm run test:coverage` and
`npm run test:realistic`: source coverage and realistic corpus sweeps are separate
validation gates, and neither replaces the other.

Every suite launched through `scripts/run-tests.js` runs at most four test files
concurrently, independent of the host CPU count. The limit does not change the
discovered file list or order, coverage policy, or concurrency managed inside an
individual test module.

Use a selector after `--` while developing one capability:

```sh
npm test -- chart:cars-histogram
npm test -- capability:selection
npm test -- unit/actions/scales
```

Selectors match an exact chart directory, a named capability in
`test/capabilities.json`, an exact test file, or a directory prefix relative to
`test/`. Each capability entry declares either `file` or `prefix`; unknown
capabilities and accidental filename substrings never match. Every normal test
belongs to at least one named capability, so focused runs remain complete as the
suite grows. Realistic corpus sweeps, browser tests, and PNG regressions remain
explicit because they require external data or rendering resources:

```sh
npm run test:browser
npm run test:render
npm run test:render -- chart:cars-histogram
```

A focused render clears generated PNGs, renders only the selected chart or
capability, and deliberately skips the full gallery. Running `npm run
test:render` without selectors rebuilds and validates the complete gallery.

Browser tests share `test/support/browser.js` for navigation, readiness, and
console/page error capture. Public example-specific state probes belong in the
example registry so the shared browser suite can verify them without adding a
new Chromium lifecycle per chart.

`npm run test:gates` reports `No active gate tests.` and succeeds when every
approved visual slice has graduated into `test/charts/`.

Every JavaScript module under `test/` must be reachable from a discovered test,
render entry, browser entry, or an HTML module script. An active `test/gates/`
directory must include an executable contract test, a PNG render entry, and a
manifest or primitive program; approval graduates the complete slice together.

`test/oracles/identity.js` provides independent typed-key and explicit row-correspondence
reference calculations. Its labels are not production or persisted key encodings.
`test/fixtures/persistence/legacy-selection/` fixes schema 1/2/3 input snapshots with
producer provenance and byte hashes. The normal persistence suite verifies literal
selection membership, tagged cells, shared arrays, unchanged concrete output and
fresh-process edit/remove. Preserve these historical inputs when implementing a new
reader; do not regenerate them with the reader under test.

`test/support/program-state.js` owns assertions for named program resources and
atomic rejection. The atomic helper snapshots every own program state field,
including private non-enumerable state, and can also verify caller-owned option
objects through each case's `inputs` list. Prefer those helpers when a test needs
an existing dataset, layer, scale, coordinate, or graphic, or when several
invalid calls must prove that the input program remains unchanged.
`stateSnapshot`/`assertStateUnchanged` say "this value did not change" and
`assertRefusedUntouched` says "the refused call left it as it was";
`test/support/numeric-assertions.js` (`assertClose`, `within(tolerance)`) says
"these numbers are close". `test/contracts/test-assertion-style.test.js` rejects a
hand-taken `JSON.stringify` snapshot comparison, an inline `Math.abs` closeness
check and a local closeness helper.

Every public action must be witnessed by an effect the final chart keeps
(`test/support/kept-effects.js`, checked in generated-lifecycle-scenarios): a
call that a later call removes or overwrites, or that changes nothing, does not
cover its action. Every lifecycle factor value must draw a different final chart.

Visual manifests treat the `userFacing` factory as the canonical executable
program. Their displayed `callChain` is presentation metadata: the render harness
parses it without evaluation and requires its top-level actions to match the
factory trace exactly.

Approved representative charts may also declare a compact visual signature:
an ink-density range and logical ink bounds with either one small tolerance or
per-bound tolerances when platform font metrics affect only selected edges.
Signatures catch major layout regressions without committing platform-sensitive
full PNG snapshots; primitive and user-facing renders must still match
pixel-for-pixel on the same platform.

Artifact scope shape is owned by `test/support/artifact-schema.js`. Approved
artifacts live under `charts/<capability>/<chart>/<variant>/`, while active
review artifacts live under `review/<chart>/<variant>/`. Paths,
metadata validation, render manifests, and gallery generation consume that
registry so new capabilities do not add independent conditionals across the
test infrastructure. Run `npm run artifacts:clean` to remove generated output.

Reference datasets are registered lazily in `test/support/data.js`. Use
`fixtureRows(id)` for a shared frozen oracle and `loadDataset(id)` or the named
loaders when a test specifically needs caller-owned mutable rows.

Independent expected-value algorithms live in `test/oracles/`. Oracle modules
must not import from `src/`: they are a separate mathematical implementation
used to catch shared implementation mistakes rather than repeat production
helpers. Keep a few representative literal expectations in chart tests as
anchors for the oracle itself and for important public examples.

Full coverage output and runtime receipts are retained in `.artifacts/coverage/`,
including when critical thresholds fail.

Critical coverage is owned by `scripts/coverage-policy.js`. Family rules apply
minimum floors to every current and future file under high-risk boundaries;
explicit per-file overrides are reserved for modules that warrant stricter
thresholds. This prevents a newly split policy or renderer from escaping the
coverage contract.

Installed consumers use exact peer versions from `package-lock.json` by default.
Use `GGACTION_PEER_MODE=latest npm run test:package` (or `test:platform`) for a
separate latest-compatible peer check. Receipts record the resolved versions.
CI checks launched by `scripts/run-check.js` have a 90-minute deadline, preserve
timeout/cancellation identity, and terminate their child process tree.


The canonical suite runner also uses the process-tree deadline wrapper. Set
`GGACTION_CHECK_TIMEOUT_MS` to a positive millisecond value to shorten or extend a
local deadline; timeout exits with 124, interrupt with 130, and cancellation with
143. CI jobs have an additional 120-minute ceiling. Coverage writes the complete
Node report, per-file `metrics.json`, and a receipt with the commit, dirty paths,
and tracked-diff digest under `.artifacts/coverage/`. CI retains these on success
and failure for 14 days. The scheduled peer-compatibility workflow
(`.github/workflows/peer-compatibility.yml`, weekly and on demand) exercises the
latest compatible native peer; baseline qualification in CI remains
lockfile-pinned. The macOS and Windows platform jobs run on named images
(`macos-15`, `windows-2025`), moved on by a commit like any other pin.


Installed package qualification is owned by `scripts/consumers/`: Node public
contracts, MCP transport, declarations, and optional peer installation have
separate runners. Editable Node fixtures are grouped by contract owner and
registered in `fixtures/node/manifest.json`. Every case gets its own status,
duration, and original error in `.artifacts/consumers/node-cases.json`; independent
qualification phases continue after a failure and write `qualification.json`.
The package install is shared and its directory is always reclaimed. By default,
Node cases run in one process. The explicit module metadata `isolation: "case"`
runs each declared case in a fresh Node process using that same installation,
working directory, environment, and consumer Node arguments. Each child must
supply exactly one matching receipt and a consistent exit status; missing,
duplicate, or malformed receipts fail the case. The parent preserves manifest
order and continues after failures. Its existing deadline also applies to each
isolated case, with process-tree cleanup on timeout or cancellation. Isolation
resets process lifetime between these cases; it does not establish retained-state
or performance qualification.

Type contract tests use `test/support/typescript.js`, which preserves each
fixture's compiler options and negative assertions, invokes the compiler through
Node on every platform, applies a 60-second deadline, and records compiler
version, arguments, diagnostics, and status under `.artifacts/types/`.

`test/charts/baseline-evidence.json` lists every primitive baseline's transitive
production imports and independent oracle imports. Regenerate it with
`node scripts/baseline-evidence.js`. Equality with a primitive proves equivalent
construction and same-run output; it does not establish independence of shared
layout, scale, or shape calculations. In particular, mark-selection baselines
reuse production point-shape construction, and composition references reuse the
production layout resolver. Their selection/order and composition-equivalence
assertions are complemented by literal shape/geometry tests in the owning slices
and `test/unit/layout/composition-layout.test.js`.

Capture a committed repository baseline with
`node scripts/verification-baseline.js <output.json> [ref] [source-map.json]`.
The snapshot records the exact commit/tree, package and action inventory,
lockfile and verification-owner hashes, npm scripts and workflow commands.
An optional source map reports changed/missing files and relocated declarations;
it never resets files or silently updates the reference. Environment and current
working-tree state are separate observations, not proof that checks ran. This
inventory is independent of the primitive-equivalence report above.

`test/oracles/native-fixtures.js` validates bounded, finite JSON literal fixtures,
hashes sorted object keys, compares exact structure with explicit absolute and
relative numeric tolerances, and supplies a deterministic uint32 input seed.
Numeric, geometry, state, manual-frame-clock and asset references have separate
owners in `test/oracles/`. Their literal anchors live in
`test/fixtures/verification.json`; these are harness qualification examples, not
claims that future chart features are implemented. Oracle tests include wrong
answers and mutation/cancellation cases. A contract checks their transitive
imports stay independent from production code.

`run-check.js` receipts include the exact command, exit status, timestamps,
Node/platform, retained log SHA-256 and repository revision before and after
execution. The canonical test runner also records the discovered test files
actually passed to Node. Empty optional gate suites remain explicit no-ops;
they cannot supply discovery evidence for a completed capability.

Use `node scripts/verification-evidence.js <execution-plan.json> [completion.json ...]`
to validate delivery dependencies and completion evidence. Completion records
use `schemaVersion: 1`, `taskId`, `status: "complete"`, `implementationCommit`,
`commands`, `artifacts`, `consumerCells`, `gateEvidence`, and `openObligations`.
Each command has its argument array, `exitCode`, `receiptPath`/`receiptSha256`
and `logPath`/`logSha256`; each artifact has `path`/`sha256`, relative to the
repository root. Required check labels come from the execution plan, not from
the result record. Every result must identify the same clean implementation
commit, both before and after execution. A later metadata commit may reference
that exact verified commit; dirty or uncommitted implementation results do not
qualify. Missing, altered, stale, unexecuted or unresolved evidence fails closed.
File hashes establish integrity, not independent human approval of a Gate.

`corpus-mutation-relations.test.js` reports bounded input-size tiers and pathology
postconditions separately from real-source sampling. Its 32/512/4096-row point
cases are stress witnesses, not a scalability benchmark. Seed, original and
mutated rows, sample/source counts, category counts, missing/duplicate/negative/
constant-value dimensions, and explicit aggregate expectations are retained in
`.artifacts/corpus/`. Rename collisions and finite-number overflow fail before a
mutation can silently destroy evidence.

Realistic runs preload `scripts/test-file-metrics.js` in each isolated test
process. `.artifacts/timings/` records file elapsed time after preload, peak RSS,
exit status, exact Node/platform/architecture, and CI run identity. CI retains
these records for 30 days. Summarize downloaded runs with
`node scripts/summarize-test-timings.js <directory> ...`; medians and p95 values
use successful samples, report failures separately, and never pool different
environments. Keep the committed scheduling weights until repeated comparable
CI samples justify an update. Local measurements do not replace Ubuntu weights.

Documentation programs declare `environment`, `mode`, `rendering`, and result
bindings. A `renders-canvas` example must paint its own Canvas; the browser
consumer renders returned programs only for `authoring-only` examples. Node
execution accepts only the documented Canvas selectors and exact dataset URL.
Node and packed-browser receipts retain stable case IDs and exact code hashes.
`node scripts/doc-snippet-coverage.js` reports registration, current observed
passing execution, generated reference blocks, and contextual exceptions as
separate counts. Hash-pinned exceptions and generated blocks are not execution
evidence. README Quick start and immutable branches now have executable cases
and explicit three-mark expectations.


Offline scenario recipes each retain a differential raster witness: rendering a
chart must differ from the same concrete scene with its analytic marks hidden.
Axes, titles, and backgrounds alone cannot satisfy that test. Fully transparent
and off-canvas marks are negative controls. Large canvases use a bounded whole
chart raster; this representative witness supplements the exhaustive semantic
corpus, not a claim that every generated scenario is raster-tested. Packed
browser expectations are separate from the HTML fixture and reported as named
subtests so one wrong result does not hide the other contract results.
