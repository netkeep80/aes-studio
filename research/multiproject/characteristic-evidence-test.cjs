'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {assess,magnitudeEvidence,claimDigest,parameterClaimDigest,parameterClaimKey,parameterSourceStatus,prepareReceipts}=require('./characteristic-evidence.cjs'),{clone}=require('./hybrid-witness.cjs');
const {rational,cmp,serial}=require('./hybrid-arithmetic.cjs'),{analyze}=require('./electrical-witness.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,r=(n,d=1)=>({n:String(n),d:String(d)}),eq=(a,b)=>assert.deepEqual(a,b),bad=(f,re)=>assert.throws(f,re);
const P=['moduleTypes','T','fixed','K'];
const row=(max,profile='ac',when={},source='SYN')=>({quantity:'current',unit:'A',max,profile,source,when,basis:profile==='dc-test'?'DC_ABS':'AC_RMS'});
const doc={kind:'document',reference:'Синтетический документ для проверки контракта',revision:'R1',locator:'Строка 7: максимальный ток',sha256:'1'.repeat(64)};
const fixture=()=>({profiles:{'dc-test':clone(F.profiles['dc-test']),ac:{currentKind:'AC1',description:'Контрольный AC1',source:'synthetic',frequencyHz:50},three:{currentKind:'AC3',description:'Контрольный AC3',source:'synthetic',frequencyHz:50}},sources:{...clone(F.sources),DOC:clone(doc)},
 moduleTypes:{T:{terminals:{a:{},b:{}},fixed:{K:{ends:['a','b'],limits:{x:row(10)}}}}}});
const check=(p,x,env={},id='ac',receipts=new Map())=>assess(p,P,'current',id,env,x,receipts);
const ev=(mode,a,b)=>magnitudeEvidence(mode,[a,b]),mut=(p,fn)=>{const x=clone(p);fn(x);return x};
let n=0,cases=0;function test(id,f){f();n++;console.log(id+' PASS')}
(async()=>{
 const p=fixture(),x=ev('AC1',6,-8);
 test('S5C1A-01 exact squared limits and basis',()=>{
  eq(x.square,r(100));assert.equal(check(p,x).verdict,'PASS');
  const smaller=mut(p,p=>p.moduleTypes.T.fixed.K.limits.x.max=9.999999999999998);
  assert.equal(check(smaller,x).verdict,'FAIL');
  assert.equal(check(p,x,{},'three').rows.x.verdict,'NOT_APPLICABLE');
  bad(()=>check(p,x,{},'dc-test'),/EVIDENCE_BASIS/);
  bad(()=>check(mut(p,p=>p.moduleTypes.T.fixed.K.limits.x.basis='DC_ABS'),x),/RATING_BASIS/);
  const big=mut(p,p=>p.moduleTypes.T.fixed.K.limits.x.max=Number.MAX_VALUE);
  assert.equal(check(big,ev('AC1',Number.MAX_VALUE,Number.MAX_VALUE)).verdict,'FAIL')
 });
 test('S5C1A-02 exact upper and lower evidence',()=>{
  const E=(kind,n)=>({basis:'AC_RMS',kind,square:r(n)});
  for(const [kind,v,verdict] of [['exact',100,'PASS'],['exact',101,'FAIL'],['upperBound',100,'PASS'],['upperBound',101,'UNKNOWN'],['lowerBound',100,'UNKNOWN'],['lowerBound',101,'FAIL']])assert.equal(check(p,E(kind,v)).verdict,verdict);
  assert.equal(check(p,ev('AC1',null,null)).verdict,'UNKNOWN');
  assert.equal(check(p,ev('AC1',11,null)).verdict,'FAIL');
  assert.equal(check(p,ev('AC1',10,null)).verdict,'UNKNOWN');
  const three=mut(p,p=>p.moduleTypes.T.fixed.K.limits.x=row(10,'three'));
  eq(ev('AC3',12,null).square,r(108));assert.equal(check(three,ev('AC3',12,null),{},'three').verdict,'FAIL');
  eq(ev('AC3',10,null).square,r(75));assert.equal(check(three,ev('AC3',10,null),{},'three').verdict,'UNKNOWN')
 });
 test('S5C1A-03 exact partial magnitude lower bound independent oracle',()=>{
  for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++){
   for(const mode of ['AC1','AC3']){
    const v=ev(mode,a,b),expected=mode==='AC3'?a*a+b*b-a*b:a*a+b*b;eq(v.square,r(expected));
    for(const partial of [ev(mode,a,null),ev(mode,null,b)])assert.ok(cmp(rational(partial.square),rational(v.square))<=0n);
    cases++
   }
  }assert.equal(cases,162)
 });
 test('S5C1A-04 section and independent conditions',()=>{
  const q=mut(p,p=>p.moduleTypes.T.fixed.K.limits={n:row(32,'ac',{sectionMm2:[4,4],ambientC:[0,50]}),m:row(41,'ac',{sectionMm2:[6,6],ambientC:[0,50]})});
  const v=ev('AC1',35,0);
  assert.equal(check(q,v,{sectionMm2:4,ambientC:30}).verdict,'FAIL');
  assert.equal(check(q,v,{sectionMm2:6,ambientC:30}).verdict,'PASS');
  assert.equal(check(q,v,{ambientC:30}).verdict,'UNKNOWN');
  assert.equal(check(q,v,{sectionMm2:4,ambientC:null}).verdict,'UNKNOWN');
  assert.equal(check(q,v,{sectionMm2:2.5,ambientC:30}).verdict,'UNKNOWN');
  assert.equal(check(q,v,{sectionMm2:6,ambientC:60}).rows.n.verdict,'NOT_APPLICABLE')
 });
 test('S5C1A-05 source admission binds exact definition, profile and row',()=>{
  const q=mut(p,p=>p.moduleTypes.T.fixed.K.limits.x.source='DOC');
  const v=ev('AC1',12,0),owner=q.moduleTypes.T,k=key([...P,'x']);
  assert.equal(check(q,v).rows.x.sourceStatus,'UNVERIFIED');assert.equal(check(q,v).verdict,'UNKNOWN');
  const receipt=new Map([[k,claimDigest(q,P,'x')]]);
  assert.equal(check(q,v,{},'ac',receipt).rows.x.sourceStatus,'ADMITTED');assert.equal(check(q,v,{},'ac',receipt).verdict,'FAIL');
  const permute=o=>Array.isArray(o)?o.map(permute):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,permute(v)])):o;
  assert.equal(claimDigest(permute(q),P,'x'),receipt.get(k));assert.equal(check(permute(q),v,{},'ac',receipt).verdict,'FAIL');
  const aliased=new Map([[k,{source:q.sources.DOC,profile:q.profiles.ac,definition:owner,row:owner.fixed.K.limits.x}]]);
  assert.equal(check(q,v,{},'ac',aliased).verdict,'UNKNOWN');
  for(const f of [p=>p.sources.DOC.revision='R2',p=>p.profiles.ac.frequencyHz=60,p=>p.moduleTypes.T.fixed.K.limits.x.max=20,p=>p.moduleTypes.T.fixed.K.ends.reverse()]){
   const z=check(mut(q,f),v,{},'ac',receipt);assert.equal(z.rows.x.sourceStatus,'UNVERIFIED');assert.equal(z.verdict,'UNKNOWN')
  }
  const other=mut(q,p=>p.moduleTypes.U=clone(p.moduleTypes.T));
  assert.equal(assess(other,['moduleTypes','U','fixed','K'],'current','ac',{},v,receipt).rows.x.sourceStatus,'UNVERIFIED');
  const before=receipt.get(k);q.moduleTypes.T.fixed.K.limits.x.max=20;
  assert.equal(receipt.get(k),before);assert.equal(check(q,v,{},'ac',receipt).verdict,'UNKNOWN');
  const fake=mut(q,p=>p.sources.DOC.verified=true);bad(()=>check(fake,v),/SHAPE/);
  const missing=mut(p,p=>p.moduleTypes.T.fixed.K.limits.x.source=null);assert.equal(check(missing,v).verdict,'UNKNOWN')
 });
 const receiptProject=mut(p,p=>p.moduleTypes.T.fixed.K.limits.x.source='DOC'),receiptRow=receiptProject.moduleTypes.T.fixed.K.limits.x;
 const receiptClaim={address:P,id:'x',source:receiptProject.sources.DOC,profile:receiptProject.profiles.ac,definition:receiptProject.moduleTypes.T,row:receiptRow};
 const claims=Object.fromEntries([[claimDigest(receiptProject,P,'x'),receiptClaim]]);
 const parameterRow={source:'DOC',kind:'lumped',value:[1,0],when:{}};
 for(const k of ['impedance-point','impedance-range','device-guarantee','thermal']){
  const claim={id:parameterClaimKey(k,'ac',P),address:P,profile:receiptProject.profiles.ac,definition:receiptProject.moduleTypes.T,source:receiptProject.sources.DOC,row:parameterRow};
  claims[parameterClaimDigest(receiptProject,k,'ac',P,parameterRow)]=claim
 }
 const prepared=await prepareReceipts(JSON.stringify(claims));
 assert.equal(prepared.count,5);
 assert.equal(check(receiptProject,ev('AC1',12,0),{},'ac',prepared.admittedRows).rows.x.sourceStatus,'ADMITTED');
 assert.equal(check(mut(receiptProject,p=>p.moduleTypes.T.fixed.K.limits.x.max=20),ev('AC1',12,0),{},'ac',prepared.admittedRows).rows.x.sourceStatus,'UNVERIFIED');
 for(const k of ['impedance-point','impedance-range','device-guarantee','thermal']){
  assert.equal(parameterSourceStatus(receiptProject,k,'ac',P,parameterRow,prepared.admittedRows),'ADMITTED');
  assert.equal(parameterSourceStatus(receiptProject,k,'ac',P,{...parameterRow,value:[2,0]},prepared.admittedRows),'UNVERIFIED')
 }
 await assert.rejects(prepareReceipts(JSON.stringify({['0'.repeat(64)]:receiptClaim})),/SOURCE_ADMISSION_DIGEST/);
 await assert.rejects(prepareReceipts('{"x":1,"x":2}'));
 assert.equal(check(receiptProject,ev('AC1',12,0)).rows.x.sourceStatus,'UNVERIFIED');
 console.log('S5C1A external receipts: exact SHA-256, five domains, refusal, detached scope PASS');
 test('S5C1A-06 independent failure and strict malformed inputs',()=>{
  const q=mut(p,p=>p.moduleTypes.T.fixed.K.limits.unknown=row(null));
  assert.equal(check(q,ev('AC1',11,0)).verdict,'FAIL');
  assert.equal(check(q,x).verdict,'UNKNOWN');
  bad(()=>check(p,{basis:'AC_RMS',kind:'exact',square:r(-1)}),/NEGATIVE_SQUARE/);
  bad(()=>ev('DC',1,1),/DC_COORDINATE/);
  bad(()=>check(p,x,{sectionMm2:0}),/POSITIVE/);
  bad(()=>check(p,x,{loadedMin:3,loadedMax:2}),/LOADED_INTERVAL/);
  bad(()=>check(mut(p,p=>p.moduleTypes.T.fixed.K.limits.x.when.sectionMm2=[6,4]),x),/SECTION_RANGE/);
  bad(()=>check(mut(p,p=>p.sources.SYN.sha256='bad'),x),/SHAPE/);
  const no=mut(p,p=>p.moduleTypes.T.fixed.K.limits={});assert.equal(check(no,x).verdict,'UNKNOWN')
 });
 test('S5C1A-07 actual project DC current with unchanged physical model',()=>{
  const q=clone(F);q.format='AES/research-s5-b2';const choices=new Map([[key(['A','K']),['closed']],[key(['B','K']),['closed']]]);
  const a=analyze(q,'M2',choices).worlds[0],edge=a.edges[key(['fixed','P','M','F0'])],b=ev('DC',...edge.currentA);eq(b.square,r(1024));
  const before=key(q),z=clone(q);for(const t of Object.values(z.moduleTypes))for(const g of ['fixed','terminals','bindings','insulation'])for(const x of Object.values(t[g]||{}))for(const l of Object.values(x.limits||{}))l.basis='DC_ABS';
  const address=['moduleTypes','Cross','fixed','F0'];
  const v=assess(z,address,'current','dc-test',{ambientC:30},b);assert.equal(v.verdict,'FAIL');assert.equal(v.rows.L1.max,25);
  assert.equal(assess(z,address,'current','dc-test',{},b).verdict,'UNKNOWN');
  assert.equal(key(q),before)
 });
 const root={entry:null,settings:{},library:{},projects:{C:p}},store=db.newStore(),g=await db.genesis(store,root,{publish:true});db.commit(store,g.stage);
 const reopened=db.adoptStore(db.snapshot(store));assert.equal((await db.openDatabase(reopened,g.head)).status,'complete');
 test('S5C1A-08 detached evidence and portable local definitions',()=>{
  const stored=db.readState(reopened,g.head,'/projects/C');eq(stored,p);
  eq(check(stored,x),check(p,x));
  const q=mut(stored,p=>p.moduleTypes.T.fixed.K.limits.x.source='DOC');assert.equal(check(q,x).verdict,'UNKNOWN');
  assert.equal(check(stored,x).completeElectricalAssessment,false)
 });
 assert.equal(n,8);console.log('S5-C1A partial norm oracle '+cases+'/162 PASS');console.log('S5-C1A 8/8 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
