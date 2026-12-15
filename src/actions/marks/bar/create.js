import { currentDataId } from "../../../selectors/datasets.js";
import { applyMarkBlend } from "../blend.js";
import { validateRequestedMarkBlend } from "../../../grammar/markBlend.js";
import { requestedMarkOutline } from "../../../grammar/markOutline.js";
import { requestedMarkShadow } from "../../../grammar/markShadow.js";
import { requestedMarkClip } from "../../../selectors/markClip.js";
import { action } from "../../../core/action.js";
import {
  assertMarkAvailable,
  applyLayeredMarkInheritance,
  materializeInheritedMark,
  resolveLayeredMarkInheritance,
  resolveMarkId,
  resolveMarkData,
  validateMarkOptions
} from "../shared.js";
import { resolveMarkGraphicPlacement } from
  "../../../materialization/graphicHierarchy.js";
import { requestedRectStyleDetails, RECT_RADIUS_PROPERTIES } from
  "../../../grammar/roundedRect.js";
import { STROKE_STYLE_PROPERTIES } from
  "../../../grammar/strokeStyle.js";
import { validateItemMissing } from "../../../grammar/itemMissing.js";

const CREATE_OPTIONS = Object.freeze([
  "blend",
  "clip", "id", "data", "orientation", "missing", "fill", "opacity", "outline", "shadow", "stroke", "strokeWidth",
  ...RECT_RADIUS_PROPERTIES, ...STROKE_STYLE_PROPERTIES
]);

export const createBarMark = /* @__PURE__ */ action(
  {
    op: "createBarMark",
    description: "Create a semantic bar mark and empty rect collection."
  },
  function (args = {}) {
    validateMarkOptions(args, CREATE_OPTIONS, "createBarMark");
    validateRequestedMarkBlend(args, "bar");
    requestedMarkClip(args);
    requestedMarkOutline(args);
    requestedMarkShadow(args);
    requestedRectStyleDetails(args, "createBarMark");
    if (args.orientation !== undefined && !["vertical", "horizontal"].includes(args.orientation)) {
      throw new Error("Bar orientation must be vertical or horizontal.");
    }
    const id = resolveMarkId(this, args.id, {
      defaultId: "bar",
      label: "Bar mark id",
      markType: "bar",
      operation: "createBarMark"
    });
    const inherited = resolveLayeredMarkInheritance(this, args, "bar");
    const { data } = resolveMarkData(this, {
      ...args,
      ...(args.data === undefined && currentDataId(this) === undefined &&
        inherited?.data !== undefined ? { data: inherited.data } : {})
    });

    assertMarkAvailable(this, id);

    let created = this
      .editSemantic({
        property: `layer[${id}].mark.type`,
        value: "bar"
      })
      .editSemantic({
        property: `layer[${id}].data`,
        value: data
      });
    if (Object.hasOwn(args, "missing")) {
      created = created.editSemantic({
        property: `layer[${id}].mark.missing`,
        value: validateItemMissing(args.missing, "Bar missing")
      });
    }
    if (args.orientation !== undefined) {
      created = created.editSemantic({ property: `layer[${id}].mark.orientation`, value: args.orientation });
    }
    created = applyMarkBlend(created, id, args);
    created = applyLayeredMarkInheritance(created, id, inherited);
    created = created
      .createGraphics({
        id,
        type: "rect",
        length: 0,
        ...resolveMarkGraphicPlacement(created, { data, markType: "bar" })
      });
    created = materializeInheritedMark(created, id);
    const appearance = Object.fromEntries(
      [
        "clip", "fill", "opacity", "outline", "shadow", "stroke", "strokeWidth", ...RECT_RADIUS_PROPERTIES,
        ...STROKE_STYLE_PROPERTIES
      ]
        .filter(property => Object.hasOwn(args, property))
        .map(property => [property, args[property]])
    );
    return Object.keys(appearance).length === 0
      ? created
      : created.editBarMark({ target: id, ...appearance });
  }
);
