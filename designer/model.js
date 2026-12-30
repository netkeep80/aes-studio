// A port names one functional circuit, not an individual wire or terminal.
const ports = (...items) => Object.fromEntries(items.map(([id, label, medium, dir]) => [id, {label, medium, dir}]));
const pair = medium => ports(['in','Вход',medium,'in'], ['out','Выход',medium,'out']);
const output = medium => ports(['out','Выход',medium,'out']);
const input = medium => ports(['in','Вход',medium,'in']);
const ac = pair('AC'), dc = pair('DC');
const kinds = {
  breaker: ['Автомат', 'QF', 1, 'blue', ac],
  main: ['Вводной автомат','QF',2,'blue',ac],
  rcd: ['УЗО','QD',2,'green',ac],
  rcbo: ['Дифавтомат','QFD',2,'green',ac],
  ats: ['АВР','SA',3,'orange',ports(['a','Вход A','AC','in'],['b','Вход B','AC','in'],['out','Выход','AC','out'])],
  relay: ['Реле контроля','KV',2,'violet',ports(['in','Измерение','DC','in'],['out','Контакт','CTRL','out'])],
  contactor: ['Контактор','KM',2,'violet',ports(['in','Силовой вход','AC','in'],['out','Силовой выход','AC','out'],['coil','Управление','CTRL','in'])],
  timer: ['Реле времени','KT',2,'violet',ac],
  fuse: ['Предохранитель DC','FU',1,'orange',dc],
  bus: ['Шина DC','X',2,'orange',ports(['io','Общий узел','DC','both'])],
  grid: ['Районная сеть','GS',0,'blue',output('AC')],
  generator: ['Генератор','G',0,'blue',output('AC')],
  pv: ['Солнечные панели','PV',0,'orange',output('DC')],
  battery: ['Аккумулятор','GB',0,'orange',ports(['io','Сторона DC','DC','both'])],
  mppt: ['Контроллер MPPT','MP',0,'orange',dc],
  ups: ['ИБП / инвертор','UPS',0,'green',ports(['ac','Вход AC','AC','in'],['dc','Сторона АКБ','DC','both'],['out','Выход AC','AC','out'])],
  charger: ['Зарядное устройство','UZ',0,'violet',ports(['in','Вход AC','AC','in'],['out','Выход DC','DC','out'])],
  load: ['Нагрузка AC','EL',0,'blue',input('AC')],
  loadDC: ['Нагрузка DC','HL',0,'orange',input('DC')],
  disconnector: ['Выключатель нагрузки','QS',2,'blue',ac],
  dcBreaker: ['Автомат DC','QF',2,'orange',dc],
  dcSwitch: ['Разъединитель DC','QS',2,'orange',dc],
  meter: ['Счётчик энергии','PI',2,'violet',ac],
  voltageRelay: ['Реле напряжения AC','KV',2,'violet',ac],
  impulse: ['Импульсное реле','KI',1,'violet',ports(['in','Ввод','AC','in'],['out','Нагрузка','AC','out'],['coil','Катушка','CTRL','in'])],
  changeover: ['Перекидной рубильник','QS',3,'orange',ports(['a','Ввод I','AC','in'],['b','Ввод II','AC','in'],['out','Общий','AC','out'])],
  phaseRelay: ['Реле контроля фаз','KF',2,'violet',ports(['in','Контроль фаз','AC','in'],['out','Контакт','CTRL','out'])],
  transformer: ['Блок питания AC/DC','PS',3,'orange',ports(['in','Вход AC','AC','in'],['out','Выход DC','DC','out'])],
  dcConverter: ['Преобразователь DC/DC','DC',2,'orange',dc],
  distribution: ['Распределительный блок AC','X',2,'blue',ports(['io','Распределение','AC','both'])],
  neutralBus: ['Шина N','XN',1,'blue',ports(['n','N','AC','both'])],
  earthBus: ['Шина PE','XPE',1,'green',ports(['pe','PE','PE','both'])],
  terminalAC: ['Проходная клемма AC','XT',1,'blue',ac],
  terminalDC: ['Проходная клемма DC','XT',1,'orange',dc],
  terminalPE: ['Клемма PE','XT',1,'green',ports(['pe','PE','PE','both'])],
  socketDIN: ['Розетка на рейку','XS',3,'blue',ports(['in','Питание','AC','in'],['pe','PE','PE','both'])],
  indicator: ['Индикатор напряжения','HL',1,'green',input('AC')],
  thermostat: ['Термостат','ST',2,'violet',ports(['in','Питание','AC','in'],['out','Команда','CTRL','out'])],
  button: ['Кнопка управления','SB',1,'violet',pair('CTRL')],
  surge: ['УЗИП','FV',2,'green',ports(['in','Ввод','AC','in'],['pe','PE','PE','both'])],
  groundedLoad: ['Нагрузка AC с клеммой PE','EL',0,'blue',ports(['in','Питание','AC','in'],['pe','PE','PE','both'])],
  custom: ['Пользовательское устройство','U',1,'violet',ac]
};
const mediumName = {AC:'Переменный ток', DC:'Постоянный ток', CTRL:'Управление',PE:'Защитный проводник'};
const id = () => crypto.randomUUID();
const clone = x => JSON.parse(JSON.stringify(x));
const own = (o,k) => Object.hasOwn(o,k);
function assert(ok, message) { if (!ok) throw Error(message); }
function str(s,max=160) { return typeof s==='string' && s.trim().length>0 && s.length<=max; }
function optionalText(s,max=500) { return typeof s==='string' && s.length<=max; }
function integer(n,min,max) { return Number.isInteger(n) && n>=min && n<=max; }
// Values are canonical JSON objects; ordered iteration carries keys separately.
const projectCollections=['boards','nodes','links','areas','cables'];
const dict=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const byId=(map,key)=>typeof key==='string'&&own(map,key)?map[key]:undefined;
const keyCompare=(a,b)=>a<b?-1:a>b?1:0;
const orderedEntries=map=>Object.entries(map).sort(([,a],[,b])=>a.rank-b.rank);
const entries=(m,name)=>orderedEntries(m[name]);
const wireEntries=l=>orderedEntries(l.wires);
const count=map=>Object.keys(map).length;
function put(map,key,value){
  value.rank=own(map,key)?map[key].rank:count(map);
  Object.defineProperty(map,key,{value,enumerable:true,writable:true,configurable:true});
}
function drop(map,key){
  if(!own(map,key))return;
  const rank=map[key].rank;delete map[key];
  for(const value of Object.values(map))if(value.rank>rank)value.rank--;
}
function setEntity(m,name,key,value){put(m[name],key,value);}
function removeEntity(m,name,key){drop(m[name],key);pruneDiagramRoutes(m);}
function shape(value,required,optional=[]){
  assert(dict(value)&&required.every(k=>own(value,k))&&Object.keys(value).every(k=>required.includes(k)||optional.includes(k)),'Некорректные поля AES/5.');
}
function checkCollection(map,limit,ids){
  assert(dict(map)&&count(map)<=limit,'Повреждена структура проекта.');
  const ranks=new Set(),size=count(map);
  for(const [key,value] of Object.entries(map)){
    assert(/^[a-zA-Z0-9_-]{1,80}$/.test(key)&&!ids.has(key)&&dict(value)&&!own(value,'id')&&integer(value.rank,0,size-1)&&!ranks.has(value.rank),'Некорректный ID или ранг.');
    ids.add(key);ranks.add(value.rank);
  }
}
const pointerToken=s=>s.replace(/~/g,'~0').replace(/\//g,'~1');
function address(...parts){return '/'+parts.map(pointerToken).join('/');}
// References are diagnosed in their own project scope; no new persisted IDs.
function referenceTarget(prefix,key){return typeof key==='string'?prefix+'/'+pointerToken(key):prefix+' (ключ '+JSON.stringify(key)+')';}
function assertReference(ok,message,source,target){if(!ok)throw Error(message+' Ссылка '+JSON.stringify(source)+' → '+JSON.stringify(target)+'.');}
function addressParts(key){
  assert(typeof key==='string'&&key.startsWith('/')&&!/~(?![01])/.test(key),'Некорректный составной адрес.');
  return key.slice(1).split('/').map(s=>s.replace(/~1/g,'/').replace(/~0/g,'~'));
}
const bundleAddress=(a,b)=>address(...[a,b].sort(keyCompare));
const edgeAddress=(lid,wid)=>wid===null?address('links',lid):address('links',lid,'wires',wid);
function validDiagramKey(m,view,key){
  try{
    const p=addressParts(key);
    if(view==='free'){
      if(p[0]!=='links'||!byId(m.links,p[1]))return false;
      return p.length===2||p.length===4&&p[2]==='wires'&&!!byId(m.links[p[1]].wires,p[3]);
    }
    const group=k=>!!(byId(m.boards,k)||byId(m.areas,k)||byId(m.nodes,k));
    return p.length===2&&keyCompare(p[0],p[1])<0&&group(p[0])&&group(p[1]);
  }catch{return false;}
}
function pruneDiagramRoutes(m){
  for(const [view,routes] of Object.entries(m.diagramRoutes||{})){
    for(const key of Object.keys(routes))if(!validDiagramKey(m,view,key))delete routes[key];
    if(!count(routes))delete m.diagramRoutes[view];
  }
  if(m.diagramRoutes&&!count(m.diagramRoutes))delete m.diagramRoutes;
}
function fits(model, boardKey, row, slot, width, except='') {
  const board=byId(model.boards,boardKey);
  return integer(row,1,board.rows) && integer(slot,1,board.slots) && integer(width,1,board.slots-slot+1) &&
    !entries(model,'nodes').some(([key,n])=>key!==except && n.place?.board===boardKey && n.place.row===row &&
      n.place.slot < slot+width && slot < n.place.slot+nodeSpec(n,model).width);
}
function vacancy(model,boardKey,width,except='') {
  const board=byId(model.boards,boardKey);
  for(let row=1;row<=board.rows;row++) for(let slot=1;slot<=board.slots;slot++)
    if(fits(model,boardKey,row,slot,width,except)) return {board:boardKey,row,slot};
  return null;
}
function nodePorts(n,m) { return own(n,'type')?nodeSpec(n,m).ports:n.kind==='custom'?n.ports:kinds[n.kind][4]; }
function portEntries(n,m) {
  const result=Object.entries(nodePorts(n,m));
  return own(n,'type')||n.kind==='custom' ? result.sort(([a],[b])=>keyCompare(a,b)) : result;
}
function terminalEntries(n){
  return Object.entries(n.terminals).sort(([a],[b])=>keyCompare(a,b));
}
function checkTerminals(n,nid=null,ps=nodePorts(n),scope=nid===null?[]:['nodes',nid]){
  assert(dict(n.terminals)&&Object.keys(n.terminals).length<=256,'Допустимо до 256 физических клемм.');
  const used=new Set();
  for(const [key,t] of terminalEntries(n)){
    assert(str(key,80)&&!/[\u0000-\u001f\u007f]/.test(key)&&dict(t)&&!own(t,'id')&&Object.keys(t).length===2&&dict(t.ports)&&own(t,'entry'),'Проверьте описание физической клеммы.');
    for(const [p,v] of Object.entries(t.ports))assertReference(own(ps,p)&&v===true,'Не найден порт физической клеммы.',address(...scope,'terminals',key,'ports',p),address(...scope,'ports',p));
    if(t.entry===null)continue;
    const e=t.entry;
    assert(dict(e)&&Object.keys(e).length===2&&Number.isFinite(e.x)&&e.x>=0&&e.x<=1&&['top','bottom'].includes(e.side),'Проверьте точку ввода клеммы.');
    const pos=e.side+':'+e.x;assert(!used.has(pos),'Точки ввода клемм совпадают.');used.add(pos);
  }
}
function terminalFor(n,port,key,source=null,nid=null){
  if(key===null)return null;
  const t=byId(n.terminals,key);
  assertReference(t&&own(t.ports,port),'Не найдена совместимая физическая клемма.',source??'/terminals',referenceTarget(nid===null?'/terminals':address('nodes',nid,'terminals'),key));
  return t;
}
function validatePorts(n) {
  const ps=n.ports;
  assert(ps && typeof ps==='object' && !Array.isArray(ps) && Object.keys(ps).length<=32,'Допустимо до 32 пользовательских портов.');
  for(const [key,p] of Object.entries(ps)){
    shape(p,['label','medium','dir']);
    assert(/^[a-zA-Z][a-zA-Z0-9_-]{0,30}$/.test(key) && dict(p) && !own(p,'id') && str(p.label,60) &&
      ['AC','DC','CTRL','PE'].includes(p.medium) && ['in','out','both'].includes(p.dir),'Проверьте имя, тип и направление порта.');
  }
}
// M4-A: finite local type declarations, not expanded instances. No physical
// edges are inferred from composition or electrical port incidence.
const localKey=k=>str(k,80)&&!/[\u0000-\u001f\u007f]/.test(k);
function localMap(map){
  assert(dict(map)&&count(map)>0,'Ожидается непустой словарь локальных определений.');
  for(const k of Object.keys(map))assert(localKey(k),'Некорректный локальный ключ: '+JSON.stringify(k));
}
// A typed node owns only its instance data. Resolve against the supplied
// project, including while validating a different project before import.
function nodeSpec(n,m){
  return own(n,'type')?byId(m.moduleTypes??{},n.type):n;
}
function resolveOccurrence(m,ref,end=null){
  const path=addressParts(ref),stop=path.length-(end?2:0);
  const root=byId(m.nodes,path[1]);
  assert(stop>=2&&stop%2===0&&path[0]==='nodes'&&root&&own(root,'type'),'Некорректный адрес экземпляра '+ref);
  let t=nodeSpec(root,m);
  for(let i=2;i<stop;i+=2){
    const part=byId(t.parts??{},path[i+1]);
    assert(path[i]==='parts'&&part,'Не найдена часть '+ref);
    t=nodeSpec(part,m);
  }
  if(!end)return t;
  const target=byId(t[end]??{},path.at(-1));
  assert(['ports','terminals','wires','parameters'].includes(end)&&path[stop]===end&&target,'Не найден объект '+ref);
  return target;
}
function occurrenceValue(m,ref,name){
  const decl=byId(resolveOccurrence(m,ref).parameters??{},name);
  assert(decl,'Не найден параметр '+ref);
  const values=byId(m.overrides??{},ref);
  if(values&&own(values,name))return values[name];
  const path=addressParts(ref);
  if(path.length===2)return decl.default;
  const parent=address(...path.slice(0,-2));
  const assignments=resolveOccurrence(m,parent).parts[path.at(-1)].parameters??{};
  if(!own(assignments,name))return decl.default;
  const v=assignments[name];
  return dict(v)?occurrenceValue(m,parent,addressParts(v.from)[1]):v;
}
const scalarNumber=v=>Number.isFinite(v)&&!Object.is(v,-0)&&(!Number.isInteger(v)||Number.isSafeInteger(v));
function checkScalar(d,v,at){
  assert(d&&(v===null?d.nullable:scalarNumber(v)&&d.min<=v&&v<=d.max),'Проверьте значение параметра '+at);
}
function checkParameters(types,key,t){
  if(own(t,'parameters'))localMap(t.parameters);
  for(const [k,d] of Object.entries(t.parameters??{})){
    const at=address('moduleTypes',key,'parameters',k);
    shape(d,['quantity','unit','min','max','default','nullable','source']);
    assert(str(d.quantity,80)&&str(d.unit,40)&&str(d.source,160)&&typeof d.nullable==='boolean'&&
      scalarNumber(d.min)&&scalarNumber(d.max)&&d.min<=d.max,'Проверьте область параметра '+at);
    checkScalar(d,d.default,at);
  }
  for(const [part,p] of Object.entries(t.parts??{})){
    if(!own(p,'parameters'))continue;
    localMap(p.parameters);
    for(const [k,v] of Object.entries(p.parameters)){
      const at=address('moduleTypes',key,'parts',part,'parameters',k);
      const target=byId(types[p.type].parameters??{},k);
      if(!dict(v)){checkScalar(target,v,at);continue;}
      shape(v,['from']);
      const path=addressParts(v.from),source=byId(t.parameters??{},path[1]);
      assert(path.length===2&&path[0]==='parameters'&&source&&target&&source.quantity===target.quantity&&
        source.unit===target.unit&&source.min>=target.min&&source.max<=target.max&&(!source.nullable||target.nullable),
        'Несовместимая привязка параметра '+at);
    }
  }
}
// Candidate virtual budgets apply only to instantiated definitions. Saturate
// even unused DAGs so arbitrarily high multiplicities never overflow.
const instanceLimits={instances:3000,ports:65536,terminals:65536,incidences:65536,relations:65536,parameters:65536,depth:32};
function addStats(total,child,step){
  for(const [k,limit] of Object.entries(instanceLimits)){
    const n=k==='depth'?Math.max(total.depth,child.depth+step):total[k]+child[k];
    total[k]=Math.min(n,limit+1);
  }
}
function typeStats(t,stats){
  const sum=map=>Object.values(map).reduce((n,x)=>n+count(x),0);
  const result={instances:1,depth:0,ports:count(t.ports),terminals:count(t.terminals),
    incidences:Object.values(t.terminals).reduce((n,x)=>n+count(x.ports),0),
    relations:count(t.fixed??{})+count(t.wires??{})+sum(t.bindings??{}),parameters:count(t.parameters??{})};
  for(const p of Object.values(t.parts??{}))addStats(result,stats.get(p.type),1);
  return result;
}
function checkInstances(m,stats){
  const total=Object.fromEntries(Object.keys(instanceLimits).map(k=>[k,0]));
  for(const [nid,n] of Object.entries(m.nodes)){
    if(!own(n,'type'))continue;
    assertReference(typeof n.type==='string'&&stats?.has(n.type),'Не найден локальный тип.',address('nodes',nid,'type'),referenceTarget('/moduleTypes',n.type));
    addStats(total,stats.get(n.type),0);
  }
  for(const [k,limit] of Object.entries(instanceLimits))assert(total[k]<=limit,'Превышен предел состава '+k+' ('+limit+').');
  if(!own(m,'overrides'))return;
  assert(dict(m.overrides)&&count(m.overrides)>0,'Пустой словарь значений экземпляров.');
  for(const [ref,values] of Object.entries(m.overrides)){
    const t=resolveOccurrence(m,ref);localMap(values);
    for(const [k,v] of Object.entries(values))checkScalar(byId(t.parameters??{},k),v,ref+address('parameters',k));
  }
}
function checkModuleTypes(types){
  localMap(types);
  const pending=new Map(),parents=new Map();
  for(const [key,t] of Object.entries(types)){
    shape(t,['name','width','ports','terminals'],['parts','fixed','bindings','wires','parameters']);
    assert(str(t.name)&&integer(t.width,0,48)&&dict(t.ports),'Некорректные свойства типа '+JSON.stringify(key));
    validatePorts(t);checkTerminals(t,null,t.ports,['moduleTypes',key]);
    for(const group of ['parts','fixed','bindings','wires'])if(own(t,group))localMap(t[group]);
    const parts=t.parts??{};
    pending.set(key,count(parts));
    for(const [part,p] of Object.entries(parts)){
      shape(p,['type'],['parameters']);
      assertReference(byId(types,p.type),'Не найден локальный тип.',address('moduleTypes',key,'parts',part,'type'),referenceTarget('/moduleTypes',p.type));
      if(!parents.has(p.type))parents.set(p.type,[]);
      parents.get(p.type).push(key);
    }
  }
  // Dependency-first topological check, including unused definitions and
  // repeated dependencies. Bounded by explicit declarations, not expansion.
  const ready=[...pending].filter(([,n])=>n===0).map(([k])=>k);
  const stats=new Map();
  while(ready.length){
    const k=ready.pop();stats.set(k,typeStats(types[k],stats));
    for(const parent of parents.get(k)??[]){
      const n=pending.get(parent)-1;pending.set(parent,n);
      if(n===0)ready.push(parent);
    }
  }
  assert(stats.size===pending.size,'Цикл композиции локальных типов.');
  for(const [key,t] of Object.entries(types)){
    const parts=t.parts??{};
    checkParameters(types,key,t);
    function endpoint(ref,source,ownAllowed,childAllowed){
      let p;try{p=addressParts(ref);}catch{assertReference(false,'Некорректный адрес клеммы.',source,ref);}
      const target=p.length===2&&p[0]==='terminals'&&ownAllowed?t:
        p.length===4&&p[0]==='parts'&&p[2]==='terminals'&&childAllowed?byId(types,byId(parts,p[1])?.type):null;
      assertReference(target&&byId(target.terminals,p.at(-1)),'Не найдена клемма в допустимой области.',source,ref);
    }
    for(const group of ['fixed','wires'])for(const [k,r] of Object.entries(t[group]??{})){
      shape(r,['a','b']);
      const scope=['moduleTypes',key,group,k];
      endpoint(r.a,address(...scope,'a'),true,group==='wires');
      endpoint(r.b,address(...scope,'b'),true,group==='wires');
      assert(r.a!==r.b,'Концы отношения должны различаться: '+address(...scope));
    }
    for(const [k,targets] of Object.entries(t.bindings??{})){
      const source=address('moduleTypes',key,'bindings',k);
      assertReference(byId(t.terminals,k),'Не найдена собственная клемма.',source,address('moduleTypes',key,'terminals',k));
      assert(dict(targets)&&count(targets)>0,'Пустой набор граничной связи: '+source);
      for(const [ref,v] of Object.entries(targets)){
        assert(v===true,'Некорректный набор граничной связи: '+source);
        endpoint(ref,source,false,true);
      }
    }
  }
  return stats;
}
function checkModel(m) {
  assert(m?.format==='AES/5','Эта версия студии открывает проекты AES/5.');
  shape(m,['format','title',...projectCollections],['diagramRoutes','moduleTypes','overrides']);
  const stats=own(m,'moduleTypes')?checkModuleTypes(m.moduleTypes):null;
  assert(str(m.title),'Повреждена структура проекта.');
  const ids=new Set(),cells=new Set(),edges=new Set();
  const limits=[120,3000,10000,1000,10000];
  for(const [i,name] of projectCollections.entries()){
    checkCollection(m[name],limits[i],ids);
  }
  for(const b of Object.values(m.boards)){
    shape(b,['rank','name','tag','location','rows','slots'],['area','xy']);
    assert(str(b.name)&&str(b.tag,32)&&optionalText(b.location)&&integer(b.rows,1,12)&&integer(b.slots,1,48),'Проверьте название и размеры щита.');
  }
  checkInstances(m,stats);
  for(const [nid,n] of Object.entries(m.nodes)){
    const typed=own(n,'type'),width=nodeSpec(n,m).width;
    shape(n,['rank','tag','name','rating','note','place',...(typed?['type']:['kind','width','terminals'])],
      ['location','area','power','xy','freeXY',...(!typed&&n.kind==='custom'?['ports']:[])]);
    assert(str(n.tag,32)&&str(n.name)&&optionalText(n.rating,80)&&optionalText(n.note)&&integer(width,0,48),'Проверьте свойства устройства.');
    if(!typed){
      assert(typeof n.kind==='string'&&own(kinds,n.kind),'Проверьте тип устройства.');
      if(n.kind==='custom')validatePorts(n);
      checkTerminals(n,nid);
    }
    if(n.location!==undefined)assert(optionalText(n.location),'Проверьте место установки.');
    if(n.place!==null){
      shape(n.place,['board','row','slot']);
      const p=n.place,b=byId(m.boards,p?.board);
      assertReference(b,'Не найден щит устройства.',address('nodes',nid,'place','board'),referenceTarget('/boards',p.board));
      assert(integer(p.row,1,b.rows)&&integer(p.slot,1,b.slots)&&integer(width,1,b.slots-p.slot+1),'Аппарат выходит за границы DIN-рейки.');
      for(let s=p.slot;s<p.slot+width;s++){const k=JSON.stringify([p.board,p.row,s]);assert(!cells.has(k),'Это место на рейке уже занято.');cells.add(k);}
    }
  }
  for(const [lid,l] of Object.entries(m.links)){
    shape(l,['rank','from','to','label','wires']);shape(l.from,['node','port']);shape(l.to,['node','port']);
    const f=byId(m.nodes,l.from?.node),t=byId(m.nodes,l.to?.node);
    for(const [end,n] of [['from',f],['to',t]]){
      const e=l[end];assertReference(n,'Линия должна соединять два разных устройства.',address('links',lid,end,'node'),referenceTarget('/nodes',e.node));
      assertReference(typeof e.port==='string'&&own(nodePorts(n,m),e.port),'Не найден порт устройства.',address('links',lid,end,'port'),referenceTarget(address('nodes',e.node,'ports'),e.port));
    }
    assert(f!==t,'Линия должна соединять два разных устройства.');
    const a=nodePorts(f,m)[l.from.port],b=nodePorts(t,m)[l.to.port];
    assert(a.dir!=='in'&&b.dir!=='out'&&a.medium===b.medium&&optionalText(l.label),'Порты линии несовместимы.');
    const key=JSON.stringify([l.from.node,l.from.port,l.to.node,l.to.port]);assert(!edges.has(key),'Такая связь уже есть.');edges.add(key);
    checkCollection(l.wires,256,ids);
  }
  checkPhysical(m);
  return m;
}
function newProject(title){return {format:'AES/5',title,boards:{},nodes:{},links:{},areas:{},cables:{}};}
// Synthetic editor fixture, not an actual installation or wiring design.
function makeDemo() {
  const m=newProject('Учебный стенд AC/DC');
  setEntity(m,'boards','main',{tag:'ЩР-01',name:'Главный щит',location:'Зона A',rows:2,slots:12});
  setEntity(m,'boards','reserve',{tag:'ЩР-02',name:'Щит резерва',location:'Зона B',rows:2,slots:12});
  setEntity(m,'boards','solar',{tag:'ЩП-01',name:'Учебный щит DC',location:'Зона C',rows:1,slots:10});
  function add(id,kind,tag,name,rating,board=null,row=1,slot=1,width=kinds[kind][2]){
    setEntity(m,'nodes',id,{kind,tag,name,rating,note:'',width,place:board?{board,row,slot}:null,terminals:{}});
  }
  add('q1','main','QF1','Вводной автомат','2P','main',1,1);
  add('sa1','ats','SA1','Выбор источника','АВР','main',1,3);
  add('kt1','timer','KT1','Реле времени','24 h','main',1,6);
  add('km1','contactor','KM1','Контактор испытательной цепи','2P','main',1,8);
  add('qd1','rcd','QD1','Учебная группа','2P','main',2,1);
  add('q2','breaker','QF2','Освещение','1P','main',2,3);
  add('q3','breaker','QF3','Розетки','1P','main',2,4);
  add('q4','breaker','QF4','Техника','1P','main',2,5);
  add('sa2','ats','SA2','Выбор ветви','АВР','reserve',1,1);
  add('q5','main','QF5','Вход ИБП','2P','reserve',1,4);
  add('kv1','relay','KV1','Контроль DC','12 V','reserve',2,1);
  add('bus','bus','X1','Узел DC','DC','solar',1,5);
  add('fu','fuse','FU1','Линия освещения','DC','solar',1,2);
  add('grid','grid','GS1','Источник AC A','AC');
  add('gen','generator','G1','Источник AC B','AC');
  add('pv','pv','PV1','Учебный источник PV','DC');
  add('mp','mppt','MP1','Контроллер MPPT','DC');
  add('bat','battery','GB1','Учебный аккумулятор','12 V');
  add('ups','ups','UPS1','Учебный инвертор','AC / DC');
  add('lights','loadDC','HL1','Освещение 12 В','12 V');
  add('room','load','EL1','Нагрузка A','AC');
  add('socket','load','EL2','Нагрузка B','AC');
  add('appliance','load','EL3','Нагрузка C','AC');
  function wire(a,ap,b,bp) {setEntity(m,'links','line'+(count(m.links)+1),{from:{node:a,port:ap},to:{node:b,port:bp},label:'',wires:{}});}
  wire('grid','out','q1','in');wire('q1','out','sa1','a');wire('gen','out','sa1','b');
  wire('sa1','out','q5','in');wire('gen','out','kt1','in');wire('q5','out','sa2','a');
  wire('kt1','out','sa2','b');wire('kv1','out','km1','coil');wire('sa2','out','km1','in');wire('km1','out','ups','ac');
  wire('pv','out','mp','in');wire('mp','out','bus','io');wire('bat','io','bus','io');wire('bus','io','kv1','in');
  wire('bus','io','ups','dc');wire('bus','io','fu','in');wire('fu','out','lights','in');
  wire('ups','out','qd1','in');for(const [q,load] of [['q2','room'],['q3','socket'],['q4','appliance']]){wire('qd1','out',q,'in');wire(q,'out',load,'in');}
  demoPhysical(m);
  return checkModel(m);
}
