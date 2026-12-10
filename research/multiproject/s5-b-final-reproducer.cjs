'use strict';
const {addressKey,pairKey}=require('./identity.cjs');
const assert=require('node:assert/strict');
const {analyze}=require('./electrical-witness.cjs'),{clone}=require('./hybrid-witness.cjs'),F=require('./s4-final-project.json');
const key=JSON.stringify,r=(n,d=1)=>({n:String(n),d:String(d)}),eq=(a,b)=>assert.deepEqual(a,b);
const shell=()=>({format:'AES/research-s5-b2',name:'Синтетические многополюсники',sources:clone(F.sources),profiles:{...clone(F.profiles),ac:{currentKind:'AC1',description:'AC1',source:'synthetic',frequencyHz:50},three:{currentKind:'AC3',description:'Точный фазный подкласс',source:'synthetic',frequencyHz:50}},
 moduleTypes:{},conductorTypes:{Cu4:clone(F.conductorTypes.Cu4)},cableTypes:{},nodes:{},connections:{},separate:{},cables:{},conductors:{},physical:{places:{},rails:{},placements:{},cableRoutes:{}},scenarios:{},initial:{}});
const T=ts=>({ports:{},terminals:Object.fromEntries(ts.map(k=>[k,{}]))});
const wire=(p,id,a,b)=>p.conductors[id]={type:'Cu4',ends:[a,b]};
const U=(a,b)=>({domain:'real',unit:'V',across:[a,b]}),I=(a,positive='into')=>({domain:'real',unit:'A',through:a,positive});
function converter(){
 const p=shell(),c={...T(['ip','in','op','on']),powerBoundaries:{input:{terminals:{ip:true,in:true}},output:{terminals:{op:true,on:true}}},
  quantities:{Ui:U('ip','in'),Ii:I('ip'),Uo:U('op','on'),Io:I('op','out')},
  behavior:{parameters:{eta:{unit:'1',value:0.5}},inputs:{},modes:{on:{equations:{powerBalance:['eq',['mul',['ref','Uo'],['ref','Io']],['mul',['ref','eta'],['mul',['ref','Ui'],['ref','Ii']]]]},constraints:{}},off:{equations:{Io:['eq',['ref','Io'],['num',0,'A']]},constraints:{}}},transitions:{}}};
 p.moduleTypes={Converter:c,Two:T(['p','n'])};p.nodes={C:{type:'Converter'},S:{type:'Two'},L:{type:'Two'}};p.initial.C={state:{q:'on',x:{}}};
 for(const [id,a,b] of [['1',['S','p'],['C','ip']],['2',['C','in'],['S','n']],['3',['C','op'],['L','p']],['4',['L','n'],['C','on']]])wire(p,id,a,b);
 const vals=[['S','p',8],['S','n',-8],['C','ip',-8],['C','in',8],['C','op',2],['C','on',-2],['L','p',-2],['L','n',2]];
 const volts=[['C','ip','in',24],['C','op','on',48]];
 p.scenarios.D={profile:'dc-test',topologyComplete:true,injectionsComplete:true,injectionsMa:Object.fromEntries(vals.map(([n,k,i])=>[addressKey([n,k]),i*1000])),voltages:Object.fromEntries(volts.map(([n,a,b,v])=>[pairKey([n,a],[n,b]),a<b?v:-v]))};
 p.scenarios.A={profile:'ac',topologyComplete:true,injectionsComplete:true,injectionsA:Object.fromEntries(vals.map(([n,k,i])=>[addressKey([n,k]),[i,0]])),voltages:Object.fromEntries(volts.map(([n,a,b,v])=>[pairKey([n,a],[n,b]),[a<b?v:-v,0]]))};
 return p
}
function three(){
 const p=shell(),ts=['A','B','C','N'];p.moduleTypes.Four={...T(ts),powerBoundaries:{grid:{terminals:Object.fromEntries(ts.map(k=>[k,true])),phaseOrder:['A','B','C']}}};p.nodes={S:{type:'Four'},L:{type:'Four'}};
 const u=[[120,0],[-120,-120],[0,120],[0,0]],i=[[3,-2],[-5,-3],[2,5],[0,0]],inj={},voltages={};
 for(let k=0;k<4;k++){const t=ts[k];wire(p,t,['S',t],['L',t]);inj[addressKey(['S',t])]=i[k];inj[addressKey(['L',t])]=i[k].map(x=>x===0?0:-x);if(k<3)for(const n of ['S','L'])voltages[pairKey([n,t],[n,'N'])]=u[k]}
 p.scenarios.T={profile:'three',topologyComplete:true,injectionsComplete:true,injectionsA:inj,voltages};return p
}

const one=(p,s)=>analyze(p,s).worlds[0],C=key(['C']),L=key(['L']);
const {bridgeCurrents}=require('./bridge-currents.cjs');
const {rat,zero,add,neg,cmp,serial}=require('./hybrid-arithmetic.cjs');
const {comparePowerEvidence}=require('./power-witness.cjs');
let n=0,cases=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
test('F01a injection inventory required for network inference',()=>{
 const p=converter();p.scenarios.D.injectionsComplete=false;
 const v=one(p,'D');eq(v.edges[key(['external','1'])].currentA,[null,null]);
 assert.ok(v.balances[0].every(x=>x.verdict==='UNKNOWN'));
 eq(v.multipoles[C].groups.input.power.activeW,r(192)); // explicit conditional evidence, not graph inference
});
test('F01b no implicit zero in incomplete topology',()=>{
 const p=converter(),s=p.scenarios.D;s.topologyComplete=false;delete s.injectionsMa['/C/ip'];s.injectionsMa['/C/in']=0;
 const v=one(p,'D');assert.equal(v.multipoles[C].groups.input.balance,'UNKNOWN');assert.equal(v.multipoles[C].groups.input.power,null);
 eq(v.multipoles[C].groups.output.power.activeW,r(-96))
});
test('F02 two known phases disprove symmetry without A',()=>{
 const p=three(),s=p.scenarios.T;delete s.voltages[pairKey(["L","A"],["L","N"])];s.voltages[pairKey(["L","B"],["L","N"])]=[-119,-120];
 const v=one(p,'T');assert.equal(v.multipoles[L].groups.grid.symmetry,'FAIL');assert.equal(v.compatibility,'FAIL');
 s.voltages[pairKey(["L","B"],["L","N"])]=[-120,-120];assert.equal(one(p,'T').multipoles[L].groups.grid.symmetry,'UNKNOWN');
 s.voltages[pairKey(["L","A"],["L","N"])]=[120,0];assert.equal(one(p,'T').multipoles[L].groups.grid.symmetry,'PASS');
 // All three distinct linear forms are known, with no fully known A.
 s.voltages[pairKey(["L","A"],["L","N"])]=[120,null];s.voltages[pairKey(["L","B"],["L","N"])]=[-119,null];s.voltages[pairKey(["L","C"],["L","N"])]=[0,null];
 assert.equal(one(p,'T').multipoles[L].groups.grid.symmetry,'FAIL')
});
test('F03 independent edge-deletion oracle on exact additive groups',()=>{
 const vs=['a','b','c','d'],pairs=[['a','b'],['a','c'],['a','d'],['b','c'],['b','d'],['c','d'],['a','b']];
 const ops={zero:0n,add:(a,b)=>a+b,neg:a=>-a,isZero:a=>a===0n,id:e=>e.id};
 for(let mask=0;mask<128;mask++){
  const edges=pairs.flatMap(([a,b],id)=>mask&(1<<id)?[{a,b,id}]:[]),adj=new Map(vs.map(v=>[v,[]]));
  for(const x of edges){adj.get(x.a).push(x);adj.get(x.b).push(x)}
  const reach=(v,skip)=>{const todo=[v],seen=new Set(todo);for(const u of todo)for(const x of adj.get(u))if(x.id!==skip){const w=x.a===u?x.b:x.a;if(!seen.has(w)){seen.add(w);todo.push(w)}}return todo};
  for(const ns of [[0,0,0,0],[2,-1,-1,0],[3,-2,4,-5]]){
   const inj=v=>BigInt(ns[vs.indexOf(v)]),sum=xs=>xs.reduce((s,v)=>s+inj(v),0n);
   const a=bridgeCurrents(adj,true,inj,ops),b=bridgeCurrents(adj,true,v=>rat(inj(v),1000n),{zero,add,neg,isZero:x=>cmp(x,zero)===0n,id:e=>e.id});
   for(const x of edges){
    const component=reach(x.a,-1),cut=reach(x.a,x.id),expected=sum(component)===0n&&!cut.includes(x.b)?sum(cut):undefined;
    assert.equal(a.currents.get(x.id),expected);
    eq(b.currents.has(x.id)?serial(b.currents.get(x.id)):undefined,expected===undefined?undefined:serial(rat(expected,1000n)))
   }
   for(const component of a.components)assert.equal(component.verdict,sum(component.vertices)===0n?'PASS':'FAIL');
   assert.equal(bridgeCurrents(adj,false,inj,ops).currents.size,0);cases++
  }
 }
 assert.equal(cases,384)
});
test('F04 exact agreement and conflict of power evidence',()=>{
 const yes=comparePowerEvidence('AC1',[3,4],[3,4],5,5,1);assert.equal(yes.verdict,'PASS');
 const wrong=comparePowerEvidence('AC1',[3,4],[3,4],5,5,-1);assert.equal(wrong.checks.active,'PASS');assert.equal(wrong.checks.activeSign,'FAIL');assert.equal(wrong.verdict,'FAIL');
 const partial=comparePowerEvidence('AC1',[3,4],[null,null],4,null,null);assert.equal(partial.checks.voltage,'FAIL');assert.equal(partial.verdict,'FAIL');
 const reactive=comparePowerEvidence('AC1',[120,0],[0,-5],120,5,0);assert.equal(reactive.checks.reactive,'PASS');assert.equal(reactive.checks.reactiveSign,'UNKNOWN');assert.equal(reactive.verdict,'UNKNOWN');
 const zero=comparePowerEvidence('AC3',[0,0],[3,4],0,5,null);assert.equal(zero.verdict,'PASS')
});
assert.equal(n,5);console.log('S5-B-FINAL independent graph oracle '+cases+'/384 PASS');console.log('S5-B-FINAL R2 5/5 PASS');
