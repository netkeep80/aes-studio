'use strict';
// The single published Studio artifact: target entry in the exact released /5 host.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const platform=path.resolve(process.argv[2]),output=path.resolve(process.argv[3]),version=process.argv[4],db=require(path.join(platform,'src/core-node.cjs'));
const git=(...args)=>execFileSync('git',['-C',platform,...args],{encoding:'utf8'}).trim();
const release='75d647bba6082d2934ebc78a48f679ac8204f3c1',tree='270a266ca8331473fd2a4512f3ef490a65d0b6b4';
assert.equal(git('rev-parse','HEAD'),release);assert.equal(git('rev-parse','HEAD^{tree}'),tree);
assert.match(version,/^2\.2\.\d+$/);
const base=fs.readFileSync(path.join(platform,'dist/html_dbms.html'));
assert.equal(createHash('sha256').update(base).digest('hex'),'d55a5982a6d722b9654bf91f1499daa299f588bf96cbc840c46b3e9862948e75');
const {clone}=require('../research/multiproject/hybrid-witness.cjs'),{assessProject}=require('../research/multiproject/physical-rating-witness.cjs');
const {fixture}=require('./studio5-fixture.cjs'),{admitCollection,admitShared}=require('./studio5-gate.cjs'),{bundle}=require('./studio5-bundle.cjs');
async function main(){
 const source=bundle(platform,version),entry={type:'application/javascript',export:'main',source};
 let S;
 if(process.argv[5]==='--control-fixture'){
  const p=fixture(),q=clone(p),z=clone(p);q.cables.C0.lengthM=3;z.name='Третий проект';z.cables.C0.lengthM=7;
  const choices=new Map([['["A","K"]',['closed']],['["B","K"]',['closed']]]);
  for(const x of [p,q,z])assessProject(x,'M2',choices);
  S={entry,settings:{display:'synthetic'},library:{moduleTypes:{Pin:clone(p.moduleTypes.Pin)},sources:{SYN:clone(p.sources.SYN)}},projects:Object.fromEntries([['P1',p],['P/2~x',q],['__proto__',z]])}
 }else{
  assert.equal(process.argv[5],undefined);
  const p=require('./studio5-demo.cjs').demo();
  S={entry,settings:{startWorkspace:'physical'},library:{moduleTypes:clone(p.moduleTypes),conductorTypes:clone(p.conductorTypes),cableTypes:clone(p.cableTypes),profiles:clone(p.profiles),sources:clone(p.sources)},projects:{demo:p}}
 }
 admitCollection(S.projects);admitShared(S.settings,S.library);
 const store=db.newStore(),g=await db.genesis(store,S,{publish:true,timestamp:'2026-01-01T00:00:00.000Z'});db.commit(store,g.stage);
 const reopened=db.adoptStore(db.snapshot(store));assert.equal((await db.openDatabase(reopened,g.head)).status,'complete');assert.deepEqual(db.readState(reopened,g.head),S);
 const pattern=/<script id="db-store" type="application\/json">[\s\S]*?<\/script>/g,html=base.toString('utf8');
 assert.equal([...html.matchAll(pattern)].length,1);
 const data=JSON.stringify(db.snapshot(store)).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
 fs.writeFileSync(output,html.replace(pattern,()=>'<script id="db-store" type="application/json">'+data+'</script>'),{flag:'wx'});
 console.log('S6-A /5 target build PASS',g.head,version)
}
main().catch(e=>{console.error(e);process.exitCode=1});
