import { nothingStated } from "../../core/diagnostics.js";
import { editBeneathMarkFilters } from "../data/markFilterScope.js";
import { closedAction } from "../../core/action.js";
import { encodedProperty } from "../encodings/encodedProperty.js";
import { isPlainObject } from "../../core/immutable.js";
import { validateUserId } from "../../core/identifiers.js";
import { BOX_FIELDS, deriveBoxData, normalizeBoxTransform, normalizeBoxSummary } from
  "../../grammar/boxPlot.js";
import { planDerivedDataRevision } from
  "../../materialization/dataProvenance.js";
import { findDataset } from "../../selectors/datasets.js";
import { findLayer, resolveConfiguredOwner } from "../../selectors/layers.js";
import { removeOwnedMark } from "../marks/remove.js";
import {
  resolveDistributionRoles,
  setCartesianPosition,
  setCartesianRange,
  updateDistributionPositions
} from "../distributions/revision.js";
import {
  boxBarWidth,
  boxWhiskerAppearance,
  resolveBoxAppearance,
  resolveBoxMedianAppearance,
  resolveBoxOutlierAppearance,
  resolveBoxPosition,
  resolveBoxWhisker,
  resolveBoxWidth
} from "./options.js";
import { resolveBoxOrientation } from "./resolve.js";
import { boxSeriesField, boxSummaryGrouping, placeBoxSeries, placeBoxSeriesPart, releaseBoxSeries } from "./series.js";
import { requestedRectStyleDetails } from "../../grammar/roundedRect.js";
import { requestedStrokeDetails } from "../../grammar/strokeStyle.js";
import { getSourceDependentMarkSteps } from "../../materialization/marks/index.js";
import { applyMaterializationPlan, buildMaterializationPlan } from "../../materialization/planner.js";

const OPTIONS = Object.freeze([
  "target", "data", "x", "y", "summary", "whisker", "width", "outliers", "box",
  "median", "outlier"
]);



function requirePatch(value, label) {
  if (!isPlainObject(value)) {
    throw new TypeError(`editBoxPlot ${label} must be a plain object.`);
  }
  return value;
}

function resolveEditedWhisker(current, value) {
  if (value === undefined) return current;
  const patch = requirePatch(value, "whisker");
  const type = patch.type ?? current.type;
  const candidate = type === "minmax"
    ? { type, ...(Object.hasOwn(patch, "factor") ? { factor: patch.factor } : {}) }
    : {
        type,
        factor: Object.hasOwn(patch, "factor")
          ? patch.factor
          : current.type === "tukey" ? current.factor : 1.5
      };
  return resolveBoxWhisker({ ...boxWhiskerAppearance(current), ...patch, ...candidate }, "editBoxPlot");
}

function roleCandidate(program, owner, current, args) {
  return {
    source: Object.hasOwn(args, "data")
      ? validateUserId(args.data, "Box-plot data id")
      : current.source,
    ...resolveDistributionRoles(program, owner, current, args, {
      operation: "editBoxPlot",
      resolvePosition: resolveBoxPosition,
      normalize: (x, y) => ({ x, y, orientation: resolveBoxOrientation(x, y) }),
      quantitativeDefaults: { nice: true, zero: false },
      defaultFieldType: true
    })
  };
}

function sameRoleCandidate(current, candidate) {
  return candidate.source === current.source &&
    candidate.orientation === current.orientation &&
    candidate.category === current.category &&
    candidate.measure === current.measure &&
    candidate.x.fieldType === candidate.previous.x.fieldType &&
    candidate.y.fieldType === candidate.previous.y.fieldType &&
    candidate.xScale.id === candidate.previous.x.scale &&
    candidate.yScale.id === candidate.previous.y.scale &&
    candidate.xScale.edit === undefined &&
    candidate.yScale.edit === undefined;
}

function updateBoxPositions(program, owner, current, candidate, {
  hasOutliers
}) {
  const whiskerConfig = program.markConfigs[current.whiskerId];
  const capIds = [
    whiskerConfig.errorBar.lowerCapId,
    whiskerConfig.errorBar.upperCapId
  ].filter(id => id !== undefined && findLayer(program, id) !== undefined);
  const owned = [owner.id, current.whiskerId, ...capIds, current.medianId,
    ...(findLayer(program, current.outlierId) ? [current.outlierId] : [])];
  let next = updateDistributionPositions(
    program,
    owner,
    current,
    candidate,
    {
      owned,
      lower: BOX_FIELDS.q1,
      upper: BOX_FIELDS.q3,
      title: candidate.measure,
      update(next, { category, measure, categoryChannel, measureChannel }) {
        next = next._withMarkConfig(current.whiskerId, {
    ...whiskerConfig,
    errorBar: {
      ...whiskerConfig.errorBar,
      data: findLayer(next, current.whiskerId).data,
      orientation: candidate.orientation,
      positionField: candidate.category,
      positionFieldType: candidate.categoryType,
      coordinate: owner.coordinate,
      positionScale: category.scale,
      intervalScale: measure.scale
    }
        });
        next = setCartesianPosition(next, current.whiskerId, categoryChannel, {
    field: category.field,
    fieldType: category.fieldType,
    scale: category.scale
  });
        next = setCartesianRange(
    next,
    current.whiskerId,
    measureChannel,
    BOX_FIELDS.lowerWhisker,
    BOX_FIELDS.upperWhisker,
    measure.scale,
    candidate.measure
        );
        for (const [index, capId] of capIds.entries()) {
    const field = index === 0 ? BOX_FIELDS.lowerWhisker : BOX_FIELDS.upperWhisker;
    next = setCartesianPosition(next, capId, categoryChannel, {
      field: category.field,
      fieldType: category.fieldType,
      scale: category.scale
    });
    next = setCartesianPosition(next, capId, measureChannel, {
      field,
      fieldType: "quantitative",
      scale: measure.scale
    })._withMarkConfig(capId, {
      ...next.markConfigs[capId],
      fixedSpan: {
        ...next.markConfigs[capId].fixedSpan,
        orientation: candidate.orientation === "vertical"
          ? "horizontal"
          : "vertical"
      }
    });
        }
        next = setCartesianPosition(next, current.medianId, categoryChannel, {
    field: category.field,
    fieldType: category.fieldType,
    scale: category.scale
  });
        next = setCartesianPosition(next, current.medianId, measureChannel, {
    field: BOX_FIELDS.median,
    fieldType: "quantitative",
    scale: measure.scale
  });
        if (hasOutliers && findLayer(next, current.outlierId) !== undefined) {
    next = setCartesianPosition(next, current.outlierId, categoryChannel, {
      field: category.field,
      fieldType: category.fieldType,
      scale: category.scale
    });
    next = setCartesianPosition(next, current.outlierId, measureChannel, {
      field: candidate.measure,
      fieldType: "quantitative",
      scale: measure.scale
    });
        }
        return next;
      }
    }
  );
  next = next.rematerializeBarMark({ id: owner.id })
    .rematerializeErrorBar({ id: current.whiskerId });
  for (const capId of capIds) {
    next = next.materializeRuleSpan({
      id: capId,
      orientation: candidate.orientation === "vertical" ? "horizontal" : "vertical",
      size: whiskerConfig.errorBar.capSize
    });
  }
  next = next.rematerializeRuleMark({ id: current.medianId });
  if (hasOutliers && findLayer(next, current.outlierId) !== undefined) {
    next = next.rematerializePointMark({ id: current.outlierId });
  }
  return next;
}

export const editBoxPlot = /* @__PURE__ */ closedAction(
  {
    op: "editBoxPlot",
    description: "Revise one box plot and its owned components."
  }, OPTIONS,
  function (args = {}) {
    const asksForChange = OPTIONS.slice(1).some(key => Object.hasOwn(args, key));
    const owner = resolveConfiguredOwner(this, args.target, {
    config: "boxPlot", kind: "box", materialized: true,
    missing: "No box-plot owner is available.",
    ambiguous: "Box-plot owner is ambiguous; provide target."
  }, validateUserId);
    if (!asksForChange) throw nothingStated(new Error("editBoxPlot requires at least one box-plot option."));
    const beneath = editBeneathMarkFilters(this, owner.id, "editBoxPlot",
      program => program.editBoxPlot({ ...args, target: owner.id }));
    if (beneath !== undefined) return beneath;
    const current = this.markConfigs[owner.id].boxPlot;
    const summary = args.summary !== undefined
      ? args.summary === false ? undefined : normalizeBoxSummary(args.summary)
      : current.summary;
    const whisker = resolveEditedWhisker(current.whisker, args.whisker !== undefined ? args.whisker :
      (summary !== undefined && current.summary === undefined ? { type: "minmax" } : undefined));
    const whiskerAppearance = Object.fromEntries(Object.keys(boxWhiskerAppearance(args.whisker ?? {}))
      .map(key => [key, whisker[key]]));
    const width = Object.hasOwn(args, "width")
      ? resolveBoxWidth(args.width, "editBoxPlot")
      : current.width;
    if (Object.hasOwn(args, "outliers") && typeof args.outliers !== "boolean") {
      throw new TypeError("editBoxPlot outliers must be a boolean.");
    }
    const outliers = args.outliers ?? (summary !== undefined ? false : current.outliers);
    if (summary !== undefined && (whisker.type !== "minmax" || outliers)) {
      throw new Error("Precomputed box summaries require minmax whiskers and do not infer outliers.");
    }
    const boxPatch = Object.hasOwn(args, "box")
      ? requirePatch(args.box, "box")
      : {};
    const medianPatch = Object.hasOwn(args, "median")
      ? requirePatch(args.median, "median")
      : {};
    const outlierPatch = Object.hasOwn(args, "outlier")
      ? requirePatch(args.outlier, "outlier")
      : {};
    // Every part of a box is an ordinary mark between plot edits: paint given
    // to it through a mark or encoding action is its current paint.
    const paintedOn = (id, keys) => Object.fromEntries(keys
      .filter(key => id !== undefined && this.markConfigs[id]?.[key] !== undefined)
      .map(key => [key, this.markConfigs[id][key]]));
    const box = resolveBoxAppearance(
      { ...current.box, ...paintedOn(owner.id, Object.keys(current.box)), ...boxPatch },
      "editBoxPlot"
    );
    const median = resolveBoxMedianAppearance(
      { ...current.median, ...paintedOn(current.medianId, ["stroke", "strokeWidth"]), ...medianPatch },
      "editBoxPlot"
    );
    const outlier = resolveBoxOutlierAppearance(
      { ...current.outlier, ...paintedOn(current.outlierId, ["fill", "shape", "radius", "opacity"]), ...outlierPatch },
      "editBoxPlot"
    );
    // Outliers colored by a field keep that field until a fill is stated for them.
    const outlierFill = program => Object.hasOwn(outlierPatch, "fill") ||
      findLayer(program, current.outlierId)?.encoding?.color === undefined ? { fill: outlier.fill } : {};
    const boxStyleDetails = requestedRectStyleDetails(box, "Box body");
    const medianStyleDetails = requestedStrokeDetails(median, "Box median");
    if (Object.hasOwn(boxPatch, "fill") && owner.encoding?.color !== undefined) {
      // The later statement decides: the shared recovery releases the
      // encoding and says this request again.
      throw encodedProperty(
        "editBoxPlot box.fill cannot be combined with a color encoding. Use encodeColor with value to replace it.",
        owner, ["color"]
      );
    }

    const candidate = roleCandidate(this, owner, current, args);
    const sourceDataset = findDataset(this, candidate.source);
    if (sourceDataset === undefined) {
      throw new Error(`Unknown box-plot data "${candidate.source}".`);
    }
    const roleRequested = ["data", "x", "y"].some(
      key => Object.hasOwn(args, key)
    );
    const changesRoles = !sameRoleCandidate(current, candidate);
    // The colour of the body names the series unless it names the category:
    // a revised category can make a series of the colour or take it away.
    const series = boxSeriesField(owner.encoding?.color, candidate.category);
    const seriesLayout = { ownerId: owner.id, series, color: owner.encoding?.color, orientation: candidate.orientation };
    const seriesIds = { ownerId: owner.id, whiskerId: current.whiskerId, medianId: current.medianId,
      outlierId: current.outlierId };
    const movesSeries = current.series !== series ||
      (series !== undefined && candidate.orientation !== current.orientation);
    const revisesData = whisker.type !== current.whisker.type || whisker.factor !== current.whisker.factor ||
      JSON.stringify(summary) !== JSON.stringify(current.summary) || outliers !== current.outliers;
    if (changesRoles || revisesData) {
      const derived = deriveBoxData(
        sourceDataset.values,
        normalizeBoxTransform({
          type: "boxSummary",
          category: candidate.category,
          ...boxSummaryGrouping(series),
          field: candidate.measure,
          ...(summary === undefined ? {} : { summary }),
          whisker: whisker.type,
          ...(whisker.factor === undefined ? {} : { factor: whisker.factor })
        })
      );
      const hasOutliers = outliers && whisker.type === "tukey" &&
        derived.outliers.length > 0;
      const whiskerConfig = this.markConfigs[current.whiskerId];
      const capIds = [
        whiskerConfig.errorBar.lowerCapId,
        whiskerConfig.errorBar.upperCapId
      ].filter(id => id !== undefined && findLayer(this, id) !== undefined);
      const summaryRevision = planDerivedDataRevision(this, {
        owner: owner.id,
        role: "SummaryData",
        previous: current.summaryId,
        consumers: [owner.id, current.whiskerId, ...capIds, current.medianId]
      });
      const hadOutlierLayer = findLayer(this, current.outlierId) !== undefined;
      const outlierRevision = hasOutliers
        ? planDerivedDataRevision(this, {
            owner: owner.id,
            role: "OutlierData",
            ...(current.outlierDataId === undefined
              ? {}
              : { previous: current.outlierDataId }),
            consumers: hadOutlierLayer ? [current.outlierId] : []
          })
        : undefined;
      const applyEdit = program => {
        // Parts leave their slots before the summary they read changes.
        let next = movesSeries && current.series !== undefined ? releaseBoxSeries(program, seriesIds) : program;
        next = next.createBoxSummaryData({
          id: summaryRevision.id,
          source: candidate.source,
          category: candidate.category,
          ...boxSummaryGrouping(series),
          field: candidate.measure,
          ...(summary === undefined ? {} : { summary }),
          whisker: whisker.type,
          ...(whisker.factor === undefined ? {} : { factor: whisker.factor })
        });
        if (outlierRevision !== undefined) {
          next = next.createBoxOutlierData({
            id: outlierRevision.id,
            source: candidate.source,
            category: candidate.category,
            ...boxSummaryGrouping(series),
            field: candidate.measure,
            whisker: whisker.type,
            factor: whisker.factor
          });
          for (const rebind of outlierRevision.rebinds) {
            next = next.rebindLayerData(rebind);
          }
        }
        for (const rebind of summaryRevision.rebinds) {
          next = next.rebindLayerData(rebind);
        }
        next = next._withMarkConfig(current.whiskerId, {
          ...next.markConfigs[current.whiskerId],
          errorBar: {
            ...next.markConfigs[current.whiskerId].errorBar,
            source: summaryRevision.id,
            data: summaryRevision.id
          }
        });
        if (hadOutlierLayer && !hasOutliers) {
          next = removeOwnedMark(next, current.outlierId);
        }
        const { series: _series, ...unsplit } = current;
        void _series;
        next = next._withMarkConfig(owner.id, {
          ...next.markConfigs[owner.id],
          boxPlot: {
            ...unsplit,
            whisker,
            summary,
            width,
            outliers,
            box,
            median,
            outlier,
            source: candidate.source,
            orientation: candidate.orientation,
            category: candidate.category,
            measure: candidate.measure,
            ...(series === undefined ? {} : { series }),
            summaryId: summaryRevision.id,
            outlierDataId: outlierRevision?.id
          },
          barWidth: boxBarWidth(width),
          fill: box.fill,
          opacity: box.opacity,
          stroke: box.stroke,
          strokeWidth: box.strokeWidth,
          ...(Object.keys(boxStyleDetails).length === 0
            ? {}
            : { barAppearance: boxStyleDetails })
        });
        next = updateBoxPositions(next, owner, current, candidate, {
          outlierDataId: outlierRevision?.id,
          hasOutliers
        });
        if (Object.keys(whiskerAppearance).length > 0) {
          next = next.editErrorBar({ target: current.whiskerId, ...whiskerAppearance });
        }
        if (!hadOutlierLayer && hasOutliers) {
          const category = candidate.orientation === "vertical"
            ? candidate.x
            : candidate.y;
          const measure = candidate.orientation === "vertical"
            ? candidate.y
            : candidate.x;
          next = next.createBoxOutliers({
            id: current.outlierId,
            data: outlierRevision.id,
            category: candidate.category,
            categoryType: candidate.categoryType,
            measure: candidate.measure,
            orientation: candidate.orientation,
            coordinate: owner.coordinate,
            categoryScale: category.scale,
            measureScale: measure.scale,
            fill: outlier.fill,
            shape: outlier.shape,
            radius: outlier.radius,
            opacity: outlier.opacity,
            ...requestedStrokeDetails(outlier, "Box outlier")
          });
          if (!movesSeries) next = placeBoxSeriesPart(next, current.outlierId, seriesLayout);
        }
        if (movesSeries) next = placeBoxSeries(next, seriesIds, seriesLayout);
        next = next
          .encodeStroke({ target: current.medianId, value: median.stroke })
          .encodeStrokeWidth({
            target: current.medianId,
            value: median.strokeWidth
          });
        if (Object.keys(medianStyleDetails).length > 0) {
          next = next.editRuleMark({
            target: current.medianId,
            ...medianStyleDetails
          });
        }
        if (findLayer(next, current.outlierId) !== undefined) {
          next = next
            .editPointMark({
              target: current.outlierId,
              ...outlierFill(next),
              shape: outlier.shape,
              opacity: outlier.opacity,
              ...requestedStrokeDetails(outlier, "Box outlier")
            })
            .encodeRadius({ target: current.outlierId, value: outlier.radius });
        }
        // Rebind/statistical owners must see the completed revised roles, not
        // the previous summary or the intermediate component encodings.
        const dependentMarks = [owner.id, current.whiskerId, ...capIds, current.medianId,
          ...(hasOutliers ? [current.outlierId] : [])]
          .flatMap(id => getSourceDependentMarkSteps(next, id));
        next = applyMaterializationPlan(next, buildMaterializationPlan({ marks: dependentMarks }));
        next = next.releaseDerivedData(summaryRevision.release);
        if (current.outlierDataId !== undefined) {
          next = next.releaseDerivedData({ id: current.outlierDataId });
        }
        // The roles were encoded again. An order given to the category axis
        // earlier is the author's and still applies: a computed order always,
        // a listed one while the categories are the same field.
        const categoryChannel = candidate.orientation === "vertical" ? "x" : "y";
        const earlierOrder = ["x", "y"].map(channel => owner.encoding?.[channel]?.categoryOrder)
          .find(order => order !== undefined);
        if (earlierOrder !== undefined &&
            findLayer(next, owner.id).encoding?.[categoryChannel]?.categoryOrder === undefined &&
            (earlierOrder.by !== undefined || candidate.category === current.category)) {
          next = next.orderCategories({ target: owner.id, channel: categoryChannel, ...earlierOrder });
        }
        return next._withContext({
          currentMark: owner.id,
          currentData: candidate.source
        });
      };
      return applyEdit(this);
    }
    if (roleRequested && !OPTIONS.slice(4).some(
      key => Object.hasOwn(args, key)
    )) {
      return this._withContext({
        currentMark: owner.id,
        currentData: current.source
      });
    }

    const changesBox = Object.hasOwn(args, "box") || Object.hasOwn(args, "width");
    const changesMedian = Object.hasOwn(args, "median") || Object.hasOwn(args, "width");
    const changesOutlier = Object.hasOwn(args, "outlier");
    let next = this;

    next = next._withMarkConfig(owner.id, {
      ...next.markConfigs[owner.id],
      boxPlot: {
        ...current,
        whisker,
        summary,
        width,
        outliers,
        box,
        median,
        outlier,
        summaryId: current.summaryId,
        outlierDataId: current.outlierDataId
      },
      barWidth: boxBarWidth(width),
      fill: box.fill,
      opacity: box.opacity,
      stroke: box.stroke,
      strokeWidth: box.strokeWidth,
      ...(Object.keys(boxStyleDetails).length === 0
        ? {}
        : { barAppearance: boxStyleDetails })
    });

    if (Object.keys(whiskerAppearance).length > 0) {
      next = next.editErrorBar({ target: current.whiskerId, ...whiskerAppearance });
    }
    if (changesBox) next = next.rematerializeBarMark({ id: owner.id });
    if (changesMedian) {
      next = next
        .encodeStroke({ target: current.medianId, value: median.stroke })
        .encodeStrokeWidth({
          target: current.medianId,
          value: median.strokeWidth
        });
      if (Object.keys(medianStyleDetails).length > 0) {
        next = next.editRuleMark({
          target: current.medianId,
          ...medianStyleDetails
        });
      }
    }
    if (findLayer(next, current.outlierId) !== undefined && changesOutlier) {
      next = next
        .editPointMark({
          target: current.outlierId,
          ...outlierFill(next),
          shape: outlier.shape,
          opacity: outlier.opacity,
          ...requestedStrokeDetails(outlier, "Box outlier")
        })
        .encodeRadius({ target: current.outlierId, value: outlier.radius });
    }

    return next._withContext({ currentMark: owner.id, currentData: current.source });
  }
);
