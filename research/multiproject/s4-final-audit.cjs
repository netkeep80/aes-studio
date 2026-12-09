'use strict';
// Closure of F01–F05 and positive /5 control. Historical reproducer is pinned to R1.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {geometry}=require('./spatial-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,mut=fn=>{const p=clone(F);fn(p);return p},choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]),run=p=>geometry(p,'M2',choices),bad=(fn,re)=>assert.throws(fn,re);
const wire=key(['internal','X','H','L','W']),yw=key(['internal','Y','H','L','W']),term=key(['X','H','L','K','n']),cx=key(['internalCable','X','H','C']),cy=key(['internalCable','Y','H','C']),core=key(['internalCableCore','X','H','C','p']),edge=key(['internalCore','X','H','C','p']),out=key(['X','H','out']);
const physical=r=>r.base.base,net=r=>physical(r).network,cable=(r,k)=>physical(r).internalCables[k],w=(r,k=wire)=>physical(r).internalWires[k],route=(r,k)=>r.geometry.routes[k];
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
(async()=>{
 const p=db.parseJson(key(F)),r=run(p);
 test('F01 common owner-relative access',()=>{
  assert.equal(w(r).access,'PASS');assert.equal(w(r,yw).access,'PASS');assert.deepEqual(w(r).endpoints[0].boundaries,[{owner:['X','H','L','K'],verdict:'PASS'}]);
  const a=run(mut(x=>x.moduleTypes.Pin.mountAccess={}));assert.equal(w(a).access,'FAIL');assert.equal(cable(a,cx).cores.n.access,'FAIL');assert.equal(route(a,wire).endpoints,'PASS');assert.equal(a.base.attachments[term].count,'FAIL');assert.deepEqual(net(a),net(r));
  const b=run(mut(x=>x.moduleTypes.Pin.mountAccess=null));assert.equal(w(b).access,'UNKNOWN');assert.deepEqual(net(b),net(r));
  const c=run(mut(x=>{x.moduleTypes.Rack.mountAccess={};x.moduleTypes.Harness.mountAccess={};x.moduleTypes.PinBox.mountAccess={}}));assert.equal(w(c).access,'PASS');assert.equal(cable(c,cx).cores.n.access,'FAIL');
  const d=run(mut(x=>{x.moduleTypes.PinNo=clone(x.moduleTypes.Pin);x.moduleTypes.PinNo.mountAccess={};x.moduleTypes.PinBoxNo=clone(x.moduleTypes.PinBox);x.moduleTypes.PinBoxNo.parts.K.type='PinNo';x.moduleTypes.HarnessNo=clone(x.moduleTypes.Harness);x.moduleTypes.HarnessNo.parts.L.type='PinBoxNo';x.moduleTypes.RackNo=clone(x.moduleTypes.Rack);x.moduleTypes.RackNo.parts.H.type='HarnessNo';x.nodes.X.type='RackNo'}));assert.equal(w(d).access,'FAIL');assert.equal(w(d,yw).access,'PASS');assert.deepEqual(net(d),net(r))
 });
 test('F02 own terminal internal side and no duplicate edge',()=>{
  const x=mut(x=>{x.moduleTypes.Harness.internalCables.C.assignments.p.ends[0]=['out'];for(const k of ['X','Y']){x.connections[k+'p'].ends[0]=[k,'H','out'];for(const s of Object.values(x.scenarios)){const old='/'+k+'/H/L/K/p';s.injectionsMa['/'+k+'/H/out']=s.injectionsMa[old];delete s.injectionsMa[old]}}});
  const a=run(x);assert.equal(cable(a,cx).cores.p.access,'PASS');assert.deepEqual(cable(a,cx).cores.p.endpoints[0].boundaries,[{owner:['X','H'],side:'internal',verdict:'PASS'}]);
  assert.equal(a.base.attachments[out].minEnds,1);assert.equal(a.base.attachments[out].maxEnds,1);assert.deepEqual(a.base.attachments[out].known,[JSON.parse(edge)]);
  assert.deepEqual(net(a).relations.Xp.commonRelations,[JSON.parse(edge)]);assert.equal(net(a).checks[core].current.valueMa,'32000');assert.equal(net(a).checks[core].current.verdict,'FAIL');assert.equal(net(a).balance,'PASS');
  x.moduleTypes.Harness.innerMountAccess={};x.moduleTypes.Harness.mountAccess={'/out':true};const b=run(x);assert.equal(cable(b,cx).cores.p.access,'FAIL');assert.deepEqual(net(b),net(a));
  x.moduleTypes.Harness.innerMountAccess=null;const c=run(x);assert.equal(cable(c,cx).cores.p.access,'UNKNOWN');
  x.moduleTypes.Harness.internalCables.C.assignments.s={ends:[['L','K','p'],null]};const d=run(x);assert.equal(d.base.attachments[out].maxEnds,2);assert.equal(d.base.attachments[out].count,'UNKNOWN');
  bad(()=>run(mut(x=>x.moduleTypes.Harness.innerMountAccess={missing:true})),/REFERENCE/);
  bad(()=>run(mut(x=>x.moduleTypes.Harness.innerMountAccess=['out'])),/INNER_ACCESS/);
  bad(()=>run(mut(x=>{x.moduleTypes.Unused=clone(x.moduleTypes.Harness);x.moduleTypes.Unused.innerMountAccess={missing:true}})),/REFERENCE/)
 });
 test('F03 internal observation orthogonality and presence',()=>{
  assert.equal(w(r).observed,'PASS');assert.equal(w(r,yw).observed,'UNKNOWN');assert.equal(cable(r,cx).cores.p.observed,'PASS');assert.equal(cable(r,cy).cores.p.observed,'FAIL');assert.equal(cable(r,cy).cores.p.observedPresence,false);
  assert.equal(cable(r,cx).cores.s.assignment,'FREE');assert.equal(cable(r,cx).cores.s.observed,'NOT_APPLICABLE');assert.equal(cable(r,cx).cores.s.observedPresence,true);assert.equal(cable(r,cy).cores.s.observedPresence,null);
  assert.equal(physical(r).external['/external/W'].observed,'PASS');
  const a=run(mut(x=>x.physical.internalObservations['/internal/X/H/L/W'].ends[0]=['X','H','R','K','n']));assert.equal(w(a).observed,'FAIL');assert.deepEqual(net(a),net(r));
  const b=run(mut(x=>x.physical.internalObservations['/internal/X/H/L/W'].ends[0]=null));assert.equal(w(b).observed,'UNKNOWN');
  const c=run(mut(x=>x.physical.internalObservations['/internal/X/H/L/W'].source=null));assert.equal(w(c).observed,'UNKNOWN');assert.equal(w(c).observedPresence,null);
  const d=run(mut(x=>x.physical.internalObservations['/internal/X/H/L/W']={source:'SYN',present:false}));assert.equal(w(d).observed,'FAIL');assert.equal(w(d,yw).observed,'UNKNOWN');assert.deepEqual(net(d),net(r));
  const e=run(mut(x=>delete x.moduleTypes.Harness.internalCables.C.assignments.p));assert.equal(cable(e,cx).cores.p.assignment,'FREE');assert.equal(cable(e,cx).cores.p.observed,'NOT_APPLICABLE');assert.equal(cable(e,cy).cores.p.observed,'FAIL');
  assert.deepEqual(run(mut(x=>x.physical.internalObservations['/internal/X/H/L/W'].ends.reverse())),r);
  for(const fn of [x=>x.physical.internalObservations.copy=clone(x.physical.internalObservations['/internal/X/H/L/W']),x=>x.physical.internalObservations['/internal/X/H/L/missing']=clone(x.physical.internalObservations['/internal/X/H/L/W']),x=>x.physical.internalObservations['/external/W']=clone(x.physical.internalObservations['/internal/X/H/L/W']),x=>x.physical.internalObservations['/internal/X/H/L/W'].target=['internal','X','H','L','W'],x=>x.physical.internalObservations['/internal/X/H/L/W'].source='missing',x=>x.physical.internalObservations['/internal/X/H/L/W'].present=false,x=>x.physical.internalObservations['/internal/X/H/L/W'].ends[0]=['X','missing']])bad(()=>run(mut(fn)),/IDENTITY_ADDRESS|OBSERVATION_TARGET|REFERENCE|OBSERVED_ENDS|SHAPE/)
 });
 test('F04 common-frame cancellation',()=>{
  const a=run(mut(x=>delete x.physical.places.R.originUm));assert.equal(route(a,wire).endpoints,'PASS');assert.deepEqual(net(a),net(r));
  const b=run(mut(x=>{x.physical.internalRoutes['/internal/X/H/L/W'].pointsMm[0]=[11,11,10];delete x.physical.places.R.originUm}));assert.equal(route(b,wire).endpoints,'FAIL');assert.equal(route(b,wire).bounds,'PASS');assert.equal(net(b).checks[core].current.verdict,'FAIL');
  const c=run(mut(x=>delete x.physical.placements['/X/H/L/K'].originUm));assert.equal(route(c,wire).endpoints,'UNKNOWN');
  const d=run(mut(x=>{delete x.physical.placements['/X'].originUm;delete x.physical.placements['/X/H'].originUm;delete x.physical.placements['/X/H/L'].originUm}));assert.equal(route(d,wire).endpoints,'PASS');
  const e=run(mut(x=>{x.conductors.Anchor={type:'Cu4',ends:[['X','H','L','K','p'],['X','H','L','J','p']]};x.physical.places.Other={kind:'building'};x.physical.conductorRoutes={Anchor:{frame:'Other',pointsMm:[[1530,1530,30],[1560,1530,30]]}};delete x.physical.places.R.originUm}));assert.equal(route(e,key(['external','Anchor'])).endpoints,'FAIL');
  const f=run(mut(x=>{delete x.physical.places.R.originUm;x.conductors.Anchor={type:'Cu4',ends:[['X','H','L','K','p'],['X','H','L','J','p']]};x.physical.conductorRoutes={Anchor:{frame:'R',pointsMm:[[1030,1030,30],[1060,1030,30]]}}}));assert.equal(route(f,key(['external','Anchor'])).endpoints,'PASS')
 });
 test('F05 occurrence lengths independent of routes',()=>{
  assert.equal(cable(r,cx).lengthM,0.8);assert.equal(cable(r,cy).lengthM,null);assert.equal(route(r,cx).declaredLengthM,0.8);assert.equal(route(r,cy).declaredLengthM,null);assert.equal(w(r).lengthM,0.045);assert.equal(w(r,yw).lengthM,0.055);assert.equal(route(r,wire).declaredLengthM,0.045);assert.equal(route(r,yw),undefined);
  const a=run(mut(x=>{x.physical.internalLengths['/internalCable/X/H/C'].lengthM=0.9;x.physical.internalRoutes['/internalCable/X/H/C'].pointsMm=[[20,20,20],[320,120,20]]}));assert.equal(cable(a,cx).lengthM,0.9);assert.equal(cable(a,cy).lengthM,null);assert.equal(route(a,cx).declaredLengthM,0.9);assert.deepEqual(net(a),net(r));
  const b=run(mut(x=>{delete x.physical.internalLengths['/internalCable/Y/H/C'];delete x.physical.internalLengths['/internal/Y/H/L/W'];x.moduleTypes.Harness.internalCables.C.lengthM=0.7}));assert.equal(cable(b,cx).lengthM,0.8);assert.equal(cable(b,cy).lengthM,0.7);assert.equal(w(b,yw).lengthM,null);
  for(const fn of [x=>x.physical.internalLengths.copy=clone(x.physical.internalLengths['/internalCable/X/H/C']),x=>x.physical.internalLengths['/internalCore/X/H/C/p']=clone(x.physical.internalLengths['/internalCable/X/H/C']),x=>x.physical.internalLengths['/internalCable/X/H/missing']=clone(x.physical.internalLengths['/internalCable/X/H/C']),x=>x.physical.internalLengths['/internalCable/X/H/C'].target=['internalCable','X','H','C'],x=>x.physical.internalLengths['/internalCable/X/H/C'].lengthM=-1,x=>x.physical.internalRoutes['/internalCable/X/H/C'].lengthM=0.8])bad(()=>run(mut(fn)),/IDENTITY_ADDRESS|LENGTH_TARGET|CABLE_LENGTH|SHAPE/)
 });
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P:p}}),incoming=db.parseJson(key(db.readState(s,h,'/projects/P'))),before=db.snapshot(s);const [d,b]=await make({entry:null,settings:{other:true},library:{},projects:{P:require('./connection-limits-project.json')}}),stage=await db.preparePatch(d,b,[{op:'add',path:'/projects/P2',value:incoming}],{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('F06 whole project portability and permutation',()=>{
  assert.deepEqual(run(db.readState(reopened,head,'/projects/P2')),r);assert.deepEqual(db.snapshot(s),before);assert.deepEqual(db.readState(reopened,head,'/projects/P'),require('./connection-limits-project.json'));assert.equal(net(r).checks[core].current.verdict,'FAIL');
  const rev=o=>Array.isArray(o)?o.map(rev):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,rev(v)])):o;const original=key(p);assert.deepEqual(run(rev(p)),r);assert.equal(key(p),original)
 });
 test('F07 detached invalid target rejection before patch',()=>{
  const badProject=mut(x=>x.physical.internalLengths['/internalCable/X/H/no']=clone(x.physical.internalLengths['/internalCable/X/H/C']));const snap=db.snapshot(reopened);bad(()=>run(badProject),/LENGTH_TARGET/);assert.deepEqual(db.snapshot(reopened),snap);assert.deepEqual(db.readState(reopened,head,'/projects/P2'),p)
 });
 test('F08 shared rail frame without absolute position',()=>{
  const x=mut(x=>{
   x.moduleTypes.Cross.terminals.a.pointUm=[0,0,0];
   x.moduleTypes.ZRail={ports:{},terminals:{},parts:{L:{type:'Cross'},R:{type:'Cross'}},wires:{W:{type:'Cu4',ends:[['L','a'],['R','a']]}},widthUm:35000};
   x.nodes.Z={type:'ZRail'};x.physical.rails.R2={place:'DB',lengthUm:105000,originUm:null};
   for(const [id,startUm] of [['/Z',0],['/Z/L',35000],['/Z/R',70000]])x.physical.placements[id]={rail:'R2',startUm};
   x.physical.internalRoutes['/internal/Z/W']={pointsMm:[[35,0,0],[70,0,0]]};
  }),id=key(['internal','Z','W']);
  const a=run(x);assert.equal(a.geometry.nodes[key(['Z','L'])].worldUm,null);assert.equal(route(a,id).endpoints,'PASS');
  x.physical.internalRoutes['/internal/Z/W'].pointsMm[0]=[34,0,0];assert.equal(route(run(x),id).endpoints,'FAIL');
  x.physical.rails.R3={place:'DB',lengthUm:105000,originUm:null};x.physical.placements['/Z/L'].rail='R3';assert.equal(route(run(x),id).endpoints,'UNKNOWN')
 });
 const combined=mut(x=>{
  x.moduleTypes.Harness.internalCables.C.assignments.p.ends[0]=['out'];
  for(const k of ['X','Y']){x.connections[k+'p'].ends[0]=[k,'H','out'];for(const s of Object.values(x.scenarios)){const old='/'+k+'/H/L/K/p';s.injectionsMa['/'+k+'/H/out']=s.injectionsMa[old];delete s.injectionsMa[old]}}
  delete x.physical.places.R.originUm;x.physical.internalRoutes['/internal/X/H/L/W'].pointsMm[0]=[11,11,10];
 });
 const expected=run(combined),old=db.snapshot(reopened);
 const edit=await db.preparePatch(reopened,head,[{op:'replace',path:'/projects/P2',value:combined}],{timestamp:'2026-01-02T00:00:00.000Z'}),edited=db.commit(reopened,edit.stage);assert.equal((await db.openDatabase(reopened,edited)).status,'complete');
 const history=db.adoptStore(old);assert.equal((await db.openDatabase(history,head)).status,'complete');
 test('F09 combined committed owner terminal and local evidence',()=>{
  const actual=run(db.readState(reopened,edited,'/projects/P2'));assert.deepEqual(actual,expected);
  assert.equal(cable(actual,cx).cores.p.access,'PASS');assert.equal(cable(actual,cx).cores.p.observed,'FAIL');assert.equal(cable(actual,cx).lengthM,0.8);assert.equal(cable(actual,cy).lengthM,null);
  assert.equal(route(actual,wire).endpoints,'FAIL');assert.equal(net(actual).checks[core].current.valueMa,'32000');assert.equal(net(actual).checks[core].current.verdict,'FAIL');
  assert.deepEqual(db.readState(history,head,'/projects/P2'),p);assert.deepEqual(db.readState(reopened,edited,'/projects/P'),require('./connection-limits-project.json'));assert.deepEqual(db.snapshot(s),before)
 });
 assert.equal(n,9);console.log('S4-FINAL closure 9/9 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
