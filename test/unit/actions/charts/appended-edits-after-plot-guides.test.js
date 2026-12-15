import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "../../../../src/index.js";
import { assertParentUntouched } from "../../../support/program-state.js";

// A plot made with guide options keeps meeting the guides it left: another
// mark reads the same x scale, the author edits the axis, and a later
// editPlot rebuilds the plot. The axis edit stays and nothing is refused.
// A second plot that restates what the guide already resolves to agrees.

const rows = Array.from({ length: 24 }, (_, index) => ({
  id: index, region: ["north", "south", "west"][index % 3], v: (index * 7) % 19 + 1, w: (index * 5) % 13 + 2
}));
const start = () => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "d", values: rows, keyField: "id" });

const PLOTS = Object.freeze([
  { action: "createBoxPlot", options: { x: "region", y: "v" }, edit: { y: "w" } },
  { action: "createBarPlot", options: { x: "region", y: { field: "v", aggregate: "mean" } }, edit: { y: { field: "w", aggregate: "mean" } } }
]);

const GUIDES = Object.freeze({
  title: { axes: { x: { title: { text: "Region" } } } },
  "colorMap auto": { axes: { x: { ticksAndLabels: { labels: { colorMap: "auto" } } } } },
  "labelMap auto": { axes: { x: { ticksAndLabels: { labels: { labelMap: "auto" } } } } },
  "rotation with a unit": { axes: { x: { ticksAndLabels: { labels: { rotation: { value: 30, unit: "degrees" } } } } } }
});

const xTitle = program => program.graphicSpec.objects.xAxisTitle.properties.text;
const xLabels = program => program.graphicSpec.objects.xAxisLabels.items.map(item => item.properties);

for (const { action, options, edit } of PLOTS) {
  for (const [name, guides] of Object.entries(GUIDES)) {
    test(`${action} with guide options (${name}): an axis edit survives a shared scale and editPlot`, () => {
      const plotted = start()[action]({ id: "main", ...options, guides });
      // Another mark reads the same x scale, so the guide stands without the plot.
      const shared = assertParentUntouched(plotted, () => plotted.createStripPlot({ id: "other", x: "region", y: "v" }));
      const authored = shared.editXAxis({ title: { text: "Mine" }, ticksAndLabels: { labels: { color: "#7c3aed" } } });
      const rotation = xLabels(plotted)[0].rotation;
      for (const change of [edit, { color: "region" }]) {
        const rebuilt = assertParentUntouched(authored, () => authored.editPlot({ target: "main", ...change }));
        assert.equal(xTitle(rebuilt), "Mine", JSON.stringify(change));
        assert.ok(xLabels(rebuilt).every(label => label.fill === "#7c3aed"), JSON.stringify(change));
        assert.ok(xLabels(rebuilt).every(label => label.rotation === rotation), JSON.stringify(change));
      }
    });

    test(`a second ${action} restating the guide (${name}) agrees with it, and editPlot still keeps the axis edit`, () => {
      const plotted = start()[action]({ id: "main", ...options, guides });
      const second = plotted[action]({ id: "other", ...options, guides });
      assert.deepEqual(xLabels(second).map(label => [label.text, label.rotation]),
        xLabels(plotted).map(label => [label.text, label.rotation]));
      const authored = second.editXAxis({ title: { text: "Mine" } });
      assert.equal(xTitle(authored.editPlot({ target: "main", ...edit })), "Mine");
    });
  }
}

test("a 30-degree rotation stated with its unit is drawn as pi / 6", () => {
  const plotted = start().createBoxPlot({ id: "main", x: "region", y: "v", guides: GUIDES["rotation with a unit"] });
  assert.ok(xLabels(plotted).every(label => Math.abs(label.rotation - Math.PI / 6) < 1e-12));
});
