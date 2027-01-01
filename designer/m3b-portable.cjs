'use strict';
// Exact delivered code, parser parity against the native host, and structural
// boundary counterexamples. Browser witness covers actual file and host UI.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {loadNative}=require('./native-test-source.cjs'),{nativeJsonSource}=require('./build-native.cjs');
const [file,platform]=process.argv.slice(2);
(async()=>{
 const n=await loadNative(file,platform),{db,root,model}=n;
 const parser=nativeJsonSource(platform);
 assert(n.source.includes(parser));
 assert(!/\b(?:newStore|preparePatch|readState|commitInternal|crypto)\b/.test(parser),'pure parser only');
 const {parsePortableJSON,decodeProject,encodeProject}=new Function(parser+model+fs.readFileSync(path.join(__dirname,'portable-project.js'),'utf8')+
  '\nreturn {parsePortableJSON,decodeProject,encodeProject};')();
 const enc=s=>new TextEncoder().encode(s),base=root.projects['P/2~x'];
 const outcome=(fn,s)=>{try{return ['ok',fn(s)]}catch(e){return ['error',e.code,e.message]}};
 const texts=['','null','false','true','0','-0','-0.0','1e400','1e-400','9007199254740993','0.99999999999999999999','{"a":1,"\\u0061":2}',
  '{"__proto__":1,"constructor":2}', '{"a":[{"b":1}]}','{"a":"💡"}','{"a":"\\ud800"}','{"a":"\\udc00"}','\ufeff{}','{"a":1,}','[1,]','{"a":','+1','01',
  '{"a":1,"b":{"a":1}}',JSON.stringify({projects:{'P/2~x':base}}),JSON.stringify({projects:{['__proto__']:root.projects['__proto__']}})];
 // Deterministic independent corpus of candidate texts, not a second parser.
 let seed=0x5a17;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed};
 const tokens=['{','}','[',']','"a"','"\\u0061"','"💡"','"',':',',',' ', '0','-0','1','null','true','01','1e30','1e-400','\\','\n'];
 for(let i=0;i<2000;i++){let s='';const length=rnd()%24;for(let j=0;j<length;j++)s+=tokens[rnd()%tokens.length];texts.push(s)}
 for(const s of texts)assert.deepEqual(outcome(parsePortableJSON,s),outcome(db.parseJson,s),JSON.stringify(s).slice(0,200));
 console.log('Native linked parser parity:',texts.length,'texts PASS');
 for(const [key,value] of Object.entries(root.projects)){
  const text=encodeProject(key,value),doc=db.parseJson(text);
  assert.deepEqual(doc,{projects:{[key]:value}});
  assert.deepEqual(decodeProject(enc(text)),{key,value});
 }
 // Source key is a JSON property, not normalized to an apparatus ID.
 assert.deepEqual(decodeProject(enc(encodeProject('',base))),{key:'',value:base});
 const envelope=v=>JSON.stringify({projects:{P:v}});
 const invalid=[
  'null','[]','{}','{"projects":{}}','{"projects":[]}','{"projects":{"P":null}}',
  JSON.stringify({projects:{P:base,Q:base}}),JSON.stringify({entry:null,projects:{P:base}}),
  JSON.stringify({projects:{P:base},settings:{}}),JSON.stringify({projects:{P:base},library:{}}),
  envelope({...base,id:'P'}),envelope({...base,format:'AES/4'}),envelope({...base,moduleTypes:{}}),
  envelope({...base,nodes:[]}),envelope({...base,links:{bad:{rank:0,from:{node:'missing',port:'out'},to:{node:'q1',port:'in'},label:'',wires:{}}}}),
  envelope({...base,boards:{}}),envelope(base).replace('"format":"AES/5"','"format":"AES/5","\\u0066ormat":"AES/5"'),
  '{"projects":{"P":'+JSON.stringify(base)+',"\\u0050":'+JSON.stringify(base)+'}}',
  ' {"projects":{"P":'+JSON.stringify(base)+'}} trailing',
  '\ufeff'+envelope(base),
  envelope(base).replace('"rows":2','"rows":-0'),
 ];
 for(const raw of invalid)assert.throws(()=>decodeProject(enc(raw)),raw.slice(0,100));
 assert.throws(()=>decodeProject(Uint8Array.from([0xc3,0x28])));
 assert.throws(()=>decodeProject(new Uint8Array(8*1024*1024+1)),/8 МиБ/);
 // Explicit separate outer key and original entire project, no copied/mapped ID.
 const text=encodeProject('P/2~x',base),decoded=decodeProject(enc(text));
 const existing=root.projects,ops=[{op:'test',path:'/projects',value:existing},{op:'add',path:'/projects/new~1~0',value:decoded.value}];
 const expected={...root,projects:{...existing,['new/~']:base}};
 const s=db.newStore(),head=db.commit(s,(await db.genesis(s,root)).stage),before=db.snapshot(s);
 const cancelled=await db.preparePatch(s,head,ops);db.cancel(cancelled.stage);assert.deepEqual(db.snapshot(s),before);
 const next=db.commit(s,(await db.preparePatch(s,head,ops)).stage);assert.deepEqual(db.readState(s,next),expected);
 const after=db.snapshot(s);assert.equal(Object.keys(after.records).length,Object.keys(before.records).length+1);
 for(const [k,v] of Object.entries(before.records))assert.equal(after.records[k],v);
 await assert.rejects(db.preparePatch(s,next,ops));assert.deepEqual(db.snapshot(s),after);
 const cold=db.adoptStore(after);assert.equal((await db.openDatabase(cold,next)).status,'complete');assert.deepEqual(db.readState(cold,next),expected);
 console.log('Portable envelope, strict admission:',invalid.length+2,'negative cases; own keys, native exact state/cancel/stale/reopen PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
