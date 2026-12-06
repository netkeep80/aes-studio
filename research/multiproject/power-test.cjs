'use strict';
const assert=require('node:assert/strict');
const {dc,phasor,magnitudes}=require('./power-witness.cjs');
const r=(n,d=1)=>({n:String(n),d:String(d)}),eq=(a,b)=>assert.deepEqual(a,b);
let n=0,cases=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
test('S5B1-01 DC sign and partial',()=>{
 eq(dc(48,32).activeW,r(1536));eq(dc(48,-32).activeW,r(-1536));eq(dc(-48,-32).activeW,r(1536));
 eq(dc(0,null).activeW,r(0));eq(dc(null,0).activeW,r(0));eq(dc(null,2).activeW,null)
});
test('S5B1-02 complex power and balanced scaling',()=>{
 const a=phasor('AC1',[120,0],[3,-4]);eq(a,{activeW:r(360),reactiveVar:r(480),apparentVA2:r(360000),voltageRmsV2:r(14400),currentRmsA2:r(25)});
 eq(phasor('AC3',[120,0],[3,-4]),{activeW:r(1080),reactiveVar:r(1440),apparentVA2:r(3240000),voltageRmsV2:r(43200),currentRmsA2:r(25)});
 eq(phasor('AC1',[120,0],[3,4]).reactiveVar,r(-480));eq(phasor('AC1',[120,0],[-3,4]).activeW,r(-360))
});
test('S5B1-03 independent finite integer oracle',()=>{
 for(const mode of ['AC1','AC3'])for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)for(let c=-2;c<=2;c++)for(let d=-2;d<=2;d++){
  const k=mode==='AC1'?1:3,x=phasor(mode,[a,b],[c,d]),p=k*(a*c+b*d),q=k*(b*c-a*d);
  eq(x.activeW,r(p));eq(x.reactiveVar,r(q));eq(x.apparentVA2,r(p*p+q*q));
  eq(x.apparentVA2,r(k*k*(a*a+b*b)*(c*c+d*d)));eq(x.voltageRmsV2,r(k*(a*a+b*b)));eq(x.currentRmsA2,r(c*c+d*d));
  eq(phasor(mode,[-b,a],[-d,c]),x);cases++
 }assert.equal(cases,1250)
});
test('S5B1-04 magnitude evidence',()=>{
 eq(magnitudes('AC3',400,10,-0.5),{apparentVA2:r(48000000),activeW2:r(12000000),reactiveVar2:r(36000000),activeSign:-1,reactiveSign:null});
 eq(magnitudes('AC1',120,5,1),{apparentVA2:r(360000),activeW2:r(360000),reactiveVar2:r(0),activeSign:1,reactiveSign:0});
 eq(magnitudes('AC1',120,5,0),{apparentVA2:r(360000),activeW2:r(0),reactiveVar2:r(360000),activeSign:0,reactiveSign:null})
});
test('S5B1-05 partial and zeros',()=>{
 const x=phasor('AC1',[10,0],[2,null]);eq(x.activeW,r(20));eq(x.reactiveVar,null);eq(x.apparentVA2,null);
 eq(phasor('AC3',[0,0],[null,null]).activeW,r(0));eq(phasor('AC3',[0,0],[null,null]).apparentVA2,r(0));
 eq(magnitudes('AC3',0,null,null),{apparentVA2:r(0),activeW2:r(0),reactiveVar2:r(0),activeSign:0,reactiveSign:0});
 eq(magnitudes('AC1',120,5,null),{apparentVA2:r(360000),activeW2:null,reactiveVar2:null,activeSign:null,reactiveSign:null});
 eq(magnitudes('AC1',null,5,0).activeW2,r(0))
});
test('S5B1-06 invalid input and exact binary64',()=>{
 for(const f of [-1.1,1.1,NaN,Infinity,'0.5'])assert.throws(()=>magnitudes('AC1',0,0,f));
 for(const u of [-1,NaN,Infinity,undefined])assert.throws(()=>magnitudes('AC3',u,0,0));
 for(const x of [[],[1],[1,2,3],Array(2),[1,undefined]])assert.throws(()=>phasor('AC1',x,[0,0]));
 assert.throws(()=>phasor('DC',[0,0],[0,0]));assert.throws(()=>dc(null,undefined));
 eq(dc(Number.MIN_VALUE,2).activeW,r(1,1n<<1073n));
 eq(dc(Number.MAX_VALUE,2).activeW,r(((1n<<53n)-1n)<<972n))
});
test('S5B1-07 two evidence forms agree without rounding',()=>{
 for(const mode of ['AC1','AC3']){
  const a=phasor(mode,[10,0],[-2,0]);
  // AC3 line voltage sqrt(300) is irrational: use exact squared relation.
  if(mode==='AC1'){const b=magnitudes(mode,10,2,-1);eq(b.activeW2,r(400));eq(a.apparentVA2,b.apparentVA2);eq(b.activeSign,-1)}
  else {eq(a.voltageRmsV2,r(300));eq(a.activeW,r(-60));eq(a.apparentVA2,r(3600))}
 }
});
assert.equal(n,7);console.log('S5-B1 finite phasor oracle '+cases+'/1250 PASS');console.log('S5-B1 7/7 PASS');
