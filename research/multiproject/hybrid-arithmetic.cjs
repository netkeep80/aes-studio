'use strict';
// Shared exact semantics of finite JSON binary64 numbers and transient rationals.
const fail=x=>{throw Error(x)};
const abs=n=>n<0n?-n:n;
function gcd(a,b){a=abs(a);b=abs(b);while(b){[a,b]=[b,a%b]}return a}
function rat(n,d=1n){if(d===0n)return null;if(d<0n){n=-n;d=-d}const g=gcd(n,d);return {n:n/g,d:d/g}}
const zero=rat(0n);
function binary(v){
 if(v===null)return null;if(!Number.isFinite(v))fail('NUMBER');
 const b=new DataView(new ArrayBuffer(8));b.setFloat64(0,v);const bits=b.getBigUint64(0),e=Number((bits>>52n)&2047n),m=(bits&((1n<<52n)-1n))+(e?1n<<52n:0n),power=(e||1)-1023-52,n=(bits>>63n)?-m:m;
 return power>=0?rat(n<<BigInt(power)):rat(n,1n<<BigInt(-power))
}
const add=(a,b)=>rat(a.n*b.d+b.n*a.d,a.d*b.d);
const serial=a=>a===null?null:{n:String(a.n),d:String(a.d)};
module.exports={rat,binary,zero,add,serial};
const own=(o,k)=>Object.hasOwn(o,k);
const neg=a=>rat(-a.n,a.d),sub=(a,b)=>add(a,neg(b)),mul=(a,b)=>rat(a.n*b.n,a.d*b.d),div=(a,b)=>rat(a.n*b.d,a.d*b.n),cmp=(a,b)=>a.n*b.d-b.n*a.d;
function evalExpr(e,env){
 const [op,a,b]=e;if(op==='ref')return own(env,a)?env[a]:null;if(op==='num')return binary(a);if(op==='d')return null;
 const x=evalExpr(a,env),y=evalExpr(b,env);if(x===null||y===null)return null;
 return ({add,sub,mul,div})[op](x,y)
}
function relation(e,env){
 const [op,a,b]=e,x=evalExpr(a,env),y=evalExpr(b,env);if(x===null||y===null)return 'UNKNOWN';const d=cmp(x,y);return (op==='eq'?d===0n:op==='ge'?d>=0n:op==='le'?d<=0n:d>0n)?'PASS':'FAIL'
}

function rational(v){
 if(v===null)return null;
 if(typeof v==='number')return binary(v);
 if(v&&typeof v==='object'&&typeof v.n==='bigint'&&typeof v.d==='bigint'&&v.d>0n)return rat(v.n,v.d);
 if(v&&typeof v==='object'&&typeof v.n==='string'&&typeof v.d==='string'&&/^-?\d+$/.test(v.n)&&/^[1-9]\d*$/.test(v.d))return rat(BigInt(v.n),BigInt(v.d));
 fail('NUMBER')
}
Object.assign(module.exports,{neg,sub,mul,div,cmp,evalExpr,relation,rational});
// NATIVE_RESEARCH_ONLY
function exactEnv(env){return Object.fromEntries(Object.entries(env).map(([k,v])=>[k,rational(v)]))}
Object.assign(module.exports,{exactEnv});
