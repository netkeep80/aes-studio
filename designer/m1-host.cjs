'use strict';
// M1-B research-only assembly: original GUI and model, native host owns storage.
// This artifact is not the Pages build and is not a supported second editor.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const html=fs.readFileSync(process.argv[2],'utf8'),platform=path.resolve(process.argv[3]),output=process.argv[4],version=process.argv[5];
const db=require(path.join(platform,'src/core-node.cjs'));
const src=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].at(-1)[1];
const boundary=src.indexOf("'use strict';\nconst glyphs=");assert(boundary>0);
const {makeDemo,checkModel}=new Function(src.slice(0,boundary)+'\nreturn {makeDemo,checkModel};')();
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const files=['model.js','engineering.js','editor.js','physical-ui.js','wiring.js','ortho.js','diagram.js','overview.js'];
const code=Object.fromEntries(files.map(n=>[n,read(n).replace('/*{{VERSION}}*/',version)]));
for(const n of files)assert(src.includes(code[n]),n);
const style=read('design.css');assert(html.includes('<style>'+style+'</style>'));
const shell=html.slice(html.indexOf('<header class="top">'),html.indexOf('<script id="db-store"'));
assert(shell.includes('id="main"')&&shell.includes('id="form"'));
let editor=code['editor.js'];
function replace(a,b){assert.equal(editor.split(a).length,2,a);editor=editor.replace(a,()=>b);}
function range(a,b,value){const start=editor.indexOf(a),end=editor.indexOf(b,start+1);assert(start>=0&&end>start,a);editor=editor.slice(0,start)+value+'\n'+editor.slice(end);}
replace("let past=[], future=[], storageKey='', diskValue=null, persistState='', onSubmit=null, timer;","let persistState='', onSubmit=null, timer;");
replace("let demoWorkspace=false, previousDraft=null;","const demoWorkspace=false; let projectKey='', projectHead='', projectBusy=false;");
replace("const pristine='<!doctype html>\\n'+document.documentElement.outerHTML;","");
range('function persist(){','function nav(next)',[
 'function change(fn,base=model){',
 '  assert(!projectBusy,"Транзакция уже выполняется");',
 '  const before=clone(model),next=clone(base);fn(next);checkModel(next);',
 '  const expected=clone(before);expected.title=next.title;',
 '  assert(JSON.stringify(next)===JSON.stringify(expected),"M1-B: испытание только изменения названия");',
 '  if(next.title===before.title)return;',
 '  const key=projectKey,head=projectHead,at=address("projects",key);projectBusy=true;',
 '  (async()=>{try{',
 '    assert(await api.getHead()===head,"Устаревший HEAD");',
 '    const result=await api.patch([{op:"test",path:at,value:before},{op:"replace",path:at,value:next}]);',
 '    const current=await api.getHead();assert(current===result.head,"HEAD изменился после записи");',
 '    model=checkModel(await api.read(at));projectHead=current;persistState="Сохранено в HTML_DBMS";normalizeUI();render();',
 '  }catch(e){message(e.message);}finally{projectBusy=false;}})();',
 '}',
 'function undo(){message("История доступна в HTML_DBMS; M1-B не реализует Undo/Redo");}'
].join('\n'));
replace("past.length?'':'disabled'","'disabled'");replace("future.length?'':'disabled'","'disabled'");
replace("$('#form').addEventListener('submit',e=>{e.preventDefault();try{onSubmit?.();}catch(err){$('#form .formerror').textContent=err.message;}});",[
 'function acceptForm(){const form=$("#form");if(!form.reportValidity())return;try{onSubmit?.();}catch(err){const error=form.querySelector(".formerror");if(error)error.textContent=err.message;else message(err.message);}}',
 '$("#form").addEventListener("submit",e=>{e.preventDefault();acceptForm();});',
 '$("#form").addEventListener("click",e=>{if(e.target.closest("button[type=submit]")){e.preventDefault();acceptForm();}});',
 '$("#form").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing&&!e.repeat&&e.target.matches("input")&&!e.target.matches("[type=checkbox],[type=radio],[type=file]")){e.preventDefault();acceptForm();}});'
].join('\n'));

range('function saveMenu(){','function showNode(target)',[
 'function saveMenu(){modal("Сохранить контейнер","<p>Используйте штатную кнопку сохранения HTML_DBMS. M1-B сохраняет существующую историю.</p>");}',
 'function fileMenu(){modal("Проект",act("projectTitle","Переименовать","edit")+act("studio","Выбрать проект","house"));}',
 'function unavailable(){message("Вне исследованного объёма M1-B");}',
 'function readImport(){unavailable();}'
].join('\n'));
range('  studio:studioPicker,recoverDraft:','  about:()=>modal(',[
 '  studio:studioPicker,files:fileMenu,save:saveMenu,projectTitle:()=>projectName(),',
 '  newProject:unavailable,demo:unavailable,import:unavailable,downloadHTML:unavailable,downloadJSON:unavailable,'
].join('\n'));
const oldStart=editor.indexOf('let portable=false;');assert(oldStart>0);
editor=editor.slice(0,oldStart)+[
 'function workspaceName(){return "HTML_DBMS";}',
 'async function loadProject(key){',
 '  assert(!projectBusy,"Транзакция уже выполняется");projectBusy=true;',
 '  try{const head=await api.getHead(),projects=await api.read("/projects");',
 '    assert(dict(projects),"Некорректный словарь проектов");',
 '    for(const p of Object.values(projects))checkModel(p);',
 '    const chosen=key??Object.keys(projects).sort(keyCompare)[0];assert(own(projects,chosen),"Проект отсутствует");',
 '    assert(await api.getHead()===head,"Устаревший HEAD");',
 '    model=projects[chosen];projectKey=chosen;projectHead=head;persistState="HTML_DBMS";',
 '    boardId="";selected="";networkBoard="*";nav("board");',
 '  }finally{projectBusy=false;}',
 '}',
 'async function studioPicker(){',
 '  assert(!projectBusy,"Транзакция уже выполняется");',
 '  const head=await api.getHead(),projects=await api.read("/projects");assert(await api.getHead()===head,"Устаревший HEAD");',
 '  modal("AES Studio "+studioVersion,field("Проект",select("project",Object.keys(projects).sort(keyCompare).map(k=>opt(k,projects[k].title+" — "+k,projectKey)).join(""))),commitButtons("Открыть проект"),()=>{const key=val("project");closeDialog();loadProject(key).catch(e=>message(e.message));});',
 '}',
 'async function start(){',
 '  document.querySelectorAll("[data-icon]").forEach(el=>{el.innerHTML=icon(el.dataset.icon);});$(".hamburger").innerHTML=icon("menu");',
 '  $("#release").textContent=studioVersion;$(".brand").setAttribute("aria-label","Версия студии "+studioVersion+" · выбрать проект");',
 '  await loadProject();',
 '}'
].join('\n')+'\n';
code['editor.js']=editor;
const entry='export async function main(api,mount){\n'+
 'const css=document.createElement("style");css.textContent='+JSON.stringify(style)+';document.head.append(css);mount.innerHTML='+JSON.stringify(shell)+';\n'+
 files.map(n=>code[n]).join('\n')+
 '\nObject.assign(actions,{files:fileMenu,about:()=>modal("M1-B","<p>Исследовательское свидетельство: выбор проекта, исходный GUI и изменение названия через штатный host. Остальные операции не приняты.</p>")});\nawait start();\n}\n';
assert(!/\b(?:AESDB|localStorage|newStore|preparePatch|genesis)\s*[.(]/.test(entry),'duplicate runtime storage');
assert(!entry.includes('AES/research-s5-c1b'));
const p=makeDemo(),q=makeDemo();q.title='Независимый проект';q.cables.c16.length=17;checkModel(p);checkModel(q);
const root={entry:{type:'application/javascript',export:'main',source:entry},settings:{units:'mm'},library:{sample:{name:'Synthetic'}},projects:Object.fromEntries([['P/2~x',p],['__proto__',q]])};
const base=fs.readFileSync(path.join(platform,'dist/html_dbms.html'));
assert.equal(createHash('sha256').update(base).digest('hex'),'d55a5982a6d722b9654bf91f1499daa299f588bf96cbc840c46b3e9862948e75');
(async()=>{
 // Syntax check without invoking DOM or executing a second model.
 const parsed=await import('data:text/javascript;base64,'+Buffer.from(entry).toString('base64'));assert.equal(typeof parsed.main,'function');
 const store=db.newStore(),g=await db.genesis(store,root,{publish:true,timestamp:'2026-01-01T00:00:00.000Z'});db.commit(store,g.stage);
 const snap=db.snapshot(store),reopened=db.adoptStore(snap);assert.equal((await db.openDatabase(reopened,g.head)).status,'complete');assert.deepEqual(db.readState(reopened,g.head),root);
 const marker=/<script id="db-store" type="application\/json">[\s\S]*?<\/script>/g,text=base.toString('utf8');assert.equal([...text.matchAll(marker)].length,1);
 const data=JSON.stringify(snap).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
 fs.writeFileSync(output,text.replace(marker,()=>'<script id="db-store" type="application/json">'+data+'</script>'),{flag:'wx'});
 console.log('M1-B host container build PASS: exact renderer/CSS, entry and AES/5 projects on one native root, no embedded core');
})().catch(e=>{console.error(e);process.exitCode=1});
