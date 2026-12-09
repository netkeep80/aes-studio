'use strict';
// Finite conditional sizing algebra. No catalogue admission or physical solver.
const {dict,get,shape,fail,own}=require('./hybrid-witness.cjs');
const {rat,zero,rational,serial,neg,add,sub,mul,div,cmp}=require('./hybrid-arithmetic.cjs');
const {magnitudeEvidence,assess}=require('./characteristic-evidence.cjs');
const {limitConjunction,limitVerdict}=require('./characteristics-witness.cjs');
const sq=x=>mul(x,x),known=x=>x!==null,isZero=x=>known(x)&&cmp(x,zero)===0n;
const plus=(a,b)=>a===null||b===null?null:add(a,b);
const minus=(a,b)=>a===null||b===null?null:sub(a,b);
const times=(a,b)=>isZero(a)||isZero(b)?zero:a===null||b===null?null:mul(a,b);
const nonnegative=(x,positive=false)=>{const a=rational(x);if(a!==null&&cmp(a,zero)<(positive?1n:0n))fail('NONNEGATIVE');return a};
const basis=mode=>mode==='DC'?'DC_ABS':['AC1','AC3'].includes(mode)?'AC_RMS':fail('MODE');
function pair(mode,v){
 basis(mode);
 if(!Array.isArray(v)||v.length!==2)fail('COORDINATES');
 const x=v.map(rational);if(mode==='DC'&&!isZero(x[1]))fail('DC_COORDINATE');return x
}
// AC3 is Q(omega), not an implicit conversion from Cartesian impedance.
function product(mode,[a,b],[c,d]){
 const re=minus(times(a,c),times(b,d)),im=plus(times(a,d),times(b,c));
 return mode==='AC3'?[re,minus(im,times(b,d))]:[re,im]
}
function norm(mode,x){return rational(magnitudeEvidence(mode,x).square)}
function checkMagnitude(mode,e,max){
 shape(e,['basis','kind','square']);
 if(e.basis!==basis(mode)||!['exact','upperBound','lowerBound'].includes(e.kind))fail('EVIDENCE_BASIS');
 const x=nonnegative(e.square),m=nonnegative(max);
 return limitVerdict(true,true,x===null||m===null?null:cmp(x,sq(m))<=0n,e.kind)
}
// |sqrt(A)-sqrt(B)| <= L, without approximating either radical.
function magnitudeDifference(A,B,L){
 if([A,B,L].some(x=>x===null))return 'UNKNOWN';
 const d=sub(add(A,B),sq(L));
 return cmp(d,zero)<=0n||cmp(sq(d),mul(rat(4n),mul(A,B)))<=0n?'PASS':'FAIL'
}
function voltageDrop(mode,source,paths,budget){
 const u=pair(mode,source),max=nonnegative(budget);
 shape(paths,['outgoing','returning']);
 const seen=new Set(),details={};
 function path(name){
  if(!Array.isArray(paths[name])||!paths[name].length||paths[name].length>2048)fail('PATH');
  let sum=[zero,zero];
  const rows=[];
  for(const s of paths[name]){
   const lumped=own(s,'impedanceOhm');
   shape(s,lumped?['address','direction','impedanceOhm','currentA']:['address','direction','lengthM','impedancePerM','currentA']);
   if(!Array.isArray(s.address)||!s.address.length||s.address.some(k=>typeof k!=='string'||!k.length))fail('ADDRESS');
   const id=JSON.stringify(s.address);if(seen.has(id))fail('DUPLICATE_SEGMENT');seen.add(id);
   if(s.direction!==1&&s.direction!==-1)fail('DIRECTION');
   const l=lumped?rat(1n):nonnegative(s.lengthM),z=pair(mode,lumped?s.impedanceOhm:s.impedancePerM),i=pair(mode,s.currentA);
   const re=mode==='AC3'?minus(z[0],times(rat(1n,2n),z[1])):z[0];
   if(re!==null&&cmp(re,zero)<0n)fail('NEGATIVE_RESISTANCE');
   const d=product(mode,z,i).map(x=>times(times(x,l),rat(BigInt(s.direction))));
   sum=sum.map((x,k)=>plus(x,d[k]));rows.push({address:s.address,dropV:d.map(serial)})
  }
  details[name]=rows;return sum
 }
 const a=path('outgoing'),b=path('returning'),d=a.map((x,k)=>minus(x,b[k])),v=u.map((x,k)=>minus(x,d[k]));
 // A partial norm is a lower bound, never a complete squared magnitude.
 const exact=x=>x.every(known)?norm(mode,x):null;
 const A=exact(u),B=exact(v),E=magnitudeEvidence(mode,d);
 return {mode,basis:mode==='AC3'?'1,omega':mode==='AC1'?'1,j':'DC',sourceV:u.map(serial),receivingV:v.map(serial),differenceV:d.map(serial),sourceSquare:serial(A),receivingSquare:serial(B),differenceEvidence:E,
  direction:A===null||B===null?'UNKNOWN':cmp(A,B)>0n?'DROP':cmp(A,B)<0n?'RISE':'EQUAL',
  phasorBudget:checkMagnitude(mode,E,budget),magnitudeBudget:magnitudeDifference(A,B,max),details,completeElectricalAssessment:false}
}
// Conditions are caller-declared hypotheses. No fault-time/thermal/selectivity proof.
function coordinateLoad(p,address,profileId,env,load,nominal,conventionalTrip,k,admittedRows=new Map()){
 const mode=get(p.profiles,profileId).currentKind;
 const n=nonnegative(nominal,true),t=nonnegative(conventionalTrip,true),factor=nonnegative(k,true);
 const ev=x=>({basis:basis(mode),kind:'exact',square:serial(x===null?null:sq(x))});
 const checks={
  loadToNominal:checkMagnitude(mode,load,serial(n)),
  loadToConductor:assess(p,address,'current',profileId,env,load,admittedRows).verdict,
  nominalToConductor:assess(p,address,'current',profileId,env,ev(n),admittedRows).verdict,
  tripToConductor:assess(p,address,'current',profileId,env,ev(t===null||factor===null?null:div(t,factor)),admittedRows).verdict,
  tripNotBelowNominal:n===null||t===null?'UNKNOWN':cmp(t,n)>=0n?'PASS':'FAIL'
 };
 return {checks,verdict:limitConjunction(Object.values(checks))}
}
function coordinate(p,address,profileId,env,load,device,k,admittedRows=new Map()){
 const mode=get(p.profiles,profileId).currentKind;
 shape(device,['nominalA','conventionalTripA','breakingCapacityA','faultMax']);
 const cap=nonnegative(device.breakingCapacityA,true);
 const overload=coordinateLoad(p,address,profileId,env,load,device.nominalA,device.conventionalTripA,k,admittedRows);
 const result={...overload.checks,breakingCapacity:checkMagnitude(mode,device.faultMax,serial(cap))};
 return {checks:result,verdict:limitConjunction(Object.values(result)),faultClearance:'UNKNOWN',thermalWithstand:'UNKNOWN',completeProtectionAssessment:false}
}
// Finite alternatives already evaluated by the same conditional contract.
// Lexicographic objective: cross-section, nominal, stable key; unknown cheaper
// alternatives prevent proof of optimality. No automatic application to project.
module.exports={voltageDrop,coordinate,coordinateLoad,magnitudeDifference,checkMagnitude};
// NATIVE_RESEARCH_ONLY
function choose(candidates){
 const xs=dict(candidates).map(([id,c])=>{
  shape(c,['sectionMm2','nominalA','verdict']);
  const s=nonnegative(c.sectionMm2,true),n=nonnegative(c.nominalA,true);
  if(s===null||n===null||!['PASS','FAIL','UNKNOWN'].includes(c.verdict))fail('CANDIDATE');
  return {id,s,n,verdict:c.verdict}
 });
 if(xs.length>4096)fail('CANDIDATE_LIMIT');
 xs.sort((a,b)=>{const q=cmp(a.s,b.s)||cmp(a.n,b.n);return q<0n?-1:q>0n?1:a.id<b.id?-1:a.id>b.id?1:0});
 const first=xs.findIndex(x=>x.verdict==='PASS');
 return {ordered:xs.map(x=>x.id),feasible:xs.filter(x=>x.verdict==='PASS').map(x=>x.id),selected:first<0?null:xs[first].id,
  minimality:first<0?'UNKNOWN':xs.slice(0,first).every(x=>x.verdict==='FAIL')?'PASS':'UNKNOWN',
  verdict:first>=0?'PASS':xs.length&&xs.every(x=>x.verdict==='FAIL')?'FAIL':'UNKNOWN',applied:false,scope:'declared-candidate-set'}
}
Object.assign(module.exports,{choose});
