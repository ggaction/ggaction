import { findLayer } from "../../selectors/layers.js";
import {
  distributionSeriesField,
  placeSeriesPart,
  releaseSeriesPart,
  releaseSeriesScale,
  seriesOffsetChannel,
  seriesOffsetEncoding
} from "../distributions/series.js";

// The series of a box plot (see ../distributions/series.js): its summary and
// outliers are taken per category and series, its body (a ranged bar), its
// whisker with the caps and its outliers stand in the series' slot of the
// band, and its median spans the body it belongs to and so follows it there.

export function boxSeriesField(color, category) {
  return distributionSeriesField(color, [category]);
}

export function boxSummaryGrouping(series) {
  return series === undefined ? {} : { groupBy: [series] };
}

/** The offset the whisker of a split box plot is created with. */
export function boxWhiskerOffset(ownerId, series, color, orientation) {
  if (series === undefined) return {};
  return { [seriesOffsetChannel(orientation)]: seriesOffsetEncoding(ownerId, series, color) };
}

/** Lay the body or the outliers of a split box plot in their series slot. */
export function placeBoxSeriesPart(program, id, layout) {
  return placeSeriesPart(program, id, layout);
}

/**
 * Lay every part of a box plot out by its series: the whisker and caps by the
 * error bar's own offset, the body and outliers by an offset encoding, and the
 * median again over the moved body.
 */
export function placeBoxSeries(program, ids, layout) {
  if (layout.series === undefined) return program;
  let next = program.editErrorBar({ target: ids.whiskerId,
    ...boxWhiskerOffset(layout.ownerId, layout.series, layout.color, layout.orientation) });
  next = placeSeriesPart(next, layout.ownerId, layout);
  next = placeSeriesPart(next, ids.outlierId, layout);
  return findLayer(next, ids.medianId) === undefined ? next : next.rematerializeRuleMark({ id: ids.medianId });
}

/** Take every part of a box plot out of its series slot. */
export function releaseBoxSeries(program, ids) {
  let next = program;
  const offset = next.markConfigs[ids.whiskerId]?.errorBar?.offset;
  if (offset !== undefined) next = next.editErrorBar({ target: ids.whiskerId, [offset.channel]: false });
  next = releaseSeriesPart(next, ids.ownerId);
  next = releaseSeriesPart(next, ids.outlierId);
  if (findLayer(next, ids.medianId) !== undefined) next = next.rematerializeRuleMark({ id: ids.medianId });
  return releaseSeriesScale(next, ids.ownerId);
}
