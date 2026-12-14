import {colorSizeChannels} from "../../../grammar/colorSizeLegend.js";
import { editFacetParentLegend } from "../../../materialization/facetGuides/edit.js";
import { closedAction } from "../../../core/action.js";
import { nothingThere } from "../../../core/diagnostics.js";
import { hasLayer } from "../../../selectors/layers.js";

import {
  removeLegendKinds,
  resolveCategoricalLegendRevision,
  createCategoricalLegendFromConfig
} from "./lifecycle.js";
import { resolveLegendTarget, validateLegendChannels } from "./target.js";
import { legendTargets } from "../../../materialization/legendTargets.js";
import { planLegendBlockTransitions } from "./transition.js";
import { legendBlockChannels } from "./target.js";
import { suppressLegendChannels } from "../../../materialization/legendSuppression.js";
import { hasDensityLegend } from "../../../materialization/guides/legendLaneState.js";

export { removeLegendKinds } from "./lifecycle.js";

const OPTIONS = Object.freeze(["target", "channels", "suppress"]);

function legendKindChannels(kind, config) {
  if (["series", "color", "stroke"].includes(kind)) return config.channels;
  return {
    colorSize: colorSizeChannels(config),
    size: ["size"],
    gradient: ["color"],
    interval: ["color"],
    strokeGradient: ["stroke"],
    strokeInterval: ["stroke"],
    opacity: ["opacity"],
    strokeWidth: ["strokeWidth"]
  }[kind];
}

function resolveRequestedRemoval(program, target, channels) {
  validateLegendChannels(channels, "removeLegend");
  const requested = new Set(channels);
  const matched = new Set();
  const kinds = [];
  let partial;
  for (const [kind, config] of Object.entries(program.guideConfigs.legend ?? {})) {
    if (config?.target !== target) continue;
    const owned = legendKindChannels(kind, config);
    const overlap = owned.filter(channel => requested.has(channel));
    if (overlap.length === 0) continue;
    kinds.push(kind);
    for (const channel of overlap) matched.add(channel);
    if (overlap.length !== owned.length && !["size-shape","color-size","color-size-shape"].includes(config.combine)) {
      partial = { kind, config, channels: owned.filter(channel => !requested.has(channel)) };
    }
  }
  // What is there is removed; only a request none of whose channels has a
  // block finds nothing.
  if (matched.size === 0) {
    throw nothingThere(`Legend target "${target}" has no complete block for channel "${channels[0]}".`);
  }
  // Remove departing sibling configs from the immutable layout preflight view.
  const view = kinds.reduce((next, kind) =>
    next._withoutMaterializationConfig(["guides", "legend", kind]), program);
  const resolved = partial === undefined ? undefined
    : resolveCategoricalLegendRevision(view, partial.kind, partial.config, partial.channels);
  const revision = resolved === undefined ? undefined : planLegendBlockTransitions(
    program,
    target,
    [{ ...resolved, kind: resolved.config.kind }]
  )[0];
  return { kinds, revision };
}

export function removeOwnedColorLegends(program, target) {
  const kinds = Object.entries(program.guideConfigs.legend ?? {})
    .filter(([kind, config]) => config?.target === target && (
      legendBlockChannels(kind,config).includes("color")
    )).map(([kind]) => kind);
  return kinds.length === 0 ? program : removeLegendKinds(program, kinds);
}

export const removeLegend = /* @__PURE__ */ closedAction(
  { op: "removeLegend", description: "Remove selected legend content or every block owned by one mark.", scope: "any" }, OPTIONS,
  function (args = {}) {
    if (args.suppress !== undefined && typeof args.suppress !== "boolean") {
      throw new TypeError("removeLegend suppress must be a boolean.");
    }
    if (this.compositionSpec !== undefined) return editFacetParentLegend(this, "removeLegend", args);
    // Removing a legend that is not there changes nothing.
    if (args.target === undefined && args.channels === undefined && legendTargets(this).length === 0) return this;
    if (typeof args.target === "string" && !legendTargets(this).includes(args.target) && hasLayer(this, args.target)) {
      throw nothingThere(`Mark "${args.target}" has no legend.`);
    }
    const target = resolveLegendTarget(this, args.target, "removeLegend");
    const targetKinds = Object.entries(this.guideConfigs.legend ?? {})
      .filter(([, config]) => config?.target === target)
      .map(([kind]) => kind);
    const { kinds, revision } = args.channels === undefined
      ? { kinds: targetKinds }
      : resolveRequestedRemoval(this, target, args.channels);
    let next = removeLegendKinds(this, kinds);
    if (revision !== undefined) {
      next = createCategoricalLegendFromConfig(next, revision.config, revision.order);
    }
    if (args.suppress === true) {
      const retained = new Set(Object.entries(next.guideConfigs.legend ?? {})
        .filter(([, config]) => config.target === target)
        .flatMap(([kind, config]) => legendBlockChannels(kind, config)));
      const removed = kinds.flatMap(kind => legendBlockChannels(kind, this.guideConfigs.legend[kind]))
        .filter(channel => !retained.has(channel));
      next = suppressLegendChannels(next, target, removed);
    }
    if (!Object.values(next.guideConfigs.legend ?? {}).some(config => config.target === target)) {
      next = next._withoutMaterializationConfig(["guides", "legendGroups", target]);
    }
    // The blocks that remain, a gradient plot's density legend included, are
    // laid out again as if the removed ones had never been there.
    const retainedKinds = Object.keys(next.guideConfigs.legend ?? {});
    const relayout = retainedKinds.length > 0 || hasDensityLegend(next);
    if (args.channels === undefined) {
      return relayout ? next.rematerializeLegend() : next;
    }
    const remainingTargetKinds = targetKinds.filter(kind => !kinds.includes(kind));
    const removedCategorical = kinds.some(kind =>
      ["series", "color", "stroke"].includes(kind)
    );
    if (
      removedCategorical && revision === undefined &&
      remainingTargetKinds.includes("size") &&
      next.guideConfigs.legend.size.inheritAppearance === true
    ) {
      next = next._withLegendConfig("size", {
        ...next.guideConfigs.legend.size,
        inheritAppearance: false
      });
    }
    return relayout ? next.rematerializeLegend() : next;
  }
);
