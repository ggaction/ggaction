import { currentDataId } from "../../selectors/datasets.js";
import { hasAction } from "../../core/programActions.js";
import { materializeFillItems } from "../../materialization/fillPaint.js";
import { materializeMarkOutput } from "../../materialization/markOutput.js";
import { materializeFollowingOverlays } from "./lifecycle.js";
import { isSourceOwnedText } from "../../grammar/text.js";
import {
  resolveOptionalUserId,
  validateUserId
} from "../../core/identifiers.js";
import { findDataset, requireMaterializedDataset } from "../../selectors/datasets.js";
import { findLayer, hasLayer, selectImplicitLayer } from "../../selectors/layers.js";
import { findSemanticScale } from "../../selectors/scales.js";
import { resolveMarkPositionPolicy } from "../../materialization/positionPolicy.js";
import { getMarkMaterializationStep } from "../../materialization/marks/index.js";
import {
  POLAR_POSITION_CHANNELS,
  CARTESIAN_POSITION_CHANNELS,
  POSITION_CHANNELS
} from "../../core/vocabulary.js";
import { validateOptionObject } from "../../core/validation.js";
import { annotateError, duplicateIdError, duplicateIdSentence, getErrorDetails, withGuidance } from "../../core/diagnostics.js";
import { registerRequestRefusal } from "../../core/action.js";
import { chartOwnedDatasets, defaultIdHolder, markEditAction, ownership } from "../../selectors/markOwners.js";

export function validateMarkOptions(args, supported, operation) {
  validateOptionObject(args, supported, operation);
}

export function resolveMarkData(program, requested) {
  const data = Object.hasOwn(requested, "data")
    ? validateUserId(requested.data, "Dataset id")
    : currentDataId(program);

  if (data === undefined) {
    throw new Error("Mark creation requires data or a current dataset.");
  }

  const dataset = requireMaterializedDataset(program, data);
  return { data: dataset.id, dataset };
}

export function resolveMarkId(program, requested, {
  defaultId,
  label,
  markType,
  operation,
  predicate = layer => layer.mark?.type === markType
}) {
  const sameRole = program.semanticSpec.layers.filter(predicate);
  const defaultUnavailable = hasLayer(program, defaultId) ||
    program.graphicSpec.objects[defaultId] !== undefined;
  return resolveOptionalUserId(requested, {
    defaultId,
    label,
    operation,
    ambiguous: sameRole.length > 0 || defaultUnavailable,
    ...defaultIdHolder(program, defaultId, sameRole)
  });
}

/** The rejection for a mark id that is taken, naming the action that changes that mark. */
export function duplicateMark(program, id) {
  const use = markEditAction(program, id);
  return duplicateIdError(`Mark "${id}" already exists.`, id, use, use && `${use}({ target: "${id}", ... })`);
}

// A plot names the parts it makes after its own id ("<id>Stem", "<id>Bin2DData").
// When one of those names is already the author's, the step that makes the
// part fails over a name the author never gave: changing the author's resource
// (the step's own advice) is not what was asked. The request is refused for
// its own id instead. A name held by a part a plot made keeps its refusal.
function generatedIdTaken(source, args, error, operation) {
  const details = getErrorDetails(error);
  const id = details?.resourceId;
  if (details?.code !== "duplicate-id" || details.operation === undefined || details.operation === operation ||
    typeof id !== "string" || args === null || typeof args !== "object" || mentions(args, id)) return undefined;
  const authored = hasLayer(source, id) ? !ownership(source).has(id)
    : findDataset(source, id) !== undefined && !chartOwnedDatasets(source).has(id);
  if (!authored) return undefined;
  // A create action names its parts after the id it is given; any other
  // request after the plot it changes.
  const creates = /^create[A-Z]/.test(operation);
  const after = typeof args.id === "string" ? `its id "${args.id}"` : creates ? "its id" : "the plot";
  return annotateError(new Error(
    `${duplicateIdSentence(error) ?? `"${id}" already exists.`} ${operation} makes "${id}" for its own marks and names it after ${after}; ` +
    `the "${id}" the chart has was not made that way, so it is left alone.${creates ? " Give the new plot another id." : ""}`
  ), { code: "duplicate-id", reason: "duplicate-id", resourceId: id, operation: details.operation, ...(creates ? { optionPath: "id" } : {}) });
}
registerRequestRefusal(generatedIdTaken);

// A name written anywhere in the request is the author's, also inside an edit
// the request carries (a prepared update).
function mentions(value, id, seen = new Set()) {
  if (value === id) return true;
  if (value === null || typeof value !== "object" || seen.has(value)) return false;
  seen.add(value);
  return Object.values(value).some(entry => mentions(entry, id, seen));
}

// An untargeted request edits the mark made last. When that mark cannot take
// it, the refusal names the marks that can, so the next call names one: the
// request never moves to another mark by itself.
function marksThatTakeIt(source, args, error, operation) {
  const details = getErrorDetails(error);
  const refused = details?.target ?? details?.resourceId;
  if (details?.candidates !== undefined || details?.code === "duplicate-id" || typeof refused !== "string" ||
    args === null || typeof args !== "object" || Object.hasOwn(args, "target") || !hasAction(source, operation)) return undefined;
  const owners = ownership(source);
  const marks = source.semanticSpec.layers.filter(layer => !owners.has(layer.id));
  if (!marks.some(layer => layer.id === refused) || marks.length < 2) return undefined;
  const candidates = marks.filter(layer => layer.id !== refused).map(layer => layer.id).filter(id => {
    try { source[operation]({ ...args, target: id }); return true; } catch { return false; }
  });
  if (candidates.length === 0) return undefined;
  const named = candidates.map(id => `"${id}"`).join(" or ");
  return withGuidance(error, `The request went to "${refused}", the mark made last; ` +
    `${candidates.length === 1 ? `${named} takes it` : `${named} take it`}: name it with target.`, { candidates });
}
registerRequestRefusal(marksThatTakeIt);

export function assertMarkAvailable(program, id) {
  if (hasLayer(program, id)) throw duplicateMark(program, id);

  if (Object.hasOwn(program.graphicSpec.objects, id)) {
    throw new Error(`Graphic "${id}" already exists.`);
  }
}

const POSITION_POLICY_PROPERTIES = Object.freeze(["aggregate", "bin", "stack"]);
const POSITION_POLICY_SUBSETS = Object.freeze([
  Object.freeze(["aggregate", "bin", "stack"]),
  Object.freeze(["aggregate", "bin"]),
  Object.freeze(["aggregate", "stack"]),
  Object.freeze(["bin", "stack"]),
  Object.freeze(["aggregate"]),
  Object.freeze(["bin"]),
  Object.freeze(["stack"]),
  Object.freeze([])
]);

function inheritedPositionEncodings(encoding) {
  if (encoding?.field === undefined && encoding?.aggregate !== "count") return undefined;
  const base = Object.fromEntries(
    ["field", "fieldType", "scale", "title", "temporalUnit"]
      .filter(property => Object.hasOwn(encoding, property))
      .map(property => [property, encoding[property]])
  );
  const available = POSITION_POLICY_PROPERTIES.filter(property =>
    Object.hasOwn(encoding, property)
  );
  const seen = new Set();
  return POSITION_POLICY_SUBSETS.map(properties => ({
    ...base,
    ...Object.fromEntries(properties
      .filter(property => available.includes(property))
      .map(property => [property, encoding[property]]))
  })).filter(candidate => {
    const key = JSON.stringify(candidate);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function scaleSupportsEncoding(program, markType, channel, encoding) {
  const scale = findSemanticScale(program, encoding.scale);
  if (scale === undefined) return false;
  if (scale.radialMapping !== undefined) {
    return markType === "arc" && channel === "radius" && ["count", "sum"].includes(encoding.aggregate);
  }
  const categorical = ["nominal", "ordinal"].includes(encoding.fieldType);
  if (categorical) {
    if (["bar", "rect"].includes(markType)) return scale.type === "band";
    if (markType === "arc") return scale.type === "band";
    return ["ordinal", "band", "point"].includes(scale.type);
  }
  if (encoding.fieldType === "temporal") return scale.type === "time";
  return ["linear", "log", "pow", "sqrt", "symlog"].includes(scale.type);
}

export function resolveCompatibleEncodings(program, source, markType) {
  const dataset = findDataset(program, source.data);
  if (dataset === undefined) return {};
  const channels = POLAR_POSITION_CHANNELS.some(
    channel => source.encoding?.[channel] !== undefined
  )
    ? POLAR_POSITION_CHANNELS
    : CARTESIAN_POSITION_CHANNELS;
  const pending = new Map(channels.map(channel => [
    channel,
    inheritedPositionEncodings(source.encoding?.[channel])
  ]).filter(([, encodings]) => encodings !== undefined));
  const candidate = {
    id: "layered-inference",
    data: source.data,
    mark: { type: markType },
    encoding: {}
  };

  for (let pass = 0; pass < 2; pass += 1) {
    for (const [channel, encodings] of pending) {
      for (const encoding of encodings) {
        if (!scaleSupportsEncoding(program, markType, channel, encoding)) continue;
        try {
          const policy = resolveMarkPositionPolicy({
            program,
            layer: candidate,
            dataset,
            channel,
            args: { ...encoding, ...(channel === "radius" && findSemanticScale(program, encoding.scale)?.radialMapping !== undefined
              ? { mapping: findSemanticScale(program, encoding.scale).radialMapping } : {}) },
            field: encoding.field,
            fieldType: encoding.fieldType
          });
          candidate.encoding[channel] = {
            ...encoding,
            ...Object.fromEntries(
              Object.entries(policy).filter(([, value]) => value !== undefined)
            )
          };
          pending.delete(channel);
          break;
        } catch {}
      }
    }
  }
  return candidate.encoding;
}

function eligibleLayeredSource(program, layer, requestedData, markType) {
  if (layer?.data === undefined || isSourceOwnedText(layer)) return false;
  if (requestedData !== undefined && layer.data !== requestedData) return false;
  return Object.keys(resolveCompatibleEncodings(program, layer, markType)).length > 0;
}

export function resolveLayeredMarkInheritance(program, requested = {}, markType) {
  if (Object.hasOwn(requested, "data")) return undefined;
  const requestedData = currentDataId(program);
  const eligible = program.semanticSpec.layers.filter(layer =>
    eligibleLayeredSource(program, layer, requestedData, markType)
  );
  const source = selectImplicitLayer(program, eligible);

  if (source === undefined && eligible.length > 1) {
    throw new Error(
      "Layered mark inference is ambiguous; specify data and encode its position explicitly."
    );
  }
  if (source === undefined) return undefined;
  if (
    markType === "bar" &&
    (
      source.encoding?.x?.bin !== undefined ||
      source.encoding?.y?.bin !== undefined ||
      (source.encoding?.x?.stack !== undefined && source.encoding.x.stack !== null) ||
      (source.encoding?.y?.stack !== undefined && source.encoding.y.stack !== null) ||
      source.encoding?.xOffset !== undefined ||
      source.encoding?.yOffset !== undefined ||
      source.encoding?.color?.layout !== undefined
    )
  ) {
    return undefined;
  }

  return {
    source: source.id,
    data: source.data,
    coordinate: source.coordinate,
    encoding: resolveCompatibleEncodings(program, source, markType)
  };
}

export function applyLayeredMarkInheritance(program, id, inherited) {
  let next = program;
  if (inherited?.coordinate !== undefined) {
    next = next.editSemantic({
      property: `layer[${id}].coordinate`,
      value: inherited.coordinate
    });
  }
  for (const channel of POSITION_CHANNELS) {
    for (const [property, value] of Object.entries(
      inherited?.encoding[channel] ?? {}
    )) {
      next = next.editSemantic({
        property: `layer[${id}].encoding.${channel}.${property}`,
        value
      });
    }
  }
  return next;
}

export function materializeInheritedMark(program, id) {
  const layer = findLayer(program, id);
  const step = layer === undefined
    ? undefined
    : getMarkMaterializationStep(program, layer);
  return step === undefined ? program : program[step.op](step.args);
}

export function editMarkGraphic(program, target, properties) {
  for (const [property, value] of Object.entries(properties)) {
    let concrete = value;
    if (property === "fill") {
      const graphic = program.graphicSpec.objects[target];
      concrete = materializeFillItems(program, findLayer(program, target), graphic.items.map((item, index) => ({
        type: item.type ?? graphic.type,
        properties: { ...item.properties, fill: Array.isArray(value) ? value[index] : value }
      }))).map(item => item.properties.fill);
    }
    program = program.editGraphics({ target, property, value: concrete });
  }
  return materializeFollowingOverlays(materializeMarkOutput(program, target), target);
}
