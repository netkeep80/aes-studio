'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {fixture}=require('./studio5-fixture.cjs'),{clone}=require('../research/multiproject/hybrid-witness.cjs');
const {assessProject}=require('../research/multiproject/physical-rating-witness.cjs');
const {admitProject,admitCollection,admitShared,parseProject,readView,planReplacement,replaceProject}=require('./studio5-gate.cjs');
const key=JSON.stringify,eq=assert.deepEqual,mut=(p,fn)=>{const q=clone(p);fn(q);return q};
const p=fixture(),before=key(p),choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]);
const empty={format:p.format,name:'Пустой проект',profiles:{},moduleTypes:{},conductorTypes:{},nodes:{},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},cableTypes:{},sources:{},initial:{}};
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
(async()=>{
 test('S6B-01 structural admission is not a physical PASS',()=>{
  eq(admitProject(p),true);eq(assessProject(p,'M2',choices).verdict,'FAIL');
  eq(admitProject(mut(p,q=>q.cables.C0.lengthM=null)),true);eq(key(p),before)
 });
 test('GUI76 facade is optional presentation, never electrical evidence',()=>{
  const gate=require('./studio5-gate.cjs'),q=mut(p,x=>x.moduleTypes.Cross.facade='distribution');
  eq(gate.physicalView(q),gate.physicalView(p));eq(assessProject(q,'M2',choices),assessProject(p,'M2',choices));
  assert.throws(()=>admitProject(mut(q,x=>x.moduleTypes.Cross.facade='unrecognized')),/FACADE/);
  const lib={moduleTypes:{Pin:{...clone(p.moduleTypes.Pin),facade:'terminal'}},sources:{SYN:clone(p.sources.SYN)}};
  eq(admitShared({},lib),true);
  assert.throws(()=>admitShared({},mut(lib,x=>x.moduleTypes.Pin.facade=null)),/FACADE/);
  const demo=require('./studio5-demo.cjs').demo(),main=gate.physicalView(demo).boards.find(b=>b.id==='Главный щит'),t=demo.moduleTypes[demo.nodes.QF1.type];
  eq(Object.keys(t.terminals).sort(),['L-in','L-out','N-in','N-out']);eq(t.behavior.contacts.L.ends,['L-in','L-out']);eq(t.behavior.contacts.N.ends,['N-in','N-out']);
  eq(main.rails.length,2);eq(main.routes.length,9);assert(main.routes.every(w=>w.bounds==='PASS'&&w.endpoints==='PASS'&&w.obstacles==='PASS'));
  eq(main.nodes.filter(n=>n.bounds==='PASS').length,12);
  const inventory=gate.inventoryView(demo),global=gate.globalPhysicalNetwork(demo,'board'),free=gate.detailedPhysicalNetwork(demo,'board',new Map(Object.entries(demo.layout.network.board.positions)),new Map(Object.entries(demo.layout.network.board.buses)));
  eq(Object.keys(demo.nodes).length,28);eq(Object.keys(inventory.inventory.cables).length,4);eq(inventory.summary.totals.cores,{count:12,assigned:8,incomplete:0,free:4});
  eq(global.total,free.total);assert(new Set(global.nodes.map(n=>n.x)).size>1);assert(new Set(free.cards.map(c=>c.x)).size>1);
  // Audit the actual public document, not only the adversarial fixture.
  eq(gate.parseProject(gate.encodeProject('demo',demo)).project,demo);
  const physical=gate.physicalView(demo);
  const before=key(demo),wiring=gate.boardWiring(main,physical.inventory,physical.markingChoices);
  const expected=gate.conductorSubjects(physical.inventory).filter(w=>w.ends?.some(a=>a&&main.terminals.some(t=>key(t.address)===key(a))));
  eq(wiring.conductors.map(w=>w.address),expected.map(w=>w.address));
  eq(wiring.terminals.map(t=>key(t.address)).sort(),main.terminals.map(t=>key(t.address)).sort());
  eq(wiring.conductors.filter(w=>w.ends.some(a=>a?.[0]==='QD1')).length,8);
  eq(wiring.exits.filter(x=>['EL1N','EL2N','EL3N'].includes(x.address[1])).map(x=>x.remote),[['EL1','N'],['EL2','N'],['EL3','N']]);
  assert(wiring.conductors.every(w=>w.points&&w.points.length>=2));
  const wires=wiring.conductors.filter(w=>['W3','W3B','W3C'].includes(w.address[1]));
  eq(wires.length,3);eq(new Set(wires.map(w=>key(w.points))).size,3);
  const horizontal=w=>w.points.slice(1).flatMap((b,i)=>{const a=w.points[i];return a[1]===b[1]?[[a,b]]:[]});
  for(let i=0;i<wires.length;i++)for(let j=i+1;j<wires.length;j++)for(const [a,b] of horizontal(wires[i]))for(const [c,d] of horizontal(wires[j]))if(a[1]===c[1])assert(Math.max(Math.min(a[0],b[0]),Math.min(c[0],d[0]))>=Math.min(Math.max(a[0],b[0]),Math.max(c[0],d[0])));
  eq(key(demo),before);
  for(const f of [...physical.boards,...physical.commonPlaces])for(const w of f.routes){
   eq(w.bounds,'PASS');eq(w.obstacles,'PASS');eq(w.endpoints,w.kind==='cable'?'NOT_APPLICABLE':'PASS')
  }
  const collected=global.edges.flatMap(b=>b.members).concat(global.internal,global.incomplete,global.free);
  eq(collected.map(w=>key(w.address)).sort(),free.conductors.map(w=>key(w.address)).sort());
  eq(new Set(free.conductors.map(w=>key(w.address))).size,free.total);
  eq(Object.fromEntries(gate.arrangePhysicalNetwork(demo,'board')),demo.layout.network.board.positions);
  const ortho=require('./ortho.js'),oldRoute=ortho.orthogonalRoute;
  try{ortho.orthogonalRoute=()=>{throw Error('UNNECESSARY_ROUTING')};eq(Object.fromEntries(gate.arrangePhysicalNetwork(demo,'board')),demo.layout.network.board.positions);eq(gate.physicalView(demo),physical)}finally{ortho.orthogonalRoute=oldRoute}
  const badLayout=clone(demo);badLayout.layout.colors={missing:'#123abc'};assert.throws(()=>admitProject(badLayout),/LAYOUT_COLOR_REFERENCE/);
  for(const k of ['nodes','connections','moduleTypes','conductors','cables','cableTypes','scenarios','profiles','initial','sources']){
   assert(!Array.isArray(demo[k]));assert(Object.values(demo[k]).every(v=>!Object.hasOwn(v,'id')));
   const malformed=clone(demo);malformed[k]=Object.entries(demo[k]).map(([id,v])=>({id,...v}));assert.throws(()=>admitProject(malformed))
  }
  eq(free.buses[0].members.map(w=>w.address),[['core','C-RES','a'],['core','C-RES','b']]);
  assert(!demo.moduleTypes[demo.nodes.UPS1.type].fixed);assert(!demo.moduleTypes[demo.nodes.MP1.type].fixed);
  const modes=Object.fromEntries(gate.calculationInputs(demo).occurrences.map(o=>[o.address,{[o.initial]:true}]));
  for(const k of ['AC','DC']){const result=gate.calculateScenario(demo,k,modes);eq(result.worlds.length,1);assert(result.worlds[0].electrical.multipoles['["UPS1"]']);assert(result.worlds[0].electrical.multipoles['["MP1"]']);
   const bounds=result.worlds[0].electrical.multipoles,exact=n=>({n:String(n),d:'1'});
   if(k==='AC'){eq(bounds['["GS1"]'].groups.AC.power.activeW,exact(-1380));eq(bounds['["EL1"]'].groups.AC.power.activeW,exact(690));eq(bounds['["UPS1"]'].groups['AC-out'].power.activeW,exact(-1380))}
   else {eq(bounds['["HL1"]'].groups.DC.power.activeW,exact(12));eq(bounds['["MP1"]'].groups.DC.power.activeW,exact(-36));eq(bounds['["UPS1"]'].groups['DC-in'].power.activeW,exact(48))}
  }
 });
 test('S6B-02 empty projects and absent scenarios do not fabricate observations',()=>{
  eq(admitProject(empty),true);eq(admitCollection({}),true);
  const x=mut(p,q=>q.scenarios={}),snap=key(x);eq(admitProject(x),true);eq(key(x),snap);
  const z=mut(p,q=>q.scenarios['@structural']=clone(q.scenarios.M1)),saved=key(z);eq(admitProject(z),true);eq(key(z),saved)
 });
 test('S6B-03 full structural links, unused types and cable ownership',()=>{
  assert.throws(()=>admitProject(mut(p,q=>q.cables.C0.assignments.p.ends[0]=['Missing','x'])),/REFERENCE|SCOPE/);
  assert.throws(()=>admitProject(mut(p,q=>q.moduleTypes.Unused={ports:{},terminals:{},parts:{x:{type:'Unused'}}})),/TYPE_CYCLE/);
  assert.throws(()=>admitProject(mut(p,q=>q.conductors.Duplicate={core:['C0','p'],ends:clone(q.cables.C0.assignments.p.ends)})),/SHAPE/);
  assert.throws(()=>admitProject(mut(p,q=>q.physical.internalRoutes['/internalCable/X/H/absent']=q.physical.internalRoutes['/internalCable/X/H/C'])),/REFERENCE|ROUTE_TARGET/);
  assert.throws(()=>admitProject(mut(p,q=>q.moduleTypes.Cross.fixed.F0.limits.L1.profile='Missing')),/REFERENCE/)
 });
 test('S6B-04 every scenario including AC observations and sectional conditions',()=>{
  const q=mut(p,x=>{
   x.profiles.ac={currentKind:'AC1',description:'Контрольный AC1',source:'synthetic',frequencyHz:50};
   x.profiles.three={currentKind:'AC3',description:'Контрольный AC3',source:'synthetic',frequencyHz:50};
   for(const [id,profile] of [['AC','ac'],['T','three']])x.scenarios[id]={profile,topologyComplete:false,injectionsComplete:false,injectionsA:{'/S/BAT+':[1,null]},voltages:{}}
  });
  eq(admitProject(q),true);
  assert.throws(()=>admitProject(mut(q,x=>x.scenarios.T.injectionsA['/S/missing']=[1,null])),/ELECTRICAL_TERMINAL/);
  assert.throws(()=>admitProject(mut(q,x=>x.scenarios.AC.injectionsA['/S/BAT+']=[1])),/AC_PHASOR/);
  assert.throws(()=>admitProject(mut(q,x=>x.scenarios.M2.conditions['/cable/missing']=x.scenarios.M2.conditions['/cable/C0'])),/CONDITION_TARGET|REFERENCE/);
  assert.throws(()=>admitProject(mut(q,x=>x.scenarios.M2.conditions['/terminal/S/BAT+']={sectionMm2:999})),/SECTION_CONFLICT/)
 });
 test('S6B-05 strict JSON and project-local identity',()=>{
  const lib={moduleTypes:{Pin:clone(p.moduleTypes.Pin)},sources:{SYN:clone(p.sources.SYN)}};
  assert.equal(admitShared({display:'synthetic'},lib),true);
  assert.throws(()=>admitShared({display:['synthetic']},lib),/DICT/);
  assert.throws(()=>admitShared({},mut(lib,x=>x.moduleTypes=[{id:'Pin',...x.moduleTypes.Pin}])),/DICT/);
  assert.throws(()=>admitShared({},mut(lib,x=>x.moduleTypes.Pin.id='Pin')),/SHAPE/);
  assert.throws(()=>admitShared({},mut(lib,x=>delete x.sources.SYN)),/REFERENCE/);
  assert.throws(()=>admitShared({},mut(lib,x=>x.moduleTypes.Pin.ports.p=['p'])),/IDENTITY_SET|DICT|PORT/);
  const valid=key({projects:Object.fromEntries([['__proto__',p]])}),x=parseProject(valid);eq(x.id,'__proto__');eq(x.project,p);
  for(const raw of ['{"projects":{"A":{},"A":{}}}','{"projects":{"A":{},"\\u0041":{}}}'])assert.throws(()=>parseProject(raw),/duplicate/i);
  assert.throws(()=>parseProject(key({projects:{P:p,Q:p}})),/PROJECT_ENVELOPE/);
  assert.throws(()=>parseProject(key({projects:{P:{...p,format:'AES/2'}}})),/FORMAT/);
  assert.throws(()=>admitCollection({'':p}),/DICT/);
  assert.throws(()=>admitProject({...p,name:undefined}),/JSON|undefined/i)
 });
 // Key-only identity is a structural invariant, not a conversion on export.
 test('KVM-01 all addressed collections reject arrays and repeated own IDs',()=>{
  const paths=[
   ...['profiles','moduleTypes','conductorTypes','nodes','connections','separate','cables','conductors','scenarios','cableTypes','sources','initial'].map(k=>[k]),
   ...Object.keys(p.physical).map(k=>['physical',k]),
   ['moduleTypes','Box','parts'],['moduleTypes','Box','bindings'],['moduleTypes','Box','ports'],['moduleTypes','Box','terminals'],
   ['moduleTypes','Relay','behavior','contacts'],['moduleTypes','Relay','behavior','modes'],['moduleTypes','Relay','behavior','transitions'],
   ['cableTypes','DC2','cores'],['cables','C0','assignments'],['moduleTypes','Cross','fixed'],['moduleTypes','Cross','fixed','F0','limits'],
   ...['conditions','cableVoltages','internalCableVoltages','injectionsMa','voltages'].map(k=>['scenarios','M1',k]),
   ...['cableVoltages','internalCableVoltages'].flatMap(g=>Object.entries(p.scenarios.M1[g]).flatMap(([k,v])=>Object.keys(v).map(f=>['scenarios','M1',g,k,f])))
  ];
  for(const path of paths){
   const q=clone(p),owner=path.slice(0,-1).reduce((o,k)=>o[k],q),k=path.at(-1),v=owner[k];
   assert(v&&typeof v==='object'&&!Array.isArray(v),key(path));
   owner[k]=Object.entries(v).map(([id,value])=>({id,...value}));
   assert.throws(()=>admitProject(q),undefined,'array '+key(path));
   assert.throws(()=>parseProject(key({projects:{P:q}})),undefined,'import '+key(path));
   for(const [id,value] of Object.entries(v)){
    if(value&&typeof value==='object'&&!Array.isArray(value)){
     owner[k]=Object.fromEntries(Object.entries(v).map(([i,x])=>[i,i===id?{...x,id}:x]));
     assert.throws(()=>admitProject(q),undefined,'repeated id '+key([...path,id]));
     break
    }
   }
  }
  for(const format of ['AES/1','AES/2','AES/research-b2c-1','AES/research-s4-d'])assert.throws(()=>parseProject(key({projects:{P:{...p,format}}})),/FORMAT/);
  const a=clone(p);a.nodes=Object.fromEntries([...Object.entries(a.nodes),['id',{type:'Pin'}],['__proto__',{type:'Pin'}],['constructor',{type:'Pin'}]]);
  assert.equal(admitProject(a),true);eq(parseProject(key({projects:{P:a}})).project,a);
 });
 // Membership and laws are map-native even when empty. Tuples stay tuples.
 test('KVM-02 unordered members and named laws reject all former array forms',()=>{
  const sets=[];
  for(const [id,t] of Object.entries(p.moduleTypes)){
   const prefix=['moduleTypes',id];
   for(const port of Object.keys(t.ports||{}))sets.push([...prefix,'ports',port]);
   for(const k of ['mountAccess','innerMountAccess'])if(t[k]!=null)sets.push([...prefix,k]);
   for(const [k,v] of Object.entries(t.terminals||{}))if(v.attachment?.materials!=null)sets.push([...prefix,'terminals',k,'attachment','materials']);
   for(const [k,v] of Object.entries(t.contactGroups||{}))sets.push([...prefix,'contactGroups',k,'members']);
   for(const [k,v] of Object.entries(t.behavior?.modes||{}))if(v.closedContacts!=null)sets.push([...prefix,'behavior','modes',k,'closedContacts']);
  }
  assert(sets.length>0);
  for(const path of sets){
   const q=clone(p),owner=path.slice(0,-1).reduce((o,k)=>o[k],q),k=path.at(-1),v=owner[k];
   assert(v&&typeof v==='object'&&!Array.isArray(v),key(path));
   for(const bad of [[],Object.keys(v),{...v,'@not-a-member':false}]){
    owner[k]=bad;
    assert.throws(()=>admitProject(q),undefined,'membership '+key(path));
    assert.throws(()=>parseProject(key({projects:{P:q}})),undefined,'import membership '+key(path));
   }
  }
  for(const field of ['equations','constraints']){
   const q=clone(p),mode=q.moduleTypes.Relay.behavior.modes.open;
   const good=mode[field];assert(good&&typeof good==='object'&&!Array.isArray(good));
   for(const bad of [[],Object.values(good)]){
    mode[field]=bad;assert.throws(()=>admitProject(q));assert.throws(()=>parseProject(key({projects:{P:q}})))
   }
  }
  const rev=o=>Array.isArray(o)?o.map(rev):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,rev(v)])):o;
  eq(admitProject(rev(p)),true);eq(assessProject(rev(p),'M2',choices),assessProject(p,'M2',choices));
  console.log('KVM membership dictionaries checked '+sets.length);
 });
 const peer=mut(p,q=>q.cables.C0.lengthM=7),root={entry:null,settings:{display:'synthetic'},library:{},projects:Object.fromEntries([['P/1~x',p],['__proto__',peer]])},store=db.newStore(),g=await db.genesis(store,root,{publish:true});db.commit(store,g.stage);
 let head=g.head,calls=0;
 const api={getHead:async()=>head,read:async path=>db.readState(store,head,path),patch:async ops=>{calls++;const res=await db.preparePatch(store,head,ops);head=db.commit(store,res.stage);return {head}}};
 const view=await readView(api),oldSnapshot=db.snapshot(store),oldRev=db.revision(store),bad=mut(p,q=>{q.name='Не сохранять';q.cables.C0.assignments.p.ends[0]=['Missing','x']});
 await assert.rejects(replaceProject(api,view,'P/1~x',bad),/REFERENCE|SCOPE/);
 test('S6B-06 invalid detached replacement rejected before any transaction',()=>{
  eq(calls,0);eq(head,g.head);eq(db.revision(store),oldRev);eq(db.snapshot(store),oldSnapshot);eq(db.readState(store,head),root)
 });
 const good=mut(p,q=>{q.name='Принятая правка';q.cables.C0.lengthM=3}),ops=planReplacement(view,'P/1~x',good);
 test('S6B-07 guard and detached values',()=>{
  eq(ops.map(v=>[v.op,v.path]),[['test','/projects/P~11~0x'],['replace','/projects/P~11~0x']]);
  const x=mut(good,q=>q.name='Другой снимок'),copy=planReplacement(view,'P/1~x',x);x.name='Изменено позже';eq(copy[1].value.name,'Другой снимок')
 });
 const result=await replaceProject(api,view,'P/1~x',good),saved=db.snapshot(store),expected=db.patch(root,ops);
 await assert.rejects(replaceProject(api,view,'P/1~x',p),/STALE_PROJECT_VIEW/);
 await assert.rejects(db.preparePatch(store,head,ops));
 const historical=db.adoptStore(saved);assert.equal((await db.openDatabase(historical,g.head)).status,'complete');
 test('S6B-08 one native commit, peer and history preserved',()=>{
  eq(calls,1);eq(result.head,head);assert.notEqual(head,g.head);eq(db.storeInfo(store).count,2);
  eq(db.readState(store,head),expected);eq(db.readState(store,head,'/projects/__proto__'),peer);eq(db.snapshot(store),saved);
  eq(db.readState(historical,g.head),root);eq(key(p),before)
 });
 test('KVM direct frozen subject and source admission boundary',()=>{
  const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
  const subject=freeze(clone(p)),raw=key(subject);eq(admitProject(subject),true);eq(key(subject),raw);
  const empty=freeze(mut(p,q=>q.scenarios={}));eq(admitProject(empty),true);eq(Object.keys(empty.scenarios),[]);
  const doc={kind:'document',reference:'Контрольный источник',revision:'R1',locator:'1',sha256:'1'.repeat(64)};
  const observed=mut(p,q=>{q.sources.DOC=doc;q.physical.observations={'/external/W':{source:'DOC',present:true}}});
  assert.throws(()=>admitProject(observed),/REFERENCE DOC/);
  const wrong=mut(p,q=>{q.moduleTypes.Pin.unrecognized=true});assert.throws(()=>admitProject(wrong),/SHAPE/)
 });
 test('KVM one physical admission per candidate snapshot',()=>{
  const core=require('../research/multiproject/physical-rating-witness.cjs'),gatePath=require.resolve('./studio5-gate.cjs');
  const original=core.validatedPhysical,loaded=require.cache[gatePath];let calls=0;
  try{
   core.validatedPhysical=(...args)=>{calls++;return original(...args)};
   delete require.cache[gatePath];const gate=require(gatePath);
   const count=(expected,fn)=>{calls=0;const result=fn();eq(calls,expected);return result};
   const board=p.physical.places.DB,changed={...board,sizeUm:[450000,350000,200000]};
   const next=count(2,()=>gate.structureCandidate(p,'places','edit','DB',changed));
   eq(next.physical.places.DB,changed);
   eq(count(1,()=>gate.structureCandidate(next,'places','edit','DB',changed)),next);
   const detached=count(2,()=>gate.placementCandidate(p,'remove','DB','/P/N',null));
   assert(!ownPlacement(detached,'/P/N'));
   function ownPlacement(project,k){return Object.hasOwn(project.physical.placements,k)}
   const marked=count(2,()=>gate.markingCandidate(p,['external','W'],{role:'PE',color:'pe'}));
   eq(marked.physical.markings['/external/W'],{role:'PE',color:'pe'});
   eq(count(1,()=>gate.markingCandidate(marked,['external','W'],{role:'PE',color:'pe'})),marked);
   eq(key(p),before)
  }finally{core.validatedPhysical=original;require.cache[gatePath]=loaded}
 });
 test('KVM direct carrier including layout, exact physical and electrical invariance',()=>{
  const core=require('../research/multiproject/physical-rating-witness.cjs'),gate=require('./studio5-gate.cjs');
  const q=mut(p,x=>x.layout={positions:{},routes:{},colors:{E1:'#123abc'}});
  const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x)}return x};
  freeze(q);const raw=key(q);
  eq(gate.admitProject(q),true);eq(core.validatedPhysical(q),core.validatedPhysical(p));
  eq(assessProject(q,'M2',choices),assessProject(p,'M2',choices));eq(key(q),raw);
  assert.throws(()=>gate.admitProject({...q,unrecognized:true}),/SHAPE/);
  assert.throws(()=>gate.admitProject({...q,layout:null}));
  assert.throws(()=>gate.admitProject({...q,layout:{positions:{},routes:{},colors:{Missing:'#123abc'}}}));
  const orig=core.validatedPhysical,gatePath=require.resolve('./studio5-gate.cjs'),loaded=require.cache[gatePath];
  try{
   core.validatedPhysical=(input)=>{assert.equal(input,q);return orig(input)};
   delete require.cache[gatePath];const direct=require(gatePath);
   eq(direct.admitProject(q),true);direct.physicalView(q);direct.globalPhysicalNetwork(q,'board');direct.detailedPhysicalNetwork(q,'board')
  }finally{core.validatedPhysical=orig;require.cache[gatePath]=loaded}
 });
 test('KVM inventory items without unused native aggregation',()=>{
  const {validatedPhysical}=require('../research/multiproject/physical-rating-witness.cjs'),{deriveInventory}=require('../research/multiproject/inventory-witness.cjs'),{validateElectrical}=require('../research/multiproject/electrical-witness.cjs');
  const actual=validatedPhysical(p).inventory,full=deriveInventory(p,validateElectrical(p,true).base.base);
  eq(Object.keys(actual),['nodes','cables','wires']);for(const k of Object.keys(actual))eq(actual[k],full[k]);
  const {inventorySummary}=require('../research/multiproject/inventory-witness.cjs'),{inventoryView}=require('./studio5-gate.cjs');
  eq(inventorySummary(actual),{totals:full.totals,byType:full.byType});eq(inventoryView(p).summary,inventorySummary(actual));
  assert(!Object.hasOwn(validatedPhysical(p),'summary'));eq(key(p),before)
 });
 test('KVM structural admission excludes mode reports',()=>{
  const {admitElectricalStructure,validateElectrical}=require('../research/multiproject/electrical-witness.cjs');
  const structure=admitElectricalStructure(p),full=validateElectrical(p,true);
  eq(structure.geometry,full.geometry);eq(structure.base.attachments,full.base.attachments);
  assert(!Object.hasOwn(structure.base,'groups'));assert(!Object.hasOwn(structure.base.base,'network'));
  for(const [k,v] of Object.entries(structure.base.base.internalCables)){
   const old=full.base.base.internalCables[k];eq(v.address,old.address);eq(v.type,old.type);eq(v.lengthM,old.lengthM);
   for(const [id,c] of Object.entries(v.cores)){eq(c.address,old.cores[id].address);eq(c.ends,old.cores[id].ends)}
  }
  eq(key(p),before)
 });
 test('KVM rejects historical scalar and inline cable profiles',()=>{
  const bad=fn=>assert.throws(()=>admitProject(mut(p,fn)),/SHAPE|DICT|REFERENCE|QUANTITY_UNIT/);
  const cableId=Object.keys(p.cables)[0],typeId=p.cables[cableId].type;
  bad(x=>{x.cables[cableId].cores=x.cableTypes[typeId].cores;delete x.cables[cableId].type});
  bad(x=>{delete x.cableTypes[typeId].limits;x.cableTypes[typeId].currentLimits=null;x.cableTypes[typeId].insulationLimits=null});
  bad(x=>{x.scenarios[Object.keys(x.scenarios)[0]].cableConditions={}});
  bad(x=>{x.conductorTypes[Object.keys(x.conductorTypes)[0]].limits={profile:Object.keys(x.profiles)[0],maxCurrentA:32}});
  eq(key(p),before)
 });
 test('UI-R2 explicit parameter regime, shared evidence and read-only input',()=>{
  const gate=require('./studio5-gate.cjs'),core=require('../research/multiproject/physical-rating-witness.cjs');
  const input=gate.calculationInputs(p),chosen=Object.fromEntries([...choices].map(([k,qs])=>[gate.addressKey(JSON.parse(k)),Object.fromEntries(qs.map(q=>[q,true]))]));
  assert(input.scenarios.some(x=>x.key==='M2'));assert(input.occurrences.some(x=>x.address==='/A/K'));
  const r=gate.calculateScenario(p,'M2',chosen);eq(r.verdict,'FAIL');eq(r.worlds.map(w=>w.ratings),assessProject(p,'M2',choices).worlds);eq(r.completeElectricalAssessment,false);eq(key(p),before);
  const original=core.assessProject,gatePath=require.resolve('./studio5-gate.cjs'),loaded=require.cache[gatePath];let calls=0;
  try{core.assessProject=(...args)=>{calls++;return original(...args)};delete require.cache[gatePath];const g=require(gatePath);g.admitProject(p);g.physicalView(p);g.inventoryView(p);g.calculationInputs(p);eq(calls,0);g.calculateScenario(p,'M2',chosen);eq(calls,1)}
  finally{core.assessProject=original;require.cache[gatePath]=loaded}
 });
 test('UI-R2 structured scenario and mode parameter overrides preserve source snapshot',()=>{
  const gate=require('./studio5-gate.cjs'),q=mut(p,x=>{x.moduleTypes.Relay.behavior.parameters.R={unit:'1',value:1}});
  const snap=key(q),input=gate.calculationInputs(q),s=q.scenarios.M2,values={topologyComplete:s.topologyComplete,injectionsComplete:false,injectionsMa:{...s.injectionsMa,'/S/BAT+':null},voltages:clone(s.voltages)};
  assert(input.terminals.includes('/S/BAT+'));eq(input.occurrences.find(x=>x.address==='/A/K').parameters.R,{unit:'1',value:1});
  const overrides={'/A/K':{parameters:{R:2}}},candidate=gate.calculationCandidate(q,'M2',values,overrides),expected=clone(q);
  expected.scenarios.M2={...expected.scenarios.M2,...values};expected.initial.A.parts.K.parameters={R:2};
  eq(candidate,expected);eq(key(q),snap);
  const chosen=Object.fromEntries([...choices].map(([k,qs])=>[gate.addressKey(JSON.parse(k)),Object.fromEntries(qs.map(q=>[q,true]))]));
  eq(gate.calculateScenario(q,'M2',chosen,{values,overrides}),gate.calculateScenario(candidate,'M2',chosen));
  assert.throws(()=>gate.calculationCandidate(q,'M2',{...values,injectionsMa:{'/S/missing':0}},{}),/REFERENCE|ELECTRICAL_TERMINAL/);
  assert.throws(()=>gate.calculationCandidate(q,'M2',values,{'/S':{parameters:{R:2}}}),/PARAMETER_OWNER/);
  const ac=mut(q,x=>{x.profiles.ac={currentKind:'AC1',description:'AC1',source:'synthetic',frequencyHz:50};x.scenarios.AC={profile:'ac',topologyComplete:false,injectionsComplete:false,injectionsA:{'/S/BAT+':[1,null]},voltages:{}}});
  const v={topologyComplete:false,injectionsComplete:false,injectionsA:{'/S/BAT+':[null,2]},voltages:{}};
  eq(gate.calculationCandidate(ac,'AC',v,{}).scenarios.AC.injectionsA,v.injectionsA);
  assert.throws(()=>gate.calculationCandidate(ac,'AC',{...v,injectionsA:{'/S/BAT+':[1]}},{}),/AC_PHASOR/);eq(key(q),snap)
 });
 test('UI-R2 canonical impedance model and same S5 path/coordination',()=>{
  const gate=require('./studio5-gate.cjs'),{evaluatePath}=require('../research/multiproject/physical-sizing-witness.cjs');
  const q=clone(empty);q.profiles=clone(p.profiles);q.sources=clone(p.sources);q.conductorTypes={Cu4:clone(p.conductorTypes.Cu4)};q.moduleTypes={T:{ports:{},terminals:{p:{},n:{}}}};q.nodes={S:{type:'T'},L:{type:'T'}};
  q.conductors={P:{type:'Cu4',ends:[['S','p'],['L','p']],lengthM:20},N:{type:'Cu4',ends:[['S','n'],['L','n']],lengthM:10}};
  const req={source:[['S','p'],['S','n']],receiving:[['L','p'],['L','n']],outgoing:[['external','P']],returning:[['external','N']],budgetV:3,budgetKind:'magnitude'};
  q.scenarios.D={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:{'/S/p':10000,'/S/n':-10000,'/L/p':-10000,'/L/n':10000},voltages:{[gate.pairKey(['S','p'],['S','n'])]:-48,[gate.pairKey(['L','p'],['L','n'])]:-45}};
  const model={profile:'dc-test',impedances:{'/conductorTypes/Cu4':{kind:'perM',value:[{n:'1',d:'100'},0],when:{},source:'SYN'}}},snap=key(q);
  const x=gate.calculatePath(q,'D',{},null,req,model);eq(x,evaluatePath(q,'D',req,model));eq(x.worlds[0].drop.differenceV,[{n:'3',d:'1'},{n:'0',d:'1'}]);eq(key(q),snap);
  const y=gate.calculateCoordination(q,'D',{},null,'/external/P',{nominalA:16,conventionalTripA:20,breakingCapacityA:6000,faultCurrentA:1000,faultKind:'upperBound'},1.45);
  eq(y.worlds[0].result.checks.loadToNominal,'PASS');eq(y.worlds[0].result.checks.breakingCapacity,'PASS');eq(y.completeProtectionAssessment,false);eq(key(q),snap)
 });
 assert.equal(n,20);console.log('S6-B and KVM native subject gate 20/20 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
