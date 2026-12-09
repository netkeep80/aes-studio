'use strict';
// A static, closed module graph for the subject gate. No eval, external import,
// network loader or second set of validation rules. The only platform surface
// exposed to the gate is the exact /5 JSON functions; transactions stay in the host.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),posix=path.posix;
const ids=['designer/studio5-gate.cjs','designer/studio5-layout.cjs','designer/studio5-network.cjs','designer/ortho.js',...[
 'identity','physical-rating-witness','electrical-witness','spatial-witness','connection-limits-witness','internal-cable-witness',
 'mounting-witness','hybrid-witness','characteristics-witness','cable-witness',
 'integrated-witness','characteristic-evidence','inventory-witness','hybrid-arithmetic','definition-closure','multipole-witness','bridge-currents','power-witness','hybrid-c-witness','physical-sizing-witness','sizing-witness','protection-witness','alternative-sizing-witness','group-protection-witness'
].map(n=>'research/multiproject/'+n+'.cjs')];
const runtime='research/multiproject/subject-runtime.cjs';
function bundle(platform,version){
 const core=fs.readFileSync(path.join(platform,'src/core.js'),'utf8'),end=core.lastIndexOf('\nexport {');
 assert.ok(end>0&&/^export \{[^}]+\};\s*$/.test(core.slice(end+1)),'Unexpected platform export boundary');
 // Select the original /5 JSON declarations, not the database engine.
 // The release commit/tree are pinned by studio5-build.cjs; markers fail closed.
 function span(from,to){
  const a=core.indexOf(from),b=core.indexOf(to);
  assert.ok(a>=0&&b>a&&core.indexOf(from,a+from.length)<0,'Unexpected /5 JSON source boundary '+from);
  return core.slice(a,b)
 }
 const platformSource=[
  span("const VERSION='HTML_DBMS/5'","const encoder="),
  span('const LIMITS=','const units='),
  span('function spend(','function temporary('),
  span('const own =','function sizeCheck('),
  span('function quotedBytes(','function cloneMeasured('),
  span('function classify(','function strictBytes(')
 ].join('\n');
 assert.ok(!/\b(?:newStore|patchModel|compress|openDatabase|crypto)\b/.test(platformSource),'Non-JSON platform code in subject runtime');
 // Compare the extracted exact declarations against the pinned native module.
 const native=require(path.join(platform,'src/core-node.cjs')),probe={exports:{}};
 new Function('module',platformSource+'\nmodule.exports={assertJson,parseJson};')(probe);
 function result(fn){try{return {value:fn()}}catch(e){return {code:e.code,message:e.message}}}
 for(const raw of ['{"a":1,"__proto__":{}}','{"a":1,"a":2}','{"a":1,"\\u0061":2}','-0','1e400','1e-400','9007199254740993','[1,null,"текст"]','{"x":','"\\ud800"']){
  assert.deepEqual(result(()=>probe.exports.parseJson(raw)),result(()=>native.parseJson(raw)))
 }
 for(const v of [null,{},[1,null],{x:undefined},NaN,-0,9007199254740992,Array(2),Object.create(null)]){
  assert.deepEqual(result(()=>probe.exports.assertJson(v)),result(()=>native.assertJson(v)))
 }
 console.log('S6 /5 JSON-only subject runtime bytes='+Buffer.byteLength(platformSource)+' of '+Buffer.byteLength(core));
 const factories=[[runtime,platformSource+'\nmodule.exports=Object.freeze({assertJson,parseJson});']];
 for(const id of ids){
  const source=fs.readFileSync(path.join(root,id),'utf8'),native=source.indexOf('// NATIVE_RESEARCH_ONLY\n'),guard=source.lastIndexOf('if(require.main===module)');
  const boundary=Math.min(...[native,guard,source.length].filter(x=>x>=0));
  const body=source.slice(0,boundary);
  assert.match(body,/module\.exports\s*=/);
  if(id.endsWith('/inventory-witness.cjs'))assert.ok(!/\bderiveInventory\b/.test(body),'Native inventory report wrapper in browser subject');
  if(id.endsWith('/physical-rating-witness.cjs'))assert.ok(!/\binventorySummary\b/.test(body),'Inventory aggregation in structural admission');
  if(id.endsWith('/hybrid-arithmetic.cjs'))assert.ok(!/\bexactEnv\b/.test(body),'Native arithmetic adapter in browser subject');
  if(id.endsWith('/physical-rating-witness.cjs'))assert.ok(!/\b(?:assessProject|analyze|inventorySummary)\s*\(/.test(body.slice(body.indexOf('function validatedPhysical('),body.indexOf('function validatedGeometry('))),'Mode calculation in structural admission');
  if(/\/(?:integrated|cable)-witness\.cjs$/.test(id))assert.ok(!/\b(?:typedCables|ratingRows|currentLimits|insulationLimits|cableConditions|researchGraphProfile)\b/.test(body),'Historical scalar or inline cable profile in browser '+id);
  factories.push([id,body])
 }
 assert.ok(factories.every(([,s])=>!s.includes('digestSha256')&&!s.includes('NATIVE_RESEARCH_ONLY')),'Native computation in browser subject');
 console.log('S6 subject factories='+factories.length+' bytes='+factories.reduce((n,[,s])=>n+Buffer.byteLength(s),0));
 const allowed=new Set(factories.map(([id])=>id));
 const maps=Object.fromEntries(factories.map(([id,s])=>[id,Object.fromEntries([...s.matchAll(/\brequire\('([^']+)'\)/g)].map(m=>m[1]).filter(x=>x.startsWith('.')).map(x=>[x,posix.normalize(posix.join(posix.dirname(id),x))]).map(([k,v])=>{assert.ok(allowed.has(v),'Unlinked subject dependency '+id+' -> '+v);return [k,v]}))]));
 const reachable=new Set();function visit(id){if(reachable.has(id))return;reachable.add(id);for(const v of Object.values(maps[id]))visit(v)}
 visit('designer/studio5-gate.cjs');assert.equal(reachable.size,factories.length,'Unreachable subject module');
 const prelude='const gate=(()=>{\nconst factories=Object.freeze({\n'+factories.map(([id,s])=>JSON.stringify(id)+':function(module,exports,require){\n'+s+'\n}').join(',\n')+'\n});\nconst links='+JSON.stringify(maps)+';\n'+
 'const cache=new Map();function load(id){if(cache.has(id))return cache.get(id).exports;if(!Object.hasOwn(factories,id))throw Error("UNLINKED_SUBJECT_MODULE "+id);const m={exports:{}};cache.set(id,m);const require=name=>{if(!Object.hasOwn(links[id],name))throw Error("UNAVAILABLE_SUBJECT_DEPENDENCY "+name);return load(links[id][name])};factories[id](m,m.exports,require);return m.exports}return Object.freeze(load("designer/studio5-gate.cjs"))})();\n';
 const entry=fs.readFileSync(path.join(__dirname,'studio5-entry.mjs'),'utf8'),importLine="import gate from './studio5-gate.cjs';";
 assert.equal(entry.split(importLine).length,2);
 const style=fs.readFileSync(path.join(__dirname,'studio5-style.css'),'utf8'),styleToken="'/*{{STYLE}}*/'";
 assert.equal(entry.split(styleToken).length,2);
 return prelude+entry.replace(importLine,'').replace('/*{{VERSION}}*/',version).replace(styleToken,()=>JSON.stringify(style))
}
module.exports={bundle};
