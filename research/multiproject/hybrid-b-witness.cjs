'use strict';
const {memberKeys,addressKey,addressSegments}=require('./identity.cjs');
// Finite witness: local parameter substitution, simultaneous reset, contact evidence.
// Does not solve or certify the electrical network.
const assert=require.main===module?require('node:assert/strict'):null,db=require('./subject-runtime.cjs');
const {admit,expr,same,shape,dict,get,clone,own,numeric,fail,value,choose,observationEnv}=require('./hybrid-witness.cjs');
const {run}=require('./characteristics-witness.cjs'),F=(require.main===module?require('./hybrid-b-project.json'):null);
const key=JSON.stringify;
const {serial,rational}=require('./hybrid-arithmetic.cjs');
function getType(p,path){let t=get(p.moduleTypes,get(p.nodes,path[0]).type);for(const k of path.slice(1))t=get(p.moduleTypes,get(t.parts,k).type);return t}
function admitB(p){
 if(p.format!=='AES/research-s3-b')fail('FORMAT');
 const a=clone(p);a.format='AES/research-s3-a';
 for(const t of Object.values(a.moduleTypes))if(own(t,'behavior')){
  const b=t.behavior;delete b.contacts;
  for(const m of Object.values(b.modes))delete m.closedContacts;
  for(const tr of Object.values(b.transitions))delete tr.reset
 }
 function strip(entries){for(const [,v] of dict(entries)){delete v.parameters;if(own(v,'parts'))strip(v.parts)}}
 strip(a.initial);
 const isContact=k=>addressSegments(k)[0]==='contact';
 for(const sc of Object.values(a.scenarios))if(own(sc,'conditions'))sc.conditions=Object.fromEntries(dict(sc.conditions).filter(([k])=>!isContact(k)));
 const occ=admit(a);
 // Independently validate all type extensions, including unused definitions.
 // A detached C6 projection uses fresh synthetic fixed keys only for validating
 // the physical shape and limit references, never for deriving actual conductivity.
 const c=clone(a);c.format='AES/research-b2c-4';delete c.initial;
 const slots=new Map();
 for(const [id,t] of dict(p.moduleTypes)){
  const ct=c.moduleTypes[id];delete ct.behavior;
  if(!own(t,'behavior'))continue;
  const b=t.behavior,contacts=own(b,'contacts')?b.contacts:{};
  dict(contacts);
  for(const [k,v] of dict(contacts)){
   shape(v,['ends','limits']);if(!own(ct,'fixed'))ct.fixed={};
   let slot='contact:'+k;while(own(ct.fixed,slot))slot+='~';
   Object.defineProperty(ct.fixed,slot,{value:clone(v),enumerable:true,writable:true,configurable:true});
   for(const [address] of occ)if(getType(p,JSON.parse(address))===t)slots.set(key(['contact',...JSON.parse(address),k]),['fixed',...JSON.parse(address),slot])
  }
  for(const [,m] of dict(b.modes)){
   if(Object.keys(contacts).length&&!own(m,'closedContacts'))fail('CONTACT_SET');
   const set=memberKeys(own(m,'closedContacts')?m.closedContacts:{},'CONTACT_SET');
   for(const k of set)get(contacts,k)
  }
  const m=require('./hybrid-witness.cjs').model(a.moduleTypes[id]);
  for(const [,tr] of dict(b.transitions))if(own(tr,'reset'))for(const [k,e] of dict(tr.reset)){
   if(!same(get(m.states,k),expr(e,m.env,m.states)))fail('RESET_DIMENSION')
  }
 }
 for(const [id,sc] of dict(p.scenarios))if(own(sc,'conditions')){
  c.scenarios[id].conditions=Object.fromEntries(dict(sc.conditions).map(([k,v])=>{if(!isContact(k))return [k,clone(v)];const target=slots.get(key(addressSegments(k)));if(!target)fail('CONDITION_TARGET');return [addressKey(target),clone(v)]}))
 }
 run(c,null);
 // Resolve the original definitions and local overrides without mutating A's
 // shared type model. Every occurrence has an independent parameter environment.
 function walk(nodes,initial,path){
  for(const [k,n] of dict(nodes)){
   const address=[...path,k],t=get(p.moduleTypes,n.type),e=own(initial,k)?initial[k]:{},o=occ.get(key(address));
   if(own(e,'parameters')){
    if(!o)fail('PARAMETER_OWNER');
    for(const [name,v] of dict(e.parameters)){
     get(o.m.params,name);if(!numeric(v))fail('PARAMETER_VALUE')
    }
   }
   if(o)o.m={...o.m,b:t.behavior,params:Object.assign(Object.create(null),o.m.params,e.parameters||{})};
   walk(t.parts||{},e.parts||{},address)
  }
 }
 walk(p.nodes,p.initial,[]);return occ
}
function step(m,state,observations){
 const env=observationEnv(m,state,observations),decision=choose(m,state,env);
 if(decision.status!=='TRANSITION')return {status:decision.status,state:clone(state)};
 const reset=decision.transition.reset||{},pairs=dict(reset).map(([k,e])=>[k,value(e,env)]);
 if(pairs.some(([,v])=>v===null))return {status:'UNKNOWN',state:clone(state)};
 return {status:'TRANSITION',state:{q:decision.transition.to,x:{...Object.fromEntries(dict(state.x).map(([k,v])=>[k,serial(rational(v))])),...Object.fromEntries(pairs.map(([k,v])=>[k,serial(v)]))}}}
}
function contacts(m,address,q){
 const set=q===null?null:new Set(Object.keys(get(m.b.modes,q).closedContacts||{}));
 return dict(m.b.contacts||{}).map(([id,c])=>({address:['contact',...address,id],ends:c.ends.map(k=>[...address,k]),limits:clone(c.limits),status:set===null?'UNKNOWN':set.has(id)?'CLOSED':'OPEN'})).sort((a,b)=>key(a.address).localeCompare(key(b.address)))
}
function afterContacts(m,address,result){
 return contacts(m,address,['UNKNOWN','AMBIGUOUS'].includes(result.status)?null:result.state.q)
}
const select=(p,path)=>admitB(p).get(key(path)),rev=x=>Array.isArray(x)?x.map(rev):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).reverse().map(([k,v])=>[k,rev(v)])):x;
const bad=(fn,re)=>assert.throws(fn,re),withT=(o,T)=>({...o.state,x:{...o.state.x,T}});
const pathA=['A','K'],pathB=['B','K'],r1=['R1'],r2=['R2'];
// A graph oracle restricted to this fixture: one external wire and two contacts.
// Two reachability bounds distinguish proven absence from unresolved conductivity.
function reach(p,cs,allowUnknown){
 const edges=Object.values(p.conductors).map(w=>w.ends).concat(cs.filter(c=>c.status==='CLOSED'||allowUnknown&&c.status==='UNKNOWN').map(c=>c.ends));
 const seen=new Set([key(['R1','a'])]),queue=[key(['R1','a'])];
 for(const x of queue)for(const e of edges){const [a,b]=e.map(key),y=a===x?b:b===x?a:null;if(y!==null&&!seen.has(y)){seen.add(y);queue.push(y)}}
 return seen.has(key(['R2','b']))
}
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
module.exports={admitB,step,contacts};
if(require.main===module)(async()=>{
 const p=db.parseJson(key(F)),a=select(p,pathA),b=select(p,pathB),l=select(p,r1),r=select(p,r2);
 test('B01 parameters',()=>{assert.equal(a.m.params.hotThreshold,85);assert.equal(b.m.params.hotThreshold,80);assert.equal(p.moduleTypes.SolarController.behavior.parameters.hotThreshold.value,80);
  assert.equal(step(a.m,withT(a,82),{}).status,'STAY');assert.equal(step(b.m,{q:'charge',x:{...b.state.x,T:82}},{}).status,'TRANSITION');
  const x=clone(p);x.initial.A.parts.K.parameters.hotThreshold=null;const u=select(x,pathA);assert.equal(step(u.m,withT(u,90),{}).status,'UNKNOWN');assert.equal(select(x,pathB).m.params.hotThreshold,80)
 });
 test('B02 simultaneous reset',()=>{const before=withT(a,85),out=step(a.m,before,{});assert.deepEqual(out,{status:'TRANSITION',state:{q:'protect',x:{T:{n:'85',d:'1'},Tsample:{n:'85',d:'1'},Tprevious:{n:'60',d:'1'}}}});
  const z=select(rev(p),pathA);assert.deepEqual(step(z.m,withT(z,85),{}),out);assert.equal(before.x.Tsample,60);assert.equal(b.state.x.Tsample,65);for(const mode of Object.values(a.m.b.modes))for(const k of ['Tsample','Tprevious'])assert(key(mode.equations[k])===key(['eq',['d',k],['div',['num',0,'K'],['num',1,'s']]]));
  const u={...before,x:{...before.x,Tsample:null}};assert.deepEqual(step(a.m,u,{}),{status:'UNKNOWN',state:u})
 });
 test('B03 physical contacts',()=>{const x=contacts(l.m,r1,l.state.q),y=contacts(r.m,r2,r.state.q);assert.equal(x[0].status,'OPEN');assert.equal(y[0].status,'CLOSED');assert.deepEqual(x[0].address,['contact','R1','K']);assert.equal(x[0].limits.L1.max,25);
  assert.equal(reach(p,[...x,...y],true),false);const closed=step(l.m,l.state,{cmd:1});const cc=afterContacts(l.m,r1,closed);assert.equal(reach(p,[...cc,...y],false),true);assert.deepEqual(cc[0].ends,x[0].ends);assert.deepEqual(cc[0].limits,x[0].limits);
  const unknown=afterContacts(l.m,r1,step(l.m,l.state,{}));assert.equal(unknown[0].status,'UNKNOWN');assert.equal(reach(p,[...unknown,...y],false),false);assert.equal(reach(p,[...unknown,...y],true),true);assert.equal(y[0].status,'CLOSED');assert.equal(l.state.q,'open');
  for(const q1 of ['open','closed',null])for(const q2 of ['open','closed',null]){
   const c=[...contacts(l.m,r1,q1),...contacts(r.m,r2,q2)],lower=reach(p,c,false),upper=reach(p,c,true);
   const expected=q1==='open'||q2==='open'?'FAIL':q1==='closed'&&q2==='closed'?'PASS':'UNKNOWN';
   assert.equal(lower?'PASS':upper?'UNKNOWN':'FAIL',expected)
  }
 });
 test('B04 admission and conflicts',()=>{const mutate=fn=>{const x=clone(p);fn(x);return ()=>admitB(x)};
  bad(mutate(x=>x.initial.A.parts.K.parameters.missing=1),/REFERENCE/);
  bad(mutate(x=>x.moduleTypes.SolarController.behavior.transitions.hot.reset.Uin=['num',1,'V']),/REFERENCE/);
  bad(mutate(x=>x.moduleTypes.SolarController.behavior.transitions.hot.reset.Tsample=['num',1,'V']),/RESET_DIMENSION/);
  bad(mutate(x=>x.moduleTypes.Relay.behavior.modes.closed.closedContacts={missing:true}),/REFERENCE/);
  bad(mutate(x=>x.moduleTypes.Relay.behavior.modes.closed.closedContacts=['K']),/CONTACT_SET/);
  bad(mutate(x=>delete x.moduleTypes.Relay.behavior.modes.open.closedContacts),/CONTACT_SET/);
  bad(mutate(x=>x.moduleTypes.Relay.behavior.contacts.K.ends=['a','missing']),/REFERENCE/);
  bad(mutate(x=>x.moduleTypes.Relay.behavior.contacts.K.limits.L1.max=-1),/NONNEGATIVE|LIMIT/);
  const x=clone(p);x.moduleTypes.SolarController.behavior.transitions.other={from:'charge',to:'charge',guard:['ge',['ref','T'],['num',85,'degC']],reset:{Tsample:['num',0,'degC']}};
  const u=select(x,pathA),before=withT(u,85);assert.deepEqual(step(u.m,before,{}),{status:'AMBIGUOUS',state:before});
  const z=clone(p);z.moduleTypes.Unused=clone(z.moduleTypes.Relay);z.moduleTypes.Unused.behavior.modes.closed.closedContacts={missing:true};bad(()=>admitB(z),/REFERENCE/)
 });
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{display:'A'},library:{},projects:{P:p}}),raw=key({projects:{P:db.readState(s,h,'/projects/P')}}),before=db.snapshot(s);
 const incoming=db.parseJson(raw).projects.P;admitB(incoming);
 const occupied=clone(p);occupied.name='Другой проект';occupied.initial.A.parts.K.parameters.hotThreshold=90;admitB(occupied);
 const library={moduleTypes:{Relay:{ports:{},terminals:{}}}},[d,g]=await make({entry:null,settings:{display:'B'},library,projects:{P:occupied}});
 const ops=[{op:'test',path:'/projects',value:{P:occupied}},{op:'add',path:'/projects/P2',value:incoming}],stage=await db.preparePatch(d,g,ops,{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));
 assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('B05 transfer',()=>{const x=db.readState(reopened,head,'/projects/P2'),o=select(x,pathA);assert.deepEqual(x,p);assert.deepEqual(step(o.m,withT(o,85),{}),step(a.m,withT(a,85),{}));assert.deepEqual(db.readState(reopened,head,'/projects/P'),occupied);assert.deepEqual(db.readState(reopened,head,'/settings'),{display:'B'});assert.deepEqual(db.readState(reopened,head,'/library'),library);assert.deepEqual(db.snapshot(s),before);assert.deepEqual(contacts(select(x,r2).m,r2,'closed'),contacts(r.m,r2,'closed'))});
 test('B06 regression boundary',()=>{const old=require('./hybrid-project.json');assert.equal(admit(old).size,2);bad(()=>admit(p),/FORMAT/);bad(()=>admitB(old),/FORMAT/);assert.equal(run(require('./characteristics-project.json')).checked,'FAIL')});
 assert.equal(n,6);console.log('S3-B 6/6 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
