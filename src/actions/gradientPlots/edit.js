import { plotKindEditor } from "../charts/plots.js";
import { resolveGradientOwner } from "./resolve.js";

// editGradientPlot is editPlot under the gradient plot's name: the plot is
// made again from its request with the stated options (`center: false` takes
// the centre away; the paint it had comes back with it), and everything
// authored on it since comes through the same way whichever editor names the change.
export const editGradientPlot = /* @__PURE__ */ plotKindEditor({
  op: "editGradientPlot",
  description: "Edit one stable categorical gradient plot.",
  owner: (program, target) => resolveGradientOwner(program, target, "editGradientPlot")
});
