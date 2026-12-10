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
 mount('FU1',fu,solar,1,2);mount('X1',bus,solar,1,5);
 const source=type('Источник AC (учебный)',null,2,[],['L','N']),load=type('Нагрузка AC (учебная)',null,2,['L','N'],[]);
 for(const [id,t,room,originUm] of [['GS1',source,'Зона A',[30000,20000,1020000]],['G1',source,'Зона B',[30000,20000,1020000]],['EL1',load,'Зона A',[400000,450000,1020000]],['EL2',load,'Зона A',[500000,450000,1020000]],['EL3',load,'Зона B',[500000,450000,1020000]]]){
  p.nodes[id]={type:t};ph.placements[gate.addressKey([id])]={place:room,originUm}
 }
 p.conductorTypes.Cu={material:'Cu',sectionMm2:2.5,limits:{}};
 p.sources.SYN={kind:'synthetic',reference:'Учебный стенд AC/DC: условные контактные состояния; паспортные параметры, динамика и гарантии не заданы'};
 // Exact terminal addresses, shared routing and admission. No second route algorithm.
 const links=[
  ['W1',main,['QF1','L-out'],['SA1','A-L'],'L'],
  ['W1N',main,['QF1','N-out'],['SA1','A-N'],'N'],
  ['W2',main,['SA1','L-out'],['QD1','L-in'],'L'],
  ['W2N',main,['SA1','N-out'],['QD1','N-in'],'N'],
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
  ['RESL',building,['SA1','L-out'],['SA2','A-L'],'L'],['RESN',building,['SA1','N-out'],['SA2','A-N'],'N'],
  ['DC+',building,['X1','out1'],['KV1','+'],'plus'],
  ['EL1L','Зона A',['QF2','L-out'],['EL1','L'],'L'],['EL1N','Зона A',['QD1','N-out'],['EL1','N'],'N'],
  ['EL2L','Зона A',['QF3','L-out'],['EL2','L'],'L'],['EL2N','Зона A',['QD1','N-out'],['EL2','N'],'N'],
  ['EL3L',building,['QF4','L-out'],['EL3','L'],'L'],['EL3N',building,['QD1','N-out'],['EL3','N'],'N']
 ]){
  const ends=[a,b];p.connections[id]={ends};p.conductors[id]={type:'Cu',ends,lengthM:null};
  p=gate.commonRouteCandidate(p,frame,id,'wire',gate.autoCommonRoute(p,frame,id,'wire',null));
  p.physical.markings??={};p.physical.markings[gate.addressKey(['external',id])]={role,color:gate.automaticMarking(role)}
 }
 p.profiles={AC:{currentKind:'AC1',frequencyHz:50,description:'Учебный AC, наблюдения неполны',source:'synthetic'},DC:{currentKind:'DC',description:'Учебный DC, наблюдения неполны',source:'synthetic'}};
 p.scenarios={AC:{profile:'AC',topologyComplete:false,injectionsComplete:false,injectionsA:{'/GS1/L':[6,0],'/GS1/N':[-6,0],'/EL1/L':[-3,0],'/EL1/N':[3,0],'/EL2/L':[-2,0],'/EL2/N':[2,0],'/EL3/L':[-1,0],'/EL3/N':[1,0]},voltages:{}},DC:{profile:'DC',topologyComplete:false,injectionsComplete:false,injectionsMa:{},voltages:{}}};
 const width=224,positions=gate.arrangeElectrical(gate.electricalProjection(p).modules,width);
 p.layout=gate.layoutValue(positions,new Map(),new Map(),null,width);
 gate.admitProject(p);return p
}
module.exports={demo};
