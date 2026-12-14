// The fields whose values tell the groups of a statistical transform apart:
// its category, its own grouping fields, and the fields a categorical density
// is placed by within the category band (a series side by side, a split in
// halves). Every reader of a transform's groups (lineage, populations, path
// series, colours) takes them from here, so a new grouping dimension is one
// definition rather than one patch per reader.
export function transformGroupFields(transform) {
  if (transform === undefined) return [];
  return [...new Set([
    ...(Array.isArray(transform.groupBy) ? transform.groupBy
      : transform.groupBy === undefined ? [] : [transform.groupBy]),
    ...(transform.category === undefined ? [] : [transform.category]),
    ...(transform.placement?.series?.field === undefined ? [] : [transform.placement.series.field]),
    ...(transform.placement?.split?.field === undefined ? [] : [transform.placement.split.field])
  ])];
}
