import { registerMarkItemResolver } from "./materialization/selection/itemResolver.js";
import { resolveMarkItems, resolveMarkSourceItems } from "./materialization/selection/policies/index.js";
import { recordBuiltinActions } from "./core/extensionRegistry.js";
import { registerBasicActions } from "./actions/basic.js";
import { ChartProgram as CoreChartProgram } from "./core/ChartProgram.js";
import { DEFAULT_ACTION_METHODS } from "./core/vocabulary.js";
import { refuseActionsOfEntry } from "./core/programActions.js";

export class BasicChartProgram extends CoreChartProgram {}

registerMarkItemResolver(BasicChartProgram, resolveMarkItems, resolveMarkSourceItems);

registerBasicActions(BasicChartProgram);
recordBuiltinActions(BasicChartProgram, ["hconcat", "vconcat", "rematerializeEncodingScales", "encodeStroke", "editScale", "removeEncoding", "removeScale"]);
// Every action of the full entry this one does not have refuses by name, read
// from the generated action index.
refuseActionsOfEntry(BasicChartProgram, DEFAULT_ACTION_METHODS, { entry: "ggaction", continueWith: 'chart(program) from "ggaction"' });

export function chart() {
  return new BasicChartProgram();
}
