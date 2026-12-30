
// Explicit steady-state circuit basis. No inference of switch states or parallel sources.
const sectionsB2 = [
  // Cu/PVC, multicore cable in conduit, 30 °C air. Columns: mm², 2 and 3 loaded cores.
  [1.5,16.5,15],[2.5,23,20],[4,30,27],[6,38,34],[10,52,46],[16,69,62],
  [25,90,80],[35,111,99],[50,133,118],[70,168,149],[95,201,179],[120,232,206]
];
const sectionsB1=[[1.5,17.5,15.5],[2.5,24,21],[4,32,28],[6,41,36],[10,57,50],[16,76,68],[25,101,89],[35,125,110],[50,151,134],[70,192,171],[95,232,207],[120,269,239]];
const breakerSeries=[1,2,3,4,6,10,13,16,20,25,32,40,50,63,80,100,125,160,200,250];
const coreColors={
  brown:['Коричневый','#824a26'],blue:['Голубой','#1879c1'],black:['Чёрный','#262b30'],
  grey:['Серый','#727d83'],pe:['Жёлто-зелёный','#418045'],red:['Красный','#c24639'],
  violet:['Фиолетовый','#8753a1'],orange:['Оранжевый','#b96713'],white:['Белый','#e8e8df']
};
const serviceModes={DC:'DC',AC1:'AC · 1 фаза',AC3:'AC · 3 фазы, симметрично'};
const signalRoles={L:'Фаза L',L1:'Фаза L1',L2:'Фаза L2',L3:'Фаза L3',N:'Нейтраль N',PE:'Защитный PE',plus:'DC +',minus:'DC −',signal:'Сигнал',other:'Другое'};
function rolesFor(md,neutral=false){
  if(md==='PE')return ['PE'];
  if(neutral)return ['N'];
  if(md==='DC')return ['plus','minus','other'];
  if(md==='CTRL')return ['signal','other'];
  return ['L','L1','L2','L3','N','other'];
}
const defaultColor={L:'brown',L1:'brown',L2:'black',L3:'grey',N:'blue',PE:'pe',plus:'red',minus:'black',signal:'violet',other:'grey'};
const finiteRange=(x,lo,hi)=>Number.isFinite(x)&&x>=lo&&x<=hi;
const positive=x=>Number.isFinite(x)&&x>0;
const pointShape=p=>dict(p)&&count(p)===2&&own(p,'x')&&own(p,'y');
const pointOK=p=>pointShape(p)&&finiteRange(p.x,0,50000)&&finiteRange(p.y,0,50000);
function validWireColor(role,color){
  if(role==='PE')return color==='pe';
  if(role==='N')return color==='blue';
  return own(coreColors,color)&&color!=='pe';
}
function checkPhysical(m){
  for(const [aid,a] of Object.entries(m.areas)){
    shape(a,['rank','name','type'],['parent','xy','area']);
    assert(!own(a,'parent')||typeof a.parent==='string','Некорректный родитель.');
    if(a.type==='room')assertReference(byId(m.areas,a.parent)?.type==='building','Проверьте здание и помещение.',address('areas',aid,'parent'),referenceTarget('/areas',a.parent));
    assert(str(a.name)&&((a.type==='building'&&!a.parent)||a.type==='room'),'Проверьте здание и помещение.');
  }
  for(const collection of ['areas','boards','nodes'])for(const [key,item] of Object.entries(m[collection])){
    assertReference(!own(item,'area')||typeof item.area==='string'&&(!item.area||!!byId(m.areas,item.area)),'Область размещения отсутствует.',address(collection,key,'area'),referenceTarget('/areas',item.area));
    assert(item.xy==null||pointOK(item.xy),'Некорректные координаты на плане.');
  }
  for(const n of Object.values(m.nodes))assert(n.freeXY==null||pointOK(n.freeXY),'Проверьте положение устройства в свободной сети.');
  if(m.diagramRoutes!=null){
    assert(dict(m.diagramRoutes),'Повреждены настройки трасс.');
    let count=0;
    for(const [view,routes] of Object.entries(m.diagramRoutes)){
      assert(['free','panels','buildings'].includes(view)&&dict(routes),'Некорректная трасса схемы.');
      for(const [key,r] of Object.entries(routes)){
        shape(r,[],['color','points']);
        assert(++count<=100000&&str(key,400),'Некорректная трасса схемы.');
        assertReference(validDiagramKey(m,view,key),'Некорректная трасса схемы.',address('diagramRoutes',view,key),key);
        assert(r.color==null||typeof r.color==='string'&&/^#[a-f0-9]{6}$/i.test(r.color),'Некорректный цвет трассы.');
        if(r.points!=null)assert(Array.isArray(r.points)&&r.points.length>=2&&r.points.length<=256&&r.points.every((p,i)=>
          pointShape(p)&&finiteRange(p.x,0,51000)&&finiteRange(p.y,0,51000)&&(!i||p.x===r.points[i-1].x||p.y===r.points[i-1].y)),'Трасса должна содержать горизонтальные и вертикальные участки.');
      }
    }
  }
  for(const n of Object.values(m.nodes))if(n.power!=null){
    const p=n.power;shape(p,['role','mode','watts','volts','pf']);assert(['source','load'].includes(p.role)&&typeof p.mode==='string'&&own(serviceModes,p.mode)&&positive(p.watts)&&positive(p.volts)&&finiteRange(p.pf,0.01,1),'Проверьте электрические данные устройства.');
  }
  const usage=new Set();
  function stock(s,at){
    assert(['Cu','Al'].includes(s.material)&& (s.length===null||positive(s.length)) && (s.section===null||positive(s.section))&&optionalText(s.mark,120),'Проверьте марку, материал, длину и сечение.');
    if(s.design!=null){
      const d=s.design;shape(d,['members','factor','drop','method']);assert(dict(d.members)&&finiteRange(d.factor,.01,1)&&finiteRange(d.drop,.01,20)&&['B1','B2',''].includes(d.method),'Проверьте условия расчёта.');
      for(const [i,v] of Object.entries(d.members))assertReference(v===true&&!!byId(m.nodes,i),'Проверьте условия расчёта.',at+address('design','members',i),address('nodes',i));
    }
  }
  for(const [cid,c] of Object.entries(m.cables)){shape(c,['rank','name','cores','material','length','section','mark'],['design']);stock(c,address('cables',cid));assert(str(c.name,100)&&integer(c.cores,1,128),'Проверьте кабель.');}
  for(const [lid,l] of Object.entries(m.links)){
    for(const [wid,w] of Object.entries(l.wires)){
      const at=address('links',lid,'wires',wid);
      assert(typeof w.cable==='string'&&(w.core===null||Number.isInteger(w.core)),'Некорректный адрес жилы.');
      const stockKeys=['material','length','section','mark'];
      const hasStock=!w.cable||stockKeys.some(k=>own(w,k))||own(w,'design');
      shape(w,['rank','name','color','role','a','b','cable','core',...(hasStock?stockKeys:[])],['routes',...(hasStock?['design']:[])]);
      if(hasStock)stock(w,at);
      assert(str(w.name,100)&&typeof w.color==='string'&&own(coreColors,w.color)&&typeof w.role==='string'&&own(signalRoles,w.role)&&own(w,'a')&&own(w,'b')&&(w.a===null||str(w.a,80))&&(w.b===null||str(w.b,80)),'Проверьте обозначения провода.');
      assert(validWireColor(w.role,w.color),'Проверьте цвет PE и N.');
      const f=byId(m.nodes,l.from.node),t=byId(m.nodes,l.to.node),md=nodePorts(f,m)[l.from.port].medium;
      const ta=terminalFor(nodeSpec(f,m),l.from.port,w.a,at+'/a',l.from.node),tb=terminalFor(nodeSpec(t,m),l.to.port,w.b,at+'/b',l.to.node);
      assert(rolesFor(md,f.kind==='neutralBus'||t.kind==='neutralBus').includes(w.role),'Функция жилы не соответствует портам.');
      if(w.cable){const c=byId(m.cables,w.cable);assertReference(c,'Не найден кабель провода.',at+'/cable',referenceTarget('/cables',w.cable));assert(integer(w.core,1,c.cores),'Номер жилы вне кабеля.');const key=w.cable+':'+w.core;assert(!usage.has(key),'Эта жила кабеля уже занята.');usage.add(key);}
      else assert(w.core===null,'У отдельного провода нет номера жилы кабеля.');
      assert(w.routes==null || dict(w.routes),'Некорректная запись трасс.');
      for(const [owner,points] of Object.entries(w.routes||{})){
        const source=at+address('routes',owner),target=address('boards',owner);
        assertReference(own(m.boards,owner),'Некорректная ручная трасса. Щит не найден.',source,target);
        assert(Array.isArray(points)&&points.length<=64&&points.every(pointOK),'Некорректная ручная трасса.');
        assertReference((f.place?.board===owner||t.place?.board===owner)&&ta?.entry&&tb?.entry,
          'Некорректная ручная трасса: нужен щит физического конца и геометрия обеих клемм. Сначала сбросьте трассу.',source,target);
      }
    }
  }
}
function loadCurrent(p){
  const phases=p.mode==='AC3'?Math.sqrt(3):1, pf=p.mode==='DC'?1:p.pf;
  return p.watts/(p.volts*phases*pf);
}
function calculateCircuit(project,item,media=[]){
  const d=item.design||{},profiles=Object.keys(d.members||{}).sort(keyCompare).map(id=>byId(project.nodes,id)?.power);
  const fail=reason=>({reason});
  if(!profiles.length||profiles.some(p=>!p))return fail('Укажите мощность устройств и состав питаемой группы.');
  const p=profiles[0],dc=p.mode==='DC',three=p.mode==='AC3';
  if(profiles.some(q=>q.mode!==p.mode||q.volts!==p.volts))return fail('Разные напряжения или фазность. Разделите расчётные группы.');
  if(profiles.length>1&&profiles.some(q=>q.role==='source'))return fail('Для источника задайте отдельный расчётный режим.');
  if(media.some(md=>md!==(dc?'DC':'AC')))return fail('Среда портов и выбранной группы различается.');
  let real=0,reactive=0;
  for(const q of profiles){const i=loadCurrent(q),pf=dc?1:q.pf;real+=i*pf;reactive+=i*Math.sqrt(1-pf*pf);}
  const current=Math.hypot(real,reactive),result={current};
  if(!positive(current))return fail('Ток вне диапазона расчёта.');
  const method=item.cores?'B2':'B1';
  if(item.material!=='Cu'||d.method!==method)return {...result,reason:'Для подбора требуется медь, ПВХ и метод '+method+'.'};
  if(!finiteRange(d.factor,.01,1)||!finiteRange(d.drop,.01,20))return {...result,reason:'Проверьте коэффициент условий и бюджет падения.'};
  if(!item.cores && ['PE','N','signal'].includes(item.role))return {...result,reason:'Этой жиле требуется отдельная методика расчёта.'};
  if(!positive(item.length))return {...result,reason:'Укажите длину трассы в одну сторону.'};
  if(item.cores && item.cores<(three?3:2))return {...result,reason:'Недостаточно жил для выбранного режима.'};
  const nominal=breakerSeries.find(x=>x>=current-1e-10);
  // Upper estimate of Cu resistance at working temperature, Ω·mm²/km;
  // X = 0.08 Ω/km for AC. Length is one way in metres.
  const evaluate=([section,i2,i3])=>{
    const iz=(three?i3:i2)*d.factor;
    const volts=(three?Math.sqrt(3):2)*item.length/1000*(23.7*real/section+(dc?0:.08*reactive));
    return {section,iz,percent:100*volts/p.volts,volts};
  };
  const rows=(method==='B2'?sectionsB2:sectionsB1).map(evaluate);
  const candidate=rows.find(x=>nominal && x.iz>=nominal && x.percent<=d.drop);
  const actual=rows.find(x=>x.section===item.section);
  return {...result,nominal:candidate?nominal:null,candidate,actual,reason:candidate?'':'Нет пары сечение / номинал в диапазоне таблицы.'};
}
function boardRoute(w,bid){return w?.routes&&own(w.routes,bid)?w.routes[bid]:[];}
function stockBase(){return {mark:'',material:'Cu',section:null,length:null};}
function newWire(md,number){
  const role=md==='PE'?'PE':md==='DC'?'plus':md==='CTRL'?'signal':'L';
  return {...stockBase(),name:'W'+number,role,color:defaultColor[role],a:null,b:null,cable:'',core:null,routes:{}};
}
function physicalRows(m){return entries(m,'links').flatMap(([linkKey,link])=>wireEntries(link).map(([wireKey,wire])=>({wireKey,linkKey,wire,link})));}
function areaTitle(m,aid){const a=byId(m.areas,aid);if(!a)return '';return a.type==='room'?areaTitle(m,a.parent)+' / '+a.name:a.name;}
function placeGroup(m,nodeKey){
  const n=byId(m.nodes,nodeKey);
  if(n.place){const b=byId(m.boards,n.place.board);return {id:n.place.board,title:b.tag+' · '+b.name,area:b.area||'',type:'Щит'};}
  if(n.area)return {id:n.area,title:areaTitle(m,n.area),area:n.area,type:'Место'};
  return {id:nodeKey,title:n.location?n.location+' · '+n.tag:n.tag+' · '+n.name,area:'',type:'Устройство'};
}
// Synthetic dimensions and loads for editor regression, not measurements.
function demoPhysical(m){
  setEntity(m,'areas','house',{name:'Учебный корпус A',type:'building'});
  setEntity(m,'areas','plant',{name:'Учебный корпус B',type:'building'});
  setEntity(m,'areas','hall',{name:'Зона A',type:'room',parent:'house'});
  setEntity(m,'areas','living',{name:'Лаборатория',type:'room',parent:'house'});
  setEntity(m,'areas','utility',{name:'Зона B',type:'room',parent:'plant'});
  entries(m,'boards').forEach(([,b],i)=>b.area=['hall','living','utility'][i]);
  for(const n of Object.values(m.nodes))if(!n.place)n.area=['load','loadDC'].includes(n.kind)?'living':'utility';
  for(const [nid,role,mode,watts,volts] of [['room','load','AC1',690,230],['socket','load','AC1',1150,230],['appliance','load','AC1',2300,230],['lights','load','DC',24,12],['grid','source','AC1',5750,230],['gen','source','AC1',3450,230]]){
    m.nodes[nid].power={role,mode,watts,volts,pf:1};
  }
  const nBus={kind:'neutralBus',tag:'XN1',name:'Нейтраль группы',rating:'N',note:'',width:1,place:{board:'main',row:2,slot:8},terminals:{}};
  const peBus={...nBus,kind:'earthBus',tag:'XPE1',name:'Защитная шина',rating:'PE',place:{board:'main',row:2,slot:10},terminals:{}};
  setEntity(m,'nodes','xn',nBus);setEntity(m,'nodes','xpe',peBus);
  for(const key of ['socket','appliance'])m.nodes[key].kind='groundedLoad';
  entries(m,'links').forEach(([,l],i)=>{
    const md=nodePorts(m.nodes[l.from.node])[l.from.port].medium;
    const w=newWire(md,i+1);w.mark='Учебный провод';w.length=.5;w.section=1.5;put(l.wires,'w'+(i+1),w);
    if(['room','socket','appliance','lights'].includes(l.to.node)){
      const c={...stockBase(),name:'КБ-'+(i+1),mark:'Учебная линия',cores:3,section:2.5,length:15,
        design:{method:'B2',members:{[l.to.node]:true},factor:1,drop:3}};
      setEntity(m,'cables','c'+i,c);w.cable='c'+i;w.core=1;
    }
  });
  for(const dest of ['socket','appliance']){
    const [,feeder]=entries(m,'links').find(([,l])=>l.to.node===dest),cid=wireEntries(feeder)[0][1].cable;
    for(const [origin,port,toPort,role,core] of [['xn','n','in','N',2],['xpe','pe','pe','PE',3]]){
      const w={...newWire(role==='N'?'AC':'PE',0),name:dest+'-'+role,role,color:defaultColor[role],cable:cid,core};
      const key='wire-'+dest+role;setEntity(m,'links','link-'+dest+role,{from:{node:origin,port},to:{node:dest,port:toPort},label:'',wires:{[key]:{...w,rank:0}}});
    }
  }
  // These are explicit synthetic fixture definitions, not manufacturer data.
  // No inference of physical terminals or assignments is performed for user projects.
  const pair=[['in','in',.5,'top'],['out','out',.5,'bottom']];
  const twoPole=[['in','in',.25,'top'],['in-N','in',.75,'top'],['out','out',.25,'bottom'],['out-N','out',.75,'bottom']];
  const ats=[['a','a',.25,'top'],['b','b',.75,'top'],['out','out',.5,'bottom']];
  const specs={
    main:twoPole,rcd:twoPole,breaker:pair,timer:pair,fuse:pair,mppt:pair,
    ats,relay:pair,contactor:[['in','in',.25,'top'],['coil','coil',.75,'top'],['out','out',.5,'bottom']],
    bus:[['io','io',.5,'bottom']],neutralBus:[['n','n',.5,'bottom']],earthBus:[['pe','pe',.5,'bottom']],
    grid:[['out','out',.5,'bottom']],generator:[['out','out',.5,'bottom']],pv:[['out','out',.5,'bottom']],
    battery:[['io','io',.5,'bottom']],ups:[['ac','ac',.5,'top'],['dc','dc',.25,'bottom'],['out','out',.75,'bottom']],
    load:[['in','in',.5,'top']],loadDC:[['in','in',.5,'top']],
    groundedLoad:[['in','in',.25,'top'],['in-N','in',.75,'top'],['pe','pe',.5,'bottom']]
  };
  for(const n of Object.values(m.nodes)){
    n.terminals=Object.fromEntries(specs[n.kind].map(([key,port,x,side])=>[key,{ports:{[port]:true},entry:{x,side}}]));
  }
  for(const {link:l,wire:w} of physicalRows(m)){
    w.a=l.from.port;
    w.b=w.role==='N'&&m.nodes[l.to.node].kind==='groundedLoad'?'in-N':l.to.port;
  }
}
