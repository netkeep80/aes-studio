'use strict';
// The only product build: package the original source modules as a native
// HTML_DBMS/5 entry. No runtime source rewriting or embedded second core.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const pin=require('./platform-pin.json');
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const modules=['model.js','engineering.js','portable-project.js','editor.js','physical-ui.js','wiring.js','ortho.js','diagram.js','overview.js'];
const digest=x=>createHash('sha256').update(x).digest('hex');
const storePattern=/<script id="db-store" type="application\/json">([\s\S]*?)<\/script>/;
// The isolated application cannot receive a raw-file parse service through
// the existing RPC. Link only the exact, pure parseJson dependency closure
// from the pinned native core, in its own lexical scope. Never link the
// native store, transactions, history, crypto or a separate parser.
function nativeJsonSource(platform){
  const core=fs.readFileSync(path.join(platform,'src/core.js'),'utf8');
  assert.equal(digest(core),pin.coreSha256,'exact pinned platform core');
  const db=require(path.resolve(platform,'src/core-node.cjs'));
  const span=(start,end)=>{
    const a=core.indexOf(start),b=core.indexOf(end);
    assert(a>=0&&b>a&&core.indexOf(start,a+start.length)===-1,'exact native parser boundary');
    return core.slice(a,b);
  };
  const limits={bytes:db.LIMITS.recordBytes,nodes:db.LIMITS.recordNodes,depth:db.LIMITS.depth};
  return 'const parsePortableJSON=(()=>{\nconst RECORD='+JSON.stringify(limits)+';\n'+
    span('function error(','function plain(')+span('function resource(','function sizeCheck(')+
    span('function classify(','function validNumber(')+span('function scalar(','function strictBytes(')+
    'return parseJson;\n})();\n';
}
function entrySource(version,platform){
  assert.match(version,/^2\.2\.\d+$/);
  return 'export async function main(api,mount){\n'+
    'const studioVersion='+JSON.stringify(version)+';\n'+
    'const css=document.createElement("style");css.textContent='+JSON.stringify(read('design.css'))+';document.head.append(css);mount.innerHTML='+JSON.stringify(read('shell.html'))+';\n'+
    nativeJsonSource(platform)+modules.map(read).join('\n')+'\nawait start();\n}\n';
}
async function build(platform,output,version,demo){
  const shell=fs.readFileSync(path.join(platform,'dist/html_dbms.html'),'utf8');
  assert.equal(digest(shell),pin.shellSha256,'exact pinned host');
  assert.equal(digest(fs.readFileSync(path.join(platform,'src/core.js'))),pin.coreSha256,'exact pinned platform core');
  const db=require(path.resolve(platform,'src/core-node.cjs'));
  const entry=entrySource(version,platform);
  assert.equal(typeof (await import('data:text/javascript;base64,'+Buffer.from(entry).toString('base64'))).main,'function');
  const root={entry:{type:'application/javascript',export:'main',editCollection:'projects',source:entry},settings:{units:'mm'},library:{},projects:{}};
  if(demo){
    const {makeDemo,checkModel}=new Function(read('model.js')+'\n'+read('engineering.js')+'\nreturn {makeDemo,checkModel};')();
    const p=makeDemo(),q=makeDemo();q.title='Независимый проект';q.cables.c16.length=17;checkModel(p);checkModel(q);
    root.library={sample:{name:'Synthetic'}};
    root.projects=Object.fromEntries([['P/2~x',p],['__proto__',q]]);
  }
  const store=db.newStore(),genesis=await db.genesis(store,root,{publish:true,timestamp:'2026-01-01T00:00:00.000Z'});
  db.commit(store,genesis.stage);
  const data=JSON.stringify(db.snapshot(store)).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  assert.equal([...shell.matchAll(new RegExp(storePattern.source,'g'))].length,1);
  const html=shell.replace(storePattern,()=>'<script id="db-store" type="application/json">'+data+'</script>');
  fs.mkdirSync(path.dirname(path.resolve(output)),{recursive:true});fs.writeFileSync(output,html);
  console.log('Native AES Studio',version,demo?'synthetic fixture':'empty collection',digest(html),Buffer.byteLength(html));
}
module.exports={entrySource,nativeJsonSource,modules,storePattern,digest};
if(require.main===module){
  const [platform,output,version,mode]=process.argv.slice(2);
  assert(platform&&output&&version&&['empty','demo'].includes(mode),'usage: build-native.cjs platform output version empty|demo');
  build(platform,output,version,mode==='demo').catch(e=>{console.error(e);process.exitCode=1;});
}
