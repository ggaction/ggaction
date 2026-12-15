// Library failures first seen when the layout oracle began to treat each
// plot's marks as a block (test/support/layoutBounds.js: a guide drawn over
// the marks counts like a guide drawn over another guide). Entries have the
// same shape as knownFailures.js and are tolerated the same way; the property
// test fails when a repro passes, so an entry is removed together with its fix.

export const KNOWN_LAYOUT_FAILURES = Object.freeze([
  {
    finding: "facet-header-over-sized-points",
    description: "a faceted scatter plot with sized points draws the largest points at the top of a cell under the facet header",
    match: { invariant: "layout", property: "guide-over-marks", key: "facet", base: "styles-scatter" },
    repro: { base: "styles-scatter", steps: [["encodeSize.field", { field: "y" }], ["createMarkLabels", {}], ["facet", { field: "category" }]] }
  },
  {
    finding: "small-facet-gradient-over-axis-labels",
    description: "a faceted gradient plot whose categories are reordered after its data was revised draws its centre lines over the cells' y-axis labels",
    match: { invariant: "layout", property: "guide-over-marks", base: "cars-gradient" },
    repro: { base: "cars-gradient", canvas: "wide", steps: [["family.reviseData", "scale:1.5"], ["facet", { field: "cylinders" }], ["family.orderCategories", { values: ["Europe", "Japan", "USA"] }]] }
  }
]);
