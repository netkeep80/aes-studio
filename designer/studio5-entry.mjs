// S6-B: both entry and native operations share the subject gate.
import gate from './studio5-gate.cjs';
const VERSION='/*{{VERSION}}*/';
const own=(o,k)=>Object.hasOwn(o,k);
export const readProjects=gate.readView;
export function renameOperations(view,id,name){
 if(!own(view.projects,id)||typeof name!=='string')throw Error('Некорректное переименование');
 if(view.projects[id].name===name){gate.admitProject(view.projects[id]);return []}
 const candidate={...view.projects[id],name},ops=gate.planReplacement(view,id,candidate);
 return [ops[0],{op:'replace',path:ops[1].path+'/name',value:name}]
}
export async function renameProject(db,view,id,name){
 const head=view.head,operations=renameOperations(view,id,name);
 if(await db.getHead()!==head)throw Error('Ревизия изменилась; обновите список проектов');
 if(!operations.length)return {head};
 return db.patch(operations)
}
export async function main(db,mount){
 const el=(tag,id,text)=>{const n=document.createElement(tag);if(id)n.id=id;if(text!==undefined)n.textContent=text;return n};
 const heading=el('h1',null,'AES Studio '+VERSION),note=el('p',null,'Целевой редактор /5 · MPR-D · испытательный носитель, не инженерное заключение');
 const label=el('label',null,'Проект (имя и идентификатор) '),select=el('select','studio-project');label.htmlFor=select.id;
 const nameLabel=el('label',null,'Название проекта '),name=el('input','studio-name');nameLabel.htmlFor=name.id;
 const rename=el('button','studio-rename','Переименовать'),discard=el('button','studio-discard','Отменить правку'),refresh=el('button','studio-refresh','Обновить список');
 const actions=el('fieldset'),legend=el('legend',null,'Управление проектами'),idLabel=el('label',null,'Новый идентификатор '),newId=el('input','studio-new-id'),newNameLabel=el('label',null,'Название нового проекта '),newName=el('input','studio-new-name');
 idLabel.htmlFor=newId.id;newNameLabel.htmlFor=newName.id;
 const create=el('button','studio-create','Создать пустой проект'),copy=el('button','studio-copy','Копировать выбранный проект'),remove=el('button','studio-remove','Удалить выбранный проект');
 actions.append(legend,idLabel,newId,newNameLabel,newName,create,copy,remove);
 const transfer=el('fieldset'),transferTitle=el('legend',null,'Перенос проекта JSON');
 const exportButton=el('button','studio-export','Экспортировать выбранный проект в JSON'),exportInfo=el('p',null,'Имя файла: project.json. Перед скачиванием HTML_DBMS покажет содержимое для подтверждения.');
 const fileLabel=el('label',null,'Файл проекта JSON '),file=el('input','studio-import-file');file.type='file';file.accept='.json,application/json';fileLabel.htmlFor=file.id;
 const importInfo=el('p','studio-import-info','Файл не выбран'),targetLabel=el('label',null,'Идентификатор импортируемого проекта '),importId=el('input','studio-import-id');targetLabel.htmlFor=importId.id;
 const importButton=el('button','studio-import','Импортировать проект'),cancelImport=el('button','studio-import-cancel','Отменить импорт');
 transfer.append(transferTitle,exportButton,exportInfo,el('br'),fileLabel,file,importInfo,targetLabel,importId,importButton,cancelImport);
 const status=el('p','studio-status'),details=el('details'),summary=el('summary',null,'Документ выбранного проекта'),data=el('pre','studio-document');
 const editor=el('details'),editorTitle=el('summary',null,'Составная правка JSON'),raw=el('textarea','studio-edit-text'),apply=el('button','studio-apply-json','Проверить и применить JSON');
 raw.rows=16;raw.cols=72;raw.setAttribute('aria-label','JSON выбранного проекта');editor.append(editorTitle,raw,el('br'),apply);
 status.setAttribute('role','status');details.append(summary,data);
 mount.replaceChildren(heading,note,label,select,el('br'),nameLabel,name,rename,discard,refresh,actions,transfer,status,details,editor);
 let view=null,id=null,busy=false,staged=null;
 const selected=()=>view&&id!==null&&own(view.projects,id)?view.projects[id]:null;
 const serialized=()=>selected()?JSON.stringify(selected(),null,2):'';
 const nameDirty=()=>!!selected()&&name.value!==selected().name;
 const rawDirty=()=>!!selected()&&raw.value!==serialized();
 const dirty=()=>nameDirty()||rawDirty();
 function controls(){
  const p=selected();select.disabled=busy||!view||!Object.keys(view.projects).length;name.disabled=busy||!p||rawDirty();raw.disabled=busy||!p||nameDirty();
  rename.disabled=busy||!nameDirty()||rawDirty();apply.disabled=busy||!rawDirty()||nameDirty();discard.disabled=busy||!dirty();refresh.disabled=busy||dirty();
  newId.disabled=newName.disabled=busy||!view||dirty();
  create.disabled=busy||!view||dirty()||!newId.value.length;copy.disabled=create.disabled||!p;remove.disabled=busy||!p||dirty();
  exportButton.disabled=busy||!p||dirty();file.disabled=busy||!view||dirty();importId.disabled=busy||!view||dirty()||!staged;
  importButton.disabled=busy||!view||dirty()||!staged||!importId.value.length;cancelImport.disabled=busy||!staged
 }
 function show(){
  const p=selected();name.value=p?.name??'';data.textContent=serialized();raw.value=serialized();controls()
 }
 function render(){
  const keys=Object.keys(view.projects).sort();
  if(id===null||!own(view.projects,id))id=keys[0]??null;
  select.replaceChildren(...keys.map(k=>{const option=el('option',null,view.projects[k].name+' — '+k);option.value=k;return option}));
  if(id!==null)select.value=id;
  show()
 }
 async function load(){
  busy=true;controls();
  try{const next=await readProjects(db);view=next;render();status.textContent='Ревизия: '+view.head}
  catch(e){view=null;id=null;select.replaceChildren();show();status.textContent=String(e.message||e)}
  finally{busy=false;controls()}
 }
 select.onchange=()=>{
  if(dirty()){select.value=id;status.textContent='Сохраните или явно отмените правку проекта';return}
  id=select.value;show();status.textContent='Ревизия: '+view.head
 };
 name.oninput=raw.oninput=newId.oninput=newName.oninput=importId.oninput=controls;
 discard.onclick=()=>{show();status.textContent='Правка отменена'};
 refresh.onclick=()=>load();
 async function commit(operation,selectAfter=null,afterCommit=null){
  if(busy)return;
  busy=true;controls();
  try{
   const result=await operation();
   const next=await readProjects(db);
   if(next.head!==result.head)throw Error('Запись завершена, но выбрана другая ревизия; обновите список');
   view=next;if(selectAfter!==null)id=selectAfter;if(afterCommit!==null)afterCommit();render();status.textContent='Сохранено. Ревизия: '+view.head
  }catch(e){status.textContent=String(e.message||e)}
  finally{busy=false;controls()}
 }
 rename.onclick=()=>{if(nameDirty()&&!rawDirty())return commit(()=>renameProject(db,view,id,name.value))};
 apply.onclick=()=>{if(rawDirty()&&!nameDirty())return commit(()=>gate.replaceText(db,view,id,raw.value))};
 create.onclick=()=>{if(create.disabled)return;const target=newId.value;return commit(()=>gate.createProject(db,view,target,newName.value),target)};
 copy.onclick=()=>{if(copy.disabled)return;const target=newId.value,source=id;return commit(()=>gate.copyProject(db,view,source,target),target)};
 remove.onclick=()=>{if(remove.disabled)return;const target=id;return commit(()=>gate.removeProject(db,view,target))};
 function clearImport(){staged=null;file.value='';importId.value='';importInfo.textContent='Файл не выбран';controls()}
 exportButton.onclick=async()=>{
  if(exportButton.disabled)return;busy=true;controls();
  try{
   const text=await gate.exportProject(db,view,id),filename='project.json';
   const receipt=await db.exportJson(text,filename);
   if(receipt?.initiated!==true||receipt.filename!==filename||receipt.bytes!==new TextEncoder().encode(text).length)throw Error('Некорректное подтверждение экспорта');
   status.textContent='Скачивание инициировано. Ревизия: '+view.head
  }
  catch(e){status.textContent=String(e.message||e)}
  finally{busy=false;controls()}
 };
 file.onchange=async()=>{
  const selectedFile=file.files[0];clearImport();if(!selectedFile)return;
  busy=true;controls();
  try{
   const rawText=gate.decodeImport(new Uint8Array(await selectedFile.arrayBuffer())),parsed=gate.parseProject(rawText);
   staged={raw:rawText,id:parsed.id};importId.value=parsed.id;
   importInfo.textContent='Проект '+parsed.project.name+' — '+parsed.id+(own(view.projects,parsed.id)?'. Идентификатор занят: задайте новый свободный ключ.':'');
   status.textContent='Файл проверен. Для импорта подтвердите идентификатор.';
  }catch(e){status.textContent=String(e.message||e)}
  finally{busy=false;controls()}
 };
 cancelImport.onclick=()=>{clearImport();status.textContent='Импорт отменён'};
 importButton.onclick=()=>{if(importButton.disabled)return;const target=importId.value,rawText=staged.raw;return commit(()=>gate.importProject(db,view,rawText,target),target,clearImport)};
 await load()
}
