'use strict';
// B2c.3: restricted cable semantics; reuse C2 graph in a transient projection.
const {addressKey,addressSegments,occurrenceTypes}=require('./identity.cjs');
const {admitGraph}=require('./integrated-witness.cjs');
const key=JSON.stringify,own=(o,k)=>o!==null&&typeof o==='object'&&Object.hasOwn(o,k),fail=x=>{throw Error(x)};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fields=(x,req,opt=[])=>{if(!obj(x)||req.some(k=>!own(x,k))||Object.keys(x).some(k=>!req.includes(k)&&!opt.includes(k)))fail('SHAPE');return x};
const dict=x=>{if(!obj(x)||Object.keys(x).some(k=>!k.length))fail('DICT');return Object.entries(x)};
const get=(o,k)=>{if(typeof k!=='string'||!own(o,k))fail('REFERENCE '+String(k));return o[k]};
const num=x=>{if(!Number.isFinite(x))fail('NUMBER');return x},nn=x=>{if(num(x)<0)fail('NONNEGATIVE');return x};
const optional=(v,fn)=>{if(v!==null)fn(v)};
const pair=x=>{if(!Array.isArray(x)||x.length!==2)fail('PAIR');return x};
const bag=x=>x===undefined?{}:x;
function admitCable(m,runtime,checkType=t=>fields(t,['cores','limits']),checkLimits=()=>{},graphProfile,readConditions=()=>new Map()){
 for(const [,t] of dict(m.cableTypes)){
  checkType(t);
  const es=dict(t.cores);if(!es.length||es.length>64)fail('CORE_COUNT');
  for(const [,c] of es){fields(c,['type']);get(m.conductorTypes,c.type)}
  checkLimits(t,es);
 }
 const types=new Map();let pairCount=0;
 function register(address,t){const n=Object.keys(t.cores).length;pairCount+=n*(n+1)/2;if(pairCount>32768)fail('PROFILE_LIMIT');types.set(key(address),t)}
 for(const [id,c] of dict(m.cables)){fields(c,['type','lengthM','assignments']);optional(c.lengthM,nn);const t=get(m.cableTypes,c.type);register(['cable',id],t);}
 for(const [k,c] of runtime.internalCables??[])register(JSON.parse(k),get(m.cableTypes,c.type));
 function evidence(v){fields(v,['kind','maxAbsV',...(runtime.documentRatings?['basis']:[])]);if(!['exact','upperBound'].includes(v.kind))fail('EVIDENCE_KIND');optional(v.maxAbsV,nn)}
 const graphRuntime={...runtime,occurrences:runtime.occurrences??occurrenceTypes(m)};const graph=admitGraph(m,graphRuntime,graphProfile);
 const data=new Map();
 for(const [id,s] of dict(m.scenarios)){
  const conditions=readConditions(s),values=new Map();
  function admitVoltage(c,v){
   const t=types.get(c);if(!t)fail('VOLTAGE_TARGET');fields(v,[],['toEarth','betweenCores']);const earth=new Map(),between=bag(v.betweenCores);
   for(const [k,x] of dict(bag(v.toEarth))){get(t.cores,k);evidence(x);earth.set(k,x)}
   for(const [id,x] of dict(between)){evidence(x);const [a,b]=pair(addressSegments(id));get(t.cores,a);get(t.cores,b);if(a===b)fail('SELF_PAIR');if(a>b)fail('PAIR_ORDER')}
   values.set(c,{earth,between})
  }
  for(const [c,v] of dict(bag(s.cableVoltages))){get(m.cables,c);admitVoltage(key(['cable',c]),v)}
  for(const [c,v] of dict(bag(s.internalCableVoltages))){
   const address=addressSegments(c);if(address[0]!=='internalCable')fail('VOLTAGE_TARGET');admitVoltage(key(address),v)
  }
  data.set(id,{s,conditions,values})
 }
 return {types,data,graph,runtime}
}
module.exports={admitCable};
const pkey=(a,b)=>key([a,b].sort());
const {analyzeGraph,withinCurrent}=require('./integrated-witness.cjs');
function analyzeCable({types,data,graph},graphCheck,cableRating=()=>({max:null,applicable:false,voltageMax:()=>null})){
 const analyze=analyzeGraph(graph,graphCheck);
 return function evaluate(mode,onEvidence=null){
 const d=mode===null?{s:{profile:null},conditions:new Map(),values:new Map()}:data.get(mode);if(!d)fail('SCENARIO');const {s,conditions,values}=d,r=analyze(mode,onEvidence);
 function check(v,max,kind='exact',ma=null){
  const verdict=v===null||max===null?'UNKNOWN':(ma===null?v<=max:withinCurrent(ma,max))?'PASS':kind==='exact'?'FAIL':'UNKNOWN';return {value:v,max,kind,verdict}
 }
 const cables=Object.create(null),internalCables=Object.create(null),all=[];
 for(const [id,t] of types){
  const [kind,...path]=JSON.parse(id),coreKey=k=>key([kind==='cable'?'core':'internalCore',...path,k]);
  const keys=Object.keys(t.cores).sort(), currents=keys.map(k=>r.current[coreKey(k)]?.value??null),mA=keys.map(k=>r.currentMa[coreKey(k)]??null);
  const loadedMin=currents.filter(x=>x!==null&&x>0).length,loadedMax=loadedMin+currents.filter(x=>x===null).length;
  const {max,applicable,voltageMax}=cableRating(t,s.profile,conditions.get(id)||{},loadedMax);
  const current=Object.fromEntries(keys.map((k,i)=>[k,check(currents[i],max,'exact',mA[i])]));
  const ev=values.get(id);
  function voltage(v,quantity){return check(v?.maxAbsV??null,voltageMax(quantity),v?.kind??'exact')}
  const toEarth=Object.fromEntries(keys.map(k=>[k,voltage(ev?.earth.get(k),'earth')]));
  const betweenCores=Object.create(null);
  for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){const k=pkey(keys[i],keys[j]);betweenCores[k]=voltage(ev?.between[addressKey([keys[i],keys[j]])],'between')}
  const verdicts=[...Object.values(current),...Object.values(toEarth),...Object.values(betweenCores)].map(x=>x.verdict);
  all.push(...verdicts);
  (kind==='cable'?cables:internalCables)[kind==='cable'?path[0]:id]={current,loadedMin,loadedMax,applicable,toEarth,betweenCores}
 }
 const checked=r.checked==='FAIL'||all.includes('FAIL')?'FAIL':r.checked==='PASS'&&all.every(x=>x==='PASS')?'PASS':'UNKNOWN';
 return {base:r,cables,internalCables,checked,completeElectricalAssessment:false,scope:'declared-limits-only'}
 }
}
Object.assign(module.exports,{analyzeCable});
// NATIVE_RESEARCH_ONLY
const clone=x=>JSON.parse(key(x)),nullable=(o,k)=>own(o,k)?o[k]:null;
const posint=x=>{if(!Number.isSafeInteger(x)||x<=0)fail('POSITIVE_INTEGER');return x};
const str=x=>{if(typeof x!=='string'||!x.length)fail('STRING')};
const {researchGraphProfile,researchGraphCheck}=require('./integrated-witness.cjs');
function researchCableRating(t,profile,env,loadedMax){
 const l=t.currentLimits,w=l?.when,known=l!==null&&l.profile===profile&&w&&env.ambientC!=null&&env.installation!=null&&env.groupedCables!=null;
 const applicable=!!(known&&env.ambientC>=w.ambientC[0]&&env.ambientC<=w.ambientC[1]&&env.installation===w.installation&&env.groupedCables<=w.maxGroupedCables&&loadedMax<=w.maxLoadedCores),ins=t.insulationLimits,valid=ins!==null&&ins.profile===profile;
 return {max:applicable?l.maxCurrentA:null,applicable,voltageMax:q=>valid?ins[q==='earth'?'maxCoreToEarthV':'maxCoreToCoreV']:null}
}
function prepareCable(m,runtime={}){
 const context={...runtime,typedCables:true};
 if(runtime.ratingRows===true)return analyzeCable(admitCable(m,context));
 const checkType=t=>fields(t,['cores','currentLimits','insulationLimits']);
 const checkLimits=(t,es)=>{
  if(t.currentLimits!==null){const l=fields(t.currentLimits,['profile','maxCurrentA','when']);get(m.profiles,l.profile);optional(l.maxCurrentA,nn);
   const w=fields(l.when,['ambientC','installation','maxGroupedCables','maxLoadedCores']);const [a,b]=pair(w.ambientC);if(num(a)>num(b))fail('AMBIENT_RANGE');str(w.installation);posint(w.maxGroupedCables);if(posint(w.maxLoadedCores)>es.length)fail('LOADED_CORES');
  }
  if(t.insulationLimits!==null){const l=fields(t.insulationLimits,['profile','maxCoreToEarthV','maxCoreToCoreV']);get(m.profiles,l.profile);optional(l.maxCoreToEarthV,nn);optional(l.maxCoreToCoreV,nn)}
 };
 const readConditions=s=>{const conditions=new Map();
  for(const [c,v] of dict(bag(s.cableConditions))){get(m.cables,c);fields(v,[],['ambientC','installation','groupedCables']);optional(nullable(v,'ambientC'),num);optional(nullable(v,'installation'),str);optional(nullable(v,'groupedCables'),posint);conditions.set(key(['cable',c]),v)}
 return conditions};
 return analyzeCable(admitCable(m,context,checkType,checkLimits,researchGraphProfile(m,context),readConditions),researchGraphCheck,researchCableRating)
}
Object.assign(module.exports,{prepareCable});
function report(m,mode='M1',onEvidence=null,runtime={}){if(m.format!=='AES/research-b2c-3')fail('FORMAT');const evaluate=prepareCable(m,runtime);return mode===null?true:evaluate(mode,onEvidence)}
Object.assign(module.exports,{report});
if(require.main===module)(async()=>{
 const assert=require('node:assert/strict'),db=require('./subject-runtime.cjs'),F=require('./cable-project.json');
const mut=fn=>{const x=clone(F);fn(x);return x},bad=(fn,re)=>assert.throws(fn,re),e=(...p)=>key(p);
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}

 test('C3-01',()=>{const r=report(F);assert.equal(r.cables.C0.applicable,true);assert.deepEqual(r.cables.C0.current.p,{value:32,max:25,kind:'exact',verdict:'FAIL'});assert.equal(r.cables.C0.current.n.verdict,'FAIL');assert.equal(r.cables.C1.current.p.verdict,'PASS');assert.equal(r.base.relations.E1.verdict,'PASS');assert.equal(r.checked,'FAIL');assert.equal(r.completeElectricalAssessment,false)});
 test('C3-02',()=>{const r=report(F);assert.equal(r.cables.C0.toEarth.p.verdict,'PASS');assert.equal(r.cables.C0.betweenCores[pkey('p','n')].verdict,'PASS');assert.equal(r.cables.C0.loadedMin,2);assert.equal(r.cables.C0.loadedMax,2)});
 test('C3-03',()=>{const r=report(mut(m=>{const v=m.scenarios.M1.cableVoltages.C1;v.toEarth.p.maxAbsV=55;v.toEarth.n.maxAbsV=55;v.betweenCores['/n/p'].maxAbsV=110}));assert.equal(r.cables.C1.betweenCores[pkey('p','n')].verdict,'FAIL');assert.equal(r.cables.C1.toEarth.p.verdict,'PASS')});
 test('C3-04',()=>{const r=report(mut(m=>{const v=m.scenarios.M1.cableVoltages.C2;v.toEarth.p.maxAbsV=65;v.betweenCores['/n/p'].maxAbsV=65}));assert.equal(r.cables.C2.toEarth.p.verdict,'FAIL');assert.equal(r.cables.C2.betweenCores[pkey('p','n')].verdict,'PASS')});
 test('C3-05',()=>{const r=report(mut(m=>m.scenarios.M1.cableVoltages.C0.toEarth.p={kind:'upperBound',maxAbsV:65}));assert.equal(r.cables.C0.toEarth.p.verdict,'UNKNOWN');const a=report(mut(m=>m.scenarios.M1.cableVoltages.C0.toEarth.p={kind:'upperBound',maxAbsV:60}));assert.equal(a.cables.C0.toEarth.p.verdict,'PASS')});
 test('C3-06',()=>{const r=report(mut(m=>{delete m.scenarios.M1.cableVoltages.C0.toEarth.n;m.scenarios.M1.cableVoltages.C0.betweenCores['/n/p'].maxAbsV=null}));assert.equal(r.cables.C0.toEarth.n.verdict,'UNKNOWN');assert.equal(r.cables.C0.betweenCores[pkey('p','n')].verdict,'UNKNOWN');assert.equal(r.cables.C0.current.p.verdict,'FAIL')});
 test('C3-07',()=>{for(const change of [m=>m.scenarios.M1.cableConditions.C0.ambientC=41,m=>m.scenarios.M1.cableConditions.C0.installation='other',m=>m.scenarios.M1.cableConditions.C0.groupedCables=2,m=>delete m.scenarios.M1.cableConditions.C0]){const r=report(mut(change));assert.equal(r.cables.C0.applicable,false);assert.equal(r.cables.C0.current.p.value,32);assert.equal(r.cables.C0.current.p.verdict,'UNKNOWN');assert.equal(r.base.current[e('fixed','P','M','F0')].verdict,'FAIL');assert.equal(r.checked,'FAIL')}});
 test('C3-08',()=>{const r=report(mut(m=>m.cableTypes.DC2.currentLimits.when.maxLoadedCores=1));assert.equal(r.cables.C0.loadedMin,2);assert.equal(r.cables.C0.applicable,false);assert.equal(r.cables.C0.current.p.verdict,'UNKNOWN')});
 test('C3-09',()=>{const r=report(mut(m=>{m.cableTypes.DC2.cores.PE={type:'Cu4'};m.cableTypes.DC2.currentLimits.when.maxLoadedCores=2}));assert.equal(r.cables.C0.loadedMax,3);assert.equal(r.cables.C0.applicable,false);assert.equal(r.cables.C0.current.PE.verdict,'UNKNOWN');assert.equal(r.cables.C0.toEarth.PE.verdict,'UNKNOWN');assert.equal(Object.keys(r.cables.C0.betweenCores).length,3)});
 test('C3-10',()=>{const r=report(mut(m=>m.scenarios.M1.profile=null));assert.equal(r.cables.C0.current.p.verdict,'UNKNOWN');assert.equal(r.cables.C0.toEarth.p.verdict,'UNKNOWN');assert.equal(r.checked,'UNKNOWN')});
 test('C3-11',()=>{const r=report(mut(m=>{m.cableTypes.DC2.insulationLimits=null;m.cableTypes.DC2.currentLimits=null}));assert.equal(r.cables.C0.current.p.verdict,'UNKNOWN');assert.equal(r.cables.C0.toEarth.p.verdict,'UNKNOWN');assert.equal(r.base.current[e('fixed','P','M','F0')].verdict,'FAIL')});
 test('C3-12',()=>{bad(()=>report(mut(m=>m.cables.C0.type='missing'),null),/REFERENCE missing/);bad(()=>report(mut(m=>m.cables.C0.cores={}),null),/SHAPE/);bad(()=>report(mut(m=>m.cableTypes.DC2.cores.p.type='missing'),null),/REFERENCE missing/);bad(()=>report(mut(m=>m.cables.C0.assignments.missing=clone(m.cables.C0.assignments.p)),null),/REFERENCE missing/)});
 test('C3-13',()=>{bad(()=>report(mut(m=>m.scenarios.M1.cableVoltages.C0.betweenCores['/p/n']={kind:'exact',maxAbsV:1}),null),/PAIR_ORDER/);bad(()=>report(mut(m=>m.scenarios.M1.cableVoltages.C0.betweenCores['/n/p'].ends=['n','p']),null),/SHAPE/);bad(()=>report(mut(m=>m.scenarios.M1.cableVoltages.C0.toEarth.unknown={kind:'exact',maxAbsV:1}),null),/REFERENCE unknown/);bad(()=>report(mut(m=>m.scenarios.M1.cableVoltages.C0.toEarth.p.maxAbsV=-1),null),/NONNEGATIVE/)});
 test('C3-14',()=>{bad(()=>report(mut(m=>m.cableTypes.DC2.currentLimits.when.ambientC=[40,0]),null),/AMBIENT_RANGE/);bad(()=>report(mut(m=>m.scenarios.M1.cableConditions.C0.groupedCables=0),null),/POSITIVE_INTEGER/);bad(()=>report(mut(m=>m.scenarios.M1.cableConditions.missing={}),null),/REFERENCE missing/)});
 test('C3-15',()=>{const r=report(mut(m=>m.physical.cableRoutes.C0.pointsMm=[[0,0,0],[1000,0,0]])),old=report(F);assert.equal(r.base.lengths.C0,1);assert.deepEqual(r.cables,old.cables);assert.deepEqual(r.base.relations,old.base.relations)});
 test('C3-16',()=>{const x=mut(m=>{m.scenarios={};m.cables.C0.assignments.p.ends[1]=null});assert.equal(report(x,null),true);bad(()=>report(x),/SCENARIO/);bad(()=>report(mut(m=>m.scenarios.Other={...clone(m.scenarios.M1),cableConditions:{missing:{}}}),null),/REFERENCE missing/)});
 test('C3-17',()=>{const r=report(mut(m=>{m.scenarios.M1.cableVoltages.C0.betweenCores=Object.fromEntries(Object.entries(m.scenarios.M1.cableVoltages.C0.betweenCores).reverse());m.cableTypes.DC2.cores=Object.fromEntries(Object.entries(m.cableTypes.DC2.cores).reverse());m.cables=Object.fromEntries(Object.entries(m.cables).reverse())}));assert.deepEqual(r,report(F))});
 test('C3-18',()=>{const m=mut(m=>{m.cableTypes.DC2.cores=JSON.parse('{"__proto__":{"type":"Cu4"},"n":{"type":"Cu4"}}');for(const c of Object.values(m.cables)){Object.defineProperty(c.assignments,'__proto__',{value:c.assignments.p,enumerable:true,writable:true,configurable:true});delete c.assignments.p}for(const v of Object.values(m.scenarios.M1.cableVoltages)){v.toEarth=JSON.parse('{"__proto__":{"kind":"exact","maxAbsV":48},"n":{"kind":"exact","maxAbsV":0}}');v.betweenCores['/__proto__/n']=v.betweenCores['/n/p'];delete v.betweenCores['/n/p']}});const r=report(m);assert.equal(r.cables.C0.current['__proto__'].value,32);assert.equal(r.cables.C0.toEarth['__proto__'].verdict,'PASS')});
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]},stamp='2026-01-01T00:00:00.000Z';
 function admit(raw){const v=db.parseJson(raw);fields(v,['projects']);const es=dict(v.projects);if(es.length!==1)fail('ONE_PROJECT');report(es[0][1],null);return es[0]}
 const old=mut(m=>{m.name='Иной проект';m.cableTypes.DC2.currentLimits.maxCurrentA=40});
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P1:F}}),[t,g]=await make({entry:null,settings:{},library:{cableTypes:old.cableTypes},projects:{P1:old}});
 const raw=key({projects:{P1:db.readState(s,h,'/projects/P1')}}),before=db.snapshot(t),rev=db.revision(t);
 test('C3-19',()=>{assert.equal(admit(raw)[0],'P1');bad(()=>admit('{"projects":{"P":{},"\\u0050":{}}}'),/duplicate/i);bad(()=>admit(key({projects:{P1:mut(m=>m.cableTypes.DC2.insulationLimits.profile='missing')}})),/REFERENCE missing/);assert.deepEqual(db.snapshot(t),before);assert.equal(db.revision(t),rev)});
 const [,p]=admit(raw),ops=[{op:'test',path:'/projects',value:{P1:old}},{op:'add',path:'/projects/P2',value:p}];
 const cancelled=await db.preparePatch(t,g,ops,{timestamp:stamp});db.cancel(cancelled.stage);
 test('C3-20',()=>{assert.deepEqual(db.snapshot(t),before);assert.equal(db.revision(t),rev)});
 const stage=await db.preparePatch(t,g,ops,{timestamp:stamp}),head=db.commit(t,stage.stage),reopened=db.adoptStore(db.snapshot(t));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('C3-21',()=>{const x=db.readState(reopened,head,'/projects/P2');assert.deepEqual(x,F);assert.deepEqual(report(x),report(F));assert.deepEqual(db.readState(reopened,head,'/projects/P1'),old);assert.deepEqual(db.readState(reopened,head,'/library'),{cableTypes:old.cableTypes})});
 const after=db.snapshot(t),newRev=db.revision(t);await assert.rejects(db.preparePatch(t,head,ops,{timestamp:stamp}));
 test('C3-22',()=>{assert.deepEqual(db.snapshot(t),after);assert.equal(db.revision(t),newRev)});
 test('C3-23',()=>{const inline=clone(F);for(const c of Object.values(inline.cables)){const v=clone(inline.cableTypes[c.type]);delete c.type;Object.assign(c,v)}delete inline.cableTypes;const a=Buffer.byteLength(key(inline)),b=Buffer.byteLength(key(F));assert.ok(b<a);console.log('C3 SIZE inline='+a+' typed='+b+' saved='+(a-b))});
 test('C3-24',()=>{const r=report(mut(m=>{m.scenarios.M1.injectionsMa['/S/BAT+']=16000;m.scenarios.M1.injectionsMa['/S/BAT-']=-16000;m.scenarios.M1.injectionsMa['/H2/p']=0;m.scenarios.M1.injectionsMa['/H2/n']=0;m.cableTypes.DC2.currentLimits.when.maxLoadedCores=1}));assert.equal(r.cables.C2.loadedMin,0);assert.equal(r.cables.C2.loadedMax,0);assert.equal(r.cables.C2.applicable,true);assert.equal(r.cables.C2.current.p.value,0);assert.equal(r.cables.C2.current.p.verdict,'PASS');assert.equal(r.cables.C0.applicable,false)});
 test('C3-25',()=>{bad(()=>report(mut(m=>{m.cableTypes.Large={cores:Object.fromEntries(Array.from({length:64},(_,i)=>['k'+i,{type:'Cu4'}])),currentLimits:null,insulationLimits:null};for(let i=0;i<16;i++)m.cables['Extra'+i]={type:'Large',lengthM:null,assignments:{}}}),null),/PROFILE_LIMIT/)});
 test('C3-26',()=>{const r=report(mut(m=>{m.scenarios.M1.cableConditions.C0.ambientC=40;m.scenarios.M1.cableVoltages.C0.toEarth.p.maxAbsV=60}));assert.equal(r.cables.C0.applicable,true);assert.equal(r.cables.C0.toEarth.p.verdict,'PASS');assert.equal(r.cables.C0.current.p.verdict,'FAIL')});
 assert.equal(n,26);console.log('B2c.3 26/26 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
