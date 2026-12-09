'use strict';
const assert=require('node:assert/strict'),{fixture}=require('./studio5-fixture.cjs');
(async()=>{
 const {electricalProjection}=await import('./studio5-entry.mjs'),p=fixture(),before=JSON.stringify(p),initial=electricalProjection(p);
 const key=JSON.stringify(initial.modules[0].address),m=initial.modules[0],edge=initial.edges[0].id;
 // Independent geometric oracle: each segment has zero intersection with the
 // open interior of every rectangle, including its endpoint's rectangle.
 function oracle(l){
  const ports=new Map(l.modules.flatMap(m=>m.ports).map(p=>[JSON.stringify(p.address),[p.x,p.y]]));
  for(let i=0;i<l.modules.length;i++)for(let j=i+1;j<l.modules.length;j++){
   const a=l.modules[i],b=l.modules[j];
   assert(a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y)
  }
  for(const e of l.edges){
   assert.deepEqual(e.points[0],ports.get(JSON.stringify(e.ends[0])));
   assert.deepEqual(e.points.at(-1),ports.get(JSON.stringify(e.ends[1])));
   for(let i=1;i<e.points.length;i++){
    const [x,y]=e.points[i-1],[u,v]=e.points[i];
    assert(x===u||y===v);
    for(const r of l.modules){
     const horizontal=y===v&&r.y<y&&y<r.y+r.height&&Math.max(Math.min(x,u),r.x)<Math.min(Math.max(x,u),r.x+r.width);
     const vertical=x===u&&r.x<x&&x<r.x+r.width&&Math.max(Math.min(y,v),r.y)<Math.min(Math.max(y,v),r.y+r.height);
     assert(!horizontal&&!vertical)
    }
   }
  }
 }
 oracle(initial);
 const positions=new Map([[key,[m.x+80,m.y]]]),offsets=new Map([[edge,70]]);
 const moved=electricalProjection(p,positions,offsets);oracle(moved);
 assert.equal(moved.modules[0].x,m.x+80);assert.equal(moved.right,initial.right+80);
 assert.equal(moved.edges[0].points[1][0],moved.right+70);
 assert.deepEqual(moved,electricalProjection(p,positions,offsets));
 assert.deepEqual(moved.edges.map(e=>[e.id,e.ends]),initial.edges.map(e=>[e.id,e.ends]));
 assert.equal(JSON.stringify(p),before);
 console.log('S6C3A-01 orthogonal rerouting, exact endpoints, no rectangle intersections PASS');
 const below=electricalProjection(p,new Map([[key,[m.x+11,initial.height+12]]]));oracle(below);
 assert.equal(below.modules[0].y,initial.height+12);
 assert.throws(()=>electricalProjection(p,new Map([[key,[m.x,m.y+30]]])),/LAYOUT_BAND_OVERLAP/);
 assert.throws(()=>electricalProjection(p,new Map([[key,[0,m.y]]])),/LAYOUT_COORDINATE/);
 assert.throws(()=>electricalProjection(p,new Map([['missing',[12,12]]])),/LAYOUT_NODE_REFERENCE/);
 assert.throws(()=>electricalProjection(p,positions,new Map([[edge,23]])),/LAYOUT_LANE/);
 assert.throws(()=>electricalProjection(p,positions,new Map([['missing',70]])),/LAYOUT_CONNECTION_REFERENCE/);
 assert.equal(JSON.stringify(p),before);
 console.log('S6C3A-02 valid vertical relocation, overlap and invalid preferences refused PASS');
 assert.deepEqual(electricalProjection(p),initial);assert.deepEqual([...positions],[[key,[m.x+80,m.y]]]);assert.deepEqual([...offsets],[[edge,70]]);
 console.log('S6C3A-03 pure projection and reset exact PASS');
 console.log('S6-C3a native layout 3/3 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
