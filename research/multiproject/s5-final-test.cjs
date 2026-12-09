'use strict';
const {addressKey,pairKey}=require('./identity.cjs');
// Closure witness: one revision, existing functions, independent hand-computed oracles.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {clone}=require('./hybrid-witness.cjs'),{assessProject}=require('./physical-rating-witness.cjs'),{evaluatePath}=require('./physical-sizing-witness.cjs');
const {evaluateFaultCases,evaluateProtectionCases,evaluateJointAlternatives}=require('./group-protection-witness.cjs'),{replace}=require('./alternative-sizing-witness.cjs');
const {calculateProtection}=require('../../designer/studio5-gate.cjs');
const {parameterClaimKey,parameterClaimDigest}=require('./characteristic-evidence.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,eq=assert.deepEqual,r=(n,d=1)=>({n:String(n),d:String(d)}),i=(min,max=min)=>({min,max}),v=(a,b=0)=>[i(a),i(b)],mut=(p,fn)=>{const q=clone(p);fn(q);return q};
const profile='dc-test',basis='DC_ABS';
function decorate(p){
 p.format='AES/research-s5-c1b';
 const rows=v=>{for(const x of Object.values(v.limits||{}))x.basis=p.profiles[x.profile].currentKind==='DC'?'DC_ABS':'AC_RMS'};
 for(const t of Object.values(p.moduleTypes)){
  for(const g of ['terminals','fixed','bindings','insulation'])for(const x of Object.values(t[g]||{}))rows(x);
  for(const x of Object.values(t.behavior?.contacts||{}))rows(x)
 }
 for(const g of ['conductorTypes','cableTypes'])for(const x of Object.values(p[g]))rows(x);
 for(const s of Object.values(p.scenarios)){
  const basis=p.profiles[s.profile].currentKind==='DC'?'DC_ABS':'AC_RMS';
  for(const x of Object.values(s.conductorVoltages||{}))x.basis=basis;
  for(const g of ['cableVoltages','internalCableVoltages'])for(const c of Object.values(s[g]||{}))for(const q of ['toEarth','betweenCores'])for(const x of Object.values(c[q]||{}))x.basis=basis
 }return p
}
const limit=(max,quantity='current')=>({quantity,unit:quantity==='current'?'A':'V',max,profile,source:'SYN',when:{},basis});
function fixture(){
 const p={format:'AES/research-s5-c1b',name:'Сквозной синтетический профиль',sources:clone(F.sources),profiles:clone(F.profiles),
 moduleTypes:{T:{ports:{},terminals:{p:{},n:{}}},Relay:clone(F.moduleTypes.Relay)},conductorTypes:{Cu4:clone(F.conductorTypes.Cu4)},cableTypes:{},nodes:{S:{type:'T'},R:{type:'Relay'},L:{type:'T'}},connections:{},separate:{},cables:{},conductors:{},physical:{places:{B:clone(F.physical.places.B)},rails:{},placements:{},cableRoutes:{}},scenarios:{},initial:{R:{state:{q:'closed',x:{}}}}};
 const t=p.moduleTypes.Relay;t.terminals.c={};t.terminals.d={};t.ports.left2={c:true};t.ports.right2={d:true};t.mountAccess['/c']=true;t.mountAccess['/d']=true;
 t.behavior.contacts.K2=clone(t.behavior.contacts.K);t.behavior.contacts.K2.ends=['c','d'];t.behavior.modes.closed.closedContacts.K2=true;
 for(const [id,a,b] of [['S',['S','p'],['R','a']],['L',['R','b'],['L','p']],['SN',['S','n'],['R','c']],['LN',['R','d'],['L','n']]])p.conductors[id]={type:'Cu4',ends:[a,b],lengthM:1};
 p.scenarios.D={profile,topologyComplete:true,injectionsComplete:true,injectionsMa:Object.fromEntries([['S','p',6000],['S','n',-6000],['L','p',-6000],['L','n',6000]].map(([n,k,value])=>[addressKey([n,k]),value])),voltages:{[pairKey(["S","p"],["S","n"])]:-48,[pairKey(["L","p"],["L","n"])]:-44.25},conductorVoltages:Object.fromEntries(Object.keys(p.conductors).map(id=>['/external/'+id,{kind:'exact',maxAbsV:48,basis}]))};
 decorate(p);
 for(const [type,section,max] of [['Cu2',2.5,8],['Cu6',6,60]]){const z=clone(p.conductorTypes.Cu4);z.sectionMm2=section;z.limits.L1.max=max;p.conductorTypes[type]=z}
 for(const t of Object.values(p.moduleTypes))for(const x of Object.values(t.terminals)){x.limits={I:limit(100)};x.attachment={source:'SYN',maxEnds:1,sectionMm2:[2.5,6],materials:{Cu:true}}}
 p.moduleTypes.New=clone(t);
 return p
}
const p=fixture(),a=['contact','R','K'],b=['contact','R','K2'],source=[['S','p'],['S','n']],receiving=[['L','p'],['L','n']];
const request={source,receiving,paths:{A:[['external','S'],a,['external','L']],N:[['external','SN'],b,['external','LN']]},group:{poles:[{contact:a,downstream:['R','b']},{contact:b,downstream:['R','d']}],sources:source,sourcesComplete:true,openMode:'open'},fault:{source:'SYN',complete:true,openCircuitV:v(48),sourceOhm:v(r(1,10)),faultOhm:v(0)}};
const pathReq=(req=request,budgetV=4)=>({source:req.source,receiving:req.receiving,outgoing:req.paths.A,returning:req.paths.N,budgetV,budgetKind:'phasor'});
const imp={},norm={};
function row(definition,kind,z,nz){const k=addressKey(definition);imp[k]={kind,value:v(z),when:{},source:'SYN'};norm[k]={...imp[k],value:[nz,0]}}
for(const type of Object.keys(p.conductorTypes))row(['conductorTypes',type],'perM',type==='Cu6'?r(1,20):r(1,10),r(1,8));
for(const type of ['Relay','New'])for(const k of ['K','K2'])row(['moduleTypes',type,'behavior','contacts',k],'lumped',type==='New'?r(3,20):r(1,20),r(1,16));
const model={profile,impedances:imp},normal={model:{profile,impedances:norm},budgetsV:{A:4},tripFactor:r(29,20)};
const guarantee={breakingCapacityA:500,maxVoltageV:250,bandA:i(10,500),maxClearS:r(1,10),energyUpperA2s:10000,when:{}};
const protection={profile,devices:Object.fromEntries(['Relay','New'].map(type=>[type,{source:'SYN',nominalA:10,conventionalTripA:14,cases:{AN:clone(guarantee)}}])),thermal:Object.fromEntries(Object.keys(p.conductorTypes).map(type=>{const definition=['conductorTypes',type];return [addressKey(definition),{source:'SYN',k:100,maxDurationS:5,when:{}}]})),conditions:{AN:{requiredClearS:r(1,5),recoveryVoltageV:i(48,60)}}};
const candidate=(type,wire)=>({type,wires:Object.fromEntries(Object.keys(p.conductors).map(id=>[id,wire]))});
const candidates={small:candidate('Relay','Cu2'),medium:candidate('Relay','Cu4'),large:candidate('New','Cu6')};
const fault=(q=p,req=request,m=model,claims=new Map())=>evaluateFaultCases(q,'D',req,m,new Map(),claims).worlds[0].cases.AN;
function census(q,scenario='D',choices=new Map(),claims=new Map()){
 const ws=[];assessProject(q,scenario,choices,claims,({inventory,index,result,ctx})=>{
  const physical=[...Object.values(inventory.wires),...Object.values(inventory.cables).flatMap(c=>Object.values(c.cores))];
  for(const x of physical){
   const k=key(x.address),check=result.checks[k];assert.ok(check,k);
   eq(check.definition,['conductorTypes',x.type]);eq(index.resolve(x.address).definition,check.definition);
   eq(index.resolve(x.address).relation,x.ends===null?null:x.address);assert(!Object.hasOwn(x,'relation'))
  }
  ws.push({inventory,result})
 });assert.ok(ws.length);return ws
}
const current=(w,address)=>w.result.checks[key(address)].quantities.current;
const one=(q=p,req=request,m=normal.model,claims=new Map())=>evaluatePath(q,'D',pathReq(req),m,new Map(),claims).worlds[0];
const joint=(q=p,cs=candidates,claims=new Map(),fm=model,n=normal,g=protection)=>evaluateJointAlternatives(q,'D',request,fm,g,n,cs,new Map(),claims);
let count=0;function test(id,fn){fn();count++;console.log(id+' PASS')}
(async()=>{
 const baseline=census(p)[0],initial=key(p);
 test('S5FINAL-01 inventory and electrical occurrences on one carrier',()=>{
  eq(baseline.inventory.totals.nodes,{count:3,roots:3,assemblies:0,leaves:3});
  eq(baseline.inventory.totals.wires.totalLengthM,r(4));eq(baseline.inventory.totals.wires.count,4);
  for(const x of Object.values(baseline.inventory.wires)){eq(current(baseline,x.address).evidence.square,r(36));eq(x.lengthM,1)}
  const w=one();eq(w.drop.differenceV,[r(15,4),r(0)]);eq(w.drop.receivingV,[r(177,4),r(0)]);eq(w.checks.agreement,'PASS');
  eq(fault().prospectiveFault.minSquare,r(6400));eq(fault().prospectiveFault.maxSquare,r(6400));eq(key(p),initial)
 });
 test('S5FINAL-02 nested inventory and distinct cable/core rating subjects',()=>{
  const q=decorate(clone(F)),choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]),w=census(q,'M2',choices)[0],inv=w.inventory;
  eq(inv.totals.nodes.count,28);eq(inv.totals.cables.count,5);eq(inv.totals.cores.count,12);eq(inv.totals.wires.count,5);
  eq(inv.cables[key(['cable','C0'])].cores.p.address,['core','C0','p']);assert.equal(inv.wires[key(['external','WP0'])],undefined);
  eq(current(w,['core','C0','p']).evidence.square,r(1024));eq(current(w,['core','C0','p']).verdict,'PASS');eq(current(w,['cableCore','C0','p']).verdict,'FAIL');
  eq(current(w,['internalCore','X','H','C','p']).evidence.square,r(1024));eq(current(w,['internalCableCore','X','H','C','p']).verdict,'FAIL');
  eq(current(w,['internalCore','X','H','C','s']).evidence.square,null);eq(inv.cables[key(['internalCable','X','H','C'])].cores.s.assignment,'FREE')
 });
 const cable=mut(p,q=>{
  q.cableTypes.C={cores:{p:{type:'Cu4'},n:{type:'Cu4'}},limits:{}};q.cables.C={type:'C',lengthM:1,assignments:{}};
  for(const [id,k] of [['S','p'],['SN','n']]){q.cables.C.assignments[k]={ends:q.conductors[id].ends};delete q.conductors[id];delete q.scenarios.D.conductorVoltages['/external/'+id]}
  q.physical.cableRoutes.C={frame:'B',pointsMm:[[0,0,0],[1000,0,0]]}
 });
 const cq=mut(request,q=>{q.paths.A[0]=['core','C','p'];q.paths.N[0]=['core','C','n']});
 test('S5FINAL-03 one cable length two electrical contributions',()=>{
  const w=census(cable)[0],x=w.inventory;eq(x.totals.cables.totalLengthM,r(1));eq(x.totals.wires.totalLengthM,r(2));eq(x.totals.cores,{count:2,assigned:2,incomplete:0,free:0});
  eq(one(cable,cq).drop.differenceV,[r(15,4),r(0)]);eq(fault(cable,cq).prospectiveFault.minSquare,r(6400));
  const path=one(cable,cq).paths;eq(path.outgoing[0].relation,['core','C','p']);eq(path.returning[0].relation,['core','C','n']);eq(path.outgoing[0].lengthM,1);eq(path.returning[0].lengthM,1);
  const geom=mut(cable,q=>q.physical.cableRoutes.C.pointsMm=[[0,0,0],[7000,0,0]]);
  eq(census(geom)[0].inventory,x);eq(one(geom,cq),one(cable,cq));eq(fault(geom,cq),fault(cable,cq))
 });
 test('S5FINAL-04 declared length and unknown evidence independent of current',()=>{
  const long=mut(cable,q=>q.cables.C.lengthM=2),w=census(long)[0];eq(w.inventory.totals.cables.totalLengthM,r(2));eq(current(w,['core','C','p']).evidence.square,r(36));
  eq(one(long,cq).drop.differenceV,[r(21,4),r(0)]);eq(one(long,cq).checks.agreement,'FAIL');eq(fault(long,cq).prospectiveFault.minSquare,r(3600));
  const missing=mut(cable,q=>{q.cables.C.lengthM=null;q.moduleTypes.Relay.behavior.contacts.K.limits.L1.max=5});
  const u=census(missing)[0];eq(u.inventory.totals.cables.totalLengthM,null);eq(current(u,['contact','R','K']).verdict,'FAIL');eq(u.result.verdict,'FAIL');
  eq(one(missing,cq).drop.differenceV,[null,r(0)]);eq(fault(missing,cq).prospectiveFault.maxSquare,null)
 });
 test('S5FINAL-05 detached alternative and independent expectation',()=>{
  const z=joint(),x=replace(p,{wires:candidates.large.wires,cables:{}}).project;x.nodes.R.type='New';
  const w=census(x)[0];eq(w.inventory.totals.wires,baseline.inventory.totals.wires);eq(w.inventory.byType.wires.Cu6.count,4);eq(w.inventory.nodes[key(['R'])].type,'New');
  eq(z.alternatives.small.conditionalVerdict,'FAIL');eq(z.alternatives.medium.conditionalVerdict,'PASS');eq(z.alternatives.large.conditionalVerdict,'PASS');eq(z.conditionalSelection.selected,'medium');
  eq(fault(x).prospectiveFault.minSquare,r(6400)); // 4*0.05+2*0.15+0.1=0.6
  eq(z.alternatives.large.worlds[0].normalPaths.A.drop.differenceV,[r(15,4),r(0)]);
  eq(z.selected,null);eq(z.applied,false);eq(key(p),initial)
 });
 const wireDef=['conductorTypes','Cu4'],wireKey=addressKey(wireDef),docP=mut(p,q=>q.sources.DOC={kind:'document',reference:'Искусственное свидетельство для теста',revision:'R1',locator:'1',sha256:'2'.repeat(64)}),
 dm=mut(model,q=>q.impedances[wireKey].source='DOC'),dn=mut(normal,q=>q.model.impedances[wireKey].source='DOC');
 const claims=new Map([['impedance-point',dn.model.impedances[wireKey]],['impedance-range',dm.impedances[wireKey]]].map(([kind,row])=>[parameterClaimKey(kind,profile,wireDef),parameterClaimDigest(docP,kind,profile,wireDef,row)]));
 const store=db.newStore(),gen=await db.genesis(store,{entry:null,settings:{},library:{},projects:{P:docP,Q:mut(p,q=>q.conductors.S.lengthM=8)}},{publish:true});db.commit(store,gen.stage);
 const old=db.snapshot(store),stage=await db.preparePatch(store,gen.head,[{op:'replace',path:'/projects/P/conductors/L/lengthM',value:7}],{timestamp:'2026-01-03T00:00:00.000Z'}),head=db.commit(store,stage.stage);
 const reopened=db.adoptStore(db.snapshot(store)),historical=db.adoptStore(db.snapshot(store));assert.equal((await db.openDatabase(reopened,head)).status,'complete');assert.equal((await db.openDatabase(historical,gen.head)).status,'complete');
 test('S5FINAL-06 historical revision isolation and derived recomputation',()=>{
  const before=db.snapshot(reopened),oldP=db.readState(historical,gen.head,'/projects/P'),newP=db.readState(reopened,head,'/projects/P'),peer=db.readState(reopened,head,'/projects/Q');
  eq(census(oldP)[0].inventory.totals.wires.totalLengthM,r(4));eq(census(newP)[0].inventory.totals.wires.totalLengthM,r(10));eq(census(peer)[0].inventory.totals.wires.totalLengthM,r(11));
  eq(fault(oldP,request,dm,claims).prospectiveFault.minSquare,r(6400));eq(fault(newP,request,dm,claims).prospectiveFault.minSquare,r(1600));
  eq(one(newP,request,dn.model,claims).drop.differenceV,[r(33,4),r(0)]);eq(one(newP,request,dn.model,claims).checks.agreement,'FAIL');
  eq(db.readState(historical,gen.head,'/projects/Q'),peer);eq(db.snapshot(reopened),before)
 });
 const exported=db.parseJson(key({projects:{P:db.readState(historical,gen.head,'/projects/P')}}));
 const other=db.newStore(),g=await db.genesis(other,{entry:null,settings:{independent:true},library:{},projects:{X:exported.projects.P}},{publish:true});db.commit(other,g.stage);
 const imported=db.adoptStore(db.snapshot(other));assert.equal((await db.openDatabase(imported,g.head)).status,'complete');
 test('S5FINAL-07 independent carrier does not create admission authority',()=>{
  const q=db.readState(imported,g.head,'/projects/X');
  eq(census(q),census(docP));eq(fault(q,request,dm).prospectiveFault.maxSquare,null);eq(one(q,request,dn.model).paths.outgoing[0].impedanceSourceStatus,'UNVERIFIED');
  eq(fault(q,request,dm,claims).prospectiveFault.minSquare,r(6400));eq(one(q,request,dn.model,claims).checks.agreement,'PASS');
  const z=mut(q,x=>x.moduleTypes.Relay.behavior.contacts.K.limits.L1.max=5);eq(census(z)[0].result.verdict,'FAIL');eq(joint(q,{medium:candidates.medium},new Map(),dm,dn).alternatives.medium.conditionalVerdict,'UNKNOWN');
  eq(db.snapshot(store),db.snapshot(reopened));assert.notDeepEqual(old,db.snapshot(store))
 });
 test('UI-R2 shared S5 fault, protection and joint calculation entry',()=>{
  const snap=key(p);
  eq(calculateProtection(p,'D',{},null,request,model),evaluateFaultCases(p,'D',request,model));
  eq(calculateProtection(p,'D',{},null,request,model,protection),evaluateProtectionCases(p,'D',request,model,protection));
  eq(calculateProtection(p,'D',{},null,request,model,protection,{normal,candidates}),evaluateJointAlternatives(p,'D',request,model,protection,normal,candidates));
  eq(key(p),snap)
 });
 assert.equal(count,8);console.log('S5-FINAL closure 8/8 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
