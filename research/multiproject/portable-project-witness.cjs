'use strict';
// Ограниченный свидетель выбора структуры; не продуктовый импорт/валидатор.
const assert=require('node:assert/strict');
const db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const timestamp='2026-01-01T00:00:00.000Z';
const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head];};
async function patch(s,h,ops){const p=await db.preparePatch(s,h,ops,{timestamp});assert.equal(p.occupied,false);return db.commit(s,p.stage);}
const clone=x=>JSON.parse(JSON.stringify(x));
const size=x=>Buffer.byteLength(JSON.stringify(x),'utf8');
// Только замыкание ссылок parts[].type исследованного профиля R4; не общий resolver.
function include(catalog,id,into={}){
 if(Object.hasOwn(into,id))return into;
 assert.ok(Object.hasOwn(catalog,id));
 const t=clone(catalog[id]);
 Object.defineProperty(into,id,{value:t,enumerable:true,writable:true,configurable:true});
 for(const child of Object.values(t.parts||{}))include(catalog,child.type,into);
 return into;
}
(async()=>{
 const common={Parent:{parts:{X:{type:'Leaf'}}},Leaf:{ratingA:10},Unused:{ratingA:99}};
 const other={Parent:{parts:{X:{type:'Leaf'}}},Leaf:{ratingA:20},Unused:{ratingA:88}};
 const local=include(common,'Parent');
 const expected={Parent:{parts:{X:{type:'Leaf'}}},Leaf:{ratingA:10}};
 assert.deepEqual(local,expected);
 const project={format:'AES/research-s2a',name:'A',parameters:{lengthUnit:'m'},moduleTypes:local,nodes:{K1:{type:'Parent'},K2:{type:'Parent'}},conductors:{W1:{length:null}},metadata:{note:'Пример'}};
 const p2={...clone(project),name:'B',moduleTypes:include(other,'Parent')};
 assert.equal(project.nodes.K1.type,project.nodes.K2.type);
 assert.equal(Object.keys(local).length,2);
 console.log('B1-01 PASS: explicit transitive closure, one definition per project');
 const [s,g]=await make({entry:null,settings:{displayUnit:'mm'},library:common,projects:{P1:project,P2:p2}});
 const h=await patch(s,g,[{op:'replace',path:'/library/Leaf/ratingA',value:50}]);
 assert.equal(db.readState(s,h,'/projects/P1/moduleTypes/Leaf/ratingA'),10);
 assert.equal(db.readState(s,h,'/projects/P2/moduleTypes/Leaf/ratingA'),20);
 console.log('B1-02 PASS: independent local definitions despite shared keys');
 const before=db.snapshot(s),rev=db.revision(s);
 const json=JSON.stringify({projects:{P1:db.readState(s,h,'/projects/P1')}});
 const payload=JSON.parse(json);
 assert.deepEqual(payload,{projects:{P1:project}});
 assert.deepEqual(db.snapshot(s),before);assert.equal(db.revision(s),rev);
 console.log('B1-03 PASS: selected JSON only, source unchanged');
 const targetRoot={entry:null,settings:{displayUnit:'cm'},library:other,projects:{P1:p2}};
 const [t,t0]=await make(targetRoot);
 const t1=await patch(t,t0,[{op:'test',path:'/projects',value:targetRoot.projects},{op:'add',path:'/projects/P3',value:payload.projects.P1}]);
 assert.deepEqual(db.readState(t,t1),{...targetRoot,projects:{P1:p2,P3:project}});
 assert.deepEqual(db.readState(t,t1,'/projects/P3'),project);
 console.log('B1-04 PASS: transfer with occupied project and conflicting library IDs, no remap inside project');
 const prior=db.snapshot(t),tr=db.revision(t),st=db.readState(t,t1);
 await assert.rejects(db.preparePatch(t,t1,[{op:'test',path:'/projects',value:targetRoot.projects},{op:'add',path:'/projects/P3',value:p2}],{timestamp}));
 assert.deepEqual(db.snapshot(t),prior);assert.equal(db.revision(t),tr);assert.deepEqual(db.readState(t,t1),st);
 console.log('B1-05 PASS: stale insertion precondition rejected');
 let t2=await patch(t,t1,[{op:'copy',from:'/projects/P3',path:'/projects/P4'}]);
 t2=await patch(t,t2,[{op:'replace',path:'/projects/P4/moduleTypes/Leaf/ratingA',value:30}]);
 assert.deepEqual(db.readState(t,t2,'/projects/P3'),project);
 t2=await patch(t,t2,[{op:'remove',path:'/projects/P4'}]);
 assert.deepEqual(db.readState(t,t2),st);
 console.log('B1-06 PASS: copy edit and removal do not mutate source or catalog');
 const reopen=db.adoptStore(db.snapshot(t));
 assert.equal((await db.openDatabase(reopen,t0)).status,'complete');assert.deepEqual(db.readState(reopen,t0),targetRoot);
 assert.equal((await db.openDatabase(reopen,t2)).status,'complete');assert.deepEqual(db.readState(reopen,t2),st);
 console.log('B1-07 PASS: historical and current states via native replay');
 // Compare raw logical JSON, holding the catalog, settings, and all project fields equal except local definitions.
 const measure=n=>{
  const projects=Object.fromEntries(Array.from({length:n},(_,i)=>['P'+i,project]));
  const external=Object.fromEntries(Object.entries(projects).map(([k,p])=>{const {moduleTypes,...rest}=p;return [k,rest];}));
  const root={entry:null,settings:{},library:common};
  const A=size({...root,projects:external}),B=size({...root,projects});
  assert.ok(B>A);return {n,A,B,delta:B-A};
 };
 console.log('B1-08 PASS: logical JSON bytes '+JSON.stringify([measure(1),measure(2)]));
})().catch(e=>{console.error(e);process.exitCode=1;});
