'use strict';
const {addressKey}=require('./identity.cjs');
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {evaluateProtection,sourceSet}=require('./protection-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,r=(n,d=1)=>({n:String(n),d:String(d)}),eq=(a,b)=>assert.deepEqual(a,b),bad=(f,re)=>assert.throws(f,re);
function fixture(){
 const p={format:'AES/research-s5-b2',name:'Синтетический DC/AC1 источник, реле и две нагрузки',sources:clone(F.sources),profiles:{...clone(F.profiles),ac:{currentKind:'AC1',description:'Синусоидальный контроль',source:'synthetic',frequencyHz:50}},
  moduleTypes:{Load:clone(F.moduleTypes.Load),Relay:clone(F.moduleTypes.Relay),Cross:clone(F.moduleTypes.Cross)},conductorTypes:{Cu4:clone(F.conductorTypes.Cu4)},cableTypes:{},nodes:{S:{type:'Load'},R:{type:'Relay'},J:{type:'Cross'},L1:{type:'Load'},L2:{type:'Load'}},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},initial:{R:{state:{q:'closed',x:{}}}}};
 p.moduleTypes.Load.quantities={U:{domain:'real',unit:'V',across:['p','n']},I:{domain:'real',unit:'A',through:'p',positive:'into'}};
 const wire=(id,a,b)=>p.conductors[id]={type:'Cu4',ends:[a,b]};
 wire('S',['S','p'],['R','a']);wire('R',['R','b'],['J','a']);wire('L1',['J','b'],['L1','p']);wire('L2',['J','c'],['L2','p']);wire('N1',['L1','n'],['S','n']);wire('N2',['L2','n'],['S','n']);
 const vals={SP:[['S','p'],[6,-8]],SN:[['S','n'],[-6,8]],L1P:[['L1','p'],[-3,4]],L1N:[['L1','n'],[3,-4]],L2P:[['L2','p'],[-3,4]],L2N:[['L2','n'],[3,-4]]};
 // Voltage is V(first)-V(second); no equality inferred from mere conductivity.
 const voltages=Object.fromEntries(['S','L1','L2'].map(k=>[k,{ends:[[k,'p'],[k,'n']],value:[120,0]}]));
 p.scenarios.AC={profile:'ac',topologyComplete:true,injectionsComplete:true,injectionsA:Object.fromEntries(Object.values(vals).map(([terminal,value])=>[addressKey(terminal),value])),voltages};
 p.scenarios.DC={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:Object.fromEntries(Object.values(vals).map(([terminal,value])=>[addressKey(terminal),value[0]*1000])),voltages:Object.fromEntries(Object.entries(voltages).map(([k,v])=>[k,{ends:v.ends,valueV:48}]))};
 return p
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


const p=decorate(fixture()),contact=['contact','R','K'],definition=['moduleTypes','Relay','behavior','contacts','K'];
const row=(max,profile='dc-test')=>({quantity:'current',unit:'A',max,profile,source:'SYN',when:{},basis:profile==='ac'?'AC_RMS':'DC_ABS'});
p.conductorTypes.Cu4.limits.A=row(40,'ac');p.moduleTypes.Relay.behavior.contacts.K.limits.A=row(25,'ac');
const band=(min,max)=>({min,max}),fault=(target)=>({target,source:'SYN',prospectiveFaultA:band(100,1000),clearTimeS:band(0, null),energyA2s:band(0,10000),requiredClearS:r(1,5)});
const zone=['R','L1','L2'].map(id=>['external',id]);
const req={contact,downstream:['R','b'],sources:[['S','p']],sourcesComplete:true,faultsComplete:true,
 faults:Object.fromEntries(zone.map(a=>[key(a),fault(a)])),installationFaultA:band(100,1000),installationVoltageV:band(48,48),tripFactor:r(29,20)};
const def=['conductorTypes','Cu4'];
const model={profile:'dc-test',device:{definition,source:'SYN',nominalA:16,conventionalTripA:23,breakingCapacityA:6000,maxVoltageV:60,guaranteedBandA:band(80,2000),maxClearS:r(1,10)},
 thermal:{[key(def)]:{definition:def,source:'SYN',k:100,maxDurationS:5,when:{}}}};
const mut=(p,f)=>{const q=clone(p);f(q);return q};
const run=(q=p,s='DC',a=req,m=model,c=new Map())=>evaluateProtection(q,s,a,m,c),one=(...args)=>run(...args).worlds[0],target=(x,id)=>x.targets[key(['external',id])];
let n=0;function test(id,f){f();n++;console.log(id+' PASS')}
(async()=>{
 test('S5C2B2B1-01 physical cut and device current',()=>{
  const before=key(p),x=one();eq(x.zone,[['external','L1'],['external','L2'],['external','R']]);eq(x.deviceCurrent.square,r(36));
  assert.equal(x.checks.placement,'PASS');assert.equal(x.checks.coverage,'PASS');assert.equal(x.conditionalVerdict,'PASS');assert.equal(x.verdict,'UNKNOWN');
  eq(target(x,'R').clearTimeUpperS,r(1,10));eq(target(x,'R').energyLimitA2s,r(160000));assert.equal(target(x,'R').checks.thermal,'PASS');
  assert.equal(key(p),before);assert.equal(run().completeProtectionAssessment,false)
 });
 test('S5C2B2B1-02 bypass and backfeed',()=>{
  const q=mut(p,p=>{p.conductors.B={type:'Cu4',ends:[['R','a'],['R','b']]};p.scenarios.DC.injectionsComplete=false});
  assert.equal(one(q).checks.placement,'FAIL');
  assert.equal(one(p,'DC',mut(req,x=>x.sources.push(['L2','p']))).checks.placement,'FAIL');
  assert.equal(one(mut(q,x=>x.scenarios.DC.topologyComplete=false)).checks.placement,'FAIL');
  assert.equal(one(p,'DC',mut(req,x=>x.sourcesComplete=false)).checks.placement,'UNKNOWN');
  const open=one(p,'DC',req,model,new Map([[key(['R']),['open']]]));assert.equal(open.checks.placement,'UNKNOWN')
 });
 test('S5C2B2B1-03 independent fault time and thermal witnesses',()=>{
  const a=mut(req,x=>x.faults[key(['external','R'])].energyA2s=band(160001,170000));
  assert.equal(target(one(p,'DC',a),'R').checks.thermal,'FAIL');
  const b=mut(req,x=>x.faults[key(['external','R'])].energyA2s=band(0,170000));assert.equal(target(one(p,'DC',b),'R').checks.thermal,'UNKNOWN');
  const c=mut(req,x=>{const f=x.faults[key(['external','R'])];f.prospectiveFaultA=band(20,100);f.clearTimeS=band(1,2)});
  const y=target(one(p,'DC',c),'R');assert.equal(y.checks.faultBand,'UNKNOWN');assert.equal(y.checks.clearing,'FAIL');
  const d=mut(req,x=>x.faults[key(['external','R'])].clearTimeS=band(1,2));assert.equal(target(one(p,'DC',d),'R').checks.consistency,'FAIL');
  const missing=mut(req,x=>x.faults[key(['external','R'])].energyA2s=band(null,null));
  assert.equal(target(one(p,'DC',missing),'R').checks.thermal,'UNKNOWN')
 });
 test('S5C2B2B1-04 capacity voltage and actual shared device load',()=>{
  const m=mut(model,m=>{m.device.nominalA=5;m.device.conventionalTripA=7;m.device.breakingCapacityA=900;m.device.maxVoltageV=40});
  const x=one(p,'DC',req,m);assert.equal(x.checks.deviceLoad,'FAIL');assert.equal(x.checks.breakingCapacity,'UNKNOWN');assert.equal(x.checks.voltage,'FAIL');
  const q=mut(req,x=>x.installationFaultA=band(1000,1000));assert.equal(one(p,'DC',q,m).checks.breakingCapacity,'FAIL');
  const ac=one(p,'AC',req,{...model,profile:'ac'});eq(ac.deviceCurrent.square,r(100));assert.equal(ac.checks.deviceLoad,'PASS');
  const low=mut(model,m=>{m.device.nominalA=7;m.device.conventionalTripA=10;m.profile='ac'});assert.equal(one(p,'AC',req,low).checks.deviceLoad,'FAIL')
 });
 test('S5C2B2B1-05 coverage and applicability',()=>{
  const a=mut(req,x=>delete x.faults[key(['external','L2'])]);assert.equal(one(p,'DC',a).checks.coverage,'UNKNOWN');
  const b=mut(req,x=>x.faults[key(['external','S'])]=fault(['external','S']));assert.equal(one(p,'DC',b).checks.coverage,'FAIL');
  const c=mut(model,m=>m.thermal[key(def)].when={ambientC:[0,40]});assert.equal(target(one(p,'DC',req,c),'R').checks.thermal,'UNKNOWN');
  const d=mut(model,m=>m.thermal[key(def)].maxDurationS=r(1,20));assert.equal(target(one(p,'DC',req,d),'R').checks.thermal,'UNKNOWN')
 });
 test('S5C2B2B1-06 strict references and source admission',()=>{
  bad(()=>one(p,'DC',mut(req,x=>x.downstream=['L1','p'])),/PROTECTION_DOWNSTREAM/);
  bad(()=>one(p,'DC',mut(req,x=>x.sources=[['missing']])),/PROTECTION_TERMINAL/);
  bad(()=>one(p,'DC',req,mut(model,m=>m.device.definition=['moduleTypes','Cross','fixed','F0'])),/PROTECTION_DEFINITION/);
  bad(()=>one(p,'DC',mut(req,x=>x.installationFaultA=band(20,10))),/PROTECTION_INTERVAL/);
  const q=mut(p,p=>p.sources.D={kind:'document',reference:'Синтетический',revision:'R1',locator:'1',sha256:'1'.repeat(64)});
  bad(()=>one(q,'DC',req,mut(model,m=>m.device.source='D')),/PROTECTION_SOURCE/)
 });
 const store=db.newStore(),gen=await db.genesis(store,{entry:null,settings:{},library:{},projects:{P:p}},{publish:true});db.commit(store,gen.stage);const reopened=db.adoptStore(db.snapshot(store));assert.equal((await db.openDatabase(reopened,gen.head)).status,'complete');
 test('S5C2B2B1-07 portable deterministic conditional evidence',()=>{
  const q=db.readState(reopened,gen.head,'/projects/P'),before=key(q);eq(run(q),run(p));assert.equal(key(q),before)
 });
 test('S5C2B2B1-08 exact cut oracle and bounded adiabatic applicability',()=>{
  let cases=0;const pairs=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3],[0,1]],vertices=[0,1,2,3].map(x=>[String(x)]);
  for(let mask=0;mask<128;mask++){
   const edges=pairs.flatMap(([a,b],i)=>mask&(1<<i)?[{address:['e',String(i)],ends:[vertices[a],vertices[b]]}]:[]);
   for(let source=0;source<4;source++){
    const matrix=vertices.map((_,i)=>vertices.map((_,j)=>i===j));
    for(const e of edges)if(e.address[1]!=='0'){const [a,b]=e.ends.map(v=>Number(v[0]));matrix[a][b]=matrix[b][a]=true}
    for(let k=0;k<4;k++)for(let i=0;i<4;i++)for(let j=0;j<4;j++)matrix[i][j] ||= matrix[i][k]&&matrix[k][j];
    const x=sourceSet({vertices,edges,complete:true},key(['e','0']),[key(vertices[source])],key(vertices[1]),true);
    assert.equal(x.bypass,matrix[source][1]);eq([...x.down].sort(),vertices.filter((_,i)=>matrix[1][i]).map(key).sort());cases++
   }
  }
  assert.equal(cases,512);console.log('S5-C2B2B1 cut oracle '+cases+'/512 PASS');
  bad(()=>one(p,'DC',req,mut(model,m=>m.thermal[key(def)].maxDurationS=6)),/ADIABATIC_DURATION/);
  const a=mut(req,x=>x.installationFaultA=band(6001,null));assert.equal(one(p,'DC',a).checks.breakingCapacity,'FAIL');
  assert.equal(one().physicalRatingVerdict,run().physicalRatingVerdict)
 });
 assert.equal(n,8);console.log('S5-C2B2B1 8/8 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
