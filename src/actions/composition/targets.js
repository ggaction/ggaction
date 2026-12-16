import { unknownChild } from "../../core/diagnostics.js";
import { ownRecord } from "../../core/ownData.js";
import { unnamespaceItemKey } from "../../grammar/schemas/graphicIdentity.js";
import { normalizeSelectionKeys } from "../../grammar/selectionSet.js";
import { getWrappedActionMetadata } from "../../core/action.js";
import { restoreProgramContextKeys } from "../../core/programState.js";
import { normalizeActionTargets } from "../../grammar/actionTargets.js";
import { compositionLegends, adjacentLegendPresentation } from "../../materialization/compositionLegends.js";
import { legendBlockChannels } from "../../grammar/legendBlocks.js";
import { assertGuideCollisionBlocks } from "../../layout/guideCollisions.js";
import { resolveGuideCollisionBlocks } from "../../materialization/guides/resources.js";

function collectedLegends(program, path = [], result = new Map()) {
  if (!program.compositionSpec || program.compositionSpec.facet) return result;
  const legends = compositionLegends(program, program.children);
  for (const legend of legends) for (const target of legend.targets) {
    const child = atPath(program, target.childPath), key = JSON.stringify([...path, ...target.childPath]);
    const kinds = result.get(key) ?? new Set();
    for (const [kind, config] of Object.entries(child.guideConfigs.legend ?? {})) {
      if ((target.id === undefined || config.target === target.id) && legendBlockChannels(kind, config).some(channel => legend.channels.includes(channel))) kinds.add(kind);
    }
    result.set(key, kinds);
  }
  for (const [id, child] of Object.entries(program.children)) collectedLegends(child, [...path,id], result);
  return result;
}

function visibleGuideConfigs(program, hidden) {
  return { ...program.guideConfigs, legend: Object.fromEntries(Object.entries(program.guideConfigs.legend ?? {})
    .filter(([kind]) => !hidden?.has(kind))) };
}

// Internal planning frame: callers still replay one public scoped action on
// the composition. The collected copies are not visible in this local frame.
export function compositionTargetProgram(program, path) {
  const selected = atPath(program, path), hidden = collectedLegends(program).get(JSON.stringify(path));
  return hidden ? selected._withContext({ compositionCollectedLegends: [...hidden] }) : selected;
}

function atPath(program, path) {
  for (const id of path) {
    if (program.compositionSpec?.type === "facet") throw new Error("Facet cells follow their source; use editFacetSource for persistent edits.");
    if (!Object.hasOwn(program.children, id)) throw unknownChild(id, program.children);
    program = program.children[id];
  }
  return program;
}

function changePath(program, path, transform) {
  if (!path.length) return transform(program);
  const [id, ...rest] = path;
  return program._withCompositionState({ compositionSpec: program.compositionSpec,
    children: { ...program.children, [id]: changePath(program.children[id], rest, transform) } });
}

function refreshAncestors(original, revised) {
  if (!revised.compositionSpec || original === revised) return revised;
  let children = revised.children;
  const changed = [];
  for (const [id, child] of Object.entries(children)) {
    if (child === original.children[id]) continue;
    children = { ...children, [id]: original.children[id] ? refreshAncestors(original.children[id], child) : child };
    changed.push(id);
  }
  if (!changed.length) return revised;
  let next = revised._withCompositionState({ compositionSpec: revised.compositionSpec, children });
  for (const id of changed) next = next.useProgram({ id });
  return next.materializeComposition();
}

const ITEM_SELECTION_ACTIONS = new Set(["selectMarks", "editMarkSelection", "filterMarks", "highlightMarks", "createMarkLabels", "editMarkLabelSelection", "createAnnotation", "editAnnotation"]);
function scopedSelectionOptions(program, path, operation, options) {
  if (!path.length || !ITEM_SELECTION_ACTIONS.has(operation)) return options;
  let current = program;
  const namespaces = path.map(id => {
    const namespace = `${current.compositionSpec.id}-${id}`;
    current = current.children[id];
    return namespace;
  });
  const local = items => normalizeSelectionKeys(items).map(key => unnamespaceItemKey(key, namespaces));
  if (Object.hasOwn(options, "items")) return { ...options, items: local(options.items) };
  if (Object.hasOwn(options, "select")) {
    ownRecord(options.select, "Scoped mark selector");
    if (Object.hasOwn(options.select, "items")) {
      return { ...options, select: { ...options.select, items: local(options.select.items) } };
    }
  }
  return options;
}

// Each view a shared color legend collects owns it: an edit to one goes to all.
const SHARED_LEGEND_EDITS = new Set(["editLegend", "editLegendBlock", "editLegendLayout", "editLegendLabels",
  "editLegendTitle", "editLegendSymbols", "editLegendBorder", "removeLegend"]);

function sharedColorLegendMembers(program, path = [], result = []) {
  if (!program.compositionSpec || program.compositionSpec.type === "facet") return result;
  if (program.compositionSpec.share?.color) {
    const id = `${program.compositionSpec.id}-shared-color-legend`;
    const shared = compositionLegends(program, program.children).find(legend => legend.id === id);
    if (shared && shared.targets.length > 1) {
      result.push(shared.targets.map(target => ({ ...target, childPath: [...path, ...target.childPath] })));
    }
  }
  for (const [id, child] of Object.entries(program.children)) sharedColorLegendMembers(child, [...path, id], result);
  return result;
}

const covers = (target, member) => JSON.stringify(target.childPath) === JSON.stringify(member.childPath) &&
  (target.id === undefined || member.id === undefined || target.id === member.id);

function sharedLegendFanOut(program, operation, targets, options) {
  const color = operation === "removeLegend" ? options.channels?.includes("color") ?? true
    : [undefined, "all", "color"].includes(options.channel);
  if (!SHARED_LEGEND_EDITS.has(operation) || !color) return [];
  return sharedColorLegendMembers(program).flatMap(members => {
    const edited = members.find(member => targets.some(target => !target.facetSource && covers(target, member)));
    return edited === undefined ? [] : members.filter(member => !targets.some(target => covers(target, member)))
      .map(member => ({ edited, member }));
  });
}

function memberOptions(view, operation, options, member) {
  const { target: _target, ...rest } = options;
  const own = member.id === undefined ? rest : { ...rest, target: member.id };
  if (operation !== "removeLegend") return own;
  const entry = Object.entries(view.guideConfigs.legend ?? {}).find(([kind, config]) =>
    (member.id === undefined || config.target === member.id) && legendBlockChannels(kind, config).includes("color"));
  return entry === undefined ? own : { ...own, channels: [...legendBlockChannels(...entry)] };
}

// Explicit public dispatch only. Edits run on immutable candidates, then shared
// domains and all changed ancestor snapshots are materialized once from the
// complete final state. This avoids intermediate mixed-palette/domain failures.
export function dispatchActionTargets(program, wrappedAction, args) {
  if (getWrappedActionMetadata(wrappedAction).op === "applyTextMetrics" && Object.hasOwn(args, "prepared")) {
    throw new TypeError("Prepared text metrics cannot use a scoped target; apply them to their exact receiver.");
  }
  const targets = normalizeActionTargets(args.target);
  for (const target of targets) {
    const selected = atPath(program, target.childPath);
    if (target.facetSource && selected.compositionSpec?.type !== "facet") throw new Error("facetSource requires a facet view.");
    if (selected.compositionSpec?.type === "facet" && target.id !== undefined && !target.facetSource) {
      throw new Error("Target a facet source through editFacetSource, or identify an explicit childPath.");
    }
  }
  const { target: _target, ...options } = args;
  const operation = getWrappedActionMetadata(wrappedAction).op;
  const collected = collectedLegends(program);
  const inView = (selected, path, apply) => {
    const hidden = collected.get(JSON.stringify(path));
    const candidate = hidden ? selected._withContext({ compositionCollectedLegends: [...hidden] }) : selected;
    const result = apply(candidate);
    return hidden ? restoreProgramContextKeys(result, selected, ["compositionCollectedLegends"]) : result;
  };
  let next = program;
  for (const target of targets) next = changePath(next, target.childPath, selected => inView(selected, target.childPath, candidate => {
    const localOptions = scopedSelectionOptions(program, target.childPath, operation, options);
    const nativeOptions = { ...localOptions, ...(target.id === undefined ? {} : { target: target.id }) };
    return target.facetSource
      ? candidate.editFacetSource({ action: { method: operation, options: nativeOptions } })
      : wrappedAction.call(candidate, nativeOptions);
  }));
  for (const { edited, member } of sharedLegendFanOut(program, operation, targets, options)) {
    const source = atPath(next, edited.childPath);
    next = changePath(next, member.childPath, selected => inView(selected, member.childPath, candidate => {
      try {
        return wrappedAction.call(candidate, memberOptions(candidate, operation, options, member));
      } catch (error) {
        const presentation = operation === "removeLegend" || edited.id === undefined ? []
          : adjacentLegendPresentation(source, edited.id, candidate);
        if (presentation.length === 0) throw error;
        return presentation.reduce((view, call) => view.editLegend(call), candidate);
      }
    }));
  }
  const revised = refreshAncestors(program, next);
  // The parent layout checks the collected graphic against retained content.
  // Releasing sharing must also validate the newly visible local guides.
  if (collected.size) {
    const remaining = collectedLegends(revised);
    for (const key of collected.keys()) {
      const child = JSON.parse(key).reduce((node,id)=>node?.children?.[id],revised);
      if (!child) continue;
      assertGuideCollisionBlocks(resolveGuideCollisionBlocks(child.graphicSpec,
        visibleGuideConfigs(child, remaining.get(key)), child.titleConfig, child.materializationConfigs.textMetrics, child.markConfigs));
    }
  }
  return revised;
}
