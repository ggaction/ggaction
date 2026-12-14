import { authoredStateNotKept } from "../../../core/authoredState.js";
import { findLayer } from "../../../selectors/layers.js";

// Labels attached to a mark are removed with it. When an owner editor replaces
// that mark, its labels return through createMarkLabels with the content,
// selection, placement, layout, and appearance their author gave them.

const LAYOUT_KEYS = Object.freeze(["axis", "padding", "maxDisplacement", "bounds", "leader"]);

function pick(source, keys) {
  return Object.fromEntries(keys.filter(key => source?.[key] !== undefined).map(key => [key, source[key]]));
}

// The one quantitative position field a mark displays, when it has exactly one.
function measureField(layer) {
  const fields = ["x", "y"]
    .map(channel => layer?.encoding?.[channel])
    .filter(encoding => encoding?.fieldType === "quantitative" && typeof encoding.field === "string");
  return fields.length === 1 ? fields[0].field : undefined;
}

export function captureMarkLabels(program, ids) {
  return ids.flatMap(id => {
    const layer = findLayer(program, id);
    const config = program.markConfigs[id];
    if (layer?.mark?.type !== "text" || layer.source === undefined || config?.labelAuthoring === undefined) return [];
    return [{
      id,
      source: layer.source,
      text: layer.encoding?.text ?? {},
      config,
      layout: program.materializationConfigs.labelLayouts?.[id],
      measure: measureField(findLayer(program, layer.source))
    }];
  });
}

// A label that showed its mark's value keeps showing it when the replacement
// names that value differently (a summary field, or a bar's own measure).
// Labels whose content was inferred show what the new mark stands for.
function labelContent(label, source) {
  const semantic = ["bar", "arc"].includes(source.mark?.type);
  const measure = measureField(source);
  const { content, normalizeBy, field, ...rest } = label.text;
  if (label.config.labelAuthoring.inferred) return rest;
  if (content !== undefined) {
    if (semantic) return label.text;
    if (content !== "value" || measure === undefined) {
      throw new Error(`"${content}" content requires a Bar or Arc source.`);
    }
    return { ...rest, field: measure };
  }
  if (field !== undefined && field === label.measure && field !== measure) {
    if (semantic) return { ...rest, content: "value" };
    if (measure !== undefined) return { ...rest, field: measure };
  }
  return label.text;
}

function selectionArgs(selection) {
  if (selection?.kind === "inline") return { select: selection.selector };
  if (selection?.kind === "named") return { selection: selection.id };
  return {};
}

// Labels on a part the rebuilt plot no longer has (a box's median) are the
// plot's labels: they go to its `owner` mark and show that mark's value.
export function restoreMarkLabels(program, labels, operation, owner) {
  let next = program;
  for (const captured of labels) {
    const label = findLayer(next, captured.source) === undefined ? { ...captured, source: owner } : captured;
    const source = findLayer(next, label.source);
    if (source === undefined) continue;
    try {
      if (findLayer(next, label.id) === undefined) {
        const authoring = label.config.labelAuthoring;
        const layout = pick(label.layout, LAYOUT_KEYS);
        next = next.createMarkLabels({
          id: label.id,
          source: label.source,
          ...labelContent(label, source),
          ...selectionArgs(authoring.selection),
          ...(authoring.placement === undefined ? {} : { placement: authoring.placement }),
          ...(Object.keys(layout).length === 0 ? {} : { layout })
        });
      }
      const rebuilt = next.markConfigs[label.id];
      const restored = { ...rebuilt, ...label.config, labelAuthoring: rebuilt.labelAuthoring };
      if (JSON.stringify(restored) !== JSON.stringify(rebuilt)) {
        next = next._withMarkConfig(label.id, restored).rematerializeTextMark({ id: label.id });
      }
    } catch (error) {
      throw authoredStateNotKept(operation, {
        what: `labels "${label.id}" on "${label.source}"`, cause: error, target: label.id,
        guidance: `Recreate them with createMarkLabels after this edit, or release them first with ` +
          `removeMarkLabels({ target: "${label.id}" }).`,
        reason: "labels-not-kept", use: "removeMarkLabels"
      });
    }
  }
  return next;
}
