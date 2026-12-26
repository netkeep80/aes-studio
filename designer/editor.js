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
let past=[], future=[], storageKey='', diskValue=null, persistState='', onSubmit=null, timer;
const studioVersion='/*{{VERSION}}*/', demoEdition='wiring-1';
let demoWorkspace=false, previousDraft=null;
const pristine='<!doctype html>\n'+document.documentElement.outerHTML;
function board(id=boardId){return byId(model.boards,id);}
function node(id=selected){return byId(model.nodes,id);}
function occupants(bid){return entries(model,'nodes').filter(([,n])=>n.place?.board===bid).sort(([,a],[,z])=>a.place.row-z.place.row || a.place.slot-z.place.slot);}
function incident(nid){return entries(model,'links').filter(([,l])=>l.from.node===nid || l.to.node===nid);}
function portName(end){return nodePorts(node(end.node))[end.port].label;}
function medium(l){return nodePorts(node(l.from.node))[l.from.port].medium;}
function message(t){$('#toast').textContent=t;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',4600);}
function normalizeUI(){
  if(!board())boardId=entries(model,'boards')[0]?.[0]||'';
  if(!node() || (page==='board' && node().place?.board!==boardId))selected=(page==='board' && board()?occupants(boardId)[0]?.[0]:'')||'';
  if(!own(model.links,focusLink))focusLink='';
  if(selectedWire&&!rawWire(selectedWire))selectedWire='';
  if(networkBoard!=='*' && networkBoard!=='!outside' && !board(networkBoard))networkBoard='*';
}
function persist(){
  if(portable){persistState='Изменения в памяти';return;}
  try{if(localStorage.getItem(storageKey)!==diskValue)throw Error('Другая вкладка изменила проект. Скачайте свою версию.');
    if(diskValue!==null&&previousDraft===diskValue)localStorage.setItem(storageKey+':recovery',diskValue);
    const data=JSON.stringify(model);localStorage.setItem(storageKey,data);diskValue=data;persistState='Сохранено локально';
  }catch(e){persistState=e.message.includes('вкладка')?'Конфликт вкладок':'Только в памяти';message(e.message.includes('вкладка')?e.message:'Автосохранение недоступно. Скачайте проект.');}
}
function change(fn, base=model){
  const next=clone(base);fn(next);checkModel(next);
  past.push(model);if(past.length>60)past.shift();future=[];model=next;persist();normalizeUI();render();
}
function undo(redo=false){routeEdit=null;const from=redo?future:past,to=redo?past:future;if(!from.length)return;to.push(model);model=from.pop();persist();normalizeUI();render();}
function nav(next){freeEdge='';routeEdit=null;selectedWire='';clearPin();page=next;focusLink='';trace=false;document.body.classList.remove('menu');normalizeUI();render();}
function side(){
  let boards=entries(model,'boards').map(([bid,b])=>'<button class="boardnav '+(page==='board'&&bid===boardId?'on':'')+'" data-board="'+esc(bid)+'">'+icon('box')+'<span>'+esc(b.name)+'<small>'+esc(b.tag)+'</small></span></button>').join('');
  return '<div class="sideheading">Проект</div>'+act('projectTitle',model.title,'house','projectcard')+
   '<div class="sideheading">Рабочая область</div>'+[['overview','План объектов','house'],['board','Конструктор щита','rail'],['network','Сеть связей','net'],['calc','Расчёты','bolt'],['inventory','Ведомость','list']].map(([key,title,k])=>act('nav',title,k,'navbtn '+(page===key?'on':''),extraAttr('page',key))).join('')+
   '<div class="sideblock"><div class="sideheading">Щиты проекта '+act('addBoard','','plus','sideadd','aria-label="Добавить щит" title="Добавить щит"')+'</div>'+boards+'</div><div class="sidefoot">'+act('about','О модели','info')+'</div>';
}
function crumb(t){return '<div class="crumb">'+icon('house')+'<button class="workspacecrumb" data-act="studio">'+workspaceName()+'</button>'+icon('arrow')+esc(t)+'<div class="right">'+iconbtn('undo','Отменить','undo',past.length?'':'disabled')+iconbtn('redo','Повторить','redo',future.length?'':'disabled')+'</div></div>';}
function heading(k,title,meta,actions){return '<div class="heading"><div><div class="kicker">'+esc(k)+'</div><h1>'+esc(title)+'</h1><div class="meta">'+meta+'</div></div><div class="actions">'+actions+'</div></div>';}
function deviceFace(n,svgTerminals=false){
  const row=side=>'<div class="termrow">'+(svgTerminals?'':terminalEntries(n).filter(([,t])=>t.entry?.side===side).map(([key,t])=>'<i class="terminal" style="left:'+(100*t.entry.x)+'%" title="'+esc(key)+'"></i>').join(''))+'</div>';
  return row('top')+'<span class="face"><b>'+esc(n.tag)+'</b><small>'+esc(n.rating||kinds[n.kind][1])+'</small></span><i class="toggle"></i>'+row('bottom');
}
function cabinet(b,ns){
  let rows='';
  for(let r=1;r<=b.rows;r++){
    const devices=ns.filter(([,n])=>n.place.row===r),used=devices.reduce((s,[,n])=>s+n.width,0);
    let nums='',cells='';
    for(let s=1;s<=b.slots;s++){
      nums+='<span>'+String(s).padStart(2,'0')+'</span>';
      if(!devices.some(([,n])=>s>=n.place.slot&&s<n.place.slot+n.width)) cells+='<button class="emptycell" data-slot="'+s+'" data-row="'+r+'" style="grid-column:'+s+'" title="Добавить в позицию '+s+'" aria-label="Рейка '+r+', добавить в позицию '+s+'"></button>';
    }
    for(const [nid,n] of devices){
      const k=kinds[n.kind];
      cells+='<button draggable="true" class="device tone-'+k[3]+(selected===nid?' selected':'')+'" data-node="'+esc(nid)+'" data-kind="'+n.kind+'" style="grid-column:'+n.place.slot+' / span '+n.width+'" title="'+esc(n.tag+' · '+n.name)+'" aria-label="'+esc(n.tag+' · '+n.name)+'" aria-pressed="'+(nid===selected)+'">'+deviceFace(n)+'</button>';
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
  const k=kinds[n.kind],p=n.place,links=incident(nid);
  const props=[...(n.power?[['Расчётный ток',numberText(loadCurrent(n.power))+' А']]:[]),['Маркировка',n.rating||'—'],['Размещение',p?board(p.board).tag:(n.location||'Вне щита')],...(p?[['Рейка / место',p.row+' / '+p.slot],['Ширина',n.width+' М']]:[]),['Связей',links.length]];
  return '<aside class="panel inspector">'+top+'<div class="identity"><span class="idicon">'+icon('chip')+'</span><div><b>'+esc(n.tag)+'</b><small>'+esc(k[0])+'</small></div></div>'+(n.name!==k[0]?'<p class="insname">'+esc(n.name)+'</p>':'')+'<dl class="props">'+props.map(([a,b])=>'<dt>'+a+'</dt><dd>'+esc(b)+'</dd>').join('')+'</dl><div class="insbuttons">'+act('editNode','Свойства','edit')+act('addLink','Соединить','link')+'</div><div class="related"><div class="eyebrow">Смежные устройства</div>'+links.slice(0,3).map(([,l])=>{const otherKey=l.from.node===nid?l.to.node:l.from.node,other=node(otherKey);return act('inspectRelated',other.tag+' · '+other.name,'link','linkchip',extraAttr('target',otherKey));}).join('')+(links.length>3?act('showNet','Все связи ('+links.length+')','net','linkchip'):'')+(!links.length?'<p>Связей пока нет.</p>':'')+'</div></aside>';
}
function table(ns,all=false){return '<div class="scroll"><table class="data"><thead><tr><th>Код</th><th>Устройство</th><th>Тип</th><th>'+(all?'Размещение':'DIN / место')+'</th><th>Ширина</th></tr></thead><tbody>'+ns.map(([nid,n])=>{const k=kinds[n.kind],p=n.place;return '<tr data-node="'+esc(nid)+'" class="'+(nid===selected?'selected':'')+'"><td><button class="tablebtn tag swatch tone-'+k[3]+'" data-node="'+esc(nid)+'">'+esc(n.tag)+'</button></td><td>'+esc(n.name)+'</td><td>'+esc(k[0])+'</td><td class="unit">'+(p?(all?esc(board(p.board).tag)+' · ':'')+p.row+' / '+p.slot:esc(n.location||'Вне щита'))+'</td><td class="unit">'+(n.width?n.width+' М':'—')+'</td></tr>';}).join('')+'</tbody></table></div>';}
function boardPage(){
  const b=board();if(!b)return crumb('Конструктор щита')+heading('Компоновка','Щиты проекта','Добавьте первый щит и задайте размеры реек.',act('addBoard','Добавить щит','plus','primary'));
  const ns=occupants(boardId),total=b.rows*b.slots,used=ns.reduce((v,[,n])=>v+n.width,0);
  return crumb('Конструктор щита')+heading(b.tag,b.name,icon('pin')+esc(b.location||'Место не указано')+' <b>·</b> '+b.rows+' × '+b.slots+' мод. <b>·</b> Свободно '+(total-used)+' М',act('editBoard','Щит','settings')+act('addNode','Устройство','plus','primary'))+
    tabs([['wiring','Проводка'],['placement','Перестановка аппаратов']],boardMode,'boardMode')+'<div class="workspace"><section class="panel"><div class="panelhead"><h2>'+icon('rail')+(boardMode==='wiring'?'Проводка щита':'Компоновка щита')+'</h2><div class="capacity"><i style="--fill:'+used/total*100+'%"></i>'+used+' / '+total+' М</div></div>'+(boardMode==='wiring'?wireDrawing(ns,entries(model,'links').filter(([,l])=>node(l.from.node).place?.board===boardId||node(l.to.node).place?.board===boardId),boardId)+routeControls()+panelWireList(boardId):cabinet(b,ns)+legend())+'</section>'+(boardMode==='wiring'&&selectedWire?wireInspector(rawWire(selectedWire)):inspector(selected))+'</div><section class="panel tablepanel"><div class="panelhead"><h2>Устройства щита <span class="count">'+ns.length+'</span></h2></div>'+(ns.length?table(ns):empty('Добавьте устройство в свободную позицию.'))+'</section>';
}
function render(){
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
let dialogLifetime=new AbortController();
function modal(title,body,footer='',submit=null){
  dialogLifetime.abort();dialogLifetime=new AbortController();
  const d=$('#dialog');onSubmit=submit;$('#form').innerHTML='<div class="dialoghead"><h2>'+esc(title)+'</h2>'+iconbtn('close','Закрыть','x')+'</div><div class="dialogbody">'+body+'</div><div class="formerror" role="alert"></div>'+(footer?'<div class="dialogfoot">'+footer+'</div>':'');
  if(!d.open)d.showModal();
}
const closeDialog=()=>$('#dialog').close();
const commitButtons=(text='Применить',remove='')=>(remove?act(remove,'Удалить','','danger'):'')+act('close','Отмена')+'<button type="submit" class="primary">'+esc(text)+'</button>';
const field = (title,formControl,wide=false)=>'<label class="field '+(wide?'wide':'')+'">'+title+formControl+'</label>';
const textInput=(name,value,max=160,required=true)=>'<input name="'+name+'" value="'+esc(value)+'" maxlength="'+max+'" '+(required?'required':'')+'>';
const numberInput=(name,value,min,max)=>'<input name="'+name+'" type="number" value="'+value+'" min="'+min+'" max="'+max+'" step="1" required>';
const select=(name,opts)=>'<select name="'+name+'">'+opts+'</select>';
const val=k=>$('#form').elements.namedItem(k).value;
function confirmAction(title,explain,accept,callback){
  modal(title,'<p>'+esc(explain)+'</p>',commitButtons(accept),()=>{callback();closeDialog();});
}
function boardForm(edit=false){
  const bid=edit?boardId:id(),b=edit?board():{tag:'ЩР-'+String(count(model.boards)+1).padStart(2,'0'),name:'Новый щит',location:'',rows:2,slots:12};
  modal(edit?'Свойства щита':'Добавить щит','<div class="fields">'+field('Название',textInput('name',b.name),true)+field('Обозначение',textInput('tag',b.tag,32))+field('Расположение',textInput('location',b.location,500,false))+areaField(b.area)+field('DIN-реек',numberInput('rows',b.rows,1,12))+field('Мест на рейке',numberInput('slots',b.slots,1,48))+'</div>',commitButtons(edit?'Применить':'Добавить щит',edit?'deleteBoard':''),()=>{
    const updated={...b,area:val('area'),name:val('name').trim(),tag:val('tag').trim(),location:val('location').trim(),rows:+val('rows'),slots:+val('slots')};
    change(m=>setEntity(m,'boards',bid,updated));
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
function nodeForm(edit=false,at=null){
  const nid=edit?selected:id(),n=edit?node():null, initialKind=n?.kind||(page==='board'?'breaker':'load');
  const initialBoard=n?(n.place?.board||''):(page==='board'?boardId:'');
  let p=at||n?.place||(initialBoard?vacancy(model,initialBoard,kinds[initialKind][2]):null);
  modal(edit?'Свойства устройства':'Добавить устройство','<div class="fields">'+
    field('Тип',select('kind',Object.entries(kinds).map(([code,k])=>opt(code,k[0],initialKind)).join('')),true)+field('Обозначение',textInput('tag',n?.tag||nextTag(initialKind),32))+field('Маркировка',textInput('rating',n?.rating||'',80,false))+
    field('Название',textInput('name',n?.name||kinds[initialKind][0]),true)+field('Размещение',select('board',opt('','Вне щита',initialBoard)+entries(model,'boards').map(([bid,b])=>opt(bid,b.tag+' · '+b.name,initialBoard)).join('')),true)+
    field('Ширина, модулей',numberInput('width',n?.width??kinds[initialKind][2],0,48))+field('DIN-рейка',numberInput('row',p?.row||1,1,12))+field('Первое место',numberInput('slot',p?.slot||1,1,48))+
    field('Место в доме',textInput('location',n?.location||'',500,false),true)+areaField(n?.area)+powerFields(n)+
    '<fieldset class="customports wide"><legend>Порты устройства</legend><div class="portlist">'+(n?.kind==='custom'?portEntries(n):Object.entries(kinds.custom[4])).map(([k,p])=>portRow(k,p)).join('')+'</div>'+act('addPort','Порт','plus')+'</fieldset>'+
    '<fieldset class="customports wide"><legend>Физические клеммы</legend><p>Ключ, порты через пробел, сторона и доля ширины фасада (0–1). Неизвестный ввод оставьте незаданным.</p><div class="terminallist">'+(n?terminalEntries(n).map(([k,t])=>terminalRow(k,t)).join(''):'')+'</div>'+act('addTerminal','Клемма','plus')+'</fieldset>'+
    field('Примечание', '<textarea name="note" maxlength="500" rows="2">'+esc(n?.note||'')+'</textarea>',true)+'</div>',commitButtons(edit?'Применить':'Добавить',edit?'deleteNode':''),()=>{
      const boardVal=val('board'), rec={kind:val('kind'),tag:val('tag').trim(),name:val('name').trim(),rating:val('rating').trim(),note:val('note').trim(),width:+val('width'),place:boardVal?{board:boardVal,row:+val('row'),slot:+val('slot')}:null};
      // An edit of another field must not materialize absent optional data.
      const location=val('location').trim(),area=val('area'),power=readPower();
      if(!n||own(n,'location')||location)rec.location=location;
      if(!n||own(n,'area')||area)rec.area=area;
      if(!n||own(n,'power')||power)rec.power=power;
      if(n?.xy)rec.xy=n.xy;if(n?.freeXY)rec.freeXY=n.freeXY;
      if(rec.kind==='custom'){
        rec.ports=Object.create(null);
        for(const row of document.querySelectorAll('.portrow')){
          const [key,label,md,dir]=row.querySelectorAll('input,select'),k=key.value.trim();
          assert(!own(rec.ports,k),'ID порта должен быть уникальным.');
          rec.ports[k]={label:label.value.trim(),medium:md.value,dir:dir.value};
        }
      }
      rec.terminals=Object.create(null);
      for(const row of document.querySelectorAll('.terminalrow')){
        const [key,ports,side,x]=row.querySelectorAll('input,select'),k=key.value;
        assert(!own(rec.terminals,k),'Ключ клеммы должен быть уникальным.');
        assert(!side.value||x.value!=='','Укажите координату ввода.');
        rec.terminals[k]={ports:Object.fromEntries(ports.value.trim().split(/\s+/).filter(Boolean).map(p=>[p,true])),entry:side.value?{x:+x.value,side:side.value}:null};
      }
      change(m=>setEntity(m,'nodes',nid,rec));
      selected=nid;if(page==='board'){if(rec.place)boardId=rec.place.board;else page='inventory';}normalizeUI();render();closeDialog();
    });
  const f=$('#form').elements;
  function placement(auto){
    const custom=$('.customports');custom.hidden=f.kind.value!=='custom';custom.disabled=custom.hidden;
    const b=board(f.board.value);for(const key of ['row','slot'])f[key].disabled=!b;
    f.width.min=b?1:0;if(!b)return;
    f.row.max=b.rows;f.slot.max=b.slots;
    if(+f.width.value===0)f.width.value=1;
    if(auto){const place=vacancy(model,f.board.value,+f.width.value,edit?nid:undefined);f.row.value=place?.row||1;f.slot.value=place?.slot||1;}
  }
  f.kind.onchange=()=>{const k=kinds[f.kind.value];if(!edit){f.tag.value=nextTag(f.kind.value);f.name.value=k[0];}f.width.value=k[2];if(!k[2])f.board.value='';placement(!at);};
  f.board.onchange=()=>placement(true);placement(false);
}
function linkForm(existingKey=null){
  if(count(model.nodes)<2){message('Для связи нужны два устройства.');return;}
  const orig=existingKey?byId(model.links,existingKey):null, candidates=(dir,md=null,exclude='')=>entries(model,'nodes').flatMap(([nid,n])=>portEntries(n).filter(([key,p])=>nid!==exclude&&(p.dir===dir||p.dir==='both')&&(!md||p.medium===md)).map(([key,p])=>({node:nid,port:key,medium:p.medium,title:n.tag+' · '+n.name+' / '+p.label+' ('+p.medium+')'})));
  const rep=e=>e.node+':'+e.port, origins=candidates('out');
  const prefer=orig?.from||origins.find(e=>e.node===selected)||origins.find(e=>candidates('in',e.medium,e.node).some(t=>t.node===selected))||origins[0];
  if(!prefer){message('У устройств пока нет выходных портов.');return;}
  modal(orig?'Свойства связи':'Соединить устройства',field('Откуда',select('from',origins.map(e=>opt(rep(e),e.title,rep(prefer))).join('')))+field('Куда',select('to',''))+field('Кабель / метка',textInput('label',orig?.label||'',500,false))+(orig?wiresList(existingKey,orig):''),commitButtons(orig?'Применить':'Создать связь',orig?'deleteLink':''),()=>{
    const parse=s=>{const [node,port]=s.split(':');return {node,port};};
    assert(val('to'),'Нет совместимого входа. Добавьте подходящее устройство.');
    const l={from:parse(val('from')),to:parse(val('to')),label:val('label').trim()};
    change(m=>{if(orig){
      const same=rep(orig.from)===rep(l.from)&&rep(orig.to)===rep(l.to);
      if(!same && count(orig.wires))throw Error('Сначала перенесите или удалите физические провода этой связи.');
      Object.assign(byId(m.links,existingKey),l);
    }else setEntity(m,'links',id(),{...l,wires:{}});});closeDialog();message('Связь сохранена.');
  });
  const f=$('#form').elements;
  function destinations(){const src=origins.find(e=>rep(e)===f.from.value),dest=candidates('in',src.medium,src.node);const target=orig?.to||dest.find(e=>e.node===selected)||dest[0];
    f.to.innerHTML=dest.length?dest.map(e=>opt(rep(e),e.title,rep(target))).join(''):'<option value="">Нет совместимого входа</option>';}
  f.from.onchange=destinations;destinations();
}
function projectName(create=false){
  modal(create?'Новый проект':'Название проекта',field('Название',textInput('title',create?'Новая электросистема':model.title))+(create?'<p>Текущая рабочая копия будет заменена. Изменение можно отменить.</p>':''),commitButtons(create?'Создать':'Применить'),()=>{
    const title=val('title').trim();assert(str(title),'Введите название проекта.');
    if(create){change(()=>{},newProject(title));nav('board');}
    else change(m=>{m.title=title;});closeDialog();
  });
}
function eraseNode(){
  const nid=selected,n=node(),lines=incident(nid).length;
  confirmAction('Удалить '+n.tag+'?',n.name+'. Будут удалены устройство и его связи ('+lines+').','Удалить',()=>change(m=>{
    for(const s of [...Object.values(m.cables),...physicalRows(m).map(r=>r.wire)])if(s.design&&own(s.design.members,nid))s.design.members={};
    removeEntity(m,'nodes',nid);for(const [lid,l] of entries(m,'links'))if(l.from.node===nid||l.to.node===nid)removeEntity(m,'links',lid);
  }));
}
function eraseBoard(){
  const bid=boardId,b=board(),count=occupants(bid).length;
  confirmAction('Удалить '+b.tag+'?','Устройства ('+count+') перейдут в раздел «Вне щитов». Все связи оборудования сохранятся.','Удалить щит',()=>change(m=>{
    for(const {wire} of physicalRows(m))if(wire.routes)delete wire.routes[bid];
    removeEntity(m,'boards',bid);for(const n of Object.values(m.nodes))if(n.place?.board===bid){n.place=null;n.area=b.area||n.area||'';}
  }));
}
function saveMenu(){
  modal('Сохранить проект','<div class="menu-actions">'+act('downloadHTML','HTML · редактор и модель','download','pale')+act('downloadJSON','JSON · только модель','file')+'</div><p>HTML открывается с диска и содержит текущий снимок. JSON можно загрузить в другую копию AES Studio.</p>');
}
function fileMenu(){
  modal('Проект','<div class="menu-actions">'+act('newProject','Новый проект','plus')+act('projectTitle','Переименовать проект','edit')+act('import','Открыть JSON','upload')+act('save','Сохранить копию','download')+act('demo','Открыть демонстрационный проект','house')+'</div>');
}
function download(contents,type,name){
  const url=URL.createObjectURL(new Blob([contents],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function filename(){return(model.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,85)||'AES')+'.aes';}
async function exportHtml(){
  const current=clone(model),name=filename();
  assert(crypto.subtle,'Для экспорта HTML откройте редактор по HTTPS или локально. Модель доступна в JSON.');
  const db=AESDB.newStore(),tx=await AESDB.genesis(db,{entry:current},{publish:true});
  AESDB.commit(db,tx.stage);
  const doc=new DOMParser().parseFromString(pristine,'text/html');
  doc.querySelector('#db-store').textContent=JSON.stringify(AESDB.snapshot(db));
  download('<!doctype html>\n'+doc.documentElement.outerHTML,'text/html;charset=utf-8',name+'.html');
  closeDialog();message('Автономный HTML подготовлен.');
}
async function readImport(file){
  if(!file)return;
  try{
    assert(file.size<8*1024*1024,'Файл превышает 8 МиБ.');
    const imported=checkModel(AESDB.parseJson(await file.text()));
    confirmAction('Открыть JSON?',imported.title+' · Щитов: '+count(imported.boards)+', устройств: '+count(imported.nodes)+', связей: '+count(imported.links)+'. Текущий проект можно вернуть кнопкой «Отменить».','Открыть',()=>{
      change(()=>{},imported);boardId='';selected='';nav('board');
    });
  }catch(e){message('Импорт отклонён. '+e.message);}
  finally{$('#importfile').value='';}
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
  undo:()=>undo(),redo:()=>undo(true),addBoard:()=>boardForm(),editBoard:()=>boardForm(true),deleteBoard:eraseBoard,
  addNode:()=>nodeForm(),editNode:()=>nodeForm(true),deleteNode:eraseNode,addLink:()=>linkForm(),
  deleteLink:()=>{const lid=focusLink,l=byId(model.links,lid);if(l)confirmAction('Удалить связь?',node(l.from.node).tag+' → '+node(l.to.node).tag,'Удалить',()=>change(m=>{removeEntity(m,'links',lid);}));},
  inspectRelated:el=>showNode(el.dataset.target),showNet:()=>{networkBoard='*';networkMedium='*';nav('network');},
  fit:()=>{const canvas=$('.netcanvas'),drawing=canvas?.querySelector('svg');if(drawing){zoom=Math.min(1.6,Math.max(.05,(canvas.clientWidth-2)/drawing.viewBox.baseVal.width));render();$('.netcanvas').scrollTo(0,0);}},
  zoomIn:()=>{zoom=Math.min(1.6,Math.round((zoom+.15)*100)/100);render();},zoomOut:()=>{zoom=Math.max(.05,Math.round((zoom-.15)*100)/100);render();},
  trace:()=>{trace=!trace;render();if(trace)message('Подсвечены достижимые узлы по направлениям связей. Положение контактов не учитывается.');},
  addPort:()=>$('.portlist').insertAdjacentHTML('beforeend',portRow()),
  removePort:el=>el.closest('.portrow').remove(),
  addTerminal:()=>$('.terminallist').insertAdjacentHTML('beforeend',terminalRow()),
  removeTerminal:el=>el.closest('.terminalrow').remove(),
  studio:studioPicker,recoverDraft:()=>{if(previousDraft!==null)download(previousDraft,'application/json','AES-черновик.json');},
  files:fileMenu,save:saveMenu,projectTitle:()=>projectName(),newProject:()=>projectName(true),
  demo:()=>confirmAction('Открыть пример?','Синтетический учебный стенд заменит рабочую копию. Изменение можно отменить.','Открыть пример',()=>{change(()=>{},makeDemo());boardId='main';nav('board');}),
  import:()=>{$('#importfile').click();},downloadHTML:exportHtml,downloadJSON:()=>{download(JSON.stringify(model,null,2)+'\n','application/json',filename()+'.json');closeDialog();message('JSON подготовлен.');},
  about:()=>modal('О модели','<p><b>Контрольный редактор AES Studio.</b> В этой сборке редактирование щитов, размещения оборудования и связей использует формат AES/5. В режиме перестановки нажмите свободное место для добавления аппарата. Переносите аппараты мышью или укажите щит, рейку и место в свойствах.</p><p>Сеть связей условная, не является физическим фасадом. Проводка щита показывает только назначенные физические концы с известной геометрией. План группирует кабели по назначению. Расчёты в этом редакторе предварительные; демонстрационные данные не являются монтажной документацией.</p><p>В браузере на сайте рабочая копия сохраняется локально. При открытии автономного HTML изменения остаются в памяти до сохранения новой копии. Экспортируемый HTML этой сборки содержит один снимок HTML_DBMS/5.</p><p><b>Целевая архитектура:</b> единый инженерный документ и многопроектное хранение с историей на HTML_DBMS/5. Новая предметная модель и расчётные алгоритмы исследуются отдельно и пока не подключены к этому редактору. Сведения о ходе работ: <a href="https://github.com/netkeep80/aes-studio/issues/2" target="_blank" rel="noopener noreferrer">Issue #2</a>.</p>')
};
document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-act],[data-board],[data-slot],[data-node],[data-link]');if(!el)return;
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
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo(e.shiftKey);}
  if(e.key==='Escape')document.body.classList.remove('menu');
});
document.addEventListener('change',e=>{
  if(e.target.id==='boardfilter'){networkBoard=e.target.value;selected='';trace=false;render();}
  if(e.target.id==='mediumfilter'){networkMedium=e.target.value;selected='';trace=false;render();}
});
$('#form').addEventListener('submit',e=>{e.preventDefault();try{onSubmit?.();}catch(err){$('#form .formerror').textContent=err.message;}});
$('#importfile').onchange=e=>readImport(e.target.files[0]);
let dragging='';
document.addEventListener('dragstart',e=>{const el=e.target.closest('.device');if(el){dragging=el.dataset.node;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',dragging);}});
document.addEventListener('dragover',e=>{if(dragging && e.target.closest('[data-slot]')){e.preventDefault();e.target.closest('[data-slot]').classList.add('over');}});
document.addEventListener('dragleave',e=>e.target.closest('[data-slot]')?.classList.remove('over'));
document.addEventListener('dragend',()=>{dragging='';document.querySelectorAll('.over').forEach(el=>el.classList.remove('over'));});
document.addEventListener('drop',e=>{
  const cell=e.target.closest('[data-slot]');if(!cell||!dragging)return;e.preventDefault();const nid=dragging,n=node(nid);dragging='';cell.classList.remove('over');
  try{change(m=>{byId(m.nodes,nid).place={board:boardId,row:+cell.dataset.row,slot:+cell.dataset.slot};});selected=nid;render();}catch(err){message(err.message);}
});
let portable=false;
function workspaceName(){return portable?'Автономный HTML':demoWorkspace?'Демопроект':'Рабочий проект';}
function workspaceLink(demo){
  const url=new URL(portable?'https://netkeep80.github.io/aes-studio/':location.href);
  if(demo)url.searchParams.set('project','demo');else url.searchParams.delete('project');
  url.hash='';
  const title=demo?'Демопроект с проводкой':'Рабочий проект';
  if(!portable&&demoWorkspace===demo)return '<div class="launch selected"><b>'+title+'</b><span>Открыт сейчас</span></div>';
  return '<a class="launch" href="'+esc(url.href)+'"'+(portable||['Только в памяти','Конфликт вкладок'].includes(persistState)?' target="_blank" rel="noopener"':'')+'><b>'+title+'</b><span>Открыть ↗</span></a>';
}
function studioPicker(){
  const count=physicalRows(model).length;
  modal('AES Studio '+studioVersion,'<p class="releaseinfo">'+(portable?'Встроенная версия автономного HTML':'Версия загруженной сборки')+' · Формат проекта AES/5</p><p>Контрольный редактор. Целевая многопроектная архитектура HTML_DBMS/5 пока не подключена.</p><dl class="props"><dt>Открыто</dt><dd>'+workspaceName()+'</dd><dt>Проект</dt><dd>'+esc(model.title)+'</dd><dt>Проводов</dt><dd>'+count+'</dd></dl><div class="launchlist">'+workspaceLink(false)+workspaceLink(true)+'</div><p>Демо и рабочий проект сохраняются раздельно. JSON можно перенести между ними через меню «Проект».</p>'+
    (previousDraft!==null?'<p>В браузере также есть черновик, который не удалось открыть. Можно скачать его исходное содержимое.</p>'+act('recoverDraft','Скачать прежний черновик','download'):''));
}
function openWorkspace(){
  demoWorkspace=new URL(location.href).searchParams.get('project')==='demo';
  storageKey='aes-studio:AES5:'+(demoWorkspace?'demo:'+demoEdition:'work')+':'+location.pathname;
  model=makeDemo();persistState='Демопроект';
  try{
    diskValue=localStorage.getItem(storageKey);
    // Older drafts are offered verbatim for recovery, never interpreted or overwritten.
    const priorKey='aes-studio:AES4:'+(demoWorkspace?'demo:'+demoEdition:'work')+':'+location.pathname;
    previousDraft=localStorage.getItem(priorKey);
    if(previousDraft===null)previousDraft=localStorage.getItem('aes-studio:AES3:'+(demoWorkspace?'demo:'+demoEdition:'work')+':'+location.pathname);
    if(previousDraft===null)previousDraft=localStorage.getItem('aes-studio:AES2:'+(demoWorkspace?'demo:'+demoEdition:'work')+':'+location.pathname);
    if(previousDraft===null&&!demoWorkspace)previousDraft=localStorage.getItem('aes-studio:v1:'+location.pathname);
    if(previousDraft!==null&&diskValue===null)message('Открыт демопроект. Прежний черновик можно скачать через номер версии.');
    const backup=localStorage.getItem(storageKey+':recovery');
    if(backup!==null)previousDraft=backup;
    if(diskValue!==null){
      try{model=checkModel(AESDB.parseJson(diskValue));persistState='Сохранено локально';}
      catch{previousDraft=diskValue;message('Открыт демопроект. Прежний черновик доступен для скачивания через номер версии.');}
    }
  }catch{persistState='Только в памяти';}
}
async function start(){
  document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);});$('.hamburger').innerHTML=icon('menu');
  $('#release').textContent=studioVersion;
  $('.brand').setAttribute('aria-label','Версия студии '+studioVersion+' · выбрать проект');
  const embedded=JSON.parse($('#db-store').textContent);
  if(Object.hasOwn(embedded,'format')){
    portable=true;const internal=AESDB.adoptStore(embedded);const dbHead=embedded.head;
    const report=await AESDB.openDatabase(internal,dbHead);
    assert(report.status==='complete','Не удалось проверить снимок HTML_DBMS/5.');
    model=checkModel(AESDB.readState(internal,dbHead,'/entry'));persistState='Снимок HTML';
  }else{
    openWorkspace();
  }
  if(location.hash==='#plan')page='overview';
  if(location.hash==='#network-free'){page='network';netMode='free';}
  normalizeUI();render();
}
