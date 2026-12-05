'use strict';
// Исследовательский свидетель платформы, не реализация AES Studio.
const assert = require('node:assert/strict');
const db = require(require('node:path').resolve(process.argv[2], 'src/core-node.cjs'));
const timestamp = '2026-01-01T00:00:00.000Z';
const make = async root => {
  const store = db.newStore();
  const g = await db.genesis(store, root, {publish:true});
  db.commit(store, g.stage);
  return [store,g.head];
};
async function patch(s,h,ops) {
  const p = await db.preparePatch(s,h,ops,{timestamp});
  assert.equal(p.occupied,false);
  return db.commit(s,p.stage);
}
(async()=>{
  const P1={name:'A',nodes:{K1:{label:'K'}}};
  const P2={name:'B',nodes:{K1:{label:'other'}}};
  const initial={entry:null,settings:{units:'mm'},library:{T1:{rating:10}},projects:{P1,P2}};
  const [s,g]=await make(initial);
  assert.deepEqual(db.readState(s,g),initial);
  let h=await patch(s,g,[{op:'replace',path:'/projects/P1/name',value:'A2'}]);
  assert.deepEqual(db.readState(s,h,'/projects/P2'),P2);
  assert.deepEqual(db.readState(s,h,'/settings'),initial.settings);
  assert.deepEqual(db.readState(s,h,'/library'),initial.library);
  console.log('MPR-P01 PASS: shared root and isolated edit');
  h=await patch(s,h,[{op:'copy',from:'/projects/P1',path:'/projects/P3'}]);
  h=await patch(s,h,[{op:'replace',path:'/projects/P3/nodes/K1/label',value:'copy'}]);
  assert.equal(db.readState(s,h,'/projects/P1/nodes/K1/label'),'K');
  assert.equal(db.readState(s,h,'/projects/P3/nodes/K1/label'),'copy');
  console.log('MPR-P02 PASS: independent copy');
  const before=db.snapshot(s),rev=db.revision(s),state=db.readState(s,h),info=db.proofInfo(s,h);
  await assert.rejects(db.preparePatch(s,h,[
    {op:'add',path:'/library/T2',value:{rating:20}},
    {op:'add',path:'/projects/P4',value:P1},
    {op:'test',path:'/projects/P2/name',value:'wrong'}
  ],{timestamp}));
  assert.deepEqual(db.snapshot(s),before);
  assert.equal(db.revision(s),rev);
  assert.deepEqual(db.readState(s,h),state);
  assert.deepEqual(db.proofInfo(s,h),info);
  console.log('MPR-P03 PASS: failed cross-document patch unchanged');
  const staged=await db.preparePatch(s,h,[{op:'add',path:'/projects/P4',value:P1}],{timestamp});
  db.cancel(staged.stage);
  assert.deepEqual(db.snapshot(s),before);
  assert.equal(db.revision(s),rev);
  console.log('MPR-P04 PASS: cancelled stage unchanged');
  h=await patch(s,h,[{op:'add',path:'/library/T2',value:{rating:20}},{op:'add',path:'/projects/P4',value:{...P1,type:'T2'}}]);
  assert.equal(db.readState(s,h,'/projects/P4/type'),'T2');
  assert.equal(db.readState(s,h,'/library/T2/rating'),20);
  assert.deepEqual(db.readState(s,h,'/projects/P2'),P2);
  console.log('MPR-P05 PASS: atomic cross-document addition');
  const preDelete=h;
  h=await patch(s,h,[{op:'remove',path:'/projects/P1'}]);
  assert.equal(Object.hasOwn(db.readState(s,h,'/projects'),'P1'),false);
  const reopened=db.adoptStore(db.snapshot(s));
  assert.equal((await db.openDatabase(reopened,preDelete)).status,'complete');
  assert.equal(db.readState(reopened,preDelete,'/projects/P1/name'),'A2');
  assert.deepEqual(db.readState(reopened,preDelete,'/projects/P2'),P2);
  assert.equal((await db.openDatabase(reopened,h)).status,'complete');
  assert.deepEqual(db.readState(reopened,h),db.readState(s,h));
  console.log('MPR-P06 PASS: historical full-root replay and current deletion');
  const [target,t0]=await make({entry:null,settings:{units:'m'},library:{},projects:{P1:P2}});
  const model=JSON.parse(JSON.stringify(db.readState(s,h,'/projects/P4')));
  const dep=JSON.parse(JSON.stringify(db.readState(s,h,'/library/T2')));
  const t1=await patch(target,t0,[{op:'test',path:'/projects',value:{P1:P2}},{op:'test',path:'/library',value:{}},{op:'add',path:'/library/T2',value:dep},{op:'add',path:'/projects/P9',value:model}]);
  assert.deepEqual(db.readState(target,t1,'/projects/P9'),model);
  assert.deepEqual(db.readState(target,t1,'/library/T2'),dep);
  assert.deepEqual(db.readState(target,t1,'/projects/P1'),P2);
  assert.equal(db.readState(target,t1,'/settings/units'),'m');
  console.log('MPR-P07 PASS: two stores, selected JSON values and scoped insertion; not product export/import');
  const targetBefore=db.snapshot(target), targetRev=db.revision(target);
  await assert.rejects(db.preparePatch(target,t1,[
    {op:'test',path:'/library',value:{}},
    {op:'add',path:'/library/T2',value:{rating:99}},
    {op:'add',path:'/projects/P10',value:model}
  ],{timestamp}));
  assert.deepEqual(db.snapshot(target),targetBefore);
  assert.equal(db.revision(target),targetRev);
  assert.deepEqual(db.readState(target,t1,'/library/T2'),dep);
  console.log('MPR-P09 PASS: stale library precondition rejects without changes');
  // RFC6902 add to an existing object member overwrites: negative control, not a feature.
  const t2=await patch(target,t1,[{op:'add',path:'/projects/P1',value:model}]);
  assert.deepEqual(db.readState(target,t2,'/projects/P1'),model);
  console.log('MPR-P08 PASS: counterexample — unguarded add overwrites occupied key');
})().catch(e=>{console.error(e);process.exitCode=1;});
