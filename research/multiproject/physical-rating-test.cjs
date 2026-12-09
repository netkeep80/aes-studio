'use strict';
const {addressKey,pairKey}=require('./identity.cjs');
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {assessProject}=require('./physical-rating-witness.cjs'),{claimDigest}=require('./characteristic-evidence.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./s4-final-project.json');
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
const limit=(max,profile='ac',when={},quantity='current',source='SYN')=>({quantity,unit:quantity==='current'?'A':'V',max,profile,when,source,basis:profile==='dc-test'?'DC_ABS':'AC_RMS'});
const ac=decorate(fixture()),dc=decorate(clone(F)),tr=decorate(three()),mut=(p,fn)=>{const q=clone(p);fn(q);return q};
ac.moduleTypes.Cross.fixed.F0.limits.A=limit(9);ac.moduleTypes.Cross.fixed.F1.limits.A=limit(5);ac.moduleTypes.Cross.fixed.F2.limits.A=limit(5);
ac.moduleTypes.Cross.terminals.a.limits.A=limit(10,'ac',{sectionMm2:[4,4]});
ac.moduleTypes.Cross.terminals.j.limits={A:limit(50)};
ac.moduleTypes.Relay.behavior.contacts.K.limits.A=limit(9);
ac.moduleTypes.Cross.insulation.D1.limits.A=limit(60,'ac',{},'workingVoltage');
ac.scenarios.AC.voltages[pairKey(["J","PE"],["J","a"])]=[-48,0];
ac.conductorTypes.Cu4.limits.A=limit(10);
tr.conductorTypes.Cu4.limits.A=limit(4,'three');
const C=(v,a,q='current')=>v.checks[key(a)].quantities[q],one=(p,s,m=new Map(),ad=new Map())=>assessProject(p,s,m,ad).worlds[0],closed=new Map([[key(['A','K']),['closed']],[key(['B','K']),['closed']]]);
let n=0;function test(id,f){f();n++;console.log(id+' PASS')}
(async()=>{
 const D=one(dc,'M2',closed),A=one(ac,'AC'),T=one(tr,'T');
 test('S5C1B-01 canonical physical subjects and common current',()=>{
  const x=C(D,['fixed','P','M','F0']);eq(x.definition,['moduleTypes','Cross','fixed','F0']);eq(x.evidence.square,r(1024));assert.equal(x.verdict,'FAIL');
  eq(C(D,['fixed','P','M','F1']).evidence.square,r(256));assert.equal(C(D,['fixed','P','M','F1']).verdict,'PASS');
  assert.equal(C(D,['terminal','P','M','a']).verdict,'PASS');eq(C(D,['terminal','P','M','a']).evidence.square,r(1024));
  eq(C(D,['binding','P','pIn']).evidence.square,r(1024));assert.equal(C(D,['contact','A','K','K']).verdict,'FAIL');
  assert.equal(C(D,['insulation','P','M','D1'],'workingVoltage').verdict,'PASS');assert.equal(D.verdict,'FAIL')
 });
 test('S5C1B-02 core and cable limits are separate',()=>{
  eq(C(D,['core','C0','p']).evidence.square,r(1024));assert.equal(C(D,['core','C0','p']).verdict,'PASS');
  assert.equal(C(D,['cableCore','C0','p']).verdict,'FAIL');eq(D.cables[key(['cable','C0'])],{loadedMin:2,loadedMax:2});
  eq(C(D,['internalCore','X','H','C','p']).evidence.square,r(1024));assert.equal(C(D,['internalCableCore','X','H','C','p']).verdict,'FAIL');
  assert.equal(C(D,['internalCablePair','X','H','C','n','p'],'voltageBetweenCores').verdict,'FAIL');
  assert.equal(C(D,['internalCore','X','H','C','s']).evidence.square,null);eq(D.cables[key(['internalCable','X','H','C'])],{loadedMin:2,loadedMax:3});
  eq(C(D,['internal','X','H','L','W']).evidence.square,r(0));
  const p=mut(dc,q=>{const v=q.scenarios.M2.injectionsMa;v['/X/H/L/J/n']=v['/X/H/L/K/n'];delete v['/X/H/L/K/n']});
  const loaded=one(p,'M2',closed);
  eq(C(loaded,['internal','X','H','L','W']).evidence.square,r(1024));
  eq(C(loaded,['internalCore','X','H','C','n']).evidence.square,r(1024))
 });
 test('S5C1B-03 AC RMS and terminal sectional evidence',()=>{
  eq(C(A,['fixed','J','F0']).evidence.square,r(100));assert.equal(C(A,['fixed','J','F0']).verdict,'FAIL');
  assert.equal(C(A,['fixed','J','F1']).verdict,'PASS');assert.equal(C(A,['terminal','J','a']).verdict,'PASS');assert.equal(A.checks[key(['terminal','J','a'])].environment.sectionMm2,4);
  assert.equal(C(A,['terminal','J','j']).evidence.square,null);assert.equal(C(A,['terminal','J','j']).verdict,'UNKNOWN');
  assert.equal(C(A,['insulation','J','D1'],'workingVoltage').verdict,'PASS');
  eq(C(T,['external','A']).evidence.square,r(19));assert.equal(C(T,['external','A']).verdict,'FAIL');eq(C(T,['external','N']).evidence.square,r(0));assert.equal(C(T,['external','N']).verdict,'PASS')
 });
 test('S5C1B-04 partial evidence and independent violations',()=>{
  const p=mut(ac,q=>{for(const v of Object.values(q.scenarios.AC.injectionsA))v[1]=null;q.moduleTypes.Cross.fixed.F0.limits.A.max=5});
  const v=one(p,'AC'),x=C(v,['fixed','J','F0']);assert.equal(x.evidence.kind,'lowerBound');eq(x.evidence.square,r(36));assert.equal(x.verdict,'FAIL');
  const q=mut(ac,q=>q.scenarios.AC.injectionsComplete=false);assert.equal(C(one(q,'AC'),['fixed','J','F0']).verdict,'UNKNOWN');
  const open=one(ac,'AC',new Map([[key(['R']),['open']]]));eq(C(open,['contact','R','K']).evidence.square,r(0));assert.equal(open.compatibility,'FAIL');
  const worlds=assessProject(ac,'AC',new Map([[key(['R']),['closed','open']]]));assert.equal(worlds.worlds.length,2);assert.equal(worlds.completeElectricalAssessment,false)
 });
 test('S5C1B-05 AC cable metadata and no DC cross-application',()=>{
  const p=mut(ac,q=>{q.cableTypes.C={cores:{p:{type:'Cu4'},spare:{type:'Cu4'}},limits:{I:limit(9,'ac',{installation:'tray',maxLoadedCores:2}),U:limit(50,'ac',{},'voltageToEarth'),V:limit(100,'ac',{},'voltageBetweenCores')}};
   q.cables.C={type:'C',lengthM:12,assignments:{p:{ends:q.conductors.S.ends}}};delete q.conductors.S;
   q.scenarios.AC.conditions={'/cable/C':{installation:'tray'}};
   q.scenarios.AC.cableVoltages={C:{toEarth:{p:{kind:'exact',maxAbsV:55,basis:'AC_RMS'}},betweenCores:{'/p/spare':{kind:'upperBound',maxAbsV:90,basis:'AC_RMS'}}}}
  });
  const v=one(p,'AC');eq(v.cables[key(['cable','C'])],{loadedMin:1,loadedMax:2});assert.equal(C(v,['cableCore','C','p']).verdict,'FAIL');
  assert.equal(C(v,['cableCore','C','p'],'voltageToEarth').verdict,'FAIL');assert.equal(C(v,['cablePair','C','p','spare'],'voltageBetweenCores').verdict,'PASS');
  assert.equal(C(v,['core','C','spare']).verdict,'UNKNOWN');
  bad(()=>one(mut(p,q=>q.scenarios.AC.cableVoltages.C.toEarth.p.basis='DC_ABS'),'AC'),/VOLTAGE_BASIS/);
  bad(()=>one(mut(p,q=>q.scenarios.AC.conditions['/cable/missing']=q.scenarios.AC.conditions['/cable/C']),'DC'),/CONDITION_TARGET|REFERENCE/)
 });
 test('S5C1B-06 exact source context and conditions',()=>{
  const p=mut(ac,q=>{q.sources.DOC={kind:'document',reference:'Синтетический носитель',revision:'R1',locator:'Строка 1',sha256:'1'.repeat(64)};q.moduleTypes.Cross.fixed.F0.limits.A.source='DOC'});
  const address=['moduleTypes','Cross','fixed','F0'],ad=new Map([[key([...address,'A']),claimDigest(p,address,'A')]]);
  assert.equal(C(one(p,'AC'),['fixed','J','F0']).verdict,'UNKNOWN');assert.equal(C(one(p,'AC',new Map(),ad),['fixed','J','F0']).verdict,'FAIL');
  const q=mut(p,q=>q.moduleTypes.Cross.fixed.F0.limits.A.max=11);assert.equal(C(one(q,'AC',new Map(),ad),['fixed','J','F0']).verdict,'UNKNOWN');
  bad(()=>one(mut(ac,q=>q.scenarios.AC.conditions={'/terminal/J/a':{sectionMm2:6}}),'AC'),/SECTION_CONFLICT/);
  bad(()=>one(mut(ac,q=>q.moduleTypes.Unused={...clone(q.moduleTypes.Cross),fixed:{F:{ends:['a','j'],limits:{bad:limit(1,'missing')}}}}),'AC'),/REFERENCE/)
 });
 const store=db.newStore(),gen=await db.genesis(store,{entry:null,settings:{},library:{},projects:{AC:ac,DC:dc}},{publish:true});db.commit(store,gen.stage);
 const reopened=db.adoptStore(db.snapshot(store));assert.equal((await db.openDatabase(reopened,gen.head)).status,'complete');
 test('S5C1B-07 portable project and immutable calculation',()=>{
  const p=db.readState(reopened,gen.head,'/projects/AC'),before=key(p);eq(one(p,'AC'),A);assert.equal(key(p),before);eq(one(db.readState(reopened,gen.head,'/projects/DC'),'M2',closed),D);
  const old=key(ac),q=mut(ac,p=>p.moduleTypes.Cross.fixed.F0.limits.A.max=20);assert.equal(C(one(q,'AC'),['fixed','J','F0']).verdict,'PASS');assert.equal(key(ac),old)
 });
 test('S5C1B-08 direct frozen DC/AC project evaluation',()=>{
  const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
  const a=freeze(clone(ac)),d=freeze(clone(dc)),a0=key(a),d0=key(d);
  eq(one(a,'AC'),A);eq(one(d,'M2',closed),D);eq(key(a),a0);eq(key(d),d0)
 });
 assert.equal(n,8);console.log('S5-C1B 8/8 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
