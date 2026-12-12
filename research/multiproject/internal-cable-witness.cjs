'use strict';
// Finite internal cable profile: same C6 limit algebra, no second electrical graph.
const {admit:admitA,access,relative,externalAssessment,validateObservation,observation}=require('./mounting-witness.cjs');
const {admitB}=require('./hybrid-b-witness.cjs'),{evaluate}=require('./hybrid-c-witness.cjs'),{clone,dict,get,own,shape,fail}=require('./hybrid-witness.cjs');
const key=JSON.stringify,bag=x=>x===undefined?{}:x,entries=x=>dict(bag(x)),put=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,writable:true,configurable:true}),sorted=xs=>[...xs].sort(),conj=xs=>xs.includes('FAIL')?'FAIL':xs.length&&xs.every(x=>x==='PASS')?'PASS':'UNKNOWN';
const internal=v=>Array.isArray(v?.target)&&v.target[0]==='internalCable';
function project(p){
 if(p.format!=='AES/research-s4-b')fail('FORMAT');
 const a=clone(p);a.format='AES/research-s4-a';delete a.physical.internalLengths;delete a.physical.internalObservations;
 for(const t of Object.values(a.moduleTypes))delete t.internalCables;
 for(const s of Object.values(a.scenarios)){delete s.internalCableVoltages;if(own(s,'conditions'))s.conditions=Object.fromEntries(dict(s.conditions).filter(([,v])=>!internal(v)))}
 const q=admitA(a),addresses=new Map(),cableIds=new Map(),cables=new Map(),wires=new Map(),lengths=new Map(),observations=new Map();
 for(const [,v] of entries(p.physical.internalLengths)){
  shape(v,['target','lengthM']);const k=key(v.target);if(lengths.has(k))fail('DUPLICATE_LENGTH');
  if(v.lengthM!==null&&(!Number.isFinite(v.lengthM)||v.lengthM<0))fail('CABLE_LENGTH');lengths.set(k,v.lengthM)
 }
 for(const [,v] of entries(p.physical.internalObservations)){
  shape(v,['target','source','present'],['ends']);const k=key(v.target);if(observations.has(k))fail('DUPLICATE_OBSERVATION');
  const o=clone(v);delete o.target;validateObservation(p,o);observations.set(k,o)
 }
 for(const [,t] of dict(p.moduleTypes))for(const [,c] of entries(t.internalCables)){
  shape(c,['type','lengthM','assignments']);const ct=get(p.cableTypes,c.type);
  if(c.lengthM!==null&&(!Number.isFinite(c.lengthM)||c.lengthM<0))fail('CABLE_LENGTH');
  for(const [k,v] of dict(c.assignments)){
   get(ct.cores,k);shape(v,['ends']);if(!Array.isArray(v.ends)||v.ends.length!==2)fail('PAIR');
   for(const e of v.ends)if(e!==null){if(!Array.isArray(e)||!e.length)fail('OWNER_RELATIVE_END');relative(p,t,e)}
   if(v.ends.every(e=>e!==null)&&key(v.ends[0])===key(v.ends[1]))fail('SELF_EDGE')
  }
 }
 function fresh(o,k){while(own(o,k))k+='~';return k}
 function walk(owner,id){
  const t=get(p.moduleTypes,id);
  for(const [k,w] of entries(t.wires)){
   const address=['internal',...owner,k],id=key(address);
   wires.set(id,{address,owner,ends:w.ends.map(e=>[...owner,...e]),lengthM:lengths.has(id)?lengths.get(id):null})
  }
  for(const k of sorted(Object.keys(bag(t.internalCables)))){
   const c=t.internalCables[k],ct=get(p.cableTypes,c.type),address=['internalCable',...owner,k],ci=fresh(q.cables,'@'+key(address));
   const lengthM=lengths.has(key(address))?lengths.get(key(address)):c.lengthM;
   put(q.cables,ci,{type:c.type,lengthM});cableIds.set(key(address),ci);addresses.set(key(['cable',ci]),address);
   const cores={};
   for(const core of sorted(Object.keys(ct.cores))){
    const ca=['internalCore',...owner,k,core];addresses.set(key(['core',ci,core]),ca);addresses.set(key(['cableCore',ci,core]),['internalCableCore',...owner,k,core]);
    const v=own(c.assignments,core)?c.assignments[core]:null;
    const ends=v===null?null:v.ends.map(e=>e===null?null:[...owner,...e]);
    put(cores,core,{address:ca,ends});
    if(v!==null){
     const wi=fresh(q.conductors,'@'+key(ca));put(q.conductors,wi,{core:[ci,core],ends});addresses.set(key(['external',wi]),ca)
    }
   }
   const ks=sorted(Object.keys(ct.cores));for(let i=0;i<ks.length;i++)for(let j=i+1;j<ks.length;j++)addresses.set(key(['cablePair',ci,ks[i],ks[j]]),['internalCablePair',...owner,k,ks[i],ks[j]]);
   cables.set(key(address),{address,owner,type:c.type,lengthM,cores});
  }
  for(const k of sorted(Object.keys(bag(t.parts))))walk([...owner,k],t.parts[k].type)
 }
 for(const k of sorted(Object.keys(p.nodes)))walk([k],p.nodes[k].type);
 for(const k of lengths.keys())if(!cables.has(k)&&!wires.has(k))fail('LENGTH_TARGET');
 const subjects=new Set([...wires.keys(),...[...cables.values()].flatMap(c=>Object.values(c.cores).map(v=>key(v.address)))]);
 for(const k of observations.keys())if(!subjects.has(k))fail('OBSERVATION_TARGET');
 for(const [id,s] of dict(p.scenarios)){
  const dst=q.scenarios[id];
  if(own(s,'conditions'))dst.conditions=Object.fromEntries(dict(s.conditions).map(([k,v])=>{
   if(!internal(v))return [k,clone(v)];const ci=cableIds.get(key(v.target));if(!ci)fail('CONDITION_TARGET');return [k,{...clone(v),target:['cable',ci]}]
  }));
  const seen=new Set();
  for(const [,v] of entries(s.internalCableVoltages)){
   shape(v,['target'],['toEarth','betweenCores']);const ci=cableIds.get(key(v.target));if(!ci)fail('VOLTAGE_TARGET');if(seen.has(ci))fail('DUPLICATE_VOLTAGE');seen.add(ci);
   if(!own(dst,'cableVoltages'))dst.cableVoltages={};const value=clone(v);delete value.target;put(dst.cableVoltages,ci,value)
  }
 }
 admitB(q);return {q,addresses,cables,a,wires,observations}
}
function report(p,scenario,choices=new Map(),onEvidence=null){
 const {q,addresses,cables,a,wires,observations}=project(p),network=evaluate(q,scenario,choices,onEvidence===null?null:(a,e)=>onEvidence(a,{...e,edges:e.edges.map(x=>({...x,address:addresses.get(key(x.address))||x.address}))})),translate=x=>addresses.get(key(x))||x;
 const remap=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[key(translate(JSON.parse(k))),v]));
 const paths=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,Object.fromEntries(Object.entries(v).map(([f,x])=>[f,['relations','wires','commonRelations','possibleRelations'].includes(f)?x.map(translate).sort((a,b)=>key(a).localeCompare(key(b))):x]))]));
 network.checks=remap(network.checks);network.relations=paths(network.relations);network.portConnectivity=paths(network.portConnectivity);
 for(const w of network.worlds){w.checks=remap(w.checks);w.reverse=remap(w.reverse);w.relations=paths(w.relations);w.portConnectivity=paths(w.portConnectivity)}
 const assess=(v,owner)=>{
  const o=observations.get(key(v.address)),endpoints=v.ends===null?[]:v.ends.map(e=>access(p,e,owner));
  return {endpoints,access:v.ends===null?'NOT_APPLICABLE':conj(endpoints.map(e=>e.verdict)),observed:observation(v,o),observedPresence:o&&o.source!==null?o.present:null}
 };
 const internalCables=Object.fromEntries([...cables].map(([k,c])=>[k,{...c,cores:Object.fromEntries(dict(c.cores).map(([id,v])=>{
  return [id,{...v,assignment:v.ends===null?'FREE':v.ends.some(e=>e===null)?'INCOMPLETE':'ASSIGNED',...assess(v,c.owner)}]
 }))}]));
 const internalWires=Object.fromEntries([...wires].map(([k,v])=>[k,{...v,...assess(v,v.owner)}]));
 return {network,external:externalAssessment(a),internalCables,internalWires,completeAsBuiltAssessment:false}
}
module.exports={project,report};
