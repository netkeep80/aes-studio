'use strict';
// Research witness only. The sandbox has no access to these trusted host APIs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const db=require(path.resolve(process.argv[2],'src/core-node.cjs'));
const raw=fs.readFileSync(process.argv[3],'utf8').match(/<script id="db-store" type="application\/json">([\s\S]*?)<\/script>/)[1];
const store=db.parseStore(raw),origin=db.snapshot(store).head;
const read=async head=>{assert.equal((await db.openDatabase(store,head)).status,'complete');return db.readState(store,head);};
const events=async head=>{
  const h=await db.historyOpen(store,head);assert(h.history);
  try{const items=[];for(let offset=0;offset!==null;){const p=db.historyPage(h.history,offset);items.push(...p.items);offset=p.next;}return items;}
  finally{db.endHistory(h.history);}
};
const patch=async (head,ops)=>{
  const prepared=await db.preparePatch(store,head,ops,{preview:true});
  assert.equal(db.previewInfo(prepared.stage).occupied,false);
  return db.commit(store,prepared.stage);
};
(async()=>{
  const root=await read(origin),key='/projects/P~12~0x/title',old=root.projects['P/2~x'].title,newTitle='History witness';
  const after=await patch(origin,[{op:'test',path:key,value:old},{op:'replace',path:key,value:newTitle}]);
  const afterRoot=await read(after),hist=await events(after);
  assert.deepEqual(hist.map(e=>e.head),[origin,after]);
  // Opening a predecessor is only navigation; writing there risks destroying the successor.
  const snapshot=db.snapshot(store);
  assert.deepEqual(await read(hist[0].head),root);
  const unsafe=await db.preparePatch(store,origin,[{op:'replace',path:key,value:'Never overwrite'}],{preview:true});
  assert.equal(db.previewInfo(unsafe.stage).occupied,true);
  assert.throws(()=>db.commit(store,unsafe.stage),e=>e.code==='SUCCESSOR_OCCUPIED');
  db.cancel(unsafe.stage);
  assert.deepEqual(db.snapshot(store),snapshot);
  // Study of a non-destructive inverse at the actual tip, using only
  // values reconstructed by native history. No application journal or RPC.
  await read(after);
  const undo=await patch(after,[{op:'test',path:key,value:afterRoot.projects['P/2~x'].title},{op:'replace',path:key,value:root.projects['P/2~x'].title}]);
  assert.deepEqual(await read(undo),root);
  const redo=await patch(undo,[{op:'test',path:key,value:root.projects['P/2~x'].title},{op:'replace',path:key,value:afterRoot.projects['P/2~x'].title}]);
  assert.deepEqual(await read(redo),afterRoot);
  assert.deepEqual((await events(redo)).map(e=>e.head),[origin,after,undo,redo]);
  const final=db.snapshot(store);
  for(const [id,value] of Object.entries(snapshot.records))assert.equal(final.records[id],value);
  assert.equal(db.storeInfo(store).count,4);
  assert.equal((await read(origin)).projects['P/2~x'].title,old);
  assert.equal((await read(after)).projects['P/2~x'].title,newTitle);
  console.log('M2 history research PASS: navigation read-only; occupied successor rejected; compensating undo/redo append at tip and retain all four native events');
})().catch(err=>{console.error(err);process.exitCode=1;});
