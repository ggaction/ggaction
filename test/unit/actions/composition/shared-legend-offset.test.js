import test from 'node:test';
import assert from 'node:assert/strict';
import { chart, hconcat } from '../../../../src/index.js';
import { serializeProgram, deserializeProgram } from '../../../../src/persistence.js';

function unit(){
 return chart().createCanvas({plot:{width:314,height:314},margin:180})
  .createData({values:Array.from({length:12},(_,i)=>({x:i+1,y:i*2+3,g:i%2?'A':'B'}))})
  .createScatterPlot({id:'p',x:'x',y:'y',color:{field:'g',fieldType:'nominal'}})
  .createLegend({target:'p',channels:['color']}).createTitle({text:'Title'});
}
for(const facet of [false,true])test(`shared legend offsets validate visible composition geometry (facet=${facet})`,()=>{
 const child=facet?unit().facet({field:'g',columns:2,guides:{axes:'outer',legend:'shared'}}):unit();
 const p=hconcat({programs:[{id:'a',program:child},{id:'b',program:child}],share:{color:true}});
 const target=['a','b'].map(id=>({childPath:[id],...(facet?{}:{id:'p'})}));
 const before=serializeProgram(p);
 const q=p.editLegend({target,channel:'color',position:'bottom',offset:16,alongOffset:-12});
 assert.deepEqual(deserializeProgram(serializeProgram(q)).graphicSpec,q.graphicSpec);
 assert.equal(serializeProgram(p),before);
 assert.ok(!serializeProgram(q).includes("compositionCollectedLegends"));
 for(const c of Object.values(q.children))assert.equal(c.context.compositionCollectedLegends,undefined);
 // Subsequent guide regeneration and unrelated edits use the same visibility.
 const regenerated=q.createGuides({target:target.map(({childPath})=>({childPath}))});
 const edited=regenerated.editTitle({target:{childPath:['a']},text:'Updated'});
 assert.equal(edited.children.a.semanticSpec.title.text,'Updated');
});

test('a standalone collision still rejects atomically, and a shared legend moves clear of what it would stand on',async()=>{
 const {prepareCompositionSnapshots}=await import('../../../../src/materialization/composition.js');
 const child=unit();
 // A strict Canvas keeps the offset and refuses; around an exact plot the offset is a minimum.
 const strict=child.editCanvas({layout:'strict',width:674,height:674});
 assert.throws(()=>strict.editLegend({target:'p',channel:'color',position:'bottom',offset:16,alongOffset:0}),/overlap/);
 assert.doesNotThrow(()=>child.editLegend({target:'p',channel:'color',position:'bottom',offset:16,alongOffset:0}));
 const p=hconcat({programs:[{id:'a',program:child},{id:'b',program:child}],share:{color:true}});
 const target=['a','b'].map(id=>({childPath:[id],id:'p'}));
 const q=p.editLegend({target,channel:'color',position:'bottom',offset:16,alongOffset:0});
 const before=serializeProgram(q);
 // The offset its author gave is the least distance: the legend the views share moves out past the axis it would cover.
 const moved=q.editLegend({target,channel:'color',alongOffset:-200});
 const {legendFrames,retainedBounds}=prepareCompositionSnapshots(moved);
 const frame=legendFrames.get('composition-shared-color-legend');
 const legend={left:frame.x,right:frame.x+frame.width,top:frame.y,bottom:frame.y+frame.height};
 assert.ok(retainedBounds.every(other=>!(legend.left<other.right&&legend.right>other.left&&legend.top<other.bottom&&legend.bottom>other.top)));
 assert.equal(serializeProgram(q),before);
});
