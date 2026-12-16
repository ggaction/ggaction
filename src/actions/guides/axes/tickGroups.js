import { assertAxisFrame, previewAxisFrame } from "./frame.js";
import { selectCartesianAxis } from "../../../selectors/axes.js";
import { resolveAxisTickEditConfig } from "./ticks.js";
import { withDeferredAxisLabelSync } from "../../../materialization/guides/axisLabelSync.js";
import { resolveAxisLabelEditConfig } from "./labels.js";
import { withGuideLayoutValidation } from "../../../materialization/guides/layout.js";
import { action } from "../../../core/action.js";
import { isPlainObject } from "../../../core/immutable.js";
import { validateKeys, validateOptionObject } from "../../../core/validation.js";

const CREATE_OPTIONS = Object.freeze(["target",
  "scale",
  "position",
  "count",
  "values",
  "rounding",
  "ticks",
  "labels"
]);
const EDIT_OPTIONS = Object.freeze(["target",
  "position",
  "count",
  "values",
  "rounding",
  "ticks",
  "labels"
]);
const TICK_OPTIONS = Object.freeze(["length", "color", "lineWidth", "alongOffset", "strokeDash", "strokeDashMap"]);
const LABEL_OPTIONS = Object.freeze([
  "offset",
  "format",
  "color",
  "fontSize",
  "fontFamily",
  "fontWeight",
  "rotation",
  "maxWidth",
  "wrap",
  "lineHeight",
  "overlap",
  "labelMap",
  "alongOffset",
  "flush", "flushThreshold",
  "colorMap",
  "align",
  "responsive"
]);
const SHARED_CREATE = Object.freeze(["target", "scale", "position", "count", "values", "rounding"]);
const SHARED_EDIT = Object.freeze(["target", "position", "count", "values", "rounding"]);

function validateNested(value, supported, label) {
  if (!isPlainObject(value)) {
    throw new TypeError(`${label} must be a plain object.`);
  }

  validateKeys(value, supported, label);
}

export function validateAxisTickGroupArgs(args, operation, create) {
  validateOptionObject(
    args,
    create ? CREATE_OPTIONS : EDIT_OPTIONS,
    operation,
    { allowEmpty: create }
  );

  if (Object.hasOwn(args, "count") && Object.hasOwn(args, "values")) {
    throw new Error(`${operation} cannot use count and values together.`);
  }

  if (Object.hasOwn(args, "ticks")) {
    validateNested(args.ticks, TICK_OPTIONS, `${operation}.ticks`);
  }

  if (Object.hasOwn(args, "labels")) {
    validateNested(args.labels, LABEL_OPTIONS, `${operation}.labels`);
  }

}

function select(source, keys) {
  const result = {};

  for (const key of keys) {
    if (Object.hasOwn(source, key)) result[key] = source[key];
  }

  return result;
}

function names(channel) {
  const prefix = channel === "x" ? "X" : "Y";
  return {
    create: `create${prefix}AxisTicksAndLabels`,
    edit: `edit${prefix}AxisTicksAndLabels`,
    createTicks: `create${prefix}AxisTicks`,
    createLabels: `create${prefix}AxisLabels`,
    editTicks: `edit${prefix}AxisTicks`,
    editLabels: `edit${prefix}AxisLabels`
  };
}

// Validate original options before a materialization plan stores normalized arguments.
export function validateAxisTickGroupEditConfig(program, channel, args, axisId = channel) {
  validateAxisTickGroupArgs(args, names(channel).edit, false);
  const shared = select(args, SHARED_EDIT);
  const hasShared = Object.keys(shared).length > 0;
  if (hasShared || Object.hasOwn(args, "ticks")) {
    resolveAxisTickEditConfig(program, channel, { ...shared, ...(args.ticks ?? {}) }, axisId);
  }
  if (hasShared || Object.hasOwn(args, "labels")) {
    resolveAxisLabelEditConfig(program, channel, { ...shared, ...(args.labels ?? {}) }, axisId);
  }
}

function makeCreate(channel) {
  const operation = names(channel);

  return action(
    {
      op: operation.create,
      description: `Create ${channel}-axis ticks and labels.`
    },
    withGuideLayoutValidation(function (args = {}) {
      validateAxisTickGroupArgs(args, operation.create, true);
      const shared = select(args, SHARED_CREATE);
      const tickArgs = { ...shared, ...(args.ticks ?? {}) };
      const labelArgs = {
        ...select(shared, ["target", "scale", "position"]),
        ...(args.labels ?? {})
      };

      const selected = selectCartesianAxis(this, channel, tickArgs, { create: true });
      assertAxisFrame(previewAxisFrame(this, channel, selected.id,
        { scale: selected.options.scale ?? channel }, { ticks: true, labels: true }));
      return this[operation.createTicks](tickArgs)[operation.createLabels](
        labelArgs
      );
    })
  );
}

function makeEdit(channel) {
  const operation = names(channel);

  return action(
    {
      op: operation.edit,
      description: `Edit ${channel}-axis ticks and labels.`
    },
    withGuideLayoutValidation(function (args = {}) {
      validateAxisTickGroupArgs(args, operation.edit, false);
      const shared = select(args, SHARED_EDIT);
      const hasShared = Object.keys(shared).length > 0;
      let next = this;
      const editsLabels = hasShared || Object.hasOwn(args, "labels");

      if (hasShared || Object.hasOwn(args, "ticks")) {
        const editTicks = candidate => candidate[operation.editTicks]({
          ...shared,
          ...(args.ticks ?? {})
        });
        next = editsLabels
          ? withDeferredAxisLabelSync(next, selectCartesianAxis(next, channel, shared, { create: false }).id, editTicks)
          : editTicks(next);
      }

      if (editsLabels) {
        next = next[operation.editLabels]({
          ...shared,
          ...(args.labels ?? {})
        });
      }

      return next;
    })
  );
}

const createXAxisTicksAndLabels = /* @__PURE__ */ makeCreate("x");
const createYAxisTicksAndLabels = /* @__PURE__ */ makeCreate("y");
const editXAxisTicksAndLabels = /* @__PURE__ */ makeEdit("x");
const editYAxisTicksAndLabels = /* @__PURE__ */ makeEdit("y");

export function registerAxisTickGroupActions(Class) {
  Class.prototype.createXAxisTicksAndLabels = createXAxisTicksAndLabels;
  Class.prototype.createYAxisTicksAndLabels = createYAxisTicksAndLabels;
  Class.prototype.editXAxisTicksAndLabels = editXAxisTicksAndLabels;
  Class.prototype.editYAxisTicksAndLabels = editYAxisTicksAndLabels;
}
