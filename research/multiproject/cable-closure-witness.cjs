'use strict';
// B2c.4: shared collision planner, cable-type inclusion and cardinality counterexamples.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {planDefinitions,refs,blank:oldBlank}=require('./closure-witness.cjs'),{report}=require('./cable-witness.cjs'),F=require('./cable-project.json'),L=require('./integrated-library.json');
const key=JSON.stringify,clone=x=>JSON.parse(key(x)),own=(o,k)=>o!==null&&typeof o==='object'&&Object.hasOwn(o,k),fail=x=>{throw Error(x)};
const kinds=['profiles','conductorTypes','cableTypes','moduleTypes'];
const blank=()=>({...oldBlank(),format:'AES/research-b2c-3',cableTypes:{}});
const put=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,writable:true,configurable:true});
const entries=o=>Object.keys(o).sort().map(k=>[k,o[k]]);
function references(kind,v){
 if(kind!=='cableTypes')return refs(kind,v);
 const out=entries(v.cores).map(([,o])=>({kind:'conductorTypes',o,field:'type'}));
 for(const k of ['currentLimits','insulationLimits'])if(own(v,k)&&v[k]!==null)out.push({kind:'profiles',o:v[k],field:'profile'});
 return out
}
function include(local,source,rootKind,root){if(!['moduleTypes','cableTypes'].includes(rootKind))fail('ROOT_KIND');return planDefinitions(local,source,rootKind,root,{kinds,blank,validate:p=>report(p,null),refs:references})}
function apply(m,p,kind,id,lengthM=null){
 const q=clone(m),target=kind==='cableTypes'?'cables':'nodes';
 if(own(q[target],id))fail('INSTANCE_OCCUPIED');
 for(const k of kinds)for(const [id,v] of entries(p.added[k])){if(own(q[k],id))fail('LOCAL_OCCUPIED');put(q[k],id,clone(v))}
 put(q[target],id,kind==='cableTypes'?{type:p.root,lengthM,assignments:{}}:{type:p.root});report(q,null);return q
}
const source={...clone(L),cableTypes:{DC2:clone(F.cableTypes.DC2),Unused:clone(F.cableTypes.DC2)}};
const bad=(fn,re)=>assert.throws(fn,re),e=(...p)=>key(p),mut=(fn,m=F)=>{const x=clone(m);fn(x);return x};
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
// Counterexample oracle for one *single-pole* logical port associated with a set of
// required equipotential physical terminals. No inferred conducting edges.
// Closed graph means only absence of a path is decisive. Empty mapping is unknown.
function cardinality(groups,edges,complete){
 const vertices=new Map(),add=x=>{if(!vertices.has(x))vertices.set(x,[])};
 for(const g of groups)for(const x of g)add(x);
 for(const [a,b] of edges){add(a);add(b);vertices.get(a).push(b);vertices.get(b).push(a)}
 const components=new Map();let seq=0;
 for(const v of vertices.keys()){if(components.has(v))continue;const q=[v],id=++seq;components.set(v,id);for(const u of q)for(const w of vertices.get(u))if(!components.has(w)){components.set(w,id);q.push(w)}}
 const all=groups.flat();
 const same=(a,b)=>components.get(a)===components.get(b);
 const required=!groups.length||groups.some(g=>!g.length)?'UNKNOWN':all.every(x=>same(all[0],x))?'PASS':complete?'FAIL':'UNKNOWN';
 const separate=groups.length!==2||groups.some(g=>!g.length)?'UNKNOWN':groups[0].some(a=>groups[1].some(b=>same(a,b)))?'FAIL':complete?'PASS':'UNKNOWN';
 const existential=groups.length===2&&groups[0].some(a=>groups[1].some(b=>same(a,b)));
 return {required,separate,existential}
}
module.exports={references};
if(require.main===module)(async()=>{
 test('C4-01',()=>{const p=include(blank(),source,'cableTypes','DC2');assert.equal(p.root,'DC2');assert.deepEqual(Object.keys(p.added.cableTypes),['DC2']);assert.deepEqual(Object.keys(p.added.conductorTypes),['Cu4']);assert.deepEqual(Object.keys(p.added.profiles),['dc-test']);assert.deepEqual(Object.keys(p.added.moduleTypes),[])});
 let plan,installed;
 test('C4-02',()=>{plan=include(F,source,'cableTypes','DC2');assert.equal(plan.mapping.profiles['dc-test'],'dc-test~1');assert.equal(plan.mapping.conductorTypes.Cu4,'Cu4~1');assert.equal(plan.root,'DC2~1');const t=plan.added.cableTypes['DC2~1'];assert.equal(t.cores.p.type,'Cu4~1');assert.equal(t.cores.n.type,'Cu4~1');assert.equal(t.currentLimits.profile,'dc-test~1');assert.equal(t.insulationLimits.profile,'dc-test~1');assert.equal(source.cableTypes.DC2.cores.p.type,'Cu4')});
 test('C4-03',()=>{installed=apply(F,plan,'cableTypes','C3',7);assert.deepEqual(installed.cables.C3,{type:'DC2~1',lengthM:7,assignments:{}});assert.deepEqual(installed.cableTypes.DC2,F.cableTypes.DC2);assert.deepEqual(installed.cables.C0,F.cables.C0);assert.deepEqual(installed.nodes,F.nodes);assert.deepEqual(report(installed).cables.C0,report(F).cables.C0);assert.equal(report(installed).cables.C3.current.p.verdict,'UNKNOWN')});
 test('C4-04',()=>{const p=include(installed,source,'cableTypes','DC2');assert.equal(p.root,'DC2~1');for(const k of kinds)assert.deepEqual(Object.keys(p.added[k]),[]);const q=apply(installed,p,'cableTypes','C4');assert.deepEqual(q.cables.C4,{type:'DC2~1',lengthM:null,assignments:{}});console.log('C4 SIZE first='+Buffer.byteLength(key(installed))+' repeated='+Buffer.byteLength(key(q)))});
 test('C4-05',()=>{const q=mut(m=>m.profiles['dc-test']=clone(source.profiles['dc-test']));const p=include(q,source,'cableTypes','DC2');assert.equal(p.root,'DC2');for(const k of kinds)assert.deepEqual(Object.keys(p.added[k]),[])});
 test('C4-06',()=>{const x=clone(source);x.profiles['dc-test~1']=clone(source.profiles['dc-test']);x.cableTypes.DC2.insulationLimits.profile='dc-test~1';const p=include(F,x,'cableTypes','DC2');assert.equal(p.mapping.profiles['dc-test'],'dc-test~2');assert.equal(p.mapping.profiles['dc-test~1'],'dc-test~1');assert.equal(p.added.cableTypes['DC2~1'].insulationLimits.profile,'dc-test~1');assert.equal(p.added.cableTypes['DC2~1'].currentLimits.profile,'dc-test~2')});
 test('C4-07',()=>{const x=clone(source);delete x.conductorTypes.Cu4;bad(()=>include(F,x,'cableTypes','DC2'),/REFERENCE Cu4/);const y=clone(source);y.cableTypes.DC2.insulationLimits.profile='missing';bad(()=>include(F,y,'cableTypes','DC2'),/REFERENCE missing/);const z=clone(source);z.cableTypes.DC2.currentLimits.when.maxLoadedCores=3;bad(()=>include(F,z,'cableTypes','DC2'),/LOADED_CORES/)});
 test('C4-08',()=>{bad(()=>apply(F,plan,'cableTypes','C0'),/INSTANCE_OCCUPIED/);bad(()=>apply(mut(m=>m.cableTypes['DC2~1']=clone(F.cableTypes.DC2)),plan,'cableTypes','C3'),/LOCAL_OCCUPIED/);bad(()=>apply(F,plan,'cableTypes','C3',-1),/NONNEGATIVE/)});
 test('C4-09',()=>{const q=clone(source);for(const k of kinds)q[k]=Object.fromEntries(Object.entries(q[k]).reverse());q.cableTypes.DC2.cores=Object.fromEntries(Object.entries(q.cableTypes.DC2.cores).reverse());assert.deepEqual(include(F,q,'cableTypes','DC2'),plan)});
 test('C4-10',()=>{const q=blank(),p=include(q,source,'moduleTypes','Pack');assert.deepEqual(Object.keys(p.added.cableTypes),[]);const x=apply(q,p,'moduleTypes','P');assert.equal(report(x,null),true);assert.equal(x.nodes.P.type,'Pack');assert.equal(Object.keys(x.scenarios).length,0)});
 test('C4-11',()=>{const q=blank(),p=include(q,source,'cableTypes','DC2');const x=apply(q,p,'cableTypes','C');assert.equal(report(x,null),true);assert.equal(Object.keys(x.scenarios).length,0)});
 test('C4-12',()=>{const q=clone(source);for(const k of ['profiles','conductorTypes','cableTypes']){const id=k==='profiles'?'dc-test':k==='conductorTypes'?'Cu4':'DC2';put(q[k],'__proto__',clone(q[k][id]))}
 q.conductorTypes['__proto__'].limits.profile='__proto__';for(const c of Object.values(q.cableTypes['__proto__'].cores))c.type='__proto__';q.cableTypes['__proto__'].currentLimits.profile='__proto__';q.cableTypes['__proto__'].insulationLimits.profile='__proto__';const p=include(blank(),q,'cableTypes','__proto__'),x=apply(blank(),p,'cableTypes','__proto__');assert.equal(x.cables['__proto__'].type,'__proto__');assert.equal(x.cableTypes['__proto__'].cores.p.type,'__proto__');assert.equal(report(x,null),true)});
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]},stamp='2026-01-01T00:00:00.000Z',ptr=k=>k.replace(/~/g,'~0').replace(/\//g,'~1');
 const [s,h]=await make({entry:null,settings:{},library:source,projects:{P1:F,P2:blank()}});
 const ops=[{op:'test',path:'/projects/P1',value:F},{op:'test',path:'/library',value:source},...kinds.flatMap(k=>entries(plan.added[k]).map(([id,v])=>({op:'add',path:'/projects/P1/'+k+'/'+ptr(id),value:v}))),{op:'add',path:'/projects/P1/cables/C3',value:installed.cables.C3}];
 const before=db.snapshot(s),rev=db.revision(s),stage=await db.preparePatch(s,h,ops,{timestamp:stamp});db.cancel(stage.stage);
 test('C4-13',()=>{assert.deepEqual(db.snapshot(s),before);assert.equal(db.revision(s),rev)});
 const st=await db.preparePatch(s,h,ops,{timestamp:stamp}),head=db.commit(s,st.stage);
 test('C4-14',()=>{assert.deepEqual(db.readState(s,head,'/projects/P1'),installed);assert.deepEqual(db.readState(s,head,'/projects/P2'),blank());assert.deepEqual(db.readState(s,head,'/library'),source)});
 const after=db.snapshot(s),newRev=db.revision(s);await assert.rejects(db.preparePatch(s,head,ops,{timestamp:stamp}));
 test('C4-15',()=>{assert.deepEqual(db.snapshot(s),after);assert.equal(db.revision(s),newRev)});
 const [t,g]=await make({entry:null,settings:{},library:{},projects:{P1:F}}),payload=db.parseJson(key({projects:{P1:db.readState(s,head,'/projects/P1')}}));report(payload.projects.P1,null);
 const p=await db.preparePatch(t,g,[{op:'test',path:'/projects',value:{P1:F}},{op:'add',path:'/projects/P2',value:payload.projects.P1}],{timestamp:stamp}),th=db.commit(t,p.stage),reopened=db.adoptStore(db.snapshot(t));assert.equal((await db.openDatabase(reopened,th)).status,'complete');
 test('C4-16',()=>{assert.deepEqual(db.readState(reopened,th,'/projects/P2'),installed);assert.deepEqual(db.readState(reopened,th,'/projects/P1'),F);assert.deepEqual(report(db.readState(reopened,th,'/projects/P2')),report(installed))});
 test('C4-17',()=>{assert.deepEqual(cardinality([['a','b'],['c']],[['a','c']],true),{required:'FAIL',separate:'FAIL',existential:true})});
 test('C4-18',()=>{assert.deepEqual(cardinality([['a','b'],['c']],[['a','c']],false),{required:'UNKNOWN',separate:'FAIL',existential:true})});
 test('C4-19',()=>{assert.deepEqual(cardinality([['a','b'],['c']],[['a','b'],['b','c']],true),{required:'PASS',separate:'FAIL',existential:true})});
 test('C4-20',()=>{assert.deepEqual(cardinality([['a'],['a']],[],true),{required:'PASS',separate:'FAIL',existential:true});assert.deepEqual(cardinality([['a'],['b']],[],true),{required:'FAIL',separate:'PASS',existential:false})});
 test('C4-21',()=>{assert.deepEqual(cardinality([[],['b']],[],true),{required:'UNKNOWN',separate:'UNKNOWN',existential:false});assert.deepEqual(cardinality([['a','b'],['c']],[],true),{required:'FAIL',separate:'PASS',existential:false})});
 test('C4-22',()=>{const a=cardinality([['L'],['N']],[],true);assert.equal(a.separate,'PASS');assert.equal(cardinality([['L','N']],[],true).required,'FAIL');assert.equal(cardinality([['L','N']],[['L','N']],true).required,'PASS')});
 assert.equal(n,22);console.log('B2c.4 22/22 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
