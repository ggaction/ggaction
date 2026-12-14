import { prepareCompositionSnapshots } from "./composition.js";
import { resolveFacetProgramLayout } from "./facets.js";

const NONE = Object.freeze({ width: 0, height: 0 });
const holds = new WeakMap();

/**
 * The room a composed figure adds only to hold a title that reaches past its
 * views (`holdCompositionTitle`), as the width and height it adds. The figure
 * without it is the size its views make: they are not asked to give it up
 * before it is known that giving it up brings the title back.
 */
export function compositionTitleHold(program) {
  if (program.compositionSpec === undefined || program.compositionSpec.children.length === 0 ||
      program.semanticSpec.title?.text === undefined) return NONE;
  let hold = holds.get(program.graphicSpec);
  if (hold === undefined) {
    const { title } = program.compositionSpec.type === "facet" ? resolveFacetProgramLayout(program)
      : prepareCompositionSnapshots(program);
    const room = title.room;
    hold = room === undefined ? NONE
      : Object.freeze({ width: room.left + room.right, height: room.top + room.bottom });
    holds.set(program.graphicSpec, hold);
  }
  return hold;
}
