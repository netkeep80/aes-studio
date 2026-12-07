'use strict';
// Finite conditional alternatives. No mutation, no device placement or fault solver.
const db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {dict,get,shape,own,fail,clone}=require('./hybrid-witness.cjs');
const {rational,cmp,zero,serial}=require('./hybrid-arithmetic.cjs');
const {evaluatePath}=require('./physical-sizing-witness.cjs');
const {coordinate,choose}=require('./sizing-witness.cjs');
const {limitConjunction}=require('./characteristics-witness.cjs');
const key=JSON.stringify,sorted=o=>Object.keys(o).sort();
function positive(x){const v=rational(x);if(v===null||cmp(v,zero)<=0n)fail('ALTERNATIVE_POSITIVE');return v}
function scope(c){shape(c,['wires','cables','device']);dict(c.wires);dict(c.cables);return [sorted(c.wires),sorted(c.cables)]}
function replace(p,c){
 const q=clone(p),subjects=[],sections=[],touched=new Set();
 const add=(a,type,ends)=>{
  const s=positive(get(p.conductorTypes,type).sectionMm2);sections.push(s);subjects.push(a);
  for(const end of ends||[])if(end!==null)touched.add(key(end))
 };
 for(const [id,type] of dict(c.wires)){
  const w=get(q.conductors,id);if(own(w,'core')||!own(w,'type'))fail('ALTERNATIVE_WIRE');
  get(p.conductorTypes,w.type);w.type=type;add(['external',id],type,w.ends)
 }
 for(const [id,type] of dict(c.cables)){
  const cable=get(q.cables,id),old=get(p.cableTypes,cable.type),next=get(p.cableTypes,type);
  if(key(sorted(old.cores))!==key(sorted(next.cores)))fail('ALTERNATIVE_CORE_SET');
  cable.type=type;
  for(const core of sorted(next.cores)){
   const relation=Object.values(q.conductors).find(w=>own(w,'core')&&key(w.core)===key([id,core]));
   get(p.conductorTypes,get(old.cores,core).type);
   add(['core',id,core],get(next.cores,core).type,relation?.ends??null);
   subjects.push(['cableCore',id,core])
  }
 }
 if(!sections.length)fail('ALTERNATIVE_EMPTY');
 if(sections.some(x=>cmp(x,sections[0])!==0n))fail('ALTERNATIVE_MIXED_SECTION');
 return {project:q,subjects,section:serial(sections[0]),touched:[...touched].sort()}
}
function evaluateAlternatives(p,scenario,req,model,candidates,conditions,choices=new Map(),admittedRows=new Map()){
 db.assertJson(p);db.assertJson(candidates);db.assertJson(conditions);
 shape(conditions,['tripFactor','faultMax']);
 if(conditions.tripFactor!==null)positive(conditions.tripFactor);
 const entries=dict(candidates).sort(([a],[b])=>a<b?-1:a>b?1:0);
 if(!entries.length||entries.length>64)fail('ALTERNATIVE_COUNT');
 const targets=scope(entries[0][1]),profile=get(p.scenarios,scenario).profile;
 const reports=[],ranking=[];
 for(const [id,c] of entries){
  if(key(scope(c))!==key(targets))fail('ALTERNATIVE_SCOPE');
  shape(c.device,['source','nominalA','conventionalTripA','breakingCapacityA']);
  if(get(p.sources,c.device.source).kind!=='synthetic')fail('ALTERNATIVE_SOURCE');
  positive(c.device.nominalA);
  const x=replace(p,c),worlds=[];
  const device={nominalA:c.device.nominalA,conventionalTripA:c.device.conventionalTripA,breakingCapacityA:c.device.breakingCapacityA,faultMax:conditions.faultMax};
  const evaluation=evaluatePath(x.project,scenario,req,model,choices,admittedRows,({ctx,index,result,report})=>{
   const coordination=Object.fromEntries(x.subjects.map(a=>{
    const row=get(result.checks,key(a)),load=get(row.quantities,'current');
    return [key(a),coordinate(x.project,row.definition,profile,row.environment,load.evidence,device,conditions.tripFactor,admittedRows)]
   }));
   // The section/material/count checks are re-derived after the detached replacement.
   const all=ctx.physical.base.attachments;
   const attachments=Object.fromEntries(x.touched.map(k=>[k,get(all,k)]));
   const attachmentVerdict=limitConjunction(Object.values(attachments).map(a=>a.verdict));
   const knownAttachmentFailure=Object.values(all).some(a=>a.verdict==='FAIL');
   const covered=new Set(Object.values(report.paths).flatMap(rows=>rows.filter(v=>v.availability==='PRESENT'&&v.relation!==null).map(v=>key(v.relation))));
   const uncovered=x.subjects.filter(a=>a[0]!=='cableCore').filter(a=>{
    const ref=a[0]==='external'?a:index.resolve(a).relation;return ref===null||!covered.has(key(ref))
   });
   const checks={path:report.conditionalVerdict,voltageCoverage:uncovered.length?'UNKNOWN':'PASS',ratings:result.verdict,attachments:knownAttachmentFailure?'FAIL':attachmentVerdict,
    coordination:limitConjunction(Object.values(coordination).map(v=>v.verdict))};
   // The conditional result is not proof of mode existence. A known contradiction still vetoes it.
   const conditionalVerdict=report.checks.mode==='FAIL'?'FAIL':limitConjunction(Object.values(checks));
   worlds.push({modes:result.modes,checks,uncovered,coordination,attachments,path:report,physicalRatings:result.checks,conditionalVerdict,
    verdict:conditionalVerdict==='FAIL'?'FAIL':'UNKNOWN',protectionPlacement:'UNKNOWN',faultClearance:'UNKNOWN',thermalWithstand:'UNKNOWN',existenceProven:false})
  });
  const vs=worlds.map(v=>v.conditionalVerdict),conditionalVerdict=vs.every(v=>v==='FAIL')?'FAIL':vs.every(v=>v==='PASS')?'PASS':'UNKNOWN';
  reports.push([id,{sectionMm2:x.section,nominalA:c.device.nominalA,replacements:{wires:c.wires,cables:c.cables},worlds,conditionalVerdict,verdict:conditionalVerdict==='FAIL'?'FAIL':'UNKNOWN',physicalRatingVerdict:evaluation.physicalRatingVerdict}]);
  ranking.push([id,{sectionMm2:x.section,nominalA:c.device.nominalA,verdict:conditionalVerdict}])
 }
 const selection=choose(Object.fromEntries(ranking));
 return {profile,targets,alternatives:Object.fromEntries(reports),conditionalSelection:selection,selected:null,
  verdict:reports.every(([,x])=>x.verdict==='FAIL')?'FAIL':'UNKNOWN',applied:false,completeProtectionAssessment:false,completeElectricalAssessment:false,scope:'conditional-uniform-external-replacements'}
}
module.exports={evaluateAlternatives,replace};
