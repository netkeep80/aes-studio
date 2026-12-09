'use strict';
// A derived inventory of declared physical instances, not a procurement or as-built list.
const {occurrenceTypes}=require('./identity.cjs');
const {dict,get,own,fail}=require('./hybrid-witness.cjs');
const key=JSON.stringify,sorted=o=>dict(o).sort(([a],[b])=>a<b?-1:a>b?1:0);
function inventoryItems(p,physical){
 const cables=new Map(),wires=new Map(),nodes=new Map();
 function put(m,a,v){const k=key(a);if(m.has(k))fail('INVENTORY_DUPLICATE');m.set(k,{address:a,...v})}
 for(const [k,type] of occurrenceTypes(p)){
  const a=JSON.parse(k),t=get(p.moduleTypes,type);
  put(nodes,a,{type,kind:Object.keys(t.parts||{}).length?'ASSEMBLY':'LEAF',root:a.length===1})
 }
 function core(address,type,ends){
  return {address,type,assignment:ends===null?'FREE':ends.some(e=>e===null)?'INCOMPLETE':'ASSIGNED',ends};
 }
 for(const [id,w] of sorted(p.conductors))put(wires,['external',id],{type:w.type,lengthM:w.lengthM??null,ends:w.ends})
 for(const [id,c] of sorted(p.cables)){
  const ct=get(p.cableTypes,c.type),cores=Object.fromEntries(sorted(ct.cores).map(([k,t])=>{
   const address=['core',id,k],a=own(c.assignments,k)?c.assignments[k]:null;
   return [k,core(address,t.type,a?a.ends:null)]
  }));
  put(cables,['cable',id],{type:c.type,lengthM:c.lengthM,cores})
 }
 for(const c of Object.values(physical.internalCables)){
  const ct=get(p.cableTypes,c.type),cores=Object.fromEntries(sorted(c.cores).map(([k,v])=>[k,core(v.address,get(ct.cores,k).type,v.ends)]));
  put(cables,c.address,{type:c.type,lengthM:c.lengthM,cores})
 }
 for(const w of Object.values(physical.internalWires)){
  const t=get(p.moduleTypes,nodes.get(key(w.owner)).type),def=get(t.wires,w.address.at(-1));
  put(wires,w.address,{type:def.type,lengthM:w.lengthM,ends:w.ends})
 }
 function ordered(m){return Object.fromEntries([...m].sort(([a],[b])=>a<b?-1:a>b?1:0))}
 return {nodes:ordered(nodes),cables:ordered(cables),wires:ordered(wires)}
}
const {zero,binary,add,serial}=require('./hybrid-arithmetic.cjs');
// Deliberately separate from admission; aggregate only on explicit report demand.
function inventorySummary(items){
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
 const c=Object.values(items.cables),w=Object.values(items.wires),n=Object.values(items.nodes),cores=c.flatMap(x=>Object.values(x.cores));
 const types=new Map();
 for(const x of n){if(!types.has(x.type))types.set(x.type,[]);types.get(x.type).push(x)}
 return {totals:{cables:totals(c),wires:totals(w),cores:{count:cores.length,assigned:cores.filter(x=>x.assignment==='ASSIGNED').length,incomplete:cores.filter(x=>x.assignment==='INCOMPLETE').length,free:cores.filter(x=>x.assignment==='FREE').length},
   nodes:{count:n.length,roots:n.filter(x=>x.root).length,assemblies:n.filter(x=>x.kind==='ASSEMBLY').length,leaves:n.filter(x=>x.kind==='LEAF').length}},
  byType:{cables:grouped(c),wires:grouped(w),nodes:Object.fromEntries([...types].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,{count:v.length,members:v.map(x=>x.address)}]))},
  }
}
module.exports={inventoryItems,inventorySummary};
// NATIVE_RESEARCH_ONLY
function deriveInventory(p,physical){
 const items=inventoryItems(p,physical);return {basis:'DECLARED_PROJECT',...items,...inventorySummary(items),completeAsBuiltAssessment:false,procurementComplete:false}
}
const {geometry}=require('./spatial-witness.cjs');
function inventory(p,scenario,choices=new Map()){
 return deriveInventory(p,geometry(p,scenario,choices).base.base)
}
Object.assign(module.exports,{deriveInventory,inventory});
