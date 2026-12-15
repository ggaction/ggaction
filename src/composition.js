import { ChartProgram, chart } from "./ChartProgram.js";
import { hconcatAction, vconcatAction } from "./actions/composition/actions.js";

// hconcat(a, b, ...) reads its arguments as program.hconcat does: the programs,
// then optionally the composition options. hconcat({ programs }) is the same.
export function hconcat(...entries) {
  return entries[0] instanceof ChartProgram ? entries[0].hconcat(...entries.slice(1)) : hconcatAction.call(chart(), entries[0]);
}

export function vconcat(...entries) {
  return entries[0] instanceof ChartProgram ? entries[0].vconcat(...entries.slice(1)) : vconcatAction.call(chart(), entries[0]);
}
