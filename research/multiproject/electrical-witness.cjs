'use strict';
// Finite project-linked DC/AC1 evidence; no physical solver or AC rating claim.
const {structuralGeometry}=require('./spatial-witness.cjs');
const {addressSegments,pairSegments}=require('./identity.cjs');
const {dict,get,shape,own,fail}=require('./hybrid-witness.cjs');
const {validateGroups}=require('./multipole-witness.cjs');
const key=JSON.stringify;
const finite=x=>x===null?null:typeof x==='number'&&Number.isFinite(x)?x:fail('AC_NUMBER');
const phasor=x=>Array.isArray(x)&&x.length===2&&own(x,0)&&own(x,1)?x.map(finite):fail('AC_PHASOR');
const flag=x=>{if(typeof x!=='boolean')fail('BOOLEAN')};
function admitElectrical(p,documentRatings=false){
 if(p.format!==(documentRatings?'AES/research-s5-c1b':'AES/research-s5-b2'))fail('FORMAT');
 for(const [id,f] of dict(p.profiles))if(['AC1','AC3'].includes(f.currentKind)){
  shape(f,['currentKind','description','source','frequencyHz']);
  if(typeof f.description!=='string'||f.source!=='synthetic'||!Number.isFinite(f.frequencyHz)||f.frequencyHz<=0)fail('AC_PROFILE');
 }
 for(const [id,s] of dict(p.scenarios))if(s.profile!==null&&['AC1','AC3'].includes(get(p.profiles,s.profile).currentKind)){
  const metadata=['conditions','conductorVoltages','cableVoltages','internalCableVoltages'];
  shape(s,['profile','topologyComplete','injectionsComplete','injectionsA','voltages'],documentRatings?metadata:[]);flag(s.topologyComplete);flag(s.injectionsComplete);
 }
 validateGroups(p)
}
function visitEvidence(p,s,vertices,onInjection,onVoltage){
 const mode=s.profile===null?null:get(p.profiles,s.profile).currentKind;
 if(!['DC','AC1','AC3'].includes(mode))return null;
 const dc=mode==='DC',terminal=a=>{
  if(!Array.isArray(a)||!vertices.has(key(a)))fail('ELECTRICAL_TERMINAL');return key(a)
 };
 for(const [id,v] of dict(dc?s.injectionsMa:s.injectionsA)){
  const a=terminal(addressSegments(id));
  if(dc&&v!==null&&!Number.isSafeInteger(v))fail('INTEGER');
  const value=dc?v:phasor(v);if(onInjection)onInjection(a,value,dc)
 }
 for(const [id,v] of dict(s.voltages)){
  const [a,b]=pairSegments(id).map(terminal);
  const value=dc?finite(v):phasor(v);if(onVoltage)onVoltage(id,a,b,value,dc)
 }
 return mode
}
// Structural admission checks every observation, without solving any mode.
function admitElectricalStructure(p){
 admitElectrical(p,true);
 const physical=structuralGeometry(p,{electrical:true,documentRatings:true,structuralOnly:true});
 const vertices=new Set(Object.keys(physical.geometry.terminals));
 for(const [,s] of dict(p.scenarios))visitEvidence(p,s,vertices);
 return physical
}
module.exports={admitElectricalStructure};
const {binary,rat,zero}=require('./hybrid-arithmetic.cjs');
function evidence(p,s,vertices){
 const inj=new Map(),volt=new Map(),exact=v=>v===null?null:binary(v);
 const mode=visitEvidence(p,s,vertices,
  (a,v,dc)=>inj.set(a,dc?[v===null?null:rat(BigInt(v),1000n),zero]:v.map(exact)),
  (id,a,b,v,dc)=>volt.set(id,{a,b,x:dc?[exact(v),zero]:v.map(exact)}));
 return mode===null?null:{mode,inj,volt,complete:s.injectionsComplete}
}
const {geometry}=require('./spatial-witness.cjs');
// Native mode analysis retains the complete engineering report.
function prepare(p,scenario,choices,documentRatings){
 admitElectrical(p,documentRatings);const graphs=[];
 if(scenario!==null)get(p.scenarios,scenario);
 const physical=geometry(p,scenario,choices,(assignment,g)=>graphs.push({assignment,g}),{electrical:true,documentRatings});
 if(!graphs.length)fail('GRAPH');
 const vertices=new Set(graphs[0].g.vertices.map(key)),ev=new Map(dict(p.scenarios).map(([k,v])=>[k,evidence(p,v,vertices)]));
 return {physical,graphs,vertices,ev}
}
const {bridgeCurrents}=require('./bridge-currents.cjs');
const {dcExact,phasorExact}=require('./power-witness.cjs');
const {occurrenceTypes}=require('./identity.cjs'),{neg,add,sub,mul,cmp,serial}=require('./hybrid-arithmetic.cjs'),{multiPower,modeLaws,obliquePower,obliqueNorm}=require('./multipole-witness.cjs');
const sort=xs=>[...xs].sort(),ordered=m=>Object.fromEntries(sort(m.keys()).map(k=>[k,m.get(k)]));
const isZero=x=>cmp(x,zero)===0n,opposite=x=>x===null?null:neg(x),serialPair=x=>x.map(serial);
const combine=xs=>xs.includes('FAIL')?'FAIL':xs.length&&xs.every(x=>x==='PASS')?'PASS':'UNKNOWN';
function voltageAxis(e,vertices,axis){
 const adj=new Map([...vertices].map(k=>[k,[]])),comp=new Map(),pot=new Map(),bad=new Set();
 for(const {a,b,x} of e.volt.values())if(x[axis]!==null){adj.get(a).push([b,neg(x[axis])]);adj.get(b).push([a,x[axis]])}
 for(const a of sort(vertices))if(!comp.has(a)){
  comp.set(a,a);pot.set(a,zero);const todo=[a];
  for(const u of todo)for(const [v,d] of adj.get(u)){
   const t=add(pot.get(u),d);
   if(!comp.has(v)){comp.set(v,a);pot.set(v,t);todo.push(v)}
   else if(cmp(t,pot.get(v))!==0n)bad.add(a)
  }
 }
 return {status:bad.size?'FAIL':e.volt.size&&[...e.volt.values()].some(v=>v.x[axis]!==null)?'PASS':'UNKNOWN',
  get(a,b){return comp.get(a)===comp.get(b)&&!bad.has(comp.get(a))?sub(pot.get(a),pot.get(b)):null}}
}
function currentAxis(g,e,axis){
 const adj=new Map(g.vertices.map(v=>[key(v),[]]));
 const complete=g.complete&&e.complete;
 const inj=v=>e.inj.has(v)?e.inj.get(v)[axis]:complete?zero:null;
 for(const x of g.edges){const [a,b]=x.ends.map(key),id=key(x.address),r={a,b,id};adj.get(a).push(r);adj.get(b).push(r)}
 const {currents:curr,components}=bridgeCurrents(adj,complete,inj,{zero,add,neg,isZero,id:e=>e.id});
 const balances=components.map(x=>({...x,sum:serial(x.sum)}));
 return {curr,balances,inj,status:combine(balances.map(x=>x.verdict))}
}
function boundaries(p){
 const m=new Map();
 for(const [address,id] of occurrenceTypes(p)){
  const path=JSON.parse(address),t=get(p.moduleTypes,id),ts=sort(Object.keys(t.terminals));
  // Only explicitly declared electrical boundaries of leaf two-terminal components.
  // Never identify a switch, a bus, or a multi-terminal converter as a load.
  const qs=Object.values(t.quantities||{}),declared=qs.some(q=>q.unit==='V'&&Array.isArray(q.across)&&key(sort(q.across))===key(ts))&&qs.some(q=>q.unit==='A'&&ts.includes(q.through));
  if(!own(t,'powerBoundaries')&&declared&&ts.length===2&&!Object.keys(t.parts||{}).length&&!Object.keys(t.fixed||{}).length&&!Object.keys(t.bindings||{}).length&&!Object.keys(t.wires||{}).length&&!Object.keys(t.behavior?.contacts||{}).length&&!Object.keys(t.internalCables||{}).length)
   m.set(key(path),ts.map(k=>[...path,k]));
 }
 return m
}
function analyze(p,scenario,choices=new Map(),onEvidence=null,documentRatings=false){
 const {physical,graphs,vertices,ev}=prepare(p,scenario,choices,documentRatings),s=get(p.scenarios,scenario),e=ev.get(scenario);
 if(e===null)fail('ELECTRICAL_PROFILE');
 const dc=e.mode==='DC',ac3=e.mode==='AC3',b=boundaries(p),vs=[0,1].map(i=>voltageAxis(e,vertices,i));
 const worlds=graphs.map(({assignment,g},index)=>{
  const axes=[0,1].map(i=>currentAxis(g,e,i)),curr=new Map(),powers=new Map();
  for(const x of g.edges){const id=key(x.address),v=axes.map(a=>a.curr.get(id)??null);
   curr.set(id,{ends:x.ends,currentA:serialPair(v),rmsA2:ac3?serial(obliqueNorm(v)):v.some(x=>x===null)?null:serial(add(mul(v[0],v[0]),mul(v[1],v[1])))})
  }
  for(const [id,ends] of b){
   const [a,z]=ends.map(key),u=vs.map(v=>v.get(a,z)),i=axes.map(v=>opposite(v.inj(a))),j=axes.map(v=>opposite(v.inj(z)));
   const balance=combine(i.map((x,k)=>x===null||j[k]===null?'UNKNOWN':isZero(add(x,j[k]))?'PASS':'FAIL'));
   const boundaryCurrent=i.map((x,k)=>x!==null&&j[k]!==null&&isZero(add(x,j[k]))?x:null);
   // Contradictory terminal injections forbid a two-terminal power claim.
   const power=balance==='FAIL'?null:dc?dcExact(u[0],boundaryCurrent[0]):ac3?obliquePower(u,boundaryCurrent):phasorExact('AC1',u,boundaryCurrent);
   powers.set(id,{ends,balance,voltageV:serialPair(u),currentIntoA:serialPair(boundaryCurrent),power})
  }
  const multipoles=multiPower(p,e,vs,axes),laws=modeLaws(p,e,vs,axes,g,assignment);
  const status=combine([...axes.map(a=>a.status),...vs.map(v=>v.status),...Array.from(powers.values(),v=>v.balance),...Object.values(multipoles).map(x=>x.verdict),...Object.values(laws).map(x=>x.verdict)]);
  const world={modes:ordered(assignment),topologyComplete:g.complete,balances:axes.map(a=>a.balances),edges:ordered(curr),boundaries:ordered(powers),multipoles,laws,voltageConsistency:vs.map(v=>v.status),compatibility:status==='FAIL'?'FAIL':'UNKNOWN',existenceProven:false};
  if(onEvidence!==null)onEvidence({assignment,g,axes,vs,physical,index,world,mode:e.mode,injectionsComplete:e.complete});
  return world
 });
 const x=worlds.map(w=>w.compatibility);
 return {profile:s.profile,mode:e.mode,...(ac3?{basis:'1,omega; omega=(-1+j*sqrt(3))/2'}:{}),frequencyHz:dc?null:get(p.profiles,s.profile).frequencyHz,worlds,compatibility:x.every(v=>v==='FAIL')?'FAIL':'UNKNOWN',completeElectricalAssessment:false}
}
Object.assign(module.exports,{analyze});
// NATIVE_RESEARCH_ONLY
function validateElectrical(p,documentRatings=false){
 return prepare(p,null,new Map(),documentRatings).physical
}
Object.assign(module.exports,{validateElectrical});

