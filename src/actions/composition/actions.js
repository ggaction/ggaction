import { annotateError, duplicateIdError, nothingStated } from "../../core/diagnostics.js";
import { assertProgramSingleY } from "../../materialization/frameState.js";
import { normalizeCompositionLegends } from "../../core/compositionState.js";
import { normalizeCompositionShares } from "../../core/compositionScales.js";
import { resolveGraphicBounds } from "../../layout/canvas.js";
import { inheritTextMetrics } from "../textMetrics/index.js";
import { action, closedAction } from "../../core/action.js";
import { ChartProgram as CoreChartProgram } from "../../core/ChartProgram.js";
import { freezeOwned, isPlainObject } from "../../core/immutable.js";
import { validateUserId } from "../../core/identifiers.js";
import { validateOptionObject } from "../../core/validation.js";
import {
  normalizeCompositionPadding,
  resolveCompositionLayout
} from "../../layout/composition.js";
import { resolveFacetLayout } from "../../layout/facets.js";
import { namespaceGraphicSnapshot } from "../../materialization/compositionSnapshot.js";
import { materializeCompositionGraphics } from
  "../../materialization/composition.js";
import { materializeFacetGraphics } from "../../materialization/facets.js";
import { replayInheritedThemeFrames } from "../theme/composition.js";

const CONCAT_OPTIONS = Object.freeze([
  "id", "programs", "gap", "align", "padding", "share", "legends"
]);
const LAYOUT_EDIT_OPTIONS = Object.freeze([
  "columns", "gap", "spacing", "topLane", "align", "padding", "legends"
]);
const REPLACEMENT_OPTIONS = Object.freeze(["target", "program"]);
const INSERTION_OPTIONS = Object.freeze(["id", "program", "before", "after"]);
const REMOVAL_OPTIONS = Object.freeze(["target"]);
const REORDER_OPTIONS = Object.freeze(["order"]);

function option(args, name, fallback) {
  return Object.hasOwn(args, name) ? args[name] : fallback;
}

// A slot is named by the plot it holds: a child with one plot takes that
// plot's id. A child with several plots (or none) is `view-N` by position.
function heldPlotId(program) {
  const plots = Object.keys(program.materializationConfigs?.plots ?? {});
  if (plots.length !== 1) return undefined;
  try {
    return validateUserId(plots[0], "Composition child ID");
  } catch {
    return undefined;
  }
}

function slotIds(entries) {
  const held = entries.map(entry => entry.named ? undefined : heldPlotId(entry.program));
  const named = new Set(entries.filter(entry => entry.named).map(entry => entry.id));
  const counts = new Map();
  for (const id of held) if (id !== undefined) counts.set(id, (counts.get(id) ?? 0) + 1);
  return entries.map((entry, index) => {
    if (entry.named) return entry;
    const id = held[index];
    const unique = id !== undefined && counts.get(id) === 1 && !named.has(id);
    return { id: unique ? id : entry.id, program: entry.program };
  });
}

function normalizeChildEntry(entry, index) {
  const fallbackId = `view-${index + 1}`;
  if (entry instanceof CoreChartProgram) {
    return { id: fallbackId, program: entry, named: false };
  }
  if (!isPlainObject(entry)) {
    throw new TypeError(`Composition program ${index} must be a ChartProgram or wrapper.`);
  }
  validateOptionObject(entry, ["id", "program"], `Composition program ${index}`);
  if (!(entry.program instanceof CoreChartProgram)) {
    throw new TypeError(`Composition program ${index}.program must be a ChartProgram.`);
  }
  return {
    id: entry.id === undefined
      ? fallbackId
      : validateUserId(entry.id, "Composition child ID"),
    program: entry.program,
    named: entry.id !== undefined
  };
}

function childDescriptor({ id, program }) {
  if (program.actionStack.length !== 0) {
    throw new Error(`Composition child "${id}" has an unfinished action stack.`);
  }
  assertProgramSingleY(program, { materialized: true });
  namespaceGraphicSnapshot(program.graphicSpec, { namespace: id });
  const canvasId = program.graphicSpec.order.find(
    graphicId => program.graphicSpec.objects[graphicId]?.type === "canvas"
  );
  const canvas = program.graphicSpec.objects[canvasId];
  const size = program.materializationConfigs.canvas?.size ?? {
    width: "explicit",
    height: "explicit"
  };
  return {
    id,
    width: canvas.properties.width,
    height: canvas.properties.height,
    widthMode: size.width,
    heightMode: size.height
  };
}

function normalizeCompositionInput(args, direction) {
  validateOptionObject(
    args,
    CONCAT_OPTIONS,
    direction === "horizontal" ? "hconcat" : "vconcat"
  );
  if (!Array.isArray(args.programs) || args.programs.length < 2) {
    throw annotateError(new TypeError("Composition requires at least two programs: hconcat(a, b) or hconcat({ programs: [a, b] })."),
      { code: "invalid-value", reason: "bad-value", optionPath: "programs", expected: "an array of two or more programs" });
  }
  const entries = slotIds(args.programs.map(normalizeChildEntry));
  const ids = entries.map(entry => entry.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error("Composition child IDs must be unique.");
  }
  const id = args.id === undefined
    ? "composition"
    : validateUserId(args.id, "Composition ID");
  const layout = resolveCompositionLayout({
    direction,
    children: entries.map(childDescriptor),
    ...(Object.hasOwn(args, "gap") ? { gap: args.gap } : {}),
    ...(Object.hasOwn(args, "align") ? { align: args.align === "plot" ? "start" : args.align } : {}),
    ...(Object.hasOwn(args, "padding") ? { padding: args.padding } : {})
  });
  return {
    children: freezeOwned(Object.fromEntries(
      entries.map(entry => [entry.id, entry.program])
    )),
    compositionSpec: {
      id,
      direction,
      children: ids,
      gap: layout.gap,
      align: args.align === "plot" ? "plot" : layout.align,
      padding: layout.padding,
      ...(Object.hasOwn(args, "legends") ? { legends: normalizeCompositionLegends(args.legends) } : {}),
      ...(args.share === undefined ? {} : { share: normalizeCompositionShares(args.share) })
    }
  };
}

export function applyCompositionState(program, state, tracedChildren = []) {
  let next = program._withCompositionState(state);
  for (const id of tracedChildren) next = next.useProgram({ id });
  return next.materializeComposition();
}

const useProgram = /* @__PURE__ */ action(
  {
    op: "useProgram",
    description: "Retain one named child program in a composition.",
    scope: "composition"
  },
  function ({ id } = {}) {
    validateUserId(id, "Composition child ID");
    if (!Object.hasOwn(this.children, id)) {
      throw new Error(`Unknown composition child "${id}".`);
    }
    return this;
  }
);

const materializeComposition = /* @__PURE__ */ action(
  {
    op: "materializeComposition",
    description: "Materialize retained child programs into one graphic tree.",
    scope: "composition"
  },
  function () {
    return this.compositionSpec.type === "facet"
      ? materializeFacetGraphics(this)
      : materializeCompositionGraphics(this);
  }
);

function concatAction(direction, op) {
  return action(
    {
      op,
      description: direction === "horizontal"
        ? "Compose complete programs horizontally."
        : "Compose complete programs vertically."
    },
    function (args = {}) {
      const state = normalizeCompositionInput(args, direction);
      return applyCompositionState(this, state, state.compositionSpec.children);
    }
  );
}

export const hconcatAction = /* @__PURE__ */ concatAction("horizontal", "hconcat");
export const vconcatAction = /* @__PURE__ */ concatAction("vertical", "vconcat");

const editCompositionLayout = /* @__PURE__ */ closedAction(
  {
    op: "editCompositionLayout",
    description: "Edit composition layout.",
    scope: "composition"
  }, LAYOUT_EDIT_OPTIONS,
  function (args = {}) {
    if (!LAYOUT_EDIT_OPTIONS.some(option => Object.hasOwn(args, option))) {
      throw nothingStated(new TypeError("editCompositionLayout requires at least one layout option."));
    }
    const current = this.compositionSpec;
    if (Object.hasOwn(args, "legends") && current.type === "facet") throw new Error("Facet uses editFacetGuides for legend placement.");
    if (current.type !== "facet" && Object.hasOwn(args, "columns")) {
      throw new Error(
        "editCompositionLayout columns is available only on a facet composition."
      );
    }
    if (current.type !== "facet" && Object.hasOwn(args, "spacing")) throw new Error("Plot spacing requires a facet composition.");
    if (current.type !== "facet" && Object.hasOwn(args, "topLane")) {
      throw new Error("topLane requires a facet composition.");
    }
    const padding = Object.hasOwn(args, "padding")
      ? normalizeCompositionPadding(args.padding, current.padding)
      : current.padding;
    let layout;
    if (current.type === "facet") {
      const gridCells = new Map(
        (current.facet.grid?.cells ?? []).map(cell => [cell.id, cell])
      );
      layout = resolveFacetLayout({
        spacing: option(args, "spacing", current.spacing),
        topLane: args.topLane === undefined ? current.topLane : args.topLane,
        plots: current.children.map(id => ({ id, ...resolveGraphicBounds(this.children[id]) })),
        children: current.children.map((id, index) => ({
          ...childDescriptor({ id, program: this.children[id] }),
          value: current.facet.values[index],
          ...(gridCells.has(id) ? {
            row: gridCells.get(id).row,
            column: gridCells.get(id).column
          } : {})
        })),
        columns: option(args, "columns", current.columns),
        gap: option(args, "gap", current.gap),
        align: option(args, "align", current.align),
        padding,
        sharedLegend: current.facet.guides.legend === "shared"
      });
    } else {
      layout = resolveCompositionLayout({
        direction: current.direction,
        children: current.children.map(id => childDescriptor({
          id,
          program: this.children[id]
        })),
        gap: option(args, "gap", current.gap),
        align: option(args, "align", current.align) === "plot" ? "start" : option(args, "align", current.align),
        padding
      });
    }
    const { topLane: _previousTopLane, ...currentLayoutSpec } = current;
    return applyCompositionState(this, {
      children: this.children,
      compositionSpec: {
        ...currentLayoutSpec,
        ...(Object.hasOwn(args, "legends") ? { legends: normalizeCompositionLegends(args.legends) } : {}),
        ...(current.type === "facet" ? { columns: layout.columns,
          ...(layout.spacing !== undefined ? { spacing: layout.spacing } : current.spacing !== undefined ? { spacing: "canvas" } : {}),
          ...(layout.topLane === undefined ? {} : { topLane: layout.topLane }) } : {}),
        gap: layout.gap,
        align: current.type !== "facet" && option(args, "align", current.align) === "plot" ? "plot" : layout.align,
        padding: layout.padding
      }
    });
  }
);

const replaceCompositionChild = /* @__PURE__ */ closedAction(
  {
    op: "replaceCompositionChild",
    description: "Replace one composition child without changing its slot.",
    scope: "composition"
  }, REPLACEMENT_OPTIONS,
  function (args = {}) {
    this._assertCompositionProgram("replaceCompositionChild");
    if (this.compositionSpec.type === "facet") {
      throw new Error("replaceCompositionChild is not available on a facet composition.");
    }
    const target = validateUserId(args.target, "Composition child target");
    if (!Object.hasOwn(this.children, target)) {
      throw new Error(`Unknown composition child "${target}".`);
    }
    if (!(args.program instanceof CoreChartProgram)) {
      throw new TypeError("replaceCompositionChild program must be a ChartProgram.");
    }
    const replacement = inheritTextMetrics(this, replayInheritedThemeFrames(
      args.program,
      this.materializationConfigs.theme
    ));
    childDescriptor({ id: target, program: replacement });
    const children = freezeOwned({
      ...this.children,
      [target]: replacement
    });
    return applyCompositionState(this, {
      children,
      compositionSpec: this.compositionSpec
    }, [target]);
  }
);

function requireConcat(program, operation) {
  program._assertCompositionProgram(operation);
  if (program.compositionSpec.type === "facet") {
    throw new Error(`${operation} is not available on a facet composition.`);
  }
}

const insertCompositionChild = /* @__PURE__ */ closedAction(
  {
    op: "insertCompositionChild",
    description: "Insert one named child into a concat composition.",
    scope: "composition"
  }, INSERTION_OPTIONS,
  function (args = {}) {
    requireConcat(this, "insertCompositionChild");
    if (!(args.program instanceof CoreChartProgram)) {
      throw new TypeError("insertCompositionChild program must be a ChartProgram.");
    }
    // Without an id the slot takes the id of the one plot it holds.
    const held = args.id === undefined ? heldPlotId(args.program) : undefined;
    if (args.id === undefined && (held === undefined || Object.hasOwn(this.children, held))) {
      let slot = this.compositionSpec.children.length + 1;
      while (Object.hasOwn(this.children, `view-${slot}`)) slot += 1;
      const free = `view-${slot}`;
      throw annotateError(new Error(held === undefined
        ? `insertCompositionChild needs an id: the program holds ${Object.keys(args.program.materializationConfigs?.plots ?? {}).length} plots, so no plot names its slot.`
        : `insertCompositionChild needs an id: the slot "${held}", named by the program's plot, already exists.`), {
        code: "invalid-option", reason: "role-missing", optionPath: "id",
        use: "insertCompositionChild", candidates: [free]
      });
    }
    const id = held ?? validateUserId(args.id, "Composition child ID");
    if (Object.hasOwn(this.children, id)) {
      throw duplicateIdError(`Composition child "${id}" already exists.`, id, "replaceCompositionChild");
    }
    if (args.before !== undefined && args.after !== undefined) {
      throw new Error("insertCompositionChild before and after are mutually exclusive.");
    }
    const inserted = inheritTextMetrics(this, replayInheritedThemeFrames(
      args.program,
      this.materializationConfigs.theme
    ));
    childDescriptor({ id, program: inserted });
    const order = [...this.compositionSpec.children];
    if (args.before !== undefined || args.after !== undefined) {
      const property = args.before !== undefined ? "before" : "after";
      const anchor = validateUserId(args[property], `Composition child ${property}`);
      const index = order.indexOf(anchor);
      if (index < 0) {
        throw annotateError(new Error(`Unknown composition child "${anchor}".`),
          { code: "missing-resource", reason: "missing-resource", resourceId: anchor, optionPath: property, candidates: order });
      }
      order.splice(index + (property === "after" ? 1 : 0), 0, id);
    } else {
      order.push(id);
    }
    return applyCompositionState(this, {
      children: freezeOwned({ ...this.children, [id]: inserted }),
      compositionSpec: { ...this.compositionSpec, children: order }
    }, [id]);
  }
);

const removeCompositionChild = /* @__PURE__ */ closedAction(
  {
    op: "removeCompositionChild",
    description: "Remove one named child from a concat composition.",
    scope: "composition"
  }, REMOVAL_OPTIONS,
  function (args = {}) {
    requireConcat(this, "removeCompositionChild");
    const target = validateUserId(args.target, "Composition child target");
    if (!Object.hasOwn(this.children, target)) {
      throw new Error(`Unknown composition child "${target}".`);
    }
    if (this.compositionSpec.children.length === 1) {
      throw new Error("removeCompositionChild must leave at least one child.");
    }
    const { [target]: _removed, ...remaining } = this.children;
    void _removed;
    return applyCompositionState(this, {
      children: freezeOwned(remaining),
      compositionSpec: {
        ...this.compositionSpec,
        children: this.compositionSpec.children.filter(id => id !== target)
      }
    });
  }
);

const reorderCompositionChildren = /* @__PURE__ */ closedAction(
  {
    op: "reorderCompositionChildren",
    description: "Reorder every named child in a concat composition.",
    scope: "composition"
  }, REORDER_OPTIONS,
  function (args = {}) {
    requireConcat(this, "reorderCompositionChildren");
    if (!Array.isArray(args.order) || args.order.length === 0 ||
        args.order.some(id => typeof id !== "string" || id.length === 0)) {
      throw new TypeError("reorderCompositionChildren order must be a non-empty child ID array.");
    }
    if (new Set(args.order).size !== args.order.length) {
      throw new Error("reorderCompositionChildren order must not contain duplicates.");
    }
    const current = this.compositionSpec.children;
    if (args.order.length !== current.length ||
        args.order.some(id => !Object.hasOwn(this.children, id))) {
      throw new Error("reorderCompositionChildren order must contain every current child exactly once.");
    }
    if (args.order.every((id, index) => id === current[index])) {
      throw new Error("reorderCompositionChildren requires an actual order change.");
    }
    return applyCompositionState(this, {
      children: this.children,
      compositionSpec: { ...this.compositionSpec, children: [...args.order] }
    });
  }
);

const editCompositionScales = /* @__PURE__ */ closedAction({
  op: "editCompositionScales", description: "Edit shared scale policies across adjacent chart views.", scope: "composition"
}, ["share"], function ({ share } = {}) {
  requireConcat(this, "editCompositionScales");
  if (share === undefined || !Object.keys(share).length) throw nothingStated(new Error("editCompositionScales requires a nonempty share edit."));
  const patch = normalizeCompositionShares(share);
  return applyCompositionState(this, { children: this.children,
    compositionSpec: { ...this.compositionSpec, share: { ...this.compositionSpec.share, ...patch } } });
});

export function registerCompositionActions(ProgramClass) {
  ProgramClass.prototype.editCompositionScales = editCompositionScales;
  ProgramClass.prototype.useProgram = useProgram;
  ProgramClass.prototype.materializeComposition = materializeComposition;
  ProgramClass.prototype.editCompositionLayout = editCompositionLayout;
  ProgramClass.prototype.replaceCompositionChild = replaceCompositionChild;
  ProgramClass.prototype.insertCompositionChild = insertCompositionChild;
  ProgramClass.prototype.removeCompositionChild = removeCompositionChild;
  ProgramClass.prototype.reorderCompositionChildren = reorderCompositionChildren;
}
