'use strict';
const assert=require('node:assert/strict'),{fixture}=require('./studio5-fixture.cjs');
(async()=>{
 const {electricalProjection,slideElectricalSegment}=await import('./studio5-entry.mjs'),p=fixture(),before=JSON.stringify(p),initial=electricalProjection(p);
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
 const positions=new Map([[key,[m.x+80,m.y]]]),auto=electricalProjection(p,positions);oracle(auto);
 const manual=slideElectricalSegment(auto,edge,1,46),paths=new Map([[edge,manual]]);
 const moved=electricalProjection(p,positions,paths);oracle(moved);
 assert.equal(moved.modules[0].x,m.x+80);assert.equal(moved.right,initial.right+80);
 assert.equal(moved.edges[0].points[1][0],moved.right+70);
 assert(moved.edges[0].manual);assert.deepEqual(moved,electricalProjection(p,positions,paths));
 assert.deepEqual(moved.edges.map(e=>[e.id,e.ends]),initial.edges.map(e=>[e.id,e.ends]));
 assert.equal(JSON.stringify(p),before);
 console.log('S6C3B-01 prior horizontal move, segment slide, exact endpoints and rectangle oracle PASS');
 const below=electricalProjection(p,new Map([[key,[m.x+11,initial.height+12]]]));oracle(below);
 assert.equal(below.modules[0].y,initial.height+12);
 assert.throws(()=>electricalProjection(p,new Map([[key,[m.x,m.y+30]]])),/LAYOUT_OVERLAP/);
 assert.throws(()=>electricalProjection(p,new Map([[key,[0,m.y]]])),/LAYOUT_COORDINATE/);
 assert.throws(()=>electricalProjection(p,new Map([['missing',[12,12]]])),/LAYOUT_NODE_REFERENCE/);
 assert.throws(()=>slideElectricalSegment(moved,edge,1,Math.min(moved.edges[0].points[0][0],moved.edges[0].points.at(-1)[0])-20-moved.edges[0].points[1][0]),/LAYOUT_ROUTE_COLLISION/);
 assert.throws(()=>electricalProjection(p,positions,new Map([['missing',manual]])),/LAYOUT_CONNECTION_REFERENCE/);
 const second=initial.modules[1],side=new Map([[key,[second.x+500,second.y]]]);
 const free=electricalProjection(p,side);oracle(free);assert.equal(free.modules[0].y,free.modules[1].y);assert.equal(free.modules[0].x,free.modules[1].x+500);
 assert.equal(JSON.stringify(p),before);
 console.log('S6C3B-02 unrestricted side-by-side placement and actual collision refusal PASS');
 const q={nodes:{A:{type:'Pin'},B:{type:'Pin'},C:{type:'Pin'}},moduleTypes:{Pin:p.moduleTypes.Pin},connections:{AB:{ends:[['A','p'],['B','p']]}}};
 const row=new Map([['["A"]',[12,12]],['["B"]',[1012,12]],['["C"]',[512,12]]]);
 const routed=electricalProjection(q,row);oracle(routed);
 const e=routed.edges[0];assert(e.points.some(pt=>pt[1]!==e.points[0][1]),'must detour from blocked horizontal corridor');
 assert.deepEqual(routed,electricalProjection(q,row));
 const changedRow=new Map(row);changedRow.set('["A"]',[12,112]);
 const stale=electricalProjection(q,changedRow,new Map([['AB',e.points]]));oracle(stale);
 assert(!stale.edges[0].manual);assert.notDeepEqual(stale.edges[0].points[0],e.points[0]);
 assert.deepEqual(electricalProjection(p),initial);assert.deepEqual([...positions],[[key,[m.x+80,m.y]]]);assert.deepEqual([...paths],[[edge,manual]]);
 console.log('S6C3B-03 actual obstacle detour, stale manual path, deterministic reset PASS');
 console.log('S6-C3b native layout 3/3 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
