'use strict';
// B2c.2: bounded dictionary closure and native admission witness.
const assert=require.main===module?require('node:assert/strict'):null,db=require('./subject-runtime.cjs');
const {inspect}=require('./integrated-witness.cjs'), F=(require.main===module?require('./integrated-project.json'):null), L=(require.main===module?require('./integrated-library.json'):null);
const key=JSON.stringify,clone=x=>JSON.parse(key(x)),own=(o,k)=>o!==null&&typeof o==='object'&&Object.hasOwn(o,k),fail=x=>{throw Error(x)};
const get=(o,k)=>{if(typeof k!=='string'||!own(o,k))fail('REFERENCE '+String(k));return o[k]};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const entries=x=>{if(!obj(x)||Object.keys(x).some(k=>!k.length))fail('DICT');return Object.keys(x).sort().map(k=>[k,x[k]])};
const bag=x=>x===undefined?{}:x, put=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,writable:true,configurable:true});
const kinds=['profiles','conductorTypes','moduleTypes'];
const dictionaries=ks=>Object.fromEntries(ks.map(k=>[k,Object.create(null)]));
function blank(name='Новый проект'){
 return {format:'AES/research-b2c-1',name,profiles:{},moduleTypes:{},conductorTypes:{},nodes:{},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{}}
}
function admit(raw){
 const x=db.parseJson(raw);if(!obj(x)||Object.keys(x).length!==1||!own(x,'projects'))fail('ENVELOPE');
 const es=entries(x.projects);if(es.length!==1)fail('ONE_PROJECT');const [id,p]=es[0];inspect(p,null);return [id,p]
}
// Explicit typed dependency locations; no traversal/rewrite of arbitrary strings.
function refs(kind,value){
 const out=[],add=(kind,o,field)=>out.push({kind,o,field}),limit=o=>{if(own(o,'limits')&&o.limits!==null)add('profiles',o.limits,'profile')};
 if(kind==='conductorTypes')limit(value);
 if(kind==='moduleTypes'){
  for(const [,p] of entries(bag(value.parts)))add('moduleTypes',p,'type');
  for(const [,w] of entries(bag(value.wires)))add('conductorTypes',w,'type');
  for(const name of ['terminals','fixed','bindings','insulation'])for(const [,r] of entries(bag(value[name])))limit(r)
 }
 return out
}
function equivalent(a,b){const aStrict=require('node:assert/strict');try{aStrict.deepEqual(a,b);return true}catch{return false}}
function planDefinitions(local,source,rootKind,root,{kinds,blank,validate,refs,equal=equivalent}){
 // Explicit profile-specific references and admission, one collision planner.
 validate(local);
 const closure=dictionaries(kinds),order=[],active=new Set(),done=new Set();
 function visit(kind,id){const k=key([kind,id]);if(active.has(k))fail('TYPE_CYCLE');if(done.has(k))return;active.add(k);
  const v=get(get(source,kind),id);for(const r of refs(kind,v))visit(r.kind,r.o[r.field]);active.delete(k);done.add(k);put(closure[kind],id,clone(v));order.push([kind,id])
 }
 visit(rootKind,root);
 validate({...blank(),...clone(closure)});
 const reserved=Object.fromEntries(kinds.map(k=>[k,new Set([...Object.keys(local[k]),...Object.keys(closure[k])])])),mapping=dictionaries(kinds),added=dictionaries(kinds),assigned=Object.fromEntries(kinds.map(k=>[k,new Set()]));
 for(const [kind,id] of order){
  const v=clone(closure[kind][id]);
  for(const r of refs(kind,v))r.o[r.field]=get(mapping[r.kind],r.o[r.field]);
  let dst=id;
  if(own(local[kind],id)){
   if(equal(local[kind][id],v,kind)){put(mapping[kind],id,id);assigned[kind].add(id);continue}
   // Reuse only an equal local collision suffix not reserved as another source key.
   const prefix=id+'~', candidates=Object.keys(local[kind]).filter(k=>{
    if(!k.startsWith(prefix)||own(closure[kind],k)||assigned[kind].has(k))return false;
    const tail=k.slice(prefix.length),i=Number(tail);return Number.isSafeInteger(i)&&i>0&&String(i)===tail
   }).sort((a,b)=>Number(a.slice(prefix.length))-Number(b.slice(prefix.length)));
   const reuse=candidates.find(k=>equal(local[kind][k],v,kind));
   if(reuse!==undefined){put(mapping[kind],id,reuse);assigned[kind].add(reuse);continue}
   let i=1;while(reserved[kind].has(id+'~'+i))i++;dst=id+'~'+i;reserved[kind].add(dst)
  }
  assigned[kind].add(dst);put(mapping[kind],id,dst);put(added[kind],dst,v)
 }
 return {root:get(mapping[rootKind],root),mapping,added}
}
function include(local,source,root){return planDefinitions(local,source,'moduleTypes',root,{kinds,blank,validate:p=>inspect(p,null),refs})}
function applyPlan(m,p,node){const q=clone(m);if(own(q.nodes,node))fail('NODE_OCCUPIED');for(const k of kinds)for(const [id,v] of entries(p.added[k])){if(own(q[k],id))fail('LOCAL_OCCUPIED');put(q[k],id,clone(v))}put(q.nodes,node,{type:p.root});inspect(q,null);return q}
const mut=(fn,m=F)=>{const x=clone(m);fn(x);return x},bad=(fn,re)=>assert.throws(fn,re),e=(...p)=>key(p);
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
module.exports={planDefinitions,refs,blank};
if(require.main===module)(async()=>{
 test('C2-01',()=>{const p=blank();assert.equal(inspect(p,null),true);assert.deepEqual(admit(key({projects:{P:p}})),['P',p]);bad(()=>inspect(p),/SCENARIO/)});
 test('C2-02',()=>{const p=mut(m=>{m.scenarios={};m.conductors.WP2.ends[1]=null});assert.equal(inspect(p,null),true);assert.deepEqual(admit(key({projects:{P:p}}))[1],p);bad(()=>admit(key({projects:{P:mut(m=>m.nodes.P.type='absent',p)}})),/REFERENCE absent/)});
 test('C2-03',()=>{const p=mut(m=>m.scenarios.Other={...clone(m.scenarios.M1),injectionsMa:{bad:{terminal:['S','missing'],value:1}}});bad(()=>inspect(p,null),/REFERENCE missing/);bad(()=>admit('{"projects":{"P":{},"\\u0050":{}}}'),/duplicate/i)});
 test('C2-04',()=>{const p=include(blank(),L,'Pack');assert.deepEqual(Object.keys(p.added.profiles),['dc-test']);assert.deepEqual(Object.keys(p.added.conductorTypes),['Cu4']);assert.deepEqual(Object.keys(p.added.moduleTypes).sort(),['Cabinet','Cross','Jumper','Pack','Pin']);assert.equal(p.root,'Pack');assert.equal(p.added.moduleTypes.Jumper.wires.W.type,'Cu4')});
 let plan,installed;
 test('C2-05',()=>{plan=include(F,L,'Pack');assert.equal(plan.mapping.profiles['dc-test'],'dc-test~1');assert.equal(plan.mapping.conductorTypes.Cu4,'Cu4~1');assert.equal(plan.mapping.moduleTypes.Cross,'Cross~1');assert.equal(plan.mapping.moduleTypes.Cabinet,'Cabinet~1');assert.equal(plan.added.moduleTypes.Pack.parts.C.type,'Cabinet~1');assert.equal(plan.added.moduleTypes.Jumper.wires.W.type,'Cu4~1');assert.equal(plan.added.moduleTypes['Cross~1'].fixed.F0.limits.profile,'dc-test~1');assert.equal(plan.added.moduleTypes['Cross~1'].terminals.a.limits.profile,'dc-test~1');assert.equal(plan.added.moduleTypes['Cross~1'].insulation.D1.limits.profile,'dc-test~1');assert.equal(plan.added.moduleTypes['Cabinet~1'].bindings.pIn.limits.profile,'dc-test~1');assert.equal(plan.added.conductorTypes['Cu4~1'].limits.profile,'dc-test~1')});
 test('C2-06',()=>{installed=applyPlan(F,plan,'Z');assert.deepEqual(installed.moduleTypes.Cross,F.moduleTypes.Cross);assert.deepEqual(installed.moduleTypes.Cabinet,F.moduleTypes.Cabinet);assert.deepEqual(installed.conductorTypes.Cu4,F.conductorTypes.Cu4);assert.deepEqual(installed.profiles['dc-test'],F.profiles['dc-test']);assert.equal(L.moduleTypes.Pack.parts.C.type,'Cabinet');assert.equal(L.moduleTypes.Jumper.wires.W.type,'Cu4');const old=inspect(F),r=inspect(installed);assert.deepEqual(r.relations,old.relations);for(const [k,v] of Object.entries(old.current))assert.deepEqual(r.current[k],v)});
 test('C2-07',()=>{const x=mut(m=>{m.profiles['dc-test']=clone(L.profiles['dc-test']);m.moduleTypes=Object.fromEntries(Object.entries(m.moduleTypes).reverse())});const p=include(x,L,'Pack');assert.equal(p.mapping.profiles['dc-test'],'dc-test');assert.equal(p.mapping.conductorTypes.Cu4,'Cu4');assert.equal(p.mapping.moduleTypes.Cross,'Cross');assert.equal(p.mapping.moduleTypes.Cabinet,'Cabinet');assert.deepEqual(Object.keys(p.added.profiles),[]);assert.deepEqual(Object.keys(p.added.conductorTypes),[]);assert.deepEqual(Object.keys(p.added.moduleTypes).sort(),['Jumper','Pack','Pin'])});
 test('C2-08',()=>{const x=clone(L);x.profiles['dc-test~1']=clone(L.profiles['dc-test']);x.moduleTypes.Jumper.bindings.b.limits.profile='dc-test~1';const p=include(F,x,'Pack');assert.equal(p.mapping.profiles['dc-test'],'dc-test~2');assert.equal(p.mapping.profiles['dc-test~1'],'dc-test~1');assert.equal(p.added.moduleTypes.Jumper.bindings.b.limits.profile,'dc-test~1');assert.equal(p.added.moduleTypes.Jumper.bindings.a.limits.profile,'dc-test~2')});
 test('C2-09',()=>{const x=clone(L),old=clone(F);delete x.profiles['dc-test'];bad(()=>include(F,x,'Pack'),/REFERENCE dc-test/);assert.deepEqual(F,old);const y=clone(L);delete y.conductorTypes.Cu4;bad(()=>include(F,y,'Pack'),/REFERENCE Cu4/);const z=clone(L);z.moduleTypes.Jumper.wires.W.ends[0]=['L','missing'];bad(()=>include(F,z,'Pack'),/REFERENCE missing/);assert.deepEqual(F,old)});
 test('C2-10',()=>{const x=clone(L);x.moduleTypes.Pin.parts={R:{type:'Pack'}};bad(()=>include(F,x,'Pack'),/TYPE_CYCLE/);bad(()=>applyPlan(F,plan,'P'),/NODE_OCCUPIED/);const y=clone(F);y.profiles['dc-test~1']=clone(F.profiles['dc-test']);bad(()=>applyPlan(y,plan,'Z'),/LOCAL_OCCUPIED/)});
 test('C2-11',()=>{const x=clone(L);for(const k of kinds)x[k]=Object.fromEntries(Object.entries(x[k]).reverse());for(const v of Object.values(x.moduleTypes))if(v.parts)v.parts=Object.fromEntries(Object.entries(v.parts).reverse());const p=include(F,x,'Pack');assert.deepEqual(p.mapping,plan.mapping);assert.deepEqual(p.added,plan.added)});
 test('C2-12',()=>{const r=inspect(mut(m=>{m.scenarios.M1.injectionsMa.SP.value=16000;m.scenarios.M1.injectionsMa.SN.value=-16000;m.scenarios.M1.injectionsMa.H2P.value=0;m.scenarios.M1.injectionsMa.H2N.value=0}));assert.equal(r.checked,'PASS');assert.equal(r.coverage.scope,'declared-limits-only');assert.equal(r.coverage.completeElectricalAssessment,false);assert.ok(r.coverage.unratedTerminals.some(p=>key(p)===e('S','BAT+')));assert.deepEqual(r.coverage.unknownCurrent,[]);const q=inspect(installed);assert.ok(q.coverage.unknownCurrent.some(p=>key(p)===e('internal','Z','W','W')))});
 test('C2-13',()=>{const p=mut(m=>{m.conductors.WP0.lengthM=1});bad(()=>inspect(p,null),/CORE_LENGTH/);const q=mut(m=>{m.physical.conductorRoutes={WP0:{frame:'B',pointsMm:[[0,0,0],[1,0,0]]}}});bad(()=>inspect(q,null),/CORE_ROUTE/)});
 test('C2-14',()=>{const p=mut(m=>{m.conductors.Loose={type:'Cu4',ends:[null,null],lengthM:2};m.physical.conductorRoutes={Loose:{frame:'B',pointsMm:[[0,0,0],[0,1000,0]]}}});const r=inspect(p);assert.equal(r.conductorLengths.Loose,1);assert.equal(p.conductors.Loose.lengthM,2);assert.equal(r.current[e('external','Loose')].verdict,'UNKNOWN');bad(()=>inspect(mut(m=>m.physical.conductorRoutes={absent:{frame:'B',pointsMm:[[0,0,0],[1,0,0]]}}),null),/REFERENCE absent/)});
 test('C2-15',()=>{const p=clone(installed);p.scenarios.Z={profile:'dc-test~1',topologyComplete:true,injectionsComplete:true,injectionsMa:{I:{terminal:['Z','a'],value:1000},O:{terminal:['Z','b'],value:-1000}},voltages:{}};p.connections.Z={ends:[['Z','a'],['Z','b']]};const r=inspect(p,'Z');assert.deepEqual(r.relations.Z.wires,[['internal','Z','W','W']]);assert.deepEqual(r.current[e('internal','Z','W','W')],{value:1,max:40,verdict:'PASS'});assert.equal(r.current[e('external','WP0')].verdict,'UNKNOWN');assert.equal(r.checked,'UNKNOWN')});
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]},stamp='2026-01-01T00:00:00.000Z',ptr=k=>k.replace(/~/g,'~0').replace(/\//g,'~1');
 const [s,h]=await make({entry:null,settings:{},library:L,projects:{P1:F,P2:blank('Другой проект')}});
 const ops=[{op:'test',path:'/projects/P1',value:F},{op:'test',path:'/library',value:L},...kinds.flatMap(k=>entries(plan.added[k]).map(([id,v])=>({op:'add',path:'/projects/P1/'+k+'/'+ptr(id),value:v}))),{op:'add',path:'/projects/P1/nodes/Z',value:{type:plan.root}}];
 const before=db.snapshot(s),rev=db.revision(s),stage=await db.preparePatch(s,h,ops,{timestamp:stamp});db.cancel(stage.stage);
 test('C2-16',()=>{assert.deepEqual(db.snapshot(s),before);assert.equal(db.revision(s),rev)});
 const st=await db.preparePatch(s,h,ops,{timestamp:stamp}),head=db.commit(s,st.stage);
 test('C2-17',()=>{assert.deepEqual(db.readState(s,head,'/projects/P1'),installed);assert.deepEqual(db.readState(s,head,'/projects/P2'),blank('Другой проект'));assert.deepEqual(db.readState(s,head,'/library'),L)});
 const after=db.snapshot(s),newRev=db.revision(s);await assert.rejects(db.preparePatch(s,head,ops,{timestamp:stamp}));
 test('C2-18',()=>{assert.deepEqual(db.snapshot(s),after);assert.equal(db.revision(s),newRev)});
 const [t,g]=await make({entry:null,settings:{},library:{},projects:{P1:F}});
 const [,v]=admit(key({projects:{P1:db.readState(s,head,'/projects/P1')}})),p=await db.preparePatch(t,g,[{op:'test',path:'/projects',value:{P1:F}},{op:'add',path:'/projects/P3',value:v}],{timestamp:stamp}),next=db.commit(t,p.stage),reopened=db.adoptStore(db.snapshot(t));
 assert.equal((await db.openDatabase(reopened,next)).status,'complete');
 test('C2-19',()=>{assert.deepEqual(db.readState(reopened,next,'/projects/P3'),installed);assert.deepEqual(inspect(db.readState(reopened,next,'/projects/P3')),inspect(installed));assert.deepEqual(db.readState(reopened,next,'/projects/P1'),F);assert.deepEqual(db.readState(reopened,next,'/library'),{})});
 const empty=blank(),[id,val]=admit(key({projects:{New:empty}})),st2=await db.preparePatch(t,next,[{op:'test',path:'/projects',value:{P1:F,P3:installed}},{op:'add',path:'/projects/'+ptr(id),value:val}],{timestamp:stamp}),last=db.commit(t,st2.stage);
 test('C2-20',()=>{assert.deepEqual(db.readState(t,last,'/projects/New'),empty);assert.deepEqual(db.readState(t,last,'/projects/P3'),installed)});
 test('C2-21',()=>{const p=include(installed,L,'Pack');assert.deepEqual(p.mapping,plan.mapping);for(const k of kinds)assert.deepEqual(Object.keys(p.added[k]),[]);const q=applyPlan(installed,p,'Z2');assert.deepEqual(q.moduleTypes,installed.moduleTypes);assert.deepEqual(q.conductorTypes,installed.conductorTypes);assert.deepEqual(q.profiles,installed.profiles);assert.equal(q.nodes.Z2.type,q.nodes.Z.type);
  const bytes=x=>Buffer.byteLength(key(x));console.log('C2 SIZE raw JSON project B before='+bytes(F)+' first='+bytes(installed)+' repeated='+bytes(q)+' initialDefinitionEntries='+kinds.reduce((n,k)=>n+Object.keys(plan.added[k]).length,0)+' repeatedDefinitionEntries=0')});
 test('C2-22',()=>{const source=clone(L);source.profiles['dc-test~1']=clone(L.profiles['dc-test']);source.moduleTypes.Jumper.bindings.b.limits.profile='dc-test~1';const first=include(F,source,'Pack'),q=applyPlan(F,first,'Z');assert.equal(first.mapping.profiles['dc-test'],'dc-test~2');assert.equal(first.mapping.profiles['dc-test~1'],'dc-test~1');const second=include(q,source,'Pack');assert.deepEqual(first.mapping,second.mapping);for(const k of kinds)assert.deepEqual(Object.keys(second.added[k]),[]);assert.notEqual(second.mapping.profiles['dc-test'],second.mapping.profiles['dc-test~1'])});
 test('C2-23',()=>{const p=blank();p.profiles['dc-test']=clone(L.profiles['dc-test']);p.profiles['dc-test'].description='Неравный профиль';p.profiles['dc-test~3']=clone(L.profiles['dc-test']);const plan=include(p,L,'Pack');assert.equal(plan.mapping.profiles['dc-test'],'dc-test~3');assert.deepEqual(Object.keys(plan.added.profiles),[]);assert.equal(plan.added.conductorTypes.Cu4.limits.profile,'dc-test~3')});
 test('C2-24',()=>{const src={profiles:JSON.parse('{"__proto__":{"currentKind":"DC","description":"A","source":"synthetic"}}'),conductorTypes:JSON.parse('{"__proto__":{"material":"Cu","sectionMm2":4,"limits":{"profile":"__proto__","maxCurrentA":40}}}'),moduleTypes:JSON.parse('{"__proto__":{"ports":{},"terminals":{"a":{"limits":{"profile":"__proto__","maxCurrentA":10}}},"parts":{"L":{"type":"Pin"},"R":{"type":"Pin"}},"wires":{"W":{"ends":[["L","t"],["R","t"]],"type":"__proto__"}}},"Pin":{"ports":{},"terminals":{"t":{}}}}')};const p=include(blank(),src,'__proto__'),q=applyPlan(blank(),p,'__proto__');assert.equal(q.nodes['__proto__'].type,'__proto__');assert.equal(q.moduleTypes['__proto__'].wires.W.type,'__proto__');assert.equal(q.conductorTypes['__proto__'].limits.profile,'__proto__');assert.equal(q.profiles['__proto__'].description,'A');assert.equal(Object.getPrototypeOf(q.nodes),Object.prototype);assert.equal(inspect(q,null),true);assert.deepEqual(admit(key({projects:{P:q}}))[1],q)});
 assert.equal(n,24);console.log('B2c.2 24/24 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
