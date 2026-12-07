'use strict';
// A separate acceptance artifact of the target entry, not a second published product.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const platform=path.resolve(process.argv[2]),output=path.resolve(process.argv[3]),version=process.argv[4],db=require(path.join(platform,'src/core-node.cjs'));
const git=(...args)=>execFileSync('git',['-C',platform,...args],{encoding:'utf8'}).trim();
const release='958a0551b14aa094eb908eeeeffa41c704a44354',tree='e8ae73a93fbcf7a10f7be3e125932bc340fe0b70';
assert.equal(git('rev-parse','HEAD'),release);assert.equal(git('rev-parse','HEAD^{tree}'),tree);
assert.match(version,/^2\.2\.\d+$/);
const base=fs.readFileSync(path.join(platform,'dist/html_dbms.html'));
assert.equal(createHash('sha256').update(base).digest('hex'),'c95a54b65263cf2f6127b17eab629c07b1b52d25b692c0a631088c66fcb0fd2a');
const {clone}=require('../research/multiproject/hybrid-witness.cjs'),{assessProject}=require('../research/multiproject/physical-rating-witness.cjs');
const F=require('../research/multiproject/s4-final-project.json');
// Reuse the already accepted C1B decoration of the full S4 control carrier.
function fixture(){
 const p=clone(F);p.format='AES/research-s5-c1b';p.name='Контрольный проект';
 const rows=v=>{for(const x of Object.values(v.limits||{}))x.basis=p.profiles[x.profile].currentKind==='DC'?'DC_ABS':'AC_RMS'};
 for(const t of Object.values(p.moduleTypes)){
  for(const g of ['terminals','fixed','bindings','insulation'])for(const x of Object.values(t[g]||{}))rows(x);
  for(const x of Object.values(t.behavior?.contacts||{}))rows(x)
 }
 for(const g of ['conductorTypes','cableTypes'])for(const x of Object.values(p[g]))rows(x);
 for(const s of Object.values(p.scenarios)){
  const basis=p.profiles[s.profile].currentKind==='DC'?'DC_ABS':'AC_RMS';
  for(const x of Object.values(s.conductorVoltages||{}))x.basis=basis;
  for(const g of ['cableVoltages','internalCableVoltages'])for(const c of Object.values(s[g]||{}))for(const q of ['toEarth','betweenCores'])for(const x of Object.values(c[q]||{}))x.basis=basis
 }return p
}
async function main(){
 const p=fixture(),q=clone(p),z=clone(p);q.cables.C0.lengthM=3;z.name='Третий проект';z.cables.C0.lengthM=7;
 const choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]);
 for(const x of [p,q,z])assessProject(x,'M2',choices);
 const source=fs.readFileSync(path.join(__dirname,'studio5-entry.mjs'),'utf8').replace('/*{{VERSION}}*/',version);
 const S={entry:{type:'application/javascript',export:'main',source},settings:{display:'synthetic'},library:{moduleTypes:{Pin:clone(p.moduleTypes.Pin)}},projects:Object.fromEntries([['P1',p],['P/2~x',q],['__proto__',z]])};
 const store=db.newStore(),g=await db.genesis(store,S,{publish:true,timestamp:'2026-01-01T00:00:00.000Z'});db.commit(store,g.stage);
 const reopened=db.adoptStore(db.snapshot(store));assert.equal((await db.openDatabase(reopened,g.head)).status,'complete');assert.deepEqual(db.readState(reopened,g.head),S);
 const pattern=/<script id="db-store" type="application\/json">[\s\S]*?<\/script>/g,html=base.toString('utf8');
 assert.equal([...html.matchAll(pattern)].length,1);
 const data=JSON.stringify(db.snapshot(store)).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
 fs.writeFileSync(output,html.replace(pattern,()=>'<script id="db-store" type="application/json">'+data+'</script>'),{flag:'wx'});
 console.log('S6-A /5 target build PASS',g.head,version)
}
main().catch(e=>{console.error(e);process.exitCode=1});
