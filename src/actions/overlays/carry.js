import { authoredStateNotKept } from "../../core/authoredState.js";
import { detachOwnerIntent, reattachOwnerIntent } from "../marks/ownerIntent.js";

// An overlay follows another mark's visible results. When that mark is
// replaced, the overlay is taken down with what was authored on it and put up
// again on the replacement from the request its binding stores.

export function retainOverlays(program, sourceIds) {
  const overlays = [];
  let next = program;
  for (const layer of program.semanticSpec.layers) {
    const binding = layer.derivedBindings?.overlay;
    if (binding === undefined || !sourceIds.includes(binding.source) || sourceIds.includes(layer.id)) continue;
    const detached = detachOwnerIntent(next, layer.id);
    overlays.push({ id: layer.id, type: layer.mark.type === "point" ? "point" : "line", binding, intent: detached.intent });
    next = detached.program.removeMark({ target: layer.id });
  }
  return { program: next, overlays };
}

export function restoreOverlays(program, overlays, { owner, operation }) {
  let next = program;
  for (const overlay of overlays) {
    const { source, basis, series, missing, orderBy } = overlay.binding;
    void source;
    try {
      next = next.createOverlay({
        id: overlay.id, source: owner, type: overlay.type, basis, series, missing,
        ...(orderBy === undefined ? {} : { orderBy })
      });
    } catch (error) {
      throw authoredStateNotKept(operation, {
        what: `overlay "${overlay.id}" on "${owner}"`, cause: error, target: overlay.id,
        guidance: `Remove it with removeMark({ target: "${overlay.id}" }) before this edit.`,
        reason: "overlay-not-kept", use: "removeMark"
      });
    }
    next = reattachOwnerIntent(next, overlay.intent, operation, {});
  }
  return next;
}
