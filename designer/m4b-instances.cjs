'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {loadNative}=require('./native-test-source.cjs'),{nativeJsonSource}=require('./build-native.cjs');
const [file,platform]=process.argv.slice(2);
(async()=>{
 const {model,db,root}=await loadNative(file,platform);
 const api=new Function(nativeJsonSource(platform)+model+fs.readFileSync(path.join(__dirname,'portable-project.js'),'utf8')+
  '\nreturn {checkModel,decodeProject,encodeProject,newProject,fits,resolve:typeof resolveOccurrence==="function"&&resolveOccurrence,value:typeof occurrenceValue==="function"&&occurrenceValue};')();
 const m=api.newProject('M4-B'),port={label:'P',medium:'AC',dir:'both'};
 const param={quantity:'test',unit:'u',min:0,max:100,default:80,nullable:true,source:'fixture'};
 const leaf={name:'Leaf',width:1,ports:{p:port},terminals:{a:{ports:{p:true},entry:{side:'top',x:0}}},parameters:{x:param}};
 const pack={name:'Pack',width:2,ports:{p:port},terminals:{b:{ports:{p:true},entry:{side:'bottom',x:1}}},
  parts:{'a/b':{type:'Leaf',parameters:{x:{from:'/parameters/x'}}},['__proto__']:{type:'Leaf',parameters:{x:75}}},
  parameters:{x:{...param,min:10}},bindings:{b:{'/parts/a~1b/terminals/a':true}},wires:{W:{a:'/terminals/b',b:'/parts/__proto__/terminals/a'}}};
 m.moduleTypes={Leaf:leaf,Pack:pack};
 m.boards.B={rank:0,name:'B',tag:'B',rows:1,slots:4,location:''};
 const inst=(rank,tag)=>({rank,type:'Pack',tag,name:tag,note:'',rating:'',place:{board:'B',row:1,slot:1+rank*2}});
 m.nodes={P:inst(0,'P'),Q:inst(1,'Q')};
 m.overrides={'/nodes/P':{x:85},'/nodes/Q/parts/__proto__':{x:0}};
 m.links.E={rank:0,from:{node:'P',port:'p'},to:{node:'Q',port:'p'},label:'',wires:{w:{rank:0,name:'w',a:'b',b:'b',role:'L',color:'brown',cable:'',core:null,section:null,material:'Cu',length:1,mark:'',routes:{B:[]}}}};
 const encode=x=>new TextEncoder().encode(JSON.stringify({projects:{K:x}}));
 const copy=structuredClone,initial=copy(m);
 api.checkModel(m);assert.deepEqual(m,initial);
 for(const [k,v] of [['P/parts/a~1b',85],['Q/parts/a~1b',80],['P/parts/__proto__',75],['Q/parts/__proto__',0]])
  assert.equal(api.value(m,'/nodes/'+k,'x'),v);
 const child='/nodes/P/parts/a~1b';
 m.overrides[child]={x:null};api.checkModel(m);assert.equal(api.value(m,child,'x'),null);
 for(const k of ['P','Q']){
  assert.equal(api.resolve(m,'/nodes/'+k+'/wires/W','wires'),pack.wires.W);
  for(const part of ['__proto__','a~1b']){
   const at='/nodes/'+k+'/parts/'+part;
   assert.equal(api.resolve(m,at),leaf);
   assert.equal(api.resolve(m,at+'/terminals/a','terminals'),leaf.terminals.a);
   assert.equal(api.resolve(m,at+'/ports/p','ports'),port);
  }
 }
 for(const ref of ['/nodes/P/parts/a/b','/nodes/P/parts/a~2b','/nodes/P/parts/toString','/nodes/Z','/nodes/P/ports/p','/nodes/P/parts/','/nodes/P/parts','/nodes/P/terminals/a'])assert.throws(()=>api.resolve(m,ref));
 assert.throws(()=>api.resolve(m,child+'/ports/p','terminals'));
 assert.equal(api.fits(m,'B',1,2,1),false);
 const bad=[
  x=>x.nodes.P.type='toString',x=>x.nodes.P.terminals={},x=>x.nodes.P.ports={},x=>x.nodes.P.width=2,x=>x.nodes.P.kind='custom',
  x=>x.nodes.P.place.slot=2,x=>x.moduleTypes.Pack.width=3,x=>x.moduleTypes.Pack.width=0,
  x=>x.links.E.wires.w.a='a',x=>x.links.E.wires.w.b='/parts/a~1b/terminals/a',x=>x.moduleTypes.Pack.terminals.b.entry=null,
  x=>x.overrides={},x=>x.overrides[child]={},x=>x.overrides[child]={unknown:null},x=>x.overrides[child]={x:false},
  x=>x.overrides['/nodes/P/parts/a/b']={x:1},x=>x.overrides['/nodes/absent']={x:null},x=>x.overrides[child].x=-1,
  x=>x.moduleTypes.Pack.parameters.x.quantity='other',x=>x.moduleTypes.Leaf.parameters.x.unit='v',
  x=>x.moduleTypes.Pack.parameters.x.min=-1,x=>x.moduleTypes.Pack.parameters.x.max=101,
  x=>x.moduleTypes.Leaf.parameters.x.nullable=false,x=>x.moduleTypes.Pack.parameters.x.default=101,
  x=>x.moduleTypes.Pack.parts['a/b'].parameters.x={from:'/parameters/toString'},x=>x.moduleTypes.Pack.parts['a/b'].parameters.x={from:'/nodes/Q/parameters/x'},
  x=>x.moduleTypes.Pack.parts.__proto__.parameters.x=101,x=>x.moduleTypes.Pack.parts.__proto__.parameters.y=2,
  x=>x.moduleTypes.Pack.parameters.x.source='',x=>x.moduleTypes.Pack.parameters.x.max=1e20
 ];
 for(const change of bad){
  const x=copy(m);change(x);assert.throws(()=>api.checkModel(x),String(change));assert.throws(()=>api.decodeProject(encode(x)),String(change));
 }
 const nested=copy(m);nested.moduleTypes.Wrap={name:'W',width:0,ports:{},terminals:{},parts:{M:{type:'Pack',parameters:{x:{from:'/parameters/v'}}}},parameters:{v:{...param,min:20}}};
 nested.nodes.R={...inst(2,'R'),place:null,type:'Wrap'};nested.overrides['/nodes/R']={v:90};api.checkModel(nested);
 assert.equal(api.value(nested,'/nodes/R/parts/M/parts/a~1b','x'),90);
 // Exact virtual thresholds, with only explicit definitions in the input.
 const probe=(n,depth,definition)=>{
  const x=api.newProject('Budget');x.moduleTypes={Leaf:definition};
  for(let i=1;i<=depth;i++)x.moduleTypes['D'+i]={name:'wrap',width:1,ports:{},terminals:{},parts:{K:{type:i===1?'Leaf':'D'+(i-1)}}};
  const type=depth?'D'+depth:'Leaf';
  x.nodes={R:{...inst(0,'R'),place:null,type:'Root'}};
  x.moduleTypes.Root={name:'Root',width:0,ports:{},terminals:{},parts:Object.fromEntries(Array.from({length:n},(_,i)=>[i,{type}]))};
  return x;
 };
 const empty={name:'Empty',width:0,ports:{},terminals:{}};
 const many=(n,make)=>Object.fromEntries(Array.from({length:n},(_,i)=>['k'+i,make(i)]));
 const start=performance.now();
 api.checkModel(probe(2999,0,empty));assert.throws(()=>api.checkModel(probe(3000,0,empty)),/instances/);
 api.checkModel(probe(1,31,empty));assert.throws(()=>api.checkModel(probe(1,32,empty)),/depth/);
 for(const [metric,n,definition,excess] of [
  ['ports',2048,{...empty,ports:many(32,()=>port)},{ports:{p:port}}],
  ['terminals',256,{...empty,terminals:many(256,()=>({ports:{},entry:null}))},{terminals:{a:{ports:{},entry:null}}}],
  ['parameters',256,{...empty,parameters:many(256,()=>param)},{parameters:{x:param}}],
  ['relations',256,{...leaf,terminals:{a:leaf.terminals.a,b:{ports:{},entry:null}},wires:many(256,()=>({a:'/terminals/a',b:'/terminals/b'}))},{terminals:{a:{ports:{},entry:null},b:{ports:{},entry:null}},wires:{W:{a:'/terminals/a',b:'/terminals/b'}}}],
  ['incidences',256,{...empty,ports:{p:port,q:port},terminals:many(128,()=>({ports:{p:true,q:true},entry:null}))},{ports:{p:port},terminals:{a:leaf.terminals.a}}]
 ]){
  const x=probe(n,0,definition);api.checkModel(x);
  Object.assign(x.moduleTypes.Root,excess);assert.throws(()=>api.checkModel(x),new RegExp(metric));
 }
 const bomb=probe(1,31,empty);
 for(let i=1;i<=31;i++){const parts=bomb.moduleTypes['D'+i].parts;parts.R=copy(parts.K);}
 assert.throws(()=>api.checkModel(bomb),/instances/);
 console.log('M4-B seven virtual boundaries +1 and repeated binary DAG refused before expansion:',Math.round(performance.now()-start),'ms PASS');
 const payload=api.encodeProject('new/~',nested);assert.deepEqual(api.decodeProject(new TextEncoder().encode(payload)),{key:'new/~',value:nested});
 const s=db.newStore(),head=db.commit(s,(await db.genesis(s,root)).stage),before=db.snapshot(s);
 const ops=[{op:'test',path:'/projects',value:root.projects},{op:'add',path:'/projects/new~1~0',value:nested}];
 const cancelled=await db.preparePatch(s,head,ops);db.cancel(cancelled.stage);assert.deepEqual(db.snapshot(s),before);
 const next=db.commit(s,(await db.preparePatch(s,head,ops)).stage),after=db.snapshot(s);
 const cold=db.adoptStore(after);assert.equal((await db.openDatabase(cold,next)).status,'complete');
 assert.deepEqual(db.readState(cold,next),{...root,projects:{...root.projects,'new/~':nested}});
 for(const [k,v] of Object.entries(before.records))assert.equal(after.records[k],v);
 await assert.rejects(db.preparePatch(s,next,ops));assert.deepEqual(db.snapshot(s),after);
 console.log('M4-B: instances, ownership, parameter precedence, exact portability/native replay,',bad.length,'direct+portable refusals PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
