import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { getErrorDetails } from "ggaction/diagnostics";
import { assertStateUnchanged } from "../../../support/program-state.js";

// A field bound to color, size, or shape describes the group key. Changing how
// the measure is aggregated keeps the group key, so the binding, its scale, and
// its legend must survive the owner being rebuilt, in either order of the two
// edits. Expected values are written out here; they are not read back from one
// of the two programs being compared.

const rows = [
  { country: "JP", region: "east", sales: 10 },
  { country: "JP", region: "east", sales: 30 },
  { country: "KR", region: "east", sales: 40 },
  { country: "KR", region: "east", sales: 50 },
  { country: "US", region: "west", sales: 70 }
];
const SUM = { JP: 40, KR: 90, US: 70 };
const MEAN = { JP: 20, KR: 45, US: 70 };
const EXPECTED = {
  color: { JP: "#4c78a8", KR: "#f58518", US: "#e45756" },
  size: { JP: 5.53, KR: 11.83, US: 15.8 },
  shape: { JP: "circle", KR: "square", US: "path" }
};

const base = (values = rows) => chart().createCanvas({ width: 640, height: 400 }).createData({ id: "raw", values });
const options = { id: "main", category: "country", value: "sales", summary: "sum", orientation: "vertical" };
const plots = {
  dot: values => base(values).createDotPlot(options),
  lollipop: values => base(values).createLollipopPlot(options),
  switched: values => base(values)
    .createBarPlot({ id: "main", x: "country", y: { field: "sales", aggregate: "sum" } })
    .switchCategoryMark({ target: "main", to: "point" })
};
const bind = {
  color: program => program.encodeColor({ target: "main", field: "country" }),
  size: program => program.encodeSize({ target: "main", field: "country", fieldType: "nominal" }),
  shape: program => program.encodeShape({ target: "main", field: "country", fieldType: "nominal" })
};
const mean = program => program.editEndpointPlot({ target: "main", summary: "mean" });

const layer = (program, id = "main") => program.semanticSpec.layers.find(candidate => candidate.id === id);
const countryOf = item => Object.keys(SUM).find(country => JSON.stringify(item.identity).includes(`\\"${country}\\`));

function width(properties) {
  if (properties.radius !== undefined) return properties.radius * 2;
  if (properties.width !== undefined) return properties.width;
  const xs = properties.commands.filter(command => command.x !== undefined).map(command => command.x);
  return Math.max(...xs) - Math.min(...xs);
}

const read = {
  color: properties => properties.fill,
  size: properties => Math.round(width(properties) * 100) / 100,
  shape: properties => properties.radius !== undefined ? "circle" : properties.width !== undefined ? "square" : "path"
};

function shown(program, channel) {
  return Object.fromEntries(program.graphicSpec.objects.main.items
    .map(item => [countryOf(item), read[channel](item.properties)]));
}

function measured(program) {
  const data = program.semanticSpec.datasets.find(dataset => dataset.id === layer(program).data);
  const field = layer(program).encoding.y.field;
  return Object.fromEntries(data.values.map(row => [row.country, row[field]]));
}

function assertBound(program, channel, totals, label) {
  const encoding = layer(program).encoding[channel];
  assert.equal(encoding?.field, "country", `${label}: ${channel} field`);
  assert.equal(encoding?.fieldType, "nominal", `${label}: ${channel} field type`);
  assert.deepEqual(shown(program, channel), EXPECTED[channel], `${label}: ${channel} per country`);
  assert.deepEqual(measured(program), totals, `${label}: aggregated sales`);
}

for (const [kind, create] of Object.entries(plots)) {
  for (const channel of Object.keys(bind)) {
    test(`${kind}: ${channel} by country survives a changed aggregate, in either order`, () => {
      const plot = create(rows);
      const untouched = JSON.stringify(plot.semanticSpec);
      const first = bind[channel](plot);
      const candidate = JSON.stringify(first.semanticSpec);
      const bindThenMean = mean(first);
      const meanThenBind = bind[channel](mean(plot));

      assertBound(first, channel, SUM, "bound");
      assertBound(bindThenMean, channel, MEAN, "bound, then mean");
      assertBound(meanThenBind, channel, MEAN, "mean, then bound");
      assert.deepEqual(layer(bindThenMean).encoding, layer(meanThenBind).encoding);
      // The chart both candidates grew from, and the sibling candidate, are untouched.
      assertStateUnchanged(plot.semanticSpec, untouched);
      assertStateUnchanged(first.semanticSpec, candidate);
    });
  }
}

test("an authored palette and its legend follow the regrouped data", () => {
  const palette = ["#111111", "#222222", "#333333"];
  const authored = plots.dot(rows)
    .encodeColor({ target: "main", field: "country", scale: { range: palette } })
    .createLegend({ position: "bottom" });
  const revised = mean(authored);
  const expected = { JP: "#111111", KR: "#222222", US: "#333333" };
  assert.deepEqual(shown(authored, "color"), expected);
  assert.deepEqual(shown(revised, "color"), expected);
  assert.deepEqual(measured(revised), MEAN);
  assert.deepEqual(revised.semanticSpec.scales.find(scale => scale.id === "color").range, palette);
  assert.equal(revised.guideConfigs.legend.color.position, "bottom");
  assert.equal(revised.guideConfigs.legend.color.target, "main");
  const labels = program => Object.entries(program.graphicSpec.objects)
    .filter(([id]) => /legend/i.test(id))
    .flatMap(([, object]) => (object.items ?? []).map(item => item.properties?.text))
    .filter(text => Object.hasOwn(SUM, text));
  assert.deepEqual(labels(revised), ["JP", "KR", "US"]);
  assert.deepEqual(labels(revised), labels(authored));
});

test("a filtered plot keeps each remaining country's color through a re-aggregation", () => {
  const filtered = bind.color(plots.dot(rows))
    .filterMarks({ target: "main", field: "country", op: "oneOf", values: ["KR", "US"] });
  const before = shown(filtered, "color");
  const revised = mean(filtered);
  assert.deepEqual(Object.keys(before).sort(), ["KR", "US"]);
  assert.deepEqual(shown(revised, "color"), before);
  assert.equal(new Set(Object.values(before)).size, 2);
  assert.deepEqual(measured(revised), { KR: 45, US: 70 });
  assert.equal(layer(revised).encoding.color.field, "country");
  // Releasing the filter brings every country back, each with a color of its own.
  const released = revised.removeMarkFilter({ target: "main" });
  assert.deepEqual(shown(released, "color"), EXPECTED.color);
  assert.deepEqual(measured(released), MEAN);
});

test("sum, mean, and sum again leaves the bindings where they started", () => {
  const first = bind.shape(bind.size(bind.color(plots.dot(rows))));
  const back = mean(first).editEndpointPlot({ target: "main", summary: "sum" });
  for (const channel of ["color", "size", "shape"]) {
    assert.equal(layer(back).encoding[channel].field, "country");
    assert.deepEqual(shown(back, channel), shown(first, channel), channel);
  }
  assert.deepEqual(shown(back, "color"), EXPECTED.color);
  assert.deepEqual(measured(back), SUM);
  assert.deepEqual(layer(back).encoding, layer(first).encoding);
});

test("the country a mark shows decides its color, not the row it came from", () => {
  const shuffled = [rows[4], rows[2], rows[0], rows[3], rows[1]];
  for (const [kind, create] of Object.entries(plots)) {
    const first = bind.color(create(shuffled));
    const before = shown(first, "color");
    assert.equal(new Set(Object.values(before)).size, 3, kind);
    assert.deepEqual(shown(mean(first), "color"), before, kind);
    assert.deepEqual(shown(bind.color(mean(create(shuffled))), "color"), before, kind);
    assert.deepEqual(measured(mean(first)), MEAN, kind);
  }
});

test("a later request about the same channel wins over the earlier binding", () => {
  const bound = bind.color(plots.dot(rows));
  const released = mean(bound.removeEncoding({ target: "main", channel: "color" }));
  assert.equal(layer(released).encoding.color, undefined);
  assert.equal(new Set(Object.values(shown(released, "color"))).size, 1);

  const constant = mean(bound.encodeColor({ target: "main", value: "#000000" }));
  assert.equal(layer(constant).encoding.color, undefined);
  assert.deepEqual(shown(constant, "color"), { JP: "#000000", KR: "#000000", US: "#000000" });

  const rebound = mean(bound.encodeColor({ target: "main", field: "country", scale: { range: ["#aa0000", "#00aa00", "#0000aa"] } }));
  assert.deepEqual(shown(rebound, "color"), { JP: "#aa0000", KR: "#00aa00", US: "#0000aa" });
});

test("a constant dash pattern on a stem keeps its pattern through the rebuild", () => {
  const dashed = plots.lollipop(rows).encodeStrokeDash({ target: "mainStem", value: [4, 2] });
  for (const edit of [{ summary: "mean" }, { orientation: "horizontal" }, { category: "country" }]) {
    const revised = dashed.editEndpointPlot({ target: "main", ...edit });
    assert.deepEqual(layer(revised, "mainStem").encoding.strokeDash, { datum: [4, 2] }, JSON.stringify(edit));
    assert.ok(revised.graphicSpec.objects.mainStem.items.every(item =>
      JSON.stringify(item.properties.strokeDash) === "[4,2]"), JSON.stringify(edit));
  }
});

test("a conditional color keeps its branches through the rebuild", () => {
  const isKorea = { version: 2, registry: "standard@1", root: {
    type: "binary", op: "eq", left: { type: "field", name: "country" }, right: { type: "literal", value: "KR" }
  } };
  const conditional = plots.dot(rows).encodeColor({
    target: "main",
    conditions: [{ when: isKorea, value: { value: "#ff0000" } }],
    otherwise: { value: "#999999" }
  });
  const expected = { JP: "#999999", KR: "#ff0000", US: "#999999" };
  assert.deepEqual(shown(conditional, "color"), expected);
  assert.deepEqual(shown(mean(conditional), "color"), expected);
  assert.deepEqual(layer(mean(conditional)).conditionals, layer(conditional).conditionals);
});

test("a binding whose field leaves the plot is reported with the call that resolves it", () => {
  const bound = bind.color(plots.dot(rows));
  let failure;
  try {
    bound.editEndpointPlot({ target: "main", category: "region" });
  } catch (error) {
    failure = error;
  }
  assert.match(failure.message, /cannot keep the color encoding of "main"/);
  assert.match(failure.message, /Field "country" is not in the data the revised plot draws/);
  assert.match(failure.message, /removeEncoding\(\{ target: "main", channel: "color" \}\)/);
  assert.deepEqual(
    (({ reason, use, target, channel }) => ({ reason, use, target, channel }))(getErrorDetails(failure)),
    { reason: "encoding-not-kept", use: "removeEncoding", target: "main", channel: "color" }
  );
  // Either named resolution lets the same edit through.
  const released = bound.removeEncoding({ target: "main", channel: "color" })
    .editEndpointPlot({ target: "main", category: "region" });
  assert.equal(layer(released).encoding.x.field, "region");
  const rebound = bound.encodeColor({ target: "main", value: "#444444" })
    .editEndpointPlot({ target: "main", category: "region" });
  assert.equal(layer(rebound).encoding.x.field, "region");
});

test("what the owner's own options encode follows the edit; what was appended stays", () => {
  const observations = Array.from({ length: 40 }, (_, index) => ({
    group: index % 2 ? "A" : "B", kind: `k${index % 4}`, value: ((index * 37) % 23) + (index % 2) * 5
  }));
  const ecdf = chart().createCanvas({ width: 640, height: 400 })
    .createData({ id: "observations", values: observations })
    .createECDFPlot({ id: "curve", field: "value", groupBy: "group", color: "group" });
  // The grouping and its color are the plot's own: the edit that drops them wins.
  const ungrouped = ecdf.editECDFPlot({ target: "curve", groupBy: false });
  assert.deepEqual(Object.keys(layer(ungrouped, "curve").encoding), ["x", "y"]);
  // A dash pattern appended by the author stays while its field does.
  const dashed = ecdf.encodeStrokeDash({ target: "curve", field: "group" });
  const reweighted = dashed.editECDFPlot({ target: "curve", field: "value" });
  assert.equal(layer(reweighted, "curve").encoding.strokeDash.field, "group");
  assert.equal(layer(reweighted, "curve").encoding.color.field, "group");
  // An own encoding the author released does not return with the next edit.
  const plain = ecdf.removeEncoding({ target: "curve", channel: "color" })
    .editECDFPlot({ target: "curve", field: "value" });
  assert.equal(layer(plain, "curve").encoding.color, undefined);
  assert.equal(layer(plain, "curve").encoding.group.field, "group");
  // Dropping the grouping takes the field the dash pattern reads: that is reported.
  assert.throws(() => dashed.editECDFPlot({ target: "curve", groupBy: false }),
    /cannot keep the strokeDash encoding of "curve".*removeEncoding\(\{ target: "curve", channel: "strokeDash" \}\)/s);
});

test("a category order belongs to the category, not to the scale id that positions it", () => {
  const bySum = { by: { field: "sales", aggregate: "sum" }, direction: "descending" };
  const sorted = plots.dot(rows).orderCategories(bySum);
  const domain = program => program.resolvedScales[layer(program).encoding.x.scale].domain;
  assert.deepEqual(domain(sorted), ["KR", "US", "JP"]);

  const rescaled = sorted.editEndpointPlot({ category: { field: "country", scale: { id: "countryNew" } } });
  assert.equal(layer(rescaled).encoding.x.scale, "countryNew");
  assert.deepEqual(layer(rescaled).encoding.x.categoryOrder, bySum);
  assert.deepEqual(domain(rescaled), ["KR", "US", "JP"]);

  // Another category under another scale id is still this mark's one category axis.
  const regrouped = sorted.editEndpointPlot({ category: { field: "region", scale: { id: "regionScale" } } });
  assert.deepEqual(layer(regrouped).encoding.x.categoryOrder, bySum);
  assert.deepEqual(domain(regrouped), ["east", "west"]);

  // Turning the plot keeps the order on the axis that shows the category now.
  const turned = rescaled.editEndpointPlot({ orientation: "horizontal" });
  assert.deepEqual(layer(turned).encoding.y.categoryOrder, bySum);
  assert.deepEqual(turned.resolvedScales[layer(turned).encoding.y.scale].domain, ["KR", "US", "JP"]);

  // Releasing the order is the author's call and stays released.
  const released = sorted.removeCategoryOrder({ target: "main" })
    .editEndpointPlot({ category: { field: "country", scale: { id: "countryNew" } } });
  assert.equal(layer(released).encoding.x.categoryOrder, undefined);
  assert.deepEqual(domain(released), ["JP", "KR", "US"]);
});
