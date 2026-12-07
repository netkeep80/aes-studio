'use strict';
// A conditional common-mode cut and an exact single-source series fault hypothesis.
const db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {dict,get,shape,fail,clone}=require('./hybrid-witness.cjs');
const {rat,rational,serial,zero,add,sub,mul,div,cmp}=require('./hybrid-arithmetic.cjs');
const {assessProject}=require('./physical-rating-witness.cjs');
const {evaluatePath}=require('./physical-sizing-witness.cjs');
const {magnitudeEvidence}=require('./characteristic-evidence.cjs');
const {limitConjunction,applicability}=require('./characteristics-witness.cjs');
const {cutReach,number,interval,cap,within}=require('./protection-witness.cjs');
const {checkMagnitude,coordinateLoad,choose}=require('./sizing-witness.cjs');
const {replace}=require('./alternative-sizing-witness.cjs');
const {isDeepStrictEqual}=require('node:util');
const key=JSON.stringify,sorted=xs=>[...xs].sort();
function address(a){if(!Array.isArray(a)||!a.length||a.some(k=>typeof k!=='string'||!k.length))fail('GROUP_ADDRESS');return key(a)}
function unique(xs){if(new Set(xs).size!==xs.length)fail('GROUP_DUPLICATE');return xs}
function evaluateGroup(p,scenario,req,choices=new Map(),admittedRows=new Map()){
 db.assertJson(req);shape(req,['poles','sources','sourcesComplete','openMode']);
 if(!Array.isArray(req.poles)||req.poles.length<(get(p.profiles,get(p.scenarios,scenario).profile).currentKind==='AC3'?2:1)||!Array.isArray(req.sources)||!req.sources.length||typeof req.sourcesComplete!=='boolean'||typeof req.openMode!=='string')fail('GROUP_REQUEST');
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
  const attachments=Object.fromEntries(Object.entries(ctx.physical.base.attachments).filter(([k])=>{const a=JSON.parse(k);return a.length===path.length+1&&path.every((v,i)=>a[i]===v)}));
  const attachmentVerdict=limitConjunction(Object.values(attachments).map(v=>v.verdict));
  worlds.push({modes:result.modes,groupMode,cutIsolation,placement,attachments,attachmentVerdict,zone:sorted(g.down).map(JSON.parse),poles:poles.map(({behavior,upstream,...v})=>({...v,upstream:JSON.parse(upstream)})),physicalRatingVerdict:result.verdict,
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
  const impedances=[source.sourceOhm,source.faultOhm],boxes=ranges?[ranges.source.sourceOhm,ranges.source.faultOhm]:null,pathBoxes=ranges?[[],[]]:null;
  for(const row of rows){
   const z=coords(mode,row.impedance,true),len=row.impedanceKind==='perM'?rational(row.lengthM):rat(1n);
   if(len!==null&&cmp(len,zero)<0n)fail('FAULT_LENGTH');
   impedances.push(z.map((x,i)=>serial(mode==='DC'&&i===1?zero:x===null||len===null?null:mul(x,len))));
   if(boxes){const bounds=row.impedanceApplicability===true?get(ranges.model.impedances,key(row.definition)).value:unknownBox(mode);const zbox=serializeBox(scaleBox(mode,box(mode,bounds,true),len));boxes.push(zbox);pathBoxes[groups[0].includes(row)?0:1].push(zbox)}
  }
  const square=topology==='PASS'&&!ranges?seriesSquare(mode,source.openCircuitV,impedances):null;
  const evidence=ranges?(topology==='PASS'?seriesRange(mode,ranges.source.openCircuitV,boxes):{basis:mode==='DC'?'DC_ABS':'AC_RMS',minSquare:null,maxSquare:null,definedThroughout:false}):{basis:mode==='DC'?'DC_ABS':'AC_RMS',kind:'exact',square};
  worlds.push({modes:report.modes,topology,extra,...(ranges?{pathBoxes:topology==='PASS'?pathBoxes:null}:{}),prospectiveFault:evidence,contacts:Object.fromEntries(rows.filter(v=>v.address[0]==='contact').map(v=>[key(v.address),evidence])),calculation:(ranges?evidence.definedThroughout&&evidence.minSquare!==null&&evidence.maxSquare!==null:square!==null)?'PASS':'UNKNOWN',existenceProven:false})
 });
 return {profile,mode,worlds,physicalRatingVerdict:report.physicalRatingVerdict,completeProtectionAssessment:false,completeElectricalAssessment:false,scope:'conditional-single-source-series-fault'}
}
// A named four-terminal AC3 boundary; phase order is the existing S5-B convention.
const roles=['A','B','C','N'],pairs=['AB','AC','AN','BC','BN','CN'];
const phase={A:[1,0],B:[-1,-1],C:[0,1],N:[0,0]};
function phaseBoundary(p,ref){
 shape(ref,['node','boundary']);address(ref.node);
 let t=get(p.moduleTypes,get(p.nodes,ref.node[0]).type);
 for(const k of ref.node.slice(1))t=get(p.moduleTypes,get(t.parts,k).type);
 const g=get(t.powerBoundaries,ref.boundary);
 if(!Array.isArray(g.phaseOrder)||g.phaseOrder.length!==3||!Array.isArray(g.terminals)||g.terminals.length!==4||new Set(g.terminals).size!==4||new Set(g.phaseOrder).size!==3||g.phaseOrder.some(k=>!g.terminals.includes(k)))fail('FAULT_PHASE_BOUNDARY');
 return Object.fromEntries([...g.phaseOrder,g.terminals.find(k=>!g.phaseOrder.includes(k))].map((k,i)=>{get(t.terminals,k);return [roles[i],[...ref.node,k]]}))
}
function phaseVoltage(pair,amplitude){
 shape(amplitude,['min','max']);const lo=rational(amplitude.min),hi=rational(amplitude.max);
 if([lo,hi].some(x=>x!==null&&cmp(x,zero)<0n)||lo!==null&&hi!==null&&cmp(lo,hi)>0n)fail('FAULT_PHASE_VOLTAGE');
 if(!pairs.includes(pair))fail('FAULT_PHASE_PAIR');
 return phase[pair[0]].map((a,i)=>{
  const k=a-phase[pair[1]][i],scale=x=>k===0?zero:x===null?null:mul(x,rat(BigInt(k)));
  return {min:serial(scale(k<0?hi:lo)),max:serial(scale(k<0?lo:hi))}
 })
}
// A balanced three-phase common-point fault needs three identical, known phase-path
// impedances. Equal *intervals* alone do not prove equality of their actual values.
function exactPathBox(rows){
 const sum=[zero,zero];
 for(const row of rows){
  const z=box('AC3',row,true);
  if(z.some(([a,b])=>a===null||b===null||cmp(a,b)!==0n))return null;
  for(let i=0;i<2;i++)sum[i]=add(sum[i],z[i][0])
 }
 return sum
}
function balancedCase(req,maps,id,g,rolePoles,zone,target){
 const unknown={basis:'AC_RMS',minSquare:null,maxSquare:null,definedThroughout:false};
 const phases=['A','B','C'],keys=phases.map(k=>rolePoles[k]),pairs=['AB','AC','BC'];
 const source=req.balanced;
 const ws=pairs.map(k=>maps.get(k)?.get(id));
 let physical='UNKNOWN',evidence=unknown;
 if(ws.every(w=>w?.topology==='PASS'&&w.pathBoxes!==null)){
  const zs=ws.flatMap(w=>w.pathBoxes.map(exactPathBox));
  if(zs.every(z=>z!==null)&&zs.every(z=>z.every((v,i)=>cmp(v,zs[0][i])===0n))){
   physical='PASS';
   evidence=seriesRange('AC3',phaseVoltage('AN',req.phaseV),[source.sourcePhaseOhm,serializeBox(zs[0].map(v=>[v,v])),source.faultPhaseOhm])
  }
 }
 const calculation=physical==='PASS'&&evidence.definedThroughout&&evidence.minSquare!==null&&evidence.maxSquare!==null?'PASS':'UNKNOWN';
 const placement=g.placement==='FAIL'?'FAIL':g.placement==='PASS'&&physical==='PASS'&&phases.every(k=>zone.has(key(target[k])))?'PASS':'UNKNOWN';
 return {kind:'L-L-L-balanced',target:phases.map(k=>target[k]),contacts:keys.map(JSON.parse),equalPhasePaths:physical,prospectiveFault:evidence,placement,calculation,neutralFaultCurrentZero:calculation==='PASS'?true:null,existenceProven:false}
}
function evaluateAC3Faults(p,scenario,req,model,choices=new Map(),admittedRows=new Map()){
 db.assertJson(req);shape(req,['sourceBoundary','targetBoundary','phaseV','source','complete','paths','cases','group'],['balanced']);
 if(Object.hasOwn(req,'balanced')){shape(req.balanced,['sourcePhaseOhm','faultPhaseOhm']);box('AC3',req.balanced.sourcePhaseOhm,true);box('AC3',req.balanced.faultPhaseOhm,true)}
 const profile=get(p.scenarios,scenario).profile;if(get(p.profiles,profile).currentKind!=='AC3')fail('FAULT_AC3_PROFILE');
 if(typeof req.complete!=='boolean'||get(p.sources,req.source).kind!=='synthetic')fail('FAULT_SOURCE');
 const source=phaseBoundary(p,req.sourceBoundary),target=phaseBoundary(p,req.targetBoundary);
 if(key(req.sourceBoundary.node)===key(req.targetBoundary.node))fail('FAULT_BOUNDARY_IDENTITY');
 shape(req.paths,roles);
 const groupResult=evaluateGroup(p,scenario,req.group,choices,admittedRows);
 if(key(sorted(req.group.sources.map(key)))!==key(sorted(Object.values(source).map(key))))fail('FAULT_GROUP_SOURCES');
 const contacts=new Set(req.group.poles.map(v=>key(v.contact))),rolePoles={};
 const allPaths=new Set();
 for(const role of roles){
  const path=req.paths[role];if(!Array.isArray(path)||!path.length)fail('FAULT_PHASE_PATH');
  const ids=path.map(address);for(const id of ids){if(allPaths.has(id))fail('FAULT_PHASE_PATH_OVERLAP');allPaths.add(id)}
  const poles=ids.filter(id=>contacts.has(id));
  if(poles.length>1||role!=='N'&&poles.length!==1)fail('FAULT_PHASE_POLE');
  rolePoles[role]=poles[0]??null
 }
 if(new Set(Object.values(rolePoles).filter(x=>x!==null)).size!==contacts.size)fail('FAULT_PHASE_POLE');
 const reports=new Map(),cases=dict(req.cases);
 if(!cases.length)fail('FAULT_CASES');
 for(const [id,c] of cases){
  if(!pairs.includes(id))fail('FAULT_PHASE_PAIR');
  shape(c,['sourceOhm','faultOhm']);
  const [a,b]=id,voltage=phaseVoltage(id,req.phaseV);
  const x=evaluateSeriesFaultRange(p,scenario,{source:[source[a],source[b]],receiving:[target[a],target[b]],outgoing:req.paths[a],returning:req.paths[b],budgetV:null,budgetKind:'phasor'},model,{source:req.source,complete:req.complete,openCircuitV:voltage,sourceOhm:c.sourceOhm,faultOhm:c.faultOhm},choices,admittedRows);
  reports.set(id,new Map(x.worlds.map(w=>[key(Object.entries(w.modes).sort()),{...w,voltage}])))
 }
 const worlds=groupResult.worlds.map(g=>{
  const id=key(Object.entries(g.modes).sort()),zone=new Set(g.zone.map(key)),byPole=Object.fromEntries([...contacts].sort().map(k=>[k,{}]));
  const cases=Object.fromEntries([...reports].sort(([a],[b])=>a<b?-1:1).map(([name,map])=>{
   const w=map.get(id);if(!w)fail('FAULT_WORLD_IDENTITY');
   const required=[...name].map(role=>rolePoles[role]).filter(x=>x!==null);
   const covered=[...name].every(role=>rolePoles[role]===null||zone.has(key(target[role])));
   const attached=w.topology==='PASS'&&required.every(k=>Object.hasOwn(w.contacts,k));
   const placement=g.placement==='FAIL'?'FAIL':g.placement==='PASS'&&covered&&attached?'PASS':'UNKNOWN';
   for(const k of required)byPole[k][name]=attached?w.contacts[k]:null;
   return [name,{kind:name.includes('N')?'L-N':'L-L',source:name.split('').map(k=>source[k]),target:name.split('').map(k=>target[k]),voltage:w.voltage,prospectiveFault:w.prospectiveFault,placement,calculation:w.calculation,contacts:required.map(JSON.parse)}]
  }));
  const missing=pairs.filter(k=>!Object.hasOwn(cases,k));
  const coverage=limitConjunction([...Object.values(cases).map(c=>c.placement),...(missing.length?['UNKNOWN']:[])]);
  const balanced=Object.hasOwn(req,'balanced')?balancedCase(req,reports,id,g,rolePoles,zone,target):null;
  if(balanced)for(const contact of balanced.contacts)byPole[key(contact)].ABC=balanced.calculation==='PASS'?balanced.prospectiveFault:null;
  return {modes:g.modes,group:g,cases,byPole,missing,coverage,balanced,conditionalVerdict:limitConjunction([g.conditionalVerdict,coverage,...Object.values(cases).flatMap(c=>[c.placement,c.calculation]),...(balanced?[balanced.placement,balanced.calculation]:[])]),existenceProven:false}
 });
 return {profile,worlds,rolePoles:Object.fromEntries(roles.map(k=>[k,rolePoles[k]===null?null:JSON.parse(rolePoles[k])])),physicalRatingVerdict:groupResult.physicalRatingVerdict,completeProtectionAssessment:false,completeElectricalAssessment:false,scope:'conditional-ac3-two-terminal-fault-cases'}
}
// DC/AC1 adapter: A and N are ordered conductor roles, not an earthing claim.
function evaluateTwoTerminalFaults(p,scenario,req,model,choices=new Map(),admittedRows=new Map()){
 db.assertJson(req);shape(req,['source','receiving','paths','group','fault']);
 const profile=get(p.scenarios,scenario).profile,mode=get(p.profiles,profile).currentKind;
 if(!['DC','AC1'].includes(mode))fail('FAULT_TWO_TERMINAL_PROFILE');
 for(const pair of [req.source,req.receiving]){
  if(!Array.isArray(pair)||pair.length!==2)fail('FAULT_TERMINAL_PAIR');
  unique(pair.map(address))
 }
 if(new Set([...req.source,...req.receiving].map(key)).size!==4)fail('FAULT_BOUNDARY_IDENTITY');
 shape(req.paths,['A','N']);
 const group=evaluateGroup(p,scenario,req.group,choices,admittedRows);
 if(key(sorted(req.group.sources.map(key)))!==key(sorted(req.source.map(key))))fail('FAULT_GROUP_SOURCES');
 const contacts=new Set(req.group.poles.map(v=>key(v.contact))),rolePoles={};
 for(const role of ['A','N']){
  const path=req.paths[role];if(!Array.isArray(path)||!path.length)fail('FAULT_PHASE_PATH');
  const poles=path.map(address).filter(id=>contacts.has(id));
  if(poles.length>1||role==='A'&&poles.length!==1)fail('FAULT_PHASE_POLE');
  rolePoles[role]=poles[0]??null
 }
 if(new Set(Object.values(rolePoles).filter(x=>x!==null)).size!==contacts.size)fail('FAULT_PHASE_POLE');
 const f=evaluateSeriesFaultRange(p,scenario,{source:req.source,receiving:req.receiving,outgoing:req.paths.A,returning:req.paths.N,budgetV:null,budgetKind:'phasor'},model,req.fault,choices,admittedRows);
 const worldId=w=>key(Object.entries(w.modes).sort()),reports=new Map(f.worlds.map(w=>[worldId(w),w]));
 const worlds=group.worlds.map(g=>{
  const w=reports.get(worldId(g));if(!w)fail('FAULT_WORLD_IDENTITY');
  const zone=new Set(g.zone.map(key)),required=Object.values(rolePoles).filter(x=>x!==null);
  const covered=['A','N'].every((role,i)=>rolePoles[role]===null||zone.has(key(req.receiving[i])));
  const attached=w.topology==='PASS'&&required.every(k=>Object.hasOwn(w.contacts,k));
  const placement=g.placement==='FAIL'?'FAIL':g.placement==='PASS'&&covered&&attached?'PASS':'UNKNOWN';
  const fcase={kind:mode==='DC'?'DC-two-terminal':'AC1-two-terminal',source:req.source,target:req.receiving,voltage:req.fault.openCircuitV,prospectiveFault:w.prospectiveFault,placement,calculation:w.calculation,contacts:required.map(JSON.parse)};
  return {modes:g.modes,group:g,cases:{AN:fcase},byPole:Object.fromEntries(required.map(k=>[k,{AN:attached?w.contacts[k]:null}])),missing:[],coverage:placement,balanced:null,conditionalVerdict:limitConjunction([g.conditionalVerdict,placement,w.calculation]),existenceProven:false}
 });
 return {profile,worlds,rolePoles:Object.fromEntries(['A','N'].map(k=>[k,rolePoles[k]===null?null:JSON.parse(rolePoles[k])])),physicalRatingVerdict:group.physicalRatingVerdict,completeProtectionAssessment:false,completeElectricalAssessment:false,scope:'conditional-two-terminal-fault-case'}
}
function evaluateFaultCases(p,scenario,req,model,choices=new Map(),admittedRows=new Map()){
 const mode=get(p.profiles,get(p.scenarios,scenario).profile).currentKind;
 return (mode==='AC3'?evaluateAC3Faults:evaluateTwoTerminalFaults)(p,scenario,req,model,choices,admittedRows)
}
// Parameter-only guarantees: a manufacturer-style upper bound is not a
// measured outcome, and a prospective RMS current is not let-through energy.
const sq=x=>x===null?null:mul(x,x);
const sqInterval=v=>interval(v).map(sq);
const faultNames=mode=>mode==='AC3'?[...pairs,'ABC']:['AN'];
function guaranteeWhen(w,installation=false){
 shape(w,[],installation?['ambientC','installation']:['ambientC']);
 if(Object.hasOwn(w,'ambientC')&&(!Array.isArray(w.ambientC)||w.ambientC.length!==2||w.ambientC.some(x=>!Number.isFinite(x))||w.ambientC[0]>w.ambientC[1]))fail('GUARANTEE_CONDITION');
 if(Object.hasOwn(w,'installation')&&(typeof w.installation!=='string'||!w.installation.length))fail('GUARANTEE_CONDITION')
}
function validateGroupProtection(p,profile,m){
 db.assertJson(m);shape(m,['profile','devices','thermal','conditions']);
 if(m.profile!==profile)fail('GUARANTEE_PROFILE');
 const names=faultNames(get(p.profiles,profile).currentKind);
 const synthetic=id=>{if(get(p.sources,id).kind!=='synthetic')fail('GUARANTEE_SOURCE')};
 for(const [type,dev] of dict(m.devices)){
  get(p.moduleTypes,type);shape(dev,['source','nominalA','cases'],['conventionalTripA']);synthetic(dev.source);number(dev.nominalA,true);if(Object.hasOwn(dev,'conventionalTripA'))number(dev.conventionalTripA,true);
  for(const [id,c] of dict(dev.cases)){
   if(!names.includes(id))fail('GUARANTEE_CASE');
   shape(c,['breakingCapacityA','maxVoltageV','bandA','maxClearS','energyUpperA2s','when']);
   number(c.breakingCapacityA,true);number(c.maxVoltageV,true);interval(c.bandA);number(c.maxClearS,true);number(c.energyUpperA2s);guaranteeWhen(c.when)
  }
 }
 for(const [id,row] of dict(m.thermal)){
  shape(row,['definition','source','k','maxDurationS','when']);synthetic(row.source);
  if(address(row.definition)!==id||row.definition.length!==2||row.definition[0]!=='conductorTypes')fail('THERMAL_DEFINITION');
  get(p.conductorTypes,row.definition[1]);number(row.k,true);const duration=number(row.maxDurationS,true);
  if(duration!==null&&cmp(duration,rat(5n))>0n)fail('ADIABATIC_DURATION');
  guaranteeWhen(row.when,true)
 }
 for(const [id,c] of dict(m.conditions)){
  if(!names.includes(id))fail('GUARANTEE_CASE');
  shape(c,['requiredClearS','recoveryVoltageV']);number(c.requiredClearS,true);interval(c.recoveryVoltageV)
 }
}
function applyGroupProtection(p,scenario,req,evaluation,m,choices,admittedRows){
 const profile=evaluation.profile,mode=get(p.profiles,profile).currentKind;
 validateGroupProtection(p,profile,m);
 const physical=new Map();
 assessProject(p,scenario,choices,admittedRows,({result})=>physical.set(key(Object.entries(result.modes).sort()),result));
 const worlds=evaluation.worlds.map(w=>{
  const result=physical.get(key(Object.entries(w.modes).sort()));if(!result)fail('FAULT_WORLD_IDENTITY');
  const type=w.group.poles[0].definition[1],dev=Object.hasOwn(m.devices,type)?m.devices[type]:null;
  const loads=Object.fromEntries(w.group.poles.map(v=>[key(v.contact),dev===null?'UNKNOWN':checkMagnitude(mode,v.current,dev.nominalA)]));
  const cases={...w.cases,...(w.balanced?{ABC:w.balanced}:{})};
  const rows=Object.fromEntries(Object.entries(cases).map(([id,f])=>{
   const c=dev!==null&&Object.hasOwn(dev.cases,id)?dev.cases[id]:null,conditions=Object.hasOwn(m.conditions,id)?m.conditions[id]:null;
   const applicable=c!==null&&f.contacts.every(a=>applicability({profile,when:c.when},profile,get(result.checks,key(a)).environment)===true);
   const vMax=applicable?number(c.maxVoltageV,true):null;
   // The device voltage rating must cover both the declared nominal source
   // voltage of this fault kind and an independent recovery-stress envelope.
   const voltage2=mode==='AC3'?interval(req.phaseV).map(x=>x===null?null:mul(sq(x),rat(id.includes('N')?1n:3n))):normRange(mode,box(mode,req.fault.openCircuitV));
   const voltage=limitConjunction([cap(voltage2,sq(vMax)),cap(conditions===null?[null,null]:interval(conditions.recoveryVoltageV),vMax)]);
   const e=f.prospectiveFault,range=[number(e.minSquare),number(e.maxSquare)];
   const eligible=applicable&&voltage==='PASS';
   const capacity=eligible?cap(range,sq(number(c.breakingCapacityA,true))):'UNKNOWN';
   const band=eligible&&e.definedThroughout?within(range,sqInterval(c.bandA)):'UNKNOWN';
   const guaranteed=f.calculation==='PASS'&&f.placement==='PASS'&&capacity==='PASS'&&band==='PASS';
   const time=guaranteed?number(c.maxClearS,true):null,energy=guaranteed?number(c.energyUpperA2s):null;
   const clearing=cap([null,time],conditions===null?null:number(conditions.requiredClearS,true));
   const paths=[...id].flatMap(role=>get(req.paths,role)),targets=[];
   for(const a of paths){
    // Selected group contacts are covered by the group interruption claim.
    if(f.contacts.some(k=>key(k)===key(a)))continue;
    let limit=null,verdict='UNKNOWN';
    const row=Object.hasOwn(result.checks,key(a))?result.checks[key(a)]:null;
    const def=row?.definition,th=def&&Object.hasOwn(m.thermal,key(def))?m.thermal[key(def)]:null;
    // R8 admits only individually defined external wires, not cable assemblies
    // or other conductive device sections with no short-circuit witness.
    if(guaranteed&&a[0]==='external'&&def?.[0]==='conductorTypes'&&th&&applicability({profile,when:th.when},profile,row.environment)===true){
     const duration=number(th.maxDurationS,true),k=number(th.k,true),section=number(get(p.conductorTypes,def[1]).sectionMm2,true);
     if(time!==null&&duration!==null&&cmp(time,duration)<=0n&&k!==null&&section!==null){
      limit=sq(mul(k,section));verdict=cap([null,energy],limit)
     }
    }
    targets.push([key(a),{address:a,definition:def??null,energyLimitA2s:serial(limit),verdict}])
   }
   const thermal=limitConjunction(targets.map(([,v])=>v.verdict));
   const checks={placement:f.placement,calculation:f.calculation,voltage,breakingCapacity:capacity,faultBand:band,clearing,thermal};
   return [id,{checks,clearTimeUpperS:serial(time),energyUpperA2s:serial(energy),targets:Object.fromEntries(targets),conditionalVerdict:limitConjunction(Object.values(checks))}]
  }));
  const missing=faultNames(mode).filter(k=>!Object.hasOwn(rows,k));
  const coverage=missing.length?'UNKNOWN':'PASS';
  const conditionalVerdict=limitConjunction([w.conditionalVerdict,coverage,...Object.values(loads),...Object.values(rows).map(x=>x.conditionalVerdict)]);
  return {modes:w.modes,deviceType:type,loads,cases:rows,missing,coverage,conditionalVerdict,verdict:conditionalVerdict==='FAIL'?'FAIL':'UNKNOWN',existenceProven:false}
 });
 const vs=worlds.map(w=>w.conditionalVerdict),conditionalVerdict=vs.every(v=>v==='FAIL')?'FAIL':vs.every(v=>v==='PASS')?'PASS':'UNKNOWN';
 return {worlds,conditionalVerdict,verdict:conditionalVerdict==='FAIL'?'FAIL':'UNKNOWN',completeProtectionAssessment:false,scope:mode==='AC3'?'conditional-ac3-parameter-guarantees':'conditional-two-terminal-parameter-guarantees'}
}
function evaluateAC3Protection(p,scenario,req,model,protection,choices=new Map(),admittedRows=new Map()){
 return applyGroupProtection(p,scenario,req,evaluateAC3Faults(p,scenario,req,model,choices,admittedRows),protection,choices,admittedRows)
}
function evaluateProtectionCases(p,scenario,req,model,protection,choices=new Map(),admittedRows=new Map()){
 return applyGroupProtection(p,scenario,req,evaluateFaultCases(p,scenario,req,model,choices,admittedRows),protection,choices,admittedRows)
}
// Deliberately narrow replacement: a leaf with exactly the same structural
// interface, behavior, mounting and terminal-admission rules. Only limit rows
// and separately bound impedance evidence may differ.
function replacementSkeleton(t){
 if(['parts','fixed','bindings','wires','internalCables'].some(k=>Object.keys(t[k]||{}).length))fail('DEVICE_REPLACEMENT_LEAF');
 const q=clone(t);
 for(const rows of [q.terminals,q.insulation,q.behavior?.contacts])for(const v of Object.values(rows||{}))delete v.limits;
 return q
}
function assertDeviceReplacement(p,type,skeleton){
 if(!isDeepStrictEqual(skeleton,replacementSkeleton(get(p.moduleTypes,type))))fail('DEVICE_REPLACEMENT_INTERFACE')
}
function evaluateDeviceAlternatives(p,scenario,req,model,candidates,choices=new Map(),admittedRows=new Map(),protection=null){
 db.assertJson(p);db.assertJson(candidates);
 const entries=dict(candidates).sort(([a],[b])=>a<b?-1:a>b?1:0);
 if(!entries.length||entries.length>64)fail('DEVICE_ALTERNATIVE_COUNT');
 // Validate the original carrier before any detached replacement.
 const baseline=evaluateFaultCases(p,scenario,req,model,choices,admittedRows);
 const path=req.group.poles[0].contact.slice(1,-1);
 if(path.length!==1)fail('DEVICE_REPLACEMENT_OCCURRENCE');
 const node=path[0],original=get(p.nodes,node).type,old=get(p.moduleTypes,original),skeleton=replacementSkeleton(old);
 const alternatives=[];
 for(const [id,c] of entries){
  shape(c,['type']);
  assertDeviceReplacement(p,c.type,skeleton);
  const q=clone(p);q.nodes[node].type=c.type;
  // Do not copy impedance rows or use a cached electrical report.
  const evaluation=c.type===original?baseline:evaluateFaultCases(q,scenario,req,model,choices,admittedRows);
  const protectedResult=protection===null?null:applyGroupProtection(q,scenario,req,evaluation,protection,choices,admittedRows);
  const byMode=new Map((protectedResult?.worlds||[]).map(w=>[key(Object.entries(w.modes).sort()),w]));
  const worlds=evaluation.worlds.map(w=>{
   const pr=byMode.get(key(Object.entries(w.modes).sort()));
   const checks={faults:w.conditionalVerdict,attachments:w.group.attachmentVerdict,ratings:w.group.physicalRatingVerdict,...(pr?{protection:pr.conditionalVerdict}:{})};
   const conditionalVerdict=limitConjunction(Object.values(checks));
   return {...w,checks,...(pr?{protection:pr}:{}),conditionalVerdict,verdict:conditionalVerdict==='FAIL'?'FAIL':'UNKNOWN'}
  });
  const vs=worlds.map(w=>w.conditionalVerdict),conditionalVerdict=vs.every(v=>v==='FAIL')?'FAIL':vs.every(v=>v==='PASS')?'PASS':'UNKNOWN';
  alternatives.push([id,{type:c.type,worlds,conditionalVerdict,verdict:conditionalVerdict==='FAIL'?'FAIL':'UNKNOWN'}])
 }
 return {node:path,originalType:original,baseline,alternatives:Object.fromEntries(alternatives),selected:null,applied:false,verdict:alternatives.every(([,v])=>v.verdict==='FAIL')?'FAIL':'UNKNOWN',completeProtectionAssessment:false,completeElectricalAssessment:false,scope:'conditional-leaf-device-replacements-'+get(p.profiles,baseline.profile).currentKind.toLowerCase()}
}
// Joint, finite DC/AC1/AC3 alternatives over an identical set of individual wires.
// Normal-mode impedance observations are independent of the fault model.
function evaluateJointAlternatives(p,scenario,req,faultModel,protection,normal,candidates,choices=new Map(),admittedRows=new Map()){
 db.assertJson(p);db.assertJson(normal);db.assertJson(candidates);
 const mode=get(p.profiles,get(p.scenarios,scenario).profile).currentKind,activeRoles=mode==='AC3'?['A','B','C']:['A'];
 shape(normal,['model','budgetsV','tripFactor']);shape(normal.budgetsV,activeRoles);number(normal.tripFactor,true);
 for(const v of Object.values(normal.budgetsV))number(v);
 const entries=dict(candidates).sort(([a],[b])=>a<b?-1:a>b?1:0);
 if(!entries.length||entries.length>64)fail('ALTERNATIVE_COUNT');
 const baseline=evaluateFaultCases(p,scenario,req,faultModel,choices,admittedRows),profile=baseline.profile;
 validateGroupProtection(p,profile,protection);
 const path=req.group.poles[0].contact.slice(1,-1);
 if(path.length!==1)fail('DEVICE_REPLACEMENT_OCCURRENCE');
 const node=path[0],original=get(p.nodes,node).type,skeleton=replacementSkeleton(get(p.moduleTypes,original));
 const poles=new Set(req.group.poles.map(v=>key(v.contact))),targets=[];
 for(const a of Object.values(req.paths).flat()){
  if(a[0]==='external'&&a.length===2)targets.push(a[1]);
  else if(!poles.has(key(a)))fail('JOINT_PATH_SCOPE')
 }
 if(!targets.length||new Set(targets).size!==targets.length)fail('JOINT_PATH_SCOPE');
 targets.sort();
 const source=mode==='AC3'?phaseBoundary(p,req.sourceBoundary):{A:req.source[0],N:req.source[1]},target=mode==='AC3'?phaseBoundary(p,req.targetBoundary):{A:req.receiving[0],N:req.receiving[1]};
 const alternatives=[],ranking=[];
 for(const [id,c] of entries){
  shape(c,['type','wires']);dict(c.wires);
  if(key(sorted(Object.keys(c.wires)))!==key(targets))fail('ALTERNATIVE_SCOPE');
  assertDeviceReplacement(p,c.type,skeleton);
  const dev=Object.hasOwn(protection.devices,c.type)?protection.devices[c.type]:null;
  // A finite ranking requires known objective coordinates; absence is an invalid
  // ranking input, not a physical FAIL. Other unknown characteristics stay UNKNOWN.
  const nominal=dev===null?null:number(dev.nominalA,true);if(nominal===null)fail('JOINT_RANK_NOMINAL');
  const x=replace(p,{wires:c.wires,cables:{}}),q=x.project;q.nodes[node].type=c.type;
  const fault=evaluateFaultCases(q,scenario,req,faultModel,choices,admittedRows);
  const guards=applyGroupProtection(q,scenario,req,fault,protection,choices,admittedRows);
  const worldId=w=>key(Object.entries(w.modes).sort());
  const byMode=new Map(guards.worlds.map(w=>[worldId(w),w])),voltage=new Map();
  for(const role of activeRoles){
   const ev=evaluatePath(q,scenario,{source:[source[role],source.N],receiving:[target[role],target.N],outgoing:req.paths[role],returning:req.paths.N,budgetV:normal.budgetsV[role],budgetKind:'phasor'},normal.model,choices,admittedRows);
   voltage.set(role,new Map(ev.worlds.map(w=>[worldId(w),w])))
  }
  const worlds=[];
  assessProject(q,scenario,choices,admittedRows,({ctx,result})=>{
   const id=worldId(result),guard=byMode.get(id);if(!guard)fail('FAULT_WORLD_IDENTITY');
   const coordination=Object.fromEntries(x.subjects.map(a=>{
    const row=get(result.checks,key(a));
    return [key(a),coordinateLoad(q,row.definition,profile,row.environment,row.quantities.current.evidence,dev.nominalA,dev.conventionalTripA??null,normal.tripFactor,admittedRows)]
   }));
   const all=ctx.physical.base.attachments;
   const attachments=Object.fromEntries(x.touched.map(k=>[k,get(all,k)]));
   const attachmentVerdict=Object.values(all).some(v=>v.verdict==='FAIL')?'FAIL':limitConjunction(Object.values(attachments).map(v=>v.verdict));
   const normalPaths=Object.fromEntries([...voltage].map(([k,map])=>{const w=map.get(id);if(!w)fail('FAULT_WORLD_IDENTITY');return [k,w]}));
   const checks={ratings:result.verdict,attachments:attachmentVerdict,coordination:limitConjunction(Object.values(coordination).map(v=>v.verdict)),voltage:limitConjunction(Object.values(normalPaths).map(v=>v.checks.mode==='FAIL'?'FAIL':v.conditionalVerdict)),protection:guard.conditionalVerdict};
   const conditionalVerdict=result.compatibility==='FAIL'?'FAIL':limitConjunction(Object.values(checks));
   worlds.push({modes:result.modes,checks,coordination,attachments,normalPaths,protection:guard,conditionalVerdict,verdict:conditionalVerdict==='FAIL'?'FAIL':'UNKNOWN',existenceProven:false})
  });
  const vs=worlds.map(w=>w.conditionalVerdict),conditionalVerdict=vs.every(v=>v==='FAIL')?'FAIL':vs.every(v=>v==='PASS')?'PASS':'UNKNOWN';
  const nominalA=serial(nominal);
  alternatives.push([id,{type:c.type,wires:c.wires,sectionMm2:x.section,nominalA,worlds,conditionalVerdict,verdict:conditionalVerdict==='FAIL'?'FAIL':'UNKNOWN'}]);
  ranking.push([id,{sectionMm2:x.section,nominalA,verdict:conditionalVerdict}])
 }
 const conditionalSelection=choose(Object.fromEntries(ranking));
 return {profile,node:path,targets,alternatives:Object.fromEntries(alternatives),conditionalSelection,selected:null,applied:false,verdict:conditionalSelection.verdict==='FAIL'?'FAIL':'UNKNOWN',completeProtectionAssessment:false,completeElectricalAssessment:false,scope:'conditional-'+mode.toLowerCase()+'-uniform-joint-replacements'}
}
module.exports={evaluateGroup,evaluateSeriesFault,seriesSquare,evaluateSeriesFaultRange,seriesRange,evaluateAC3Faults,phaseVoltage,evaluateDeviceAlternatives,evaluateAC3Protection,evaluateJointAlternatives,evaluateFaultCases,evaluateProtectionCases};
