import { traceCallChain } from "../call-chain.js";
import { defineVisualVariant } from "../../support/visual-variants.js";
import { layout, createColorControls, createZeroGammaControls, createBelowZeroGammaControls } from "../../../examples/color-controls/program.js";
import { createWhitePointComparison } from "../../../examples/color-white-point/program.js";
import { literalColors, rowGeometry } from "./fixtures.js";
import { createColorControlsPrimitive, createWhitePointPrimitive, createZeroGammaControlsPrimitive, createBelowZeroGammaControlsPrimitive } from "./primitive.program.js";

export const visualVariants = [
  ["lab-white-point", "Lab interpolation with D65 and D50 white points", createWhitePointComparison, createWhitePointPrimitive, ["d65", "d50"]],
  ["color-math", "Cubehelix lightness gamma and signed-power color", createColorControls, createColorControlsPrimitive, ["gamma1", "gamma22", "power"]],
  ["zero-gamma", "Zero Cubehelix lightness gamma", createZeroGammaControls, createZeroGammaControlsPrimitive, ["gamma1", ["gamma22", "gamma0"], "power"]],
  ["negative-gamma", "Negative Cubehelix lightness gamma", createBelowZeroGammaControls, createBelowZeroGammaControlsPrimitive, ["gamma1", ["gamma22", "gammaNegative"], "power"]]
].map(([variant, title, userFacing, primitive, rows]) => defineVisualVariant({
  chart: variant === "lab-white-point" ? "color-white-point" : "color-controls",
  variant, title, ...layout, userFacing, primitive,
  callChain: traceCallChain(userFacing()),
  compareSemanticSpec: false,
  artifact: { scope: "charts", capability: "color-scales" },
  colors: [...new Set(rows.flatMap(row => literalColors[Array.isArray(row) ? row[1] : row]))],
  regions: rows.map(row => { const [name, colorKey] = Array.isArray(row) ? row : [row, row]; return { name, ...rowGeometry[name], width: 414, minimumInkPixels: 9000,
    colors: literalColors[colorKey].map(value => ({ value, minimumPixels: 500 })) }; })
}));
