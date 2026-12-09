'use strict';
// Finite internal cable profile: same C6 limit algebra, no second electrical graph.
const {admit:admitA,access,relative,externalAssessment,validateObservation,observation}=require('./mounting-witness.cjs');
const {evaluate}=require('./hybrid-c-witness.cjs'),{clone,dict,get,own,shape,fail}=require('./hybrid-witness.cjs');
const {addressKey,addressSegments}=require('./identity.cjs');
const key=JSON.stringify,bag=x=>x===undefined?{}:x,entries=x=>dict(bag(x)),put=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,writable:true,configurable:true}),sorted=xs=>[...xs].sort(),conj=xs=>xs.includes('FAIL')?'FAIL':xs.length&&xs.every(x=>x==='PASS')?'PASS':'UNKNOWN';
function project(p){
 if(p.format!=='AES/research-s4-b')fail('FORMAT');
 const a=clone(p);a.format='AES/research-s4-a';delete a.physical.internalLengths;delete a.physical.internalObservations;
 for(const t of Object.values(a.moduleTypes))delete t.internalCables;
 for(const s of Object.values(a.scenarios))delete s.internalCableVoltages;
 const cables=new Map(),wires=new Map(),lengths=bag(p.physical.internalLengths),observations=bag(p.physical.internalObservations);
 for(const [k,v] of dict(lengths)){
  addressSegments(k);shape(v,['lengthM']);
  if(v.lengthM!==null&&(!Number.isFinite(v.lengthM)||v.lengthM<0))fail('CABLE_LENGTH')
 }
 for(const [k,v] of dict(observations)){addressSegments(k);validateObservation(p,v)}
 for(const [,t] of dict(p.moduleTypes))for(const [,c] of entries(t.internalCables)){
  shape(c,['type','lengthM','assignments']);const ct=get(p.cableTypes,c.type);
  if(c.lengthM!==null&&(!Number.isFinite(c.lengthM)||c.lengthM<0))fail('CABLE_LENGTH');
  for(const [k,v] of dict(c.assignments)){
   get(ct.cores,k);shape(v,['ends']);if(!Array.isArray(v.ends)||v.ends.length!==2)fail('PAIR');
   for(const e of v.ends)if(e!==null){if(!Array.isArray(e)||!e.length)fail('OWNER_RELATIVE_END');relative(p,t,e)}
   if(v.ends.every(e=>e!==null)&&key(v.ends[0])===key(v.ends[1]))fail('SELF_EDGE')
  }
 }
 let count=0;
 function walk(owner,id,ancestors=new Set()){
  if(ancestors.has(id))fail('TYPE_CYCLE');if(++count>512)fail('PROFILE_LIMIT');
  const t=get(p.moduleTypes,id),next=new Set([...ancestors,id]);
  for(const [k,w] of entries(t.wires)){
   const address=['internal',...owner,k],id=key(address);
   wires.set(id,{address,owner,ends:w.ends.map(e=>[...owner,...e]),lengthM:own(lengths,addressKey(address))?lengths[addressKey(address)].lengthM:null})
  }
  for(const k of sorted(Object.keys(bag(t.internalCables)))){
   const c=t.internalCables[k],ct=get(p.cableTypes,c.type),address=['internalCable',...owner,k];
   const lk=addressKey(address),lengthM=own(lengths,lk)?lengths[lk].lengthM:c.lengthM;
   const cores={};
   for(const core of sorted(Object.keys(ct.cores))){
    const ca=['internalCore',...owner,k,core];
    const v=own(c.assignments,core)?c.assignments[core]:null;
    const ends=v===null?null:v.ends.map(e=>e===null?null:[...owner,...e]);
    put(cores,core,{address:ca,ends});
   }
   cables.set(key(address),{address,owner,type:c.type,lengthM,cores});
  }
  for(const k of sorted(Object.keys(bag(t.parts))))walk([...owner,k],t.parts[k].type,next)
 }
 for(const k of sorted(Object.keys(p.nodes)))walk([k],p.nodes[k].type);
 for(const k of Object.keys(lengths)){const id=key(addressSegments(k));if(!cables.has(id)&&!wires.has(id))fail('LENGTH_TARGET')}
 const subjects=new Set([...wires.keys(),...[...cables.values()].flatMap(c=>Object.values(c.cores).map(v=>key(v.address)))]);
 for(const k of Object.keys(observations))if(!subjects.has(key(addressSegments(k))))fail('OBSERVATION_TARGET');
 const runtime={internalCables:cables,internalVoltages:new Map(dict(p.scenarios).filter(([,s])=>own(s,'internalCableVoltages')).map(([id,s])=>[id,s.internalCableVoltages]))};
 const q=admitA(a,runtime);return {q,runtime,a,wires,observations}
}
function report(p,scenario,choices=new Map(),onEvidence=null){
 const {q,runtime,a,wires,observations}=project(p),cables=runtime.internalCables,network=evaluate(q,scenario,choices,onEvidence,runtime);
 const assess=(v,owner)=>{
  const o=observations[addressKey(v.address)],endpoints=v.ends===null?[]:v.ends.map(e=>access(p,e,owner));
  return {endpoints,access:v.ends===null?'NOT_APPLICABLE':conj(endpoints.map(e=>e.verdict)),observed:observation(v,o),observedPresence:o&&o.source!==null?o.present:null}
 };
 const internalCables=Object.fromEntries([...cables].map(([k,c])=>[k,{...c,cores:Object.fromEntries(dict(c.cores).map(([id,v])=>{
  return [id,{...v,assignment:v.ends===null?'FREE':v.ends.some(e=>e===null)?'INCOMPLETE':'ASSIGNED',...assess(v,c.owner)}]
 }))}]));
 const internalWires=Object.fromEntries([...wires].map(([k,v])=>[k,{...v,...assess(v,v.owner)}]));
 return {network,external:externalAssessment(a),internalCables,internalWires,completeAsBuiltAssessment:false}
}
module.exports={project,report};
