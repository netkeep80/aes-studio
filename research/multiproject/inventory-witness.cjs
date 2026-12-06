'use strict';
// A derived inventory of declared physical instances, not a procurement or as-built list.
const {geometry}=require('./spatial-witness.cjs');
const {dict,get,own,fail}=require('./hybrid-witness.cjs');
const {zero,binary,add,serial}=require('./hybrid-arithmetic.cjs');
const key=JSON.stringify,sorted=o=>dict(o).sort(([a],[b])=>a<b?-1:a>b?1:0);
function inventory(p,scenario,choices=new Map()){
 return deriveInventory(p,geometry(p,scenario,choices).base.base)
}
function deriveInventory(p,physical){
 const cables=new Map(),wires=new Map(),nodes=new Map(),assigned=new Map();
 function put(m,a,v){const k=key(a);if(m.has(k))fail('INVENTORY_DUPLICATE');m.set(k,{address:a,...v})}
 function walk(a,type){
  const t=get(p.moduleTypes,type);
  put(nodes,a,{type,kind:Object.keys(t.parts||{}).length?'ASSEMBLY':'LEAF',root:a.length===1});
  for(const [k,v] of sorted(t.parts||{}))walk([...a,k],v.type)
 }
 for(const [id,n] of sorted(p.nodes))walk([id],n.type);
 function core(address,type,ends,relation){
  return {address,type,assignment:ends===null?'FREE':ends.some(e=>e===null)?'INCOMPLETE':'ASSIGNED',ends,relation};
 }
 for(const [id,w] of sorted(p.conductors)){
  if(own(w,'core')){
   const k=key(w.core);if(assigned.has(k))fail('INVENTORY_DUPLICATE');assigned.set(k,{id,w})
  }else put(wires,['external',id],{type:w.type,lengthM:w.lengthM??null,ends:w.ends})
 }
 for(const [id,c] of sorted(p.cables)){
  const ct=get(p.cableTypes,c.type),cores=Object.fromEntries(sorted(ct.cores).map(([k,t])=>{
   const a=assigned.get(key([id,k]));
   return [k,core(['core',id,k],t.type,a?a.w.ends:null,a?['external',a.id]:null)]
  }));
  put(cables,['cable',id],{type:c.type,lengthM:c.lengthM,cores})
 }
 for(const c of Object.values(physical.internalCables)){
  const ct=get(p.cableTypes,c.type),cores=Object.fromEntries(sorted(c.cores).map(([k,v])=>[k,core(v.address,get(ct.cores,k).type,v.ends,v.ends===null?null:v.address)]));
  put(cables,c.address,{type:c.type,lengthM:c.lengthM,cores})
 }
 for(const w of Object.values(physical.internalWires)){
  const t=get(p.moduleTypes,nodes.get(key(w.owner)).type),def=get(t.wires,w.address.at(-1));
  put(wires,w.address,{type:def.type,lengthM:w.lengthM,ends:w.ends})
 }
 // These sums are exact for the stored finite binary64 values, not decimal metrology.
 function totals(rows){
  let known=zero,unknown=0;
  for(const r of rows)if(r.lengthM===null)unknown++;else known=add(known,binary(r.lengthM));
  return {count:rows.length,knownCount:rows.length-unknown,unknownCount:unknown,knownLengthM:serial(known),totalLengthM:unknown?null:serial(known)}
 }
 function grouped(rows){
  const m=new Map();for(const r of rows){if(!m.has(r.type))m.set(r.type,[]);m.get(r.type).push(r)}
  return Object.fromEntries([...m].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([t,rs])=>[t,{...totals(rs),members:rs.map(r=>r.address)}]))
 }
 function ordered(m){return Object.fromEntries([...m].sort(([a],[b])=>a<b?-1:a>b?1:0))}
 const c=Object.values(ordered(cables)),w=Object.values(ordered(wires)),n=Object.values(ordered(nodes)),cores=c.flatMap(x=>Object.values(x.cores));
 const types=new Map();
 for(const x of n){if(!types.has(x.type))types.set(x.type,[]);types.get(x.type).push(x)}
 return {basis:'DECLARED_PROJECT',nodes:ordered(nodes),cables:ordered(cables),wires:ordered(wires),
  totals:{cables:totals(c),wires:totals(w),cores:{count:cores.length,assigned:cores.filter(x=>x.assignment==='ASSIGNED').length,incomplete:cores.filter(x=>x.assignment==='INCOMPLETE').length,free:cores.filter(x=>x.assignment==='FREE').length},
   nodes:{count:n.length,roots:n.filter(x=>x.root).length,assemblies:n.filter(x=>x.kind==='ASSEMBLY').length,leaves:n.filter(x=>x.kind==='LEAF').length}},
  byType:{cables:grouped(c),wires:grouped(w),nodes:Object.fromEntries([...types].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,{count:v.length,members:v.map(x=>x.address)}]))},
  completeAsBuiltAssessment:false,procurementComplete:false}
}
module.exports={inventory,deriveInventory};
