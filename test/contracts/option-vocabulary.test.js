import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import test from "node:test";

import { OPTION_VOCABULARY } from "../../src/core/optionAliases.js";

// One name, one value set and one reset word per option meaning. A word that
// neighbours another is answered from one table (src/core/optionAliases.js).
// This contract reads the generated option inventory: a table word no action
// takes is dead, and an action that takes both words of a pair takes them as
// two meanings, which is allowed only where the reason is written down here.

const root = new URL("../../", import.meta.url);
const cards = JSON.parse(readFileSync(new URL("knowledge/action-cards.json", root), "utf8")).cards;
const optionsOf = new Map(cards.map(card => [card.name, new Set((card.options ?? []).map(option => option.name))]));
const everyOption = new Set([...optionsOf.values()].flatMap(names => [...names]));

// Actions that take both words of a pair, each with what the two words mean there.
const TWO_MEANINGS = Object.freeze({
  "data/source": {
    reason: "an annotation's data is the rows it draws and its source names the plot it annotates; " +
      "a graph's data is its rows of edges and its source the field that names each edge's source node",
    actions: ["createAnnotation", "createGraphPlot", "createReferenceBand", "createReferenceLine", "createTextMark"]
  },
  "color/fill": {
    reason: "color encodes a field; fill is the fixed paint of the same mark",
    actions: ["createContourMark", "editContourMark", "highlightMarks"]
  },
  "color/stroke": {
    reason: "color encodes a field (or names the scale of a facet); stroke is the fixed outline",
    actions: ["createContourMark", "createRegressionBand", "createScatterPlot", "editContourMark",
      "editFacetScales", "editRegressionBand", "editRegressionLine", "highlightMarks"]
  },
  "text/title": {
    reason: "a legend block's text is its body; its title is the heading above it",
    actions: ["editLegendBlock"]
  },
  "order/direction": {
    reason: "a legend's order sorts its items; its direction is the way the items run",
    actions: ["createLegend", "editLegend"]
  },
  "order/values": {
    reason: "a legend's order sorts its items; values lists the items it shows",
    actions: ["createLegend", "editLegend", "editLegendBlock"]
  }
});

// id names what a create makes and target the owner it is made on. Elsewhere
// both words name the same resource, and saying both is refused as renamed.
const ID_AND_TARGET_ALIKE = Object.freeze([
  "bundleGraphEdges", "editColorScale", "editOpacityScale", "editRScale", "editScale", "editShapeScale",
  "editSizeScale", "editStrokeDashScale", "editStrokeWidthScale", "editThetaScale", "editXScale",
  "editYScale", "facet", "facetGrid", "filterData", "highlightMarks", "insertCompositionChild",
  "layoutFlow", "layoutGraph", "layoutHierarchy", "removeCoordinate", "removeData", "removeParameter",
  "removeScale", "repeatCharts", "reviseData", "selectMarks"
]);

const takingBoth = words => [...optionsOf].filter(([, names]) => words.every(word => names.has(word))).map(([name]) => name).sort();

test("every word of the table is a word some action takes", () => {
  const words = [
    ...OPTION_VOCABULARY.pairs.flatMap(pair => pair.words),
    ...Object.keys(OPTION_VOCABULARY.groups),
    ...Object.values(OPTION_VOCABULARY.groups).flat(),
    ...Object.keys(OPTION_VOCABULARY.values)
  ];
  assert.deepEqual(words.filter(word => !everyOption.has(word)), []);
});

test("an action that takes both words of a pair takes them as two meanings written down here", () => {
  for (const { words } of OPTION_VOCABULARY.pairs) {
    const key = words.join("/");
    const both = takingBoth(words);
    if (key === "id/target") {
      assert.deepEqual(both.filter(name => !name.startsWith("create")), [...ID_AND_TARGET_ALIKE].sort(), key);
      continue;
    }
    assert.deepEqual(both, [...(TWO_MEANINGS[key]?.actions ?? [])].sort(),
      `${key}: an action takes both words; say what each means there in TWO_MEANINGS, or take one`);
  }
  for (const key of Object.keys(TWO_MEANINGS)) {
    assert.ok(OPTION_VOCABULARY.pairs.some(pair => pair.words.join("/") === key), `${key} is not a pair of the table`);
  }
});

test("one reset marker: null is read as auto", () => {
  assert.deepEqual(OPTION_VOCABULARY.resetMarker, { written: null, readAs: "auto" });
});

test("a value set's neighbours are disjoint, so a value reads as one value only", () => {
  for (const [word, groups] of Object.entries(OPTION_VOCABULARY.values)) {
    const seen = groups.flat();
    assert.equal(new Set(seen).size, seen.length, word);
  }
});

function* sources(directory) {
  for (const name of readdirSync(directory)) {
    const path = new URL(name, directory);
    if (statSync(path).isDirectory()) yield* sources(new URL(`${name}/`, directory));
    else if (name.endsWith(".js") && name !== "inspectionDescriptors.js") yield [path, readFileSync(path, "utf8")];
  }
}

test("every refusal of an unknown option word is typed", () => {
  const untyped = [];
  for (const [path, text] of sources(new URL("src/", root))) {
    for (const match of text.matchAll(/throw new (?:Type)?Error\(`Unknown [^`]*(?:property|option|key) "\$\{[^}]+\}"/g)) {
      untyped.push(`${path.pathname.split("/src/")[1]}: ${match[0]}`);
    }
  }
  // Two refusals name a value, not a word: a coordinate aspect and a selector's graphic property.
  assert.deepEqual(untyped.filter(line => !/coordinate aspect|selector graphic property/.test(line)), []);
});
