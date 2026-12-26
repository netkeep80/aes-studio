'use strict';
// Research only. No new parser, resolver, schema, graph executor or importer.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const {address,addressParts,byId,checkTerminals,terminalFor,checkModel,newProject}=
  new Function(['model.js','engineering.js'].map(f=>fs.readFileSync(path.join(root,'designer',f),'utf8')).join('\n')+
  '\nreturn {address,addressParts,byId,checkTerminals,terminalFor,checkModel,newProject};')();
const db=require(path.resolve(process.argv[2],'src/core-node.cjs'));
let n=0;
function pass(label){console.log('M3A-'+String(++n).padStart(2,'0'),label,'PASS');}
async function run(){
 const keys=['a','b','a/b','a~b','~0','~1','__proto__','constructor','parts','terminals','00','0','ключ','💡'];
 const seen=new Set();
 function visit(prefix,depth){
   if(prefix.length){
     const key=address(...prefix);
     assert.deepEqual(addressParts(key),prefix);
     assert(!seen.has(key));seen.add(key);
   }
   if(depth)for(const k of keys)visit([...prefix,k],depth-1);
 }
 visit([],3);assert.equal(seen.size,14+196+2744);
 assert.throws(()=>addressParts('/a~2'));assert.throws(()=>addressParts('/a~'));
 pass('2954 distinct canonical addresses, round trips and malformed escapes');
 const a=address('nodes','P','parts','a/b','terminals','t');
 const b=address('nodes','P','parts','a','parts','b','terminals','t');
 assert.notEqual(a,b);assert.notEqual(a,address('nodes','P','parts','a/b','wires','t'));
 const special=JSON.parse('{"__proto__":7,"a/b":8}');
 assert.equal(byId(special,'__proto__'),7);
 assert.equal(byId(special,'constructor'),undefined);
 pass('nested boundaries, typed namespaces and own-key lookup');
 // Illustrative terms, not an accepted project format or alternative schema.
 const leaf={kind:'custom',ports:{p:{label:'P',dir:'both',medium:'DC'},q:{label:'Q',dir:'both',medium:'DC'}},
   terminals:{a:{ports:{p:true,q:true},entry:null},b:{ports:{p:true},entry:null}},
   parameters:{temperature:{unit:'degC',default:80}}};
 checkTerminals(leaf);
 assert.equal(terminalFor(leaf,'p','a'),leaf.terminals.a);
 assert.equal(terminalFor(leaf,'p','b'),leaf.terminals.b);
 assert.equal(terminalFor(leaf,'q','a'),leaf.terminals.a);
 assert.throws(()=>terminalFor(leaf,'q','b'));
 assert.equal(terminalFor(leaf,'p',null),null);
 pass('native terminal incidence; mandatory multi-terminal set, alias, missing terminal');
 const left=address('parts','K','terminals','a'),right=address('parts','R','terminals','a');
 const k=address('nodes','P','parts','M','parts','K'),r=address('nodes','P','parts','M','parts','R');
 const q=address('nodes','Q','parts','M','parts','K');
 assert.equal(new Set([k,r,q]).size,3);
 const fixture={types:{Leaf:leaf,Twin:{parts:{K:{type:'Leaf'},R:{type:'Leaf'}},
   wires:{W:{a:left,b:right}}},Pack:{parts:{M:{type:'Twin'}}}},
   nodes:{P:{type:'Pack'},Q:{type:'Pack'}},overrides:{[k]:{temperature:85}}};
 const before=JSON.stringify(fixture);
 assert.equal(fixture.overrides[k].temperature,85);
 assert(!Object.hasOwn(fixture.overrides,q));
 assert.equal(fixture.types.Leaf.parameters.temperature.default,80);
 assert.equal(fixture.types.Twin.wires.W.a,'/parts/K/terminals/a');
 assert.equal(fixture.types.Twin.wires.W.b,'/parts/R/terminals/a');
 assert.equal(JSON.stringify(fixture),before);
 pass('finite KVM example: separate occurrences and type-relative references');
 const p=newProject('baseline');checkModel(p);
 assert.throws(()=>checkModel(fixture));
 assert.throws(()=>checkModel({...p,moduleTypes:fixture.types}));
 pass('current AES/5 validator not relaxed for research data');
 assert.throws(()=>db.parseJson('{"a":1,"\\u0061":2}'));
 assert.deepEqual(db.parseJson('{"z":0,"a":1}'),db.parseJson('{"a":1,"z":0}'));
 pass('native strict duplicate-key parser and unordered map equality');
 // Opaque JSON only: exercise native transaction, not Studio project admission.
 const initial={entry:null,settings:{theme:'dark'},library:{Existing:{kind:'test'}},projects:{peer:p}};
 const s=db.newStore();
 const h=db.commit(s,(await db.genesis(s,initial)).stage);
 const old=db.snapshot(s),key='P/~',projectPath=address('projects',key);
 const ops=[{op:'test',path:'/projects',value:initial.projects},{op:'add',path:projectPath,value:fixture}];
 const cancelled=await db.preparePatch(s,h,ops);
 db.cancel(cancelled.stage);assert.deepEqual(db.snapshot(s),old);
 pass('cancelled native transaction changes no records');
 const commit=db.commit(s,(await db.preparePatch(s,h,ops)).stage);
 const expected={...initial,projects:{...initial.projects,[key]:fixture}};
 assert.deepEqual(db.readState(s,commit),expected);
 const after=db.snapshot(s);
 assert.equal(Object.keys(after.records).length,Object.keys(old.records).length+1);
 for(const [key,value] of Object.entries(old.records))assert.equal(after.records[key],value);
 const cold=db.parseStore(JSON.stringify(after));
 assert.equal((await db.openDatabase(cold,commit)).status,'complete');
 assert.deepEqual(db.readState(cold,commit),expected);
 assert.equal(JSON.stringify(fixture),before);
 pass('exact expected state, one native record, previous history preserved, cold read');
 const snapshot=db.snapshot(cold);
 await assert.rejects(db.preparePatch(cold,commit,ops));
 assert.deepEqual(db.snapshot(cold),snapshot);
 pass('stale collection test refuses occupied key without changing history');
 console.log('M3-A R1 finite witness',n+'/9 PASS');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
