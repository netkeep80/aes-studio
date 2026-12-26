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
// Static research assembly, anchored to the exact original source. No runtime source conversion.
const edits=[
  [
    "editor.js",
    [
      [
        "commitButtons(accept),()=>{callback();closeDialog();}",
        "commitButtons(accept),async()=>{await callback();closeDialog();}"
      ],
      [
        "edit?'deleteBoard':''),()=>{",
        "edit?'deleteBoard':''),async()=>{"
      ],
      [
        "change(m=>setEntity(m,'boards',bid,updated));",
        "await change(m=>setEntity(m,'boards',bid,updated));"
      ],
      [
        "edit?'deleteNode':''),()=>{",
        "edit?'deleteNode':''),async()=>{"
      ],
      [
        "change(m=>setEntity(m,'nodes',nid,rec));",
        "await change(m=>setEntity(m,'nodes',nid,rec));"
      ],
      [
        "orig?'deleteLink':''),()=>{",
        "orig?'deleteLink':''),async()=>{"
      ],
      [
        "change(m=>{if(orig){",
        "await change(m=>{if(orig){"
      ],
      [
        "commitButtons(create?'Создать':'Применить'),()=>{",
        "commitButtons(create?'Создать':'Применить'),async()=>{"
      ],
      [
        "if(create){change(()=>{},newProject(title));nav('board');}",
        "if(create){await addProject(id(),newProject(title));}"
      ],
      [
        "else change(m=>{m.title=title;});",
        "else await change(m=>{m.title=title;});"
      ]
    ]
  ],
  [
    "physical-ui.js",
    [
      [
        "a?'removeArea':''),()=>{",
        "a?'removeArea':''),async()=>{"
      ],
      [
        "change(m=>setEntity(m,'areas',aid??id(),item));",
        "await change(m=>setEntity(m,'areas',aid??id(),item));"
      ],
      [
        "c?'removeCable':''),()=>{",
        "c?'removeCable':''),async()=>{"
      ],
      [
        "change(m=>setEntity(m,'cables',cid??id(),rec));",
        "await change(m=>setEntity(m,'cables',cid??id(),rec));"
      ],
      [
        "wire?'removeWire':''),()=>{",
        "wire?'removeWire':''),async()=>{"
      ],
      [
        "     change(m=>{",
        "     await change(m=>{"
      ],
      [
        "commitButtons('Сохранить условия'),()=>{const design=read();change(",
        "commitButtons('Сохранить условия'),async()=>{const design=read();await change("
      ]
    ]
  ],
  [
    "wiring.js",
    [
      [
        "function storeBoardRoute(wid,points){",
        "async function storeBoardRoute(wid,points){"
      ],
      [
        "  change(m=>{",
        "  return change(m=>{"
      ],
      [
        "document.addEventListener('pointerup',e=>{",
        "document.addEventListener('pointerup',async e=>{"
      ],
      [
        "else if(g.points){storeBoardRoute(selectedWire,g.points);}",
        "else if(g.points){try{await storeBoardRoute(selectedWire,g.points);}catch(e){render();message(e.message);}}"
      ]
    ]
  ],
  [
    "overview.js",
    [
      [
        "wireColor:el=>{",
        "wireColor:async el=>{"
      ],
      [
        "change(m=>byId(byId(m.links,ref.linkKey).wires,ref.wireKey).color=color);",
        "await change(m=>byId(byId(m.links,ref.linkKey).wires,ref.wireKey).color=color);"
      ],
      [
        "resetRoute:el=>{const r=rawWire(el.dataset.id);change(",
        "resetRoute:async el=>{const r=rawWire(el.dataset.id);await change("
      ],
      [
        "saveRoute:()=>{const draft=routeEdit;routeEdit=null;storeBoardRoute(draft.id,draft.points);},",
        "saveRoute:async()=>{const draft=routeEdit;await storeBoardRoute(draft.id,draft.points);routeEdit=null;render();},"
      ]
    ]
  ],
  [
    "diagram.js",
    [
      [
        "if(edge)change(m=>setDiagramStyle",
        "if(edge)return change(m=>setDiagramStyle"
      ],
      [
        "document.addEventListener('change',e=>{if(e.target.id==='groupcolor')changeRouteStyle({color:e.target.value});});",
        "document.addEventListener('change',async e=>{if(e.target.id==='groupcolor')try{await changeRouteStyle({color:e.target.value});}catch(err){render();message(err.message);}});"
      ],
      [
        "function endDiagramDrag(commit){",
        "async function endDiagramDrag(commit){"
      ],
      [
        "if(g.points)change(",
        "if(g.points)await change("
      ],
      [
        "if(g.position)change(",
        "if(g.position)await change("
      ],
      [
        "document.addEventListener('pointerup',e=>{if(diagramDrag?.pointer===e.pointerId)endDiagramDrag(true);});",
        "document.addEventListener('pointerup',async e=>{if(diagramDrag?.pointer===e.pointerId)try{await endDiagramDrag(true);}catch(err){render();message(err.message);}});"
      ]
    ]
  ]
];
for(const [name,changes] of edits)for(const [from,to] of changes){assert.equal(code[name].split(from).length,2,name+': '+from);code[name]=code[name].replace(from,()=>to);}
let editor=code['editor.js'];
function replace(a,b){assert.equal(editor.split(a).length,2,a);editor=editor.replace(a,()=>b);}
function range(a,b,value){const start=editor.indexOf(a),end=editor.indexOf(b,start+1);assert(start>=0&&end>start,a);editor=editor.slice(0,start)+value+'\n'+editor.slice(end);}
replace("let past=[], future=[], storageKey='', diskValue=null, persistState='', onSubmit=null, timer;","let persistState='', onSubmit=null, timer;");
replace("let demoWorkspace=false, previousDraft=null;","const demoWorkspace=false; let projectKey=null, projectHead='', projectBusy=false;");
replace("const pristine='<!doctype html>\\n'+document.documentElement.outerHTML;","");
range('function persist(){','function nav(next)',read('m2-transaction.js'));
replace("function render(){",[
 'function render(){',
 `  $('[data-act="tools"]').disabled=model===null;`,
 `  if(model===null){$("#side").innerHTML='<div class="sideheading">Проекты</div>';$("#main").innerHTML=heading("HTML_DBMS","Нет проектов","Создайте первый проект.",act("newProject","Новый проект","plus","primary"));$("#savestate").textContent=persistState;return;}`
].join('\n'));
replace("  const el=e.target.closest('[data-act],[data-board],[data-slot],[data-node],[data-link]');if(!el)return;",
 "  const el=e.target.closest('[data-act],[data-board],[data-slot],[data-node],[data-link]');if(!el||projectBusy)return; if(model===null&&!['menu','files','save','studio','newProject','close','about'].includes(el.dataset.act))return;");

replace("past.length?'':'disabled'","'disabled'");replace("future.length?'':'disabled'","'disabled'");
replace("$('#form').addEventListener('submit',e=>{e.preventDefault();try{onSubmit?.();}catch(err){$('#form .formerror').textContent=err.message;}});",[
 'async function acceptForm(){const form=$("#form");if(projectBusy||!form.reportValidity())return;try{await onSubmit?.();}catch(err){const error=form.querySelector(".formerror");if(error&&$("#dialog").open)error.textContent=err.message;else message(err.message);}}',
 '$("#form").addEventListener("submit",e=>{e.preventDefault();acceptForm();});',
 '$("#form").addEventListener("click",e=>{if(e.target.closest("button[type=submit]")){e.preventDefault();acceptForm();}});',
 '$("#form").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing&&!e.repeat&&e.target.matches("input")&&!e.target.matches("[type=checkbox],[type=radio],[type=file]")){e.preventDefault();acceptForm();}});'
].join('\n'));

range('function saveMenu(){','function showNode(target)',[
 'function saveMenu(){modal("Сохранить контейнер","<p>Используйте штатную кнопку сохранения HTML_DBMS. M1-B сохраняет существующую историю.</p>");}',
 'function fileMenu(){modal("Проект",act("newProject","Новый проект","plus")+(model===null?"":act("projectTitle","Переименовать","edit")+act("copyProject","Копировать проект","file")+act("removeProject","Удалить проект","x")+act("studio","Выбрать проект","house")));}',
 'function unavailable(){message("Вне исследованного объёма M1-B");}',
 'function readImport(){unavailable();}'
].join('\n'));
range('  studio:studioPicker,recoverDraft:','  about:()=>modal(',[
 '  studio:studioPicker,files:fileMenu,save:saveMenu,projectTitle:()=>projectName(),',
 '  newProject:()=>projectName(true),copyProject:copyProjectForm,removeProject:removeProjectForm,demo:unavailable,import:unavailable,downloadHTML:unavailable,downloadJSON:unavailable,'
].join('\n'));
range('function projectName(create=false){','function eraseNode(){',[
 'function projectName(create=false){',
 '  modal(create?"Новый проект":"Название проекта",field("Название",textInput("title",create?"Новая электросистема":model.title)),commitButtons(create?"Создать":"Применить"),async()=>{',
 '    const title=val("title").trim();assert(str(title),"Введите название проекта.");',
 '    if(create)await addProject(id(),newProject(title));else await change(m=>{m.title=title;});closeDialog();',
 '  });',
 '}'
].join('\n'));
// Native HTML drag/drop starts but does not deliver drop inside the pinned opaque sandbox.
replace('draggable="true" class="device','class="device');
range("let dragging='';",'let portable=false;',[
 'let dragging=null;',
 'function clearPlacement(){document.querySelectorAll(".over").forEach(el=>el.classList.remove("over"));}',
 'document.addEventListener("pointerdown",e=>{const el=e.target.closest(".device");if(!el||e.button!==0||dragging||projectBusy)return;dragging={el,nid:el.dataset.node,pointer:e.pointerId,x:e.clientX,y:e.clientY,active:false};el.setPointerCapture(e.pointerId);});',
 'document.addEventListener("pointermove",e=>{const g=dragging;if(!g||g.pointer!==e.pointerId)return;if(!g.active&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<5)return;g.active=true;clearPlacement();document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-slot]")?.classList.add("over");});',
 'document.addEventListener("pointerup",async e=>{const g=dragging;if(!g||g.pointer!==e.pointerId)return;dragging=null;clearPlacement();if(g.el.hasPointerCapture(e.pointerId))g.el.releasePointerCapture(e.pointerId);if(!g.active)return;e.preventDefault();const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-slot]");if(!cell)return;try{await change(m=>{byId(m.nodes,g.nid).place={board:boardId,row:+cell.dataset.row,slot:+cell.dataset.slot};});selected=g.nid;render();}catch(err){message(err.message);}});',
 'for(const kind of ["pointercancel","lostpointercapture"])document.addEventListener(kind,e=>{if(dragging?.pointer===e.pointerId){dragging=null;clearPlacement();}});'
].join('\n'));
const oldStart=editor.indexOf('let portable=false;');assert(oldStart>0);
editor=editor.slice(0,oldStart)+[
 'function workspaceName(){return "HTML_DBMS";}',
 'async function loadProject(key){',
 '  assert(!projectBusy,"Транзакция уже выполняется");projectLock(true);',
 '  try{const head=await api.getHead(),projects=await api.read("/projects");',
 '    assert(dict(projects),"Некорректный словарь проектов");',
 '    for(const p of Object.values(projects))checkModel(p);',
 '    const chosen=key??Object.keys(projects).sort(keyCompare)[0]??null;assert(chosen===null||own(projects,chosen),"Проект отсутствует");',
 '    assert(await api.getHead()===head,"Устаревший HEAD");',
 '    if(chosen!==projectKey)requireRouteResolved();',
 '    persistState="HTML_DBMS";showProject(chosen,chosen===null?null:projects[chosen],head);',
 '  }finally{projectLock(false);}',
 '}',
 'async function studioPicker(){',
 '  assert(!projectBusy,"Транзакция уже выполняется");',
 '  projectLock(true);try{const projects=await readProjects(projectHead);',
 '    if(!Object.keys(projects).length){modal("AES Studio "+studioVersion,empty("Нет проектов.",act("newProject","Новый проект","plus","primary")));return;}',
 '    modal("AES Studio "+studioVersion,field("Проект",select("project",Object.keys(projects).sort(keyCompare).map(k=>opt(k,projects[k].title+" — "+k,projectKey)).join(""))),commitButtons("Открыть проект"),async()=>{const key=val("project");await loadProject(key);closeDialog();});',
 '  }finally{projectLock(false);}',
 '}',
 'async function start(){',
 '  document.querySelectorAll("[data-icon]").forEach(el=>{el.innerHTML=icon(el.dataset.icon);});$(".hamburger").innerHTML=icon("menu");',
 '  $("#release").textContent=studioVersion;$(".brand").setAttribute("aria-label","Версия студии "+studioVersion+" · выбрать проект");',
 '  $("#dialog").addEventListener("cancel",e=>{if(projectBusy)e.preventDefault();});',
 '  for(const kind of ["click","keydown","change","input","pointerdown","pointerup","pointermove","dragstart","drop"])document.addEventListener(kind,e=>{if(projectBusy){e.preventDefault();e.stopImmediatePropagation();}},true);',
 '  await loadProject();',
 '}'
].join('\n')+'\n';
code['editor.js']=editor;
const entry='export async function main(api,mount){\n'+
 'const css=document.createElement("style");css.textContent='+JSON.stringify(style)+';document.head.append(css);mount.innerHTML='+JSON.stringify(shell)+';\n'+
 files.map(n=>code[n]).join('\n')+
 '\nObject.assign(actions,{files:fileMenu,about:()=>modal("M2-A","<p>M2-A: единая асинхронная запись и операции проектов. Импорт/экспорт и внутристудийная история пока не приняты.</p>")});\nawait start();\n}\n';
assert(!/\b(?:AESDB|localStorage|newStore|preparePatch|genesis)\s*[.(]/.test(entry),'duplicate runtime storage');
assert(!entry.includes('AES/research-s5-c1b'));
const p=makeDemo(),q=makeDemo();q.title='Независимый проект';q.cables.c16.length=17;checkModel(p);checkModel(q);
const root={entry:{type:'application/javascript',export:'main',source:entry},settings:{units:'mm'},library:{sample:{name:'Synthetic'}},projects:Object.fromEntries([['P/2~x',p],['__proto__',q]])};
const base=fs.readFileSync(path.join(platform,'dist/html_dbms.html'));
// The accepted M1/M2-A host pin remains the default. M2-B is an explicit research-only witness.
const historyCandidate=process.argv[6]==='history-candidate';
assert(process.argv[6]===undefined||historyCandidate,'Unexpected host assembly mode');
assert.equal(createHash('sha256').update(base).digest('hex'),historyCandidate?
 'acea571efb5c3dcae5e129abc3a6a36814adde4ea38bd6a9c8c0ff108c9c38fb':
 'd55a5982a6d722b9654bf91f1499daa299f588bf96cbc840c46b3e9862948e75');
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
