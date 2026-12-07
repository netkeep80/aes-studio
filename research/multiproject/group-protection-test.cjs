'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {clone}=require('./hybrid-witness.cjs'),{evaluateGroup,evaluateSeriesFault,seriesSquare}=require('./group-protection-witness.cjs'),{checkMagnitude}=require('./sizing-witness.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,r=(n,d=1)=>({n:String(n),d:String(d)}),eq=assert.deepEqual,mut=(v,f)=>{const x=clone(v);f(x);return x};
const T={ports:{},terminals:{p:{},n:{}}};
function fixture(){
 const p={format:'AES/research-s5-c1b',name:'Двухполюсный синтетический аппарат',sources:clone(F.sources),profiles:clone(F.profiles),
 moduleTypes:{T:clone(T),Relay:clone(F.moduleTypes.Relay)},conductorTypes:{Cu4:clone(F.conductorTypes.Cu4)},cableTypes:{},nodes:{S:{type:'T'},R:{type:'Relay'},L:{type:'T'}},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},initial:{R:{state:{q:'closed',x:{}}}}};
 const t=p.moduleTypes.Relay;t.terminals.c={};t.terminals.d={};t.ports.left2=['c'];t.ports.right2=['d'];t.mountAccess.push(['c'],['d']);
 t.behavior.contacts.K2=clone(t.behavior.contacts.K);t.behavior.contacts.K2.ends=['c','d'];t.behavior.modes.closed.closedContacts.push('K2');
 for(const v of [...Object.values(t.behavior.contacts),p.conductorTypes.Cu4])for(const x of Object.values(v.limits||{}))x.basis='DC_ABS';
 for(const [id,a,b] of [['S',['S','p'],['R','a']],['L',['R','b'],['L','p']],['SN',['S','n'],['R','c']],['LN',['R','d'],['L','n']]])p.conductors[id]={type:'Cu4',ends:[a,b],lengthM:1};
 p.scenarios.D={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:Object.fromEntries([['S','p',6000],['S','n',-6000],['L','p',-6000],['L','n',6000]].map(([n,k,value])=>[n+k,{terminal:[n,k],value}])),voltages:{}};
 return p
}
const p=fixture(),a=['contact','R','K'],b=['contact','R','K2'],gp={poles:[{contact:a,downstream:['R','b']},{contact:b,downstream:['R','d']}],sources:[['S','p'],['S','n']],sourcesComplete:true,openMode:'open'};
const q={source:[['S','p'],['S','n']],receiving:[['L','p'],['L','n']],outgoing:[['external','S'],a,['external','L']],returning:[['external','SN'],b,['external','LN']],budgetV:null,budgetKind:'phasor'};
const definitions=[['conductorTypes','Cu4'],['moduleTypes','Relay','behavior','contacts','K'],['moduleTypes','Relay','behavior','contacts','K2']];
const m={profile:'dc-test',impedances:Object.fromEntries(definitions.map((definition,i)=>[key(definition),{definition,kind:i?'lumped':'perM',value:[i?r(1,20):r(1,10),0],when:{},source:'SYN'}]))};
const s={source:'SYN',complete:true,openCircuitV:[48,0],sourceOhm:[r(1,10),0],faultOhm:[0,0]};
const group=(project=p,req=gp)=>evaluateGroup(project,'D',req).worlds[0],fault=(project=p,model=m,source=s)=>evaluateSeriesFault(project,'D',q,model,source).worlds[0];
let n=0;function test(id,f){f();n++;console.log(id+' PASS')}
(async()=>{
 test('S5C2B2B2-01 common mode and separate pole currents',()=>{
  const x=group();eq(x.groupMode,'PASS');eq(x.cutIsolation,'PASS');eq(x.placement,'PASS');eq(x.poles.map(v=>v.current.square),[r(36),r(36)]);assert.ok(x.zone.some(v=>key(v)===key(['L','n'])));
 });
 test('S5C2B2B2-02 bypass, source completeness and wrong target mode',()=>{
  const z=mut(p,x=>{x.conductors.B={type:'Cu4',ends:[['R','a'],['R','b']]};x.scenarios.D.topologyComplete=false;x.scenarios.D.injectionsComplete=false});
  eq(group(z).cutIsolation,'FAIL');eq(group(z).placement,'FAIL');
  eq(group(p,{...gp,sourcesComplete:false}).placement,'UNKNOWN');
  eq(group(mut(p,x=>x.moduleTypes.Relay.behavior.modes.open.closedContacts=['K2'])).placement,'UNKNOWN');
  assert.throws(()=>group(p,mut(gp,x=>x.poles[1].contact=a)),/GROUP_DUPLICATE/)
 });
 test('S5C2B2B2-03 physical prospective fault, not normal load',()=>{
  const x=fault();eq(x.topology,'PASS');eq(x.prospectiveFault.square,r(6400));eq(x.contacts[key(a)].square,r(6400));eq(x.contacts[key(b)].square,r(6400));
  eq(checkMagnitude('DC',x.prospectiveFault,79),'FAIL');eq(checkMagnitude('DC',x.prospectiveFault,80),'PASS');
 });
 test('S5C2B2B2-04 missing and changed impedance',()=>{
  eq(fault(p,m,{...s,complete:false}).prospectiveFault.square,null);
  eq(fault(mut(p,x=>x.conductors.L.lengthM=null)).prospectiveFault.square,null);
  eq(fault(p,mut(m,x=>delete x.impedances[key(definitions[1])])).prospectiveFault.square,null);
  eq(fault(mut(p,x=>x.conductors.L.lengthM=7)).prospectiveFault.square,r(1600));
 });
 test('S5C2B2B2-05 refuse alternate conducting paths',()=>{
  const z=mut(p,x=>{x.conductors.B={type:'Cu4',ends:[['R','a'],['R','b']],lengthM:1};x.scenarios.D.injectionsComplete=false});
  eq(fault(z).topology,'UNKNOWN');eq(fault(z).prospectiveFault.square,null);
  eq(fault(mut(p,x=>x.scenarios.D.topologyComplete=false)).prospectiveFault.square,null);
 });
 test('S5C2B2B2-06 exact AC and singularity algebra',()=>{
  eq(seriesSquare('AC1',[100,0],[[3,4]]),r(400));eq(seriesSquare('AC3',[100,0],[[3,1]]),r(10000,7));
  eq(seriesSquare('AC3',[100,0],[[3,1],[0,0]]),r(10000,7));eq(seriesSquare('DC',[48,0],[[0,0]]),null);
  eq(seriesSquare('AC1',[null,0],[[1,0]]),null);assert.throws(()=>seriesSquare('AC3',[100,0],[[0,1]]),/NEGATIVE_RESISTANCE/)
 });
 const store=db.newStore(),gen=await db.genesis(store,{entry:null,settings:{},library:{},projects:{P:p}},{publish:true});db.commit(store,gen.stage);const reopened=db.adoptStore(db.snapshot(store));assert.equal((await db.openDatabase(reopened,gen.head)).status,'complete');
 test('S5C2B2B2-07 immutable portable witness',()=>{
  const x=db.readState(reopened,gen.head,'/projects/P'),before=key(x);eq(fault(x),fault(p));eq(group(x),group(p));eq(key(x),before)
 });
 assert.equal(n,7);console.log('S5-C2B2B2 preliminary 7/7 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
