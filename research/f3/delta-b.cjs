"use strict";
const assert=require("node:assert/strict");
const {fixture,validate,check,next,graph,run}=require("./integrated-b.cjs");
const eq=assert.deepStrictEqual,clone=x=>JSON.parse(JSON.stringify(x));
const tests=[];
function t(id,fn){try{fn();tests.push({id,pass:true})}catch(e){tests.push({id,pass:false,error:String(e)})}}
function mut(fn){const m=fixture();fn(m);return m}
function correlated(){
 const m=fixture(),s=m.scenarios.normal;
 // Two independently represented ideal contacts with common Q. Only listed
 // complete worlds are permitted for the claim, not arbitrary combinations.
 m.moduleTypes.contact2={terminals:{a:{},q:{}},states:{off:{},on:{conduct:{r:["a","q"]}}}};
 m.moduleTypes.transfer={terminals:{A:{},B:{},Q:{}},parts:{A:{type:"contact2",supply:"none"},B:{type:"contact2",supply:"none"}},bindings:{A:["A","a"],B:["B","a"],Q:["A","q"]},wires:{common:[["A","q"],["B","q"]]}};
 m.nodes.X={type:"transfer",supply:"unit"};
 m.nodes.U={type:"source",supply:"none"};m.nodes.V={type:"source",supply:"none"};m.nodes.Z={type:"load",supply:"unit"};
 m.conductors.XA={ends:[["U","L"],["X","A"]]};
 m.conductors.XB={ends:[["V","L"],["X","B"]]};
 m.conductors.XQ={ends:[["X","Q"],["Z","L"]]};
 s.states.X={A:null,B:null};
 s.nets={a:{terminals:{U:{L:{}}}},b:{terminals:{V:{L:{}}}},q:{terminals:{Z:{L:{}}}}};
 s.separate={ab:["a","b"]};
 // remove views referring to former nets
 m.views.schematic.paths={};
 const w=(A,B)=>({inputs:clone(s.inputs),states:{...clone(s.states),X:{A,B}}});
 s.alternatives={A:w("on","off"),B:w("off","on")};
 return m;
}
const old=run();for(const r of old)tests.push({id:"B-"+r.id,pass:r.pass,...(r.error?{error:r.error}:{})});
t("C01",()=>{const m=correlated();validate(m);eq(check(m,m.scenarios.normal,true).separate.ab,"PASS")});
t("C02",()=>{const m=correlated();delete m.scenarios.normal.alternatives;validate(m);eq(check(m,m.scenarios.normal,true).separate.ab,"UNKNOWN")});
t("C03",()=>{const m=correlated(),s=m.scenarios.normal;s.alternatives.both={inputs:clone(s.inputs),states:{...clone(s.alternatives.A.states),X:{A:"on",B:"on"}}};validate(m);eq(check(m,s,true).separate.ab,"UNKNOWN")});
t("C04",()=>{const m=correlated(),s=m.scenarios.normal;s.nets={all:{terminals:{U:{L:{}},V:{L:{}},Z:{L:{}}}}};s.separate={};validate(m);eq(check(m,s,true).results.all,"FAIL")});
t("C05",()=>{const m=correlated();m.scenarios.normal.alternatives={};assert.throws(()=>validate(m),/EMPTY_WORLDS/)});
t("C06",()=>{const m=correlated(),s=m.scenarios.normal;s.states.X.A="on";assert.throws(()=>validate(m),/WORLD_CONTRADICTION/)});
t("C07",()=>{const m=correlated();m.scenarios.normal.alternatives.A.states.X.A=null;assert.throws(()=>validate(m),/INCOMPLETE_WORLD/)});
t("C08",()=>{const m=correlated();m.scenarios.normal.alternatives.A.inputs.power=false;assert.throws(()=>validate(m),/WORLD_CONTRADICTION/)});
t("C09",()=>{const m=correlated();validate(m);assert.throws(()=>next(m,m.scenarios.normal),/SELECT_WORLD/)});
t("C10",()=>{const m=correlated(),s=m.scenarios.normal;for(let i=0;i<65;i++)s.alternatives["extra"+i]=s.alternatives.A;assert.throws(()=>validate(m),/WORLD_LIMIT/)});
t("P01",()=>assert.throws(()=>validate(mut(m=>m.physical.placements.R={node:["P","SA","R"],place:"DB"})),/NESTED_PLACEMENT/));
t("P02",()=>assert.throws(()=>validate(mut(m=>m.nodes.P.supply="unit")),/NESTED_PLACEMENT/));
t("P03",()=>assert.throws(()=>validate(mut(m=>{m.moduleTypes.cabinet.widthUm=1;m.physical.placements.P={node:["P"],rail:"R1",startUm:150000}})),/NESTED_PLACEMENT/));
t("P04",()=>{const m=mut(m=>m.physical.placements.P={node:["P"],place:"DB"});validate(m)});
t("S01",()=>assert.throws(()=>validate(mut(m=>m.scenarios.normal.states.S={})),/STATE_TREE/));
t("S02",()=>assert.throws(()=>validate(mut(m=>m.moduleTypes.contact.states=null)),/STATE_OWNER/));
t("S03",()=>assert.throws(()=>validate(mut(m=>m.scenarios.normal.inputs=null)),/SCENARIO_INPUT/));
t("S04",()=>assert.throws(()=>validate(mut(m=>m.moduleTypes.cabinet.parts.L={type:"cabinet",supply:"none"})),/TYPE_CYCLE/));
t("S05",()=>{const m=mut(m=>{m.nodes.Z={type:"source",supply:"none"}});validate(m)});
t("I01",()=>{const m=fixture(),s=m.scenarios.normal;s.nets=JSON.parse('{"__proto__":{"terminals":{"S":{"L":{}}}},"N":{"terminals":{"S":{"N":{}}}}}');s.separate=JSON.parse('{"__proto__":["__proto__","N"]}');m.views.schematic.paths={};validate(m);const r=check(m,s,true);eq(Object.keys(r.results),["__proto__","N"]);eq(r.results.__proto__,"PASS");eq(r.separate.__proto__,"PASS")});
t("I02",()=>{const m=mut(m=>{m.nodes["a/b~."]={type:"source",supply:"none"};m.conductors.extra={ends:[["a/b~.","L"],["H1","L"]]}});validate(m);assert(graph(m,m.scenarios.normal.states).path(["a/b~.","L"],["H1","L"]))});
t("I03",()=>{const m=fixture(),s=m.scenarios.normal;const p=graph(m,s.states).path(["S","L"],["H2","L"]);assert(p.some(e=>JSON.stringify(e)==='["internal","P","feed"]'));eq(graph(m,s.states,'["internal","P","feed"]').path(["S","L"],["H2","L"]),null)});
console.log(JSON.stringify(tests,null,2));
if(tests.some(r=>!r.pass))process.exitCode=1;
