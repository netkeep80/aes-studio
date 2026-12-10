'use strict';
// A synthetic working-place example in the current canonical model.
// No manufacturer ratings, safety claims, or implicit electrical continuity.
const gate=require('./studio5-gate.cjs');
function demo(){
 let p=gate.emptyProject('Учебный стенд AC/DC');
 const main='Главный щит',reserve='Щит резерва',solar='Учебный щит DC';
 const ph=p.physical;
 ph.places['Учебное здание']={kind:'building',sizeUm:[10000000,10000000,4000000]};
 for(const [board,room,rows,slots,x] of [[main,'Зона A',2,12,0],[reserve,'Зона B',2,12,3000000],[solar,'Зона C',1,10,6000000]]){
  ph.places[room]={kind:'room',parent:'Учебное здание',originUm:[x,0,0],sizeUm:[3000000,4000000,3000000]};
  ph.places[board]={kind:'board',parent:room,originUm:[100000,100000,1000000],sizeUm:[slots*18000+36000,rows*110000+20000,160000]};
  for(let row=1;row<=rows;row++)ph.rails[board+' / '+row]={place:board,lengthUm:slots*18000,originUm:[18000,20000+(row-1)*110000,20000]};
 }
 const types={};
 function type(name,facade,slots,top,bottom,contacts={},modes={},fixed={}){
  const w=slots*18000,h=90000,d=70000;
  const terminals=Object.fromEntries([top,bottom].flatMap((side,y)=>side.map((k,i)=>[k,{pointUm:[Math.round((i+.5)*w/side.length/1000)*1000,y*h,d]}])));
  const t={...(facade?{facade}:{}),widthUm:w,sizeUm:[w,h,d],terminals,ports:Object.fromEntries(Object.keys(terminals).map(k=>[k,{[k]:true}])),mountAccess:Object.fromEntries(Object.keys(terminals).map(k=>[gate.addressKey([k]),true]))};
  const relations=entries=>Object.fromEntries(Object.entries(entries).map(([k,ends])=>[k,{ends,limits:{}}]));
  if(Object.keys(fixed).length)t.fixed=relations(fixed);
  if(Object.keys(contacts).length)t.behavior={parameters:{},inputs:{},contacts:relations(contacts),modes:Object.fromEntries(Object.entries(modes).map(([k,closed])=>[k,{equations:{},constraints:{},closedContacts:Object.fromEntries(closed.map(c=>[c,true]))}])),transitions:{}};
  types[name]=t;return name
 }
 const poles={L:['L-in','L-out'],N:['N-in','N-out']},two={closed:['L','N'],open:[]},one={closed:['L'],open:[]};
 const qf=type('Автомат 2P (учебный)','breaker',2,['L-in','N-in'],['L-out','N-out'],poles,two);
 const sa=type('Переключатель источника','changeover',3,['A-L','A-N','B-L','B-N'],['L-out','N-out'],{AL:['A-L','L-out'],AN:['A-N','N-out'],BL:['B-L','L-out'],BN:['B-N','N-out']},{A:['AL','AN'],B:['BL','BN'],off:[]});
 const kt=type('Реле времени','timer',2,['A1','COM'],['A2','NO'],{K:['COM','NO']},{closed:['K'],open:[]});
 const km=type('Контактор','contactor',2,['L-in','N-in','A1'],['L-out','N-out','A2'],poles,two);
 const qd=type('УЗО (учебное)','rcd',2,['L-in','N-in'],['L-out','N-out'],poles,two);
 const q=type('Автомат 1P (учебный)','breaker',1,['L-in'],['L-out'],{L:poles.L},one);
 const xt=type('Клемма','terminal',1,['in'],['out'],{},{},{bridge:['in','out']});
 const kv=type('Реле контроля DC','relay',2,['+','COM'],['-','NO'],{K:['COM','NO']},{closed:['K'],open:[]});
 const fu=type('Предохранитель DC','fuse',1,['in'],['out'],{F:['in','out']},{intact:['F'],open:[]});
 const bus=type('Распределительный блок DC','distribution',2,['in'],['out1','out2'],{},{},{B1:['in','out1'],B2:['in','out2']});
 // All contacts are illustrative, explicitly selected static states, not trip/timing laws.
 types[sa].contactGroups={L:{members:{AL:true,BL:true},maxClosed:1,source:'SYN'},N:{members:{AN:true,BN:true},maxClosed:1,source:'SYN'}};
 p.moduleTypes=types;
 function mount(id,type,board,row,slot){
  p.nodes[id]={type};if(types[type].behavior)p.initial[id]={state:{q:Object.keys(types[type].behavior.modes)[0],x:{}}};ph.placements[gate.addressKey([id])]={rail:board+' / '+row,startUm:(slot-1)*18000}
 }
 mount('QF1',qf,main,1,1);mount('SA1',sa,main,1,3);mount('KT1',kt,main,1,6);mount('KM1',km,main,1,8);
 mount('XT1',xt,main,1,11);mount('XT2',xt,main,1,12);
 mount('QD1',qd,main,2,1);mount('QF2',q,main,2,3);mount('QF3',q,main,2,4);mount('QF4',q,main,2,5);mount('XT3',xt,main,2,11);mount('XT4',xt,main,2,12);
 mount('SA2',sa,reserve,1,1);mount('QF5',qf,reserve,1,4);mount('KV1',kv,reserve,2,1);
 mount('FU1',fu,solar,1,2);mount('X1',bus,solar,1,5);mount('X2',bus,solar,1,8);
 const source=type('Источник AC (учебный)',null,2,[],['L','N']),load=type('Нагрузка AC (учебная)',null,2,['L','N'],[]);
 const dcSource=type('Источник PV (учебный)',null,3,[],['+','-']),battery=type('Аккумулятор (учебный)',null,3,[],['+','-']),dcLoad=type('Освещение DC (учебное)',null,2,['+','-'],[]);
 const mp=type('Контроллер MPPT (учебный)',null,4,['PV+','PV-'],['DC+','DC-']),ups=type('ИБП / инвертор (учебный)',null,5,['AC-L','AC-N','DC+','DC-'],['OUT-L','OUT-N']);
 const boundary=(t,id,keys)=>{(types[t].powerBoundaries??={})[id]={terminals:Object.fromEntries(keys.map(k=>[k,true]))}};
 for(const t of [source,load])boundary(t,'AC',['L','N']);
 for(const t of [dcSource,battery,dcLoad])boundary(t,'DC',['+','-']);
 boundary(mp,'PV',['PV+','PV-']);boundary(mp,'DC',['DC+','DC-']);
 boundary(ups,'AC-in',['AC-L','AC-N']);boundary(ups,'DC-in',['DC+','DC-']);boundary(ups,'AC-out',['OUT-L','OUT-N']);
 // No ideal conductive path or invented efficiency inside either converter.
 for(const [id,t,room,originUm] of [['GS1',source,'Зона A',[30000,20000,1020000]],['G1',source,'Зона B',[30000,20000,1020000]],['EL1',load,'Зона A',[400000,450000,1020000]],['EL2',load,'Зона A',[500000,450000,1020000]],['EL3',load,'Зона B',[500000,450000,1020000]],['UPS1',ups,'Зона B',[400000,200000,1020000]],['PV1',dcSource,'Зона C',[30000,20000,1020000]],['MP1',mp,'Зона C',[400000,20000,1020000]],['GB1',battery,'Зона C',[500000,300000,1020000]],['HL1',dcLoad,'Зона C',[400000,450000,1020000]]]){
  p.nodes[id]={type:t};ph.placements[gate.addressKey([id])]={place:room,originUm}
 }
 p.conductorTypes.Cu={material:'Cu',sectionMm2:2.5,limits:{}};
 p.sources.SYN={kind:'synthetic',reference:'Учебный стенд AC/DC: условные контактные состояния; паспортные параметры, динамика и гарантии не заданы'};
 // Exact terminal addresses, shared routing and admission. No second route algorithm.
 const links=[
  ['W1',main,['QF1','L-out'],['SA1','A-L'],'L'],
  ['W1N',main,['QF1','N-out'],['SA1','A-N'],'N'],
  ['W2',main,['KM1','L-out'],['QD1','L-in'],'L'],
  ['W2N',main,['KM1','N-out'],['QD1','N-in'],'N'],
  ['W3',main,['QD1','L-out'],['QF2','L-in'],'L'],
  ['W3B',main,['QD1','L-out'],['QF3','L-in'],'L'],
  ['W3C',main,['QD1','L-out'],['QF4','L-in'],'L'],
  ['W4',main,['KT1','NO'],['KM1','A1'],'signal'],
  ['W5',main,['XT1','out'],['XT3','in'],'N'],
  ['W6',reserve,['SA2','L-out'],['QF5','L-in'],'L'],
  ['W6N',reserve,['SA2','N-out'],['QF5','N-in'],'N'],
  ['W7',solar,['FU1','out'],['X1','in'],'plus']
 ];
 for(const [id,board,a,b,role] of links){
  const ends=[a,b];p.connections[id]={ends};
  p=gate.createRoutedWireCandidate(p,board,id,'Cu',ends,null,gate.newWirePath(p,board,ends));
  p.physical.markings??={};p.physical.markings[gate.addressKey(['external',id])]={role,color:gate.automaticMarking(role)};
 }
 const building='Учебное здание';
 for(const [id,frame,a,b,role] of [
  ['AC1L','Зона A',['GS1','L'],['QF1','L-in'],'L'],['AC1N','Зона A',['GS1','N'],['QF1','N-in'],'N'],
  ['AC2L',building,['G1','L'],['SA1','B-L'],'L'],['AC2N',building,['G1','N'],['SA1','B-N'],'N'],
  ['DC+',building,['X1','out1'],['KV1','+'],'plus'],['DC-',building,['X2','out1'],['KV1','-'],'minus'],
  ['UPSoutL',building,['UPS1','OUT-L'],['KM1','L-in'],'L'],['UPSoutN',building,['UPS1','OUT-N'],['KM1','N-in'],'N'],
  ['PVL','Зона C',['PV1','+'],['MP1','PV+'],'plus'],['PVN','Зона C',['PV1','-'],['MP1','PV-'],'minus'],
  ['MPplus','Зона C',['MP1','DC+'],['FU1','in'],'plus'],['MPminus','Зона C',['MP1','DC-'],['X2','in'],'minus'],
  ['LIGHTplus','Зона C',['X1','out2'],['HL1','+'],'plus'],['LIGHTminus','Зона C',['X2','out2'],['HL1','-'],'minus'],
  ['EL1L','Зона A',['QF2','L-out'],['EL1','L'],'L'],['EL1N','Зона A',['QD1','N-out'],['EL1','N'],'N'],
  ['EL2L','Зона A',['QF3','L-out'],['EL2','L'],'L'],['EL2N','Зона A',['QD1','N-out'],['EL2','N'],'N'],
  ['EL3L',building,['QF4','L-out'],['EL3','L'],'L'],['EL3N',building,['QD1','N-out'],['EL3','N'],'N']
 ]){
  const ends=[a,b];p.connections[id]={ends};p.conductors[id]={type:'Cu',ends,lengthM:null};
  p=gate.commonRouteCandidate(p,frame,id,'wire',gate.autoCommonRoute(p,frame,id,'wire',null));
  p.physical.markings??={};p.physical.markings[gate.addressKey(['external',id])]={role,color:gate.automaticMarking(role)}
 }
 p.cableTypes.Cu3={cores:{a:{type:'Cu'},b:{type:'Cu'},reserve:{type:'Cu'}},limits:{}};
 for(const [id,frame,a,b,roles,shell,length] of [
  ['C-RES',building,[['SA1','L-out'],['SA1','N-out']],[['SA2','A-L'],['SA2','A-N']],['L','N'],[[300,300,1160],[3200,300,1160]],3.5],
  ['C-UPS-AC','Зона B',[['QF5','L-out'],['QF5','N-out']],[['UPS1','AC-L'],['UPS1','AC-N']],['L','N'],[[350,300,1160],[480,300,1160]],0.6],
  ['C-BAT','Зона C',[['GB1','+'],['GB1','-']],[['X1','out2'],['X2','out2']],['plus','minus'],[[550,450,1160],[300,250,1160]],0.8],
  ['C-UPS-DC',building,[['X1','out1'],['X2','out1']],[['UPS1','DC+'],['UPS1','DC-']],['plus','minus'],[[6300,300,1160],[3500,300,1160]],3.5]
 ]){
  const assignments=Object.fromEntries(['a','b'].map((k,i)=>[k,{ends:[a[i],b[i]]}]));
  for(const [k,v] of Object.entries(assignments))p.connections[id+'/'+k]={ends:v.ends};
  p=gate.cableEditCandidate(p,frame,'create',id,'Cu3',length,assignments,gate.newCablePath(p,frame,shell));
  for(const [i,k] of ['a','b'].entries())p.physical.markings[gate.addressKey(['core',id,k])]={role:roles[i],color:gate.automaticMarking(roles[i])}
 }
 p.profiles={AC:{currentKind:'AC1',frequencyHz:50,description:'Условный режим AC, наблюдения неполны',source:'synthetic'},DC:{currentKind:'DC',description:'Условный режим DC, наблюдения неполны',source:'synthetic'}};
 function scenario(profile,observations){
  const ac=profile==='AC',injections={},voltages={};
  for(const [id,a,b,I,U] of observations){
   injections[gate.addressKey([id,a])]=ac?[I,0]:I*1000;
   injections[gate.addressKey([id,b])]=ac?[-I,0]:-I*1000;
   const ends=[[id,a],[id,b]],k=gate.pairKey(...ends),ordered=gate.pairSegments(k);
   const v=ordered[0][1]===a?U:-U;voltages[k]=ac?[v,0]:v
  }
  return {profile,topologyComplete:false,injectionsComplete:false,[ac?'injectionsA':'injectionsMa']:injections,voltages}
 }
 p.scenarios={AC:scenario('AC',[['GS1','L','N',6,230],['UPS1','AC-L','AC-N',-6,230],['UPS1','OUT-L','OUT-N',6,230],['EL1','L','N',-3,230],['EL2','L','N',-2,230],['EL3','L','N',-1,230]]),DC:scenario('DC',[['PV1','+','-',4,18],['MP1','PV+','PV-',-4,18],['MP1','DC+','DC-',3,12],['GB1','+','-',2,12],['UPS1','DC+','DC-',-4,12],['HL1','+','-',-1,12]])};
 const width=224,positions=new Map();
 // Authored diagram coordinates for the teaching example, arranged by function.
 const columns=[
  ['GS1','G1','PV1','GB1'],
  ['QF1','SA1','MP1','FU1','X1','X2'],
  ['SA2','QF5','UPS1','KV1','HL1'],
  ['KT1','KM1','QD1','XT1','XT2'],
  ['QF2','QF3','QF4','XT3','XT4'],
  ['EL1','EL2','EL3']
 ];
 for(const [i,ids] of columns.entries()){
  let y=36;for(const id of ids){positions.set(gate.addressKey([id]),[36+i*320,y]);y+=35+Math.max(1,Object.keys(p.moduleTypes[p.nodes[id].type].ports).length)*26+48}
 }
 p.layout=gate.layoutValue(positions,new Map(),new Map(),null,width);
 const free=gate.arrangePhysicalNetwork(p,'board');
 p=gate.networkLayoutCandidate(p,'board',{positions:Object.fromEntries(free),buses:{'Кабель резерва':{'/core/C-RES/a':true,'/core/C-RES/b':true}}});
 gate.admitProject(p);return p
}
module.exports={demo};
