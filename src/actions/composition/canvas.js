import { findCanvasGraphic } from "../../materialization/graphicHierarchy.js";
import { dispatchToCompositionViews } from "./views.js";

// The Canvas of a composition is the one it composes. What is asked of it is
// asked of every view it is built from, except its size: the size of a
// composed Canvas is what its views and the room between and around them come
// to, so a size asked of it is shared out among the views.

const SIDES = Object.freeze(["width", "height"]);

function sizeOf(program) {
  const { width, height } = findCanvasGraphic(program).properties;
  return { width, height };
}

// One share-out: the room the composition adds around its views stays as it
// is and the views take the rest. A facet has one unit, drawn once per column
// and once per row; the views of a concatenation keep the proportions they
// have, along it and across it.
function shareOut(program, asked, editCanvas) {
  const spec = program.compositionSpec, ids = spec.children, total = sizeOf(program);
  if (spec.type === "facet") {
    const columns = Math.min(spec.columns ?? ids.length, ids.length);
    const drawn = { width: columns, height: Math.ceil(ids.length / columns) };
    const unit = sizeOf(program.children[ids[0]]);
    const options = {};
    for (const side of SIDES) {
      if (asked[side] !== undefined) options[side] = Math.max(1, unit[side] + (asked[side] - total[side]) / drawn[side]);
    }
    return program.editFacetSource({ action: { method: "editCanvas", options } });
  }
  const along = spec.direction === "horizontal" ? "width" : "height";
  const sizes = ids.map(id => sizeOf(program.children[id]));
  const held = {};
  for (const side of SIDES) {
    held[side] = side === along ? sizes.reduce((sum, size) => sum + size[side], 0)
      : Math.max(...sizes.map(size => size[side]));
  }
  return ids.reduce((next, id, index) => {
    const options = {};
    for (const side of SIDES) {
      if (asked[side] === undefined) continue;
      options[side] = Math.max(1, sizes[index][side] * (asked[side] - (total[side] - held[side])) / held[side]);
    }
    return editCanvas.call(next, { ...options, target: { childPath: [id] } });
  }, program);
}

function missBy(program, asked) {
  const size = sizeOf(program);
  return Math.max(...SIDES.map(side => asked[side] === undefined ? 0 : Math.abs(size[side] - asked[side])));
}

/** `editCanvas` said to a composition: its size is shared out, the rest is said to every view. */
export function editComposedCanvas(program, args, editCanvas) {
  const { width, height, ...rest } = args;
  let next = program;
  if (Object.keys(rest).length > 0) {
    next = program.compositionSpec.type === "facet"
      ? program.editFacetSource({ action: { method: "editCanvas", options: rest } })
      : dispatchToCompositionViews(program, editCanvas, rest);
  }
  const asked = { ...(width === undefined ? {} : { width }), ...(height === undefined ? {} : { height }) };
  if (Object.keys(asked).length === 0 || program.compositionSpec.children.length === 0) return next;
  // The room a composition adds can change with its views (a title wraps, a
  // legend takes another row, a view keeps the room its guides need), so the
  // share is settled again until the Canvas has the size asked for or stops
  // getting closer to it.
  let miss = missBy(next, asked);
  for (let pass = 0; pass < 4 && miss >= 0.5; pass += 1) {
    const candidate = shareOut(next, asked, editCanvas);
    const candidateMiss = missBy(candidate, asked);
    if (candidateMiss >= miss) break;
    next = candidate;
    miss = candidateMiss;
  }
  return next;
}
