import assert from "node:assert/strict";
import test from "node:test";
import { chart, hconcat, vconcat } from "../../../../src/index.js";
import { getErrorDetails } from "../../../../src/core/diagnostics.js";
import { serializeProgram } from "../../../../src/persistence.js";
import { assertTitleHeld, canvasOf, titleLines } from "../../../support/composed-title-fit.js";

// A title on a composed chart is never refused because it does not fit: it
// wraps to the room the composition has, and the Canvas grows to hold what
// its author asked to be wider, moved along, or moved toward the edge.

const values = [{ group: "A", row: "R", x: 1, y: 2 }, { group: "B", row: "S", x: 3, y: 4 }];
const unit = layout => chart().createCanvas({ width: 400, height: 300, margin: 100, ...(layout ? { layout } : {}) })
  .createData({ values }).createScatterPlot({ x: "x", y: "y", guides: false });
const LONG = "A long composed title that runs on well past the width of the small charts under it, with more words";
const TEXTS = { text: LONG, subtitle: LONG };

const COMPOSITIONS = {
  "wrapped facet": layout => unit(layout).facet({ field: "group" }),
  "one-column facet": layout => unit(layout).facet({ field: "group", columns: 1 }),
  "facet grid": layout => unit(layout).facetGrid({ rows: { field: "row" }, columns: { field: "group" } }),
  hconcat: layout => hconcat({ programs: [{ id: "a", program: unit(layout) }, { id: "b", program: unit(layout) }] }),
  vconcat: layout => vconcat({ programs: [{ id: "a", program: unit(layout) }, { id: "b", program: unit(layout) }] }),
  "facet inside a vconcat": layout => vconcat({ programs: [
    { id: "a", program: unit(layout).facet({ field: "group" }) }, { id: "b", program: unit(layout) }] })
};
const REQUESTS = {
  "no width": {},
  "a width wider than the composition": { maxWidth: 3000 },
  "a wrap width wider than the composition": { maxWidth: 1500, wrap: "word" },
  "a narrow width": { maxWidth: 60 },
  "an offset toward the edge": { offset: -40 },
  "an offset away from the edge": { offset: 60 },
  "an offset along, forward": { alongOffset: 700 },
  "an offset along, backward": { alongOffset: -700 },
  "width, offset and offset along together": { maxWidth: 3000, alongOffset: -250, offset: -20 }
};
const POSITIONS = ["top", "bottom", "left", "right"], ALIGNS = ["left", "center", "right"];

function failure(run) {
  try { run(); } catch (error) { return { error, details: getErrorDetails(error) }; }
  return undefined;
}

for (const [kind, compose] of Object.entries(COMPOSITIONS)) {
  test(`a title on a ${kind} ends up inside the Canvas at every position, alignment and request`, () => {
    const base = compose(), saved = serializeProgram(base);
    for (const position of POSITIONS) for (const align of ALIGNS) for (const [name, request] of Object.entries(REQUESTS)) {
      const titled = base.createTitle({ ...TEXTS, position, align, ...request });
      assertTitleHeld(titled, TEXTS, `${position}/${align}/${name}:`);
      assert.deepEqual(titled.removeTitle().graphicSpec, base.graphicSpec, `${position}/${align}/${name}: the Canvas returns without the title`);
    }
    assert.equal(serializeProgram(base), saved);
  });
}

test("a title with no width wraps to the composition and one given a width keeps it while the Canvas grows", () => {
  for (const compose of [COMPOSITIONS["wrapped facet"], COMPOSITIONS.hconcat]) {
    const base = compose();
    const wrapped = base.createTitle({ text: LONG });
    assert.ok(titleLines(wrapped).length > 1);
    assert.equal(canvasOf(wrapped).width, canvasOf(base).width, "wrapping keeps the width");
    const wide = base.createTitle({ text: LONG, maxWidth: 3000 });
    assert.deepEqual(titleLines(wide), [LONG]);
    assert.ok(canvasOf(wide).width > canvasOf(base).width);
    assert.equal(canvasOf(wide).height, canvasOf(base.createTitle({ text: "Short" })).height, "only the side the title passes grows");
    // A width that fits changes nothing about the Canvas.
    assert.equal(canvasOf(base.createTitle({ text: "Short", maxWidth: 3000 })).width, canvasOf(base).width);
  }
});

test("a title is not wrapped narrower than a chart's own title: the Canvas grows by the rest", () => {
  const base = COMPOSITIONS["wrapped facet"]();
  const pushed = base.createTitle({ text: LONG, alongOffset: 5000 });
  assertTitleHeld(pushed, { text: LONG });
  assert.ok(titleLines(pushed).every(line => line.length > 1), "no line is a single character");
  assert.ok(canvasOf(pushed).width > 5000);
});

test("growth for a title does not depend on the order of the requests that led to it", () => {
  const request = { ...TEXTS, align: "center", maxWidth: 2000, alongOffset: 40 };
  for (const compose of [COMPOSITIONS["wrapped facet"], COMPOSITIONS["facet grid"], COMPOSITIONS.hconcat]) {
    const base = compose(), direct = base.createTitle(request);
    const edited = base.createTitle({ text: "Short" }).editTitle(request);
    const again = direct.removeTitle().createTitle(request);
    const stepwise = base.createTitle({ ...TEXTS, maxWidth: 2000 }).editTitle({ align: "center" }).editTitle({ alongOffset: 40 });
    for (const other of [edited, again, stepwise]) {
      assert.deepEqual(canvasOf(other), canvasOf(direct));
      assert.deepEqual(other.graphicSpec, direct.graphicSpec);
    }
  }
  // A title the unit had before it was faceted is the same request.
  const source = unit();
  assert.deepEqual(source.createTitle(request).facet({ field: "group" }).graphicSpec,
    source.facet({ field: "group" }).createTitle(request).graphicSpec);
});

test("an exact layout refuses a title painted past the Canvas, typed, with a call that works", () => {
  for (const [kind, compose] of Object.entries(COMPOSITIONS)) {
    const base = compose("strict"), saved = serializeProgram(base);
    const request = { ...TEXTS, maxWidth: 3000 };
    const refused = failure(() => base.createTitle(request));
    assert.ok(refused, `${kind}: refused`);
    assert.match(refused.error.message, /^Composition title places text outside the Canvas\. /);
    assert.match(refused.error.message, /editCanvas\(\{ layout: "auto" \}\)/);
    assert.equal(refused.details.reason, "canvas-overflow");
    assert.equal(refused.details.use, "editCanvas");
    assert.ok(refused.details.canvasOverflow.right > 0 && refused.details.canvasOverflow.left === 0);
    assert.equal(serializeProgram(base), saved, `${kind}: the refusal is atomic`);
    assertTitleHeld(base.editCanvas({ layout: "auto" }).createTitle(request), TEXTS, `${kind} after editCanvas:`);
    // What an exact layout accepted before, it still accepts as written.
    assert.deepEqual(titleLines(base.createTitle({ text: "Short" })), ["Short"]);
    assert.ok(titleLines(base.createTitle({ text: LONG })).length > 1);
  }
});

test("an offset that moves a title past the Canvas edge keeps it at the edge, and an exact layout names the offset", () => {
  for (const [kind, compose] of Object.entries(COMPOSITIONS)) {
    const base = compose();
    for (const position of POSITIONS) {
      const kept = base.createTitle({ text: "Short", position, offset: -40 });
      assertTitleHeld(kept, { text: "Short" }, `${kind}/${position}:`);
      assert.deepEqual(kept.graphicSpec, base.createTitle({ text: "Short", position, offset: -8 }).graphicSpec,
        `${kind}/${position}: the title stands at the edge`);
      assert.equal(kept.titleConfig.offset, -40, "the offset its author gave is kept");
    }
    const strict = compose("strict");
    const refused = failure(() => strict.createTitle({ text: "Short", offset: -40 }));
    assert.ok(refused, `${kind}: refused`);
    assert.match(refused.error.message, /^Composition title offset places text outside the Canvas\. .*editTitle\(\{ offset: -8 \}\)/);
    assert.deepEqual({ code: refused.details.code, reason: refused.details.reason, optionPath: refused.details.optionPath, use: refused.details.use },
      { code: "invalid-value", reason: "canvas-overflow", optionPath: "offset", use: "editTitle" });
    assert.equal(refused.details.canvasOverflow.top, 32);
    assertTitleHeld(strict.editTitle({ text: "Short", offset: -8 }), { text: "Short" }, `${kind} editTitle:`);
  }
});
