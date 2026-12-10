'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const gate=require('./studio5-gate.cjs'),{fixture}=require('./studio5-fixture.cjs');
const eq=assert.deepEqual,clone=x=>db.parseJson(JSON.stringify(x));
function setup(){
 const p=fixture(),ph=p.physical;
 ph.places.DB2={kind:'board',parent:'R',originUm:[800000,100000,1000000],sizeUm:[400000,300000,200000]};
 ph.places.R2={kind:'room',parent:'B',originUm:[6000000,500000,0],sizeUm:[3000000,3000000,3000000]};
 ph.places.DB3={kind:'board',parent:'R2',originUm:[100000,100000,1000000],sizeUm:[400000,300000,200000]};
 for(const [id,place,originUm] of [['T1','DB',[100000,50000,20000]],['T2','DB2',[100000,50000,20000]],['T3','DB3',[100000,50000,20000]],['O','R',[500000,140000,1010000]]]){
  p.nodes[id]={type:'Pin'};ph.placements[gate.addressKey([id])]={place,originUm}
 }
 for(const [id,ends] of [['WR',[['T1','p'],['T2','p']]],['WB',[['T1','n'],['T3','p']]]]){
  p.conductors[id]={type:'Cu4',ends,lengthM:12};p.connections[id]={ends:clone(ends)}
 }
 return p
}
(async()=>{
 const p=setup(),original=clone(p),direct=[[200,150,1020],[900,150,1020]],room=gate.physicalView(p).commonPlaces.find(x=>x.id==='R');
 assert(room.wireChoices.some(x=>x.id==='WR'));assert(!room.wireChoices.some(x=>x.id==='WB'||x.id==='WP1'));
 assert(room.places.some(x=>x.address[1]==='DB2'));
 assert.throws(()=>gate.commonRouteCandidate(p,'R','WR','wire',direct),/ROUTE_OBSTACLE/);
 const auto=gate.autoCommonRoute(p,'R','WR','wire',null);eq(auto,gate.autoCommonRoute(p,'R','WR','wire',null));eq(auto[0],direct[0]);eq(auto.at(-1),direct[1]);eq(p,original);
 const a=gate.commonRouteCandidate(p,'R','WR','wire',auto),expected=clone(p);
 expected.physical.conductorRoutes={...(expected.physical.conductorRoutes??{}),WR:{frame:'R',pointsMm:auto}};eq(a,expected);
 const d=gate.physicalView(a).commonPlaces.find(x=>x.id==='R').routes.find(x=>x.id==='WR');
 eq([d.bounds,d.endpoints,d.geometricLengthUm,d.declaredLengthM,d.obstacles],['PASS','PASS','720000',12,'UNKNOWN']);
 console.log('S6C4EC3-01 two boards, common envelope detour 720 mm, exact route and unknown PASS');
 const bauto=gate.autoCommonRoute(a,'B','WB','wire',null);
 eq(bauto[0],[700,651,1020]);eq(bauto.at(-1),[6200,650,1020]);
 const b=gate.commonRouteCandidate(a,'B','WB','wire',bauto);expected.physical.conductorRoutes.WB={frame:'B',pointsMm:bauto};eq(b,expected);
 const local=clone(p);delete local.physical.places.R.originUm;eq(gate.autoCommonRoute(local,'R','WR','wire',null),auto);
 assert.throws(()=>gate.autoCommonRoute(local,'B','WB','wire',null),/ROUTE_COORDINATES_UNKNOWN/);
 const nonmm=clone(p);nonmm.physical.placements['/T1'].originUm[0]+=1;assert.throws(()=>gate.autoCommonRoute(nonmm,'R','WR','wire',null),/ROUTE_MM_EXACT/);
 for(const args of [['R','WB','wire',direct],['R2','WR','wire',direct],['DB','WR','wire',direct],['R','WP1','wire',direct],['R','WR','wire',[[200,150,1020],[900,151,1020]]],['R','WR','wire',[[200,150,1020],[900,150,1020],[5001,150,1020]]]])assert.throws(()=>gate.commonRouteCandidate(p,...args));
 assert.throws(()=>gate.autoCommonRoute(a,'B','WR','wire',null),/ROUTE_OTHER_FRAME/);
 const foreign=clone(p);
 foreign.physical.places.B2={kind:'building',sizeUm:[10000000,10000000,4000000]};
 foreign.physical.places.R2.parent='B2';
 gate.admitProject(foreign);
 assert(!gate.physicalView(foreign).commonPlaces.find(x=>x.id==='B').wireChoices.some(x=>x.id==='WB'));
 assert.throws(()=>gate.autoCommonRoute(foreign,'B','WB','wire',null),/ROUTE_TERMINAL_PLACE/);
 assert.throws(()=>gate.commonRouteCandidate(foreign,'B2','WB','wire',bauto),/ROUTE_TERMINAL_PLACE/);
 // Isolated diagnostic: unknown translation of a descendant board apparatus
 // remains UNKNOWN; known penetration dominates that missing information.
 const f=(address,parent,originUm,sizeUm)=>({address,parent,originUm,sizeUm});
 const geom={places:{B:f(['place','B'],null,['0','0','0'],['10000000','10000000','4000000']),R:f(['place','R'],['place','B'],null,['5000000','5000000','3000000']),DB:f(['place','DB'],['place','R'],['100000','100000','1000000'],['400000','300000','200000'])},nodes:{T:f(['node','T'],['place','DB'],['100000','50000','20000'],['20000','20000','20000'])}};
 eq(gate.wireObstacleVerdict(geom,'B',[[0,0,0],[100,0,0]]),'UNKNOWN');
 eq(gate.wireObstacleVerdict(geom,'R',[[0,0,0],[100,0,0]]),'PASS');
 geom.nodes.O=f(['node','O'],['place','B'],['40000','0','0'],['20000','20000','20000']);
 eq(gate.wireObstacleVerdict(geom,'B',[[0,10,10],[100,10,10]]),'FAIL');
 console.log('S6C4EC3-02a separate building, missing descendant translation and FAIL dominance PASS');
 console.log('S6C4EC3-02 building route, local frame without upper translation and exact refusals PASS');
 const shell=[[200,150,1020],[900,150,1020]],cauto=gate.autoCommonRoute(b,'R','C1','cable',shell);
 const c=gate.commonRouteCandidate(b,'R','C1','cable',cauto);expected.physical.cableRoutes.C1={frame:'R',pointsMm:cauto};eq(c,expected);
 const diag=gate.physicalView(c).commonPlaces.find(x=>x.id==='R').routes.find(x=>x.kind==='cable'&&x.id==='C1');
 eq([diag.bounds,diag.endpoints,diag.declaredLengthM,diag.geometricLengthUm],['PASS','NOT_APPLICABLE',12,'720000']);
 assert.throws(()=>gate.autoCommonRoute(p,'R','C0','cable',shell),/ROUTE_OTHER_FRAME/);
 const shifted=gate.slideWireSegment([[200,150,1020],[200,130,1020],[900,130,1020],[900,150,1020]],1,-10);
 const changed=gate.commonRouteCandidate(c,'R','C1','cable',shifted);expected.physical.cableRoutes.C1.pointsMm=shifted;eq(changed,expected);
 console.log('S6C4EC3-03 cable shell, frame protection, common drag and exact document PASS');
 const root={entry:null,settings:{display:'synthetic'},library:{},projects:{P1:p,Peer:clone(p)}},store=db.newStore(),gen=await db.genesis(store,root,{publish:true});db.commit(store,gen.stage);
 let head=gen.head,calls=0,cancel=true;
 const api={getHead:async()=>head,read:async path=>db.readState(store,head,path),patch:async ops=>{calls++;const r=await db.preparePatch(store,head,ops);if(cancel)throw Error('CANCEL');head=db.commit(store,r.stage);return {head}}};
 const view=await gate.readView(api),snapshot=db.snapshot(store);
 await assert.rejects(gate.changeCommonRoute(api,view,'P1','R','WR','wire',auto),/CANCEL/);
 eq(head,gen.head);eq(db.snapshot(store),snapshot);cancel=false;
 await gate.changeCommonRoute(api,view,'P1','R','WR','wire',auto);
 await assert.rejects(gate.changeCommonRoute(api,view,'P1','B','WB','wire',bauto),/STALE_PROJECT_VIEW/);
 await gate.changeCommonRoute(api,await gate.readView(api),'P1','B','WB','wire',bauto);
 const current=await gate.readView(api),after=clone(root);after.projects.P1=b;
 eq(db.readState(store,head),after);eq(await gate.changeCommonRoute(api,current,'P1','B','WB','wire',bauto),{head});eq(calls,3);
 const reopened=db.adoptStore(db.snapshot(store));eq((await db.openDatabase(reopened,gen.head)).status,'complete');eq(db.readState(reopened,gen.head),root);
 eq((await db.openDatabase(reopened,head)).status,'complete');eq(db.readState(reopened,head),after);eq(p,original);
 console.log('S6C4EC3-04 cancel, stale, no-op, isolation and history PASS');
 const newKey='Cable/~new',assignments={p:{ends:[['T1','p'],['T2','p']]},n:{ends:[['T1','n'],null]}};
 const path=gate.newCablePath(p,'R',shell),newCable=gate.cableEditCandidate(p,'R','create',newKey,'DC2',null,assignments,path),newExpected=clone(p);
 newExpected.cables[newKey]={type:'DC2',lengthM:null,assignments};newExpected.physical.cableRoutes[newKey]={frame:'R',pointsMm:path};eq(newCable,newExpected);eq(p,original);
 assert.throws(()=>gate.cableEditCandidate(p,'R','create',newKey,'DC2',null,{p:{ends:[['T1','p'],['T3','p']]}},path),/ROUTE_TERMINAL_PLACE/);
 assert.throws(()=>gate.cableEditCandidate(p,'R','create',newKey,'DC2',null,{p:{ends:[null,null]}},path),/CORE_ASSIGNMENT/);
 assert.throws(()=>gate.cableEditCandidate(p,'R','create','C0','DC2',null,{},path),/CABLE_ID/);
 const vv=await gate.readView(api),ss=db.snapshot(store);cancel=true;
 await assert.rejects(gate.changeCable(api,vv,'P1','R','create',newKey,'DC2',null,assignments,path),/CANCEL/);eq(db.snapshot(store),ss);cancel=false;
 await gate.changeCable(api,vv,'P1','R','create',newKey,'DC2',null,assignments,path);
 eq(db.readState(store,head).projects.P1,gate.cableEditCandidate(b,'R','create',newKey,'DC2',null,assignments,path));eq(db.readState(store,head).projects.Peer,p);
 console.log('UI-R2 new common cable shell and independent core assignments, atomic cancellation and exact scope PASS');
 const changedCore=gate.cableEditCandidate(newCable,'R','edit',newKey,'DC2',null,{n:{ends:[null,['T2','n']]}},null);
 eq(changedCore.cables[newKey].assignments,{n:{ends:[null,['T2','n']]}});eq(changedCore.physical,newCable.physical);eq(changedCore.connections,newCable.connections);
 assert.throws(()=>gate.cableEditCandidate(newCable,'B','edit',newKey,'DC2',null,{},null),/ROUTE_OTHER_FRAME/);
 console.log('UI-R2 edit existing core assignments preserves independent shell and intentions PASS');
 console.log('S6-C4e-C3 native common route 4/4 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
