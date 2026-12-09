'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const gate=require('./studio5-gate.cjs'),{fixture}=require('./studio5-fixture.cjs');
const {validatedGeometry,assessProject}=require('../research/multiproject/physical-rating-witness.cjs');
const eq=assert.deepEqual,clone=x=>db.parseJson(JSON.stringify(x));
(async()=>{
 const p=fixture(),original=clone(p),subjects=gate.physicalMarkings(p),key=JSON.stringify;
 const external=['external','W'],core=['core','C0','p'],internal=['internal','X','H','L','W'],free=['internalCore','X','H','C','s'],peer=['internal','Y','H','L','W'];
 for(const a of [external,core,internal,free,peer])assert(subjects.some(x=>key(x.address)===key(a)&&x.marking===null),key(a));
 assert.equal(subjects.find(x=>key(x.address)===key(free)).assignment,'FREE');
 for(const a of [['external','WP0'],['cable','C0'],['internalCable','X','H','C'],['external','missing']])assert.throws(()=>gate.markingCandidate(p,a,{role:'PE',color:'pe'}),/MARKING_TARGET/);
 const marked=gate.markingCandidate(p,external,{role:'PE',color:gate.automaticMarking('PE')}),expected=clone(p);
 expected.physical.markings={[gate.addressKey(external)]:{role:'PE',color:'pe'}};eq(marked,expected);
 let next=marked;for(const [a,v] of [[core,{role:'plus',color:'red'}],[internal,{role:'N',color:'blue'}],[free,{role:null,color:'white'}]]){next=gate.markingCandidate(next,a,v);expected.physical.markings[gate.addressKey(a)]=v}
 eq(next,expected);eq(p,original);assert.equal(gate.physicalMarkings(next).find(x=>key(x.address)===key(peer)).marking,null);
 console.log('S6C4F-01 physical addresses, independent occurrence, free core, exact document PASS');
 for(const [role,color] of Object.entries(gate.markingRoles))assert.equal(gate.automaticMarking(role),color);
 assert.throws(()=>gate.automaticMarking(null),/MARKING_ROLE_UNKNOWN/);
 for(const v of [{role:'PE',color:'red'},{role:'N',color:'black'},{role:null,color:'pe'},{role:'unknown',color:'red'},{role:'plus',color:'#ffffff'},{role:'PE',color:'pe',extra:true}])assert.throws(()=>gate.markingCandidate(p,external,v));
 for(const bag of [{},{'[ "external", "W" ]':{role:null,color:'red'}},{[gate.addressKey(['external','WP0'])]:{role:null,color:'red'}}]){const bad=clone(p);bad.physical.markings=bag;assert.throws(()=>gate.admitProject(bad))}
 const removed=gate.markingCandidate(marked,external,null);eq(removed,p);eq(gate.markingCandidate(p,external,null),p);eq(gate.markingCandidate(marked,external,{role:'PE',color:'pe'}),marked);
 eq(validatedGeometry(gate.engineeringProject(next)),validatedGeometry(gate.engineeringProject(p)));
 // Actual calculation report, not merely a comparison of stripped input.
 const scenario=Object.keys(p.scenarios)[0];eq(assessProject(gate.engineeringProject(next),scenario),assessProject(gate.engineeringProject(p),scenario));
 const exported=gate.encodeProject('P1',next);assert.equal(JSON.stringify(JSON.parse(exported).projects.P1),JSON.stringify(next));
 console.log('S6C4F-02 roles, refusals, removal, unchanged geometry/calculation and full export PASS');
 const root={entry:null,settings:{display:'synthetic'},library:{},projects:{P1:p,Peer:clone(p)}},store=db.newStore(),gen=await db.genesis(store,root,{publish:true});db.commit(store,gen.stage);
 let head=gen.head,calls=0,cancel=true;
 const api={getHead:async()=>head,read:async path=>db.readState(store,head,path),patch:async ops=>{calls++;const r=await db.preparePatch(store,head,ops);if(cancel)throw Error('CANCEL');head=db.commit(store,r.stage);return {head}}};
 const view=await gate.readView(api),snapshot=db.snapshot(store),v={role:'PE',color:'pe'};
 await assert.rejects(gate.changeMarking(api,view,'P1',external,v),/CANCEL/);
 eq(head,gen.head);eq(db.snapshot(store),snapshot);cancel=false;
 await gate.changeMarking(api,view,'P1',external,v);
 await assert.rejects(gate.changeMarking(api,view,'P1',core,{role:'plus',color:'red'}),/STALE_PROJECT_VIEW/);
 const current=await gate.readView(api),after=clone(root);after.projects.P1=marked;
 eq(db.readState(store,head),after);eq(await gate.changeMarking(api,current,'P1',external,v),{head});eq(calls,2);
 const reopened=db.adoptStore(db.snapshot(store));eq((await db.openDatabase(reopened,gen.head)).status,'complete');eq(db.readState(reopened,gen.head),root);
 eq((await db.openDatabase(reopened,head)).status,'complete');eq(db.readState(reopened,head),after);
 console.log('S6C4F-03 real transaction, cancel, stale, no-op, isolation and history PASS');
 console.log('S6-C4f native marking 3/3 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
