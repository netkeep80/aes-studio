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
 const heading=el('h1',null,'AES Studio '+VERSION),note=el('p',null,'Целевой редактор /5 · S6-B · испытательный носитель, не инженерное заключение');
 const label=el('label',null,'Проект (имя и идентификатор) '),select=el('select','studio-project');label.htmlFor=select.id;
 const nameLabel=el('label',null,'Название проекта '),name=el('input','studio-name');nameLabel.htmlFor=name.id;
 const rename=el('button','studio-rename','Переименовать'),discard=el('button','studio-discard','Отменить правку'),refresh=el('button','studio-refresh','Обновить список');
 const status=el('p','studio-status'),details=el('details'),summary=el('summary',null,'Документ выбранного проекта'),data=el('pre','studio-document');
 const editor=el('details'),editorTitle=el('summary',null,'Составная правка JSON'),raw=el('textarea','studio-edit-text'),apply=el('button','studio-apply-json','Проверить и применить JSON');
 raw.rows=16;raw.cols=72;raw.setAttribute('aria-label','JSON выбранного проекта');editor.append(editorTitle,raw,el('br'),apply);
 status.setAttribute('role','status');details.append(summary,data);
 mount.replaceChildren(heading,note,label,select,el('br'),nameLabel,name,rename,discard,refresh,status,details,editor);
 let view=null,id=null,busy=false;
 const selected=()=>view&&id!==null&&own(view.projects,id)?view.projects[id]:null;
 const serialized=()=>selected()?JSON.stringify(selected(),null,2):'';
 const nameDirty=()=>!!selected()&&name.value!==selected().name;
 const rawDirty=()=>!!selected()&&raw.value!==serialized();
 const dirty=()=>nameDirty()||rawDirty();
 function controls(){
  const p=selected();select.disabled=busy||!view||!Object.keys(view.projects).length;name.disabled=busy||!p||rawDirty();raw.disabled=busy||!p||nameDirty();
  rename.disabled=busy||!nameDirty()||rawDirty();apply.disabled=busy||!rawDirty()||nameDirty();discard.disabled=busy||!dirty();refresh.disabled=busy||dirty()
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
 name.oninput=raw.oninput=controls;
 discard.onclick=()=>{show();status.textContent='Правка отменена'};
 refresh.onclick=()=>load();
 async function commit(operation){
  if(busy)return;
  busy=true;controls();
  try{
   const result=await operation();
   const next=await readProjects(db);
   if(next.head!==result.head)throw Error('Запись завершена, но выбрана другая ревизия; обновите список');
   view=next;render();status.textContent='Сохранено. Ревизия: '+view.head
  }catch(e){status.textContent=String(e.message||e)}
  finally{busy=false;controls()}
 }
 rename.onclick=()=>{if(nameDirty()&&!rawDirty())return commit(()=>renameProject(db,view,id,name.value))};
 apply.onclick=()=>{if(rawDirty()&&!nameDirty())return commit(()=>gate.replaceText(db,view,id,raw.value))};
 await load()
}
