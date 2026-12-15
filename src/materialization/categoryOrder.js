import { annotateError } from "../core/diagnostics.js";
import { hasAction } from "../core/programActions.js";
import { validateUserId } from "../core/identifiers.js";
import { findDataset, observationDataset } from "../selectors/datasets.js";
import { findLayer, resolveEligibleLayer } from "../selectors/layers.js";
import { ownership } from "../selectors/markOwners.js";
import { findScaleConsumers } from "./scales/consumers/index.js";
import { CATEGORY_ORDER_CHANNELS, DATA_ORDERED_MARK_TYPES } from "../grammar/categoryOrder.js";

export function resolveCategoryOrderAssignment(program, args, operation, { activeOnly = false } = {}) {
  if (args.channel !== undefined && !CATEGORY_ORDER_CHANNELS.includes(args.channel)) {
    // A legend's categories are the colour scale's domain, ordered there.
    const scaled = ["color", "stroke", "shape", "strokeDash"].includes(args.channel);
    const editor = scaled ? `edit${args.channel[0].toUpperCase()}${args.channel.slice(1)}Scale` : undefined;
    const legend = scaled ? ` The ${args.channel} categories are ordered by the scale's domain: ${editor}({ domain: [...] }).` : "";
    throw annotateError(new Error(`${operation} channel must be x, y, or theta.${legend}`),
      { code: "invalid-option", reason: "channel", optionPath: "channel", candidates: [...CATEGORY_ORDER_CHANNELS],
        ...(scaled && hasAction(program, editor) ? { use: editor } : {}) });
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
  // A kind drawn in row order is refused by name, not passed over.
  const dataOrdered = candidate => DATA_ORDERED_MARK_TYPES.includes(candidate?.mark?.type);
  const fixed = requested === undefined
    ? program.semanticSpec.layers.filter(candidate => channels.some(channel => eligible(candidate, channel)))
    : [findLayer(program, requested)].filter(candidate => candidate !== undefined);
  if (!activeOnly && fixed.length > 0 && fixed.every(dataOrdered)) {
    const layer = fixed[0];
    throw annotateError(new Error(
      `${operation} cannot order the categories of "${layer.id}": ${layer.mark.type === "ohlc" ? "an OHLC" : `a ${layer.mark.type}`} plot draws them in the order of its rows. ` +
      `Order the rows, or set the positions with editXScale({ target: "${layer.id}", domain }).`
    ), { code: "incompatible-resource", reason: "data-order", resourceId: layer.id, use: "editXScale", target: layer.id });
  }
  const named = requested === undefined || args.channel === undefined ? undefined : findLayer(program, requested);
  if (named !== undefined && !activeOnly && !eligible(named, args.channel)) {
    const others = CATEGORY_ORDER_CHANNELS.filter(channel => eligible(named, channel));
    if (others.length > 0) {
      throw annotateError(new Error(
        `Unknown categorical position mark target "${requested}" on channel "${args.channel}". ` +
        `Its categories are on ${others.join(" and ")}: omit channel or pass channel: "${others[0]}".`
      ), { code: "invalid-option", reason: "channel", candidates: others });
    }
  }
  const layer = resolveEligibleLayer(program, {
    target: requested,
    label: "categorical position mark",
    ...(operation === "removeCategoryOrder" ? { current: null } : {}),
    predicate: candidate => !dataOrdered(candidate) && channels.some(channel => eligible(candidate, channel))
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
  // So do the members of one plot whatever each currently reads: a filtered
  // box keeps its outliers in a dataset of their own.
  const owners = ownership(program);
  const plotOf = id => {
    const seen = new Set();
    let current = id;
    while (owners.has(current) && !seen.has(current)) { seen.add(current); current = owners.get(current); }
    return current;
  };
  const incompatible = consumers.find(consumer =>
    consumer.layer.id !== layer.id &&
    (consumer.encoding.field !== encoding.field || (consumer.layer.data !== layer.data &&
      plotOf(consumer.layer.id) !== plotOf(layer.id) &&
      observed(findDataset(program, consumer.layer.data)) !== observed(dataset)))
  );
  if (incompatible !== undefined) {
    throw new Error(
      `Category order scale "${encoding.scale}" has an incompatible shared consumer.`
    );
  }
  return { layer, encoding, dataset, channel };
}

