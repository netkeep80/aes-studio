'use strict';
// Reproduction of known gaps in accepted S3 slices, NOT an acceptance gate.
// A successful run confirms the findings, not the closure of S3.
const assert=require('node:assert/strict');
const {admitB,step}=require('./hybrid-b-witness.cjs');
const {binary,relation,evalExpr,serial}=require('./hybrid-c2-witness.cjs');
const {evaluate}=require('./hybrid-c-witness.cjs');
const {clone}=require('./hybrid-witness.cjs');
const B=require('./hybrid-b-project.json'),D=require('./hybrid-time-project.json'),C=require('./hybrid-c-project.json');
const key=JSON.stringify,A=key(['A','K']),contact=key(['contact','A','K','K']),ref=k=>['ref',k],num=(v,u)=>['num',v,u];
let count=0;function finding(id,fn){fn();count++;console.log(id+' REPRODUCED — S3 HOLD')}
finding('F01 guard: binary64 vs rational',()=>{
 const p=clone(B),b=p.moduleTypes.SolarController.behavior;
 const g=['eq',['add',num(1,'1'),num(2**-53,'1')],num(1,'1')];b.transitions.hot.guard=g;
 const a=admitB(p).get(A),out=step(a.m,a.state,{});
 assert.equal(out.status,'TRANSITION');assert.equal(out.state.q,'protect');assert.equal(relation(g,{}),'FAIL');
 // Same reset expression, same known pre-state; the rational result differs.
 const reset=['add',ref('T'),num(2**-47,'K')];
 b.transitions.hot.guard=['ge',ref('T'),num(80,'degC')];b.transitions.hot.reset={Tsample:reset};
 p.initial.A.parts.K.state.x.T=80;const v=admitB(p).get(A);
 assert.equal(step(v.m,v.state,{}).state.x.Tsample,80);
 assert.deepEqual(serial(evalExpr(reset,{T:binary(80)})),{n:'11258999068426241',d:'140737488355328'});
 console.log('F01 B: TRANSITION, reset 80; C2 exact relation: FAIL, reset 80+2^-47')
});
finding('F02 elapsed-time state cannot be declared',()=>{
 const p=clone(D),t=p.moduleTypes.Thermostat,b=t.behavior;
 t.quantities.elapsed={domain:'real',unit:'s',role:'state'};
 for(const m of Object.values(b.modes))m.equations.push(['eq',['d','elapsed'],num(1,'1')]);
 for(const k of ['A','B'])p.initial[k].parts.K.state.x.elapsed=0;
 b.transitions.hot.guard=['ge',ref('elapsed'),num(5,'s')];b.transitions.hot.reset={elapsed:num(0,'s')};b.transitions.cold.reset={elapsed:num(0,'s')};
 assert.throws(()=>admitB(p),/UNIT/);
 console.log('F02 dimensionally correct elapsed clock rejected by inherited C6 quantity admission')
});
// F03 was a source-review hypothesis; exact CI did not confirm it.
(()=>{
 const p=clone(D),eq=p.moduleTypes.Thermostat.behavior.modes.heat.equations[0];
 p.moduleTypes.Thermostat.behavior.modes.heat.equations[0]=[eq[0],eq[2],eq[1]];
 assert.throws(()=>admitB(p),/EXPR/);
 console.log('F03 CONTROL — RHS derivative rejected in exact CI; finding withdrawn')
})();
finding('F04 conditional contact rating has no stable observation target',()=>{
 const p=clone(C);p.moduleTypes.Relay.behavior.contacts.K.limits.L1.when={ambientC:[0,50]};
 const modes=new Map([[A,['closed']],[key(['B','K']),['closed']]]);
 const r=evaluate(p,'M2',modes);
 assert.equal(r.checks[contact].current.valueMa,'32000');assert.equal(r.checks[contact].current.verdict,'UNKNOWN');
 p.scenarios.M2.conditions.ContactA={target:['contact','A','K','K'],ambientC:30};
 assert.throws(()=>admitB(p),/CONDITION_TARGET/);
 console.log('F04 known 32 A / 25 A rating cannot be made applicable via declared contact address')
});
assert.equal(count,3);console.log('S3-FINAL: 3/3 findings reproduced; F03 withdrawn; verdict HOLD');
