// A facade ID is distinct from a materialized child ID. Only an explicit
// facade target requests an operation over the complete observation population.
export function findRaincloudParent(program, target) {
  if (target === undefined) return undefined;
  return Object.values(program.markConfigs).map(config => config.raincloudPlot)
    .find(config => config?.materialized === true && config.id === target);
}

// An edit that names no mark means the plot the current or only eligible mark
// belongs to: resolved to a raincloud's owner mark, it is the raincloud.
export function raincloudOwnedBy(program, layerId) {
  if (layerId === undefined) return undefined;
  return Object.values(program.markConfigs).map(config => config.raincloudPlot)
    .find(config => config?.materialized === true && config.ownerId === layerId);
}
