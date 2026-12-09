'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const gate=require('./studio5-gate.cjs'),{fixture}=require('./studio5-fixture.cjs');
const eq=assert.deepEqual,key=JSON.stringify,clone=x=>db.parseJson(key(x));
(async()=>{
 const p=fixture(),original=clone(p),m=gate.detailedPhysicalNetwork(p,'board'),card=m.cards.find(c=>key(c.address)===key(['A','K']));
 const positions=new Map([[gate.addressKey(card.address),[card.x+80,card.y]]]),members=[['core','C0','p'],['external','W']],memberSet=Object.fromEntries(members.map(a=>[gate.addressKey(a),true])),buses=new Map([['BUS-1',memberSet]]);
 const scope=gate.networkScopeValue(positions,buses),a=gate.networkLayoutCandidate(p,'board',scope),expected=clone(p);
 expected.layout={positions:{},routes:{},network:{board:scope}};eq(a,expected);eq(p,original);eq(gate.engineeringProject(a),gate.engineeringProject(p));
 const model=gate.detailedPhysicalNetwork(a,'board',positions,buses);
 eq(model.conductors.map(({address,ends})=>({address,ends})),m.conductors.map(({address,ends})=>({address,ends})));
 eq(model.buses[0].members.map(({address,ends})=>({address,ends})),members.map(address=>({address,ends:m.conductors.find(w=>key(w.address)===key(address)).ends})));
 eq(gate.addressKey(['A/B','~K']),'/A~1B/~0K');
 assert.notEqual(gate.addressKey(['A/B','K']),gate.addressKey(['A','B/K']));
 const permuted=clone(a);permuted.layout.network.board.buses['BUS-1']=Object.fromEntries(Object.entries(memberSet).reverse());
 gate.admitProject(permuted);eq(gate.layoutSignature(permuted.layout),gate.layoutSignature(a.layout));
 // Every member uses a distinct horizontal track inside the actual drawn corridor.
 const corridor=model.buses[0].corridor,tracks=new Set(),ortho=require('./ortho.js');
 for(const w of model.conductors.filter(w=>members.some(a=>key(a)===key(w.address)))){
  const track=w.points.findIndex((a,i)=>i+1<w.points.length&&a[0]===corridor.x+10&&w.points[i+1][0]===corridor.x+110&&a[1]===w.points[i+1][1]&&a[1]>corridor.y&&a[1]<corridor.y+corridor.height);
  assert(track>=0);assert(!tracks.has(w.points[track][1]));tracks.add(w.points[track][1]);
  eq(w.points[0],[model.terminals.find(t=>key(t.address)===key(w.ends[0])).x,model.terminals.find(t=>key(t.address)===key(w.ends[0])).y]);
  eq(w.points.at(-1),[model.terminals.find(t=>key(t.address)===key(w.ends[1])).x,model.terminals.find(t=>key(t.address)===key(w.ends[1])).y]);
  assert(ortho.clearPath(w.points.map(([x,y])=>({x,y})),model.cards.map(c=>({x:c.x,y:c.y,w:c.width,h:c.height}))))
 }
 eq(tracks.size,2);
 eq(model.electricalContraction,false);eq(model.buses[0].electricalContraction,false);
 eq(model.cards.find(c=>key(c.address)===key(card.address)).x,card.x+80);
 const vertical=gate.detailedPhysicalNetwork(a,'board',new Map(),buses);eq(vertical.cards,m.cards);
 const bscope=gate.networkScopeValue(new Map(),new Map([['B',memberSet]])),b=gate.networkLayoutCandidate(a,'building',bscope);
 expected.layout.network.building=bscope;eq(b,expected);
 const colored=clone(b);colored.layout.colors={ [Object.keys(p.connections)[0]]:'#123456' };gate.admitProject(colored);
 const c=gate.networkLayoutCandidate(colored,'board',null);eq(c.layout,{positions:{},routes:{},colors:colored.layout.colors,network:{building:bscope}});
 eq(gate.networkLayoutCandidate(a,'board',null),p);
 const electrical=gate.layoutState(b),preserved=gate.layoutValue(electrical.positions,electrical.manualPaths,electrical.colors,b.layout.network);eq(preserved,b.layout);
 eq(gate.parseProject(gate.encodeProject('P1',b)).project,b);
 console.log('S6C4GB2-01 exact scope, original endpoints, vertical view, separate scales, electrical colors and portable JSON PASS');
 for(const invalid of [
  {positions:{},buses:{X:members}}, // old array rejected
  {positions:{},buses:{X:{'/core/C0/p':false,'/external/W':true}}},
  {positions:{},buses:{X:memberSet,Y:memberSet}},
  {positions:{},buses:{X:{'/external/WP0':true,'/external/W':true}}},
  {positions:{},buses:{X:{'/external/missing':true,'/external/W':true}}},
  {positions:{},buses:{X:{'/core/C0/p':true,'/internalCore/X/H/C/s':true}}},
  {positions:{},buses:{X:{'/core/C0/p':true}}},
  {positions:{},buses:{X:{'["core","C0","p"]':true,'/external/W':true}}},
  {positions:{},buses:{}},
  {positions:{'["missing"]':[12,12]},buses:{}}
 ])assert.throws(()=>gate.networkLayoutCandidate(p,'board',invalid));
 const incomplete=clone(p);incomplete.conductors.W.ends[1]=null;
 assert.throws(()=>gate.networkLayoutCandidate(incomplete,'board',scope),/NETWORK_BUS_REFERENCE/);
 assert.throws(()=>gate.networkLayoutCandidate(p,'room',scope),/NETWORK_SCALE/);
 const other=m.cards.find(c=>key(c.address)!==key(card.address));
 assert.throws(()=>gate.networkLayoutCandidate(p,'board',{positions:{[gate.addressKey(card.address)]:[other.x,other.y]},buses:{}}),/NETWORK_OVERLAP/);
 console.log('S6C4GB2-02 strict invalid bus/position/scale references and no false contacts PASS');
 const root={entry:null,settings:{display:'synthetic'},library:{},projects:{P1:p,Peer:clone(p)}},store=db.newStore(),gen=await db.genesis(store,root,{publish:true});db.commit(store,gen.stage);
 let head=gen.head,calls=0,cancel=true;
 const api={getHead:async()=>head,read:async path=>db.readState(store,head,path),patch:async ops=>{calls++;const r=await db.preparePatch(store,head,ops);if(cancel)throw Error('CANCEL');head=db.commit(store,r.stage);return {head}}};
 const view=await gate.readView(api),snapshot=db.snapshot(store);
 await assert.rejects(gate.changeNetworkLayout(api,view,'P1','board',scope),/CANCEL/);
 eq(head,gen.head);eq(db.snapshot(store),snapshot);cancel=false;
 await gate.changeNetworkLayout(api,view,'P1','board',scope);
 await assert.rejects(gate.changeNetworkLayout(api,view,'P1','building',bscope),/STALE_PROJECT_VIEW/);
 let current=await gate.readView(api);
 eq(await gate.changeNetworkLayout(api,current,'P1','board',scope),{head});eq(calls,2);
 await gate.changeNetworkLayout(api,current,'P1','building',bscope);
 const after=clone(root);after.projects.P1=b;eq(db.readState(store,head),after);
 const reopened=db.adoptStore(db.snapshot(store));eq((await db.openDatabase(reopened,gen.head)).status,'complete');eq(db.readState(reopened,gen.head),root);
 eq((await db.openDatabase(reopened,head)).status,'complete');eq(db.readState(reopened,head),after);
 console.log('S6C4GB2-03 real cancel, stale, no-op, history and isolation PASS');
 console.log('S6-C4g-B2 native network layout 3/3 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
