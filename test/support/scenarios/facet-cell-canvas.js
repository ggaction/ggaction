// A Canvas size said to a chart that is then faceted is the size of the whole
// figure. These recipes design one cell (its plot span, its margins for
// guides) and let the figure follow the number of cells, so they state the
// cell by its exact plot: the cell's Canvas is that plot plus its margins.
export function cellCanvas({ width, height, margin, ...rest }) {
  const sides = typeof margin === "number"
    ? { top: margin, right: margin, bottom: margin, left: margin }
    : margin;
  return {
    ...rest,
    plot: {
      width: width - sides.left - sides.right,
      height: height - sides.top - sides.bottom
    },
    margin
  };
}
