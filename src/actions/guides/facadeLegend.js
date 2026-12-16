import {colorSizeScaleIds} from "../../grammar/colorSizeLegend.js";
import { resolveLegendCreationPlan } from "./legends/categorical/actions.js";
import { resolveLegendStepConfig } from "./legends/creation.js";
import { legendResourcePolicy } from "../../materialization/guides/resources.js";
import { assertGuideOptions, guideConflict, sameGuideValue, statedAbout } from "./reuse.js";
import { CATEGORICAL_LEGEND_KINDS } from "../../grammar/legendBlocks.js";

// Whether the legend a plot would draw is the one the chart already has: the
// same channels read on the same scales in the same order, drawn the same way.
function sameLegend(program, kind, requested, existing, explicit) {
  const expectedScales = kind === "colorSize" ? colorSizeScaleIds(requested) : requested.scales ?? [requested.scale];
  const actualScales = kind === "colorSize" ? colorSizeScaleIds(existing) : existing.scales ?? [existing.scale];
  if (!sameGuideValue(expectedScales, actualScales) ||
    !sameGuideValue(requested.channels, existing.channels)) return `${kind} legend uses different channels or scales`;
  const domain = config => config.domain ?? program.resolvedScales[config.scale]?.domain;
  if (!sameGuideValue(domain(requested), domain(existing))) return `${kind} legend uses a different domain or order`;
  if (requested.symbol?.layers !== undefined && !sameGuideValue(
    requested.symbol.layers.map(layer => layer.type), existing.symbol?.layers?.map(layer => layer.type)
  )) return `${kind} legend uses a different symbol recipe`;
  if (explicit.representation !== undefined && (requested.representation ?? "gradient") !== (existing.representation ?? "gradient")) return `${kind} legend uses a different color representation`;
  if (requested.representation === "symbols" || kind === "colorSize") {
    if (explicit.values !== undefined && !sameGuideValue(requested.sampling.values, existing.sampling?.values)) return `${kind} legend uses different exact samples`;
    if (explicit.count !== undefined && (existing.sampling?.mode !== "auto" || requested.sampling.count !== existing.sampling?.count)) return `${kind} legend uses a different sample count`;
  }
  return undefined;
}

function assertLegendAppearance(kind, requested, existing, explicit) {
  const appearance = {};
  for (const [key, value] of Object.entries(explicit)) {
    if (["target", "channels", "representation", "values"].includes(key) || requested[key] === undefined) continue;
    if (key === "title") {
      appearance.titleVisible = value !== false;
      if (value !== false) appearance.title = value;
    } else if (key === "symbol" && requested.symbol?.layers !== undefined) {
      appearance.symbol = value === "auto" ? requested.symbol
        : value.layers !== undefined ? value
          : { layers: [{ type: requested.symbol.layers[0].type, ...value }] };
    } else if (key === "border" && value === true) {
      if (existing.border === false) guideConflict(`${kind} legend border is disabled`, "editLegend");
      appearance.border = {};
    } else appearance[key] = value;
  }
  assertGuideOptions(appearance, existing, `${kind} legend`, "editLegend");
}

// What the request itself says about its legend, beyond where a legend stands.
const states = explicit => Object.keys(explicit).some(key => !["position", "at", "align", "offset", "alongOffset", "target"].includes(key));

export function planFacadeLegend(program, layer, args, explicit = args) {
  const plan = resolveLegendCreationPlan(program, args, [layer]);
  const steps = [];
  // What is compared with a legend that already stands.
  const stated = statedAbout(explicit, said => said.legend);
  for (const step of plan.steps) {
    const { kind, config } = resolveLegendStepConfig(program, step);
    const stored = program.guideConfigs.legend?.[kind];
    const policy = legendResourcePolicy(kind);
    const occupied = program.semanticSpec.guides.legend?.[policy.semanticKind];
    if (stored === undefined) {
      // A categorical legend of another family that shows the same scale
      // already explains these marks: points and lines coloured by one field
      // share the legend the first of them drew.
      if (policy.family === "categorical" && occupied === undefined &&
        CATEGORICAL_LEGEND_KINDS.some(other => other !== kind &&
          program.guideConfigs.legend?.[other] !== undefined &&
          sameGuideValue(program.guideConfigs.legend[other].scales ?? [program.guideConfigs.legend[other].scale],
            config.scales ?? [config.scale]))) continue;
      // A legend that explains something the chart's legends do not is added
      // beside them, in the block its kind has free.
      if (occupied !== undefined) {
        if (states(stated)) guideConflict(`${kind} legend slot belongs to an incompatible legend family`, "editLegend");
        continue;
      }
      // The mark's own categorical legend is one legend: a further channel of
      // the same mark joins it, which is its legend's to decide, not a block
      // added beside it.
      if (policy.family === "categorical" && CATEGORICAL_LEGEND_KINDS.some(other =>
        program.guideConfigs.legend?.[other]?.target === layer.id)) {
        guideConflict(`${kind} legend slot belongs to an incompatible legend family`, "editLegend");
      }
      steps.push(step);
    } else {
      if (occupied === undefined) guideConflict(`${kind} legend has no semantic owner`, "editLegend");
      // The block this legend would take shows something else: the legend the
      // chart has stands, and this plot is drawn without one of its own. A
      // request that states its legend is told the block is taken.
      const differs = sameLegend(program, kind, config, stored, stated);
      if (differs !== undefined) {
        if (states(stated)) guideConflict(differs, "editLegend");
        continue;
      }
      assertLegendAppearance(kind, config, stored, stated);
    }
  }
  const first = plan.steps[0];
  const scopedArgs = first?.op === "createCategoricalLegend" && first.args.symbol !== undefined
    ? { ...args, symbol: first.args.symbol } : args;
  // Reused blocks retain their original target. The direct createLegend combined
  // owner check is inapplicable to independently verified shared blocks.
  return { ...plan, combined: false, steps, args: scopedArgs };
}
