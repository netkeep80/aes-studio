'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const original=[...fs.readFileSync(process.argv[2],'utf8').matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].at(-1)[1];
const baseBoundary=original.indexOf("'use strict';\nconst glyphs=");assert(baseBoundary>0);
const old=new Function(original.slice(0,baseBoundary)+'\nreturn {makeDemo,calculateCircuit};')(),before=old.makeDemo();
// Load a single candidate closure with an explicit fixture state; never shipped.
(async()=>{
const {model,wiring:source}=await require('./native-test-source.cjs').loadNative(process.argv[3],process.argv[4]);
const wiring=source.slice(source.indexOf('function svgText('),source.indexOf('function wireDrawing('));
const c=new Function(model+'\n'+wiring+'\nlet model;const node=key=>model.nodes[key],esc=s=>String(s);return {makeDemo,checkModel,physicalRows,calculateCircuit,nodeBox,drawGeometry,displayedPoints,linePath,terminalPoint,terminalAddress,terminalFor,drawPins,put,setEntity,removeEntity,drop,entries,wireEntries,setModel:m=>model=m};')();
const m=c.makeDemo();assert.equal(m.format,'AES/5');c.setModel(m);
assert.equal(c.physicalRows(m).length,28);
const expected=structuredClone(before),projected=structuredClone(m);
projected.format=expected.format;
projected.order={};
for(const name of ['boards','nodes','links','areas','cables']){
 projected.order[name]=Object.entries(projected[name]).sort((a,b)=>a[1].rank-b[1].rank).map(([k,v])=>{delete v.rank;return k});
}
for(const l of Object.values(projected.links))l.wireOrder=Object.entries(l.wires).sort((a,b)=>a[1].rank-b[1].rank).map(([k,v])=>{delete v.rank;return k});
for(const item of [...Object.values(projected.cables),...Object.values(projected.links).flatMap(l=>Object.values(l.wires))])if(item.design)item.design.members=Object.keys(item.design.members).sort();
for(const n of Object.values(projected.nodes))delete n.terminals;
for(const [lid,l] of Object.entries(projected.links))for(const [wid,w] of Object.entries(l.wires)){
 w.a=expected.links[lid].wires[wid].a;w.b=expected.links[lid].wires[wid].b;
}
assert.deepEqual(projected,expected,'all non-terminal demo data unchanged');
for(const [key,item] of Object.entries(m.cables))assert.deepEqual(c.calculateCircuit(m,item),old.calculateCircuit(before,before.cables[key]));
const scene=(x,bid='main')=>{c.setModel(x);return c.drawGeometry(c.entries(x,'nodes').filter(([,n])=>n.place?.board===bid),c.entries(x,'links'),x.boards[bid]);};
function witness(x,bid='main'){
 const g=scene(x,bid);
 for(const item of g.edgeItems){
  assert(item.wire);
  for(const [end,key,pin] of [[item.l.from,item.wire.a,item.from],[item.l.to,item.wire.b,item.to]]){
   const box=g.boxes.get(end.node);
   if(box){const pt=c.terminalPoint(box,key);assert.deepEqual(pin,pt);
    const markup=c.drawPins(box,true);
    assert(markup.includes('data-pin="'+c.terminalAddress(end.node,key)+'"'));
    assert(markup.includes('class="terminalentry" cx="'+pt.x+'" cy="'+pt.y+'"'));
   }else assert(pin.exit);
  }
  const points=c.displayedPoints(item.from,item.to,[],0,g.boxes,true);
  assert.strictEqual(points[0],item.from);assert.strictEqual(points.at(-1),item.to);
 }
 return g;
}
for(const [bid] of c.entries(m,'boards'))witness(m,bid);
const a=structuredClone(m),link=a.links.line2;
c.put(link.wires,'p004-wire',{...structuredClone(link.wires.w2),a:'out-N',name:'P004 second'});
c.checkModel(a);let g=witness(a);
const w1=g.edgeItems.find(x=>x.wireKey==='w2'),w2=g.edgeItems.find(x=>x.wireKey==='p004-wire');
assert.notEqual(w1.from.x,w2.from.x);
const swapped=structuredClone(a);for(const n of Object.values(swapped.nodes))n.terminals=Object.fromEntries(Object.entries(n.terminals).reverse());
const signature=x=>witness(x).edgeItems.map(v=>[v.wireKey,v.from,v.to]);
assert.deepEqual(signature(swapped),signature(a));
const missing=structuredClone(a);missing.links.line2.wires.w2.a=null;c.checkModel(missing);assert(!witness(missing).edgeItems.some(x=>x.wireKey==='w2'));
const unknown=structuredClone(a);unknown.nodes.q1.terminals.out.entry=null;c.checkModel(unknown);assert(!witness(unknown).edgeItems.some(x=>x.wireKey==='w2'));
const specials=structuredClone(a);const oldTerm=specials.nodes.q1.terminals.out;
delete specials.nodes.q1.terminals.out;
Object.defineProperty(specials.nodes.q1.terminals,'a/b~c',{value:oldTerm,enumerable:true,writable:true,configurable:true});
specials.links.line2.wires.w2.a='a/b~c';
c.checkModel(specials);witness(specials);assert.equal(c.terminalAddress('q1','a/b~c'),'/nodes/q1/terminals/a~1b~0c');
// Identity is the exact key, including escaped characters and surrounding spaces.
for(const key of ['__proto__','constructor',' Q/1~ ']){
 const x=structuredClone(m),t=x.nodes.q1.terminals.out;
 delete x.nodes.q1.terminals.out;
 Object.defineProperty(x.nodes.q1.terminals,key,{value:t,enumerable:true,writable:true,configurable:true});
 x.links.line2.wires.w2.a=key;c.checkModel(x);
 assert( Object.hasOwn(x.nodes.q1.terminals,key));
 witness(x);
}
const badCases=[
 x=>delete x.boards.main.rank,x=>x.boards.main.rank=x.boards.reserve.rank,x=>x.boards.main.rank=3,x=>x.boards.main.id='main',
 x=>x.links.line1.wires.w1.id='w1',x=>x.links.line1.wireOrder=['absent'],x=>x.diagramRoutes={free:{'w:w1':{key:'w:w1',color:'#112233'}}},
 x=>x.links.line1.to.node='missing',x=>x.links.line1.to.node=1,x=>{x.boards.q1={...x.boards.main,rank:3};},
 x=>x.format='AES/2',x=>x.nodes=[],x=>x.links.line1.wires=[],x=>x.cables.c16.design.members=[1],x=>x.format='AES/3',
 x=>delete x.nodes.q1.terminals,x=>x.nodes.q1.terminals.out.id='out',x=>x.nodes.q1.terminals.out.entry.x=1.1,x=>x.nodes.q1.terminals.out.entry.side='left',
 x=>x.nodes.q1.terminals.out.ports={missing:true},x=>x.nodes.q1.terminals.out.ports={out:false},
 x=>x.nodes.q1.terminals['out-N'].entry=x.nodes.q1.terminals.out.entry,x=>x.links.line2.wires.w2.a='missing',
 x=>x.links.line2.wires.w2.a='in',x=>x.links.line2.wires.w2.a='',x=>delete x.links.line2.wires.w2.a,
 x=>{const t=x.nodes.q1.terminals['out-N'];delete x.nodes.q1.terminals['out-N'];x.nodes.q1.terminals['line\nbreak']=t;}
];
for(const mutate of badCases){const bad=structuredClone(m);mutate(bad);assert.throws(()=>c.checkModel(bad));}
assert.throws(()=>c.checkModel(before));
const custom=structuredClone(m);custom.nodes.q1.kind='custom';custom.nodes.q1.ports={p2:{label:'P2',medium:'AC',dir:'in'},out:{label:'Out',medium:'AC',dir:'out'},p1:{label:'P1',medium:'AC',dir:'in'},in:{label:'In',medium:'AC',dir:'in'},A:{label:'A',medium:'AC',dir:'both'}};
custom.links.line1.to.port='p1';custom.nodes.q1.terminals.in.ports={p1:true};c.checkModel(custom);
const reversed=structuredClone(custom);reversed.nodes.q1.ports=Object.fromEntries(Object.entries(reversed.nodes.q1.ports).reverse());c.checkModel(reversed);
assert.deepEqual([...c.nodeBox('q1',custom.nodes.q1,0,0,120,54).pins],[...c.nodeBox('q1',reversed.nodes.q1,0,0,120,54).pins]);
console.log('P0-04 B native PASS: nonterminal demo equality, original calculations, physical SVG endpoints, distinct terminal choices, unresolved refusal, special key, permutation, 28 negative cases; actual candidate code');

})().catch(error=>{console.error(error);process.exitCode=1;});
