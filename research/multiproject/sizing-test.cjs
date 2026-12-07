'use strict';
const assert=require('node:assert/strict');
const {voltageDrop,coordinate,choose,magnitudeDifference}=require('./sizing-witness.cjs');
const {magnitudeEvidence}=require('./characteristic-evidence.cjs'),{rat}=require('./hybrid-arithmetic.cjs');
const r=(n,d=1)=>({n:String(n),d:String(d)}),eq=(a,b)=>assert.deepEqual(a,b),bad=(f,re)=>assert.throws(f,re);
const seg=(id,lengthM,impedancePerM,currentA,direction=1)=>({address:['external',id],lengthM,impedancePerM,currentA,direction});
const paths=(a,b)=>({outgoing:a,returning:b});
let n=0,cases=0;function test(id,f){f();n++;console.log(id+' PASS')}
test('S5C2A-01 explicit DC return path, no implicit doubling',()=>{
 const x=voltageDrop('DC',[48,0],paths([seg('p',20,[r(1,100),0],[10,0])],[seg('n',10,[r(1,100),0],[-10,0])]),3);
 eq(x.differenceV,[r(3),r(0)]);eq(x.receivingV,[r(45),r(0)]);assert.equal(x.magnitudeBudget,'PASS');assert.equal(x.phasorBudget,'PASS');
 const y=voltageDrop('DC',[48,0],paths([seg('p',20,[r(1,100),0],[-10,0],-1)],[seg('n',10,[r(1,100),0],[-10,0])]),2);
 eq(y.differenceV,x.differenceV);assert.equal(y.magnitudeBudget,'FAIL')
});
test('S5C2A-02 AC1 exact complex impedance and voltage rise',()=>{
 const p=paths([seg('p',1,[1,2],[3,-4])],[seg('n',0,[1,2],[-3,4])]);
 const x=voltageDrop('AC1',[120,0],p,12);eq(x.differenceV,[r(11),r(2)]);eq(x.receivingV,[r(109),r(-2)]);assert.equal(x.magnitudeBudget,'PASS');
 const y=voltageDrop('AC1',[100,0],paths([seg('p',1,[0,1],[10,0])],[seg('n',0,[0,1],[-10,0])]),1);
 assert.equal(y.direction,'RISE');assert.equal(y.magnitudeBudget,'PASS');assert.equal(y.phasorBudget,'FAIL')
});
test('S5C2A-03 exact AC3 oblique phase algebra',()=>{
 const x=voltageDrop('AC3',[120,0],paths([seg('p',1,[2,1],[3,-2])],[seg('n',0,[0,0],[0,0])]),10);
 eq(x.differenceV,[r(8),r(1)]);eq(x.differenceEvidence.square,r(57));eq(x.receivingV,[r(112),r(-1)]);assert.equal(x.phasorBudget,'PASS')
});
test('S5C2A-04 unknown length and signed path validation',()=>{
 const p=paths([seg('p',null,[1,0],[2,0])],[seg('n',0,[1,0],[-2,0])]);
 const x=voltageDrop('DC',[48,0],p,3);assert.equal(x.magnitudeBudget,'UNKNOWN');eq(x.differenceV,[null,r(0)]);
 const y=voltageDrop('DC',[48,0],paths([seg('p',null,[1,0],[0,0])],[seg('n',0,[1,0],[0,0])]),0);assert.equal(y.magnitudeBudget,'PASS');
 bad(()=>voltageDrop('DC',[48,0],paths([seg('p',1,[1,0],[2,0])],[seg('p',1,[1,0],[-2,0])]),3),/DUPLICATE_SEGMENT/);
 bad(()=>voltageDrop('DC',[48,0],paths([seg('p',1,[-1,0],[2,0])],[seg('n',1,[1,0],[-2,0])]),3),/NEGATIVE_RESISTANCE/)
});
test('S5C2A-05 independent radical comparison oracle',()=>{
 for(let a=0;a<=12;a++)for(let b=0;b<=12;b++)for(let l=0;l<=12;l++){
  assert.equal(magnitudeDifference(rat(BigInt(a*a)),rat(BigInt(b*b)),rat(BigInt(l))),Math.abs(a-b)<=l?'PASS':'FAIL');cases++
 }
 assert.equal(cases,2197)
});
const p={profiles:{ac:{currentKind:'AC1',description:'Синтетический',source:'synthetic',frequencyHz:50}},sources:{S:{kind:'synthetic',reference:'Контрольный пример'}},conductorTypes:{C:{sectionMm2:4,material:'Cu',limits:{I:{quantity:'current',unit:'A',max:25,profile:'ac',source:'S',when:{ambientC:[0,40]},basis:'AC_RMS'}}}}};
const addr=['conductorTypes','C'],load=magnitudeEvidence('AC1',[16,0]),fault=magnitudeEvidence('AC1',[1000,0]),dev={nominalA:20,conventionalTripA:29,breakingCapacityA:6000,faultMax:fault};
test('S5C2A-06 coordination, condition and breaking capacity',()=>{
 const f=(d,e={ambientC:30},k=r(29,20),l=load)=>coordinate(p,addr,'ac',e,l,d,k);
 assert.equal(f(dev).verdict,'PASS');assert.equal(f(dev).completeProtectionAssessment,false);assert.equal(f(dev).faultClearance,'UNKNOWN');
 assert.equal(f({...dev,nominalA:26,conventionalTripA:29}).checks.nominalToConductor,'FAIL');
 assert.equal(f({...dev,conventionalTripA:37}).checks.tripToConductor,'FAIL');
 assert.equal(f({...dev,nominalA:15}).checks.loadToNominal,'FAIL');
 assert.equal(f({...dev,breakingCapacityA:999}).checks.breakingCapacity,'FAIL');
 assert.equal(f({...dev,faultMax:{...fault,square:null}}).verdict,'UNKNOWN');
 assert.equal(f(dev,{}).verdict,'UNKNOWN');assert.equal(f(dev,{ambientC:30},null).verdict,'UNKNOWN');
 assert.equal(f(dev,{ambientC:30},r(29,20),magnitudeEvidence('AC1',[21,null])).checks.loadToNominal,'FAIL')
});
test('S5C2A-07 finite selection and unknown cheaper alternative',()=>{
 const c={a:{sectionMm2:2.5,nominalA:16,verdict:'UNKNOWN'},b:{sectionMm2:4,nominalA:20,verdict:'PASS'},c:{sectionMm2:6,nominalA:25,verdict:'PASS'}};
 const x=choose(c);assert.equal(x.selected,'b');assert.equal(x.minimality,'UNKNOWN');eq(x.feasible,['b','c']);assert.equal(x.applied,false);
 c.a.verdict='FAIL';assert.equal(choose(c).minimality,'PASS');
 eq(choose(Object.fromEntries(Object.entries(c).reverse())),choose(c));
 c.b.verdict=c.c.verdict='FAIL';assert.equal(choose(c).verdict,'FAIL');assert.equal(choose({}).verdict,'UNKNOWN');
 bad(()=>choose({x:{sectionMm2:null,nominalA:20,verdict:'PASS'}}),/CANDIDATE/)
});
assert.equal(n,7);console.log('S5-C2A radical oracle '+cases+'/2197 PASS');console.log('S5-C2A 7/7 PASS');
