'use strict';
// Final S2 gate: one C6 profile, native platform only, no product CRUD implementation.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {addressKey}=require('./identity.cjs');
const {run}=require('./characteristics-witness.cjs'),F=require('./characteristics-project.json');
const {blank:baseBlank}=require('./closure-witness.cjs'),blank=()=>({...baseBlank(),format:'AES/research-b2c-4',sources:{},cableTypes:{}});
const key=JSON.stringify,clone=v=>JSON.parse(key(v)),stamp='2026-01-01T00:00:00.000Z',ptr='/projects/P1',ref=(...p)=>key(p);
const p=blank();p.name='Контроль S2 — одиночная цепь';
for(const k of ['sources','profiles','conductorTypes','cableTypes'])p[k]=clone(F[k]);
p.moduleTypes.T={ports:{p:{t:true}},terminals:{t:{}}};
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
  if(!after||typeof after!=='object'||Array.isArray(after)||!Object.hasOwn(after,'projects')||!after.projects||typeof after.projects!=='object'||Array.isArray(after.projects)||Object.keys(after.projects).some(k=>!k.length))throw Error('PROJECT_COLLECTION');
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
 const w={ends:[['K1','t'],['H1','t']]},c={type:'DC2',lengthM:12,assignments:{p:w}};
 const physical={places:{B:{kind:'building'}},rails:{},placements:{},cableRoutes:{C1:{frame:'B',pointsMm:[[0,0,0],[3000,0,0],[3000,4000,0]]}}};
 const scenario={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:{'/K1/t':16000,'/H1/t':-16000},voltages:{},conditions:{'/cable/C1':{ambientC:30,installation:'tray',groupedCables:1}}};
 const wired=await commit([{op:'add',path:ptr+'/cables/C1',value:c},{op:'replace',path:ptr+'/physical',value:physical},{op:'replace',path:ptr+'/scenarios/M1',value:scenario}]);
 test('S2-03',()=>{const r=run(value());assert.deepEqual(r.relations.E1.wires,[['core','C1','p']]);assert.equal(r.relations.E1.verdict,'PASS');assert.deepEqual(r.reverse[ref('core','C1','p')],['E1']);assert.equal(r.checks[ref('core','C1','p')].current.value,16);assert.equal(r.checks[ref('core','C1','n')].current.verdict,'UNKNOWN');assert.equal(r.lengths.C1,7);assert.equal(value().cables.C1.lengthM,12)});
 await commit([{op:'replace',path:ptr+'/nodes/K1/label',value:'Новое имя'},{op:'add',path:ptr+'/nodes/K2',value:{type:'T'}}]);
 test('S2-04',()=>{assert.equal(db.readState(s,h,ptr+'/nodes/K1').label,'Новое имя');assert.deepEqual(value().connections.E1,p.connections.E1);assert.deepEqual(value().cables.C1.assignments.p,w);assert.deepEqual(run(value()).relations.E1.wires,[['core','C1','p']])});
 await commit([{op:'replace',path:ptr+'/physical/cableRoutes/C1/pointsMm',value:[[0,0,0],[1000,0,0]]}]);
 test('S2-05',()=>{const r=run(value());assert.equal(r.lengths.C1,1);assert.equal(value().cables.C1.lengthM,12);assert.deepEqual(value().connections,p.connections);assert.deepEqual(value().cables.C1.assignments.p,w);assert.equal(r.checks[ref('core','C1','p')].current.value,16)});
 await reject([{op:'add',path:ptr+'/conductors/W2',value:{core:['C1','p'],ends:w.ends}}],/SHAPE/);
 test('S2-06',()=>{assert.equal(Object.hasOwn(value().cables.C1.assignments,'n'),false);const x=clone(value());x.cables.C1.assignments.n={ends:clone(w.ends)};assert.equal(run(x,null),true);assert.deepEqual(run(x).relations.E1.wires,[['core','C1','n'],['core','C1','p']])});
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
 const [t,g]=await create({entry:null,settings:{display:'B'},library:{moduleTypes:{T:{ports:{p:{z:true}},terminals:{z:{}}}}},projects:{P1:F}});
 const payload=admit(raw),oldT=db.readState(t,g,''),ops=[{op:'test',path:'/projects',value:{P1:F}},{op:'add',path:'/projects/P2',value:payload}],stage=await db.preparePatch(t,g,ops,{timestamp:stamp}),th=db.commit(t,stage.stage);
 const reopened=db.adoptStore(db.snapshot(t));assert.equal((await db.openDatabase(reopened,th)).status,'complete');
 test('S2-10',()=>{assert.deepEqual(db.snapshot(s),beforeExport);assert.deepEqual(root(),saved);assert.deepEqual(Object.keys(db.parseJson(raw)),['projects']);assert.deepEqual(Object.keys(db.parseJson(raw).projects),['P1']);assert.deepEqual(db.readState(reopened,th,'/projects/P2'),original);assert.deepEqual(run(db.readState(reopened,th,'/projects/P2')),run(original));assert.deepEqual(db.readState(reopened,th,'/projects/P1'),F);assert.deepEqual(db.readState(reopened,th,'/settings'),oldT.settings);assert.deepEqual(db.readState(reopened,th,'/library'),oldT.library)});
 test('S2-11',()=>{const legacy=clone(original);legacy.format='AES/2';assert.throws(()=>admit(key({projects:{P1:legacy}})),/FORMAT/);assert.throws(()=>admit('{"projects":{"P":{},"\\u0050":{}}}'),/duplicate/i);assert.throws(()=>admit(key({projects:[original]})),/ENVELOPE/);assert.deepEqual(db.snapshot(s),beforeExport)});
 // Optional source references in unused types and nonselected scenarios must resolve.
 const spare=clone(F.moduleTypes.Cross);spare.fixed.F0.limits.L1.source='Missing';
 await reject([{op:'add',path:ptr+'/moduleTypes/Unused',value:spare}],/REFERENCE Missing/);
 const second=clone(original.scenarios.M1);second.conditions['/cable/Missing']=clone(second.conditions['/cable/C1']);
 await reject([{op:'add',path:ptr+'/scenarios/Second',value:second}],/CONDITION_TARGET/);
 test('S2-12',()=>{assert.deepEqual(value(),original)});
 // Intermediate dangling references allowed inside a compound command, final state must be valid.
 await commit([{op:'remove',path:ptr+'/nodes/K1'},{op:'remove',path:ptr+'/connections/E1'},{op:'remove',path:ptr+'/cables/C1/assignments/p'},{op:'remove',path:ptr+'/scenarios/M1/injectionsMa/~1K1~1t'},{op:'replace',path:ptr+'/scenarios/M1/injectionsComplete',value:false}]);
 test('S2-13',()=>{assert.equal(run(value(),null),true);assert.deepEqual(value().connections,{});assert.deepEqual(value().conductors,{});assert.deepEqual(root().projects.P3.nodes.K1.label,'Копия')});
 const currentBeforeDelete=root(),del=[{op:'test',path:'',value:currentBeforeDelete},{op:'remove',path:ptr}],oldSnap=db.snapshot(s),oldRev=db.revision(s),cancel=await db.preparePatch(s,h,del,{timestamp:stamp});db.cancel(cancel.stage);
 test('S2-14',()=>{assert.deepEqual(db.snapshot(s),oldSnap);assert.equal(db.revision(s),oldRev);assert.deepEqual(root(),currentBeforeDelete)});
 const last=await commit([{op:'remove',path:ptr}]),savedStore=db.snapshot(s),replay=db.adoptStore(savedStore);
 assert.equal((await db.openDatabase(replay,created)).status,'complete');
 test('S2-15',()=>{assert.deepEqual(db.readState(replay,created,ptr),p);assert.equal(run(db.readState(replay,created,ptr)).relations.E1.verdict,'UNKNOWN')});
 assert.equal((await db.openDatabase(replay,wired)).status,'complete');
 test('S2-16',()=>{const v=db.readState(replay,wired,ptr);assert.equal(run(v).relations.E1.verdict,'PASS');assert.deepEqual(v.cables.C1.assignments.p,w)});
 assert.equal((await db.openDatabase(replay,last)).status,'complete');
 test('S2-17',()=>{const x=db.readState(replay,last,'');assert.equal(Object.hasOwn(x.projects,'P1'),false);assert.deepEqual(x.projects.P2,F);assert.deepEqual(x.projects.P3,currentBeforeDelete.projects.P3);assert.deepEqual(x.library,library);assert.deepEqual(x.settings,settings)});
 // R2 reproductions E01–E04. Expected arithmetic is independent of the analyzer.
 const graph=(vertices,edges,values,max=25)=>{
  const x=blank();x.sources=clone(F.sources);x.profiles=clone(F.profiles);x.conductorTypes=clone(F.conductorTypes);x.conductorTypes.Cu4.limits.L1.max=max;
  x.moduleTypes.T={ports:Object.fromEntries(vertices.map(v=>[v,{[v]:true}])),terminals:Object.fromEntries(vertices.map(v=>[v,{limits:{L1:clone(x.conductorTypes.Cu4.limits.L1)}}]))};x.nodes={X:{type:'T'}};
  x.conductors=Object.fromEntries(edges.map(([id,a,b])=>[id,{type:'Cu4',ends:[['X',a],['X',b]]}]));
  x.scenarios={M1:{profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:Object.fromEntries(vertices.map((v,i)=>[addressKey(['X',v]),values[i]])),voltages:{}}};return x
 };
 const edge=(r,id)=>r.checks[ref('external',id)].current;
 test('S2-18 E01',()=>{
  const x=graph(['a','b','c'],[['w','a','b']],[32000,-32000,0]);x.connections={E:{ends:[['X','a'],['X','c']]}};x.separate={S:clone(x.connections.E)};
  const r=run(x);assert.equal(edge(r,'w').value,32);assert.equal(edge(r,'w').verdict,'FAIL');assert.equal(r.checked,'FAIL');assert.equal(r.relations.E.verdict,'FAIL');assert.equal(r.separation.S,'PASS');
  x.moduleTypes.T.ports.spare={};x.connections.Empty={ends:[['X','spare'],['X','a']]};x.separate.Empty=clone(x.connections.Empty);
  const a=run(x);assert.deepEqual(edge(a,'w'),edge(r,'w'));assert.equal(a.checked,'FAIL');assert.equal(a.relations.E.verdict,'FAIL');assert.equal(a.separation.S,'PASS');assert.equal(a.relations.Empty.verdict,'UNKNOWN');assert.equal(a.separation.Empty,'UNKNOWN');assert.equal(a.portConnectivity[ref('X','spare')].verdict,'UNKNOWN');
  x.conductors.w.ends[1]=null;assert.equal(edge(run(x),'w').value,null);
 });
 test('S2-19 E02',()=>{
  const limit=9000000000000.0625,n=9000000000000063;
  for(const [ma,want] of [[n-1,'PASS'],[n,'FAIL']]){
   const x=graph(['a','b'],[['w','a','b']],[ma,-ma],limit),r=run(db.parseJson(key(x)));assert.equal(edge(r,'w').verdict,want);assert.equal(edge(r,'w').valueMa,String(ma));assert.equal(r.checks[ref('terminal','X','a')].current.verdict,want)
  }
  for(const [ma,want] of [[999,'PASS'],[1000,'PASS'],[1001,'FAIL']])assert.equal(edge(run(graph(['a','b'],[['w','a','b']],[ma,-ma],1)),'w').verdict,want);
  for(const [ma,max,want] of [[300,.3,'FAIL'],[100,.1,'PASS'],[0,0,'PASS'],[1,0,'FAIL']])assert.equal(edge(run(graph(['a','b'],[['w','a','b']],[ma,-ma],max)),'w').verdict,want);
  const x=graph(['a','b'],[['w','a','b']],[n,-n],limit);x.cableTypes={DC2:clone(F.cableTypes.DC2)};x.cableTypes.DC2.limits.I1.max=limit;x.cables={C:{type:'DC2',lengthM:null,assignments:{p:{ends:x.conductors.w.ends}}}};delete x.conductors.w;x.scenarios.M1.conditions={'/cable/C':{ambientC:30,installation:'tray',groupedCables:1}};
  const r=run(db.parseJson(key(x)));for(const k of ['core','cableCore']){const c=r.checks[ref(k,'C','p')].current;assert.equal(c.valueMa,String(n));assert.equal(c.verdict,'FAIL')}
 });
 const perms=a=>a.length===0?[[]]:a.flatMap((v,i)=>perms(a.filter((_,j)=>i!==j)).map(p=>[v,...p]));
 test('S2-20 E03',()=>{
  const N=Number.MAX_SAFE_INTEGER,vs=['a','b','c','d'],es=[['ab','a','b'],['bc','b','c'],['cd','c','d'],['da','d','a']],values=[N,1,-N,-1];
  const r=run(graph(vs,es,values));assert.deepEqual(r.balances,['PASS']);assert.equal(edge(r,'ab').value,null);
  for(const order of perms(vs))for(const orderEdges of [es,es.slice().reverse()])assert.deepEqual(run(graph(order,orderEdges,order.map(v=>values[vs.indexOf(v)]))),r);
  const b=graph(vs,[['ab','a','b'],['bc','b','c'],['cd','c','d']],[N,N,-N,-N],N),rr=run(b);assert.deepEqual(rr.balances,['PASS']);assert.equal(edge(rr,'bc').valueMa,'18014398509481982');assert.equal(edge(rr,'bc').verdict,'PASS');
  const cycle=graph(['a','b','c','d','e'],[...es,['de','d','e']],[N,1,-N,-32001,32000]);assert.equal(edge(run(cycle),'de').valueMa,'32000');assert.equal(edge(run(cycle),'de').verdict,'FAIL')
 });
 for(const invalid of [[blank()],{'':blank()},'',null,42])await reject([{op:'replace',path:'/projects',value:invalid}],/PROJECT_COLLECTION/);
 await reject([{op:'remove',path:'/projects'}],/PROJECT_COLLECTION/);
 test('S2-21 E04',()=>{assert.equal(Object.hasOwn(root().projects,'P1'),false);assert.deepEqual(root().projects.P2,F)});
 await commit([{op:'replace',path:'/projects',value:{}}]);
 test('S2-22 E04',()=>{assert.deepEqual(root().projects,{})});
 await commit([{op:'replace',path:'/projects',value:[]},{op:'replace',path:'/projects',value:{P2:F}}]);
 test('S2-23 E04',()=>{assert.deepEqual(root().projects,{P2:F});assert.deepEqual(root().settings,settings);assert.deepEqual(root().library,library)});
 test('S2-24 independent multigraph',()=>{
  const vs=['a','b','c','d','e'],es=[['ab','a','b'],['ab2','a','b'],['bc','b','c'],['ca','c','a'],['cd','c','d'],['de','d','e'],['ec','e','c']],picks=[[['a','b'],['e']],[['a'],['d','e']]];let cases=0;
  for(let mask=0;mask<128;mask++){
   const edges=es.filter((_,i)=>mask&(1<<i)),reachable=(start,excluded)=>{const seen=new Set([start]),todo=[start];for(const u of todo)for(const [id,a,b] of edges){if(id===excluded)continue;const v=a===u?b:b===u?a:null;if(v!==null&&!seen.has(v)){seen.add(v);todo.push(v)}}return seen};
   const values=vs.map(()=>0),seen=new Set();for(const v of vs)if(!seen.has(v)){const members=[...reachable(v)];members.forEach(k=>seen.add(k));if(members.length>1){values[vs.indexOf(members[0])]=32000;values[vs.indexOf(members.at(-1))]=-32000}}
   for(const [a,b] of picks){
    const x=graph(vs,edges,values);x.moduleTypes.T.ports.p=Object.fromEntries(a.map(k=>[k,true]));x.moduleTypes.T.ports.q=Object.fromEntries(b.map(k=>[k,true]));x.connections={E:{ends:[['X','p'],['X','q']]}};x.separate={S:clone(x.connections.E)};const r=run(x),u=[...new Set([...a,...b])],used=new Set();
    assert.equal(r.relations.E.verdict,u.every(v=>reachable(u[0]).has(v))?'PASS':'FAIL');assert.equal(r.separation.S,a.some(v=>b.some(w=>reachable(v).has(w)))?'FAIL':'PASS');
    function seq(path){const last=path.at(-1);if(path.length>1&&u.includes(last)){for(let i=1;i<path.length;i++)for(const [id,a,b] of edges)if((a===path[i-1]&&b===path[i])||(b===path[i-1]&&a===path[i]))used.add(id)}
     for(const v of vs)if(!path.includes(v)&&edges.some(([,a,b])=>(a===last&&b===v)||(b===last&&a===v)))seq([...path,v])}
    for(const v of u)seq([v]);assert.deepEqual(r.relations.E.wires.map(w=>w[1]),[...used].sort());
    for(const [id,a,b] of edges){const side=reachable(a,id),expected=side.has(b)?null:String(Math.abs([...side].reduce((n,v)=>n+values[vs.indexOf(v)],0)));assert.equal(edge(r,id).valueMa,expected);assert.deepEqual(r.reverse[ref('external',id)],used.has(id)?['E']:[])}
    cases++
   }
  }assert.equal(cases,256);console.log('S2 R2 additional multigraphs 256/256 PASS')
 });
 assert.equal(n,24);console.log('S2 final 24/24 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
