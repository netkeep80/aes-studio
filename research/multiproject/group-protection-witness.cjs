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
// Closed coordinate intervals; null endpoint is missing evidence, not infinity.
const exactBox=v=>v.map(x=>({min:x,max:x}));
const min=(a,b)=>cmp(a,b)<=0n?a:b,max=(a,b)=>cmp(a,b)>=0n?a:b;
const clamp=(x,[a,b])=>max(a,min(x,b));
function box(mode,value,impedance=false){
 if(!Array.isArray(value)||value.length!==2)fail('FAULT_BOX');
 const z=value.map(v=>{shape(v,['min','max']);const a=rational(v.min),b=rational(v.max);if(a!==null&&b!==null&&cmp(a,b)>0n)fail('FAULT_INTERVAL');return [a,b]});
 if(mode==='DC'&&z[1].some(v=>v===null||cmp(v,zero)!==0n))fail('DC_COORDINATE');
 if(!['DC','AC1','AC3'].includes(mode))fail('FAULT_COORDINATES');
 const re=mode==='AC3'?(z[0][0]===null||z[1][1]===null?null:sub(z[0][0],div(z[1][1],rat(2n)))):z[0][0];
 if(impedance&&re!==null&&cmp(re,zero)<0n)fail('NEGATIVE_RESISTANCE');
 return z
}
const serializeBox=z=>z.map(([a,b])=>({min:serial(a),max:serial(b)}));
const plusBound=(a,b)=>a===null||b===null?null:add(a,b);
function scaleBox(mode,z,l){
 return z.map((v,i)=>v.map(x=>mode==='DC'&&i===1?zero:l===null||x===null?null:mul(x,l)))
}
// Convex quadratic: maximum at vertices, minimum at origin or edge projection.
function normRange(mode,z){
 const [x,y]=z;
 if(z.flat().some(v=>v===null))return [null,null];
 const vertices=x.flatMap(a=>y.map(b=>[a,b])),v=vertices.map(p=>squared(mode,p));
 let lo=v.reduce(min),hi=v.reduce(max);
 const f=mode==='AC3'?a=>div(a,rat(2n)):()=>zero;
 for(const a of x)lo=min(lo,squared(mode,[a,clamp(f(a),y)]));
 for(const b of y)lo=min(lo,squared(mode,[clamp(f(b),x),b]));
 if(x.every(v=>v!==null)&&cmp(x[0],zero)<=0n&&cmp(x[1],zero)>=0n&&cmp(y[0],zero)<=0n&&cmp(y[1],zero)>=0n)lo=zero;
 return [lo,hi]
}
function seriesRange(mode,voltage,impedances){
 const u=box(mode,voltage),zs=impedances.map(z=>box(mode,z,true));
 const z=zs.reduce((a,b)=>a.map((v,i)=>v.map((x,j)=>plusBound(x,b[i][j]))),[[zero,zero],[zero,zero]]);
 const [ul,uh]=normRange(mode,u),[zl,zh]=normRange(mode,z);
 const positive=x=>x!==null&&cmp(x,zero)>0n;
 const lower=ul!==null&&positive(zh)?div(ul,zh):null,upper=uh!==null&&positive(zl)?div(uh,zl):null;
 return {basis:mode==='DC'?'DC_ABS':'AC_RMS',minSquare:serial(lower),maxSquare:serial(upper),definedThroughout:positive(zl)}
}
function unknownBox(mode){return [{min:null,max:null},mode==='DC'?{min:0,max:0}:{min:null,max:null}]}
function pointProjection(mode,z){
 return box(mode,z,true).map(([a,b])=>serial(a!==null&&b!==null&&cmp(a,b)===0n?a:null))
}
function evaluateSeriesFaultRange(p,scenario,req,model,source,choices=new Map(),admittedRows=new Map()){
 db.assertJson(model);db.assertJson(source);shape(model,['profile','impedances']);shape(source,['source','complete','openCircuitV','sourceOhm','faultOhm']);
 const profile=get(p.scenarios,scenario).profile,mode=get(p.profiles,profile).currentKind;
 box(mode,source.openCircuitV);box(mode,source.sourceOhm,true);box(mode,source.faultOhm,true);
 const projected={profile:model.profile,impedances:Object.fromEntries(dict(model.impedances).map(([k,row])=>{
  shape(row,['definition','kind','value','when','source']);
  return [k,{...row,value:pointProjection(mode,row.value)}]
 }))};
 return evaluateSeriesFault(p,scenario,req,projected,{...source,openCircuitV:mode==='DC'?[null,0]:[null,null],sourceOhm:pointProjection(mode,source.sourceOhm),faultOhm:pointProjection(mode,source.faultOhm)},choices,admittedRows,{model,source})
}
function evaluateSeriesFault(p,scenario,req,model,source,choices=new Map(),admittedRows=new Map(),ranges=null){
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
  const impedances=[source.sourceOhm,source.faultOhm],boxes=ranges?[ranges.source.sourceOhm,ranges.source.faultOhm]:null;
  for(const row of rows){
   const z=coords(mode,row.impedance,true),len=row.impedanceKind==='perM'?rational(row.lengthM):rat(1n);
   if(len!==null&&cmp(len,zero)<0n)fail('FAULT_LENGTH');
   impedances.push(z.map((x,i)=>serial(mode==='DC'&&i===1?zero:x===null||len===null?null:mul(x,len))));
   if(boxes){const bounds=row.impedanceApplicability===true?get(ranges.model.impedances,key(row.definition)).value:unknownBox(mode);boxes.push(serializeBox(scaleBox(mode,box(mode,bounds,true),len)))}
  }
  const square=topology==='PASS'&&!ranges?seriesSquare(mode,source.openCircuitV,impedances):null;
  const evidence=ranges?(topology==='PASS'?seriesRange(mode,ranges.source.openCircuitV,boxes):{basis:mode==='DC'?'DC_ABS':'AC_RMS',minSquare:null,maxSquare:null,definedThroughout:false}):{basis:mode==='DC'?'DC_ABS':'AC_RMS',kind:'exact',square};
  worlds.push({modes:report.modes,topology,extra,prospectiveFault:evidence,contacts:Object.fromEntries(rows.filter(v=>v.address[0]==='contact').map(v=>[key(v.address),evidence])),calculation:(ranges?evidence.definedThroughout&&evidence.minSquare!==null&&evidence.maxSquare!==null:square!==null)?'PASS':'UNKNOWN',existenceProven:false})
 });
 return {profile,mode,worlds,physicalRatingVerdict:report.physicalRatingVerdict,completeProtectionAssessment:false,completeElectricalAssessment:false,scope:'conditional-single-source-series-fault'}
}
module.exports={evaluateGroup,evaluateSeriesFault,seriesSquare,evaluateSeriesFaultRange,seriesRange};
