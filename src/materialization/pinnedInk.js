// Ink placed in Canvas pixels (a screen-space annotation) stays where its
// author put it whatever the margins are, so no margin or plot size moves it
// clear of anything. It counts toward what the Canvas shows, but the margin
// solve never chases it.
export function isCanvasPinnedInk(graphic, id) {
  const items = graphic.objects[id]?.items;
  return Array.isArray(items) && items.length > 0 && items.every(item => item.identity?.lineage?.kind === "screen");
}
