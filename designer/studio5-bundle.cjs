'use strict';
// A static, closed module graph for the subject gate. No eval, external import,
// network loader or second set of validation rules. The only platform surface
// exposed to the gate is the exact /5 JSON functions and a fail-closed digest.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),posix=path.posix;
const ids=['designer/studio5-gate.cjs','designer/studio5-layout.cjs','designer/studio5-network.cjs','designer/ortho.js',...[
 'identity','physical-rating-witness','electrical-witness','spatial-witness','connection-limits-witness','internal-cable-witness',
 'mounting-witness','hybrid-c-witness','hybrid-b-witness','hybrid-witness','characteristics-witness','cable-witness',
 'integrated-witness','characteristic-evidence','inventory-witness','bridge-currents','hybrid-arithmetic','power-witness','multipole-witness'
].map(n=>'research/multiproject/'+n+'.cjs')];
const runtime='research/multiproject/subject-runtime.cjs';
function bundle(platform,version){
 const core=fs.readFileSync(path.join(platform,'src/core.js'),'utf8'),end=core.lastIndexOf('\nexport {');
 assert.ok(end>0&&/^export \{[^}]+\};\s*$/.test(core.slice(end+1)),'Unexpected platform export boundary');
 const platformSource=core.slice(0,end);
 const factories=[[runtime,platformSource+'\nmodule.exports=Object.freeze({assertJson,parseJson,digestSha256(){throw Error("BROWSER_DIGEST_UNAVAILABLE")}});']];
 for(const id of ids){
  const source=fs.readFileSync(path.join(root,id),'utf8'),guard=source.lastIndexOf('if(require.main===module)');
  const body=guard<0?source:source.slice(0,guard);
  assert.match(body,/module\.exports\s*=/);
  factories.push([id,body])
 }
 const allowed=new Set(factories.map(([id])=>id));
 const maps=Object.fromEntries(factories.map(([id,s])=>[id,Object.fromEntries([...s.matchAll(/\brequire\('([^']+)'\)/g)].map(m=>m[1]).filter(x=>x.startsWith('.')).map(x=>[x,posix.normalize(posix.join(posix.dirname(id),x))]).map(([k,v])=>{assert.ok(allowed.has(v),'Unlinked subject dependency '+id+' -> '+v);return [k,v]}))]));
 const reachable=new Set();function visit(id){if(reachable.has(id))return;reachable.add(id);for(const v of Object.values(maps[id]))visit(v)}
 visit('designer/studio5-gate.cjs');assert.equal(reachable.size,factories.length,'Unreachable subject module');
 const prelude='const gate=(()=>{\nconst factories=Object.freeze({\n'+factories.map(([id,s])=>JSON.stringify(id)+':function(module,exports,require){\n'+s+'\n}').join(',\n')+'\n});\nconst links='+JSON.stringify(maps)+';\n'+
 'const cache=new Map();function load(id){if(cache.has(id))return cache.get(id).exports;if(!Object.hasOwn(factories,id))throw Error("UNLINKED_SUBJECT_MODULE "+id);const m={exports:{}};cache.set(id,m);const require=name=>{if(!Object.hasOwn(links[id],name))throw Error("UNAVAILABLE_SUBJECT_DEPENDENCY "+name);return load(links[id][name])};factories[id](m,m.exports,require);return m.exports}return Object.freeze(load("designer/studio5-gate.cjs"))})();\n';
 const entry=fs.readFileSync(path.join(__dirname,'studio5-entry.mjs'),'utf8'),importLine="import gate from './studio5-gate.cjs';";
 assert.equal(entry.split(importLine).length,2);
 return prelude+entry.replace(importLine,'').replace('/*{{VERSION}}*/',version)
}
module.exports={bundle};
