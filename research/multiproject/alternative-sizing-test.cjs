'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {evaluateAlternatives}=require('./alternative-sizing-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,r=(n,d=1)=>({n:String(n),d:String(d)}),eq=(a,b)=>assert.deepEqual(a,b),bad=(f,re)=>assert.throws(f,re);
const shell=()=>({format:'AES/research-s5-b2',name:'Синтетические многополюсники',sources:clone(F.sources),profiles:{...clone(F.profiles),ac:{currentKind:'AC1',description:'AC1',source:'synthetic',frequencyHz:50},three:{currentKind:'AC3',description:'Точный фазный подкласс',source:'synthetic',frequencyHz:50}},
 moduleTypes:{},conductorTypes:{Cu4:clone(F.conductorTypes.Cu4)},cableTypes:{},nodes:{},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},initial:{}});
const T=ts=>({ports:{},terminals:Object.fromEntries(ts.map(k=>[k,{}]))});
const wire=(p,id,a,b)=>p.conductors[id]={type:'Cu4',ends:[a,b]};
const U=(a,b)=>({domain:'real',unit:'V',across:[a,b]}),I=(a,positive='into')=>({domain:'real',unit:'A',through:a,positive});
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
 p.scenarios.D={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:{a:{terminal:['S','p'],value:10000},b:{terminal:['S','n'],value:-10000},c:{terminal:['L','p'],value:-10000},d:{terminal:['L','n'],value:10000}},voltages:{S:{ends:[['S','p'],['S','n']],valueV:48},L:{ends:[['L','p'],['L','n']],valueV:45}}};
 return decorate(p)
}
const def=['conductorTypes','Cu4'],entry=(definition,kind,value,when={})=>({definition,kind,value,when,source:'SYN'});
const model=(profile,value)=>({profile,impedances:{[key(def)]:entry(def,'perM',value)}});
const request=(S,L,a,b,budgetV,budgetKind='magnitude')=>({source:S,receiving:L,outgoing:a,returning:b,budgetV,budgetKind});
const req=request([['S','p'],['S','n']],[['L','p'],['L','n']],[['external','P']],[['external','N']],3),d= simple(),m=model('dc-test',[r(1,100),0]);
const mut=(p,f)=>{const x=clone(p);f(x);return x};

const limit=(max,quantity='current')=>({quantity,unit:quantity==='current'?'A':'V',max,profile:'dc-test',source:'SYN',when:{},basis:'DC_ABS'});
const type=(sectionMm2,max)=>({material:'Cu',sectionMm2,limits:{I:limit(max),U:limit(70,'voltageToEarth')}});
function base(){
 const p=clone(d);p.conductorTypes={Cu2:type(2.5,9),Cu4:type(4,20),Cu6:type(6,30),Unknown:type(2.5,null),Cu10:type(10,40)};
 for(const v of Object.values(p.moduleTypes.T.terminals)){v.limits={I:limit(40)};v.attachment={source:'SYN',maxEnds:1,sectionMm2:[2.5,6],materials:{Cu:true}}}
 p.scenarios.D.conductorVoltages=Object.fromEntries(['P','N'].map(id=>[id,{target:['external',id],kind:'exact',maxAbsV:48,basis:'DC_ABS'}]));
 return p
}
const p=base(),z={profile:'dc-test',impedances:Object.fromEntries(Object.keys(p.conductorTypes).map(id=>{const a=['conductorTypes',id];return [key(a),entry(a,'perM',[r(1,100),0])]}))};
const protection={source:'SYN',nominalA:16,conventionalTripA:23,breakingCapacityA:6000};
const conditions={tripFactor:r(29,20),faultMax:{basis:'DC_ABS',kind:'exact',square:r(1000000)}};
const c=(type,device=protection)=>({wires:{P:type,N:type},cables:{},device});
const candidates={small:c('Cu2'),medium:c('Cu4'),large:c('Cu6'),oversize:c('Cu10')};
const run=(p=p0,cs=candidates,model=z,cond=conditions,q=req)=>evaluateAlternatives(p,'D',q,model,cs,cond),p0=p;
const at=(x,id)=>x.alternatives[id].worlds[0];
let n=0;function test(id,f){f();n++;console.log(id+' PASS')}
(async()=>{
 test('S5C2B2A-01 conditional selection and unchanged physical project',()=>{
  const before=key(p),x=run();assert.equal(x.conditionalSelection.selected,'medium');assert.equal(x.conditionalSelection.minimality,'PASS');
  assert.equal(at(x,'small').checks.ratings,'FAIL');assert.equal(at(x,'medium').conditionalVerdict,'PASS');assert.equal(at(x,'large').conditionalVerdict,'PASS');
  assert.equal(at(x,'oversize').checks.attachments,'FAIL');assert.equal(x.verdict,'UNKNOWN');assert.equal(x.selected,null);assert.equal(x.applied,false);assert.equal(key(p),before);
  eq(at(x,'medium').path.drop.receivingV,[r(45),r(0)])
 });
 test('S5C2B2A-02 unknown smaller and real scope of protection',()=>{
  const x=run(p,{unknown:c('Unknown'),medium:c('Cu4')});assert.equal(x.conditionalSelection.selected,'medium');assert.equal(x.conditionalSelection.minimality,'UNKNOWN');
  assert.equal(at(x,'unknown').conditionalVerdict,'UNKNOWN');assert.equal(at(x,'medium').protectionPlacement,'UNKNOWN');assert.equal(at(x,'medium').faultClearance,'UNKNOWN');
  const y=run(p,{x:c('Cu4',{...protection,nominalA:25,conventionalTripA:30})});assert.equal(at(y,'x').checks.coordination,'FAIL');assert.equal(y.conditionalSelection.selected,null)
 });
 test('S5C2B2A-03 impedance and immutable observations',()=>{
  const m=mut(z,x=>x.impedances[key(['conductorTypes','Cu6'])].value=[r(1,200),0]);
  const x=run(p,{x:c('Cu6')},m);eq(at(x,'x').path.drop.receivingV,[r(93,2),r(0)]);assert.equal(at(x,'x').path.checks.agreement,'FAIL');assert.equal(x.verdict,'FAIL');
  assert.equal(p.scenarios.D.voltages.L.valueV,45)
 });
 test('S5C2B2A-04 strict finite alternatives',()=>{
  bad(()=>run(p,{x:c('Cu4'),y:{...c('Cu6'),wires:{P:'Cu6'}}}),/ALTERNATIVE_SCOPE/);
  bad(()=>run(p,{x:{...c('Cu4'),wires:{P:'Cu4',N:'Cu6'}}}),/ALTERNATIVE_MIXED_SECTION/);
  bad(()=>run(p,{x:c('missing')}),/REFERENCE/);
  const q=mut(p,p=>p.sources.D={kind:'document',reference:'Синтетический',revision:'R1',locator:'1',sha256:'1'.repeat(64)});
  bad(()=>run(q,{x:c('Cu4',{...protection,source:'D'})}),/ALTERNATIVE_SOURCE/)
 });
 test('S5C2B2A-05 cable replacement keeps core identities and separate limits',()=>{
  const q=mut(p,p=>{
   p.cableTypes={Old:{cores:{p:{type:'Cu4'},n:{type:'Cu4'}},limits:{}},New:{cores:{p:{type:'Cu6'},n:{type:'Cu6'}},limits:{I:limit(12),U:limit(70,'voltageToEarth'),V:limit(100,'voltageBetweenCores')}},Bad:{cores:{p:{type:'Cu6'}},limits:{}}};
   p.cables.C={type:'Old',lengthM:20};for(const [id,k] of [['P','p'],['N','n']]){delete p.conductors[id].type;delete p.conductors[id].lengthM;p.conductors[id].core=['C',k]}
   delete p.scenarios.D.conductorVoltages;p.scenarios.D.voltages.L.valueV=44;
   p.scenarios.D.cableVoltages={C:{toEarth:{p:{kind:'exact',maxAbsV:48,basis:'DC_ABS'},n:{kind:'exact',maxAbsV:0,basis:'DC_ABS'}},betweenCores:{PN:{ends:['p','n'],kind:'exact',maxAbsV:48,basis:'DC_ABS'}}}}
  });
  const req2=mut(req,r=>{r.outgoing=[['core','C','p']];r.returning=[['core','C','n']];r.budgetV=4});
  const cs={x:{wires:{},cables:{C:'New'},device:protection}},x=run(q,cs,z,conditions,req2),v=at(x,'x');
  assert.equal(v.coordination[key(['core','C','p'])].verdict,'PASS');assert.equal(v.coordination[key(['cableCore','C','p'])].checks.nominalToConductor,'FAIL');assert.equal(x.verdict,'FAIL');
  eq(v.path.drop.differenceV,[r(4),r(0)]);assert.equal(q.cables.C.type,'Old');
  bad(()=>run(q,{x:{...cs.x,cables:{C:'Bad'}}},z,conditions,req2),/ALTERNATIVE_CORE_SET/)
 });
 test('S5C2B2A-06 fault evidence remains conditional',()=>{
  const x=run(p,{x:c('Cu4')},z,{...conditions,faultMax:{...conditions.faultMax,square:null}});
  assert.equal(at(x,'x').checks.coordination,'UNKNOWN');assert.equal(x.conditionalSelection.selected,null);
  assert.equal(x.completeProtectionAssessment,false);assert.equal(x.completeElectricalAssessment,false)
 });
 const store=db.newStore(),gen=await db.genesis(store,{entry:null,settings:{},library:{},projects:{P:p}},{publish:true});db.commit(store,gen.stage);const reopened=db.adoptStore(db.snapshot(store));assert.equal((await db.openDatabase(reopened,gen.head)).status,'complete');
 test('S5C2B2A-07 portable deterministic alternative ranking',()=>{
  const q=db.readState(reopened,gen.head,'/projects/P'),before=key(q);eq(run(q),run(p));eq(run(q,Object.fromEntries(Object.entries(candidates).reverse())),run(p));assert.equal(key(q),before)
 });
 test('S5C2B2A-08 no positive path coverage for unrelated replacement',()=>{
  const q=mut(p,p=>{
   p.nodes.X={type:'T'};p.nodes.Y={type:'T'};
   p.conductors.W={type:'Cu4',ends:[['X','p'],['Y','p']],lengthM:1};
   p.scenarios.D.conductorVoltages.W={target:['external','W'],kind:'exact',maxAbsV:48,basis:'DC_ABS'}
  });
  const cs={x:{wires:{P:'Cu4',N:'Cu4',W:'Cu4'},cables:{},device:protection}};
  const x=run(q,cs),v=at(x,'x');
  assert.equal(v.path.conditionalVerdict,'PASS');assert.equal(v.checks.voltageCoverage,'UNKNOWN');eq(v.uncovered,[['external','W']]);
  assert.equal(v.conditionalVerdict,'UNKNOWN');assert.equal(x.conditionalSelection.selected,null);
  assert.equal(at(run(),'medium').checks.voltageCoverage,'PASS');
  bad(()=>run(mut(p,p=>p.conductors.P.type='missing'),{x:c('Cu4')}),/REFERENCE/)
 });
 assert.equal(n,8);console.log('S5-C2B2A 8/8 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
