import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const repo=resolve(process.argv[2]||'.'),engine=resolve(process.argv[3]),base=process.argv[4];
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
assert.match(base,/^[0-9a-f]{40}$/);
assert.equal(git(repo,'rev-parse','HEAD'),base);
assert.equal(git(engine,'rev-parse','HEAD'),'b5510bd75bd99ee630f18fda863df349196358aa');
assert.equal(git(engine,'rev-parse','HEAD^{tree}'),'286c71ecad5ab538c832a76f81f2477b0ce6a289');
const cli=join(engine,'dist/repo-guard.mjs');
const temp=mkdtempSync(join(tmpdir(),'studio-r3-')), work=join(temp,'candidate');
const put=(p,s)=>writeFileSync(join(work,p),s);
const read=p=>readFileSync(join(work,p),'utf8');
const commit=(message)=>{git(work,'add','-A');git(work,'-c','user.name=R3 fixture','-c','user.email=r3@example.invalid','commit','-qm',message);return git(work,'rev-parse','HEAD')};
const reset=()=>git(work,'reset','--hard',base);
function check(id,head,ok,code,path){
 const r=spawnSync(process.execPath,[cli,'--repo-root',work,'check','--base',base,'--head',head,'--format','json'],{encoding:'utf8',maxBuffer:16*1024*1024});
 if(r.error)throw r.error;
 let report;try{report=JSON.parse(r.stdout)}catch{throw Error('missing report '+r.stderr+' '+r.stdout)}
 assert.equal(report.format,'repo-guard/local-compiler-v1');
 assert.equal(report.base,base);assert.equal(report.head,head);
 assert.equal(report.ok,ok,JSON.stringify(report.diagnostics));assert.equal(r.status,ok?0:1);
 if(code)assert(report.diagnostics.some(x=>x.code===code&&(!path||x.subject.endsWith(':'+path))),JSON.stringify(report.diagnostics));
 console.log(JSON.stringify({id,base,baseTree:git(work,'rev-parse',base+'^{tree}'),head,headTree:git(work,'rev-parse',head+'^{tree}'),exit:r.status,ok,j1:report.j1,j2:report.j2,diagnostics:report.diagnostics}));
 return report;
}
try{
 git(repo,'worktree','add','--detach',work,base);
 check('G01',base,true);
 put('research/f3/integrated-b.cjs',read('research/f3/integrated-b.cjs')+'\n// justified research witness edit\n');
 check('G02',commit('justified change'),true);reset();
 put('orphan.txt','unjustified resource\n');
 check('R01',commit('orphan resource'),false,'unjustified_resource','orphan.txt');reset();
 const p='requirements/ST-FR-06.rg.yaml',s=read(p),target='  - predicates: [verified_by]\n    target:\n      kind: artifact\n      path: "research/f3/replay/f1c-interlock.cjs"\n';
 assert(s.includes(target));put(p,s.replace(target,''));
 check('R02',commit('remove last declared witness relation'),false,'unjustified_resource','research/f3/replay/f1c-interlock.cjs');reset();
 put('research/r3/witness.mjs','console.log("FAKE PASS");\n');put('orphan.txt','unjustified\n');
 check('R03',commit('tampered candidate checker plus orphan'),false,'unjustified_resource','orphan.txt');reset();
 // A causal relation does not prove correctness. Change a justified executable
 // to introduce an electrical bridge; use ordinary subject tests separately.
 const model='research/f3/integrated-b.cjs',src=read(model),needle=' const adj=new Map([...v].map(x=>[x,[]]));';
 assert(src.includes(needle));put(model,src.replace(needle,' if(v.has(key(["S","L"]))&&v.has(key(["S","N"])))add(["mutation","short"],key(["S","L"]),key(["S","N"]));\n'+needle));
 const h=commit('intentional electrical mutant');
 check('M01-causal',h,true);
 const subject=spawnSync(process.execPath,['research/f3/delta-b.cjs'],{cwd:work,encoding:'utf8',maxBuffer:16*1024*1024});
 assert.equal(subject.status,1,subject.stderr);const failures=JSON.parse(subject.stdout).filter(x=>!x.pass);
 assert(failures.some(x=>x.id==='B-F02'),JSON.stringify(failures));
 console.log(JSON.stringify({id:'M01-subject',head:h,headTree:git(work,'rev-parse',h+'^{tree}'),exit:subject.status,failures:failures.map(x=>x.id)}));
 console.log('R3 7/7 EXPECTATIONS PASS');
}finally{try{git(repo,'worktree','remove','--force',work)}finally{rmSync(temp,{recursive:true,force:true})}}
