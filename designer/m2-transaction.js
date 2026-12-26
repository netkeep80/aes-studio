// M2-A: one native transaction boundary. Shared closure of the original GUI.
function sameJSON(a,b){
  if(a===b)return true;
  if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>own(b,k)&&sameJSON(a[k],b[k]));
}
function requireRouteResolved(){assert(!routeEdit,'Сохраните или отмените трассу перед сменой проекта.');}
function projectLock(value){
  projectBusy=value;mount.inert=value;$('#dialog').inert=value;
}
function showProject(key,value,head){
  const switched=projectKey!==key;
  projectKey=key;model=value;projectHead=head;
  if(switched||model===null){
    boardId='';selected='';focusLink='';networkBoard='*';networkMedium='*';zoom=1;trace=false;
    chosenBundle='';overviewSelection='';routeEdit=null;freeEdge='';selectedWire='';clearPin();
    diagramScene=null;diagramDrag=null;wiringGesture=null;dragging=null;
    page='board';document.body.classList.remove('menu');
  }
  if(model!==null)normalizeUI();
  render();
}
async function commitProjects(plan){
  assert(!projectBusy,'Транзакция уже выполняется');
  const head=projectHead;let reopen=false;projectLock(true);
  try{
    assert(await api.getHead()===head,'Устаревший HEAD');
    const prepared=await plan(head);if(!prepared)return;
    const {ops,selectedKey,expected}=prepared;
    if(selectedKey!==projectKey)requireRouteResolved();
    assert(await api.getHead()===head,'Устаревший HEAD');
    const result=await api.patch(ops);
    // A successful host response is the commit boundary. Never claim rollback
    // if later readback or rendering fails.
    projectHead=result.head;
    try{
      assert(await api.getHead()===projectHead,'HEAD изменился после записи');
      const actual=selectedKey===null?await api.read('/projects'):checkModel(await api.read(address('projects',selectedKey)));
      assert(await api.getHead()===projectHead&&sameJSON(actual,expected),'Несогласованный результат записи');
      persistState='Сохранено в HTML_DBMS';
      showProject(selectedKey,selectedKey===null?null:actual,projectHead);
    }catch(error){persistState='Требуется повторное открытие';reopen=true;throw Error('Транзакция записана; повторно откройте контейнер: '+error.message);}
  }finally{projectLock(reopen);}
}
async function change(fn,base=model){
  assert(!projectBusy,'Транзакция уже выполняется');assert(model!==null,'Проект не выбран');
  const before=clone(model),next=clone(base);fn(next);checkModel(next);
  const at=address('projects',projectKey);
  return commitProjects(()=>sameJSON(before,next)?null:({ops:[{op:'test',path:at,value:before},{op:'replace',path:at,value:next}],selectedKey:projectKey,expected:next}));
}
async function readProjects(head){
  assert(await api.getHead()===head,'Устаревший HEAD');
  const all=await api.read('/projects');assert(dict(all),'Некорректный словарь проектов');
  for(const p of Object.values(all))checkModel(p);
  assert(await api.getHead()===head&&(projectKey===null?Object.keys(all).length===0&&model===null:own(all,projectKey)&&sameJSON(all[projectKey],model)),'Устаревший проект');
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
      assert(key!==null&&own(all,key),'Проект не выбран');
      return {ops:[{op:'test',path:'/projects',value:all},{op:'remove',path:address('projects',key)}],selectedKey:other??null,expected:other===undefined?{}:all[other]};
    });
  });
}
function undo(){message('История доступна в штатном HTML_DBMS. Открытие старого IDH не является отменой записи; не перезаписывайте его successor.');}
