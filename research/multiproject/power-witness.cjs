'use strict';
// Exact power evidence. Inputs are finite JSON numbers or null, not stored results.
const {binary,rat,zero,add,sub,mul,cmp,serial,rational}=require('./hybrid-arithmetic.cjs');
const fail=code=>{throw Error(code)};
const z=x=>x!==null&&cmp(x,zero)===0n;
const product=(a,b)=>z(a)||z(b)?zero:a===null||b===null?null:mul(a,b);
const plus=(a,b)=>a===null||b===null?null:add(a,b);
const minus=(a,b)=>a===null||b===null?null:sub(a,b);
const square=x=>product(x,x);
const scale=(n,x)=>product(rat(BigInt(n)),x);
const phases=m=>m==='AC1'?1:m==='AC3'?3:fail('AC_PROFILE');
const report=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,serial(v)]));
function dcExact(u,i){return report({activeW:product(u,i)})}
function phasorExact(mode,[a,b],[c,d]){
 const k=phases(mode);
 const p=scale(k,plus(product(a,c),product(b,d)));
 const q=scale(k,minus(product(b,c),product(a,d)));
 const u2=plus(square(a),square(b)),i2=plus(square(c),square(d));
 return report({activeW:p,reactiveVar:q,apparentVA2:scale(k*k,product(u2,i2)),
  voltageRmsV2:scale(k,u2),currentRmsA2:i2});
}
module.exports={dcExact,phasorExact};
// NATIVE_RESEARCH_ONLY
const val=x=>x===null?null:typeof x==='number'&&Number.isFinite(x)?binary(x):fail('NUMBER');
const pair=x=>Array.isArray(x)&&x.length===2&&Object.hasOwn(x,0)&&Object.hasOwn(x,1)?x.map(val):fail('PHASOR');
const sign=x=>x===null?null:cmp(x,zero)>0n?1:cmp(x,zero)<0n?-1:0;
const rms=x=>{const a=val(x);if(a!==null&&cmp(a,zero)<0n)fail('RMS');return a};
function dc(u,i){return dcExact(val(u),val(i))}
function phasor(mode,u,i){return phasorExact(mode,pair(u),pair(i))}
function magnitudes(mode,u,i,f){
 const k=phases(mode),v=rms(u),a=rms(i),pf=val(f),one=rat(1n);
 if(pf!==null&&(cmp(pf,one)>0n||cmp(pf,rat(-1n))<0n))fail('POWER_FACTOR');
 const s2=scale(k,product(square(v),square(a))),p2=product(square(pf),s2);
 const q2=product(minus(one,square(pf)),s2);
 return {...report({apparentVA2:s2,activeW2:p2,reactiveVar2:q2}),
  activeSign:z(p2)?0:p2===null?null:sign(pf),
  reactiveSign:z(q2)?0:null};
}
// Compare independent exact witnesses of the same AC boundary, not a metrology tolerance.
function comparePowerEvidence(mode,u,i,uRms,iRms,pf){
 const x=phasor(mode,u,i),y=magnitudes(mode,uRms,iRms,pf);
 const q=rational(x.reactiveVar),a=rational(x.activeW);
 const equal=(a,b)=>a===null||b===null?'UNKNOWN':cmp(a,b)===0n?'PASS':'FAIL';
 const signs=(a,b)=>a===null||b===null?'UNKNOWN':a===b?'PASS':'FAIL';
 const checks={
  voltage:equal(rational(x.voltageRmsV2),square(rms(uRms))),
  current:equal(rational(x.currentRmsA2),square(rms(iRms))),
  apparent:equal(rational(x.apparentVA2),rational(y.apparentVA2)),
  active:equal(square(a),rational(y.activeW2)),
  reactive:equal(square(q),rational(y.reactiveVar2)),
  activeSign:signs(sign(a),y.activeSign),
  reactiveSign:signs(sign(q),y.reactiveSign)
 };
 // Nonzero reactive sign is deliberately unconstrained by magnitude evidence.
 const values=Object.values(checks);
 return {checks,verdict:values.includes('FAIL')?'FAIL':values.every(x=>x==='PASS')?'PASS':'UNKNOWN'}
}
Object.assign(module.exports,{dc,phasor,magnitudes,comparePowerEvidence});
