'use strict';
const {addressKey,addressSegments,memberKeys}=require('./identity.cjs');
// Separate mountability and observed endpoint evidence from the design graph.
const assert=require.main===module?require('node:assert/strict'):null,db=require('./subject-runtime.cjs');
const {admitB}=require('./hybrid-b-witness.cjs'),{evaluate}=require('./hybrid-c-witness.cjs'),{clone,dict,get,own,shape,fail}=require('./hybrid-witness.cjs'),F=(require.main===module?require('./mounting-project.json'):null);
const key=JSON.stringify,sort=xs=>[...xs].sort(),conj=xs=>xs.includes('FAIL')?'FAIL':xs.length&&xs.every(x=>x==='PASS')?'PASS':'UNKNOWN';
function path(a){if(!Array.isArray(a)||!a.length||a.some(k=>typeof k!=='string'||!k.length))fail('MOUNT_ADDRESS');return a}
function relative(p,t,a){path(a);for(const k of a.slice(0,-1))t=get(p.moduleTypes,get(t.parts||{},k).type);get(t.terminals,a.at(-1))}
function terminal(p,a){path(a);if(a.length<2)fail('MOUNT_ADDRESS');relative(p,get(p.moduleTypes,get(p.nodes,a[0]).type),a.slice(1))}
function ends(p,x){if(!Array.isArray(x)||x.length!==2)fail('OBSERVED_ENDS');for(const a of x)if(a!==null)terminal(p,a)}
function admit(p,runtime={}){
 if(p.format!=='AES/research-s4-a')fail('FORMAT');
 const base=clone(p);base.format='AES/research-s3-b';delete base.physical.observations;
 for(const t of Object.values(base.moduleTypes)){delete t.mountAccess;delete t.innerMountAccess}
 admitB(base,runtime);
 for(const [,t] of dict(p.moduleTypes))if(own(t,'mountAccess')&&t.mountAccess!==null){
  for(const k of memberKeys(t.mountAccess,'MOUNT_ACCESS'))relative(p,t,addressSegments(k))
 }
 for(const [,t] of dict(p.moduleTypes))if(own(t,'innerMountAccess')&&t.innerMountAccess!==null){
  for(const k of memberKeys(t.innerMountAccess,'INNER_ACCESS'))get(t.terminals,k);
 }
 for(const [id,o] of dict(own(p.physical,'observations')?p.physical.observations:{})){
  const a=addressSegments(id);
  if(a[0]==='external'&&a.length===2)get(p.conductors,a[1]);
  else if(a[0]==='core'&&a.length===3)get(get(p.cables,a[1]).assignments,a[2]);
  else fail('OBSERVATION_TARGET');
  validateObservation(p,o)
 }
 return base
}
function validateObservation(p,o){
 shape(o,['source','present'],['ends']);if(o.source!==null)get(p.sources,o.source);
 if(![null,true,false].includes(o.present))fail('PRESENCE');
 if(o.present===true){if(!own(o,'ends'))fail('OBSERVED_ENDS');ends(p,o.ends)}else if(own(o,'ends'))fail('OBSERVED_ENDS')
}
function access(p,a,owner=null){
 if(a===null)return {verdict:'UNKNOWN',boundaries:[]};
 if(owner!==null&&(a.length<=owner.length||!owner.every((k,i)=>a[i]===k)))fail('OWNER_RELATIVE_END');
 let t=get(p.moduleTypes,get(p.nodes,a[0]).type);const boundaries=[];
 for(let i=1;i<a.length;i++){
  if(owner!==null&&i<=owner.length){
   if(i===owner.length&&a.length===i+1){
    const set=t.innerMountAccess,verdict=set==null?'UNKNOWN':own(set,a[i])?'PASS':'FAIL';
    boundaries.push({owner:a.slice(0,i),side:'internal',verdict});break;
   }
   t=get(p.moduleTypes,get(t.parts,a[i]).type);continue
  }
  const suffix=a.slice(i),set=t.mountAccess,verdict=set==null?'UNKNOWN':own(set,addressKey(suffix))?'PASS':'FAIL';
  boundaries.push({owner:a.slice(0,i),verdict});if(i<a.length-1)t=get(p.moduleTypes,get(t.parts,a[i]).type)
 }
 return {verdict:conj(boundaries.map(x=>x.verdict)),boundaries}
}
function observation(w,o){
 if(!o||o.source===null||o.present===null)return 'UNKNOWN';
 if(o.present===false)return 'FAIL';
 if(w.ends===null)return 'NOT_APPLICABLE';
 const planned=w.ends,seen=o.ends,compatible=(a,b)=>a===null||b===null||key(a)===key(b);
 const same=compatible(planned[0],seen[0])&&compatible(planned[1],seen[1]),reverse=compatible(planned[0],seen[1])&&compatible(planned[1],seen[0]);
 if(!same&&!reverse)return 'FAIL';
 return [...planned,...seen].every(a=>a!==null)?'PASS':'UNKNOWN'
}
function externalAssessment(p){
 const observations=p.physical.observations||{};
 const rows=Object.create(null);
 function assess(a,w){const id=addressKey(a),endpoints=w.ends.map(a=>access(p,a));rows[id]={access:conj(endpoints.map(x=>x.verdict)),endpoints,observed:observation(w,own(observations,id)?observations[id]:null)}}
 for(const [id,w] of dict(p.conductors))assess(['external',id],w);
 for(const [id,c] of dict(p.cables))for(const [k,w] of dict(c.assignments))assess(['core',id,k],w);
 return rows;
}
function report(p,scenario,choices=new Map()){
 const base=admit(p),network=evaluate(base,scenario,choices),conductors=externalAssessment(p);
 return {network,conductors,confirmedExternalEnds:sort(Object.keys(conductors).filter(k=>conductors[k].observed==='PASS')),mounting:conj(Object.values(conductors).map(x=>x.access)),observed:conj(Object.values(conductors).map(x=>x.observed)),completeAsBuiltAssessment:false}
}
module.exports={admit,access,relative,externalAssessment,validateObservation,observation};
const mut=fn=>{const p=clone(F);fn(p);return p},choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]),run=p=>report(p,'M2',choices),bad=(fn,re)=>assert.throws(fn,re);
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
if(require.main===module)(async()=>{
 const p=db.parseJson(key(F)),r=run(p);
 test('S4A-01 projection and boundary identity',()=>{assert.equal(r.conductors['/external/W'].access,'PASS');assert.deepEqual(r.conductors['/external/W'].endpoints[0].boundaries,[{owner:['A'],verdict:'PASS'},{owner:['A','K'],verdict:'PASS'}]);assert.deepEqual(r.network,evaluate(admit(p),'M2',choices));assert.equal(r.network.completeElectricalAssessment,false);assert.equal(r.network.checks[key(['contact','A','K','K'])].current.valueMa,'32000');assert.equal(r.network.checks[key(['contact','A','K','K'])].current.verdict,'FAIL')});
 test('S4A-02 denial and unknown independent of graph',()=>{const x=mut(x=>x.moduleTypes.Box.mountAccess={'/L':true,'/R':true});assert.equal(run(x).conductors['/external/W'].access,'FAIL');assert.deepEqual(run(x).network,r.network);const y=mut(x=>delete x.moduleTypes.Box.mountAccess);assert.equal(run(y).conductors['/external/W'].access,'UNKNOWN');const z=mut(x=>{x.moduleTypes.Box.mountAccess=null;x.moduleTypes.Relay.mountAccess={}});assert.equal(run(z).conductors['/external/W'].access,'FAIL');assert.deepEqual(run(z).network,r.network);assert.equal(run(mut(x=>x.conductors.W.ends[0]=null)).conductors['/external/W'].access,'UNKNOWN')});
 test('S4A-03 observed endpoints and distinct absence',()=>{assert.equal(r.conductors['/external/W'].observed,'PASS');assert.equal(r.conductors['/core/C0/p'].observed,'UNKNOWN');assert.equal(r.conductors['/core/C1/p'].observed,'FAIL');assert.equal(r.conductors['/core/C0/n'].observed,'UNKNOWN');assert.deepEqual(r.confirmedExternalEnds,['/external/W']);const x=mut(x=>x.physical.observations['/external/W'].ends[0]=['A','K','a']);assert.equal(run(x).conductors['/external/W'].observed,'FAIL');assert.deepEqual(run(x).network,r.network);const y=mut(x=>x.physical.observations['/external/W'].ends[1]=null);assert.equal(run(y).conductors['/external/W'].observed,'UNKNOWN');const z=mut(x=>x.physical.observations['/external/W'].source=null);assert.equal(run(z).conductors['/external/W'].observed,'UNKNOWN');const q=mut(x=>x.physical.observations['/external/W']={source:'SYN',present:null});assert.equal(run(q).conductors['/external/W'].observed,'UNKNOWN');assert.equal(r.completeAsBuiltAssessment,false)});
 test('S4A-04 stale and partial design evidence',()=>{const x=mut(x=>x.conductors.W.ends=[['A','R'],['B','L']]);assert.equal(run(x).conductors['/external/W'].observed,'FAIL');const y=mut(x=>x.conductors.W.ends=[null,['B','K','a']]);assert.equal(run(y).conductors['/external/W'].observed,'UNKNOWN');const z=mut(x=>x.conductors.W.ends=[null,['B','K','b']]);assert.equal(run(z).conductors['/external/W'].observed,'FAIL');const q=mut(x=>x.physical.observations['/external/W'].ends.reverse());assert.deepEqual(run(q),r)});
 test('S4A-05 malformed and unused definitions',()=>{bad(()=>admit(mut(x=>x.moduleTypes.Box.mountAccess['/K/missing']=true)),/REFERENCE/);bad(()=>admit(mut(x=>x.moduleTypes.Box.mountAccess=[['K','a']])),/MOUNT_ACCESS/);bad(()=>admit(mut(x=>x.physical.observations['/external/missing']={source:'SYN',present:false})),/REFERENCE/);bad(()=>admit(mut(x=>x.physical.observations['/external/W'].source='missing')),/REFERENCE/);bad(()=>admit(mut(x=>x.physical.observations['/external/W'].present=false)),/OBSERVED_ENDS/);bad(()=>admit(mut(x=>x.physical.observations['/external/W'].ends[0]=['B','K','missing'])),/REFERENCE/);bad(()=>admit(mut(x=>{x.moduleTypes.Unused=clone(x.moduleTypes.Box);x.moduleTypes.Unused.mountAccess={'/missing':true}})),/REFERENCE/)});
 test('S4A-06 permutation and no mutation',()=>{const before=key(p),rev=o=>Array.isArray(o)?o.map(rev):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,rev(v)])):o;const x=rev(p);for(const t of Object.values(x.moduleTypes))t.mountAccess=Object.fromEntries(Object.entries(t.mountAccess).reverse());assert.deepEqual(run(x),r);assert.equal(key(p),before);const y=mut(x=>x.physical.cableRoutes.C0.pointsMm=[[0,0,0],[1000,0,0]]);assert.deepEqual(run(y).conductors,r.conductors);assert.deepEqual(run(y).network.checks,r.network.checks)});
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P:p}}),incoming=db.parseJson(key(db.readState(s,h,'/projects/P'))),before=db.snapshot(s);admit(incoming);const [d,g]=await make({entry:null,settings:{other:true},library:{},projects:{P:require('./hybrid-c-project.json')}}),stage=await db.preparePatch(d,g,[{op:'add',path:'/projects/P2',value:incoming}],{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('S4A-07 transfer',()=>{const x=db.readState(reopened,head,'/projects/P2');assert.deepEqual(x,p);assert.deepEqual(run(x),r);assert.deepEqual(db.snapshot(s),before);assert.deepEqual(db.readState(reopened,head,'/projects/P'),require('./hybrid-c-project.json'))});
 let subcases=0;
 test('S4A-08 exhaustive observation and boundary oracle',()=>{
  const domain=[['A','K','a'],['A','K','b'],['B','K','a']],values=[null,...domain];
  const completion=x=>new Set((x[0]===null?domain:[x[0]]).flatMap(a=>(x[1]===null?domain:[x[1]]).map(b=>key(sort([key(a),key(b)])))));
  for(const a of values)for(const b of values)for(const c of values)for(const d of values){
   const planned=[a,b],seen=[c,d],left=completion(planned),right=completion(seen),intersects=[...left].some(k=>right.has(k));
   const expected=!intersects?'FAIL':[...planned,...seen].every(x=>x!==null)?'PASS':'UNKNOWN';
   assert.equal(observation({ends:planned},{source:'SYN',present:true,ends:seen}),expected);subcases++
  }
  assert.equal(subcases,256);
  for(const a of ['PASS','FAIL','UNKNOWN'])for(const b of ['PASS','FAIL','UNKNOWN']){
   const x=mut(x=>{x.moduleTypes.Box.mountAccess=a==='UNKNOWN'?null:a==='FAIL'?{}:{'/K/a':true,'/K/b':true};x.moduleTypes.Relay.mountAccess=b==='UNKNOWN'?null:b==='FAIL'?{}:{'/a':true,'/b':true}});
   const expected=a==='FAIL'||b==='FAIL'?'FAIL':a==='PASS'&&b==='PASS'?'PASS':'UNKNOWN';
   assert.equal(run(x).conductors['/external/W'].access,expected);assert.deepEqual(run(x).network,r.network);subcases++
  }
  assert.equal(subcases,265);
 });
 console.log('S4-A finite endpoint/boundary oracle '+subcases+'/265 PASS');
 assert.equal(n,8);console.log('S4-A 8/8 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
