'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const gate=require('./studio5-gate.cjs'),{fixture}=require('./studio5-fixture.cjs');
const eq=assert.deepEqual,clone=x=>db.parseJson(JSON.stringify(x));
(async()=>{
 const p=fixture(),root={entry:null,settings:{different:true},library:{moduleTypes:{Pin:clone(p.moduleTypes.Pin)},sources:{SYN:clone(p.sources.SYN)}},projects:{P1:p}},store=db.newStore(),gen=await db.genesis(store,root,{publish:true});db.commit(store,gen.stage);
 let head=gen.head,calls=0,n=0;
 const api={getHead:async()=>head,read:async path=>db.readState(store,head,path),patch:async ops=>{calls++;const res=await db.preparePatch(store,head,ops);head=db.commit(store,res.stage);return {head}}};
 const view=()=>gate.readView(api),state=()=>db.readState(store,head),pass=id=>{n++;console.log(id+' PASS')};
 const v0=await view(),snap=db.snapshot(store);
 await assert.rejects(gate.createProject(api,v0,'P1','Перезапись'),/OCCUPIED/);
 await assert.rejects(gate.copyProject(api,v0,'P1','P1'),/OCCUPIED/);
 await assert.rejects(gate.createProject(api,v0,'','Пустой ключ'),/PROJECT_ID/);
 eq(calls,0);eq(db.snapshot(store),snap);pass('MPRC-01 collision refusal');
 const plan=gate.planAddition(v0,'P/2~x',gate.emptyProject('Пустой'));eq(plan[1].path,'/projects/P~12~0x');
 await gate.createProject(api,v0,'P/2~x','Пустой');eq(state().projects['P/2~x'],gate.emptyProject('Пустой'));eq(state().projects.P1,p);
 await assert.rejects(db.preparePatch(store,head,plan),/Test failed/);await assert.rejects(gate.createProject(api,v0,'Other','Устарело'),/STALE_PROJECT_VIEW/);eq(calls,1);pass('MPRC-02 empty and atomic absence guard');
 await gate.copyProject(api,await view(),'P1','__proto__');eq(state().projects['__proto__'],p);assert(Object.hasOwn(state().projects,'__proto__'));
 const v=await view(),q=clone(v.projects['__proto__']);q.cables.C0.lengthM=7;await gate.replaceProject(api,v,'__proto__',q);eq(state().projects.P1,p);eq(state().projects['__proto__'],q);pass('MPRC-03 copy and independent local definitions');
 const before=await view(),pre=db.snapshot(store),cancel=await db.preparePatch(store,head,gate.planRemoval(before,'P1'));db.cancel(cancel.stage);eq(db.snapshot(store),pre);eq(state().projects.P1,p);
 await gate.removeProject(api,before,'P1');assert(!Object.hasOwn(state().projects,'P1'));eq(state().projects['__proto__'],q);eq(state().library,root.library);eq(state().settings,root.settings);pass('MPRC-04 cancel and delete scoped');
 const past=db.adoptStore(db.snapshot(store));eq((await db.openDatabase(past,gen.head)).status,'complete');eq(db.readState(past,gen.head),root);
 await gate.removeProject(api,await view(),'P/2~x');await gate.removeProject(api,await view(),'__proto__');eq(state().projects,{});
 await gate.createProject(api,await view(),'P1','Новый');eq(state().projects.P1,gate.emptyProject('Новый'));eq(db.storeInfo(store).count,8);pass('MPRC-05 history and empty collection recovery');
 eq(n,5);console.log('MPR-C native project operations 5/5 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
