'use strict';
// Closure gate: reverse the R1 counterexamples, preserve the negative control.
const assert=require('node:assert/strict'),db=require(require('node:path').resolve(process.argv[2],'src/core-node.cjs'));
const {admitB,step}=require('./hybrid-b-witness.cjs'),{binary,relation,evalExpr,serial,rat}=require('./hybrid-arithmetic.cjs'),{evaluate}=require('./hybrid-c-witness.cjs'),{run:trace,trace:continueTrace}=require('./hybrid-time-witness.cjs'),{clone}=require('./hybrid-witness.cjs');
const B=require('./hybrid-b-project.json'),D=require('./hybrid-time-project.json'),C=require('./hybrid-c-project.json');
const key=JSON.stringify,path=['A','K'],A=key(path),contact=key(['contact',...path,'K']),ref=k=>['ref',k],num=(v,u)=>['num',v,u],R=(n,d=1)=>({n:String(n),d:String(d)});
let count=0;function test(id,fn){fn();count++;console.log(id+' PASS')}
function clock(){const p=clone(D),t=p.moduleTypes.Thermostat,b=t.behavior;t.quantities.elapsed={domain:'real',unit:'s',role:'state'};for(const m of Object.values(b.modes))m.equations.elapsed=['eq',['d','elapsed'],num(1,'1')];for(const k of ['A','B'])p.initial[k].parts.K.state.x.elapsed=0;for(const tr of Object.values(b.transitions)){tr.guard=['ge',ref('elapsed'),num(5,'s')];tr.reset={...tr.reset,elapsed:num(0,'s')}}return p}
function contactProject(){const p=clone(C);p.moduleTypes.Relay.behavior.contacts.K.limits.L1.when={ambientC:[0,50]};p.scenarios.M2.conditions['/contact/A/K/K']={ambientC:30};return p}
const modes=(a=['closed'])=>new Map([[A,a],[key(['B','K']),['closed']]]);
(async()=>{
test('F01 common exact guard/reset',()=>{
 const p=clone(B),b=p.moduleTypes.SolarController.behavior,g=['eq',['add',num(1,'1'),num(2**-53,'1')],num(1,'1')];b.transitions.hot.guard=g;let a=admitB(p).get(A);
 assert.equal(step(a.m,a.state,{}).status,'STAY');assert.equal(relation(g,{}),'FAIL');
 g[0]='gt';a=admitB(p).get(A);assert.equal(step(a.m,a.state,{}).status,'TRANSITION');assert.equal(relation(g,{}),'PASS');
 const reset=['add',ref('T'),num(2**-47,'K')];b.transitions.hot.guard=['ge',ref('T'),num(80,'degC')];b.transitions.hot.reset={Tsample:reset};p.initial.A.parts.K.state.x.T=80;a=admitB(p).get(A);
 const out=step(a.m,a.state,{}),expected=R(11258999068426241n,140737488355328n);assert.deepEqual(out.state.x.Tsample,expected);assert.deepEqual(serial(evalExpr(reset,{T:binary(80)})),expected);
 const t=clone(D);t.initial.A.parts.K.state.x.T=80;t.moduleTypes.Thermostat.behavior.transitions.hot.reset={Tsample:reset};assert.deepEqual(trace(t,path,0,0).state.x.Tsample,expected);
 assert.equal(step(a.m,out.state,{}).status,'STAY');
 b.transitions.hot.reset={Tsample:['add',ref('Tsample'),['div',num(1,'K'),num(0,'1')]]};a=admitB(p).get(A);assert.deepEqual(step(a.m,a.state,{}),{status:'UNKNOWN',state:a.state})
});
test('F02 typed elapsed clock',()=>{const p=clock(),r=trace(p,path,0,12);assert.equal(r.status,'DONE');assert.deepEqual(r.events.map(e=>e.time),[R(5),R(10)]);for(const e of r.events){assert.deepEqual(e.before.x.elapsed,R(5));assert.deepEqual(e.after.x.elapsed,R(0))}assert.deepEqual(r.state.x.elapsed,R(2));assert.equal(r.state.q,'heat');const x=clone(p);x.moduleTypes.Thermostat.quantities.elapsed.unit='missing';assert.throws(()=>admitB(x),/UNIT|REFERENCE/);const y=clone(p);y.moduleTypes.Thermostat.quantities.elapsed.across=['a','b'];assert.throws(()=>admitB(y),/SHAPE/);const z=clone(p);z.initial.A.parts.K.state.x.elapsed=null;assert.equal(trace(z,path,0,12).status,'UNKNOWN')});
test('F03 derivative RHS negative control',()=>{const p=clone(D),e=p.moduleTypes.Thermostat.behavior.modes.heat.equations.T;p.moduleTypes.Thermostat.behavior.modes.heat.equations.T=[e[0],e[2],e[1]];assert.throws(()=>admitB(p),/EXPR/)});
test('F04 contact conditions by stable address',()=>{const p=contactProject(),v=x=>evaluate(x,'M2',modes()).checks[contact].current;assert.equal(v(p).valueMa,'32000');assert.equal(v(p).verdict,'FAIL');const open=evaluate(p,'M2',modes(['open'])).checks[contact].current;assert.equal(open.valueMa,'0');assert.equal(open.verdict,'PASS');const unknown=evaluate(p,'M2',modes(['open','closed']));assert.equal(unknown.checks[contact].current.verdict,'UNKNOWN');const a=clone(p);delete a.scenarios.M2.conditions['/contact/A/K/K'];assert.equal(v(a).verdict,'UNKNOWN');const b=clone(p);b.scenarios.M2.conditions['/contact/A/K/K'].ambientC=51;assert.equal(v(b).verdict,'UNKNOWN');assert.equal(evaluate(b,'M2',modes()).worlds[0].checks[contact].current.rows.L1.verdict,'NOT_APPLICABLE');const c=clone(p);c.scenarios.M2.conditions['/contact/A/K/K'].ambientC=null;assert.equal(v(c).verdict,'UNKNOWN');for(const fn of [x=>x.scenarios.M2.conditions['/contact/A/K/missing']=clone(x.scenarios.M2.conditions['/contact/A/K/K']),x=>x.scenarios.M2.conditions['/fixed/A/K/contact:K']=clone(x.scenarios.M2.conditions['/contact/A/K/K']),x=>x.scenarios.M2.conditions.copy=clone(x.scenarios.M2.conditions['/contact/A/K/K']),x=>x.scenarios.M2.conditions['/contact/A/K/K'].installation='tray']){const x=clone(p);fn(x);assert.throws(()=>admitB(x),/CONDITION_TARGET|IDENTITY_ADDRESS|CONDITION_FIELD/)}assert.equal(evaluate(p,'M2',modes()).checks[key(['fixed','P','M','F0'])].current.verdict,'FAIL')});
const p=clock(),c=contactProject(),s=db.newStore(),g=await db.genesis(s,{entry:null,settings:{},library:{},projects:{T:p,C:c}},{publish:true});db.commit(s,g.stage);const before=db.snapshot(s),dst=db.newStore(),dg=await db.genesis(dst,{entry:null,settings:{other:true},library:{},projects:{T:D}},{publish:true});db.commit(dst,dg.stage);const incoming=db.parseJson(key(db.readState(s,g.head,'/projects'))),stage=await db.preparePatch(dst,dg.head,[{op:'add',path:'/projects/T2',value:incoming.T},{op:'add',path:'/projects/C',value:incoming.C}],{timestamp:'2026-01-01T00:00:00.000Z'}),head=db.commit(dst,stage.stage),reopened=db.adoptStore(db.snapshot(dst));assert.equal((await db.openDatabase(reopened,head)).status,'complete');
test('F05 combined portability',()=>{assert.deepEqual(trace(db.readState(reopened,head,'/projects/T2'),path,0,12),trace(p,path,0,12));assert.deepEqual(evaluate(db.readState(reopened,head,'/projects/C'),'M2',modes()),evaluate(c,'M2',modes()));assert.deepEqual(db.readState(reopened,head,'/projects/T'),D);assert.deepEqual(db.snapshot(s),before);assert.deepEqual(db.readState(reopened,head,'/settings'),{other:true})});
test('F06 exact state interoperability and conditions collision',()=>{
 const p=clone(D),t=p.moduleTypes.Thermostat,b=t.behavior;p.initial.A.parts.K.state.x.T=80;
 b.transitions.hot.reset={Tsample:['add',ref('T'),num(2**-47,'K')]};
 const o=admitB(p).get(A),out=step(o.m,o.state,{});assert.equal(out.status,'TRANSITION');
 const tail=continueTrace(o.m,out.state,rat(0n),rat(2n)),whole=trace(p,path,0,2);
 assert.deepEqual(tail.state,whole.state);assert.deepEqual(tail.state.x.Tsample,R(11258999068426241n,140737488355328n));
 const z=contactProject();z.moduleTypes.Relay.fixed={'contact:K':{ends:['a','b'],limits:{}}};
 const q=evaluate(z,'M2',modes(['open'])),w=q.worlds[0];assert.equal(w.checks[contact].current.valueMa,'0');assert.equal(w.checks[contact].current.verdict,'PASS');assert.ok(Object.hasOwn(w.checks,key(['fixed',...path,'contact:K'])));
 const bad=clone(z);bad.scenarios.M1.conditions['/contact/A/K/missing']={ambientC:30};assert.throws(()=>admitB(bad),/CONDITION_TARGET/);
});
assert.equal(count,6);console.log('S3-FINAL closure 6/6 PASS')
})().catch(e=>{console.error(e);process.exitCode=1});
