import { annotateError, stepRequired } from "../../../../core/diagnostics.js";
import { duplicateGuide, guideBinding } from "../../singular.js";
import { CATEGORICAL_LEGEND_KINDS, legendBlockChannels } from "../../../../grammar/legendBlocks.js";
import { resolveColorSizeLayout } from "../../../../materialization/guides/legendSamples.js";
import { conditionalLegendLayer } from "../../../../materialization/legendEncodings.js";
import { resolveColorSizeConfig, createColorSizeLegendFromConfig, materializeColorSizeLegend } from "../colorSize.js";
import {resetLegendClipGraphics,applyLegendClipGraphics,restoreLegendClipContext}from"../../../../materialization/legendClip.js";
import {validateLegendCombine,resolveSizeShapeCreation} from "../combine.js";
import { LEGEND_COMBINATION_CHANNELS } from "../../../../grammar/legendCombinations.js";
import { recordLegendOffsetIntent } from "../group.js";
import { prepareLegendGroup, creationLegendTarget, validateLegendGroupOptions } from "../group.js";
import { PLOT_LEGEND_POSITIONS } from "../../../../layout/legend.js";
import { normalizeInitialLegendTitle } from "../continuous/common.js";
import { isContinuousColorScaleType } from "../../../../grammar/scales/types.js";
import { withGuideLayoutValidation } from "../../../../materialization/guides/layout.js";
import { sameGuideValue } from "../../reuse.js";
import { normalizeLegendOrder } from "../../../../grammar/categoryOrder.js";
import { action } from "../../../../core/action.js";
import { validateOptionObject } from "../../../../core/validation.js";
import { noOptions, resolveLayout } from "./layout.js";

import { normalizeOptions } from "./options.js";
import { resolveLegendSymbol } from "./recipes.js";
import { normalizeRecipe } from "../../../../grammar/legendSymbolRecipe.js";
import { validateLegendChannels } from "../target.js";
import { createCategoricalLegendFromConfig, reconcileCategoricalSymbols,
  resolveCategoricalLegendRevision, removeLegendKinds, narrowCategoricalLegend } from "../lifecycle.js";
import { findLegendLayer as findLayer } from "../../../../materialization/legendEncodings.js";
import { findSemanticScale } from "../../../../selectors/scales.js";
import { isSizeLegendPoint, resolveSizeLegendConfig } from "../size.js";
import { isStrokeWidthLegendLayer } from "../strokeWidth.js";
import { isOpacityLegendLayer } from "../../../../materialization/legends.js";
import { legendResourcePolicies } from
  "../../../../materialization/guides/resources.js";
import {
  hasHorizontalLegendLane,
  hasLegendLane
} from "../lane.js";
import {
  resolveCurrentDefinition,
  resolveDefinition,
  resolveTarget,
  sameValues
} from "./resolve.js";
import { readLegendSampling } from "../../../../grammar/legendSampling.js";
import { restoreCreatedLegendChannels } from "../../../../materialization/legendSuppression.js";
import { reconcileLegendBlockTitleGraphic } from "../blocks.js";
import { resolveEffectiveLegendBlockConfig } from "../../../../materialization/guides/legendConfig.js";

function finishLegend(program) {
  return Object.values(program.guideConfigs.legend??{}).some(config=>config.clipHeight!==undefined)||hasLegendLane(program) || Object.keys(program.guideConfigs.legendGroups ?? {}).length > 0
    ? program.rematerializeLegend() : program;
}

function requestedCandidate(program, target, candidates) {
  if (target === undefined) {
    return candidates.length === 1 ? candidates[0] : undefined;
  }
  const layer = findLayer(program, target);
  return candidates.includes(layer) ? layer : undefined;
}

function resolveStandaloneLegendStep(args, kind) {
  if (Object.hasOwn(args, "inheritAppearance")) throw new Error("createLegend does not accept inheritAppearance.");
  const { channels: _channels, ...options } = args;
  return { op: kind === "size" ? "createSizeLegend" : "createStrokeWidthLegend", args: options };
}

// One combined legend explains the channels that read its field. A channel
// that took another field has left it: the legend goes on explaining the
// channels still on its field, as it does when a channel's encoding is
// removed, and the channel that left is explained by a legend of its own.
function releaseDivergedChannels(program) {
  let next = program;
  for (const kind of CATEGORICAL_LEGEND_KINDS) {
    const stored = next.guideConfigs.legend?.[kind];
    if (!Array.isArray(stored?.channels) || stored.channels.length < 2) continue;
    const layer = findLayer(next, stored.target);
    const reading = stored.channels.filter(channel => layer?.encoding?.[channel]?.scale !== undefined);
    const staying = reading.filter(channel => layer.encoding[channel].field === stored.field);
    if (staying.length === 0 || staying.length === reading.length) continue;
    next = narrowCategoricalLegend(next, kind, stored, staying);
  }
  return next;
}

export const rematerializeLegend = /* @__PURE__ */ action(
  { op: "rematerializeLegend", description: "Rematerialize every existing legend component." },
  withGuideLayoutValidation(function (args = {}) {
    noOptions(args, "rematerializeLegend");
    const oldClipContext=this.context.deferLegendClip;
    let next = resetLegendClipGraphics(releaseDivergedChannels(this))._withContext({deferLegendClip:true});
    const categoricalKinds = ["series", "color", "stroke"].filter(
      kind => next.guideConfigs.legend?.[kind] !== undefined
    );
    for (const kind of categoricalKinds) {
      const stored = next.guideConfigs.legend[kind];
      const { defaultLabelMap, ...retained } = stored;
      const definition = resolveCurrentDefinition(next, stored);
      const symbol = stored.inferredSymbol
        ? normalizeRecipe(
            resolveLegendSymbol(
              next,
              findLayer(next, stored.target),
              definition.channels,
              undefined,
              kind
            ),
            kind,
            { internal: true }
          )
        : stored.symbol;
      const symbolChanged = !sameGuideValue(symbol, stored.symbol);
      const changed = symbolChanged ||
        !sameGuideValue(defaultLabelMap, definition.defaultLabelMap) ||
        !sameValues(stored.channels, definition.channels) ||
        !sameValues(stored.domain, definition.domain) ||
        !sameValues(stored.scales, definition.scales) ||
        stored.field !== definition.field ||
        !sameValues(stored.sizeAreas ?? [], definition.sizeAreas ?? []) ||
        stored.title !== definition.title;
      next = changed
        ? next._withLegendConfig(kind, {
            ...retained,
            symbol,
            channels: definition.channels,
            scales: definition.scales,
            field: definition.field,
            ...(definition.defaultLabelMap === undefined ? {} : { defaultLabelMap: definition.defaultLabelMap }),
            ...(definition.combine === undefined ? {} : {combine: definition.combine, sizeAreas: definition.sizeAreas}),
            title: definition.title,
            domain: definition.domain
          })
        : next;
      const config = resolveEffectiveLegendBlockConfig(
        next,
        kind,
        next.guideConfigs.legend[kind]
      );
      next = reconcileLegendBlockTitleGraphic(next, kind,
        config.titleVisible !== false);
      if (kind === "series") {
        if (!sameValues(
          next.semanticSpec.guides.legend.series.scales,
          definition.scales
        )) {
          next = next.editSemantic({
            property: "guide.legend.series.scales",
            value: definition.scales
          });
        }
        if (next.semanticSpec.guides.legend.series.title !== definition.title) {
          next = next.editSemantic({
            property: "guide.legend.series.title",
            value: definition.title
          });
        }
      } else {
        if (next.semanticSpec.guides.legend[kind].scale !== definition.scales[0]) {
          next = next.editSemantic({
            property: `guide.legend.${kind}.scale`,
            value: definition.scales[0]
          });
        }
        if (next.semanticSpec.guides.legend[kind].title !== definition.title) {
          next = next.editSemantic({
            property: `guide.legend.${kind}.title`,
            value: definition.title
          });
        }
      }
      if (symbolChanged) {
        resolveLayout(next, config);
        next = reconcileCategoricalSymbols(next, stored, config);
      }
      if (config.border !== false) {
        next = next.rematerializeLegendBackground({ kind });
      }
      next = next
        .rematerializeLegendSymbols({ kind })
        .rematerializeLegendLabels({ kind });
      if (config.titleVisible !== false) {
        next = next.rematerializeLegendTitle({ kind });
      }
      const hasHighlight = Object.values(
        next.materializationConfigs.highlights ?? {}
      ).some(highlight => highlight.target === config.target);
      if (hasHighlight) next = next.rematerializeLegendHighlights({ kind });
    }
    if(next.guideConfigs.legend?.colorSize !== undefined) next=materializeColorSizeLegend(next,next.guideConfigs.legend.colorSize);
    for (const policy of legendResourcePolicies()) {
      if (
        policy.rematerializeOp !== undefined &&
        this.guideConfigs.legend?.[policy.kind] !== undefined
      ) {
        const config = resolveEffectiveLegendBlockConfig(
          next,
          policy.kind,
          next.guideConfigs.legend[policy.kind]
        );
        next = reconcileLegendBlockTitleGraphic(next, policy.kind,
          config.titleVisible !== false);
        next = next[policy.rematerializeOp]();
      }
    }
    const clipAnchors = Object.fromEntries(categoricalKinds.filter(kind => next.guideConfigs.legend[kind].clipHeight !== undefined)
      .map(kind => [kind, resolveLayout(next, resolveEffectiveLegendBlockConfig(next, kind, next.guideConfigs.legend[kind])).itemY]));
    if(next.guideConfigs.legend?.colorSize?.clipHeight!==undefined)clipAnchors.colorSize=resolveColorSizeLayout(next,next.guideConfigs.legend.colorSize).itemY;
    next=applyLegendClipGraphics(next,{force:true,anchors:clipAnchors});
    next=restoreLegendClipContext(next,oldClipContext);
    if (hasHorizontalLegendLane(next)) {
      next = next.rematerializeHorizontalLegendLane();
    }
    return next;
  })
);

export function resolveCategoricalLegendConfig(program, args = {}) {
  const layer = resolveTarget(program, args.target);
  const definition = resolveDefinition(
    program,
    layer,
    args.channels,
    args.title === false ? undefined : args.title,
    args.order === undefined ? undefined : normalizeLegendOrder(args.order)
  );
  const inferredSymbol = args.symbol === undefined || args.symbol === "auto";
  const options = normalizeOptions({ ...args,
    symbol: resolveLegendSymbol(
      program,
      layer,
      definition.channels,
      args.symbol,
      definition.kind
    )
  }, definition.kind, { internalSymbol: inferredSymbol, theme: program.materializationConfigs.theme });
  const config = {
    target: layer.id,
    ...definition,
    ...normalizeInitialLegendTitle(args.title, definition.title),
    inferredTitle: args.title === false || !Object.hasOwn(args, "title"),
    inferredSymbol,
    position: options.position,
    align: options.align,
    direction: options.direction,
    columns: options.columns,
    offset: options.offset,
    titlePosition: options.titlePosition,
    symbol: options.symbol,
    labels: options.labels,
    titleStyle: options.titleStyle,
    itemGap: options.itemGap,
    ...(options.rowPadding === undefined ? {} : {rowPadding:options.rowPadding}),
    ...(options.titlePadding === undefined ? {} : {titlePadding:options.titlePadding}),
    layout: options.layout,
    ...(options.clipHeight === undefined ? {} : {clipHeight:options.clipHeight}),
    ...(options.overflow === undefined ? {} : { overflow: options.overflow }),
    border: options.border
  };
  return config;
}

const BLOCK_IDENTITY = Object.freeze(["target", "kind", "channels", "scales", "field"]);

// The settings an earlier block was told are the ones that differ from what
// its own defaults give. They carry to the block that replaces it; the rest
// are the new block's defaults or this request's words.
function restateCategoricalLegend(program, earlier, earlierKind, config, args) {
  const defaults = resolveCategoricalLegendConfig(program, { target: earlier.target, channels: earlier.channels });
  const carried = resolveCategoricalLegendRevision(program, earlierKind, earlier, config.channels, { validateLayout: false }).config;
  const stated = key => Object.hasOwn(args, key) ||
    (["inferredTitle", "titleVisible"].includes(key) && Object.hasOwn(args, "title")) ||
    (key === "inferredSymbol" && Object.hasOwn(args, "symbol"));
  return { ...config, ...Object.fromEntries(Object.entries(carried).filter(([key]) =>
    !BLOCK_IDENTITY.includes(key) && !stated(key) && !sameGuideValue(earlier[key], defaults[key]))) };
}

export const createCategoricalLegend = /* @__PURE__ */ action(
  { op: "createCategoricalLegend", description: "Create one categorical legend block." },
  withGuideLayoutValidation(function (args = {}) {
    const config = resolveCategoricalLegendConfig(this, args);
    // A legend said for a mark's channels replaces the blocks that explained
    // only some of them. What the categorical block it replaces was told, and
    // this request does not state, the new block keeps.
    const covered = this.semanticSpec.guides.legend?.[config.kind] !== undefined ? []
      : Object.entries(this.guideConfigs.legend ?? {}).filter(([kind, earlier]) =>
        earlier.target === config.target &&
        legendBlockChannels(kind, earlier).every(channel => config.channels.includes(channel))).map(([kind]) => kind);
    if (covered.length > 0) {
      const kept = covered.find(kind => CATEGORICAL_LEGEND_KINDS.includes(kind));
      const restated = kept === undefined ? config : restateCategoricalLegend(this, this.guideConfigs.legend[kept], kept, config, args);
      const cleared = removeLegendKinds(this, covered);
      resolveLayout(cleared, restated);
      return createCategoricalLegendFromConfig(cleared, restated, args.order === undefined
        ? this.semanticSpec.guides.legend?.[kept]?.order : normalizeLegendOrder(args.order));
    }
    if (this.semanticSpec.guides.legend?.[config.kind] !== undefined) {
      const previous = this.guideConfigs.legend?.[config.kind];
      // A color-only line legend historically occupies the series slot. A
      // later independent dash encoding needs its own series owner; a matching
      // field instead extends the original categorical symbol, whether the
      // request names the new channels alone or with the ones shown. Only
      // newly requested channels qualify: repeated createLegend calls remain errors.
      const added = config.channels.filter(channel => !previous?.channels.includes(channel));
      const disjoint = added.length === config.channels.length;
      if (config.kind === "series" && previous?.target === config.target && added.length > 0 &&
          (disjoint || previous.channels.every(channel => config.channels.includes(channel)))) {
        if (previous.field === config.field) {
          const revision = resolveCategoricalLegendRevision(this, "series", previous,
            [...previous.channels, ...added]);
          resolveLayout(this, revision.config);
          return createCategoricalLegendFromConfig(removeLegendKinds(this, ["series"]),
            revision.config, revision.order);
        }
        if (disjoint && sameValues(previous.channels, ["color"]) &&
            this.semanticSpec.guides.legend?.color === undefined) {
          const revision = resolveCategoricalLegendRevision(this, "series", previous, ["color"], { preferredKind: "color" });
          if (revision.config.kind === "color") {
            let next = removeLegendKinds(this, ["series"]);
            next = createCategoricalLegendFromConfig(next, revision.config, revision.order);
            resolveLayout(next, config);
            return createCategoricalLegendFromConfig(next, config,
              args.order === undefined ? undefined : normalizeLegendOrder(args.order));
          }
        }
      }
      throw duplicateGuide(`createCategoricalLegend requires a missing legend for ${config.kind}.`, "editLegend", guideBinding(this, "legend", config.kind));
    }
    resolveLayout(this, config);
    return createCategoricalLegendFromConfig(this, config,
      args.order === undefined ? undefined : normalizeLegendOrder(args.order));
  })
);

function resolveRawLegendCreationPlan(program, args = {}, layers = program.semanticSpec.layers.map(layer => conditionalLegendLayer(layer)), internalChannels) {
  if (Object.hasOwn(args, "combine")) {
    validateLegendCombine(args.combine);
    if (["color-size","color-size-shape"].includes(args.combine)) {
      const config=resolveColorSizeConfig(program,args);
      const prepared=prepareLegendGroup(program,{...args,blockLayout:args.blockLayout??(["left","right"].includes(args.position??"right")?"column":"row")},config.target,{creation:true,nativeOffset:30});
      return {steps:[{op:"createColorSizeLegend",args}],finish:"always",legendGroup:{target:config.target,config:prepared.program.guideConfigs.legendGroups[config.target]}};
    }
    if (args.combine === "size-shape") return resolveSizeShapeCreation(program, args, layers, resolveRawLegendCreationPlan, internalChannels);
    const {combine: _combine, ...separate} = args;
    return resolveRawLegendCreationPlan(program, separate, layers);
  }
  validateOptionObject(args, undefined, "createLegend");
  const candidates = args.target === undefined ? layers : layers.filter(layer => layer.id === args.target);
  const independentMark = candidates.length === 1 &&
    ["area", "rect", "bar", "arc", "text", "rule", "tick", "geo"].includes(candidates[0].mark?.type);
  const seriesChannels = candidates.length === 1 && ["line", "point"].includes(candidates[0].mark?.type)
    ? ["color", "stroke", "shape", "strokeDash"].filter(channel => candidates[0].encoding?.[channel]?.scale !== undefined) : [];
  const independentSeries = new Set(seriesChannels.map(channel => candidates[0].encoding[channel].field)).size > 1;
  const inferredChannels = independentSeries ? seriesChannels : independentMark
    ? (candidates[0].mark.type === "geo" ? ["color", "size"] : ["color", "stroke"]).filter(channel => candidates[0].encoding?.[channel]?.scale !== undefined)
    : [];
  const channels = args.channels !== undefined ? args.channels
    : inferredChannels.length > 0 ? inferredChannels : undefined;
  if (args.channels === undefined && channels?.length > 0) {
    return resolveRawLegendCreationPlan(program, { ...args, channels }, layers);
  }
  if (channels !== undefined) validateLegendChannels(channels, "createLegend");
  // Independent appearance channels on cells, bars and arcs are separate
  // blocks. Mixed sampled channels likewise cannot use a categorical symbol.
  // Resolve each existing owner before any child action changes the program.
  const point = candidates.length === 1 && candidates[0].mark?.type === "point";
  const seriesMark = candidates.length === 1 && ["point", "line"].includes(candidates[0].mark?.type);
  const continuousChannel = channel => ["color", "stroke"].includes(channel) &&
    !["ordinal", "band", "point"].includes(findSemanticScale(program, candidates[0]?.encoding?.[channel]?.scale)?.type);
  const independentPoint = seriesMark && ((channels ?? []).some(continuousChannel) || new Set((channels ?? []).filter(channel => !["size", "opacity", "strokeWidth"].includes(channel))
    .map(channel => candidates[0].encoding?.[channel]?.field)).size > 1);
  if (channels?.length > 1 && (independentPoint || channels.some(c => ["opacity", "strokeWidth"].includes(c)) ||
      independentMark)) {
    const { representation, values, count, symbol, gradient, overflow, ...common } = args;
    const sampled = channels.filter(channel => ["opacity", "strokeWidth"].includes(channel));
    const primary = channels.filter(channel => !sampled.includes(channel));
    const primaryBlocks = new Map();
    for (const channel of primary.filter(channel => channel !== "size")) {
      const field = continuousChannel(channel) ? `channel:${channel}` : `field:${candidates[0]?.encoding?.[channel]?.field}`;
      if (!primaryBlocks.has(field)) primaryBlocks.set(field, []);
      primaryBlocks.get(field).push(channel);
    }
    const grouped = [...primaryBlocks.values()];
    if (primary.includes("size")) {
      const categorical = grouped.find(block => !block.some(continuousChannel));
      if (categorical) categorical.push("size");
      else grouped.push(["size"]);
    }
    const blocks = seriesMark ? [...grouped, ...sampled.map(channel => [channel])]
      : channels.map(channel => [channel]);
    const steps = blocks.flatMap(block => resolveRawLegendCreationPlan(program,
      block.includes("color") && (representation !== undefined || gradient !== undefined) ? { ...args, channels: block }
        : { ...common, channels: block,
          ...(block.some(continuousChannel) && gradient !== undefined ? { gradient } : {}),
          ...(block.some(channel => !["size", "opacity", "strokeWidth"].includes(channel) &&
            ["ordinal", "band", "point"].includes(findSemanticScale(program, candidates[0]?.encoding?.[channel]?.scale)?.type)) && overflow !== undefined ? { overflow } : {}),
          ...(block.some(channel => ["size", "opacity", "strokeWidth"].includes(channel)) && count !== undefined ? { count } : {}) }, layers).steps);
    return { steps, finish: "always" };
  }
  // Two independent sampled channels can remain when color becomes constant.
  // Their existing owners create separate blocks; there is no categorical block.
  if (channels === undefined && candidates.length === 1 &&
      isSizeLegendPoint(candidates[0]) && isOpacityLegendLayer(candidates[0]) &&
      !["color", "stroke", "shape", "strokeDash", "strokeWidth"].some(channel =>
        candidates[0].encoding?.[channel]?.scale !== undefined)) {
    const target = candidates[0].id;
    return { steps: [resolveStandaloneLegendStep({ ...args, target }, "size"),
      { op: "createOpacityLegend", args: { ...args, target } }], finish: "auto" };
  }
  const standalone = [
    ["size", isSizeLegendPoint, ["color", "stroke", "shape", "strokeDash", "opacity"]],
    ["strokeWidth", isStrokeWidthLegendLayer, args.target === undefined
      ? ["color", "stroke", "shape", "strokeDash", "size", "opacity"]
      : ["color", "stroke", "shape", "strokeDash", "opacity"]],
    ["opacity", isOpacityLegendLayer,
      ["color", "stroke", "shape", "strokeDash", "size"]]
  ];
  for (const [kind, eligible, otherChannels] of standalone) {
    const explicit = channels?.length === 1 && channels[0] === kind;
    const inferred = channels === undefined && candidates.filter(eligible).length === 1 &&
      !candidates.some(layer => otherChannels.some(channel => layer.encoding?.[channel]?.scale !== undefined));
    if (explicit || inferred) {
      const step = kind === "opacity" ? { op: "createOpacityLegend", args }
        : resolveStandaloneLegendStep(args, kind);
      return { steps: [step], finish: "auto" };
    }
  }
  const continuousColorCandidates = candidates.filter(layer => {
    const encoding = CONTINUOUS_COLOR_MARK_TYPES.includes(layer.mark?.type)
      ? layer.encoding?.color
      : undefined;
    const scale = findSemanticScale(program, encoding?.scale);
    return isContinuousColorScaleType(scale?.type);
  });
  const continuousColor = requestedCandidate(
    program, args.target, continuousColorCandidates
  );
  if (args.representation !== undefined && channels !== undefined && channels.length > 1) {
    if (!continuousColor || !channels.includes("color")) throw new Error("Legend representation requires selected continuous color.");
    const { representation, values, count, symbol, gradient, ...common } = args;
    const steps = channels.flatMap(channel => resolveRawLegendCreationPlan(program,
      channel === "color" ? { ...args, channels: [channel] }
        : { ...common, channels: [channel] }, layers).steps);
    return { steps, finish: "always" };
  }
  // A gradient explains the colour alone: the layer's other legend channels
  // (a size field beside a quantitative colour) are explained by blocks of
  // their own, as when the author names them.
  const besideGradient = channels === undefined && continuousColor && seriesMark
    ? ["size", "opacity", "strokeWidth"].filter(channel => continuousColor.encoding?.[channel]?.scale !== undefined) : [];
  if (besideGradient.length > 0) {
    return resolveRawLegendCreationPlan(program, { ...args, channels: ["color", ...besideGradient] }, layers);
  }
  if (
    (channels?.length === 1 && channels[0] === "color" && continuousColor) ||
    (channels === undefined && continuousColor)
  ) {
    return { steps: [{ op: "createGradientLegend", args }], finish: "auto" };
  }
  const intervalColorCandidates = candidates.filter(layer => {
    const encoding = CONTINUOUS_COLOR_MARK_TYPES.includes(layer.mark?.type) ? layer.encoding?.color : undefined;
    const scale = findSemanticScale(program, encoding?.scale);
    return ["quantize", "quantile", "threshold"].includes(scale?.type);
  });
  if (
    (channels?.length === 1 && channels[0] === "color" &&
      intervalColorCandidates.length > 0) ||
    (channels === undefined && intervalColorCandidates.length > 0)
  ) {
    return { steps: [{ op: "createIntervalLegend", args }], finish: "auto" };
  }
  const continuousStrokeCandidates = candidates.filter(layer => {
    const scale = findSemanticScale(program, layer.encoding?.stroke?.scale);
    return isContinuousColorScaleType(scale?.type);
  });
  const continuousStroke = requestedCandidate(
    program,
    args.target,
    continuousStrokeCandidates
  );
  if (
    (channels?.length === 1 && channels[0] === "stroke" && continuousStroke) ||
    (channels === undefined && continuousStroke &&
      !["color", "shape", "strokeDash", "size", "opacity", "strokeWidth"].some(
        channel => continuousStroke.encoding?.[channel]?.scale !== undefined
      ))
  ) {
    return {
      steps: [{ op: "createStrokeGradientLegend", args: {
        ...args,
        channels: ["stroke"]
      } }],
      finish: "auto"
    };
  }
  const intervalStrokeCandidates = candidates.filter(layer => {
    const scale = findSemanticScale(program, layer.encoding?.stroke?.scale);
    return ["quantize", "quantile", "threshold"].includes(scale?.type);
  });
  if (
    (channels?.length === 1 && channels[0] === "stroke" &&
      intervalStrokeCandidates.length > 0) ||
    (channels === undefined && intervalStrokeCandidates.length === 1)
  ) {
    return {
      steps: [{ op: "createStrokeIntervalLegend", args: {
        ...args,
        channels: ["stroke"]
      } }],
      finish: "auto"
    };
  }
  const wantsShape = channels?.includes("shape") === true;
  const wantsSize = channels?.includes("size") === true;
  const pointCandidates = candidates.filter(layer =>
    layer.mark?.type === "point" &&
    (channels === undefined
      ? ["color", "shape"].some(channel => layer.encoding?.[channel]?.scale !== undefined)
      : (wantsShape || wantsSize) && channels.every(channel =>
        ["color", "stroke", "shape", "size"].includes(channel) && layer.encoding?.[channel]?.scale !== undefined))
  );
  const requestedPoint = requestedCandidate(program, args.target, pointCandidates);
  const inferredSize = channels === undefined && pointCandidates.some(isSizeLegendPoint);
  if ((wantsSize || inferredSize) && requestedPoint === undefined) {
    throw new Error("Combined size legend requires one eligible point mark or an explicit target.");
  }
  if (requestedPoint !== undefined) {
    if (Object.hasOwn(args, "values")) {
      throw annotateError(new Error(
        "Combined and categorical legends require a channel block selector for exact values."
      ), { code: "invalid-option", reason: "block-option", optionPath: "values", use: "editLegendBlock" });
    }
    const { count, ...categoricalArgs } = args;
    const combined = requestedPoint.encoding?.size?.scale !== undefined &&
      (channels === undefined || wantsSize);
    if (count !== undefined && !combined) {
      throw new Error("Legend count requires a selected size legend.");
    }
    if (combined && categoricalArgs.layout === "legacy-bottom") {
      throw new Error('Combined size legends require layout "edge".');
    }
    const inferredChannels = ["color", "stroke", "shape"].filter(
      channel => requestedPoint.encoding?.[channel]?.scale !== undefined
    );
    const { format: sizeFormat, ...categoricalLabels } = categoricalArgs.labels ?? {};
    if (!combined && sizeFormat !== undefined && sizeFormat !== "auto") {
      throw new Error("Categorical legend labels do not accept format.");
    }
    const steps = [{ op: "createCategoricalLegend", args: {
      ...categoricalArgs,
      ...(categoricalArgs.labels === undefined ? {} : { labels: categoricalLabels }),
      target: requestedPoint.id,
      channels: channels?.filter(channel => channel !== "size") ?? inferredChannels
    } }];
    if (combined) steps.push({ op: "createSizeLegend", args: {
      target: requestedPoint.id,
      ...(count === undefined ? {} : { count }),
      ...(categoricalArgs.overflow !== undefined &&
        findSemanticScale(program, requestedPoint.encoding.size.scale)?.type === "ordinal"
        ? { overflow: categoricalArgs.overflow } : {}),
      ...(categoricalArgs.labels === undefined ? {} : { labels: {
        ...(categoricalArgs.labels.offset === undefined ? {} : { offset: categoricalArgs.labels.offset }),
        ...(sizeFormat === undefined ? {} : { format: sizeFormat })
      } }),
      inheritAppearance: true
    } });
    // Validate both content owners before any component action starts.
    resolveCategoricalLegendConfig(program, steps[0].args);
    if (combined) {
      const size = resolveSizeLegendConfig(program, steps[1].args);
      const existing = program.guideConfigs.legend?.size;
      if (existing !== undefined && existing.target !== size.target) {
        throw new Error("Combined point series legend requires the active size legend to share its target.");
      }
      if (existing !== undefined && count !== undefined &&
        readLegendSampling(existing).count !== count) {
        throw stepRequired(`Existing size legend count must be edited before recreating the categorical block: editLegend({ target: "${existing.target}", channel: "size", count: ${count} }).`,
          { use: "editLegend", target: existing.target });
      }
    }
    return { steps, combined, finish: combined ? "always" : "auto" };
  }
  return { steps: [{ op: "createCategoricalLegend", args }], finish: "auto" };
}

export function resolveLegendCreationPlan(program, args = {}, layers = program.semanticSpec.layers.map(layer => conditionalLegendLayer(layer)), internalChannels) {
  layers = layers.map(layer => conditionalLegendLayer(layer, args.target === undefined || args.target === layer.id
    ? args.channels ?? Object.keys(layer.conditionals ?? {}) : []));
  validateLegendGroupOptions(args);
  const { blockLayout: _layout, at: _at, alongOffset: _along, ...raw } = args;
  const groups = program.guideConfigs.legendGroups ?? {};
  if (Object.keys(groups).length > 0 && raw.position === undefined) {
    const target = creationLegendTarget(program, args);
    const placement = groups[target]?.placement;
    if (placement?.position !== undefined) {
      raw.position = placement.position;
      raw.align = args.align ?? placement.align;
      raw.offset = args.offset ?? placement.offset;
    }
  }
  if (raw.position === undefined && args.direction === "horizontal" &&
      (args.at !== undefined || Object.keys(groups).length > 0)) raw.position = "top";
  const initial = resolveRawLegendCreationPlan(program, raw, layers, internalChannels);
  if (args.overflow?.summarySymbol !== undefined && !initial.steps.some(step => step.op === "createCategoricalLegend")) {
    throw new Error("Legend overflow.summarySymbol requires a categorical line-only sample recipe.");
  }
  const inherited = Object.keys(program.guideConfigs.legendGroups ?? {}).length > 0;
  const corner = PLOT_LEGEND_POSITIONS.includes(args.position) &&
    (initial.steps.length > 1 || initial.steps[0]?.op !== "createCategoricalLegend" ||
      Object.keys(program.guideConfigs.legend ?? {}).length > 0);
  if (args.blockLayout === undefined && args.at === undefined && args.alongOffset === undefined && !inherited && !corner) return initial;
  const target = creationLegendTarget(program, args);
  const first = initial.steps[0];
  const nativeOffset = program.guideConfigs.legendGroups?.[target] !== undefined ? 30 : first?.op === "createCategoricalLegend"
    ? resolveCategoricalLegendConfig(program, first.args).offset
    : first?.op === "createSizeLegend" ? resolveSizeLegendConfig(program, first.args).offset : 30;
  const prepared = prepareLegendGroup(program, args, target, { creation: true, corner, nativeOffset });
  if (!prepared.grouped) return initial;
  if (prepared.options.position === undefined && raw.position !== undefined) {
    prepared.options.position = raw.position;
  }
  return { ...resolveRawLegendCreationPlan(prepared.program, prepared.options, layers, internalChannels),
    legendGroup: { target, config: prepared.program.guideConfigs.legendGroups[target] } };
}

const STEP_CONTENT_OPTIONS = new Set(["target", "channels", "inheritAppearance"]);

// A step whose channels a block of another kind already explains revises it.
function explainingBlock(program, step) {
  const name = /^create(\w+)Legend$/.exec(step.op)?.[1] ?? "";
  const kind = name.charAt(0).toLowerCase() + name.slice(1);
  if (kind === "colorSize") return undefined;
  let channels;
  try { channels = legendBlockChannels(kind); } catch { return undefined; }
  let target = step.args?.target;
  if (target === undefined) {
    try { target = creationLegendTarget(program, { channels }); } catch { return undefined; }
  }
  const found = Object.entries(program.guideConfigs.legend ?? {}).find(([other, config]) => other !== kind &&
    config.target === target && channels.every(channel => legendBlockChannels(other, config).includes(channel)));
  return found === undefined ? undefined : { target, channel: channels[0] };
}

export function applyLegendCreationPlan(program, plan) {
  if (plan.steps.length === 0) return program;
  let next = plan.legendGroup === undefined ? program : program._withMaterializationConfig(
    ["guides", "legendGroups", plan.legendGroup.target], plan.legendGroup.config);
  for (const step of plan.steps) {
    const existingSize = next.guideConfigs.legend?.size;
    if (plan.combined && existingSize !== undefined && step.op === "createCategoricalLegend") {
      next = next._withLegendConfig("size", { ...existingSize, inheritPosition: true });
    }
    const explained = explainingBlock(next, step);
    if (explained !== undefined) {
      const said = Object.fromEntries(Object.entries(step.args ?? {}).filter(([key]) => !STEP_CONTENT_OPTIONS.has(key)));
      if (Object.keys(said).length > 0) next = next.editLegend({ ...said, ...explained });
      continue;
    }
    // The plan already validated that a retained size block is compatible.
    if (!(plan.combined && step.op === "createSizeLegend" && existingSize !== undefined)) {
      next = step.op === "createColorSizeLegend" ? createColorSizeLegendFromConfig(next,resolveColorSizeConfig(next,step.args)) : next[step.op](step.args);
    }
  }
  return plan.finish === "always" ? next.rematerializeLegend()
    : plan.finish === "auto" ? finishLegend(next) : next;
}

/**
 * Creates the legends a plan describes, complete. Every path that makes a
 * legend — createLegend, a create action's guides, a legend that follows an
 * appended encoding — ends here, so they all make the same legend.
 */
export function createLegendFromPlan(program, plan, args = {}) {
  return restoreCreatedLegendChannels(recordLegendOffsetIntent(program, applyLegendCreationPlan(program, plan), args, { creation: true }));
}

// A combination of channels the mark's legend already shows revises it, as
// editLegend({ combine }) does.
function combinationRevision(program, args) {
  if (!Object.hasOwn(args, "combine")) return undefined;
  validateLegendCombine(args.combine);
  let target;
  try {
    target = creationLegendTarget(program, args);
  } catch {
    return undefined;
  }
  const blocks = Object.entries(program.guideConfigs.legend ?? {}).filter(([, config]) => config.target === target);
  const own = blocks.flatMap(([kind, config]) => legendBlockChannels(kind, config));
  const combined = LEGEND_COMBINATION_CHANNELS[args.combine];
  if (combined === undefined) {
    if (!blocks.some(([, config]) => Object.hasOwn(LEGEND_COMBINATION_CHANNELS, config.combine))) return undefined;
  } else {
    const overlapping = blocks.filter(([kind, config]) => legendBlockChannels(kind, config).some(channel => combined.includes(channel)));
    if (overlapping.length === 0) return undefined;
    if (args.combine === "size-shape" && overlapping.every(([kind, config]) => kind !== "series" &&
      legendBlockChannels(kind, config).every(channel => combined.includes(channel)))) return undefined;
    prepareLegendGroup(program, { ...args, blockLayout: args.blockLayout ??
      (["left", "right"].includes(args.position ?? "right") ? "column" : "row") }, target, { creation: true });
  }
  // The edit's channels are the whole content: only added ones are stated.
  const { channels: requested = [], ...rest } = args;
  return requested.some(channel => !own.includes(channel) && !combined?.includes(channel))
    ? { ...rest, target, channels: [...new Set([...own, ...requested])] } : { ...rest, target };
}

export const createLegend = /* @__PURE__ */ action(
  { op: "createLegend", description: "Create an inferred legend for selected channels." },
  withGuideLayoutValidation(function (args = {}) {
    const revision = combinationRevision(this, args);
    if (revision !== undefined) return this.editLegend(revision);
    return createLegendFromPlan(this, resolveLegendCreationPlan(this, args), args);
  })
);

export const removeCategoricalLegend = /* @__PURE__ */ action(
  {
    op: "removeCategoricalLegend",
    description: "Remove the active categorical legend and its concrete components."
  },
  withGuideLayoutValidation(function (args = {}) {
    noOptions(args, "removeCategoricalLegend");
    const entries = ["series", "color", "stroke"]
      .filter(kind => this.guideConfigs.legend?.[kind] !== undefined);
    if (entries.length === 0) return this;
    if (entries.length !== 1) {
      throw new Error("removeCategoricalLegend requires one active categorical legend.");
    }
    const kind = entries[0];
    const prefix = `${kind}Legend`;
    const targets = Object.keys(this.graphicSpec.objects)
      .filter(id => id.startsWith(prefix));
    let next = this.editSemantic({
      property: `guide.legend.${kind}`,
      remove: true
    });
    for (const target of targets) {
      next = next.editGraphics({ target, remove: true });
    }
    return next._withoutMaterializationConfig(["guides", "legend", kind]);
  })
);
import { CONTINUOUS_COLOR_MARK_TYPES } from "../../../../core/vocabulary.js";
