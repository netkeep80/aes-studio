'use strict';
// B2c.6: one declared-limit algebra, preserving the existing passive graph oracle.
const {addressKey,addressSegments,occurrenceTypes}=require('./identity.cjs');
const {admitCable}=require('./cable-witness.cjs');
const key=JSON.stringify,clone=x=>JSON.parse(key(x)),own=(o,k)=>o!==null&&typeof o==='object'&&Object.hasOwn(o,k),fail=x=>{throw Error(x)};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fields=(x,req,opt=[])=>{if(!obj(x)||req.some(k=>!own(x,k))||Object.keys(x).some(k=>!req.includes(k)&&!opt.includes(k)))fail('SHAPE');return x};
const entries=x=>{if(!obj(x)||Object.keys(x).some(k=>!k.length))fail('DICT');return Object.entries(x)};
const get=(o,k)=>{if(typeof k!=='string'||!own(o,k))fail('REFERENCE '+String(k));return o[k]};
const num=x=>{if(!Number.isFinite(x))fail('NUMBER');return x},nn=x=>{if(num(x)<0)fail('NONNEGATIVE');return x};
const positiveInt=x=>{if(!Number.isSafeInteger(x)||x<=0)fail('POSITIVE_INTEGER');return x};
const str=x=>{if(typeof x!=='string'||!x.length)fail('STRING');return x};
const optional=(v,fn)=>{if(v!==null)fn(v)};
const bag=x=>x===undefined?{}:x, pairKey=(a,b)=>key([a,b].sort()),put=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,writable:true,configurable:true});
const Q={current:'A',workingVoltage:'V',voltageToEarth:'V',voltageBetweenCores:'V'};
const quantities={terminal:['current'],fixed:['current'],binding:['current'],insulation:['workingVoltage'],conductor:['current','voltageToEarth'],cable:['current','voltageToEarth','voltageBetweenCores']};
function supportsQuantity(kind,quantity){return own(quantities,kind)&&quantities[kind].includes(quantity)}
function validateRows(m,rows,kind,n=0,documented=false){
 const es=entries(rows);if(es.length>64)fail('LIMIT_ROWS');
 for(const [,r] of es){
  fields(r,['quantity','unit','max','profile','source','when',...(documented?['basis']:[])]);
  if(!supportsQuantity(kind,r.quantity)||r.unit!==Q[r.quantity])fail('QUANTITY_UNIT');
  optional(r.max,nn);get(m.profiles,r.profile);if(r.source!==null)get(m.sources,r.source);
  const w=fields(r.when,[],['ambientC',...(['conductor','cable'].includes(kind)?['installation']:[]),...(kind==='cable'&&r.quantity==='current'?['maxGroupedCables','maxLoadedCores']:[]),...(documented&&['terminal','fixed','binding'].includes(kind)&&r.quantity==='current'?['sectionMm2']:[])]);
  if(own(w,'ambientC')){if(!Array.isArray(w.ambientC)||w.ambientC.length!==2||num(w.ambientC[0])>num(w.ambientC[1]))fail('AMBIENT_RANGE')}
  if(own(w,'installation'))str(w.installation);
  if(own(w,'maxGroupedCables'))positiveInt(w.maxGroupedCables);
  if(own(w,'maxLoadedCores')&&positiveInt(w.maxLoadedCores)>n)fail('LOADED_CORES');
 }
}
function admitCharacteristics(m,runtime){
 if(!obj(m)||!runtime.behavior&&m.format!=='AES/research-b2c-4'||!own(m,'sources'))fail('FORMAT');
 const documented=runtime.documentRatings===true;
 if(!documented)for(const [,s] of entries(m.sources)){fields(s,['kind','reference']);if(s.kind!=='synthetic')fail('SOURCE_KIND');str(s.reference)}
 // The graph uses the source definitions. Rating rows are evaluated here,
 // not converted to a second project with null scalar limits.
 for(const [id,t] of entries(m.moduleTypes)){
  for(const [group,kind] of [['terminals','terminal'],['fixed','fixed'],['bindings','binding'],['insulation','insulation']])
   for(const [k,r] of entries(bag(t[group]))){
    if(group==='terminals'&&!own(r,'limits'))continue
    if(!documented)validateRows(m,r.limits,kind)
   }
 }
 for(const [id,t] of entries(m.conductorTypes)){if(!documented)validateRows(m,t.limits,'conductor')}
 for(const [id,t] of entries(m.cableTypes)){fields(t,['cores','limits']);if(!documented)validateRows(m,t.limits,'cable',entries(t.cores).length)}
 runtime={...runtime,occurrences:runtime.occurrences??occurrenceTypes(m),ratingRows:true};
 const admittedCable=admitCable(m,runtime);
 const targets=new Map(),subjects=new Map(),conductorSubjects=new Set();
 function target(a,kind){const k=key(a);if(targets.has(k))fail('TARGET_COLLISION');targets.set(k,kind);return k}
 function subject(a,rows,qs,condition,origin){const k=key(a);if(subjects.has(k))fail('SUBJECT_COLLISION');subjects.set(k,{rows:documented?{}:rows,qs,condition,origin});if(subjects.size>65536)fail('PROFILE_LIMIT')}
 function direct(a,kind,rows,origin){const k=target(a,kind);subject(a,rows,quantities[kind],k,origin);if(kind==='conductor')conductorSubjects.add(k)}
 for(const [address,id] of runtime.occurrences){
  const path=JSON.parse(address),t=get(m.moduleTypes,id);
  for(const [group,kind] of [['terminals','terminal'],['fixed','fixed'],['bindings','binding'],['insulation','insulation']])
   for(const [k,r] of entries(bag(t[group])))direct([kind,...path,k],kind,bag(r.limits),{group,kind,path,k});
  for(const [k,w] of entries(bag(t.wires)))direct(['internal',...path,k],'conductor',get(m.conductorTypes,w.type).limits,{kind:'internal',path,k});
 }
 for(const [k,c] of runtime.contacts??[]){
  if(!documented)validateRows(m,c.limits,'fixed');
  direct(JSON.parse(k),'fixed',c.limits,{kind:'contact',status:c.status})
 }
 for(const [id,w] of entries(m.conductors))direct(['external',id],'conductor',get(m.conductorTypes,w.type).limits,{kind:'external',id});
 function cable(address,c){
  const internal=address[0]==='internalCable',path=address.slice(1),coreKind=internal?'internalCore':'core',ratingKind=internal?'internalCableCore':'cableCore',pairKind=internal?'internalCablePair':'cablePair';
  const t=get(m.cableTypes,c.type),condition=target(address,'cable'),ks=Object.keys(t.cores).sort();
  for(const k of ks){
   const origin={kind:'core',address,core:[coreKind,...path,k],k};
   subject(origin.core,get(m.conductorTypes,t.cores[k].type).limits,quantities.conductor,condition,origin);
   subject([ratingKind,...path,k],t.limits,['current','voltageToEarth'],condition,origin)
  }
  for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++)subject([pairKind,...path,ks[i],ks[j]],t.limits,['voltageBetweenCores'],condition,{kind:'pair',address,a:ks[i],b:ks[j]})
 }
 for(const [id,c] of entries(m.cables))cable(['cable',id],c);
 for(const [id,c] of runtime.internalCables??[])cable(JSON.parse(id),c);
 const data=new Map();
 for(const [id,s] of entries(m.scenarios)){
  const conditions=bag(s.conditions),voltages=bag(s.conductorVoltages);
  for(const [id,v] of entries(conditions)){
   fields(v,[],['ambientC','installation','groupedCables',...(documented?['sectionMm2']:[])]);const kind=targets.get(key(addressSegments(id)));
   if(!kind)fail('CONDITION_TARGET');
   if(own(v,'ambientC'))optional(v.ambientC,num);
   if(own(v,'installation')){if(!['conductor','cable'].includes(kind))fail('CONDITION_FIELD');optional(v.installation,str)}
   if(own(v,'groupedCables')){if(kind!=='cable')fail('CONDITION_FIELD');optional(v.groupedCables,positiveInt)}
  }
  for(const [id,v] of entries(voltages)){
   fields(v,['kind','maxAbsV',...(documented?['basis']:[])]);const k=key(addressSegments(id));
   if(!conductorSubjects.has(k))fail('VOLTAGE_TARGET');
   if(!['exact','upperBound'].includes(v.kind))fail('EVIDENCE_KIND');optional(v.maxAbsV,nn)
  }
  data.set(id,{s,conditions,voltages})
 }
 return {cable:admittedCable,subjects,data}
}
module.exports={admitCharacteristics,validateRows,supportsQuantity};
const {analyzeCable}=require('./cable-witness.cjs'),{withinCurrent}=require('./integrated-witness.cjs');
function applicability(r,profile,env,extraStates=[]){
 const states=[profile===null?null:profile===r.profile,...extraStates],w=r.when;
 if(own(w,'ambientC'))states.push(env.ambientC==null?null:env.ambientC>=w.ambientC[0]&&env.ambientC<=w.ambientC[1]);
 if(own(w,'installation'))states.push(env.installation==null?null:env.installation===w.installation);
 if(own(w,'maxGroupedCables'))states.push(env.groupedCables==null?null:env.groupedCables<=w.maxGroupedCables);
 if(own(w,'maxLoadedCores'))states.push(env.loadedMin>w.maxLoadedCores?false:env.loadedMax<=w.maxLoadedCores?true:null);
 return states.includes(false)?false:states.includes(null)?null:true
}
function limitVerdict(applies,admitted,atMost,kind){
 if(applies===false)return 'NOT_APPLICABLE';
 if(applies!==true||admitted!==true||atMost===null)return 'UNKNOWN';
 if(kind==='lowerBound')return atMost?'UNKNOWN':'FAIL';
 return atMost?'PASS':kind==='exact'?'FAIL':'UNKNOWN'
}
function limitConjunction(verdicts){
 const active=verdicts.filter(v=>v!=='NOT_APPLICABLE');
 return active.includes('FAIL')?'FAIL':active.length&&active.every(v=>v==='PASS')?'PASS':'UNKNOWN'
}
function compareRow(r,profile,env,evidence){
 const applies=applicability(r,profile,env),value=evidence?.value??null,kind=evidence?.kind??'exact';
 const atMost=r.max===null||value===null?null:evidence?.ma==null?value<=r.max:withinCurrent(evidence.ma,r.max);
 const verdict=limitVerdict(applies,r.source!==null,atMost,kind);
 return {applicability:applies,verdict,source:r.source,max:r.max,value,kind,unit:r.unit}
}
function check(rows,quantity,profile,env,evidence){
 const results=Object.fromEntries(entries(rows).filter(([,r])=>r.quantity===quantity).map(([id,r])=>[id,compareRow(r,profile,env,evidence)]));
 return {value:evidence?.value??null,...(quantity==='current'?{valueMa:evidence?.ma??null}:{}),kind:evidence?.kind??'exact',unit:Q[quantity],verdict:limitConjunction(Object.values(results).map(r=>r.verdict)),rows:results}
}
function prepareCharacteristics(m,runtime={}){
 const {cable,subjects,data}=admitCharacteristics(m,runtime),evaluate=analyzeCable(cable);
 return function analyze(mode,onEvidence=null){
 const d=mode===null?{s:{profile:null},conditions:{},voltages:{}}:data.get(mode);if(!d)fail('SCENARIO');
 const r=evaluate(mode,onEvidence),base=r.base,checks=Object.create(null),verdicts=[];let count=0;
 const exact=(value,ma)=>({kind:'exact',value:value==null?null:Math.abs(value),ma});
 for(const [k,x] of subjects){
  const o=x.origin,env={...(d.conditions[addressKey(JSON.parse(x.condition))]||{})},result={};
  const cable=o.address?(o.address[0]==='cable'?r.cables[o.address[1]]:r.internalCables[key(o.address)]):null;
  if(cable){env.loadedMin=cable.loadedMin;env.loadedMax=cable.loadedMax}
  for(const quantity of x.qs){
   let evidence;
   if(o.kind==='core'){
    const a=quantity==='current'?cable.current[o.k]:cable.toEarth[o.k];evidence={value:a.value,kind:a.kind,...(quantity==='current'?{ma:base.currentMa[key(o.core)]??null}:{})}
   }else if(o.kind==='pair'){const a=cable.betweenCores[pairKey(o.a,o.b)];evidence={value:a.value,kind:a.kind}}
   else if(quantity==='voltageToEarth'){const v=d.voltages[addressKey(JSON.parse(k))];if(v)evidence={kind:v.kind,value:v.maxAbsV}}
   else if(o.kind==='terminal')evidence=exact(base.terminalCurrent[key([...o.path,o.k])].value,base.terminalCurrentMa[key([...o.path,o.k])]);
   else if(o.kind==='insulation')evidence=exact(base.voltage[k].value);
   else if(o.kind==='contact'&&o.status==='OPEN')evidence=exact(0,'0');
   else evidence=exact(base.current[k].value,base.currentMa[k]);
   count+=1+Object.keys(x.rows).length;if(count>200000)fail('PROFILE_LIMIT');
   result[quantity]=check(x.rows,quantity,d.s.profile,env,evidence);verdicts.push(result[quantity].verdict)
  }
  checks[k]=result
 }
 return {relations:base.relations,separation:base.separation,reverse:base.reverse,portConnectivity:base.portConnectivity,balances:base.balances,lengths:base.lengths,conductorLengths:base.conductorLengths,checks,checked:verdicts.includes('FAIL')?'FAIL':verdicts.length&&verdicts.every(v=>v==='PASS')&&base.balances.every(v=>v==='PASS')?'PASS':'UNKNOWN',completeElectricalAssessment:false,scope:'declared-physical-characteristics'}
 }
}
Object.assign(module.exports,{prepareCharacteristics,check,applicability,limitVerdict,limitConjunction});
// NATIVE_RESEARCH_ONLY
function run(m,mode='M1',onEvidence=null,runtime={}){const analyze=prepareCharacteristics(m,runtime);return mode===null?true:analyze(mode,onEvidence)}
Object.assign(module.exports,{run});
if(require.main===module)(async()=>{
 const assert=require('node:assert/strict'),db=require('./subject-runtime.cjs'),F=require('./characteristics-project.json');
 const {planDefinitions,blank:oldBlank}=require('./closure-witness.cjs'),{report}=require('./cable-witness.cjs'),old=require('./port-project.json');
 const kinds=['sources','profiles','conductorTypes','cableTypes','moduleTypes'];
const blank=()=>({...oldBlank(),format:'AES/research-b2c-4',sources:{},cableTypes:{}});
function references(kind,v){
 const out=[],add=(kind,o,field)=>out.push({kind,o,field}),rows=o=>{for(const [,r] of entries(bag(o.limits))){add('profiles',r,'profile');if(r.source!==null)add('sources',r,'source')}};
 if(kind==='conductorTypes'||kind==='cableTypes')rows(v);
 if(kind==='cableTypes')for(const [,c] of entries(v.cores))add('conductorTypes',c,'type');
 if(kind==='moduleTypes'){
  for(const [,p] of entries(bag(v.parts)))add('moduleTypes',p,'type');
  for(const [,w] of entries(bag(v.wires)))add('conductorTypes',w,'type');
  for(const g of ['terminals','fixed','bindings','insulation'])for(const [,r] of entries(bag(v[g])))rows(r)
 }
 return out
}
function equal(a,b,kind){const aStrict=require('node:assert/strict');try{aStrict.deepEqual(a,b);return true}catch{return false}}
function include(local,source,kind,root){return planDefinitions(local,source,kind,root,{kinds,blank,validate:p=>run(p,null),refs:references,equal})}
function apply(m,p,id){
 const x=clone(m);if(own(x.cables,id))fail('INSTANCE_OCCUPIED');
 for(const k of kinds)for(const [id,v] of entries(p.added[k])){if(own(x[k],id))fail('LOCAL_OCCUPIED');put(x[k],id,clone(v))}
 put(x.cables,id,{type:p.root,lengthM:null,assignments:{}});run(x,null);return x
}
const e=(...p)=>key(p),mut=(f,m=F)=>{const x=clone(m);f(x);return x},bad=(fn,re)=>assert.throws(fn,re);
const C=(r,a,q='current')=>r.checks[key(a)][q], V=(r,a,q='current')=>C(r,a,q).verdict;
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}

 test('C6-01',()=>{const r=run(F);assert.equal(V(r,['fixed','P','M','F0']),'FAIL');assert.equal(V(r,['fixed','P','M','F1']),'PASS');assert.equal(V(r,['terminal','P','M','a']),'PASS');assert.equal(V(r,['binding','P','pIn']),'PASS');assert.equal(V(r,['insulation','P','M','D1'],'workingVoltage'),'PASS');assert.equal(V(r,['cableCore','C0','p']),'FAIL');assert.equal(V(r,['core','C0','p']),'PASS');assert.equal(V(r,['cablePair','C0','n','p'],'voltageBetweenCores'),'PASS');assert.equal(r.checked,'FAIL');assert.equal(r.completeElectricalAssessment,false)});
 test('C6-02',()=>{const r=run(F),v=report(old,'M1');for(const k of ['relations','separation','reverse','portConnectivity','balances','lengths','conductorLengths'])assert.deepEqual(r[k],v.base[k]);assert.equal(C(r,['fixed','P','M','F0']).rows.L1.value,32)});
 test('C6-03',()=>{const r=run(mut(m=>delete m.scenarios.M1.conditions['/fixed/P/M/F0']));assert.equal(C(r,['fixed','P','M','F0']).rows.L1.applicability,null);assert.equal(V(r,['fixed','P','M','F0']),'UNKNOWN');assert.equal(V(r,['fixed','P','N','F0']),'FAIL');assert.equal(r.checked,'FAIL')});
 test('C6-04',()=>{const r=run(mut(m=>m.scenarios.M1.conditions['/fixed/P/M/F0'].ambientC=51));assert.equal(C(r,['fixed','P','M','F0']).rows.L1.verdict,'NOT_APPLICABLE');assert.equal(V(r,['fixed','P','M','F0']),'UNKNOWN')});
 test('C6-05',()=>{const r=run(mut(m=>{const x=m.moduleTypes.Cross.fixed.F0.limits;x.L2={...clone(x.L1),max:40,when:{}}}));assert.equal(C(r,['fixed','P','M','F0']).rows.L2.verdict,'PASS');assert.equal(V(r,['fixed','P','M','F0']),'FAIL')});
 test('C6-06',()=>{const r=run(mut(m=>{const x=m.moduleTypes.Cross.fixed.F0.limits;x.L2={...clone(x.L1),max:40,when:{}};delete m.scenarios.M1.conditions['/fixed/P/M/F0']}));assert.equal(V(r,['fixed','P','M','F0']),'UNKNOWN');assert.equal(C(r,['fixed','P','M','F0']).rows.L2.verdict,'PASS')});
 test('C6-07',()=>{const r=run(mut(m=>m.moduleTypes.Cross.fixed.F0.limits.L1.source=null));assert.equal(V(r,['fixed','P','M','F0']),'UNKNOWN');assert.equal(r.checked,'FAIL')});
 test('C6-08',()=>{const r=run(mut(m=>m.moduleTypes.Cross.fixed.F0.limits.L1.max=null));assert.equal(V(r,['fixed','P','M','F0']),'UNKNOWN');assert.equal(C(r,['fixed','P','M','F0']).rows.L1.value,32)});
 test('C6-09',()=>{const r=run(mut(m=>m.scenarios.M1.profile=null));assert.equal(r.checked,'UNKNOWN');assert.equal(C(r,['cableCore','C0','p']).rows.I1.applicability,null)});
 test('C6-10',()=>{const r=run(mut(m=>{m.scenarios.M1.conditions['/cable/C0'].groupedCables=2}));assert.equal(V(r,['cableCore','C0','p']),'UNKNOWN');assert.equal(C(r,['cableCore','C0','p']).rows.I1.applicability,false);assert.equal(V(r,['core','C0','p']),'PASS')});
 test('C6-11',()=>{const r=run(mut(m=>{m.scenarios.M1.cableVoltages.C0.toEarth.p={kind:'upperBound',maxAbsV:65}}));assert.equal(V(r,['cableCore','C0','p'],'voltageToEarth'),'UNKNOWN');assert.equal(V(r,['core','C0','p'],'voltageToEarth'),'PASS')});
 test('C6-12',()=>{const r=run(mut(m=>{m.scenarios.M1.cableVoltages.C0.toEarth.p.maxAbsV=75}));assert.equal(V(r,['cableCore','C0','p'],'voltageToEarth'),'FAIL');assert.equal(V(r,['core','C0','p'],'voltageToEarth'),'FAIL')});
 test('C6-13',()=>{const r=run(mut(m=>{m.cableTypes.DC2.cores.PE={type:'Cu4'}}));assert.equal(C(r,['cableCore','C0','p']).rows.I1.applicability,null);assert.equal(V(r,['core','C0','PE'],'voltageToEarth'),'UNKNOWN')});
 test('C6-14',()=>{const r=run(mut(m=>{m.moduleTypes.Extra={ports:{},terminals:{a:{},b:{}}};m.nodes.X={type:'Extra'};m.conductors.W={type:'Cu4',ends:[['X','a'],['X','b']]};m.scenarios.M1.conductorVoltages['/external/W']={kind:'exact',maxAbsV:80}}));assert.equal(V(r,['external','W'],'voltageToEarth'),'FAIL');assert.equal(V(r,['external','W']),'PASS')});
 test('C6-15',()=>{const r=run(mut(m=>{m.moduleTypes.Pin={ports:{},terminals:{t:{}}};m.moduleTypes.Extra={ports:{},terminals:{},parts:{a:{type:'Pin'},b:{type:'Pin'}},wires:{W:{type:'Cu4',ends:[['a','t'],['b','t']]}}};m.nodes.X={type:'Extra'};m.scenarios.M1.conductorVoltages['/internal/X/W']={kind:'upperBound',maxAbsV:60}}));assert.equal(V(r,['internal','X','W'],'voltageToEarth'),'PASS');assert.equal(V(r,['internal','X','W']),'PASS')});
 test('C6-16',()=>{assert.equal(V(run(F),['terminal','S','PV+']),'UNKNOWN');assert.equal(V(run(F),['core','C0','p'],'voltageToEarth'),'PASS');assert.equal(run(blank(),null),true)});
 test('C6-17',()=>{bad(()=>run(mut(m=>m.moduleTypes.Cross.fixed.F0.limits.L1.unit='V'),null),/QUANTITY_UNIT/);bad(()=>run(mut(m=>m.moduleTypes.Cross.fixed.F0.limits.L1.source='missing'),null),/REFERENCE missing/);bad(()=>run(mut(m=>m.cableTypes.DC2.limits.I1.when.maxLoadedCores=3),null),/LOADED_CORES/);bad(()=>run(mut(m=>m.conductorTypes.Cu4.limits.U1.quantity='voltageBetweenCores'),null),/QUANTITY_UNIT/)});
 test('C6-18',()=>{bad(()=>run(mut(m=>m.scenarios.M1.conditions['/fixed/P/M/missing']=clone(m.scenarios.M1.conditions['/fixed/P/M/F0'])),null),/CONDITION_TARGET/);bad(()=>run(mut(m=>m.scenarios.M1.conditions.copy=clone(m.scenarios.M1.conditions['/fixed/P/M/F0'])),null),/IDENTITY_ADDRESS/);bad(()=>run(mut(m=>m.scenarios.M1.conductorVoltages['/external/WP0']={kind:'exact',maxAbsV:5}),null),/VOLTAGE_TARGET/)});
 test('C6-19',()=>{bad(()=>run(mut(m=>m.cableTypes.DC2.currentLimits=null),null),/SHAPE/);bad(()=>run(old,null),/FORMAT/);bad(()=>run(mut(m=>m.scenarios.M1.cableConditions={}),null),/SHAPE/);bad(()=>run(mut(m=>m.sources.SYN.kind='passport'),null),/SOURCE_KIND/)});
 test('C6-20',()=>{const src=mut(m=>m.sources.SYN.reference='Другой синтетический источник'),p=include(F,src,'cableTypes','DC2');assert.equal(p.root,'DC2~1');assert.equal(p.mapping.sources.SYN,'SYN~1');assert.equal(p.mapping.conductorTypes.Cu4,'Cu4~1');assert.equal(p.added.cableTypes['DC2~1'].limits.I1.source,'SYN~1');assert.equal(p.added.conductorTypes['Cu4~1'].limits.U1.source,'SYN~1');const x=apply(F,p,'C3');assert.deepEqual(x.sources.SYN,F.sources.SYN);const p2=include(x,src,'cableTypes','DC2');for(const k of kinds)assert.deepEqual(Object.keys(p2.added[k]),[]);assert.equal(p2.root,'DC2~1')});
 test('C6-21',()=>{const src=mut(m=>m.sources.SYN.reference='Другой источник'),p=include(F,src,'moduleTypes','Cabinet');assert.equal(p.root,'Cabinet~1');assert.equal(p.added.moduleTypes['Cross~1'].fixed.F0.limits.L1.source,'SYN~1');assert.equal(p.added.moduleTypes['Cabinet~1'].bindings.pIn.limits.L1.source,'SYN~1');assert.equal(Object.keys(p.added.cableTypes).length,0)});
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]},stamp='2026-01-01T00:00:00.000Z';
 function admit(raw){const x=db.parseJson(raw);fields(x,['projects']);const es=entries(x.projects);if(es.length!==1)fail('ONE_PROJECT');run(es[0][1],null);return es[0][1]}
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P1:F}}),[t,g]=await make({entry:null,settings:{},library:{},projects:{P1:blank()}});
 const p=admit(key({projects:{P1:db.readState(s,h,'/projects/P1')}})),ops=[{op:'test',path:'/projects',value:{P1:blank()}},{op:'add',path:'/projects/P2',value:p}],before=db.snapshot(t),rev=db.revision(t);
 test('C6-22',()=>{bad(()=>admit('{"projects":{"P":{},"\\u0050":{}}}'),/duplicate/i);bad(()=>admit(key({projects:[F]})),/DICT/);assert.deepEqual(db.snapshot(t),before)});
 const cancel=await db.preparePatch(t,g,ops,{timestamp:stamp});db.cancel(cancel.stage);test('C6-23',()=>{assert.deepEqual(db.snapshot(t),before);assert.equal(db.revision(t),rev)});
 const st=await db.preparePatch(t,g,ops,{timestamp:stamp}),head=db.commit(t,st.stage),reopened=db.adoptStore(db.snapshot(t));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('C6-24',()=>{assert.deepEqual(db.readState(reopened,head,'/projects/P2'),F);assert.deepEqual(run(db.readState(reopened,head,'/projects/P2')),run(F));assert.deepEqual(db.readState(reopened,head,'/projects/P1'),blank())});
 const after=db.snapshot(t),newRev=db.revision(t);await assert.rejects(db.preparePatch(t,head,ops,{timestamp:stamp}));test('C6-25',()=>{assert.deepEqual(db.snapshot(t),after);assert.equal(db.revision(t),newRev)});
 test('C6-26',()=>{const r=run(mut(m=>m.moduleTypes.Cross.fixed.F0.limits={}));assert.deepEqual(C(r,['fixed','P','M','F0']),{value:32,valueMa:'32000',kind:'exact',unit:'A',verdict:'UNKNOWN',rows:{}});assert.equal(C(r,['terminal','P','pIn']).value,32)});
 test('C6-27',()=>{const r=run(mut(m=>{m.scenarios.M1.profile=null;m.scenarios.M1.conditions['/fixed/P/M/F0'].ambientC=51}));assert.equal(C(r,['fixed','P','M','F0']).rows.L1.applicability,false);assert.equal(C(r,['fixed','P','N','F0']).rows.L1.applicability,null);assert.equal(r.checked,'UNKNOWN')});
 const source=mut(m=>m.sources.SYN.reference='Независимый контрольный источник'),plan=include(F,source,'cableTypes','DC2'),installed=apply(F,plan,'C3');
 const library=Object.fromEntries(kinds.map(k=>[k,source[k]])),[u,uh]=await make({entry:null,settings:{},library,projects:{P1:F,P2:blank()}});
 const additions=kinds.flatMap(k=>entries(plan.added[k]).map(([id,v])=>({op:'add',path:'/projects/P1/'+k+'/'+id.replace(/~/g,'~0').replace(/\//g,'~1'),value:v})));
 const inc=[{op:'test',path:'/projects/P1',value:F},{op:'test',path:'/library',value:library},...additions,{op:'add',path:'/projects/P1/cables/C3',value:installed.cables.C3}];
 const prior=db.snapshot(u),priorRev=db.revision(u),cancelInc=await db.preparePatch(u,uh,inc,{timestamp:stamp});db.cancel(cancelInc.stage);
 test('C6-28',()=>{assert.deepEqual(db.snapshot(u),prior);assert.equal(db.revision(u),priorRev)});
 const incStage=await db.preparePatch(u,uh,inc,{timestamp:stamp}),newHead=db.commit(u,incStage.stage),opened=db.adoptStore(db.snapshot(u));assert.equal((await db.openDatabase(opened,newHead)).status,'complete');
 test('C6-29',()=>{assert.deepEqual(db.readState(opened,newHead,'/projects/P1'),installed);assert.deepEqual(db.readState(opened,newHead,'/library'),library);assert.deepEqual(db.readState(opened,newHead,'/projects/P2'),blank());assert.deepEqual(run(db.readState(opened,newHead,'/projects/P1')),run(installed));assert.equal(installed.cableTypes['DC2~1'].limits.I1.source,'SYN~1')});
 const incAfter=db.snapshot(u),incRev=db.revision(u);await assert.rejects(db.preparePatch(u,newHead,inc,{timestamp:stamp}));test('C6-30',()=>{assert.deepEqual(db.snapshot(u),incAfter);assert.equal(db.revision(u),incRev)});
 assert.equal(n,30);console.log('B2c.6 30/30 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
