// S6-A: the released /5 sandbox is the sole persistence authority.
// No application storage, historical write, or generic subject admission in this slice.
const VERSION='/*{{VERSION}}*/',carrier='AES/research-s5-c1b';
const own=(o,k)=>Object.hasOwn(o,k),obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const ptr=k=>'/projects/'+k.replace(/~/g,'~0').replace(/\//g,'~1');
function projectsOf(v){
 if(!obj(v))throw Error('Некорректная коллекция проектов');
 for(const [id,p] of Object.entries(v)){
  if(!id.length||!obj(p)||p.format!==carrier||typeof p.name!=='string')throw Error('Неподдерживаемый носитель проекта: '+id);
 }
 return v
}
export async function readProjects(db){
 const head=await db.getHead(),projects=projectsOf(await db.read('/projects'));
 if(await db.getHead()!==head)throw Error('Ревизия изменилась во время чтения');
 return {head,projects}
}
export function renameOperations(view,id,name){
 const projects=projectsOf(view.projects);
 if(!own(projects,id)||typeof name!=='string')throw Error('Некорректное переименование');
 if(projects[id].name===name)return [];
 return [{op:'test',path:ptr(id),value:projects[id]},{op:'replace',path:ptr(id)+'/name',value:name}]
}
export async function renameProject(db,view,id,name){
 const operations=renameOperations(view,id,name);
 if(await db.getHead()!==view.head)throw Error('Ревизия изменилась; обновите список проектов');
 if(!operations.length)return {head:view.head};
 return db.patch(operations)
}
export async function main(db,mount){
 const el=(tag,id,text)=>{const n=document.createElement(tag);if(id)n.id=id;if(text!==undefined)n.textContent=text;return n};
 const heading=el('h1',null,'AES Studio '+VERSION),note=el('p',null,'Целевой редактор /5 · S6-A · испытательный носитель, не инженерное заключение');
 const label=el('label',null,'Проект (имя и идентификатор) '),select=el('select','studio-project');label.htmlFor=select.id;
 const nameLabel=el('label',null,'Название проекта '),name=el('input','studio-name');nameLabel.htmlFor=name.id;
 const rename=el('button','studio-rename','Переименовать'),discard=el('button','studio-discard','Отменить правку'),refresh=el('button','studio-refresh','Обновить список');
 const status=el('p','studio-status'),details=el('details'),summary=el('summary',null,'Документ выбранного проекта'),data=el('pre','studio-document');
 status.setAttribute('role','status');details.append(summary,data);
 mount.replaceChildren(heading,note,label,select,el('br'),nameLabel,name,rename,discard,refresh,status,details);
 let view=null,id=null,busy=false;
 const selected=()=>view&&id!==null&&own(view.projects,id)?view.projects[id]:null;
 const dirty=()=>!!selected()&&name.value!==selected().name;
 function controls(){
  const p=selected();select.disabled=busy||!view||!Object.keys(view.projects).length;name.disabled=busy||!p;
  rename.disabled=busy||!dirty();discard.disabled=busy||!dirty();refresh.disabled=busy||dirty()
 }
 function show(){
  const p=selected();name.value=p?.name??'';data.textContent=p?JSON.stringify(p,null,2):'';controls()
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
  catch(e){status.textContent=String(e.message||e)}
  finally{busy=false;controls()}
 }
 select.onchange=()=>{
  if(dirty()){select.value=id;status.textContent='Сохраните или явно отмените правку названия';return}
  id=select.value;show();status.textContent='Ревизия: '+view.head
 };
 name.oninput=controls;
 discard.onclick=()=>{show();status.textContent='Правка отменена'};
 refresh.onclick=()=>load();
 rename.onclick=async()=>{
  if(busy||!dirty())return;
  busy=true;controls();
  try{
   const result=await renameProject(db,view,id,name.value);
   const next=await readProjects(db);
   if(next.head!==result.head)throw Error('Запись завершена, но выбрана другая ревизия; обновите список');
   view=next;render();status.textContent='Сохранено. Ревизия: '+view.head
  }catch(e){status.textContent=String(e.message||e)}
  finally{busy=false;controls()}
 };
 await load()
}
