'use strict';
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {project,report}=require('./internal-cable-witness.cjs'),{clone,own}=require('./hybrid-witness.cjs'),F=require('./internal-cable-project.json');
const key=JSON.stringify,X=['X','H'],Y=['Y','H'],ca=(owner,k='C')=>key(['internalCable',...owner,k]),core=(owner,k)=>key(['internalCore',...owner,'C',k]),rating=(owner,k)=>key(['internalCableCore',...owner,'C',k]),pair=owner=>key(['internalCablePair',...owner,'C','n','p']);
const mut=fn=>{const p=clone(F);fn(p);return p},run=p=>report(p,'M2',new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]])),bad=(fn,re)=>assert.throws(fn,re);
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
(async()=>{
 const p=db.parseJson(key(F)),r=run(p),getCore=(r,o,k)=>r.internalCables[ca(o)].cores[k],current=(r,o,k)=>r.network.checks[rating(o,k)].current;
 test('S4B-01 occurrence identity and no duplicate edges',()=>{
  assert.equal(Object.keys(r.internalCables).length,2);assert.equal(r.internalCables[ca(X)].lengthM,0.6);assert.deepEqual(getCore(r,X,'p').address,JSON.parse(core(X,'p')));assert.notDeepEqual(getCore(r,X,'p').address,getCore(r,Y,'p').address);
  assert.deepEqual(r.network.relations.Xp.commonRelations,[JSON.parse(core(X,'p'))]);assert.deepEqual(r.network.relations.Yp.commonRelations,[JSON.parse(core(Y,'p'))]);assert.deepEqual(r.network.worlds[0].reverse[core(X,'p')],['Xp']);assert.deepEqual(r.network.worlds[0].relations.Xp.wires,[JSON.parse(core(X,'p'))]);assert.deepEqual(r.network.worlds[0].portConnectivity[key(['X','H','L','K','p'])].wires,[]);assert.equal(r.network.separation.Xpn,'PASS');assert.equal(r.network.balance,'PASS');
  assert.equal(r.network.checks[core(X,'p')].current.valueMa,'32000');assert.equal(current(r,X,'p').verdict,'FAIL');assert.equal(current(r,Y,'p').valueMa,'16000');assert.equal(current(r,Y,'p').verdict,'PASS');assert.equal(r.network.checks[core(X,'p')].current.verdict,'PASS');
  assert.equal(current(r,X,'n').valueMa,'32000');assert.equal(getCore(r,X,'s').assignment,'FREE');assert.equal(getCore(r,X,'s').access,'NOT_APPLICABLE');assert.equal(current(r,X,'s').valueMa,null);assert.equal(current(r,X,'s').verdict,'UNKNOWN')
 });
 test('S4B-02 owner-relative mounting',()=>{
  assert.equal(getCore(r,X,'p').access,'PASS');assert.deepEqual(getCore(r,X,'p').endpoints[0].boundaries,[{owner:['X','H','L'],verdict:'PASS'},{owner:['X','H','L','K'],verdict:'PASS'}]);
  const x=mut(x=>x.moduleTypes.PinBox.mountAccess={});assert.equal(getCore(run(x),X,'p').access,'FAIL');assert.deepEqual(run(x).network,r.network);
  const y=mut(x=>x.moduleTypes.PinBox.mountAccess=null);assert.equal(getCore(run(y),X,'p').access,'UNKNOWN');
  const z=mut(x=>{x.moduleTypes.PinBox.mountAccess=null;x.moduleTypes.Pin.mountAccess={}});assert.equal(getCore(run(z),X,'p').access,'FAIL');
  const w=mut(x=>{x.moduleTypes.Rack.mountAccess=null;x.moduleTypes.Harness.mountAccess=null});assert.deepEqual(run(w).internalCables,r.internalCables)
 });
 test('S4B-03 exact limits and independent conditions',()=>{
  assert.equal(r.network.checks[pair(X)].voltageBetweenCores.verdict,'FAIL');assert.equal(r.network.checks[pair(Y)].voltageBetweenCores.verdict,'PASS');
  const x=mut(x=>delete x.scenarios.M2.conditions['/internalCable/X/H/C']);assert.equal(current(run(x),X,'p').verdict,'UNKNOWN');assert.equal(current(run(x),Y,'p').verdict,'PASS');
  const y=mut(x=>x.scenarios.M2.internalCableVoltages['/internalCable/X/H/C'].betweenCores['/n/p'].kind='upperBound');assert.equal(run(y).network.checks[pair(X)].voltageBetweenCores.verdict,'UNKNOWN');assert.equal(current(run(y),X,'p').verdict,'FAIL');
  const z=mut(x=>x.cableTypes.DC3.limits.I1.when.maxLoadedCores=2);assert.equal(current(run(z),X,'p').verdict,'UNKNOWN');assert.equal(r.network.checked,'FAIL')
 });
 test('S4B-04 free and partial assignments',()=>{
  const x=mut(x=>x.moduleTypes.Harness.internalCables.C.assignments.s={ends:[['L','K','p'],null]});const a=run(x);assert.equal(getCore(a,X,'s').assignment,'INCOMPLETE');assert.equal(getCore(a,X,'s').access,'UNKNOWN');assert.equal(current(a,X,'s').valueMa,null);assert.equal(a.network.relations.Xp.verdict,'PASS');
  const y=mut(x=>delete x.moduleTypes.Harness.internalCables.C.assignments.p);assert.equal(getCore(run(y),X,'p').assignment,'FREE');assert.equal(run(y).network.relations.Xp.verdict,'FAIL')
 });
 test('S4B-05 admission all definitions and scenarios',()=>{
  for(const fn of [x=>x.moduleTypes.Harness.internalCables.C.assignments.q={ends:[null,null]},x=>x.moduleTypes.Harness.internalCables.C.type='missing',x=>x.moduleTypes.Harness.internalCables.C.lengthM=-1,x=>x.moduleTypes.Harness.internalCables.C.assignments.p.ends[0]=['L','K','missing'],x=>x.moduleTypes.Harness.internalCables.C.assignments.p.ends[0]=['p'],x=>x.moduleTypes.Harness.internalCables.C.assignments.p.ends[0]=x.moduleTypes.Harness.internalCables.C.assignments.p.ends[1],x=>{x.moduleTypes.Unused=clone(x.moduleTypes.Harness);x.moduleTypes.Unused.internalCables.C.type='missing'},x=>x.scenarios.M1.conditions['/internalCable/X/H/missing']=clone(x.scenarios.M1.conditions['/internalCable/X/H/C']),x=>x.scenarios.M1.conditions.copy=clone(x.scenarios.M1.conditions['/internalCable/X/H/C']),x=>x.scenarios.M1.internalCableVoltages.copy=clone(x.scenarios.M1.internalCableVoltages['/internalCable/X/H/C']),x=>x.scenarios.M1.internalCableVoltages['/internalCable/X/H/missing']=clone(x.scenarios.M1.internalCableVoltages['/internalCable/X/H/C']),x=>x.scenarios.M1.internalCableVoltages['/internalCable/X/H/C'].target=['internalCable','X','H','C'],x=>x.scenarios.M1.internalCableVoltages['/internalCable/X/H/C'].toEarth.q={kind:'exact',maxAbsV:1},x=>x.scenarios.M1.conditions['/cable/'+('@'+ca(X)).replace(/~/g,'~0').replace(/\//g,'~1')]=clone(x.scenarios.M1.conditions['/internalCable/X/H/C'])])bad(()=>project(mut(fn)),/REFERENCE|CABLE_LENGTH|OWNER_RELATIVE_END|SELF_EDGE|CONDITION_TARGET|DUPLICATE_CONDITION|IDENTITY_ADDRESS|VOLTAGE_TARGET|SHAPE/);
 });
 test('S4B-06 detached projection collision and ordering',()=>{
  const x=mut(x=>{x.cables['@'+ca(X)]={type:'DC2',lengthM:1,assignments:{}};x.conductors['@'+core(X,'p')]={type:'Cu4',ends:[['X','H','L','K','n'],['X','H','R','K','p']]}});
  const q=project(x),a=q.addresses;assert.ok(own(q.q.cables,'@'+ca(X)));assert.ok([...a.values()].some(v=>key(v)===ca(X)));assert.equal(a.has(key(['external','@'+core(X,'p')])),false);
  const before=key(p),rev=o=>Array.isArray(o)?o.map(rev):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,rev(v)])):o;assert.deepEqual(run(rev(p)),r);assert.equal(key(p),before);assert.equal(JSON.stringify(r).includes('@['),false)
 });
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P:p}}),incoming=db.parseJson(key(db.readState(s,h,'/projects/P'))),before=db.snapshot(s);project(incoming);const [d,g]=await make({entry:null,settings:{other:true},library:{},projects:{P:require('./mounting-project.json')}}),stage=await db.preparePatch(d,g,[{op:'add',path:'/projects/P2',value:incoming}],{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('S4B-07 portable owner identity',()=>{const x=db.readState(reopened,head,'/projects/P2');assert.deepEqual(x,p);assert.deepEqual(run(x),r);assert.deepEqual(db.snapshot(s),before);assert.deepEqual(db.readState(reopened,head,'/projects/P'),require('./mounting-project.json'))});
 let subcases=0;
 test('S4B-08 owner boundary finite oracle and exact projection',()=>{
  const vals=['PASS','FAIL','UNKNOWN'],set=(v,allowed)=>v==='PASS'?allowed:v==='FAIL'?{}:null;
  for(const a of vals)for(const b of vals)for(const c of vals){
   const x=mut(x=>{x.moduleTypes.Rack.mountAccess=set(a,{});x.moduleTypes.PinBox.mountAccess=set(b,{'/K/p':true,'/K/n':true});x.moduleTypes.Pin.mountAccess=set(c,{'/p':true,'/n':true})});
   const expected=b==='FAIL'||c==='FAIL'?'FAIL':b==='PASS'&&c==='PASS'?'PASS':'UNKNOWN',q=run(x);
   assert.equal(getCore(q,X,'p').access,expected);assert.equal(getCore(q,Y,'n').access,expected);assert.deepEqual(q.network,r.network);subcases++
  }
  const q=project(p);assert.equal(Object.keys(q.q.cables).length,Object.keys(p.cables).length+2);assert.equal(Object.keys(q.q.conductors).length,Object.keys(p.conductors).length);assert.equal(Object.values(q.q.cables).reduce((n,c)=>n+Object.keys(c.assignments).length,0),Object.values(p.cables).reduce((n,c)=>n+Object.keys(c.assignments).length,0)+4);
  const x=mut(x=>{x.scenarios.M2.internalCableVoltages['/internalCable/X/H/C'].toEarth.p.maxAbsV=65});assert.equal(run(x).network.checks[rating(X,'p')].voltageToEarth.verdict,'FAIL');assert.equal(run(x).network.checks[core(X,'p')].voltageToEarth.verdict,'PASS');
  assert.equal(subcases,27)
 });
 console.log('S4-B finite owner-boundary oracle '+subcases+'/27 PASS');
 assert.equal(n,8);console.log('S4-B 8/8 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
