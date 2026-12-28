'use strict';
// Native product admission, not the historical research-only slice.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {loadNative}=require('./native-test-source.cjs'),{nativeJsonSource}=require('./build-native.cjs');
const [file,platform]=process.argv.slice(2);
(async()=>{
 const n=await loadNative(file,platform),{db,root,model}=n;
 const {checkModel,decodeProject,encodeProject}=new Function(nativeJsonSource(platform)+model+fs.readFileSync(path.join(__dirname,'portable-project.js'),'utf8')+'\nreturn {checkModel,decodeProject,encodeProject};')();
 const base=root.projects['P/2~x'],copy=x=>JSON.parse(JSON.stringify(x));
 const p={label:'  Ввод  ',medium:'AC',dir:'both'};
 const leaf={name:'Клемма',width:1,ports:{p},terminals:{'a/b':{ports:{p:true},entry:{side:'top',x:0}},'a~b':{ports:{p:true},entry:{side:'bottom',x:1}}},fixed:{F:{a:'/terminals/a~1b',b:'/terminals/a~0b'}}};
 const pack={name:'Сборка',width:2,ports:{p},terminals:{a:{ports:{p:true},entry:null}},parts:{['__proto__']:{type:'Leaf'},'a/b':{type:'Leaf'}},bindings:{a:{'/parts/__proto__/terminals/a~1b':true,'/parts/a~1b/terminals/a~1b':true}},wires:{W:{a:'/parts/__proto__/terminals/a~0b',b:'/parts/a~1b/terminals/a~0b'}}};
 const fixture={...base,moduleTypes:{Leaf:leaf,['constructor']:pack,Unused:{name:'Unused',width:0,ports:{},terminals:{}}}};
 assert.deepEqual(checkModel(copy(fixture)),fixture);
 assert.deepEqual(decodeProject(new TextEncoder().encode(encodeProject('P/2~x',fixture))),{key:'P/2~x',value:fixture});
 console.log('M4-A positive: definition DAG, repeated type, exact portable envelope');
 const bad=[
  m=>m.moduleTypes={},m=>m.moduleTypes=[],m=>m.moduleTypes.Leaf.id='Leaf',
  m=>m.moduleTypes.Leaf.rank=0,m=>m.moduleTypes.Leaf.parts={},
  m=>m.moduleTypes.Leaf.parts={K:{type:'missing'}},
  m=>m.moduleTypes.Unused.parts={K:{type:'Unused'}},
  m=>m.moduleTypes.Leaf.parts={K:{type:'constructor'}},
  m=>m.moduleTypes.constructor.parts.__proto__.type='toString',
  m=>m.moduleTypes.Leaf.terminals['a/b'].ports={missing:true},
  m=>m.moduleTypes.Leaf.fixed.F.b='/terminals/a~1b',
  m=>m.moduleTypes.Leaf.fixed.F.b='/parts/K/terminals/a',
  m=>m.moduleTypes.constructor.bindings.a={'/terminals/a':true},
  m=>m.moduleTypes.constructor.bindings.a={'/parts/__proto__/ports/p':true},
  m=>m.moduleTypes.constructor.bindings.a={'/parts/__proto__/terminals/a~1b':false},
  m=>m.moduleTypes.constructor.bindings.a={},
  m=>m.moduleTypes.constructor.wires.W.a='/parts/__proto__/parts/K/terminals/a',
  m=>m.moduleTypes.constructor.wires.W.a='/parts/a/b/terminals/a~0b',
  m=>m.moduleTypes.constructor.wires.W.a='/parts/a~2b/terminals/a~0b',
  m=>m.moduleTypes.constructor.wires.W.b=m.moduleTypes.constructor.wires.W.a,
  m=>m.moduleTypes.constructor.parts['a/b'].id='K',
  m=>delete m.moduleTypes.Leaf,
  m=>m.moduleTypes.Leaf.parameters={P:{}},
  m=>m.moduleTypes.Leaf.ports.p.medium='bogus',
  m=>m.moduleTypes['bad\nkey']=m.moduleTypes.Unused
 ];
 for(const mutate of bad){const m=copy(fixture);mutate(m);assert.throws(()=>checkModel(m),String(mutate));assert.throws(()=>decodeProject(new TextEncoder().encode(JSON.stringify({projects:{P:m}}))),String(mutate));}
 // Independent finite cycle oracle: Warshall over all 512 three-type graphs,
 // including unused definitions and self/cross cycles. No physical solver.
 for(let mask=0;mask<512;mask++){
  const graph=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>!!(mask&(1<<(3*i+j)))));
  const types=Object.fromEntries(graph.map((row,i)=>{const parts=Object.fromEntries(row.flatMap((v,j)=>v?[[String(j),{type:String(j)}]]:[]));return [String(i),{name:String(i),width:0,ports:{},terminals:{},...(Object.keys(parts).length?{parts}:{})}]}));
  const reach=graph.map(row=>row.slice());for(let k=0;k<3;k++)for(let i=0;i<3;i++)for(let j=0;j<3;j++)reach[i][j]||=reach[i][k]&&reach[k][j];
  const cyclic=reach.some((row,i)=>row[i]);let accepted=true;try{checkModel({...base,moduleTypes:types});}catch{accepted=false;}assert.equal(accepted,!cyclic,'graph '+mask);
 }
 // Exponentially expandable but no instances or expansion in this slice.
 const chain={T0:{name:'Leaf',width:0,ports:{},terminals:{}}};
 for(let i=1;i<=1500;i++)chain['T'+i]={name:'Type',width:0,ports:{},terminals:{},parts:{L:{type:'T'+(i-1)},R:{type:'T'+(i-1)}}};
 checkModel({...base,moduleTypes:chain});
 const loop=copy(fixture);loop.moduleTypes.Leaf.terminals.c={ports:{},entry:null};loop.moduleTypes.Leaf.fixed.G={a:'/terminals/a~0b',b:'/terminals/c'};loop.moduleTypes.Leaf.fixed.H={a:'/terminals/c',b:'/terminals/a~1b'};checkModel(loop);
 const store=db.newStore(),head=db.commit(store,(await db.genesis(store,root)).stage),before=db.snapshot(store);
 const key='/projects/P~12~0x',ops=[{op:'test',path:key,value:base},{op:'replace',path:key,value:fixture}];
 const cancelled=await db.preparePatch(store,head,ops);db.cancel(cancelled.stage);assert.deepEqual(db.snapshot(store),before);
 const next=db.commit(store,(await db.preparePatch(store,head,ops)).stage),after=db.snapshot(store),expected={...root,projects:{...root.projects,'P/2~x':fixture}};
 assert.deepEqual(db.readState(store,next),expected);assert.equal(Object.keys(after.records).length,Object.keys(before.records).length+1);for(const [k,v] of Object.entries(before.records))assert.equal(after.records[k],v);
 await assert.rejects(db.preparePatch(store,next,ops));assert.deepEqual(db.snapshot(store),after);
 const cold=db.adoptStore(after);assert.equal((await db.openDatabase(cold,next)).status,'complete');assert.deepEqual(db.readState(cold,next),expected);
 console.log('M4-A native:',bad.length,'admission/import refusals; 512 independent DAG cases; physical loop; cancel/append/stale/cold PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
