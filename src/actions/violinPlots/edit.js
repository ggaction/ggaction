import { validateUserId } from "../../core/identifiers.js";
import { resolveConfiguredOwner } from "../../selectors/layers.js";
import { isPlainObject } from "../../core/immutable.js";
import { plotKindEditor } from "../charts/plots.js";
import { plotRecord } from "../charts/plotRecord.js";

// editViolinPlot is editPlot under the violin plot's name: the plot is made
// again from its request with the stated options (`split: false` puts the
// split down, as a series word does on every kind), and everything authored on
// it since comes through the same way whichever editor names the change.
// Its own spellings: `density: { weight: false }` takes the weight away, and
// a colour that named the split follows the split to its new field.
export const editViolinPlot = /* @__PURE__ */ plotKindEditor({
  op: "editViolinPlot",
  description: "Revise one violin plot's data and statistical roles.",
  owner: (program, target) => resolveConfiguredOwner(program, target,
    { config: "violinPlot", operation: "editViolinPlot", kind: "violin", materialized: true }, validateUserId),
  restate: (program, changes, layer) => {
    const stated = { ...changes };
    if (isPlainObject(stated.density) && stated.density.weight === false) stated.density = { ...stated.density, weight: undefined };
    const fieldOf = value => typeof value === "string" ? value : isPlainObject(value) ? value.field : undefined;
    const color = plotRecord(program, layer.id)?.options.color;
    const split = fieldOf(stated.split);
    if (!Object.hasOwn(stated, "color") && split !== undefined && program.markConfigs[layer.id]?.violinPlot?.colorRole === "split" &&
        fieldOf(color) !== undefined && fieldOf(color) !== split) {
      stated.color = isPlainObject(color) ? { ...color, field: split } : split;
    }
    return stated;
  }
});
