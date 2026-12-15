import assert from "node:assert/strict";
import test from "node:test";
import {chart} from "../../../../src/index.js";
import {serializeProgram, deserializeProgram} from "../../../../src/persistence.js";
function base(left=51){return chart().createCanvas({width:400+left,height:300,margin:{left,top:20,right:60,bottom:80}}).createData({values:[{x:0,y:0},{x:100,y:140}]}).createScatterPlot({x:"x",y:"y",guides:false});}
function titled(left=51){return base(left).createAxes({x:{title:false},y:{title:{text:"Vertical total",fontSize:14,fontWeight:700}}});}
import {productionTextWidth} from "../../../support/text-bounds.js";

// The reserve is a quarter of the font size beyond the title's one-em box. It
// is optional: the title may not carry it into the row its labels print in
// (the union of the label bounds, not each label alone). The y labels end 12px
// left of the axis (6px ticks, 6px padding), and the widest label is "120".
const rowLeft = left => left - 12 - productionTextWidth("120", 12);
// Where an inferred left title lands in a tight margin: with the reserve if
// that clears the row, else on the Canvas edge if that clears it; otherwise
// the Canvas makes room and the title keeps its preferred offset (undefined).
function clampedTitleX(fontSize, left = 51) {
  if (fontSize * .75 + fontSize / 2 <= rowLeft(left)) return fontSize * .75;
  if (fontSize <= rowLeft(left)) return fontSize / 2;
  return undefined;
}
function assertClearsRow(program) {
  const title = program.graphicSpec.objects.yAxisTitle.properties, axis = program.graphicSpec.objects.yAxisLine.properties.x1;
  const labels = program.graphicSpec.objects.yAxisLabels.items.map(item => item.properties);
  const left = Math.min(...labels.map(label => label.x - productionTextWidth(label.text, label.fontSize)));
  assert.ok(title.x + title.fontSize / 2 <= left, "the title clears its labels' row");
  assert.ok(title.x - title.fontSize / 2 >= 0, "the title stays on the Canvas");
  return axis;
}

test("the clamp derivation is anchored on literal cases", () => {
  assert.equal(clampedTitleX(11), 8.25);
  assert.equal(clampedTitleX(13), 9.75);
  assert.equal(clampedTitleX(14), 7);
  assert.equal(clampedTitleX(14, 54), 10.5);
  assert.equal(clampedTitleX(18), undefined);
});
test("inferred tight-margin rotated title keeps ink clearance only where it clears the label row",()=>{
  const p=titled();
  // 14px with its reserve would reach 17.5, past the row's left edge at 17.04.
  assert.equal(p.graphicSpec.objects.yAxisTitle.properties.x,7);
  assert.equal(p.guideConfigs.axis.y.title.inferredOffset,true);
  assert.equal(p.guideConfigs.axis.y.title.offset,44);
  assert.equal(assertClearsRow(p),51);
  const roomy=titled(54);
  assert.equal(roomy.graphicSpec.objects.yAxisTitle.properties.x,10.5);
  assert.equal(roomy.guideConfigs.axis.y.title.offset,43.5);
  assertClearsRow(roomy);
});
test("larger margins retain ordinary preferred offsets and explicit offsets stay exact",()=>{const spacious=titled(100);assert.equal(spacious.guideConfigs.axis.y.title.offset,52);const explicit=base().createAxes({x:{title:false},y:{title:{text:"Vertical total",fontSize:14,fontWeight:700,offset:44}}});assert.equal(explicit.graphicSpec.objects.yAxisTitle.properties.x,7);assert.equal(explicit.guideConfigs.axis.y.title.inferredOffset,false);});
test("font edits, Canvas replay and persistence preserve inferred clearance without mutating earlier state",()=>{
  const old=titled(),edited=old.editYAxisTitle({fontSize:18}),restored=deserializeProgram(serializeProgram(edited));
  assert.equal(old.graphicSpec.objects.yAxisTitle.properties.x,7);
  // An 18px title does not clear the row in a 51px margin: the Canvas makes
  // room on the left and the title keeps its preferred offset.
  assert.equal(edited.guideConfigs.axis.y.title.offset,52);
  assert.ok(assertClearsRow(edited)>51);
  assert.equal(old.graphicSpec.objects.yAxisLine.properties.x1,51);
  assert.deepEqual(restored.graphicSpec,edited.graphicSpec);
  const resized=restored.editCanvas({width:454,margin:{left:54,top:20,right:60,bottom:80}});
  assert.equal(resized.guideConfigs.axis.y.title.offset,52);
  assertClearsRow(resized);
});
test("inferred title edges remain mirrored for left and right axis placement",()=>{const left=titled(),right=base().editCanvas({margin:{left:51,top:20,right:51,bottom:80}}).createAxes({x:{title:false},y:{position:"right",title:{text:"Vertical total",fontSize:14,fontWeight:700}}});const l=left.graphicSpec.objects.yAxisTitle.properties,p=right.graphicSpec.objects.yAxisTitle.properties;assert.equal(451-p.x,l.x);assert.equal(p.rotation,Math.PI/2);});

for (const fontSize of [11, 13, 14, 18]) {
  test(`edge-clamped ${fontSize}px Y titles reserve ink clearance clear of the label row without changing explicit or spacious placement`, () => {
    const options = {text:"Vertical total", fontSize, fontWeight:700};
    const expected = clampedTitleX(fontSize), resizedExpected = clampedTitleX(fontSize, 54);
    const left = base().createAxes({x:{title:false}, y:{title:options}});
    const axis = assertClearsRow(left);
    if (expected === undefined) {
      assert.ok(axis > 51);
      assert.equal(left.guideConfigs.axis.y.title.offset, 52);
    } else {
      assert.equal(axis, 51);
      assert.equal(left.graphicSpec.objects.yAxisTitle.properties.x, expected);
    }
    const right = base(51).editCanvas({margin:{left:51,top:20,right:51,bottom:80}})
      .createAxes({x:{title:false}, y:{position:"right",title:options}});
    assert.equal(451 - right.graphicSpec.objects.yAxisTitle.properties.x, left.graphicSpec.objects.yAxisTitle.properties.x);
    const spacious = base(100).createAxes({x:{title:false},y:{title:options}});
    assert.equal(spacious.guideConfigs.axis.y.title.offset, 52);
    const explicit = base(100).createAxes({x:{title:false},y:{title:{...options,offset:44}}});
    assert.equal(explicit.graphicSpec.objects.yAxisTitle.properties.x, 56);
    const restored = deserializeProgram(serializeProgram(left));
    assert.deepEqual(restored.graphicSpec, left.graphicSpec);
    const resized = restored.editCanvas({width:454,margin:{left:54,top:20,right:60,bottom:80}});
    assertClearsRow(resized);
    // A Canvas that made room keeps it when the margin is edited; one that did
    // not places the title by the same clamp in the new margin.
    if (expected === undefined) assert.equal(resized.guideConfigs.axis.y.title.offset, 52);
    else assert.equal(resized.graphicSpec.objects.yAxisTitle.properties.x, resizedExpected);
  });
}

function constrained(position = "left") {
  return chart()
    .createCanvas({width:488,height:244,margin:{left:44,top:5,right:44,bottom:39}})
    .createData({values:[{x:0,y:0},{x:19,y:240}]})
    .createScatterPlot({x:"x",y:"y",guides:false})
    .editYScale({domain:[0,240]})
    .createYAxis({
      position,
      ticksAndLabels:{values:[0,50,100,150,200],labels:{fontSize:10}},
      title:{text:"Aggregate value",fontSize:11,fontWeight:700}
    });
}

test("optional edge ink reserve cannot collide with nearby label rows", () => {
  const left = constrained(), right = constrained("right");
  assert.equal(left.graphicSpec.objects.yAxisTitle.properties.x, 5.5);
  assert.equal(right.graphicSpec.objects.yAxisTitle.properties.x, 482.5);
  assert.equal(left.guideConfigs.axis.y.title.inferredOffset, true);
  assert.equal(left.guideConfigs.axis.y.title.offset, 38.5);
  const restored = deserializeProgram(serializeProgram(left));
  assert.deepEqual(restored.graphicSpec, left.graphicSpec);
  const resized = restored.editCanvas({width:489,margin:{left:44,top:5,right:45,bottom:39}});
  assert.equal(resized.graphicSpec.objects.yAxisTitle.properties.x, 5.5);
});

test("later explicit axis clearance remains exact and independent of inferred placement", () => {
  const original = constrained();
  const edited = original.editYAxis({
    title:{offset:32.1064453125},ticksAndLabels:{labels:{offset:6.5}}
  });
  assert.equal(original.graphicSpec.objects.yAxisTitle.properties.x, 5.5);
  assert.equal(edited.graphicSpec.objects.yAxisTitle.properties.x, 11.8935546875);
  assert.equal(edited.guideConfigs.axis.y.title.inferredOffset, false);
  assert.equal(edited.guideConfigs.axis.y.title.offset, 32.1064453125);
});

test("automatic margin fitting keeps room for inferred title ink", () => {
  const before = titled(100), fitted = before.fitCanvas();
  assert.equal(fitted.graphicSpec.objects.yAxisTitle.properties.x, 10.5);
  assert.equal(fitted.guideConfigs.axis.y.title.inferredOffset, true);
  assert.equal(before.materializationConfigs.canvas.margin.left, 100);
  assert.deepEqual(deserializeProgram(serializeProgram(fitted)).graphicSpec, fitted.graphicSpec);
});
