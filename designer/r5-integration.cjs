'use strict';
// Integration witness for the delivered single-file editor, not a second model.
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
const {db:AESDB,model,root,source}=await require('./native-test-source.cjs').loadNative(process.argv[2],process.argv[3]);
assert(!/function (referenceShape|historicalWitness|verifyNative)\b/.test(source),'test oracle embedded');
const {makeDemo,checkModel,setEntity,put,physicalRows,calculateCircuit,entries,wireEntries}=new Function(model+'\nreturn {makeDemo,checkModel,setEntity,put,physicalRows,calculateCircuit,entries,wireEntries};')();
assert.deepEqual(root.projects,{});
function noIds(m){
  for(const name of ['boards','nodes','links','areas','cables']){
    assert(!Array.isArray(m[name]));
    assert(!Object.hasOwn(m,'order'));assert.deepEqual(entries(m,name).map(([,v])=>v.rank),Object.keys(m[name]).map((_,i)=>i));
    for(const value of Object.values(m[name]))assert(!Object.hasOwn(value,'id'));
  }
  for(const n of Object.values(m.nodes))for(const t of Object.values(n.terminals))assert(!Object.hasOwn(t,'id'));
  for(const link of Object.values(m.links)){
    assert(!Array.isArray(link.wires));
    assert(!Object.hasOwn(link,'wireOrder'));assert.deepEqual(wireEntries(link).map(([,v])=>v.rank),Object.keys(link.wires).map((_,i)=>i));
    for(const value of Object.values(link.wires))assert(!Object.hasOwn(value,'id'));
  }
  for(const rows of Object.values(m.diagramRoutes||{}))for(const value of Object.values(rows)){
    for(const name of ['id','view','key'])assert(!Object.hasOwn(value,name));
  }
}
async function save(m){
  const store=AESDB.newStore(),tx=await AESDB.genesis(store,{entry:root.entry,settings:root.settings,library:root.library,projects:{witness:checkModel(m)}},{publish:true});
  AESDB.commit(store,tx.stage);
  const snap=AESDB.snapshot(store);
  assert.equal(snap.format,'HTML_DBMS/5');
  assert.equal(Object.keys(snap.records).length,1);
  return snap;
}
async function reopen(snap){
  const store=AESDB.adoptStore(JSON.parse(JSON.stringify(snap)));
  assert.throws(()=>AESDB.readState(store,snap.head,'/projects/witness'));
  const report=await AESDB.openDatabase(store,snap.head);
  assert.equal(report.status,'complete');
  return checkModel(AESDB.readState(store,snap.head,'/projects/witness'));
}
  const m=makeDemo();assert.equal(m.format,'AES/5');noIds(m);
  const expected=structuredClone(m),first=await save(m);
  const a=await reopen(first);assert.deepEqual(a,expected);
  for(const key of ['2','1','__proto__','constructor'])setEntity(a,'boards',key,{tag:'T'+key,name:'Щит '+key,location:'',rows:1,slots:48});
  // The own-key witness must represent an incident, drawable route.
  a.nodes[a.links.line1.to.node].place={board:'__proto__',row:1,slot:1};
  const wire=structuredClone(a.links.line1.wires.w1);wire.name='R5 witness';
  Object.defineProperty(wire.routes,'__proto__',{value:[{x:1,y:2},{x:1,y:3}],enumerable:true,writable:true,configurable:true});
  put(a.links.line1.wires,'toString',wire);
  a.diagramRoutes={free:{'/links/line1/wires/toString':{color:'#112233'}},panels:{'/__proto__/constructor':{color:'#445566'}}};
  checkModel(a);noIds(a);
  const shuffled=structuredClone(a);
  for(const name of ['boards','nodes','links','areas','cables'])shuffled[name]=Object.fromEntries(Object.entries(shuffled[name]).reverse());
  for(const l of Object.values(shuffled.links))l.wires=Object.fromEntries(Object.entries(l.wires).reverse());
  const addresses=m=>physicalRows(m).map(({linkKey,wireKey,link,wire})=>{assert.strictEqual(link,m.links[linkKey]);assert.strictEqual(wire,link.wires[wireKey]);return [linkKey,wireKey];});
  assert.deepEqual(addresses(shuffled),addresses(a));
  for(const [key] of entries(a,'cables'))assert.deepEqual(calculateCircuit(shuffled,shuffled.cables[key]),calculateCircuit(a,a.cables[key]));
  const imported=checkModel(AESDB.parseJson(JSON.stringify(shuffled)));assert.deepEqual(imported,a);
  const second=await save(imported),b=await reopen(second);noIds(b);assert.deepEqual(b,a);
  assert.equal(physicalRows(b).length,29);assert.deepEqual(entries(b,'boards').map(([k])=>k).slice(-4),['2','1','__proto__','constructor']);
  assert(Object.hasOwn(b.boards,'__proto__'));assert(Object.hasOwn(b.links.line1.wires.toString.routes,'__proto__'));
  assert.deepEqual(await reopen(first),expected,'first snapshot unchanged');
  assert.throws(()=>AESDB.parseJson('{"main":{},"\\u006dain":{}}'));
  assert.throws(()=>checkModel({...b,format:'AES/2'}));
  assert.throws(()=>checkModel({...b,format:'AES/3'}));
  assert.throws(()=>checkModel({...b,format:'AES/4'}));
  // Invalidate the content of a well-formed record, leaving the published HEAD intact.
  const damaged=structuredClone(second),record=Object.keys(damaged.records)[0],cipher=damaged.records[record];
  damaged.records[record]=(cipher[0]==='A'?'B':'A')+cipher.slice(1);
  const corrupt=AESDB.adoptStore(damaged);
  let refused=false;try{const report=await AESDB.openDatabase(corrupt,damaged.head);refused=report.status!=='complete';}catch{refused=true;}
  assert(refused,'corrupted snapshot must not open');
  assert.throws(()=>AESDB.readState(corrupt,damaged.head,'/projects/witness'));
  console.log('R5 integration PASS: actual HTML, native AES/5 KVM, direct references, permutation, 28→29 wires, two independent /5 snapshots, original unchanged, proof required, corruption/duplicate/AES2/AES3 refusal');
})().catch(error=>{console.error(error);process.exit(1);});
