// A regression made here follows its points after every request (follow.js registers that rule).
import "./follow.js";
import { reconcileRegressionPlacement } from "../../materialization/graphicHierarchy.js";
import { validateRegressionPlacement } from "../../grammar/regression/parameters.js";
import { closedAction } from "../../core/action.js";
import { validateKeys } from "../../core/validation.js";
import { normalizeRegressionParameters, normalizeRegressionPredict } from "../../grammar/regression/index.js";
import { STROKE_STYLE_PROPERTIES } from "../../grammar/strokeStyle.js";
import { planDerivedDataRevision } from "../../materialization/dataProvenance.js";
import { isHeldRegressionFit, succeedRegressionFit } from "./succession.js";
import {
  findRegressionPoint,
  fitBySeriesOrAll,
  inferRegressionGroup,
  readsSeriesGroup,
  REGRESSION_FIT_OPTIONS,
  regressionColorScale,
  requireRegressionField,
  requireRegressionObject,
  statedRegressionRevision
} from "./resolve.js";

const REGRESSION_OPTIONS = Object.freeze(["target", "x", "y", ...REGRESSION_FIT_OPTIONS]);

export const createRegression = /* @__PURE__ */ closedAction(
  {
    op: "createRegression",
    description: "Fit and layer regression lines with optional interval bands."
  }, REGRESSION_OPTIONS,
  function (args = {}) {
    const placement = validateRegressionPlacement(args.placement);
    // Fields read from the points follow the points; fields the author names
    // stay as named. A stated binding decides either way.
    const sourceBinding = args.sourceBinding ??
      (args.x === undefined && args.y === undefined ? "follow" : "fixed");
    if (!["fixed", "follow"].includes(sourceBinding)) {
      throw new Error('Regression sourceBinding must be "fixed" or "follow".');
    }
    const point = findRegressionPoint(this, args.target);
    // Points carry one regression. Asked for again, it is the same regression:
    // the request revises it with what it states, as a second createTitle or
    // createLegend revises the one that is there, and a request that states
    // nothing leaves it as it is.
    if (this.markConfigs[point.id]?.regression !== undefined) {
      const stated = statedRegressionRevision(args);
      return Object.keys(stated).length === 0 ? this : this.editRegression({ ...stated, target: point.id });
    }
    const x = args.x === undefined
      ? point.encoding.x.field
      : requireRegressionField(args.x, "Regression x");
    const y = args.y === undefined
      ? point.encoding.y.field
      : requireRegressionField(args.y, "Regression y");
    const grouping = inferRegressionGroup(point, args);
    const coordinate = point.coordinate;
    const xScale = point.encoding.x.scale;
    const yScale = point.encoding.y.scale;
    if (coordinate === undefined || xScale === undefined || yScale === undefined) {
      throw new Error(
        "createRegression target requires stored coordinate and scales."
      );
    }
    const parameters = normalizeRegressionParameters(args);
    const predict = normalizeRegressionPredict(args.predict);
    const regressionDefinition = {
      ...parameters,
      ...(predict === undefined ? {} : { predict }),
      ...(args.missing === undefined ? {} : { missing: args.missing })
    };
    let band = false;
    if (parameters.method === "loess") {
      if (args.band !== undefined && args.band !== false) {
        throw new Error("LOESS regression does not support a band object.");
      }
    } else if (parameters.interval === false) {
      if (args.band !== undefined && args.band !== false) {
        throw new Error("Regression interval false cannot include a band object.");
      }
    } else if (args.band !== false) {
      band = requireRegressionObject(args.band ?? {}, "Regression band");
    }
    const line = requireRegressionObject(args.line ?? {}, "Regression line");
    if (band !== false) {
      validateKeys(
        band,
        [
          "color", "opacity", "stroke", "strokeWidth", "curve",
          ...STROKE_STYLE_PROPERTIES
        ],
        "regression band"
      );
    }
    validateKeys(
      line,
      ["strokeWidth", "curve", ...STROKE_STYLE_PROPERTIES],
      "regression line"
    );
    const namespace = point.id;
    const fitId = `${namespace}RegressionData`;
    // An earlier fit of these points that another dataset still reads holds
    // the id: this fit takes the next revision id and succeeds it.
    const earlier = isHeldRegressionFit(this, fitId);
    const dataId = earlier
      ? planDerivedDataRevision(this, { owner: point.id, role: "RegressionData", previous: fitId, consumers: [] }).id
      : fitId;
    const bandId = `${namespace}RegressionBands`;
    const lineId = `${namespace}RegressionLines`;
    const fitBy = groupBy => {
      let next = this
        .createRegressionData({
          id: dataId,
          source: point.data,
          x,
          y,
          ...(groupBy === undefined ? {} : { groupBy }),
          ...regressionDefinition
        });
      if (band !== false) {
        next = next.createRegressionBand({
          id: bandId,
          data: dataId,
          x,
          lower: "__regression_ci_lower",
          upper: "__regression_ci_upper",
          ...(groupBy === undefined ? {} : { groupBy }),
          coordinate,
          xScale,
          yScale,
          ...band
        });
      }
      next = next.createRegressionLine({
        id: lineId,
        data: dataId,
        x,
        y,
        ...(groupBy === undefined ? {} : { groupBy, colorScale: regressionColorScale(point, groupBy) }),
        coordinate,
        xScale,
        yScale,
        ...line
      });
      return { next, groupBy };
    };
    // Read from the points, the grouping is their series when each can be fitted.
    const fitted = readsSeriesGroup(args) && grouping !== undefined
      ? fitBySeriesOrAll(() => fitBy(grouping), () => fitBy(undefined)) : fitBy(grouping);
    const { groupBy } = fitted;
    const colorScale = regressionColorScale(point, groupBy);
    let { next } = fitted;
    next = next._withMarkConfig(point.id, {
      ...next.markConfigs[point.id],
      regression: {
        source: point.data,
        x,
        y,
        groupBy,
        // A grouping read from the points' series is theirs to change later.
        ...(readsSeriesGroup(args) ? { groupByInferred: true } : {}),
        coordinate,
        xScale,
        yScale,
        colorScale,
        dataId,
        bandId: band === false ? undefined : bandId,
        lineId,
        ...(Object.hasOwn(args, "placement") ? { placement } : {}),
        parameters: regressionDefinition
      }
    });
    if (earlier) next = succeedRegressionFit(next, fitId, dataId);
    if (placement === "plot-last") next = reconcileRegressionPlacement(next, point.id);
    // Recording that it follows is not a request about the points: the fitted
    // line stays the current mark and its data the current data, either way.
    return sourceBinding === "follow"
      ? next.editSemantic({
          property: `layer[${point.id}].derivedBindings.regression`,
          value: { mode: "follow", roles: ["data", "x", "y"] }
        })._withContext(next.context)
      : next;
  }
);
