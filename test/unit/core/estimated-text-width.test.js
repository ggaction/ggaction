import assert from "node:assert/strict";
import test from "node:test";

import { measureTextWidth } from "../../../src/core/textMetrics.js";

// Without a measured profile, widths are estimated per character class. A
// Latin letter with marks is as wide as its letter, and Latin-1 and general
// punctuation are as wide as the ASCII marks they stand for: only other
// scripts take a full em.
const width = text => measureTextWidth(text, { fontSize: 10 });

test("accented Latin letters are estimated as their base letters", () => {
  assert.equal(width("Électricité régionale"), width("Electricite regionale"));
  assert.equal(width("Åland Øst"), width("Aland Ost"));
  assert.equal(width("łódź"), width("lodz"));
});

test("Latin-1 and general punctuation take the width of the ASCII marks they stand for", () => {
  assert.equal(width("‘a’"), width("'a'"));
  assert.ok(width("a–b") < width("a—b"));
  assert.ok(width("«") < width("中"));
  // Other scripts keep a full em.
  assert.equal(width("中"), 10);
});
