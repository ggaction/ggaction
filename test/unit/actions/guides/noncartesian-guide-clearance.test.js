import assert from 'node:assert/strict';
import test from 'node:test';
import { chart } from '../../../../src/index.js';
import { serializeProgram, deserializeProgram } from '../../../../src/persistence.js';
import { unionConcreteGraphicBounds } from '../../../../src/grammar/schemas/graphicBounds.js';
import { resolveGuideCollisionBlocks } from '../../../../src/materialization/guides/resources.js';
import { assertRefusedUntouched, assertStateUnchanged, stateSnapshot } from "../../../support/program-state.js";
import { assertClose } from "../../../support/numeric-assertions.js";

const rows = [{ a: 10, b: 3, c: 100, d: 1000, e: 25, group: 'A' },
  { a: 20, b: 8, c: 200, d: 2000, e: 40, group: 'B' }];
const base = () => chart().createCanvas({ plot: { width: 524, height: 314 }, margin: 220 }).createData({ values: rows });
const plots = {
  parallel: p => p.createParallelCoordinates({ id: 'plot', dimensions: ['a', 'b', 'c', 'd', 'e'], color: 'group' }),
  polar: p => p.createPolarScatterPlot({ id: 'plot', theta: 'a', radius: 'b', color: 'group' }),
  radar: p => p.createRadarPlot({ id: 'plot', wide: { fields: ['a', 'b', 'c'] }, groupBy: 'group', color: 'group' }),
  scatter: p => p.createScatterPlot({ id: 'plot', x: 'a', y: 'b', color: 'group' }),
  bar: p => p.createBarPlot({ id: 'plot', x: 'group', y: { field: 'b', aggregate: 'sum' }, color: 'group' })
};
const bounds = (p, ids) => unionConcreteGraphicBounds(p.graphicSpec, ids.filter(id => p.graphicSpec.objects[id]), p.materializationConfigs.textMetrics);
const gap = (outside, inside, edge) => ({ top: inside.top - outside.bottom,
  bottom: outside.top - inside.bottom, left: inside.left - outside.right, right: outside.left - inside.right })[edge];
function verify(p, edge, withLegend = true) {
  const blocks = resolveGuideCollisionBlocks(p.graphicSpec, p.guideConfigs, undefined, p.materializationConfigs.textMetrics);
  const axes = blocks.filter(b => b.kind === 'axis' && b.position === edge);
  const legends = blocks.filter(b => b.kind === 'legend' && b.position === edge);
  const title = bounds(p, ['chartTitle', 'chartSubtitle']);
  const plot = p.materializationConfigs.canvas;
  const frame = { left: plot.margin.left, top: plot.margin.top,
    right: plot.margin.left + plot.plot.width, bottom: plot.margin.top + plot.plot.height };
  const distances = [frame, ...axes.map(b => b.bounds), ...legends.map(b => b.bounds)].map(b => gap(title, b, edge));
  assertClose(Math.min(...distances), 16, { tolerance: 1e-7, message: `title must retain a 16px gap, not accumulate whitespace: ${distances}` });
  if (withLegend) {
    assert.ok(legends.length);
    for (const legend of legends) {
      const distances = [frame, ...axes.map(b => b.bounds)].map(b => gap(legend.bounds, b, edge));
      assertClose(Math.min(...distances), 8, { tolerance: 1e-7, message: `categorical legend must retain its 8px gap: ${distances}` });
    }
  }
  assert.ok(title.top >= 0 && title.left >= 0);
}
for (const [kind, create] of Object.entries(plots)) for (const edge of ['top', 'bottom', 'left', 'right']) {
  test(`${kind} title and outside ${edge} legend share measured guide lanes`, () => {
    const source = create(base());
    const p = Object.keys(source.guideConfigs.legend ?? {}).length ? source
      : source.createLegend({ target: 'plot', channels: ['color'] });
    const title = { text: 'Main title', subtitle: 'Second line', position: edge, titleStyle: { fontSize: 23 } };
    const a = p.createTitle(title).editLegend({ target: 'plot', position: edge });
    const b = p.editLegend({ target: 'plot', position: edge }).createTitle(title);
    verify(a, edge); verify(b, edge); assert.deepEqual(a.graphicSpec, b.graphicSpec);
    const resized = a.editCanvas({ plot: { width: 560, height: 350 }, margin: { top: 240 } }); verify(resized, edge);
    const restored = deserializeProgram(serializeProgram(resized)); verify(restored, edge);
    assert.deepEqual(restored.graphicSpec, resized.graphicSpec);
    const moved = restored.editLegend({ target: 'plot', position: edge === 'top' ? 'bottom' : 'top' });
    verify(moved, edge, false);
  });
}

test('parallel axis edits, removal, recreation and dimension changes reflow title and legends without drift', () => {
  const p = plots.parallel(base()).editLegend({ target: 'plot', position: 'top' }).createTitle({ text: 'Title' });
  const old = JSON.stringify(p);
  const large = p.editParallelAxis({ field: 'c', title: { fontSize: 34, offset: 48 }, ticksAndLabels: { labels: { fontSize: 20 } } });
  verify(large, 'top');
  const small = large.editParallelAxis({ field: 'c', title: { fontSize: 13, offset: 20 }, ticksAndLabels: { labels: { fontSize: 10 } } });
  verify(small, 'top');
  const reordered = large.encodeParallelCoordinates({ target: 'plot', dimensions: ['e', 'd', 'c', 'b', 'a'] }); verify(reordered, 'top');
  const removed = large.removeParallelAxes(); verify(removed, 'top');
  verify(removed.createParallelAxes(), 'top');
  assertStateUnchanged(p, old);
});

test('explicit offsets keep their meaning and reject overlapping non-Cartesian text atomically', () => {
  // A strict Canvas keeps the offset as written and refuses the collision.
  const strict = plots.parallel(chart().createCanvas({ layout: 'strict', width: 964, height: 754, margin: 220 }).createData({ values: rows }));
  assertRefusedUntouched(strict, () => strict.editLegend({ target: 'plot', position: 'top', offset: 0 }), /overlap/);
  // Around an exact plot the authored offset is a minimum: the legend clears the axis text.
  const p = plots.parallel(base()); const old = stateSnapshot(p);
  const raised = p.editLegend({ target: 'plot', position: 'top', offset: 0 });
  const raisedBlocks = resolveGuideCollisionBlocks(raised.graphicSpec, raised.guideConfigs, undefined, raised.materializationConfigs.textMetrics);
  const top = Math.min(...raisedBlocks.filter(b => b.kind === 'axis' && b.position === 'top').map(b => b.bounds.top));
  assertClose(top - raisedBlocks.find(b => b.kind === 'legend').bounds.bottom, 8, { tolerance: 1e-7 });
  assertStateUnchanged(p, old);
  const separated = p.editLegend({ target: 'plot', position: 'top', offset: 90 });
  const legend = resolveGuideCollisionBlocks(separated.graphicSpec, separated.guideConfigs).find(b => b.kind === 'legend');
  assert.equal(separated.materializationConfigs.canvas.margin.top - legend.bounds.bottom, 90);
});
