// The plot create actions that draw no grid unless their request asks for
// one. An inferred createGuides follows the same default (guides.js), so what
// a create action draws by default is what createGuides restores. A leaf
// module: guides.js reads it without importing the chart actions.
const GRIDLESS = Object.freeze(new Set(["createStripPlot", "createBeeswarmPlot", "createRugPlot"]));

/** Whether a create action draws a grid when its request does not ask for one. */
export function drawsGridUnasked(operation) {
  return !GRIDLESS.has(operation);
}
