import { annotateError, nothingStated } from "../../core/diagnostics.js";
import { createPartitionPlot, editPartitionPlot } from "./partition.js";
import { closedAction } from "../../core/action.js";
import { normalizeHierarchyPlot, validateHierarchyPlotDefinition } from "../../grammar/hierarchy/plot.js";
import { resolveHierarchyResource } from "../../selectors/hierarchy.js";
import { requireLayer, resolveEligibleLayer } from "../../selectors/layers.js";
import { resolveInputReference } from "../../selectors/resources.js";
import { assertMarkAvailable, resolveMarkId } from "../marks/shared.js";
import { resolveHierarchyPlot } from "../../materialization/hierarchy/plot.js";
import { resolveMarkGraphicPlacement } from "../../materialization/graphicHierarchy.js";
import { rematerializeHighlightBaseline } from "../marks/lifecycle.js";

function materializer(method, op) {
  return closedAction({ op, description: `Materialize stored ${method} plot geometry.` }, ["id"], function ({ id } = {}) {
    const layer = requireLayer(this, id), config = this.markConfigs[id]?.hierarchyPlot;
    if (layer.mark.type !== method || config === undefined) throw new TypeError(`Materialization requires a configured ${method} plot.`);
    const highlighted = rematerializeHighlightBaseline(this, { target: id, operation: op, resetProperty: "items", resetValue: [] });
    if (highlighted !== undefined) return highlighted;
    if (method !== "partition") validateHierarchyPlotDefinition(method, config, layer.hierarchyLabels);
    const resolved = resolveHierarchyPlot(this, layer, config);
    let next = this;
    if (!next.graphicSpec.objects[id]) next = next.createGraphics({ id, type: "collection", ...resolveMarkGraphicPlacement(next, { markType: method }) });
    next = next.editGraphics({ target: id, property: "items", value: resolved.graphics });
    if (config.clip || next.graphicSpec.objects[id].clip !== undefined) next = next.editGraphics({ target: id, property: "clip", value: config.clip ? resolved.frame : false });
    return next;
  });
}
export const materializePartitionPlot = /* @__PURE__ */ materializer("partition", "materializePartitionPlot");
export const materializeTreePlot = /* @__PURE__ */ materializer("tree", "materializeTreePlot");
export const materializeTreemapPlot = /* @__PURE__ */ materializer("treemap", "materializeTreemapPlot");

function facade(method, editing) {
  const name = method === "tree" ? "TreePlot" : "TreemapPlot", op = `${editing ? "edit" : "create"}${name}`;
  const styleOptions = ["origin", "clip", "labels", ...(method === "tree" ? ["nodes", "links"] : ["cells"])];
  // A tree or a treemap, like every other plot, is made from rows: category
  // (one field or the fields from outer to inner) and value make its hierarchy.
  const rowOptions = !editing ? ["data", "category", "value"] : [];
  return closedAction({ op, description: `${editing ? "Edit" : "Create"} a resource-backed ${method} plot.` },
    [editing ? "target" : "id", "layout", ...rowOptions, ...styleOptions], function (args = {}) {
      if (editing && !Object.keys(args).some(key => key !== "target")) throw nothingStated(new TypeError(`${op} requires a nonempty patch.`));
      if (rowOptions.some(key => Object.hasOwn(args, key))) return hierarchyFromRows(this, op, args);
      const previous = editing ? resolveEligibleLayer(this, { target: args.target, predicate: layer => layer.mark.type === method, label: op }) : undefined;
      const id = previous?.id ?? resolveMarkId(this, args.id, { defaultId: method === "tree" ? "treePlot" : "treemapPlot", label: `${method} plot id`, markType: method, operation: op });
      if (!editing) assertMarkAvailable(this, id);
      // With no layout yet, the plot lays out the chart's hierarchy itself, filling the Canvas plot area.
      const laidOut = editing || args.layout !== undefined || this.semanticSpec.resources.some(resource => resource.kind === "layout")
        ? this : this.layoutHierarchy({ id: `${id}Layout`, method });
      if (laidOut !== this) return laidOut[op]({ ...args, layout: `${id}Layout` });
      const layout = resolveHierarchyResource(this, "layout", args.layout ?? previous?.hierarchyBinding.layout.id, method);
      const hierarchy = resolveInputReference(this, layout.inputs[0]);
      const normalized = normalizeHierarchyPlot(method, Object.fromEntries(styleOptions.filter(key => Object.hasOwn(args, key)).map(key => [key, args[key]])), hierarchy,
        previous === undefined ? undefined : this.markConfigs[id].hierarchyPlot, previous?.hierarchyLabels);
      const layer = { ...previous, id, mark: { type: method }, hierarchyBinding: { layout: { kind: "layout", id: layout.id, revision: layout.revision } }, hierarchyLabels: normalized.labels };
      resolveHierarchyPlot(this, layer, normalized.config);
      let next = this.editSemantic({ property: `layer[${id}].mark.type`, value: method })
        .editSemantic({ property: `layer[${id}].hierarchyBinding`, value: layer.hierarchyBinding })
        .editSemantic({ property: `layer[${id}].hierarchyLabels`, value: layer.hierarchyLabels })
        ._withMarkConfig(id, { ...this.markConfigs[id], hierarchyPlot: normalized.config });
      return next[method === "tree" ? "materializeTreePlot" : "materializeTreemapPlot"]({ id });
    });
}
function hierarchyFromRows(program, op, { data, category, value, ...plot }) {
  if (plot.layout !== undefined) {
    throw annotateError(new TypeError(`${op} draws either a layout or rows (category and value), not both.`),
      { code: "invalid-option", reason: "bad-option", optionPath: "layout", candidates: ["layout", "category"] });
  }
  const method = op.endsWith("TreemapPlot") ? "treemap" : "tree";
  // A tree's links say what each node is in; a value sizes a treemap's cells.
  for (const [key, given] of method === "tree" ? [["category", category]] : [["category", category], ["value", value]]) {
    if (given === undefined) {
      throw annotateError(new TypeError(`${op} from rows requires ${key}: the ${key === "category" ? "field (or fields, outer to inner) whose values are its cells" : "field that sizes its cells"}.`),
        { code: "invalid-option", reason: "role-missing", optionPath: key, use: op });
    }
  }
  const groupFields = Array.isArray(category) ? category : [category];
  const id = resolveMarkId(program, plot.id, { defaultId: `${method}Plot`, label: `${method} plot id`, markType: method, operation: op });
  // A tree with no value counts its rows: each row weighs one.
  let next = program, rows = data, weight = value;
  if (weight === undefined) {
    rows = `${id}Rows`;
    weight = "__rows";
    next = next.createComputedData({ id: rows, ...(data === undefined ? {} : { source: data }), as: weight,
      expression: { version: 2, registry: "standard@1", root: { type: "literal", value: 1 } } });
  }
  return next
    .createHierarchyData({ id: `${id}Hierarchy`, ...(rows === undefined ? {} : { data: rows }), groupFields, value: weight })
    .layoutHierarchy({ id: `${id}Layout`, hierarchy: `${id}Hierarchy`, method })[op]({ ...plot, id, layout: `${id}Layout` });
}

export const createTreePlot = /* @__PURE__ */ facade("tree", false);
export const editTreePlot = /* @__PURE__ */ facade("tree", true);
export const createTreemapPlot = /* @__PURE__ */ facade("treemap", false);
export const editTreemapPlot = /* @__PURE__ */ facade("treemap", true);
export function registerHierarchyPlotActions(ProgramClass) {
  Object.assign(ProgramClass.prototype, { createPartitionPlot, editPartitionPlot, materializePartitionPlot, createTreePlot, editTreePlot, createTreemapPlot, editTreemapPlot, materializeTreePlot, materializeTreemapPlot });
}
