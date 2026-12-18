import { annotateError } from "../../core/diagnostics.js";
import { applyThemePatternPalette } from "../theme/palettes.js";
import { MARK_SELECTOR_KEYS } from "../../grammar/markSelection.js";
import { FILTER_CONDITION_WORDS, selectorConditionWords } from "../../grammar/conditionWords.js";
import { combineSelectionKeys, SELECTION_SET_MODES } from "../../grammar/selectionSet.js";
import { rebindConditionalInputs, orderConditionalMarkIds } from "../../materialization/conditionalState.js";
import { applyLayerDataRematerialization } from "../../materialization/dependencies.js";
import { requireDataset } from "../../selectors/datasets.js";
import { highlightTargets } from "../../selectors/selectionTargets.js";
import { storedSelectionSelector } from "../../selectors/selectionResources.js";
import { writeSelectionState, linkSelectionOwner } from "./resources.js";
import { action, closedAction } from "../../core/action.js";
import { duplicateIdError, noChange, nothingThere, withGuidance } from "../../core/diagnostics.js";
import { authoredStateNotKept } from "../../core/authoredState.js";
import { validateUserId } from "../../core/identifiers.js";
import { isPlainObject } from "../../core/immutable.js";
import { validateKeys, validateWorkLimit } from "../../core/validation.js";
import { validatePointShape } from "../../grammar/pointShapes.js";
import { collectResourceReferences } from "../../core/resourceReferences.js";
import { findLayer, resolveEligibleLayer } from "../../selectors/layers.js";
import { collectGraphicSubtreeIds } from "../../grammar/schemas/graphicTree.js";
import { isSourceOwnedText } from "../../grammar/text.js";
import { transformPointHighlightChild } from "../../materialization/selection/point.js";
import {
  transformPathHighlightProperties,
  transformRuleHighlightProperties
} from "../../materialization/selection/path.js";
import {
  resolveMarkSelection,
  resolveSelectionCreationId,
  resolveStoredSelection
} from "../../materialization/selection/state.js";
import {
  findSelectionPolicy,
  requireSelectionPolicy
} from "../../materialization/selection/policies/index.js";
import {
  normalizeDimOthers,
  highlightSourceProperties,
  validateUnitInterval
} from "../../materialization/selection/styles.js";
import {
  normalizeThemeState,
  resolveEffectiveThemeTokens
} from "../theme/state.js";

const NAMED_SELECTOR_KEYS = Object.freeze([...MARK_SELECTOR_KEYS, "where", "region", "screenPolygon", "screenAngles"]);
const SELECT_OPTIONS = Object.freeze(["id", "target", ...NAMED_SELECTOR_KEYS]);
const EDIT_SELECTION_OPTIONS = Object.freeze(["selection", "mode", ...NAMED_SELECTOR_KEYS]);
const REMOVE_SELECTION_OPTIONS = Object.freeze(["selection"]);
// A condition is said inline (`select`), by a stored selection's id, or flat
// in the words filterMarks and filterData read (conditionWords.js).
const HIGHLIGHT_CONDITION_WORDS = Object.freeze([...MARK_SELECTOR_KEYS, ...FILTER_CONDITION_WORDS]);
const HIGHLIGHT_OPTIONS = Object.freeze([
  "id", "target", "select", "selection", "color", "opacity", "fill",
  "stroke", "strokeWidth", "strokeDash", "shape", "size", "offset",
  "dimOthers", "bringToFront", "fontSize", ...HIGHLIGHT_CONDITION_WORDS
]);

// The flat condition words of a highlight request, gathered as its `select`.
function inlineSelect(args) {
  const words = HIGHLIGHT_CONDITION_WORDS.filter(word => Object.hasOwn(args, word) && args[word] !== undefined);
  if (words.length === 0) return args;
  if (args.select !== undefined || args.selection !== undefined) {
    throw annotateError(new Error(`highlightMarks states its condition once: ${words.join(", ")} restate ${args.select !== undefined ? "select" : "selection"}.`),
      { code: "invalid-value", reason: "bad-value", optionPath: words[0], candidates: ["select", "selection"] });
  }
  const rest = Object.fromEntries(Object.entries(args).filter(([word]) => !HIGHLIGHT_CONDITION_WORDS.includes(word)));
  return { ...rest, select: selectorConditionWords(Object.fromEntries(words.map(word => [word, args[word]]))) };
}
const INTERNAL_SELECTION_OPTIONS = Object.freeze(["selection", "style", "keys"]);
const INTERNAL_DIM_OPTIONS = Object.freeze(["selection", "opacity", "keys"]);
const INTERNAL_ORDER_OPTIONS = Object.freeze(["selection", "keys"]);
const REMATERIALIZE_OPTIONS = Object.freeze(["target", "highlights"]);

function selectorFrom(args) {
  return Object.fromEntries(
    NAMED_SELECTOR_KEYS.flatMap(key => Object.hasOwn(args, key) ? [[key, args[key]]] : [])
  );
}

function resolveTarget(program, target, label = "mark selection") {
  const requested = target === undefined
    ? undefined
    : validateUserId(target, "Mark id");
  return resolveEligibleLayer(program, {
    target: requested,
    label,
    predicate: layer => findSelectionPolicy(layer.mark?.type) !== undefined && (requested !== undefined || !isSourceOwnedText(layer))
  });
}

// The selection a removal is about, or the fact that the chart has none.
function selectionToRemove(program, id) {
  if (id === undefined && Object.keys(program.materializationConfigs.selections ?? {}).length === 0) {
    throw nothingThere("Selection resolution requires an existing selection.");
  }
  return resolveStoredSelection(program, id);
}

const sameValue = (left, right) => JSON.stringify(left) === JSON.stringify(right);

// An inline highlight without an id takes its target's one default selection.
// When that is taken, a request that says what it already says changes
// nothing; any other is refused with the id to revise it by, because the
// request alone does not say whether it replaces the highlight or adds one.
function assertDefaultSelectionFree(program, target, select, restates) {
  const id = `${target}Selection`;
  const definition = program.materializationConfigs.selections?.[id];
  if (definition === undefined) return;
  const stored = program.materializationConfigs.highlights?.[id];
  if (definition.target === target && stored !== undefined &&
      sameValue(storedSelectionSelector(program, definition), resolveMarkSelection(program, target, select).selector) &&
      restates(stored)) {
    throw noChange(`Selection "${id}" already highlights these marks this way.`);
  }
  throw duplicateIdError(`Selection "${id}" already exists.`, id, "highlightMarks", `highlightMarks({ id: "${id}", ... })`);
}

function hasLegendSelection(program, target, selection) {
  const definition = program.materializationConfigs.selections?.[selection];
  const selector = definition === undefined ? undefined : storedSelectionSelector(program, definition);
  const layer = findLayer(program, target);
  const field = selector?.field ?? layer?.encoding?.[selector?.channel]?.field;
  if (field === undefined) return false;
  return ["series", "color", "stroke"].some(kind => {
    const legend = program.guideConfigs.legend?.[kind];
    return legend?.target === target && legend.field === field &&
      (selector?.channel === undefined || legend.channels.includes(selector.channel));
  });
}

function categoricalLegendKinds(program, target) {
  return ["series", "color", "stroke"].filter(
    kind => program.guideConfigs.legend?.[kind]?.target === target
  );
}

function resetCategoricalLegendSymbols(program, target) {
  const kinds = categoricalLegendKinds(program, target);
  if (kinds.length === 0) return program;
  return program.rematerializeLegend();
}

function targetHighlightEntries(program, target) {
  return Object.entries(program.materializationConfigs.highlights ?? {})
    .filter(([, config]) => config.target === target);
}

function namedLabelDependents(program, selection) {
  const referenced = new Set(collectResourceReferences(program, {
    kind: "selection",
    id: selection
  }).filter(reference =>
    reference.ownerKind === "markConfig" &&
    reference.path.join(".") === "labelAuthoring.selection.id"
  ).map(reference => reference.ownerId));
  return Object.entries(program.markConfigs)
    .filter(([id, config]) => {
      const layer = findLayer(program, id);
      return isSourceOwnedText(layer) &&
        config?.labelAuthoring?.selection?.kind === "named" &&
        referenced.has(id);
    })
    .map(([id]) => id)
    .sort();
}

function rematerializeLabels(program, ids) {
  let next = program;
  for (const id of ids) next = next.rematerializeTextMark({ id });
  return next;
}

function rebuildTargetHighlights(program, target, { labels = [] } = {}) {
  const layer = resolveTarget(program, target, "highlight mark");
  const highlights = targetHighlightEntries(program, target);
  let baseline = program;
  for (const [id] of highlights) {
    baseline = baseline._withoutMaterializationConfig(["highlights", id]);
  }
  const graphic = baseline.graphicSpec.objects[target];
  baseline = graphic.type === "collection"
    ? baseline.editGraphics({ target, property: "items", value: [] })
    : baseline.editGraphics({ target, property: "length", value: 0 });
  baseline = baseline[requireSelectionPolicy(
    layer.mark.type
  ).rematerializeOp]({ id: target });
  baseline = applyThemePatternPalette(baseline, target);
  baseline = rematerializeLabels(baseline, labels);
  baseline = resetCategoricalLegendSymbols(baseline, target);
  return highlights.length === 0
    ? baseline
    : baseline.rematerializeMarkHighlights({ target, highlights });
}

// Selections and highlights belong to their target mark. An owner editor that
// replaces the target carries them across the replacement with this pair.
export function captureTargetSelections(program, targets) {
  const selections = Object.entries(program.materializationConfigs.selections ?? {})
    .filter(([, definition]) => targets.includes(definition.target))
    .map(([id, definition]) => ({
      id,
      target: definition.target,
      sourceSelection: definition.sourceSelection,
      selector: storedSelectionSelector(program, definition)
    }));
  const ids = new Set(selections.map(selection => selection.id));
  const highlights = Object.entries(program.materializationConfigs.highlights ?? {})
    .filter(([, config]) => targets.includes(config.target) && ids.has(config.selection));
  return { selections, highlights };
}

function carriedHighlightStyle(config, markType) {
  if (config.markType === markType) return { style: config.style, paintSource: config.paintSource };
  const property = highlightPaintProperty(config.markType);
  const args = {
    ...(config.paintSource === "explicit" && config.style[property] !== undefined
      ? { color: config.style[property] } : {}),
    ...(config.style.opacity === undefined ? {} : { opacity: config.style.opacity })
  };
  const style = requireSelectionPolicy(markType).normalizeHighlightStyle(args);
  return { style, paintSource: requestedPaintSource(args, markType, style) };
}

export function restoreTargetSelections(program, { selections, highlights }, operation) {
  let next = program;
  const restored = new Set();
  // Owners first so a component selection can link to its restored owner.
  const ordered = [...selections].sort((left, right) =>
    Number(left.sourceSelection !== undefined) - Number(right.sourceSelection !== undefined));
  for (const { id, target, selector, sourceSelection } of ordered) {
    const layer = findLayer(next, target);
    if (layer === undefined || findSelectionPolicy(layer.mark?.type) === undefined) continue;
    // A member of an owner's highlight selects what the owner selects, as
    // rows of the owner's data (as highlightMarks made it): re-read from the
    // restored owner, not from the member's own copy of the owner's request.
    const owner = sourceSelection !== undefined && restored.has(sourceSelection)
      ? next.materializationConfigs.selections[sourceSelection] : undefined;
    let resolved;
    try {
      resolved = resolveMarkSelection(next, target, owner === undefined ? selector
        : groupSelectionSource(next, owner.target, storedSelectionSelector(next, owner)).select);
    } catch (error) {
      throw authoredStateNotKept(operation, {
        what: `selection "${id}" on "${target}"`, cause: error, target: id,
        guidance: `Revise it with editMarkSelection or release it with removeMarkSelection({ selection: "${id}" }) before this edit.`,
        reason: "selection-not-kept", use: "removeMarkSelection"
      });
    }
    next = writeSelectionState(next, id, target, resolved.selector);
    if (sourceSelection !== undefined && restored.has(sourceSelection)) {
      next = linkSelectionOwner(next, id, sourceSelection);
    }
    restored.add(id);
  }
  const targets = new Set();
  for (const [id, config] of highlights) {
    if (!restored.has(config.selection)) continue;
    const layer = findLayer(next, config.target);
    next = next._withHighlightConfig(id, {
      ...config,
      markType: layer.mark.type,
      ...carriedHighlightStyle(config, layer.mark.type)
    });
    targets.add(config.target);
  }
  for (const target of targets) {
    next = rebuildTargetHighlights(next, target);
    if (categoricalLegendKinds(next, target).length > 0) next = next.rematerializeLegendHighlights();
  }
  return next;
}

export function rematerializeLabelsBeforeHighlights(
  program,
  target,
  labels,
  { skipWithoutHighlights = false } = {}
) {
  return targetHighlightEntries(program, target).length === 0
    ? skipWithoutHighlights
      ? program
      : rematerializeLabels(program, labels)
    : rebuildTargetHighlights(program, target, { labels });
}

// Resource revisions can change several named projections of the same
// selection. Refresh each target and its named labels once, after conditionals.
function rematerializeSelectionConsumers(program, resourceIds) {
  const changed = new Set(resourceIds), byTarget = new Map();
  const highlighted = new Set(Object.values(program.materializationConfigs.highlights ?? {}).map(config => config.selection));
  for (const [id, definition] of Object.entries(program.materializationConfigs.selections ?? {})) {
    if (!changed.has(definition.resource.id)) continue;
    const consumer = byTarget.get(definition.target) ?? { labels: new Set(), highlight: false };
    for (const label of namedLabelDependents(program, id)) consumer.labels.add(label);
    consumer.highlight ||= highlighted.has(id);
    byTarget.set(definition.target, consumer);
  }
  let next = program;
  for (const [target, consumer] of byTarget) {
    const labels = [...consumer.labels].sort();
    next = consumer.highlight ? rematerializeLabelsBeforeHighlights(next, target, labels) : rematerializeLabels(next, labels);
  }
  return next;
}

function selectedKeys(args, resolved) {
  if (args.keys === undefined) return resolved.keys;
  if (!Array.isArray(args.keys) || !args.keys.every(key =>
    typeof key === "string" && key.length > 0
  )) {
    throw new TypeError("Selected mark item keys must be non-empty strings.");
  }
  return args.keys;
}

function selectedGraphicItems(program, resolved, keys) {
  const selected = new Set(keys);
  const target = resolved.definition.target;
  const keyByGraphic = new Map(resolved.items.flatMap(item =>
    item.graphicIds.map(id => [id, item.key])
  ));
  const owners = collectGraphicSubtreeIds(program.graphicSpec, target).flatMap(id => {
    const graphic = program.graphicSpec.objects[id];
    if (!Array.isArray(graphic?.items)) return [];
    return [{ target: id, items: graphic.items.map(child => ({
      key: keyByGraphic.get(child.id),
      child: { type: child.type ?? graphic.type, properties: child.properties, ...(child.identity === undefined ? {} : { identity: child.identity }) }
    })) }];
  });
  return { selected, target, owners, items: owners.flatMap(owner => owner.items) };
}

function editSelectedItems(
  program,
  resolved,
  keys,
  transform,
  complement = false
) {
  const { selected, owners } = selectedGraphicItems(program, resolved, keys);
  let next = program;
  for (const { target, items } of owners) {
    if (!items.some(item => item.key !== undefined && selected.has(item.key) !== complement)) continue;
    next = next.editGraphics({ target, property: "items", value: items.map(item => item.key !== undefined && selected.has(item.key) !== complement
      ? { ...transform(item.child), ...(item.child.identity === undefined ? {} : { identity: item.child.identity }) }
      : item.child) });
  }
  return next;
}

function applyHighlight(program, config, keys) {
  const style = resolveHighlightStyle(program, config);
  let next = program[requireSelectionPolicy(config.markType).applyHighlightOp]({
    selection: config.selection,
    style,
    keys
  });
  if (config.dimOthers !== false) {
    next = next.dimUnselectedMarkItems({
      selection: config.selection,
      opacity: config.dimOthers.opacity,
      keys
    });
  }
  return config.bringToFront
    ? next.placeSelectedMarkItemsLast({ selection: config.selection, keys })
    : next;
}

function highlightPaintProperty(markType) {
  return ["line", "rule", "tick", "graph"].includes(markType) ? "stroke" : "fill";
}

function requestedPaintSource(args, markType, style) {
  const property = highlightPaintProperty(markType);
  const explicit = args.color !== undefined || args[property] !== undefined;
  if (explicit) return "explicit";
  return Object.hasOwn(style, property) ? "theme" : "preserve";
}

function tracePaintSource(program, id, config) {
  let source;
  for (const node of program.trace.children) {
    if (node.op !== "highlightMarks") continue;
    const requestedId = node.args.selection ?? node.args.id ??
      `${node.args.target ?? config.target}Selection`;
    if (requestedId !== id) continue;
    const property = highlightPaintProperty(config.markType);
    const explicit = node.args.color !== undefined ||
      node.args[property] !== undefined;
    source = explicit
      ? "explicit"
      : Object.hasOwn(config.style, property) ? "theme" : "preserve";
  }
  return source ?? "explicit";
}

function normalizeStoredHighlightConfig(program, id, config) {
  return config.paintSource === undefined
    ? { ...config, paintSource: tracePaintSource(program, id, config) }
    : config;
}

function resolveHighlightStyle(program, config) {
  if (config.paintSource !== "theme") return config.style;
  const property = highlightPaintProperty(config.markType);
  return {
    ...config.style,
    [property]: resolveEffectiveThemeTokens(normalizeThemeState(
      program.materializationConfigs.theme
    )).highlight
  };
}

export function rematerializeThemeHighlights(program) {
  const targets = [...new Set(Object.values(
    program.materializationConfigs.highlights ?? {}
  ).map(config => config.target))];
  let next = program;
  for (const target of targets) next = rebuildTargetHighlights(next, target);
  return next;
}

export const selectMarks = /* @__PURE__ */ closedAction(
  { op: "selectMarks", description: "Create one reusable selection over final mark items." }, SELECT_OPTIONS,
  function (args = {}) {
    const layer = resolveTarget(this, args.target);
    const resolved = resolveMarkSelection(this, layer.id, selectorFrom(args));
    // A selection restated as it stands changes nothing, as a restated
    // highlight or parameter does.
    const restated = this.materializationConfigs.selections?.[args.id ?? `${layer.id}Selection`];
    if (restated !== undefined && restated.target === layer.id &&
        sameValue(storedSelectionSelector(this, restated), resolved.selector)) {
      throw noChange(`Selection "${args.id ?? `${layer.id}Selection`}" already selects these marks this way.`);
    }
    const id = resolveSelectionCreationId(this, args.id, layer.id);
    return writeSelectionState(this, id, layer.id, resolved.selector)
      ._withContext({ currentSelection: id });
  }
);

export const editMarkSelection = /* @__PURE__ */ closedAction(
  {
    op: "editMarkSelection",
    description: "Update one stored mark selection while preserving its identity and target."
  }, EDIT_SELECTION_OPTIONS,
  function (args = {}) {
    const mode = Object.hasOwn(args, "mode") && args.mode !== undefined ? args.mode : "replace";
    if (!SELECTION_SET_MODES.includes(mode)) throw new TypeError("Unknown selection update mode.");
    const current = resolveStoredSelection(this, args.selection);
    const replacement = resolveMarkSelection(
      this,
      current.definition.target,
      selectorFrom(args)
    );
    if (mode !== "replace" && current.selector.grain !== replacement.selector.grain) {
      throw new Error("Selection set updates require the existing grain.");
    }
    const selector = mode === "replace" ? replacement.selector : {
      grain: current.selector.grain,
      items: combineSelectionKeys(
        current.selector.items?.length ? current.selector.items : current.keys,
        replacement.selector.items?.length ? replacement.selector.items : replacement.keys,
        mode
      ),
      empty: Object.hasOwn(args, "empty") ? replacement.selector.empty : current.selector.empty ?? "none",
      ...(replacement.selector.screenPolygon === undefined ? {} : { screenPolygon: replacement.selector.screenPolygon }),
      ...(replacement.selector.screenAngles === undefined ? {} : { screenAngles: replacement.selector.screenAngles })
    };
    let next = writeSelectionState(this, current.id, current.definition.target, selector)
      ._withContext({ currentSelection: current.id });
    const conditionals = rebindConditionalInputs(next, { selection: next.materializationConfigs.selections[current.id].resource.id });
    next = conditionals.program;
    for (const target of orderConditionalMarkIds(next, conditionals.targets)) next = applyLayerDataRematerialization(next, target);
    return rematerializeSelectionConsumers(next, [next.materializationConfigs.selections[current.id].resource.id]);
  }
);

export const removeMarkHighlight = /* @__PURE__ */ closedAction(
  {
    op: "removeMarkHighlight",
    description: "Remove one stored highlight assignment and restore the clean mark baseline."
  }, REMOVE_SELECTION_OPTIONS,
  function (args = {}) {
    const current = selectionToRemove(this, args.selection);
    const dependent = Object.entries(
      this.materializationConfigs.highlights ?? {}
    ).filter(([, config]) => config.selection === current.id || config.groupSelection === current.id);
    if (dependent.length === 0) {
      throw nothingThere(
        `Selection "${current.id}" has no highlight assignment.`
      );
    }
    let next = this;
    for (const [id] of dependent) {
      next = next._withoutMaterializationConfig(["highlights", id]);
    }
    for (const target of new Set(dependent.map(([, config]) => config.target))) next = rebuildTargetHighlights(next, target);
    return next;
  }
);

export const removeMarkSelection = /* @__PURE__ */ closedAction(
  {
    op: "removeMarkSelection",
    description: "Remove one stored selection after removing its dependent highlight."
  }, REMOVE_SELECTION_OPTIONS,
  function (args = {}) {
    const current = selectionToRemove(this, args.selection);
    const componentDependents = Object.entries(this.materializationConfigs.selections ?? {}).filter(([, definition]) => definition.sourceSelection === current.id);
    const removing = new Set([current.id, ...componentDependents.map(([id]) => id)]);
    if (this.semanticSpec.layers.some(layer => Object.values(layer.conditionals ?? {}).some(definition => definition.selectionInputs.some(input => removing.has(input.selection))))) {
      throw new Error(`Selection "${current.id}" is referenced by conditional encodings.`);
    }
    const labelDependents = [current.id, ...componentDependents.map(([id]) => id)]
      .flatMap(id => namedLabelDependents(this, id));
    if (labelDependents.length > 0) {
      throw new Error(
        `Selection "${current.id}" is referenced by attached labels: ${labelDependents.join(", ")}.`
      );
    }
    const hasDependentHighlight = Object.values(
      this.materializationConfigs.highlights ?? {}
    ).some(config => config.selection === current.id);
    let next = hasDependentHighlight
      ? this.removeMarkHighlight({ selection: current.id })
      : this;
    for (const [id] of componentDependents) next = next._withoutMaterializationConfig(["selections", id]);
    next = next._withoutMaterializationConfig(["selections", current.id]);
    const resource = current.definition.resource;
    if (!Object.values(next.materializationConfigs.selections ?? {}).some(definition => definition.resource.id === resource.id && definition.resource.kind === resource.kind)) {
      next = next.editSemantic({ property: `resource[${resource.kind}:${resource.id}]`, remove: true });
    }
    return this.context.currentSelection === current.id
      ? next._withContext({ currentSelection: undefined })
      : next;
  }
);

export const applyPointHighlight = /* @__PURE__ */ closedAction(
  { op: "applyPointHighlight", description: "Apply selected point appearance and geometry." }, INTERNAL_SELECTION_OPTIONS,
  function (args = {}) {
    const resolved = resolveStoredSelection(this, args.selection);
    const keys = selectedKeys(args, resolved);
    if (resolved.items[0]?.markType !== "point" && resolved.items.length > 0) {
      throw new Error("applyPointHighlight requires a point selection.");
    }
    if (keys.length === 0) return this;
    if (isPlainObject(args.style.shape)) {
      const shape = validatePointShape(args.style.shape);
      const { selected, items } = selectedGraphicItems(this, resolved, keys);
      validateWorkLimit(items.reduce((sum, { key, child }) => sum +
        (selected.has(key) ? shape.polygon.length + 1
          : child.type === "path" ? child.properties.commands.length : 0), 0),
      "Point polygon highlight");
    }
    return editSelectedItems(this, resolved, keys, item =>
      transformPointHighlightChild(item, args.style)
    );
  }
);

function transformRectangularProperties(properties, style, offset = false) {
  properties = highlightSourceProperties(properties, style);
  if (!offset || style.offset === undefined) {
    return { ...properties, ...style };
  }
  const { offset: translation, ...appearance } = style;
  return {
    ...properties,
    ...appearance,
    x: properties.x + translation.x,
    y: properties.y + translation.y
  };
}

function transformRectangularHighlightChild(item, style, offset) {
  return {
    ...item,
    properties: item.type === "path"
      ? transformPathHighlightProperties(item.properties, style)
      : transformRectangularProperties(item.properties, style, offset)
  };
}

function applyRectangularHighlight(
  program,
  args,
  operation,
  markType,
  { offset = false } = {}
) {
  validateKeys(args, INTERNAL_SELECTION_OPTIONS, operation);
  const resolved = resolveStoredSelection(program, args.selection);
  const keys = selectedKeys(args, resolved);
  if (resolved.items[0]?.markType !== markType && resolved.items.length > 0) {
    throw new Error(`${operation} requires a ${markType} selection.`);
  }
  if (keys.length === 0) return program;
  return editSelectedItems(program, resolved, keys, item =>
    transformRectangularHighlightChild(item, args.style, offset));
}

export const applyBarHighlight = /* @__PURE__ */ action(
  { op: "applyBarHighlight", description: "Apply selected bar appearance." },
  function (args = {}) {
    return applyRectangularHighlight(this, args, "applyBarHighlight", "bar");
  }
);

export const applyRectHighlight = /* @__PURE__ */ action(
  { op: "applyRectHighlight", description: "Apply selected rect appearance." },
  function (args = {}) {
    return applyRectangularHighlight(
      this,
      args,
      "applyRectHighlight",
      "rect",
      { offset: true }
    );
  }
);

export const applyPathHighlight = /* @__PURE__ */ closedAction(
  { op: "applyPathHighlight", description: "Apply selected line or area path appearance and offset." }, INTERNAL_SELECTION_OPTIONS,
  function (args = {}) {
    const resolved = resolveStoredSelection(this, args.selection);
    const keys = selectedKeys(args, resolved);
    const markType = resolved.items[0]?.markType;
    if (
      resolved.items.length > 0 &&
      requireSelectionPolicy(markType).applyHighlightOp !== "applyPathHighlight"
    ) {
      throw new Error("applyPathHighlight requires a path selection policy.");
    }
    if (keys.length === 0) return this;
    const transform = requireSelectionPolicy(markType).transformHighlightChild;
    return editSelectedItems(this, resolved, keys, item => transform ? transform(item, args.style) : ({
      ...item,
      properties: transformPathHighlightProperties(item.properties, args.style)
    }));
  }
);

export const applyRuleHighlight = /* @__PURE__ */ closedAction(
  { op: "applyRuleHighlight", description: "Apply selected rule appearance and offset." }, INTERNAL_SELECTION_OPTIONS,
  function (args = {}) {
    const resolved = resolveStoredSelection(this, args.selection);
    const keys = selectedKeys(args, resolved);
    if (
      resolved.items.length > 0 &&
      !["rule", "tick"].includes(resolved.items[0]?.markType)
    ) {
      throw new Error("applyRuleHighlight requires a rule or Tick selection.");
    }
    if (keys.length === 0) return this;
    return editSelectedItems(this, resolved, keys, item => ({
      ...item,
      properties: transformRuleHighlightProperties(item.properties, args.style)
    }));
  }
);

export const dimUnselectedMarkItems = /* @__PURE__ */ closedAction(
  { op: "dimUnselectedMarkItems", description: "Dim the complement of one mark selection." }, INTERNAL_DIM_OPTIONS,
  function (args = {}) {
    const opacity = validateUnitInterval(args.opacity, "Dim opacity");
    const resolved = resolveStoredSelection(this, args.selection);
    const keys = selectedKeys(args, resolved);
    return editSelectedItems(this, resolved, keys, item => ({
      ...item,
      properties: { ...item.properties, opacity }
    }), true);
  }
);

export const placeSelectedMarkItemsLast = /* @__PURE__ */ closedAction(
  { op: "placeSelectedMarkItemsLast", description: "Place selected collection items after their complement." }, INTERNAL_ORDER_OPTIONS,
  function (args = {}) {
    const resolved = resolveStoredSelection(this, args.selection);
    const keys = selectedKeys(args, resolved);
    if (keys.length === 0 || keys.length === resolved.items.length) {
      return this;
    }
    const { selected, target, owners } = selectedGraphicItems(this, resolved, keys);
    let next = this;
    const selectedOwners = new Set();
    for (const owner of owners) {
      if (!owner.items.some(item => selected.has(item.key))) continue;
      selectedOwners.add(owner.target);
      next = next.editGraphics({ target: owner.target, property: "items", value: [
        ...owner.items.filter(item => !selected.has(item.key)), ...owner.items.filter(item => selected.has(item.key))
      ].map(item => item.child) });
    }
    // A clipped cell is one existing named collection. Reorder that subtree,
    // preserving its clip and the relative order of all unselected siblings.
    const subtree = collectGraphicSubtreeIds(this.graphicSpec, target);
    for (const id of [...subtree].reverse()) {
      const children = next.graphicSpec.objects[id]?.children;
      if (!children?.length || !children.some(child => selectedOwners.has(child))) continue;
      selectedOwners.add(id);
      next = next.editGraphics({ target: id, property: "children", value: [
        ...children.filter(child => !selectedOwners.has(child)), ...children.filter(child => selectedOwners.has(child))
      ] });
    }
    return next;
  }
);

// A highlight is replayed on the mark as it now is. A selection the changed
// mark can no longer answer is named with the call that removes it.
function storedSelectionKeys(program, selection) {
  try {
    return resolveStoredSelection(program, selection).keys;
  } catch (error) {
    throw withGuidance(error,
      `Selection "${selection}" was made on the chart as it was: call removeMarkSelection({ selection: "${selection}" }) first, then repeat this call.`,
      { resourceId: selection, use: "removeMarkSelection" });
  }
}

export const rematerializeMarkHighlights = /* @__PURE__ */ closedAction(
  { op: "rematerializeMarkHighlights", description: "Reapply stored highlight assignments to one rematerialized mark." }, REMATERIALIZE_OPTIONS,
  function (args = {}) {
    validateUserId(args.target, "Highlight target id");
    if (!Array.isArray(args.highlights)) {
      throw new TypeError("rematerializeMarkHighlights requires highlight entries.");
    }
    const prepared = args.highlights.map(([id, config]) => ({
      id,
      config: normalizeStoredHighlightConfig(this, id, config),
      keys: storedSelectionKeys(this, config.selection)
    }));
    let next = this;
    for (const { id, config, keys } of prepared) {
      next = applyHighlight(next, config, keys)._withHighlightConfig(id, config);
    }
    return prepared.some(({ config }) =>
      hasLegendSelection(next, config.target, config.selection)
    )
      ? next.rematerializeLegendHighlights()
      : next;
  }
);

function highlightSingle(args = {}) {
    if (args.select !== undefined && args.selection !== undefined) {
      throw new Error("highlightMarks accepts select or selection, not both.");
    }
    if (args.select !== undefined && !isPlainObject(args.select)) {
      throw new TypeError("highlightMarks select must be a plain object.");
    }
    if (args.id !== undefined && args.select === undefined) {
      throw new Error("highlightMarks id is available only with inline select.");
    }
    const dimOthers = normalizeDimOthers(args.dimOthers);
    const bringToFront = args.bringToFront ?? true;
    if (typeof bringToFront !== "boolean") {
      throw new TypeError("highlightMarks bringToFront must be a boolean.");
    }

    let next = this;
    let resolved;
    let layer;
    if (args.select !== undefined) {
      layer = resolveTarget(this, args.target, "highlight mark");
      resolveMarkSelection(this, layer.id, args.select);
      if (args.fontSize !== undefined && layer.mark.type !== "text") throw new Error("fontSize highlight requires a text mark.");
      const style = requireSelectionPolicy(
        layer.mark.type
      ).normalizeHighlightStyle(args);
      if (args.id !== undefined && next.materializationConfigs.selections?.[args.id]) {
        if (next.materializationConfigs.selections[args.id].target !== layer.id) throw new Error("Highlight ID belongs to a different target.");
        if (next.materializationConfigs.highlights?.[args.id]) next = next.removeMarkHighlight({ selection: args.id });
        next = next.editMarkSelection({ selection: args.id, ...args.select });
      } else {
        if (args.id === undefined) {
          const asked = { markType: layer.mark.type, style, paintSource: requestedPaintSource(args, layer.mark.type, style), dimOthers, bringToFront };
          assertDefaultSelectionFree(next, layer.id, args.select, stored =>
            stored.groupSelection === undefined && Object.entries(asked).every(([key, value]) => sameValue(stored[key], value)));
        }
        next = next.selectMarks({
          ...(args.id === undefined ? {} : { id: args.id }),
          target: layer.id,
          ...args.select
        });
      }
      resolved = resolveStoredSelection(next, args.id);
      resolved = { ...resolved, style };
    } else {
      resolved = resolveStoredSelection(next, args.selection);
      if (args.target !== undefined && args.target !== resolved.definition.target) {
        throw new Error("highlightMarks target must match its selection target.");
      }
      layer = resolveTarget(next, resolved.definition.target, "highlight mark");
      if (args.fontSize !== undefined && layer.mark.type !== "text") throw new Error("fontSize highlight requires a text mark.");
      resolved = {
        ...resolved,
        style: requireSelectionPolicy(
          layer.mark.type
        ).normalizeHighlightStyle(args)
      };
    }

    const selection = resolved.id;
    const keys = resolved.keys;
    const style = resolved.style;
    const existing = next.materializationConfigs.highlights?.[selection];
    if (existing !== undefined) {
      next = next._withoutMaterializationConfig(["highlights", selection]);
      next = rebuildTargetHighlights(next, resolved.definition.target);
    }
    const config = {
      target: resolved.definition.target,
      selection,
      markType: layer.mark.type,
      style,
      paintSource: requestedPaintSource(args, layer.mark.type, style),
      dimOthers,
      bringToFront
    };
    next = applyHighlight(next, config, keys)
      ._withHighlightConfig(selection, config);
    return hasLegendSelection(next, resolved.definition.target, selection)
      ? next.rematerializeLegendHighlights()
      : next;
  }

// The owner's selection as rows of its original data: what a member drawn at
// another grain can select by.
function groupSelectionSource(program, primaryTarget, select) {
  const primary = resolveMarkSelection(program, primaryTarget, select);
  const selected = new Set(primary.keys);
  const rows = primary.items.filter(item => selected.has(item.key)).flatMap(item => item.rows);
  // Follow the explicit primary owner ancestry; dataset array order has no meaning.
  let source = requireDataset(program, findLayer(program, primaryTarget).data);
  while (source.source !== undefined) source = requireDataset(program, source.source);
  return { source, select: source
    ? { rows: { data: source.id, indices: [...new Set(rows.filter(ref => ref.data === source.id).map(ref => ref.index))] } }
    : select };
}

function highlightGroupMember(next, origin, args, baseId, primaryTarget, target, group) {
  const local = { ...args, id: target === primaryTarget ? baseId : `${baseId}-${target}`, target,
    select: target === primaryTarget ? args.select : group.select };
  if (target !== primaryTarget && args.select.field && !['min', 'max'].includes(args.select.op)) {
    try { resolveMarkSelection(origin, target, args.select); local.select = args.select; } catch { /* Keep the owner's source-row selection for mixed-grain components. */ }
  }
  // Common color/opacity propagate; shape and area are component-specific.
  const type = findLayer(origin, target).mark.type;
  if (type !== 'point') { delete local.size; delete local.shape; }
  if (!['line', 'rule', 'tick'].includes(type)) delete local.strokeDash;
  if (type === 'bar') delete local.offset;
  if (target !== primaryTarget && ['line', 'rule', 'tick'].includes(type) && local.fill) { local.color = local.fill; delete local.fill; }
  next = highlightSingle.call(next, local);
  if (target !== primaryTarget && group.source) next = linkSelectionOwner(next, local.id, baseId);
  return next._withHighlightConfig(local.id, { ...next.materializationConfigs.highlights[local.id], groupSelection: baseId });
}

/**
 * A highlight made on a plot's owner covers what the owner owns. A member the
 * owner gains afterwards (a box plot's outliers turned back on) joins it with
 * the owner's request; a member the author released stays released, because
 * only marks that did not exist before the request are considered.
 */
export function extendGroupHighlights(result, { source }) {
  const highlights = result.materializationConfigs.highlights;
  if (highlights === undefined) return result;
  let next = result;
  for (const [id, config] of Object.entries(highlights)) {
    if (config.groupSelection !== id || config.groupRequest === undefined) continue;
    const gained = highlightTargets(result, config.target).slice(1).filter(target =>
      findLayer(source, target) === undefined &&
      next.materializationConfigs.highlights?.[`${id}-${target}`] === undefined &&
      next.materializationConfigs.selections?.[`${id}-${target}`] === undefined &&
      findSelectionPolicy(findLayer(result, target)?.mark?.type) !== undefined);
    if (gained.length === 0) continue;
    const select = resolveStoredSelection(next, id).selector;
    const args = { ...config.groupRequest, id, target: config.target, select };
    const group = groupSelectionSource(next, config.target, select);
    for (const target of gained) next = highlightGroupMember(next, next, args, id, config.target, target, group);
  }
  return next;
}

function resolveHighlightRequest(program, args) {
  args = inlineSelect(args);
  if (isPlainObject(args.select)) args = { ...args, select: selectorConditionWords(args.select) };
  if (args.select !== undefined || args.id !== undefined) return args;

  const named = resolveStoredSelection(program, args.selection);
  if (highlightTargets(program, named.definition.target).length <= 1) return args;
  if (args.target !== undefined && args.target !== named.definition.target) {
    throw new Error("highlightMarks target must match its selection target.");
  }
  const { selection, ...style } = args;
  return { ...style, id: named.id, target: named.definition.target, select: named.selector };
}

// An implicit plot includes the marks it owns (regression lines, bands,
// whiskers). Leave a single mark to the ordinary target resolver.
function resolveHighlightTargets(program, args) {
  if (args.target !== undefined) return highlightTargets(program, args.target);
  if (args.select === undefined || args.id !== undefined) return [];
  let implicit;
  try { implicit = resolveTarget(program, undefined, "highlight mark"); } catch { return []; }
  if (implicit === undefined) return [];
  const targets = highlightTargets(program, implicit.id);
  return targets.length > 1 ? targets : [];
}

function highlightGroup(program, args, targets) {
  const group = groupSelectionSource(program, targets[0], args.select);
  // The request is kept on the owner's highlight: a member the owner gains later joins it.
  const { id: _id, target: _target, select: _select, selection: _selection, ...request } = args;
  if (args.id === undefined) {
    assertDefaultSelectionFree(program, targets[0], args.select, stored => sameValue(stored.groupRequest, request));
  }
  const baseId = args.id ?? resolveSelectionCreationId(program, undefined, targets[0]);
  let next = program;
  for (const target of targets) next = highlightGroupMember(next, program, args, baseId, targets[0], target, group);
  next = next._withHighlightConfig(baseId, { ...next.materializationConfigs.highlights[baseId], groupRequest: request });
  return next._withContext({ currentSelection: baseId });
}

export const highlightMarks = /* @__PURE__ */ closedAction(
  { op: "highlightMarks", description: "Select and emphasize final visual mark items." }, HIGHLIGHT_OPTIONS,
  function (args = {}) {
    const request = resolveHighlightRequest(this, args);
    const targets = resolveHighlightTargets(this, request);
    if (targets.length > 1 && request.select !== undefined) return highlightGroup(this, request, targets);
    return highlightSingle.call(this, targets[0] ? { ...request, target: targets[0] } : request);
  }
);
