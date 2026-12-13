'use strict';
// M1 research only: exercise the exact AES/5 editor model and native /5 core.
// The added exports are test-only; no second application executor or format.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const native=require(path.resolve(process.argv[3],'src/core-node.cjs'));
const html=fs.readFileSync(process.argv[2],'utf8');
const src=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].at(-1)[1];
const boundary=src.indexOf("'use strict';\nconst glyphs=");assert(boundary>0);
const before='return {VERSION, newStore, genesis, commit, snapshot, adoptStore, openDatabase, readState, parseJson};';
const after=before.replace('parseJson','parseJson, preparePatch, cancel, revision, storeInfo, escapePtr');
const prefix=src.slice(0,boundary);assert.equal(prefix.split(before).length,2);
const {AESDB,makeDemo,checkModel}=new Function(prefix.replace(before,after)+'\nreturn {AESDB,makeDemo,checkModel};')();
const timestamp='2026-01-01T00:00:00.000Z',opts={timestamp,publish:true};
const key='P/2~x',peer='__proto__',p=makeDemo(),q=makeDemo();
q.title='Независимый проект';q.cables.c16.length=17;
checkModel(p);checkModel(q);
const root={entry:null,settings:{units:'mm'},library:{sample:{name:'Synthetic'}},projects:Object.fromEntries([[key,p],[peer,q]])};
const next=structuredClone(p);next.nodes.q1.name='Изменённый аппарат';checkModel(next);
async function exercise(db){
 const s=db.newStore(),g=await db.genesis(s,root,opts);db.commit(s,g.stage);
 const at='/projects/'+db.escapePtr(key);assert.equal(at,'/projects/P~12~0x');
 assert.deepEqual(db.readState(s,g.head),root);
 const initial=db.snapshot(s),rev=db.revision(s);
 const ops=[{op:'test',path:at,value:p},{op:'replace',path:at,value:next}];
 const cancelled=await db.preparePatch(s,g.head,ops,opts);db.cancel(cancelled.stage);
 assert.deepEqual(db.snapshot(s),initial);assert.equal(db.revision(s),rev);
 await assert.rejects(db.preparePatch(s,g.head,[...ops,{op:'test',path:'/settings/units',value:'wrong'}],opts));
 assert.deepEqual(db.snapshot(s),initial);assert.equal(db.revision(s),rev);
 const invalid=structuredClone(next);invalid.nodes.q1.extra=[];
 assert.throws(()=>checkModel(invalid));assert.deepEqual(db.snapshot(s),initial);
 const stage=await db.preparePatch(s,g.head,ops,opts);assert.equal(stage.occupied,false);
 const h=db.commit(s,stage.stage);assert.notEqual(h,g.head);assert.equal(db.revision(s),rev+1);
 assert.equal(db.storeInfo(s).count,2);assert.equal(db.snapshot(s).head,h);
 const expected=structuredClone(root);expected.projects[key]=next;
 assert.deepEqual(db.readState(s,h),expected);
 assert.deepEqual(db.readState(s,h,'/projects/__proto__'),q);
 const saved=db.snapshot(s);
 await assert.rejects(db.preparePatch(s,g.head,ops,opts));
 assert.deepEqual(db.snapshot(s),saved);assert.equal(db.revision(s),rev+1);
 const reopened=db.adoptStore(saved);assert.equal((await db.openDatabase(reopened,g.head)).status,'complete');
 assert.deepEqual(db.readState(reopened,g.head),root);
 assert.equal((await db.openDatabase(reopened,h)).status,'complete');
 assert.deepEqual(db.readState(reopened,h),expected);
 return {saved,head:h,genesis:g.head};
}
(async()=>{
 const a=await exercise(AESDB),b=await exercise(native);
 assert.deepEqual(a,b);
 console.log('M1 AES/5 native data witness PASS: actual demo twice, escaped project keys, equal embedded/native histories, one commit, unchanged peer/library/settings, cancelled/invalid/stale refused, historical replay');
})().catch(e=>{console.error(e);process.exitCode=1});
