'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const gate=require('./studio5-gate.cjs'),{fixture}=require('./studio5-fixture.cjs');
const eq=assert.deepEqual,clone=x=>db.parseJson(JSON.stringify(x));
(async()=>{
 const p=fixture();
 for(const [id,origin] of [['T1',[200000,150000,20000]],['T2',[300000,150000,20000]],['O',[240000,140000,10000]]]){
  p.nodes[id]={type:'Pin'};p.physical.placements[gate.addressKey([id])]={place:'DB',originUm:origin}
 }
 p.conductors.WRoute={type:'Cu4',ends:[['T1','p'],['T2','p']],lengthM:0.5};
 p.connections.Trace={ends:[['T1','p'],['T2','p']]};
 const original=clone(p),direct=[[200,150,20],[300,150,20]];
 assert.throws(()=>gate.wireRouteCandidate(p,'DB','WRoute',direct),/ROUTE_OBSTACLE/);
 const auto=gate.autoWireRoute(p,'DB','WRoute');eq(auto,gate.autoWireRoute(p,'DB','WRoute'));eq(p,original);
 eq(auto[0],direct[0]);eq(auto.at(-1),direct[1]);
 const a=gate.wireRouteCandidate(p,'DB','WRoute',auto),expected=clone(p);
 expected.physical.conductorRoutes={...(expected.physical.conductorRoutes??{}),WRoute:{frame:'DB',pointsMm:auto}};eq(a,expected);
 const d=gate.physicalBoards(a).find(b=>b.id==='DB').routes.find(x=>x.id==='WRoute');
 eq([d.bounds,d.endpoints,d.geometricLengthUm,d.declaredLengthM,d.obstacles],['PASS','PASS','120000',0.5,'UNKNOWN']);
 console.log('S6C4EB-01 barrier detour 120 mm, deterministic route, UNKNOWN and exact document PASS');
 const shape={boxes:[{lo:[240000n,140000n,10000n],hi:[260000n,160000n,30000n]}],unknown:0};
 const geom={nodes:{O:{parent:['place','DB'],originUm:['240000','140000','10000'],sizeUm:['20000','20000','20000']}}};
 eq(gate.wireObstacleVerdict(geom,'DB',direct),'FAIL');
 const detour=[[200,150,20],[200,140,20],[300,140,20],[300,150,20]];
 eq(gate.wireObstacleVerdict(geom,'DB',detour),'PASS');
 eq(gate.wireObstacleVerdict(geom,'DB',[[200,150,30],[300,150,30]]),'PASS');
 geom.nodes.U={parent:['place','DB'],originUm:null,sizeUm:null};
 eq(gate.wireObstacleVerdict(geom,'DB',direct),'FAIL');eq(gate.wireObstacleVerdict(geom,'DB',detour),'UNKNOWN');
 const wall={boxes:[{lo:[4n*1000n,-1000n,-1000n],hi:[6n*1000n,11000n,11000n]}],unknown:0};
 assert.throws(()=>gate.searchWirePath([[0,5,5],[10,5,5]],['10000','10000','10000'],wall),/ROUTE_NO_PATH/);
 assert.throws(()=>gate.searchWirePath([[250,150,20],[300,150,20]],['400000','300000','200000'],shape),/ROUTE_NO_PATH/);
 assert.throws(()=>gate.searchWirePath(direct,['400000','300000','200000'],shape,1),/ROUTE_SEARCH_LIMIT/);
 console.log('S6C4EB-02 exact interior, face contact, depth, FAIL dominance, no path and limit PASS');
 const manual=[[200,150,20],[200,130,20],[300,130,20],[300,150,20]];
 eq(gate.wireSegments(manual),[{index:1,axis:0,shift:1}]);
 const shifted=gate.slideWireSegment(manual,1,-10);
 eq(shifted,[[200,150,20],[200,120,20],[300,120,20],[300,150,20]]);
 const vertical=[[200,150,20],[230,150,20],[230,200,20],[300,200,20]];
 eq(gate.slideWireSegment(vertical,1,5),[[200,150,20],[235,150,20],[235,200,20],[300,200,20]]);
 for(const [index,delta] of [[0,1],[1,20],[1,-131],[1,0.5]])assert.throws(()=>gate.slideWireSegment(manual,index,delta));
 const blocked=gate.slideWireSegment(manual,1,15);assert.throws(()=>gate.wireRouteCandidate(p,'DB','WRoute',blocked),/ROUTE_OBSTACLE/);
 const b=gate.wireRouteCandidate(a,'DB','WRoute',shifted);expected.physical.conductorRoutes.WRoute.pointsMm=shifted;eq(b,expected);eq(p,original);
 console.log('S6C4EB-03 horizontal and vertical segment shift, endpoint/Z invariants, refusals and exact document PASS');
 const root={entry:null,settings:{display:'synthetic'},library:{},projects:{P1:p,Peer:clone(p)}},store=db.newStore(),gen=await db.genesis(store,root,{publish:true});db.commit(store,gen.stage);
 let head=gen.head,calls=0,cancel=true;
 const api={getHead:async()=>head,read:async path=>db.readState(store,head,path),patch:async ops=>{calls++;const r=await db.preparePatch(store,head,ops);if(cancel)throw Error('CANCEL');head=db.commit(store,r.stage);return {head}}};
 const view=await gate.readView(api),snapshot=db.snapshot(store);
 await assert.rejects(gate.changeWireRoute(api,view,'P1','DB','WRoute',auto),/CANCEL/);
 eq(head,gen.head);eq(db.snapshot(store),snapshot);cancel=false;
 await gate.changeWireRoute(api,view,'P1','DB','WRoute',auto);
 await assert.rejects(gate.changeWireRoute(api,view,'P1','DB','WRoute',shifted),/STALE_PROJECT_VIEW/);
 await gate.changeWireRoute(api,await gate.readView(api),'P1','DB','WRoute',shifted);
 const current=await gate.readView(api),after=clone(root);after.projects.P1=b;
 eq(db.readState(store,head),after);eq(await gate.changeWireRoute(api,current,'P1','DB','WRoute',shifted),{head});eq(calls,3);
 const reopened=db.adoptStore(db.snapshot(store));eq((await db.openDatabase(reopened,gen.head)).status,'complete');eq(db.readState(reopened,gen.head),root);
 eq((await db.openDatabase(reopened,head)).status,'complete');eq(db.readState(reopened,head),after);
 console.log('S6C4EB-04 real transaction, cancel, stale, no-op, isolation and history PASS');
 console.log('S6-C4e-B native obstacle/segment 4/4 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
