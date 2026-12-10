'use strict';
// Finite urgent piecewise-affine trajectory witness; not a general ODE/DAE solver.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {admitB}=require('./hybrid-b-witness.cjs');
const {clone,dict,get,own,fail}=require('./hybrid-witness.cjs');
const {rat,binary,zero,neg,add,sub,mul,div,cmp,serial,evalExpr,rational}=require('./hybrid-arithmetic.cjs');
const F=require('./hybrid-time-project.json'),key=JSON.stringify,one=rat(1n);
const sorted=o=>Object.keys(o).sort(),map=(o,fn)=>Object.fromEntries(sorted(o).map(k=>[k,fn(o[k],k)]));
function constant(e,m){
 if(e[0]==='num')return;
 if(e[0]==='ref'&&own(m.params,e[1]))return;
 if(['add','sub','mul','div'].includes(e[0])){constant(e[1],m);constant(e[2],m);return}
 fail('TIME_RATE_PROFILE')
}
function operand(e,m){
 if(e[0]==='num'||e[0]==='ref'&&(own(m.states,e[1])||own(m.params,e[1])||e[1]==='t'))return;
 fail('TIME_GUARD_PROFILE')
}
function resetExpr(e,m){
 if(e[0]==='num'||e[0]==='ref'&&(own(m.states,e[1])||own(m.params,e[1])||e[1]==='t'))return;
 if(['add','sub','mul','div'].includes(e[0])){resetExpr(e[1],m);resetExpr(e[2],m);return}
 fail('TIME_RESET_PROFILE')
}
function profile(m){
 if(Object.keys(m.b.inputs).length||Object.keys(m.b.contacts||{}).length)fail('TIME_AUTONOMOUS_PROFILE');
 for(const k of Object.keys(m.env))if(k!=='t'&&!own(m.params,k)&&!own(m.states,k))fail('TIME_AUTONOMOUS_PROFILE');
 for(const [,mode] of dict(m.b.modes)){
  if(Object.keys(mode.constraints).length)fail('TIME_CONSTRAINT_PROFILE');
  const seen=new Set();
  for(const e of Object.values(mode.equations)){
   if(e[0]!=='eq'||e[1][0]!=='d'||!own(m.states,e[1][1])||seen.has(e[1][1]))fail('TIME_DERIVATIVE_PROFILE');
   seen.add(e[1][1]);constant(e[2],m)
  }
  if(seen.size!==Object.keys(m.states).length)fail('TIME_DERIVATIVE_PROFILE')
 }
 for(const [,tr] of dict(m.b.transitions)){
  if(!['ge','le','eq'].includes(tr.guard[0]))fail('TIME_GUARD_PROFILE');
  operand(tr.guard[1],m);operand(tr.guard[2],m);
  for(const [,e] of dict(tr.reset||{}))resetExpr(e,m)
 }
}
function env(params,x,t){return Object.assign(Object.create(null),params,x,{t})}
function enabled(op,d){return op==='ge'?d.n>=0n:op==='le'?d.n<=0n:d.n===0n}
function difference(g,e){const a=evalExpr(g[1],e),b=evalExpr(g[2],e);return a===null||b===null?null:sub(a,b)}
function slope(g,rates){
 const rate=e=>e[0]==='ref'?(e[1]==='t'?one:own(rates,e[1])?rates[e[1]]:zero):zero;
 return sub(rate(g[1]),rate(g[2]))
}
function firstHit(op,d,v){
 if(enabled(op,d))return zero;
 if(v.n===0n||op==='ge'&&v.n<0n||op==='le'&&v.n>0n)return null;
 const h=div(neg(d),v);return h.n>=0n?h:null
}
function snapshot(s){return {q:s.q,x:map(s.x,serial)}}
function trace(m,initial,t,end,maxEvents=64){
 profile(m);
 if(t===null||end===null||cmp(t,end)>0n||!Number.isSafeInteger(maxEvents)||maxEvents<0||maxEvents>64)fail('TIME_WINDOW');
 const params=map(m.params,binary),events=[],segments=[],seen=new Set();let s={q:initial.q,x:map(initial.x,rational)};
 const finish=status=>({status,time:serial(t),state:snapshot(s),events,segments});
 for(;;){
  const e=env(params,s.x,t),candidates=dict(m.b.transitions).filter(([,tr])=>tr.from===s.q).map(([id,tr])=>({id,tr,d:difference(tr.guard,e)}));
  const yes=candidates.filter(c=>c.d!==null&&enabled(c.tr.guard[0],c.d));
  if(yes.length>1)return finish('AMBIGUOUS');
  if(candidates.some(c=>c.d===null))return finish('UNKNOWN');
  if(yes.length===1){
   const {id,tr}=yes[0],sig=key(snapshot(s));
   if(seen.has(sig))return finish('ZERO_CYCLE');
   if(events.length===maxEvents)return finish('EVENT_LIMIT');
   const reset=map(tr.reset||{},v=>evalExpr(v,e));
   if(Object.values(reset).some(v=>v===null))return finish('UNKNOWN');
   seen.add(sig);const before=snapshot(s);s={q:tr.to,x:{...s.x,...reset}};
   events.push({time:serial(t),transition:id,before,after:snapshot(s)});continue
  }
  if(cmp(t,end)===0n)return finish('DONE');
  if(Object.values(s.x).some(v=>v===null))return finish('UNKNOWN');
  const mode=get(m.b.modes,s.q),rates=Object.fromEntries(Object.values(mode.equations).map(eq=>[eq[1][1],evalExpr(eq[2],params)]));
  if(Object.values(rates).some(v=>v===null))return finish('UNKNOWN');
  let delta=sub(end,t);
  for(const c of candidates){const h=firstHit(c.tr.guard[0],c.d,slope(c.tr.guard,rates));if(h!==null&&cmp(h,delta)<0n)delta=h}
  if(delta.n<=0n)fail('TIME_PROGRESS');
  const before=snapshot(s),start=serial(t);s={q:s.q,x:map(s.x,(v,k)=>add(v,mul(rates[k],delta)))};t=add(t,delta);seen.clear();
  segments.push({from:start,to:serial(t),before,after:snapshot(s)})
 }
}
function run(p,path,from,to,limit){
 const o=admitB(p).get(key(path));if(!o)fail('OCCURRENCE');return trace(o.m,o.state,binary(from),binary(to),limit)
}
const A=['A','K'],B=['B','K'],R=(n,d=1)=>({n:String(n),d:String(d)}),mut=fn=>{const x=clone(F);fn(x);return x},bad=(fn,re)=>assert.throws(fn,re);
const behavior=p=>p.moduleTypes.Thermostat.behavior;
const runA=(p=F,end=15,start=0,limit)=>run(p,A,start,end,limit);
let n=0;function test(id,fn){fn();n++;console.log(id+' PASS')}
module.exports={run,trace};
if(require.main===module)(async()=>{
 const p=db.parseJson(key(F));
 test('D01 continuous flow and reset',()=>{const r=runA(p);assert.equal(r.status,'DONE');assert.deepEqual(r.events.map(e=>e.time),[R(5),R(10),R(15)]);assert.deepEqual(r.events.map(e=>e.transition),['hot','cold','hot']);assert.deepEqual(r.events[0].before.x,{T:R(80),Tprevious:R(55),Tsample:R(60)});assert.deepEqual(r.events[0].after.x,{T:R(80),Tprevious:R(60),Tsample:R(80)});assert.equal(r.state.q,'cool');assert.deepEqual(r.state.x.T,R(80));assert.deepEqual(r.state.x.Tprevious,R(80));assert.deepEqual(runA(p,12).state.x.T,R(74))});
 test('D02 exact non-dyadic event',()=>{const x=mut(x=>behavior(x).modes.heat.equations.T[2][1][1]=3),r=runA(x,4);assert.deepEqual(r.events[0].time,R(10,3));assert.deepEqual(r.events[0].before.x.T,R(80));assert.deepEqual(r.state.x.T,R(236,3));assert.equal(r.status,'DONE')});
 test('D03 start/end and time guard',()=>{const x=mut(x=>x.initial.A.parts.K.state.x.T=80);assert.deepEqual(runA(x,0).events[0].time,R(0));assert.equal(runA(x,0).state.q,'cool');assert.equal(runA(p,5).state.q,'cool');assert.equal(runA(p,4).state.q,'heat');
  const y=mut(x=>behavior(x).transitions.hot.guard=['eq',['ref','t'],['num',3,'s']]);assert.deepEqual(runA(y,4,2).events[0].time,R(3));assert.deepEqual(runA(y,4,2).events[0].before.x.T,R(72));assert.equal(runA(y,4,4).events.length,0);
  const z=mut(x=>behavior(x).transitions.hot.guard=['le',['ref','hotThreshold'],['ref','T']]);assert.deepEqual(runA(z,5).events[0].time,R(5))
 });
 test('D04 ambiguity and unknown',()=>{const x=mut(x=>behavior(x).transitions.other={from:'heat',to:'heat',guard:['ge',['ref','T'],['ref','hotThreshold']]});const r=runA(x,10);assert.equal(r.status,'AMBIGUOUS');assert.deepEqual(r.time,R(5));assert.equal(r.state.q,'heat');assert.equal(r.events.length,0);const rev=mut(x=>{behavior(x).transitions={other:clone(behavior(F).transitions.hot),...behavior(x).transitions};behavior(x).transitions.other.to='heat'});assert.deepEqual(runA(rev,10),r);
  const y=mut(x=>x.initial.A.parts.K.parameters={hotThreshold:null});assert.equal(runA(y).status,'UNKNOWN');assert.deepEqual(runA(y).time,R(0));
  const z=mut(x=>{behavior(x).parameters.unknown={unit:'degC',value:1};x.initial.A.parts.K.parameters={unknown:null};behavior(x).transitions.hot.reset.Tsample=['ref','unknown']});const u=runA(z);assert.equal(u.status,'UNKNOWN');assert.deepEqual(u.time,R(5));assert.equal(u.state.q,'heat');assert.equal(u.events.length,0);assert.deepEqual(u.state.x.Tsample,R(60));
  const v=mut(x=>{behavior(x).parameters.speed={unit:'1',value:2};x.initial.A.parts.K.parameters={speed:null};behavior(x).modes.heat.equations.T[2]=['mul',['ref','speed'],['div',['num',1,'K'],['num',1,'s']]]});assert.equal(runA(v).status,'UNKNOWN');assert.deepEqual(runA(v).time,R(0))
 });
 test('D05 zero-time cycle and event budget',()=>{const x=mut(x=>{delete behavior(x).transitions.hot.reset;behavior(x).transitions.cold.guard=['ge',['ref','T'],['ref','hotThreshold']]});const r=runA(x);assert.equal(r.status,'ZERO_CYCLE');assert.deepEqual(r.time,R(5));assert.equal(r.events.length,2);assert.equal(r.state.q,'heat');assert.deepEqual(r.events.map(e=>e.time),[R(5),R(5)]);
  const b=runA(p,20,0,1);assert.equal(b.status,'EVENT_LIMIT');assert.deepEqual(b.time,R(10));assert.equal(b.events.length,1);assert.equal(b.state.q,'cool');assert.equal(runA(p,7,0,1).status,'DONE')
 });
 test('D06 admission of temporal subprofile',()=>{const rejected=(fn,re)=>bad(()=>runA(mut(fn)),re);
  rejected(x=>behavior(x).transitions.hot.guard[0]='gt',/TIME_GUARD_PROFILE/);
  rejected(x=>delete behavior(x).modes.heat.equations.Tprevious,/TIME_DERIVATIVE_PROFILE/);
  rejected(x=>behavior(x).modes.heat.equations.duplicate=clone(behavior(x).modes.heat.equations.T),/TIME_DERIVATIVE_PROFILE/);
  rejected(x=>behavior(x).modes.heat.equations.T[2]=['div',['sub',['ref','T'],['num',0,'degC']],['num',1,'s']],/TIME_RATE_PROFILE/);
  rejected(x=>behavior(x).modes.cool.constraints={minimumT:['ge',['ref','T'],['num',0,'degC']]},/TIME_CONSTRAINT_PROFILE/);
  rejected(x=>behavior(x).inputs.cmd={unit:'1'},/TIME_AUTONOMOUS_PROFILE/);bad(()=>runA(p,0,1),/TIME_WINDOW/)
 });
 test('D07 shared time, isolation and continuation',()=>{const before=key(p),a=run(p,A,0,15),b=run(p,B,0,15);assert.deepEqual(b.events[0].time,R(7,2));assert.deepEqual(b.events[0].after.x.T,R(82));assert.deepEqual(a.events[0].time,R(5));assert.equal(key(p),before);const x=mut(x=>x.initial.B.parts.K.parameters.hotThreshold=85);assert.deepEqual(run(x,B,0,5).events[0].time,R(5));assert.deepEqual(run(x,A,0,5).events[0].after.x.T,R(80));assert.deepEqual(run(x,B,0,5).events[0].after.x.T,R(85));
  const o=admitB(p).get(key(A)),unserial=v=>v===null?null:rat(BigInt(v.n),BigInt(v.d)),first=runA(p,7),tail=trace(o.m,{q:first.state.q,x:map(first.state.x,unserial)},rat(7n),rat(15n));assert.deepEqual(tail.state,a.state);assert.deepEqual([...first.events,...tail.events],a.events)
 });
 const make=async (root,timestamp)=>{const s=db.newStore(),g=await db.genesis(s,root,{publish:true,timestamp});db.commit(s,g.stage);return [s,g.head]};
 const [s,h]=await make({entry:null,settings:{},library:{},projects:{P:p}},'2026-01-01T00:00:00.000Z'),incoming=db.parseJson(key(db.readState(s,h,'/projects/P'))),before=db.snapshot(s);admitB(incoming);
 const [d,g]=await make({entry:null,settings:{other:true},library:{},projects:{P:require('./hybrid-b-project.json')}},'2026-02-01T00:00:00.000Z'),ops=[{op:'add',path:'/projects/P2',value:incoming}],stage=await db.preparePatch(d,g,ops,{timestamp:'2026-03-01T00:00:00.000Z'}),head=db.commit(d,stage.stage),reopened=db.adoptStore(db.snapshot(d));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
 test('D08 transfer and revision independence',()=>{const x=db.readState(reopened,head,'/projects/P2');assert.deepEqual(x,p);assert.deepEqual(runA(x),runA(p));assert.deepEqual(run(x,B,0,15),run(p,B,0,15));assert.notEqual(h,head);assert.deepEqual(db.snapshot(s),before);assert.deepEqual(db.readState(reopened,head,'/projects/P'),require('./hybrid-b-project.json'))});
 let subcases=0;
 test('D09 independent finite first-hit oracle',()=>{
  // All roots for integer d and v in [-5,5] fall on a 1/60 s grid
  // whenever they lie in [0,6]. Oracle uses direct integer inequalities.
  for(const op of ['ge','le','eq'])for(let d=-5;d<=5;d++)for(let v=-5;v<=5;v++){
   let k0=null;for(let k=0;k<=360;k++){const w=60*d+k*v;if(op==='ge'?w>=0:op==='le'?w<=0:w===0){k0=k;break}}
   const h=firstHit(op,rat(BigInt(d)),rat(BigInt(v))),actual=h!==null&&cmp(h,rat(6n))<=0n?h:null;
   assert.deepEqual(serial(actual),k0===null?null:serial(rat(BigInt(k0),60n)));subcases++
  }
  assert.equal(subcases,363);
  const x=mut(x=>behavior(x).transitions.early={from:'heat',to:'cool',guard:['ge',['ref','t'],['num',3,'s']]});
  const y=clone(x);behavior(y).transitions=Object.fromEntries(Object.entries(behavior(y).transitions).reverse());
  const r=runA(x,4);assert.deepEqual(r.events.map(e=>e.transition),['early']);assert.deepEqual(r.events[0].time,R(3));assert.deepEqual(r.events[0].before.x.T,R(76));assert.deepEqual(r.state.x.T,R(74));assert.deepEqual(runA(y,4),r);
  const z=mut(x=>behavior(x).transitions.hot.guard=['eq',['ref','T'],['ref','hotThreshold']]);assert.deepEqual(runA(z,5).events[0].time,R(5))
 });
 console.log('S3-D first-hit finite oracle '+subcases+'/363 PASS');
 assert.equal(n,9);console.log('S3-D 9/9 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
