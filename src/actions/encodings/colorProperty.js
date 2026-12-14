// A constant colour is the mark's own colour property: a line's stroke, any
// other mark's fill. `value` is what the mark states there now.
const COLOR_EDITORS = Object.freeze({ point: "editPointMark", line: "editLineMark", bar: "editBarMark", area: "editAreaMark",
  arc: "editArcMark", rect: "editRectMark", text: "editTextMark",
  "geo:shape": "editGeoShapeMark", "geo:point": "editGeoPointMark", "geo:line": "editGeoLineMark" });
export function colorProperty(program, layer) {
  const type = layer.mark?.type === "geo" ? `geo:${layer.geoBinding?.mode}` : layer.mark?.type;
  const property = type?.endsWith("line") ? "stroke" : "fill";
  const config = program?.markConfigs[layer.id] ?? {};
  const value = type === "bar" ? config.barAppearance?.fill : config[property];
  return { method: COLOR_EDITORS[type], property, value: value === "auto" ? undefined : value };
}
