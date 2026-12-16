import { validateRuleStroke, validateRuleStrokeWidth } from "../../../grammar/ruleAppearance.js";
import { normalizeStrokeDashPattern, validateOpacityValue } from "../../../grammar/scales/index.js";

const STYLE_ACTIONS = Object.freeze({
  stroke: ["encodeStroke", validateRuleStroke],
  strokeWidth: ["encodeStrokeWidth", validateRuleStrokeWidth],
  strokeDash: ["encodeStrokeDash", normalizeStrokeDashPattern],
  opacity: ["encodeOpacity", validateOpacityValue]
});

export function planRuleAppearance(args, layer, { replaces = false } = {}) {
  return Object.entries(STYLE_ACTIONS).flatMap(([property, [op, validate]]) => {
    if (!Object.hasOwn(args, property)) return [];
    // A new rule cannot take a constant where it inherits a field encoding;
    // an edit says the later constant through the channel's encoder.
    if (!replaces && layer?.encoding?.[property]?.field !== undefined) {
      throw new Error(`Rule ${property} conflicts with a field encoding; use ${op} with value to replace it.`);
    }
    validate(args[property], `Rule ${property}`);
    return [{ op, value: args[property] }];
  });
}

export function applyRuleAppearance(program, target, plan) {
  let next = program;
  for (const { op, value } of plan) next = next[op]({ target, value });
  return next;
}
