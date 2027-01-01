'use strict';
const glyphs={
  bolt:'m13 2-9 12h7l-1 8 10-13h-8z',folder:'M3 7V5h6l2 2h10v12H3z',down:'m6 9 6 6 6-6',download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',menu:'M3 6h18M3 12h18M3 18h18',
  box:'M4 3h16v18H4zM7 8h10M7 14h10M9 6v4m5-4v4m-5 2v4m5-4v4',net:'M9 3h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 8v4M5 16v-4h14v4',list:'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',plus:'M12 5v14M5 12h14',house:'m2 11 10-8 10 8M5 10v11h14V10M9 21v-7h6v7',pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0zM14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0',arrow:'m9 5 7 7-7 7',undo:'m8 4-5 5 5 5M3 9h11a6 6 0 0 1 0 12',redo:'m16 4 5 5-5 5m5-5H10a6 6 0 0 0 0 12',edit:'m4 16 12-12 4 4L8 20l-5 1zM13 7l4 4',
  rail:'M3 5h18M3 19h18M6 3v18m12-18v18M10 9h4v6h-4z',sliders:'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M8 3v6m5 0v6M6 15v6',chip:'M6 5h12v14H6zM9 2v3m6-3v3M9 19v3m6-3v3M3 8h3m-3 8h3m12-8h3m-3 8h3',link:'m10 14 4-4m-6 2-2 2a3 3 0 0 0 4 5l4-4m-4-6 4-4a3 3 0 0 1 5 4l-2 2',x:'m6 6 12 12M18 6 6 18',upload:'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4',file:'M5 3h9l5 5v13H5zM14 3v6h5',settings:'M4 7h16M4 17h16M8 4v6m8 4v6',info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v6m0-10v.1'
};
const icon = k => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[k]+'"/></svg>';
const esc = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = s => document.querySelector(s);
const act = (key,label,ico='',cls='',extra='') => '<button type="button" class="'+cls+'" data-act="'+key+'" '+extra+'>'+(ico?icon(ico):'')+esc(label)+'</button>';
const iconbtn = (key,label,k,extra='') => act(key,'',k,'iconbtn','title="'+label+'" aria-label="'+label+'" '+extra);
const opt = (v,label,selected) => '<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(label)+'</option>';
const empty = (text,btn='') => '<div class="empty">'+esc(text)+(btn?'<div>'+btn+'</div>':'')+'</div>';
const extraAttr = (name,value) => 'data-'+name+'="'+esc(value)+'"';
let model, page='board', boardId='', selected='', focusLink='', networkBoard='*', networkMedium='*', zoom=1, trace=false;
let persistState='', onSubmit=null, timer;
let projectKey=null, projectHead='', projectBusy=false;

function board(id=boardId){return byId(model.boards,id);}
function node(id=selected){return byId(model.nodes,id);}
function occupants(bid){return entries(model,'nodes').filter(([,n])=>n.place?.board===bid).sort(([,a],[,z])=>a.place.row-z.place.row || a.place.slot-z.place.slot);}
function incident(nid){return entries(model,'links').filter(([,l])=>l.from.node===nid || l.to.node===nid);}
function portName(end){return nodePorts(node(end.node),model)[end.port].label;}
function medium(l){return nodePorts(node(l.from.node),model)[l.from.port].medium;}
function message(t){$('#toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',4600);}
function normalizeUI(){
  if(!board())boardId=entries(model,'boards')[0]?.[0]||'';
  if(!node() || (page==='board' && node().place?.board!==boardId))selected=(page==='board' && board()?occupants(boardId)[0]?.[0]:'')||'';
  if(!own(model.links,focusLink))focusLink='';
  if(selectedWire&&!rawWire(selectedWire))selectedWire='';
  if(networkBoard!=='*' && networkBoard!=='!outside' && !board(networkBoard))networkBoard='*';
}
// One native transaction boundary. Shared closure of the original GUI.
function sameJSON(a,b){
  if(a===b)return true;
  if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>own(b,k)&&sameJSON(a[k],b[k]));
}
function requireRouteResolved(){assert(!routeEdit,'Сохраните или отмените трассу перед сменой проекта.');}
// The host alone grants writes. This flag only selects the presentation.
const sessionEdits=mount.dataset.editCollection==='projects';
let reportedHead,refreshPending=false;
function reportView(){
  if(!sessionEdits)return;
  const clean=!projectBusy&&!$('#dialog').open&&!routeEdit&&!dragging&&!wiringGesture&&!diagramDrag;
  const detail=clean&&!refreshPending?projectHead:null;
  if(detail!==reportedHead){
    reportedHead=detail;
    mount.dispatchEvent(new CustomEvent('dbview',{detail}));
  }
  if(clean&&refreshPending){
    refreshPending=false;
    loadProject(projectKey,true).catch(error=>message('Обновите контейнер. '+error.message));
  }
}
function projectLock(value){
  projectBusy=value;mount.inert=value;$('#dialog').inert=value;reportView();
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
async function projectAddition(head,key,project){
  checkModel(project);assert(str(key),'Укажите непустой ключ проекта до 160 символов.');
  const all=await readProjects(head);assert(!own(all,key),'Ключ проекта занят: '+JSON.stringify(key)+'. Выберите свободный ключ.');
  return {ops:[{op:'test',path:'/projects',value:all},{op:'add',path:address('projects',key),value:project}],selectedKey:key,expected:project};
}
async function addProject(key,project){
  return commitProjects(head=>projectAddition(head,key,project));
}
function importProjectForm(){
  requireRouteResolved();
  modal('Импорт проекта',field('JSON-файл AES/5 (до 8 МиБ)','<input name="file" type="file" accept=".json,application/json" required>',true)+
    field('Новый ключ (необязательно)',textInput('key','',160,false),true)+
    '<p>Если ключ занят или не подходит для нового проекта, укажите другой свободный ключ. Существующие проекты не заменяются. Внутренние данные импортируемого проекта сохраняются.</p>',
    commitButtons('Импортировать'),async()=>{
      const file=$('#form').elements.file.files[0],requested=val('key');
      assert(file,'Выберите JSON-файл.');
      await commitProjects(async head=>{
        requireRouteResolved();
        assert(file.size<=portableBytes,'Размер файла проекта превышает 8 МиБ.');
        const {key,value}=decodeProject(await file.arrayBuffer());
        // Blank means the exact source key; no trimming, normalization or
        // automatic renaming. Preserve the file and typed key on any refusal.
        return projectAddition(head,requested===''?key:requested,value);
      });
      closeDialog();message('Проект импортирован.');
    });
}
async function exportProject(){
  assert(!projectBusy&&model!==null,'Проект не выбран.');
  const head=projectHead,key=projectKey;projectLock(true);
  try{
    assert(await api.getHead()===head,'Устаревший HEAD');
    const actual=checkModel(await api.read(address('projects',key)));
    assert(await api.getHead()===head&&sameJSON(actual,model),'Устаревший проект');
    const result=await api.exportJson(encodeProject(key,actual),'aes-project.json');
    assert(result.initiated===true,'Экспорт не начат.');
    closeDialog();message('Скачивание JSON начато.');
  }finally{projectLock(false);}
}
function copyProjectForm(){
  modal('Копировать проект',field('Название',textInput('title',model.title+' — копия')),commitButtons('Копировать'),async()=>{
    const title=val('title').trim();assert(str(title),'Введите название проекта');
    const copy=clone(model);copy.title=title;await addProject(id(),copy);closeDialog();
  });
}
function removeProjectForm(){
  const remove=async()=>{
    await commitProjects(async head=>{
      const all=await readProjects(head),key=projectKey,other=Object.keys(all).sort(keyCompare).find(k=>k!==key);
      assert(key!==null&&own(all,key),'Проект не выбран');
      return {ops:[{op:'test',path:'/projects',value:all},{op:'remove',path:address('projects',key)}],selectedKey:other??null,expected:other===undefined?{}:all[other]};
    });
  };
  if(sessionEdits)return remove().then(closeDialog);
  confirmAction('Удалить проект?',model.title,'Удалить',remove);
}

function nav(next){freeEdge='';routeEdit=null;selectedWire='';clearPin();page=next;focusLink='';trace=false;document.body.classList.remove('menu');normalizeUI();render();}
function side(){
  let boards=entries(model,'boards').map(([bid,b])=>'<button class="boardnav '+(page==='board'&&bid===boardId?'on':'')+'" data-board="'+esc(bid)+'">'+icon('box')+'<span>'+esc(b.name)+'<small>'+esc(b.tag)+'</small></span></button>').join('');
  return '<div class="sideheading">Проект</div>'+act('projectTitle',model.title,'house','projectcard')+
   '<div class="sideheading">Рабочая область</div>'+[['overview','План объектов','house'],['board','Конструктор щита','rail'],['network','Сеть связей','net'],['calc','Расчёты','bolt'],['inventory','Ведомость','list']].map(([key,title,k])=>act('nav',title,k,'navbtn '+(page===key?'on':''),extraAttr('page',key))).join('')+
   '<div class="sideblock"><div class="sideheading">Щиты проекта '+act('addBoard','','plus','sideadd','aria-label="Добавить щит" title="Добавить щит"')+'</div>'+boards+'</div><div class="sidefoot">'+act('about','О модели','info')+'</div>';
}
function crumb(t){return '<div class="crumb">'+icon('house')+'<button class="workspacecrumb" data-act="studio">'+workspaceName()+'</button>'+icon('arrow')+esc(t)+'<div class="right">'+iconbtn('undo','Отменить в панели HTML_DBMS','undo','disabled')+iconbtn('redo','Повторить в панели HTML_DBMS','redo','disabled')+'</div></div>';}
function heading(k,title,meta,actions){return '<div class="heading"><div><div class="kicker">'+esc(k)+'</div><h1>'+esc(title)+'</h1><div class="meta">'+meta+'</div></div><div class="actions">'+actions+'</div></div>';}
function deviceFace(n,svgTerminals=false){
  const row=side=>'<div class="termrow">'+(svgTerminals?'':terminalEntries(nodeSpec(n,model)).filter(([,t])=>t.entry?.side===side).map(([key,t])=>'<i class="terminal" style="left:'+(100*t.entry.x)+'%" title="'+esc(key)+'"></i>').join(''))+'</div>';
  return row('top')+'<span class="face"><b>'+esc(n.tag)+'</b><small>'+esc(n.rating||kinds[n.kind??"custom"][1])+'</small></span><i class="toggle"></i>'+row('bottom');
}
function cabinet(b,ns){
  let rows='';
  for(let r=1;r<=b.rows;r++){
    const devices=ns.filter(([,n])=>n.place.row===r),used=devices.reduce((s,[,n])=>s+nodeSpec(n,model).width,0);
    let nums='',cells='';
    for(let s=1;s<=b.slots;s++){
      nums+='<span>'+String(s).padStart(2,'0')+'</span>';
      if(!devices.some(([,n])=>s>=n.place.slot&&s<n.place.slot+nodeSpec(n,model).width)) cells+='<button class="emptycell" data-slot="'+s+'" data-row="'+r+'" style="grid-column:'+s+'" title="Добавить в позицию '+s+'" aria-label="Рейка '+r+', добавить в позицию '+s+'"></button>';
    }
    for(const [nid,n] of devices){
      const k=kinds[n.kind??"custom"];
      cells+='<button class="device tone-'+k[3]+(selected===nid?' selected':'')+'" data-node="'+esc(nid)+'" data-kind="'+(n.kind??"module")+'" style="grid-column:'+n.place.slot+' / span '+nodeSpec(n,model).width+'" title="'+esc(n.tag+' · '+n.name)+'" aria-label="'+esc(n.tag+' · '+n.name)+'" aria-pressed="'+(nid===selected)+'">'+deviceFace(n)+'</button>';
    }
    rows+='<div class="railblock"><div class="railcap"><b>DIN '+String(r).padStart(2,'0')+'</b><span>'+used+' / '+b.slots+' M</span></div><div class="railscroll"><div class="slotnums">'+nums+'</div><div class="rail"><div class="dinbar"></div>'+cells+'</div></div></div>';
  }
  return '<div class="paper"><div class="cabinet" style="--slots:'+b.slots+';--pitch:clamp(30px,3.25vw,53px)">'+['tl','tr','bl','br'].map(c=>'<i class="corner '+c+'"></i>').join('')+rows+'</div></div>';
}
function legend(){return '<div class="legend"><span class="tone-blue">Автомат</span><span class="tone-green">Дифзащита</span><span class="tone-orange">АВР / DC</span><span class="tone-violet">Автоматика</span></div>';}
function inspector(nid){
  const n=node(nid);
  const top='<div class="panelhead"><h2>'+icon('sliders')+'Инспектор</h2></div>';
  if(!n)return '<aside class="panel inspector">'+top+empty('Выберите устройство.')+'</aside>';
  const k=kinds[n.kind??"custom"],p=n.place,links=incident(nid);
  const props=[...(n.power?[['Расчётный ток',numberText(loadCurrent(n.power))+' А']]:[]),['Маркировка',n.rating||'—'],['Размещение',p?board(p.board).tag:(n.location||'Вне щита')],...(p?[['Рейка / место',p.row+' / '+p.slot],['Ширина',nodeSpec(n,model).width+' М']]:[]),['Связей',links.length]];
  return '<aside class="panel inspector">'+top+'<div class="identity"><span class="idicon">'+icon('chip')+'</span><div><b>'+esc(n.tag)+'</b><small>'+esc(n.type??k[0])+'</small></div></div>'+(n.name!==(n.type??k[0])?'<p class="insname">'+esc(n.name)+'</p>':'')+'<dl class="props">'+props.map(([a,b])=>'<dt>'+a+'</dt><dd>'+esc(b)+'</dd>').join('')+'</dl><div class="insbuttons">'+act('editNode','Свойства','edit')+act('addLink','Соединить','link')+'</div><div class="related"><div class="eyebrow">Смежные устройства</div>'+links.slice(0,3).map(([,l])=>{const otherKey=l.from.node===nid?l.to.node:l.from.node,other=node(otherKey);return act('inspectRelated',other.tag+' · '+other.name,'link','linkchip',extraAttr('target',otherKey));}).join('')+(links.length>3?act('showNet','Все связи ('+links.length+')','net','linkchip'):'')+(!links.length?'<p>Связей пока нет.</p>':'')+'</div></aside>';
}
function table(ns,all=false){return '<div class="scroll"><table class="data"><thead><tr><th>Код</th><th>Устройство</th><th>Тип</th><th>'+(all?'Размещение':'DIN / место')+'</th><th>Ширина</th></tr></thead><tbody>'+ns.map(([nid,n])=>{const k=kinds[n.kind??"custom"],p=n.place;return '<tr data-node="'+esc(nid)+'" class="'+(nid===selected?'selected':'')+'"><td><button class="tablebtn tag swatch tone-'+k[3]+'" data-node="'+esc(nid)+'">'+esc(n.tag)+'</button></td><td>'+esc(n.name)+'</td><td>'+esc(n.type??k[0])+'</td><td class="unit">'+(p?(all?esc(board(p.board).tag)+' · ':'')+p.row+' / '+p.slot:esc(n.location||'Вне щита'))+'</td><td class="unit">'+(nodeSpec(n,model).width?nodeSpec(n,model).width+' М':'—')+'</td></tr>';}).join('')+'</tbody></table></div>';}
function boardPage(){
  const b=board();if(!b)return crumb('Конструктор щита')+heading('Компоновка','Щиты проекта','Добавьте первый щит и задайте размеры реек.',act('addBoard','Добавить щит','plus','primary'));
  const ns=occupants(boardId),total=b.rows*b.slots,used=ns.reduce((v,[,n])=>v+nodeSpec(n,model).width,0);
  return crumb('Конструктор щита')+heading(b.tag,b.name,icon('pin')+esc(b.location||'Место не указано')+' <b>·</b> '+b.rows+' × '+b.slots+' мод. <b>·</b> Свободно '+(total-used)+' М',act('editBoard','Щит','settings')+act('addNode','Устройство','plus','primary'))+
    tabs([['wiring','Проводка'],['placement','Перестановка аппаратов']],boardMode,'boardMode')+'<div class="workspace"><section class="panel"><div class="panelhead"><h2>'+icon('rail')+(boardMode==='wiring'?'Проводка щита':'Компоновка щита')+'</h2><div class="capacity"><i style="--fill:'+used/total*100+'%"></i>'+used+' / '+total+' М</div></div>'+(boardMode==='wiring'?wireDrawing(ns,entries(model,'links').filter(([,l])=>node(l.from.node).place?.board===boardId||node(l.to.node).place?.board===boardId),boardId)+routeControls()+panelWireList(boardId):cabinet(b,ns)+legend())+'</section>'+(boardMode==='wiring'&&selectedWire?wireInspector(rawWire(selectedWire)):inspector(selected))+'</div><section class="panel tablepanel"><div class="panelhead"><h2>Устройства щита <span class="count">'+ns.length+'</span></h2></div>'+(ns.length?table(ns):empty('Добавьте устройство в свободную позицию.'))+'</section>';
}
function render(){
  reportView();
  $('[data-act="tools"]').disabled=model===null;
  if(model===null){$("#side").innerHTML='<div class="sideheading">Проекты</div>';$("#main").innerHTML=heading("HTML_DBMS","Нет проектов","Создайте первый проект.",act("newProject","Новый проект","plus","primary")+act("importProject","Импортировать JSON","upload"));$("#savestate").textContent=persistState;return;}
  const previous=$('.netcanvas,.boarddrawing,.mapscroll');
  const position=previous?[previous.scrollLeft,previous.scrollTop]:[0,0];
  $('#side').innerHTML=side();$('#main').innerHTML=page==='board'?boardPage():page==='network'?networkPage():page==='overview'?overviewPage():page==='calc'?calculationPage():inventoryPage();
  const canvas=$('.netcanvas,.boarddrawing,.mapscroll');if(canvas)canvas.scrollTo(...position);
  $('#savestate').textContent=persistState;$('#savestate').className=['Только в памяти','Конфликт вкладок'].includes(persistState)?'warn':'';
}
function boardOptions(value){return opt('*','Весь проект',value)+entries(model,'boards').map(([bid,b])=>opt(bid,b.tag+' · '+b.name,value)).join('')+opt('!outside','Вне щитов',value);}
function inventoryPage(){
  const ns=entries(model,'nodes').filter(([,n])=>networkBoard==='*'||(n.place?.board||'!outside')===networkBoard);
  return crumb('Ведомость')+heading('Оборудование','Ведомость проекта',amount(count(model.boards),'щит','щита','щитов')+' · '+projectCounts(),act('addNode','Устройство','plus','primary'))+
    tabs([['devices','Оборудование'],['wires','Провода и кабели']],inventoryMode,'stockMode')+'<div class="filters"><label>Размещение <select id="boardfilter">'+boardOptions(networkBoard)+'</select></label></div>'+(inventoryMode==='wires'?cableInventory():'<section class="panel"><div class="panelhead"><h2>Оборудование <span class="count">'+ns.length+'</span></h2></div>'+(ns.length?table(ns,true):empty('По этому фильтру устройств нет.'))+'</section>');
}
function connectedSet(start,ls){
  const visited=new Set([start]), pending=[start], neighbors=new Map();
  for(const [,l] of ls){if(!neighbors.has(l.from.node))neighbors.set(l.from.node,[]);neighbors.get(l.from.node).push(l.to.node);}
  while(pending.length){for(const next of neighbors.get(pending.pop())||[]){if(!visited.has(next)){visited.add(next);pending.push(next);}}}
  return visited;
}
function amount(n,one,few,many){
  const mod=n%10,teen=n%100>=11 && n%100<=14;
  return n+' '+(!teen&&mod===1?one:!teen&&mod>=2&&mod<=4?few:many);
}
function projectCounts(){
  return amount(count(model.nodes),'устройство','устройства','устройств')+' · '+amount(count(model.links),'связь','связи','связей');
}
function networkPage(){
  const all=networkBoard==='*',within=n=>all||(n.place?.board||'!outside')===networkBoard;
  const ls=entries(model,'links').filter(([,l])=>(networkMedium==='*'||medium(l)===networkMedium)&&(within(node(l.from.node))||within(node(l.to.node))));
  const linked=new Set(ls.flatMap(([,l])=>[l.from.node,l.to.node]));
  const ns=entries(model,'nodes').filter(([nid,n])=>linked.has(nid)||(within(n)&&networkMedium==='*'));
  const rows=ls.map(([lid,l])=>'<tr data-link="'+esc(lid)+'" class="'+(lid===focusLink?'selected':'')+'"><td><button class="tablebtn tag" data-link="'+esc(lid)+'">'+esc(medium(l))+'</button></td><td>'+esc(node(l.from.node).tag+' · '+portName(l.from))+'</td><td>'+esc(node(l.to.node).tag+' · '+portName(l.to))+'</td><td>'+esc(l.label||'—')+'</td></tr>').join('');
  const free=netMode==='free',scene=free?freeScene(ns,ls):null,edge=scene?.edges.find(e=>e.key===freeEdge);
  const drawing=free?'<div class="netcanvas">'+diagramSvg(scene)+'</div>':wireDrawing(ns,ls);
  const details=edge?'<aside class="panel mapdetail"><h2>'+esc(edge.wire?'Провод':'Связь')+'</h2>'+(edge.wire?wirePalette({wire:edge.wire,link:edge.l,wireKey:edge.wireKey,linkKey:edge.linkKey}):act('addWireTo','Добавить провод','plus','',extraAttr('id',edge.linkKey)))+routeTools('free',edge)+'</aside>':inspector(selected);
  const wireRows=scene?.edges.map(e=>'<tr><td>'+act('selectFree',e.wire?.name||'Без провода','','tablebtn tag',extraAttr('id',e.key))+'</td><td>'+esc(e.a.n.tag+' · '+(e.wire?(e.wire.a??'не назначена'):portName(e.l.from)))+'</td><td>'+esc(e.b.n.tag+' · '+(e.wire?(e.wire.b??'не назначена'):portName(e.l.to)))+'</td><td>'+esc(e.wire?coreColors[e.wire.color][0]:'—')+'</td></tr>').join('');
  return crumb('Сеть связей')+heading('Топология','Сеть связей',projectCounts(),act('addNode','Устройство','plus')+act('addLink','Связь','link','primary'))+
  tabs([['columns','По группам'],['free','Свободная сеть']],netMode,'networkMode')+'<div class="filters"><label>Область <select id="boardfilter">'+boardOptions(networkBoard)+'</select></label><label>Линии <select id="mediumfilter">'+['*','AC','DC','CTRL','PE'].map(k=>opt(k,k==='*'?'Все типы':mediumName[k],networkMedium)).join('')+'</select></label></div>'+
  '<div class="workspace"><section class="panel"><div class="panelhead"><h2>'+icon('net')+'Условная схема связей</h2><div class="actions">'+act('fit','Вписать','','fit')+act('zoomOut','−','','iconbtn','aria-label="Уменьшить"')+'<span class="micro">'+Math.round(zoom*100)+'%</span>'+act('zoomIn','+','','iconbtn','aria-label="Увеличить"')+'</div></div>'+drawing+(free?'<div class="wirehint">Перемещайте устройства и участки проводов. Для нового провода соедините функциональные порты; физические клеммы задаются отдельно.</div>':'<div class="legend netlegend"><span class="tone-blue">AC</span><span class="tone-orange">DC</span><span class="tone-violet">Управление</span>'+act('trace',trace?'Снять подсветку':'Пути от устройства','net','',node()?'':'disabled')+'</div>')+'</section>'+details+'</div>'+
  '<section class="panel tablepanel"><div class="panelhead"><h2>'+(free?'Провода и связи':'Соединения')+' <span class="count">'+(free?scene.edges.length:ls.length)+'</span></h2></div>'+(ls.length?'<div class="scroll"><table class="data"><thead><tr><th>'+(free?'Провод':'Тип')+'</th><th>Откуда</th><th>Куда</th><th>'+(free?'Цвет жилы':'Кабель / метка')+'</th></tr></thead><tbody>'+(free?wireRows:rows)+'</tbody></table></div>':empty('Связей в этой области пока нет.'))+'</section>';
}
let dialogLifetime=new AbortController(),formInitial;
// A transient snapshot of the actual controls, taken after initialization.
// Compare display values, not normalized strings reconstructed from the model.
const controlValue=el=>el.type==='checkbox'?el.checked:el.value;
function captureForm(){formInitial=new Map([...$('#form').querySelectorAll('input,select,textarea')].map(el=>[el,controlValue(el)]));}
function formChanged(...controls){return controls.some(c=>{const el=typeof c==='string'?$('#form').elements.namedItem(c):c;return !formInitial.has(el)||formInitial.get(el)!==controlValue(el);});}
// Start from the admitted native record: untouched fields (including absence)
// are never materialized by the representation of the form.
function readFields(base,fields){
  const result={...base};
  for(const [key,[controls,read]] of Object.entries(fields))if(base==null||formChanged(...controls))result[key]=read();
  return result;
}
const textField=k=>[[k],()=>val(k).trim()];
const valueField=k=>[[k],()=>val(k)];
const intField=k=>[[k],()=>+val(k)];
function modal(title,body,footer='',submit=null){
  dialogLifetime.abort();dialogLifetime=new AbortController();
  const d=$('#dialog');onSubmit=submit;$('#form').innerHTML='<div class="dialoghead"><h2>'+esc(title)+'</h2>'+iconbtn('close','Закрыть','x')+'</div><div class="dialogbody">'+body+'</div><div class="formerror" role="alert"></div>'+(footer?'<div class="dialogfoot">'+footer+'</div>':'');
  if(!d.open)d.showModal();captureForm();
}
const closeDialog=()=>$('#dialog').close();
const commitButtons=(text='Применить',remove='')=>(remove?act(remove,'Удалить','','danger'):'')+act('close','Отмена')+'<button type="submit" class="primary">'+esc(text)+'</button>';
const field = (title,formControl,wide=false)=>'<label class="field '+(wide?'wide':'')+'">'+title+formControl+'</label>';
const textInput=(name,value,max=160,required=true)=>'<input name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'" '+(required?'required':'')+'>';
const numberInput=(name,value,min,max)=>'<input name="'+name+'" type="number" value="'+value+'" min="'+min+'" max="'+max+'" step="1" required>';
const select=(name,opts)=>'<select name="'+name+'">'+opts+'</select>';
const val=k=>$('#form').elements.namedItem(k).value;
function confirmAction(title,explain,accept,callback){
  modal(title,'<p>'+esc(explain)+'</p>',commitButtons(accept),async()=>{await callback();closeDialog();});
}
function boardForm(edit=false){
  const bid=edit?boardId:id(),b=edit?board():{tag:'ЩР-'+String(count(model.boards)+1).padStart(2,'0'),name:'Новый щит',location:'',rows:2,slots:12};
  modal(edit?'Свойства щита':'Добавить щит','<div class="fields">'+field('Название',textInput('name',b.name),true)+field('Обозначение',textInput('tag',b.tag,32))+field('Расположение',textInput('location',b.location,500,false))+areaField(b.area)+field('DIN-реек',numberInput('rows',b.rows,1,12))+field('Мест на рейке',numberInput('slots',b.slots,1,48))+'</div>',commitButtons(edit?'Применить':'Добавить щит',edit?'deleteBoard':''),async()=>{
    const updated=readFields(edit?b:null,{area:valueField('area'),name:textField('name'),tag:textField('tag'),location:textField('location'),rows:intField('rows'),slots:intField('slots')});
    await change(m=>setEntity(m,'boards',bid,updated));
    boardId=bid;nav('board');closeDialog();
  });
}
function nextTag(kind){const prefix=kinds[kind][1];let i=1;const tags=new Set(Object.values(model.nodes).map(n=>n.tag));while(tags.has(prefix+i))i++;return prefix+i;}
function portRow(key='',p={label:'',medium:'AC',dir:'in'}) {
  return '<div class="portrow"><input aria-label="ID порта" placeholder="ID" required maxlength="31" value="'+esc(key)+'"><input aria-label="Название порта" placeholder="Название" required maxlength="60" value="'+esc(p.label)+'"><select aria-label="Среда порта">'+Object.keys(mediumName).map(k=>opt(k,k,p.medium)).join('')+'</select><select aria-label="Направление порта">'+[['in','Вход'],['out','Выход'],['both','Оба']].map(([k,t])=>opt(k,t,p.dir)).join('')+'</select>'+iconbtn('removePort','Убрать порт','x')+'</div>';
}
function terminalRow(key='',t={ports:{},entry:null}){
  return '<div class="terminalrow"><input aria-label="Ключ клеммы" required maxlength="80" value="'+esc(key)+'"><input aria-label="Ключи портов (через пробел)" value="'+esc(Object.keys(t.ports).sort().join(' '))+'"><select aria-label="Сторона ввода">'+[['','Не задана'],['top','Сверху'],['bottom','Снизу']].map(([k,v])=>opt(k,v,t.entry?.side||'')).join('')+'</select><input aria-label="Координата ввода" type="number" min="0" max="1" step="any" value="'+(t.entry?.x??'')+'">'+iconbtn('removeTerminal','Убрать клемму','x')+'</div>';
}
// The same control readers serve original devices and local type declarations.
function readPortRows(original){
  const result=Object.create(null);
  for(const row of $('#form').querySelectorAll('.portrow')){
    const [key,label,md,dir]=row.querySelectorAll('input,select'),k=key.value.trim();
    assert(!own(result,k),'ID порта должен быть уникальным.');
    result[k]=readFields(original?byId(original,formInitial.get(key)):null,{label:[[label],()=>label.value.trim()],medium:[[md],()=>md.value],dir:[[dir],()=>dir.value]});
  }
  return result;
}
function readTerminalRows(original){
  const result=Object.create(null);
  for(const row of $('#form').querySelectorAll('.terminalrow')){
    const [key,ports,side,x]=row.querySelectorAll('input,select'),k=key.value;
    assert(!own(result,k),'Ключ клеммы должен быть уникальным.');
    result[k]=readFields(original?byId(original,formInitial.get(key)):null,{
      ports:[[ports],()=>Object.fromEntries(ports.value.trim().split(/\s+/).filter(Boolean).map(p=>[p,true]))],
      entry:[[side,x],()=>{assert(!side.value||x.value!=='','Укажите координату ввода.');return side.value?{x:+x.value,side:side.value}:null;}]
    });
  }
  return result;
}
// One occurrence is edited at a time. Navigation reads only the immediately
// declared children. An open value form never changes the shared definition.
function occurrenceMenu(ref){
  const t=resolveOccurrence(model,ref),parts=Object.keys(t.parts??{}).sort(keyCompare);
  const fields=Object.entries(t.parameters??{}).map(([k,d])=>{
    const v=occurrenceValue(model,ref,k),explicit=own(byId(model.overrides??{},ref)??{},k);
    return act('overrideValue',k+' · '+(v===null?'неизвестно':v+' '+d.unit)+(explicit?' · задано здесь':''),'edit','',extraAttr('id',k)+ ' '+extraAttr('ref',ref));
  });
  const path=addressParts(ref);
  modal('Состав и параметры','<p>'+esc(ref)+' · '+esc(t.name)+'</p>'+
    (fields.join('')||'<p>Параметры не объявлены.</p>')+
    parts.map(k=>act('occurrence',k+' · '+t.parts[k].type,'arrow','',extraAttr('id',ref+address('parts',k)))).join(''),
    (path.length>2?act('occurrence','К родителю','','',extraAttr('id',address(...path.slice(0,-2)))):'')+act('close','Закрыть'));
}
function scalarInput(text){
  const value=parsePortableJSON(text);
  assert(value===null||scalarNumber(value),'Требуется число или null.');
  return value;
}
function overrideForm(ref,k){
  const d=resolveOccurrence(model,ref+address('parameters',k),'parameters');
  const current=byId(model.overrides??{},ref)??{};
  modal('Значение экземпляра','<p>'+esc(ref)+' · '+esc(k)+' ('+esc(d.unit)+'), '+d.min+' … '+d.max+'</p>'+
    field('Значение'+(d.nullable?' или null':'')+' · пусто для наследования',textInput('override',own(current,k)?String(current[k]):'',80,false))+
    '<p>Сейчас действует '+esc(String(occurrenceValue(model,ref,k)))+'</p>',commitButtons('Применить'),async()=>{
      const raw=val('override');
      await change(m=>{
        if(raw!==''){
          m.overrides??={};
          m.overrides[ref]={...byId(m.overrides,ref),[k]:scalarInput(raw)};
        }else if(own(current,k)){
          delete m.overrides[ref][k];
          if(!count(m.overrides[ref]))delete m.overrides[ref];
          if(!count(m.overrides))delete m.overrides;
        }
      });
      closeDialog();
    });
}
function typeImpact(key){
  if(key===null)return '';
  const affected=[];
  function visit(type,ref){
    if(type===key)affected.push(ref);
    else for(const [k,p] of Object.entries(model.moduleTypes[type].parts??{}))visit(p.type,ref+address('parts',k));
  }
  for(const [nid,n] of Object.entries(model.nodes))if(own(n,'type'))visit(n.type,address('nodes',nid));
  return '<details class="wide"><summary>Затронутые вхождения · '+affected.length+'</summary>'+
    affected.sort(keyCompare).map(ref=>'<p>'+esc(ref)+'</p>').join('')+'</details>';
}
function scalarRow(group,k='',v=null){
  const cell=(label,x,max=80)=>field(label,'<input required maxlength="'+max+'" value="'+esc(x)+'">');
  const body=group==='assignments'?
    cell('Часть',k)+cell('Параметр части',v?.name)+cell('Число, null или /parameters/ключ',dict(v?.value)?v.value.from:v?String(v.value):'',180):
    cell('Ключ',k)+cell('Величина',v?.quantity)+cell('Единица',v?.unit,40)+cell('Минимум',v?.min)+cell('Максимум',v?.max)+
    cell('По умолчанию',v?String(v.default):'')+field('Разрешить null','<input type="checkbox" '+(v?.nullable?'checked':'')+'>')+cell('Источник',v?.source,160);
  return '<div class="scalarrow fields">'+body+iconbtn('removeScalar','Убрать строку','x')+'</div>';
}
function scalarFields(t){
  const section=(group,label,rows)=>'<fieldset class="wide"><legend>'+label+'</legend><div data-scalars="'+group+'">'+rows.join('')+'</div>'+
    act('addScalar','Добавить','plus','',extraAttr('group',group))+'</fieldset>';
  return section('parameters','Скалярные параметры',Object.entries(t?.parameters??{}).map(([k,v])=>scalarRow('parameters',k,v)))+
    section('assignments','Назначения частям',Object.entries(t?.parts??{}).flatMap(([k,p])=>
      Object.entries(p.parameters??{}).map(([name,value])=>scalarRow('assignments',k,{name,value}))));
}
function readScalars(t,rec){
  const params=Object.create(null);
  for(const row of $('#form [data-scalars=parameters]').children){
    const [key,q,u,lo,hi,def,nullable,source]=row.querySelectorAll('input'),k=key.value;
    assert(!own(params,k),'Ключ параметра уже используется.');
    const old=byId(t?.parameters??{},formInitial.get(key));
    params[k]=readFields(old,{quantity:[[q],()=>q.value],unit:[[u],()=>u.value],source:[[source],()=>source.value],
      min:[[lo],()=>scalarInput(lo.value)],max:[[hi],()=>scalarInput(hi.value)],default:[[def],()=>scalarInput(def.value)],nullable:[[nullable],()=>nullable.checked]});
  }
  if(count(params))rec.parameters=params;else delete rec.parameters;
  for(const row of $('#form [data-scalars=assignments]').children){
    const [part,k,raw]=[...row.querySelectorAll('input')].map(e=>e.value);
    const p=byId(rec.parts??{},part);assert(p,'Не найдена часть '+part);
    p.parameters??=Object.create(null);
    assert(!own(p.parameters,k),'Повторное назначение параметра.');
    p.parameters[k]=raw.startsWith('/')?{from:raw}:scalarInput(raw);
  }
}
function typeList(){
  requireRouteResolved();
  const types=model.moduleTypes??{};
  modal('Локальные типы проекта','<p>Область правки: '+esc(model.title)+'. Изменения типа действуют на все его вхождения в этом проекте.</p>'+
    entries(model,'nodes').filter(([,n])=>own(n,'type')).map(([nid,n])=>act('occurrence',n.tag+' · '+n.type+' · состав и параметры','sliders','',extraAttr('id',address('nodes',nid)))).join('')+
    (count(types)?'<div class="scroll"><table class="data"><thead><tr><th>Ключ</th><th>Название</th><th>Части</th><th></th></tr></thead><tbody>'+
    Object.keys(types).sort(keyCompare).map(k=>'<tr><td>'+esc(k)+'</td><td>'+esc(types[k].name)+'</td><td>'+count(types[k].parts??{})+'</td><td>'+act('instantiate','Добавить в проект','plus','',extraAttr('id',k))+act('typeEdit','Править','edit','',extraAttr('id',k))+act('typeDelete','Удалить','','danger',extraAttr('id',k))+'</td></tr>').join('')+'</tbody></table></div>':empty('Нет локальных типов.')),
    act('close','Закрыть')+act('typeNew','Создать тип','plus','primary'));
}
const typeGroups={parts:'Непосредственные части',fixed:'Фиксированные отношения',bindings:'Граничные связи',wires:'Внутренние провода'};
function typeRow(group,key='',value=null){
  const input=(label,v,max=80)=>'<input aria-label="'+label+'" placeholder="'+label+'" required maxlength="'+max+'" value="'+esc(v)+'">';
  let fields=input(group==='bindings'?'Своя клемма':'Локальный ключ',key);
  if(group==='parts'){
    const types=model.moduleTypes??{};
    fields+='<select aria-label="Локальный тип" required>'+opt('','Выберите тип',value?.type??'')+Object.keys(types).sort(keyCompare).map(k=>opt(k,k,value?.type)).join('')+'</select>';
  }else if(group==='bindings')fields+=input('Дочерняя клемма',value??'',350);
  else fields+=input('Конец a',value?.a??'',350)+input('Конец b',value?.b??'',350);
  return '<div class="typerow fields">'+fields+iconbtn('typeRemoveRow','Убрать строку','x')+'</div>';
}
function typeForm(key=null){
  requireRouteResolved();
  const types=model.moduleTypes??{},t=key===null?null:byId(types,key);
  assert(key===null||t,'Не найден локальный тип.');
  const groups=Object.entries(typeGroups).map(([group,label])=>{
    const rows=Object.entries(t?.[group]??{}).flatMap(([k,v])=>group==='bindings'?Object.keys(v).sort(keyCompare).map(ref=>typeRow(group,k,ref)):[typeRow(group,k,v)]);
    return '<fieldset class="wide"><legend>'+label+'</legend><div data-typegroup="'+group+'">'+rows.join('')+'</div>'+act('typeAddRow','Добавить','plus','',extraAttr('group',group))+'</fieldset>';
  }).join('');
  modal(key===null?'Новый локальный тип':'Локальный тип '+key,
    '<p>Область правки: локальное определение проекта '+esc(model.title)+'. Отношения задаются явно; совпадение порта не создаёт проводимости.</p><div class="fields">'+
    typeImpact(key)+(key===null?field('Ключ типа',textInput('typeKey','',80),true):'')+
    field('Название',textInput('name',t?.name??''),true)+field('Ширина, модулей',numberInput('width',t?.width??1,0,48))+
    '<fieldset class="wide"><legend>Порты</legend><div class="portlist">'+Object.entries(t?.ports??{}).map(([k,p])=>portRow(k,p)).join('')+'</div>'+act('addPort','Порт','plus')+'</fieldset>'+
    '<fieldset class="wide"><legend>Физические клеммы</legend><p>Ключ, порты через пробел, сторона и доля ширины фасада (0–1).</p><div class="terminallist">'+Object.entries(t?.terminals??{}).map(([k,v])=>terminalRow(k,v)).join('')+'</div>'+act('addTerminal','Клемма','plus')+'</fieldset>'+
    '<p class="wide">Адрес своей клеммы: /terminals/a. Адрес клеммы части K: /parts/K/terminals/a. Внутри ключа / кодируется ~1, а ~ — ~0.</p>'+groups+scalarFields(t)+'</div>',
    commitButtons('Сохранить тип'),async()=>{
      const k=key??val('typeKey');
      assert(key!==null||!own(types,k),'Ключ типа занят.');
      const rec=readFields(t,{name:textField('name'),width:intField('width')});
      rec.ports=readPortRows(t?.ports);rec.terminals=readTerminalRows(t?.terminals);
      for(const group of Object.keys(typeGroups)){
        const map=Object.create(null);
        for(const row of $('#form [data-typegroup="'+group+'"]').querySelectorAll('.typerow')){
          const [k,a,b]=[...row.querySelectorAll('input,select')].map(e=>e.value);
          if(group==='bindings'){
            if(!own(map,k))map[k]=Object.create(null);
            assert(!own(map[k],a),'Повторная граничная связь.');map[k][a]=true;
          }else{
            assert(!own(map,k),'Локальный ключ должен быть уникальным.');
            map[k]=group==='parts'?{type:a}:{a,b};
          }
        }
        if(count(map))rec[group]=map;else delete rec[group];
      }
      readScalars(t,rec);
      await change(m=>{
        if(!own(m,'moduleTypes'))m.moduleTypes=Object.create(null);
        Object.defineProperty(m.moduleTypes,k,{value:rec,enumerable:true,writable:true,configurable:true});
      });
      closeDialog();
    });
}
function deleteType(key){
  confirmAction('Удалить локальный тип?',key,'Удалить',()=>change(m=>{
    delete m.moduleTypes[key];
    if(!count(m.moduleTypes))delete m.moduleTypes;
  }));
}
function nodeForm(edit=false,at=null,type=null){
  const nid=edit?selected:id(),n=edit?node():null, initialKind=n?.kind||(page==='board'?'breaker':'load');
  type=n?.type??type;
  const spec=type===null?null:byId(model.moduleTypes,type);
  const initialBoard=spec?.width===0?'':n?(n.place?.board||''):(page==='board'?boardId:'');
  let p=at||n?.place||(initialBoard?vacancy(model,initialBoard,spec?.width??kinds[initialKind][2]):null);
  modal(edit?'Свойства устройства':'Добавить устройство','<div class="fields">'+
    (spec?'<p class="wide">Экземпляр типа '+esc(type)+' · '+esc(spec.name)+'</p>'+(!edit?field('Ключ экземпляра',textInput('instanceKey',nid,80),true):''):
    field('Тип',select('kind',Object.entries(kinds).map(([code,k])=>opt(code,k[0],initialKind)).join('')),true))+field('Обозначение',textInput('tag',n?.tag||nextTag(spec?'custom':initialKind),32))+field('Маркировка',textInput('rating',n?.rating||'',80,false))+
    field('Название',textInput('name',n?.name||(spec?'':kinds[initialKind][0])),true)+field('Размещение',select('board',opt('','Вне щита',initialBoard)+entries(model,'boards').map(([bid,b])=>opt(bid,b.tag+' · '+b.name,initialBoard)).join('')),true)+
    field('Ширина, модулей',numberInput('width',spec?.width??n?.width??kinds[initialKind][2],0,48))+field('DIN-рейка',numberInput('row',p?.row||1,1,12))+field('Первое место',numberInput('slot',p?.slot||1,1,48))+
    field('Место в доме',textInput('location',n?.location||'',500,false),true)+areaField(n?.area)+powerFields(n)+
    (spec?'':'<fieldset class="customports wide"><legend>Порты устройства</legend><div class="portlist">'+(n?.kind==='custom'?portEntries(n,model):Object.entries(kinds.custom[4])).map(([k,p])=>portRow(k,p)).join('')+'</div>'+act('addPort','Порт','plus')+'</fieldset>'+
    '<fieldset class="customports wide"><legend>Физические клеммы</legend><p>Ключ, порты через пробел, сторона и доля ширины фасада (0–1). Неизвестный ввод оставьте незаданным.</p><div class="terminallist">'+(n?terminalEntries(nodeSpec(n,model)).map(([k,t])=>terminalRow(k,t)).join(''):'')+'</div>'+act('addTerminal','Клемма','plus')+'</fieldset>')+
    field('Примечание', '<textarea name="note" maxlength="500" rows="2">'+esc(n?.note||'')+'</textarea>',true)+'</div>',commitButtons(edit?'Применить':'Добавить',edit?'deleteNode':''),async()=>{
      const rec=readFields(n,{
        ...(spec?{}:{kind:valueField('kind'),width:intField('width')}),tag:textField('tag'),name:textField('name'),rating:textField('rating'),note:textField('note'),
        place:[['board','row','slot'],()=>val('board')?{board:val('board'),row:+val('row'),slot:+val('slot')}:null],
        location:textField('location'),area:valueField('area'),
        power:[['powerRole','powerMode','volts','watts','pf'],()=>readPower(n?.power)]
      });
      if(spec)rec.type=type;
      else{
        if(rec.kind==='custom')rec.ports=readPortRows(n?.kind==='custom'?n.ports:null);
        else delete rec.ports;
        rec.terminals=readTerminalRows(n?.terminals);
      }
      const key=spec&&!edit?val('instanceKey'):nid;
      assert(edit||!own(model.nodes,key),'Ключ экземпляра занят.');
      await change(m=>setEntity(m,'nodes',key,rec));
      selected=key;if(page==='board'){if(rec.place)boardId=rec.place.board;else page='inventory';}normalizeUI();render();closeDialog();
    });
  const f=$('#form').elements;
  function placement(auto){
    if(spec){f.width.readOnly=true;f.board.disabled=spec.width===0;}
    else{const custom=$('.customports');custom.hidden=f.kind.value!=='custom';custom.disabled=custom.hidden;}
    const b=board(f.board.value);for(const key of ['row','slot'])f[key].disabled=!b;
    f.width.min=b?1:0;if(!b)return;
    f.row.max=b.rows;f.slot.max=b.slots;
    if(+f.width.value===0)f.width.value=1;
    if(auto){const place=vacancy(model,f.board.value,+f.width.value,edit?nid:undefined);f.row.value=place?.row||1;f.slot.value=place?.slot||1;}
  }
  if(!spec)f.kind.onchange=()=>{const k=kinds[f.kind.value];if(!edit){f.tag.value=nextTag(f.kind.value);f.name.value=k[0];}f.width.value=k[2];if(!k[2])f.board.value='';placement(!at);};
  f.board.onchange=()=>placement(true);placement(false);captureForm();
}
function linkForm(existingKey=null){
  if(count(model.nodes)<2){message('Для связи нужны два устройства.');return;}
  const orig=existingKey?byId(model.links,existingKey):null, candidates=(dir,md=null,exclude='')=>entries(model,'nodes').flatMap(([nid,n])=>portEntries(n,model).filter(([key,p])=>nid!==exclude&&(p.dir===dir||p.dir==='both')&&(!md||p.medium===md)).map(([key,p])=>({node:nid,port:key,medium:p.medium,title:n.tag+' · '+n.name+' / '+p.label+' ('+p.medium+')'})));
  const rep=e=>e.node+':'+e.port, origins=candidates('out');
  const prefer=orig?.from||origins.find(e=>e.node===selected)||origins.find(e=>candidates('in',e.medium,e.node).some(t=>t.node===selected))||origins[0];
  if(!prefer){message('У устройств пока нет выходных портов.');return;}
  modal(orig?'Свойства связи':'Соединить устройства',field('Откуда',select('from',origins.map(e=>opt(rep(e),e.title,rep(prefer))).join('')))+field('Куда',select('to',''))+field('Кабель / метка',textInput('label',orig?.label||'',500,false))+(orig?wiresList(existingKey,orig):''),commitButtons(orig?'Применить':'Создать связь',orig?'deleteLink':''),async()=>{
    const parse=s=>{const [node,port]=s.split(':');return {node,port};};
    assert(val('to'),'Нет совместимого входа. Добавьте подходящее устройство.');
    const l=readFields(orig,{from:[['from'],()=>parse(val('from'))],to:[['to'],()=>parse(val('to'))],label:textField('label')});
    await change(m=>{if(orig){
      const same=rep(orig.from)===rep(l.from)&&rep(orig.to)===rep(l.to);
      if(!same && count(orig.wires))throw Error('Сначала перенесите или удалите физические провода этой связи.');
      Object.assign(byId(m.links,existingKey),l);
    }else setEntity(m,'links',id(),{...l,wires:{}});});closeDialog();message('Связь сохранена.');
  });
  const f=$('#form').elements;
  function destinations(){const src=origins.find(e=>rep(e)===f.from.value),dest=candidates('in',src.medium,src.node);const target=orig?.to||dest.find(e=>e.node===selected)||dest[0];
    f.to.innerHTML=dest.length?dest.map(e=>opt(rep(e),e.title,rep(target))).join(''):'<option value="">Нет совместимого входа</option>';}
  f.from.onchange=destinations;destinations();captureForm();
}
function projectName(create=false){
  modal(create?"Новый проект":"Название проекта",field("Название",textInput("title",create?"Новая электросистема":model.title)),commitButtons(create?"Создать":"Применить"),async()=>{
    const title=create||formChanged("title")?val("title").trim():model.title;assert(str(title),"Введите название проекта.");
    if(create)await addProject(id(),newProject(title));else await change(m=>{m.title=title;});closeDialog();
  });
}
function eraseNode(){
  const nid=selected,n=node(),lines=incident(nid).length;
  confirmAction('Удалить '+n.tag+'?',n.name+'. Будут удалены устройство и его связи ('+lines+').','Удалить',()=>change(m=>{
    for(const s of [...Object.values(m.cables),...physicalRows(m).map(r=>r.wire)])if(s.design&&own(s.design.members,nid))s.design.members={};
    if(m.overrides){
      for(const ref of Object.keys(m.overrides))if(addressParts(ref)[1]===nid)delete m.overrides[ref];
      if(!count(m.overrides))delete m.overrides;
    }
    removeEntity(m,'nodes',nid);for(const [lid,l] of entries(m,'links'))if(l.from.node===nid||l.to.node===nid)removeEntity(m,'links',lid);
  }));
}
function eraseBoard(){
  const bid=boardId,b=board(),count=occupants(bid).length;
  confirmAction('Удалить '+b.tag+'?','Устройства ('+count+') перейдут в раздел «Вне щитов». Все связи оборудования сохранятся.','Удалить щит',()=>change(m=>{
    removeEntity(m,'boards',bid);for(const n of Object.values(m.nodes))if(n.place?.board===bid){n.place=null;n.area=b.area||n.area||'';}
  }));
}
function saveMenu(){modal("Сохранить контейнер","<p>Используйте штатную кнопку сохранения HTML_DBMS. Весь контейнер сохраняется вместе с историей.</p>");}
function fileMenu(){
  const info=model===null?null:portablePayload(projectKey,model);
  const limit='<p>Перенос JSON: до 8 МиБ ('+portableBytes+' Б). '+(info===null?'':('Размер проекта: '+info.bytes+' Б.'+(info.bytes>portableBytes?' Экспорт недоступен; данные в HTML_DBMS сохранены.':'')))+'</p>';
  modal("Проект",limit+act("newProject","Новый проект","plus")+act("importProject","Импортировать JSON","upload")+(info===null?"":act("exportProject","Экспортировать JSON","download","",info.bytes>portableBytes?"disabled":"")+act("projectTitle","Переименовать","edit")+act("copyProject","Копировать проект","file")+act("removeProject","Удалить проект","x")+act("studio","Выбрать проект","house")));
}
function showNode(target){
  const n=node(target);if(!n)return;freeEdge='';routeEdit=null;selectedWire='';selected=target;focusLink='';
  if(page==='inventory'){nodeForm(true);return;}
  if(page==='board' && !n.place){networkBoard='*';networkMedium='*';nav('network');return;}
  if(page==='board')boardId=n.place.board;
  render();
}
const actions={
  menu:()=>document.body.classList.toggle('menu'),close:closeDialog,nav:el=>nav(el.dataset.page),
  addBoard:()=>boardForm(),editBoard:()=>boardForm(true),deleteBoard:eraseBoard,
  addNode:()=>nodeForm(),editNode:()=>nodeForm(true),deleteNode:eraseNode,addLink:()=>linkForm(),
  deleteLink:()=>{const lid=focusLink,l=byId(model.links,lid);if(l)confirmAction('Удалить связь?',node(l.from.node).tag+' → '+node(l.to.node).tag,'Удалить',()=>change(m=>{removeEntity(m,'links',lid);}));},
  inspectRelated:el=>showNode(el.dataset.target),showNet:()=>{networkBoard='*';networkMedium='*';nav('network');},
  fit:()=>{const canvas=$('.netcanvas'),drawing=canvas?.querySelector('svg');if(drawing){zoom=Math.min(1.6,Math.max(.05,(canvas.clientWidth-2)/drawing.viewBox.baseVal.width));render();$('.netcanvas').scrollTo(0,0);}},
  zoomIn:()=>{zoom=Math.min(1.6,Math.round((zoom+.15)*100)/100);render();},zoomOut:()=>{zoom=Math.max(.05,Math.round((zoom-.15)*100)/100);render();},
  trace:()=>{trace=!trace;render();if(trace)message('Подсвечены достижимые узлы по направлениям связей. Положение контактов не учитывается.');},
  occurrence:el=>occurrenceMenu(el.dataset.id),
  overrideValue:el=>overrideForm(el.dataset.ref,el.dataset.id),
  addScalar:el=>$('#form [data-scalars="'+el.dataset.group+'"]').insertAdjacentHTML('beforeend',scalarRow(el.dataset.group)),
  removeScalar:el=>el.closest('.scalarrow').remove(),
  instantiate:el=>nodeForm(false,null,el.dataset.id),
  typeList,typeNew:()=>typeForm(),typeEdit:el=>typeForm(el.dataset.id),typeDelete:el=>deleteType(el.dataset.id),
  typeAddRow:el=>$('#form [data-typegroup="'+el.dataset.group+'"]').insertAdjacentHTML('beforeend',typeRow(el.dataset.group)),
  typeRemoveRow:el=>el.closest('.typerow').remove(),
  addPort:()=>$('.portlist').insertAdjacentHTML('beforeend',portRow()),
  removePort:el=>el.closest('.portrow').remove(),
  addTerminal:()=>$('.terminallist').insertAdjacentHTML('beforeend',terminalRow()),
  removeTerminal:el=>el.closest('.terminalrow').remove(),
  studio:studioPicker,files:fileMenu,save:saveMenu,projectTitle:()=>projectName(),
  newProject:()=>projectName(true),copyProject:copyProjectForm,removeProject:removeProjectForm,importProject:importProjectForm,exportProject,
  about:()=>modal('О модели','<p><b>Контрольный редактор AES Studio.</b> В этой сборке редактирование щитов, размещения оборудования и связей использует формат AES/5. В режиме перестановки нажмите свободное место для добавления аппарата. Переносите аппараты мышью или укажите щит, рейку и место в свойствах.</p><p>Сеть связей условная, не является физическим фасадом. Проводка щита показывает только назначенные физические концы с известной геометрией. План группирует кабели по назначению. Расчёты в этом редакторе предварительные; демонстрационные данные не являются монтажной документацией.</p><p>Правки подтверждаются штатной транзакцией HTML_DBMS/5. Отмена и повтор доступны в панели HTML_DBMS. Сохраните весь контейнер штатной кнопкой HTML_DBMS.</p><p>Нативное многопроектное хранение AES/5. Импорт и экспорт отдельного проекта используют JSON-файл AES/5; экспорт выдаёт текущую сохранённую ревизию, без черновиков и общей истории. Сведения о ходе работ: <a href="https://github.com/netkeep80/aes-studio/issues/2" target="_blank" rel="noopener noreferrer">Issue #2</a>.</p>')
};
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-act],[data-board],[data-slot],[data-node],[data-link]');if(!el||projectBusy)return; if(model===null&&!['menu','files','save','studio','newProject','importProject','close','about'].includes(el.dataset.act))return;
  try{
    if(el.dataset.act){await actions[el.dataset.act]?.(el);return;}
    if(el.dataset.board){routeEdit=null;boardId=el.dataset.board;selected='';nav('board');return;}
    if(el.dataset.slot){nodeForm(false,{board:boardId,row:+el.dataset.row,slot:+el.dataset.slot});return;}
    if(el.dataset.node){showNode(el.dataset.node);return;}
    if(el.dataset.link){focusLink=el.dataset.link;linkForm(focusLink);}
  }catch(err){const target=$('#form .formerror');if($('#dialog').open && target)target.textContent=err.message;else message(err.message);}
});
document.addEventListener('keydown',e=>{
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('g[data-node][role="button"]')){e.preventDefault();showNode(e.target.dataset.node);}
  if($('#dialog').open||e.target.closest('input,textarea,select'))return;
  if(e.key==='Escape')document.body.classList.remove('menu');
});
document.addEventListener('change',e=>{
  if(e.target.id==='boardfilter'){networkBoard=e.target.value;selected='';trace=false;render();}
  if(e.target.id==='mediumfilter'){networkMedium=e.target.value;selected='';trace=false;render();}
});
async function acceptForm(){const form=$("#form");if(projectBusy||!form.reportValidity())return;try{await onSubmit?.();}catch(err){const error=form.querySelector(".formerror");if(error&&$("#dialog").open)error.textContent=err.message;else message(err.message);}}
$("#form").addEventListener("submit",e=>{e.preventDefault();acceptForm();});
$("#form").addEventListener("click",e=>{if(e.target.closest("button[type=submit]")){e.preventDefault();acceptForm();}});
$("#form").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing&&!e.repeat&&e.target.matches("input")&&!e.target.matches("[type=checkbox],[type=radio],[type=file]")){e.preventDefault();acceptForm();}});
let dragging=null;
function clearPlacement(){document.querySelectorAll(".over").forEach(el=>el.classList.remove("over"));}
document.addEventListener("pointerdown",e=>{const el=e.target.closest(".device");if(!el||e.button!==0||dragging||projectBusy)return;dragging={el,nid:el.dataset.node,pointer:e.pointerId,x:e.clientX,y:e.clientY,active:false};el.setPointerCapture(e.pointerId);});
document.addEventListener("pointermove",e=>{const g=dragging;if(!g||g.pointer!==e.pointerId)return;if(!g.active&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<5)return;g.active=true;clearPlacement();document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-slot]")?.classList.add("over");});
document.addEventListener("pointerup",async e=>{const g=dragging;if(!g||g.pointer!==e.pointerId)return;dragging=null;clearPlacement();if(g.el.hasPointerCapture(e.pointerId))g.el.releasePointerCapture(e.pointerId);if(!g.active)return;e.preventDefault();const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-slot]");if(!cell)return;try{await change(m=>{byId(m.nodes,g.nid).place={board:boardId,row:+cell.dataset.row,slot:+cell.dataset.slot};});selected=g.nid;render();}catch(err){message(err.message);}});
for(const kind of ["pointercancel","lostpointercapture"])document.addEventListener(kind,e=>{if(dragging?.pointer===e.pointerId){dragging=null;clearPlacement();}});
function workspaceName(){return "HTML_DBMS";}
async function loadProject(key,historyChange=false){
  assert(!projectBusy,"Транзакция уже выполняется");projectLock(true);
  try{const head=await api.getHead(),projects=await api.read("/projects");
    assert(dict(projects),"Некорректный словарь проектов");
    for(const p of Object.values(projects))checkModel(p);
    if(historyChange&&!own(projects,key))key=null;
    const chosen=key??Object.keys(projects).sort(keyCompare)[0]??null;assert(chosen===null||own(projects,chosen),"Проект отсутствует");
    assert(await api.getHead()===head,"Устаревший HEAD");
    if(chosen!==projectKey)requireRouteResolved();
    persistState="HTML_DBMS";showProject(chosen,chosen===null?null:projects[chosen],head);
  }finally{projectLock(false);}
}
async function studioPicker(){
  assert(!projectBusy,"Транзакция уже выполняется");
  projectLock(true);try{const projects=await readProjects(projectHead);
    if(!Object.keys(projects).length){modal("AES Studio "+studioVersion,empty("Нет проектов.",act("newProject","Новый проект","plus","primary")+act("importProject","Импортировать JSON","upload")));return;}
    modal("AES Studio "+studioVersion,field("Проект",select("project","")),commitButtons("Открыть проект"),async()=>{const key=val("project");await loadProject(key);closeDialog();});
    // Native JSON keys may contain CR, LF or NUL. The HTML tokenizer would
    // normalize attribute text. Set exact values through DOM properties.
    const picker=$('#form').elements.namedItem('project');
    for(const k of Object.keys(projects).sort(keyCompare))picker.add(new Option(projects[k].title+' — '+JSON.stringify(k),k,k===projectKey,k===projectKey));
  }finally{projectLock(false);}
}
async function start(){
  document.querySelectorAll("[data-icon]").forEach(el=>{el.innerHTML=icon(el.dataset.icon);});$(".hamburger").innerHTML=icon("menu");
  $("#release").textContent=studioVersion;$(".brand").setAttribute("aria-label","Версия студии "+studioVersion+" · выбрать проект");
  $("#dialog").addEventListener("cancel",e=>{if(projectBusy)e.preventDefault();});
  for(const kind of ["click","keydown","change","input","pointerdown","pointerup","pointermove","dragstart","drop"])document.addEventListener(kind,e=>{if(projectBusy){e.preventDefault();e.stopImmediatePropagation();}},true);
  if(sessionEdits){
    new MutationObserver(reportView).observe($('#dialog'),{attributes:true,attributeFilter:['open']});
    for(const kind of ['pointerdown','pointerup','pointercancel','lostpointercapture'])
      document.addEventListener(kind,reportView);
    mount.addEventListener('dbchange',()=>{refreshPending=true;reportView();});
  }
  await loadProject();
}
