'use strict';
// Reproduction of unresolved S4 obligations; green means evidence, not acceptance.
const assert=require('node:assert/strict');
const db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {geometry}=require('./spatial-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./spatial-project.json');
const key=JSON.stringify,mut=fn=>{const p=clone(F);fn(p);return p},choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]),run=p=>geometry(p,'M2',choices);
const wire=key(['internal','X','H','L','W']),term=key(['X','H','L','K','n']),cx=key(['internalCable','X','H','C']),cy=key(['internalCable','Y','H','C']),core=key(['internalCableCore','X','H','C','p']);
let n=0;function test(id,fn){fn();n++;console.log(id+' REPRODUCED')}
(async()=>{
 const p=db.parseJson(key(F)),r=run(p);
 test('F01 internal separate wire mounting gap',()=>{
  const x=mut(x=>x.moduleTypes.Pin.mountAccess=[]),a=run(x);
  assert.ok(a.base.attachments[term].known.some(v=>key(v)===wire));
  assert.equal(a.base.attachments[term].count,'FAIL');
  assert.equal(a.base.base.internalCables[cx].cores.n.access,'FAIL');
  assert.equal(a.geometry.routes[wire].endpoints,'PASS');
  assert.ok(!Object.hasOwn(a.base.base,'internalWires'));
  assert.ok(!Object.hasOwn(a.base.base.external,wire));
  assert.deepEqual(a.base.base.network,r.base.base.network);
 });
 test('F02 owner terminal cable endpoint unsupported',()=>{
  const x=mut(x=>{x.moduleTypes.Harness.terminals.out={};x.moduleTypes.Harness.internalCables.C.assignments.p.ends[0]=['out']});
  assert.throws(()=>run(x),/OWNER_RELATIVE_END/);
  const control=clone(x);control.moduleTypes.Harness.internalCables.C.assignments.p.ends[0]=['L','K','p'];assert.doesNotThrow(()=>run(control));
 });
 test('F03 internal endpoint observations unsupported',()=>{
  const x=mut(x=>x.physical.observations[wire]={source:'SYN',present:true,ends:[['X','H','L','K','n'],['X','H','L','J','n']]});
  assert.throws(()=>run(x),/REFERENCE/);
  const y=mut(x=>x.physical.observations[key(['internalCore','X','H','C','p'])]={source:'SYN',present:false});
  assert.throws(()=>run(y),/REFERENCE/);
  assert.equal(r.base.base.external.W.observed,'PASS');
 });
 test('F04 local endpoint mismatch hidden by unrelated translation',()=>{
  const x=mut(x=>x.physical.internalRoutes.XW.pointsMm[0]=[11,11,10]),a=run(x);
  assert.equal(a.geometry.routes[wire].endpoints,'FAIL');
  delete x.physical.places.R.originUm;const b=run(x);
  assert.equal(b.geometry.routes[wire].endpoints,'UNKNOWN');
  assert.equal(b.geometry.routes[wire].bounds,'PASS');
  assert.equal(b.base.base.network.checks[core].current.verdict,'FAIL');
  assert.deepEqual(b.base,a.base);
 });
 test('F05 declared internal length bound to type',()=>{
  assert.equal(r.geometry.routes[cx].declaredLengthM,0.6);assert.equal(r.geometry.routes[cy].declaredLengthM,0.6);
  assert.notEqual(r.geometry.routes[cx].geometricLengthUm,r.geometry.routes[cy].geometricLengthUm);
  const x=mut(x=>x.moduleTypes.Harness.internalCables.C.lengthM=0.7),a=run(x);
  assert.equal(a.geometry.routes[cx].declaredLengthM,0.7);assert.equal(a.geometry.routes[cy].declaredLengthM,0.7);
  const y=mut(x=>x.physical.internalRoutes.XC.lengthM=0.8);assert.throws(()=>run(y),/SHAPE/);
 });
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P:p}}),incoming=db.parseJson(key(db.readState(s,h,'/projects/P'))),before=db.snapshot(s);const [d,b]=await make({entry:null,settings:{other:true},library:{},projects:{P:require('./connection-limits-project.json')}}),stage=await db.preparePatch(d,b,[{op:'add',path:'/projects/P2',value:incoming}],{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('F06 positive control whole project portability',()=>{assert.deepEqual(run(db.readState(reopened,head,'/projects/P2')),r);assert.deepEqual(db.snapshot(s),before);assert.deepEqual(db.readState(reopened,head,'/projects/P'),require('./connection-limits-project.json'));assert.equal(r.base.base.network.checks[core].current.verdict,'FAIL')});
 assert.equal(n,6);console.log('S4-FINAL R1 audit 5 findings + 1 positive control REPRODUCED; HOLD')
})().catch(e=>{console.error(e);process.exitCode=1});
