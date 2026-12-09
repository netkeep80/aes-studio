'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const gate=require('./studio5-gate.cjs'),{fixture}=require('./studio5-fixture.cjs');
(async()=>{
 const {electricalProjection}=await import('./studio5-entry.mjs'),p=fixture(),peer=fixture(),before=JSON.stringify(p);
 const root={entry:null,settings:{display:'synthetic'},library:{},projects:{P1:p,Peer:peer}},store=db.newStore(),g=await db.genesis(store,root,{publish:true});db.commit(store,g.stage);
 let head=g.head,calls=0;
 const api={getHead:async()=>head,read:async path=>db.readState(store,head,path),patch:async ops=>{calls++;const r=await db.preparePatch(store,head,ops);head=db.commit(store,r.stage);return {head}}};
 const view=await gate.readView(api),layout=electricalProjection(p);
 assert.equal(JSON.stringify(p),before);assert.deepEqual(layout,electricalProjection(p));
 const byPort=new Map(layout.modules.flatMap(m=>m.ports).map(x=>[JSON.stringify(x.address),x]));
 assert(byPort.has('["X","H","L","K","p"]'));assert(byPort.has('["Y","H","L","K","p"]'));
 assert.deepEqual(layout.edges.map(x=>[x.id,x.ends]),Object.keys(p.connections).sort().map(k=>[k,p.connections[k].ends]));
 for(let i=1;i<layout.modules.length;i++)assert(layout.modules[i-1].y+layout.modules[i-1].height<layout.modules[i].y);
 for(const e of layout.edges){const [a,b,c,d]=e.points;assert.equal(a[1],b[1]);assert.equal(b[0],c[0]);assert.equal(c[1],d[1]);assert(b[0]>440);assert.deepEqual(a,[byPort.get(JSON.stringify(e.ends[0])).x,byPort.get(JSON.stringify(e.ends[0])).y]);assert.deepEqual(d,[byPort.get(JSON.stringify(e.ends[1])).x,byPort.get(JSON.stringify(e.ends[1])).y])}
 console.log('S6C1-01 deterministic projection, nested port identity and orthogonal lanes PASS');
 const old=db.snapshot(store),ends=[['S','p'],['P','pIn']];
 await assert.rejects(gate.addConnection(api,view,'P1','E1',ends),/CONNECTION_ID_OCCUPIED/);
 await assert.rejects(gate.addConnection(api,view,'P1','Bad',[ends[0],['missing','p']]));
 await assert.rejects(gate.addConnection(api,view,'P1','Same',[ends[0],ends[0]]));
 assert.equal(calls,0);assert.deepEqual(db.snapshot(store),old);
 console.log('S6C1-02 duplicate key, missing and same port refusal PASS');
 const key='__proto__',result=await gate.addConnection(api,view,'P1',key,ends);
 const expected={...p,connections:Object.fromEntries([...Object.entries(p.connections),[key,{ends}]])};
 assert.equal(calls,1);assert.equal(result.head,head);assert.notEqual(head,g.head);
 assert.deepEqual(db.readState(store,head),{...root,projects:{...root.projects,P1:expected}});
 assert(Object.hasOwn(db.readState(store,head,'/projects/P1/connections'),key));
 await assert.rejects(gate.addConnection(api,view,'P1','Stale',ends),/STALE_PROJECT_VIEW/);assert.equal(calls,1);
 const historical=db.adoptStore(db.snapshot(store));assert.equal((await db.openDatabase(historical,g.head)).status,'complete');assert.deepEqual(db.readState(historical,g.head),root);
 console.log('S6C1-03 one guarded commit, own key, exact isolated diff and historical root PASS');
 console.log('S6-C1 native graph 3/3 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
