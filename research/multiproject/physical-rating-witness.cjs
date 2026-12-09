'use strict';
// Finite C1B composition: S4 physical subjects + S5-B electrical evidence + C1A limits.
const db=require('./subject-runtime.cjs');
const {addressKey,addressSegments}=require('./identity.cjs');
const {dict,get,shape,own,fail,clone}=require('./hybrid-witness.cjs');
const {admitElectricalStructure}=require('./electrical-witness.cjs'),{inventoryItems}=require('./inventory-witness.cjs');
const {validateDefinition,profile,provenance}=require('./characteristic-evidence.cjs');
const key=JSON.stringify,bag=x=>x===undefined?{}:x,entries=x=>dict(bag(x)),sorted=xs=>[...xs].sort();
const basis=mode=>mode==='DC'?'DC_ABS':'AC_RMS';
const moduleGroups={terminal:'terminals',fixed:'fixed',binding:'bindings',insulation:'insulation'};
const sectionTargets=['terminal','fixed','binding','contact'];
function admitRatings(p){
 db.assertJson(p);
 if(p.format!=='AES/research-s5-c1b')fail('FORMAT');
 for(const [id] of dict(p.profiles))profile(p,id);
 for(const [id] of dict(p.sources))provenance(p,id);
 // Admit every rating, including unused definitions, before graph evaluation.
 function admit(address){validateDefinition(p,address)}
 for(const [id,t] of dict(p.moduleTypes)){
  for(const [kind,g] of Object.entries(moduleGroups))for(const [k,v] of entries(t[g]))
   admit(['moduleTypes',id,g,k]);
  for(const [k] of entries(t.behavior?.contacts))admit(['moduleTypes',id,'behavior','contacts',k])
 }
 for(const g of ['conductorTypes','cableTypes'])for(const [id] of dict(p[g]))admit([g,id]);
 function voltage(v,mode){
  if(mode===null){if(!['DC_ABS','AC_RMS'].includes(v.basis))fail('VOLTAGE_BASIS')}
  else if(v.basis!==basis(mode))fail('VOLTAGE_BASIS');
 }
 function cableVoltage(v,mode){
  for(const g of ['toEarth','betweenCores'])for(const [k,x] of entries(v[g]))voltage(x,mode)
 }
 for(const [id,s] of dict(p.scenarios)){
  const mode=s.profile===null?null:profile(p,s.profile).currentKind;
  for(const [k,v] of entries(s.conditions))if(own(v,'sectionMm2')){
   if(!sectionTargets.includes(addressSegments(k)[0]))fail('SECTION_TARGET');
   if(v.sectionMm2!==null&&(!Number.isFinite(v.sectionMm2)||v.sectionMm2<=0))fail('SECTION_VALUE');
  }
  for(const [k,v] of entries(s.conductorVoltages))voltage(v,mode);
  for(const g of ['cableVoltages','internalCableVoltages'])for(const [k,v] of entries(s[g]))cableVoltage(v,mode)
 }
}
function physicalIndex(p,inv){
 function physical(a){
  const [kind,...rest]=a;
  if(kind==='external'||kind==='internal')return {subject:get(inv.wires,key(a))};
  if(kind==='core'||kind==='internalCore'){
   const cable=get(inv.cables,key([kind==='core'?'cable':'internalCable',...rest.slice(0,-1)]));
   return {subject:get(cable.cores,rest.at(-1)),cable}
  }
  fail('PHYSICAL_SUBJECT')
 }
 function resolve(a){
  const [kind,...rest]=a,local=rest.at(-1),nodePath=rest.slice(0,-1);
  if(own(moduleGroups,kind)||kind==='contact'){
   const t=get(inv.nodes,key(nodePath)).type;
   return {definition:kind==='contact'?['moduleTypes',t,'behavior','contacts',local]:['moduleTypes',t,moduleGroups[kind],local],target:a}
  }
  if(['external','internal','core','internalCore'].includes(kind)){
   const {subject:x,cable}=physical(a);
   return {definition:['conductorTypes',x.type],target:cable?cable.address:a,relation:x.ends===null?null:a,cable,subject:x}
  }
  if(['cableCore','internalCableCore','cablePair','internalCablePair'].includes(kind)){
   const pair=kind.endsWith('Pair'),internal=kind.startsWith('internal'),ca=[internal?'internalCable':'cable',...rest.slice(0,pair?-2:-1)],c=get(inv.cables,key(ca));
   return {definition:['cableTypes',c.type],target:ca,cable:c,relation:pair||get(c.cores,local).ends===null?null:get(c.cores,local).address}
  }
  fail('PHYSICAL_SUBJECT')
 }
 return {resolve,physical}
}
function terminalSection(p,physical,index,a,env){
 const attach=get(physical.base.attachments,key(a.slice(1)));
 // Physical section comes from a single unambiguous attached conductor.
 const relation=attach.minEnds===1&&attach.maxEnds===1?index.physical(attach.known[0]).subject:null;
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
 admitRatings(p);const physical=admitElectricalStructure(p),inventory=inventoryItems(p,physical.base.base),index=physicalIndex(p,inventory);
 for(const [,s] of dict(p.scenarios))for(const [k,v] of entries(s.conditions))
  if(addressSegments(k)[0]==='terminal'&&own(v,'sectionMm2'))terminalSection(p,physical,index,addressSegments(k),v);
 const subjects=validateMarkings(p,inventory);
 return {geometry:physical.geometry,inventory,markingChoices:[...subjects].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>({
  address:clone(x.address),type:x.type,assignment:x.assignment??null,marking:own(p.physical.markings??{},k)?clone(p.physical.markings[k]):null
 }))}
}
function validatedGeometry(p){return validatedPhysical(p).geometry}
function validateProject(p){validatedGeometry(p);return true}
module.exports={validateProject,validatedGeometry,validatedPhysical,markingPalette,markingRoles,markingAllowed,automaticMarking};
const {rat,binary,rational,zero,neg,add,mul,cmp,serial}=require('./hybrid-arithmetic.cjs');
const {limitConjunction}=require('./characteristics-witness.cjs');
const {analyze}=require('./electrical-witness.cjs'),{magnitudeEvidence,assess}=require('./characteristic-evidence.cjs');
const unknown=mode=>({basis:basis(mode),kind:'exact',square:null}),isZero=x=>x!==null&&cmp(x,zero)===0n;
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
function assessProject(p,scenario,choices=new Map(),admittedRows=new Map(),onEvidence=null){
 if(own(p.physical,'markings'))validatedGeometry(p);
 admitRatings(p);const s=get(p.scenarios,scenario),results=[];
 let inv,index;
 const conditions=bag(s.conditions);
 const electrical=analyze(p,scenario,choices,ctx=>{
  const {mode,physical,world,vs}=ctx,carrier=physical.base.base.network.worlds[ctx.index];
  if(JSON.stringify(carrier.modes)!==JSON.stringify(world.modes)){
   const a=Object.entries(carrier.modes).sort(),b=Object.entries(world.modes).sort();
   if(key(a)!==key(b))fail('WORLD_IDENTITY')
  }
  if(!inv){inv=inventoryItems(p,physical.base.base);index=physicalIndex(p,inv)}
  const loaded=new Map(),incident=new Map();
  for(const edge of ctx.g.edges)for(const a of edge.ends){
   const k=key(a);if(!incident.has(k))incident.set(k,[]);incident.get(k).push(edge)
  }
  for(const cable of Object.values(inv.cables)){
   let min=0,max=0;
   for(const core of Object.values(cable.cores)){
    const ev=edgeEvidence(mode,world,core.ends===null?null:core.address),x=rational(ev.square);
    if(x!==null&&cmp(x,zero)>0n){min++;max++}
    else if(ev.kind!=='exact'||x===null)max++
   }
   loaded.set(key(cable.address),{loadedMin:min,loadedMax:max})
  }
  const checks=Object.fromEntries(sorted(Object.keys(carrier.checks)).map(k=>{
   const a=JSON.parse(k),kind=a[0],old=carrier.checks[k],ref=index.resolve(a),env={...(conditions[addressKey(ref.target)]||{})};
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
Object.assign(module.exports,{assessProject});

// NATIVE_RESEARCH_ONLY
// Preserve the full research callback; the browser needs only the items.
const {inventorySummary}=require('./inventory-witness.cjs');
function assessProjectNative(p,scenario,choices=new Map(),admittedRows=new Map(),onEvidence=null){
 let census;
 return assessProject(p,scenario,choices,admittedRows,onEvidence===null?null:row=>{
  if(!census)census={...row.inventory,...inventorySummary(row.inventory),basis:'DECLARED_PROJECT',completeAsBuiltAssessment:false,procurementComplete:false};
  onEvidence({...row,inventory:census})
 })
}
Object.assign(module.exports,{assessProject:assessProjectNative});
