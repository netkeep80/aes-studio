'use strict';
// Finite conditional composition: reuse C6 graph and exact limit algebra.
const assert=require.main===module?require('node:assert/strict'):null,db=require('./subject-runtime.cjs');
const {addressKey,addressSegments}=require('./identity.cjs');
const {admitB}=require('./hybrid-b-witness.cjs'),{run,check}=require('./characteristics-witness.cjs');
const {clone,dict,get,own,fail}=require('./hybrid-witness.cjs'),F=(require.main===module?require('./hybrid-c-project.json'):null);
const key=JSON.stringify,put=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,writable:true,configurable:true});
const sort=xs=>[...xs].sort(),verdict=xs=>xs.every(x=>x==='PASS')?'PASS':xs.every(x=>x==='FAIL')?'FAIL':'UNKNOWN';
const exact=xs=>xs.every(x=>x===xs[0])?xs[0]:null;
// An explicit, complete set of candidate modes per occurrence. Unspecified
// occurrences retain their initial mode. This is not a reachability analysis.
function worlds(occ,choices){
 if(!(choices instanceof Map))fail('MODE_CHOICES');
 for(const [k,qs] of choices){const o=occ.get(k);if(!o||!Array.isArray(qs)||!qs.length||new Set(qs).size!==qs.length)fail('MODE_CHOICES');for(const q of qs)get(o.m.b.modes,q)}
 let assignments=[new Map()];
 for(const k of sort(occ.keys())){
  const o=occ.get(k),qs=choices.has(k)?sort(choices.get(k)):[o.state.q];
  if(assignments.length*qs.length>64)fail('WORLD_LIMIT');
  assignments=assignments.flatMap(a=>qs.map(q=>new Map([...a,[k,q]])))
 }
 return assignments
}
function project(p,assignment){
 const q=clone(p);q.format='AES/research-b2c-4';delete q.initial;q.moduleTypes={};
 const mapping=new Map(),contacts=new Map();let seq=0;
 function specialize(path,id){
  const t=clone(get(p.moduleTypes,id)),b=t.behavior;delete t.behavior;
  if(b){
   const closed=new Set(Object.keys(get(b.modes,assignment.get(key(path))).closedContacts||{}));
   for(const [k,c] of dict(b.contacts||{})){
    const address=['contact',...path,k],status=closed.has(k)?'CLOSED':'OPEN';
    contacts.set(key(address),{address,status,limits:c.limits});
    if(status==='CLOSED'){
     if(!own(t,'fixed'))t.fixed={};
     let slot='contact:'+k;while(own(t.fixed,slot))slot+='~';
     put(t.fixed,slot,clone(c));mapping.set(key(['fixed',...path,slot]),address)
    }
   }
  }
  for(const [k,n] of dict(t.parts||{}))n.type=specialize([...path,k],n.type);
  const name='occ'+seq++;put(q.moduleTypes,name,t);return name
 }
 for(const [id,n] of dict(q.nodes))n.type=specialize([id],n.type);
 const inverse=new Map([...mapping].map(([k,a])=>[key(a),JSON.parse(k)]));
 for(const sc of Object.values(q.scenarios))if(own(sc,'conditions'))sc.conditions=Object.fromEntries(dict(sc.conditions).flatMap(([k,v])=>addressSegments(k)[0]!=='contact'?[[k,v]]:inverse.has(key(addressSegments(k)))?[[addressKey(inverse.get(key(addressSegments(k)))),v]]:[]));
 return {q,mapping,contacts}
}
function conditional(p,assignment,scenario,onEvidence=null){
 const {q,mapping,contacts}=project(p,assignment),r=run(q,scenario,onEvidence===null?null:e=>onEvidence({...e,edges:e.edges.map(x=>({...x,address:mapping.get(key(x.address))||x.address}))})),s=get(p.scenarios,scenario);
 const translate=a=>mapping.get(key(a))||a;
 const environments=s.conditions||{};
 const checks=Object.fromEntries(Object.entries(r.checks).map(([k,v])=>[key(translate(JSON.parse(k))),v]));
 const active=Object.fromEntries([...contacts].map(([k,c])=>{
  // Ideal open edge has zero conduction current; its insulation/voltage
  // is NOT assessed here. The declared current limit still uses C6.
  if(c.status==='OPEN')put(checks,k,{current:check(c.limits,'current',s.profile,environments[addressKey(JSON.parse(k))]||{}, {kind:'exact',value:0,ma:'0'})});
  return [k,c.status]
 }));
 const values=Object.values(checks).flatMap(q=>Object.values(q).map(v=>v.verdict));
 const checked=values.includes('FAIL')?'FAIL':values.length&&values.every(v=>v==='PASS')&&r.balances.every(v=>v==='PASS')?'PASS':'UNKNOWN';
 const paths=x=>({...x,relations:x.relations.map(translate).sort((a,b)=>key(a).localeCompare(key(b)))});
 return {modes:Object.fromEntries(assignment),contacts:active,relations:Object.fromEntries(Object.entries(r.relations).map(([k,v])=>[k,paths(v)])),separation:r.separation,portConnectivity:Object.fromEntries(Object.entries(r.portConnectivity).map(([k,v])=>[k,paths(v)])),reverse:r.reverse,checks,balances:r.balances,checked,completeElectricalAssessment:false}
}
function evaluate(p,scenario,choices=new Map(),onEvidence=null){
 const occ=admitB(p);get(p.scenarios,scenario);
 const results=worlds(occ,choices).map(a=>conditional(p,a,scenario,onEvidence===null?null:e=>onEvidence(a,e)));
 const aggregateRelations=group=>Object.fromEntries(sort(Object.keys(results[0][group])).map(k=>{
  const xs=results.map(r=>r[group][k]),all=sort(new Set(xs.flatMap(x=>x.relations.map(key)))),common=all.filter(a=>xs.every(x=>x.relations.some(b=>key(b)===a)));
  return [k,{verdict:verdict(xs.map(x=>x.verdict)),commonRelations:common.map(JSON.parse),possibleRelations:all.map(JSON.parse)}]
 }));
 const checks=Object.fromEntries(sort(Object.keys(results[0].checks)).map(k=>[k,Object.fromEntries(Object.keys(results[0].checks[k]).map(q=>{
  const xs=results.map(r=>r.checks[k][q]),v=verdict(xs.map(x=>x.verdict)),ma=q==='current'?exact(xs.map(x=>x.valueMa)):null;
  const kind=exact(xs.map(x=>x.kind)),value=ma!==null?Number(BigInt(ma))/1000:q==='current'||kind===null?null:exact(xs.map(x=>x.value));
  return [q,{verdict:v,value,kind:value===null?null:kind,...(q==='current'?{valueMa:ma}:{}),unit:xs[0].unit}]
 }))]));
 return {worldCount:results.length,worlds:results,relations:aggregateRelations('relations'),portConnectivity:aggregateRelations('portConnectivity'),separation:Object.fromEntries(Object.keys(results[0].separation).map(k=>[k,verdict(results.map(r=>r.separation[k]))])),checks,
  contacts:Object.fromEntries(Object.keys(results[0].contacts).map(k=>[k,exact(results.map(r=>r.contacts[k]))||'UNKNOWN'])),
  balance:verdict(results.map(r=>r.balances.includes('FAIL')?'FAIL':r.balances.every(x=>x==='PASS')?'PASS':'UNKNOWN')),
  // All worlds are conditional hypotheses, even ones incompatible with
  // injections. A limit failure is not a statement of feasible operation.
  checked:verdict(results.map(r=>Object.values(r.checks).some(q=>Object.values(q).some(v=>v.verdict==='FAIL'))?'FAIL':r.checked==='PASS'&&Object.values(r.checks).every(q=>Object.values(q).every(v=>v.verdict==='PASS'))?'PASS':'UNKNOWN')),
  completeElectricalAssessment:false}
}
const A=key(['A','K']),B=key(['B','K']),CA=key(['contact','A','K','K']),CB=key(['contact','B','K','K']),F0=key(['fixed','P','M','F0']);
const choices=(a,b)=>new Map([[A,a],[B,b]]),mut=fn=>{const x=clone(F);fn(x);return x},bad=(fn,re)=>assert.throws(fn,re);
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
module.exports={worlds,conditional,evaluate};
if(require.main===module)(async()=>{
 const p=db.parseJson(key(F));
 test('C1-01 passive composition',()=>{const r=evaluate(p,'M1',choices(['closed'],['closed']));assert.equal(r.worldCount,1);assert.equal(r.relations.Switch.verdict,'PASS');assert.equal(r.separation.Switch,'FAIL');assert.ok(r.relations.Switch.commonRelations.some(x=>key(x)===CA));assert.ok(r.relations.Switch.commonRelations.some(x=>key(x)===CB));assert.equal(r.checks[F0].current.valueMa,'32000');assert.equal(r.checks[F0].current.verdict,'FAIL');assert.equal(r.completeElectricalAssessment,false);const base=run(require('./characteristics-project.json'));for(const [k,v] of Object.entries(base.checks))assert.deepEqual(r.worlds[0].checks[k],v)});
 test('C1-02 local uncertainty',()=>{for(const a of [['open'],['closed'],['open','closed']])for(const b of [['open'],['closed'],['open','closed']]){
  const r=evaluate(p,'M1',choices(a,b)),expected=a.includes('closed')&&b.includes('closed')?(a.length===1&&b.length===1?'PASS':'UNKNOWN'):'FAIL';
  assert.equal(r.relations.Switch.verdict,expected);assert.equal(r.separation.Switch,expected==='PASS'?'FAIL':expected==='FAIL'?'PASS':'UNKNOWN');assert.equal(r.relations.E1.verdict,'PASS');assert.equal(r.checks[F0].current.valueMa,'32000');assert.equal(r.checks[F0].current.verdict,'FAIL');assert.equal(r.checked,'FAIL')
 }});
 test('C1-03 conditional current',()=>{const closed=evaluate(p,'M2',choices(['closed'],['closed']));assert.equal(closed.balance,'PASS');for(const k of [CA,CB]){assert.equal(closed.checks[k].current.valueMa,'32000');assert.equal(closed.checks[k].current.verdict,'FAIL')}
  const open=evaluate(p,'M2',choices(['open'],['closed']));assert.equal(open.balance,'FAIL');assert.equal(open.checks[CA].current.valueMa,'0');assert.equal(open.checks[CB].current.valueMa,null);
  const u=evaluate(p,'M2',choices(['closed','open'],['closed']));assert.equal(u.balance,'UNKNOWN');assert.equal(u.checks[CA].current.valueMa,null);assert.equal(u.checks[CA].current.verdict,'UNKNOWN');assert.equal(u.checks[F0].current.valueMa,'32000');
  const z=mut(x=>x.moduleTypes.Relay.behavior.contacts.K.limits.L1.max=null);assert.equal(evaluate(z,'M2',choices(['closed'],['closed'])).checks[CA].current.verdict,'UNKNOWN')
 });
 test('C1-04 correlated modes',()=>{const x=mut(x=>{const t=x.moduleTypes.Relay;t.terminals.mid={};t.behavior.contacts.K.ends=['a','mid'];t.behavior.contacts.J={...clone(t.behavior.contacts.K),ends:['mid','b']};t.behavior.modes.open.closedContacts={J:true};t.behavior.modes.closed.closedContacts={K:true}});
  const r=evaluate(x,'M1',choices(['closed','open'],['closed','open']));assert.equal(r.worldCount,4);assert.equal(r.relations.Switch.verdict,'FAIL');assert.equal(r.separation.Switch,'PASS');for(const w of r.worlds){assert.notEqual(w.contacts[CA],w.contacts[key(['contact','A','K','J'])])}
 });
 test('C1-05 identity and admission',()=>{const x=mut(x=>{x.moduleTypes.Relay.fixed={'contact:K':{ends:['a','b'],limits:{}}}});const r=evaluate(x,'M1',choices(['closed'],['closed']));assert.ok(own(r.checks,key(['fixed','A','K','contact:K'])));assert.ok(own(r.checks,CA));assert.equal(r.worlds[0].contacts[CA],'CLOSED');
  bad(()=>evaluate(p,'M1',choices([],['closed'])),/MODE_CHOICES/);bad(()=>evaluate(p,'M1',choices(['closed','closed'],['closed'])),/MODE_CHOICES/);bad(()=>evaluate(p,'M1',choices(['missing'],['closed'])),/REFERENCE/);bad(()=>evaluate(p,'M1',new Map([['missing',['closed']]])),/MODE_CHOICES/);
  const big=mut(x=>{for(let i=0;i<5;i++){x.nodes['X'+i]={type:'Relay'};x.initial['X'+i]={state:{q:'closed',x:{}}}}});const m=choices(['closed','open'],['closed','open']);for(let i=0;i<5;i++)m.set(key(['X'+i]),['closed','open']);bad(()=>evaluate(big,'M1',m),/WORLD_LIMIT/)
 });
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P:p}}),raw=key(db.readState(s,h,'/projects/P')),incoming=db.parseJson(raw);admitB(incoming);
 const [d,g]=await make({entry:null,settings:{other:true},library:{},projects:{P:require('./hybrid-b-project.json')}}),before=db.snapshot(s);
 const ops=[{op:'add',path:'/projects/P2',value:incoming}],stage=await db.preparePatch(d,g,ops,{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('C1-06 transfer',()=>{const x=db.readState(reopened,head,'/projects/P2');assert.deepEqual(x,p);assert.deepEqual(evaluate(x,'M2',choices(['open','closed'],['closed'])),evaluate(p,'M2',choices(['closed','open'],['closed'])));assert.deepEqual(db.snapshot(s),before);assert.deepEqual(db.readState(reopened,head,'/projects/P'),require('./hybrid-b-project.json'));assert.deepEqual(db.readState(reopened,head,'/settings'),{other:true})});
 test('C1-07 completeness and evidence kind',()=>{
  const x=mut(x=>{x.scenarios.M1.topologyComplete=false});const r=evaluate(x,'M1',choices(['open'],['closed']));assert.equal(r.relations.Switch.verdict,'UNKNOWN');assert.equal(r.separation.Switch,'UNKNOWN');assert.equal(r.relations.E1.verdict,'PASS');assert.equal(r.checks[F0].current.valueMa,null);
  const y=mut(x=>{x.scenarios.M1.cableVoltages.C0.toEarth.p={kind:'upperBound',maxAbsV:65}});const t=evaluate(y,'M1',choices(['open','closed'],['closed'])),v=t.checks[key(['cableCore','C0','p'])].voltageToEarth;assert.equal(v.kind,'upperBound');assert.equal(v.value,65);assert.equal(v.verdict,'UNKNOWN');
  const z=clone(p),before=key(z),rev=o=>Array.isArray(o)?o.map(rev):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,rev(v)])):o;
  assert.deepEqual(evaluate(rev(z),'M2',choices(['open','closed'],['closed'])),evaluate(z,'M2',choices(['closed','open'],['closed'])));assert.equal(key(z),before)
 });
 test('C1-08 switched shared feeder',()=>{
  const x=mut(x=>{x.cables.C0.assignments.p.ends[1]=['A','L'];x.conductors.Wfeed={type:'Cu4',ends:[['A','R'],['P','pIn']]};delete x.conductors.W});
  const c=evaluate(x,'M1',choices(['closed'],['open']));
  assert.equal(c.balance,'PASS');assert.equal(c.relations.E1.verdict,'PASS');assert.equal(c.relations.E2.verdict,'PASS');
  for(const k of [CA,F0,key(['cableCore','C0','p'])]){assert.equal(c.checks[k].current.valueMa,'32000');assert.equal(c.checks[k].current.verdict,'FAIL')}
  const o=evaluate(x,'M1',choices(['open'],['open']));
  assert.equal(o.balance,'FAIL');assert.equal(o.relations.E1.verdict,'FAIL');assert.equal(o.relations.E2.verdict,'FAIL');assert.equal(o.checks[CA].current.valueMa,'0');assert.equal(o.checks[F0].current.valueMa,null);
  const u=evaluate(x,'M1',choices(['open','closed'],['open']));
  assert.equal(u.balance,'UNKNOWN');assert.equal(u.relations.E1.verdict,'UNKNOWN');assert.equal(u.relations.E2.verdict,'UNKNOWN');assert.equal(u.checks[F0].current.valueMa,null);assert.equal(u.checks[F0].current.verdict,'UNKNOWN');
  const neg=key(['fixed','P','N','F0']);assert.equal(u.checks[neg].current.valueMa,'32000');assert.equal(u.checks[neg].current.verdict,'FAIL')
 });
 assert.equal(n,8);console.log('S3-C1 8/8 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
