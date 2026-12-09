'use strict';
// Finite C1B composition: S4 physical subjects + S5-B electrical evidence + C1A limits.
const db=require('./subject-runtime.cjs');
const {addressKey}=require('./identity.cjs');
const {dict,get,shape,own,fail,clone}=require('./hybrid-witness.cjs');
const {rat,binary,rational,zero,neg,add,mul,cmp,serial}=require('./hybrid-arithmetic.cjs');
const {analyze,validateElectrical}=require('./electrical-witness.cjs'),{deriveInventory}=require('./inventory-witness.cjs');
const {magnitudeEvidence,assess,profile,provenance}=require('./characteristic-evidence.cjs');
const {limitConjunction}=require('./characteristics-witness.cjs');
const key=JSON.stringify,bag=x=>x===undefined?{}:x,entries=x=>dict(bag(x)),sorted=xs=>[...xs].sort();
const basis=mode=>mode==='DC'?'DC_ABS':'AC_RMS',unknown=mode=>({basis:basis(mode),kind:'exact',square:null});
const isZero=x=>x!==null&&cmp(x,zero)===0n;
const moduleGroups={terminal:'terminals',fixed:'fixed',binding:'bindings',insulation:'insulation'};
const sectionTargets=['terminal','fixed','binding','contact'];
function project(p){
 db.assertJson(p);
 if(p.format!=='AES/research-s5-c1b')fail('FORMAT');
 const q=clone(p);q.format='AES/research-s5-b2';
 delete q.physical.markings;
 for(const [id] of dict(p.profiles))profile(p,id);
 for(const [id,s] of dict(p.sources)){provenance(p,id);if(s.kind==='document')delete q.sources[id]}
 // C6 carrier retains only physical shape. Every actual limit is strictly admitted
 // by C1A before removal, including unused definitions and contact modes.
 function strip(address,dst,quantity){
  assess(p,address,quantity,null,{},unknown('DC'));
  if(own(dst,'limits'))dst.limits={}
 }
 for(const [id,t] of dict(p.moduleTypes)){
  const dst=get(q.moduleTypes,id);
  for(const [kind,g] of Object.entries(moduleGroups))for(const [k,v] of entries(t[g]))
   strip(['moduleTypes',id,g,k],dst[g][k],kind==='insulation'?'workingVoltage':'current');
  for(const [k] of entries(t.behavior?.contacts))strip(['moduleTypes',id,'behavior','contacts',k],dst.behavior.contacts[k],'current')
 }
 for(const g of ['conductorTypes','cableTypes'])for(const [id] of dict(p[g]))strip([g,id],q[g][id],'current');
 function voltage(v,dst,mode){
  if(mode===null){if(!['DC_ABS','AC_RMS'].includes(v.basis))fail('VOLTAGE_BASIS')}
  else if(v.basis!==basis(mode))fail('VOLTAGE_BASIS');
  delete dst.basis
 }
 function cableVoltage(v,dst,mode){
  for(const g of ['toEarth','betweenCores'])for(const [k,x] of entries(v[g]))voltage(x,dst[g][k],mode)
 }
 for(const [id,s] of dict(p.scenarios)){
  const mode=s.profile===null?null:profile(p,s.profile).currentKind,t=q.scenarios[id];
  for(const [k,v] of entries(s.conditions))if(own(v,'sectionMm2')){
   if(!Array.isArray(v.target)||!sectionTargets.includes(v.target[0]))fail('SECTION_TARGET');
   if(v.sectionMm2!==null&&(!Number.isFinite(v.sectionMm2)||v.sectionMm2<=0))fail('SECTION_VALUE');
   delete t.conditions[k].sectionMm2
  }
  for(const [k,v] of entries(s.conductorVoltages))voltage(v,t.conductorVoltages[k],mode);
  for(const g of ['cableVoltages','internalCableVoltages'])for(const [k,v] of entries(s[g]))cableVoltage(v,t[g][k],mode)
 }
 return q
}
function physicalIndex(p,inv){
 const result=new Map(),relations=new Map(),cableOf=new Map();
 for(const x of Object.values(inv.wires)){result.set(key(x.address),x);relations.set(key(x.address),x)}
 for(const c of Object.values(inv.cables))for(const x of Object.values(c.cores)){
  result.set(key(x.address),x);cableOf.set(key(x.address),c);
  if(x.relation!==null)relations.set(key(x.relation),x)
 }
 function resolve(a){
  const [kind,...rest]=a,local=rest.at(-1),nodePath=rest.slice(0,-1);
  if(own(moduleGroups,kind)||kind==='contact'){
   const t=get(inv.nodes,key(nodePath)).type;
   return {definition:kind==='contact'?['moduleTypes',t,'behavior','contacts',local]:['moduleTypes',t,moduleGroups[kind],local],target:a}
  }
  if(['external','internal','core','internalCore'].includes(kind)){
   const x=result.get(key(a));if(!x)fail('PHYSICAL_SUBJECT');
   const cable=cableOf.get(key(a));
   return {definition:['conductorTypes',x.type],target:cable?cable.address:a,relation:own(x,'relation')?x.relation:a,cable}
  }
  if(['cableCore','internalCableCore','cablePair','internalCablePair'].includes(kind)){
   const pair=kind.endsWith('Pair'),internal=kind.startsWith('internal'),ca=[internal?'internalCable':'cable',...rest.slice(0,pair?-2:-1)],c=get(inv.cables,key(ca));
   return {definition:['cableTypes',c.type],target:ca,cable:c,relation:pair?null:get(c.cores,local).relation}
  }
  fail('PHYSICAL_SUBJECT')
 }
 return {resolve,relations}
}
function edgeEvidence(mode,world,relation){
 if(relation===null||!own(world.edges,key(relation)))return unknown(mode);
 const x=world.edges[key(relation)].currentA;
 return magnitudeEvidence(mode,mode==='DC'?[x[0],0]:x)
}
function scalarVoltage(mode,v){
 if(v?.value==null)return unknown(mode);
 const x=binary(v.value);
 return {basis:basis(mode),kind:v.kind,square:serial(mul(x,x))}
}
function terminalEvidence(ctx,address,old,incident){
 const {mode,g,axes,injectionsComplete,world}=ctx;
 if(mode==='DC')return magnitudeEvidence(mode,[old.valueMa===null?null:serial(rat(BigInt(old.valueMa),1000n)),0]);
 if(!g.complete||!injectionsComplete)return unknown(mode);
 const k=key(address.slice(1)),edges=incident.get(k)||[];
 if(!edges.length)return unknown(mode);
 const currents=edges.map(x=>world.edges[key(x.address)].currentA.map(rational).map(v=>v===null?null:key(x.ends[0])===k?neg(v):v));
 currents.push(axes.map(x=>x.inj(k)));
 if(currents.some(x=>x.some(v=>v===null)))return unknown(mode);
 const totals=[0,1].map(i=>currents.reduce((a,x)=>add(a,x[i]),zero));
 if(!totals.every(isZero))return unknown(mode);
 const nonzero=currents.filter(x=>!x.every(isZero));
 return nonzero.length===0?magnitudeEvidence(mode,[0,0]):nonzero.length===2?magnitudeEvidence(mode,nonzero[0]):unknown(mode)
}
function terminalSection(p,physical,index,a,env){
 const attach=get(physical.base.attachments,key(a.slice(1)));
 // Physical section comes from a single unambiguous attached conductor.
 const relation=attach.minEnds===1&&attach.maxEnds===1?index.relations.get(key(attach.known[0])):null;
 const section=relation?get(p.conductorTypes,relation.type).sectionMm2:null;
 if(env.sectionMm2!=null&&section!==null&&env.sectionMm2!==section)fail('SECTION_CONFLICT');
 return section
}
// Structural validity is not electrical acceptability. Validate the complete
// carrier (including unused definitions and observations in every scenario)
// without claiming any actual mode, certificate or selected equipment.
// Project marking convention, not a normative or as-built certification.
// Palette and default role mapping inherited from the control editor.
const markingPalette=Object.freeze({
 brown:['Коричневый','#824a26'],blue:['Голубой','#1879c1'],black:['Чёрный','#262b30'],
 grey:['Серый','#727d83'],pe:['Жёлто-зелёный','#418045'],red:['Красный','#c24639'],
 violet:['Фиолетовый','#8753a1'],orange:['Оранжевый','#b96713'],white:['Белый','#e8e8df']
});
const markingRoles=Object.freeze({L:'brown',L1:'brown',L2:'black',L3:'grey',N:'blue',PE:'pe',plus:'red',minus:'black',signal:'violet',other:'grey'});
function markingAllowed(role,color){
 return typeof color==='string'&&own(markingPalette,color)&&(role===null||typeof role==='string'&&own(markingRoles,role))&&
 (role==='PE'?color==='pe':role==='N'?color==='blue':color!=='pe')
}
function automaticMarking(role){
 if(typeof role!=='string'||!own(markingRoles,role))fail('MARKING_ROLE_UNKNOWN');
 return markingRoles[role]
}
function markingSubjects(inv){
 return new Map([...Object.values(inv.wires),...Object.values(inv.cables).flatMap(c=>Object.values(c.cores))].map(x=>[addressKey(x.address),x]))
}
function validateMarkings(p,inv){
 const subjects=markingSubjects(inv);
 if(own(p.physical,'markings')){
  const rows=dict(p.physical.markings);if(!rows.length)fail('MARKING_EMPTY');
  for(const [k,v] of rows){
   if(!subjects.has(k))fail('MARKING_TARGET');
   shape(v,['role','color']);
   if(!markingAllowed(v.role,v.color))fail('MARKING_COLOR_ROLE')
  }
 }
 return subjects
}
function validatedPhysical(p){
 const q=project(p),physical=validateElectrical(q,true),inventory=deriveInventory(p,physical.base.base),index=physicalIndex(p,inventory);
 for(const [,s] of dict(p.scenarios))for(const [,v] of entries(s.conditions))
  if(v.target[0]==='terminal'&&own(v,'sectionMm2'))terminalSection(p,physical,index,v.target,v);
 const subjects=validateMarkings(p,inventory);
 return {geometry:physical.geometry,inventory,markingChoices:[...subjects].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>({
  address:clone(x.address),type:x.type,assignment:x.assignment??null,marking:own(p.physical.markings??{},k)?clone(p.physical.markings[k]):null
 }))}
}
function validatedGeometry(p){return validatedPhysical(p).geometry}
function validateProject(p){validatedGeometry(p);return true}
function assessProject(p,scenario,choices=new Map(),admittedRows=new Map(),onEvidence=null){
 if(own(p.physical,'markings'))validatedGeometry(p);
 const q=project(p),s=get(p.scenarios,scenario),results=[];
 let inv,index;
 const conditions=new Map(entries(s.conditions).map(([,v])=>[key(v.target),v]));
 const electrical=analyze(q,scenario,choices,ctx=>{
  const {mode,physical,world,vs}=ctx,carrier=physical.base.base.network.worlds[ctx.index];
  if(JSON.stringify(carrier.modes)!==JSON.stringify(world.modes)){
   const a=Object.entries(carrier.modes).sort(),b=Object.entries(world.modes).sort();
   if(key(a)!==key(b))fail('WORLD_IDENTITY')
  }
  if(!inv){inv=deriveInventory(p,physical.base.base);index=physicalIndex(p,inv)}
  const loaded=new Map(),incident=new Map();
  for(const edge of ctx.g.edges)for(const a of edge.ends){
   const k=key(a);if(!incident.has(k))incident.set(k,[]);incident.get(k).push(edge)
  }
  for(const cable of Object.values(inv.cables)){
   let min=0,max=0;
   for(const core of Object.values(cable.cores)){
    const ev=edgeEvidence(mode,world,core.relation),x=rational(ev.square);
    if(x!==null&&cmp(x,zero)>0n){min++;max++}
    else if(ev.kind!=='exact'||x===null)max++
   }
   loaded.set(key(cable.address),{loadedMin:min,loadedMax:max})
  }
  const checks=Object.fromEntries(sorted(Object.keys(carrier.checks)).map(k=>{
   const a=JSON.parse(k),kind=a[0],old=carrier.checks[k],ref=index.resolve(a),env={...(conditions.get(key(ref.target))||{})};delete env.target;
   if(ref.cable)Object.assign(env,loaded.get(key(ref.cable.address)));
   if(kind==='terminal')env.sectionMm2=terminalSection(p,physical,index,a,env);
   const quantities=Object.fromEntries(sorted(Object.keys(old)).map(quantity=>{
    let ev;
    if(quantity==='current'){
     if(kind==='terminal')ev=terminalEvidence(ctx,a,old.current,incident);
     else if(kind==='contact'&&carrier.contacts[k]==='OPEN')ev=magnitudeEvidence(mode,[0,0]);
     else ev=edgeEvidence(mode,world,own(ref,'relation')?ref.relation:a)
    }else if(quantity==='workingVoltage'){
     const path=a.slice(1,-1),def=get(get(p.moduleTypes,ref.definition[1]).insulation,a.at(-1)),[u,v]=def.ends.map(t=>key([...path,t]));
     const coords=vs.map(x=>x.get(u,v));ev=magnitudeEvidence(mode,mode==='DC'?[coords[0],0]:coords)
    }else ev=scalarVoltage(mode,old[quantity]);
    return [quantity,assess(p,ref.definition,quantity,s.profile,env,ev,admittedRows)]
   }));
   return [k,{address:a,definition:ref.definition,environment:env,quantities,verdict:limitConjunction(Object.values(quantities).map(x=>x.verdict))}]
  }));
  const verdict=limitConjunction(Object.values(checks).map(x=>x.verdict));
  const result={modes:world.modes,compatibility:world.compatibility,checks,cables:Object.fromEntries([...loaded].sort()),verdict,existenceProven:false};
  if(onEvidence!==null)onEvidence({ctx,inventory:inv,index,result,contacts:carrier.contacts});
  results.push(result)
 },true);
 const verdicts=results.map(w=>w.verdict);
 return {profile:electrical.profile,mode:electrical.mode,worlds:results,verdict:verdicts.every(x=>x==='FAIL')?'FAIL':verdicts.every(x=>x==='PASS')?'PASS':'UNKNOWN',completeElectricalAssessment:false,scope:'conditional-physical-ratings'}
}
module.exports={assessProject,validateProject,validatedGeometry,validatedPhysical,markingPalette,markingRoles,markingAllowed,automaticMarking};
