import { findDataset } from "../../selectors/datasets.js";
import { findLayer } from "../../selectors/layers.js";
import { closedAction } from "../../core/action.js";

import {
  requestedStrokeDetails,
  STROKE_STYLE_PROPERTIES
} from "../../grammar/strokeStyle.js";

const MEDIAN_OPTIONS = Object.freeze([
  "id", "owner", "data", "category", "categoryType", "measure",
  "coordinate", "categoryScale", "measureScale", "orientation", "stroke",
  "strokeWidth", ...STROKE_STYLE_PROPERTIES
]);
const OUTLIER_OPTIONS = Object.freeze([
  "id", "data", "category", "categoryType", "measure", "coordinate",
  "categoryScale", "measureScale", "orientation", "fill", "shape", "radius", "opacity",
  ...STROKE_STYLE_PROPERTIES
]);

export const createBoxMedian = /* @__PURE__ */ closedAction(
  {
    op: "createBoxMedian",
    description: "Create a median rule spanning one concrete box body."
  }, MEDIAN_OPTIONS,
  function (args = {}) {
    if (!["vertical", "horizontal"].includes(args.orientation)) {
      throw new Error(`Unsupported box median orientation "${args.orientation}".`);
    }
    const categoryAction = args.orientation === "vertical" ? "encodeX" : "encodeY";
    const measureAction = args.orientation === "vertical" ? "encodeY" : "encodeX";
    let next = this.createRuleMark({
      id: args.id,
      data: args.data,
      ...requestedStrokeDetails(args, "Box median")
    });
    next = next[categoryAction]({
      target: args.id,
      field: args.category,
      fieldType: args.categoryType,
      coordinate: args.coordinate,
      scale: { id: args.categoryScale }
    });
    next = next[measureAction]({
      target: args.id,
      field: args.measure,
      fieldType: "quantitative",
      coordinate: args.coordinate,
      scale: { id: args.measureScale }
    });
    next = next
      .encodeStroke({ target: args.id, value: args.stroke })
      .encodeStrokeWidth({ target: args.id, value: args.strokeWidth });
    next = next._withMarkConfig(args.id, {
      ...next.markConfigs[args.id],
      boxSpanOwner: args.owner
    });
    return next.rematerializeRuleMark({ id: args.id });
  }
);

export const createBoxOutliers = /* @__PURE__ */ closedAction(
  {
    op: "createBoxOutliers",
    description: "Create concrete point symbols for box-plot outlier rows."
  }, OUTLIER_OPTIONS,
  function (args = {}) {
    if (!["vertical", "horizontal"].includes(args.orientation)) {
      throw new Error(`Unsupported box outlier orientation "${args.orientation}".`);
    }
    const categoryAction = args.orientation === "vertical" ? "encodeX" : "encodeY";
    const measureAction = args.orientation === "vertical" ? "encodeY" : "encodeX";
    let next = this.createPointMark({
      id: args.id,
      data: args.data,
      shape: args.shape,
      fill: args.fill ?? "#111111",
      ...requestedStrokeDetails(args, "Box outlier")
    });
    next = next[categoryAction]({
      target: args.id,
      field: args.category,
      fieldType: args.categoryType,
      coordinate: args.coordinate,
      scale: { id: args.categoryScale }
    });
    next = next[measureAction]({
      target: args.id,
      field: args.measure,
      fieldType: "quantitative",
      coordinate: args.coordinate,
      scale: { id: args.measureScale }
    });
    return next
      .encodeRadius({ target: args.id, value: args.radius })
      .encodeOpacity({ target: args.id, value: args.opacity });
  }
);


// The outliers of the boxes a filter retained: a box of a split plot is one
// category and series, so its outliers are kept by both values.
function retainedBoxes(rows, fields) {
  const seen = new Set();
  const boxes = rows.filter(row => {
    const key = JSON.stringify(fields.map(field => row[field]));
    return !seen.has(key) && seen.add(key);
  }).map(row => fields.map(field => ({ type: "binary", op: "eq", left: { type: "field", name: field },
    right: { type: "literal", value: row[field] } })).reduce((left, right) => ({ type: "binary", op: "and", left, right })));
  const anyOf = nodes => nodes.length === 1 ? nodes[0] : { type: "binary", op: "or",
    left: anyOf(nodes.slice(0, nodes.length >> 1)), right: anyOf(nodes.slice(nodes.length >> 1)) };
  return { version: 2, registry: "standard@1", root: anyOf(boxes) };
}

// A box selection retains complete boxes, including the median, whisker
// caps and outliers. All members must be rebound before any scale consumer runs.
export function synchronizeBoxFilter(program, target, filteredData) {
  const box = program.markConfigs[target]?.boxPlot;
  if (box?.materialized !== true) return program;
  const whisker = program.markConfigs[box.whiskerId]?.errorBar;
  const summaryMembers = [box.whiskerId, box.medianId,
    whisker?.lowerCapId, whisker?.upperCapId].filter(id => findLayer(program, id));
  const summary = filteredData ?? box.summaryId;
  const rows = findDataset(program, summary).values;
  let next = program;
  const bind = (id, data) => {
    next = next.editSemantic({ property: `layer[${id}].data`, value: data });
    const { markFilter: previous, ...config } = next.markConfigs[id] ?? {};
    next = next._withMarkConfig(id, filteredData === undefined ? config : {
      // Empty means the filter left no box. A plot that merely has no
      // outliers is not an empty view and must not freeze the scale domains.
      ...config, markFilter: { owner: target, dataset: data, empty: rows.length === 0 }
    });
  };
  for (const id of summaryMembers) bind(id, summary);
  if (findLayer(next, box.outlierId) && box.outlierDataId) {
    const filterId = `${filteredData ?? program.markConfigs[target]?.markFilter?.dataset}Outliers`;
    if (filteredData !== undefined) {
      const categories = [...new Set(rows.map(row => row[box.category]))];
      const selector = categories.length === 0 ? {
        field: box.category,
        noneOf: [...new Set(findDataset(next, box.outlierDataId).values.map(row => row[box.category]))]
      } : box.series === undefined ? { field: box.category, oneOf: categories }
        : { where: retainedBoxes(rows, [box.category, box.series]) };
      if (findDataset(next, filterId)) {
        bind(box.outlierId, box.outlierDataId);
        next = next.releaseDerivedData({ id: filterId });
      }
      next = next.filterData({ id: filterId, source: box.outlierDataId, ...selector });
      bind(box.outlierId, filterId);
    } else {
      bind(box.outlierId, box.outlierDataId);
      if (findDataset(next, filterId)) next = next.releaseDerivedData({ id: filterId });
    }
  }
  return next;
}