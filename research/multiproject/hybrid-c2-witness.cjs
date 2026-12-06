'use strict';
// Finite DC evidence witness. Does not solve equations or assert existence.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {admitB}=require('./hybrid-b-witness.cjs'),{worlds,conditional}=require('./hybrid-c-witness.cjs');
const {clone,dict,get,own,fail}=require('./hybrid-witness.cjs'),F=require('./hybrid-c2-project.json');
const key=JSON.stringify,abs=n=>n<0n?-n:n;
function gcd(a,b){a=abs(a);b=abs(b);while(b){[a,b]=[b,a%b]}return a}
function rat(n,d=1n){if(d===0n)return null;if(d<0n){n=-n;d=-d}const g=gcd(n,d);return {n:n/g,d:d/g}}
const zero=rat(0n);
function binary(v){
 if(v===null)return null;if(!Number.isFinite(v))fail('NUMBER');
 const b=new DataView(new ArrayBuffer(8));b.setFloat64(0,v);const bits=b.getBigUint64(0),e=Number((bits>>52n)&2047n),m=(bits&((1n<<52n)-1n))+(e?1n<<52n:0n),power=(e||1)-1023-52,n=(bits>>63n)?-m:m;
 return power>=0?rat(n<<BigInt(power)):rat(n,1n<<BigInt(-power))
}
const neg=a=>rat(-a.n,a.d),add=(a,b)=>rat(a.n*b.d+b.n*a.d,a.d*b.d),sub=(a,b)=>add(a,neg(b)),mul=(a,b)=>rat(a.n*b.n,a.d*b.d),div=(a,b)=>rat(a.n*b.d,a.d*b.n),cmp=(a,b)=>a.n*b.d-b.n*a.d;
const serial=a=>a===null?null:{n:String(a.n),d:String(a.d)};
function voltageEvidence(s){
 const adj=new Map(),components=new Map(),potentials=new Map(),bad=new Set();
 function link(a,b,v){if(!adj.has(a))adj.set(a,[]);adj.get(a).push([b,v])}
 for(const [,o] of dict(s.voltages))if(o.valueV!==null){const [a,b]=o.ends.map(key),v=binary(o.valueV);link(a,b,neg(v));link(b,a,v)}
 for(const a of [...adj.keys()].sort()){if(components.has(a))continue;components.set(a,a);potentials.set(a,zero);const todo=[a];
  for(const u of todo)for(const [v,delta] of adj.get(u)){const next=add(potentials.get(u),delta);
   if(!components.has(v)){components.set(v,a);potentials.set(v,next);todo.push(v)}
   else if(cmp(potentials.get(v),next)!==0n)bad.add(a)
  }
 }
 return {status:bad.size?'FAIL':adj.size?'PASS':'UNKNOWN',get(a,b){a=key(a);b=key(b);if(!components.has(a)||components.get(a)!==components.get(b)||bad.has(components.get(a)))return null;return sub(potentials.get(a),potentials.get(b))}}
}
const prefix=(path,terminal)=>path.length<terminal.length&&path.every((k,i)=>terminal[i]===k);
function boundary(evidence,path,terminal,positive){
 if(!evidence.complete)return null;const t=key([...path,terminal]);let sum=0n,count=0;
 for(const e of evidence.edges){const [a,b]=e.ends;let sign=0n;
  if(key(a)===t&&!prefix(path,b))sign=-1n;
  else if(key(b)===t&&!prefix(path,a))sign=1n;
  if(sign){count++;if(e.ma===null)return null;sum+=sign*BigInt(e.ma)}
 }
 return count? (positive==='into'?sum:-sum):null
}
function evalExpr(e,env){
 const [op,a,b]=e;if(op==='ref')return own(env,a)?env[a]:null;if(op==='num')return binary(a);if(op==='d')return null;
 const x=evalExpr(a,env),y=evalExpr(b,env);if(x===null||y===null)return null;
 return ({add,sub,mul,div})[op](x,y)
}
function relation(e,env){
 const [op,a,b]=e,x=evalExpr(a,env),y=evalExpr(b,env);if(x===null||y===null)return 'UNKNOWN';const d=cmp(x,y);return (op==='eq'?d===0n:op==='ge'?d>=0n:op==='le'?d<=0n:d>0n)?'PASS':'FAIL'
}
const hasDerivative=e=>Array.isArray(e)&&(e[0]==='d'||e.slice(1).some(hasDerivative));
const conjunct=xs=>xs.includes('FAIL')?'FAIL':xs.length&&xs.every(x=>x==='PASS')?'PASS':'UNKNOWN';
const consensus=xs=>xs.every(x=>x==='PASS')?'PASS':xs.every(x=>x==='FAIL')?'FAIL':'UNKNOWN';
function definition(p,path){let n=get(p.nodes,path[0]),t=get(p.moduleTypes,n.type);for(const k of path.slice(1))t=get(p.moduleTypes,get(t.parts,k).type);return t}
function evaluateC2(p,scenario,choices=new Map()){
 const occ=admitB(p),s=get(p.scenarios,scenario);
 if(s.profile===null||get(p.profiles,s.profile).currentKind!=='DC')fail('DC_PROFILE');
 const v=voltageEvidence(s),results=worlds(occ,choices).map(assignment=>{
  let evidence;const network=conditional(p,assignment,scenario,e=>{evidence=e});const instances=Object.create(null),all=[];
  for(const [k,q] of assignment){const o=occ.get(k),path=JSON.parse(k),t=definition(p,path),mode=get(o.m.b.modes,q),env=Object.create(null),quantities=Object.create(null);
   for(const [name,value] of [...dict(o.m.params),...dict(o.state.x)])env[name]=binary(value);
   for(const [name,d] of dict(t.quantities||{})){
    let value=null,ma=null;
    if(own(d,'across'))value=v.get(...d.across.map(t=>[...path,t]));
    else if(own(d,'through')){ma=boundary(evidence,path,d.through,d.positive);value=ma===null?null:rat(ma,1000n)}
    else continue;
    env[name]=value;quantities[name]={unit:d.unit,value:serial(value),...(own(d,'through')?{valueMa:ma===null?null:String(ma)}:{})}
   }
   const equations=mode.equations.map(e=>({kind:hasDerivative(e)?'differential':'algebraic',verdict:relation(e,env)})),constraints=mode.constraints.map(e=>relation(e,env));
   const active=[...equations.filter(e=>e.kind==='algebraic').map(e=>e.verdict),...constraints];all.push(...active);
   instances[k]={mode:q,quantities,equations,constraints,algebraic:conjunct(active)}
  }
  const balance=network.balances.includes('FAIL')?'FAIL':network.balances.every(x=>x==='PASS')?'PASS':'UNKNOWN',algebraic=conjunct(all);
  return {network,instances,balance,voltage:v.status,algebraic,compatibility:conjunct([balance,v.status,algebraic])==='FAIL'?'FAIL':'UNKNOWN',existenceProven:false}
 });
 return {worldCount:results.length,worlds:results,compatibility:consensus(results.map(w=>w.compatibility)),existenceProven:false}
}
const S=key(['S']),A=key(['A','K']),B=key(['B','K']),sel=(s,a='closed',b='closed')=>new Map([[S,[s]],[A,[a]],[B,[b]]]),mut=fn=>{const x=clone(F);fn(x);return x},bad=(fn,re)=>assert.throws(fn,re);
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
module.exports={rat,binary,zero,neg,add,sub,mul,div,cmp,serial,evalExpr,relation};
if(require.main===module)(async()=>{
 const p=db.parseJson(key(F)),run=(p=F,scenario='M1',q='charge')=>evaluateC2(p,scenario,sel(q)).worlds[0];
 test('C2-01 oriented voltage',()=>{const r=run();assert.deepEqual(r.instances[S].quantities.Uin.value,{n:'48',d:'1'});assert.deepEqual(r.instances[S].quantities.Uout.value,{n:'48',d:'1'});const x=mut(x=>{x.scenarios.M1.voltages.V1.ends.reverse();x.scenarios.M1.voltages.V1.valueV=-60});assert.deepEqual(run(x).instances[S],r.instances[S]);const z=mut(x=>delete x.scenarios.M1.voltages.V2);assert.equal(run(z).instances[S].quantities.Uin.value,null)});
 test('C2-02 signed boundary',()=>{const r=run();assert.equal(r.instances[S].quantities.Iin.valueMa,'64000');assert.equal(r.instances[S].quantities.Iout.valueMa,'32000');assert.equal(r.instances[S].quantities.IoutInto.valueMa,'-32000');const x=run(p,'M2');assert.equal(x.instances[A].quantities.I.valueMa,'32000');assert.equal(x.instances[B].quantities.I.valueMa,'32000');assert.equal(run(p).instances[A].quantities.I.valueMa,'0');const rev=mut(x=>x.conductors.PVP.ends.reverse());assert.deepEqual(run(rev).instances[S],r.instances[S])});
 test('C2-03 mode relations',()=>{const r=run();assert.equal(r.instances[S].algebraic,'PASS');assert.equal(r.instances[S].equations[0].verdict,'UNKNOWN');assert.equal(r.instances[S].equations[1].verdict,'PASS');assert.equal(r.existenceProven,false);assert.equal(r.compatibility,'UNKNOWN');const off=run(p,'M1','protect');assert.equal(off.instances[S].algebraic,'FAIL');assert.equal(off.compatibility,'FAIL');assert.equal(off.balance,'PASS');const u=evaluateC2(p,'M1',new Map([[S,['charge','protect']]]));assert.equal(u.compatibility,'UNKNOWN');assert.equal(u.worldCount,2)});
 test('C2-04 conflicting voltage cycle',()=>{const x=mut(x=>x.scenarios.M1.voltages.Bad={ends:[['S','PV+'],['S','PV-']],valueV:49});const r=run(x);assert.equal(r.voltage,'FAIL');assert.equal(r.instances[S].quantities.Uin.value,null);assert.equal(r.compatibility,'FAIL');assert.equal(r.instances[S].quantities.Iout.valueMa,'32000');const v=voltageEvidence(x.scenarios.M1);assert.deepEqual(serial(v.get(['P','M','a'],['P','M','PE'])),{n:'48',d:'1'})});
 test('C2-05 partial and cyclic current',()=>{const x=mut(x=>{x.scenarios.M1.injectionsMa.Sinp.value=null});assert.equal(run(x).instances[S].quantities.Iin.valueMa,null);assert.equal(run(x).instances[S].quantities.Iout.valueMa,'32000');const y=mut(x=>x.conductors.PVP2=clone(x.conductors.PVP));assert.equal(run(y).instances[S].quantities.Iin.valueMa,null);const z=mut(x=>x.scenarios.M1.topologyComplete=false);assert.equal(run(z).instances[S].quantities.Iout.valueMa,null);assert.equal(run(z).compatibility,'UNKNOWN');const off=evaluateC2(p,'M2',sel('charge','open','closed')).worlds[0];assert.equal(off.balance,'FAIL');assert.equal(off.compatibility,'FAIL')});
 test('C2-06 exact arithmetic',()=>{assert.equal(cmp(add(binary(0.1),binary(0.2)),binary(0.3))!==0n,true);assert.deepEqual(serial(binary(Number.MIN_VALUE)),{n:'1',d:String(1n<<1074n)});assert.deepEqual(serial(binary(-0)),{n:'0',d:'1'});assert.equal(div(binary(1),zero),null);assert.equal(relation(['eq',['div',['num',1,'1'],['num',0,'1']],['num',0,'1']],{}),'UNKNOWN');const x=mut(x=>x.moduleTypes.SolarController.behavior.parameters.eta.value=0.25);assert.equal(run(x).instances[S].algebraic,'FAIL');const y=mut(x=>{x.scenarios.M1.voltages.Vout.valueV=null});assert.equal(run(y).instances[S].algebraic,'UNKNOWN')});
 test('C2-07 separation of evidence',()=>{const r=run();assert.equal(r.balance,'PASS');assert.equal(r.voltage,'PASS');assert.equal(r.network.checks[key(['fixed','P','M','F0'])].current.verdict,'FAIL');assert.equal(r.compatibility,'UNKNOWN');assert.equal(r.network.completeElectricalAssessment,false);const x=mut(x=>x.scenarios.M1.profile=null);bad(()=>run(x),/DC_PROFILE/);const before=key(p);run(p);assert.equal(key(p),before)});
 const make=async root=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P:p}}),incoming=db.parseJson(key(db.readState(s,h,'/projects/P'))),before=db.snapshot(s);admitB(incoming);
 const [d,g]=await make({entry:null,settings:{other:true},library:{},projects:{P:require('./hybrid-c-project.json')}}),ops=[{op:'add',path:'/projects/P2',value:incoming}],stage=await db.preparePatch(d,g,ops,{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('C2-08 transfer',()=>{const x=db.readState(reopened,head,'/projects/P2');assert.deepEqual(x,p);assert.deepEqual(evaluateC2(x,'M2',sel('charge')),evaluateC2(p,'M2',sel('charge')));assert.deepEqual(db.snapshot(s),before);assert.deepEqual(db.readState(reopened,head,'/projects/P'),require('./hybrid-c-project.json'))});
 test('C2-09 signed multi-edge cut and permutation',()=>{
  const x=mut(x=>{x.nodes.PV2={type:'PV'};x.conductors.PV2P={type:'Cu4',ends:[['S','PV+'],['PV2','p']]};x.conductors.PV2N={type:'Cu4',ends:[['PV2','n'],['S','PV-']]};
   const s=x.scenarios.M1.injectionsMa;s.PVp.value=80000;s.PVn.value=-80000;s.PV2p={terminal:['PV2','p'],value:-16000};s.PV2n={terminal:['PV2','n'],value:16000}
  });
  const a=run(x);assert.equal(a.balance,'PASS');assert.equal(a.instances[S].quantities.Iin.valueMa,'64000');assert.equal(a.instances[S].quantities.Iout.valueMa,'32000');assert.equal(a.instances[S].algebraic,'PASS');
  const rev=o=>Array.isArray(o)?o.map(rev):o&&typeof o==='object'?Object.fromEntries(Object.entries(o).reverse().map(([k,v])=>[k,rev(v)])):o;
  assert.deepEqual(run(rev(x)).instances,a.instances);
  const y=clone(x);y.scenarios.M1.injectionsMa.PV2p.value=null;const b=run(y);assert.equal(b.instances[S].quantities.Iin.valueMa,null);assert.equal(b.instances[S].quantities.Iout.valueMa,'32000');
  const z=mut(x=>{delete x.scenarios.M1.voltages.V2});assert.equal(run(z,'M1','protect').compatibility,'FAIL')
 });
 assert.equal(n,9);console.log('S3-C2 9/9 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
