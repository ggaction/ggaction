import assert from "node:assert/strict";
import test from "node:test";

import { renderToSVG } from "ggaction/svg";

import {
  CHART_KINDS, MARK, REQUESTS, pickRequests, requestsFor, runSession
} from "../support/appendOnly/requests.js";
import { assertParentUntouched } from "../support/program-state.js";

// Append-only editing: a chart is changed by appending one call that reads
// nothing from the program it extends and names no target. Whatever the
// earlier lines built, the call succeeds, every graphic is drawn inside the
// Canvas with no guide block over another (test/support/layoutBounds.js), the earlier program is untouched (its meaning, drawn output and
// settings), and no earlier decision is lost unless the new one replaces it.
// The requests include changing what a plot measures, turning it, redrawing it
// as another kind and splitting it into series (editPlot and switchMark).
// The generated property test (append-only-properties.test.js) covers the same
// contract across a wider corpus with a model of the expected chart.

const SESSIONS_PER_KIND = 6;
const REQUESTS_PER_SESSION = 9;

// Failures the library still has, each with the shortest session that shows
// it. A session that fails this way is skipped; the last test fails once the
// repro passes, so the entry is removed with the fix.
const KNOWN_FAILURES = Object.freeze([
  {
    finding: "switchMark from a bar drops a constant opacity",
    kind: "bar", lost: "opacity", repro: ["opacity", "redraw"]
  },
  {
    finding: "fitCanvas cuts the top point of a dot plot (drawn at y -3)",
    kind: "dot", layout: "outside-canvas", steps: ["fit"], repro: ["fit"]
  },
  {
    finding: "fitCanvas cuts the top head of a lollipop plot (drawn at y -3)",
    kind: "lollipop", layout: "outside-canvas", steps: ["fit"], repro: ["fit"]
  },
  {
    finding: "after fitCanvas, box plot mark labels extend past the right edge of the Canvas",
    kind: "box", layout: "outside-canvas", steps: ["fit", "labels"], repro: ["labels", "fit"]
  }
]);

// A decision lost (`lost`), or a layout failure (`layout`) at one of `steps`.
const known = (kind, result) => KNOWN_FAILURES.find(entry => entry.kind === kind && (entry.lost !== undefined
  ? entry.lost === result.lost : entry.layout === result.layout && entry.steps.includes(result.step)));
const describe = result => `${[...(result.after ?? []), result.step].filter(Boolean).join(" > ")}: ${result.reason}`;

test("every kind draws on the default Canvas before any edit", () => {
  for (const [kind, build] of Object.entries(CHART_KINDS)) {
    const program = build();
    assert.ok(renderToSVG(program).startsWith("<svg"), kind);
    assert.ok(program.semanticSpec.layers.some(layer => layer.id === MARK), kind);
  }
});

test("each request alone applies to every kind that lists it", () => {
  for (const kind of Object.keys(CHART_KINDS)) {
    for (const request of requestsFor(kind)) {
      const result = runSession(kind, [request], renderToSVG);
      if (!result.ok && known(kind, result)) continue;
      assert.equal(result.ok, true, `${kind}/${request.name}: ${describe(result)}`);
    }
  }
});

for (const kind of Object.keys(CHART_KINDS)) {
  test(`${kind}: appended requests compose in any order`, () => {
    for (let seed = 1; seed <= SESSIONS_PER_KIND; seed += 1) {
      const requests = pickRequests(kind, seed, REQUESTS_PER_SESSION);
      const result = runSession(kind, requests, renderToSVG);
      if (!result.ok && known(kind, result)) continue;
      assert.equal(result.ok, true, `${kind} seed ${seed}: ${describe(result)}`);
    }
  });
}

test("sessions are reproducible from their seed", () => {
  const names = seed => pickRequests("bar", seed, REQUESTS_PER_SESSION).map(request => request.name);
  assert.deepEqual(names(3), names(3));
  assert.notDeepEqual(names(3), names(4));
  assert.ok(REQUESTS.every(request => typeof request.run === "function" && typeof request.holds === "function"));
  // No request names its target: the same line applies to whatever was built.
  assert.ok(REQUESTS.every(request => !/\btarget\s*:/.test(request.run.toString())), "a request names a target");
  for (const name of ["remeasure", "turn", "redraw", "series"]) {
    assert.ok(REQUESTS.some(request => request.name === name), name);
  }
});

test("an untargeted request edits the chart's own mark, not what was added to explain it", () => {
  const decorated = CHART_KINDS.bar()
    .createMarkLabels({ id: "labels" })
    .createReferenceLine({ id: "goal", y: 180 })
    .createAnnotation({ id: "note", text: "Custom note", space: "screen", x: 200, y: 40 });
  const fills = program => program.graphicSpec.objects[MARK].items.map(item => item.properties.fill);

  const recolored = assertParentUntouched(decorated, program => program.encodeColor({ value: "#c2410c" }));
  assert.deepEqual([...new Set(fills(recolored))], ["#c2410c"]);
  assert.equal(recolored.markConfigs.note.fill, decorated.markConfigs.note.fill);
  assert.equal(recolored.markConfigs.labels.fill, decorated.markConfigs.labels.fill);

  // A mark is still styled right after it is created: only text marks take a font size.
  const styled = decorated.editTextMark({ fontSize: 20 });
  assert.equal(styled.markConfigs.note.fontSize, 20);
  assert.notEqual(styled.markConfigs.labels.fontSize, 20);

  // Naming the target always wins.
  const labels = decorated.encodeColor({ target: "labels", value: "#111827" });
  assert.deepEqual([...new Set(fills(labels))], [...new Set(fills(decorated))]);
});

test("every known failure still fails as recorded", () => {
  for (const entry of KNOWN_FAILURES) {
    const requests = entry.repro.map(name => REQUESTS.find(request => request.name === name));
    const result = runSession(entry.kind, requests, renderToSVG);
    assert.equal(result.ok === false && known(entry.kind, result) === entry, true,
      `fixed: remove the known failure "${entry.finding}" (${entry.kind}: ${entry.repro.join(" > ")})`);
  }
});
