import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";

// An axis component edit creates what is missing, also after the author
// removed the whole axis: the component is drawn for the scale its channel's
// marks are positioned by, whatever that scale is named.
const rows = Array.from({ length: 24 }, (_, index) => ({
  group: ["a", "b", "c"][index % 3], value: 3 + (index * 7) % 11
}));
const base = () => chart().createCanvas({ width: 480, height: 320 }).createData({ id: "raw", values: rows });
const KINDS = {
  bar: program => program.createBarPlot({ id: "m", x: "group", y: { field: "value", aggregate: "sum" } }),
  dot: program => program.createDotPlot({ id: "m", category: "group", value: "value", summary: "mean", orientation: "vertical" }),
  lollipop: program => program.createLollipopPlot({ id: "m", category: "group", value: "value", summary: "mean",
    orientation: "horizontal" }),
  box: program => program.createBoxPlot({ id: "m", x: { field: "group", fieldType: "nominal" }, y: { field: "value" } })
    .createAxes({}),
  beeswarm: program => program.createBeeswarmPlot({ id: "m", x: "group", y: "value" })
};
const EDITS = [
  ["Title", { text: "Shown" }, "Title"], ["Labels", { color: "#333333" }, "Labels"],
  ["Ticks", { color: "#333333" }, "Ticks"], ["Line", { color: "#333333" }, "Line"]
];

for (const [kind, make] of Object.entries(KINDS)) {
  for (const channel of ["x", "y"]) {
    const prefix = channel.toUpperCase();
    test(`${kind}: each ${channel}-axis component edit after remove${prefix}Axis draws only that component`, () => {
      const made = make(base());
      const scale = made.semanticSpec.guides.axis[channel].scale;
      const removed = made[`remove${prefix}Axis`]();
      for (const [part, args, graphic] of EDITS) {
        const edited = removed[`edit${prefix}Axis${part}`](args);
        assert.equal(edited.semanticSpec.guides.axis[channel].scale, scale);
        assert.deepEqual(["Line", "Ticks", "Labels", "Title"].filter(name =>
          edited.graphicSpec.objects[`${channel}Axis${name}`] !== undefined), [graphic]);
      }
      const whole = removed[`create${prefix}Axis`]({});
      assert.equal(whole.semanticSpec.guides.axis[channel].scale, scale);
    });
  }
}
