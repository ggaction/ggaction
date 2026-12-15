import { annotateError } from "../../core/diagnostics.js";
import { materializeTextFont } from "../../materialization/textFont.js";
import { paintedTitleComponent, titleTextProperties } from "../../layout/title.js";
import { withGuideLayoutValidation } from "../../materialization/guides/layout.js";
import { action } from "../../core/action.js";
import { noOptions } from "../../core/validation.js";
import { duplicateGuide, missingGuide } from "../guides/singular.js";
import {
  normalizeTitleEditOptions,
  normalizeTitleOptions,
  requireTitleConfig,
  resolveTitleLayout
} from "./resolve.js";
import {
  preserveGraphicPlacement,
  resolveCanvasGraphicPlacement
} from "../../materialization/graphicHierarchy.js";


function hasRotation(graphic) {
  return (graphic.items ?? [graphic]).some(
    item => Object.hasOwn(item.properties, "rotation")
  );
}

function ensureTextShape(program, id, component) {
  const graphic = program.graphicSpec.objects[id];
  if (graphic?.type !== "text") {
    throw new Error(`${id} requires an existing text graphic.`);
  }
  const collection = graphic.items !== undefined;
  const needsCollection = component.lines.length > 1;
  const rotationMismatch = hasRotation(graphic) !== component.explicitRotation;
  if ((collection && !needsCollection) || rotationMismatch) {
    const placement = preserveGraphicPlacement(program, id);
    return program
      .editGraphics({ target: id, remove: true })
      .createGraphics({
        id,
        type: "text",
        ...(needsCollection ? { length: component.lines.length } : {}),
        ...placement
      });
  }
  if (needsCollection && graphic.items?.length !== component.lines.length) {
    return program.editGraphics({
      target: id,
      property: "length",
      value: component.lines.length
    });
  }
  return program;
}

function editTextGraphic(program, id, component, style) {
  let next = ensureTextShape(program, id, component);
  for (const [property, value] of Object.entries(titleTextProperties(component, style))) {
    next = next.editGraphics({ target: id, property, value });
  }
  if (component.explicitRotation) {
    next = next.editGraphics({
      target: id,
      property: "rotation",
      value: component.rotation
    });
  }
  return materializeTextFont(next, id);
}

function titleTextAction(kind, create) {
  const suffix = `${kind[0].toUpperCase()}${kind.slice(1)}Text`;
  const op = `${create ? "create" : "edit"}${suffix}`;
  const id = `chart${kind[0].toUpperCase()}${kind.slice(1)}`;
  return action({
    op,
    description: `${create ? "Create" : "Rematerialize"} chart ${kind} text.`
  }, withGuideLayoutValidation(function (args = {}) {
    noOptions(args, op);
    const config = requireTitleConfig(this);
    if (create && this.graphicSpec.objects[id] !== undefined) {
      throw new Error(`${op} requires a missing chart ${kind} graphic.`);
    }
    const layout = resolveTitleLayout(this, config)[kind];
    if (layout === undefined) {
      throw new Error(`${op} requires semantic subtitle text.`);
    }
    const component = paintedTitleComponent(layout);
    if (!create) {
      return editTextGraphic(this, id, component, config[`${kind}Style`]);
    }
    return this.createGraphics({
      id,
      type: "text",
      ...(component.lines.length > 1 ? { length: component.lines.length } : {}),
      ...resolveCanvasGraphicPlacement(this)
    })[`edit${suffix}`]();
  }));
}

export const editTitleText = /* @__PURE__ */ titleTextAction("title", false);
export const createTitleText = /* @__PURE__ */ titleTextAction("title", true);
export const editSubtitleText = /* @__PURE__ */ titleTextAction("subtitle", false);
export const createSubtitleText = /* @__PURE__ */ titleTextAction("subtitle", true);

export const rematerializeTitle = /* @__PURE__ */ action(
  { op: "rematerializeTitle", description: "Rematerialize chart title graphics." },
  withGuideLayoutValidation(function (args = {}) {
    noOptions(args, "rematerializeTitle");
    requireTitleConfig(this);
    if (this.graphicSpec.objects.chartTitle?.type !== "text") {
      throw new Error("rematerializeTitle requires an existing chart title graphic.");
    }
    let next = this.editTitleText();
    const hasSubtitle = next.semanticSpec.title.subtitle !== undefined;
    const graphic = next.graphicSpec.objects.chartSubtitle;
    if (hasSubtitle && graphic === undefined) {
      next = next.createSubtitleText();
    } else if (hasSubtitle) {
      next = next.editSubtitleText();
    } else if (graphic !== undefined) {
      next = next.editGraphics({ target: "chartSubtitle", remove: true });
    }
    return next;
  })
);

export const createTitle = /* @__PURE__ */ action(
  {
    op: "createTitle",
    description: "Create a chart title and optional subtitle.",
    scope: "any"
  },
  withGuideLayoutValidation(function (args = {}) {
    const options = normalizeTitleOptions(args);
    if (Object.keys(this.semanticSpec.title).length > 0) {
      throw duplicateGuide("createTitle requires missing semantic title state.", "editTitle");
    }
    if (
      this.graphicSpec.objects.chartTitle !== undefined ||
      this.graphicSpec.objects.chartSubtitle !== undefined
    ) {
      throw duplicateGuide("createTitle requires missing chart title graphics.", "editTitle");
    }
    const { text, subtitle, ...config } = options;
    let next = this.editSemantic({ property: "title.text", value: text });
    if (subtitle !== undefined) {
      next = next.editSemantic({ property: "title.subtitle", value: subtitle });
    }
    next = next._withTitleConfig(config);
    if (next.compositionSpec !== undefined) {
      return next.materializeComposition();
    }
    resolveTitleLayout(next, config);
    next = next.createTitleText();
    if (subtitle !== undefined) next = next.createSubtitleText();
    return next;
  })
);

export const editTitle = /* @__PURE__ */ action(
  {
    op: "editTitle",
    description: "Edit one stable chart title resource.",
    scope: "any"
  },
  withGuideLayoutValidation(function (args = {}) {
    if (this.semanticSpec.title.text === undefined) {
      // No title yet: this edit is the request to make one.
      if (args.text === undefined) {
        throw annotateError(new Error("editTitle needs text because the chart has no title yet: editTitle({ text })."),
          { code: "invalid-option", reason: "required-option", optionPath: "text", candidates: ["text"] });
      }
      const { subtitle, ...rest } = args;
      return this.createTitle(subtitle === false ? rest : args);
    }
    const previous = requireTitleConfig(this);
    const normalized = normalizeTitleEditOptions(
      args,
      previous,
      this.semanticSpec.title
    );
    let next = this;
    if (args.text !== undefined) {
      next = next.editSemantic({ property: "title.text", value: normalized.text });
    }
    if (args.subtitle === false) {
      next = next.editSemantic({ property: "title.subtitle", remove: true });
    } else if (args.subtitle !== undefined) {
      next = next.editSemantic({
        property: "title.subtitle",
        value: normalized.subtitle
      });
    }
    next = next._withTitleConfig(normalized.config);
    if (next.compositionSpec !== undefined) {
      return next.materializeComposition();
    }
    resolveTitleLayout(next, normalized.config);
    return next.rematerializeTitle();
  })
);

export const removeTitle = /* @__PURE__ */ action(
  {
    op: "removeTitle",
    description: "Remove the complete chart title resource.",
    scope: "any"
  },
  withGuideLayoutValidation(function (args = {}) {
    noOptions(args, "removeTitle");
    if (
      this.semanticSpec.title.text === undefined &&
      this.titleConfig === undefined &&
      this.graphicSpec.objects.chartTitle === undefined &&
      this.graphicSpec.objects.chartSubtitle === undefined
    ) {
      return this;
    }
    let next = this;
    if (next.semanticSpec.title.subtitle !== undefined) {
      next = next.editSemantic({ property: "title.subtitle", remove: true });
    }
    if (next.semanticSpec.title.text !== undefined) {
      next = next.editSemantic({ property: "title.text", remove: true });
    }
    for (const id of ["chartTitle", "chartSubtitle"]) {
      if (next.graphicSpec.objects[id] !== undefined) {
        next = next.editGraphics({ target: id, remove: true });
      }
    }
    next = next._withoutMaterializationConfig(["title"]);
    return next.compositionSpec !== undefined
      ? next.materializeComposition()
      : next;
  })
);
