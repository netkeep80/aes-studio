// M2-A: one native transaction boundary. Shared closure of the original GUI.
function sameJSON(a,b){
  if(a===b)return true;
  if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>own(b,k)&&sameJSON(a[k],b[k]));
}
function projectLock(value){
  projectBusy=value;mount.inert=value;$('#dialog').inert=value;
}
async function commitProjects(plan){
  assert(!projectBusy,'Транзакция уже выполняется');
  const head=projectHead;let reopen=false;projectLock(true);
  try{
    assert(await api.getHead()===head,'Устаревший HEAD');
    const {ops,selectedKey,expected}=await plan(head);
    assert(await api.getHead()===head,'Устаревший HEAD');
    const result=await api.patch(ops);
    // A successful host response is the commit boundary. Never claim rollback
    // if later readback or rendering fails.
    projectHead=result.head;
    try{
      assert(await api.getHead()===projectHead,'HEAD изменился после записи');
      const actual=checkModel(await api.read(address('projects',selectedKey)));
      assert(await api.getHead()===projectHead&&sameJSON(actual,expected),'Несогласованный результат записи');
      const switched=projectKey!==selectedKey;model=actual;projectKey=selectedKey;persistState='Сохранено в HTML_DBMS';
      if(switched){boardId='';selected='';networkBoard='*';nav('board');}
      else{normalizeUI();render();}
    }catch(error){persistState='Требуется повторное открытие';reopen=true;throw Error('Транзакция записана; повторно откройте контейнер: '+error.message);}
  }finally{projectLock(reopen);}
}
async function change(fn,base=model){
  assert(!projectBusy,'Транзакция уже выполняется');
  const before=clone(model),next=clone(base);fn(next);checkModel(next);
  if(sameJSON(before,next))return;
  const at=address('projects',projectKey);
  return commitProjects(()=>({ops:[{op:'test',path:at,value:before},{op:'replace',path:at,value:next}],selectedKey:projectKey,expected:next}));
}
async function readProjects(head){
  assert(await api.getHead()===head,'Устаревший HEAD');
  const all=await api.read('/projects');assert(dict(all),'Некорректный словарь проектов');
  for(const p of Object.values(all))checkModel(p);
  assert(await api.getHead()===head&&sameJSON(all[projectKey],model),'Устаревший проект');
  return all;
}
async function addProject(key,project){
  checkModel(project);
  return commitProjects(async head=>{
    const all=await readProjects(head);assert(str(key)&&!own(all,key),'Ключ проекта занят');
    return {ops:[{op:'test',path:'/projects',value:all},{op:'add',path:address('projects',key),value:project}],selectedKey:key,expected:project};
  });
}
function copyProjectForm(){
  modal('Копировать проект',field('Название',textInput('title',model.title+' — копия')),commitButtons('Копировать'),async()=>{
    const title=val('title').trim();assert(str(title),'Введите название проекта');
    const copy=clone(model);copy.title=title;await addProject(id(),copy);closeDialog();
  });
}
function removeProjectForm(){
  confirmAction('Удалить проект?',model.title,'Удалить',async()=>{
    await commitProjects(async head=>{
      const all=await readProjects(head),key=projectKey,other=Object.keys(all).sort(keyCompare).find(k=>k!==key);
      assert(other!==undefined,'Удаление последнего проекта требует отдельного пустого состояния M2');
      return {ops:[{op:'test',path:'/projects',value:all},{op:'remove',path:address('projects',key)}],selectedKey:other,expected:all[other]};
    });
  });
}
function undo(){message('Выберите исторический IDH в штатной истории HTML_DBMS. Встроенный Undo/Redo пока не реализован.');}
