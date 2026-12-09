'use strict';
const {addressKey,pairKey}=require('./identity.cjs');
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {evaluatePath}=require('./physical-sizing-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,r=(n,d=1)=>({n:String(n),d:String(d)}),eq=(a,b)=>assert.deepEqual(a,b),bad=(f,re)=>assert.throws(f,re);
function fixture(){
 const p={format:'AES/research-s5-b2',name:'Синтетический DC/AC1 источник, реле и две нагрузки',sources:clone(F.sources),profiles:{...clone(F.profiles),ac:{currentKind:'AC1',description:'Синусоидальный контроль',source:'synthetic',frequencyHz:50}},
  moduleTypes:{Load:clone(F.moduleTypes.Load),Relay:clone(F.moduleTypes.Relay),Cross:clone(F.moduleTypes.Cross)},conductorTypes:{Cu4:clone(F.conductorTypes.Cu4)},cableTypes:{},nodes:{S:{type:'Load'},R:{type:'Relay'},J:{type:'Cross'},L1:{type:'Load'},L2:{type:'Load'}},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},initial:{R:{state:{q:'closed',x:{}}}}};
 p.moduleTypes.Load.quantities={U:{domain:'real',unit:'V',across:['p','n']},I:{domain:'real',unit:'A',through:'p',positive:'into'}};
 const wire=(id,a,b)=>p.conductors[id]={type:'Cu4',ends:[a,b]};
 wire('S',['S','p'],['R','a']);wire('R',['R','b'],['J','a']);wire('L1',['J','b'],['L1','p']);wire('L2',['J','c'],['L2','p']);wire('N1',['L1','n'],['S','n']);wire('N2',['L2','n'],['S','n']);
 const vals={SP:[['S','p'],[6,-8]],SN:[['S','n'],[-6,8]],L1P:[['L1','p'],[-3,4]],L1N:[['L1','n'],[3,-4]],L2P:[['L2','p'],[-3,4]],L2N:[['L2','n'],[3,-4]]};
 // Voltage is V(first)-V(second); no equality inferred from mere conductivity.
 const voltages=Object.fromEntries(['S','L1','L2'].map(k=>[pairKey([k,'n'],[k,'p']),[-120,0]]));
 p.scenarios.AC={profile:'ac',topologyComplete:true,injectionsComplete:true,injectionsA:Object.fromEntries(Object.values(vals).map(([terminal,value])=>[addressKey(terminal),value])),voltages};
 p.scenarios.DC={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:Object.fromEntries(Object.values(vals).map(([terminal,value])=>[addressKey(terminal),value[0]*1000])),voltages:Object.fromEntries(Object.keys(voltages).map(k=>[k,-48]))};
 return p
}

const shell=()=>({format:'AES/research-s5-b2',name:'Синтетические многополюсники',sources:clone(F.sources),profiles:{...clone(F.profiles),ac:{currentKind:'AC1',description:'AC1',source:'synthetic',frequencyHz:50},three:{currentKind:'AC3',description:'Точный фазный подкласс',source:'synthetic',frequencyHz:50}},
 moduleTypes:{},conductorTypes:{Cu4:clone(F.conductorTypes.Cu4)},cableTypes:{},nodes:{},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},initial:{}});
const T=ts=>({ports:{},terminals:Object.fromEntries(ts.map(k=>[k,{}]))});
const wire=(p,id,a,b)=>p.conductors[id]={type:'Cu4',ends:[a,b]};
const U=(a,b)=>({domain:'real',unit:'V',across:[a,b]}),I=(a,positive='into')=>({domain:'real',unit:'A',through:a,positive});
function three(){
 const p=shell(),ts=['A','B','C','N'];p.moduleTypes.Four={...T(ts),powerBoundaries:{grid:{terminals:Object.fromEntries(ts.map(k=>[k,true])),phaseOrder:['A','B','C']}}};p.nodes={S:{type:'Four'},L:{type:'Four'}};
 const u=[[120,0],[-120,-120],[0,120],[0,0]],i=[[3,-2],[-5,-3],[2,5],[0,0]],inj={},voltages={};
 for(let k=0;k<4;k++){const t=ts[k];wire(p,t,['S',t],['L',t]);inj[addressKey(['S',t])]=i[k];inj[addressKey(['L',t])]=i[k].map(x=>x===0?0:-x);if(k<3)for(const n of ['S','L'])voltages[pairKey([n,t],[n,'N'])]=u[k]}
 p.scenarios.T={profile:'three',topologyComplete:true,injectionsComplete:true,injectionsA:inj,voltages};return p
}

function decorate(p){
 p.format='AES/research-s5-c1b';
 const rows=v=>{for(const x of Object.values(v.limits||{}))x.basis=p.profiles[x.profile].currentKind==='DC'?'DC_ABS':'AC_RMS'};
 for(const t of Object.values(p.moduleTypes)){
  for(const g of ['terminals','fixed','bindings','insulation'])for(const v of Object.values(t[g]||{}))rows(v);
  for(const v of Object.values(t.behavior?.contacts||{}))rows(v)
 }
 for(const g of ['conductorTypes','cableTypes'])for(const v of Object.values(p[g]))rows(v);
 for(const s of Object.values(p.scenarios)){
  const basis=p.profiles[s.profile].currentKind==='DC'?'DC_ABS':'AC_RMS';
  for(const v of Object.values(s.conductorVoltages||{}))v.basis=basis;
  for(const g of ['cableVoltages','internalCableVoltages'])for(const c of Object.values(s[g]||{}))for(const q of ['toEarth','betweenCores'])for(const v of Object.values(c[q]||{}))v.basis=basis
 }return p
}

function simple(){
 const p=shell();p.moduleTypes.T=T(['p','n']);p.nodes={S:{type:'T'},L:{type:'T'}};
 wire(p,'P',['S','p'],['L','p']);wire(p,'N',['S','n'],['L','n']);
 p.conductors.P.lengthM=20;p.conductors.N.lengthM=10;
 p.scenarios.D={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:{'/S/p':10000,'/S/n':-10000,'/L/p':-10000,'/L/n':10000},voltages:{[pairKey(["S","p"],["S","n"])]:-48,[pairKey(["L","p"],["L","n"])]:-45}};
 return decorate(p)
}
const def=['conductorTypes','Cu4'],entry=(kind,value,when={})=>({kind,value,when,source:'SYN'});
const model=(profile,value)=>({profile,impedances:{[addressKey(def)]:entry('perM',value)}});
const request=(S,L,a,b,budgetV,budgetKind='magnitude')=>({source:S,receiving:L,outgoing:a,returning:b,budgetV,budgetKind});
const req=request([['S','p'],['S','n']],[['L','p'],['L','n']],[['external','P']],[['external','N']],3),d= simple(),m=model('dc-test',[r(1,100),0]);
const mut=(p,f)=>{const x=clone(p);f(x);return x};
const one=(p,s,q,m,c=new Map())=>evaluatePath(p,s,q,m,c).worlds[0];
let n=0;function test(id,f){f();n++;console.log(id+' PASS')}
(async()=>{
 test('S5C2B1-01 physical lengths and orientation',()=>{
  const x=one(d,'D',req,m);eq(x.drop.differenceV,[r(3),r(0)]);eq(x.drop.receivingV,[r(45),r(0)]);assert.equal(x.checks.agreement,'PASS');assert.equal(x.checks.path,'PASS');
  assert.equal(x.paths.outgoing[0].lengthM,20);assert.equal(x.paths.returning[0].lengthM,10);eq(x.paths.returning[0].currentA,[r(-10),0]);
  const rev=mut(d,p=>p.conductors.N.ends.reverse());const y=one(rev,'D',req,m);eq(y.drop.differenceV,x.drop.differenceV);assert.equal(y.paths.returning[0].direction,-1)
 });
 test('S5C2B1-02 strict path endpoints and duplicates',()=>{
  bad(()=>one(d,'D',mut(req,q=>q.outgoing=[['external','N']]),m),/DUPLICATE_SEGMENT/);
  bad(()=>one(d,'D',mut(req,q=>q.receiving.reverse()),m),/PATH_ENDPOINT/);
  bad(()=>one(d,'D',mut(req,q=>q.outgoing=[['external','missing']]),m),/REFERENCE/);
  bad(()=>one(d,'D',mut(req,q=>q.source[0]=['S','missing']),m),/PATH_TERMINAL/);
  bad(()=>one(d,'D',req,model('other',[1,0])),/IMPEDANCE_PROFILE/)
 });
 test('S5C2B1-03 independent known voltage contradiction and missing input',()=>{
  const x=one(mut(d,p=>p.scenarios.D.voltages[pairKey(["L","n"],["L","p"])]=-44),'D',req,m);assert.equal(x.checks.agreement,'FAIL');assert.equal(x.verdict,'FAIL');
  const y=one(mut(d,p=>p.conductors.P.lengthM=null),'D',req,m);assert.equal(y.drop.magnitudeBudget,'UNKNOWN');assert.equal(y.checks.agreement,'UNKNOWN');
  const z=one(d,'D',req,{profile:'dc-test',impedances:{}});assert.equal(z.drop.magnitudeBudget,'UNKNOWN');
  const w=one(d,'D',req,mut(m,x=>x.impedances[addressKey(def)].when={ambientC:[0,40]}));assert.equal(w.paths.outgoing[0].impedanceApplicability,null);assert.equal(w.drop.magnitudeBudget,'UNKNOWN')
 });
 test('S5C2B1-04 shared current and lumped internal impedances',()=>{
  const p=decorate(fixture());for(const x of Object.values(p.conductors))x.lengthM=1;
  const q=request([['S','p'],['S','n']],[['L1','p'],['L1','n']],
   [['external','S'],['contact','R','K'],['external','R'],['fixed','J','F0'],['fixed','J','F1'],['external','L1']],[['external','N1']],100);
  const z=model('ac',[1,0]);for(const a of [['moduleTypes','Relay','behavior','contacts','K'],['moduleTypes','Cross','fixed','F0'],['moduleTypes','Cross','fixed','F1']])z.impedances[addressKey(a)]=entry('lumped',[1,0]);
  const x=one(p,'AC',q,z);eq(x.drop.differenceV,[r(33),r(-44)]);eq(x.paths.outgoing[0].currentA,[r(6),r(-8)]);eq(x.paths.outgoing[4].currentA,[r(3),r(-4)]);assert.equal(x.paths.outgoing[1].lengthM,null);
  const open=one(p,'AC',q,z,new Map([[key(['R']),['open']]]));assert.equal(open.checks.path,'FAIL');assert.equal(open.drop,null);
  const missing=mut(z,x=>delete x.impedances[addressKey(['moduleTypes','Relay','behavior','contacts','K'])]);assert.equal(one(p,'AC',q,missing).drop.magnitudeBudget,'UNKNOWN')
 });
 test('S5C2B1-05 cable lengths and exact AC3 phase path',()=>{
  const p=decorate(three());for(const x of Object.values(p.conductors))x.lengthM=1;
  const q=request([['S','A'],['S','N']],[['L','A'],['L','N']],[['external','A']],[['external','N']],10);
  const x=one(p,'T',q,model('three',[2,1]));eq(x.drop.differenceV,[r(8),r(1)]);eq(x.drop.differenceEvidence.square,r(57));assert.equal(x.drop.phasorBudget,'PASS');
  const c=mut(d,p=>{p.cableTypes.C={cores:{p:{type:'Cu4'},n:{type:'Cu4'}},limits:{}};p.cables.C={type:'C',lengthM:20,assignments:{}};for(const [id,core] of [['P','p'],['N','n']]){p.cables.C.assignments[core]={ends:p.conductors[id].ends};delete p.conductors[id]}});
  const cq=mut(req,q=>{q.outgoing=[['core','C','p']];q.returning=[['core','C','n']];q.budgetV=4});const y=one(c,'D',cq,m);
  eq(y.drop.differenceV,[r(4),r(0)]);assert.equal(y.paths.returning[0].lengthM,20);eq(y.paths.outgoing[0].relation,['core','C','p'])
 });
 test('S5C2B1-06 strict impedance hypotheses',()=>{
  bad(()=>one(d,'D',req,model('dc-test',[-1,0])),/NEGATIVE_RESISTANCE/);
  bad(()=>one(d,'D',req,mut(m,x=>x.impedances[addressKey(def)].when={ambientC:[40,0]})),/AMBIENT_RANGE/);
  const p=mut(d,x=>x.sources.D={kind:'document',reference:'Синтетический',revision:'R1',locator:'1',sha256:'1'.repeat(64)});
  bad(()=>one(d,'D',req,mut(m,x=>x.impedances[addressKey(def)].definition=def)),/SHAPE/);
  bad(()=>one(d,'D',req,{profile:'dc-test',impedances:{[key(def)]:entry('perM',[1,0])}}),/IDENTITY_ADDRESS/);
  const unverified=one(p,'D',req,mut(m,x=>x.impedances[addressKey(def)].source='D'));assert.equal(unverified.drop.magnitudeBudget,'UNKNOWN');assert.equal(unverified.paths.outgoing[0].impedanceSourceStatus,'UNVERIFIED')
 });
 const store=db.newStore(),gen=await db.genesis(store,{entry:null,settings:{},library:{},projects:{P:d}},{publish:true});db.commit(store,gen.stage);const reopened=db.adoptStore(db.snapshot(store));assert.equal((await db.openDatabase(reopened,gen.head)).status,'complete');
 test('S5C2B1-07 portable immutable calculation',()=>{
  const p=db.readState(reopened,gen.head,'/projects/P'),before=key(p);eq(one(p,'D',req,m),one(d,'D',req,m));assert.equal(key(p),before);assert.equal(evaluatePath(p,'D',req,m).completeElectricalAssessment,false)
 });
 test('S5C2B1-08 chosen budget metric and conditional status',()=>{
  const p=mut(d,p=>{p.conductors.P.lengthM=1;p.conductors.N.lengthM=1;
   p.scenarios.A={profile:'ac',topologyComplete:true,injectionsComplete:true,
    injectionsA:Object.fromEntries(Object.entries(p.scenarios.D.injectionsMa).map(([k,v])=>[k,[v>0?5:-5,0]])),
    voltages:{[pairKey(["S","n"],["S","p"])]:[-100,0],[pairKey(["L","n"],["L","p"])]:[-100,10]}}});
  const z=model('ac',[0,1]),q=mut(req,q=>q.budgetV=1);
  const x=one(p,'A',q,z);eq(x.drop.differenceV,[r(0),r(10)]);assert.equal(x.checks.agreement,'PASS');
  assert.equal(x.checks.magnitudeBudget,'PASS');assert.equal(x.checks.phasorBudget,'FAIL');assert.equal(x.conditionalVerdict,'PASS');assert.equal(x.verdict,'UNKNOWN');
  const y=one(p,'A',mut(q,q=>q.budgetKind='phasor'),z);assert.equal(y.conditionalVerdict,'FAIL');assert.equal(y.verdict,'FAIL');
  bad(()=>one(p,'A',mut(q,q=>q.budgetKind='both'),z),/BUDGET_KIND/)
 });
 assert.equal(n,8);console.log('S5-C2B1 8/8 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
