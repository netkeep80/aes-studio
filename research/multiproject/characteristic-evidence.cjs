'use strict';
// Finite C1A: conditional exact rating evidence, not an electrical safety certificate.
const {dict,get,shape,own,fail}=require('./hybrid-witness.cjs');
const {validateRows}=require('./characteristics-witness.cjs');
const db=require('./subject-runtime.cjs');
const key=JSON.stringify,bag=x=>x===undefined?{}:x,finite=x=>typeof x==='number'&&Number.isFinite(x);
const text=x=>{if(typeof x!=='string'||!x.trim())fail('SOURCE_TEXT')};
const nn=x=>{if(!finite(x)||x<0)fail('NONNEGATIVE')};
const pos=x=>{if(!finite(x)||x<=0)fail('POSITIVE')};
const integer=x=>{if(!Number.isSafeInteger(x)||x<0)fail('NONNEGATIVE_INTEGER')};
const nullable=(x,f)=>{if(x!==null)f(x)};
const range=x=>{if(!Array.isArray(x)||x.length!==2)fail('SECTION_RANGE');x.forEach(pos);if(x[0]>x[1])fail('SECTION_RANGE')};
const basis=mode=>mode==='DC'?'DC_ABS':mode==='AC1'||mode==='AC3'?'AC_RMS':fail('PROFILE');
function profile(p,id){
 const f=get(p.profiles,id),b=basis(f.currentKind);
 shape(f,b==='DC_ABS'?['currentKind','description','source']:['currentKind','description','source','frequencyHz']);
 text(f.description);if(f.source!=='synthetic')fail('PROFILE_SOURCE');if(b==='AC_RMS')pos(f.frequencyHz);return f
}
function provenance(p,id){
 if(id===null)return null;
 const s=get(p.sources,id);
 if(s.kind==='synthetic'){shape(s,['kind','reference']);text(s.reference)}
 else if(s.kind==='document'){
  shape(s,['kind','reference','revision','locator','sha256']);[s.reference,s.revision,s.locator].forEach(text);
  if(typeof s.sha256!=='string'||!/^[0-9a-f]{64}$/.test(s.sha256))fail('SOURCE_DIGEST')
 }else fail('SOURCE_KIND');
 return s
}
function definition(p,address){
 if(!Array.isArray(address)||address.some(x=>typeof x!=='string'||!x.length))fail('DEFINITION_ADDRESS');
 const [group,id,g,k,last]=address;
 if(group==='conductorTypes'||group==='cableTypes'){
  if(address.length!==2)fail('DEFINITION_ADDRESS');
  const owner=get(p[group],id);return {owner,rows:bag(owner.limits),kind:group==='conductorTypes'?'conductor':'cable',cores:group==='cableTypes'?dict(owner.cores).length:0}
 }
 if(group!=='moduleTypes')fail('DEFINITION_ADDRESS');
 const owner=get(p.moduleTypes,id),kinds={terminals:'terminal',fixed:'fixed',bindings:'binding',insulation:'insulation'};
 if(address.length===4&&own(kinds,g))return {owner,rows:bag(get(get(owner,g),k).limits),kind:kinds[g],cores:0};
 if(address.length===5&&g==='behavior'&&k==='contacts')return {owner,rows:bag(get(get(get(owner,'behavior'),'contacts'),last).limits),kind:'fixed',cores:0};
 fail('DEFINITION_ADDRESS')
}
function validateDefinition(p,address){
 const d=definition(p,address);
 // The strict row validator admits the original document directly.
 for(const [,r] of dict(d.rows)){
  shape(r,['quantity','unit','max','profile','source','when','basis']);dict(r.when);
  const f=profile(p,r.profile);if(r.basis!==basis(f.currentKind))fail('RATING_BASIS');
  provenance(p,r.source);
  if(own(r.when,'sectionMm2')){
   if(!['terminal','fixed','binding'].includes(d.kind)||r.quantity!=='current')fail('SECTION_CONTEXT');
   range(r.when.sectionMm2)
  }
 }
 validateRows(p,d.rows,d.kind,d.cores,true);
 return d
}
module.exports={profile,provenance,validateDefinition};
const {rat,binary,rational,zero,add,mul,cmp,serial}=require('./hybrid-arithmetic.cjs');
const {obliqueNorm}=require('./multipole-witness.cjs');
const {applicability,limitVerdict,limitConjunction,supportsQuantity}=require('./characteristics-witness.cjs');
const sq=x=>mul(x,x);
function environment(env){
 shape(env,[],['ambientC','installation','groupedCables','loadedMin','loadedMax','sectionMm2']);
 for(const [k,v] of dict(env)){
  nullable(v,k==='ambientC'?x=>{if(!finite(x))fail('AMBIENT')}:k==='installation'?text:k==='sectionMm2'?pos:k==='groupedCables'?x=>{integer(x);if(x===0)fail('GROUPED_CABLES')}:integer)
 }
 if(env.loadedMin!=null&&env.loadedMax!=null&&env.loadedMin>env.loadedMax)fail('LOADED_INTERVAL')
}
function magnitudeEvidence(mode,coordinates){
 const b=basis(mode);
 if(!Array.isArray(coordinates)||coordinates.length!==2||!own(coordinates,0)||!own(coordinates,1))fail('COORDINATES');
 const [a,c]=coordinates.map(rational);
 if(mode==='DC'){
  if(c===null||cmp(c,zero)!==0n)fail('DC_COORDINATE');
  return {basis:b,kind:'exact',square:serial(a===null?null:sq(a))}
 }
 if(a!==null&&c!==null)return {basis:b,kind:'exact',square:serial(mode==='AC3'?obliqueNorm([a,c]):add(sq(a),sq(c)))};
 const known=a??c;
 // x^2+y^2-xy=(y-x/2)^2+3x^2/4. Unknown coordinate is not zero.
 return {basis:b,kind:known===null?'exact':'lowerBound',square:serial(known===null?null:mode==='AC3'?mul(rat(3n,4n),sq(known)):sq(known))}
}
function assess(p,address,quantity,profileId,env,evidence,admittedRows=new Map(),verifyClaim=verifyRowReceipt){
 const d=validateDefinition(p,address);environment(env);
 if(!(admittedRows instanceof Map))fail('SOURCE_ADMISSION');
 const selected=profileId===null?null:profile(p,profileId);
 shape(evidence,['basis','kind','square']);
 if(!['DC_ABS','AC_RMS'].includes(evidence.basis)||!['exact','upperBound','lowerBound'].includes(evidence.kind))fail('MAGNITUDE_EVIDENCE');
 if(selected&&basis(selected.currentKind)!==evidence.basis)fail('EVIDENCE_BASIS');
 const x=rational(evidence.square);if(x!==null&&cmp(x,zero)<0n)fail('NEGATIVE_SQUARE');
 if(!supportsQuantity(d.kind,quantity))fail('QUANTITY');
 const rows=Object.fromEntries(dict(d.rows).filter(([,r])=>r.quantity===quantity).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([id,r])=>{
  const s=provenance(p,r.source);
  // This map is an independent caller-supplied admission of a precise extracted maximum.
  // Never obtain it from project JSON. Digest alone is not an authenticity proof.
  const sourceStatus=s===null?'MISSING':s.kind==='synthetic'?'SYNTHETIC':
    verifyClaim(p,address,id,admittedRows)?'ADMITTED':'UNVERIFIED';
  const w=r.when,extra=[];
  if(own(w,'sectionMm2'))extra.push(env.sectionMm2==null?null:env.sectionMm2>=w.sectionMm2[0]&&env.sectionMm2<=w.sectionMm2[1]);
  // Explicit null bounds must not coerce to zero in the C6 comparison.
  const applies=applicability(r,profileId,{...env,loadedMin:env.loadedMin??undefined,loadedMax:env.loadedMax??undefined},extra);
  const atMost=r.max===null||x===null||r.basis!==evidence.basis?null:cmp(x,sq(binary(r.max)))<=0n;
  const verdict=limitVerdict(applies,['SYNTHETIC','ADMITTED'].includes(sourceStatus),atMost,evidence.kind);
  return [id,{source:r.source,sourceStatus,applicability:applies,verdict,max:r.max,unit:r.unit,basis:r.basis}]
 }));
 return {definition:address,quantity,profile:profileId,evidence:{...evidence,square:serial(x)},rows,
  verdict:limitConjunction(Object.values(rows).map(r=>r.verdict)),completeElectricalAssessment:false,scope:'conditional-declared-characteristics'}
}
Object.assign(module.exports,{magnitudeEvidence,assess});
function parameterSourceStatus(p,kind,profileId,address,row,admittedRows,verifyClaim=verifyParameterReceipt){
 if(!(admittedRows instanceof Map))fail('SOURCE_ADMISSION');
 const src=provenance(p,row.source);
 if(src===null)return 'MISSING';
 if(src.kind==='synthetic')return 'SYNTHETIC';
 return verifyClaim(p,kind,profileId,address,row,admittedRows)?'ADMITTED':'UNVERIFIED'
}
const admitted=status=>status==='SYNTHETIC'||status==='ADMITTED';
Object.assign(module.exports,{parameterSourceStatus,admitted});
// One canonical claim serialization binds native digests and independently
// supplied receipts. A digest is not a signature.
function canonicalClaim(claim){
 db.assertJson(claim);
 return JSON.stringify(claim,(_,v)=>v!==null&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
}
function rowClaim(p,address,id){
 const d=definition(p,address),row=get(d.rows,id);
 return canonicalClaim({address,id,source:provenance(p,row.source),profile:profile(p,row.profile),definition:d.owner,row})
}
function parameterClaimKey(kind,profileId,address){
 if(!['impedance-point','impedance-range','device-guarantee','thermal'].includes(kind))fail('PARAMETER_KIND');
 return key([kind,profileId,...address])
}
function parameterClaim(p,kind,profileId,address,row){
 const id=parameterClaimKey(kind,profileId,address),owner=get(get(p,address[0]),address[1]);
 return canonicalClaim({id,address,profile:profile(p,profileId),definition:owner,source:provenance(p,row.source),row})
}
const verifiedReceipts=new WeakMap();
function verifyRowReceipt(p,address,id,claims){
 const verified=verifiedReceipts.get(claims);
 return verified!==undefined&&verified.has(rowClaim(p,address,id))
}
function verifyParameterReceipt(p,kind,profileId,address,row,claims){
 const verified=verifiedReceipts.get(claims);
 return verified!==undefined&&verified.has(parameterClaim(p,kind,profileId,address,row))
}
// External receipt file: SHA-256 -> complete claim. The immutable canonical
// strings remain private; project JSON cannot construct this capability.
async function prepareReceipts(raw){
 const entries=dict(db.parseJson(raw)),verified=new Set(),subtle=globalThis.crypto?.subtle;
 if(!subtle)fail('SOURCE_ADMISSION_CRYPTO');
 for(const [hash,claim] of entries){
  if(!/^[0-9a-f]{64}$/.test(hash))fail('SOURCE_ADMISSION_DIGEST');
  shape(claim,['address','id','source','profile','definition','row']);
  if(!Array.isArray(claim.address)||!claim.address.length||claim.address.some(x=>typeof x!=='string'||!x.length)||typeof claim.id!=='string'||!claim.id.length||claim.source?.kind!=='document')fail('SOURCE_ADMISSION_CLAIM');
  const canonical=canonicalClaim(claim),bytes=new TextEncoder().encode(canonical);
  const actual=Array.from(new Uint8Array(await subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(actual!==hash)fail('SOURCE_ADMISSION_DIGEST');
  verified.add(canonical)
 }
 const admittedRows=new Map();verifiedReceipts.set(admittedRows,verified);
 return {admittedRows,count:verified.size}
}
Object.assign(module.exports,{prepareReceipts});
// NATIVE_RESEARCH_ONLY
function claimDigest(p,address,id){return db.digestSha256(rowClaim(p,address,id))}
function parameterClaimDigest(p,kind,profileId,address,row){return db.digestSha256(parameterClaim(p,kind,profileId,address,row))}
function assessNative(p,address,quantity,profileId,env,evidence,admittedRows=new Map()){
 return assess(p,address,quantity,profileId,env,evidence,admittedRows,(p,a,id,claims)=>verifyRowReceipt(p,a,id,claims)||claims.has(key([...a,id]))&&claims.get(key([...a,id]))===claimDigest(p,a,id))
}
function parameterSourceStatusNative(p,kind,profileId,address,row,admittedRows){
 return parameterSourceStatus(p,kind,profileId,address,row,admittedRows,(p,k,f,a,r,claims)=>verifyParameterReceipt(p,k,f,a,r,claims)||claims.has(parameterClaimKey(k,f,a))&&claims.get(parameterClaimKey(k,f,a))===parameterClaimDigest(p,k,f,a,r))
}
Object.assign(module.exports,{assess:assessNative,claimDigest,parameterClaimKey,parameterClaimDigest,parameterSourceStatus:parameterSourceStatusNative});
