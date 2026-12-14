import { validateItemMissing } from '../../grammar/itemMissing.js';
import { findDataset } from '../../selectors/datasets.js';
import { isPlainObject } from '../../core/immutable.js';

// Complete-case source ownership for composite statistical charts. Keep the
// original source in the facade config; every child consumes this same view.
// Native filters preserve schemas, dependencies, trace and rematerialization.
// A chart that states no policy skips the rows it cannot draw, as every
// plot kind does; with complete rows it owns no filter, as before.
export function prepareFacadeMissingData(program, { id, source, fields, missing }) {
  const named = [...new Set(fields.filter(Boolean))];
  const incomplete = () => (findDataset(program, source)?.values ?? [])
    .some(row => named.some(field => row?.[field] === null || row?.[field] === undefined));
  const policy = missing === undefined ? (incomplete() ? 'skip' : 'error') : validateItemMissing(missing, 'Chart missing');
  if (policy === 'error') return { program, data: source, ownedData: [] };
  let next = program, data = source;
  const ownedData = [];
  for (const [index, field] of named.entries()) {
    const target = `${id}CompleteCases${index + 1}`;
    next = next.filterData({ id: target, source: data, field, noneOf: [null], nulls: 'exclude' });
    data = target; ownedData.unshift(target);
  }
  return { program: next, data, ownedData };
}

// The policy a plot states for its mark when the author states none: "skip"
// when a row misses a value of a field the plot maps (a field no row has is
// not a column, and a scale with `unknown` draws a missing value itself),
// otherwise none, so a plot over complete rows stores what it always did.
export function plotMissing(program, data, args, roles) {
  if (args.missing !== undefined) return args.missing;
  const rows = findDataset(program, data)?.values ?? [];
  const fields = roles.map(role => args[role]).flatMap(value => typeof value === 'string' ? [value]
    : isPlainObject(value) && typeof value.field === 'string' && value.scale?.unknown === undefined ? [value.field] : []);
  const present = fields.filter(field => rows.some(row => row?.[field] !== undefined && row?.[field] !== null));
  return rows.some(row => present.some(field => row?.[field] === undefined || row?.[field] === null)) ? 'skip' : undefined;
}
