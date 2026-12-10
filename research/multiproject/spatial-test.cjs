'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {geometry,bounds,overlap}=require('./spatial-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./spatial-project.json');
const key=JSON.stringify,mut=fn=>{const p=clone(F);fn(p);return p},choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]),run=p=>geometry(p,'M2',choices),bad=(fn,re)=>assert.throws(fn,re);
const X=['X','H'],Y=['Y','H'],route=o=>key(['internalCable',...o,'C']),wire=key(['internal','X','H','L','W']);
const node=(g,...path)=>g.nodes[key(path)],pair=(g,a,b)=>g.collisions[key([a,b].sort((a,b)=>key(a).localeCompare(key(b))))];
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
(async()=>{
 const p=db.parseJson(key(F)),r=run(p),g=r.geometry;
 test('S4D-01 nested frames and rail placement',()=>{
  assert.deepEqual(g.places.DB.worldUm,['600000','600000','1000000']);assert.deepEqual(g.rails.R1.worldUm,['610000','630000','1020000']);
  assert.deepEqual(node(g,'P','M').worldUm,['610000','630000','1020000']);assert.deepEqual(node(g,'P','N').worldUm,['645000','630000','1020000']);
  assert.deepEqual(node(g,'X','H','L','K').worldUm,['1530000','1530000','30000']);assert.deepEqual(g.terminals[key(['X','H','L','K','n'])].pointUm,['1530000','1531000','30000']);
  assert.equal(node(g,'X','H','L','K').bounds,'PASS');assert.equal(node(g,'P','M').bounds,'PASS');assert.equal(pair(g,['node','P','M'],['node','P','N']),'PASS');assert.equal(g.completeSpatialAssessment,false)
 });
 test('S4D-02 containment, touching and collision',()=>{
  const a=run(mut(x=>x.physical.placements['/X/H'].originUm=[200000,10000,10000]));assert.equal(node(a.geometry,'X','H').bounds,'FAIL');assert.deepEqual(a.base,r.base);
  const b=run(mut(x=>x.physical.placements['/X/H/R'].originUm=[110000,10000,10000]));assert.equal(pair(b.geometry,['node','X','H','L'],['node','X','H','R']),'PASS');
  const c=run(mut(x=>x.physical.placements['/X/H/R'].originUm=[109999,10000,10000]));assert.equal(pair(c.geometry,['node','X','H','L'],['node','X','H','R']),'FAIL');assert.deepEqual(c.base,r.base);
  const d=run(mut(x=>x.physical.rails.R1.originUm=[390000,30000,20000]));assert.equal(d.geometry.rails.R1.bounds,'FAIL');assert.equal(node(d.geometry,'P','M').bounds,'FAIL');
  bad(()=>run(mut(x=>x.physical.placements['/P/N'].startUm=34999)),/RAIL_COLLISION/);
  bad(()=>run(mut(x=>x.physical.placements['/P/N'].startUm=100000)),/RAIL_BOUNDS/)
 });
 test('S4D-03 unknown and local evidence',()=>{
  const a=run(mut(x=>delete x.physical.places.R.originUm));assert.equal(node(a.geometry,'X','H','L','K').worldUm,null);assert.equal(node(a.geometry,'X','H','L','K').bounds,'PASS');
  assert.equal(a.geometry.routes[wire].endpoints,'PASS');assert.equal(a.geometry.routes[route(X)].bounds,'PASS');assert.deepEqual(a.base,r.base);
  const b=run(mut(x=>{x.moduleTypes.Pin.sizeUm=null;x.physical.placements['/X/H/L/K'].originUm=[-1,0,0]}));assert.equal(node(b.geometry,'X','H','L','K').bounds,'FAIL');assert.equal(node(b.geometry,'Y','H','L','K').bounds,'UNKNOWN');
 });
 test('S4D-04 route ownership, length and endpoint agreement',()=>{
  assert.equal(g.routes[key(['cable','C0'])].geometricLengthUm,'7000000');assert.equal(g.routes[key(['cable','C0'])].declaredLengthM,12);
  assert.equal(g.routes[route(X)].geometricLengthUm,'300000');assert.equal(g.routes[route(Y)].geometricLengthUm,'500000');assert.equal(g.routes[route(X)].declaredLengthM,0.6);assert.equal(g.routes[route(X)].endpoints,'NOT_APPLICABLE');
  assert.equal(g.routes[wire].geometricLengthUm,'30000');assert.equal(g.routes[wire].endpoints,'PASS');
  const a=run(mut(x=>{x.physical.internalRoutes['/internal/X/H/L/W'].pointsMm.reverse();x.physical.internalRoutes['/internalCable/X/H/C'].pointsMm=[[20,20,20],[320,120,20]]}));assert.equal(a.geometry.routes[wire].endpoints,'PASS');assert.equal(a.geometry.routes[route(X)].geometricLengthUm,null);assert.ok(Math.abs(a.geometry.routes[route(X)].geometricLengthM-Math.sqrt(.1))<1e-12);assert.deepEqual(a.base,r.base);
  const b=run(mut(x=>x.physical.internalRoutes['/internal/X/H/L/W'].pointsMm[0]=[11,11,10]));assert.equal(b.geometry.routes[wire].endpoints,'FAIL');assert.deepEqual(b.base,r.base);
  const c=run(mut(x=>x.physical.internalRoutes['/internalCable/X/H/C'].pointsMm[1]=[501,20,20]));assert.equal(c.geometry.routes[route(X)].bounds,'FAIL')
 });
 test('S4D-05 external frame and independent route edits',()=>{
  const a=run(mut(x=>x.physical.cableRoutes.C0={frame:'R',pointsMm:[[0,0,0],[1000,0,0]]}));assert.equal(a.geometry.routes[key(['cable','C0'])].geometricLengthM,1);assert.equal(a.geometry.routes[key(['cable','C0'])].declaredLengthM,12);assert.deepEqual(a.base,r.base);
  const b=run(mut(x=>{x.conductors.Anchor={type:'Cu4',ends:[['X','H','L','K','p'],['X','H','L','J','p']],lengthM:0.1};x.physical.conductorRoutes={Anchor:{frame:'R',pointsMm:[[1030,1030,30],[1060,1030,30]]}}}));assert.equal(b.geometry.routes[key(['external','Anchor'])].endpoints,'PASS');
  const c=run(mut(x=>{x.conductors.Anchor={type:'Cu4',ends:[['X','H','L','K','p'],['X','H','L','J','p']]};x.physical.places.Other={kind:'building',sizeUm:[10000000,10000000,4000000]};x.physical.conductorRoutes={Anchor:{frame:'Other',pointsMm:[[1530,1530,30],[1560,1530,30]]}}}));assert.equal(c.geometry.routes[key(['external','Anchor'])].endpoints,'FAIL')
 });
 test('S4D-06 admission and permutation',()=>{
  for(const fn of [x=>x.moduleTypes.Rack.parts.H.type='Rack',x=>x.physical.places.R.parent='DB',x=>x.physical.places.B.originUm=[0,0,0],x=>x.moduleTypes.Cross.sizeUm[0]=1,x=>x.moduleTypes.Pin.terminals.p.pointUm=[20001,0,0],x=>x.moduleTypes.Pin.sizeUm=[0,1,1],x=>x.physical.placements['/X/missing']=clone(x.physical.placements['/X/H']),x=>x.physical.placements['/X/H'].node=['X','H'],x=>x.physical.placements.copy=clone(x.physical.placements['/X/H']),x=>x.physical.internalRoutes['/internalCable/X/H/missing']=clone(x.physical.internalRoutes['/internalCable/X/H/C']),x=>x.physical.internalRoutes.copy=clone(x.physical.internalRoutes['/internalCable/X/H/C']),x=>x.physical.internalRoutes['/internalCore/X/H/C/p']=clone(x.physical.internalRoutes['/internalCable/X/H/C']),x=>x.physical.internalRoutes['/internalCable/X/H/C'].pointsMm=[null,[0,0,0]],x=>x.physical.conductorRoutes={WP0:{frame:'B',pointsMm:[[0,0,0],[1,0,0]]}}])bad(()=>run(mut(fn)),/TYPE_CYCLE|PLACE_PARENT|ROOT_ORIGIN|WIDTH_CONFLICT|TERMINAL_BOUNDS|GEOMETRY_VECTOR|SCOPE|DUPLICATE_PLACEMENT|REFERENCE|DUPLICATE_ROUTE|ROUTE_TARGET|ROUTE_POINT|CORE_ROUTE|SHAPE|IDENTITY_ADDRESS/);
  const before=key(p),rev=o=>Array.isArray(o)?o.map(rev):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,rev(v)])):o;assert.deepEqual(run(rev(p)),r);assert.equal(key(p),before)
 });
 let cases=0;
 test('S4D-07 finite integer box oracle',()=>{
  for(let x=-1;x<=4;x++)for(let y=-1;y<=4;y++)for(let w=1;w<=3;w++)for(let h=1;h<=3;h++){
   const a=[BigInt(x),BigInt(y),0n],s=[BigInt(w),BigInt(h),1n],cells=[];
   for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)cells.push([i,j]);
   assert.equal(bounds(a,s,[4n,4n,1n]),cells.every(([i,j])=>i>=0&&i<4&&j>=0&&j<4)?'PASS':'FAIL');
   assert.equal(overlap({origin:a,size:s},{origin:[1n,1n,0n],size:[2n,2n,1n]}),cells.some(([i,j])=>i>=1&&i<3&&j>=1&&j<3)?'FAIL':'PASS');cases+=2
  }
  assert.equal(cases,648);
  const big=BigInt(Number.MAX_SAFE_INTEGER);assert.equal(bounds([big,0n,0n],[1n,1n,1n],[big,1n,1n]),'FAIL')
 });
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P:p}}),incoming=db.parseJson(key(db.readState(s,h,'/projects/P'))),before=db.snapshot(s);run(incoming);const [d,b]=await make({entry:null,settings:{other:true},library:{},projects:{P:require('./connection-limits-project.json')}}),stage=await db.preparePatch(d,b,[{op:'add',path:'/projects/P2',value:incoming}],{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('S4D-08 transfer and transactional route edit',()=>{const x=db.readState(reopened,head,'/projects/P2');assert.deepEqual(x,p);assert.deepEqual(run(x),r);assert.deepEqual(db.snapshot(s),before);assert.deepEqual(db.readState(reopened,head,'/projects/P'),require('./connection-limits-project.json'))});
 const oldSnapshot=db.snapshot(reopened);const edit=await db.preparePatch(reopened,head,[{op:'replace',path:'/projects/P2/physical/internalRoutes/~1internalCable~1X~1H~1C/pointsMm',value:[[20,20,20],[320,40,20]]}],{timestamp:'2026-01-02T00:00:00.000Z'}),edited=db.commit(reopened,edit.stage);assert.equal((await db.openDatabase(reopened,edited)).status,'complete');const historical=db.adoptStore(oldSnapshot);assert.equal((await db.openDatabase(historical,head)).status,'complete');
 test('S4D-09 committed geometry only',()=>{const x=db.readState(reopened,edited,'/projects/P2'),v=run(x);assert.deepEqual(v.base,r.base);assert.notDeepEqual(v.geometry.routes[route(X)],g.routes[route(X)]);const a=clone(x);a.physical.internalRoutes['/internalCable/X/H/C'].pointsMm=p.physical.internalRoutes['/internalCable/X/H/C'].pointsMm;assert.deepEqual(a,p);assert.deepEqual(db.readState(historical,head,'/projects/P2'),p)});
 console.log('S4-D finite box oracle '+cases+'/648 PASS');assert.equal(n,9);console.log('S4-D 9/9 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
