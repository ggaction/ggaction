import { reconcileRegressionPlacement } from "../../materialization/graphicHierarchy.js";
import {
  applyMaterializationPlan,
  planLayersDataRematerialization
} from "../../materialization/dependencies.js";
import { validateRegressionPlacement } from "../../grammar/regression/parameters.js";
import { closedAction } from "../../core/action.js";
import { advisedError, annotateError, nothingStated, stepRequired } from "../../core/diagnostics.js";
import { isPlainObject } from "../../core/immutable.js";
import { validateUserId } from "../../core/identifiers.js";
import {
  validateKeys,
  validateNonEmptyString,
  validateNonNegativeFinite,
  validateUnitInterval
} from "../../core/validation.js";
import { normalizeRegressionParameters, normalizeRegressionPredict } from "../../grammar/regression/index.js";
import { validateCurveInterpolation } from "../../grammar/curveCommands.js";
import {
  requestedStrokeDetails,
  STROKE_STYLE_PROPERTIES
} from "../../grammar/strokeStyle.js";
import { planDerivedDataRevision } from
  "../../materialization/dataProvenance.js";
import { findLayer } from "../../selectors/layers.js";
import { removeOwnedMark } from "../marks/remove.js";
import { removeOwnedColorLegends } from "../guides/legends/remove.js";
import {
  fitBySeriesOrAll, followedRegressionGroup, impliedRegressionMark, regressionColorScale, regressionOwners,
  requireRegressionField, withInferredGroup,
  SERIES_GROUP
} from "./resolve.js";
import { releaseRegressionColorScale } from "./remove.js";
import { buildSourceRevisionPlan, applyRevisionPlan } from "../data/edit.js";

const OPTIONS = Object.freeze([
  "target", "data", "x", "y", "groupBy", "method", "degree", "span", "robustIterations",
  "confidenceMethod", "level", "confidence", "interval", "band", "line"
  , "predict", "sourceBinding", "missing", "placement"
]);
const BAND_OPTIONS = Object.freeze([
  "color", "opacity", "stroke", "strokeWidth", "curve",
  ...STROKE_STYLE_PROPERTIES
]);
const LINE_OPTIONS = Object.freeze([
  "strokeWidth", "curve", ...STROKE_STYLE_PROPERTIES
]);

export function resolveRegressionOwner(program, requested) {
  const eligible = regressionOwners(program);
  if (requested !== undefined) {
    const id = validateUserId(requested, "Regression owner id");
    const layer = findLayer(program, id);
    if (layer === undefined || !eligible.includes(layer)) {
      throw annotateError(new Error(`Unknown regression owner "${id}".`),
        { code: "missing-resource", resourceId: id, optionPath: "target", candidates: eligible.map(owner => owner.id) });
    }
    return layer;
  }
  const implied = impliedRegressionMark(program, eligible);
  if (implied !== undefined) return implied;
  if (eligible.length === 0) {
    throw annotateError(advisedError("No regression owner is available: this chart has no regression to edit.",
      " Fit one with createRegression on a point mark with two quantitative positions."),
    { code: "missing-resource", reason: "missing-resource", candidates: [], use: "createRegression" });
  }
  throw annotateError(new Error("Regression owner is ambiguous; provide target."),
    { code: "ambiguous-resource", optionPath: "target", candidates: eligible.map(owner => owner.id) });
}

// The grouping the points' series give a regression that is handed back to them.
function seriesGroup(owner, current) {
  const { groupBy, ambiguous } = followedRegressionGroup(owner, current);
  if (ambiguous === undefined) return groupBy;
  throw annotateError(new Error(
    `editRegression groupBy: true is ambiguous: "${owner.id}" is drawn in more than one series ` +
    `(${ambiguous.map(field => `"${field}"`).join(", ")}). Name the field.`
  ), { code: "ambiguous-resource", optionPath: "groupBy", target: owner.id, candidates: ambiguous });
}

function requirePatch(value, keys, label) {
  if (!isPlainObject(value)) {
    throw new TypeError(`${label} must be a plain object.`);
  }
  validateKeys(value, keys, label);
  return value;
}

function validateBandPatch(value) {
  if (value === false) return false;
  const patch = requirePatch(value, BAND_OPTIONS, "editRegression band");
  if (Object.hasOwn(patch, "color")) {
    validateNonEmptyString(patch.color, "Regression band color");
  }
  if (Object.hasOwn(patch, "opacity")) {
    validateUnitInterval(patch.opacity, "Regression band opacity");
  }
  if (Object.hasOwn(patch, "stroke")) {
    if (patch.stroke !== false) {
      validateNonEmptyString(patch.stroke, "Regression band stroke");
    }
  }
  if (Object.hasOwn(patch, "strokeWidth")) {
    validateNonNegativeFinite(
      patch.strokeWidth,
      "Regression band strokeWidth"
    );
  }
  if (patch.stroke === false && Object.hasOwn(patch, "strokeWidth")) {
    throw new Error(
      "editRegression band cannot set strokeWidth while removing stroke."
    );
  }
  if (Object.hasOwn(patch, "curve")) {
    validateCurveInterpolation(patch.curve);
  }
  requestedStrokeDetails(patch, "editRegression band");
  return patch;
}

function validateLinePatch(value) {
  const patch = requirePatch(value, LINE_OPTIONS, "editRegression line");
  if (Object.hasOwn(patch, "strokeWidth")) {
    validateNonNegativeFinite(
      patch.strokeWidth,
      "Regression line strokeWidth"
    );
  }
  if (Object.hasOwn(patch, "curve")) {
    validateCurveInterpolation(patch.curve);
  }
  requestedStrokeDetails(patch, "editRegression line");
  return patch;
}

function resolveParameters(previous, args) {
  const method = args.method ?? previous.method;
  const raw = { method };
  for (const key of [
    "degree", "span", "robustIterations", "confidenceMethod", "level", "confidence", "interval"
  ]) {
    if (Object.hasOwn(args, key)) raw[key] = args[key];
  }
  const inheritsLevel = !Object.hasOwn(raw, "confidence");
  if (method === previous.method && args.interval !== false) {
    for (const key of [
      "degree", "span", "robustIterations", "confidenceMethod", "level", "interval"
    ]) {
      if (
        !Object.hasOwn(raw, key) &&
        (key !== "level" || inheritsLevel) &&
        Object.hasOwn(previous, key)
      ) {
        raw[key] = previous[key];
      }
    }
  } else if (!["loess", "exp"].includes(method) && !["loess", "exp"].includes(previous.method) && args.interval !== false) {
    for (const key of ["confidenceMethod", "level", "interval"]) {
      if (
        !Object.hasOwn(raw, key) &&
        (key !== "level" || inheritsLevel) &&
        Object.hasOwn(previous, key)
      ) {
        raw[key] = previous[key];
      }
    }
  }
  const parameters = normalizeRegressionParameters(raw);
  const predict = Object.hasOwn(args, "predict")
    ? args.predict === false ? undefined : normalizeRegressionPredict(args.predict)
    : previous.predict;
  const missing = Object.hasOwn(args, "missing") ? args.missing : previous.missing;
  if (missing !== undefined && !["error", "drop"].includes(missing)) {
    throw new Error('Regression missing must be "error" or "drop".');
  }
  return {
    ...parameters,
    ...(predict === undefined ? {} : { predict }),
    ...(missing === undefined ? {} : { missing })
  };
}

function updateRegressionLineSemantics(program, current, {
  x,
  y,
  groupBy,
  colorScale
}) {
  let next = program
    .editSemantic({
      property: `layer[${current.lineId}].encoding.x.field`,
      value: x
    })
    .editSemantic({
      property: `layer[${current.lineId}].encoding.y.field`,
      value: y
    });
  if (groupBy === undefined) {
    if (findLayer(next, current.lineId).encoding?.group !== undefined) {
      next = next.editSemantic({
        property: `layer[${current.lineId}].encoding.group`,
        remove: true
      });
    }
    if (findLayer(next, current.lineId).encoding?.color !== undefined) {
      next = next.editSemantic({
        property: `layer[${current.lineId}].encoding.color`,
        remove: true
      });
      next = removeOwnedColorLegends(next, current.lineId);
    }
    return next;
  }
  next = findLayer(next, current.lineId).encoding?.group === undefined
    ? next.encodeGroup({ target: current.lineId, field: groupBy })
    : next.editSemantic({
        property: `layer[${current.lineId}].encoding.group.field`,
        value: groupBy
      });
  const color = findLayer(next, current.lineId).encoding?.color;
  if (color === undefined || color.scale !== colorScale) {
    next = next.encodeColor({
      target: current.lineId,
      field: groupBy,
      scale: { id: colorScale }
    });
  } else {
    next = next.editSemantic({
      property: `layer[${current.lineId}].encoding.color.field`,
      value: groupBy
    });
  }
  return next;
}

function updateRegressionBandSemantics(program, bandId, { x, groupBy }) {
  if (bandId === undefined) return program;
  let next = program.editSemantic({
    property: `layer[${bandId}].encoding.x.field`,
    value: x
  });
  const layer = findLayer(next, bandId);
  if (groupBy === undefined && layer.encoding?.group !== undefined) {
    next = next.editSemantic({
      property: `layer[${bandId}].encoding.group`,
      remove: true
    });
  } else if (groupBy !== undefined) {
    next = layer.encoding?.group === undefined
      ? next.encodeGroup({ target: bandId, field: groupBy })
      : next.editSemantic({
          property: `layer[${bandId}].encoding.group.field`,
          value: groupBy
        });
  }
  const config = next.markConfigs[bandId];
  return next._withMarkConfig(bandId, {
    ...config,
    errorBand: {
      ...config.errorBand,
      position: { ...config.errorBand.position, field: x },
      groupBy
    }
  });
}

export const editRegression = /* @__PURE__ */ closedAction(
  {
    op: "editRegression",
    description: "Revise a regression model and its owned visible components."
  }, OPTIONS,
  function (args = {}) {
    const owner = resolveRegressionOwner(this, args.target);
    if (!OPTIONS.slice(1).some(key => Object.hasOwn(args, key))) {
      throw nothingStated(new Error("editRegression requires a statistical or component option."));
    }
    const current = this.markConfigs[owner.id].regression;
    const placement = validateRegressionPlacement(Object.hasOwn(args, "placement") ? args.placement : current.placement);
    const currentBinding = owner.derivedBindings?.regression?.mode === "follow" ? "follow" : "fixed";
    // Data or fields named here are the author's from now on: the regression
    // stays fitted to them unless the same request says it follows its points.
    const sourceBinding = args.sourceBinding ??
      (["data", "x", "y"].some(key => Object.hasOwn(args, key)) ? "fixed" : currentBinding);
    if (!["fixed", "follow"].includes(sourceBinding)) throw new Error('Regression sourceBinding must be "fixed" or "follow".');
    const followed = sourceBinding === "follow" ? {
      data: owner.data,
      x: owner.encoding?.x?.fieldType === "quantitative" ? owner.encoding.x.field : undefined,
      y: owner.encoding?.y?.fieldType === "quantitative" ? owner.encoding.y.field : undefined
    } : undefined;
    if (sourceBinding === "follow" && (!followed.data || !followed.x || !followed.y)) {
      throw annotateError(
        new Error(`Following regression source "${owner.id}" requires quantitative x/y fields and data.`),
        { code: "incompatible-resource", reason: "regression-source", optionPath: "sourceBinding", target: owner.id }
      );
    }
    for (const key of ["data", "x", "y"]) {
      if (followed !== undefined && Object.hasOwn(args, key) && args[key] !== followed[key]) {
        throw new Error(`Following regression ${key} must match source mark "${owner.id}".`);
      }
    }
    const source = followed?.data ?? (Object.hasOwn(args, "data")
      ? validateUserId(args.data, "Regression data id")
      : current.source);
    const x = followed?.x ?? (Object.hasOwn(args, "x")
      ? requireRegressionField(args.x, "Regression x")
      : current.x);
    const y = followed?.y ?? (Object.hasOwn(args, "y")
      ? requireRegressionField(args.y, "Regression y")
      : current.y);
    const groupBy = !Object.hasOwn(args, "groupBy") ? current.groupBy
      : args.groupBy === SERIES_GROUP ? seriesGroup(owner, current.groupBy)
        : args.groupBy === false ? undefined : requireRegressionField(args.groupBy, "Regression groupBy");
    // Grouped by the field its points are colored by, the lines share their
    // palette; any other grouping is colored on the regression's own scale.
    const colorScale = regressionColorScale(owner, groupBy);
    // A grouping named here is the author's from now on, and one handed back
    // to the points is theirs again; one left alone stays what it was.
    const { groupByInferred: _inferred, ...named } = current;
    void _inferred;
    const stored = !Object.hasOwn(args, "groupBy") ? current
      : args.groupBy === SERIES_GROUP ? { ...named, groupByInferred: true } : named;
    const parameters = resolveParameters(current.parameters, args);
    const changesProvenance = source !== current.source ||
      x !== current.x || y !== current.y || groupBy !== current.groupBy;
    // The points took up, or gave up, the field the lines are grouped by.
    const changesPalette = groupBy !== undefined && colorScale !== current.colorScale;
    const changesParameters = JSON.stringify(parameters) !==
      JSON.stringify(current.parameters);
    const changesStatistics = changesProvenance || changesParameters;
    const statistics = this.semanticSpec.datasets.filter(dataset =>
      dataset.source === current.dataId && dataset.transform?.[0]?.type === "regressionStatistics");
    if (statistics.length > 0 && parameters.method !== "linear") {
      throw stepRequired(`Remove dependent regression statistics before changing the linear fit method: removeData({ id: "${statistics[0].id}" }).`,
        { use: "removeData", target: statistics[0].id, resourceId: statistics[0].id });
    }
    const bandPatch = Object.hasOwn(args, "band")
      ? validateBandPatch(args.band)
      : undefined;
    const linePatch = Object.hasOwn(args, "line")
      ? validateLinePatch(args.line)
      : undefined;
    if ((parameters.method === "loess" || parameters.interval === false) && bandPatch !== undefined && bandPatch !== false) {
      throw new Error(parameters.method === "loess"
        ? "LOESS regression does not support a band object."
        : "Regression interval false cannot include a band object.");
    }

    const hadBand = current.bandId !== undefined;
    const wantsBand = parameters.method !== "loess" && parameters.interval !== false &&
      (bandPatch === false
        ? false
        : hadBand || bandPatch !== undefined || ["loess", "exp"].includes(current.parameters.method));
    const revision = changesStatistics
      ? planDerivedDataRevision(this, {
          owner: owner.id,
          role: "RegressionData",
          previous: current.dataId,
          consumers: [
            current.lineId,
            ...(hadBand ? [current.bandId] : [])
          ]
        })
      : undefined;
    const statisticsRevision = changesStatistics && statistics.length > 0
      ? buildSourceRevisionPlan(this, current.dataId, revision.id) : undefined;

    const applyEdit = program => {
      let dataId = current.dataId;
      let next = program;
      if (changesStatistics) {
        dataId = revision.id;
        next = next.createRegressionData({
          id: dataId,
          source,
          x,
          y,
          ...(groupBy === undefined ? {} : { groupBy }),
          ...parameters
        });
        for (const rebind of revision.rebinds) {
          next = next.rebindLayerData(rebind);
        }
      }

      next = next._withMarkConfig(owner.id, { ...next.markConfigs[owner.id],
        regression: { ...current, dataId } });
      let bandId = current.bandId;
      if (hadBand && !wantsBand) {
        next = removeOwnedMark(next, current.bandId);
        bandId = undefined;
      } else if (!hadBand && wantsBand) {
        bandId = `${owner.id}RegressionBands`;
        next = next.createRegressionBand({
          id: bandId,
          data: dataId,
          x,
          lower: "__regression_ci_lower",
          upper: "__regression_ci_upper",
          ...(groupBy === undefined ? {} : { groupBy }),
          coordinate: current.coordinate,
          xScale: current.xScale,
          yScale: current.yScale,
          ...bandPatch
        });
      } else if (hadBand && changesStatistics) {
        const bandConfig = next.markConfigs[bandId];
        next = next._withMarkConfig(bandId, {
            ...bandConfig,
            errorBand: {
              ...bandConfig.errorBand,
              source: dataId,
              data: dataId
            }
          });
      }

      if (changesProvenance || changesPalette) {
        // The band reads the new grouping before the line's colour is bound:
        // binding it draws the chart again (a legend measures its room).
        next = updateRegressionBandSemantics(next, bandId, { x, groupBy });
        next = updateRegressionLineSemantics(next, current, { x, y, groupBy, colorScale });
      }
      if (hadBand && wantsBand && bandPatch && Object.keys(bandPatch).length) {
        next = next.editRegressionBand({ target: bandId, ...bandPatch });
      }
      if (linePatch && Object.keys(linePatch).length) {
        next = next.editRegressionLine({ target: current.lineId, ...linePatch });
      }

      next = next._withMarkConfig(owner.id, {
        ...next.markConfigs[owner.id],
        regression: {
          ...stored,
          ...(Object.hasOwn(args, "placement") ? { placement } : {}),
          source,
          x,
          y,
          groupBy,
          colorScale,
          dataId,
          bandId,
          parameters
        }
      });
      if (changesStatistics) {
        if (statisticsRevision !== undefined) next = applyRevisionPlan(next, undefined,
          statisticsRevision, { retain: new Set([current.dataId]) });
        next = next.releaseDerivedData(revision.release);
      }
      if (changesStatistics || hadBand !== wantsBand) {
        const layers = bandId === undefined ? [current.lineId] : [bandId, current.lineId];
        next = applyMaterializationPlan(next, planLayersDataRematerialization(next, layers));
      }
      // The scale the regression made for a grouping it no longer has goes with it.
      next = releaseRegressionColorScale(next, owner.id);
      const binding = findLayer(next, owner.id)?.derivedBindings?.regression;
      if (sourceBinding === "follow" && binding?.mode !== "follow") {
        next = next.editSemantic({ property: `layer[${owner.id}].derivedBindings.regression`, value: { mode: "follow", roles: ["data", "x", "y"] } });
      } else if (sourceBinding === "fixed" && binding !== undefined) {
        next = next.editSemantic({ property: `layer[${owner.id}].derivedBindings.regression`, remove: true });
      }
      if (placement === "plot-last" || Object.hasOwn(args, "placement")) {
        next = reconcileRegressionPlacement(next, owner.id);
      }
      return next;
    };
    // Handed back to its points, the grouping is their series when each can be fitted.
    return args.groupBy === SERIES_GROUP && groupBy !== undefined
      ? fitBySeriesOrAll(() => applyEdit(this),
        () => withInferredGroup(this.editRegression({ ...args, groupBy: false }), owner.id))
      : applyEdit(this);
  }
);
