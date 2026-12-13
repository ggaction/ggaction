import { createBasicCanvas, createCanvas, editCanvas } from "./actions.js";
import { fitCanvas } from "./fitting.js";
import { rematerializePlotBorder } from "./plotBorder.js";
import { rematerializePlotDrawOrder } from "./plotOrder.js";
import { registerRequestInvariant } from "../../core/action.js";
import { holdComposedSizes } from "../composition/canvas.js";

// A composition keeps the whole size asked of it after every request.
const holdSizes = result => holdComposedSizes(result, editCanvas);

export function registerCanvasActions(ProgramClass) {
  registerRequestInvariant(holdSizes);
  ProgramClass.prototype.editCanvas = editCanvas;
  ProgramClass.prototype.createCanvas = createCanvas;
  ProgramClass.prototype.fitCanvas = fitCanvas;
  ProgramClass.prototype.rematerializePlotBorder = rematerializePlotBorder;
  ProgramClass.prototype.rematerializePlotDrawOrder = rematerializePlotDrawOrder;
}

export function registerBasicCanvasActions(ProgramClass) {
  ProgramClass.prototype.createCanvas = createBasicCanvas;
  ProgramClass.prototype.rematerializePlotBorder = rematerializePlotBorder;
  ProgramClass.prototype.rematerializePlotDrawOrder = rematerializePlotDrawOrder;
}
