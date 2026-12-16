import { annotateError, unresolvedResource } from "../../../../core/diagnostics.js";
import { geoFeatureDataset } from "../../../../materialization/geo/featureDataset.js";
import { conditionalLegendLayer } from "../../../../materialization/legendEncodings.js";
import { resolveSizeShapeMapping } from "../../../../grammar/legendCombinations.js";
import { requireDataset, unfilteredMarkDataset, fieldTitle } from "../../../../selectors/datasets.js";
import { readNominalField } from "../../../../grammar/scales/fields.js";
import { resolveLegendOrderDomain } from "../../../../grammar/categoryOrder.js";
import { validateUserId } from "../../../../core/identifiers.js";
import {
  sameOrderedValues,
  validateGeneratedItemLimit
} from "../../../../core/validation.js";
import { CHANNELS } from "./options.js";
import { nonEmptyString } from "./validation.js";
import { findLegendLayer as findLayer } from "../../../../materialization/legendEncodings.js";
import { findSemanticScale } from "../../../../selectors/scales.js";
import { horizonLegendPresentation } from "../../../../grammar/horizon.js";
import { visibilityLegendDataset } from "../../../../materialization/markVisibility.js";

function isCategoricalTarget(layer) {
  if (["line", "point"].includes(layer?.mark?.type)) {
    return CHANNELS.some(
      channel => layer.encoding?.[channel]?.scale !== undefined
    );
  }
  return ["bar", "area", "arc", "rect", "rule", "tick", "text", "pyramid", "ohlc", "waterfall", "geo", "trail", "table"].includes(
    layer?.mark?.type
  ) && ["color", "stroke"].some(
    channel => layer.encoding?.[channel]?.scale !== undefined
  );
}

export function resolveTarget(program, requested) {
  if (requested !== undefined) {
    const id = validateUserId(requested, "Legend target id");
    const layer = findLayer(program, id);
    if (!isCategoricalTarget(layer)) {
      const candidates = program.semanticSpec.layers.map(layer => conditionalLegendLayer(layer)).filter(isCategoricalTarget);
      throw annotateError(new Error(`Unknown categorical legend target "${id}".`), {
        code: layer === undefined ? "missing-resource" : "incompatible-resource", reason: layer === undefined ? "missing-resource" : "unsupported-request",
        resourceId: id, optionPath: "target", candidates: candidates.map(candidate => candidate.id),
        ...(layer !== undefined && candidates.length === 0 ? { use: "encodeColor", target: id } : {})
      });
    }
    return layer;
  }

  const current = findLayer(program, program.context.currentMark);
  if (isCategoricalTarget(current)) return current;
  const candidates = program.semanticSpec.layers.map(layer => conditionalLegendLayer(layer)).filter(isCategoricalTarget);
  if (candidates.length === 0) {
    throw annotateError(new Error(
      "createLegend found no mark with a color or stroke encoding to describe. Add one first, for example encodeColor({ field })."
    ), { code: "missing-resource", reason: "missing-resource", resource: "legend", use: "encodeColor" });
  }
  if (candidates.length !== 1) {
    throw unresolvedResource("createLegend requires target when the categorical mark is ambiguous.",
      candidates.map(layer => layer.id), { optionPath: "target" });
  }
  return candidates[0];
}

export const sameValues = sameOrderedValues;

function resolveLegendKind(program, layer, requestedChannels) {
  if (sameValues(requestedChannels, ["stroke"])) return "stroke";
  if (["bar", "area", "arc", "rect", "text", "pyramid", "ohlc", "waterfall", "geo", "trail", "table"].includes(layer.mark.type)) return "color";
  if (
    sameValues(requestedChannels, ["color"]) &&
    (layer.mark.type === "point" || program.guideConfigs.legend?.color?.target === layer.id ||
      (program.guideConfigs.legend?.series?.target === layer.id &&
       program.guideConfigs.legend.series.field !== layer.encoding.color?.field))
  ) {
    return "color";
  }
  return "series";
}

function resolveOrdinalScales(program, scaleIds) {
  const scales = scaleIds.map(id => {
    const semantic = findSemanticScale(program, id);
    const concrete = program.resolvedScales[id];
    if (semantic?.type !== "ordinal" || concrete?.type !== "ordinal") {
      throw new Error(`Legend requires resolved ordinal scale "${id}".`);
    }
    if (!Array.isArray(concrete.domain) || concrete.domain.length === 0) {
      throw new Error(`Legend scale "${id}" requires a non-empty domain.`);
    }
    validateGeneratedItemLimit(
      concrete.domain.length,
      "Categorical legend item count"
    );
    return concrete;
  });
  if (scales.slice(1).some(scale => scale.domain.length !== scales[0].domain.length ||
      scale.domain.some(value => !scales[0].domain.some(other => Object.is(value, other))))) {
    throw new Error("Combined legend scales must contain the same domain values.");
  }
  return { scales, domain: scales[0].domain };
}

export function resolveDefinition(program, layer, requestedChannels, requestedTitle, order, preferredKind) {
  const channels = requestedChannels ?? CHANNELS.filter(
    channel => layer.encoding?.[channel]?.scale !== undefined
  );
  const sizeShape = channels?.length === 2 && channels.includes("size") && channels.includes("shape");
  if (sizeShape && (layer.mark.type !== "point" || !["nominal", "ordinal"].includes(layer.encoding.size?.fieldType))) {
    throw new Error("Combined size-shape requires one categorical point owner.");
  }
  const kind = preferredKind ?? resolveLegendKind(program, layer, channels);
  if (
    !Array.isArray(channels) ||
    channels.length === 0 ||
    !channels.every(channel => CHANNELS.includes(channel) || sizeShape && channel === "size") ||
    new Set(channels).size !== channels.length
  ) {
    throw new Error(
      "Legend channels must be a non-empty unique color/strokeDash/shape array."
    );
  }
  if (["color", "stroke"].includes(kind) && !sameValues(channels, [kind])) {
    throw new Error(`${kind} legends currently support only the ${kind} channel.`);
  }

  const encodings = channels.map(channel => {
    const encoding = layer.encoding?.[channel];
    if (encoding?.scale === undefined) {
      throw new Error(`Legend target does not encode channel "${channel}".`);
    }
    return { channel, encoding };
  });
  const fields = new Set(encodings.map(item => item.encoding.field));
  if (fields.size !== 1) {
    throw new Error("Combined legend channels must encode the same field.");
  }
  const scales = encodings.map(item => item.encoding.scale);
  const resolved = resolveOrdinalScales(program, scales);
  const field = [...fields][0];
  const dataset = layer.mark.type === "geo" ? geoFeatureDataset(program, layer) : requireDataset(program, layer.data);
  const transform = dataset.transform?.[0];
  const horizon = field === transform?.as?.color ? horizonLegendPresentation(transform) : undefined;
  let linked;
  if (order?.channel !== undefined) {
    const position = layer.encoding?.[order.channel];
    if (!["nominal", "ordinal"].includes(position?.fieldType) || position.field !== field) {
      throw new Error("Linked legend order requires the same categorical field on its target.");
    }
    linked = program.resolvedScales[position.scale]?.domain;
  }
  return {
    kind,
    channels,
    scales,
    field,
    title: nonEmptyString(requestedTitle ?? horizon?.title ?? fieldTitle(program, dataset, field), "Legend title"),
    ...(horizon === undefined ? {} : { defaultLabelMap: horizon.labelMap }),
    domain: resolveLegendOrderDomain(resolved.domain, order, linked,
      order?.values === undefined ? undefined : readNominalField((layer.mark.type === "geo" ? dataset : visibilityLegendDataset(program, layer, channels)).values, field),
      order?.values === undefined ? undefined : [...new Set([...resolved.domain, ...readNominalField((layer.mark.type === "geo" ? dataset : unfilteredMarkDataset(program, layer)).values, field)])]),
    ...(sizeShape ? {combine:"size-shape",...resolveSizeShapeMapping({layer,
      scales:program.resolvedScales,order,rows:visibilityLegendDataset(program,layer,channels).values})} : {})
  };
}

export function resolveCurrentDefinition(program, config) {
  const layer = findLayer(program, config.target);
  if (layer === undefined) {
    throw new Error(`Unknown categorical legend target "${config.target}".`);
  }
  const guide = program.semanticSpec.guides.legend?.[config.kind];
  if (guide === undefined) {
    throw new Error("Legend rematerialization requires semantic guide state.");
  }
  const channels = config.kind === "series" ? guide.channels : [config.kind];
  return resolveDefinition(
    program,
    layer,
    channels,
    config.inferredTitle === true ? undefined : guide.title,
    guide.order
  );
}
