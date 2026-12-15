import assert from "node:assert/strict";
import test from "node:test";

import { chart } from "ggaction";
import { sameChart } from "ggaction/inspection";

// Every nested object option an edit takes is a patch of what the author set
// there: two edits that each name part of it draw what one edit naming both
// draws, on every editor (FLOW-15: editCanvas({ plotBorder: { lineWidth } })
// kept an authored colour; a legend symbol style kept its earlier stroke).

const rows = Array.from({ length: 12 }, (_, i) => ({ c: ["KR", "US", "JP"][i % 3], g: i % 2 ? "a" : "b", v: 10 + i * 3, w: i % 5 + 1 }));
const base = () => chart().createCanvas({ width: 640, height: 480 }).createData({ id: "d", values: rows });
const bar = () => base().createBarPlot({ id: "m", x: "c", y: "v", color: "g" });
const sc = () => base().createScatterPlot({ id: "m", x: "w", y: "v", color: "g" }).createTitle({ text: "T" });
const box = () => base().createBoxPlot({ id: "m", x: "c", y: "v" });
const cases = [
 ['editCanvas plotBorder', bar, 'editCanvas', 'plotBorder', {color:"#ff0000"}, {lineWidth:5}],
 ['editLegend labels', bar, 'editLegend', 'labels', {color:"#ff0000"}, {fontSize:15}],
 ['editLegend titleStyle', bar, 'editLegend', 'titleStyle', {color:"#ff0000"}, {fontSize:15}],
 ['editLegend border', bar, 'editLegend', 'border', {color:"#ff0000"}, {lineWidth:3}],
 ['editLegend symbol', sc, 'editLegend', 'symbol', {stroke:"#ff0000"}, {strokeWidth:2}],
 ['editXAxis labels', bar, 'editXAxis', 'labels', {color:"#ff0000"}, {fontSize:15}],
 ['editXAxis title', bar, 'editXAxis', 'title', {color:"#ff0000"}, {fontSize:15}],
 ['editXAxis line', bar, 'editXAxis', 'line', {color:"#ff0000"}, {lineWidth:3}],
 ['editXAxis ticks', bar, 'editXAxis', 'ticks', {color:"#ff0000"}, {length:9}],
 ['editYAxis ticksAndLabels', bar, 'editYAxis', 'ticksAndLabels', {labels:{color:"#ff0000"}}, {ticks:{color:"#00ff00"}}],
 ['editGrid horizontal', bar, 'editGrid', 'horizontal', {color:"#ff0000"}, {lineWidth:3}],
  ['editTitle subtitle', ()=>sc().editTitle({subtitle:"S"}), 'editTitle', 'subtitleStyle', {color:"#ff0000"}, {fontSize:30}],
 ['editBoxPlot box', box, 'editBoxPlot', 'box', {fill:"#ff0000"}, {stroke:"#00ff00"}],
 ['editBoxPlot median', box, 'editBoxPlot', 'median', {stroke:"#ff0000"}, {strokeWidth:4}],
 ['editPlot box', box, 'editPlot', 'box', {fill:"#ff0000"}, {stroke:"#00ff00"}],
 ['editPlot guides.legend', bar, 'editPlot', 'guides', {legend:{position:"bottom"}}, {legend:{title:"X"}}],
 ['editPlot bar', bar, 'editPlot', 'bar', {opacity:0.5}, {stroke:"#000000"}],
 ['editScatter point', sc, 'editPlot', 'point', {opacity:0.5}, {stroke:"#000000"}],
 ['editCanvas margin', bar, 'editCanvas', 'margin', {top:70}, {left:90}],
 ['editViolin density', ()=>base().createViolinPlot({id:"m",x:"c",y:"v"}), 'editViolinPlot', 'density', {bandwidth:3}, {steps:40}],
 ['editHistogram bar', ()=>base().createHistogram({id:"m",field:"v"}), 'editPlot', 'bar', {fill:"#ff0000"}, {opacity:0.5}],
 ['editEndpoint point', ()=>base().createDotPlot({id:"m",category:"c",value:"v"}), 'editEndpointPlot', 'point', {fill:"#ff0000"}, {opacity:0.5}],
 ['editLollipop stem', ()=>base().createLollipopPlot({id:"m",category:"c",value:"v"}), 'editEndpointPlot', 'stem', {stroke:"#ff0000"}, {strokeWidth:3}],
 ['editRaincloud density', ()=>base().createRaincloudPlot({id:"m",x:"c",y:"v"}), 'editRaincloudPlot', 'density', {bandwidth:3}, {area:{fill:"#ff0000"}}],
 ['editGradient center', ()=>base().createGradientPlot({id:"m",x:"c",y:"v"}), 'editGradientPlot', 'center', {stroke:"#ff0000"}, {strokeWidth:4}],
];

for (const [name, make, editor, option, first, second] of cases) {
  test(`${name}: a partial ${option} revises the one the author set`, () => {
    const program = make();
    const twice = program[editor]({ [option]: first })[editor]({ [option]: second });
    const once = program[editor]({ [option]: { ...first, ...second } });
    assert.ok(sameChart(twice, once));
  });
}

test("editCanvas({ plotBorder: false }) removes the border a partial edit kept", () => {
  const program = bar().editCanvas({ plotBorder: { color: "#ff0000" } }).editCanvas({ plotBorder: { lineWidth: 5 } });
  assert.deepEqual({ ...program.materializationConfigs.canvas.plotBorder }, { color: "#ff0000", lineWidth: 5 });
  assert.equal(program.editCanvas({ plotBorder: false }).materializationConfigs.canvas.plotBorder, undefined);
});
