'use strict';
// A conditional common-mode cut and an exact single-source series fault hypothesis.
const db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {dict,get,shape,fail}=require('./hybrid-witness.cjs');
const {rat,rational,serial,zero,add,sub,mul,div,cmp}=require('./hybrid-arithmetic.cjs');
const {assessProject}=require('./physical-rating-witness.cjs');
const {evaluatePath}=require('./physical-sizing-witness.cjs');
const {magnitudeEvidence}=require('./characteristic-evidence.cjs');
const {limitConjunction}=require('./characteristics-witness.cjs');
const {cutReach}=require('./protection-witness.cjs');
const key=JSON.stringify,sorted=xs=>[...xs].sort();
function address(a){if(!Array.isArray(a)||!a.length||a.some(k=>typeof k!=='string'||!k.length))fail('GROUP_ADDRESS');return key(a)}
function unique(xs){if(new Set(xs).size!==xs.length)fail('GROUP_DUPLICATE');return xs}
function evaluateGroup(p,scenario,req,choices=new Map(),admittedRows=new Map()){
 db.assertJson(req);shape(req,['poles','sources','sourcesComplete','openMode']);
 if(!Array.isArray(req.poles)||req.poles.length<2||!Array.isArray(req.sources)||!req.sources.length||typeof req.sourcesComplete!=='boolean'||typeof req.openMode!=='string')fail('GROUP_REQUEST');
 const cuts=unique(req.poles.map(v=>{shape(v,['contact','downstream']);if(v.contact[0]!=='contact'||v.contact.length<3)fail('GROUP_CONTACT');return address(v.contact)}));
 const downstream=unique(req.poles.map(v=>address(v.downstream))),sources=unique(req.sources.map(address)),path=req.poles[0].contact.slice(1,-1);
 if(req.poles.some(v=>key(v.contact.slice(1,-1))!==key(path)))fail('GROUP_OCCURRENCE');
 const worlds=[];
 const physical=assessProject(p,scenario,choices,admittedRows,({ctx,result,contacts})=>{
  const vertices=new Set(ctx.g.vertices.map(key));if([...sources,...downstream].some(k=>!vertices.has(k)))fail('GROUP_TERMINAL');
  const poles=req.poles.map(v=>{
   const row=get(result.checks,key(v.contact)),def=row.definition,t=get(p.moduleTypes,def[1]),behavior=get(t,'behavior'),c=get(behavior.contacts,def.at(-1)),ends=c.ends.map(x=>key([...path,x]));
   if(!ends.includes(key(v.downstream)))fail('GROUP_DOWNSTREAM');
   return {contact:v.contact,definition:def,upstream:ends.find(k=>k!==key(v.downstream)),status:contacts[key(v.contact)],current:row.quantities.current.evidence,rating:row.quantities.current.verdict,behavior}
  });
  const b=poles[0].behavior,from=get(result.modes,key(path)),a=new Set(get(b.modes,from).closedContacts||[]),z=new Set(get(b.modes,req.openMode).closedContacts||[]);
  const opens=sorted([...a].filter(k=>!z.has(k))),closes=[...z].filter(k=>!a.has(k)),requested=sorted(req.poles.map(v=>v.contact.at(-1)));
  const transition=Object.values(b.transitions||{}).some(t=>t.from===from&&t.to===req.openMode);
  const groupMode=poles.every(v=>v.status==='CLOSED')&&key(opens)===key(requested)&&!closes.length&&transition?'PASS':'UNKNOWN';
  const g=cutReach(ctx.g,new Set(cuts),sources,downstream,req.sourcesComplete);
  const cutIsolation=g.bypass?'FAIL':g.complete&&poles.every(v=>g.fed.has(v.upstream))?'PASS':'UNKNOWN';
  const placement=groupMode==='PASS'?cutIsolation:'UNKNOWN';
  worlds.push({modes:result.modes,groupMode,cutIsolation,placement,zone:sorted(g.down).map(JSON.parse),poles:poles.map(({behavior,upstream,...v})=>({...v,upstream:JSON.parse(upstream)})),physicalRatingVerdict:result.verdict,
   conditionalVerdict:result.compatibility==='FAIL'?'FAIL':limitConjunction([placement,...poles.map(v=>v.rating)]),existenceProven:false})
 });
 return {worlds,physicalRatingVerdict:physical.verdict,completeProtectionAssessment:false,scope:'conditional-common-mode-cut'}
}
function coords(mode,v,impedance=false){
 if(!['DC','AC1','AC3'].includes(mode)||!Array.isArray(v)||v.length!==2)fail('FAULT_COORDINATES');
 const [a,b]=v.map(rational);
 if(mode==='DC'&&(b===null||cmp(b,zero)!==0n))fail('DC_COORDINATE');
 const re=mode==='AC3'?(a===null||b===null?null:sub(a,div(b,rat(2n)))):a;
 if(impedance&&re!==null&&cmp(re,zero)<0n)fail('NEGATIVE_RESISTANCE');
 return [a,b]
}
function squared(mode,v){return v.some(x=>x===null)?null:rational(magnitudeEvidence(mode,v.map(serial)).square)}
function seriesSquare(mode,voltage,impedances){
 const u=coords(mode,voltage),zs=impedances.map(z=>coords(mode,z,true));
 if(u.some(x=>x===null)||zs.some(z=>z.some(x=>x===null)))return null;
 const sum=zs.reduce((a,z)=>a.map((x,i)=>add(x,z[i])),[zero,zero]),den=squared(mode,sum);
 return den===null||cmp(den,zero)===0n?null:serial(div(squared(mode,u),den))
}
function evaluateSeriesFault(p,scenario,req,model,source,choices=new Map(),admittedRows=new Map()){
 db.assertJson(source);shape(source,['source','complete','openCircuitV','sourceOhm','faultOhm']);
 if(get(p.sources,source.source).kind!=='synthetic'||typeof source.complete!=='boolean')fail('FAULT_SOURCE');
 const profile=get(p.scenarios,scenario).profile,mode=get(p.profiles,profile).currentKind,worlds=[];
 coords(mode,source.openCircuitV);coords(mode,source.sourceOhm,true);coords(mode,source.faultOhm,true);
 const report=evaluatePath(p,scenario,req,model,choices,admittedRows,({ctx,report})=>{
  const groups=[report.paths.outgoing,report.paths.returning],rows=groups.flat();
  const used=new Set(rows.filter(v=>v.relation!==null).map(v=>key(v.relation)));
  const sets=groups.map(xs=>new Set(xs.flatMap(v=>(v.ends||[]).filter(a=>a!==null).map(key))));
  const vertices=new Set([...sets[0],...sets[1]]);
  const separated=![...sets[0]].some(v=>sets[1].has(v));
  const extra=ctx.g.edges.filter(e=>e.ends.some(a=>vertices.has(key(a)))&&!used.has(key(e.address))).map(e=>e.address);
  const topology=ctx.g.complete&&source.complete&&report.checks.path==='PASS'&&separated&&!extra.length?'PASS':'UNKNOWN';
  const impedances=[source.sourceOhm,source.faultOhm];
  for(const row of rows){
   const z=coords(mode,row.impedance,true),len=row.impedanceKind==='perM'?rational(row.lengthM):rat(1n);
   if(len!==null&&cmp(len,zero)<0n)fail('FAULT_LENGTH');
   impedances.push(z.map((x,i)=>serial(mode==='DC'&&i===1?zero:x===null||len===null?null:mul(x,len))))
  }
  const square=topology==='PASS'?seriesSquare(mode,source.openCircuitV,impedances):null;
  const evidence={basis:mode==='DC'?'DC_ABS':'AC_RMS',kind:'exact',square};
  worlds.push({modes:report.modes,topology,extra,prospectiveFault:evidence,contacts:Object.fromEntries(rows.filter(v=>v.address[0]==='contact').map(v=>[key(v.address),evidence])),calculation:square===null?'UNKNOWN':'PASS',existenceProven:false})
 });
 return {profile,mode,worlds,physicalRatingVerdict:report.physicalRatingVerdict,completeProtectionAssessment:false,completeElectricalAssessment:false,scope:'conditional-single-source-series-fault'}
}
module.exports={evaluateGroup,evaluateSeriesFault,seriesSquare};
