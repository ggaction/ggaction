import {
  createRegressionBand,
  createRegressionLine,
  editRegressionBand,
  editRegressionLine
} from "./components.js";
import { createRegression } from "./create.js";
import { editRegression } from "./edit.js";
import { registerRegressionPlotRevisions } from "./record.js";
import { removeRegression } from "./remove.js";

export {
  createRegressionBand,
  createRegressionLine,
  editRegressionBand,
  editRegressionLine
} from "./components.js";
export { createRegression } from "./create.js";
export { editRegression } from "./edit.js";
export { removeRegression } from "./remove.js";

export function registerRegressionActions(ProgramClass) {
  ProgramClass.prototype.createRegressionBand = createRegressionBand;
  ProgramClass.prototype.createRegressionLine = createRegressionLine;
  ProgramClass.prototype.editRegressionBand = editRegressionBand;
  ProgramClass.prototype.editRegressionLine = editRegressionLine;
  ProgramClass.prototype.createRegression = createRegression;
  ProgramClass.prototype.editRegression = editRegression;
  ProgramClass.prototype.removeRegression = removeRegression;
  registerRegressionPlotRevisions();
}
