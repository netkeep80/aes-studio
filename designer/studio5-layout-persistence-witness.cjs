'use strict';
// Research only. Not imported by the application, not a second production gate.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const gate=require('./studio5-gate.cjs'),{fixture}=require('./studio5-fixture.cjs');
const {assessProject}=require('../research/multiproject/physical-rating-witness.cjs');
const {dict,shape}=require('../research/multiproject/hybrid-witness.cjs');
const eq=assert.deepEqual,clone=x=>db.parseJson(JSON.stringify(x)),own=Object.hasOwn;
const reject=code=>{throw Error(code)};
const point=(p,predicate)=>Array.isArray(p)&&p.length===2&&p.every(predicate);
(async()=>{
 const {electricalProjection,slideElectricalSegment}=await import('./studio5-entry.mjs');
 // Exact candidate split, not a permissive projection of arbitrary metadata.
 function admit(document){
  db.assertJson(document);
  const engineering=clone(document),layout=engineering.layout;
  delete engineering.layout;
  gate.admitProject(engineering);
  if(!own(document,'layout'))return {engineering,projection:electricalProjection(engineering)};
  shape(layout,['positions','routes']);
  const positions=new Map(dict(layout.positions)),routes=new Map(dict(layout.routes));
  if(!positions.size&&!routes.size)reject('LAYOUT_EMPTY');
  for(const [key,p] of positions)
   if(!point(p,n=>Number.isSafeInteger(n)&&n>=12))reject('LAYOUT_POSITION '+key);
  // Compute endpoint positions without requiring a successful automatic route.
  // This is a temporary input to the pure geometry function, not an engineering
  // document submitted to the gate and not a stored second representation.
  const cards=electricalProjection({...engineering,connections:{}},positions);
  const ports=new Map(cards.modules.flatMap(m=>m.ports).map(p=>[JSON.stringify(p.address),[p.x,p.y]]));
  const manualPaths=new Map();
  for(const [id,bends] of routes){
   if(!own(engineering.connections,id))reject('LAYOUT_CONNECTION_REFERENCE '+id);
   if(!Array.isArray(bends)||bends.length>254||!bends.every(p=>point(p,n=>Number.isFinite(n)&&n>=0&&n<=51000)))reject('LAYOUT_ROUTE_POINTS '+id);
   const [a,b]=engineering.connections[id].ends.map(e=>ports.get(JSON.stringify(e)));
   const path=[a,...bends,b];
   if(!path.every(p=>point(p,n=>Number.isFinite(n)&&n>=0&&n<=51000)))reject('LAYOUT_ROUTE_POINTS '+id);
   if(path.some((p,i)=>i>0&&p[0]===path[i-1][0]&&p[1]===path[i-1][1]))reject('LAYOUT_DEGENERATE '+id);
   manualPaths.set(id,path)
  }
  const projection=electricalProjection(engineering,positions,manualPaths);
  for(const [id,path] of manualPaths){
   const edge=projection.edges.find(e=>e.id===id);
   // Unlike interactive temporary preferences, persisted data must not
   // disappear via automatic fallback during validation.
   if(!edge?.manual||JSON.stringify(edge.points)!==JSON.stringify(path))reject('LAYOUT_ROUTE_INVALID '+id)
  }
  return {engineering,projection}
 }
 const p=fixture(),initial=electricalProjection(p),first=initial.modules[0];
 const nested=initial.modules.find(m=>m.address.length>=3);
 assert(nested);
 const positions=Object.fromEntries([[JSON.stringify(first.address),[first.x+80,first.y]],[JSON.stringify(nested.address),[nested.x+20,nested.y]]]);
 const auto=electricalProjection(p,new Map(Object.entries(positions))),edge=auto.edges.find(e=>e.id==='E1');
 assert(edge&&edge.points.length===4);
 const manual=slideElectricalSegment(auto,'E1',0,18);
 const layout={positions,routes:{E1:manual.slice(1,-1)}};
 const candidate={...clone(p),layout};
 const baseline=JSON.stringify(candidate),admitted=admit(candidate);
 eq(admitted.engineering,p);
 eq(admitted.projection.edges.find(e=>e.id==='E1').points,manual);
 assert.equal(JSON.stringify(candidate),baseline);
 eq(admit(p).projection,initial);
 assert.throws(()=>gate.admitProject(candidate));
 assert.throws(()=>gate.encodeProject('P1',candidate));
 console.log('S6C3D-A01 sparse positions, nested identity, bend-only route exact reconstruction, existing gate unchanged PASS');
 const bad=mutate=>{const x=clone(candidate);mutate(x);assert.throws(()=>admit(x))};
 bad(x=>{x.layout=null});
 bad(x=>{x.layout={positions:{},routes:{}}});
 bad(x=>{x.layout.settings={}});
 bad(x=>{x.layout.positions['["Missing"]']=[20,20]});
 bad(x=>{x.layout.positions['[ "A" ]']=[20,20]});
 bad(x=>{x.layout.positions[JSON.stringify(first.address)]=[12,12,12]});
 bad(x=>{x.layout.positions[JSON.stringify(first.address)]=[12.5,12]});
 bad(x=>{x.layout.positions[JSON.stringify(first.address)]=[initial.modules[1].x,initial.modules[1].y]});
 bad(x=>{x.layout.routes.Missing=[]});
 bad(x=>{x.layout.routes.E1=[[1,2,3]]});
 bad(x=>{x.layout.routes.E1=Array.from({length:255},()=>[20,20])});
 bad(x=>{x.layout.routes.E1=[[51001,20]]});
 bad(x=>{x.layout.routes.E1=[manual[0],...layout.routes.E1]});
 bad(x=>{x.layout.routes.E1=[[manual[0][0]-10,manual[0][1]]]});
 bad(x=>{x.layout.routes.E1=[[manual[0][0]+11,manual[0][1]+17]]});
 bad(x=>{delete x.connections.E1});
 bad(x=>{x.layout.positions[JSON.stringify(edge.ends[0].slice(0,-1))]=[12,initial.height+50]});
 bad(x=>{x.unknownAuthority={}});
 console.log('S6C3D-A02 eighteen malformed, foreign, collision, stale and unknown-property refusals PASS');
 const choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]);
 function census(engineering){
  const out=[],report=assessProject(engineering,'M2',choices,new Map(),({inventory,result})=>out.push({inventory,result}));
  return {report,out}
 }
 const report=census(p);assert.equal(report.report.verdict,'FAIL');assert(report.out.length>0);
 eq(census(admitted.engineering),report);
 // An engineering change must not be discarded by the presentation split.
 const changed=clone(candidate);changed.name='Изменённый проект';
 eq(admit(changed).engineering,{...p,name:changed.name});
 console.log('S6C3D-A03 exact engineering projection and calculation report equivalence PASS');
 const root={entry:null,settings:{display:'source'},library:{},projects:{P1:p,Peer:clone(p)}};
 const store=db.newStore(),g=await db.genesis(store,root,{publish:true});db.commit(store,g.stage);
 const old=db.snapshot(store);
 const ops=[{op:'test',path:'/projects/P1',value:p},{op:'replace',path:'/projects/P1',value:candidate}];
 const cancelled=await db.preparePatch(store,g.head,ops);db.cancel(cancelled.stage);eq(db.snapshot(store),old);
 const prepared=await db.preparePatch(store,g.head,ops),head=db.commit(store,prepared.stage);
 const expected={...root,projects:{...root.projects,P1:candidate}};
 eq(db.readState(store,head),expected);assert.notEqual(head,g.head);
 await assert.rejects(db.preparePatch(store,head,ops),/Test failed/);
 const historical=db.adoptStore(db.snapshot(store));eq((await db.openDatabase(historical,g.head)).status,'complete');eq(db.readState(historical,g.head),root);
 const reopened=db.adoptStore(db.snapshot(store));eq((await db.openDatabase(reopened,head)).status,'complete');
 eq(admit(db.readState(reopened,head,'/projects/P1')).projection,admitted.projection);
 console.log('S6C3D-A04 actual /5 test+replace, cancel, peer isolation, old and new heads, rehydration PASS');
 // Prospective transfer contract, deliberately not the current gate's MPR-D API.
 const raw=JSON.stringify({projects:{P1:db.readState(store,head,'/projects/P1')}},null,2);
 const parsed=db.parseJson(raw);shape(parsed,['projects']);const entries=dict(parsed.projects);assert.equal(entries.length,1);
 const exported=entries[0][1];eq(admit(exported).projection,admitted.projection);
 const destination={entry:null,settings:{display:'destination'},library:{},projects:{P1:clone(p)}};
 const dst=db.newStore(),d=await db.genesis(dst,destination,{publish:true});db.commit(dst,d.stage);
 const imported=await db.preparePatch(dst,d.head,[{op:'test',path:'/projects',value:destination.projects},{op:'add',path:'/projects/P~12~0x',value:exported}]);
 const target=db.commit(dst,imported.stage),actual=db.readState(dst,target);
 eq(actual,{...destination,projects:{...destination.projects,'P/2~x':candidate}});
 eq(admit(actual.projects['P/2~x']).projection,admitted.projection);
 eq(census(admit(actual.projects['P/2~x']).engineering),report);
 eq(db.readState(store,head),expected);
 console.log('S6C3D-A05 strict JSON and experimental cross-store transfer under a new key PASS');
 console.log('S6-C3d-A native persistence research 5/5 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
