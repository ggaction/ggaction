import { categoryOrderDataset, unfilteredMarkDataset } from "../../selectors/datasets.js";
import { resolveCategoryOrderAssignment } from "../../materialization/categoryOrder.js";
import { closedAction } from "../../core/action.js";
import { annotateError, nothingThere } from "../../core/diagnostics.js";
import { compositionChannel } from "../../selectors/plotComposition.js";

import { findScaleConsumers } from "../../materialization/scales/consumers/index.js";
import {
  applyMaterializationPlan,
  planScaleGuideRematerialization
} from "../../materialization/dependencies.js";
import {
  getMarkMaterializationStep,
  getSourceDependentMarkSteps
} from "../../materialization/marks/index.js";
import { buildMaterializationPlan } from "../../materialization/planner.js";
import {
  CATEGORY_ORDER_AGGREGATES,
  normalizeCategoryOrder,
  resolveCategoryOrder
} from "../../grammar/categoryOrder.js";

const ORDER_OPTIONS = Object.freeze(["target", "channel", "values", "by", "direction"]);
const REMOVE_OPTIONS = Object.freeze(["target", "channel"]);


const MEASURE_CHANNEL = Object.freeze({ x: "y", y: "x", theta: "radius" });

// What a plot draws for each category, said the way a category order says it.
// A request that names no order means this one: the bars sorted by their own
// height, the slices by their own share.
function ownMeasure(program, layer, channel) {
  const category = layer.encoding[channel];
  if (channel === "theta" && category.aggregate === "count") return "count";
  if (channel === "theta" && category.aggregate === "sum" && typeof category.weight === "string") {
    return { field: category.weight, aggregate: "sum" };
  }
  const measure = layer.encoding[MEASURE_CHANNEL[channel]];
  const meaning = measure === undefined ? undefined : compositionChannel(program, measure, layer.data);
  const operations = meaning?.measurement.operations ?? [];
  if (operations.length === 1 && operations[0] === "count") return "count";
  if (operations.length === 1 && typeof meaning.field === "string" && CATEGORY_ORDER_AGGREGATES.includes(operations[0])) {
    return { field: meaning.field, aggregate: operations[0] };
  }
  const field = typeof meaning?.field === "string" ? `"${meaning.field}"` : "<field>";
  throw annotateError(new Error(
    `Category order requires exactly one of values or by. Mark "${layer.id}" draws no single summary for each category: ` +
    `pass by: { field: ${field}, aggregate } with ${CATEGORY_ORDER_AGGREGATES.join(", ")}, or by: "category".`
  ), { code: "invalid-option", optionPath: "by", use: "orderCategories", candidates: CATEGORY_ORDER_AGGREGATES });
}

function rematerializeAssignment(program, scaleId) {
  const consumers = findScaleConsumers(program, scaleId);
  const directMarks = consumers.map(consumer =>
    getMarkMaterializationStep(program, consumer.layer)
  );
  return applyMaterializationPlan(program, buildMaterializationPlan({
    scales: [{
      op: "rematerializeScale",
      args: { id: scaleId, guides: false, marks: false }
    }],
    marks: [
      ...directMarks,
      ...directMarks.flatMap(step =>
        step === undefined
          ? []
          : getSourceDependentMarkSteps(program, step.args.id)
      )
    ],
    guides: planScaleGuideRematerialization(program, scaleId)
  }));
}

export const orderCategories = /* @__PURE__ */ closedAction(
  { op: "orderCategories", description: "Assign semantic order to a categorical position." }, ORDER_OPTIONS,
  function (args = {}) {
    const { layer, encoding, dataset, channel } = resolveCategoryOrderAssignment(this, args, "orderCategories");
    // `by: "value"` is the value the plot draws, which an order that names nothing follows too.
    const follows = args.values === undefined && (args.by === undefined || args.by === "value");
    const order = normalizeCategoryOrder(follows ? { ...args, by: ownMeasure(this, layer, channel) } : args);
    // Only a list the author states is checked against the data; one a rebuild
    // hands back is the stored list, whose absent values are skipped. A list
    // orders the field's categories: one a mark filter hides is still one.
    const unfiltered = order.values === undefined ? undefined : unfilteredMarkDataset(this, layer);
    const rows = unfiltered?.values?.some(row => row?.[encoding.field] !== undefined) ? unfiltered
      : categoryOrderDataset(this, layer, dataset, order);
    resolveCategoryOrder(rows.values, encoding.field, order, { strict: this.actionStack.length === 1 });
    const edited = this.editSemantic({
      property: `layer[${layer.id}].encoding.${channel}.categoryOrder`,
      value: order
    });
    // An order that names nothing follows what the plot draws: a revision that
    // changes the plot's statistic or measure orders the categories by the new one.
    return rematerializeAssignment(follows
      ? edited._withMaterializationConfig(["measureOrders", layer.id, channel], { measure: true })
      : edited._withoutMaterializationConfig(["measureOrders", layer.id, channel]), encoding.scale);
  }
);

export const removeCategoryOrder = /* @__PURE__ */ closedAction(
  { op: "removeCategoryOrder", description: "Restore automatic category order." }, REMOVE_OPTIONS,
  function (args = {}) {
    const { layer, encoding, channel } = resolveCategoryOrderAssignment(
      this,
      args,
      "removeCategoryOrder",
      { activeOnly: args.target === undefined }
    );
    if (encoding.categoryOrder === undefined) {
      throw nothingThere(
        `Mark "${layer.id}" ${channel} encoding has no category order assignment.`
      );
    }
    const edited = this.editSemantic({
        property: `layer[${layer.id}].encoding.${channel}.categoryOrder`,
        remove: true
      })._withoutMaterializationConfig(["measureOrders", layer.id, channel]);
    return rematerializeAssignment(edited, encoding.scale);
  }
);

export function registerCategoryOrderActions(ProgramClass) {
  ProgramClass.prototype.orderCategories = orderCategories;
  ProgramClass.prototype.removeCategoryOrder = removeCategoryOrder;
}
