'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {inventory}=require('./inventory-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,mut=fn=>{const p=clone(F);fn(p);return p},choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]),run=p=>inventory(p,'M2',choices),rat=(n,d=1)=>({n:String(n),d:String(d)}),c=(r,...a)=>r.cables[key(a)],w=(r,...a)=>r.wires[key(a)];
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
(async()=>{
 const p=db.parseJson(key(F)),r=run(p);
 test('S5A-01 physical occurrence census',()=>{
  assert.deepEqual(r.totals.cores,{count:12,assigned:10,incomplete:0,free:2});
  assert.equal(r.totals.cables.count,5);assert.equal(r.totals.wires.count,5);
  assert.deepEqual(r.totals.nodes,{count:28,roots:10,assemblies:11,leaves:17});
  assert.equal(r.byType.nodes.Pin.count,8);assert.equal(r.byType.cables.DC2.count,3);assert.equal(r.byType.cables.DC3.count,2);assert.equal(r.byType.wires.Cu4.count,5);
  assert.deepEqual(c(r,'cable','C0').cores.p.address,['core','C0','p']);assert(!Object.hasOwn(c(r,'cable','C0').cores.p,'relation'));assert.equal(c(r,'internalCable','X','H','C').cores.s.assignment,'FREE');
  assert.equal(w(r,'external','WP0'),undefined);assert.equal(r.procurementComplete,false)
 });
 test('S5A-02 exact known sums and unknown completeness',()=>{
  assert.deepEqual(r.totals.cables,{count:5,knownCount:3,unknownCount:2,knownLengthM:rat('111689270758788301','4503599627370496'),totalLengthM:null});
  assert.deepEqual(r.totals.wires,{count:5,knownCount:2,unknownCount:3,knownLengthM:rat('14411518807585587','144115188075855872'),totalLengthM:null});
  assert.deepEqual(r.byType.cables.DC2.knownLengthM,rat(24));assert.equal(r.byType.cables.DC3.unknownCount,1);
  const x=run(mut(x=>{x.cables.C2.lengthM=0;x.physical.internalLengths['/internalCable/Y/H/C'].lengthM=0;x.physical.internalLengths['/internalCable/X/H/C'].lengthM=0.5}));assert.deepEqual(x.totals.cables.totalLengthM,rat(49,2));assert.equal(x.totals.cables.unknownCount,0);
  assert.equal(c(x,'cable','C2').lengthM,0)
 });
 test('S5A-03 assignment does not multiply procurement length',()=>{
  const a=run(mut(x=>x.moduleTypes.Harness.internalCables.C.assignments.s={ends:[['L','K','p'],null]}));assert.deepEqual(a.totals.cores,{count:12,assigned:10,incomplete:2,free:0});assert.deepEqual(a.totals.cables,r.totals.cables);
  const b=run(mut(x=>delete x.cables.C2.assignments.p));assert.equal(c(b,'cable','C2').cores.p.assignment,'FREE');assert.equal(b.totals.cores.free,3);assert.deepEqual(b.totals.cables,r.totals.cables);
  const d=run(mut(x=>{x.connections.Duplicate=clone(x.connections.E1);x.connections.Unwired={ends:[['Q1','a'],['Q2','a']]}}));assert.deepEqual(d,r)
 });
 test('S5A-04 independent physical length geometry and observations',()=>{
  const x=run(mut(x=>{x.physical.internalRoutes['/internalCable/X/H/C'].pointsMm=[[20,20,20],[320,120,20]];x.physical.cableRoutes.C0.pointsMm=[[0,0,0],[1,0,0]];x.physical.internalObservations['/internal/X/H/L/W']={source:'SYN',present:false}}));assert.deepEqual(x,r);
  const y=run(mut(x=>{delete x.physical.internalLengths['/internalCable/Y/H/C'];x.moduleTypes.Harness.internalCables.C.lengthM=0.5}));assert.equal(c(y,'internalCable','Y','H','C').lengthM,0.5);assert.equal(c(y,'internalCable','X','H','C').lengthM,0.8);
  assert.equal(w(r,'internal','Y','H','L','W').lengthM,0.055);assert.equal(w(r,'internal','Y','H','R','W').lengthM,null)
 });
 test('S5A-05 permutation and mode independence',()=>{
  const rev=o=>Array.isArray(o)?o.map(rev):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,rev(v)])):o;
  const before=key(p);assert.deepEqual(run(rev(p)),r);assert.deepEqual(inventory(p,'M2',new Map([['["A","K"]',['open']],['["B","K"]',['closed']]])),r);assert.equal(key(p),before)
 });
 let cases=0;
 test('S5A-06 independent finite length oracle',()=>{
  const lengths=[null,0,0.25,0.5,1.5],quarters=[null,0,1,2,6];
  for(let i=0;i<5;i++)for(let j=0;j<5;j++){
   const x=run(mut(x=>{x.cables.C0.lengthM=lengths[i];x.cables.C1.lengthM=lengths[j]})),t=x.byType.cables.DC2;
   const q=(quarters[i]??0)+(quarters[j]??0),u=1+Number(i===0)+Number(j===0);
   assert.equal(t.unknownCount,u);assert.equal(t.totalLengthM,null);assert.equal(BigInt(t.knownLengthM.n)*4n,BigInt(q)*BigInt(t.knownLengthM.d));cases++
  }assert.equal(cases,25)
 });
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P:p}}),incoming=db.parseJson(key(db.readState(s,h,'/projects/P'))),before=db.snapshot(s);
 const second=mut(x=>{x.cables.C0.lengthM=3;x.physical.internalLengths['/internalCable/X/H/C'].lengthM=2});
 const [d,b]=await make({entry:null,settings:{other:true},library:{},projects:{P:second}}),stage=await db.preparePatch(d,b,[{op:'add',path:'/projects/P2',value:incoming}],{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('S5A-07 same revision and independent projects',()=>{assert.deepEqual(run(db.readState(reopened,head,'/projects/P2')),r);assert.deepEqual(run(db.readState(reopened,head,'/projects/P')),run(second));assert.notDeepEqual(run(second),r);assert.deepEqual(db.snapshot(s),before)});
 const old=db.snapshot(reopened),edit=await db.preparePatch(reopened,head,[{op:'replace',path:'/projects/P2/cables/C0/lengthM',value:4}],{timestamp:'2026-01-02T00:00:00.000Z'}),newHead=db.commit(reopened,edit.stage);assert.equal((await db.openDatabase(reopened,newHead)).status,'complete');const hist=db.adoptStore(old);assert.equal((await db.openDatabase(hist,head)).status,'complete');
 test('S5A-08 recomputation not a second stored model',()=>{const x=db.readState(reopened,newHead,'/projects/P2'),a=run(x);assert.equal(c(a,'cable','C0').lengthM,4);assert.deepEqual(run(db.readState(hist,head,'/projects/P2')),r);assert.deepEqual(db.readState(reopened,newHead,'/projects/P'),second);assert.deepEqual(x,mut(x=>x.cables.C0.lengthM=4));assert.deepEqual(a.totals.nodes,r.totals.nodes)});
 console.log('S5-A finite length oracle '+cases+'/25 PASS');assert.equal(n,8);console.log('S5-A 8/8 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
