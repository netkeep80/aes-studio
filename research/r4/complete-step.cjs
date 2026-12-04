"use strict";
const assert=require("node:assert/strict");
const {fixture,validate,check,next}=require("../f3/integrated-b.cjs");
const tests=[];
function t(id,fn){try{fn();tests.push({id,pass:true})}catch(e){tests.push({id,pass:false,error:String(e)})}}
const eq=assert.deepStrictEqual;
function probe(mutate,diagnostic){
 const m=fixture(),s=m.scenarios.normal;mutate(s);validate(m);
 const before=JSON.stringify(m);
 assert.throws(()=>next(m,s),e=>e.name==="Error"&&e.message===diagnostic);
 eq(JSON.stringify(m),before);
 return check(m,s,true);
}
t("D01",()=>{const m=fixture();let count=0;for(const power of [false,true])for(const aux of [false,true])for(const K of ["off","on"])for(const R of ["off","on"]){const s=m.scenarios.normal;s.inputs={power,aux};s.states.P.SA={K,R};validate(m);const before=JSON.stringify(m),n=next(m,s);eq(n.states.P.SA,{K:power?"on":"off",R:aux?"on":"off"});eq(JSON.stringify(m),before);count++}eq(count,16)});
t("D02",()=>probe(s=>{s.inputs.power=null;s.states.P.SA.K="on"},"INCOMPLETE_INPUT"));
t("D03",()=>probe(s=>{s.inputs.power=null;s.states.P.SA.K="off"},"INCOMPLETE_INPUT"));
t("D04",()=>probe(s=>s.inputs.aux=null,"INCOMPLETE_INPUT"));
t("D05",()=>eq(probe(s=>s.states.P.SA.K=null,"INCOMPLETE_STATE").results.L,"UNKNOWN"));
t("D06",()=>eq(probe(s=>s.states.P.SA.R=null,"INCOMPLETE_STATE").results.L,"PASS"));
t("D07",()=>probe(s=>{s.inputs.power=null;s.states.P.SA.K=null},"INCOMPLETE_INPUT"));
t("D08",()=>probe(s=>s.alternatives={A:{inputs:JSON.parse(JSON.stringify(s.inputs)),states:JSON.parse(JSON.stringify(s.states))}},"SELECT_WORLD"));
t("D09",()=>{const m=fixture(),s=m.scenarios.normal;s.inputs.power=null;s.alternatives={A:{inputs:{power:true,aux:false},states:JSON.parse(JSON.stringify(s.states))}};validate(m);const selected={...s,...s.alternatives.A};delete selected.alternatives;eq(next(m,selected).states.P.SA.K,"on");eq(s.inputs.power,null)});
t("D10",()=>{const m=fixture(),s=m.scenarios.normal;delete s.inputs.power;assert.throws(()=>validate(m),/SCENARIO_INPUT/)});
console.log(JSON.stringify(tests,null,2));
if(tests.some(r=>!r.pass))process.exitCode=1;
