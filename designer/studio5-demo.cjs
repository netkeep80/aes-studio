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
  ph.places[board]={kind:'board',parent:room,originUm:[100000,100000,1000000],sizeUm:[slots*18000+36000,rows*150000+20000,160000]};
  for(let row=1;row<=rows;row++)ph.rails[board+' / '+row]={place:board,lengthUm:slots*18000,originUm:[18000,40000+(row-1)*150000,20000]};
 }
 const types={};
 function type(name,slots,extra=[]){
  const w=slots*18000,h=90000,d=70000;
  const terminals={in:{pointUm:[9000,0,d]},out:{pointUm:[9000,h,d]}};
  for(const [key,pointUm] of extra)terminals[key]={pointUm};
  types[name]={widthUm:w,sizeUm:[w,h,d],terminals,ports:Object.fromEntries(Object.keys(terminals).map(k=>[k,{[k]:true}])),mountAccess:Object.fromEntries(Object.keys(terminals).map(k=>[gate.addressKey([k]),true]))};
  return name
 }
 const qf=type('Автомат 2P (учебный)',2),sa=type('Переключатель источника',3,[['reserve',[27000,0,70000]]]),kt=type('Реле времени',2),km=type('Контактор',2,[['coil',[27000,0,70000]]]),qd=type('УЗО',2),q=type('Автомат 1P (учебный)',1),xt=type('Клемма',1),kv=type('Реле контроля DC',2),fu=type('Предохранитель DC',1),bus=type('Распределительный блок DC',2);
 p.moduleTypes=types;
 function mount(id,type,board,row,slot){
  p.nodes[id]={type};ph.placements[gate.addressKey([id])]={rail:board+' / '+row,startUm:(slot-1)*18000}
 }
 mount('QF1',qf,main,1,1);mount('SA1',sa,main,1,3);mount('KT1',kt,main,1,6);mount('KM1',km,main,1,8);
 mount('XT1',xt,main,1,11);mount('XT2',xt,main,1,12);
 mount('QD1',qd,main,2,1);mount('QF2',q,main,2,3);mount('QF3',q,main,2,4);mount('QF4',q,main,2,5);mount('XT3',xt,main,2,11);mount('XT4',xt,main,2,12);
 mount('SA2',sa,reserve,1,1);mount('QF5',qf,reserve,1,4);mount('KV1',kv,reserve,2,1);
 mount('FU1',fu,solar,1,2);mount('X1',bus,solar,1,5);
 p.conductorTypes.Cu={material:'Cu',sectionMm2:2.5,limits:{}};
 p.sources.SYN={kind:'synthetic',reference:'Учебный стенд AC/DC: геометрический пример; параметры и законы аппаратов не заданы'};
 // Exact terminal addresses, shared routing and admission. No second route algorithm.
 const links=[
  ['W1',main,['QF1','out'],['SA1','in'],'L'],
  ['W2',main,['SA1','out'],['QD1','in'],'L'],
  ['W3',main,['QD1','out'],['QF2','in'],'L'],
  ['W4',main,['KT1','out'],['KM1','coil'],'signal'],
  ['W5',main,['XT1','out'],['XT3','in'],'N'],
  ['W6',reserve,['SA2','out'],['QF5','in'],'L'],
  ['W7',solar,['FU1','out'],['X1','in'],'plus']
 ];
 for(const [id,board,a,b,role] of links){
  const ends=[a,b];p.connections[id]={ends};
  p=gate.createRoutedWireCandidate(p,board,id,'Cu',ends,null,gate.newWirePath(p,board,ends));
  p.physical.markings??={};p.physical.markings[gate.addressKey(['external',id])]={role,color:gate.automaticMarking(role)};
 }
 gate.admitProject(p);return p
}
module.exports={demo};
