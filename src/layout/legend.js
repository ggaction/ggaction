import { resolveLegendTitleText } from "./legendText.js";
import { PLOT_LEGEND_POSITIONS } from "../core/vocabulary.js";
import {
  formatVisibleText,
  measureTextWidth
} from "../core/textMetrics.js";

export function measureLegendTextWidth(value, style = { fontSize: 12 }, profile) {
  return resolveLegendTitleText(String(value), style, profile).width;
}

// A conservative line-height reserve, not a font-specific glyph measurement.
export function legendLabelLineHeight(fontSize) {
  return fontSize * 1.2;
}

function legendItemWidths(config, width, profile) {
  return config.domain.map(formatVisibleText).map(
    label => width + config.labels.offset +
      measureLegendTextWidth(label, config.labels, profile)
  );
}

// Where each item sits in a grid of `columnCount` columns, and how wide that is.
function arrangeLegendGrid(config, itemWidths, columnCount) {
  const count = itemWidths.length;
  const rowCount = Math.ceil(count / columnCount);
  const columnWidths = [];
  const cells = Array.from({ length: count }, (_, index) => {
    const cell = config.direction === "horizontal"
      ? { column: index % columnCount, row: Math.floor(index / columnCount) }
      : { column: Math.floor(index / rowCount), row: index % rowCount };
    columnWidths[cell.column] = Math.max(
      columnWidths[cell.column] ?? 0,
      itemWidths[index]
    );
    return cell;
  });
  const gridWidth = columnWidths.reduce((sum, value) => sum + value, 0) +
    config.itemGap * Math.max(0, columnWidths.length - 1);
  return { cells, columnWidths, gridWidth, rowCount };
}

// A legend along the top or bottom edge is one row while that row fits. A row
// wider than `limit` wraps into the most columns that do fit, so the legend
// grows down its edge instead of past the Canvas. An authored `columns` is
// kept as written and never reaches here.
export function fittingLegendColumns(config, width, limit, profile) {
  const itemWidths = legendItemWidths(config, width, profile);
  for (let columns = itemWidths.length; columns > 1; columns -= 1) {
    if (arrangeLegendGrid(config, itemWidths, columns).gridWidth <= limit) return columns;
  }
  return 1;
}

export function resolveLegendGrid(config, width, count, symbolHeight, profile) {
  const labels = config.domain.map(formatVisibleText);
  const itemWidths = legendItemWidths(config, width, profile);
  const columnCount = Math.min(config.columns ?? count, count);
  const { cells, columnWidths, gridWidth, rowCount } = arrangeLegendGrid(config, itemWidths, columnCount);
  const rowHeight = Math.max(
    config.labels.fontSize,
    symbolHeight, ...labels.map(label => resolveLegendTitleText(label, config.labels, profile).height)
  );
  const gridHeight = rowHeight * rowCount +
    config.itemGap * Math.max(0, rowCount - 1);
  return { cells, columnWidths, gridWidth, gridHeight, rowHeight };
}

export function alignLegendStart(bounds, width, align) {
  if (align === "left") return bounds.x;
  if (align === "right") return bounds.x + bounds.width - width;
  return bounds.x + (bounds.width - width) / 2;
}


export { PLOT_LEGEND_POSITIONS } from "../core/vocabulary.js";

export function isPlotLegend(config) {
  return PLOT_LEGEND_POSITIONS.includes(config.position);
}
