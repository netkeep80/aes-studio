'use strict';
// A detached conditional path calculation over the SAME physical and electrical evidence.
const db=require('./subject-runtime.cjs');
const {addressKey,addressSegments}=require('./identity.cjs');
const {dict,get,shape,own,fail}=require('./hybrid-witness.cjs');
const {rational,serial,cmp,zero,rat,sub,div}=require('./hybrid-arithmetic.cjs');
const {assessProject}=require('./physical-rating-witness.cjs');
const {voltageDrop}=require('./sizing-witness.cjs');
const {parameterSourceStatus,admitted}=require('./characteristic-evidence.cjs');
const {limitConjunction,applicability}=require('./characteristics-witness.cjs');
const key=JSON.stringify,bag=x=>x===undefined?{}:x,unknown=mode=>mode==='DC'?[null,0]:[null,null];
const isAddress=a=>Array.isArray(a)&&a.length>0&&a.every(k=>typeof k==='string'&&k.length>0);
const address=a=>{if(!isAddress(a))fail('PATH_ADDRESS');return key(a)};
const pair=a=>{if(!Array.isArray(a)||a.length!==2)fail('PATH_PAIR');a.forEach(address);if(key(a[0])===key(a[1]))fail('PATH_PAIR')};
function validImpedance(mode,value){
 if(!Array.isArray(value)||value.length!==2)fail('IMPEDANCE_PAIR');
 const [a,b]=value.map(rational);
 if(mode==='DC'&&(b===null||cmp(b,zero)!==0n))fail('DC_COORDINATE');
 const re=mode==='AC3'?(a===null||b===null?null:sub(a,div(b,rat(2n)))):a;
 if(re!==null&&cmp(re,zero)<0n)fail('NEGATIVE_RESISTANCE')
}
function definitions(p,model,profile,mode,admittedRows,policy){
 shape(model,['profile','impedances']);if(model.profile!==profile)fail('IMPEDANCE_PROFILE');
 const rows=new Map();
 for(const [id,r] of dict(model.impedances)){
  shape(r,['kind','value','when','source']);
  const a=addressSegments(id);
  if(r.kind==='perM'){
   if(a.length!==2||a[0]!=='conductorTypes')fail('IMPEDANCE_DEFINITION');get(p.conductorTypes,a[1])
  }else if(r.kind==='lumped'){
   if(a[0]!=='moduleTypes')fail('IMPEDANCE_DEFINITION');
   const t=get(p.moduleTypes,a[1]);
   if(a.length===4&&['fixed','bindings'].includes(a[2]))get(get(t,a[2]),a[3]);
   else if(a.length===5&&a[2]==='behavior'&&a[3]==='contacts')get(get(get(t,'behavior'),'contacts'),a[4]);
   else fail('IMPEDANCE_DEFINITION')
  }else fail('IMPEDANCE_KIND');
  const sourceStatus=parameterSourceStatus(p,policy.kind,profile,a,r,admittedRows);
  shape(r.when,[],['ambientC','installation']);
  if(own(r.when,'ambientC')){
   const v=r.when.ambientC;if(!Array.isArray(v)||v.length!==2||v.some(x=>!Number.isFinite(x))||v[0]>v[1])fail('AMBIENT_RANGE')
  }
  if(own(r.when,'installation')&&(typeof r.when.installation!=='string'||!r.when.installation.length))fail('INSTALLATION');
  const value=policy.value(mode,r.value);
  validImpedance(mode,value);rows.set(id,{...r,value,sourceStatus})
 }return rows
}
function validateRequest(req){
 shape(req,['source','receiving','outgoing','returning','budgetV','budgetKind']);
 if(!['magnitude','phasor'].includes(req.budgetKind))fail('BUDGET_KIND');
 pair(req.source);pair(req.receiving);
 const b=rational(req.budgetV);if(b!==null&&cmp(b,zero)<0n)fail('NONNEGATIVE');
 const seen=new Set();
 for(const name of ['outgoing','returning']){
  const path=req[name];
  if(!Array.isArray(path)||!path.length||path.length>2048)fail('PATH');
  for(const a of path){const k=address(a);if(seen.has(k))fail('DUPLICATE_SEGMENT');seen.add(k)}
 }
}
function compareCoordinates(a,b){
 return limitConjunction(a.map((x,i)=>x===null||b[i]===null?'UNKNOWN':cmp(rational(x),rational(b[i]))===0n?'PASS':'FAIL'))
}
function evaluatePath(p,scenario,req,model,choices=new Map(),admittedRows=new Map(),onEvidence=null,policy={kind:'impedance-point',value:(mode,v)=>v}){
 db.assertJson(req);db.assertJson(model);validateRequest(req);
 const profile=get(p.scenarios,scenario).profile,mode=get(p.profiles,profile).currentKind,params=definitions(p,model,profile,mode,admittedRows,policy),reports=[];
 const electrical=assessProject(p,scenario,choices,admittedRows,({ctx,inventory,index,result,contacts})=>{
  const vertices=new Set(ctx.g.vertices.map(key)),w=ctx.world;
  for(const a of [...req.source,...req.receiving])if(!vertices.has(key(a)))fail('PATH_TERMINAL');
  const paths={},diagnostics={},usedRelations=new Set(),statuses=[];
  function resolve(name,idx){
   let current=key(req.source[idx]);const seen=new Set([current]),segments=[],rows=[];let status='PASS';
   for(const a of req[name]){
    const id=key(a),check=get(result.checks,id);
    if(!own(check.quantities,'current')||!['external','internal','core','internalCore','fixed','binding','contact'].includes(a[0]))fail('PATH_SUBJECT');
    const ref=index.resolve(a),wire=ref.subject,lengthM=wire?(ref.cable?ref.cable.lengthM:wire.lengthM):null,relation=wire?ref.relation:a;
    if(relation!==null){const k=key(relation);if(usedRelations.has(k))fail('DUPLICATE_RELATION');usedRelations.add(k)}
    const edge=relation===null?null:w.edges[key(relation)]??null;
    const def=check.definition,row=params.get(addressKey(def)),condition=row?applicability({profile,when:row.when},profile,check.environment):null;
    const app=condition===false?false:condition===true&&admitted(row.sourceStatus)?true:null;
    const z=app===true?row.value:unknown(mode);
    const ends=edge?.ends??wire?.ends??null;
    let direction=null;
    if(ends&&ends.every(x=>x!==null)&&current!==null){
     const [a,b]=ends.map(key);
     if(a===current){direction=1;current=b}else if(b===current){direction=-1;current=a}else fail('PATH_DISCONTINUITY');
     if(seen.has(current))fail('PATH_CYCLE');seen.add(current)
    }else current=null;
    if(!edge||direction===null){
     status=a[0]==='contact'&&contacts[id]==='OPEN'?'FAIL':status==='FAIL'?'FAIL':'UNKNOWN'
    }
    const value=edge?(mode==='DC'?[edge.currentA[0],0]:edge.currentA):unknown(mode);
    const segment={address:a,direction:direction??1,currentA:value,...(wire?{lengthM,impedancePerM:z}:{impedanceOhm:z})};
    segments.push(segment);rows.push({address:a,definition:def,relation,direction,ends,lengthM,
     impedanceKind:wire?'perM':'lumped',impedance:z,impedanceApplicability:app,impedanceSourceStatus:row?.sourceStatus??'MISSING',currentA:value,availability:edge!==null?'PRESENT':a[0]==='contact'&&contacts[id]==='OPEN'?'OPEN':'UNKNOWN'})
   }
   if(current!==null&&current!==key(req.receiving[idx]))fail('PATH_ENDPOINT');
   if(current===null&&status==='PASS')status='UNKNOWN';
   paths[name]=segments;diagnostics[name]=rows;statuses.push(status)
  }
  resolve('outgoing',0);resolve('returning',1);
  const pathStatus=limitConjunction(statuses);
  const voltage=a=>{const [u,v]=a.map(key),coords=ctx.vs.map(x=>serial(x.get(u,v)));return mode==='DC'?[coords[0],0]:coords};
  const source=voltage(req.source),observed=voltage(req.receiving);
  const drop=pathStatus==='PASS'?voltageDrop(mode,source,paths,req.budgetV):null;
  const agreement=drop===null?'UNKNOWN':compareCoordinates(drop.receivingV,observed.map(rational));
  // Known inconsistent mode or voltage does not become a successful design.
  const checks={path:pathStatus,mode:w.compatibility,agreement,phasorBudget:drop?.phasorBudget??'UNKNOWN',magnitudeBudget:drop?.magnitudeBudget??'UNKNOWN'};
  const budget=req.budgetKind==='magnitude'?checks.magnitudeBudget:checks.phasorBudget;
  const conditionalVerdict=limitConjunction([checks.path,checks.agreement,budget]);
  const report={modes:w.modes,source,observed,paths:diagnostics,drop,checks,budgetKind:req.budgetKind,conditionalVerdict,
   verdict:limitConjunction([conditionalVerdict,checks.mode]),existenceProven:false};
  if(onEvidence!==null)onEvidence({ctx,inventory,index,result,report});
  reports.push(report)
 });
 const vs=reports.map(x=>x.verdict);
 return {profile,mode,worlds:reports,verdict:vs.every(x=>x==='FAIL')?'FAIL':vs.every(x=>x==='PASS')?'PASS':'UNKNOWN',
  physicalRatingVerdict:electrical.verdict,completeElectricalAssessment:false,scope:'conditional-path-calculation'}
}
module.exports={evaluatePath};
// NATIVE_RESEARCH_ONLY
function box(mode,value,impedance=false){
 if(!Array.isArray(value)||value.length!==2)fail('FAULT_BOX');
 const z=value.map(v=>{shape(v,['min','max']);const a=rational(v.min),b=rational(v.max);if(a!==null&&b!==null&&cmp(a,b)>0n)fail('FAULT_INTERVAL');return [a,b]});
 if(mode==='DC'&&z[1].some(v=>v===null||cmp(v,zero)!==0n))fail('DC_COORDINATE');
 if(!['DC','AC1','AC3'].includes(mode))fail('FAULT_COORDINATES');
 const re=mode==='AC3'?(z[0][0]===null||z[1][1]===null?null:sub(z[0][0],div(z[1][1],rat(2n)))):z[0][0];
 if(impedance&&re!==null&&cmp(re,zero)<0n)fail('NEGATIVE_RESISTANCE');
 return z
}
function pointProjection(mode,z){
 return box(mode,z,true).map(([a,b])=>serial(a!==null&&b!==null&&cmp(a,b)===0n?a:null))
}
function evaluatePathNative(p,scenario,req,model,choices=new Map(),admittedRows=new Map(),onEvidence=null,ranges=false){
 return evaluatePath(p,scenario,req,model,choices,admittedRows,onEvidence,ranges?{kind:'impedance-range',value:pointProjection}:undefined)
}
Object.assign(module.exports,{evaluatePath:evaluatePathNative,box,pointProjection});
