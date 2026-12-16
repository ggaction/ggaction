import { createBasicCanvas, createCanvas, editBasicCanvas, editCanvas } from "./actions.js";
import { fitCanvas } from "./fitting.js";
import { rematerializePlotBorder } from "./plotBorder.js";
import { rematerializePlotDrawOrder } from "./plotOrder.js";
import { registerRequestInvariant } from "../../core/action.js";
import { holdComposedSizes } from "../composition/canvas.js";

// A composition keeps the whole size asked of it after every request. The
// guide layout's own settle pass (materialization/guides/layout.js) lays out
// only a single chart outside any composition, so the two never act on the
// same program; this one is registered when the runtime installs its actions,
// after that module has loaded, so it runs last and a composition's whole size
// stands over anything a child settled.
const holdSizes = (result, { source }) => holdComposedSizes(result, editCanvas, source);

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
  ProgramClass.prototype.editCanvas = editBasicCanvas;
  ProgramClass.prototype.rematerializePlotBorder = rematerializePlotBorder;
  ProgramClass.prototype.rematerializePlotDrawOrder = rematerializePlotDrawOrder;
}
