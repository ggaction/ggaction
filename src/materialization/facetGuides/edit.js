import { annotateError } from "../../core/diagnostics.js";
import { prepareSharedFacetLegend } from "./preparation.js";
import { facetLegendIntent, intrinsicFacetLegendSource, restoreFacetLegendIntent,
  prepareAuthoredFacetLegend } from "./owner.js";
import { legendBlockChannels } from "../../grammar/legendBlocks.js";
import { suppressLegendChannels } from "../legendSuppression.js";

export function editFacetParentLegend(program, operation, args) {
  if (program.compositionSpec?.type !== "facet") {
    // A concatenation has no legend of its own: the request is about its views'.
    throw annotateError(new Error(`${operation} supports only a unit chart or a facet parent shared legend.`),
      { code: "incompatible-resource", reason: "composition" });
  }
  const current = program.compositionSpec.facet.guides.legend;
  // Without a parent legend every child draws the unit's own: the request is
  // about that legend, so it edits the unit and the facet is laid out again.
  if (current === false) return program.editFacetSource({ action: { method: operation, options: args } });
  const prepared = current === "shared" ? prepareSharedFacetLegend(program) : prepareAuthoredFacetLegend(program);
  if (prepared === undefined) throw new Error(`${operation} requires an existing facet parent legend.`);
  let source;
  if (prepared.source !== undefined) {
    source = restoreFacetLegendIntent(intrinsicFacetLegendSource(program), facetLegendIntent(prepared.source));
  } else {
    const entries = prepared.compatibility.entries;
    if (entries.length !== 1) throw new Error("Facet parent inferred legend requires an unambiguous native owner.");
    const config = entries[0].config;
    source = intrinsicFacetLegendSource(program).createLegend({ target: config.target, channels: ["color"],
      itemGap: 26, titleStyle: { fontSize: 12, fontWeight: 700 },
      ...(prepared.legend.mark === "point" ? { symbol: { layers: [{ type: "point", size: 5.5, stroke: "#ffffff", strokeWidth: 0.35 }] } } : {}) });
  }
  source = source[operation](args);
  const suppress = operation === "removeLegend" && args.suppress === true;
  const intent = suppress && (current === "shared" || Object.keys(source.guideConfigs.legend ?? {}).length === 0) ? "shared"
    : Object.keys(source.guideConfigs.legend ?? {}).length === 0 ? false : facetLegendIntent(source);
  let children = program.children;
  if (suppress) {
    children = Object.fromEntries(Object.entries(children).map(([id, child]) => {
      let next = child;
      for (const [target, { channels }] of Object.entries(source.guideConfigs.suppressedLegends ?? {})) {
        const existing = new Set(Object.entries(next.guideConfigs.legend ?? {})
          .filter(([, config]) => config.target === target)
          .flatMap(([kind, config]) => legendBlockChannels(kind, config)));
        const removed = channels.filter(channel => existing.has(channel));
        if (removed.length) next = next.removeLegend({ target, channels: removed, suppress: true });
        next = suppressLegendChannels(next, target, channels);
      }
      return [id, next];
    }));
  }
  const spec = program.compositionSpec;
  return program._clone({ trace: source.trace, actionStack: source.actionStack, actionSequence: source._actionSequence })
    ._withCompositionState({ children,
      compositionSpec: { ...spec, facet: { ...spec.facet, guides: { ...spec.facet.guides, legend: intent } } } })
    .materializeComposition();
}
