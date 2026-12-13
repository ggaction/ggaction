import assert from "node:assert/strict";
import test from "node:test";

import { renderToSVG } from "ggaction/svg";

import {
  CHART_KINDS, MARK, REQUESTS, pickRequests, requestsFor, runSession
} from "../support/appendOnly/requests.js";

// Append-only editing: a chart is changed by appending one call that reads
// nothing from the program it extends. Whatever the earlier lines built, the
// call succeeds, the chart still draws, the earlier program is untouched, and
// no earlier decision is lost unless the new one replaces it.

const SESSIONS_PER_KIND = 6;
const REQUESTS_PER_SESSION = 9;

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
      assert.equal(result.ok, true, `${kind}/${request.name}: ${result.reason}`);
    }
  }
});

for (const kind of Object.keys(CHART_KINDS)) {
  test(`${kind}: appended requests compose in any order`, () => {
    for (let seed = 1; seed <= SESSIONS_PER_KIND; seed += 1) {
      const requests = pickRequests(kind, seed, REQUESTS_PER_SESSION);
      const result = runSession(kind, requests, renderToSVG);
      assert.equal(result.ok, true,
        `${kind} seed ${seed}: ${[...(result.after ?? []), result.step].join(" > ")}: ${result.reason}`);
    }
  });
}

test("sessions are reproducible from their seed", () => {
  const names = seed => pickRequests("bar", seed, REQUESTS_PER_SESSION).map(request => request.name);
  assert.deepEqual(names(3), names(3));
  assert.notDeepEqual(names(3), names(4));
  assert.ok(REQUESTS.every(request => typeof request.run === "function" && typeof request.holds === "function"));
});

test("an untargeted request edits the chart's own mark, not what was added to explain it", () => {
  const decorated = CHART_KINDS.bar()
    .createMarkLabels({ id: "labels" })
    .createReferenceLine({ id: "target", y: 180 })
    .createAnnotation({ id: "note", text: "Custom note", space: "screen", x: 200, y: 40 });
  const fills = program => program.graphicSpec.objects[MARK].items.map(item => item.properties.fill);

  const recolored = decorated.encodeColor({ value: "#c2410c" });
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
