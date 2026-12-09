'use strict';
// A single physical pole, fixed fault topology and conditional evidence only.

const {dict,get,shape,own,fail}=require('./hybrid-witness.cjs');
const {rational,cmp,zero,mul,serial,rat}=require('./hybrid-arithmetic.cjs');
const key=JSON.stringify;
const address=a=>{if(!Array.isArray(a)||!a.length||a.some(k=>typeof k!=='string'||!k.length))fail('PROTECTION_ADDRESS');return key(a)};
function number(x,positive=false){const v=rational(x);if(v!==null&&(cmp(v,zero)<0n||positive&&cmp(v,zero)===0n))fail('PROTECTION_NUMBER');return v}
function interval(v){
 shape(v,['min','max']);const a=number(v.min),b=number(v.max);
 if(a!==null&&b!==null&&cmp(a,b)>0n)fail('PROTECTION_INTERVAL');return [a,b]
}
function cap([lo,hi],max){
 if(max===null)return 'UNKNOWN';
 if(lo!==null&&cmp(lo,max)>0n)return 'FAIL';
 return hi!==null&&cmp(hi,max)<=0n?'PASS':'UNKNOWN'
}
function within([lo,hi],[min,max]){
 // A partially intersecting range does not prove a specific fault will fail.
 if(lo===null||hi===null||min===null||max===null)return 'UNKNOWN';
 return cmp(lo,min)>=0n&&cmp(hi,max)<=0n?'PASS':'UNKNOWN'
}
function cutReach(g,cuts,sources,downstream,complete){
 const adj=new Map(g.vertices.map(v=>[address(v),[]]));
 for(const e of g.edges)if(!cuts.has(key(e.address))){const [a,b]=e.ends.map(address);adj.get(a).push(b);adj.get(b).push(a)}
 function reach(start){const todo=[...start],seen=new Set(todo);for(const u of todo)for(const v of adj.get(u))if(!seen.has(v)){seen.add(v);todo.push(v)}return seen}
 const down=reach(downstream),fed=reach(sources),bypass=downstream.some(k=>fed.has(k));
 return {down,fed,bypass,complete:g.complete&&complete}
}
module.exports={cutReach,number,interval,cap,within};
// NATIVE_RESEARCH_ONLY
const db=require('./subject-runtime.cjs');
const {assessProject}=require('./physical-rating-witness.cjs');
const {coordinate,checkMagnitude}=require('./sizing-witness.cjs');
const {limitConjunction,applicability}=require('./characteristics-witness.cjs');
const {provenance}=require('./characteristic-evidence.cjs');
const sq=x=>mul(x,x);
function synthetic(p,id){if(provenance(p,id)?.kind!=='synthetic')fail('PROTECTION_SOURCE')}
function sourceSet(g,cut,sources,downstream,complete){return cutReach(g,new Set([cut]),sources,[downstream],complete)}
function evaluateProtection(p,scenario,request,model,choices=new Map(),admittedRows=new Map()){
 db.assertJson(request);db.assertJson(model);
 shape(request,['contact','downstream','sources','sourcesComplete','faultsComplete','faults','installationFaultA','installationVoltageV','tripFactor']);
 const cut=address(request.contact),down=address(request.downstream);
 if(request.contact[0]!=='contact'||request.contact.length<3)fail('PROTECTION_CONTACT');
 if(!Array.isArray(request.sources)||!request.sources.length||typeof request.sourcesComplete!=='boolean'||typeof request.faultsComplete!=='boolean')fail('PROTECTION_SOURCES');
 const sources=request.sources.map(address);if(new Set(sources).size!==sources.length)fail('PROTECTION_SOURCES');
 const profile=get(p.scenarios,scenario).profile,mode=get(p.profiles,profile).currentKind;
 if(!['DC','AC1'].includes(mode))fail('PROTECTION_PROFILE');
 shape(model,['profile','device','thermal']);if(model.profile!==profile)fail('PROTECTION_PROFILE');
 const dev=model.device;
 shape(dev,['definition','source','nominalA','conventionalTripA','breakingCapacityA','maxVoltageV','guaranteedBandA','maxClearS']);
 synthetic(p,dev.source);address(dev.definition);
 const nominal=number(dev.nominalA,true),capacity=number(dev.breakingCapacityA,true),voltage=number(dev.maxVoltageV,true);
 number(dev.conventionalTripA,true);number(request.tripFactor,true);
 const band=interval(dev.guaranteedBandA),guaranteedTime=number(dev.maxClearS,true);
 const installationFault=interval(request.installationFaultA),installationVoltage=interval(request.installationVoltageV);
 const thermal=new Map();
 for(const [id,v] of dict(model.thermal)){
  shape(v,['definition','source','k','maxDurationS','when']);synthetic(p,v.source);
  const a=v.definition;if(address(a)!==id||a.length!==2||a[0]!=='conductorTypes')fail('THERMAL_DEFINITION');
  get(p.conductorTypes,a[1]);const duration=number(v.maxDurationS,true),k=number(v.k,true);
  if(duration!==null&&cmp(duration,rat(5n))>0n)fail('ADIABATIC_DURATION');
  shape(v.when,[],['ambientC','installation']);
  if(own(v.when,'ambientC')&&(!Array.isArray(v.when.ambientC)||v.when.ambientC.length!==2||v.when.ambientC.some(x=>!Number.isFinite(x))||v.when.ambientC[0]>v.when.ambientC[1]))fail('THERMAL_CONDITION');
  if(own(v.when,'installation')&&(typeof v.when.installation!=='string'||!v.when.installation.length))fail('THERMAL_CONDITION');
  thermal.set(id,{...v,k,duration})
 }
 const faults=new Map();
 for(const [id,v] of dict(request.faults)){
  shape(v,['target','source','prospectiveFaultA','clearTimeS','energyA2s','requiredClearS']);
  synthetic(p,v.source);if(address(v.target)!==id)fail('FAULT_KEY');
  faults.set(id,{current:interval(v.prospectiveFaultA),time:interval(v.clearTimeS),energy:interval(v.energyA2s),required:number(v.requiredClearS,true)})
 }
 const reports=[];
 const physical=assessProject(p,scenario,choices,admittedRows,({ctx,inventory,index,result,contacts})=>{
  const vertices=new Set(ctx.g.vertices.map(key));if(!vertices.has(down)||sources.some(x=>!vertices.has(x)))fail('PROTECTION_TERMINAL');
  const contact=get(result.checks,cut),def=contact.definition;
  if(key(def)!==key(dev.definition))fail('PROTECTION_DEFINITION');
  const path=request.contact.slice(1,-1),t=get(p.moduleTypes,def[1]),c=get(get(t,'behavior').contacts,def.at(-1)),ends=c.ends.map(x=>key([...path,x]));
  if(!ends.includes(down))fail('PROTECTION_DOWNSTREAM');
  const up=ends.find(x=>x!==down),closed=contacts[cut]==='CLOSED',graph=sourceSet(ctx.g,cut,sources,down,request.sourcesComplete);
  const placement=graph.bypass?'FAIL':closed&&graph.complete&&graph.fed.has(up)?'PASS':'UNKNOWN';
  const zone=[],all=new Map();
  for(const w of Object.values(inventory.wires))all.set(key(w.address),w.address);
  for(const c of Object.values(inventory.cables))for(const w of Object.values(c.cores))all.set(key(w.address),w.address);
  for(const a of all.values()){
   const ref=index.resolve(a),edge=ref.relation===null?null:ctx.world.edges[key(ref.relation)];
   if(edge&&edge.ends.every(v=>graph.down.has(key(v))))zone.push(a)
  }
  zone.sort((a,b)=>key(a)<key(b)?-1:1);
  for(const id of faults.keys())if(!all.has(id))fail('FAULT_TARGET');
  const scopeIds=new Set(zone.map(key)),outside=[...faults.keys()].filter(k=>!scopeIds.has(k)).sort(),missing=zone.filter(a=>!faults.has(key(a)));
  const coverage=outside.length&&graph.complete?'FAIL':placement==='PASS'&&request.faultsComplete&&zone.length&&!missing.length&&!outside.length?'PASS':'UNKNOWN';
  const actualCurrent=contact.quantities.current.evidence;
  const checks={placement,coverage,deviceLoad:checkMagnitude(mode,actualCurrent,serial(nominal)),deviceRating:contact.quantities.current.verdict,
   breakingCapacity:cap(installationFault,capacity),voltage:cap(installationVoltage,voltage)};
  const targets=Object.fromEntries(zone.map(a=>{
   const id=key(a),row=get(result.checks,id),fault=faults.get(id),th=thermal.get(key(row.definition));
   const ref=index.resolve(a),extra=ref.cable?get(result.checks,key([a[0]==='core'?'cableCore':'internalCableCore',...a.slice(1)])):null;
   const basis=mode==='DC'?'DC_ABS':'AC_RMS',faultMax={basis,kind:'upperBound',square:serial(installationFault[1]===null?null:sq(installationFault[1]))};
   const device={nominalA:dev.nominalA,conventionalTripA:dev.conventionalTripA,breakingCapacityA:dev.breakingCapacityA,faultMax};
   const coordination=[row,...(extra?[extra]:[])].map(r=>coordinate(p,r.definition,profile,r.environment,r.quantities.current.evidence,device,request.tripFactor,admittedRows));
   let bandStatus='UNKNOWN',timeStatus='UNKNOWN',energyStatus='UNKNOWN',energyLimit=null,timeMax=null,consistency='UNKNOWN',faultCapacity='UNKNOWN';
   if(fault){
    bandStatus=within(fault.current,band);
    // A guaranteed upper bound can tighten an independent fault-time interval.
    const [lo,hi]=fault.time;
    timeMax=hi;
    if(bandStatus==='PASS'&&guaranteedTime!==null&&(timeMax===null||cmp(guaranteedTime,timeMax)<0n))timeMax=guaranteedTime;
    consistency=lo!==null&&timeMax!==null&&cmp(lo,timeMax)>0n?'FAIL':lo!==null&&timeMax!==null?'PASS':'UNKNOWN';
    timeStatus=cap([lo,timeMax],fault.required);
    faultCapacity=cap(fault.current,capacity);
    if(th&&applicability({profile,when:th.when},profile,row.environment)===true&&th.k!==null&&timeMax!==null&&th.duration!==null&&cmp(timeMax,th.duration)<=0n){
     energyLimit=sq(mul(th.k,number(get(p.conductorTypes,row.definition[1]).sectionMm2,true)));
     energyStatus=cap(fault.energy,energyLimit)
    }
   }
   const local={coordination:limitConjunction(coordination.map(x=>x.verdict)),faultBand:bandStatus,clearing:timeStatus,thermal:energyStatus,consistency,breakingCapacity:faultCapacity};
   return [id,{address:a,definition:row.definition,checks:local,coordination,energyLimitA2s:serial(energyLimit),clearTimeUpperS:serial(timeMax),verdict:limitConjunction(Object.values(local))}]
  }));
  const conditionalVerdict=ctx.world.compatibility==='FAIL'?'FAIL':limitConjunction([...Object.values(checks),...Object.values(targets).map(x=>x.verdict)]);
  reports.push({modes:result.modes,checks,zone,missing,outside:outside.map(JSON.parse),deviceCurrent:actualCurrent,targets,physicalRatingVerdict:result.verdict,conditionalVerdict,
   verdict:conditionalVerdict==='FAIL'?'FAIL':'UNKNOWN',existenceProven:false})
 });
 const vs=reports.map(x=>x.conditionalVerdict);
 return {profile,mode,worlds:reports,physicalRatingVerdict:physical.verdict,conditionalVerdict:vs.every(x=>x==='FAIL')?'FAIL':vs.every(x=>x==='PASS')?'PASS':'UNKNOWN',
  verdict:vs.every(x=>x==='FAIL')?'FAIL':'UNKNOWN',completeProtectionAssessment:false,completeElectricalAssessment:false,scope:'conditional-single-pole-fixed-fault-topology'}
}
Object.assign(module.exports,{evaluateProtection,sourceSet});
