import { prepareCartesianInterpolation } from "../grammar/animation/cartesianState.js";
import { MAX_PATH_COMMANDS } from "../grammar/pathTopology.js";
import { alignSeries } from "./seriesCorrespondence.js";
import { prepareAnimationAppearance } from "./appearance.js";
import { clipInterpolationCompatible, sameConcreteValue } from "./concrete.js";

// Expand a solid stroke into the two sides of its ribbon. Bound the join
// at sharp turns. The centre, data values and row keys stay on the line.
function outline(commands, width) {
  const edges = [];
  for (let i = 1; i < commands.length; i++) {
    const x = commands[i].x - commands[i-1].x, y = commands[i].y - commands[i-1].y;
    const length = Math.hypot(x, y);
    if (!length || !Number.isFinite(length)) return;
    edges.push({ x: -y / length, y: x / length });
  }
  return commands.map((_, i) => {
    const a = edges[i-1] ?? edges[0], b = edges[i] ?? edges.at(-1);
    const x = a.x + b.x, y = a.y + b.y, length = Math.hypot(x, y);
    const scale = length ? width / Math.max(length * length, length / 2) : 0;
    return { x: x * scale, y: y * scale };
  });
}

function shifted(position, delta) {
  const range = position.scale.range.map(v => v + delta);
  return { ...position, scale: { ...position.scale, range } };
}

// Admit only a one-to-one common independent axis. Arbitrary open and
// closed paths, disjoint rows, stacks and dashed strokes have no such map.
export function prepareAreaLine(match, a, b, source, target) {
  const forward = a.kind === "area";
  const [area, line] = forward ? [a, b] : [b, a];
  const [surface, stroke] = forward ? [source.properties, target.properties] : [target.properties, source.properties];
  const n = line.points.length;
  if (area.policy.layout !== "overlay" || area.policy.curve !== "linear" || line.policy.curve !== "linear" ||
      line.policy.closed || area.slot || line.slot || n < 2 || area.points.length !== 2*n || 2*n+1 > MAX_PATH_COMMANDS ||
      !clipInterpolationCompatible(source,target) || stroke.strokeDash?.length ||
      !Number.isFinite(stroke.strokeWidth) || stroke.strokeWidth <= 0 ||
      typeof stroke.stroke !== "string" || stroke.stroke === "none" ||
      typeof surface.fill !== "string" || surface.fill === "none" ||
      Object.keys(stroke).some(k => !["commands","stroke","strokeWidth","strokeDash","opacity","maxCommands"].includes(k)) ||
      Object.keys(surface).some(k => !["commands","fill","opacity","maxCommands"].includes(k))) return;
  const axis = area.policy.orientation === "vertical" ? "x" : "y", value = axis === "x" ? "y" : "x";
  if (line.points.some((p,i) => !Number.isFinite(p[axis].value) || p[axis].value !== area.points[i][axis].value ||
      p[axis].value !== area.points[i+n][axis].value || (i && p[axis].value <= line.points[i-1][axis].value) ||
      !sameConcreteValue(area.grid[i], area.grid[i+n]))) return;
  const joined = outline(stroke.commands, stroke.strokeWidth);
  if (!joined || joined.length !== n) return;
  const side = surface.commands.slice(0,n).reduce((sum,p,i) => sum + p[value] - surface.commands[2*n-1-i][value], 0);
  const sign = Math.sign(side * joined[0][value]) || 1;
  const points = [sign, -sign].flatMap(k => line.points.map((p,i) => ({
    x: shifted(p.x, k * joined[i].x), y: shifted(p.y, k * joined[i].y)
  })));
  if (points.some(p => [p.x,p.y].some(v => !v.scale.range.every(Number.isFinite) || v.scale.range[0] === v.scale.range[1]))) return;
  const ribbon = { ...area, points, grid: [...line.grid, ...line.grid] };
  const pair = forward ? [area, ribbon] : [ribbon, area];
  const aligned = sameConcreteValue(area.grid, ribbon.grid) ? pair : alignSeries(...pair);
  if (!aligned) return;
  const cartesian = prepareCartesianInterpolation(...aligned);
  if (cartesian.kind !== "cartesian") return;
  const fill = { fill: surface.fill, opacity: surface.opacity ?? 1 };
  const ink = { fill: stroke.stroke, opacity: stroke.opacity ?? 1 };
  const appearance = forward ? prepareAnimationAppearance(fill,ink) : prepareAnimationAppearance(ink,fill);
  if (appearance.kind === "crossfade") return;
  return { ...match, kind: "semantic-cartesian", cartesian, appearance, ribbonPaint: forward ? ink : fill };
}
