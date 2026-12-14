import { pointGraphicAnchor } from "../grammar/pointShapes.js";
import { resolveDirectionValues } from "../grammar/direction.js";
import { mapScaleConsumerValues } from "./scales/map.js";
import { resolveConditionalValues } from "./conditionalValues.js";
import { resolveMarkSourceItems } from "./selection/policies/index.js";

// Every consumer that attaches to a drawn point (labels, overlays) reads its
// anchor here, so the glyph's shape, size, jitter or rotation never decides
// whether the consumer can attach. A path glyph has no x/y property and its
// bounding-box center is not its anchor, so the chosen shape is required.
export function pointConditionalAppearance(program, source) {
  if (!source.conditionals?.shape && !source.conditionals?.angle) return undefined;
  const items = resolveMarkSourceItems(program, source.id);
  const shapes = resolveConditionalValues(program, source, "shape", items);
  const angles = resolveConditionalValues(program, source, "angle", items);
  return new Map(items.map((item, index) => [item.key, { shape: shapes?.[index], angle: angles?.[index] }]));
}

export function sourcePointAnchor(program, source, item, graphics, appearance) {
  const owner = program.graphicSpec.objects[source.id];
  const graphic = graphics.get(item.graphicIds[0]);
  const encoding = source.encoding.shape;
  const shape = appearance?.shape ?? (encoding?.scale ? mapScaleConsumerValues([item.fields[encoding.field]], program.resolvedScales[encoding.scale], "shape")[0]
    : program.markConfigs[source.id].shape ?? "circle");
  const angle = appearance?.angle ?? resolveDirectionValues(item.members, source.encoding.angle)?.[0];
  return pointGraphicAnchor({ ...graphic, type: graphic.type ?? owner.type }, shape, angle);
}

const resolvers = new WeakMap();

/** The anchor of one drawn point item, resolved once per program and mark. */
export function pointItemAnchor(program, source, item) {
  let byMark = resolvers.get(program);
  if (byMark === undefined) resolvers.set(program, byMark = new Map());
  let resolve = byMark.get(source.id);
  if (resolve === undefined) {
    const graphics = new Map((program.graphicSpec.objects[source.id]?.items ?? []).map(graphic => [graphic.id, graphic]));
    const appearance = pointConditionalAppearance(program, source);
    byMark.set(source.id, resolve = target => graphics.has(target.graphicIds?.[0])
      ? sourcePointAnchor(program, source, target, graphics, appearance?.get(target.key))
      : { x: target.properties?.x, y: target.properties?.y });
  }
  return resolve(item);
}
