'use strict';
// S6-C3d-B: the former research witness now exercises the actual shared gate.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const gate=require('./studio5-gate.cjs'),{fixture}=require('./studio5-fixture.cjs');
const {assessProject,validateProject}=require('../research/multiproject/physical-rating-witness.cjs');
const {dict,shape}=require('../research/multiproject/hybrid-witness.cjs');
const eq=assert.deepEqual,clone=x=>db.parseJson(JSON.stringify(x)),own=Object.hasOwn;
const reject=code=>{throw Error(code)};
const point=(p,predicate)=>Array.isArray(p)&&p.length===2&&p.every(predicate);
(async()=>{
 const {electricalProjection,slideElectricalSegment}=await import('./studio5-entry.mjs');
 // Native equality oracle only: ignore layout when comparing engineering fields.
 const engineeringFields=({layout,...fields})=>fields;
 function admit(document){
  gate.admitProject(document);
  return {engineering:engineeringFields(document),projection:gate.layoutState(document).projection}
 }
 const p=fixture(),initial=electricalProjection(p),first=initial.modules[0];
 // S6-C4b: expected local coordinates are independent of the SVG and electrical layout.
 const beforePhysical=JSON.stringify(p),boards=gate.physicalBoards(p);
 eq(boards.map(b=>b.id),['DB']);
 const board=boards[0],findNode=a=>board.nodes.find(n=>JSON.stringify(n.address)===JSON.stringify(a));
 eq(board.frame.sizeUm,['400000','300000','200000']);
 eq(board.rails.map(x=>x.address),[['rail','R1']]);
 eq(board.rails[0].originUm,['10000','30000','20000']);
 eq(findNode(['node','P','M']).originUm,['10000','30000','20000']);
 eq(findNode(['node','P','N']).originUm,['45000','30000','20000']);
 eq(findNode(['node','P']).originUm,null);
 eq(findNode(['node','P','M']).sizeUm,['35000','90000','70000']);
 assert(board.collisions.some(x=>x.verdict==='PASS'&&x.pair.some(a=>JSON.stringify(a)==='["node","P","M"]')&&x.pair.some(a=>JSON.stringify(a)==='["node","P","N"]')));
 eq(JSON.stringify(p),beforePhysical);
 eq(gate.physicalBoards({...p,layout:{positions:{},routes:{},colors:{E1:'#123abc'}}}),boards);
 eq(gate.physicalBoards(gate.emptyProject('Пустой')),[]);
 const unknownBoard=clone(p);unknownBoard.physical.places.DB.sizeUm=null;
 eq(gate.physicalBoards(unknownBoard)[0].frame.sizeUm,null);
 console.log('S6-C4b physical projection PASS');
 const nested=initial.modules.find(m=>m.address.length>=3);
 assert(nested);
 const positions=Object.fromEntries([[gate.addressKey(first.address),[first.x+80,first.y]],[gate.addressKey(nested.address),[nested.x+20,nested.y]]]);
 const auto=electricalProjection(p,new Map(Object.entries(positions))),edge=auto.edges.find(e=>e.id==='E1');
 assert(edge&&edge.points.length===4);
 const manual=slideElectricalSegment(auto,'E1',0,18);
 const layout={positions,routes:{E1:manual.slice(1,-1)},colors:{E1:'#123abc',E2:'#654321'}};
 const candidate={...clone(p),layout};
 const baseline=JSON.stringify(candidate),admitted=admit(candidate);
 const state=gate.layoutState(candidate);
 // A read counter is a native witness only; layout must traverse cards once.
 let nodeReads=0;
 const measured=new Proxy(candidate,{get(target,key,receiver){if(key==='nodes')nodeReads++;return Reflect.get(target,key,receiver)}});
 eq(gate.layoutState(measured),state);assert.equal(nodeReads,1);
 eq(gate.layoutValue(state.positions,state.manualPaths,state.colors),layout);
 const compactPositions=gate.arrangeElectrical(initial.modules,224),compactValue=gate.layoutValue(compactPositions,new Map(),new Map(),null,224),compactDoc={...clone(p),layout:compactValue};
 const compactState=gate.layoutState(compactDoc);eq(compactState.cardWidth,224);eq(gate.layoutValue(compactState.positions,compactState.manualPaths,compactState.colors,null,compactState.cardWidth),compactValue);
 assert.notEqual(gate.layoutSignature(compactValue),gate.layoutSignature({...compactValue,cardWidth:225}));
 for(const width of [null,179,641,224.5,428])assert.throws(()=>gate.layoutState({...compactDoc,layout:{...compactValue,cardWidth:width}}),/LAYOUT_CARD_WIDTH/);
 gate.admitProject(compactDoc);eq(gate.layoutState(candidate),state);
 assert.equal(gate.connectionColor('E1',state.colors),'#123abc');
 eq(admitted.engineering,p);
 eq(admitted.projection.edges.find(e=>e.id==='E1').points,manual);
 assert.equal(JSON.stringify(candidate),baseline);
 eq(admit(p).projection,initial);
 // Engineering admission no longer splits off layout. The Studio gate owns layout validation.
 eq(validateProject(candidate),true);
 assert.throws(()=>validateProject({...candidate,unknownAuthority:{}}),/SHAPE/);
 assert.throws(()=>gate.admitProject({...candidate,layout:null}));
 eq(gate.parseProject(gate.encodeProject('P1',candidate)),{id:'P1',project:candidate});
 console.log('S6C3D-B01 sparse positions, nested identity, exact reconstruction, real gate and direct engineering admission PASS');
 const bad=mutate=>{const x=clone(candidate);mutate(x);assert.throws(()=>admit(x))};
 bad(x=>{x.layout=null});
 bad(x=>{x.layout={positions:{},routes:{}}});
 bad(x=>{x.layout.settings={}});
 bad(x=>{x.layout.positions['/Missing']=[20,20]});
 bad(x=>{x.layout.positions['[ "A" ]']=[20,20]});
 bad(x=>{x.layout.positions[gate.addressKey(first.address)]=[12,12,12]});
 bad(x=>{x.layout.positions[gate.addressKey(first.address)]=[12.5,12]});
 bad(x=>{x.layout.positions[gate.addressKey(first.address)]=[initial.modules[1].x,initial.modules[1].y]});
 bad(x=>{x.layout.routes.Missing=[]});
 bad(x=>{x.layout.routes.E1=[[1,2,3]]});
 bad(x=>{x.layout.routes.E1=Array.from({length:255},()=>[20,20])});
 bad(x=>{x.layout.routes.E1=[[51001,20]]});
 bad(x=>{x.layout.routes.E1=[manual[0],...layout.routes.E1]});
 bad(x=>{x.layout.routes.E1=[[manual[0][0]-10,manual[0][1]]]});
 bad(x=>{x.layout.routes.E1=[[manual[0][0]+11,manual[0][1]+17]]});
 bad(x=>{delete x.connections.E1});
 bad(x=>{x.layout.positions[gate.addressKey(edge.ends[0].slice(0,-1))]=[12,initial.height+50]});
 bad(x=>{x.unknownAuthority={}});
 console.log('S6C3D-B02 eighteen malformed, foreign, collision, stale and unknown-property refusals PASS');
 const choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]);
 function census(engineering){
  const out=[],report=assessProject(engineering,'M2',choices,new Map(),({inventory,result})=>out.push({inventory,result}));
  return {report,out}
 }
 const report=census(p);assert.equal(report.report.verdict,'FAIL');assert(report.out.length>0);
 eq(census(candidate),report);
 // An engineering change must not be discarded by the presentation split.
 const changed=clone(candidate);changed.name='Изменённый проект';
 eq(admit(changed).engineering,{...p,name:changed.name});
 console.log('S6C3D-B03 exact engineering projection and calculation report equivalence PASS');
 const root={entry:null,settings:{display:'source'},library:{},projects:{P1:p,Peer:clone(p)}};
 const store=db.newStore(),g=await db.genesis(store,root,{publish:true});db.commit(store,g.stage);
 let head=g.head,calls=0;
 const api={getHead:async()=>head,read:async path=>db.readState(store,head,path),patch:async ops=>{calls++;const r=await db.preparePatch(store,head,ops);head=db.commit(store,r.stage);return {head}}};
 const old=db.snapshot(store),view=await gate.readView(api),ops=gate.planReplacement(view,'P1',candidate);
 const cancelled=await db.preparePatch(store,g.head,ops);db.cancel(cancelled.stage);eq(db.snapshot(store),old);
 await gate.saveLayout(api,view,'P1',layout);
 const savedHead=head,expected={...root,projects:{...root.projects,P1:candidate}};
 eq(db.readState(store,head),expected);assert.notEqual(head,g.head);eq(calls,1);
 await assert.rejects(db.preparePatch(store,head,ops),/Test failed/);
 await assert.rejects(gate.saveLayout(api,view,'P1',layout),/STALE_PROJECT_VIEW/);
 let current=await gate.readView(api);
 const reordered={colors:Object.fromEntries(Object.entries(layout.colors).reverse()),routes:layout.routes,positions:Object.fromEntries(Object.entries(layout.positions).reverse())};
 eq(await gate.saveLayout(api,current,'P1',reordered),{head});eq(calls,1);
 const unchanged=db.snapshot(store);
 await assert.rejects(gate.removeConnection(api,current,'P1','E1'));
 eq(db.snapshot(store),unchanged);eq(calls,1);
 const historical=db.adoptStore(db.snapshot(store));eq((await db.openDatabase(historical,g.head)).status,'complete');eq(db.readState(historical,g.head),root);
 const reopened=db.adoptStore(db.snapshot(store));eq((await db.openDatabase(reopened,head)).status,'complete');
 eq(admit(db.readState(reopened,head,'/projects/P1')).projection,admitted.projection);
 console.log('S6C3D-B04 real gate save, no-op, stale, refused dependency, cancel, peer/history/reopen PASS');
 const raw=await gate.exportProject(api,current,'P1');
 eq(gate.parseProject(raw),{id:'P1',project:candidate});
 const destination={entry:null,settings:{display:'destination'},library:{},projects:{P1:clone(p)}};
 const dst=db.newStore(),d=await db.genesis(dst,destination,{publish:true});db.commit(dst,d.stage);
 let target=d.head;
 const destApi={getHead:async()=>target,read:async path=>db.readState(dst,target,path),patch:async ops=>{const r=await db.preparePatch(dst,target,ops);target=db.commit(dst,r.stage);return {head:target}}};
 const destView=await gate.readView(destApi);
 await assert.rejects(gate.importProject(destApi,destView,raw),/OCCUPIED/);
 await gate.importProject(destApi,destView,raw,'P/2~x');
 const actual=db.readState(dst,target);
 eq(actual,{...destination,projects:{...destination.projects,'P/2~x':candidate}});
 eq(admit(actual.projects['P/2~x']).projection,admitted.projection);
 eq(census(actual.projects['P/2~x']),report);
 await gate.copyProject(destApi,await gate.readView(destApi),'P/2~x','Copy');
 eq(db.readState(dst,target,'/projects/Copy'),candidate);
 await gate.saveLayout(destApi,await gate.readView(destApi),'Copy',null);
 eq(db.readState(dst,target,'/projects/Copy'),p);
 eq(db.readState(dst,target,'/projects/P~12~0x'),candidate);
 eq(db.readState(store,head),expected);
 console.log('S6C3D-B05 actual MPR-D API, independent store, key collision, copy and isolated reset PASS');
 await gate.saveLayout(api,current,'P1',null);eq(db.readState(store,head),root);eq(calls,2);
 eq(await gate.saveLayout(api,await gate.readView(api),'P1',null),{head});eq(calls,2);
 const preserved=db.adoptStore(db.snapshot(store));eq((await db.openDatabase(preserved,savedHead)).status,'complete');eq(db.readState(preserved,savedHead),expected);
 // Isolated apparatus with a saved position must not disappear implicitly.
 const isolated=gate.emptyProject('Isolated');isolated.moduleTypes.Pin=clone(p.moduleTypes.Pin);isolated.sources=clone(p.sources);isolated.nodes.K={type:'Pin'};
 isolated.layout={positions:{'/K':[90,12]},routes:{}};
 await gate.admitProject(isolated);
 await gate.replaceProject(api,await gate.readView(api),'P1',isolated);
 const beforeDelete=db.snapshot(store),beforeCalls=calls;
 await assert.rejects(gate.removeNode(api,await gate.readView(api),'P1','K'),/LAYOUT_NODE_REFERENCE/);
 eq(db.snapshot(store),beforeDelete);eq(calls,beforeCalls);
 const explicit=clone(isolated);delete explicit.nodes.K;delete explicit.layout;
 await gate.replaceProject(api,await gate.readView(api),'P1',explicit);
 eq(db.readState(store,head,'/projects/P1'),explicit);
 console.log('S6C3D-B06 explicit reset, retained history, no-op, node reference refusal and atomic composite deletion PASS');
 // A color-only document: automatic colors are derived, manual colors are
 // explicit, and the complete engineering carrier is unchanged.
 const autoColor=gate.connectionColor('E1'),colorOnly={positions:{},routes:{},colors:{E1:'#123abc'}};
 assert.match(autoColor,/^#[0-9a-f]{6}$/);
 assert.equal(autoColor,gate.connectionColor('E1',new Map([['E2','#ff0000']])));
 assert(new Set(Array.from({length:100},(_,i)=>gate.connectionColor('Edge'+i))).size>1);
 assert.equal(gate.connectionColor('E1',new Map([['E1','#123abc']])),'#123abc');
 const colored={...p,layout:colorOnly};gate.admitProject(colored);
 eq(engineeringFields(colored),p);eq(census(colored),report);
 eq(gate.layoutState(colored).projection,initial);
 for(const colors of [null,[],{}, {Missing:'#123abc'}, {E1:'#ABCDEF'}, {E1:'#123'}, {E1:'red'}, {E1:'url(#x)'},{E1:42},{E1:'#123abc\n'}]){
  assert.throws(()=>gate.admitProject({...p,layout:{positions:{},routes:{},colors}}))
 }
 eq(gate.layoutValue(new Map(),new Map(),new Map([['E1','#123abc']])),colorOnly);
 eq(gate.layoutValue(new Map(),new Map(),new Map()),null);
 const local=gate.emptyProject('Color only');local.moduleTypes.Pin=clone(p.moduleTypes.Pin);local.sources=clone(p.sources);
 local.nodes={K:{type:'Pin'},L:{type:'Pin'}};
 local.connections=Object.fromEntries([['__proto__',{ends:[['K','p'],['L','p']]}]]);
 local.layout={positions:{},routes:{},colors:Object.fromEntries([['__proto__','#123abc']])};
 gate.admitProject(local);
 await gate.replaceProject(api,await gate.readView(api),'P1',local);
 let colorView=await gate.readView(api),colorHead=head,colorStore=db.snapshot(store),colorCalls=calls;
 await assert.rejects(gate.removeConnection(api,colorView,'P1','__proto__'),/LAYOUT_COLOR_REFERENCE/);
 eq(db.snapshot(store),colorStore);eq(calls,colorCalls);
 await assert.rejects(gate.saveLayout(api,colorView,'P1',{positions:{},routes:{},colors:{Missing:'#123abc'}}),/LAYOUT_COLOR_REFERENCE/);
 eq(db.snapshot(store),colorStore);eq(calls,colorCalls);
 eq(await gate.saveLayout(api,colorView,'P1',local.layout),{head:colorHead});eq(calls,colorCalls);
 eq(gate.parseProject(await gate.exportProject(api,colorView,'P1')).project,local);
 await gate.saveLayout(api,colorView,'P1',null);
 const uncolored=clone(local);delete uncolored.layout;
 eq(db.readState(store,head,'/projects/P1'),uncolored);
 const colorPast=db.adoptStore(db.snapshot(store));eq((await db.openDatabase(colorPast,colorHead)).status,'complete');eq(db.readState(colorPast,colorHead,'/projects/P1'),local);
 await gate.removeConnection(api,await gate.readView(api),'P1','__proto__');
 eq(db.readState(store,head,'/projects/P1').connections,{});
 console.log('S6C4A-07 deterministic auto, strict color-only layout, report, ten refusals, exact special key, no-op, explicit auto and history PASS');
 console.log('S6-C4a native persistence and color 7/7 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
