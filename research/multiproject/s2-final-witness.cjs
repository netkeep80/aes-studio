'use strict';
// Final S2 gate: one C6 profile, native platform only, no product CRUD implementation.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {run,blank}=require('./characteristics-witness.cjs'),F=require('./characteristics-project.json');
const key=JSON.stringify,clone=v=>JSON.parse(key(v)),stamp='2026-01-01T00:00:00.000Z',ptr='/projects/P1',ref=(...p)=>key(p);
const p=blank();p.name='Контроль S2 — одиночная цепь';
for(const k of ['sources','profiles','conductorTypes','cableTypes'])p[k]=clone(F[k]);
p.moduleTypes.T={ports:{p:['t']},terminals:{t:{}}};
p.nodes={K1:{type:'T',label:'Источник'},H1:{type:'T',label:'Нагрузка'}};
p.connections={E1:{ends:[['K1','p'],['H1','p']]}};
p.scenarios={M1:{profile:'dc-test',topologyComplete:false,injectionsComplete:false,injectionsMa:{},voltages:{}}};
const library={moduleTypes:{T:{ports:{},terminals:{}}}},settings={display:'A'};
const create=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
(async()=>{
 const [s,initial]=await create({entry:null,settings,library,projects:{P2:F}});let h=initial;
 const value=()=>db.readState(s,h,ptr),root=()=>db.readState(s,h,'');
 // This witness constructs a guarded patch, validates the detached final state using
 // the released platform's patch function, and commits the exact same operations.
 // No parallel patch engine, journal or production UI.
 async function commit(ops){
  const before=root(),guard=[{op:'test',path:'',value:before},...ops],after=db.patch(before,guard);
  for(const v of Object.values(after.projects))run(v,null);
  const x=await db.preparePatch(s,h,guard,{timestamp:stamp});assert.equal(x.occupied,false);h=db.commit(s,x.stage);assert.deepEqual(root(),after);return h
 }
 async function reject(ops,re){
  const before=db.snapshot(s),rev=db.revision(s),head=h,old=root();
  await assert.rejects(commit(ops),re);assert.equal(h,head);assert.equal(db.revision(s),rev);assert.deepEqual(db.snapshot(s),before);assert.deepEqual(root(),old)
 }
 test('S2-01',()=>{assert.equal(run(blank(),null),true);assert.equal(run(p).relations.E1.verdict,'UNKNOWN');assert.deepEqual(run(p).relations.E1.wires,[]);assert.deepEqual(root().projects,{P2:F})});
 const created=await commit([{op:'add',path:ptr,value:p}]);
 test('S2-02',()=>{assert.deepEqual(value(),p);assert.deepEqual(root().projects.P2,F);assert.deepEqual(root().library,library)});
 const w={core:['C1','p'],ends:[['K1','t'],['H1','t']]},c={type:'DC2',lengthM:12};
 const physical={places:{B:{kind:'building'}},rails:{},placements:{},cableRoutes:{C1:{frame:'B',pointsMm:[[0,0,0],[3000,0,0],[3000,4000,0]]}}};
 const scenario={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:{S:{terminal:['K1','t'],value:16000},H:{terminal:['H1','t'],value:-16000}},voltages:{},conditions:{C1:{target:['cable','C1'],ambientC:30,installation:'tray',groupedCables:1}}};
 const wired=await commit([{op:'add',path:ptr+'/cables/C1',value:c},{op:'add',path:ptr+'/conductors/W1',value:w},{op:'replace',path:ptr+'/physical',value:physical},{op:'replace',path:ptr+'/scenarios/M1',value:scenario}]);
 test('S2-03',()=>{const r=run(value());assert.deepEqual(r.relations.E1.wires,[['external','W1']]);assert.equal(r.relations.E1.verdict,'PASS');assert.deepEqual(r.reverse[ref('external','W1')],['E1']);assert.equal(r.checks[ref('core','C1','p')].current.value,16);assert.equal(r.checks[ref('core','C1','n')].current.verdict,'UNKNOWN');assert.equal(r.lengths.C1,7);assert.equal(value().cables.C1.lengthM,12)});
 await commit([{op:'replace',path:ptr+'/nodes/K1/label',value:'Новое имя'},{op:'add',path:ptr+'/nodes/K2',value:{type:'T'}}]);
 test('S2-04',()=>{assert.equal(db.readState(s,h,ptr+'/nodes/K1').label,'Новое имя');assert.deepEqual(value().connections.E1,p.connections.E1);assert.deepEqual(value().conductors.W1,w);assert.deepEqual(run(value()).relations.E1.wires,[['external','W1']])});
 await commit([{op:'replace',path:ptr+'/physical/cableRoutes/C1/pointsMm',value:[[0,0,0],[1000,0,0]]}]);
 test('S2-05',()=>{const r=run(value());assert.equal(r.lengths.C1,1);assert.equal(value().cables.C1.lengthM,12);assert.deepEqual(value().connections,p.connections);assert.deepEqual(value().conductors.W1,w);assert.equal(r.checks[ref('core','C1','p')].current.value,16)});
 await reject([{op:'add',path:ptr+'/conductors/W2',value:w}],/CORE_COLLISION/);
 test('S2-06',()=>{assert.equal(Object.hasOwn(value().conductors,'W2'),false);const x=clone(value());x.conductors.W2={core:['C1','n'],ends:clone(w.ends)};assert.equal(run(x,null),true);assert.deepEqual(run(x).relations.E1.wires,[['external','W1'],['external','W2']])});
 await reject([{op:'replace',path:ptr+'/nodes/K1/label',value:'Не сохранять'},{op:'add',path:ptr+'/connections/Bad',value:{ends:[['K1','p'],['Missing','p']]}}],/SCOPE/);
 await reject([{op:'remove',path:ptr+'/nodes/K1'}],/SCOPE/);
 test('S2-07',()=>{assert.equal(value().nodes.K1.label,'Новое имя');assert.equal(Object.hasOwn(value().connections,'Bad'),false);assert.equal(run(value()).relations.E1.verdict,'PASS')});
 // Compare full semantics after object property permutation, not raw JSON bytes.
 test('S2-08',()=>{const reverse=v=>Array.isArray(v)?v.map(reverse):v!==null&&typeof v==='object'?Object.fromEntries(Object.entries(v).reverse().map(([k,x])=>[k,reverse(x)])):v;
  const x=reverse(value());assert.deepEqual(run(x),run(value()));assert.deepEqual(x.physical.cableRoutes.C1.pointsMm,value().physical.cableRoutes.C1.pointsMm)});
 const original=value();await commit([{op:'copy',from:ptr,path:'/projects/P3'}]);await commit([{op:'replace',path:'/projects/P3/nodes/K1/label',value:'Копия'}]);
 test('S2-09',()=>{assert.deepEqual(value(),original);assert.equal(root().projects.P3.nodes.K1.label,'Копия');assert.deepEqual(root().projects.P2,F);assert.deepEqual(root().settings,settings);assert.deepEqual(root().library,library)});
 const saved=root(),raw=key({projects:{P1:original}}),beforeExport=db.snapshot(s);
 const admit=raw=>{const x=db.parseJson(raw);if(!x||Array.isArray(x)||Object.keys(x).length!==1||!Object.hasOwn(x,'projects')||!x.projects||Array.isArray(x.projects)||typeof x.projects!=='object'||Object.keys(x.projects).length!==1||!Object.keys(x.projects)[0])throw Error('ENVELOPE');const p=Object.values(x.projects)[0];run(p,null);return p};
 const [t,g]=await create({entry:null,settings:{display:'B'},library:{moduleTypes:{T:{ports:{p:['z']},terminals:{z:{}}}}},projects:{P1:F}});
 const payload=admit(raw),oldT=db.readState(t,g,''),ops=[{op:'test',path:'/projects',value:{P1:F}},{op:'add',path:'/projects/P2',value:payload}],stage=await db.preparePatch(t,g,ops,{timestamp:stamp}),th=db.commit(t,stage.stage);
 const reopened=db.adoptStore(db.snapshot(t));assert.equal((await db.openDatabase(reopened,th)).status,'complete');
 test('S2-10',()=>{assert.deepEqual(db.snapshot(s),beforeExport);assert.deepEqual(root(),saved);assert.deepEqual(Object.keys(db.parseJson(raw)),['projects']);assert.deepEqual(Object.keys(db.parseJson(raw).projects),['P1']);assert.deepEqual(db.readState(reopened,th,'/projects/P2'),original);assert.deepEqual(run(db.readState(reopened,th,'/projects/P2')),run(original));assert.deepEqual(db.readState(reopened,th,'/projects/P1'),F);assert.deepEqual(db.readState(reopened,th,'/settings'),oldT.settings);assert.deepEqual(db.readState(reopened,th,'/library'),oldT.library)});
 test('S2-11',()=>{const legacy=clone(original);legacy.format='AES/2';assert.throws(()=>admit(key({projects:{P1:legacy}})),/FORMAT/);assert.throws(()=>admit('{"projects":{"P":{},"\\u0050":{}}}'),/duplicate/i);assert.throws(()=>admit(key({projects:[original]})),/ENVELOPE/);assert.deepEqual(db.snapshot(s),beforeExport)});
 // Optional source references in unused types and nonselected scenarios must resolve.
 const spare=clone(F.moduleTypes.Cross);spare.fixed.F0.limits.L1.source='Missing';
 await reject([{op:'add',path:ptr+'/moduleTypes/Unused',value:spare}],/REFERENCE Missing/);
 const second=clone(original.scenarios.M1);second.conditions.C1.target=['cable','Missing'];
 await reject([{op:'add',path:ptr+'/scenarios/Second',value:second}],/CONDITION_TARGET/);
 test('S2-12',()=>{assert.deepEqual(value(),original)});
 // Intermediate dangling references allowed inside a compound command, final state must be valid.
 await commit([{op:'remove',path:ptr+'/nodes/K1'},{op:'remove',path:ptr+'/connections/E1'},{op:'remove',path:ptr+'/conductors/W1'},{op:'remove',path:ptr+'/scenarios/M1/injectionsMa/S'},{op:'replace',path:ptr+'/scenarios/M1/injectionsComplete',value:false}]);
 test('S2-13',()=>{assert.equal(run(value(),null),true);assert.deepEqual(value().connections,{});assert.deepEqual(value().conductors,{});assert.deepEqual(root().projects.P3.nodes.K1.label,'Копия')});
 const currentBeforeDelete=root(),del=[{op:'test',path:'',value:currentBeforeDelete},{op:'remove',path:ptr}],oldSnap=db.snapshot(s),oldRev=db.revision(s),cancel=await db.preparePatch(s,h,del,{timestamp:stamp});db.cancel(cancel.stage);
 test('S2-14',()=>{assert.deepEqual(db.snapshot(s),oldSnap);assert.equal(db.revision(s),oldRev);assert.deepEqual(root(),currentBeforeDelete)});
 const last=await commit([{op:'remove',path:ptr}]),savedStore=db.snapshot(s),replay=db.adoptStore(savedStore);
 assert.equal((await db.openDatabase(replay,created)).status,'complete');
 test('S2-15',()=>{assert.deepEqual(db.readState(replay,created,ptr),p);assert.equal(run(db.readState(replay,created,ptr)).relations.E1.verdict,'UNKNOWN')});
 assert.equal((await db.openDatabase(replay,wired)).status,'complete');
 test('S2-16',()=>{const v=db.readState(replay,wired,ptr);assert.equal(run(v).relations.E1.verdict,'PASS');assert.deepEqual(v.conductors.W1,w)});
 assert.equal((await db.openDatabase(replay,last)).status,'complete');
 test('S2-17',()=>{const x=db.readState(replay,last,'');assert.equal(Object.hasOwn(x.projects,'P1'),false);assert.deepEqual(x.projects.P2,F);assert.deepEqual(x.projects.P3,currentBeforeDelete.projects.P3);assert.deepEqual(x.library,library);assert.deepEqual(x.settings,settings)});
 assert.equal(n,17);console.log('S2 final 17/17 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
