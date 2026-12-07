'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
(async()=>{
 const {readProjects,renameOperations,renameProject}=await import('./studio5-entry.mjs');
 const projects=Object.fromEntries([['P/2~x',{format:'AES/research-s5-c1b',name:'Одинаковое',nodes:{X:1}}],['__proto__',{format:'AES/research-s5-c1b',name:'Одинаковое',nodes:{X:2}}]]);
 const root={entry:null,settings:{},library:{},projects},store=db.newStore(),g=await db.genesis(store,root,{publish:true});db.commit(store,g.stage);
 let head=g.head,calls=0;
 const api={getHead:async()=>head,read:async pointer=>db.readState(store,head,pointer),patch:async ops=>{calls++;const r=await db.preparePatch(store,head,ops);head=db.commit(store,r.stage);return {head}}};
 const view=await readProjects(api),old=db.snapshot(store);
 assert.equal(renameOperations(view,'P/2~x','Изменено')[1].path,'/projects/P~12~0x/name');assert.equal(renameOperations(view,'__proto__','Другое')[1].path,'/projects/__proto__/name');
 assert.deepEqual(await renameProject(api,view,'P/2~x','Одинаковое'),{head:g.head});assert.equal(calls,0);
 const result=await renameProject(api,view,'P/2~x','Изменено');assert.equal(result.head,head);assert.equal(calls,1);assert.notEqual(head,g.head);
 const now=db.readState(store,head),expected=db.patch(root,renameOperations(view,'P/2~x','Изменено'));assert.deepEqual(now,expected);
 assert.deepEqual(now.projects['__proto__'],projects['__proto__']);assert.equal(Object.hasOwn(now.projects,'__proto__'),true);
 await assert.rejects(renameProject(api,view,'P/2~x','Устарело'),/Ревизия изменилась/);assert.equal(calls,1);
 const saved=db.snapshot(store);await assert.rejects(db.preparePatch(store,head,renameOperations(view,'P/2~x','Устарело')));assert.deepEqual(db.snapshot(store),saved);
 const historical=db.adoptStore(saved);assert.equal((await db.openDatabase(historical,g.head)).status,'complete');assert.deepEqual(db.readState(historical,g.head),root);
 assert.notDeepEqual(old,saved);assert.equal(db.storeInfo(store).count,2);
 await assert.rejects(readProjects({getHead:async()=>head,read:async()=>({P:{format:'AES/2',name:'старый'}})}),/Неподдерживаемый/);
 console.log('S6-A native guarded rename and historical identity PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
