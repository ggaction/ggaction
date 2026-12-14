import { annotateError } from "../../../core/diagnostics.js";

// A legend beside the plot or in a plot corner has one alignment (center), one
// direction (vertical) and a top title; a legend above or below the plot takes
// the others. Another value written for a side or corner legend is refused
// with the option to leave out and the placement that takes it.
export function fixedPlacementError(message, optionPath, value) {
  const option = value === undefined ? optionPath : `${optionPath}: ${JSON.stringify(value)}`;
  return annotateError(new Error(`${message} Leave ${optionPath} out, or place the legend above or below the plot: ` +
    `editLegend({ position: "bottom", ${option} }).`), {
    code: "invalid-value", reason: "fixed-placement", optionPath, use: "editLegend"
  });
}
