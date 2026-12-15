import { annotateError } from "../../core/diagnostics.js";
import { assertFacadePositionFrame } from "./frame.js";
import { framePositionScaleId } from "../encodings/position/frameScale.js";
import { resolveFacadeData, inferFacadeFieldType, normalizeGuides } from "./shared.js";
import { action } from "../../core/action.js";
import { isPlainObject } from "../../core/immutable.js";
import { validateOptionObject } from "../../core/validation.js";
import { findLayer } from "../../selectors/layers.js";
import { resolveFacadeId, validateFacadeOptions } from "./shared.js";

const OPTIONS = Object.freeze([
  "id", "data", "coordinate", "x", "y", "color", "size", "shape",
  "point", "packing", "guides", "missing"
]);
const PACKING_OPTIONS = Object.freeze(["maxOffset", "padding", "key", "overflow"]);

function ownerScale(value, id, label) {
  if (typeof value === "string") return { field: value, scale: { id } };
  if (!isPlainObject(value)) return value;
  if (value.scale !== undefined && !isPlainObject(value.scale)) {
    throw new TypeError(`${label}.scale must be a plain object.`);
  }
  return {
    ...value,
    scale: { ...(value.scale ?? {}), id: value.scale?.id ?? id }
  };
}

function normalizePacking(value, operation) {
  if (value === false) return false;
  const packing = value ?? {};
  validateOptionObject(packing, PACKING_OPTIONS, `${operation} packing`);
  return { ...packing };
}

export const createBeeswarmPlot = /* @__PURE__ */ action(
  {
    op: "createBeeswarmPlot",
    description: "Create a Point plot packed within categorical slots."
  },
  function (args = {}) {
    const operation = "createBeeswarmPlot";
    validateFacadeOptions(args, OPTIONS, operation);
    if (args.x === undefined || args.y === undefined) {
      throw annotateError(new Error(`${operation} requires x and y.`),
        { code: "invalid-option", reason: "required-option", optionPath: args.x === undefined ? "x" : "y", candidates: ["x", "y"].filter(key => args[key] === undefined) });
    }
    const id = resolveFacadeId(this, args.id, {
      defaultId: "beeswarmPlot",
      operation
    });
    const packing = normalizePacking(args.packing, operation);
    const data = resolveFacadeData(this, args.data, operation);
    const typed = channel => {
      const encoding = typeof args[channel] === "string" ? { field: args[channel] } : args[channel];
      try { return isPlainObject(encoding) ? inferFacadeFieldType(this, data, encoding, `${operation} ${channel}`) : undefined; }
      catch { return undefined; }
    };
    const own = channel => framePositionScaleId(this, { coordinate: args.coordinate, channel,
      own: `${id}${channel.toUpperCase()}`, fieldType: typed(channel) });
    const x = ownerScale(args.x, own("x"), `${operation} x`);
    const y = ownerScale(args.y, own("y"), `${operation} y`);
    assertFacadePositionFrame(this, { id, data, mark: { type: "point", ...(args.missing === undefined ? {} : { missing: args.missing }) },
      coordinate: args.coordinate, positions: [["x", { ...x, fieldType: inferFacadeFieldType(this, data, x, `${operation} x`) }],
        ["y", { ...y, fieldType: inferFacadeFieldType(this, data, y, `${operation} y`) }]], guides: normalizeGuides(args.guides, operation) });
    let next = this.createStripPlot({
      id,
      ...(args.missing === undefined ? {} : { missing: args.missing }),
      ...(args.data === undefined ? {} : { data: args.data }),
      ...(args.coordinate === undefined ? {} : { coordinate: args.coordinate }),
      x,
      y,
      ...(args.color === undefined ? {} : { color: args.color }),
      ...(args.size === undefined ? {} : { size: args.size }),
      ...(args.shape === undefined ? {} : { shape: args.shape }),
      ...(args.point === undefined ? {} : { point: args.point }),
      ...(args.guides === undefined ? {} : { guides: args.guides })
    });
    if (packing === false) return next;
    const layer = findLayer(next, id);
    const categoryChannel = ["x", "y"].find(channel =>
      ["nominal", "ordinal"].includes(layer?.encoding?.[channel]?.fieldType)
    );
    if (categoryChannel === undefined) {
      throw new Error(`${operation} requires exactly one categorical position.`);
    }
    return next.packPoints({ target: id, channel: categoryChannel, ...packing });
  }
);
