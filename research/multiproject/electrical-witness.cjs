'use strict';
// Finite project-linked DC/AC1 evidence; no physical solver or AC rating claim.
const {geometry}=require('./spatial-witness.cjs');
const {addressSegments}=require('./identity.cjs');
const {bridgeCurrents}=require('./bridge-currents.cjs');
const {clone,dict,get,shape,own,fail}=require('./hybrid-witness.cjs');
const {binary,rat,zero,neg,add,sub,mul,cmp,serial}=require('./hybrid-arithmetic.cjs');
const {dcExact,phasorExact}=require('./power-witness.cjs');
const {validateGroups,multiPower,modeLaws,obliquePower,obliqueNorm}=require('./multipole-witness.cjs');
const key=JSON.stringify,sort=xs=>[...xs].sort(),ordered=m=>Object.fromEntries(sort(m.keys()).map(k=>[k,m.get(k)]));
const isZero=x=>cmp(x,zero)===0n,opposite=x=>x===null?null:neg(x),serialPair=x=>x.map(serial);
const combine=xs=>xs.includes('FAIL')?'FAIL':xs.length&&xs.every(x=>x==='PASS')?'PASS':'UNKNOWN';
const finite=x=>x===null?null:typeof x==='number'&&Number.isFinite(x)?binary(x):fail('AC_NUMBER');
const phasor=x=>Array.isArray(x)&&x.length===2&&own(x,0)&&own(x,1)?x.map(finite):fail('AC_PHASOR');
const flag=x=>{if(typeof x!=='boolean')fail('BOOLEAN')};
function project(p,carrierMetadata=false){
 if(p.format!=='AES/research-s5-b2')fail('FORMAT');
 const q=clone(p);q.format='AES/research-s4-d';
 for(const [id,f] of dict(p.profiles))if(['AC1','AC3'].includes(f.currentKind)){
  shape(f,['currentKind','description','source','frequencyHz']);
  if(typeof f.description!=='string'||f.source!=='synthetic'||!Number.isFinite(f.frequencyHz)||f.frequencyHz<=0)fail('AC_PROFILE');
  delete q.profiles[id];
 }
 for(const [id,s] of dict(p.scenarios))if(s.profile!==null&&['AC1','AC3'].includes(get(p.profiles,s.profile).currentKind)){
  const metadata=['conditions','conductorVoltages','cableVoltages','internalCableVoltages'];
  shape(s,['profile','topologyComplete','injectionsComplete','injectionsA','voltages'],carrierMetadata?metadata:[]);flag(s.topologyComplete);flag(s.injectionsComplete);
  // Detached topology carrier, NOT an AC-to-DC electrical conversion.
  q.scenarios[id]={profile:null,topologyComplete:s.topologyComplete,injectionsComplete:false,injectionsMa:{},voltages:{},...Object.fromEntries(metadata.filter(k=>carrierMetadata&&own(s,k)).map(k=>[k,clone(s[k])]))};
 }
 validateGroups(p,q);
 return q
}
function evidence(p,s,vertices){
 const mode=s.profile===null?null:get(p.profiles,s.profile).currentKind;
 if(!['DC','AC1','AC3'].includes(mode))return null;
 const dc=mode==='DC',inj=new Map(),volt=new Map(),terminal=a=>{
  if(!Array.isArray(a)||!vertices.has(key(a)))fail('ELECTRICAL_TERMINAL');return key(a)
 };
 for(const [id,v] of dict(dc?s.injectionsMa:s.injectionsA)){
  const a=terminal(addressSegments(id));
  if(dc&&v!==null&&!Number.isSafeInteger(v))fail('INTEGER');
  inj.set(a,dc?[v===null?null:rat(BigInt(v),1000n),zero]:phasor(v))
 }
 for(const [,v] of dict(s.voltages)){
  shape(v,['ends',dc?'valueV':'value']);if(!Array.isArray(v.ends)||v.ends.length!==2)fail('PAIR');
  const [a,b]=v.ends.map(terminal);if(a===b)fail('SELF_PAIR');
  const k=key(sort([a,b]));if(volt.has(k))fail('DUPLICATE_VOLTAGE');
  volt.set(k,{a,b,x:dc?[finite(v.valueV),zero]:phasor(v.value)})
 }
 return {mode,inj,volt,complete:s.injectionsComplete}
}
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
 function walk(path,id){
  const t=get(p.moduleTypes,id),ts=sort(Object.keys(t.terminals));
  // Only explicitly declared electrical boundaries of leaf two-terminal components.
  // Never identify a switch, a bus, or a multi-terminal converter as a load.
  const qs=Object.values(t.quantities||{}),declared=qs.some(q=>q.unit==='V'&&Array.isArray(q.across)&&key(sort(q.across))===key(ts))&&qs.some(q=>q.unit==='A'&&ts.includes(q.through));
  if(!own(t,'powerBoundaries')&&declared&&ts.length===2&&!Object.keys(t.parts||{}).length&&!Object.keys(t.fixed||{}).length&&!Object.keys(t.bindings||{}).length&&!Object.keys(t.wires||{}).length&&!Object.keys(t.behavior?.contacts||{}).length&&!Object.keys(t.internalCables||{}).length)
   m.set(key(path),ts.map(k=>[...path,k]));
  for(const [k,v] of dict(t.parts||{}))walk([...path,k],v.type)
 }
 for(const [k,n] of dict(p.nodes))walk([k],n.type);
 return m
}
// Common structural/observation preparation. Structural admission has no selected
// electrical scenario: use a fresh, detached null-profile probe only to obtain
// the existing physical carrier and all terminal identities. Never persist it.
function prepare(p,scenario,choices,carrierMetadata,structural=false){
 const q=project(p,carrierMetadata),graphs=[];
 if(structural){
  scenario='@structural';while(own(q.scenarios,scenario))scenario+='~';
  Object.defineProperty(q.scenarios,scenario,{value:{profile:null,topologyComplete:false,injectionsComplete:false,injectionsMa:{},voltages:{}},enumerable:true,writable:true,configurable:true})
 }else get(p.scenarios,scenario);
 const physical=geometry(q,scenario,choices,(assignment,g)=>graphs.push({assignment,g}));
 if(!graphs.length)fail('GRAPH');
 const vertices=new Set(graphs[0].g.vertices.map(key)),ev=new Map(dict(p.scenarios).map(([k,v])=>[k,evidence(p,v,vertices)]));
 return {physical,graphs,vertices,ev}
}
function validateElectrical(p,carrierMetadata=false){
 return prepare(p,null,new Map(),carrierMetadata,true).physical
}
function analyze(p,scenario,choices=new Map(),onEvidence=null,carrierMetadata=false){
 const {physical,graphs,vertices,ev}=prepare(p,scenario,choices,carrierMetadata),s=get(p.scenarios,scenario),e=ev.get(scenario);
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
module.exports={analyze,validateElectrical};
