import { annotateError, nothingStated } from "../../core/diagnostics.js";
import { resolveMaterializedDataset } from "../../selectors/datasets.js";
import { resolveGraphicBounds } from "../../layout/canvas.js";
import { filterGraphPlotView, restoreGraphPlotView } from "../data/graphFilter.js";
import { closedAction } from "../../core/action.js";
import { normalizeGraphPlot, validateGraphPlotDefinition } from "../../grammar/graph/plot.js";
import { resolveGraphPlotLayout } from "../../selectors/graphs.js";
import { requireLayer, resolveEligibleLayer } from "../../selectors/layers.js";
import { resolveInputReference } from "../../selectors/resources.js";
import { resolveEdgeRouteResource } from "../../selectors/edgeRoutes.js";
import { assertMarkAvailable, resolveMarkId } from "../marks/shared.js";
import { resolveGraphPlot } from "../../materialization/graph/plot.js";
import { resolveMarkGraphicPlacement } from "../../materialization/graphicHierarchy.js";
import { rematerializeHighlightBaseline } from "../marks/lifecycle.js";

export const materializeGraphPlot = /* @__PURE__ */ closedAction(
  { op: "materializeGraphPlot", description: "Materialize stored graph nodes and edge routes." }, ["id"], function ({ id } = {}) {
    const layer = requireLayer(this, id), config = this.markConfigs[id]?.graphPlot;
    if (layer.mark.type !== "graph" || config === undefined) throw new TypeError("Materialization requires a configured graph plot.");
    const highlighted = rematerializeHighlightBaseline(this, { target: id, operation: "materializeGraphPlot", resetProperty: "items", resetValue: [] });
    if (highlighted !== undefined) return highlighted;
    validateGraphPlotDefinition(config, layer.graphLabels);
    const resolved = resolveGraphPlot(this, layer, config);
    let next = this;
    if (!next.graphicSpec.objects[id]) next = next.createGraphics({ id, type: "collection", ...resolveMarkGraphicPlacement(next, { markType: "graph" }) });
    next = next.editGraphics({ target: id, property: "items", value: resolved.graphics });
    if (config.clip || next.graphicSpec.objects[id].clip !== undefined) next = next.editGraphics({ target: id, property: "clip", value: config.clip ? resolved.frame : false });
    return next;
  });

// A graph, like every other plot, is made from rows: rows of edges (`data`,
// or `edges`) whose `source` and `target` fields name their nodes. Its nodes
// are the keys the edges name (`nodes` stays the node paint, as on a graph
// made from a layout), and it is laid out on a circle filling the plot area.
// A graph with a node table of its own is made with createGraphData.
const GRAPH_ROW_WORDS = Object.freeze(["data", "edges", "source", "target", "edgeKey", "weight", "directed"]);
function graphFromRows(program, op, args) {
  const { data, edges = data, source, target, edgeKey, weight, directed, ...plot } = args;
  if (plot.layout !== undefined) {
    throw annotateError(new TypeError(`${op} draws either a layout or rows (source and target), not both.`),
      { code: "invalid-option", reason: "bad-option", optionPath: "layout", candidates: ["layout", "source"] });
  }
  for (const [key, given] of [["source", source], ["target", target]]) {
    if (given === undefined) {
      throw annotateError(new TypeError(`${op} from rows requires ${key}: the field of each edge row that names its ${key} node.`),
        { code: "invalid-option", reason: "role-missing", optionPath: key, use: op });
    }
  }
  const id = resolveMarkId(program, plot.id, { defaultId: "graphPlot", label: "Graph plot id", markType: "graph", operation: op });
  const edgeRows = resolveMaterializedDataset(program, edges, "Graph edge rows");
  const seen = new Set();
  for (const row of edgeRows.values) for (const end of [row[source], row[target]]) if (end !== undefined && end !== null) seen.add(end);
  const nodeData = `${id}Nodes`;
  const next = program.createData({ id: nodeData, values: [...seen].map(key => ({ key })) });
  const frame = next.graphicSpec.objects.canvas === undefined ? undefined : resolveGraphicBounds(next);
  const circle = frame === undefined ? {} : { center: [frame.width / 2, frame.height / 2], radius: Math.max(0, Math.min(frame.width, frame.height) / 2 - 16) };
  return next.createGraphData({ id: `${id}Graph`, nodes: nodeData, edges: edgeRows.id, source, target,
    nodeKey: "key",
    ...(edgeKey === undefined ? {} : { edgeKey }), ...(weight === undefined ? {} : { weight }), ...(directed === undefined ? {} : { directed }) })
    .layoutGraph({ id: `${id}Layout`, graph: `${id}Graph`, method: "circular", options: circle })[op]({ ...plot, id, layout: `${id}Layout` });
}

function facade(editing) {
  const op = editing ? "editGraphPlot" : "createGraphPlot", styleOptions = ["origin", "clip", "nodes", "edges", "labels", "maxItems"];
  return closedAction({ op, description: `${editing ? "Edit" : "Create"} a resource-backed graph plot.` },
    [editing ? "target" : "id", "layout", "routes", ...styleOptions, ...(editing ? [] : GRAPH_ROW_WORDS)], function (args = {}) {
      if (Object.values(args).some(value => value === null || value === undefined)) throw new TypeError("Graph plot arguments cannot contain null or undefined.");
      if (!editing && ["data", "edges", "source", "target"].some(key => Object.hasOwn(args, key))) return graphFromRows(this, op, args);
      if (editing && !Object.keys(args).some(key => key !== "target")) throw nothingStated(new TypeError("Graph plot edits require a nonempty patch."));
      const previous = editing ? resolveEligibleLayer(this, { target: args.target, predicate: layer => layer.mark.type === "graph", label: op }) : undefined;
      const id = previous?.id ?? resolveMarkId(this, args.id, { defaultId: "graphPlot", label: "Graph plot id", markType: "graph", operation: op });
      if (!editing) assertMarkAvailable(this, id);
      const layout = resolveGraphPlotLayout(this, args.layout ?? previous?.graphBinding.layout.id), graph = resolveInputReference(this, layout.inputs[0]);
      const routeId = Object.hasOwn(args, "routes") ? args.routes : previous?.graphBinding.routes?.id;
      const routes = routeId === undefined || routeId === false ? undefined : resolveEdgeRouteResource(this, routeId);
      const normalized = normalizeGraphPlot(Object.fromEntries(styleOptions.filter(key => Object.hasOwn(args, key)).map(key => [key, args[key]])), graph,
        previous === undefined ? undefined : this.markConfigs[id].graphPlot, previous?.graphLabels);
      const layer = { ...previous, id, mark: { type: "graph" }, graphBinding: { layout: { kind: "layout", id: layout.id, revision: layout.revision },
        ...(routes === undefined ? {} : { routes: { kind: "edge-route", id: routes.id, revision: routes.revision } }) }, graphLabels: normalized.labels };
      resolveGraphPlot(this, layer, normalized.config);
      return this.editSemantic({ property: `layer[${id}].mark.type`, value: "graph" })
        .editSemantic({ property: `layer[${id}].graphBinding`, value: layer.graphBinding })
        .editSemantic({ property: `layer[${id}].graphLabels`, value: layer.graphLabels })
        ._withMarkConfig(id, { ...this.markConfigs[id], graphPlot: normalized.config }).materializeGraphPlot({ id });
    });
}
export const createGraphPlot = /* @__PURE__ */ facade(false);
export const editGraphPlot = /* @__PURE__ */ facade(true);
export function registerGraphPlotActions(ProgramClass) {
  Object.assign(ProgramClass.prototype, { createGraphPlot, editGraphPlot, materializeGraphPlot, filterGraphPlotView, restoreGraphPlotView });
}
