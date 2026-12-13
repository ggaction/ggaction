import { validateUserId } from "../core/identifiers.js";
import { findDataset, observationDataset } from "../selectors/datasets.js";
import { resolveEligibleLayer } from "../selectors/layers.js";
import { findScaleConsumers } from "./scales/consumers/index.js";
import { CATEGORY_ORDER_CHANNELS } from "../grammar/categoryOrder.js";

export function resolveCategoryOrderAssignment(program, args, operation, { activeOnly = false } = {}) {
  if (args.channel !== undefined && !CATEGORY_ORDER_CHANNELS.includes(args.channel)) {
    throw new Error(`${operation} channel must be x, y, or theta.`);
  }
  const requested = args.target === undefined
    ? undefined
    : validateUserId(args.target, "Mark id");
  const channels = args.channel === undefined ? CATEGORY_ORDER_CHANNELS : [args.channel];
  const eligible = (candidate, channel) => {
    const encoding = candidate.encoding?.[channel];
    return ["nominal", "ordinal"].includes(encoding?.fieldType) &&
      typeof encoding.field === "string" && encoding.scale !== undefined &&
      (!activeOnly || encoding.categoryOrder !== undefined);
  };
  const layer = resolveEligibleLayer(program, {
    target: requested,
    label: "categorical position mark",
    predicate: candidate => channels.some(channel => eligible(candidate, channel))
  });
  // The channel may be omitted when the mark has one categorical position.
  const matching = channels.filter(channel => eligible(layer, channel));
  const ordered = matching.filter(channel => layer.encoding[channel].categoryOrder !== undefined);
  const resolved = matching.length === 1 ? matching
    : operation === "removeCategoryOrder" && ordered.length === 1 ? ordered : matching;
  if (resolved.length !== 1) {
    throw new Error(
      `${operation} channel is ambiguous for mark "${layer.id}"; provide channel (${matching.join(" or ")}).`
    );
  }
  const channel = resolved[0];
  const encoding = layer.encoding[channel];
  const dataset = findDataset(program, layer.data);
  if (dataset === undefined) {
    throw new Error(`Mark "${layer.id}" requires an existing dataset.`);
  }
  const consumers = findScaleConsumers(program, encoding.scale);
  // Layers of one statistical plot read different summaries of the same rows
  // (a box and its outliers): they share one category order.
  const observed = value => observationDataset(program, value)?.id;
  const incompatible = consumers.find(consumer =>
    consumer.layer.id !== layer.id &&
    (consumer.encoding.field !== encoding.field || (consumer.layer.data !== layer.data &&
      observed(findDataset(program, consumer.layer.data)) !== observed(dataset)))
  );
  if (incompatible !== undefined) {
    throw new Error(
      `Category order scale "${encoding.scale}" has an incompatible shared consumer.`
    );
  }
  return { layer, encoding, dataset, channel };
}

