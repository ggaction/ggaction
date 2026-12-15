// A gradient plot's density legend in a facet: which graphics it is, and the
// one unit that keeps it (facetGuides/placement.js drops the other copies).

function facetPlacements(spec) {
  return spec.facet.grid?.cells ?? spec.children.map((id, index) => ({
    id, row: Math.floor(index / spec.columns), column: index % spec.columns
  }));
}

/** A gradient plot's density legend, by owner id, in a facet unit. */
export function densityLegendGraphicIds(child) {
  return Object.entries(child.markConfigs).filter(([, config]) => config.gradientPlot)
    .flatMap(([owner]) => ["DensityLegend", "DensityLegendLabels", "DensityLegendTitle"].map(suffix => `${owner}${suffix}`));
}

// A density legend reads relative density, the same in every unit, so the
// facet draws it once, as it draws one legend for a shared colour scale: in
// the unit at the end of the first row, where a side legend stands.
export function densityLegendFacetCell(program) {
  const cells = facetPlacements(program.compositionSpec);
  const top = Math.min(...cells.map(cell => cell.row));
  return cells.filter(cell => cell.row === top).reduce((last, cell) => cell.column > last.column ? cell : last).id;
}
