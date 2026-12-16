import { validateUserId } from "../core/identifiers.js";
import { annotateError, offerAlternatives } from "../core/diagnostics.js";
import {
  LEGEND_CHANNELS,
  LEGEND_CONFIG_KINDS
} from "../core/vocabulary.js";
import { describeLegendBlock } from "../grammar/legendBlocks.js";

export function legendTargets(program) {
  return [...new Set(Object.values(program.guideConfigs.legend ?? {})
    .map(config => config?.target)
    .filter(Boolean))];
}

export function resolveLegendTarget(program, requested, operation) {
  const targets = legendTargets(program);
  if (requested !== undefined) {
    const target = validateUserId(requested, "Legend target id");
    if (!targets.includes(target)) {
      throw annotateError(new Error(`Unknown legend target "${target}".`),
        { code: "missing-resource", optionPath: "target", resourceId: target, candidates: targets });
    }
    return target;
  }
  if (targets.length === 0) {
    throw offerAlternatives(annotateError(new Error(`${operation} requires an existing legend: this chart has none.`),
      { code: "missing-resource", reason: "missing-resource" }), ["createLegend"]);
  }
  if (targets.length !== 1) {
    throw annotateError(new Error(`${operation} requires target when the legend is ambiguous.`),
      { code: "ambiguous-resource", optionPath: "target", candidates: targets });
  }
  return targets[0];
}

export function legendBlockDescriptors(program, target) {
  const requested = validateUserId(target, "Legend target id");
  const descriptors = LEGEND_CONFIG_KINDS.flatMap(kind => {
    const config = program.guideConfigs.legend?.[kind];
    return config?.target === requested
      ? [describeLegendBlock(program, kind, config)]
      : [];
  });
  const seen = new Set();
  for (const descriptor of descriptors) {
    if (seen.has(descriptor.key)) {
      throw new Error(
        `Legend target "${requested}" has ambiguous block key ${descriptor.key}.`
      );
    }
    seen.add(descriptor.key);
  }
  return Object.freeze(descriptors);
}

export function resolveLegendBlock(program, { target, channel }, operation = "editLegendBlock") {
  const requested = resolveLegendTarget(program, target, operation);
  if (!LEGEND_CHANNELS.includes(channel)) {
    throw annotateError(new Error(`${operation} has unsupported legend channel "${channel}".`),
      { code: "invalid-value", reason: "bad-value", optionPath: "channel", candidates: [...LEGEND_CHANNELS] });
  }
  const blocks = legendBlockDescriptors(program, requested);
  const matches = blocks.filter(descriptor => descriptor.channels.includes(channel));
  if (matches.length !== 1) {
    const channels = [...new Set(blocks.flatMap(descriptor => descriptor.channels))];
    throw annotateError(new Error(matches.length === 0
      ? `${operation} target "${requested}" has no legend block for channel "${channel}". Its blocks are for ${channels.join(", ")}.`
      : `${operation} target "${requested}" has ambiguous channel "${channel}".`), matches.length === 0
      ? { code: "missing-resource", reason: "missing-resource", optionPath: "channel", candidates: channels }
      : { code: "ambiguous-resource", reason: "ambiguous-target", optionPath: "channel", candidates: matches.map(match => match.key) });
  }
  return matches[0];
}
