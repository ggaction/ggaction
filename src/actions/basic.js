import { registerBasicCanvasActions } from "./canvas/index.js";
import { registerBasicChartActions } from "./charts/basic.js";
import { registerRoleWords } from "./charts/roleWords.js";
import { registerBasicCoordinateActions } from "./coordinates/actions.js";
import { registerBasicDataActions } from "./data/basic.js";
import { registerBasicEncodingActions } from "./encodings/basic.js";
import { registerBasicGuideActions } from "./guides/basic.js";
import { registerBasicMarkActions } from "./marks/basic.js";
import { registerBasicPrimitiveActions } from "./primitives/index.js";
import { registerBasicScaleActions } from "./scales/index.js";
import { registerThemeActions } from "./theme/index.js";

export function registerBasicActions(ProgramClass) {
  registerThemeActions(ProgramClass);
  registerBasicPrimitiveActions(ProgramClass);
  registerBasicCanvasActions(ProgramClass);
  registerBasicDataActions(ProgramClass);
  registerBasicMarkActions(ProgramClass);
  registerBasicScaleActions(ProgramClass);
  registerBasicEncodingActions(ProgramClass);
  registerBasicCoordinateActions(ProgramClass);
  registerBasicGuideActions(ProgramClass);
  registerBasicChartActions(ProgramClass);
  // Last: the complete-plot actions read the shared role words.
  registerRoleWords(ProgramClass);
}
