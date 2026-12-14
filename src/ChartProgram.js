import { registerGraphPresentationReader } from "./materialization/graph/presentationReader.js";
import { prepareNativeGraphPresentation } from "./animation/nativeGraphPresentation.js";
import { registerMarkItemResolver } from "./materialization/selection/itemResolver.js";
import { resolveMarkItems, resolveMarkSourceItems } from "./materialization/selection/policies/index.js";
import { registerGeoLabelAnchorResolver } from "./materialization/textSourceAnchors.js";
import { geoLabelAnchors } from "./materialization/geo/labelAnchors.js";
import { registerBuiltinResourceKinds } from "./materialization/resourceKinds.js";
import { imageResourceHandler } from "./materialization/imageState.js";
import { hierarchyResourceHandler } from "./materialization/hierarchy/state.js";
import { layoutResourceHandler } from "./materialization/layoutState.js";
import { fontResourceHandler } from "./materialization/fontState.js";
import { recordBuiltinActions } from "./core/extensionRegistry.js";
import { registerActions } from "./actions/index.js";
import { ChartProgram as CoreChartProgram } from "./core/ChartProgram.js";
import { annotateError } from "./core/diagnostics.js";
import { isPlainObject } from "./core/immutable.js";
import { hconcatAction, vconcatAction } from "./actions/composition/actions.js";
import { graphResourceHandler } from "./materialization/graph/state.js";
import { geometryResourceHandler } from "./materialization/geometryState.js";
import { edgeRouteResourceHandler } from "./materialization/graph/routeState.js";
import { projectionResourceHandler } from "./materialization/geo/projectionState.js";

export class ChartProgram extends CoreChartProgram {
  // program.hconcat(other, ...) is hconcat({ programs: [program, other, ...] }):
  // a trailing plain object without `program` carries the composition options.
  hconcat(...entries) { return composeWith(this, entries, hconcatAction); }
  vconcat(...entries) { return composeWith(this, entries, vconcatAction); }
}

function composeWith(program, entries, compose) {
  const last = entries.at(-1);
  const options = isPlainObject(last) && !Object.hasOwn(last, "program") ? last : undefined;
  const others = options === undefined ? entries : entries.slice(0, -1);
  if (options !== undefined && Object.hasOwn(options, "programs")) {
    throw annotateError(new TypeError("program.hconcat and program.vconcat take the other programs as arguments, not as programs."),
      { code: "invalid-option", optionPath: "programs" });
  }
  return compose.call(new ChartProgram(), { ...options, programs: [program, ...others] });
}

registerMarkItemResolver(ChartProgram, resolveMarkItems, resolveMarkSourceItems);
registerGraphPresentationReader(ChartProgram, prepareNativeGraphPresentation);

registerBuiltinResourceKinds(ChartProgram, { image: imageResourceHandler, hierarchy: hierarchyResourceHandler, layout: layoutResourceHandler, font: fontResourceHandler, graph: graphResourceHandler, geometry: geometryResourceHandler, "edge-route": edgeRouteResourceHandler, projection: projectionResourceHandler });
registerGeoLabelAnchorResolver(ChartProgram, geoLabelAnchors);
registerActions(ChartProgram);
recordBuiltinActions(ChartProgram, ["hconcat", "vconcat", "rematerializeEncodingScales"]);

// chart(program) continues a program made by any entry (ggaction/basic
// included) with every action of this one. The state is the same state; only
// the methods it can be asked change.
export function chart(program) {
  if (program === undefined) return new ChartProgram();
  if (!(program instanceof CoreChartProgram)) {
    throw annotateError(new TypeError("chart(program) continues a ChartProgram; call chart() to start a new one."),
      { code: "invalid-value", action: "chart", use: "chart" });
  }
  return upgrade(program);
}

function upgrade(program) {
  if (program instanceof ChartProgram) return program;
  const children = Object.fromEntries(Object.entries(program.children).map(([id, child]) => [id, upgrade(child)]));
  return new ChartProgram({
    semanticSpec: program.semanticSpec,
    graphicSpec: program.graphicSpec,
    resolvedScales: program.resolvedScales,
    materializationConfigs: program.materializationConfigs,
    children,
    compositionSpec: program.compositionSpec,
    context: program.context,
    trace: program.trace,
    actionStack: program.actionStack,
    actionSequence: program._actionSequence
  });
}
