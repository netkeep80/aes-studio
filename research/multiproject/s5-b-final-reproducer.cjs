'use strict';
const assert=require('node:assert/strict');
const {analyze}=require('./electrical-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,r=(n,d=1)=>({n:String(n),d:String(d)}),eq=(a,b)=>assert.deepEqual(a,b);
const shell=()=>({format:'AES/research-s5-b2',name:'Синтетические многополюсники',sources:clone(F.sources),profiles:{...clone(F.profiles),ac:{currentKind:'AC1',description:'AC1',source:'synthetic',frequencyHz:50},three:{currentKind:'AC3',description:'Точный фазный подкласс',source:'synthetic',frequencyHz:50}},
 moduleTypes:{},conductorTypes:{Cu4:clone(F.conductorTypes.Cu4)},cableTypes:{},nodes:{},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},initial:{}});
const T=ts=>({ports:{},terminals:Object.fromEntries(ts.map(k=>[k,{}]))});
const wire=(p,id,a,b)=>p.conductors[id]={type:'Cu4',ends:[a,b]};
const U=(a,b)=>({domain:'real',unit:'V',across:[a,b]}),I=(a,positive='into')=>({domain:'real',unit:'A',through:a,positive});
function converter(){
 const p=shell(),c={...T(['ip','in','op','on']),powerBoundaries:{input:{terminals:['ip','in']},output:{terminals:['op','on']}},
  quantities:{Ui:U('ip','in'),Ii:I('ip'),Uo:U('op','on'),Io:I('op','out')},
  behavior:{parameters:{eta:{unit:'1',value:0.5}},inputs:{},modes:{on:{equations:[['eq',['mul',['ref','Uo'],['ref','Io']],['mul',['ref','eta'],['mul',['ref','Ui'],['ref','Ii']]]]],constraints:[]},off:{equations:[['eq',['ref','Io'],['num',0,'A']]],constraints:[]}},transitions:{}}};
 p.moduleTypes={Converter:c,Two:T(['p','n'])};p.nodes={C:{type:'Converter'},S:{type:'Two'},L:{type:'Two'}};p.initial.C={state:{q:'on',x:{}}};
 for(const [id,a,b] of [['1',['S','p'],['C','ip']],['2',['C','in'],['S','n']],['3',['C','op'],['L','p']],['4',['L','n'],['C','on']]])wire(p,id,a,b);
 const vals=[['S','p',8],['S','n',-8],['C','ip',-8],['C','in',8],['C','op',2],['C','on',-2],['L','p',-2],['L','n',2]];
 const volts=[['C','ip','in',24],['C','op','on',48]];
 p.scenarios.D={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:Object.fromEntries(vals.map(([n,k,i])=>[n+k,{terminal:[n,k],value:i*1000}])),voltages:Object.fromEntries(volts.map(([n,a,b,v])=>[a,{ends:[[n,a],[n,b]],valueV:v}]))};
 p.scenarios.A={profile:'ac',topologyComplete:true,injectionsComplete:true,injectionsA:Object.fromEntries(vals.map(([n,k,i])=>[n+k,{terminal:[n,k],value:[i,0]}])),voltages:Object.fromEntries(volts.map(([n,a,b,v])=>[a,{ends:[[n,a],[n,b]],value:[v,0]}]))};
 return p
}
function three(){
 const p=shell(),ts=['A','B','C','N'];p.moduleTypes.Four={...T(ts),powerBoundaries:{grid:{terminals:ts,phaseOrder:['A','B','C']}}};p.nodes={S:{type:'Four'},L:{type:'Four'}};
 const u=[[120,0],[-120,-120],[0,120],[0,0]],i=[[3,-2],[-5,-3],[2,5],[0,0]],inj={},voltages={};
 for(let k=0;k<4;k++){const t=ts[k];wire(p,t,['S',t],['L',t]);inj['S'+t]={terminal:['S',t],value:i[k]};inj['L'+t]={terminal:['L',t],value:i[k].map(x=>x===0?0:-x)};if(k<3)for(const n of ['S','L'])voltages[n+t]={ends:[[n,t],[n,'N']],value:u[k]}}
 p.scenarios.T={profile:'three',topologyComplete:true,injectionsComplete:true,injectionsA:inj,voltages};return p
}

const one=(p,s)=>analyze(p,s).worlds[0],C=key(['C']),L=key(['L']);
let n=0;function reproduce(id,fn){fn();n++;console.log(id+' REPRODUCED')}
reproduce('F01a incomplete injection inventory yields current',()=>{
 const p=converter();p.scenarios.D.injectionsComplete=false;
 const v=one(p,'D');eq(v.edges[key(['external','1'])].currentA,[r(8),r(0)]);
 assert.ok(v.balances[0].every(x=>x.verdict==='PASS'))
});
reproduce('F01b incomplete topology implies undeclared zero',()=>{
 const p=converter(),s=p.scenarios.D;s.topologyComplete=false;delete s.injectionsMa.Cip;s.injectionsMa.Cin.value=0;
 const v=one(p,'D');assert.equal(v.multipoles[C].groups.input.balance,'PASS');eq(v.multipoles[C].groups.input.power.activeW,r(0))
});
reproduce('F02 two known phases disprove symmetry without A',()=>{
 const p=three(),s=p.scenarios.T;delete s.voltages.LA;s.voltages.LB.value=[-119,-120];
 const v=one(p,'T');assert.equal(v.multipoles[L].groups.grid.symmetry,'UNKNOWN');assert.equal(v.compatibility,'UNKNOWN')
 // C=(0,120), hence B=omega*C=(-120,-120); observed (-119,-120) is contradictory.
});
assert.equal(n,3);console.log('S5-B-FINAL R1 HOLD: 3 reproductions; F01/F02 open');
