// A fixed span is either a pixel size or a share of a band scale's band
// (`band: { scale, fraction, inset }`), resolved against the scale as drawn
// now: a facet cell or a resized plot narrows the band, and the span with it.
export function fixedRuleSpanSize(fixedSpan, resolvedScales) {
  const band = fixedSpan.band;
  const scale = band === undefined ? undefined : resolvedScales?.[band.scale];
  const width = scale === undefined ? undefined : Math.abs(scale.bandwidth ?? scale.step ?? NaN);
  if (!Number.isFinite(width)) return fixedSpan.size;
  return Math.max(1, width * band.fraction - (band.inset ?? 0));
}

// The center and size are already resolved by the native rule placement owner.
export function centeredRuleSpan(x, y, orientation, size) {
  return orientation === "horizontal"
    ? { x1: x - size / 2, y1: y, x2: x + size / 2, y2: y }
    : { x1: x, y1: y - size / 2, x2: x, y2: y + size / 2 };
}

export function boxRuleSpan(x, y, orientation, box, pixels) {
  if(orientation==="vertical") {
    const size=pixels??box.height, start=box.y+(box.height-size)/2;
    return {x1:x,y1:start,x2:x,y2:start+size};
  }
  const size=pixels??box.width, start=box.x+(box.width-size)/2;
  return {x1:start,y1:y,x2:start+size,y2:y};
}
