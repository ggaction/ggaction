import { withGuideVisibilityPaint } from "../../../materialization/guides/visibility.js";
import { assertGuideValuesInDomain } from "../../../materialization/guides/tickValues.js";
import { editGraphicProperties } from "../../primitives/graphicProperties.js";
import { action, closedAction } from "../../../core/action.js";
import { duplicateGuide, guideBinding } from "../singular.js";
import { isPlainObject } from "../../../core/immutable.js";
import { noOptions, validateOptionObject } from "../../../core/validation.js";
import {
  gridNames,
  editGridConfig,
  refreshGridConfig,
  resolveGridConfig,
  resolveGridGeometry,
  resolveGridPlacement,
  resolveGridResources,
  validateGridCreateArgs,
  validateGridEditArgs
} from "./resolve.js";
import { polarGuideNames } from "../polar/resolve.js";
import { resolveAutomaticGridOptions } from "../applicability.js";
import { hasPlotUnderlays } from "../../../materialization/plotDrawOrder.js";

const CARTESIAN_OPTIONS = Object.freeze(["horizontal", "vertical"]);
const POLAR_OPTIONS = Object.freeze(["theta", "radial"]);
const AGGREGATE_OPTIONS = Object.freeze([
  ...CARTESIAN_OPTIONS,
  ...POLAR_OPTIONS
]);

function removeDirection(program, direction) {
  const graphic = POLAR_OPTIONS.includes(direction)
    ? polarGuideNames(direction).grid
    : gridNames(direction).graphic;
  let next = program.editSemantic({
    property: `guide.grid.${direction}`,
    remove: true
  });
  if (next.graphicSpec.objects[graphic] !== undefined) {
    next = next.editGraphics({ target: graphic, remove: true });
  }
  return next._withoutMaterializationConfig(["guides", "grid", direction]);
}

function makeRematerialize(direction) {
  const operation = gridNames(direction);
  return action(
    {
      op: operation.rematerialize,
      description: `Recompute concrete ${direction} grid lines.`
    },
    withGuideVisibilityPaint(function (args = {}) {
      noOptions(args, operation.rematerialize);
      const storedConfig = this.guideConfigs.grid?.[direction];
      const semantic = this.semanticSpec.guides.grid?.[direction];
      if (
        storedConfig === undefined ||
        semantic?.scale !== storedConfig.scale ||
        semantic.coordinate !== storedConfig.coordinate ||
        this.graphicSpec.objects[operation.graphic]?.type !== "line"
      ) {
        throw new Error(
          `${operation.rematerialize} requires an existing ${direction} grid.`
        );
      }

      const config = refreshGridConfig(this, storedConfig);
      const geometry = resolveGridGeometry(this, config);
      let next = this._withGridConfig(direction, config);
      if (config.zIndex !== undefined) {
        const placement = resolveGridPlacement(next, config);
        next = next.editGraphics({ target: operation.graphic, remove: true }).createGraphics({ id: operation.graphic, type: "line", length: 0, ...placement });
      }
      next = next.editGraphics({
        target: operation.graphic,
        property: "length",
        value: geometry.values.length
      });
      for (const property of ["x1", "y1", "x2", "y2"]) {
        next = next.editGraphics({
          target: operation.graphic,
          property,
          value: geometry[property]
        });
      }
      next = editGraphicProperties(next, operation.graphic, {
        stroke: config.color,
        strokeWidth: config.lineWidth
      })
        .editGraphics({
          target: operation.graphic,
          property: "strokeDash",
          value: geometry.strokeDash
        });
      return hasPlotUnderlays(next) ? next.rematerializePlotDrawOrder() : next;
    })
  );
}

function makeCreate(direction) {
  const operation = gridNames(direction);
  return action(
    {
      op: operation.create,
      description: `Create a semantic and concrete ${direction} grid.`
    },
    function (args = {}) {
      validateGridCreateArgs(args, operation.create);
      if (
        this.semanticSpec.guides.grid?.[direction] !== undefined ||
        this.graphicSpec.objects[operation.graphic] !== undefined
      ) {
        throw duplicateGuide(`${operation.create} requires a missing grid.`,
          `edit${direction === "horizontal" ? "Horizontal" : "Vertical"}Grid`, guideBinding(this, "grid", direction));
      }
      const resources = resolveGridResources(this, direction, args);
      const config = resolveGridConfig(this, direction, args, resources);
      resolveGridGeometry(this, config);

      return this
        .editSemantic({
          property: `guide.grid.${direction}.scale`,
          value: resources.scale
        })
        .editSemantic({
          property: `guide.grid.${direction}.coordinate`,
          value: resources.coordinate
        })
        .createGraphics({
          id: operation.graphic,
          type: "line",
          length: 0,
          ...(resources.parent === undefined
            ? {}
            : { parent: resources.parent }),
          before: resources.before
        })
        ._withGridConfig(direction, config)[operation.rematerialize]();
    }
  );
}

function makeEdit(direction) {
  const operation = gridNames(direction);
  const editOperation = `edit${direction === "horizontal" ? "Horizontal" : "Vertical"}Grid`;
  return action(
    {
      op: editOperation,
      description: `Edit the existing ${direction} grid.`
    },
    function (args = {}) {
      validateGridEditArgs(args, editOperation);
      const storedConfig = this.guideConfigs.grid?.[direction];
      const semantic = this.semanticSpec.guides.grid?.[direction];
      if (
        storedConfig === undefined ||
        semantic?.scale !== storedConfig.scale ||
        semantic.coordinate !== storedConfig.coordinate ||
        this.graphicSpec.objects[operation.graphic]?.type !== "line"
      ) {
        // No grid in this direction yet: this edit is the request to make one.
        const { visible, ...rest } = args;
        const created = this[operation.create](rest);
        return visible === false ? created[editOperation]({ visible }) : created;
      }
      const config = editGridConfig(storedConfig, args);
      if (Array.isArray(args.values)) assertGuideValuesInDomain(this.resolvedScales[config.scale], args.values, "Grid", this);
      return this
        ._withGridConfig(direction, config)
        [operation.rematerialize]();
    }
  );
}

function normalizeDirection(value, direction) {
  if (value === false) return undefined;
  if (value === true || value === undefined) return {};
  if (!isPlainObject(value)) {
    throw new TypeError(
      `createGrid ${direction} must be a boolean or plain object.`
    );
  }
  return value;
}

const rematerializeHorizontalGrid = /* @__PURE__ */ makeRematerialize("horizontal");
const rematerializeVerticalGrid = /* @__PURE__ */ makeRematerialize("vertical");
const createHorizontalGrid = /* @__PURE__ */ makeCreate("horizontal");
const createVerticalGrid = /* @__PURE__ */ makeCreate("vertical");
const editHorizontalGrid = /* @__PURE__ */ makeEdit("horizontal");
const editVerticalGrid = /* @__PURE__ */ makeEdit("vertical");

const editGrid = /* @__PURE__ */ action(
  {
    op: "editGrid",
    description: "Edit selected existing Cartesian grid directions."
  },
  function (args = {}) {
    validateOptionObject(args, AGGREGATE_OPTIONS, "editGrid", {
      allowEmpty: false,
      emptyMessage: "editGrid requires horizontal or vertical changes.",
      emptyError: Error
    });
    for (const direction of AGGREGATE_OPTIONS) {
      if (!Object.hasOwn(args, direction)) continue;
      if (!isPlainObject(args[direction])) {
        throw new TypeError(`editGrid ${direction} must be a plain object.`);
      }
      validateGridEditArgs(
        args[direction],
        `edit${direction === "horizontal" ? "Horizontal" : "Vertical"}Grid`
      );
    }
    let next = this;
    if (args.horizontal !== undefined) {
      next = next.editHorizontalGrid(args.horizontal);
    }
    if (args.vertical !== undefined) {
      next = next.editVerticalGrid(args.vertical);
    }
    if (args.theta !== undefined) next = next.editThetaGrid(args.theta);
    if (args.radial !== undefined) next = next.editRadialGrid(args.radial);
    return next;
  }
);

export function resolveGridOptions(program, args = {}, layers = program.semanticSpec.layers) {
  validateOptionObject(args, AGGREGATE_OPTIONS, "createGrid");
  const automatic = Object.keys(args).length === 0
    ? resolveAutomaticGridOptions(program, layers)
    : undefined;
  const hasExplicitPolar = Object.hasOwn(args, "theta") ||
    Object.hasOwn(args, "radial");
  const polarDefault = automatic !== undefined &&
    (Object.hasOwn(automatic, "theta") || Object.hasOwn(automatic, "radial"));
  const horizontal = automatic !== undefined
    ? automatic.horizontal === false ? undefined : automatic.horizontal
    : polarDefault ||
    (hasExplicitPolar && args.horizontal === undefined)
    ? undefined
    : normalizeDirection(args.horizontal, "horizontal");
  const vertical = automatic !== undefined
    ? automatic.vertical === false ? undefined : automatic.vertical
    : args.vertical === undefined
    ? undefined
    : normalizeDirection(args.vertical, "vertical");
  const theta = automatic !== undefined
    ? automatic.theta
    : args.theta === undefined
      ? undefined
      : normalizeDirection(args.theta, "theta");
  const radial = automatic !== undefined
    ? automatic.radial
    : args.radial === undefined
      ? undefined
      : normalizeDirection(args.radial, "radial");
  if ([horizontal, vertical, theta, radial].every(value => value === undefined)) {
    throw new Error("createGrid requires at least one selected direction.");
  }
  return { horizontal, vertical, theta, radial };
}

const createGrid = /* @__PURE__ */ action(
  {
    op: "createGrid",
    description: "Create selected Cartesian grid directions."
  },
  function (args = {}) {
    const { horizontal, vertical, theta, radial } = resolveGridOptions(this, args);
    let next = this;
    if (horizontal !== undefined) {
      next = next.createHorizontalGrid(horizontal);
    }
    if (vertical !== undefined) {
      next = next.createVerticalGrid(vertical);
    }
    if (radial !== undefined) next = next.createRadialGrid(radial);
    if (theta !== undefined) next = next.createThetaGrid(theta);
    return next;
  }
);

const rematerializeGrid = /* @__PURE__ */ action(
  {
    op: "rematerializeGrid",
    description: "Recompute every existing grid direction."
  },
  function (args = {}) {
    noOptions(args, "rematerializeGrid");
    let next = this;
    let count = 0;
    if (this.guideConfigs.grid?.horizontal !== undefined) {
      next = next.rematerializeHorizontalGrid();
      count += 1;
    }
    if (this.guideConfigs.grid?.vertical !== undefined) {
      next = next.rematerializeVerticalGrid();
      count += 1;
    }
    if (this.guideConfigs.grid?.theta !== undefined) {
      next = next.rematerializeThetaGrid();
      count += 1;
    }
    if (this.guideConfigs.grid?.radial !== undefined) {
      next = next.rematerializeRadialGrid();
      count += 1;
    }
    if (count === 0) {
      throw new Error("rematerializeGrid requires an existing grid.");
    }
    return next;
  }
);

const removeGrid = /* @__PURE__ */ closedAction(
  {
    op: "removeGrid",
    description: "Remove selected Cartesian grid directions."
  }, AGGREGATE_OPTIONS,
  function (args = {}) {
    for (const direction of AGGREGATE_OPTIONS) {
      if (
        Object.hasOwn(args, direction) &&
        typeof args[direction] !== "boolean"
      ) {
        throw new TypeError(`removeGrid ${direction} must be a boolean.`);
      }
    }
    const existing = AGGREGATE_OPTIONS.filter(direction =>
      this.semanticSpec.guides.grid?.[direction] !== undefined ||
      this.guideConfigs.grid?.[direction] !== undefined ||
      this.graphicSpec.objects[
        POLAR_OPTIONS.includes(direction)
          ? polarGuideNames(direction).grid
          : gridNames(direction).graphic
      ] !== undefined
    );
    const selected = Object.keys(args).length === 0
      ? existing
      : AGGREGATE_OPTIONS.filter(direction => args[direction] === true);
    // Removing a grid that is not there changes nothing.
    let next = this;
    for (const direction of selected) {
      if (existing.includes(direction)) next = removeDirection(next, direction);
    }
    return next;
  }
);

export function registerGridActions(ProgramClass) {
  registerBasicGridActions(ProgramClass);
  ProgramClass.prototype.editHorizontalGrid = editHorizontalGrid;
  ProgramClass.prototype.editVerticalGrid = editVerticalGrid;
  ProgramClass.prototype.editGrid = editGrid;
  ProgramClass.prototype.removeGrid = removeGrid;
}

export function registerBasicGridActions(ProgramClass) {
  ProgramClass.prototype.createGrid = createGrid;
  ProgramClass.prototype.createHorizontalGrid = createHorizontalGrid;
  ProgramClass.prototype.createVerticalGrid = createVerticalGrid;
  ProgramClass.prototype.rematerializeGrid = rematerializeGrid;
  ProgramClass.prototype.rematerializeHorizontalGrid =
    rematerializeHorizontalGrid;
  ProgramClass.prototype.rematerializeVerticalGrid = rematerializeVerticalGrid;
}
